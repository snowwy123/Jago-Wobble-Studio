// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Cameron Jago Lis Illustrates.
// Every drawing brush as a picture at the top of Draw, whichever tool it belongs to. Each keeps its own size and settings.
'use strict';
const shelfBrushes = [
  ['pen', 'Studio pen'], ['pencil', 'Pencil'], ['marker', 'Marker'], ['spray', 'Spray'],
  ['inkline', 'Ink line'], ['softpencil', 'Soft pencil'], ['charcoal', 'Charcoal'], ['drymarker', 'Dry marker'],
  ['wetink', 'Wet ink'], ['wetpaint', 'Wet paint'], ['smudge', 'Smudge'], ['stamps', 'Stamps']
];
const shelfHelp = { inkline: 'A lively line that swells and thins', softpencil: 'Grainy graphite', charcoal: 'Broad, dusty shading', drymarker: 'Runs out along the stroke', wetink: 'Pools at the ends', wetpaint: 'Mixes with the colours already on this layer', smudge: 'Drags the paint already on this layer', stamps: 'Textures, patterns, little pictures and your own brushes' };
const isShelfTip = (tip) => flowTips.includes(tip) || sketchTips[tip];
const shelfMemory = {};
let shelfNow = 'pen';

function shelfCurrent() {
  if (tool !== 'stamp') return tool;
  return isShelfTip(stampSettings.tip) ? stampSettings.tip : 'stamps';
}
function rememberShelf() {
  shelfMemory[shelfNow] = { size: brushSize, brush: ['pen', 'pencil', 'marker', 'spray'].includes(shelfNow) ? null : { ...stampSettings }, project };
}
function chooseShelfBrush(id) {
  if (id === shelfNow && id === shelfCurrent()) return;
  rememberShelf();
  const kept = shelfMemory[id], plain = ['pen', 'pencil', 'marker', 'spray'].includes(id);
  if (!plain) {
    // A picture stamp belongs to one project; fall back to the plain dab anywhere else.
    if (kept?.brush && (builtinTips.includes(kept.brush.tip) || project.brushTips?.[kept.brush.tip])) stampSettings = { ...kept.brush };
    else stampSettings = { ...stampDefaults, tip: id === 'stamps' ? 'dab' : id };
  }
  brushSize = kept?.size || (plain ? 8 : sketchSizes[id] || 40);
  shelfNow = id;
  setTool(plain ? id : 'stamp');
  syncBrushUI();
  syncSavedPresetStatus();
}

// The rail button, J and Find mean the stamps themselves, even when the last brush was wet paint.
function pickTool(id) {
  if (id === 'stamp' && isShelfTip(stampSettings.tip)) chooseShelfBrush('stamps');
  else setTool(id);
}

function shelfPicture(canvas, id) {
  const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height, before = renderingStill, plain = ['pen', 'pencil', 'marker', 'spray'].includes(id);
  c.clearRect(0, 0, w, h);
  const line = (tool, tip, color, size, from, to, seed = 42) => {
    const points = Array.from({ length: 28 }, (_, i) => { const t = i / 27; return { x: w * (from + (to - from) * t), y: h * (0.52 - Math.sin(t * Math.PI * 2) * 0.2), p: 0.25 + Math.sin(t * Math.PI) * 0.6 }; });
    drawWithExtras(c, { kind: 'stroke', tool, points, brush: tip ? { ...stampDefaults, tip } : undefined, color, size, opacity: 1, pressure: true, animate: false, mirror: false, seed, spray: tool === 'spray' ? { density: 0.5, dotSize: 2, spread: 1, focus: 0.3, shape: 'round' } : undefined }, 0, 1);
  };
  renderingStill = true;
  try {
    if (id === 'smudge' || id === 'wetpaint') {
      c.fillStyle = '#f2b12c'; c.fillRect(w * 0.12, h * 0.16, w * 0.36, h * 0.68);
      c.fillStyle = '#2f5a86'; c.fillRect(w * 0.48, h * 0.16, w * 0.4, h * 0.68);
      line('stamp', id, '#c2452c', h * 0.42, 0.16, 0.86);
    } else if (id === 'stamps') {
      line('stamp', 'dither', '#252338', h * 0.5, 0.16, 0.84);
    } else line(plain ? id : 'stamp', plain ? '' : id, '#252338', { pen: 7, pencil: 9, marker: 13, spray: 30, inkline: 13, softpencil: 14, charcoal: 34, drymarker: 28, wetink: 15 }[id], 0.12, 0.88);
  } finally { renderingStill = before; }
}

function syncShelf() {
  const on = ['pen', 'pencil', 'marker', 'spray', 'stamp'].includes(tool), now = shelfCurrent();
  $('brushShelf').classList.toggle('hidden', !on);
  if (!on) return;
  for (const b of $('brushShelf').children) b.setAttribute('aria-pressed', String(b.dataset.brush === now));
  if (tool === 'stamp') $('brushName').textContent = now === 'stamps' ? 'Stamp brush' : tipNames[now];
  // The stamp list is only about stamps; a drawing brush is chosen from the shelf.
  $('stampBrushPanel').classList.toggle('drawing-brush', now !== 'stamps');
}
{
  const shelf = document.createElement('div');
  shelf.id = 'brushShelf';
  shelf.setAttribute('role', 'group');
  shelf.setAttribute('aria-label', 'Brushes');
  for (const [id, name] of shelfBrushes) {
    const b = document.createElement('button'), art = document.createElement('canvas'), label = document.createElement('span');
    art.width = 120; art.height = 60;
    b.type = 'button'; b.dataset.brush = id; b.title = shelfHelp[id] || name; label.textContent = name;
    b.append(art, label);
    b.onclick = () => chooseShelfBrush(id);
    shelf.append(b);
  }
  document.querySelector('[data-panel=draw] .head').after(shelf);
  setTimeout(() => { for (const b of shelf.children) shelfPicture(b.firstChild, b.dataset.brush); });

  // The rail, keys and presets change tools as well, so the shelf follows them and gives each its own size back.
  const shelfSetTool = setTool;
  setTool = function (id) {
    const was = shelfCurrent();
    if (['pen', 'pencil', 'marker', 'spray'].includes(id) && tool === 'stamp' && was === shelfNow && shelfNow !== id) {
      rememberShelf();
      brushSize = shelfMemory[id]?.size || 8;
      shelfNow = id;
      shelfSetTool(id);
      syncBrushUI();
    } else shelfSetTool(id);
    if (['pen', 'pencil', 'marker', 'spray', 'stamp'].includes(tool)) shelfNow = shelfCurrent();
    syncShelf();
  };
  const shelfSyncBrush = syncBrushUI;
  syncBrushUI = function () {
    shelfSyncBrush();
    if (tool === 'stamp') shelfNow = shelfCurrent();
    syncShelf();
  };
  syncShelf();
}
