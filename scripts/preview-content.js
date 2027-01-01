#!/usr/bin/env node
import fs from 'node:fs/promises';
import { SITE_CONFIG } from '../config/site-config.js';
import { isValidPublicSlug } from './lib/slugify.js';

async function main() {
  let snapshot = null;
  try {
    snapshot = JSON.parse(await fs.readFile(SITE_CONFIG.paths.snapshotFile, 'utf8'));
  } catch {
    console.log('[content:preview] No Supabase snapshot found. Run `npm run content:fetch` after adding SUPABASE_ANON_KEY to .env.');
    return;
  }

  let manifest = { articles: {} };
  try {
    manifest = JSON.parse(await fs.readFile(SITE_CONFIG.paths.manifestFile, 'utf8'));
  } catch {
    // ignore
  }

  const eligible = (snapshot.articles || []).filter(
    (a) => a.isPublished && a.isWebsiteApproved !== false && isValidPublicSlug(a.slug)
  );
  const newCount = eligible.filter((a) => !manifest.articles[a.slug]).length;
  const existingCount = eligible.length - newCount;

  console.log(`[content:preview] Snapshot fetched: ${snapshot.fetchedAt}`);
  console.log(`[content:preview] Total eligible articles: ${eligible.length}`);
  console.log(`[content:preview] New (not yet in manifest): ${newCount}`);
  console.log(`[content:preview] Already in manifest: ${existingCount}`);
  console.log('[content:preview] Sample eligible URLs:');
  for (const a of eligible.slice(0, 10)) {
    console.log(`  - /${a.categorySlug}/${a.slug}/ (${a.title})`);
  }
}

main().catch((err) => {
  console.error('[content:preview] Error:', err.message);
  process.exitCode = 1;
});
