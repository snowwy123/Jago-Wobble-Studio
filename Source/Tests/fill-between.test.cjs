// SPDX-License-Identifier: MIT
const assert = require('node:assert/strict'), { test } = require('node:test');
const Fill = require('../Browser/smart-fill.js'), Between = require('../Browser/inbetweens.js');

const room = (w, h, gap) => {
  const open = new Uint8Array(w * h).fill(1);
  for (let i = 10; i < 40; i++) { open[10 * w + i] = open[39 * w + i] = open[i * w + 10] = open[i * w + 39] = 0; }
  for (let i = 0; i < gap; i++) open[(20 + i) * w + 39] = 1;
  return open;
};
test('a fill stays inside a closed shape and leaks from an open one', () => {
  assert.equal(Fill.region(room(60, 60, 0), 60, 60, 25 * 60 + 25).reduce((a, b) => a + b), 28 * 28);
  assert.ok(Fill.region(room(60, 60, 6), 60, 60, 25 * 60 + 25).reduce((a, b) => a + b) > 2000);
});
test('closing gaps holds the paint in and still reaches the corners', () => {
  const out = Fill.region(room(60, 60, 6), 60, 60, 25 * 60 + 25, 8), n = out.reduce((a, b) => a + b);
  assert.ok(n >= 28 * 28 && n < 28 * 28 + 40, String(n));
  assert.equal(out[11 * 60 + 11], 1);
  assert.equal(out[2 * 60 + 2], 0);
});
test('a gap wider than the setting is left open, and narrow shapes still fill', () => {
  assert.ok(Fill.region(room(60, 60, 14), 60, 60, 25 * 60 + 25, 8).reduce((a, b) => a + b) > 2000);
  const thin = new Uint8Array(400); for (let x = 2; x < 18; x++) thin[10 * 20 + x] = 1;
  assert.equal(Fill.region(thin, 20, 20, 10 * 20 + 5, 20).reduce((a, b) => a + b), 16);
});
test('paint spreads under the line by the chosen amount', () => {
  const dot = new Uint8Array(400); dot[210] = 1;
  assert.equal(Fill.grow(dot, 20, 20, 1).reduce((a, b) => a + b), 5);
});
const stroke = (points, more = {}) => ({ kind: 'stroke', tool: 'pen', color: '#000000', size: 8, opacity: 1, pressure: false, animate: true, mirror: false, seed: 5, points: points.map(([x, y]) => ({ x, y, p: 0.5 })), ...more });
const arm = (deg) => stroke(Array.from({ length: 11 }, (_, i) => [100 + i * 10 * Math.cos((deg * Math.PI) / 180), 100 + i * 10 * Math.sin((deg * Math.PI) / 180)]));
test('a swinging arm keeps its length on the way', () => {
  const [m] = Between.between([arm(0)], [arm(90)], 0.5), a = m.points[0], b = m.points.at(-1);
  assert.ok(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - 100) < 1);
  assert.ok(Math.abs(Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 4) < 0.02);
});
test('marks pair by place when their order differs, and loners swap halfway', () => {
  const at = (x, c = '#000000') => stroke([[x, 10], [x + 20, 10]], { color: c }), a = [at(0), at(300)], b = [at(310), at(5), at(600, '#ff0000')];
  assert.deepEqual(Between.pairs(a, b).sort(), [[-1, 2], [0, 1], [1, 0]]);
  assert.equal(Between.between(a, b, 0.25).length, 2);
  assert.equal(Between.between(a, b, 0.75).length, 3);
});
test('a loop drawn the other way round does not turn inside out', () => {
  const ring = (n, way, from) => stroke(Array.from({ length: n + 1 }, (_, i) => { const t = from + (way * i * 2 * Math.PI) / n; return [200 + 50 * Math.cos(t), 200 + 50 * Math.sin(t)]; }));
  const [m] = Between.between([ring(40, 1, 0)], [ring(30, -1, 2)], 0.5);
  for (const p of m.points) assert.ok(Math.abs(Math.hypot(p.x - 200, p.y - 200) - 50) < 4);
});
test('colour, size and shape corners move evenly', () => {
  const [m] = Between.between([stroke([[0, 0], [10, 10]], { tool: 'rect', size: 4 })], [stroke([[100, 0], [130, 30]], { tool: 'rect', size: 8, color: '#ffffff' })], 0.5);
  assert.equal(m.color, '#808080'); assert.equal(m.size, 6); assert.deepEqual(m.points.map((p) => [p.x, p.y]), [[50, 0], [70, 20]]);
});
