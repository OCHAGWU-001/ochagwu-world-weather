// Edge tests: non-finite temperatures must never display as Infinity.
const assert = require('assert');
const W = require('../weather-core.js');
assert.strictEqual(W.fmtTemp(Infinity, 'C'), '—');
assert.strictEqual(W.fmtTemp(-Infinity, 'F'), '—');
assert.strictEqual(W.fmtTemp1(Infinity, 'C'), '—');
assert.strictEqual(W.fmtDiff(Infinity, 'F'), '—');
assert.strictEqual(W.fmtTemp('30', 'C'), '—');
assert.strictEqual(W.fmtTemp(30, 'C'), '30°C');
console.log('6 temperature edge tests passed');
