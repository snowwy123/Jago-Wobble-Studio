// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Cameron Jago Lis Illustrates.
// Files other programs open directly: video, animated PNG, layered artwork and sheets with frame data.

const outsideFormats = {
  mp4: { label: 'MP4', animated: true, rate: true, opaque: true, note: 'Plays everywhere and drops into any video editor. MP4 has no transparency, so your paper colour is used.' },
  webm: { label: 'WebM', animated: true, rate: true, note: 'Keeps a soft transparent background. For OBS, web pages, Godot and Kdenlive.' },
  apng: { label: 'animated PNG', animated: true, rate: true, note: 'Full colour and soft transparency in one looping picture. Works in browsers and chat apps that accept APNG.' },
  ora: { label: 'layered file', note: 'The selected drawing with every layer separate, named and at its own opacity. Opens in Krita, GIMP, MyPaint and other OpenRaster programs.' },
  sheetdata: { label: 'sheet and frame data', note: 'A sprite sheet with names, positions and timing in the Aseprite layout read by Phaser and many Godot and Unity importers.' }
};

function pngChunks(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = [];
  for (let at = 8; at + 12 <= bytes.length; ) {
    const size = v.getUint32(at);
    out.push({ type: String.fromCharCode(...bytes.subarray(at + 4, at + 8)), data: bytes.subarray(at + 8, at + 8 + size) });
    at += size + 12;
  }
  return out;
}
function pngChunk(type, data) {
  const out = new Uint8Array(data.length + 12), v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  v.setUint32(8 + data.length, zipCrc(out.subarray(4, 8 + data.length)));
  return out;
}
class APNGWriter {
  constructor(w, h, frames, fps) {
    Object.assign(this, { w, h, frames, fps, parts: [], sequence: 0, count: 0 });
  }
  add(png) {
    const chunks = pngChunks(png);
    if (!this.count) {
      const loop = new Uint8Array(8);
      new DataView(loop.buffer).setUint32(0, this.frames);
      this.parts.push(png.subarray(0, 8), pngChunk('IHDR', chunks.find((c) => c.type === 'IHDR').data), pngChunk('acTL', loop));
    }
    const control = new Uint8Array(26), v = new DataView(control.buffer);
    v.setUint32(0, this.sequence++);
    v.setUint32(4, this.w);
    v.setUint32(8, this.h);
    v.setUint16(20, 1);
    v.setUint16(22, this.fps);
    this.parts.push(pngChunk('fcTL', control));
    for (const c of chunks.filter((c) => c.type === 'IDAT')) {
      if (!this.count) this.parts.push(pngChunk('IDAT', c.data));
      else {
        const data = new Uint8Array(c.data.length + 4);
        new DataView(data.buffer).setUint32(0, this.sequence++);
        data.set(c.data, 4);
        this.parts.push(pngChunk('fdAT', data));
      }
    }
    this.count++;
  }
  finish() {
    if (this.count !== this.frames) throw Error('The animation is missing pictures.');
    return new Blob([...this.parts, pngChunk('IEND', new Uint8Array(0))], { type: 'image/png' });
  }
}

const outsideXML = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const outsidePNG = async (c) => new Uint8Array(await (await canvasBlob(c)).arrayBuffer());

async function exportOpenRaster({ w, h, transparent, style, cell }) {
  const zip = new PNGSequenceZip(), text = (s) => new TextEncoder().encode(s), rows = [];
  // OpenRaster needs this entry first and uncompressed.
  zip.add('mimetype', text('image/openraster'));
  const scaled = (source) => {
    const c = makeCanvas(w, h), g = c.getContext('2d');
    g.imageSmoothingEnabled = style !== 'pixel';
    g.drawImage(source, 0, 0, w, h);
    return c;
  };
  for (let i = project.layers.length - 1; i >= 0; i--) {
    if (cancelExport) throw Error('Export cancelled');
    const l = project.layers[i], src = 'data/layer' + i + '.png';
    zip.add(src, await outsidePNG(scaled(renderLayer(project.current, l.id, phase, false, style, cell))));
    rows.push(`<layer name="${outsideXML(l.name || 'Layer ' + (i + 1))}" src="${src}" x="0" y="0" opacity="${+l.opacity}" visibility="${l.visible ? 'visible' : 'hidden'}" composite-op="svg:src-over"/>`);
  }
  if (!transparent) {
    const paper = makeCanvas(w, h), g = paper.getContext('2d');
    g.fillStyle = project.paper;
    g.fillRect(0, 0, w, h);
    zip.add('data/paper.png', await outsidePNG(paper));
    rows.push('<layer name="Paper" src="data/paper.png" x="0" y="0" opacity="1" visibility="visible" composite-op="svg:src-over"/>');
  }
  zip.add('stack.xml', text(`<?xml version="1.0" encoding="UTF-8"?>\n<image version="0.0.3" w="${w}" h="${h}"><stack>${rows.join('')}</stack></image>`));
  const merged = exportCanvas(project.current, phase, w, h, transparent, style, cell), k = Math.min(1, 256 / Math.max(w, h)), thumb = makeCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  thumb.getContext('2d').drawImage(merged, 0, 0, thumb.width, thumb.height);
  zip.add('mergedimage.png', await outsidePNG(merged));
  zip.add('Thumbnails/thumbnail.png', await outsidePNG(thumb));
  return new Blob([zip.finish()], { type: 'image/openraster' });
}

