// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Cameron Jago Lis Illustrates.
// The page around the drawing: slider rows, menus, Find and Send. Runs after every other script.

(() => {
  const { all, slides, paint, own, flash } = JagoLook;

  // Values set by the studio itself also move the slider's fill.
  const setRangeBefore = setRange;
  setRange = function (id, value) {
    setRangeBefore(id, value);
    paint($(id));
  };
  slides();
  const syncFills = () => all('.slide>input[type=range]').forEach(paint);
  const updateBefore = updateUI;
  updateUI = function () {
    updateBefore();
    syncFills();
  };
  const brushBefore = syncBrushUI;
  syncBrushUI = function () {
    brushBefore();
    syncFills();
  };
  new MutationObserver(syncFills).observe($('onionDialog'), { attributes: true, attributeFilter: ['open'] });

  // Each tool opens the settings it uses.
  $('toolBar').addEventListener('click', (e) => {
    const id = e.target.closest('[data-tool]')?.dataset.tool;
    if (!id || currentPanel === 'motion') return;
    if (['select', 'lasso', 'polygon', 'move'].includes(id)) showPanel('edit');
    else if (id !== 'hand' && currentPanel === 'edit') showPanel('draw');
  });
  const viewSize = new ResizeObserver(() => {
    if (Math.abs(zoom - fitScale) < 0.0001 && !pan.x && !pan.y && !drawing) fit();
  });
  viewSize.observe($('viewport'));

  const places = { draw: 'Draw', motion: 'Motion', layers: 'Layers', edit: 'Arrange' };
  const nameOf = (label) => own(label) || label.querySelector('input,select')?.getAttribute('aria-label') || '';
  function reveal(e) {
    const panel = e.closest('[data-panel]').dataset.panel;
    if (panel === 'draw' && e.closest('#stampBrushPanel') && tool !== 'stamp') setTool('stamp');
    if (panel === 'draw' && e.closest('#sprayControls') && tool !== 'spray') setTool('spray');
    if (panel === 'draw' && e.closest('#fillControls') && tool !== 'fill') setTool('fill');
    showPanel(panel);
    if (e.closest('.hidden')) return toast('This setting belongs to another movement, brush or guide. Choose that first.');
    flash(e);
  }
  function collect(add) {
    for (const [id, name, key] of toolDefs) add(name, 'Tool · ' + key, () => pickTool(id));
    for (const [id, name] of shelfBrushes.slice(4)) add(name + (id === 'stamps' ? '' : ' brush'), 'Draw · Brushes', () => { showPanel('draw'); chooseShelfBrush(id); });
    for (const preset of oddLittleMarks) add(preset.name, 'Draw · Stamps', () => { showPanel('draw'); setTool('stamp'); useSavedPreset('brushes', 'starter:' + (builtinTips.length + oddLittleMarks.indexOf(preset))); });
    for (const section of all('#panel>[data-panel]')) {
      const where = places[section.dataset.panel];
      for (const label of all('label', section)) add(nameOf(label), label.closest('details') ? own(label.closest('details').querySelector('summary')) : where, () => reveal(label));
      for (const s of all('summary', section)) add(own(s), where, () => reveal(s));
      for (const b of all('button', section)) {
        const name = (b.textContent.trim() || b.title).replace(/…$/, '');
        if (name.length < 3 || b.matches('.swatch,.layer *,#waRecentBrushes *,#brushShelf *')) continue;
        add(name, where, () => {
          reveal(b);
          if (/…$/.test(b.textContent)) b.click();
        });
      }
    }
    for (const b of all('#appMenu button:not(.narrow),#framesMenu button,#surprise,#exportBtn,#saveBtn,#sendSlot button,#onionSettingsBtn,#dimensions,#actualBtn,#focusCanvas,#smoothStyle,#pixelStyle'))
      add(b.id === 'dimensions' ? 'Paper size' : b.id === 'actualBtn' ? 'Actual size' : /Style$/.test(b.id) ? b.textContent + ' lines' : (b.textContent.trim() || b.title.replace(/ \(.*/, '')).replace(/…$/, ''), b.closest('#timeline') ? 'Flipbook' : b.closest('#stage') ? 'View' : 'Wobble menu', () => b.click());
    for (const label of all('#viewMenu label'))
      add(nameOf(label), 'Paper', () => {
        if (!$('viewMenu').matches(':popover-open')) $('viewMenu').showPopover({ source: $('viewBtn') });
        flash(label);
      });
    for (const o of $('motionType').options)
      add(o.textContent.trim(), 'Movement', () => {
        showPanel('motion');
        JagoLook.choose($('motionType'), o.value);
      });
    project.layers.forEach((l) =>
      add(l.name, 'Layer', () => {
        clearSelection();
        project.activeLayer = l.id;
        updateUI();
        showPanel('layers');
      })
    );
    for (const o of $('appTheme').options) add(o.textContent + ' appearance', 'Appearance', () => JagoLook.choose($('appTheme'), o.value));
  }
  $('findTool').onclick = JagoLook.finder(collect, () => exporting || drawing);

  JagoLook.menus();
  JagoLook.placeSend();
  showPanel(currentPanel);
  if (!playing) $('playBtn').innerHTML = icon('play');
  syncFills();
  requestAnimationFrame(fit);
  window.wobbleShellReady = true;
})();
