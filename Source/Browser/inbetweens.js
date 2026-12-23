// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Cameron Jago Lis Illustrates.
// Draws the frames between two drawings. Every new frame is made of ordinary, editable marks.
'use strict';
const WobbleBetween = (() => {
  const twoPoint = ['line', 'rect', 'ellipse', 'triangle', 'hexagon', 'diamond', 'star', 'heart'];
  const mix = (a, b, t) => a + (b - a) * t;
  const eases = {
    even: (t) => t,
    in: (t) => t * t,
    out: (t) => 1 - (1 - t) * (1 - t),
    both: (t) => t * t * (3 - 2 * t),
    snap: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
  };
  const length = (ps) => ps.reduce((n, p, i) => (i ? n + Math.hypot(p.x - ps[i - 1].x, p.y - ps[i - 1].y) : 0), 0);
  function resample(ps, n) {
    if (ps.length < 2) return Array.from({ length: n }, () => ({ ...ps[0] }));
    const at = [0];
    for (let i = 1; i < ps.length; i++) at.push(at[i - 1] + Math.hypot(ps[i].x - ps[i - 1].x, ps[i].y - ps[i - 1].y));
    const total = at.at(-1), out = [];
    if (!total) return Array.from({ length: n }, () => ({ ...ps[0] }));
    let k = 1;
    for (let i = 0; i < n; i++) {
      const d = (total * i) / (n - 1 || 1);
      while (k < ps.length - 1 && at[k] < d) k++;
      const span = at[k] - at[k - 1], t = span ? Math.min(1, Math.max(0, (d - at[k - 1]) / span)) : 0, a = ps[k - 1], b = ps[k];
      out.push({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), p: mix(a.p, b.p, t) });
    }
    return out;
  }
  const middle = (ps) => ({ x: ps.reduce((n, p) => n + p.x, 0) / ps.length, y: ps.reduce((n, p) => n + p.y, 0) / ps.length });
  const apart = (a, b) => a.reduce((n, p, i) => n + (p.x - b[i].x) ** 2 + (p.y - b[i].y) ** 2, 0);
  // The turn and growth that best carries a onto b, so a swinging arm keeps its length on the way.
  function carry(a, b) {
    const m = middle(a), n = middle(b);
    let re = 0, im = 0, size = 0;
    a.forEach((p, i) => {
      const ax = p.x - m.x, ay = p.y - m.y, bx = b[i].x - n.x, by = b[i].y - n.y;
      re += ax * bx + ay * by;
      im += ax * by - ay * bx;
      size += ax * ax + ay * ay;
    });
    const scale = size > 1e-6 ? Math.hypot(re, im) / size : 1, sizeB = b.reduce((s, p) => s + (p.x - n.x) ** 2 + (p.y - n.y) ** 2, 0);
    // Trust it only when the two shapes really do match after turning.
    const fit = size > 1e-6 && sizeB > 1e-6 ? Math.hypot(re, im) / Math.sqrt(size * sizeB) : 0;
    return fit > 0.75 && scale > 0.05 ? { m, n, angle: Math.atan2(im, re), scale } : { m, n, angle: 0, scale: 1 };
  }
  function points(a, b, t) {
    const n = Math.max(2, Math.min(600, Math.max(a.length, b.length)));
    if (a.length === 1 && b.length === 1) return [{ x: mix(a[0].x, b[0].x, t), y: mix(a[0].y, b[0].y, t), p: mix(a[0].p, b[0].p, t) }];
    let from = resample(a, n), to = resample(b, n);
    const long = Math.max(length(a), length(b)), shut = (ps) => Math.hypot(ps[0].x - ps.at(-1).x, ps[0].y - ps.at(-1).y) < long * 0.08;
    const centre = (ps) => { const c = middle(ps); return ps.map((p) => ({ x: p.x - c.x, y: p.y - c.y })); };
    const flat = centre(from);
    if (long && shut(a) && shut(b) && n > 7) {
      // Loops may start anywhere and run either way round.
      let best = Infinity, pick = to;
      for (const way of [to, [...to].reverse()])
        for (let s = 0; s < n; s += Math.max(1, Math.floor(n / 48))) {
          const turned = way.slice(s).concat(way.slice(0, s)), d = apart(flat, centre(turned));
          if (d < best) { best = d; pick = turned; }
        }
      to = pick;
    } else {
      const back = [...to].reverse();
      if (apart(from, back) < apart(from, to) * 0.6) to = back;
    }
    const c = carry(from, to), cos = Math.cos(-c.angle) / c.scale, sin = Math.sin(-c.angle) / c.scale,
      turn = c.angle * t, scale = Math.pow(c.scale, t), cx = mix(c.m.x, c.n.x, t), cy = mix(c.m.y, c.n.y, t), C = Math.cos(turn) * scale, S = Math.sin(turn) * scale;
    return from.map((p, i) => {
      const ax = p.x - c.m.x, ay = p.y - c.m.y, dx = to[i].x - c.n.x, dy = to[i].y - c.n.y,
        x = mix(ax, dx * cos - dy * sin, t), y = mix(ay, dx * sin + dy * cos, t);
      return { x: cx + x * C - y * S, y: cy + x * S + y * C, p: Math.min(1, Math.max(0, mix(p.p, to[i].p, t))) };
    });
  }
  const hex = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), t)).toString(16).padStart(2, '0')).join('');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const family = (op) => op.kind + ':' + (op.kind === 'stroke' ? op.tool + (op.tool === 'stamp' ? ':' + op.brush?.tip : '') + (op.filled ? ':filled' : '') + (op.composite || '') : op.kind === 'image' ? (op.composite || '') : op.ops.length);
  function mark(a, b, t) {
    const out = clone(t < 0.5 ? a : b);
    if (a.kind === 'image') {
      for (const k of ['x', 'y', 'w', 'h']) out[k] = mix(a[k], b[k], t);
      out.opacity = mix(a.opacity ?? 1, b.opacity ?? 1, t);
      return out;
    }
    if (a.kind === 'group') {
      out.transform = a.transform.map((v, i) => mix(v, b.transform[i], t));
      if (a.clip?.length === b.clip?.length) out.clip = a.clip.map((p, i) => ({ ...p, x: mix(p.x, b.clip[i].x, t), y: mix(p.y, b.clip[i].y, t) }));
      out.ops = between(a.ops, b.ops, t);
      return out;
    }
    // One seed, so the wobble of a line runs on through the new frames.
    out.seed = a.seed;
    out.color = hex(a.color, b.color, t);
    out.size = mix(a.size, b.size, t);
    out.opacity = mix(a.opacity, b.opacity, t);
    out.points = twoPoint.includes(a.tool)
      ? [[a.points[0], b.points[0]], [a.points.at(-1), b.points.at(-1)]].map(([p, q]) => ({ x: mix(p.x, q.x, t), y: mix(p.y, q.y, t), p: mix(p.p, q.p, t) }))
      : points(a.points, b.points, t);
    return out;
  }
  function centre(op) {
    if (op.kind === 'image') return { x: op.x + op.w / 2, y: op.y + op.h / 2, size: Math.hypot(op.w, op.h) };
    if (op.kind === 'group') { const c = middle(op.ops.map(centre)), [a, b, d, e, x, y] = op.transform; return { x: a * c.x + d * c.y + x, y: b * c.x + e * c.y + y, size: 1 }; }
    const c = middle(op.points);
    return { ...c, size: length(op.points) };
  }
  // Which mark becomes which. Marks drawn in the same order pair up; otherwise the nearest alike marks do.
  function pairs(a, b) {
    if (a.length === b.length && a.every((op, i) => family(op) === family(b[i]))) return a.map((_, i) => [i, i]);
    const all = [], A = a.map(centre), B = b.map(centre);
    a.forEach((op, i) => b.forEach((other, j) => {
      if (family(op) !== family(other)) return;
      let cost = Math.hypot(A[i].x - B[j].x, A[i].y - B[j].y) + Math.abs(A[i].size - B[j].size) * 0.5 + Math.abs(i / a.length - j / b.length) * 40;
      if (op.color !== other.color) cost += 60;
      all.push([cost, i, j]);
    }));
    all.sort((x, y) => x[0] - y[0]);
    const usedA = new Set(), usedB = new Set(), out = [];
    for (const [, i, j] of all) if (!usedA.has(i) && !usedB.has(j)) { usedA.add(i); usedB.add(j); out.push([i, j]); }
    a.forEach((_, i) => usedA.has(i) || out.push([i, -1]));
    b.forEach((_, j) => usedB.has(j) || out.push([-1, j]));
    return out;
  }
  // Marks without a partner belong to the drawing they came from: the first half or the second.
  function between(a, b, t) {
    const list = pairs(a, b), out = [];
    for (const [i, j] of list) {
      const op = i < 0 ? (t >= 0.5 ? clone(b[j]) : null) : j < 0 ? (t < 0.5 ? clone(a[i]) : null) : mark(a[i], b[j], t);
      if (op) out.push([i < 0 ? (j / b.length) * a.length : j < 0 ? i : mix(i, (j / b.length) * a.length, t), op]);
    }
    return out.sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  }
  return { eases, resample, points, mark, pairs, between };
})();
if (typeof module !== 'undefined') module.exports = WobbleBetween;
else {
  const between = { count: 3, ease: 'both', layers: 'all' };
  const wobbleBetweenPlan = () => {
    const from = project.current, last = project.frames.length - 1, to = from < last ? from + 1 : 0;
    if (from === to) throw Error('Draw a second frame first, then come back to the first one.');
    if (project.frames.length + between.count > 48) throw Error('A flipbook holds 48 frames. Make ' + Math.max(0, 48 - project.frames.length) + ' or fewer.');
    const a = project.frames[from], b = project.frames[to], ease = WobbleBetween.eases[between.ease];
    let matched = 0, alone = 0;
    const layers = project.layers.filter((l) => (between.layers === 'all' ? !l.locked : l.id === project.activeLayer));
    if (!layers.length) throw Error('Those layers are locked.');
    for (const l of layers) for (const [i, j] of WobbleBetween.pairs(a.contents[l.id], b.contents[l.id])) i < 0 || j < 0 ? alone++ : matched++;
    if (!matched && !alone) throw Error('Both drawings are empty.');
    const frames = Array.from({ length: between.count }, (_, n) => {
      const t = ease((n + 1) / (between.count + 1)), contents = copy(a.contents);
      for (const l of layers) contents[l.id] = WobbleBetween.between(a.contents[l.id], b.contents[l.id], t);
      return { id: uid(), hold: a.hold, contents };
    });
    const candidate = { ...project, frames: [...project.frames.slice(0, from + 1), ...frames, ...project.frames.slice(from + 1)] };
    validateProject(copy(candidate));
    return { from, to, frames, matched, alone, candidate };
  };
  const dlg = $('betweenDialog');
  let plan = null, timer = 0, shown = 0;
  const stop = () => clearInterval(timer);
  function refreshBetween() {
    stop();
    $('betweenCountValue').textContent = between.count;
    try {
      plan = wobbleBetweenPlan();
      const sheets = [plan.from, ...plan.frames.map((_, i) => plan.from + 1 + i)].map((i) => wobbleDocumentPreview(plan.candidate, i));
      sheets.push(wobbleDocumentPreview(project, plan.to));
      const box = $('betweenPreview'), out = makeCanvas(sheets[0].width, sheets[0].height), c = out.getContext('2d');
      const paint = () => { c.clearRect(0, 0, out.width, out.height); c.drawImage(sheets[shown % sheets.length], 0, 0); shown++; };
      box.replaceChildren(out);
      paint();
      timer = setInterval(paint, 1000 / project.fps);
      $('betweenStatus').textContent = 'Frame ' + (plan.from + 1) + ' to frame ' + (plan.to + 1) + '. ' + plan.matched + (plan.matched === 1 ? ' mark moves' : ' marks move') + (plan.alone ? ', ' + plan.alone + ' without a match swap halfway.' : '.');
      $('betweenMake').disabled = false;
    } catch (e) {
      plan = null;
      $('betweenPreview').replaceChildren();
      $('betweenStatus').textContent = e.message;
      $('betweenMake').disabled = true;
    }
    $('betweenMake').textContent = between.count === 1 ? 'Make 1 frame' : 'Make ' + between.count + ' frames';
  }
  $('betweenBtn').onclick = () => {
    if (drawing || moving || exporting) return;
    pause();
    clearSelection();
    shown = 0;
    dlg.showModal();
    refreshBetween();
  };
  dlg.addEventListener('close', stop);
  let wait = 0;
  $('betweenCount').oninput = (e) => { between.count = +e.target.value; $('betweenCountValue').textContent = between.count; clearTimeout(wait); wait = setTimeout(refreshBetween, 120); };
  $('betweenEase').onchange = (e) => { between.ease = e.target.value; refreshBetween(); };
  $('betweenLayers').onchange = (e) => { between.layers = e.target.value; refreshBetween(); };
  $('betweenMake').onclick = () => {
    if (!plan) return;
    const { from, frames } = plan;
    project.frames.splice(from + 1, 0, ...frames);
    project.current = from + 1;
    dlg.close();
    commit(frames.length === 1 ? 'Frame drawn in between' : frames.length + ' frames drawn in between');
  };
  window.JagoWobbleBetween = { settings: between, plan: wobbleBetweenPlan };
}
