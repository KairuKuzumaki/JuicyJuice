'use strict';
/* Swirls inside the juice. This is the stable-fluids solver from the supplied code
   (diffuse, project, advect, splat), changed to: any grid shape, one ink channel, no fading of the juice itself. */
class Fluid {
  constructor(w, h) {
    this.w = w; this.h = h; this.n = (w + 2) * (h + 2); this.dt = 0.12; this.iter = 8;
    for (const k of ['vx', 'vy', 'vx0', 'vy0', 'd', 'd0']) this[k] = new Float32Array(this.n);
  }
  bnd(b, x) {
    const { w, h } = this, r = w + 2;
    for (let j = 1; j <= h; j++) { x[r * j] = b === 1 ? -x[1 + r * j] : x[1 + r * j]; x[w + 1 + r * j] = b === 1 ? -x[w + r * j] : x[w + r * j]; }
    for (let i = 0; i <= w + 1; i++) { x[i] = b === 2 ? -x[i + r] : x[i + r]; x[i + r * (h + 1)] = b === 2 ? -x[i + r * h] : x[i + r * h]; }
  }
  project(u, v, p, div) {
    const { w, h } = this, r = w + 2;
    for (let j = 1; j <= h; j++) for (let i = 1, q = 1 + r * j; i <= w; i++, q++) { div[q] = -0.5 * (u[q + 1] - u[q - 1] + v[q + r] - v[q - r]); p[q] = 0; }
    this.bnd(0, div); this.bnd(0, p);
    for (let k = 0; k < this.iter; k++) {
      for (let j = 1; j <= h; j++) for (let i = 1, q = 1 + r * j; i <= w; i++, q++) p[q] = (div[q] + p[q + 1] + p[q - 1] + p[q + r] + p[q - r]) * 0.25;
      this.bnd(0, p);
    }
    for (let j = 1; j <= h; j++) for (let i = 1, q = 1 + r * j; i <= w; i++, q++) { u[q] -= 0.5 * (p[q + 1] - p[q - 1]); v[q] -= 0.5 * (p[q + r] - p[q - r]); }
    this.bnd(1, u); this.bnd(2, v);
  }
  advect(b, d, d0, u, v, keep) {
    const { w, h, dt } = this, r = w + 2;
    for (let j = 1; j <= h; j++) for (let i = 1, q = 1 + r * j; i <= w; i++, q++) {
      let x = i - dt * u[q], y = j - dt * v[q];
      x = x < 0.5 ? 0.5 : x > w + 0.5 ? w + 0.5 : x; y = y < 0.5 ? 0.5 : y > h + 0.5 ? h + 0.5 : y;
      const i0 = x | 0, j0 = y | 0, s = x - i0, t = y - j0, k = i0 + r * j0;
      d[q] = keep * ((1 - s) * ((1 - t) * d0[k] + t * d0[k + r]) + s * ((1 - t) * d0[k + 1] + t * d0[k + r + 1]));
    }
    this.bnd(b, d);
  }
  step() {
    this.vx0.set(this.vx); this.vy0.set(this.vy);
    this.advect(1, this.vx, this.vx0, this.vx0, this.vy0, 0.996); this.advect(2, this.vy, this.vy0, this.vx0, this.vy0, 0.996);
    this.project(this.vx, this.vy, this.vx0, this.vy0);
    this.d0.set(this.d); this.advect(0, this.d, this.d0, this.vx, this.vy, 0.9975);
  }
  splat(x, y, dx, dy, ink, rad = 2) {
    const { w, h } = this; x |= 0; y |= 0;
    for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) {
      const gx = x + i, gy = y + j; if (gx < 1 || gx > w || gy < 1 || gy > h) continue;
      const q = gx + (w + 2) * gy, f = Math.exp(-(i * i + j * j) / (rad * rad * 0.6));
      this.vx[q] = Math.max(-60, Math.min(60, this.vx[q] + dx * f)); this.vy[q] = Math.max(-60, Math.min(60, this.vy[q] + dy * f));
      this.d[q] = Math.max(-1, Math.min(1, this.d[q] + ink * f));
    }
  }
  vel(fx, fy) { const q = (1 + (fx * this.w | 0)) + (this.w + 2) * (1 + (fy * this.h | 0)); return [this.vx[q] || 0, this.vy[q] || 0]; }
}

