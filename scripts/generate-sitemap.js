import fs from 'node:fs/promises';
import path from 'node:path';
import { SITE_CONFIG } from '../config/site-config.js';
import { escapeHtml } from './lib/sanitize-html.js';
import { canonicalUrl } from './lib/seo.js';

function renderUrlSet(entries) {
  const urls = entries
    .map((e) => {
      const loc = escapeHtml(canonicalUrl(e.url));
      const lastmod = e.lastmod ? `<lastmod>${escapeHtml(e.lastmod.slice(0, 10))}</lastmod>` : '';
      return `<url><loc>${loc}</loc>${lastmod}</url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export async function generateSitemapsAndRobots({ staticPages, categories, articles }) {
  const now = new Date().toISOString().slice(0, 10);

  const pagesXml = renderUrlSet(staticPages);
  const catsXml = renderUrlSet(categories.map((c) => ({ url: `/${c.slug}/`, lastmod: now })));
  const articlesXml = renderUrlSet(
    articles.map((a) => ({
      url: `/${a.categorySlug}/${a.slug}/`,
      lastmod: a.updatedAt || a.publishedAt || now
    }))
  );

  const indexEntries = [
    { url: '/sitemap-pages.xml', lastmod: now },
    ...(categories.length > 0 ? [{ url: '/sitemap-categories.xml', lastmod: now }] : []),
    ...(articles.length > 0 ? [{ url: '/sitemap-articles.xml', lastmod: now }] : [])
  ];

  const sitemapIndexXml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexEntries.map((s) => `<sitemap><loc>${escapeHtml(canonicalUrl(s.url))}</loc><lastmod>${s.lastmod}</lastmod></sitemap>`).join('\n')}
</sitemapindex>
`;

  const aiTrainingRules = SITE_CONFIG.allowAiTrainingBots
    ? ''
    : [
        '',
        '# Keep AI model training bots separate from search crawlers',
        'User-agent: GPTBot',
        'Disallow: /',
        '',
        'User-agent: CCBot',
        'Disallow: /',
        '',
        'User-agent: Google-Extended',
        'Disallow: /'
      ].join('\n');

  const robotsTxt = `User-agent: *
Allow: /
Disallow: /config/
Disallow: /scripts/
Disallow: /reports/
Disallow: /templates/
Disallow: /supabase/
Disallow: /tests/
Disallow: /*?*

# Allow search & answer engine discovery bots
User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: OAI-SearchBot
Allow: /
${aiTrainingRules}

Sitemap: ${canonicalUrl('/sitemap.xml')}
`;

  await Promise.all([
    fs.writeFile(path.join(SITE_CONFIG.distDir, 'sitemap-pages.xml'), pagesXml, 'utf8'),
    fs.writeFile(path.join(SITE_CONFIG.distDir, 'sitemap-categories.xml'), catsXml, 'utf8'),
    fs.writeFile(path.join(SITE_CONFIG.distDir, 'sitemap-articles.xml'), articlesXml, 'utf8'),
    fs.writeFile(path.join(SITE_CONFIG.distDir, 'sitemap.xml'), sitemapIndexXml, 'utf8'),
    fs.writeFile(path.join(SITE_CONFIG.distDir, 'robots.txt'), robotsTxt, 'utf8')
  ]);
}
