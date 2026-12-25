// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Cameron Jago Lis Illustrates.
// Every stamp as a picture, in its group. The list it replaces still holds the choices, so saving, finding and importing work as before.
'use strict';
{
  const list = $('savedBrush'), shelf = document.createElement('div');
  shelf.id = 'stampShelf';
  shelf.setAttribute('role', 'group');
  shelf.setAttribute('aria-label', 'Stamps');
  list.closest('label').classList.add('hidden');
  $('waBrushFind').after(shelf);
  const drawn = new Map();
  const presetFor = (value) => value.startsWith('starter:') ? starterPresetLibrary.brushes[+value.slice(8)] : value.startsWith('project:') ? { tip: project.brushTips?.[value.slice(8)] } : studioLibrary.brushes[+value];
  async function picture(preset, keep) {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 120; c.height = 84;
    if (preset.tip?.src) {
      const im = new Image();
      im.src = preset.tip.src;
      await im.decode();
      const k = Math.min(100 / im.naturalWidth, 68 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
      g.drawImage(im, (120 - w) / 2, (84 - h) / 2, w, h);
      if (!keep) { g.globalCompositeOperation = 'source-in'; g.fillStyle = '#252338'; g.fillRect(0, 0, 120, 84); }
    } else {
      const before = renderingStill;
      renderingStill = true;
      try {
        const points = Array.from({ length: 28 }, (_, i) => { const t = i / 27; return { x: 22 + t * 76, y: 42 - Math.sin(t * Math.PI * 2) * 14, p: 0.6 }; });
        drawWithExtras(g, { kind: 'stroke', tool: 'stamp', points, brush: { ...preset.brush, scatter: 0 }, color: '#252338', size: 30, opacity: 1, pressure: false, animate: false, mirror: false, seed: 42 }, 0, 1);
      } finally { renderingStill = before; }
    }
    return c.toDataURL();
  }
  const seen = new IntersectionObserver((all) => {
    for (const { target: b, isIntersecting } of all) if (isIntersecting) {
      seen.unobserve(b);
      const preset = presetFor(b.dataset.stamp);
      if (!preset) continue;
      if (!drawn.has(b.dataset.key)) drawn.set(b.dataset.key, picture(preset, preset.brush?.keepColour).catch(() => ''));
      drawn.get(b.dataset.key).then((src) => { if (src) b.firstChild.src = src; });
    }
  }, { root: shelf, rootMargin: '120px' });
  function press() {
    const chosen = selectedBrushPreset ? presetChoiceValue('brushes', selectedBrushPreset.preset) : 'starter:' + builtinTips.indexOf(stampSettings.tip);
    for (const b of shelf.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.stamp === chosen));
  }
  function filter() {
    const q = $('waBrushFind').value.trim().toLowerCase();
    let any = false;
    for (const group of shelf.querySelectorAll('section')) {
      let some = false;
      for (const b of group.querySelectorAll('button')) { b.hidden = !!q && !b.title.toLowerCase().includes(q); some ||= !b.hidden; }
      group.hidden = !some;
      any ||= some;
    }
    shelf.lastChild.hidden = any;
  }
  function fill() {
    const at = shelf.scrollTop;
    seen.disconnect();
    shelf.replaceChildren();
    for (const from of list.querySelectorAll('optgroup')) {
      if (from.label === 'Current setup') continue;
      const group = document.createElement('section'), title = document.createElement('h3'), grid = document.createElement('div');
      title.textContent = { 'Default brushes': 'Textures and patterns' }[from.label] || from.label;
      for (const o of from.children) {
        const preset = presetFor(o.value);
        if (!preset || (o.value.startsWith('starter:') && !preset.tip && isShelfTip(preset.brush.tip))) continue;
        const b = document.createElement('button'), img = new Image(), name = document.createElement('span');
        b.type = 'button'; b.title = name.textContent = o.textContent; b.dataset.stamp = o.value; img.alt = '';
        // Numbered presets move when one is removed, so the picture belongs to what the stamp is.
        b.dataset.key = preset.tip?.src ? preset.tip.src.length + preset.tip.src.slice(-90) + !!preset.brush?.keepColour : JSON.stringify(preset.brush);
        b.append(img, name);
        b.onclick = () => useSavedPreset('brushes', o.value);
        grid.append(b);
        seen.observe(b);
      }
      if (!grid.children.length) continue;
      group.append(title, grid);
      shelf.append(group);
    }
    const none = document.createElement('p');
    none.className = 'help'; none.textContent = 'No stamp has that name.';
    shelf.append(none);
    filter();
    press();
    shelf.scrollTop = at;
  }
  $('waBrushFind').addEventListener('input', filter);
  const choicesBefore = refreshSavedPresetChoices;
  refreshSavedPresetChoices = function () { choicesBefore(); fill(); };
  const statusBefore = syncSavedPresetStatus;
  syncSavedPresetStatus = function () { statusBefore(); if (uiReady) press(); };
  if (uiReady) refreshSavedPresetChoices();
}
