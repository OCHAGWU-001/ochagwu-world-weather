// Live server sync policy: fresh vs stale, triggers, API backoff.
'use strict';
const assert = require('assert');
const W = require('../weather-core.js');
const now = Date.parse('2026-12-25T20:44:00Z');
const fresh = { fetchedAt: new Date(now - 5 * 60000).toISOString() };
const old = { fetchedAt: new Date(now - 16 * 60000).toISOString() };
assert.strictEqual(W.SYNC_INTERVAL_MS, 10 * 60 * 1000, 'exact 10-minute sync interval');
assert.strictEqual(W.syncState(fresh, { nowMs: now }).stale, false);
assert.ok(/Synced 20:39/.test(W.syncState(fresh, { nowMs: now }).label));
assert.strictEqual(W.syncState(old, { nowMs: now }).stale, true, 'old cache is stale');
assert.ok(/Stale saved data/.test(W.syncState(old, { nowMs: now }).label));
assert.strictEqual(W.syncState({}, { nowMs: now }).stale, true, 'unknown save time never current');
assert.strictEqual(W.syncState(fresh, { nowMs: now, failed: true }).stale, true, 'failed sync labels cache stale');
assert.ok(/Syncing with server/.test(W.syncState(old, { nowMs: now, syncing: true }).label));
assert.strictEqual(W.shouldSync(0, now, 'periodic'), true);
assert.strictEqual(W.shouldSync(now - 9 * 60000, now, 'periodic'), false);
assert.strictEqual(W.shouldSync(now - 10 * 60000, now, 'periodic'), true);
assert.strictEqual(W.shouldSync(now - 30000, now, 'focus'), false, 'alt-tab does not hammer API');
assert.strictEqual(W.shouldSync(now - 60000, now, 'focus'), true);
assert.strictEqual(W.shouldSync(now - 1000, now, 'location'), true);
assert.strictEqual(W.shouldSync(now - 1000, now, 'online'), true);
assert.strictEqual(W.syncBackoffMs(1), 60000);
assert.strictEqual(W.syncBackoffMs(2), 120000);
assert.strictEqual(W.syncBackoffMs(3), 300000);
assert.strictEqual(W.syncBackoffMs(9), 600000);
assert.strictEqual(W.syncBackoffMs(1, 900), 900000, 'Retry-After respected');
assert.strictEqual(W.syncBackoffMs(1, 99999), 1800000, 'Retry-After capped');
// Widget and full app share fetchedAt/stale/syncing metadata.
const f = { city: { name: 'Bauchi', country: 'Nigeria' }, fetchedAt: old.fetchedAt,
  current: { time: '2026-12-25T21:30', temp: 24, feelsLike: 24, code: 0, isDay: 0 },
  daily: [{ max: 30, min: 18, rainChance: 0 }], hourly: [] };
const meta = W.syncState(f, { nowMs: now, failed: true });
const s = W.widgetSummary(f, 'C', meta);
assert.strictEqual(s.stale, true);
assert.strictEqual(s.fetchedAt, old.fetchedAt);
assert.ok(/Stale saved data/.test(s.syncLabel));
console.log('sync/stale/refresh tests passed');
