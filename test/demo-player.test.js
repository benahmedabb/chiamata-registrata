import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../public/demo-player.js', import.meta.url), 'utf8');

function demo(search = '') {
  let now = 0;
  let nextTimer = 1;
  const timers = new Map();
  const elements = new Map();
  const element = (id) => {
    if (!elements.has(id)) elements.set(id, {
      value: '0', disabled: true, attributes: {}, events: {},
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(name, callback) { this.events[name] = callback; },
    });
    return elements.get(id);
  };
  runInNewContext(source, {
    document: { querySelector: element },
    window: { location: { search } },
    URLSearchParams,
    performance: { now: () => now },
    setInterval(callback) { const id = nextTimer++; timers.set(id, callback); return id; },
    clearInterval(id) { timers.delete(id); },
    fetch() { assert.fail('The demo must never make network requests'); },
    get navigator() { assert.fail('The demo must never access geolocation'); },
    Audio() { assert.fail('The visual demo must not play audio'); },
  });
  return {
    element,
    click: () => element('#demo-toggle').events.click(),
    seek(seconds) { element('#demo-seek').value = String(seconds); element('#demo-seek').events.input(); },
    advance(milliseconds) { now += milliseconds; for (const tick of [...timers.values()]) tick(); },
    timerCount: () => timers.size,
  };
}

test('demo starts only on click, pauses and resumes without requesting location or sending data', () => {
  const player = demo();
  assert.equal(player.timerCount(), 0);
  assert.equal(player.element('#demo-time').textContent, '0:00');
  player.click();
  player.advance(65000);
  assert.equal(player.element('#demo-time').textContent, '1:05');
  assert.equal(player.element('#demo-toggle').attributes['aria-pressed'], 'true');
  player.click();
  player.advance(10000);
  assert.equal(player.element('#demo-time').textContent, '1:05');
  assert.equal(player.timerCount(), 0);
  player.click();
  player.advance(1000);
  assert.equal(player.element('#demo-time').textContent, '1:06');
  assert.equal(player.timerCount(), 1);
});

test('preview link starts the visual demo without geolocation or network access', () => {
  const player = demo('?demo=play');
  assert.equal(player.timerCount(), 1);
  assert.equal(player.element('#demo-toggle-label').textContent, 'Pausa demo');
  player.advance(3000);
  assert.equal(player.element('#demo-time').textContent, '0:03');
});

test('demo supports seeking while paused and playing', () => {
  const player = demo();
  player.seek(120);
  assert.equal(player.element('#demo-time').textContent, '2:00');
  assert.equal(player.timerCount(), 0);
  player.click();
  player.advance(5000);
  player.seek(240);
  player.advance(1000);
  assert.equal(player.element('#demo-time').textContent, '4:01');
  assert.equal(player.element('#demo-seek').attributes['aria-valuetext'], '4:01 di 7:00');
});

test('demo stops at seven minutes and can restart from zero', () => {
  const player = demo();
  player.click();
  player.advance(500000);
  assert.equal(player.element('#demo-time').textContent, '7:00');
  assert.equal(player.timerCount(), 0);
  assert.equal(player.element('#demo-toggle-label').textContent, 'Ricomincia demo');
  player.click();
  assert.equal(player.element('#demo-time').textContent, '0:00');
  player.advance(1000);
  assert.equal(player.element('#demo-time').textContent, '0:01');
});
