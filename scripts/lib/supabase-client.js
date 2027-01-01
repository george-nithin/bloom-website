import { SITE_CONFIG } from '../../config/site-config.js';

/**
 * Decode JWT payload without verifying signature, solely to enforce
 * least-privilege key checks (rejecting service_role keys).
 */
export function decodeJwtRole(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return payload?.role || null;
  } catch {
    return null;
  }
}

/**
 * Assert that Supabase credentials are present and strictly non-privileged.
 */
export function assertReadOnlyCredentials() {
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'SECURITY BLOCK: SUPABASE_SERVICE_ROLE_KEY is present in environment. ' +
      'Remove it and use a strictly read-only SUPABASE_ANON_KEY.'
    );
  }
  const url = SITE_CONFIG.supabaseUrl;
  const key = SITE_CONFIG.supabaseAnonKey;
  if (!url) {
    throw new Error('Missing SUPABASE_URL in environment or .env');
  }
  if (!key || key === 'your_supabase_anon_key_here') {
    throw new Error(
      'Missing SUPABASE_ANON_KEY in .env. Add a read-only anon/publishable key to connect to Supabase.'
    );
  }
  const role = decodeJwtRole(key);
  if (role && role !== 'anon') {
    throw new Error(
      `SECURITY BLOCK: Provided Supabase key has role "${role}". Only "anon" read-only keys are permitted.`
    );
  }
  return { url, key };
}

/**
 * Discover tables/views and columns exposed to the anon/publishable key.
 * Falls back to probing known public content tables when PostgREST disables
 * the root OpenAPI spec for publishable keys.
 */
export async function discoverPublicSchema(candidateTables = []) {
  const { url, key } = assertReadOnlyCredentials();
  const res = await fetch(`${url}/rest/v1/`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Accept: 'application/openapi+json'
    }
  });

  if (res.ok) {
    const spec = await res.json();
    const definitions = spec.definitions || {};
    const paths = spec.paths || {};
    const tables = {};
    for (const [name, def] of Object.entries(definitions)) {
      const properties = def?.properties || {};
      tables[name] = {
        columns: Object.keys(properties),
        required: def?.required || [],
        hasGet: Boolean(paths[`/${name}`]?.get)
      };
    }
    return tables;
  }

  // Fallback for publishable keys where /rest/v1/ OpenAPI root requires secret key
  const tables = {};
  for (const name of candidateTables) {
    const r = await fetch(`${url}/rest/v1/${encodeURIComponent(name)}?limit=1`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json'
      }
    });
    if (r.ok) {
      const rows = await r.json().catch(() => []);
      const cols = Array.isArray(rows) && rows[0] ? Object.keys(rows[0]) : [];
      tables[name] = { columns: cols, required: [], hasGet: true };
    }
  }
  return tables;
}

/**
 * Paginate through a Supabase PostgREST table/view using Range headers
 * and stable ordering so no records are skipped or duplicated.
 */
export async function fetchAllPaginated(tableOrView, options = {}) {
  const { url, key } = assertReadOnlyCredentials();
  const {
    select,
    filters = {},
    order = 'id.asc',
    pageSize = 500,
    schema = 'public'
  } = options;

  if (!select || select === '*') {
    throw new Error('SECURITY BLOCK: Explicit column allowlist required in `select`; wildcard `*` is disallowed.');
  }

  const results = [];
  let offset = 0;

  while (true) {
    const params = new URLSearchParams();
    params.set('select', select);
    params.set('order', order);
    for (const [col, expr] of Object.entries(filters)) {
      params.set(col, expr);
    }

    const endpoint = `${url}/rest/v1/${encodeURIComponent(tableOrView)}?${params.toString()}`;
    const res = await fetch(endpoint, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
        'Accept-Profile': schema,
        Range: `${offset}-${offset + pageSize - 1}`,
        Prefer: 'count=exact'
      }
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Supabase query failed for ${tableOrView} (${res.status}): ${text.slice(0, 200)}`);
    }

    const batch = await res.json();
    if (!Array.isArray(batch)) break;
    results.push(...batch);

    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  return results;
}
