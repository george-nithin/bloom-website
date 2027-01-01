#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { SITE_CONFIG } from '../config/site-config.js';
import {
  assertReadOnlyCredentials,
  discoverPublicSchema,
  fetchAllPaginated
} from './lib/supabase-client.js';
import { escapeHtml } from './lib/sanitize-html.js';
import { slugify } from './lib/slugify.js';

const BLOCKED_TABLE_PATTERNS = [
  /user/i, /profile/i, /auth/i, /account/i, /journal/i,
  /symptom/i, /mood/i, /payment/i, /subscription/i, /partner/i,
  /period_log/i, /cycle_log/i, /pregnancy_record/i, /fertility_record/i,
  /private/i, /admin/i, /editorial_note/i, /report/i
];

const CANDIDATE_PUBLIC_TABLES = [
  'insight_article',
  'insight_category',
  'daily_stories',
  'published_articles',
  'public_articles',
  'articles',
  'categories',
  'pregnancy_week_details'
];

const SAFE_ARTICLE_COLUMNS = new Set([
  'id', 'slug', 'title', 'subtitle', 'summary', 'description', 'excerpt',
  'content', 'content_html', 'body', 'body_html', 'content_blocks', 'sections',
  'category', 'category_id', 'category_slug', 'category_name',
  'subcategory', 'subcategory_slug', 'tags', 'keywords',
  'featured_image', 'cover_image', 'cover_image_url', 'image_url', 'cover_image_alt', 'image_alt',
  'author_id', 'author_name', 'author_bio',
  'references', 'references_json', 'sources',
  'faqs', 'faq', 'key_takeaways', 'when_to_seek_care',
  'related_articles', 'reading_time', 'reading_time_minutes',
  'status', 'is_published', 'is_website_approved', 'website_approved',
  'published_at', 'updated_at', 'created_at',
  'seo_title', 'seo_description', 'meta_title', 'meta_description'
]);

const SAFE_CATEGORY_COLUMNS = new Set([
  'id', 'slug', 'name', 'title', 'subtitle', 'description', 'section_type', 'parent_id', 'parent_slug', 'sort_order', 'order_index', 'phases'
]);

function isBlockedTable(name) {
  return BLOCKED_TABLE_PATTERNS.some((re) => re.test(name));
}

function pickSafeColumns(columns, allowlist) {
  return columns.filter((col) => allowlist.has(col.toLowerCase()));
}

function renderTextParagraphs(text) {
  if (!text) return '';
  const blocks = String(text).split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks
    .map((block) => {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length > 1 && lines.every((l) => /^[-•*]\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${escapeHtml(l.replace(/^[-•*]\s+/, ''))}</li>`).join('')}</ul>`;
      }
      return `<p>${escapeHtml(lines.join(' '))}</p>`;
    })
    .join('\n');
}

