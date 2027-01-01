import { SITE_CONFIG } from '../../config/site-config.js';
import { escapeHtml } from './sanitize-html.js';
import { canonicalUrl, renderJsonLd } from './seo.js';

export function renderHeader(activeNav = '') {
  const links = [
    { href: '/', label: 'Home', key: 'home' },
    { href: '/health/', label: 'Health Library', key: 'health' },
    { href: '/calculators/', label: 'Calculators', key: 'calculators' },
    { href: '/about/', label: 'About', key: 'about' },
    { href: '/privacy/', label: 'Privacy', key: 'privacy' },
    { href: '/contact/', label: 'Contact', key: 'contact' }
  ];

  const navHtml = links
    .map((l) => {
      const cls = l.key === activeNav ? ' class="on" aria-current="page"' : '';
      return `<a href="${l.href}"${cls}>${escapeHtml(l.label)}</a>`;
    })
    .join('');

  return `<header><div class="w"><nav aria-label="Primary navigation"><a class="logo" href="/">${escapeHtml(SITE_CONFIG.brandName)}</a>${navHtml}</nav></div></header>`;
}

export function renderFooter() {
  return `<footer><div class="w">
<a href="/health/">Health Library</a>
<a href="/calculators/">Calculators</a>
<a href="/about/">About</a>
<a href="/editorial-policy/">Editorial Policy</a>
<a href="/privacy/">Privacy</a>
<a href="/terms/">Terms</a>
<a href="/data-consent/">Data consent</a>
<a href="/medical-disclaimer/">Medical disclaimer</a>
<a href="/delete-account/">Delete account</a>
<a href="/contact/">Contact</a>
<p>&copy; 2026 ${escapeHtml(SITE_CONFIG.brandName)}. ${escapeHtml(SITE_CONFIG.brandName)} is not a substitute for professional medical advice.</p>
</div></footer>`;
}

export function renderBreadcrumbs(items) {
  const lis = items
    .map((item, idx) => {
      const isLast = idx === items.length - 1;
      if (isLast) {
        return `<li aria-current="page">${escapeHtml(item.name)}</li>`;
      }
      return `<li><a href="${escapeHtml(item.url)}">${escapeHtml(item.name)}</a></li>`;
    })
    .join('');
  return `<nav aria-label="Breadcrumb"><ol class="breadcrumbs">${lis}</ol></nav>`;
}

export function renderAppCta({ heading, body, compact = false } = {}) {
  const h = heading || 'Understand your cycle better with WOMA';
  const b = body || 'Track periods, ovulation, fertility, and pregnancy week by week in one private app.';
  return `<aside class="app-cta" aria-label="Download WOMA app">
  <div>
    ${compact ? `<h3>${escapeHtml(h)}</h3>` : `<h2>${escapeHtml(h)}</h2>`}
    <p>${escapeHtml(b)}</p>
    <a class="btn" href="${escapeHtml(SITE_CONFIG.playStoreUrl)}" rel="noopener noreferrer" target="_blank">Get WOMA on Google Play</a>
    <a class="btn alt" href="/calculators/">Try free health calculators</a>
  </div>
  <div class="app-cta-side">
    <img class="app-cta-logo" src="/assets/logo.png" alt="WOMA app icon" width="56" height="56" loading="lazy" decoding="async">
  </div>
</aside>`;
}

export function renderLayout({
  title,
  description,
  urlPath,
  activeNav = '',
  ogType = 'website',
  ogImage = '/assets/calendar.jpg',
  robots = 'index, follow',
  schemas = [],
  scripts = [],
  bodyHtml
}) {
  const fullTitle = title.includes(SITE_CONFIG.brandName) ? title : `${title} – ${SITE_CONFIG.brandName}`;
  const canonical = canonicalUrl(urlPath);
  const absOgImage = ogImage.startsWith('http') ? ogImage : canonicalUrl(ogImage);
  const scriptTags = scripts
    .map((src) => `<script src="${escapeHtml(src)}" defer></script>`)
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(fullTitle)}</title>
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="${escapeHtml(description)}">
<meta name="robots" content="${escapeHtml(robots)}">
<link rel="canonical" href="${escapeHtml(canonical)}">
<meta property="og:type" content="${escapeHtml(ogType)}">
<meta property="og:site_name" content="${escapeHtml(SITE_CONFIG.brandName)}">
<meta property="og:title" content="${escapeHtml(fullTitle)}">
<meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:url" content="${escapeHtml(canonical)}">
<meta property="og:image" content="${escapeHtml(absOgImage)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(fullTitle)}">
<meta name="twitter:description" content="${escapeHtml(description)}">
<meta name="twitter:image" content="${escapeHtml(absOgImage)}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Ctext y='.9em' font-size='90'%3E%F0%9F%8C%B8%3C/text%3E%3C/svg%3E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@600;800&family=Figtree:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/style.css">
${renderJsonLd(schemas)}
${scriptTags}
</head>
<body>
<a class="skip-link" href="#main-content">Skip to main content</a>
${renderHeader(activeNav)}
<main id="main-content" class="w">
${bodyHtml}
</main>
${renderFooter()}
</body>
</html>
`;
}
