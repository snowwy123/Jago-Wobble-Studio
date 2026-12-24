// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Cameron Jago Lis Illustrates.
// Ink line, soft pencil and charcoal: the everyday drawing tools. Each follows the whole stroke, like the flow brushes.
'use strict';
const sketchTips = { inkline: 'Ink line', softpencil: 'Soft pencil', charcoal: 'Charcoal' },
  sketchSizes = { inkline: 18, softpencil: 14, charcoal: 48 };
flowTips.push(...Object.keys(sketchTips));
builtinTips.push(...Object.keys(sketchTips));
Object.assign(tipNames, sketchTips);

// Paper tooth as heights from 0 to 1, tiled so it joins across the page and stays still while a line wobbles over it.
const toothCache = new Map();
function paperTooth(kind) {
  if (toothCache.has(kind)) return toothCache.get(kind);
  const n = 256,
    noise = (seed, r) => {
      let a = Float32Array.from({ length: n * n }, (_, i) => random(seed + i * 7));
      for (let pass = 0; pass < (kind === 'charcoal' ? 4 : 2); pass++) {
        const [dx, dy] = pass % 2 ? [0, 1] : [1, 0],
          b = new Float32Array(n * n);
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            let sum = 0;
            for (let k = -r; k <= r; k++) sum += a[((y + dy * k + n) % n) * n + ((x + dx * k + n) % n)];
            b[y * n + x] = sum / (2 * r + 1);
          }
        a = b;
      }
      let sd = 0;
      for (const v of a) sd += (v - 0.5) ** 2;
      sd = Math.sqrt(sd / a.length);
      return a.map((v) => (v - 0.5) / sd);
    },
    parts = kind === 'charcoal' ? [[311, 1, 0.75], [977, 3, 0.55], [1553, 9, 0.35]] : [[311, 1, 0.9], [977, 2, 0.35]],
    layers = parts.map(([seed, r, weight]) => [noise(seed, r), weight]),
    sum = Float32Array.from({ length: n * n }, (_, i) => layers.reduce((t, [a, w]) => t + a[i] * w, 0)),
    order = Array.from(sum.keys()).sort((i, j) => sum[i] - sum[j]),
    height = new Float32Array(n * n);
  order.forEach((i, rank) => (height[i] = rank / (n * n)));
  toothCache.set(kind, height);
  return height;
}

