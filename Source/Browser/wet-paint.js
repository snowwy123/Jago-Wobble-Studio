// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Cameron Jago Lis Illustrates.
// Wet paint and smudge: bristles that pick up the colour already on the layer, carry it along and mix it as pigment.
'use strict';
const wetTips = { wetpaint: 'Wet paint', smudge: 'Smudge' };
flowTips.push(...Object.keys(wetTips));
builtinTips.push(...Object.keys(wetTips));
Object.assign(tipNames, wetTips);
Object.assign(sketchSizes, { wetpaint: 46, smudge: 46 });
// What the stroke is being painted over. The layer sets it just before it draws a stroke.
let paintUnder = null;
const wetExtrasBefore = drawWithExtras;
drawWithExtras = function (c, op, tick, cell = 1) {
  if (!wetTips[op.brush?.tip] || op.tool !== 'stamp') return wetExtrasBefore(c, op, tick, cell);
  const before = paintUnder;
  paintUnder = c.canvas;
  try {
    return wetExtrasBefore(c, op, tick, cell);
  } finally {
    paintUnder = before;
  }
};

// Paint takes light away, so colours multiply more than they average: blue and yellow make green, not grey.
// Kept as logarithms in tables, so mixing is a plain blend and a page full of strokes can still wobble.
const inkDepth = Float32Array.from({ length: 256 }, (_, i) => Math.log(Math.pow(i / 255, 2.2) * 0.985 + 0.015)),
  inkFloor = inkDepth[0],
  inkSteps = 2047,
  inkColour = Float32Array.from({ length: inkSteps + 1 }, (_, i) => 255 * Math.pow(Math.max(0, (Math.exp(inkFloor * (1 - i / inkSteps)) - 0.015) / 0.985), 1 / 2.2)),
  fromDepth = (v) => inkColour[v >= 0 ? inkSteps : v <= inkFloor ? 0 : ((1 - v / inkFloor) * inkSteps + 0.5) | 0];

