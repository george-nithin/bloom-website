import { SITE_CONFIG } from '../../config/site-config.js';

export function canonicalUrl(pathname) {
  const clean = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${SITE_CONFIG.baseUrl}${clean}`;
}

export function buildOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_CONFIG.brandName,
    url: SITE_CONFIG.baseUrl,
    logo: `${SITE_CONFIG.baseUrl}/assets/logo.png`,
    email: SITE_CONFIG.contactEmail
  };
}

export function buildSoftwareAppSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: SITE_CONFIG.brandName,
    operatingSystem: 'Android',
    applicationCategory: 'HealthApplication',
    downloadUrl: SITE_CONFIG.playStoreUrl,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD'
    }
  };
}

export function buildBreadcrumbSchema(items) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: canonicalUrl(item.url)
    }))
  };
}

export function buildArticleSchema(article, pageUrl, wordCount) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.seoTitle || article.title,
    description: article.seoDescription || article.summary,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': canonicalUrl(pageUrl)
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_CONFIG.brandName,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_CONFIG.baseUrl}/assets/logo.png`
      }
    }
  };

  if (article.coverImageUrl) {
    schema.image = [
      article.coverImageUrl.startsWith('http')
        ? article.coverImageUrl
        : canonicalUrl(article.coverImageUrl)
    ];
  }
  if (article.authorName) {
    schema.author = {
      '@type': 'Person',
      name: article.authorName
    };
  }
  if (article.publishedAt) {
    schema.datePublished = article.publishedAt;
  }
  if (article.updatedAt) {
    schema.dateModified = article.updatedAt;
  }
  if (wordCount) {
    schema.wordCount = wordCount;
  }
  if (article.categoryName) {
    schema.articleSection = article.categoryName;
  }

  return schema;
}

export function buildFaqSchema(faqs) {
  if (!Array.isArray(faqs) || faqs.length === 0) return null;
  const validFaqs = faqs.filter((f) => f && f.question && f.answer);
  if (validFaqs.length === 0) return null;

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: validFaqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer
      }
    }))
  };
}

export function buildCollectionPageSchema({ name, description, url, items = [] }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description,
    url: canonicalUrl(url),
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: items.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: canonicalUrl(item.url),
        name: item.title
      }))
    }
  };
}

export function renderJsonLd(schemas) {
  const list = (Array.isArray(schemas) ? schemas : [schemas]).filter(Boolean);
  return list
    .map((s) => `<script type="application/ld+json">${JSON.stringify(s)}</script>`)
    .join('\n');
}
