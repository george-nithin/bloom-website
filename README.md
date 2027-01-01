# Bloom (WOMA) Website & Women's Health Knowledge Platform

Static HTML, CSS, and JavaScript website for **Bloom (WOMA)** — featuring the app landing page, legal/trust pages, women's health knowledge library, 6 private browser-only health calculators, and a manual read-only Supabase static site generator.

## Project Structure

- `index.html`, `style.css` — Main app landing page & shared design system
- `health/` — Women's Health Knowledge Library homepage with client-side metadata search
- `articles/` — Paginated directory of all approved articles
- `calculators/` — 6 local-only health calculators (Period, Cycle Length, Ovulation, Fertile Window, Pregnancy Due Date, Pregnancy Week)
- `about/`, `editorial-policy/`, `privacy/`, `terms/`, `data-consent/`, `medical-disclaimer/`, `delete-account/`, `contact/` — Trust, editorial, and legal pages
- `config/` — `site-config.js` and `publication-manifest.json`
- `scripts/` — Manual fetch, audit, preview, generate, image optimization, sitemap, and validation scripts
- `supabase/migrations/` — Reviewable read-only SQL migration proposal (`001_public_website_read_only.sql`)
- `reports/` — Content inventory, quality audit, initial selection, and security audit reports

## Manual Publishing Workflow

> **Note:** No automated scheduling, cron jobs, or GitHub Actions are configured. All publishing steps are manual.

### 1. Install / Check Runtime
Requires Node.js >= 20 (zero external npm dependencies required):
```bash
node -v
```

### 2. Configure Read-Only Supabase Access
Copy `.env.example` to `.env` and add your **read-only** `SUPABASE_ANON_KEY` (never use `service_role`):
```bash
cp .env.example .env
```

### 3. Fetch & Audit Content
```bash
npm run content:fetch
npm run content:audit
```
Review generated reports in `reports/content-inventory.md`, `reports/content-quality-audit.md`, and `reports/initial-100-selection.md`.

### 4. Preview Before Generating
```bash
npm run content:preview
```

### 5. Generate Static HTML Pages
Generate up to 100 eligible articles:
```bash
npm run content:generate -- --limit=100
```
Generate a specific category or single article:
```bash
npm run content:generate -- --category=periods
npm run content:generate -- --slug=why-is-my-period-late
```
Force regenerate all approved articles:
```bash
npm run content:generate -- --force
```
Withdraw an article from the website (preserves mobile app data):
```bash
npm run content:generate -- --withdraw=article-slug
```

### 6. Validate & Preview Locally
```bash
npm run content:validate
npm test
npm run preview
```
Open `http://127.0.0.1:4173/` in your browser.

### 7. Manual Deployment (Vercel)
Deploy manually when ready using the Vercel CLI:
```bash
npx vercel --prod
```
