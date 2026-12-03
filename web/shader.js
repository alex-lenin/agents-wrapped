// WebGL2 background inspired by the 2026 Wrapped look: a near-black base with
// "thermal camera" iridescent bands (like topographic contours) that live at the
// top and bottom edges, leave the centre dark for text, and pulse to a beat.
// Exposes window.Bg = { setScene({ palette, mode, energy, cover }), snapshot() }.
//   palette: [base, c1, c2, c3]  base = dark background, c1..c3 = band colours (dark -> bright)
//   mode:    0 = blobs (warped noise)  1 = swirl bands  2 = ripples from the edges  3 = topo islands
//   energy:  0..1 motion speed / beat strength
//   cover:   0..1 how far the colour reaches into the screen from the edges
(function () {
  const VERT = `#version 300 es
  in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

  const FRAG = `#version 300 es
  precision highp float;
  uniform vec2 uRes;
  uniform float uTime;
  uniform vec3 uBase, uC1, uC2, uC3;
  uniform float uMode, uPrevMode, uModeT;
  uniform float uEnergy;
  uniform float uCover;
  uniform vec2 uPointer;
  uniform float uPulse;
  out vec4 outColor;

  const float TAU = 6.2831853;

  float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++){ v += a*noise(p); p = r*p*2.02 + 3.1; a *= 0.5; }
    return v;
  }

  // Thermal ramp: base -> c1 -> c2 -> c3 -> soft white highlight
  vec3 thermal(float v){
    v = clamp(v, 0.0, 1.0);
    vec3 col = mix(uBase, uC1, smoothstep(0.0, 0.32, v));
    col = mix(col, uC2, smoothstep(0.30, 0.62, v));
    col = mix(col, uC3, smoothstep(0.60, 0.88, v));
    col = mix(col, mix(uC3, vec3(1.0), 0.55), smoothstep(0.9, 1.0, v));
    return col;
  }

  // Each mode returns (value for the thermal ramp, visibility mask)
  vec2 field(float mode, vec2 p, float t, float beat, float edge){
    vec2 w = vec2(fbm(p*1.1 + t*0.15), fbm(p*1.1 + vec2(7.3, 2.1) - t*0.12)) - 0.5;

    if (mode < 0.5) {
      // warped blobs, contour bands
      float f = fbm(p*1.25 + 1.6*w + vec2(0.0, t*0.2));
      float v = 0.5 - 0.5*cos(TAU*(f*5.5 - t*0.18));
      float m = smoothstep(1.0 - uCover - 0.25, 1.0 - uCover + 0.35, edge + (f - 0.5)*0.9);
      return vec2(v*(0.6 + 0.55*f), m);
    }
    if (mode < 1.5) {
      // swirling bands (like a marbled vinyl)
      // no atan(): it has a seam. Swirl = radius + angle-periodic wobble + warped noise.
      vec2 c = p - vec2(0.35, 1.25);   // centre off-screen: no visible pinch point
      float r = length(c);
      vec2 dir = c / max(r, 1e-3);
      float s = r*2.2 + 0.35*(dir.x*dir.y*2.0) + 0.25*dir.x + fbm(p*1.6 + w*2.0)*1.6 - t*0.25;
      float v = 0.5 - 0.5*cos(TAU*s*2.2);
      float m = smoothstep(1.0 - uCover - 0.2, 1.0 - uCover + 0.4, edge + w.x*0.6);
      return vec2(v, m);
    }
    if (mode < 2.5) {
      // ripples pulsing out from emitters just beyond the top and bottom edges
      vec2 q = p + w*0.22;
      float dTop = length((q - vec2(0.0,  1.35)) * vec2(0.55, 1.0));
      float dBot = length((q - vec2(0.0, -1.35)) * vec2(0.55, 1.0));
      float d = min(dTop, dBot);
      float v = 0.5 - 0.5*cos(TAU*(d*4.2 - t*0.9 - beat*0.08));
      v *= smoothstep(1.35, 0.55, d);                       // bands fade with distance
      float m = smoothstep(1.05 + uCover*0.5, 0.45, d);
      return vec2(v, m);
    }
    // topographic islands: contour lines inside organic shapes
    float h = fbm(p*1.7 + w*1.2 + vec2(t*0.08, 0.0));
    float v = 0.5 - 0.5*cos(TAU*(h*7.0 - t*0.1));
    float island = smoothstep(0.42, 0.58, h);
    float m = island * smoothstep(1.0 - uCover - 0.35, 1.0 - uCover + 0.3, edge + 0.25);
    return vec2(v*0.85 + island*0.15, m);
  }

  void main(){
    vec2 uv = gl_FragCoord.xy / uRes;
    vec2 p = (gl_FragCoord.xy - 0.5*uRes) / min(uRes.x, uRes.y);
    p += uPointer * 0.04;
    float t = uTime * (0.35 + 0.9*uEnergy);
    // a soft "kick" at ~112 bpm: the 2026 visuals react to audio, we fake a beat
    float beat = pow(0.5 + 0.5*sin(uTime*TAU*1.87), 6.0) * uEnergy;
    float edge = abs(uv.y - 0.5) * 2.0;                     // 0 centre .. 1 top/bottom

    vec2 a = field(uPrevMode, p, t, beat, edge);
    vec2 b = field(uMode, p, t, beat, edge);
    vec2 fm = mix(a, b, uModeT);

    float m = clamp(fm.y * (1.0 + beat*0.25 + uPulse*0.5), 0.0, 1.0);
    vec3 col = mix(uBase, thermal(fm.x) * 1.12, m);
    // faint coloured haze so the dark area isn't flat
    col += uC1 * 0.06 * smoothstep(0.2, 1.0, edge);
    // keep the reading zone calm
    col = mix(col, uBase, smoothstep(0.55, 0.0, edge) * 0.35);
    // film grain
    col += (hash(gl_FragCoord.xy + fract(uTime)*100.0) - 0.5) * 0.05;
    outColor = vec4(col, 1.0);
  }`;

  const hex = (h) => {
    const n = parseInt(h.replace('#', ''), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };

  const canvas = document.getElementById('bg');
  const gl = canvas && canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const state = {
    cur: [hex('#161618'), hex('#161618'), hex('#161618'), hex('#161618')],
    target: null,
    mode: 0, prevMode: 0, modeT: 1,
    energy: 0.5, curEnergy: 0.5,
    cover: 0.4, curCover: 0,
    pulse: 0,
    pointer: [0, 0], curPointer: [0, 0],
  };

  function cssFallback(pal) {
    document.body.style.background =
      `radial-gradient(90% 40% at 50% 0%, ${pal[2]}, transparent 70%),` +
      `radial-gradient(90% 40% at 50% 100%, ${pal[1]}, transparent 70%), ${pal[0]}`;
  }

  if (!gl) {
    window.Bg = { setScene: ({ palette }) => cssFallback(palette), snapshot: () => null, ok: false };
    if (canvas) canvas.remove();
    return;
  }

  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const U = {};
  for (const n of ['uRes', 'uTime', 'uBase', 'uC1', 'uC2', 'uC3', 'uMode', 'uPrevMode', 'uModeT', 'uEnergy', 'uCover', 'uPointer', 'uPulse']) {
    U[n] = gl.getUniformLocation(prog, n);
  }

  // Render at reduced resolution: the image is soft by nature, so this is free quality.
  const SCALE = 0.5;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // use the CSS box (100lvh on iOS), not innerHeight, so the image isn't stretched
    canvas.width = Math.round((canvas.clientWidth || innerWidth) * dpr * SCALE);
    canvas.height = Math.round((canvas.clientHeight || innerHeight) * dpr * SCALE);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  addEventListener('resize', resize);
  resize();

  addEventListener('pointermove', (e) => {
    state.pointer = [(e.clientX / innerWidth) * 2 - 1, -((e.clientY / innerHeight) * 2 - 1)];
  });

  const t0 = performance.now();
  let last = t0;
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    const k = 1 - Math.pow(0.02, dt); // ~ framerate independent easing
    if (state.target) {
      for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) state.cur[i][c] += (state.target[i][c] - state.cur[i][c]) * k;
    }
    state.curEnergy += (state.energy - state.curEnergy) * k;
    state.curCover += (state.cover - state.curCover) * k;
    state.pulse *= Math.pow(0.08, dt);
    state.modeT = Math.min(1, state.modeT + dt / 1.2);
    state.curPointer[0] += (state.pointer[0] - state.curPointer[0]) * k;
    state.curPointer[1] += (state.pointer[1] - state.curPointer[1]) * k;

    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, reduced ? 20 : (now - t0) / 1000);
    gl.uniform3fv(U.uBase, state.cur[0]);
    gl.uniform3fv(U.uC1, state.cur[1]);
    gl.uniform3fv(U.uC2, state.cur[2]);
    gl.uniform3fv(U.uC3, state.cur[3]);
    gl.uniform1f(U.uMode, state.mode);
    gl.uniform1f(U.uPrevMode, state.prevMode);
    gl.uniform1f(U.uModeT, state.modeT * state.modeT * (3 - 2 * state.modeT));
    gl.uniform1f(U.uEnergy, reduced ? 0 : state.curEnergy);
    gl.uniform1f(U.uCover, state.curCover);
    gl.uniform2fv(U.uPointer, state.curPointer);
    gl.uniform1f(U.uPulse, reduced ? 0 : state.pulse);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.Bg = {
    ok: true,
    setScene({ palette, mode = 0, energy = 0.5, cover = 0.4 }, { instant = false } = {}) {
      state.target = palette.map(hex);
      if (mode !== state.mode) { state.prevMode = state.mode; state.mode = mode; state.modeT = 0; }
      state.energy = energy;
      state.cover = cover;
      state.pulse = 1;
      if (instant) { // screenshots: jump straight to the final look
        state.cur = state.target.map((c) => c.slice());
        state.prevMode = mode; state.modeT = 1;
        state.curEnergy = energy; state.curCover = cover; state.pulse = 0;
      }
    },
    snapshot: () => canvas,
  };
})();
