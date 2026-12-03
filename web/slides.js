// Slide definitions. window.buildSlides(data) -> [{ id, palette, mode, energy, ink, duration, html, onEnter? }]
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('es-ES');
  const fmt = (n) => nf.format(Math.round(n || 0));
  const compact = (n) => {
    n = n || 0;
    if (n >= 1e9) return `${(n / 1e9).toLocaleString('es-ES', { maximumFractionDigits: 2 })} mil M`;
    if (n >= 1e6) return `${(n / 1e6).toLocaleString('es-ES', { maximumFractionDigits: 1 })} M`;
    if (n >= 1e4) return `${(n / 1e3).toLocaleString('es-ES', { maximumFractionDigits: 1 })} k`;
    return fmt(n);
  };
  const hours = (ms) => (ms || 0) / 3.6e6;
  const dur = (ms) => {
    const h = Math.floor(hours(ms));
    const m = Math.round(((ms || 0) % 3.6e6) / 6e4);
    return h ? `${h} h ${m ? m + ' min' : ''}`.trim() : `${m} min`;
  };
  const dateFmt = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long' });
  const dateLong = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  const date = (t) => (t ? dateFmt.format(new Date(t)) : '');
  const timeFmt = new Intl.DateTimeFormat('es-ES', { hour: 'numeric', minute: '2-digit' });
  const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  // r(): reveal wrapper with stagger delay
  const r = (html, d = 0, cls = '') => `<div class="r ${cls}" style="--d:${d}">${html}</div>`;
  const count = (n, opts = '') => `<span data-count="${Math.round(n || 0)}" ${opts}>0</span>`;

  window.SlideUtil = { esc, fmt, compact, dur, date, hours };

  window.buildSlides = function (D) {
    const A = Object.fromEntries(D.agents.map((a) => [a.id, a]));
    const agentName = (id) => A[id]?.name || id;
    const agentColor = (id) => A[id]?.color || '#fff';
    const dot = (id) => `<i class="dot" style="background:${agentColor(id)}"></i>`;
    const T = D.totals;
    const slides = [];
    const add = (s) => slides.push({ mode: 0, energy: 0.5, cover: 0.4, ink: '#fff', duration: 7000, ...s });

    // 1. Intro ------------------------------------------------------------
    add({
      id: 'intro',
      palette: ['#18181b', '#5b3fd6', '#7fbf2a', '#c8f56a'],
      ink: '#c4f36b',
      mode: 0,
      energy: 0.7,
      cover: 0.55,
      duration: 5500,
      html: `
        ${r(`<p class="kicker">Tu año con agentes</p>`, 0)}
        ${r(`<h1 class="giant">${D.year}</h1>`, 120, 'pop')}
        ${r(`<h2 class="h2">Wrapped</h2>`, 260)}
        ${r(`<p class="lead">Las sesiones, los tokens y los prompts de este año, contados a partir de los registros guardados en tu máquina.</p>`, 400)}
        ${r(`<div class="chips">${D.agents.map((a) => `<span class="chip">${dot(a.id)}${esc(a.name)}</span>`).join('')}</div>`, 560)}
      `,
    });

    // 2. Intro track → first prompt ------------------------------------------
    if (D.firstPrompt) {
      const meets = [...D.agents].filter((a) => a.firstSeen).sort((a, b) => a.firstSeen - b.firstSeen);
      add({
        id: 'first',
        palette: ['#18181b', '#0e6e6a', '#2fd3b0', '#e5ff9e'],
        ink: '#6ef0cf',
        mode: 1,
        energy: 0.5,
        cover: 0.4,
        duration: 9000,
        html: `
          ${r(`<p class="kicker">Tu primer prompt del año</p>`, 0)}
          ${r(`<h2 class="h2">Todo empezó el ${date(D.firstPrompt.t)}</h2>`, 120)}
          ${r(`<p class="lead">a las ${timeFmt.format(new Date(D.firstPrompt.t))}, en <strong>${esc(agentName(D.firstPrompt.agent))}</strong>:</p>`, 260)}
          ${r(`<div class="card"><p class="quote caret" data-type="${esc(D.firstPrompt.text)}"></p></div>`, 380)}
          ${meets.length > 1 ? r(`<div class="chips">${meets.map((a) => `<span class="chip">${dot(a.id)}${esc(a.name)} · desde el ${date(a.firstSeen)}</span>`).join('')}</div>`, 900) : ''}
        `,
      });
    }

    // 3. Minutes listened → hours with agents ---------------------------------
    const h = hours(T.activeMs);
    add({
      id: 'time',
      palette: ['#18181b', '#3b2fb8', '#7c6cf2', '#c9f2ff'],
      ink: '#a99cff',
      mode: 2,
      energy: 0.6,
      cover: 0.45,
      html: `
        ${r(`<p class="kicker">Tiempo con tus agentes</p>`, 0)}
        ${r(`<div class="giant">${count(h)}<span class="unit">horas</span></div>`, 120, 'pop')}
        ${r(`<p class="lead">Es lo que suman los turnos en los que un agente estuvo trabajando para ti. Equivale a <strong>${fmt(h / 2)} películas</strong> seguidas.</p>`, 300)}
        ${r(`<div class="stats">
          <div class="card stat"><b>${count(T.sessions)}</b><span>sesiones</span></div>
          <div class="card stat"><b>${count(T.prompts)}</b><span>prompts escritos</span></div>
          <div class="card stat"><b>${count(T.activeDays)}</b><span>días activos</span></div>
          <div class="card stat"><b>${count(T.longestStreak)}</b><span>días de racha</span></div>
        </div>`, 460)}
      `,
    });

    // 4. Tokens -----------------------------------------------------------------
    if (T.tokens.total) {
      const withTokens = D.agents.filter((a) => a.tokens.total);
      const cacheAgent = withTokens.find((a) => a.tokens.cacheRead > 0);
      const cacheShare = cacheAgent ? cacheAgent.tokens.cacheRead / cacheAgent.tokens.total : 0;
      const quijotes = T.tokens.total / 530000; // ~ Don Quijote en tokens
      add({
        id: 'tokens',
        palette: ['#18181b', '#b8321f', '#ff8a3d', '#ffe08a'],
        ink: '#ffb37a',
        mode: 0,
        energy: 1.0,
        cover: 0.5,
        duration: 8000,
        html: `
          ${r(`<p class="kicker">Tokens procesados</p>`, 0)}
          ${r(`<div class="mega">${count(T.tokens.total)}</div>`, 120, 'pop')}
          ${r(`<p class="lead">Equivale a leer <strong>${fmt(quijotes)} veces</strong> el Quijote completo.</p>`, 300)}
          ${r(`<div class="card">
            <div class="bar" style="height:14px">${withTokens.map((a, i) => `<i style="--d:${i * 120};width:${(a.tokens.total / T.tokens.total) * 100}%;background:${a.color}"></i>`).join('')}</div>
            <ul class="rank" style="margin-top:14px">${withTokens.map((a) => `
              <li style="grid-template-columns:1fr auto"><span class="sub" style="font-size:15px;color:var(--ink)">${dot(a.id)}${esc(a.name)}</span><span class="v">${compact(a.tokens.total)}</span></li>`).join('')}
            </ul>
          </div>`, 460)}
          ${r(`<p class="footnote">${cacheShare > 0.05 ? `En ${esc(cacheAgent.name)}, el ${Math.round(cacheShare * 100)}% fueron lecturas de caché. ` : ''}${T.costUSD ? `Costo estimado de Claude Code: US$${fmt(T.costUSD)}. ` : ''}${D.agents.filter((a) => !a.tokens.total).map((a) => `${esc(a.name)} no guarda tokens.`).join(' ')}</p>`, 700)}
        `,
      });
    }

    // 5. Top artists → top models (trading card) ---------------------------------
    if (D.models.length) {
      const m0 = D.models[0];
      const maxT = Math.max(1, ...D.models.map((m) => m.tokens));
      const maxS = Math.max(1, ...D.models.map((m) => m.sessions));
      const share = (m) => (m.tokens ? m.tokens / maxT : m.sessions / maxS) * 100;
      add({
        id: 'models',
        palette: ['#18181b', '#1d6fd1', '#e0569b', '#ffd1e6'],
        ink: '#7ee0f5',
        mode: 1,
        energy: 0.5,
        cover: 0.35,
        duration: 9000,
        html: `
          ${r(`<p class="kicker">Tus modelos más usados</p>`, 0)}
          ${r(`<div class="tcard">
            <div class="tc-top"><span>#1 · ${D.year}</span><span>${esc(agentName(m0.agent))}</span></div>
            <div class="tc-name">${esc(m0.name)}</div>
            <div class="tc-grid">
              <div><b>${compact(m0.tokens)}</b>tokens</div>
              <div><b>${fmt(m0.sessions)}</b>sesiones</div>
              <div><b>${compact(m0.calls)}</b>respuestas</div>
            </div>
          </div>`, 120, 'pop')}
          ${r(`<ol class="rank">${D.models.slice(1, 5).map((m, i) => `
            <li style="grid-template-columns:44px 1fr 72px"><span class="n">${i + 2}</span>
              <div><div class="name">${esc(m.name)}</div>
                <div class="bar"><i style="--d:${i * 100};width:${share(m)}%;background:${agentColor(m.agent)}"></i></div></div>
              <span class="v" style="text-align:right">${m.tokens ? compact(m.tokens) : fmt(m.sessions) + ' ses.'}</span></li>`).join('')}
          </ol>`, 400)}
        `,
      });
    }

    // 6. Top songs → top projects ----------------------------------------------------
    if (D.projects.length) {
      const p0 = D.projects[0];
      add({
        id: 'projects',
        palette: ['#18181b', '#3c7d1a', '#f0706a', '#a5ecf5'],
        ink: '#d4f26a',
        mode: 3,
        energy: 0.5,
        cover: 0.35,
        html: `
          ${r(`<p class="kicker">Tus proyectos más trabajados</p>`, 0)}
          ${r(`<h2 class="h2">${esc(p0.name)}</h2>`, 120)}
          ${r(`<p class="lead">Le dedicaste <strong>${dur(p0.activeMs)}</strong> en ${fmt(p0.sessions)} sesiones. ${Object.keys(p0.agents).length > 1 ? `Trabajaste en él con ${Object.keys(p0.agents).map(agentName).join(', ').replace(/, ([^,]*)$/, ' y $1')}.` : ''}</p>`, 260)}
          ${r(`<ol class="rank">${D.projects.map((p, i) => `
            <li><span class="n">${i + 1}</span>
              <div><div class="name">${esc(p.name)}</div><div class="sub">${Object.keys(p.agents).map((a) => dot(a)).join('')} ${fmt(p.sessions)} sesiones · ${fmt(p.prompts || 0)} prompts</div></div>
              <span class="v">${dur(p.activeMs)}</span></li>`).join('')}
          </ol>`, 420)}
        `,
      });
    }

    // 7. Genres → tools ----------------------------------------------------------------
    if (D.tools.length) {
      const t0 = D.tools[0];
      const maxC = t0.count;
      add({
        id: 'tools',
        palette: ['#18181b', '#c2414b', '#2bb5c9', '#b8f0f5'],
        ink: '#ff9e8a',
        mode: 3,
        energy: 0.5,
        cover: 0.35,
        html: `
          ${r(`<p class="kicker">La herramienta más usada</p>`, 0)}
          ${r(`<h2 class="h1">${esc(t0.name)}</h2>`, 120, 'pop')}
          ${r(`<p class="lead"><strong>${fmt(T.toolCalls)}</strong> llamadas a herramientas en total. ${esc(t0.name)} se llevó el ${Math.round((t0.count / T.toolCalls) * 100)}%.</p>`, 260)}
          ${r(`<div class="card"><ul class="rank">${D.tools.slice(1, 6).map((t, i) => `
            <li style="grid-template-columns:1fr 64px"><div><div class="name" style="font-size:16px">${esc(t.name)}</div>
              <div class="bar">${Object.entries(t.agents).map(([a, n]) => `<i style="--d:${i * 90};width:${(n / maxC) * 100}%;background:${agentColor(a)}"></i>`).join('')}</div></div>
              <span class="v" style="text-align:right">${compact(t.count)}</span></li>`).join('')}</ul></div>`, 400)}
          ${D.commands.length ? r(`<div class="chips">${D.commands.slice(0, 6).map((c) => `<span class="chip"><code>${esc(c.name)}</code> ${compact(c.count)}</span>`).join('')}</div>`, 600) : ''}
        `,
      });
    }

    // 8. Longest session --------------------------------------------------------------------
    if (D.longestSession && D.longestSession.activeMs) {
      const L = D.longestSession;
      add({
        id: 'longest',
        palette: ['#18181b', '#0e6e6a', '#2fd3b0', '#e5ff9e'],
        ink: '#6ef0cf',
        mode: 2,
        energy: 0.6,
        cover: 0.45,
        html: `
          ${r(`<p class="kicker">Tu sesión más larga</p>`, 0)}
          ${r(`<div class="giant">${count(hours(L.activeMs) * 10, 'data-div="10"')}<span class="unit">h</span></div>`, 120, 'pop')}
          ${r(`<p class="lead">de trabajo activo con <strong>${esc(agentName(L.agent))}</strong>, desde el ${dateLong.format(new Date(L.start))}${L.project ? `, en <strong>${esc(L.project)}</strong>` : ''}.</p>`, 260)}
          ${L.title ? r(`<div class="card"><p class="kicker" style="font-size:11px">Título de la sesión</p><p class="h3" style="margin-top:6px">${esc(L.title)}</p></div>`, 400) : ''}
          ${r(`<div class="stats">
            <div class="card stat"><b>${fmt(L.prompts)}</b><span>prompts</span></div>
            <div class="card stat"><b>${compact(L.tokens)}</b><span>tokens</span></div>
          </div>`, 520)}
        `,
      });
    }

    // 9. Calendar + peak hour ----------------------------------------------------------------
    {
      const start = new Date(D.year, 0, 1);
      const offset = start.getDay();
      const daysInYear = (new Date(D.year + 1, 0, 1) - start) / 864e5;
      const maxDay = Math.max(1, ...Object.values(D.calendar));
      const cells = [];
      for (let i = 0; i < offset; i++) cells.push('<i style="visibility:hidden"></i>');
      for (let i = 0; i < daysInYear; i++) {
        const d = new Date(D.year, 0, 1 + i);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const v = D.calendar[k] || 0;
        cells.push(v ? `<i title="${k}: ${v}" style="background:color-mix(in srgb, var(--ink) ${20 + 80 * Math.sqrt(v / maxDay)}%, transparent)"></i>` : '<i></i>');
      }
      const maxH = Math.max(1, ...D.hours);
      const ph = D.peakHour;
      const owl = D.nightShare > 0.25;
      add({
        id: 'calendar',
        palette: ['#18181b', '#5b3fd6', '#7fbf2a', '#c8f56a'],
        ink: '#c4f36b',
        mode: 3,
        energy: 0.4,
        cover: 0.3,
        duration: 8000,
        html: `
          ${r(`<p class="kicker">Tu ritmo</p>`, 0)}
          ${r(`<h2 class="h2">${owl ? 'Programas de noche' : ph < 12 ? 'Programas de mañana' : 'Programas de tarde'}</h2>`, 120)}
          ${r(`<p class="lead">Tu hora más activa fue a las <strong>${ph}:00</strong>.${D.busiestDay ? ` Tu día con más prompts fue el <strong>${date(Date.parse(D.busiestDay.date + 'T12:00:00'))}</strong>, con ${fmt(D.busiestDay.prompts)}.` : ''}</p>`, 260)}
          ${r(`<div class="card"><div class="hours">${D.hours.map((v, i) => `<i class="${i === ph ? 'peak' : ''}" style="--d:${i * 25};height:${Math.max(2, (v / maxH) * 100)}%"></i>`).join('')}</div>
            <div class="axis"><span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span></div></div>`, 380)}
          ${r(`<div class="card"><div class="heat">${cells.join('')}</div>
            <div class="axis" style="margin-top:8px"><span>ene</span><span>abr</span><span>jul</span><span>oct</span><span>dic</span></div></div>`, 520)}
          ${r(`<p class="footnote">${fmt(T.activeDays)} días activos · racha más larga: ${fmt(T.longestStreak)} días seguidos</p>`, 640)}
        `,
      });
    }

    // 10. Words -----------------------------------------------------------------------------------
    if (D.text.topWords.length) {
      const W = D.text.topWords.slice(0, 26);
      const max = W[0].count, min = W[W.length - 1].count;
      const inks = ['#d4f26a', '#ffffff', '#ff9e8a', '#7ee0f5', '#c9b8ff'];
      // interleave big and small words for a nicer cloud
      const order = W.map((w, i) => ({ ...w, i })).sort((a, b) => ((a.i % 2) - (b.i % 2)) || a.i - b.i);
      const polite = D.text.polite;
      add({
        id: 'words',
        palette: ['#18181b', '#3c7d1a', '#f0706a', '#a5ecf5'],
        ink: '#d4f26a',
        mode: 0,
        energy: 0.4,
        cover: 0.35,
        duration: 8000,
        html: `
          ${r(`<p class="kicker">Tus palabras más usadas</p>`, 0)}
          ${r(`<h2 class="h2">“${esc(W[0].word)}”</h2>`, 120)}
          ${r(`<p class="lead">la escribiste <strong>${fmt(W[0].count)} veces</strong>. Un prompt tuyo tiene en promedio ${fmt(D.text.avgLength)} caracteres.</p>`, 260)}
          ${r(`<div class="cloud">${order.map((w, j) => {
            const k = max === min ? 1 : (Math.sqrt(w.count) - Math.sqrt(min)) / (Math.sqrt(max) - Math.sqrt(min));
            return `<span class="r pop" style="--d:${380 + j * 40};font-size:${15 + k * 40}px;color:${inks[w.i % inks.length]};opacity:${0.55 + k * 0.45}">${esc(w.word)}</span>`;
          }).join('')}</div>`, 360, 'fade')}
          ${r(`<div class="stats">
            <div class="card stat"><b>${fmt(D.text.questions)}</b><span>preguntas hechas</span></div>
            <div class="card stat"><b>${fmt(polite.porFavor + polite.gracias)}</b><span>“por favor” y “gracias”</span></div>
          </div>`, 900)}
        `,
      });
    }

    // 11. Nonsense prompt award -------------------------------------------------------------------
    if (D.nonsense.length) {
      const n0 = D.nonsense[0];
      add({
        id: 'nonsense',
        palette: ['#18181b', '#5b3fd6', '#7fbf2a', '#c8f56a'],
        ink: '#c4f36b',
        mode: 1,
        energy: 1.0,
        cover: 0.45,
        duration: 8000,
        html: `
          ${r(`<p class="kicker">Premio al prompt sin sentido</p>`, 0)}
          ${r(`<div class="persona-emoji">🏆</div>`, 100, 'pop')}
          ${r(`<div class="card"><p class="quote" style="font-size:clamp(28px,9vw,48px)">${esc(n0.text)}</p></div>`, 260, 'pop')}
          ${r(`<p class="lead">Enviado a <strong>${esc(agentName(n0.agent))}</strong> el ${date(n0.t)}. El jurado lo premió por: <strong>${esc(n0.reason)}</strong>.</p>`, 420)}
          ${D.nonsense.length > 1 ? r(`<p class="footnote">Menciones honoríficas</p>`, 560) + r(`<div class="chips">${D.nonsense.slice(1).map((n) => `<span class="chip">“${esc(n.text.slice(0, 32))}”</span>`).join('')}</div>`, 620) : ''}
        `,
      });
    }

    // 12. On repeat ------------------------------------------------------------------------------
    if (D.text.topRepeated.length) {
      const R = D.text.topRepeated;
      add({
        id: 'repeat',
        palette: ['#18181b', '#1d6fd1', '#e0569b', '#ffd1e6'],
        ink: '#7ee0f5',
        mode: 2,
        energy: 0.8,
        cover: 0.5,
        html: `
          ${r(`<p class="kicker">Tu prompt en repeat</p>`, 0)}
          ${r(`<h2 class="h1">“${esc(R[0].text)}”</h2>`, 120, 'pop')}
          ${r(`<p class="lead">Lo enviaste <strong>${fmt(R[0].count)} veces</strong>. Es lo más parecido que tienes a un estribillo.</p>`, 260)}
          ${R.length > 1 ? r(`<ol class="rank">${R.slice(1).map((x, i) => `<li><span class="n">${i + 2}</span><div class="name">“${esc(x.text)}”</div><span class="v">×${fmt(x.count)}</span></li>`).join('')}</ol>`, 420) : ''}
        `,
      });
    }

    // 12b. Listening Age → prompting age ---------------------------------------------------------------
    if (D.promptAge) {
      const { age, factors: f } = D.promptAge;
      const stage =
        age <= 6 ? 'Edad preescolar: frases cortas, órdenes directas y cero paciencia.'
          : age <= 9 ? 'Edad de primaria: preguntas sin parar y un “por favor” de vez en cuando.'
            : age <= 12 ? 'Casi adolescente: ya escribes párrafos, pero sigues diciendo “dale”.'
              : 'Adolescente: buenas ideas, pocas gracias.';
      // The three most "childish" signals, strongest first
      const reasons = [
        [f.questionRate * 3, `Hiciste <strong>${fmt(f.questions)} preguntas</strong>: estás en la edad del “¿por qué?”`],
        [f.politeRate < 0.02 ? 1.2 : 0, `Solo <strong>${fmt(f.polite)}</strong> “por favor” o “gracias” en todo el año`],
        [f.shortShare * 6, `El ${Math.round(f.shortShare * 100)}% de tus prompts tiene menos de 15 caracteres`],
        [f.slang / Math.max(1, T.prompts) * 8, `Escribiste “dale”, “porfa” o “xd” <strong>${fmt(f.slang)} veces</strong>`],
        [D.text.topRepeated[0] ? 0.6 : 0, D.text.topRepeated[0] ? `Repetiste “${esc(D.text.topRepeated[0].text)}” ${fmt(D.text.topRepeated[0].count)} veces, como un niño con su canción favorita` : ''],
        [f.avgLength < 120 ? 0.8 : 0.2, `Tus prompts miden <strong>${fmt(f.avgLength)} caracteres</strong> de media`],
      ].filter(([w, txt]) => w > 0 && txt).sort((a, b) => b[0] - a[0]).slice(0, 3);
      add({
        id: 'age',
        palette: ['#18181b', '#5b3fd6', '#7fbf2a', '#c8f56a'],
        ink: '#c4f36b',
        mode: 2,
        energy: 0.8,
        cover: 0.5,
        duration: 8500,
        html: `
          ${r(`<p class="kicker">Tu edad de prompting</p>`, 0)}
          ${r(`<div class="giant" style="font-size:clamp(120px,48vw,240px)">${count(age)}<span class="unit">años</span></div>`, 120, 'pop')}
          ${r(`<h2 class="h2">Escribes prompts como alguien de ${age} años</h2>`, 300)}
          ${r(`<p class="lead">${stage}</p>`, 420)}
          ${r(`<div class="card"><ul class="rank" style="gap:12px">${reasons.map(([, txt]) => `<li style="grid-template-columns:22px 1fr;font-size:15px;font-weight:650;line-height:1.3"><span>👶</span><span>${txt}</span></li>`).join('')}</ul></div>`, 560)}
          ${r(`<p class="footnote">Calculado con la longitud de tus prompts, tus “por favor” y cuántas preguntas haces. No es ciencia.</p>`, 700)}
        `,
      });
    }

    // 13. Receipt ---------------------------------------------------------------------------------
    {
      const lines = D.receipt.map(([k, v]) => `<div class="row"><span>${esc(k)}</span><span>${typeof v === 'number' ? (v > 1e6 ? compact(v) : fmt(v)) : esc(v)}</span></div>`).join('');
      add({
        id: 'receipt',
        palette: ['#18181b', '#3b2fb8', '#7c6cf2', '#c9f2ff'],
        ink: '#a99cff',
        mode: 3,
        energy: 0.3,
        cover: 0.3,
        duration: 9000,
        html: `
          ${r(`<p class="kicker">Tu recibo del año</p>`, 0)}
          <div class="receipt">
            <h4>AGENTS WRAPPED</h4>
            <p class="c">Recibo n.º ${D.year}-${String(T.sessions).padStart(4, '0')}</p>
            <p class="c">${D.agents.map((a) => esc(a.name)).join(' · ')}</p>
            <hr>${lines}<hr>
            <div class="row total"><span>TOTAL TOKENS</span><span>${compact(T.tokens.total)}</span></div>
            ${T.costUSD ? `<div class="row"><span>Costo estimado (Claude)</span><span>US$${fmt(T.costUSD)}</span></div>` : ''}
            <hr><p class="c">¡Gracias por programar con nosotros!</p>
            <div class="barcode"></div>
          </div>
        `,
      });
    }

    // 14. Sound status → developer personality ------------------------------------------------------
    {
      const P = D.personality;
      const labels = { owl: 'Noctámbulo', conductor: 'Director', speedrunner: 'Speedrunner', architect: 'Arquitecto', debugger: 'Cazabugs', polyglot: 'Políglota' };
      const maxS = Math.max(0.01, ...Object.values(P.scores));
      add({
        id: 'persona',
        palette: ['#18181b', '#c2414b', '#2bb5c9', '#b8f0f5'],
        ink: '#ff9e8a',
        mode: 2,
        energy: 0.9,
        cover: 0.45,
        duration: 8500,
        html: `
          ${r(`<p class="kicker">Tu personalidad de dev</p>`, 0)}
          ${r(`<div class="persona-emoji">${P.emoji}</div>`, 100, 'pop')}
          ${r(`<h2 class="h1">${esc(P.name)}</h2>`, 240)}
          ${r(`<p class="lead">${esc(P.blurb)}</p>`, 380)}
          ${r(`<div class="card meter">${Object.entries(P.scores).map(([k, v], i) => `<span>${labels[k]}</span><div class="bar"><i style="--d:${500 + i * 80};width:${(v / maxS) * 100}%;background:var(--ink)"></i></div>`).join('')}</div>`, 500)}
        `,
      });
    }

    // 15. Your year as a book --------------------------------------------------------------------
    add({
      id: 'book',
      palette: ['#18181b', '#b8321f', '#ff8a3d', '#ffe08a'],
      ink: '#ffb37a',
      mode: 0,
      energy: 0.4,
      cover: 0.4,
      html: `
        ${r(`<p class="kicker">Si tu año fuera un libro</p>`, 0)}
        <div class="book-wrap"><div class="book" style="--book:linear-gradient(160deg,#111 0%,#3b0764 55%,#be123c 100%)">
          <div class="bt">${esc(D.book.title)}</div>
          <div class="bs">${esc(D.book.subtitle)}</div>
          <div class="ba">Tú &amp; ${D.agents.length} agente${D.agents.length > 1 ? 's' : ''} · ${D.year}</div>
        </div></div>
        ${r(`<p class="lead" style="text-align:center">El título sale de tus palabras más usadas: <strong>${D.text.topWords.slice(0, 3).map((w) => esc(w.word)).join(', ')}</strong>.</p>`, 900)}
      `,
    });

    // 16. Time machine → months --------------------------------------------------------------------
    {
      const ids = D.agents.map((a) => a.id);
      const totals = D.months.map((m) => ids.reduce((s, id) => s + (m[id] || 0), 0));
      const maxM = Math.max(1, ...totals);
      const peakIdx = totals.indexOf(Math.max(...totals));
      const meets = [...D.agents].filter((a) => a.firstSeen).sort((a, b) => a.firstSeen - b.firstSeen);
      const parts = meets.map((a, i) => `${i === 0 ? 'En' : 'en'} ${MONTHS_LONG[new Date(a.firstSeen).getMonth()]} llegó <strong>${esc(a.name)}</strong>`);
      const story = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}` : parts[0] || 'Así se repartió tu año';
      add({
        id: 'months',
        palette: ['#18181b', '#0e6e6a', '#2fd3b0', '#e5ff9e'],
        ink: '#6ef0cf',
        mode: 1,
        energy: 0.5,
        cover: 0.35,
        duration: 8000,
        html: `
          ${r(`<p class="kicker">Tu año, mes a mes</p>`, 0)}
          ${r(`<h2 class="h2">${MONTHS_LONG[peakIdx][0].toUpperCase() + MONTHS_LONG[peakIdx].slice(1)} fue tu mes más activo</h2>`, 120)}
          ${r(`<p class="lead">${story}.</p>`, 260)}
          ${r(`<div class="card"><div class="months">${D.months.map((m, i) => `<div class="m">${ids.map((id) => m[id] ? `<i style="--d:${i * 60};height:${(m[id] / maxM) * 100}%;background:${agentColor(id)}"></i>` : '').join('')}</div>`).join('')}</div>
            <div class="months-axis">${MONTHS.map((m) => `<span>${m[0]}</span>`).join('')}</div></div>`, 400)}
          ${r(`<div class="chips">${D.agents.map((a) => `<span class="chip">${dot(a.id)}${esc(a.name)} · ${fmt(a.prompts)} prompts</span>`).join('')}</div>`, 600)}
        `,
      });
    }

    // 17. Summary / share ---------------------------------------------------------------------------
    add({
      id: 'summary',
      palette: ['#18181b', '#c2414b', '#2bb5c9', '#b8f0f5'],
      ink: '#ff9e8a',
      mode: 0,
      energy: 0.6,
      cover: 0.45,
      duration: 15000,
      html: `
        ${r(`<p class="kicker">Agents Wrapped ${D.year}</p>`, 0)}
        ${r(`<h2 class="h2">${esc(D.personality.emoji)} ${esc(D.personality.name)}</h2>`, 100)}
        ${r(`<div class="card summary">
          <div><h5>Top modelos</h5><ol>${D.models.slice(0, 5).map((m, i) => `<li>${i + 1}. ${esc(m.name)}</li>`).join('')}</ol></div>
          <div><h5>Top proyectos</h5><ol>${D.projects.slice(0, 5).map((p, i) => `<li>${i + 1}. ${esc(p.name)}</li>`).join('')}</ol></div>
          <div><h5>Tokens</h5><div class="big">${compact(T.tokens.total)}</div></div>
          <div><h5>Horas</h5><div class="big">${fmt(h)}</div></div>
          <div><h5>Prompts</h5><div class="big">${fmt(T.prompts)}</div></div>
          <div><h5>Herramienta top</h5><div class="big" style="font-size:22px">${esc(D.tools[0]?.name || '—')}</div></div>
        </div>`, 240)}
        ${r(`<div class="actions"><button class="btn" data-action="download">Descargar tarjeta</button><button class="btn ghost" data-action="replay">Ver de nuevo</button></div>`, 420, 'above')}
        ${r(`<p class="footnote">Generado en tu máquina a partir de los registros locales. ${D.redacted ? 'El texto de los prompts está oculto.' : 'Incluye el texto de algunos de tus prompts: revísalo antes de compartir la página.'}</p>`, 520)}
      `,
    });

    return slides;
  };
})();
