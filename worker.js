'use strict';
/* Runs ffmpeg off the main thread. The video is read in place, never copied into memory or sent anywhere. */
importScripts('ffmpeg-core.js');
let core = null, log = '', total = 0, tell = null;
const ENC = {
  wav: (b) => ['-c:a', b === 24 ? 'pcm_s24le' : 'pcm_s16le', '-f', 'wav'], mp3: () => ['-c:a', 'libmp3lame', '-b:a', '320k', '-f', 'mp3'], flac: (b) => ['-c:a', 'flac', '-sample_fmt', b === 24 ? 's32' : 's16', '-f', 'flac'],
  m4a: () => ['-c:a', 'aac', '-b:a', '256k', '-f', 'ipod'], ogg: () => ['-c:a', 'libvorbis', '-q:a', '8', '-f', 'ogg'], opus: () => ['-c:a', 'libopus', '-compression_level', '0', '-b:a', '192k', '-f', 'opus'] /* higher effort crashes this build */, aiff: (b) => ['-c:a', b === 24 ? 'pcm_s24be' : 'pcm_s16be', '-f', 'aiff']
};
const explain = () => /matches no streams|does not contain any stream/i.test(log) ? 'This file has no sound in it.' : /Invalid data found|moov atom not found|could not find codec/i.test(log) ? "This file is damaged or isn't a video." : /Cannot allocate memory|out of memory/i.test(log) ? 'This one is too big for this device.' : "Couldn't convert this file.";
onmessage = async ({ data: d }) => {
  try {
    if (d.wasm) {
      core = await createFFmpegCore({ wasmBinary: d.wasm, mainScriptUrlOrBlob: new URL('ffmpeg-core.js', location.href).href + '#' + btoa(JSON.stringify({ wasmURL: '', workerURL: '' })) });
      core.setLogger(({ message }) => { log = (log + message + '\n').slice(-20000); if (!total) { const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(message); if (m) total = +m[1] * 3600 + +m[2] * 60 + +m[3]; } const t = /time=(\d+):(\d+):([\d.]+)/.exec(message); if (t && total) tell(Math.min(0.99, (+t[1] * 3600 + +t[2] * 60 + +t[3]) / total)); });
      postMessage({ ready: true }); return;
    }
    log = ''; total = 0; tell = (p) => postMessage({ p }); const ext = (/\.[a-z0-9]{1,5}$/i.exec(d.file.name) || [''])[0], name = 'in' + ext, FS = core.FS;
    try { FS.mkdir('/in'); } catch { /* already there */ }
    FS.mount(FS.filesystems.WORKERFS, { blobs: [{ name, data: d.file }] }, '/in');
    let code; try { core.setTimeout(-1); code = core.exec('-hide_banner', '-nostdin', '-y', '-protocol_whitelist', 'file,crypto,data', '-i', '/in/' + name, '-map', '0:a:0', '-vn', '-sn', '-dn', '-map_metadata', '0', '-stats_period', '0.15', ...ENC[d.format](d.bits), '/out'); } finally { FS.unmount('/in'); core.reset(); }
    if (code !== 0) { try { FS.unlink('/out'); } catch { /* none */ } throw new Error(explain()); }
    const out = FS.readFile('/out'); FS.unlink('/out'); postMessage({ out }, [out.buffer]);
  } catch (e) { const m = String(e?.message || e); postMessage({ error: / /.test(m) && !/memory|abort|unreachable|RuntimeError|null function|table index/i.test(m) ? m : /memory|abort|OOM/i.test(m) ? 'This one is too big for this device.' : "Couldn't convert this file.", fatal: !/sound in it|damaged|Couldn't convert/.test(m) }); }
};
