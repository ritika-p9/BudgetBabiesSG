// ============================================================================
// GET /api/activities  (Vercel serverless function)
// ----------------------------------------------------------------------------
// Reads venues from Supabase and merges the three layers (curated + Google +
// manual overrides) into the exact JSON shape the website expects.
// The browser hits THIS — never Google — so serving the site costs nothing.
// ============================================================================
import { anonClient } from '../lib/supabase.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=86400');
  try {
    const supabase = anonClient();
    const { data, error } = await supabase.from('activities').select('*');
    if (error) throw error;

    const activities = (data || []).map(row => {
      const a = { ...row.curated };
      delete a.googleQuery;
      const fallbackPhoto = a.fallbackPhoto;
      delete a.fallbackPhoto;

      // manual override → Google auto → curated default
      const strollerOk = row.manual_stroller ?? row.stroller_auto ?? a.strollerOk;
      const babyFacOk  = row.manual_baby     ?? row.baby_auto     ?? a.babyFacOk;

      return {
        ...a,
        // Google enrichment
        placeId: row.place_id || null,
        lat: row.lat ?? null,
        lng: row.lng ?? null,
        googleRating: row.google_rating ?? null,
        googleRatingCount: row.google_rating_count ?? 0,
        googleUrl: row.google_url || null,
        photo: row.photo || fallbackPhoto || a.image,
        photoAttribution: row.photo_attribution || null,
        wheelchair: row.wheelchair ?? null,
        // merged parenting flags (+ provenance for transparency)
        strollerOk,
        strollerSource: row.manual_stroller != null ? 'manual'
          : row.stroller_auto != null ? 'google' : 'curated',
        strollerEvidence: row.stroller_evidence || null,
        babyFacOk,
        enrichedAt: row.enriched_at || null
      };
    });

    // keep a stable order (free first, then higher baby score) — matches site default
    activities.sort((x, y) => (x.costMin - y.costMin) || (y.babyScore - x.babyScore));

    res.status(200).json({ activities, count: activities.length, generatedAt: new Date().toISOString() });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
