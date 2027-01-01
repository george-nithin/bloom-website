#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { SITE_CONFIG } from '../config/site-config.js';

const DIST_DIR = SITE_CONFIG.distDir;
const SKIP_DIRS = new Set(['assets']);
const FORBIDDEN_DIST_ENTRIES = ['scripts', 'reports', 'config', 'supabase', 'tests', '.env', '.cache'];
const SECRET_PATTERNS = [
  /SUPABASE_SERVICE_ROLE_KEY/i,
  /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{10,}/,
  /postgres(ql)?:\/\/[^/\s]+:[^@\s]+@/i
];

async function collectHtmlFiles(dir, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await collectHtmlFiles(full, out);
    } else if (entry.name.endsWith('.html')) {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  for (const forbidden of FORBIDDEN_DIST_ENTRIES) {
    try {
      await fs.access(path.join(DIST_DIR, forbidden));
      errors_init_check: throw new Error(`Forbidden private entry "${forbidden}" found inside dist/`);
    } catch (e) {
      if (e.message.startsWith('Forbidden')) throw e;
    }
  }

  const files = await collectHtmlFiles(DIST_DIR);
  const errors = [];
  const titles = new Map();
  const descriptions = new Map();

  for (const file of files) {
    const rel = path.relative(DIST_DIR, file);
    const html = await fs.readFile(file, 'utf8');

    // Secret leak check
    for (const pat of SECRET_PATTERNS) {
      if (pat.test(html)) {
        errors.push(`[SECRET] Potential credential match in ${rel}`);
      }
    }

    // H1 check
    const h1Matches = html.match(/<h1\b/gi) || [];
    if (h1Matches.length !== 1) {
      errors.push(`[HEADING] ${rel} has ${h1Matches.length} <h1> tags (expected 1)`);
    }

    // Title & meta description uniqueness (for indexable pages)
    const isNoindex = /<meta\s+name="robots"\s+content="noindex/i.test(html);
    const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';
    if (!title) {
      errors.push(`[SEO] Missing <title> in ${rel}`);
    } else if (!isNoindex) {
      if (titles.has(title)) {
        errors.push(`[SEO] Duplicate <title> "${title}" in ${rel} and ${titles.get(title)}`);
      } else {
        titles.set(title, rel);
      }
    }

    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
    const desc = descMatch ? descMatch[1].trim() : '';
    if (!isNoindex && desc) {
      if (descriptions.has(desc)) {
        errors.push(`[SEO] Duplicate meta description in ${rel} and ${descriptions.get(desc)}`);
      } else {
        descriptions.set(desc, rel);
      }
    }

    // JSON-LD validation
    const jsonLdRe = /<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = jsonLdRe.exec(html)) !== null) {
      try {
        JSON.parse(m[1]);
      } catch (e) {
        errors.push(`[JSON-LD] Invalid JSON-LD in ${rel}: ${e.message}`);
      }
    }

    // Inline executable script check (CSP compliance)
    const scriptTags = html.match(/<script\b([^>]*)>/gi) || [];
    for (const tag of scriptTags) {
      if (!/type="application\/ld\+json"/i.test(tag) && !/src="\/assets\/js\//i.test(tag)) {
        errors.push(`[CSP] Disallowed script tag in ${rel}: ${tag}`);
      }
    }

    // Check local asset references exist
    const assetRe = /(?:src|href)="(\/(?:assets|calculators|health|articles|about|editorial-policy|privacy|terms|data-consent|medical-disclaimer|delete-account|contact)[^"#?]*)"/gi;
    let aMatch;
    while ((aMatch = assetRe.exec(html)) !== null) {
      const targetUrl = aMatch[1];
      let diskPath = path.join(DIST_DIR, targetUrl);
      if (targetUrl.endsWith('/')) {
        diskPath = path.join(diskPath, 'index.html');
      }
      try {
        await fs.access(diskPath);
      } catch {
        errors.push(`[LINK] Broken local target "${targetUrl}" referenced in ${rel}`);
      }
    }
  }

  for (const reqFile of ['sitemap.xml', 'robots.txt', '404.html', 'search-index.json']) {
    try {
      await fs.access(path.join(DIST_DIR, reqFile));
    } catch {
      errors.push(`[MISSING] Required file ${reqFile} not found in dist/`);
    }
  }

  if (errors.length > 0) {
    console.error(`[content:validate] Found ${errors.length} issue(s):`);
    for (const err of errors) console.error('  -', err);
    process.exitCode = 1;
    return;
  }

  console.log(`[content:validate] PASS: Validated ${files.length} HTML files, JSON-LD, CSP scripts, links, sitemaps, and secret checks.`);
}

main().catch((err) => {
  console.error('[content:validate] Error:', err.message);
  process.exitCode = 1;
});
