// Sign-in background: smoke drawn as printed ink dots, with the logo (or whatever is being typed) giving it off.
(() => {
  const cv = document.getElementById('smoke'), page = document.getElementById('auth');
  const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) { page.classList.add('flat'); return; }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FS = `precision highp float;
uniform vec2 R, C, M; uniform float T, S, K, X, D; uniform sampler2D A, B;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a*n(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
vec2 bend(vec2 p){ return vec2(fbm(p + vec2(0., -T*.16)), fbm(p + vec2(5.2, 1.3 - T*.13))) - .47; }
vec2 pic(vec2 u){ u = u + .5; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) return vec2(0.); return mix(texture2D(A, u).rg, texture2D(B, u).rg, X); } // logo, and its outline without the cut-out
vec2 blow(vec2 p){ vec2 d = p - M; float r = dot(d, d); return d * exp(-r * 26.) * 1.5; }
float haze(vec2 p){ vec2 w = bend(p*1.5); return smoothstep(.36, .82, fbm(p*1.7 + w*2.4 + blow(p)*3. + vec2(0., -T*.07))); }
vec2 body(vec2 p){ // x: solid logo, y: smoke coming off it
  vec2 u = (p - C) / S - blow(p) / S; vec2 w = bend(u*2.3 + 3.), w2 = bend(u*5. + 9.);
  float a = 0.; for (int i = 1; i < 11; i++) { float f = float(i)/10.; a += pic(u - vec2(0., f*.95) + (w*1.5 + w2*.55)*f + vec2(f*f*.2, 0.)).g * pow(1.-f, 1.1); }
  vec2 l = pic(u + w2*.022); float wisp = smoothstep(.3, .68, fbm(u*vec2(4.2, 2.4) + w*3. - vec2(0., T*.34)));
  return vec2(l.x, a*.27 * (.25 + wisp) * smoothstep(-.35, .3, u.y) * (1. - l.y)); }
// one ink: dots on a turned grid, bigger where there is more smoke
vec3 cell(vec2 px, float ang, float c){ float s = sin(ang), k = cos(ang); mat2 m = mat2(k, -s, s, k); vec2 q = m*px/c, g = floor(q) + .5; return vec3(g*c*m, length(q - g)); }
float dot_(float r, float d, float c){ float s = sqrt(clamp(d, 0., 1.))*.74; return smoothstep(1.1/c, -1.1/c, r - s) * step(.012, d); }
void main(){
  vec2 px = gl_FragCoord.xy; float c = 6.5*D, m = R.y; vec3 col = vec3(.122, .247, .816);
  vec3 q = cell(px, .26, c*1.25); col = mix(col, vec3(.071, .149, .588), dot_(q.z, haze(q.xy/m)*.95, c*1.25));
  q = cell(px, 1.1, c); col = mix(col, vec3(.33, .48, 1.), dot_(q.z, pow(haze(q.xy/m + vec2(.31, .2)), 2.)*.42*K, c));
  q = cell(px, .78, c); vec2 b = body(q.xy/m - vec2(.012, -.012)); col = mix(col, vec3(1., .416, .239), dot_(q.z, max(b.x*.98, b.y*.95), c));
  q = cell(px, 1.31, c*.82); b = body(q.xy/m); col = mix(col, vec3(1.), max(dot_(q.z, pow(b.y, 1.7)*1.05, c*.82), smoothstep(.45, .6, body(px/m).x)));
  col += (h(px + fract(T)*61.) - .5)*.055; gl_FragColor = vec4(col, 1.);
}`;
  const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }')); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(pr)); page.classList.add('flat'); return; }
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a');
  const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; for (const k of ['R', 'C', 'M', 'T', 'S', 'K', 'X', 'D', 'A', 'B']) U[k] = gl.getUniformLocation(pr, k);
  const tex = [0, 1].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; });
  gl.uniform1i(U.A, 0); gl.uniform1i(U.B, 1); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const art = document.createElement('canvas'); art.width = art.height = 512; const g = art.getContext('2d');
  function paint(slot, word) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
    g.setTransform(7.1, 0, 0, 7.1, 57, 47); g.fillStyle = '#ff0'; g.fill(new Path2D('M0 0H56V48H22L9 59V48H0Z')); g.fillStyle = '#0f0';
    if (!word) g.fill(new Path2D('M13 8h10.500L28.500 28 33.500 8H44L33.500 40h-10Z'));
    else { const f = s => { g.font = `600 ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`; }; f(40); f(Math.min(44, 40 * 49 / g.measureText(word).width)); g.textAlign = 'center'; const m = g.measureText(word); g.fillText(word, 28, 24 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); }
    gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, tex[slot]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, art);
  }
  let on = 0, mix = 0, word = '', mx = 9, my = 9, gx = 9, gy = 9, raf = 0, dpr = 1, t0 = performance.now() - 40000, slow = 0, last = 0;
  paint(0, ''); paint(1, '');
  function fit() {
    const r = page.getBoundingClientRect(); if (!r.width) return; dpr = Math.min(slow > 1 ? .75 : 1.5, devicePixelRatio || 1);
    cv.width = r.width * dpr; cv.height = r.height * dpr; gl.viewport(0, 0, cv.width, cv.height);
    const w = r.width / r.height, wide = r.width >= 900, left = wide ? (Math.max(28, Math.min(104, r.width * .07)) + 430) / r.height : 0;
    const s = wide ? Math.min(.72, (w - left) * .9) : Math.min(.31, w * .62);
    gl.uniform2f(U.R, cv.width, cv.height); gl.uniform1f(U.S, s); gl.uniform1f(U.D, dpr); gl.uniform1f(U.K, wide ? 1 : .6);
    gl.uniform2f(U.C, wide ? left + (w - left) * .52 : w * .5, wide ? .37 : 1 - (s * .5 + .115)); if (still) draw(performance.now());
  }
  function draw(t) {
    mix += (on - mix) * .14; gx += (mx - gx) * .14; gy += (my - gy) * .14;
    gl.uniform1f(U.T, (t - t0) / 1000 % 4000); gl.uniform1f(U.X, still ? on : mix); gl.uniform2f(U.M, gx, gy); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function frame(t) {
    raf = 0; if (page.hidden || document.hidden) return;
    // Drop the sharpness, not the speed, on slower phones.
    if (last && slow < 2 && t - last > 40 && t - last < 400) { if ((frame.bad = (frame.bad || 0) + 1) > 25) { slow = 2; fit(); } } last = t;
    draw(t); raf = requestAnimationFrame(frame);
  }
  const go = () => { last = 0; if (!still && !raf) raf = requestAnimationFrame(frame); };
  page.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mx = (e.clientX - r.left) / r.height; my = 1 - (e.clientY - r.top) / r.height; if (gx > 8) { gx = mx; gy = my; } });
  page.addEventListener('pointerleave', () => { mx = my = gx = gy = 9; });
  function say(v) { const s = v.split('@')[0].trim().slice(0, 14); if (s === word) return; word = s; on = on ? 0 : 1; paint(on, s); if (still) draw(performance.now()); }
  document.getElementById('authStep').addEventListener('input', e => say(e.target.value));
  new MutationObserver(() => say('')).observe(document.getElementById('authStep'), { childList: true });
  new MutationObserver(() => { if (!page.hidden) { fit(); go(); } }).observe(page, { attributes: true, attributeFilter: ['hidden'] });
  new ResizeObserver(fit).observe(page); document.addEventListener('visibilitychange', go); cv.addEventListener('webglcontextlost', () => page.classList.add('flat'));
  if (document.fonts) document.fonts.load('600 40px "Barlow Condensed"').catch(() => {});
  fit(); go();
})();
