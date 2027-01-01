#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT_DIR, SITE_CONFIG } from '../config/site-config.js';
import {
  getCategoryMeta,
  renderArticleCard,
  renderArticlePage,
  renderCategoryPage,
  renderHealthLibraryPage,
  renderPagination
} from './lib/article-renderer.js';
import { escapeHtml } from './lib/sanitize-html.js';
import { buildBreadcrumbSchema, buildCollectionPageSchema } from './lib/seo.js';
import { detectUrlCollisions, isValidPublicSlug } from './lib/slugify.js';
import { renderBreadcrumbs, renderLayout } from './lib/templates.js';
import { optimizeArticleImage } from './optimize-images.js';
import { generateSitemapsAndRobots } from './generate-sitemap.js';
import { generateStaticPages } from './generate-static-pages.js';

function parseArgs(argv) {
  const args = { limit: null, category: null, slug: null, withdraw: null, force: false };
  for (const raw of argv.slice(2)) {
    if (raw === '--force') args.force = true;
    else if (raw.startsWith('--limit=')) args.limit = Math.max(1, Number(raw.slice(8)) || 0);
    else if (raw.startsWith('--category=')) args.category = raw.slice(11).trim().toLowerCase();
    else if (raw.startsWith('--slug=')) args.slug = raw.slice(7).trim().toLowerCase();
    else if (raw.startsWith('--withdraw=')) args.withdraw = raw.slice(11).trim().toLowerCase();
  }
  return args;
}

function hashArticle(article) {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({
      title: article.title,
      summary: article.summary,
      contentHtml: article.contentHtml,
      categorySlug: article.categorySlug,
      coverImageUrl: article.coverImageUrl,
      references: article.references,
      faqs: article.faqs,
      updatedAt: article.updatedAt
    }))
    .digest('hex')
    .slice(0, 16);
}

async function loadJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writePage(relDir, html) {
  const dir = path.join(SITE_CONFIG.distDir, relDir);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'index.html'), html, 'utf8');
}

async function copyStaticRootToDist() {
  await fs.mkdir(SITE_CONFIG.distDir, { recursive: true });
  const staticFiles = ['index.html', 'style.css', '.nojekyll', 'app-ads.txt'];
  for (const file of staticFiles) {
    const src = path.join(ROOT_DIR, file);
    try {
      await fs.access(src);
      await fs.copyFile(src, path.join(SITE_CONFIG.distDir, file));
    } catch {
      // Optional file not present
    }
  }
  const staticDirs = ['assets', 'privacy', 'terms', 'data-consent', 'medical-disclaimer', 'delete-account', 'contact'];
  for (const dir of staticDirs) {
    const src = path.join(ROOT_DIR, dir);
    try {
      await fs.access(src);
      await fs.cp(src, path.join(SITE_CONFIG.distDir, dir), { recursive: true });
    } catch {
      // Optional dir not present
    }
  }
}

