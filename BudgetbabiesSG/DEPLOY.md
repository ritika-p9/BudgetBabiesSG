# BudgetBabies SG — Deploy guide (Vercel + Supabase + Google Places)

This is a **static site + two serverless functions**. The website reads venue data
from **Supabase**; a scheduled job pulls fresh **Google Places** data (photos,
ratings, coordinates, and best-effort stroller/baby-facility signals) into Supabase.

> **Why this is cheap/free:** visitors hit Supabase only (generous free tier).
> Google is called **~weekly**, ~2 requests per venue — well inside Google's free
> monthly credit. See **Cost controls** below to cap it so a bill is impossible.

```
Browser ──► /api/activities ──► Supabase  (fast, free reads)
                 ▲
   /api/enrich (weekly cron) ──► Google Places ──► writes into Supabase
```

---

## What Google fills in vs. what you own

| Google Places gives (auto) | You own (curated, in Supabase) |
|---|---|
| Photo + attribution, rating, review count | Age range, budget tier, cost |
| Latitude/longitude, Maps link | Region, area, nearest MRT |
| Accessibility (wheelchair entrance) | Duration, parent tips, interests |
| **Stroller / baby-facility _guess_** (from reviews) | Baby-friendly score, "rainy-day safe" |

⚠️ **Stroller-friendly is a heuristic.** Google has no such field, so the enrich
job scans the (up to 5) reviews + the accessibility flag and makes a best guess
(`stroller_auto`), keeping the matched phrase in `stroller_evidence`. You can
override any venue by setting `manual_stroller` (true/false) in the Supabase table —
manual always wins. Same for `manual_baby`.

---

## One-time setup (~15 min)

### 1. Supabase
1. Create a free project at supabase.com.
2. **SQL Editor → New query →** paste **`db/schema.sql`** → **Run**.
3. **Settings → API** — copy `Project URL`, `anon` key, and `service_role` key.

### 2. Google Places
1. In Google Cloud Console, create/select a project → **Enable “Places API (New)”**.
2. **Credentials → Create API key.** Copy it.
3. **Restrict the key** (critical — see Cost controls).

### 3. Deploy to Vercel
1. Push this folder to a Git repo, **Import** it in Vercel (no framework preset needed).
2. **Settings → Environment Variables** — add everything from **`.env.example`**:
   `GOOGLE_MAPS_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY`, `ENRICH_SECRET` (any long random string).
3. Deploy.

### 4. Load your venues, then enrich
```bash
# locally, with .env filled in:
npm install
npm run seed        # pushes your 46 curated venues into Supabase
```
Then trigger the first Google pull (one time — the cron handles it after):
```
https://YOUR-APP.vercel.app/api/enrich?secret=YOUR_ENRICH_SECRET
```
You'll get back a JSON summary (`enriched`, `failed`). Reload the site — cards now
show real Google photos and ratings. Done.

The **weekly cron** (`vercel.json` → Mondays 03:00) refreshes everything automatically.

---

## Cost controls (make a surprise bill impossible)

1. **Restrict the API key** (Google Cloud → Credentials → your key):
   - *API restriction:* Places API (New) **only**.
   - *Application restriction:* none needed (the key is used server-side only and
     is never exposed to browsers — we store resolved photo URLs, not the key).
2. **Set a quota cap:** APIs & Services → Places API (New) → **Quotas** → set a low
   daily request limit (e.g. 500/day). Past the cap, calls just fail — you're never billed extra.
3. **Set a budget alert:** Billing → Budgets & alerts → e.g. alert at $1.
4. **Keep enrichment infrequent:** the cron is weekly. Monthly is even cheaper —
   change the schedule in `vercel.json` (e.g. `0 3 1 * *` = 1st of each month).
5. The **public site never calls Google** — only `/api/enrich` does, and it's
   secret-protected, so visitors can't trigger paid calls.

With ~46 venues refreshed weekly that's roughly **370 Google calls/month** — typically **$0** after the free monthly credit.

---

## Editing data later
- **Add a venue:** insert a row (or add to `db/curated-activities.json` and re-run
  `npm run seed`) with a `googleQuery` like `"Some Park, Singapore"`. Next enrich
  run fills its photo/rating/location. No code or frontend changes.
- **Fix a wrong stroller/baby flag:** set `manual_stroller` / `manual_baby` on that
  row in Supabase. It overrides Google immediately on the next page load.
- **Swap a photo:** set the `photo` column to your own hosted URL (it won't be
  overwritten unless Google finds a new one; to pin it, you can blank the venue's
  `photos` handling — ask a dev, or just rely on `manual` columns).

---

## Photo attribution (required by Google)
Each venue returns `photoAttribution`. Google's terms require showing it near the
photo. The data carries it through; wire it into the card/modal UI before launch
(a small caption like “Photo: <name> via Google”). Ask me and I'll add the UI.

---

## Files
```
api/activities.mjs     read Supabase → site JSON         (public, free)
api/enrich.mjs         Google Places → Supabase          (secret/cron only)
lib/places.mjs         Places client + stroller heuristic
lib/supabase.mjs       Supabase clients
db/schema.sql          run once in Supabase
db/curated-activities.json   your editorial source data
scripts/seed.mjs       load curated data into Supabase
vercel.json            cron + routes
.env.example           the env vars to set in Vercel
```
