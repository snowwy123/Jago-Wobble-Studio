// SPDX-License-Identifier: MIT
// The page around the drawing: controls, panels, sliders, Undo, Find and window sizes.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  path = require('node:path');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' }),
    checks = [];
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
      errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('file:///' + path.resolve(__dirname, '../../index.html').replaceAll('\\', '/'));
    await p.waitForFunction(() => window.jagoAppReady && window.wobbleShellReady);
    await p.waitForTimeout(1000);

    const first = await p.evaluate(() => {
      const seen = [...document.querySelectorAll('button,select,input,textarea')].filter((e) => e.checkVisibility({ checkOpacity: false }) && !e.closest('dialog'));
      return { count: seen.length - document.querySelectorAll('#palette .swatch,#brushShelf button,#stampShelf button').length, small: [...document.querySelectorAll('body *')].filter((e) => e.checkVisibility() && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.outerHTML.slice(0, 80)) };
    });
    assert.ok(first.count <= 60, String(first.count));
    assert.deepEqual(first.small, []);
    checks.push(`The first screen shows ${first.count} controls beside the colours and brush pictures, with no tiny text`);

    for (const [id, tip, size] of [['wetpaint', 'wetpaint', 46], ['charcoal', 'charcoal', 48], ['pen', null, 8]]) {
      await p.click(`#brushShelf [data-brush=${id}]`);
      const now = await p.evaluate(() => ({ tool, tip: stampSettings.tip, size: brushSize, title: $('brushName').textContent, on: [...document.querySelectorAll('#brushShelf [aria-pressed=true]')].map((b) => b.dataset.brush) }));
      assert.equal(now.tool, tip ? 'stamp' : id);
      if (tip) assert.equal(now.tip, tip);
      assert.equal(now.size, size);
      assert.deepEqual(now.on, [id]);
    }
    await p.click('#brushShelf [data-brush=wetpaint]');
    await p.evaluate(() => { brushSize = 70; syncBrushUI(); });
    await p.keyboard.press('b');
    assert.deepEqual(await p.evaluate(() => [tool, brushSize]), ['pen', 8]);
    await p.click('#brushShelf [data-brush=wetpaint]');
    assert.equal(await p.evaluate(() => brushSize), 70);
    await p.click('#brushShelf [data-brush=pen]');
    checks.push('Every brush is a picture in Draw and keeps its own size');

    const at = async (x, y) => p.evaluate(([x, y]) => { const r = canvas.getBoundingClientRect(); return [r.left + x * zoom, r.top + y * zoom]; }, [x, y]);
    const draw = async () => {
      await p.mouse.move(...(await at(200, 200)));
      await p.mouse.down();
      await p.mouse.move(...(await at(500, 380)), { steps: 8 });
      await p.mouse.up();
    };
    const strokes = () => p.evaluate(() => Object.values(currentFrame().contents).flat().length);
    await draw();
    assert.equal(await strokes(), 1);
    await p.locator('#undoBtn').click();
    assert.equal(await strokes(), 0);
    await p.locator('#redoBtn').click();
    assert.equal(await strokes(), 1);
    checks.push('A stroke draws where the pointer is, and Undo and Redo work');

    const shown = () => p.evaluate(() => [...document.querySelectorAll('#panel>[data-panel]')].filter((e) => e.checkVisibility()).map((e) => e.dataset.panel).join());
    for (const panel of ['motion', 'layers', 'edit', 'draw']) {
      await p.locator('#tab-' + panel).click();
      assert.equal(await shown(), panel);
    }
    await p.locator('#toolBar [data-tool=lasso]').click();
    assert.equal(await shown(), 'edit');
    await p.locator('#toolBar [data-tool=stamp]').click();
    assert.equal(await shown(), 'draw');
    assert.ok((await p.locator('#stampShelf button').count()) > 25);
    await p.locator('#waBrushFind').fill('checker');
    assert.equal(await p.locator('#stampShelf button:visible').count(), 1);
    await p.locator('#stampShelf button:visible').click();
    assert.equal(await p.evaluate(() => stampSettings.tip), 'checker');
    await p.locator('#waBrushFind').fill('');
    assert.ok(await p.locator('#stampShelf [aria-pressed=true]').isVisible());
    await p.locator('#toolBar [data-tool=pen]').click();
    checks.push('Tasks and tools open their own settings');

    const size = await p.locator('#size').boundingBox();
    await p.mouse.move(size.x + 20, size.y + 18);
    await p.mouse.down();
    await p.mouse.move(size.x + size.width / 2, size.y + 18, { steps: 5 });
    await p.mouse.up();
    assert.ok((await p.evaluate(() => brushSize)) > 20);
    await p.mouse.dblclick(size.x + size.width / 2, size.y + 18);
    await p.keyboard.type('12');
    await p.keyboard.press('Enter');
    assert.equal(await p.evaluate(() => brushSize), 12);
    assert.equal(await p.locator('#sizeValue').textContent(), '12 px');
    checks.push('Sliders drag and take typed values');

    await p.locator('#tab-motion').click();
    await p.locator('#motionType').selectOption('sway');
    await p.locator('#applyLayerMotion').click();
    assert.equal(await p.evaluate(() => activeLayer().motion.type), 'sway');
    await p.locator('#undoBtn').click();
    assert.ok(!(await p.evaluate(() => activeLayer().motion && activeLayer().motion.type === 'sway')));
    await p.locator('#surprise').click();
    assert.equal(await p.locator('.direction-grid section').count(), 4);
    await p.locator('.wobble-directions .close').click();
    checks.push('Motion applies to a layer in one Undo step, and Explore motion offers four ideas');

    await p.locator('#duplicateFrame').click();
    await p.locator('.add-frame').click();
    assert.equal(await p.evaluate(() => project.frames.length), 3);
    await p.locator('#framesBtn').click();
    await p.locator('#selectAllFrames').click();
    assert.equal(await p.locator('#wobbleBatchSummary').textContent(), '3 frames');
    await p.locator('#playBtn').click();
    await p.waitForFunction(() => playing);
    await p.locator('#playBtn').click();
    checks.push('Frames duplicate, add, select together and play');

    await p.locator('#focusCanvas').click();
    assert.ok(!(await p.locator('#panel').isVisible()));
    await p.locator('#stage').press('\\');
    assert.ok(await p.locator('#panel').isVisible());
    await p.keyboard.press('Control+k');
    await p.locator('#finderQuery').fill('blend');
    await p.keyboard.press('Enter');
    assert.equal(await shown(), 'layers');
    for (const theme of ['charcoal', 'paper', 'plum', 'candy', 'forest', 'blueprint', 'sketchbook']) {
      await p.evaluate((t) => JagoLook.choose(document.getElementById('appTheme'), t), theme);
      assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), theme);
    }
    checks.push('Paper only, Find and seven appearances work');

    await p.evaluate(() => (document.querySelectorAll('#panel details').forEach((d) => (d.open = true))));
    for (const [width, height] of [[1440, 900], [1180, 760], [1024, 700], [800, 600], [390, 844]]) {
      await p.setViewportSize({ width, height });
      for (const panel of ['draw', 'motion', 'layers', 'edit']) {
        await p.locator('#tab-' + panel).click();
        const wide = await p.evaluate(() => [...document.querySelectorAll('#panel *,#bar *')].filter((e) => { if (!e.checkVisibility()) return false; const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1); }).map((e) => e.id || e.className).slice(0, 5));
        assert.deepEqual(wide, [], width + ' ' + panel);
      }
      assert.ok(await p.evaluate(() => canvas.getBoundingClientRect().width > 100), 'paper visible at ' + width);
    }
    checks.push('Every panel fits from 1440 to 390 pixels wide');
    assert.deepEqual(errors, []);
    for (const c of checks) console.log('ok  ' + c);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