function selectRelatedArticles(target, pool, count = 3) {
  const targetTags = new Set((target.tags || []).map((t) => String(t).toLowerCase()));
  return pool
    .filter((a) => a.slug !== target.slug)
    .map((a) => {
      let score = a.categorySlug === target.categorySlug ? 5 : 0;
      for (const t of a.tags || []) {
        if (targetTags.has(String(t).toLowerCase())) score += 2;
      }
      return { a, score };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, count)
    .map((x) => x.a);
}

async function main() {
  const args = parseArgs(process.argv);
  await copyStaticRootToDist();
  const manifest = await loadJson(SITE_CONFIG.paths.manifestFile, { version: 1, articles: {}, redirects: [] });
  const snapshot = await loadJson(SITE_CONFIG.paths.snapshotFile, { articles: [] });

  // Handle explicit article withdrawal
  if (args.withdraw) {
    const entry = manifest.articles[args.withdraw];
    if (entry) {
      entry.status = 'withdrawn';
      entry.withdrawnAt = new Date().toISOString();
      const targetDir = path.join(SITE_CONFIG.distDir, entry.categorySlug, args.withdraw);
      await fs.rm(targetDir, { recursive: true, force: true });
      console.log(`[content:generate] Withdrew article /${entry.categorySlug}/${args.withdraw}/`);
    } else {
      console.log(`[content:generate] Slug "${args.withdraw}" not found in manifest.`);
    }
  }

  const rawArticles = (snapshot.articles || []).filter(
    (a) => a.isPublished && a.isWebsiteApproved !== false && isValidPublicSlug(a.slug) && isValidPublicSlug(a.categorySlug)
  );

  let selected = rawArticles;
  if (args.category) {
    selected = selected.filter((a) => a.categorySlug === args.category);
  }
  if (args.slug) {
    selected = selected.filter((a) => a.slug === args.slug);
  }
  if (args.limit) {
    selected = [...selected]
      .sort((a, b) => {
        const score = (x) =>
          (x.coverImageUrl ? 1000 : 0) +
          Math.min(500, String(x.contentHtml || '').replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length) +
          (Array.isArray(x.references) && x.references.length ? 200 : 0);
        return score(b) - score(a);
      })
      .slice(0, args.limit);
  }

  // Merge newly selected articles with previously approved articles in manifest
  const activeMap = new Map();
  for (const a of rawArticles) {
    if (manifest.articles[a.slug]?.status === 'approved') {
      activeMap.set(a.slug, a);
    }
  }
  for (const a of selected) {
    if (manifest.articles[a.slug]?.status !== 'withdrawn') {
      activeMap.set(a.slug, a);
    }
  }

  const activeArticles = [...activeMap.values()];
  const urlList = activeArticles.map((a) => ({ url: `/${a.categorySlug}/${a.slug}/`, slug: a.slug }));
  const collisions = detectUrlCollisions(urlList);
  if (collisions.length > 0) {
    throw new Error(`URL collision detected: ${collisions.map((c) => c.url).join(', ')}`);
  }

  const seenImageHashes = new Map();
  let generatedCount = 0;
  let skippedCount = 0;

  for (const article of activeArticles) {
    const contentHash = hashArticle(article);
    const prev = manifest.articles[article.slug];

    if (!args.force && prev && prev.status === 'approved' && prev.contentHash === contentHash) {
      skippedCount++;
      continue;
    }

    if (article.coverImageUrl) {
      const imgRes = await optimizeArticleImage(article.coverImageUrl, article.slug, seenImageHashes);
      if (imgRes.ok) {
        article.localImagePath = imgRes.localPath;
        article.imageWidth = imgRes.width;
        article.imageHeight = imgRes.height;
      }
    }

    const related = selectRelatedArticles(article, activeArticles, 3);
    const html = renderArticlePage(article, related);
    await writePage(path.join(article.categorySlug, article.slug), html);

    manifest.articles[article.slug] = {
      id: article.id,
      slug: article.slug,
      categorySlug: article.categorySlug,
      title: article.title,
      status: 'approved',
      contentHash,
      publishedAt: prev?.publishedAt || article.publishedAt || new Date().toISOString(),
      updatedAt: article.updatedAt || new Date().toISOString()
    };
    generatedCount++;
  }

  // Group active articles by category
  const catMap = new Map();
  for (const a of activeArticles) {
    if (!catMap.has(a.categorySlug)) catMap.set(a.categorySlug, []);
    catMap.get(a.categorySlug).push(a);
  }
  const categories = [...catMap.entries()].map(([slug, list]) => ({
    ...getCategoryMeta(slug),
    slug,
    count: list.length
  }));

  // Generate category landing pages with crawlable no-JS pagination
  for (const cat of categories) {
    const list = catMap.get(cat.slug);
    const totalPages = Math.max(1, Math.ceil(list.length / SITE_CONFIG.articlesPerPage));
    for (let p = 1; p <= totalPages; p++) {
      const slice = list.slice((p - 1) * SITE_CONFIG.articlesPerPage, p * SITE_CONFIG.articlesPerPage);
      const html = renderCategoryPage({
        categorySlug: cat.slug,
        articles: slice,
        page: p,
        totalPages,
        allCategories: categories
      });
      const outDir = p === 1 ? cat.slug : path.join(cat.slug, 'page', String(p));
      await writePage(outDir, html);
    }
  }

  // Generate /articles/ paginated listing
  const allTotalPages = Math.max(1, Math.ceil(activeArticles.length / SITE_CONFIG.articlesPerPage));
  for (let p = 1; p <= allTotalPages; p++) {
    const slice = activeArticles.slice((p - 1) * SITE_CONFIG.articlesPerPage, p * SITE_CONFIG.articlesPerPage);
    const breadcrumbs = [
      { name: 'Home', url: '/' },
      { name: 'Health Library', url: '/health/' },
      { name: 'All Articles', url: '/articles/' }
    ];
    const pageUrl = p === 1 ? '/articles/' : `/articles/page/${p}/`;
    const bodyHtml = `${renderBreadcrumbs(breadcrumbs)}
<section class="lib-hero">
  <h1>All Women’s Health Articles</h1>
  <p class="lead">Browse ${activeArticles.length} evidence-informed guides across periods, ovulation, fertility, pregnancy, and wellness.</p>
</section>
${slice.length > 0 ? `<div class="card-grid">${slice.map(renderArticleCard).join('')}</div>${renderPagination('/articles/', p, allTotalPages)}` : `<div class="note"><p>No published articles have been synced yet. Connect Supabase in <code>.env</code> and run <code>npm run content:fetch &amp;&amp; npm run content:generate</code>.</p></div>`}`;

    const html = renderLayout({
      title: p > 1 ? `All Articles – Page ${p}` : 'All Health Articles',
      description: p > 1 ? `Page ${p} of ${allTotalPages} – Browse all women’s health articles from WOMA.` : 'Browse all women’s health articles from WOMA.',
      urlPath: pageUrl,
      activeNav: 'health',
      schemas: [
        buildBreadcrumbSchema(breadcrumbs),
        buildCollectionPageSchema({
          name: 'All Health Articles',
          description: 'Complete directory of approved women’s health articles.',
          url: pageUrl,
          items: slice.map((a) => ({ title: a.title, url: `/${a.categorySlug}/${a.slug}/` }))
        })
      ],
      bodyHtml
    });
    await writePage(p === 1 ? 'articles' : path.join('articles', 'page', String(p)), html);
  }

  // Generate /health/ homepage
  await writePage('health', renderHealthLibraryPage({ articles: activeArticles, categories }));

  // Generate calculators, about, and editorial policy pages
  await generateStaticPages();

  // Generate lightweight public search-index.json (metadata only, no private data)
  const searchIndex = activeArticles.map((a) => ({
    title: a.title,
    url: `/${a.categorySlug}/${a.slug}/`,
    category: a.categorySlug,
    categoryName: getCategoryMeta(a.categorySlug).shortName,
    description: a.summary || '',
    keywords: (a.tags || []).slice(0, 8),
    image: a.localImagePath || a.coverImageUrl || '/assets/learn.jpg',
    updatedAt: a.updatedAt || a.publishedAt || null
  }));
  await fs.writeFile(path.join(SITE_CONFIG.distDir, 'search-index.json'), JSON.stringify(searchIndex), 'utf8');

  // Generate custom 404.html
  const notFoundHtml = renderLayout({
    title: 'Page Not Found (404)',
    description: 'The page you requested could not be found on WOMA.',
    urlPath: '/404.html',
    robots: 'noindex, follow',
    bodyHtml: `<section class="doc">
      <h1>Page not found</h1>
      <p>We couldn’t find that page. It may have moved or been removed.</p>
      <div class="chip-row">
        <a class="btn" href="/health/">Browse Health Library</a>
        <a class="btn alt" href="/calculators/">Try Health Calculators</a>
        <a class="btn alt" href="/">Go Home</a>
      </div>
    </section>`
  });
  await fs.writeFile(path.join(SITE_CONFIG.distDir, '404.html'), notFoundHtml, 'utf8');

  // Generate sitemaps & robots.txt
  const staticPages = [
    { url: '/' },
    { url: '/health/' },
    { url: '/articles/' },
    { url: '/calculators/' },
    { url: '/calculators/period-calculator/' },
    { url: '/calculators/cycle-length-calculator/' },
    { url: '/calculators/ovulation-calculator/' },
    { url: '/calculators/fertile-window-calculator/' },
    { url: '/calculators/pregnancy-due-date-calculator/' },
    { url: '/calculators/pregnancy-week-calculator/' },
    { url: '/about/' },
    { url: '/editorial-policy/' },
    { url: '/privacy/' },
    { url: '/terms/' },
    { url: '/data-consent/' },
    { url: '/medical-disclaimer/' },
    { url: '/delete-account/' },
    { url: '/contact/' }
  ];
  await generateSitemapsAndRobots({ staticPages, categories, articles: activeArticles });

  manifest.lastSyncedAt = new Date().toISOString();
  await fs.writeFile(SITE_CONFIG.paths.manifestFile, JSON.stringify(manifest, null, 2), 'utf8');

  console.log(
    `[content:generate] Done. Generated/updated: ${generatedCount}, unchanged skipped: ${skippedCount}, active articles: ${activeArticles.length}, categories: ${categories.length}.`
  );
}

main().catch((err) => {
  console.error('[content:generate] Error:', err.message);
  process.exitCode = 1;
});
