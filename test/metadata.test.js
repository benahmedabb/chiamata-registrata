import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { getSiteOrigin, renderMetadata } from '../lib/metadata.js';

test('social images use the production domain rather than a protected deployment URL', () => {
  assert.equal(getSiteOrigin({
    VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'demo.example.com',
    VERCEL_URL: 'demo-private-build.vercel.app',
  }), 'https://demo.example.com');
  assert.equal(getSiteOrigin({ SITE_URL: 'https://custom.example.com/', VERCEL_URL: 'demo.vercel.app' }), 'https://custom.example.com');
});

test('local builds use localhost and deployment URLs work as a fallback', () => {
  assert.equal(getSiteOrigin({}), 'http://localhost:3000');
  assert.equal(getSiteOrigin({ PORT: '4321' }), 'http://localhost:4321');
  assert.equal(getSiteOrigin({ VERCEL: '1', VERCEL_URL: 'demo.vercel.app' }), 'https://demo.vercel.app');
});

test('production builds fail instead of publishing local, missing or credential-bearing URLs', () => {
  for (const env of [
    { VERCEL: '1' },
    { VERCEL: '1', SITE_URL: 'http://localhost:3000' },
    { SITE_URL: 'https://user:password@example.com' },
    { SITE_URL: 'file:///tmp/image' },
  ]) assert.throws(() => getSiteOrigin(env));
});

test('rendered HTML exposes absolute image URLs and no build placeholders', async () => {
  const source = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const result = renderMetadata(source, 'https://demo.example.com');
  assert.ok(result.includes('property="og:image" content="https://demo.example.com/immagine-logo.webp"'));
  assert.ok(result.includes('property="og:url" content="https://demo.example.com/"'));
  assert.ok(result.includes('name="twitter:image" content="https://demo.example.com/immagine-logo.webp"'));
  assert.ok(!result.includes('__SITE_ORIGIN__'));
  assert.ok(result.includes('Questa pagina è una demo'));
  const image = await readFile(new URL('../public/immagine-logo.webp', import.meta.url));
  assert.equal(image.toString('ascii', 0, 4), 'RIFF');
  assert.equal(image.toString('ascii', 8, 12), 'WEBP');
});
