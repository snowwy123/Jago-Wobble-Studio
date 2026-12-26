// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Cameron Jago Lis Illustrates.
// Wet ink and dry marker: drawn along the whole stroke, so ink pools at the ends and a marker runs out.
'use strict';
const flowTips = ['wetink', 'drymarker'];
builtinTips.push(...flowTips);
Object.assign(tipNames, { wetink: 'Wet ink', drymarker: 'Dry marker' });

// Smooth noise along a line, the same every time for one stroke.
function flowNoise(at, seed) {
  const i = Math.floor(at),
    f = at - i,
    s = f * f * (3 - 2 * f);
  return random(seed + i * 131) * (1 - s) + random(seed + (i + 1) * 131) * s;
}

function drawFlow(c, op, paths, settings, cell) {
  const hard = cell > 1 || project.canvasMode === 'pixel',
    list = stampPositions({ ...op, brush: { ...settings, mode: 'continuous', spacing: settings.tip === 'wetink' ? 0.07 : 0.1 } }, paths),
    size = Math.max(1, op.size / cell),
    load = settings.density ?? 0.5,
    width = (p) => (op.pressure ? 0.3 + p.p * 1.4 : 1);
  c.save();
  c.fillStyle = c.strokeStyle = op.color;
  if (settings.tip === 'wetink') {
    // A dab every few hundredths of the width, swelling and thinning, with a pool where the pen lands and lifts.
    const step = 0.07,
      total = list.length * step,
      edge = [];
    c.beginPath();
    for (const [k, p] of list.entries()) {
      const along = k * step,
        pool = Math.exp(-along * 1.6) + Math.exp(-(total - along) * 1.6),
        swell = 1 + (flowNoise(along * 0.45, op.seed) - 0.5) * (0.25 + settings.variation * 1.4) + pool * load * 0.22,
        r = Math.max(hard ? 0.5 : 0.35, (size * 0.42 * swell * width(p))),
        x = p.x / cell,
        y = p.y / cell;
      if (hard) {
        for (let dy = -Math.ceil(r); dy <= r; dy++) {
          const w = Math.sqrt(Math.max(0, r * r - dy * dy));
          c.rect(Math.round(x - w), Math.round(y + dy), Math.max(1, Math.round(w * 2)), 1);
        }
      } else {
        c.moveTo(x + r, y);
        c.arc(x, y, r, 0, Math.PI * 2);
      }
      // Ink creeps outwards in small soft bumps, so no two edges are alike.
      for (const side of [0, 1]) {
        const q = op.seed + k * 71 + side * 9001;
        if (random(q) > 0.3 + load * 0.55) continue;
        const a = random(q + 5) * Math.PI * 2,
          bump = size * (0.025 + random(q + 11) ** 2 * (0.05 + load * 0.09));
        edge.push([x + Math.cos(a) * (r - bump * 0.35), y + Math.sin(a) * (r - bump * 0.35), bump]);
      }
    }
    c.fill('nonzero');
    for (const [x, y, bump] of edge) {
      if (hard) {
        if (bump > 0.45) c.fillRect(Math.round(x), Math.round(y), 1, 1);
        continue;
      }
      c.beginPath();
      c.arc(x, y, bump, 0, Math.PI * 2);
      c.fill();
    }
    if (!hard && size > 5) rimInk(c, list, size, cell, load, restLength(op, settings));
  } else {
    // A chisel nib made of bristles. Each one skips more as the stroke uses up its ink.
    const n = Math.max(3, Math.min(72, Math.round(size / (hard ? 0.8 : 1)))),
      slant = ((settings.rotation - 38) * Math.PI) / 180,
      thick = (size / n) * 1.5,
      life = 10 + load * load * 90;
    c.lineCap = 'butt';
    c.lineJoin = 'round';
    c.lineWidth = Math.max(0.7, thick);
    for (let b = 0; b < n; b++) {
      const side = (b + 0.5) / n - 0.5 + (random(op.seed + b * 17) - 0.5) * 0.03,
        weak = random(op.seed + b * 911) ** 2 * 0.5 + (Math.abs(side) > 0.44 ? 0.18 : 0);
      let drawing = false;
      c.beginPath();
      for (const [k, p] of list.entries()) {
        const along = k * 0.1,
          angle = settings.follow ? p.angle + Math.PI / 2 : slant,
          d = side * size * width(p),
          // The nib has some depth of its own, so a stroke along its edge is thin, never a hair.
          deep = settings.follow ? 0 : (random(op.seed + b * 401) - 0.5) * size * 0.17 * width(p),
          x = p.x / cell + Math.cos(angle) * d - Math.sin(angle) * deep,
          y = p.y / cell + Math.sin(angle) * d + Math.cos(angle) * deep,
          dry = Math.min(0.93, 0.1 + weak * (1.3 - load) + (along / life) * 0.75),
          wet = flowNoise(along * 1.1 + b * 7.3, op.seed + b * 31) * 0.6 + flowNoise(along * 3.7, op.seed + b * 57 + 9) * 0.4 > dry * 0.86;
        if (hard) {
          if (wet || list.length === 1) c.rect(Math.round(x), Math.round(y), 1, 1);
          continue;
        }
        if (wet) drawing ? c.lineTo(x, y) : c.moveTo(x, y);
        if (list.length === 1) c.rect(x - thick * 0.75, y - size * 0.09, thick * 1.5, size * 0.18);
        drawing = wet;
      }
      hard || list.length === 1 ? c.fill() : c.stroke();
    }
    if (!hard) {
      // Overlapping bristles are a flat, slightly see-through colour, the way a marker dries.
      c.globalCompositeOperation = 'destination-in';
      c.globalAlpha = 0.9;
      c.fillStyle = '#000';
      const a = strokeArea;
      if (a) c.fillRect(Math.floor(a.x0), Math.floor(a.y0), Math.ceil(a.x1 - a.x0) + 2, Math.ceil(a.y1 - a.y0) + 2);
      else c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    }
  }
  c.restore();
}

