import { SITE_CONFIG } from '../../config/site-config.js';

/**
 * Convert arbitrary text into a clean, lowercase, hyphen-separated URL slug.
 */
export function slugify(input) {
  return String(input ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

/**
 * Validate that a slug is clean, non-empty, contains no UUIDs, and is not reserved.
 */
export function isValidPublicSlug(slug) {
  if (!slug || typeof slug !== 'string') return false;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return false;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug)) return false;
  if (SITE_CONFIG.reservedSlugs.has(slug)) return false;
  return true;
}

/**
 * Detect URL collisions across generated routes.
 */
export function detectUrlCollisions(urls) {
  const seen = new Map();
  const collisions = [];
  for (const item of urls) {
    const key = item.url.toLowerCase();
    if (seen.has(key)) {
      collisions.push({ url: item.url, first: seen.get(key), duplicate: item });
    } else {
      seen.set(key, item);
    }
  }
  return collisions;
}
