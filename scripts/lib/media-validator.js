import { SITE_CONFIG } from '../../config/site-config.js';

/**
 * Validate that a media URL is HTTPS (or local /assets/), comes from a trusted host,
 * and is NOT a signed/private Supabase storage URL.
 */
export function validateMediaUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, reason: 'Empty URL' };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/assets/')) {
    return { valid: true, isLocal: true, url: trimmed };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Invalid URL format' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Only HTTPS media URLs are permitted' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!SITE_CONFIG.trustedMediaHosts.includes(host)) {
    return { valid: false, reason: `Untrusted media host: ${host}` };
  }

  // Reject signed or authenticated Supabase storage URLs
  if (
    parsed.pathname.includes('/storage/v1/object/sign/') ||
    parsed.pathname.includes('/storage/v1/object/authenticated/') ||
    parsed.searchParams.has('token')
  ) {
    return { valid: false, reason: 'Private or signed storage URLs are not permitted on public pages' };
  }

  return { valid: true, isLocal: false, url: parsed.toString() };
}
