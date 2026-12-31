import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../public/app.js', import.meta.url), 'utf8');
const player = await readFile(new URL('../public/demo-player.js', import.meta.url), 'utf8');

function browser({ denied = false, delivered = true, secure = true, search = '', deferLocation = false } = {}) {
  const elements = new Map();
  const requests = [];
  const timers = new Map();
  let nextTimer = 1;
  let locationCalls = 0;
  let resolveLocation;
  const select = (id) => {
    if (!elements.has(id)) elements.set(id, {
      hidden: true, checked: false, disabled: false, dataset: {}, attributes: {}, events: {}, value: '0',
      getAttribute(name) { return this.attributes[name] ?? null; },
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(name, callback) { (this.events[name] ??= []).push(callback); },
    });
    return elements.get(id);
  };
  runInNewContext(`${source}\n${player}`, {
    document: { querySelector: select },
    window: { isSecureContext: secure, location: { search } },
    performance: { now: () => 0 },
    setInterval(callback) { const id = nextTimer++; timers.set(id, callback); return id; },
    clearInterval(id) { timers.delete(id); },
    navigator: { geolocation: { getCurrentPosition(resolve, reject, options) {
      locationCalls++;
      assert.equal(options.maximumAge, 0);
      resolveLocation = () => resolve({ coords: { latitude: 45, longitude: 9, accuracy: 10 } });
      if (denied) reject({ code: 1 });
      else if (!deferLocation) resolveLocation();
    } } },
    fetch: async (url, options) => {
      requests.push({ url, options });
      return { ok: delivered, json: async () => delivered ? { ok: true } : { error: 'Telegram non disponibile.' } };
    },
    AbortSignal, TypeError, URLSearchParams,
  });
  return {
    select, requests, calls: () => locationCalls, timerCount: () => timers.size,
    click: () => Promise.all(select('#demo-toggle').events.click.map((callback) => callback())),
    consent: () => { select('#share-location').checked = true; },
    resolveLocation: () => resolveLocation(),
  };
}

test('page load and demo playback send no location without explicit opt-in', async () => {
  const app = browser();
  assert.equal(app.select('#share-location').checked, false);
  assert.equal(app.calls(), 0);
  await app.click();
  assert.equal(app.timerCount(), 1);
  assert.equal(app.calls(), 0);
  assert.equal(app.requests.length, 0);
});

test('explicit opt-in and start send once; pause and resume never resend', async () => {
  const app = browser();
  app.consent();
  await app.click();
  assert.equal(app.calls(), 1);
  assert.equal(app.requests.length, 1);
  assert.deepEqual(JSON.parse(app.requests[0].options.body), { latitude: 45, longitude: 9, accuracy: 10 });
  assert.equal(app.select('#status').dataset.kind, 'success');
  assert.equal(app.select('#share-location').disabled, true);
  assert.equal(app.select('#latitude').textContent, '45.000000');
  await app.click();
  await app.click();
  assert.equal(app.requests.length, 1);
  assert.equal(app.timerCount(), 1);
});

test('permission denial sends nothing and the demo remains usable', async () => {
  const app = browser({ denied: true });
  app.consent();
  await app.click();
  assert.equal(app.requests.length, 0);
  assert.equal(app.timerCount(), 1);
  assert.equal(app.select('#share-location').checked, false);
  assert.match(app.select('#status').textContent, /Permesso non concesso/);
});

test('delivery failure never displays success and does not interrupt the demo', async () => {
  const app = browser({ delivered: false });
  app.consent();
  await app.click();
  assert.equal(app.select('#status').dataset.kind, 'error');
  assert.equal(app.select('#coordinates').hidden, true);
  assert.equal(app.timerCount(), 1);
});

test('insecure pages never request location or send data', async () => {
  const app = browser({ secure: false });
  app.consent();
  await app.click();
  assert.equal(app.calls(), 0);
  assert.equal(app.requests.length, 0);
  assert.match(app.select('#status').textContent, /HTTPS/);
});

test('autoplay preview starts the demo without triggering location sharing', () => {
  const app = browser({ search: '?demo=play' });
  assert.equal(app.timerCount(), 1);
  assert.equal(app.calls(), 0);
  assert.equal(app.requests.length, 0);
});

test('withdrawing opt-in while location is pending prevents transmission', async () => {
  const app = browser({ deferLocation: true });
  app.consent();
  const pending = app.click();
  app.select('#share-location').checked = false;
  app.resolveLocation();
  await pending;
  assert.equal(app.requests.length, 0);
  assert.match(app.select('#status').textContent, /annullata/);
});

test('opting in while playing does not send on pause; a subsequent start does', async () => {
  const app = browser();
  await app.click();
  app.consent();
  await app.click();
  assert.equal(app.calls(), 0);
  await app.click();
  assert.equal(app.requests.length, 1);
});
