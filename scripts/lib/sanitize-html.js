import { slugify } from './slugify.js';

const ALLOWED_TAGS = new Set([
  'p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li',
  'strong', 'em', 'b', 'i', 'blockquote', 'a', 'img',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'figure', 'figcaption', 'br', 'hr', 'code', 'pre',
  'sup', 'sub', 'dl', 'dt', 'dd', 'span', 'div'
]);

const VOID_TAGS = new Set(['br', 'hr', 'img']);

const DANGEROUS_CONTAINER_RE = /<(script|style|iframe|object|embed|form|input|textarea|select|button|svg|math|noscript|template)[^>]*>[\s\S]*?<\/\1>/gi;
const DANGEROUS_SELF_CLOSING_RE = /<(script|style|iframe|object|embed|form|input|meta|link|base)[^>]*\/?>/gi;

/**
 * Escape HTML special characters for safe text interpolation.
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Validate a URL for safe use in href or src attributes.
 */
export function sanitizeUrl(rawUrl, { allowRelative = true } = {}) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Block control chars & whitespace obfuscation
  const normalized = trimmed.replace(/[\u0000-\u001F\u007F\s]+/g, '');
  if (/^(javascript|vbscript|data|file):/i.test(normalized)) {
    return null;
  }

  if (allowRelative && (trimmed.startsWith('/') || trimmed.startsWith('#'))) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function parseAttributes(attrString) {
  const attrs = {};
  const attrRe = /([a-zA-Z0-9:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = attrRe.exec(attrString)) !== null) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[name] = value;
  }
  return attrs;
}

/**
 * Sanitize article HTML against XSS, unsafe embeds, event handlers, and unsafe URLs.
 * Also injects deterministic heading IDs and extracts TOC entries.
 */
export function sanitizeArticleHtml(rawHtml) {
  if (!rawHtml || typeof rawHtml !== 'string') {
    return { html: '', headings: [] };
  }

  // 1. Remove dangerous container tags and their entire contents
  let cleaned = rawHtml
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(DANGEROUS_CONTAINER_RE, '')
    .replace(DANGEROUS_SELF_CLOSING_RE, '');

  const headings = [];
  const usedIds = new Set();

  // 2. Filter tags & attributes via allowlist
  cleaned = cleaned.replace(/<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g, (full, slash, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    if (slash === '/') {
      return VOID_TAGS.has(tag) ? '' : `</${tag}>`;
    }

    const attrs = parseAttributes(rawAttrs || '');
    const safeAttrs = [];

    if (tag === 'a') {
      const safeHref = sanitizeUrl(attrs.href, { allowRelative: true });
      if (!safeHref) return '<span>';
      safeAttrs.push(`href="${escapeHtml(safeHref)}"`);
      if (safeHref.startsWith('http://') || safeHref.startsWith('https://')) {
        safeAttrs.push('rel="noopener noreferrer"');
      }
      if (attrs.title) {
        safeAttrs.push(`title="${escapeHtml(attrs.title)}"`);
      }
    } else if (tag === 'img') {
      const safeSrc = sanitizeUrl(attrs.src, { allowRelative: true });
      if (!safeSrc) return '';
      safeAttrs.push(`src="${escapeHtml(safeSrc)}"`);
      safeAttrs.push(`alt="${escapeHtml(attrs.alt || '')}"`);
      safeAttrs.push('loading="lazy"');
      safeAttrs.push('decoding="async"');
      if (attrs.width && /^\d+$/.test(attrs.width)) safeAttrs.push(`width="${attrs.width}"`);
      if (attrs.height && /^\d+$/.test(attrs.height)) safeAttrs.push(`height="${attrs.height}"`);
    } else if (tag === 'th' || tag === 'td') {
      if (attrs.colspan && /^\d+$/.test(attrs.colspan)) safeAttrs.push(`colspan="${attrs.colspan}"`);
      if (attrs.rowspan && /^\d+$/.test(attrs.rowspan)) safeAttrs.push(`rowspan="${attrs.rowspan}"`);
      if (tag === 'th' && (attrs.scope === 'col' || attrs.scope === 'row')) {
        safeAttrs.push(`scope="${attrs.scope}"`);
      }
    }

    const attrStr = safeAttrs.length ? ' ' + safeAttrs.join(' ') : '';
    return `<${tag}${attrStr}>`;
  });

  // 3. Add stable anchor IDs to H2 and H3 headings for TOC & AEO
  cleaned = cleaned.replace(/<(h[23])>([\s\S]*?)<\/\1>/gi, (full, tag, inner) => {
    const level = tag.toLowerCase();
    const plainText = inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    if (!plainText) return '';
    let id = slugify(plainText) || 'section';
    let counter = 2;
    while (usedIds.has(id)) {
      id = `${slugify(plainText)}-${counter++}`;
    }
    usedIds.add(id);
    headings.push({ level, id, text: plainText });
    return `<${level} id="${escapeHtml(id)}">${inner}</${level}>`;
  });

  return { html: cleaned.trim(), headings };
}