async function exportSheetData({ w, h, transparent, style, cell }, progress) {
  const n = project.frames.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols);
  if (w * cols * h * rows > 32e6 || w * cols > 16384 || h * rows > 16384) throw Error('That sprite sheet is too large. Choose a smaller export size.');
  const sheet = makeCanvas(w * cols, h * rows), g = sheet.getContext('2d'), frames = [];
  for (let i = 0; i < n; i++) {
    if (cancelExport) throw Error('Export cancelled');
    const x = (i % cols) * w, y = Math.floor(i / cols) * h;
    g.drawImage(exportCanvas(i, (beatForFrame(i) / project.fps) * project.boil, w, h, transparent, style, cell), x, y);
    frames.push({ filename: 'frame ' + i, frame: { x, y, w, h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h }, duration: Math.round((project.frames[i].hold * 1000) / project.fps) });
    progress(i + 1, n);
    await new Promise((r) => setTimeout(r, 0));
  }
  const name = filename('-sheet.png'), clips = (project.animationClips || []).map((c) => ({ name: c.name, ids: [c.startId, c.endId] })), tags = [];
  for (const c of clips) {
    const at = c.ids.map((id) => (typeof id === 'number' ? id : project.frames.findIndex((f) => f.id === id))).filter((i) => i >= 0);
    if (at.length) tags.push({ name: c.name, from: Math.min(...at), to: Math.max(...at), direction: 'forward' });
  }
  const data = { frames, meta: { app: 'Jago Wobble', version: '1.0', image: name, format: 'RGBA8888', size: { w: sheet.width, h: sheet.height }, scale: '1', frameTags: tags.length ? tags : [{ name: 'loop', from: 0, to: n - 1, direction: project.loop === 'loop' ? 'forward' : project.loop }] } };
  const zip = new PNGSequenceZip();
  zip.add(name, await outsidePNG(sheet));
  zip.add(name.replace(/\.png$/, '.json'), new TextEncoder().encode(JSON.stringify(data, null, 1)));
  return zip.finish();
}

async function exportMoving(format, { seconds, fps, w, h, transparent, style, cell }, progress) {
  const plan = pngSequenceSchedule(seconds, fps), total = plan.schedule.length;
  if (format === 'apng') {
    if (w * h * total > 400e6) throw Error('This animation is very large. Use a smaller size, a lower frame rate or a shorter loop.');
    const writer = new APNGWriter(w, h, total, fps);
    for (let i = 0; i < total; i++) {
      if (cancelExport) throw Error('Export cancelled');
      const s = plan.schedule[i], c = exportCanvas(s.frame, s.tick, w, h, transparent, style, cell);
      // One transparent pixel's worth of alpha handling must match on every frame, so all are saved as RGBA.
      writer.add(await outsideRGBA(c));
      progress(i + 1, total);
    }
    return writer.finish();
  }
  const mp4 = format === 'mp4', vw = Math.max(2, w - (w % 2)), vh = Math.max(2, h - (h % 2));
  if (vw > 4096 || vh > 4096) throw Error('Choose a smaller size for video (maximum 4096 px per side).');
  if (typeof VideoEncoder === 'undefined') throw Error('This browser cannot make video. Use the Windows app, animated PNG or GIF.');
  const alpha = !mp4 && transparent, codec = mp4 ? 'avc' : 'vp9', stage = makeCanvas(vw, vh), g = stage.getContext('2d'), bitrate = Math.round(Math.min(40e6, Math.max(4e6, vw * vh * fps * 0.16)));
  const options = { codec, quality: new Mediabunny.Quality({ bitrate }), alpha: alpha ? 'keep' : 'discard' };
  if (!(await Mediabunny.canEncodeVideo(codec, { width: vw, height: vh, quality: options.quality }))) throw Error('This computer cannot make ' + (mp4 ? 'MP4' : 'WebM') + ' at this size. Try a smaller size or the other video format.');
  const output = new Mediabunny.Output({ format: mp4 ? new Mediabunny.Mp4OutputFormat({ fastStart: 'in-memory' }) : new Mediabunny.WebMOutputFormat(), target: new Mediabunny.BufferTarget() }), video = new Mediabunny.CanvasSource(stage, options);
  output.addVideoTrack(video, { frameRate: fps });
  await output.start();
  try {
    for (let i = 0; i < total; i++) {
      if (cancelExport) throw Error('Export cancelled');
      const s = plan.schedule[i];
      g.clearRect(0, 0, vw, vh);
      g.drawImage(exportCanvas(s.frame, s.tick, w, h, alpha, style, cell), 0, 0, vw, vh);
      await video.add(i / fps, 1 / fps);
      progress(i + 1, total);
      await new Promise((r) => setTimeout(r, 0));
    }
    video.close();
    await output.finalize();
  } catch (e) {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel().catch(() => {});
    throw e;
  }
  return new Blob([output.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' });
}

// Browsers may drop the alpha channel from an opaque PNG. Animation frames must share one pixel layout.
async function outsideRGBA(c) {
  const { width: w, height: h } = c, px = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, raw = new Uint8Array(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    const to = y * (w * 4 + 1), from = y * w * 4;
    raw[to] = y ? 2 : 0;
    for (let x = 0; x < w * 4; x++) raw[to + 1 + x] = y ? px[from + x] - px[from + x - w * 4] : px[from + x];
  }
  const packed = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const header = new Uint8Array(13), v = new DataView(header.buffer);
  v.setUint32(0, w);
  v.setUint32(4, h);
  header.set([8, 6, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', header), pngChunk('IDAT', packed), pngChunk('IEND', new Uint8Array(0))];
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

async function exportOutside(format, options, progress) {
  if (format === 'ora') return { blob: await exportOpenRaster(options), name: filename('.ora') };
  if (format === 'sheetdata') return { blob: await exportSheetData(options, progress), name: filename('-sheet-and-data.zip') };
  return { blob: await exportMoving(format, options, progress), name: filename(format === 'apng' ? '-animated.png' : '.' + format) };
}
