// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Cameron Jago Lis Illustrates.
// Fill: closes small gaps in a drawing, runs under the line and can fill the same spot on several frames.
'use strict';
const WobbleFill = (() => {
  // How far every open pixel is from the nearest line, in pixels.
  function distances(open, w, h) {
    const d = new Float32Array(w * h), far = 1e6, slant = Math.SQRT2;
    for (let i = 0; i < d.length; i++) d[i] = open[i] ? far : 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (!d[i]) continue;
        if (x) d[i] = Math.min(d[i], d[i - 1] + 1);
        if (y) {
          d[i] = Math.min(d[i], d[i - w] + 1);
          if (x) d[i] = Math.min(d[i], d[i - w - 1] + slant);
          if (x < w - 1) d[i] = Math.min(d[i], d[i - w + 1] + slant);
        }
      }
    for (let y = h - 1; y >= 0; y--)
      for (let x = w - 1; x >= 0; x--) {
        const i = y * w + x;
        if (!d[i]) continue;
        if (x < w - 1) d[i] = Math.min(d[i], d[i + 1] + 1);
        if (y < h - 1) {
          d[i] = Math.min(d[i], d[i + w] + 1);
          if (x < w - 1) d[i] = Math.min(d[i], d[i + w + 1] + slant);
          if (x) d[i] = Math.min(d[i], d[i + w - 1] + slant);
        }
      }
    return d;
  }
  // Spreads labels outwards one ring at a time, only across open pixels.
  function spread(labels, open, w, h, queue, limit = Infinity) {
    for (let ring = 0; queue.length && ring < limit; ring++) {
      const next = [];
      for (const i of queue) {
        const x = i % w;
        for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
          if (j >= 0 && j < labels.length && open[j] && !labels[j]) {
            labels[j] = labels[i];
            next.push(j);
          }
      }
      queue = next;
    }
    return labels;
  }
  // open: 1 where paint may go. Returns 1 for each filled pixel.
  function region(open, w, h, start, gap = 0) {
    if (!open[start]) return new Uint8Array(w * h);
    if (gap > 0) {
      const d = distances(open, w, h), room = gap / 2 + 0.75, wide = d.map((v) => (v > room ? 1 : 0));
      // From a narrow spot, look for the nearest roomy part of the same shape first.
      let seed = wide[start] ? start : -1;
      if (seed < 0) {
        const seen = new Uint8Array(w * h);
        let ring = [start];
        seen[start] = 1;
        for (let n = 0; ring.length && seed < 0 && n < gap * 2; n++) {
          const next = [];
          for (const i of ring) {
            if (wide[i]) { seed = i; break; }
            const x = i % w;
            for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
              if (j >= 0 && j < seen.length && open[j] && !seen[j]) { seen[j] = 1; next.push(j); }
          }
          ring = next;
        }
      }
      if (seed >= 0) {
        const inside = new Int32Array(w * h);
        inside[seed] = 1;
        spread(inside, wide, w, h, [seed]);
        // Everything roomy that the paint could not reach pushes back, so a gap is split down its middle.
        const queue = [];
        for (let i = 0; i < inside.length; i++) if (wide[i]) { if (!inside[i]) inside[i] = 2; queue.push(i); }
        spread(inside, open, w, h, queue);
        if (inside[start] === 1) return Uint8Array.from(inside, (v) => (v === 1 ? 1 : 0));
      }
    }
    const plain = new Int32Array(w * h);
    plain[start] = 1;
    return Uint8Array.from(spread(plain, open, w, h, [start]));
  }
  function grow(mask, w, h, by) {
    if (!by) return mask;
    const away = distances(Uint8Array.from(mask, (v) => (v ? 0 : 1)), w, h);
    return Uint8Array.from(away, (v) => (v <= by ? 1 : 0));
  }
  return { distances, region, grow };
})();
if (typeof module !== 'undefined') module.exports = WobbleFill;
else {
  const fillSettings = { gap: 12, under: 2, similar: 13, frames: 'one' };

  const fillOn = async (index, p, inks) => {
    const layer = activeLayer(),
      source = fillReference === 'visible' ? renderFrame(index, 0, false) : renderLayer(index, project.activeLayer, 0),
      w = project.width,
      h = project.height,
      pixels = source.getContext('2d').getImageData(0, 0, w, h).data,
      start = Math.min(h - 1, Math.max(0, Math.floor(p.y))) * w + Math.min(w - 1, Math.max(0, Math.floor(p.x))),
      target = Array.from(pixels.slice(start * 4, start * 4 + 4)),
      near = (fillSettings.similar / 100) * 255 + 1,
      empty = target[3] < 16;
    if (target.every((v, i) => Math.abs(v - inks[i]) < 2)) return false;
    const open = new Uint8Array(w * h);
    for (let i = 0, k = 0; i < open.length; i++, k += 4)
      open[i] = empty
        ? pixels[k + 3] < 16 ? 1 : 0
        : Math.abs(pixels[k] - target[0]) < near && Math.abs(pixels[k + 1] - target[1]) < near && Math.abs(pixels[k + 2] - target[2]) < near && Math.abs(pixels[k + 3] - target[3]) < near ? 1 : 0;
    // Pixel art keeps its exact edges.
    const crisp = project.canvasMode === 'pixel' || project.renderStyle === 'pixel',
      mask = WobbleFill.grow(WobbleFill.region(open, w, h, start, crisp ? 0 : fillSettings.gap), w, h, crisp || layer.alphaLock ? 0 : fillSettings.under),
      out = new ImageData(w, h);
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < mask.length; i++)
      if (mask[i]) {
        out.data.set(inks, i * 4);
        const x = i % w, y = (i / w) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    if (x1 < 0) return false;
    const patch = makeCanvas(x1 - x0 + 1, y1 - y0 + 1);
    patch.getContext('2d').putImageData(out, -x0, -y0);
    const src = patch.toDataURL('image/png');
    await cacheImage(src);
    const op = { kind: 'image', src, x: x0, y: y0, w: patch.width, h: patch.height, opacity: 1, alphaLock: !!layer.alphaLock, selection: selection ? copy(selection.points) : undefined };
    // Paint in an empty area slides under the marks already there, so the line stays whole.
    if (empty && !layer.alphaLock) op.behind = true;
    project.frames[index].contents[project.activeLayer].push(op);
    return true;
  };
  let filling = false;
  floodFill = async function (p) {
    if (filling) return;
    filling = true;
    const inks = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)).concat(Math.round(opacity * 255)),
      owner = project,
      list = fillSettings.frames === 'all' ? frameSequence() : fillSettings.frames === 'selected' ? wobbleSelectedIndices() : [project.current];
    let done = 0;
    try {
      for (const i of [...new Set(list)]) {
        if (project !== owner) return;
        if (await fillOn(i, p, inks)) done++;
      }
      if (done) commit(done > 1 ? 'Filled on ' + done + ' frames' : 'Area filled');
    } finally {
      filling = false;
    }
  };
  for (const [id, key] of [['fillGap', 'gap'], ['fillUnder', 'under'], ['fillSimilar', 'similar']]) {
    const show = () => ($(id + 'Value').textContent = key === 'gap' && !fillSettings.gap ? 'Off' : fillSettings[key] + $(id + 'Value').dataset.after);
    $(id).value = fillSettings[key];
    $(id).oninput = (e) => { fillSettings[key] = +e.target.value; show(); };
    show();
  }
  $('fillFrames').onchange = (e) => (fillSettings.frames = e.target.value);
  window.JagoWobbleFill = { settings: fillSettings, at: (x, y) => floodFill({ x, y }) };
}