function blocksToHtml(blocks) {
  if (!Array.isArray(blocks)) return '';
  return blocks
    .map((b) => {
      if (!b || typeof b !== 'object') return '';
      if (b.heading || b.description) {
        const h = b.heading ? `<h2>${escapeHtml(b.heading)}</h2>` : '';
        const d = b.description ? renderTextParagraphs(b.description) : '';
        return `${h}\n${d}`;
      }
      if (b.type && b.content) {
        const t = String(b.type).toLowerCase();
        if (t === 'heading' || t === 'h2') return `<h2>${escapeHtml(b.content)}</h2>`;
        if (t === 'h3' || t === 'subheading') return `<h3>${escapeHtml(b.content)}</h3>`;
        if (t === 'list' && Array.isArray(b.content)) {
          return `<ul>${b.content.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
        }
        return renderTextParagraphs(String(b.content));
      }
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function normalizeArticle(raw, categoriesById) {
  const cat = categoriesById.get(raw.category_id);
  const rawCatTitle = raw.category_name || cat?.title || cat?.name || raw.category || 'health';
  const categorySlug = slugify(raw.category_slug || cat?.slug || rawCatTitle);
  const title = (raw.title || '').trim();
  const slug = slugify(raw.slug || title);

  let contentHtml = raw.content_html || raw.body_html || raw.content || raw.body || '';
  if (!contentHtml && Array.isArray(raw.content_blocks)) {
    contentHtml = blocksToHtml(raw.content_blocks);
  }

  let summary = (raw.summary || raw.description || raw.excerpt || raw.subtitle || '').trim();
  if (!summary && contentHtml) {
    const plain = contentHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    summary = plain.length > 155 ? plain.slice(0, 152).replace(/\s+\S*$/, '') + '...' : plain;
  }

  // insight_article rows are published app articles unless explicitly marked unpublished
  const isPublished = raw.status
    ? String(raw.status).toLowerCase() === 'published'
    : raw.is_published !== undefined
      ? raw.is_published === true
      : true;

  return {
    id: raw.id,
    slug,
    title,
    summary,
    contentHtml,
    categorySlug,
    categoryName: rawCatTitle,
    subcategorySlug: raw.subcategory_slug || (raw.subcategory ? slugify(raw.subcategory) : null),
    coverImageUrl: raw.featured_image || raw.cover_image_url || raw.cover_image || raw.image_url || null,
    coverImageAlt: raw.cover_image_alt || raw.image_alt || title,
    authorName: raw.author_name || null,
    authorBio: raw.author_bio || null,
    references: raw.references_json || raw.references || raw.sources || [],
    faqs: raw.faqs || raw.faq || [],
    keyTakeaways: raw.key_takeaways || [],
    whenToSeekCare: raw.when_to_seek_care || null,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    readingTimeMinutes: raw.reading_time_minutes || raw.reading_time || null,
    status: isPublished ? 'published' : 'draft',
    isPublished,
    isWebsiteApproved: raw.is_website_approved ?? raw.website_approved ?? null,
    publishedAt: raw.published_at || raw.created_at || null,
    updatedAt: raw.updated_at || raw.published_at || raw.created_at || null,
    seoTitle: raw.seo_title || raw.meta_title || null,
    seoDescription: raw.seo_description || raw.meta_description || null
  };
}

async function main() {
  try {
    assertReadOnlyCredentials();
  } catch (err) {
    console.error(`[content:fetch] ${err.message}`);
    process.exitCode = 1;
    return;
  }

  console.log('[content:fetch] Inspecting Supabase public tables (read-only)...');
  const schema = await discoverPublicSchema(CANDIDATE_PUBLIC_TABLES);
  const tableNames = Object.keys(schema).filter((name) => !isBlockedTable(name) && schema[name].hasGet);

  console.log('[content:fetch] Accessible non-blocked tables:', tableNames.join(', ') || '(none)');

  const articleTable = ['insight_article', 'published_articles', 'public_articles', 'articles'].find((t) => tableNames.includes(t));
  if (!articleTable) {
    throw new Error(
      'No accessible public article table/view found for the anon/publishable key. ' +
      'Review supabase/migrations/001_public_website_read_only.sql.'
    );
  }

  const categoryTable = ['insight_category', 'article_categories', 'categories'].find((t) => tableNames.includes(t));
  let categories = [];
  const categoriesById = new Map();

  if (categoryTable) {
    const safeCatCols = pickSafeColumns(schema[categoryTable].columns, SAFE_CATEGORY_COLUMNS);
    if (safeCatCols.length > 0) {
      categories = await fetchAllPaginated(categoryTable, {
        select: safeCatCols.join(','),
        order: 'id.asc'
      });
      for (const cat of categories) {
        categoriesById.set(cat.id, cat);
      }
    }
  }

  const safeArticleCols = pickSafeColumns(schema[articleTable].columns, SAFE_ARTICLE_COLUMNS);
  if (safeArticleCols.length === 0) {
    throw new Error(`No safe public columns found on ${articleTable}`);
  }

  console.log(`[content:fetch] Fetching paginated articles from "${articleTable}" (${safeArticleCols.length} allowlisted columns)...`);
  const rawArticles = await fetchAllPaginated(articleTable, {
    select: safeArticleCols.join(','),
    order: 'id.asc',
    pageSize: 500
  });

  // Separately count insight cards / daily stories
  const insightTable = ['daily_stories', 'insight_cards', 'cycle_insights', 'insights'].find((t) => tableNames.includes(t));
  let totalInsightCards = 0;
  if (insightTable) {
    const insightCols = schema[insightTable].columns.filter((c) => ['id', 'status', 'is_published'].includes(c.toLowerCase()));
    if (insightCols.length > 0) {
      const insightRows = await fetchAllPaginated(insightTable, {
        select: insightCols.join(','),
        order: 'id.asc',
        pageSize: 500
      });
      totalInsightCards = insightRows.length;
    }
  }

  const articles = rawArticles.map((raw) => normalizeArticle(raw, categoriesById));

  await fs.mkdir(SITE_CONFIG.paths.cacheDir, { recursive: true });
  const snapshot = {
    fetchedAt: new Date().toISOString(),
    sourceTable: articleTable,
    categoryTable: categoryTable || null,
    insightTable: insightTable || null,
    accessibleTables: tableNames,
    totalCategories: categories.length,
    totalInsightCards,
    totalArticles: articles.length,
    categories,
    articles
  };

  await fs.writeFile(SITE_CONFIG.paths.snapshotFile, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(`[content:fetch] Saved ${articles.length} articles, ${categories.length} categories, and ${totalInsightCards} daily stories/insight cards to ${path.relative(process.cwd(), SITE_CONFIG.paths.snapshotFile)}`);
}

main().catch((err) => {
  console.error('[content:fetch] Error:', err.message);
  process.exitCode = 1;
});
