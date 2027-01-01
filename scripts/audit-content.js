#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { SITE_CONFIG } from '../config/site-config.js';
import { isValidPublicSlug } from './lib/slugify.js';

const PLACEHOLDER_RE = /\b(lorem ipsum|todo|tbd|placeholder|coming soon|insert text)\b/i;

function wordCount(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean).length;
}

function scoreArticleForLaunch(article) {
  let score = 0;
  const reasons = [];

  if (!article.isPublished) return { eligible: false, score: 0, reasons: ['Not published'] };
  if (article.isWebsiteApproved === false) return { eligible: false, score: 0, reasons: ['Not approved for website'] };

  const words = wordCount(article.contentHtml);
  if (words >= 600) {
    score += 30;
    reasons.push(`Complete body (${words} words)`);
  } else if (words >= 300) {
    score += 15;
    reasons.push(`Moderate body (${words} words)`);
  } else {
    return { eligible: false, score: 0, reasons: [`Too short (${words} words)`] };
  }

  if (Array.isArray(article.references) && article.references.length > 0) {
    score += 25;
    reasons.push(`${article.references.length} reference(s)`);
  }
  if (article.coverImageUrl) {
    score += 15;
    reasons.push('Has cover image');
  }
  if (article.summary && article.summary.length >= 40) {
    score += 10;
    reasons.push('Has summary');
  }
  if (isValidPublicSlug(article.slug)) {
    score += 10;
    reasons.push('Clean URL slug');
  }
  if (!PLACEHOLDER_RE.test(article.contentHtml)) {
    score += 10;
    reasons.push('No placeholder text');
  }

  return { eligible: true, score, reasons };
}

