// ============================================================================
// lib/places.mjs — Google Places API (New) client + parenting inference.
// ----------------------------------------------------------------------------
// We use the NEW Places API (places.googleapis.com/v1). It needs the
// "Places API (New)" enabled on your key in Google Cloud.
//
// COST DESIGN: enrichment runs RARELY (weekly cron or manual), not per page
// view. Each venue costs ~1 Text Search + 1 Place Details call. ~46 venues ×
// weekly ≈ ~370 calls/month — comfortably inside Google's free monthly credit.
// The website itself never calls Google (it reads Supabase), so traffic is free.
// ============================================================================

const BASE = 'https://places.googleapis.com/v1';

// Resolve a venue name → place_id via Text Search (New).
async function findPlaceId(query, key) {
  const r = await fetch(`${BASE}/places:searchText`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key,
      'X-Goog-FieldMask': 'places.id'
    },
    body: JSON.stringify({ textQuery: query, regionCode: 'SG', languageCode: 'en' })
  });
  if (!r.ok) throw new Error(`searchText ${r.status}: ${await r.text()}`);
  const j = await r.json();
  return j.places && j.places[0] && j.places[0].id;
}

// Pull the fields we care about for a place.
async function placeDetails(placeId, key) {
  const fields = [
    'id', 'displayName', 'location', 'rating', 'userRatingCount',
    'googleMapsUri', 'photos', 'accessibilityOptions', 'reviews',
    'formattedAddress'
  ].join(',');
  const r = await fetch(`${BASE}/places/${placeId}`, {
    headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': fields }
  });
  if (!r.ok) throw new Error(`details ${r.status}: ${await r.text()}`);
  return r.json();
}

// Resolve a photo resource → a stable googleusercontent URL (NO api key in it),
// so we can store it and serve it for free without exposing the key.
// skipHttpRedirect=true makes Google return JSON { photoUri } instead of a redirect.
async function resolvePhotoUrl(photoName, key, maxWidth = 900) {
  const r = await fetch(
    `${BASE}/${photoName}/media?maxWidthPx=${maxWidth}&skipHttpRedirect=true&key=${key}`
  );
  if (!r.ok) return null;
  const j = await r.json();
  return j.photoUri || null;
}

// ---------------------------------------------------------------------------
// HEURISTIC: infer stroller-friendliness from accessibility flags + reviews.
// This is a BEST-EFFORT GUESS, not ground truth — Google has no "stroller"
// field. Results are stored as stroller_auto and can be overridden by a human
// via manual_stroller. Evidence (the matched phrase) is kept for transparency.
// ---------------------------------------------------------------------------
const STROLLER_POS = [
  'stroller', 'strollers', 'pram', 'prams', 'buggy', 'ramp', 'ramps',
  'elevator', 'lift', 'escalator', 'wheelchair', 'flat path', 'paved',
  'easy to walk', 'family friendly', 'family-friendly', 'kid friendly',
  'kid-friendly', 'child friendly', 'pushchair'
];
const STROLLER_NEG = [
  'no lift', 'no elevator', 'stairs only', 'lots of stairs', 'many stairs',
  'not stroller', 'no stroller', 'steep', 'not accessible', 'hard to access',
  'difficult with a stroller', 'narrow'
];
const BABY_POS = [
  'nursing room', 'nursing area', 'diaper', 'diaper change', 'baby change',
  'changing room', 'changing table', 'feeding room', 'baby care', 'family room'
];

function scanReviews(reviews) {
  return (reviews || [])
    .map(rv => (rv.text && rv.text.text) || rv.originalText && rv.originalText.text || '')
    .join('  ')
    .toLowerCase();
}

function inferStroller(accessibility, reviews) {
  const text = scanReviews(reviews);
  let score = 0, evidence = null;
  if (accessibility && accessibility.wheelchairAccessibleEntrance) { score += 2; evidence = 'wheelchair-accessible entrance'; }
  if (accessibility && accessibility.wheelchairAccessibleParking)  { score += 1; }
  for (const k of STROLLER_POS) if (text.includes(k)) { score += 1; if (!evidence) evidence = `review mentions “${k}”`; }
  for (const k of STROLLER_NEG) if (text.includes(k)) { score -= 2; evidence = `review warns “${k}”`; }
  return { ok: score >= 1, score, evidence };
}

function inferBaby(reviews) {
  const text = scanReviews(reviews);
  for (const k of BABY_POS) if (text.includes(k)) return { ok: true, evidence: `review mentions “${k}”` };
  return { ok: null, evidence: null }; // null = unknown; falls back to curated value
}

// ---------------------------------------------------------------------------
// Enrich one curated record. Returns the columns to upsert into Supabase.
// On any failure it returns a minimal object so the venue still works (the
// website falls back to the curated stock photo & curated stroller flag).
// ---------------------------------------------------------------------------
export async function enrichFromGoogle(curated, googleQuery, key) {
  const out = { enriched_at: new Date().toISOString() };
  try {
    const placeId = await findPlaceId(googleQuery || `${curated.name}, Singapore`, key);
    if (!placeId) return out;
    out.place_id = placeId;

    const d = await placeDetails(placeId, key);
    out.lat = d.location && d.location.latitude;
    out.lng = d.location && d.location.longitude;
    out.google_rating = d.rating ?? null;
    out.google_rating_count = d.userRatingCount ?? 0;
    out.google_url = d.googleMapsUri || null;
    out.wheelchair = d.accessibilityOptions ? !!d.accessibilityOptions.wheelchairAccessibleEntrance : null;

    const photo = d.photos && d.photos[0];
    if (photo) {
      out.photo = await resolvePhotoUrl(photo.name, key);
      out.photo_attribution = (photo.authorAttributions && photo.authorAttributions[0])
        ? photo.authorAttributions[0].displayName : null;
    }

    const stroller = inferStroller(d.accessibilityOptions, d.reviews);
    out.stroller_auto = stroller.ok;
    out.stroller_evidence = stroller.evidence;

    const baby = inferBaby(d.reviews);
    out.baby_auto = baby.ok;
    out.baby_evidence = baby.evidence;
  } catch (e) {
    out._error = e.message;
  }
  return out;
}
