# Security Audit & Data Protection Report

## Scope & Architecture
- **Static Output**: All public pages are pre-rendered static HTML. Visitors never query Supabase directly for article content.
- **Least-Privilege Credentials**: `scripts/lib/supabase-client.js` enforces `SUPABASE_ANON_KEY` (read-only) and explicitly aborts if `SUPABASE_SERVICE_ROLE_KEY` is present or if a JWT decodes to any role other than `anon`.
- **Schema & Table Isolation**: `scripts/fetch-content.js` blocks sensitive table patterns (`user`, `profile`, `auth`, `account`, `journal`, `symptom`, `mood`, `payment`, `subscription`, `partner`, `period_log`, `cycle_log`, `pregnancy_record`, `fertility_record`, `private`, `admin`, `editorial_note`) and requires an explicit public column allowlist (`select=...`; wildcard `*` is rejected).
- **Reviewable SQL Migration**: `supabase/migrations/001_public_website_read_only.sql` provides a template for a dedicated `public_web.published_articles` read-only view with `REVOKE ALL` / `GRANT SELECT` to `anon`. Not applied to production.
- **XSS & HTML Sanitization**: `scripts/lib/sanitize-html.js` strips `<script>`, `<style>`, `<iframe>`, `<object>`, `<embed>`, `<form>`, `<svg>`, `<math>`, inline `on*` handlers, and `javascript:`/`vbscript:`/`data:` URLs.
- **Media URL Validation**: `scripts/lib/media-validator.js` restricts image downloads to `https://` URLs on `TRUSTED_MEDIA_HOSTS` and rejects signed/private storage URLs (`/object/sign/`, `/object/authenticated/`, `?token=`).
- **CSP & Security Headers**: `vercel.json` enforces `script-src 'self'` (zero inline executable scripts), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy`.
- **Calculator Privacy**: All 6 calculators in `assets/js/calculators.js` execute 100% locally in the browser with zero network or analytics transmission.
- **Validation**: `npm run content:validate` scans all generated HTML files for leaked secrets, disallowed inline scripts, broken links, and invalid JSON-LD.
