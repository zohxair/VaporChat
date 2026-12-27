// Sign-in background: smoke drawn as printed ink dots, with the logo (or whatever is being typed) giving it off.
(() => {
  const cv = document.getElementById('smoke'), page = document.getElementById('auth');
  const gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) { page.classList.add('flat'); return; }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HEAD = `precision highp float; uniform vec2 R, C; uniform float T, S, X, D; uniform sampler2D A, B, F;
vec2 pic(vec2 u){ u = u + .5; if (u.x < 0. || u.x > 1. || u.y < 0. || u.y > 1.) return vec2(0.); return mix(texture2D(A, u).rg, texture2D(B, u).rg, X); } // logo, and its outline without the cut-out
`;
  // First pass, small: where the smoke is. It is soft, so it needs few pixels.
  const FIELD = HEAD + `
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a*n(p); p = mat2(1.6,1.2,-1.2,1.6)*p; a *= .5; } return s; }
vec2 bend(vec2 p){ return vec2(fbm(p + vec2(0., -T*.16)), fbm(p + vec2(5.2, 1.3 - T*.13))) - .47; }
float haze(vec2 p){ return smoothstep(.36, .82, fbm(p*1.7 + bend(p*1.5)*2.4 + vec2(0., -T*.07))); }
void main(){
  vec2 p = gl_FragCoord.xy / R.y, u = (p - C) / S, w = bend(u*2.3 + 3.), w2 = bend(u*5. + 9.); float a = 0.;
  for (int i = 1; i < 15; i++) { float f = float(i)/14.; a += pic(u - vec2(0., f*.95) + (w*1.5 + w2*.55)*f + vec2(f*f*.2, 0.)).g * pow(1.-f, 1.1); }
  float wisp = smoothstep(.3, .68, fbm(u*vec2(4.2, 2.4) + w*3. - vec2(0., T*.34)));
  gl_FragColor = vec4(haze(p), haze(p + vec2(.31, .2)), a*.115 * (.25 + wisp) * smoothstep(-.35, .3, u.y), 1.);
}`;
  // Second pass, full resolution: ink dots on turned grids, bigger where there is more smoke, and a clean logo on top.
  const PRINT = HEAD + `
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 cell(vec2 px, float ang, float c){ float s = sin(ang), k = cos(ang); mat2 m = mat2(k, -s, s, k); vec2 q = m*px/c, g = floor(q) + .5; return vec3(g*c*m, length(q - g)); }
float ink(float r, float d, float c){ float s = sqrt(clamp(d, 0., 1.))*.74; return smoothstep(.8/c, -.8/c, r - s) * smoothstep(.008, .02, d); }
vec2 logo(vec2 px){ return pic((px/R.y - C) / S); }
void main(){
  vec2 px = gl_FragCoord.xy, off = vec2(.012, -.012)*R.y; float c = 4.6*D; vec3 col = vec3(.122, .247, .816);
  vec3 q = cell(px, .26, c*1.2); col = mix(col, vec3(.071, .149, .588), ink(q.z, texture2D(F, q.xy/R).r*.95, c*1.2));
  q = cell(px, 1.1, c); float l = texture2D(F, q.xy/R).g; col = mix(col, vec3(.33, .48, 1.), ink(q.z, l*l*.42, c));
  vec2 e = logo(px), sh = logo(px - off);
  q = cell(px, .78, c); float o = texture2D(F, (q.xy - off)/R).b * 1.65; col = mix(col, vec3(1., .416, .239), max(ink(q.z, o*.95, c)*(1. - e.y), sh.x));
  q = cell(px, 1.31, c*.85); float w = texture2D(F, q.xy/R).b * 1.65; col = mix(col, vec3(1.), max(ink(q.z, pow(w, 1.7)*1.05, c*.85)*(1. - e.y), e.x));
  gl_FragColor = vec4(col + (h(floor(px/D)) - .5)*.022, 1.);
}`;
  const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const make = src => {
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }')); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, src)); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn(gl.getProgramInfoLog(p)); return null; }
    const u = {}; for (const k of ['R', 'C', 'T', 'S', 'X', 'D', 'A', 'B', 'F']) u[k] = gl.getUniformLocation(p, k);
    gl.useProgram(p); gl.uniform1i(u.A, 0); gl.uniform1i(u.B, 1); gl.uniform1i(u.F, 2); return { p, u };
  };
  const field = make(FIELD), print = make(PRINT); if (!field || !print) { page.classList.add('flat'); return; }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = [0, 1, 2].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; });
  const fb = gl.createFramebuffer(); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const art = document.createElement('canvas'), g = art.getContext('2d');
  function paint(slot, word) {
    const z = art.width / 512; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, art.width, art.width);
    g.setTransform(7.1 * z, 0, 0, 7.1 * z, 57 * z, 47 * z); g.fillStyle = '#ff0'; g.fill(new Path2D('M0 0H56V48H22L9 59V48H0Z')); g.fillStyle = '#0f0';
    if (!word) g.fill(new Path2D('M13 8h10.500L28.500 28 33.500 8H44L33.500 40h-10Z'));
    else { const f = s => { g.font = `600 ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`; }; f(40); f(Math.min(44, 40 * 49 / g.measureText(word).width)); g.textAlign = 'center'; const m = g.measureText(word); g.fillText(word, 28, 24 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2); }
    gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, tex[slot]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, art);
  }
  let on = 0, mix = 0, word = '', raf = 0, t0 = performance.now() - 40000, eased = 0, costs = [], fw = 0, fh = 0, size = .7, mid = [.5, .4], res = 1;
  function fit() {
    const r = cv.getBoundingClientRect(); if (!r.width || !r.height) return; const d = devicePixelRatio || 1;
    res = Math.max(1, Math.min(3, d < 1.75 ? d * 2 : d) * [1, .7, .45][eased]); if (r.width * r.height * res * res > 9e6) res = Math.sqrt(9e6 / r.width / r.height);
    cv.width = Math.round(r.width * res); cv.height = Math.round(r.height * res); fh = Math.min(300, Math.round(r.height / 2)); fw = Math.round(fh * r.width / r.height);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex[2]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex[2], 0);
    const w = r.width / r.height; size = Math.min(.72, w * .86); mid = [w * .5, Math.max(.37, size * .5 + .03)];
    art.width = art.height = Math.min(2048, Math.max(256, Math.round(size * cv.height))); paint(on, word); paint(1 - on, word); draw(performance.now());
  }
  function pass({ p, u }, w, h, buf, t) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, buf); gl.viewport(0, 0, w, h); gl.useProgram(p); gl.uniform2f(u.R, w, h); gl.uniform2f(u.C, mid[0], mid[1]); gl.uniform1f(u.S, size);
    gl.uniform1f(u.D, res); gl.uniform1f(u.T, (t - t0) / 1000 % 4000); gl.uniform1f(u.X, still ? on : mix); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function draw(t) {
    if (!fw) return; mix += (on - mix) * .16;
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, null); pass(field, fw, fh, fb, t); gl.bindTexture(gl.TEXTURE_2D, tex[2]); pass(print, cv.width, cv.height, null, t);
  }
  function frame(t) {
    raf = 0; if (page.hidden || document.hidden) return;
    // Time a few real draws. Only a slow graphics chip lowers the sharpness, not a tab in the background.
    if (eased < 2 && costs.length < 14) {
      const a = performance.now(); draw(t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); costs.push(performance.now() - a);
      if (costs.length === 14 && costs.slice(4).sort((a, b) => a - b)[5] > 12) { eased++; costs = []; fit(); }
    } else draw(t); raf = requestAnimationFrame(frame);
  }
  const px = new Uint8Array(4), go = () => { if (!still && !raf) raf = requestAnimationFrame(frame); };
  function say(v) { const s = v.split('@')[0].trim().slice(0, 14); if (s === word) return; word = s; on = on ? 0 : 1; paint(on, s); if (still) draw(performance.now()); }
  document.getElementById('authStep').addEventListener('input', e => say(e.target.value));
  new MutationObserver(() => say('')).observe(document.getElementById('authStep'), { childList: true });
  new MutationObserver(() => { if (!page.hidden) { fit(); go(); } }).observe(page, { attributes: true, attributeFilter: ['hidden'] });
  new ResizeObserver(fit).observe(cv); document.addEventListener('visibilitychange', go); cv.addEventListener('webglcontextlost', () => page.classList.add('flat'));
  if (document.fonts) document.fonts.load('600 40px "Barlow Condensed"').catch(() => {});
  fit(); go();
})();
