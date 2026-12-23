// SPDX-License-Identifier: MIT
// Fill and In-betweens in the built page.
const { chromium } = require('playwright'), assert = require('node:assert/strict'), path = require('node:path');
(async () => {
  const b = await chromium.launch({ channel: 'msedge' });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } }), errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('file:///' + path.resolve(__dirname, '../../index.html').replaceAll('\\', '/'));
    await p.waitForFunction(() => window.jagoAppReady && window.wobbleShellReady);
    await p.waitForTimeout(800);
    await p.evaluate(() => {
      const st = (pts, c, s = 8) => ({ kind: 'stroke', tool: 'pen', color: c, size: s, opacity: 1, pressure: false, animate: false, mirror: false, seed: 7, points: pts.map(([x, y]) => ({ x, y, p: 0.5 })) });
      const ring = (cx, cy, r, gap) => Array.from({ length: 41 }, (_, i) => { const t = gap + (i / 40) * (2 * Math.PI - 2 * gap); return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
      const id = project.activeLayer;
      project.frames[0].contents[id] = [st(ring(300, 300, 120, 0.07), '#252338')];
      project.frames.push({ id: uid(), hold: 1, contents: { [id]: [st(ring(340, 300, 120, 0.07), '#c0392b')] } });
      commit();
      setTool('fill');
      colour = '#f2b12c';
    });
    const click = async (x, y) => { const [a, c] = await p.evaluate(([x, y]) => { const r = canvas.getBoundingClientRect(); return [r.left + x * zoom, r.top + y * zoom]; }, [x, y]); await p.mouse.click(a, c); await p.waitForTimeout(500); };
    assert.ok(await p.locator('#fillControls').isVisible());
    await click(300, 300);
    let op = await p.evaluate(() => { const o = currentOps().at(-1); return [o.kind, o.behind, o.w]; });
    assert.deepEqual(op.slice(0, 2), ['image', true]);
    assert.ok(op[2] < 245, 'the gap is closed');
    await p.locator('#undoBtn').click();
    await p.evaluate(() => { const g = $('fillGap'); g.value = 0; g.dispatchEvent(new Event('input')); });
    await click(300, 300);
    assert.ok((await p.evaluate(() => currentOps().at(-1).w)) > 900, 'with the setting off the paint runs out');
    await p.locator('#undoBtn').click();
    await p.evaluate(() => { const g = $('fillGap'); g.value = 12; g.dispatchEvent(new Event('input')); });
    await p.locator('#betweenBtn').click();
    assert.match(await p.locator('#betweenStatus').textContent(), /1 mark moves/);
    await p.locator('#betweenMake').click();
    assert.equal(await p.evaluate(() => project.frames.length), 5);
    assert.equal(await p.evaluate(() => project.frames[2].contents[project.activeLayer][0].kind), 'stroke');
    await p.locator('#fillFrames').evaluate((s) => { s.value = 'all'; s.dispatchEvent(new Event('change')); });
    await click(320, 300);
    assert.equal(await p.evaluate(() => project.frames.filter((f) => f.contents[project.activeLayer].some((o) => o.behind)).length), 5);
    await p.locator('#undoBtn').click();
    assert.equal(await p.evaluate(() => project.frames.filter((f) => f.contents[project.activeLayer].some((o) => o.behind)).length), 0);
    await p.locator('#undoBtn').click();
    assert.equal(await p.evaluate(() => project.frames.length), 2);
    assert.deepEqual(errors, []);
    console.log('Fill closes gaps, runs behind lines and across frames; in-betweens are editable and undo in one step.');
  } finally { await b.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
