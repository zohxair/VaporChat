// The speech bubble on the sign-in page. Its picture is made of small squares that drift apart
// like vapor and settle into the next picture, or into whatever is being typed.
(() => {
  const cv = document.getElementById('biglogo'), page = document.getElementById('auth'), ctx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const N = 2600, W = 56, H = 59; // the logo's own units
  const layer = document.createElement('canvas'), lx = layer.getContext('2d');
  const x = new Float32Array(N), y = new Float32Array(N), vx = new Float32Array(N), vy = new Float32Array(N), tx = new Float32Array(N), ty = new Float32Array(N), hold = new Float32Array(N), pull = new Float32Array(N);
  const bubble = new Path2D('M0 0H56V48H22L9 59V48H0Z');
  const text = t => c => { let s = 40; c.font = `600 ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`; s = Math.min(46, s * 46 / c.measureText(t).width); c.font = c.font.replace('40px', s + 'px'); c.textAlign = 'center'; c.textBaseline = 'alphabetic'; const m = c.measureText(t); c.fillText(t, 28, 24 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); };
  const path = (d, rule) => c => c.fill(new Path2D(d), rule);
  const V = path('M13 8h10.500L28.500 28 33.500 8H44L33.500 40h-10Z');
  const shows = [V, text('hey'),
    path('M7 13H36V35H7ZM39 21 49 14V34L39 27Z'),
    path('M22 7H34V26H22ZM15 21H19V29H37V21H41V33H30V38H37V42H19V38H26V33H15Z'),
    path('M8 9H48V39H8ZM12 13V35H15L25 22 32 31 36 27 44 35V13ZM33 16H39V22H33Z', 'evenodd'),
    text('call me')];
  let at = 0, size = .8, typed = '', next = 0, k = 1, dpr = 1, mx = -99, my = -99, quiet = 0, raf = 0, last = 0;

  function aim(draw, puff) {
    const q = 6, c = document.createElement('canvas'); c.width = W * q; c.height = H * q;
    const g = c.getContext('2d', { willReadFrequently: true }); g.scale(q, q); draw(g);
    const d = g.getImageData(0, 0, c.width, c.height).data; let area = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 127) area++;
    if (!area) return;
    const pts = []; let step = Math.sqrt(area / q / q / N) * 1.02;
    for (; ;) { pts.length = 0; for (let a = step / 2; a < H; a += step) for (let b = step / 2; b < W; b += step) if (d[((a * q | 0) * c.width + (b * q | 0)) * 4 + 3] > 127) pts.push(b, a); if (pts.length / 2 <= N) break; step *= 1.03; }
    size = step; const n = pts.length / 2, order = Array.from({ length: N }, (_, i) => i % n);
    for (let i = N - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [order[i], order[j]] = [order[j], order[i]]; }
    for (let i = 0; i < N; i++) {
      tx[i] = pts[order[i] * 2]; ty[i] = pts[order[i] * 2 + 1]; pull[i] = .012 + Math.random() * .022;
      if (puff) { hold[i] = puff * (.25 + Math.random() * .75); vx[i] += (Math.random() - .5) * .5; vy[i] -= Math.random() * .55; } else { x[i] = tx[i]; y[i] = ty[i]; }
    }
    quiet = 0;
  }
  function draw() {
    const w = cv.width, h = cv.height; lx.setTransform(1, 0, 0, 1, 0, 0); lx.clearRect(0, 0, w, h); lx.fillStyle = '#fff';
    const s = size * k + .8, pad = 7 * k, top = 15 * k;
    for (let i = 0; i < N; i++) lx.fillRect(x[i] * k + pad - s / 2, y[i] * k + top - s / 2, s, s);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, w, h);
    ctx.setTransform(k, 0, 0, k, pad, top); ctx.fillStyle = '#fff'; ctx.fill(bubble);
    // Squares cut through the bubble, and turn white once they float out of it.
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'xor'; ctx.drawImage(layer, 0, 0);
  }
  function step(f, t) {
    let moving = 0;
    for (let i = 0; i < N; i++) {
      if (hold[i] > 0) { hold[i] -= f; vx[i] += Math.sin(y[i] * .22 + t * .0016 + i * .0007) * .022 * f; vy[i] -= .014 * f; vx[i] *= .97 ** f; vy[i] *= .97 ** f; }
      else { vx[i] += (tx[i] - x[i]) * pull[i] * f; vy[i] += (ty[i] - y[i]) * pull[i] * f; vx[i] *= .83 ** f; vy[i] *= .83 ** f; }
      const dx = x[i] - mx, dy = y[i] - my, r = dx * dx + dy * dy;
      if (r < 64) { const p = (1 - r / 64) * .5 * f / (Math.sqrt(r) + .4); vx[i] += dx * p; vy[i] += dy * p - .03 * f; }
      x[i] += vx[i] * f; y[i] += vy[i] * f; moving += Math.abs(vx[i]) + Math.abs(vy[i]);
    }
    return moving / N;
  }
  function frame(t) {
    raf = 0; if (page.hidden || document.hidden) return;
    const f = Math.min(3, (t - last) / 16.7 || 1); last = t;
    if (!typed && t > next) { at = (at + 1) % shows.length; aim(shows[at], 46); next = t + (at ? 3600 : 5200); }
    if (quiet < 20) { quiet = step(f, t) < .002 ? quiet + 1 : 0; draw(); }
    raf = requestAnimationFrame(frame);
  }
  const go = () => { if (!still && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  function fit() {
    const w = cv.clientWidth; if (!w) return; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = layer.width = w * dpr; cv.height = layer.height = cv.clientHeight * dpr; k = cv.width / 70; quiet = 0; draw();
  }
  const where = e => { const r = cv.getBoundingClientRect(); mx = (e.clientX - r.left) * dpr / k - 7; my = (e.clientY - r.top) * dpr / k - 15; quiet = 0; };
  page.addEventListener('pointermove', where); page.addEventListener('pointerleave', () => { mx = my = -99; }); addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') setTimeout(() => { mx = my = -99; }, 200); });
  cv.addEventListener('click', () => { if (typed || still) return; next = 0; });

  function say(v) {
    const t = v.split('@')[0].trim().slice(0, 14); if (t === typed) return;
    const first = !typed; typed = t;
    if (t) aim(text(t), still ? 0 : first ? 26 : 7); else { at = 0; aim(V, still ? 0 : 30); next = performance.now() + 4000; }
    if (still) draw();
  }
  document.getElementById('authStep').addEventListener('input', e => say(e.target.value));
  new MutationObserver(() => say('')).observe(document.getElementById('authStep'), { childList: true });
  new MutationObserver(() => { if (!page.hidden) { fit(); go(); } }).observe(page, { attributes: true, attributeFilter: ['hidden'] });
  new ResizeObserver(fit).observe(cv); document.addEventListener('visibilitychange', go);

  const begin = () => { aim(V, 0); next = performance.now() + 2600; fit(); go(); };
  begin(); document.fonts && document.fonts.load('600 40px "Barlow Condensed"').catch(() => {});
})();
