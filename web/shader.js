// WebGL2 background: domain-warped fbm "liquid" with per-slide palettes and modes.
// Exposes window.Bg = { setScene({ palette, mode, energy }), snapshot() }.
(function () {
  const VERT = `#version 300 es
  in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;

  const FRAG = `#version 300 es
  precision highp float;
  uniform vec2 uRes;
  uniform float uTime;
  uniform vec3 uC0, uC1, uC2, uC3;
  uniform float uMode;     // 0 = liquid, 1 = bands, 2 = rings, 3 = grid glow
  uniform float uPrevMode;
  uniform float uModeT;    // 0..1 crossfade prevMode -> mode
  uniform float uEnergy;   // 0..1 motion intensity
  uniform vec2 uPointer;   // -1..1
  uniform float uPulse;    // decays after slide change
  out vec4 outColor;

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
  vec3 palette(float t){
    t = clamp(t, 0.0, 1.0);
    if (t < 0.333) return mix(uC0, uC1, smoothstep(0.0, 0.333, t));
    if (t < 0.666) return mix(uC1, uC2, smoothstep(0.333, 0.666, t));
    return mix(uC2, uC3, smoothstep(0.666, 1.0, t));
  }

  float shape(float mode, vec2 p, float f, vec2 r){
    if (mode > 0.5 && mode < 1.5) {
      // bold diagonal bands, warped
      float b = sin((p.x*1.4 + p.y*0.9)*7.0 + f*6.0 - uTime*0.6*uEnergy);
      return mix(f, smoothstep(-0.25, 0.25, b), 0.65);
    }
    if (mode > 1.5 && mode < 2.5) {
      // concentric rings pulsing from the center
      float d = length(p + (r - 0.5)*0.35);
      float ring = sin(d*22.0 - uTime*1.6*(0.3 + uEnergy) + f*4.0);
      return mix(f, smoothstep(-0.2, 0.2, ring)*0.85 + 0.1, 0.6);
    }
    if (mode > 2.5) {
      // soft grid of glowing cells (data / receipt feel)
      vec2 g = fract(p*6.0 + r*0.6) - 0.5;
      float cell = smoothstep(0.42, 0.2, max(abs(g.x), abs(g.y)));
      return mix(f, f*0.6 + cell*0.45, 0.7);
    }
    return f;
  }

  void main(){
    vec2 uv = gl_FragCoord.xy / uRes;
    vec2 p = (gl_FragCoord.xy - 0.5*uRes) / min(uRes.x, uRes.y);
    float t = uTime * (0.04 + 0.12*uEnergy);
    p += uPointer * 0.06;

    vec2 q = vec2(fbm(p*1.6 + t), fbm(p*1.6 + vec2(5.2, 1.3) - t));
    vec2 r = vec2(fbm(p*1.6 + 3.5*q + vec2(1.7, 9.2) + 1.3*t), fbm(p*1.6 + 3.5*q + vec2(8.3, 2.8) - 1.1*t));
    float f = fbm(p*1.6 + 3.0*r);

    float m = mix(shape(uPrevMode, p, f, r), shape(uMode, p, f, r), uModeT);

    vec3 col = palette(m);
    col = mix(col, uC3, smoothstep(0.55, 1.0, length(q - r)) * 0.35);
    // pulse flash on slide change
    col += uPulse * 0.25 * palette(1.0 - m);
    // vignette + film grain
    col *= mix(0.72, 1.06, smoothstep(1.25, 0.15, length(p)));
    col += (hash(gl_FragCoord.xy + fract(uTime)*100.0) - 0.5) * 0.06;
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
    cur: [hex('#111111'), hex('#222222'), hex('#333333'), hex('#444444')],
    target: null,
    mode: 0, prevMode: 0, modeT: 1, energy: 0.5, curEnergy: 0.5,
    pulse: 0,
    pointer: [0, 0], curPointer: [0, 0],
  };

  function cssFallback(pal) {
    document.body.style.background =
      `radial-gradient(120% 90% at 20% 10%, ${pal[1]}, transparent 60%),` +
      `radial-gradient(120% 90% at 90% 90%, ${pal[2]}, transparent 60%), ${pal[0]}`;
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
  for (const n of ['uRes', 'uTime', 'uC0', 'uC1', 'uC2', 'uC3', 'uMode', 'uPrevMode', 'uModeT', 'uEnergy', 'uPointer', 'uPulse']) U[n] = gl.getUniformLocation(prog, n);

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
    state.pulse *= Math.pow(0.1, dt);
    state.modeT = Math.min(1, state.modeT + dt / 1.2);
    state.curPointer[0] += (state.pointer[0] - state.curPointer[0]) * k;
    state.curPointer[1] += (state.pointer[1] - state.curPointer[1]) * k;

    gl.uniform2f(U.uRes, canvas.width, canvas.height);
    gl.uniform1f(U.uTime, reduced ? 20 : (now - t0) / 1000);
    gl.uniform3fv(U.uC0, state.cur[0]);
    gl.uniform3fv(U.uC1, state.cur[1]);
    gl.uniform3fv(U.uC2, state.cur[2]);
    gl.uniform3fv(U.uC3, state.cur[3]);
    gl.uniform1f(U.uMode, state.mode);
    gl.uniform1f(U.uPrevMode, state.prevMode);
    gl.uniform1f(U.uModeT, state.modeT * state.modeT * (3 - 2 * state.modeT));
    gl.uniform1f(U.uEnergy, reduced ? 0 : state.curEnergy);
    gl.uniform2fv(U.uPointer, state.curPointer);
    gl.uniform1f(U.uPulse, reduced ? 0 : state.pulse);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.Bg = {
    ok: true,
    setScene({ palette, mode = 0, energy = 0.5 }) {
      state.target = palette.map(hex);
      if (mode !== state.mode) { state.prevMode = state.mode; state.mode = mode; state.modeT = 0; }
      state.energy = energy;
      state.pulse = 1;
    },
    snapshot: () => canvas,
  };
})();
