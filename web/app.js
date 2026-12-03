// Story engine: progress, autoplay, navigation, count-ups, typewriter and PNG export.
(function () {
  const D = window.__WRAPPED__;
  const stage = document.getElementById('stage');
  const story = document.getElementById('story');
  const progress = document.getElementById('progress');
  const pauseBtn = document.getElementById('pause');

  if (!D) {
    stage.innerHTML = `<section class="slide"><h2 class="h2">Sin datos</h2>
      <p class="lead">Genera tu Wrapped con <code>npx agents-wrapped</code> o <code>node bin/cli.js --sample</code>.</p></section>`;
    return;
  }

  const slides = window.buildSlides(D);
  const { fmt, compact, hours } = window.SlideUtil;
  progress.innerHTML = slides.map(() => '<i><b></b></i>').join('');
  const bars = [...progress.children];

  let index = -1;
  let elapsed = 0;
  let paused = false;
  let holding = false;
  let last = performance.now();
  let current = null;
  // dev: ?still freezes on the deep-linked slide with all animations finished
  const STILL = /[?&]still\b/.test(location.search);
  if (STILL) document.documentElement.classList.add('still');

  // ---------- Rendering ----------
  function show(i) {
    i = Math.max(0, Math.min(slides.length - 1, i));
    const s = slides[i];
    if (current) {
      const old = current;
      old.classList.add('leaving');
      setTimeout(() => old.remove(), 450);
    }
    const el = document.createElement('section');
    el.className = 'slide';
    el.dataset.id = s.id;
    el.innerHTML = s.html;
    stage.appendChild(el);
    current = el;
    index = i;
    elapsed = 0;

    // Dark base everywhere: headlines take the slide's accent colour, body text a softer white.
    story.style.setProperty('--ink', s.ink);
    story.style.setProperty('--ink-soft', 'rgba(255,255,255,.74)');
    story.style.setProperty('--card', 'rgba(16,16,18,.55)');
    story.style.textShadow = 'none';
    window.Bg.setScene(s, { instant: STILL });
    paintChrome(s.palette);

    bars.forEach((b, k) => {
      b.classList.toggle('done', k < i);
      b.firstChild.style.width = k < i ? '100%' : '0';
    });
    fitText(el);
    runCounters(el);
    runTypewriter(el);
    el.querySelectorAll('[data-action]').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (btn.dataset.action === 'download') downloadCard();
      if (btn.dataset.action === 'replay') show(0);
    }));
  }

  // iOS Safari paints the status-bar and toolbar areas with the page background
  // (and theme-color). Match them to the shader's darkened edge so there are no black bands.
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  function paintChrome(palette) {
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [a, b] = [rgb(palette[0]), rgb(palette[1])];
    const edge = a.map((v, i) => Math.round((v * 0.55 + b[i] * 0.45) * 0.85));
    const color = `rgb(${edge.join(',')})`;
    document.documentElement.style.setProperty('--page', color);
    if (themeMeta) themeMeta.setAttribute('content', color);
  }

  // Shrink big numbers so they stay on one line. Measured with the counter's final
  // value (the count-up starts at "0", which is narrower than the end result).
  function fitText(el) {
    el.querySelectorAll('.mega, .giant').forEach((node) => {
      const counters = [...node.querySelectorAll('[data-count]')];
      const saved = counters.map((c) => c.textContent);
      counters.forEach((c) => {
        const div = Number(c.dataset.div || 1);
        const v = Number(c.dataset.count) / div;
        c.textContent = div > 1 ? v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : fmt(v);
      });
      // restore the slide's own size (some slides set one inline) before measuring
      if (node.dataset.baseSize === undefined) node.dataset.baseSize = node.style.fontSize;
      node.style.fontSize = node.dataset.baseSize;
      let size = parseFloat(getComputedStyle(node).fontSize);
      const avail = node.clientWidth;
      if (node.scrollWidth > avail) {
        size = Math.max(20, Math.floor(size * (avail / node.scrollWidth)));
        node.style.fontSize = `${size}px`;
        while (node.scrollWidth > avail && size > 20) node.style.fontSize = `${--size}px`;
      }
      counters.forEach((c, i) => { c.textContent = saved[i]; });
    });
  }
  addEventListener('resize', () => current && fitText(current));

  function runCounters(el) {
    el.querySelectorAll('[data-count]').forEach((node) => {
      const target = Number(node.dataset.count);
      const div = Number(node.dataset.div || 1);
      const t0 = performance.now() + 350;
      const len = STILL ? 0 : 1700;
      const tick = (now) => {
        const p = len ? Math.max(0, Math.min(1, (now - t0) / len)) : 1;
        const e = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
        const v = (target * e) / div;
        node.textContent = div > 1 ? v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : fmt(v);
        if (p < 1 && node.isConnected) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function runTypewriter(el) {
    el.querySelectorAll('[data-type]').forEach((node) => {
      const text = node.dataset.type;
      let n = 0;
      const step = Math.max(1, Math.round(text.length / 120));
      const start = () => {
        const id = setInterval(() => {
          n = Math.min(text.length, n + step);
          node.textContent = text.slice(0, n);
          if (n >= text.length || !node.isConnected) { clearInterval(id); node.classList.remove('caret'); }
        }, 28);
      };
      if (STILL) { node.textContent = text; node.classList.remove('caret'); return; }
      setTimeout(start, 700);
    });
  }

  // ---------- Timeline ----------
  function loop(now) {
    const dt = now - last;
    last = now;
    const s = slides[index];
    if (s && !paused && !holding && !document.hidden) {
      elapsed += dt;
      const p = Math.min(1, elapsed / s.duration);
      bars[index].firstChild.style.width = `${p * 100}%`;
      if (p >= 1 && index < slides.length - 1) show(index + 1);
    }
    requestAnimationFrame(loop);
  }

  const next = () => (index < slides.length - 1 ? show(index + 1) : null);
  const prev = () => show(elapsed > 1200 || index === 0 ? index : index - 1);
  const setPaused = (v) => {
    paused = v;
    pauseBtn.textContent = v ? '▶' : '❚❚';
    pauseBtn.setAttribute('aria-label', v ? 'Reanudar' : 'Pausar');
  };

  // Tap = navigate, long press = hold
  for (const [id, fn] of [['next', next], ['prev', prev]]) {
    const btn = document.getElementById(id);
    let downAt = 0, timer = null;
    btn.addEventListener('pointerdown', () => {
      downAt = performance.now();
      timer = setTimeout(() => { holding = true; }, 220);
    });
    const up = () => {
      clearTimeout(timer);
      const wasHold = holding || performance.now() - downAt > 220;
      holding = false;
      return wasHold;
    };
    btn.addEventListener('pointerup', () => { if (!up()) fn(); });
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  }
  pauseBtn.addEventListener('click', () => setPaused(!paused));

  // Swipe
  let sx = null;
  story.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  story.addEventListener('touchend', (e) => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx;
    if (Math.abs(dx) > 60) (dx < 0 ? next : prev)();
    sx = null;
  });

  addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'l') next();
    else if (e.key === 'ArrowLeft' || e.key === 'h') prev();
    else if (e.key === ' ') { e.preventDefault(); setPaused(!paused); }
    else if (e.key === 'Home') show(0);
    else if (e.key === 'End') show(slides.length - 1);
  });

  // Deep link: #slide-id
  const start = Math.max(0, slides.findIndex((s) => `#${s.id}` === location.hash));
  show(start);
  if (STILL) setPaused(true);
  requestAnimationFrame(loop);

  // ---------- Share card (1080x1920 PNG) ----------
  function downloadCard() {
    const W = 1080, H = 1920;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const bg = window.Bg.snapshot();
    if (bg) {
      const s = Math.max(W / bg.width, H / bg.height);
      ctx.drawImage(bg, (W - bg.width * s) / 2, (H - bg.height * s) / 2, bg.width * s, bg.height * s);
    } else {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#0d0221'); g.addColorStop(1, '#be185d');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.fillRect(0, 0, W, H);

    const F = '"SF Pro Display", -apple-system, "Helvetica Neue", Inter, system-ui, sans-serif';
    const text = (str, x, y, size, weight = 800, color = '#fff', max = W - 160) => {
      ctx.font = `${weight} ${size}px ${F}`;
      ctx.fillStyle = color;
      let s = String(str);
      while (ctx.measureText(s).width > max && s.length > 3) s = s.slice(0, -2) + '…';
      ctx.fillText(s, x, y);
    };
    const T = D.totals;
    ctx.textBaseline = 'alphabetic';
    text(`AGENTS WRAPPED ${D.year}`, 80, 170, 34, 800, 'rgba(255,255,255,.8)');
    text(`${D.personality.emoji} ${D.personality.name}`, 80, 290, 84, 900);

    const col = (x, title, items, y) => {
      text(title.toUpperCase(), x, y, 28, 800, 'rgba(255,255,255,.7)', 420);
      items.forEach((it, i) => text(`${i + 1}. ${it}`, x, y + 70 + i * 62, 44, 800, '#fff', 420));
    };
    col(80, 'Top modelos', D.models.slice(0, 5).map((m) => m.name), 440);
    col(560, 'Top proyectos', D.projects.slice(0, 5).map((p) => p.name), 440);

    const big = (x, y, label, value) => {
      text(label.toUpperCase(), x, y, 28, 800, 'rgba(255,255,255,.7)', 420);
      text(value, x, y + 92, 82, 900, '#fff', 440);
    };
    big(80, 1010, 'Tokens', compact(T.tokens.total));
    big(560, 1010, 'Horas', fmt(hours(T.activeMs)));
    big(80, 1220, 'Prompts', fmt(T.prompts));
    big(560, 1220, 'Sesiones', fmt(T.sessions));
    big(80, 1430, 'Herramienta top', D.tools[0]?.name || '—');

    let x = 80;
    for (const a of D.agents) {
      ctx.font = `800 36px ${F}`;
      const w = ctx.measureText(a.name).width + 90;
      ctx.fillStyle = 'rgba(0,0,0,.3)';
      ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, 1680, w, 76, 38); else ctx.rect(x, 1680, w, 76); ctx.fill();
      ctx.fillStyle = a.color;
      ctx.beginPath(); ctx.arc(x + 38, 1718, 12, 0, Math.PI * 2); ctx.fill();
      text(a.name, x + 64, 1731, 36, 800);
      x += w + 16;
    }

    c.toBlob(async (blob) => {
      const name = `agents-wrapped-${D.year}.png`;
      // Mobile (HTTPS/localhost only): native share sheet -> "Guardar imagen"
      const fileObj = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [fileObj] })) {
        try { await navigator.share({ files: [fileObj], title: `Agents Wrapped ${D.year}` }); return; }
        catch (err) { if (err.name === 'AbortError') return; }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }, 'image/png');
  }
})();
