import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createShareHandler } from '../lib/share.js';

const valid = { latitude: 45.4642, longitude: 9.19, accuracy: 12.5 };
const env = { TELEGRAM_BOT_TOKEN: '123:fake-test-token', TELEGRAM_CHAT_ID: '456' };

function fixture(overrides = {}) {
  const calls = [];
  const handler = createShareHandler({
    env,
    fetchImpl: async (url, options) => {
      calls.push({ url, body: JSON.parse(options.body) });
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    },
    ...overrides,
  });
  async function request({ method = 'POST', data = valid, raw, headers = {}, body } = {}) {
    const req = Readable.from([Buffer.from(raw ?? JSON.stringify(data))]);
    req.method = method;
    req.headers = { host: 'example.vercel.app', origin: 'https://example.vercel.app', 'content-type': 'application/json', ...headers };
    req.socket = { remoteAddress: '127.0.0.1' };
    if (body !== undefined) req.body = body;
    const res = { headers: {}, setHeader(key, value) { this.headers[key.toLowerCase()] = value; }, end(text) { this.body = JSON.parse(text); } };
    await handler(req, res);
    return res;
  }
  return { calls, request };
}

test('delivers numeric coordinates, accuracy and a map only to the configured Telegram chat', async () => {
  const { calls, request } = fixture();
  const res = await request({ data: { ...valid, chat_id: 'attacker-chat' } });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { ok: true });
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.chat_id, '456');
  assert.match(calls[0].body.text, /Latitudine: 45.4642/);
  assert.match(calls[0].body.text, /Longitudine: 9.19/);
  assert.match(calls[0].body.text, /Precisione stimata: 13 m/);
  assert.equal(calls[0].body.reply_markup.inline_keyboard[0][0].url, 'https://www.google.com/maps?q=45.4642,9.19');
  assert.ok(!JSON.stringify(res.body).includes(env.TELEGRAM_BOT_TOKEN));
});

test('accepts zero and boundary coordinates and Vercel pre-parsed bodies', async () => {
  for (const data of [{ latitude: 0, longitude: 0 }, { latitude: -90, longitude: 180 }, { latitude: 90, longitude: -180 }]) {
    const { request } = fixture();
    assert.equal((await request({ body: data })).statusCode, 200);
    assert.equal((await request({ body: JSON.stringify(data) })).statusCode, 200);
  }
});

test('rejects invalid coordinates without contacting Telegram', async () => {
  for (const data of [null, {}, { ...valid, latitude: '45' }, { ...valid, latitude: 91 }, { ...valid, longitude: -181 }, { ...valid, accuracy: -1 }, { ...valid, longitude: null }]) {
    const { request, calls } = fixture();
    assert.equal((await request({ data })).statusCode, 400);
    assert.equal(calls.length, 0);
  }
});

test('rejects malformed, oversized and non-JSON input', async () => {
  const { request, calls } = fixture();
  assert.equal((await request({ raw: '{oops' })).statusCode, 400);
  assert.equal((await request({ raw: ' '.repeat(1025) })).statusCode, 413);
  assert.equal((await request({ body: { padding: 'x'.repeat(1025) } })).statusCode, 413);
  assert.equal((await request({ headers: { 'content-type': 'text/plain' } })).statusCode, 415);
  assert.equal(calls.length, 0);
});

test('rejects GET and cross-site browser requests', async () => {
  const { request, calls } = fixture();
  assert.equal((await request({ method: 'GET' })).statusCode, 405);
  assert.equal((await request({ headers: { origin: 'https://other.example' } })).statusCode, 403);
  assert.equal((await request({ headers: { origin: 'not-a-url' } })).statusCode, 403);
  assert.equal((await request({ headers: { 'sec-fetch-site': 'cross-site' } })).statusCode, 403);
  assert.equal(calls.length, 0);
});

test('reports missing configuration without a false success', async () => {
  const { request, calls } = fixture({ env: {} });
  assert.equal((await request()).statusCode, 503);
  assert.equal(calls.length, 0);
});

test('reports Telegram rejection and network failures without exposing secrets', async () => {
  for (const fetchImpl of [
    async () => ({ ok: false, status: 401, json: async () => ({ ok: false, error_code: 401 }) }),
    async () => { throw new Error(`Network error at bot${env.TELEGRAM_BOT_TOKEN}`); },
    async () => ({ ok: true, status: 200, json: async () => { throw new Error('Bad upstream JSON'); } }),
  ]) {
    const { request } = fixture({ fetchImpl });
    const res = await request();
    assert.equal(res.statusCode, 502);
    assert.ok(!JSON.stringify(res.body).includes(env.TELEGRAM_BOT_TOKEN));
    assert.notEqual(res.body.ok, true);
  }
});

test('waits for Telegram before confirming delivery', async () => {
  let release;
  const pending = new Promise((resolve) => { release = resolve; });
  const { request } = fixture({ fetchImpl: async () => { await pending; return { ok: true, json: async () => ({ ok: true }) }; } });
  let finished = false;
  const result = request().then((res) => { finished = true; return res; });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(finished, false);
  release();
  assert.equal((await result).statusCode, 200);
});

test('limits repeated sends and permits sends after the window resets', async () => {
  let time = Date.now();
  const { request, calls } = fixture({ now: () => time });
  for (let i = 0; i < 5; i++) assert.equal((await request()).statusCode, 200);
  assert.equal((await request()).statusCode, 429);
  assert.equal(calls.length, 5);
  time += 60001;
  assert.equal((await request()).statusCode, 200);
});
