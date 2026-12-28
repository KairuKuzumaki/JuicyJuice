'use strict';
const MIME = { wav: 'audio/wav', mp3: 'audio/mpeg', flac: 'audio/flac', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', aiff: 'audio/aiff' };
const Engine = {
  FILES: ['ffmpeg-core.wasm.1.bin', 'ffmpeg-core.wasm.2.bin'], SIZE: 32232419, w: null, bytes: null, warming: null, got: 0, now: null,
  warm() {   // fetch the converter in the background so the first video starts quickly
    return this.warming ||= (async () => {
      const parts = []; let n = 0;
      for (const f of this.FILES) {
        const r = await fetch(f); if (!r.ok) throw new Error('net');
        if (r.body?.getReader) { const q = r.body.getReader(); for (;;) { const { done, value } = await q.read(); if (done) break; parts.push(value); n += value.length; this.got = Math.min(1, n / this.SIZE); } } else parts.push(await r.arrayBuffer());
      }
      this.bytes = new Blob(parts); this.got = 1;
    })().catch((e) => { this.warming = null; this.got = 0; throw e; });
  },
  async start() {
    if (this.w) return; const w = new Worker('worker.js'), wasm = await this.bytes.arrayBuffer();
    await new Promise((ok, no) => { w.onmessage = ({ data }) => data.ready ? ok() : no(new Error(data.error)); w.onerror = () => no(new Error("The converter didn't start. Reload and try again.")); w.postMessage({ wasm }, [wasm]); }); this.w = w;
  },
  async convert(file, format, bits, onProgress, onWarm) {
    let stop = false; this.now = () => { stop = true; }; const gone = () => { if (stop) throw new Error('cancelled'); };
    if (!this.w) { const t = setInterval(() => onWarm(this.got), 150); try { await Promise.race([this.warm(), new Promise((_, no) => { this.now = () => { stop = true; no(new Error('cancelled')); }; })]); } catch (e) { throw e.message === 'cancelled' ? e : new Error("Couldn't load the converter. Check your internet and try again."); } finally { clearInterval(t); } gone(); await this.start(); gone(); }
    return new Promise((ok, no) => {
      const w = this.w, kill = (e) => { w.terminate(); this.w = null; no(e); }; this.now = () => kill(new Error('cancelled')); w.onerror = () => kill(new Error('This one is too big for this device.'));
      w.onmessage = ({ data }) => { if (data.p !== undefined) onProgress(data.p); else if (data.out) { this.now = null; ok(new Blob([data.out], { type: MIME[format] })); } else if (data.error) { if (data.fatal) kill(new Error(data.error)); else no(new Error(data.error)); } };
      w.postMessage({ file, format, bits });
    });
  },
  cancel() { this.now?.(); }
};
/* ---- saving: share sheet on phones, download on computers, Claude's own save box inside Claude ---- */
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
async function zip(list) {   // plain, uncompressed zip
  const parts = [], dir = []; let at = 0;
  for (const { name, blob } of list) {
    let c = 0xFFFFFFFF; for (let i = 0; i < blob.size; i += 4194304) { const b = new Uint8Array(await blob.slice(i, i + 4194304).arrayBuffer()); for (let k = 0; k < b.length; k++) c = CRC[(c ^ b[k]) & 255] ^ (c >>> 8); } c = (c ^ 0xFFFFFFFF) >>> 0;
    const n = new TextEncoder().encode(name), head = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)); let p = 0; const u2 = (x) => { v.setUint16(p, x, true); p += 2; }, u4 = (x) => { v.setUint32(p, x, true); p += 4; }; u4(sig); if (extra) u2(20); u2(20); u2(0x800); u2(0); u2(0); u2(0x5C21); u4(c); u4(blob.size); u4(blob.size); u2(n.length); u2(0); if (extra) { u2(0); u2(0); u2(0); u4(0); u4(at); } return v.buffer; };
    dir.push(head(0x02014b50, true), n); parts.push(head(0x04034b50), n, blob); at += 30 + n.length + blob.size;
  }
  const size = dir.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, list.length, true); e.setUint16(10, list.length, true); e.setUint32(12, size, true); e.setUint32(16, at, true);
  return new Blob([...parts, ...dir, e.buffer], { type: 'application/zip' });
}
const Save = {
  claude: typeof window.claude?.use === 'function', OK: ['mp3', 'm4a'], ext: (n) => n.split('.').pop(),
  phone: matchMedia('(pointer: coarse)').matches && !!navigator.canShare,
  tip(list) { return this.claude && list.some((o) => !this.OK.includes(this.ext(o.name))) ? 'MP3 and M4A save as they are. Other types save inside a .zip here. In the Files app, tap the zip to open it.' : this.phone ? 'Tap Save, then choose "Save to Files".' : ''; },
  async files(list) {
    if (this.claude) {
      const d = await window.claude.use('downloads'); if (!d) throw new Error("Saving isn't available in this view. Open the page in a browser.");
      const one = list.length === 1 && this.OK.includes(this.ext(list[0].name)), data = one ? list[0].blob : await zip(list), filename = one ? list[0].name : (list.length === 1 ? list[0].name.replace(/\.(\w+)$/, ' $1') : 'juicyJuice sounds') + '.zip';
      try { await d.save({ filename, data }); return true; } catch (e) { if (e?.code === 'declined') return false; throw new Error(e?.code === 'rate_limited' ? 'Finish the open save box first.' : "Couldn't save that here. Open the page in Safari or on a computer."); }
    }
    const fs = list.map((o) => new File([o.blob], o.name, { type: o.blob.type }));
    if (this.phone && navigator.canShare({ files: fs })) { try { await navigator.share({ files: fs }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
    for (const o of list) { const a = document.createElement('a'), u = URL.createObjectURL(o.blob); a.href = u; a.download = o.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); if (list.length > 1) await new Promise((r) => setTimeout(r, 400)); }
    return true;
  }
};
