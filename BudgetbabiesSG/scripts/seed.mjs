// ============================================================================
// scripts/seed.mjs — load your curated venues into Supabase (run once).
// ----------------------------------------------------------------------------
//   node scripts/seed.mjs
// Reads db/curated-activities.json and upserts each record's editorial data
// into the `activities` table. Re-running is safe (upsert by id) and will NOT
// wipe Google enrichment — it only touches the `curated` + `google_query` cols.
// ============================================================================
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

const __dirname = dirname(fileURLToPath(import.meta.url));

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } }
);

const curated = JSON.parse(
  await readFile(join(__dirname, '..', 'db', 'curated-activities.json'), 'utf8')
);

const rows = curated.map(c => ({
  id: c.id,
  google_query: c.googleQuery || `${c.name}, Singapore`,
  curated: c,
  updated_at: new Date().toISOString()
}));

const { error } = await supabase
  .from('activities')
  .upsert(rows, { onConflict: 'id', ignoreDuplicates: false });

if (error) { console.error('Seed failed:', error.message); process.exit(1); }
console.log(`Seeded ${rows.length} venues into Supabase.`);
console.log('Next: trigger enrichment →  GET /api/enrich?secret=YOUR_ENRICH_SECRET');