async function main() {
  await fs.mkdir(SITE_CONFIG.paths.reportsDir, { recursive: true });

  let snapshot = null;
  try {
    const raw = await fs.readFile(SITE_CONFIG.paths.snapshotFile, 'utf8');
    snapshot = JSON.parse(raw);
  } catch {
    // No snapshot yet
  }

  if (!snapshot) {
    const pendingReport = [
      '# Content Inventory & Audit Report',
      '',
      `Generated: ${new Date().toISOString()}`,
      '',
      '> [!IMPORTANT]',
      '> Supabase snapshot not found at `.cache/supabase-snapshot.json`.',
      '> Provide a read-only `SUPABASE_ANON_KEY` in `.env` and run `npm run content:fetch` followed by `npm run content:audit`.',
      '',
      '## Next Steps',
      '1. Copy `.env.example` to `.env`',
      '2. Add `SUPABASE_ANON_KEY` (read-only anon key, never `service_role`)',
      '3. Run `npm run content:fetch`',
      '4. Run `npm run content:audit`'
    ].join('\n');

    await fs.writeFile(path.join(SITE_CONFIG.paths.reportsDir, 'content-inventory.md'), pendingReport, 'utf8');
    console.log('[content:audit] No Supabase snapshot found. Wrote pending status to reports/content-inventory.md');
    return;
  }

  const articles = snapshot.articles || [];
  const published = articles.filter((a) => a.isPublished);
  const unpublished = articles.filter((a) => !a.isPublished);
  const withImages = articles.filter((a) => Boolean(a.coverImageUrl));
  const missingImages = articles.filter((a) => !a.coverImageUrl);
  const missingContent = articles.filter((a) => wordCount(a.contentHtml) < 100);
  const withRefs = articles.filter((a) => Array.isArray(a.references) && a.references.length > 0);
  const missingRefs = articles.filter((a) => !Array.isArray(a.references) || a.references.length === 0);
  const readyForWebsite = articles.filter((a) => scoreArticleForLaunch(a).eligible);

  const titleCounts = new Map();
  const slugCounts = new Map();
  for (const a of articles) {
    const t = a.title.toLowerCase();
    titleCounts.set(t, (titleCounts.get(t) || 0) + 1);
    slugCounts.set(a.slug, (slugCounts.get(a.slug) || 0) + 1);
  }
  const duplicateTitles = [...titleCounts.entries()].filter(([, c]) => c > 1);
  const duplicateSlugs = [...slugCounts.entries()].filter(([, c]) => c > 1);

  const categories = new Set(articles.map((a) => a.categorySlug));

  const inventoryMd = [
    '# Content Inventory Report',
    '',
    `Generated: ${new Date().toISOString()}`,
    `Source table: \`${snapshot.sourceTable}\``,
    `Insight cards table: \`${snapshot.insightTable || 'none detected'}\``,
    '',
    '| Metric | Count |',
    '|---|---:|',
    `| Total articles | ${articles.length} |`,
    `| Total insight cards (separate from articles) | ${snapshot.totalInsightCards ?? 0} |`,
    `| Total categories | ${categories.size} |`,
    `| Published articles | ${published.length} |`,
    `| Unpublished articles | ${unpublished.length} |`,
    `| Articles with images | ${withImages.length} |`,
    `| Articles missing cover images | ${missingImages.length} |`,
    `| Articles with references | ${withRefs.length} |`,
    `| Articles missing references | ${missingRefs.length} |`,
    `| Articles with missing/short content (<100 words) | ${missingContent.length} |`,
    `| Duplicate titles | ${duplicateTitles.length} |`,
    `| Duplicate slugs | ${duplicateSlugs.length} |`,
    `| Articles ready for website publication | ${readyForWebsite.length} |`
  ].join('\n');

  const qualityFlags = articles
    .map((a) => {
      const flags = [];
      if (!a.coverImageUrl) flags.push('missing-image');
      if (wordCount(a.contentHtml) < 100) flags.push('short-content');
      if (!Array.isArray(a.references) || a.references.length === 0) flags.push('missing-references');
      if (PLACEHOLDER_RE.test(a.contentHtml)) flags.push('placeholder-text');
      if (!isValidPublicSlug(a.slug)) flags.push('invalid-slug');
      return flags.length ? { slug: a.slug, title: a.title, flags } : null;
    })
    .filter(Boolean);

  const qualityMd = [
    '# Content Quality Audit Report',
    '',
    `Generated: ${new Date().toISOString()}`,
    `Articles requiring attention: **${qualityFlags.length}**`,
    '',
    '| Slug | Title | Flags |',
    '|---|---|---|',
    ...qualityFlags.slice(0, 200).map((f) => `| \`${f.slug}\` | ${f.title.replace(/\|/g, '\\|')} | ${f.flags.join(', ')} |`)
  ].join('\n');

  const scored = articles
    .map((a) => ({ article: a, ...scoreArticleForLaunch(a) }))
    .filter((x) => x.eligible)
    .sort((a, b) => b.score - a.score)
    .slice(0, SITE_CONFIG.defaultInitialLimit);

  const selectionMd = [
    `# Proposed Initial ${SITE_CONFIG.defaultInitialLimit}-Article Selection`,
    '',
    `Generated: ${new Date().toISOString()}`,
    `Eligible articles selected: **${scored.length}**`,
    '',
    '| # | Category | Slug | Title | Score | Reasons |',
    '|---:|---|---|---|---:|---|',
    ...scored.map(
      (x, idx) =>
        `| ${idx + 1} | ${x.article.categorySlug} | \`${x.article.slug}\` | ${x.article.title.replace(/\|/g, '\\|')} | ${x.score} | ${x.reasons.join('; ')} |`
    )
  ].join('\n');

  await Promise.all([
    fs.writeFile(path.join(SITE_CONFIG.paths.reportsDir, 'content-inventory.md'), inventoryMd, 'utf8'),
    fs.writeFile(path.join(SITE_CONFIG.paths.reportsDir, 'content-quality-audit.md'), qualityMd, 'utf8'),
    fs.writeFile(path.join(SITE_CONFIG.paths.reportsDir, 'initial-100-selection.md'), selectionMd, 'utf8')
  ]);

  console.log(`[content:audit] Wrote reports to ${path.relative(process.cwd(), SITE_CONFIG.paths.reportsDir)}/`);
}

main().catch((err) => {
  console.error('[content:audit] Error:', err.message);
  process.exitCode = 1;
});
