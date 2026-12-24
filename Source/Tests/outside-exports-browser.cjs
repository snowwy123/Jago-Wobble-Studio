// SPDX-License-Identifier: MIT
// Files for other programs: each one is opened again by something other than the code that wrote it.
const { chromium } = require('playwright'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const p = await browser.newPage(), errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('file:///' + path.resolve(__dirname, '../../index.html').replaceAll('\\', '/'));
    await p.waitForFunction(() => window.jagoAppReady && window.wobbleShellReady);
    const keep = process.argv[2];
    const save = async (format, setup) => {
      await p.evaluate((f) => { $('exportBtn').click(); $('exportFormat').value = f; $('exportFormat').onchange(); $('exportScale').value = '0.5'; $('exportTransparent').checked = true; $('exportSeconds').value = 1; $('sequenceRate').value = '12'; }, format);
      const label = await p.locator('#downloadExport').innerText(), [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.click('#downloadExport')]), file = await d.path();
      if (keep) fs.copyFileSync(file, path.join(keep, d.suggestedFilename()));
      return { label, name: d.suggestedFilename(), bytes: fs.readFileSync(file) };
    };
    const reopen = (bytes, type) => p.evaluate(async ({ b64, type }) => {
      const blob = await (await fetch('data:' + type + ';base64,' + b64)).blob();
      if (type.startsWith('video')) {
        const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(blob);
        await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(Error('video will not open')); }); await new Promise((r) => { v.onseeked = r; v.currentTime = .4; }); await new Promise((r) => setTimeout(r, 200));
        const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; const g = c.getContext('2d'); g.drawImage(v, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) ink++;
        return { w: v.videoWidth, h: v.videoHeight, seconds: v.duration, corner: d[3], ink };
      }
      const dec = new ImageDecoder({ data: await blob.arrayBuffer(), type }); await dec.tracks.ready; await dec.completed;
      const first = (await dec.decode({ frameIndex: 0 })).image, n = dec.tracks.selectedTrack.frameCount, last = (await dec.decode({ frameIndex: n - 1 })).image;
      return { n, w: first.displayWidth, h: first.displayHeight, same: first.displayWidth === last.displayWidth, step: first.duration };
    }, { b64: bytes.toString('base64'), type });
    // Draw with the pointer, the way a person would, so the test does not depend on how strokes are stored.
    const box = await p.locator('#canvas, canvas').first().boundingBox();
    await p.mouse.move(box.x + box.width * .3, box.y + box.height * .4); await p.mouse.down();
    for (let i = 1; i < 12; i++) await p.mouse.move(box.x + box.width * (.3 + i * .03), box.y + box.height * (.4 + (i % 2) * .1));
    await p.mouse.up(); await p.waitForTimeout(200);
    const size = await p.evaluate(() => ({ w: Math.round(project.width / 2), h: Math.round(project.height / 2), layers: project.layers.length }));

    const mp4 = await save('mp4'), m = await reopen(mp4.bytes, 'video/mp4');
    assert.match(mp4.name, /\.mp4$/); assert.equal(m.w, size.w - size.w % 2); assert.ok(Math.abs(m.seconds - 1) < .15, 'mp4 length ' + m.seconds); assert.equal(m.corner, 255);
    const webm = await save('webm'), v = await reopen(webm.bytes, 'video/webm');
    assert.ok(v.corner < 4, 'webm keeps its clear background: ' + v.corner); assert.ok(v.ink > 50 && v.ink < v.w * v.h * .8, 'the drawing is in the video: ' + v.ink);
    const apng = await save('apng'), a = await reopen(apng.bytes, 'image/png');
    assert.equal(a.n, 12); assert.equal(a.w, size.w); assert.ok(Math.abs(a.step - 83333) < 2000, 'frame time ' + a.step);
    const ora = await save('ora'), text = ora.bytes.toString('latin1');
    assert.equal(text.slice(30, 38), 'mimetype'); assert.equal(text.slice(38, 54), 'image/openraster'); assert.equal((text.match(/<layer /g) || []).length, size.layers); assert.match(text, /mergedimage\.png/); assert.match(text, /Thumbnails\/thumbnail\.png/);
    const sheet = await save('sheetdata'), body = sheet.bytes.toString('utf8'), json = JSON.parse(body.slice(body.indexOf('{\n "frames"'), body.lastIndexOf('}\n') < 0 ? undefined : undefined).split('\n}')[0] + '\n}');
    assert.equal(json.meta.size.w % size.w, 0); assert.ok(json.frames.every((f) => f.duration > 0 && f.frame.w === size.w)); assert.ok(json.meta.frameTags.length);
    assert.deepEqual(errors, []);
    console.log('ok  outside exports', JSON.stringify({ mp4: m, webm: v, apng: a, layers: size.layers, frames: json.frames.length }));
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