const flowDrawBefore = drawFlow;
drawFlow = function (c, op, paths, settings, cell) {
  if (!sketchTips[settings.tip]) return flowDrawBefore(c, op, paths, settings, cell);
  const hard = cell > 1 || project.canvasMode === 'pixel',
    ink = settings.tip === 'inkline',
    step = ink ? 0.06 : 0.05,
    list = stampPositions({ ...op, brush: { ...settings, mode: 'continuous', spacing: step } }, paths),
    size = Math.max(1, op.size / cell),
    load = settings.density ?? 0.5,
    total = (list.length - 1) * step,
    width = (p) => (op.pressure ? 0.25 + p.p * 1.5 : 1);
  c.save();
  c.fillStyle = op.color;
  if (ink) {
    // A brush pen: fine where it lands and lifts, fuller across the nib than along it.
    const reach = Math.max(0.5, Math.min(total / 2, 1.2 + (1 - load) * 7)),
      radius = (p, k) => {
        const along = k * step,
          end = Math.min(1, Math.min(along, total - along) / reach),
          taper = total < 0.4 ? 0.8 : 0.1 + 0.9 * Math.sin((end * Math.PI) / 2) ** 0.8,
          nib = 0.8 + 0.2 * Math.abs(Math.sin(p.angle + Math.PI / 5)),
          swell = 1 + (flowNoise(along * 0.3, op.seed) - 0.5) * settings.variation * 1.6;
        return Math.max(hard ? 0.5 : 0.3, size * 0.5 * taper * nib * swell * width(p));
      };
    c.beginPath();
    for (const [k, p] of list.entries()) {
      const r = radius(p, k),
        x = p.x / cell,
        y = p.y / cell;
      if (hard) {
        for (let dy = -Math.floor(r); dy <= r; dy++) {
          const w = Math.sqrt(Math.max(0, r * r - dy * dy));
          c.rect(Math.round(x - w), Math.round(y + dy), Math.max(1, Math.round(w * 2)), 1);
        }
      } else {
        c.moveTo(x + r, y);
        c.arc(x, y, r, 0, Math.PI * 2);
      }
    }
    c.fill('nonzero');
    c.restore();
    return;
  }
  // Dry colour: how hard each point is pressed, against the height of the paper there. Only the raised tooth takes a light touch.
  const coal = settings.tip === 'charcoal',
    slant = ((settings.rotation - 38) * Math.PI) / 180,
    long = Math.max(0.75, size * (coal ? 0.5 : 0.34)),
    short = coal ? Math.max(0.75, size * 0.2) : long,
    W = c.canvas.width,
    H = c.canvas.height,
    pad = Math.ceil(long * 1.8 + 3);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const p of list) {
    x0 = Math.min(x0, p.x / cell);
    y0 = Math.min(y0, p.y / cell);
    x1 = Math.max(x1, p.x / cell);
    y1 = Math.max(y1, p.y / cell);
  }
  x0 = Math.max(0, Math.floor(x0 - pad));
  y0 = Math.max(0, Math.floor(y0 - pad));
  x1 = Math.min(W, Math.ceil(x1 + pad));
  y1 = Math.min(H, Math.ceil(y1 + pad));
  const w = x1 - x0,
    h = y1 - y0;
  if (w < 1 || h < 1) return void c.restore();
  const press = new Float32Array(w * h),
    grooves = Float32Array.from({ length: 65 }, (_, i) => 0.7 + 0.6 * flowNoise((i / 64) * Math.max(3, size / 5), op.seed + 77));
  for (const [k, p] of list.entries()) {
    const along = k * step,
      near = Math.min(along, total - along),
      drift = 0.82 + 0.36 * flowNoise(along * 0.45, op.seed),
      lift = total < 0.4 ? 1 : coal ? 0.75 + 0.25 * Math.min(1, near / 0.6) : 0.6 + 0.4 * Math.min(1, near / 1.8),
      hardness = drift * lift * (op.pressure ? 0.45 + p.p * 0.9 : 1),
      grow = width(p) * (coal || total < 0.4 ? 1 : 0.7 + 0.3 * Math.min(1, near / 1.5)) * (1 + (flowNoise(along * 0.9, op.seed + 13) - 0.5) * settings.variation),
      a = coal ? (settings.follow ? p.angle + Math.PI / 2 : slant) : 0,
      ca = Math.cos(a),
      sa = Math.sin(a),
      rl = Math.max(0.6, long * grow),
      rs = Math.max(0.6, short * grow),
      cx = p.x / cell - x0,
      cy = p.y / cell - y0,
      R = Math.ceil(Math.max(rl, rs) + 1);
    for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(h, cy + R); y++)
      for (let x = Math.max(0, Math.floor(cx - R)); x < Math.min(w, cx + R); x++) {
        const dx = x + 0.5 - cx,
          dy = y + 0.5 - cy,
          u = (dx * ca + dy * sa) / rl,
          v = (dy * ca - dx * sa) / rs,
          q = u * u + v * v;
        if (q >= 1) continue;
        const body = coal ? Math.min(1, (1 - q) * 3.2) * grooves[Math.round((u + 1) * 32)] : Math.min(1, (1 - q) * 1.7),
          value = body * hardness,
          i = y * w + x;
        if (value > press[i]) press[i] = value;
      }
  }
  const tooth = paperTooth(settings.tip),
    image = c.createImageData(w, h),
    [r, g, b] = [1, 3, 5].map((i) => parseInt(op.color.slice(i, i + 2), 16)),
    reach = coal ? 0.34 + load * 0.92 : 0.72 + load * 0.96,
    crisp = coal ? 3.4 : 1.25,
    top = coal ? 0.96 : 0.86;
  for (let i = 0; i < w * h; i++) {
    if (!press[i]) continue;
    const x = (i % w) + x0,
      y = Math.floor(i / w) + y0,
      take = Math.min(1, (press[i] * reach - tooth[(y % 256) * 256 + (x % 256)]) * crisp + 0.12);
    if (take <= 0) continue;
    image.data[i * 4] = r;
    image.data[i * 4 + 1] = g;
    image.data[i * 4 + 2] = b;
    // Pixel drawings keep whole pixels: a grain either prints or it doesn't.
    image.data[i * 4 + 3] = hard ? (take > 0.45 ? 255 : 0) : Math.round(255 * top * take);
  }
  c.putImageData(image, x0, y0);
  c.restore();
};