function drawWetPaint(c, op, paths, settings, cell) {
  const size = Math.max(2, op.size / cell),
    smudge = settings.tip === 'smudge',
    load = settings.density ?? 0.5,
    step = Math.max(1, size * 0.035),
    list = stampPositions({ ...op, brush: { ...settings, mode: 'continuous', spacing: step / size } }, paths);
  if (!list.length) return;
  const reach = size * 0.95 + 3,
    x0 = Math.max(0, Math.floor(list.reduce((n, p) => Math.min(n, p.x), Infinity) / cell - reach)),
    y0 = Math.max(0, Math.floor(list.reduce((n, p) => Math.min(n, p.y), Infinity) / cell - reach)),
    x1 = Math.min(c.canvas.width, Math.ceil(list.reduce((n, p) => Math.max(n, p.x), -Infinity) / cell + reach)),
    y1 = Math.min(c.canvas.height, Math.ceil(list.reduce((n, p) => Math.max(n, p.y), -Infinity) / cell + reach)),
    w = x1 - x0,
    h = y1 - y0;
  if (w < 1 || h < 1) return;
  const copyOf = makeCanvas(w, h),
    cc = copyOf.getContext('2d', { willReadFrequently: true });
  if (paintUnder) cc.drawImage(paintUnder, -x0, -y0);
  const image = cc.getImageData(0, 0, w, h),
    d = image.data,
    // Wet paint only picks up what lay there before this stroke, and less each time it is lifted. Smudge drags whatever is there now.
    base = smudge ? d : d.slice(),
    lifted = new Float32Array(w * h),
    cover = new Float32Array(w * h),
    count = Math.round(clamp(size * 2.4, 10, 420)),
    own = [1, 3, 5].map((i) => smudge ? 0 : inkDepth[parseInt(op.color.slice(i, i + 2), 16)]),
    bristles = Array.from({ length: count }, (_, i) => {
      const far = Math.sqrt((i + 0.5) / count),
        turn = i * 2.399963 + op.seed,
        full = smudge ? 0 : (0.25 + load * 1.1) * (0.7 + random(op.seed + i * 53) * 0.6);
      return { x: Math.cos(turn) * far, y: Math.sin(turn) * far, far, full, amount: full, r: own[0], g: own[1], b: own[2], ridge: smudge ? 0 : (random(op.seed + i * 911) - 0.5) * (0.1 + settings.variation * 0.5) };
    }),
    grip = smudge ? 0.12 + (1 - load) * 0.3 : 0.005 + (1 - load) * 0.018,
    dot = Math.max(0.75, size * 0.034),
    pad = Math.ceil(dot),
    outside = (dot + 0.5) ** 2,
    inside = Math.max(0, dot - 0.5) ** 2;
  for (const [k, p] of list.entries()) {
    const wide = size * 0.5 * (op.pressure ? 0.3 + p.p * 1.4 : 1),
      px = p.x / cell - x0,
      py = p.y / cell - y0;
    for (let i = 0; i < count; i++) {
      const q = bristles[i];
      const x = px + q.x * wide,
        y = py + q.y * wide,
        cx = Math.floor(x),
        cy = Math.floor(y);
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) continue;
      const at = (cy * w + cx) * 4,
        there = d[at + 3] / 255;
      // Take a little of what is there.
      const spot = cy * w + cx,
        take = grip * (base[at + 3] / 255) * (k ? 1 : 3) * (smudge ? 1 - cover[spot] * 0.6 : 1 - lifted[spot]),
        whole = q.amount + take,
        share = whole > 0.0001 ? take / whole : 0,
        ur = inkDepth[d[at]],
        ug = inkDepth[d[at + 1]],
        ub = inkDepth[d[at + 2]];
      if (share) {
        lifted[spot] += (1 - lifted[spot]) * 0.07;
        q.r += (inkDepth[base[at]] - q.r) * share;
        q.g += (inkDepth[base[at + 1]] - q.g) * share;
        q.b += (inkDepth[base[at + 2]] - q.b) * share;
      }
      q.amount = Math.min(1.5, whole);
      // Then leave some behind. A drying brush skips, most at its edge.
      const give = clamp(q.amount * (smudge ? 0.9 : 1.15), 0, 0.96) * (q.far > 0.86 ? 0.72 : 1),
        dry = clamp((0.42 - q.amount) * 2, 0, 0.9),
        skip = dry && flowNoise(k * step * 0.05 + i * 3.7, op.seed + i * 37) < dry;
      q.amount *= 1 - (smudge ? grip * 0.9 : Math.min(0.2, step / (size * (3.5 + load * load * 42))));
      if (skip || give < 0.02) continue;
      const lift = q.ridge,
        over = 1 - (1 - give) * there,
        mr = fromDepth(ur + (q.r - ur) * over + lift),
        mg = fromDepth(ug + (q.g - ug) * over + lift),
        mb = fromDepth(ub + (q.b - ub) * over + lift);
      for (let yy = Math.max(0, cy - pad); yy <= Math.min(h - 1, cy + pad); yy++)
        for (let xx = Math.max(0, cx - pad); xx <= Math.min(w - 1, cx + pad); xx++) {
          const far = (xx + 0.5 - x) ** 2 + (yy + 0.5 - y) ** 2;
          if (far >= outside) continue;
          const edge = (far <= inside ? 1 : dot + 0.5 - Math.sqrt(far)) * (there ? 1 : give);
          const j = yy * w + xx,
            o = j * 4,
            a = d[o + 3] / 255,
            total = a + edge * (1 - a),
            part = edge / total;
          d[o] += (mr - d[o]) * part;
          d[o + 1] += (mg - d[o + 1]) * part;
          d[o + 2] += (mb - d[o + 2]) * part;
          d[o + 3] = total * 255;
          cover[j] += (1 - cover[j]) * edge;
        }
    }
  }
  for (let i = 0; i < cover.length; i++) d[i * 4 + 3] *= Math.min(1, cover[i] * 1.04);
  cc.putImageData(image, 0, 0);
  c.drawImage(copyOf, x0, y0);
}
const wetFlowBefore = drawFlow;
drawFlow = function (c, op, paths, settings, cell) {
  return wetTips[settings.tip] ? drawWetPaint(c, op, paths, settings, cell) : wetFlowBefore(c, op, paths, settings, cell);
};
