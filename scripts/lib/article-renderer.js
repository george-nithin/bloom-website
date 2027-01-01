import { SITE_CONFIG } from '../../config/site-config.js';
import { escapeHtml, sanitizeArticleHtml, sanitizeUrl } from './sanitize-html.js';
import {
  buildArticleSchema,
  buildBreadcrumbSchema,
  buildCollectionPageSchema,
  buildFaqSchema,
  buildOrganizationSchema,
  canonicalUrl
} from './seo.js';
import { renderAppCta, renderBreadcrumbs, renderLayout } from './templates.js';

function formatDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return {
    iso: d.toISOString(),
    label: d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
  };
}

function estimateReadingTime(html, explicitMinutes) {
  if (explicitMinutes && Number(explicitMinutes) > 0) {
    return Math.round(Number(explicitMinutes));
  }
  const words = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export function getCategoryMeta(categorySlug) {
  const def = SITE_CONFIG.categoryDefinitions[categorySlug];
  if (def) return { slug: categorySlug, ...def };
  const pretty = categorySlug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return {
    slug: categorySlug,
    name: pretty,
    shortName: pretty,
    description: `Evidence-informed guides and articles about ${pretty.toLowerCase()} from ${SITE_CONFIG.brandName}.`,
    ctaHeading: 'Explore personalized wellness insights with WOMA',
    ctaBody: 'Track your cycle, symptoms, and daily wellness habits in one private app.',
    relatedTools: []
  };
}

export function renderArticleCard(article) {
  const catMeta = getCategoryMeta(article.categorySlug);
  const url = `/${article.categorySlug}/${article.slug}/`;
  const pub = formatDate(article.updatedAt || article.publishedAt);
  const readMins = estimateReadingTime(article.contentHtml, article.readingTimeMinutes);
  const imgSrc = article.localImagePath || article.coverImageUrl || '/assets/learn.jpg';
  const imgAlt = article.coverImageAlt || article.title;

  return `<article class="card">
  <div class="card-media">
    <a href="${escapeHtml(url)}" tabindex="-1" aria-hidden="true">
      <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(imgAlt)}" width="640" height="400" loading="lazy" decoding="async">
    </a>
  </div>
  <div class="card-body">
    <span class="card-tag">${escapeHtml(catMeta.shortName)}</span>
    <h3><a href="${escapeHtml(url)}">${escapeHtml(article.title)}</a></h3>
    <p>${escapeHtml(article.summary || '')}</p>
    <div class="card-meta">
      <span>${readMins} min read</span>
      ${pub ? `<time datetime="${escapeHtml(pub.iso)}">${escapeHtml(pub.label)}</time>` : ''}
    </div>
  </div>
</article>`;
}

export function renderPagination(basePath, currentPage, totalPages) {
  if (totalPages <= 1) return '';
  const items = [];
  for (let p = 1; p <= totalPages; p++) {
    const href = p === 1 ? basePath : `${basePath}page/${p}/`;
    if (p === currentPage) {
      items.push(`<li><span class="current" aria-current="page">${p}</span></li>`);
    } else {
      items.push(`<li><a href="${escapeHtml(href)}">${p}</a></li>`);
    }
  }
  return `<nav aria-label="Pagination"><ul class="pagination">${items.join('')}</ul></nav>`;
}

export function renderArticlePage(article, relatedArticles = []) {
  const catMeta = getCategoryMeta(article.categorySlug);
  const pageUrl = `/${article.categorySlug}/${article.slug}/`;
  const { html: safeBody, headings } = sanitizeArticleHtml(article.contentHtml);
  const words = safeBody.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  const readMins = estimateReadingTime(safeBody, article.readingTimeMinutes);
  const pubDate = formatDate(article.publishedAt);
  const updDate = formatDate(article.updatedAt);
  const coverSrc = article.localImagePath || article.coverImageUrl;

  const breadcrumbs = [
    { name: 'Home', url: '/' },
    { name: 'Health Library', url: '/health/' },
    { name: catMeta.shortName, url: `/${catMeta.slug}/` },
    { name: article.title, url: pageUrl }
  ];

  const tocHtml = headings.length >= 2
    ? `<ol class="toc-list">${headings
        .map((h) => `<li class="toc-${h.level}"><a href="#${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`)
        .join('')}</ol>`
    : '';

  const keyTakeawaysHtml = Array.isArray(article.keyTakeaways) && article.keyTakeaways.length > 0
    ? `<section class="key-takeaways" aria-labelledby="key-takeaways-heading">
        <h2 id="key-takeaways-heading">Key takeaways</h2>
        <ul>${article.keyTakeaways.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
      </section>`
    : '';

  const careHtml = article.whenToSeekCare
    ? `<section class="care-callout" aria-labelledby="seek-care-heading">
        <h2 id="seek-care-heading">When to seek medical care</h2>
        <p>${escapeHtml(article.whenToSeekCare)}</p>
      </section>`
    : '';

  const validFaqs = Array.isArray(article.faqs)
    ? article.faqs.filter((f) => f && f.question && f.answer)
    : [];
  const faqHtml = validFaqs.length > 0
    ? `<section class="faq-box" aria-labelledby="faq-heading">
        <h2 id="faq-heading">Frequently asked questions</h2>
        ${validFaqs
          .map(
            (f) => `<details class="faq-item"><summary>${escapeHtml(f.question)}</summary><p>${escapeHtml(f.answer)}</p></details>`
          )
          .join('')}
      </section>`
    : '';

  const validRefs = Array.isArray(article.references)
    ? article.references.filter((r) => r && (typeof r === 'string' || r.title || r.url))
    : [];
  const refsHtml = validRefs.length > 0
    ? `<section class="references-box" aria-labelledby="references-heading">
        <h2 id="references-heading">References &amp; sources</h2>
        <ol>${validRefs
          .map((r) => {
            if (typeof r === 'string') return `<li>${escapeHtml(r)}</li>`;
            const safeRefUrl = r.url ? sanitizeUrl(r.url, { allowRelative: false }) : null;
            const label = r.title || r.source || safeRefUrl || 'Source';
            return safeRefUrl
              ? `<li><a href="${escapeHtml(safeRefUrl)}" rel="noopener noreferrer" target="_blank">${escapeHtml(label)}</a></li>`
              : `<li>${escapeHtml(label)}</li>`;
          })
          .join('')}</ol>
      </section>`
    : '';

  const shareUrl = encodeURIComponent(canonicalUrl(pageUrl));
  const shareTitle = encodeURIComponent(article.title);
  const shareBarHtml = `<div class="share-bar" aria-label="Share this article">
    <span>Share:</span>
    <a class="share-btn" href="https://wa.me/?text=${shareTitle}%20${shareUrl}" rel="noopener noreferrer" target="_blank">WhatsApp</a>
    <a class="share-btn" href="https://pinterest.com/pin/create/button/?url=${shareUrl}&amp;description=${shareTitle}" rel="noopener noreferrer" target="_blank">Pinterest</a>
    <a class="share-btn" href="https://www.facebook.com/sharer/sharer.php?u=${shareUrl}" rel="noopener noreferrer" target="_blank">Facebook</a>
    <a class="share-btn" href="https://x.com/intent/tweet?url=${shareUrl}&amp;text=${shareTitle}" rel="noopener noreferrer" target="_blank">X</a>
    <button type="button" class="share-btn" data-copy-link="${escapeHtml(canonicalUrl(pageUrl))}">Copy link</button>
    <button type="button" class="share-btn" data-native-share="${escapeHtml(canonicalUrl(pageUrl))}" data-share-title="${escapeHtml(article.title)}" hidden>Share</button>
  </div>`;

  const relatedHtml = relatedArticles.length > 0
    ? `<section aria-labelledby="related-heading">
        <div class="section-head">
          <h2 id="related-heading">Related articles</h2>
          <a href="/${escapeHtml(catMeta.slug)}/">More in ${escapeHtml(catMeta.shortName)} &rarr;</a>
        </div>
        <div class="card-grid">${relatedArticles.map(renderArticleCard).join('')}</div>
      </section>`
    : '';

  const bodyHtml = `<div class="reading-progress" aria-hidden="true"></div>
${renderBreadcrumbs(breadcrumbs)}
<div class="article-layout">
  <article class="article-main">
    <header class="article-header">
      <a class="card-tag" href="/${escapeHtml(catMeta.slug)}/">${escapeHtml(catMeta.name)}</a>
      <h1>${escapeHtml(article.title)}</h1>
      ${article.summary ? `<p class="article-lead">${escapeHtml(article.summary)}</p>` : ''}
      <div class="article-meta">
        ${article.authorName ? `<span>By <strong>${escapeHtml(article.authorName)}</strong></span>` : ''}
        ${pubDate ? `<span>Published <time datetime="${escapeHtml(pubDate.iso)}">${escapeHtml(pubDate.label)}</time></span>` : ''}
        ${updDate && (!pubDate || updDate.label !== pubDate.label) ? `<span>Updated <time datetime="${escapeHtml(updDate.iso)}">${escapeHtml(updDate.label)}</time></span>` : ''}
        <span>${readMins} min read</span>
      </div>
    </header>
    ${coverSrc ? `<figure class="article-cover"><img src="${escapeHtml(coverSrc)}" alt="${escapeHtml(article.coverImageAlt || article.title)}" width="${article.imageWidth || 1200}" height="${article.imageHeight || 750}" fetchpriority="high" decoding="async"></figure>` : ''}
    ${tocHtml ? `<details class="toc-box toc-mobile"><summary>In this article</summary>${tocHtml}</details>` : ''}
    ${keyTakeawaysHtml}
    <div class="article-body">
      ${safeBody}
    </div>
    ${careHtml}
    ${faqHtml}
    ${refsHtml}
    <section class="disclaimer-box" aria-labelledby="disclaimer-heading">
      <h2 id="disclaimer-heading">Medical disclaimer</h2>
      <p>This article is for general educational purposes only and is not a substitute for professional medical advice, diagnosis, or treatment. Read our <a href="/medical-disclaimer/">Medical Disclaimer</a> and <a href="/editorial-policy/">Editorial Policy</a>.</p>
    </section>
    ${shareBarHtml}
    ${renderAppCta({ heading: catMeta.ctaHeading, body: catMeta.ctaBody })}
  </article>
  <aside class="article-sidebar" aria-label="Article navigation and tools">
    ${tocHtml ? `<nav class="toc-box toc-desktop" aria-label="Table of contents"><h2>In this article</h2>${tocHtml}</nav>` : ''}
    ${catMeta.relatedTools.length > 0 ? `<div class="toc-box"><h2>Related tools</h2><ul class="toc-list">${catMeta.relatedTools.map((t) => `<li><a href="${escapeHtml(t)}">${escapeHtml(t.replace('/calculators/', '').replace('/', '').replace(/-/g, ' '))}</a></li>`).join('')}</ul></div>` : ''}
  </aside>
</div>
${relatedHtml}`;

  const schemas = [
    buildBreadcrumbSchema(breadcrumbs),
    buildArticleSchema(article, pageUrl, words),
    buildFaqSchema(validFaqs)
  ].filter(Boolean);

  return renderLayout({
    title: article.seoTitle || article.title,
    description: article.seoDescription || article.summary || `${article.title} – ${catMeta.name} guide from ${SITE_CONFIG.brandName}.`,
    urlPath: pageUrl,
    activeNav: 'health',
    ogType: 'article',
    ogImage: coverSrc || '/assets/learn.jpg',
    schemas,
    scripts: ['/assets/js/article.js'],
    bodyHtml
  });
}

export function renderCategoryPage({ categorySlug, articles, page = 1, totalPages = 1, allCategories = [] }) {
  const catMeta = getCategoryMeta(categorySlug);
  const basePath = `/${categorySlug}/`;
  const pageUrl = page === 1 ? basePath : `${basePath}page/${page}/`;
  const breadcrumbs = [
    { name: 'Home', url: '/' },
    { name: 'Health Library', url: '/health/' },
    { name: catMeta.shortName, url: basePath }
  ];

  const otherCats = allCategories.filter((c) => c.slug !== categorySlug);

  const bodyHtml = `${renderBreadcrumbs(breadcrumbs)}
<section class="lib-hero">
  <h1>${escapeHtml(catMeta.name)}</h1>
  <p class="lead">${escapeHtml(catMeta.description)}</p>
  ${catMeta.relatedTools.length > 0 ? `<div class="chip-row">${catMeta.relatedTools.map((t) => `<a class="chip" href="${escapeHtml(t)}">Calculator: ${escapeHtml(t.replace('/calculators/', '').replace('/', '').replace(/-/g, ' '))}</a>`).join('')}</div>` : ''}
</section>
<section aria-labelledby="cat-articles-heading">
  <div class="section-head">
    <h2 id="cat-articles-heading">Articles (${articles.length}${totalPages > 1 ? `, page ${page} of ${totalPages}` : ''})</h2>
  </div>
  <div class="card-grid">${articles.map(renderArticleCard).join('')}</div>
  ${renderPagination(basePath, page, totalPages)}
</section>
${otherCats.length > 0 ? `<section aria-labelledby="other-cats-heading"><h2 id="other-cats-heading">Explore related topics</h2><div class="chip-row">${otherCats.map((c) => `<a class="chip" href="/${escapeHtml(c.slug)}/">${escapeHtml(c.shortName)} (${c.count})</a>`).join('')}</div></section>` : ''}
${renderAppCta({ heading: catMeta.ctaHeading, body: catMeta.ctaBody })}`;

  const schemas = [
    buildBreadcrumbSchema(breadcrumbs),
    buildCollectionPageSchema({
      name: catMeta.name,
      description: catMeta.description,
      url: pageUrl,
      items: articles.map((a) => ({ title: a.title, url: `/${a.categorySlug}/${a.slug}/` }))
    })
  ];

  return renderLayout({
    title: page > 1 ? `${catMeta.name} – Page ${page}` : catMeta.name,
    description: page > 1 ? `Page ${page} of ${totalPages} – ${catMeta.description}` : catMeta.description,
    urlPath: pageUrl,
    activeNav: 'health',
    schemas,
    bodyHtml
  });
}

export function renderHealthLibraryPage({ articles, categories }) {
  const featured = articles.slice(0, 6);
  const recent = articles.slice(0, 9);
  const breadcrumbs = [
    { name: 'Home', url: '/' },
    { name: 'Health Library', url: '/health/' }
  ];

  // Group up to 4 articles per active category for editorial sections
  const categorySections = categories
    .map((cat) => {
      const catArticles = articles.filter((a) => a.categorySlug === cat.slug).slice(0, 3);
      if (catArticles.length === 0) return '';
      return `<section aria-labelledby="sec-${escapeHtml(cat.slug)}">
        <div class="section-head">
          <h2 id="sec-${escapeHtml(cat.slug)}">${escapeHtml(cat.name)}</h2>
          <a href="/${escapeHtml(cat.slug)}/">View all ${cat.count} &rarr;</a>
        </div>
        <div class="card-grid">${catArticles.map(renderArticleCard).join('')}</div>
      </section>`;
    })
    .filter(Boolean)
    .join('\n');

  const bodyHtml = `${renderBreadcrumbs(breadcrumbs)}
<section class="lib-hero">
  <h1>Women’s Health Knowledge Library</h1>
  <p class="lead">Clear, practical, evidence-informed guides on periods, ovulation, fertility, pregnancy, postpartum recovery, hormones, and movement.</p>
  <div class="search-wrap">
    <label for="library-search" class="sr-only">Search health articles</label>
    <div class="search-input-row">
      <input id="library-search" class="search-input" type="search" placeholder="Search topics like late period, ovulation, PCOS, pregnancy..." autocomplete="off">
    </div>
    <p id="search-status" class="search-status" aria-live="polite"></p>
  </div>
  ${categories.length > 0 ? `<div class="chip-row" role="group" aria-label="Filter by category">
    <button type="button" class="chip active" data-category-filter="all" aria-pressed="true">All topics</button>
    ${categories.map((c) => `<a class="chip" href="/${escapeHtml(c.slug)}/" data-category-filter="${escapeHtml(c.slug)}">${escapeHtml(c.shortName)} (${c.count})</a>`).join('')}
  </div>` : ''}
</section>

<div id="search-results-container" hidden>
  <div class="section-head"><h2>Search results</h2></div>
  <div id="search-results-grid" class="card-grid"></div>
</div>

<div id="library-default-content">
  ${featured.length > 0 ? `<section aria-labelledby="featured-heading">
    <div class="section-head">
      <h2 id="featured-heading">Featured guides</h2>
      <a href="/articles/">Browse all articles &rarr;</a>
    </div>
    <div class="card-grid">${featured.map(renderArticleCard).join('')}</div>
  </section>` : `<div class="note">
    <strong>Health library ready for content sync.</strong>
    <p>Connect your read-only Supabase credentials in <code>.env</code> and run <code>npm run content:fetch &amp;&amp; npm run content:generate</code> to populate articles from your WOMA Supabase library.</p>
  </div>`}

  ${categorySections}

  ${recent.length > 6 ? `<section aria-labelledby="recent-heading">
    <div class="section-head">
      <h2 id="recent-heading">Recently updated</h2>
      <a href="/articles/">All articles &rarr;</a>
    </div>
    <div class="card-grid">${recent.slice(6, 9).map(renderArticleCard).join('')}</div>
  </section>` : ''}
</div>

<section aria-labelledby="tools-heading">
  <div class="section-head">
    <h2 id="tools-heading">Free health calculators</h2>
    <a href="/calculators/">All calculators &rarr;</a>
  </div>
  <div class="chip-row">
    <a class="chip" href="/calculators/period-calculator/">Period calculator</a>
    <a class="chip" href="/calculators/cycle-length-calculator/">Cycle length calculator</a>
    <a class="chip" href="/calculators/ovulation-calculator/">Ovulation calculator</a>
    <a class="chip" href="/calculators/fertile-window-calculator/">Fertile window calculator</a>
    <a class="chip" href="/calculators/pregnancy-due-date-calculator/">Pregnancy due date calculator</a>
    <a class="chip" href="/calculators/pregnancy-week-calculator/">Pregnancy week calculator</a>
  </div>
</section>

${renderAppCta()}

<section class="disclaimer-box" aria-labelledby="lib-editorial-heading">
  <h2 id="lib-editorial-heading">Editorial transparency</h2>
  <p>Learn how we research, cite, and update health content in our <a href="/editorial-policy/">Editorial Policy</a> and <a href="/medical-disclaimer/">Medical Disclaimer</a>.</p>
</section>`;

  const schemas = [
    buildOrganizationSchema(),
    buildBreadcrumbSchema(breadcrumbs),
    buildCollectionPageSchema({
      name: 'WOMA Women’s Health Knowledge Library',
      description: 'Guides on periods, ovulation, fertility, pregnancy, postpartum recovery, and hormonal health.',
      url: '/health/',
      items: featured.map((a) => ({ title: a.title, url: `/${a.categorySlug}/${a.slug}/` }))
    })
  ];

  return renderLayout({
    title: 'Women’s Health Knowledge Library',
    description: 'Evidence-informed women’s health articles on periods, ovulation, fertility, pregnancy, postpartum, and hormonal wellness from WOMA.',
    urlPath: '/health/',
    activeNav: 'health',
    schemas,
    scripts: ['/assets/js/search.js'],
    bodyHtml
  });
}
