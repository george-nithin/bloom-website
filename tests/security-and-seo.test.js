import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeArticleHtml, sanitizeUrl } from '../scripts/lib/sanitize-html.js';
import { validateMediaUrl } from '../scripts/lib/media-validator.js';
import { decodeJwtRole } from '../scripts/lib/supabase-client.js';
import { slugify, isValidPublicSlug, detectUrlCollisions } from '../scripts/lib/slugify.js';
import { buildArticleSchema, buildFaqSchema } from '../scripts/lib/seo.js';

test('sanitizeArticleHtml strips XSS vectors and builds TOC headings', () => {
  const dirty = `
    <h2>What causes late periods?</h2>
    <p onclick="alert(1)">Stress and sleep shifts can delay ovulation.</p>
    <script>fetch('https://evil.test')</script>
    <iframe src="https://evil.test/embed"></iframe>
    <a href="javascript:alert(1)">Bad link</a>
    <a href="https://acog.org/guide">Good source</a>
    <h3>When to test</h3>
  `;
  const { html, headings } = sanitizeArticleHtml(dirty);
  assert.equal(html.includes('<script'), false);
  assert.equal(html.includes('<iframe'), false);
  assert.equal(html.includes('onclick'), false);
  assert.equal(html.includes('javascript:'), false);
  assert.ok(html.includes('rel="noopener noreferrer"'));
  assert.equal(headings.length, 2);
  assert.equal(headings[0].id, 'what-causes-late-periods');
  assert.equal(headings[1].id, 'when-to-test');
});

test('sanitizeUrl blocks dangerous schemes', () => {
  assert.equal(sanitizeUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeUrl('data:text/html,<script>'), null);
  assert.equal(sanitizeUrl('https://bloomcycle.app/health/'), 'https://bloomcycle.app/health/');
  assert.equal(sanitizeUrl('/periods/late/'), '/periods/late/');
});

test('validateMediaUrl allows public Supabase storage and rejects signed URLs', () => {
  const ok = validateMediaUrl('https://mzlrqjlcoyczztpkqikb.supabase.co/storage/v1/object/public/articles/cover.jpg');
  assert.equal(ok.valid, true);

  const signed = validateMediaUrl('https://mzlrqjlcoyczztpkqikb.supabase.co/storage/v1/object/sign/private/pic.jpg?token=abc');
  assert.equal(signed.valid, false);

  const untrusted = validateMediaUrl('https://untrusted.example.com/pic.jpg');
  assert.equal(untrusted.valid, false);
});

test('decodeJwtRole identifies service_role vs anon', () => {
  const anonPayload = Buffer.from(JSON.stringify({ role: 'anon' })).toString('base64url');
  const srPayload = Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url');
  assert.equal(decodeJwtRole(`hdr.${anonPayload}.sig`), 'anon');
  assert.equal(decodeJwtRole(`hdr.${srPayload}.sig`), 'service_role');
});

test('slugify and collision detection work correctly', () => {
  assert.equal(slugify('Why Is My Period Late?'), 'why-is-my-period-late');
  assert.equal(isValidPublicSlug('why-is-my-period-late'), true);
  assert.equal(isValidPublicSlug('550e8400-e29b-41d4-a716-446655440000'), false);
  assert.equal(isValidPublicSlug('privacy'), false);

  const collisions = detectUrlCollisions([
    { url: '/periods/late/', slug: 'late' },
    { url: '/periods/late/', slug: 'late' }
  ]);
  assert.equal(collisions.length, 1);
});

test('JSON-LD builders only emit FAQPage when genuine FAQs exist', () => {
  assert.equal(buildFaqSchema([]), null);
  const faq = buildFaqSchema([{ question: 'Q1?', answer: 'A1.' }]);
  assert.equal(faq['@type'], 'FAQPage');

  const art = buildArticleSchema({ title: 'Test', summary: 'Desc' }, '/periods/test/', 500);
  assert.equal(art['@type'], 'Article');
  assert.equal(art.wordCount, 500);
});
