// ============================================================================
// /api/enrich  (Vercel serverless function + weekly cron)
// ----------------------------------------------------------------------------
// Pulls fresh Google Places data for every venue and upserts it into Supabase.
// Run it: (a) automatically via the weekly cron in vercel.json, or
//         (b) manually:  GET /api/enrich?secret=YOUR_ENRICH_SECRET
//
// PROTECTED so the public can't run up your Google bill. Two ways in:
//   - Vercel Cron sends the header `x-vercel-cron: 1`  → allowed
//   - A request carrying ?secret= matching ENRICH_SECRET → allowed
// Anything else gets 401.
//
// COST: one run = ~2 Google calls per venue. Keep the cron weekly (or monthly)
// to stay deep inside the free credit. The site reads Supabase, so visitor
// traffic never touches Google.
// ============================================================================
import { serviceClient } from '../lib/supabase.mjs';
import { enrichFromGoogle } from '../lib/places.mjs';

export default async function handler(req, res) {
  // ---- auth gate ----
  const isCron = req.headers['x-vercel-cron'] != null;
  const secretOk = req.query && req.query.secret && req.query.secret === process.env.ENRICH_SECRET;
  if (!isCron && !secretOk) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const key = process.env.GOOGLE_MAPS_API_KEY;
  if (!key) return res.status(500).json({ error: 'GOOGLE_MAPS_API_KEY not set' });

  try {
    const supabase = serviceClient();
    const { data: rows, error } = await supabase
      .from('activities')
      .select('id, curated, google_query');
    if (error) throw error;

    const results = { ok: 0, failed: 0, details: [] };

    // sequential to be gentle on rate limits
    for (const row of rows) {
      const enrich = await enrichFromGoogle(row.curated, row.google_query, key);
      const { _error, ...cols } = enrich;
      const { error: upErr } = await supabase
        .from('activities')
        .update({ ...cols, updated_at: new Date().toISOString() })
        .eq('id', row.id);

      if (_error || upErr) {
        results.failed++;
        results.details.push({ id: row.id, error: _error || upErr.message });
      } else {
        results.ok++;
        results.details.push({ id: row.id, placeId: cols.place_id || null, photo: !!cols.photo, stroller: cols.stroller_auto ?? null });
      }
    }

    res.status(200).json({ enriched: results.ok, failed: results.failed, total: rows.length, results: results.details });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