// A wobble changes how long a line is. Blots are placed by its length at rest, so they stay put while it moves.
function restLength(op, settings) {
  if (!op.animate && !op.motion) return undefined;
  const still = { ...op, animate: false, motion: undefined, brush: { ...settings, mode: 'continuous', spacing: 0.07 } };
  return stampPositions(still, pathPoints(still, 0)).length;
}

// Colour gathers at the edge of a wet stroke as it dries.
function rimInk(c, list, size, cell, load, rest = list.length) {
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
  const pad = size * 1.6 + 4;
  x0 = Math.max(0, Math.floor(x0 - pad));
  y0 = Math.max(0, Math.floor(y0 - pad));
  x1 = Math.min(c.canvas.width, Math.ceil(x1 + pad));
  y1 = Math.min(c.canvas.height, Math.ceil(y1 + pad));
  const w = x1 - x0,
    h = y1 - y0;
  if (w < 1 || h < 1) return;
  const body = makeCanvas(w, h),
    rim = makeCanvas(w, h),
    bc = body.getContext('2d'),
    rc = rim.getContext('2d');
  bc.drawImage(c.canvas, -x0, -y0);
  rc.drawImage(body, 0, 0);
  rc.globalCompositeOperation = 'destination-out';
  rc.filter = 'blur(' + Math.max(1, size * 0.09).toFixed(2) + 'px)';
  rc.drawImage(body, 0, 0);
  rc.filter = 'none';
  c.save();
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;
  c.clearRect(x0, y0, w, h);
  c.globalAlpha = 0.5 + load * 0.25;
  c.drawImage(body, x0, y0);
  // Uneven washes inside the stroke, a little deeper wherever ink settled.
  const wash = makeCanvas(w, h),
    wc = wash.getContext('2d');
  for (let k = 0; k < list.length; k += 6) {
    if (random(k * 97 + rest) > 0.45) continue;
    const p = list[k],
      r = size * (0.25 + random(k * 61) * 0.45),
      x = p.x / cell - x0 + (random(k * 13) - 0.5) * size * 0.6,
      y = p.y / cell - y0 + (random(k * 29) - 0.5) * size * 0.6,
      g = wc.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    wc.fillStyle = g;
    wc.fillRect(x - r, y - r, r * 2, r * 2);
  }
  wc.globalCompositeOperation = 'source-in';
  wc.drawImage(body, 0, 0);
  c.globalAlpha = 0.55;
  c.drawImage(wash, x0, y0);
  c.globalAlpha = 1;
  c.drawImage(rim, x0, y0);
  c.drawImage(rim, x0, y0);
  c.restore();
}
