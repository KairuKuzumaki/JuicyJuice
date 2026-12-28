'use strict';
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const LOOKS = { cherry: { juice: [350, 77, 45], ui: [285, 40, 11] }, tall: { juice: [350, 76, 48], ui: [352, 75, 86] }, arcade: { juice: [29, 92, 51], ui: [312, 48, 20] } };
const FORMATS = ['wav', 'mp3', 'flac', 'm4a', 'ogg', 'opus', 'aiff'];
const S = { look: 'cherry', colors: {}, bits: 16, glass: true, formats: ['wav', 'mp3'] };
let running = false, open = false, shown = 0, outs = [];

/* ---- color ---- */
const rgb = ([h, s, l]) => { s /= 100; l /= 100; const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); }; return [f(0), f(8), f(4)]; };
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(v)).join(',')},${a})`, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lum = (c) => { const q = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const wrap = (h) => ((h % 360) + 360) % 360, cap = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const readable = ([h, s, l], on, want) => { const up = lum(on) < 0.2; for (let i = 0; i < 100 && ratio(rgb([h, s, l]), on) < want; i++) l = cap(l + (up ? 1 : -1)); return rgb([h, s, l]); };
const colorsOf = (k) => (S.colors[S.look] && S.colors[S.look][k]) || LOOKS[S.look][k];

function paint() {
  const J = colorsOf('juice'), U = colorsOf('ui'), arcade = S.look === 'arcade', bg = rgb(U), light = lum(bg) > 0.3, st = document.body.style, set = (k, v) => st.setProperty('--' + k, v);
  const deep = light ? [255, 250, 250] : rgb([U[0], U[1] * 0.8, Math.min(9, U[2])]), ink = light ? rgb([U[0], 60, 14]) : rgb([U[0], 45, 96]), pa = arcade ? 0.8 : light ? 0.62 : 0.5, panel = mix(bg, deep, pa), j = rgb(J);
  set('bg', css(bg)); set('ink', css(ink)); set('panel', css(deep, pa)); set('solid', css(mix(bg, deep, 0.75), 0.92)); set('lens', css(deep, light ? 0.5 : 0.36)); set('under', light ? 'rgba(255,255,255,.7)' : 'rgba(0,0,0,.7)');
  set('chip', light ? 'rgba(255,255,255,.62)' : 'rgba(255,255,255,.09)'); set('line', css(ink, 0.3)); set('rim', light ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.18)'); set('shine', light ? '#fff' : `rgba(255,255,255,${arcade ? 0.15 : 0.45})`); set('shine2', light ? 'rgba(255,255,255,.8)' : `rgba(255,255,255,${arcade ? 0 : 0.16})`);
  set('well', css(light ? mix(bg, [255, 255, 255], 0.55) : mix(bg, [0, 0, 0], 0.6), 0.75)); set('juice', css(j)); set('onjuice', ratio(j, [255, 255, 255]) >= 3.6 ? '#fff' : '#1c0d18');
  const ac = arcade ? [wrap(J[0] + 188), 100, 68] : J; set('accent', css(readable(ac, panel, 4.6))); set('dash', css(readable(ac, panel, 3.2))); set('title', css(readable(arcade ? J : light ? J : [J[0], J[1], 90], panel, 4.6)));
  const d = light ? -1 : 1; set('b1', css(rgb([J[0], Math.min(80, J[1]), light ? 72 : 26].map((v, i) => i === 2 && arcade ? cap(U[2] + 10 * d) : i === 0 && arcade ? U[0] : v)))); set('b2', css(rgb([wrap(U[0] - 18), cap(U[1] + (light ? -25 : 12)), cap(U[2] + (light ? -9 : 17), 0, 92)]))); set('b3', css(rgb([light ? 42 : wrap(U[0] - 70), light ? 95 : 55, light ? 78 : cap(U[2] + 16)]))); set('b4', css(rgb([wrap(J[0] + (light ? 130 : 8)), light ? 45 : 65, light ? 80 : cap(U[2] + 20)])));
  set('glassfill', light ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.06)'); set('glassline', light ? '#fff' : 'rgba(255,255,255,.75)');
  const o = light ? '#fff' : '#0c0714'; set('stroke', [[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [-2, 2], [2, -2], [-2, -2]].map(([x, y]) => `${x}px ${y}px ${o}`).join(','));
  const [h, s, l] = J, t = (dl, dh = 0, ds = 0) => rgb([wrap(h + dh), cap(s + ds), cap(l + dl)]);
  juice.colors({ base: j, dark: t(-Math.max(9, l * 0.42), -6), light: t(Math.min(17, (100 - l) * 0.4), 7), bubble: t(Math.min(20, (100 - l) * 0.45), 4), foam: t((100 - l) * 0.72, 6), steps: [t(-l * 0.42, -10), t(-l * 0.2, -5), j, t((100 - l) * 0.16, 6), t((100 - l) * 0.34, 12), t((100 - l) * 0.55, 16), t((100 - l) * 0.85, 16)] });
  for (const box of $$('.sliders')) { const c = colorsOf(box.dataset.k), T = [0, 1, 2].map((i) => { const n = i ? 6 : 12, stops = []; for (let q = 0; q <= n; q++) { const v = [...c]; if (!i) { v[1] = Math.max(v[1], 60); v[2] = 52; } v[i] = q / n * (i ? 100 : 360); stops.push(css(rgb(v))); } return `linear-gradient(90deg,${stops})`; }); box.querySelectorAll('input').forEach((r, i) => { r.value = c[i]; r.style.setProperty('--track', T[i]); }); }
}

function lensPlace() { const a = $('#juice').getBoundingClientRect(), b = $('#lens').getBoundingClientRect(); if (a.width) juice.lens = { x: (b.left - a.left) / a.width, y: (b.top - a.top) / a.height, w: b.width / a.width, h: b.height / a.height, r: parseFloat(getComputedStyle($('#lens')).borderTopLeftRadius) / a.width }; }
function apply() {
  const b = document.body, was = b.dataset.look; b.dataset.look = S.look; juice.pixel = S.look === 'arcade'; juice.bend = S.glass;
  [juice.top, juice.bottom, juice.pourX, juice.pw] = S.look === 'tall' ? [0.225, 0.946, 0.5, 1.3] : [0.015, 1, 0.5, 1];
  $$('#looks button').forEach((x) => x.setAttribute('aria-pressed', x.dataset.look === S.look));
  $$('[data-opt] button').forEach((x) => x.setAttribute('aria-pressed', String(S[x.parentElement.dataset.opt]) === x.dataset.v)); $('#glassOn').checked = S.glass;
  $('#formats').replaceChildren(...FORMATS.map((f) => { const x = document.createElement('button'); x.textContent = f.toUpperCase(); x.setAttribute('aria-pressed', S.formats.includes(f)); x.onclick = () => { const has = S.formats.includes(f); if (has && S.formats.length === 1) return say('Keep at least one format on.'); S.formats = FORMATS.filter((q) => q === f ? !has : S.formats.includes(q)); keep(); }; return x; }));
  paint(); if (was !== S.look) juice.size(); requestAnimationFrame(() => { juice.size(); lensPlace(); });
}
let t; const store = () => { clearTimeout(t); t = setTimeout(() => { try { localStorage.setItem('juicyJuice', JSON.stringify(S)); } catch { /* private window */ } }, 250); };
const keep = () => { apply(); store(); };

/* ---- status ---- */
let noteTimer; const say = (m, stay) => { clearTimeout(noteTimer); $('#note').textContent = m; if (m && !stay) noteTimer = setTimeout(() => { $('#note').textContent = ''; }, 4000); };
const show = (p, word) => { shown = p; const v = Math.floor(p * 100 + 1e-6); $('#pct').textContent = v + '%'; $('#lens').setAttribute('aria-valuenow', v); if (word && $('#status').textContent !== word) $('#status').textContent = word; };
const button = (label, fn) => { const b = $('#act'); b.hidden = !label; b.textContent = label || ''; b.onclick = fn || null; };
const level = () => { juice.target = running ? Math.max(0.02, shown) : shown > 0 ? shown : open ? 0.55 : 0; };
function view(v) { open = v === 'set'; $('#drop').hidden = v !== 'drop'; $('#settings').hidden = v !== 'set'; $('#results').hidden = v !== 'res'; document.body.classList.toggle('set', v === 'set'); document.body.classList.toggle('res', v === 'res'); $('#gear').textContent = open ? 'Done' : 'Settings'; $('#gear').setAttribute('aria-expanded', open); level(); requestAnimationFrame(() => { juice.size(); lensPlace(); }); }

const nice = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
async function go(files) {
  files = [...files]; if (!files.length) return; if (running) return say('Still juicing. Add that one when this is done.');
  running = true; outs = []; view('drop'); say(''); show(0, 'juicing...'); juice.pouring = true; level(); button('Cancel', () => Engine.cancel()); $('#file').hidden = false;
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch { /* optional */ }
  const bad = [], jobs = files.length * S.formats.length, formats = [...S.formats], bits = S.bits, used = new Set(); let stopped = false, k = 0;
  for (const f of files) {
    $('#file').textContent = f.name; const word = files.length > 1 ? `juicing ${files.indexOf(f) + 1} of ${files.length}` : 'juicing...';
    let base = f.name.replace(/\.[^.]+$/, '') || 'sound', stem = base; for (let n = 1; used.has(stem); n++) stem = `${base} (${n})`; used.add(stem);
    try { for (const m of formats) { const blob = await Engine.convert(f, m, bits, (p) => { show(Math.max(shown, Math.min(0.99, (k + p) / jobs)), word); level(); }, (p) => { show(shown, `warming up ${Math.round(p * 100)}%`); }); outs.push({ name: `${stem}.${m}`, blob }); k++; } }
    catch (e) { if (e.message === 'cancelled') { stopped = true; break; } bad.push(`${f.name}: ${e.message}`); k = (files.indexOf(f) + 1) * formats.length; }
  }
  running = false; juice.pouring = false; button(''); try { lock?.release(); } catch { /* gone already */ }
  if (stopped) { outs = []; show(0, 'ready to juice'); $('#file').hidden = true; say('Stopped.'); }
  else if (!outs.length) { show(0, 'no juice'); say(bad.join('\n'), true); }
  else { show(1, 'fresh squeezed!'); results(bad); }
  level();
}
function results(bad = []) {
  $('#tip').textContent = [...bad, Save.tip(outs)].filter(Boolean).join('\n'); $('#all').hidden = outs.length < 2;
  $('#list').replaceChildren(...outs.map((o) => {
    const li = document.createElement('li'), d = document.createElement('div'), s = document.createElement('small'), b = document.createElement('button'); d.textContent = o.name; s.textContent = nice(o.blob.size); d.append(s); b.textContent = 'Save'; b.className = 'main'; b.setAttribute('aria-label', 'Save ' + o.name); b.onclick = () => saving(b, [o]); li.append(d, b); return li;
  })); view('res');
}
async function saving(b, list) { b.disabled = true; const was = 'Save' + (list.length > 1 || b.id === 'all' ? ' all' : ''); try { const r = await Save.files(list); b.textContent = r ? 'Saved' : was; } catch (e) { b.textContent = was; say(e.message || "Couldn't save that."); } b.disabled = false; }

/* ---- wiring ---- */
const juice = new Juice($('#juice')); new ResizeObserver(() => requestAnimationFrame(lensPlace)).observe($('#cup'));
for (const box of $$('.sliders')) ['Color', 'Richness', 'Brightness'].forEach((n, i) => {
  const l = document.createElement('label'), r = document.createElement('input'); r.type = 'range'; r.id = box.dataset.k + i; r.min = i === 2 ? 4 : 0; r.max = i ? (i === 2 ? 96 : 100) : 359; r.setAttribute('aria-label', `${box.dataset.k === 'juice' ? 'Juice' : 'Interface'} ${n.toLowerCase()}`);
  r.oninput = () => { const k = box.dataset.k, c = [...colorsOf(k)]; c[i] = +r.value; S.colors[S.look] = { ...S.colors[S.look], [k]: c }; paint(); store(); }; l.append(n, r); box.append(l);
});
$('#gear').onclick = () => view(open ? (outs.length && !running ? 'res' : 'drop') : 'set'); $('#drop').onclick = () => $('#pick').click(); $('#pick').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; go(f); };
$('#again').onclick = () => { outs = []; show(0, 'ready to juice'); $('#file').hidden = true; say(''); view('drop'); }; $('#all').onclick = (e) => saving(e.target, outs);
$$('#looks button').forEach((b) => { b.onclick = () => { S.look = b.dataset.look; keep(); }; }); $$('[data-opt] button').forEach((b) => { b.onclick = () => { S.bits = +b.dataset.v; keep(); }; });
$('#reset').onclick = () => { delete S.colors[S.look]; keep(); }; $('#glassOn').onchange = (e) => { S.glass = e.target.checked; keep(); };
let depth = 0; const files = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
addEventListener('dragenter', (e) => { if (files(e)) { depth++; document.body.classList.add('drag'); } }); addEventListener('dragleave', () => { depth = Math.max(0, depth - 1); if (!depth) document.body.classList.remove('drag'); });
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); depth = 0; document.body.classList.remove('drag'); if (files(e)) go(e.dataTransfer.files); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) view('drop'); }); document.addEventListener('visibilitychange', () => { juice.running = !document.hidden; });
if (matchMedia('(pointer: coarse)').matches) $('#sub').textContent = 'tap to pick a video';
{
  let s = {}; try { s = JSON.parse(localStorage.getItem('juicyJuice')) || {}; } catch { /* first visit */ } const okc = (c) => Array.isArray(c) && c.length === 3 && c.every(Number.isFinite);
  if (LOOKS[s.look]) S.look = s.look; if (s.bits === 24) S.bits = 24; if (typeof s.glass === 'boolean') S.glass = s.glass; const fm = FORMATS.filter((x) => Array.isArray(s.formats) && s.formats.includes(x)); if (fm.length) S.formats = fm;
  for (const k in LOOKS) for (const q of ['juice', 'ui']) if (s.colors?.[k] && okc(s.colors[k][q])) S.colors[k] = { ...S.colors[k], [q]: s.colors[k][q].map((v, i) => cap(v, 0, i ? 100 : 359)) };
}
apply(); view('drop'); Engine.warm();