/* The juice: a level with waves on top, the swirls inside, bubbles, and a pour from above. */
class Juice {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.level = 0; this.target = 0; this.pouring = false; this.pixel = false; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.top = 0.02; this.bottom = 1; this.pourX = 0.5; this.t = 0; this.bub = []; this.drops = []; this.pal = null; this.running = true; this.last = 0;
    this.N = 72; this.sh = new Float32Array(this.N); this.sv = new Float32Array(this.N);
    this.img = document.createElement('canvas');
    new ResizeObserver(() => this.size()).observe(canvas); this.size();
    canvas.parentElement.addEventListener('pointermove', (e) => this.stir(e)); this.lens = null; this.bend = true;
    requestAnimationFrame((t) => this.loop(t));
  }
  size() {
    const r = this.c.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return;
    this.cell = this.pixel ? Math.max(5, Math.round(r.width / 62)) : 1 / Math.min(1.5, devicePixelRatio || 1);
    this.c.width = Math.max(8, Math.round(r.width / this.cell)); this.c.height = Math.max(8, Math.round(r.height / this.cell));
    this.c.classList.toggle('pixels', this.pixel);
    const w = 64, h = Math.max(24, Math.min(110, Math.round(w * r.height / r.width)));
    if (!this.f || this.f.w !== w || this.f.h !== h) { this.f = new Fluid(w, h); this.img.width = w; this.img.height = h; this.im = this.img.getContext('2d').createImageData(w, h); for (let i = 0; i < 9; i++) this.swirl(); }
  }
  colors(p) { this.pal = p; }
  swirl() { const f = this.f, a = Math.random() * 6.28, s = 10 + Math.random() * 16; f.splat(4 + Math.random() * (f.w - 8), f.h * (1 - Math.random() * Math.max(0.15, this.level)), Math.cos(a) * s, Math.sin(a) * s, Math.random() < 0.5 ? 0.9 : -0.9, 4); }
  stir(e) {
    const r = this.c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, p = this.m; this.m = [x, y, performance.now()];
    if (!p || performance.now() - p[2] > 120 || x < 0 || x > 1 || y < 0 || y > 1) return;
    const dx = (x - p[0]) * this.f.w, dy = (y - p[1]) * this.f.h, sy = this.surf(x);
    if (y > sy) this.f.splat(1 + x * this.f.w, 1 + y * this.f.h, dx * 5, dy * 5, 0.35, 3);
    if (Math.abs(y - sy) < 0.12) this.poke(x, dy * 0.0035);
  }
  poke(x, a) { const i = Math.max(1, Math.min(this.N - 2, x * this.N | 0)); for (let k = -3; k <= 3; k++) if (this.sv[i + k] !== undefined) this.sv[i + k] += a * Math.exp(-k * k / 4); }
  surf(x) {
    const i = Math.min(this.N - 1.001, Math.max(0, x * (this.N - 1))), a = i | 0, k = i - a, h = this.sh[a] * (1 - k) + this.sh[Math.min(this.N - 1, a + 1)] * k;
    const amp = this.calm ? 0 : (this.pouring ? 0.011 : 0.0065) * Math.min(1, this.level * 12);
    return this.bottom - (this.bottom - this.top) * this.level + h + amp * (Math.sin(x * 9 + this.t * 2.1) + 0.6 * Math.sin(x * 15 - this.t * 2.9));
  }
  update(dt) {
    this.t += dt;
    const k = this.target < this.level ? 5 : 3.2; this.level += (this.target - this.level) * (1 - Math.exp(-dt * k));
    const { sh, sv, N } = this;
    for (let i = 0; i < N; i++) sv[i] += -0.02 * sh[i] - 0.03 * sv[i];
    for (let s = 0; s < 3; s++) for (let i = 0; i < N; i++) { const l = sh[Math.max(0, i - 1)], r = sh[Math.min(N - 1, i + 1)]; sv[i] += 0.09 * (l + r - 2 * sh[i]); }
    for (let i = 0; i < N; i++) sh[i] = Math.max(-0.07, Math.min(0.07, sh[i] + sv[i]));
    const f = this.f, sy = this.surf(this.pourX);
    if (this.pouring && !this.calm) {
      const px = this.pourX + Math.sin(this.t * 1.7) * 0.02;
      f.splat(1 + px * f.w, Math.min(f.h - 3, 1 + sy * f.h + 2), Math.sin(this.t * 5) * 9, 15, Math.sin(this.t * 3.3) > 0 ? 0.35 : -0.4, 2);
      this.poke(px, 0.0011 + Math.random() * 0.0012);
      if (Math.random() < 0.35) this.drops.push({ x: px + (Math.random() - 0.5) * 0.06, y: sy, vx: (Math.random() - 0.5) * 0.5, vy: -0.25 - Math.random() * 0.45, r: 0.004 + Math.random() * 0.006 });
    } else if (!this.calm && this.level > 0.03 && Math.random() < dt * 0.9) this.swirl();
    if (!this.calm && this.level > 0.04) f.step();
    const want = this.calm ? 6 : Math.round((this.pouring ? 34 : 16) * Math.min(1, this.level * 2));
    if (this.bub.length < want && Math.random() < 0.3) this.bub.push({ x: 0.04 + Math.random() * 0.92, y: this.bottom + 0.02, r: 0.006 + Math.random() ** 2 * 0.02, s: Math.random() * 6.28, p: 0 });
    for (const b of this.bub) {
      const [ux, uy] = f.vel(Math.min(0.99, Math.max(0, b.x)), Math.min(0.99, Math.max(0, b.y))), top = this.surf(b.x);
      if (b.p) { b.p += dt * 5; continue; }
      b.y -= dt * (0.05 + b.r * 5.5) - uy * 0.0012 * dt * 10; b.x += (Math.sin(this.t * 3 + b.s) * 0.012 + ux * 0.004) * dt * 3; b.x = Math.min(0.98, Math.max(0.02, b.x));
      if (b.y - b.r < top) { if (b.y > this.bottom - 0.03 && this.level < 0.05) b.p = 2; else { b.p = 0.01; b.y = top; this.poke(b.x, -b.r * 0.06); } }
    }
    this.bub = this.bub.filter((b) => b.p < 1);
    for (const d of this.drops) { d.vy += 1.9 * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
    this.drops = this.drops.filter((d) => d.y < this.surf(d.x) + 0.01 && d.x > 0 && d.x < 1);
  }
  shade(d, y) { const v = d * 1.15 + (0.12 - 0.3 * Math.max(0, y)); return v < -1 ? -1 : v > 1 ? 1 : v; }
  draw() { if (this.pal && this.f) { (this.pixel ? this.drawPixel() : this.drawSmooth()); if (this.lens && this.bend && this.level > 0.004) this.refract(); } }
  /* The supplied glass effect bends light near the edge of a rounded box. Safari can't run it as a page filter, so the same bend is drawn here, ring by ring. */
  refract() {
    const { g, c } = this, W = c.width, H = c.height, l = this.lens, x = l.x * W, y = l.y * H, w = l.w * W, h = l.h * H, rad = l.r * W, bez = Math.min(w, h) * 0.42, n = this.pixel ? 6 : 14, cx = x + w / 2, cy = y + h / 2;
    const o = this.copy || (this.copy = document.createElement('canvas')); if (o.width !== W || o.height !== H) { o.width = W; o.height = H; }
    const q = o.getContext('2d'); q.clearRect(0, 0, W, H); q.drawImage(c, 0, 0);
    const ring = (d) => { g.beginPath(); g.roundRect(x + d, y + d, w - 2 * d, h - 2 * d, Math.max(1, rad - d)); g.clip(); }, gap = this.pixel ? 0 : 0.9;
    for (let i = 0; i < n; i++) {
      const e = i / n, d = bez * e, s = 1 + 0.75 * (1 - e) ** 2;   // edges look inward, like the supplied displacement map
      g.save(); ring(d + gap); g.clearRect(x, y, w, h); g.restore();
      g.save(); ring(d); g.imageSmoothingEnabled = !this.pixel; g.drawImage(o, cx - cx * s, cy - cy * s, W * s, H * s); g.restore();
    }
  }
  drawSmooth() {
    const { g, c, f, pal, im } = this, W = c.width, H = c.height, A = im.data, S = Math.max(W, H);
    g.clearRect(0, 0, W, H); if (this.level < 0.004 && !this.pouring) return;
    for (let j = 0, k = 0; j < f.h; j++) for (let i = 0; i < f.w; i++, k += 4) {
      const v = this.shade(f.d[1 + i + (f.w + 2) * (j + 1)], j / f.h), o = v < 0 ? pal.dark : pal.light, m = Math.abs(v);
      A[k] = pal.base[0] + (o[0] - pal.base[0]) * m; A[k + 1] = pal.base[1] + (o[1] - pal.base[1]) * m; A[k + 2] = pal.base[2] + (o[2] - pal.base[2]) * m; A[k + 3] = 255;
    }
    this.img.getContext('2d').putImageData(im, 0, 0);
    const css = (q, a = 1) => `rgba(${q[0] | 0},${q[1] | 0},${q[2] | 0},${a})`, path = (off, close, ph = 0) => { g.beginPath(); for (let x = 0; x <= W; x += 6) { const y = (this.surf(x / W) + off + (ph ? 0.008 * Math.sin(x / W * 11 - this.t * 1.6) : 0)) * H; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineTo(W + 6, (this.surf(1) + off) * H); if (close) { g.lineTo(W + 6, H + 2); g.lineTo(-2, H + 2); g.closePath(); } };
    path(-0.018, true, 1); g.fillStyle = css(pal.dark, 0.85); g.fill();
    if (this.pouring) {
      const y1 = this.surf(this.pourX) * H + 6; g.beginPath();
      const w = (y) => W * (0.02 + 0.006 * Math.sin(y / H * 22 - this.t * 16)) * (this.pw || 1), cx = (y) => W * (this.pourX + Math.sin(this.t * 1.7) * 0.02 * y / Math.max(1, y1));
      for (let y = 0; y <= y1; y += 5) g.lineTo(cx(y) - w(y), y); for (let y = y1; y >= 0; y -= 5) g.lineTo(cx(y) + w(y + 40), y); g.closePath(); g.fillStyle = css(pal.base); g.fill();
      g.beginPath(); for (let y = 0; y <= y1; y += 5) g.lineTo(cx(y) - w(y) * 0.35, y); g.strokeStyle = css(pal.foam, 0.55); g.lineWidth = Math.max(1, W * 0.006); g.stroke();
    }
    g.save(); path(0, true); g.clip(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(this.img, 0, 0, W, H);
    for (const b of this.bub) if (!b.p) { const x = b.x * W, y = b.y * H, r = b.r * S * 0.8; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = css(pal.bubble, 0.55); g.fill(); g.lineWidth = Math.max(1, r * 0.16); g.strokeStyle = css(pal.foam, 0.6); g.stroke(); g.beginPath(); g.arc(x - r * 0.35, y - r * 0.38, Math.max(0.8, r * 0.2), 0, 7); g.fillStyle = css(pal.foam, 0.95); g.fill(); }
    g.restore();
    path(0, false); g.strokeStyle = css(pal.foam, 0.6); g.lineWidth = Math.max(1.5, H * 0.005); g.stroke();
    for (const b of this.bub) if (b.p) { g.beginPath(); g.arc(b.x * W, b.y * H, b.r * S * (0.8 + b.p), Math.PI, 0); g.strokeStyle = css(pal.foam, 0.8 * (1 - b.p)); g.lineWidth = 1.5; g.stroke(); }
    g.fillStyle = css(pal.base); for (const d of this.drops) { g.beginPath(); g.arc(d.x * W, d.y * H, d.r * S * 0.8, 0, 7); g.fill(); }
  }
  drawPixel() {
    const { g, c, f, pal } = this, W = c.width, H = c.height, P = pal.steps, B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], out = g.createImageData(W, H), A = out.data;
    const put = (x, y, q) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= W || y >= H) return; const k = (x + y * W) * 4; A[k] = q[0]; A[k + 1] = q[1]; A[k + 2] = q[2]; A[k + 3] = 255; };
    if (this.level > 0.004 || this.pouring) {
      const top = new Int16Array(W); for (let x = 0; x < W; x++) top[x] = Math.round(this.surf((x + 0.5) / W) * H);
      if (this.pouring) { const cx = Math.round((this.pourX + Math.sin(this.t * 1.7) * 0.02) * W), e = top[Math.max(0, Math.min(W - 1, cx))]; for (let y = 0; y <= e; y++) { const o = Math.floor(y / 3 - this.t * 14) % 4 === 0 ? 1 : 0; put(cx - 1 - o, y, P[3]); put(cx, y, (y + Math.floor(this.t * 30)) % 5 < 2 ? P[5] : P[4]); put(cx + 1, y, P[2]); } }
      for (let x = 0; x < W; x++) for (let y = Math.max(0, top[x]); y < H; y++) {
        const dy = y - top[x]; if (dy === 0) { put(x, y, P[5]); continue; } if (dy === 1) { put(x, y, P[4]); continue; }
        const v = this.shade(f.d[1 + (x / W * f.w | 0) + (f.w + 2) * (1 + (y / H * f.h | 0))], y / H), q = (v + 1) * 1.9 + (B[(x & 3) + (y & 3) * 4] / 16 - 0.47) * 0.75; put(x, y, P[Math.max(0, Math.min(4, Math.round(q)))]);
      }
      for (const b of this.bub) { const x = Math.round(b.x * W), y = Math.round(b.y * H), s = b.r > 0.017 ? 3 : b.r > 0.009 ? 2 : 1; if (b.p) { if (b.p < 0.6) { put(x - 2, y - 2, P[5]); put(x + 2, y - 2, P[5]); } continue; } if (y <= top[Math.max(0, Math.min(W - 1, x))] + 1) continue; for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) put(x + i, y + j, i === 0 && j === 0 ? P[6] : P[5]); }
      for (const d of this.drops) put(d.x * W, d.y * H, P[4]);
    }
    g.putImageData(out, 0, 0);
  }
  loop(now) {
    requestAnimationFrame((t) => this.loop(t)); if (!this.running || !this.f) return;
    const busy = this.pouring || Math.abs(this.target - this.level) > 0.003 || (this.m && now - this.m[2] < 1500), gap = busy ? 15 : 30;   // half speed when nothing is happening
    if (now - this.last < gap) return; const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016); this.last = now; this.update(dt); this.draw();
  }
}
