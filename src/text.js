// Text heuristics: word stats, "nonsense prompt" scoring, personality, book title.
import os from 'node:os';

const STOP = new Set(`
a al algo algun alguna alguno algunos ante antes aqui asi aun bien cada como con contra cual cuales cuando de del desde donde dos el ella ellas ello ellos en entre era eres es esa esas ese eso esos esta estas este esto estos esta estan estar este estoy fue ha hay hace hacer haz han hasta la las le les lo los mas me mi mis mucho muy nada ni no nos nosotros o os otra otro para pero poco por porque pues que quien se sea ser si sin sobre solo son su sus tambien te tengo tiene todo todos tu tus un una uno unos usa usar va vamos ver y ya yo eso puedes puede quiero necesito dime dame favor gracias hola ok vale ahora luego entonces tipo cosa cosas
deberia debería deberian seria sería serian tenemos tener tiene tienen creo crees puedo podemos podria podría hacemos hago quieres necesitamos esta está estan están estaba estamos sea sean todas tanto otro otros otras misma mismo cual cuál algo aqui aquí ahi ahí alla mejor bueno buena igual siempre nunca menos veces vez cuando donde ademas además hacia según segun dice dijo hizo mira veo voy vas van parece queda falta dejar deja tambien también hecho cosa cosas forma manera parte nuevo nueva
the a an and or but if then else of to in on at by for with from as is are was were be been being it its this that these those there here i you he she we they me my your our their do does did done have has had can could should would will just not no yes so than too very also into out up down about over again more most some such only own same all any each other what which who whom when where why how let make use please thanks thank ok okay now get got like want need one two
`.split(/\s+/).filter(Boolean));
// Never surface the local username (it shows up in pasted paths).
try { STOP.add(os.userInfo().username.toLowerCase()); } catch { /* ignore */ }
for (const w of ['https', 'http', 'www', 'com', 'users', 'home', 'projects', 'src', 'tmp']) STOP.add(w);

const SWEARS = /\b(mierda|carajo|joder|puta|puto|hijueputa|hp|marica|verga|wtf|fuck|fucking|shit|damn|coño|pendejo|maldito|maldita)\b/giu;
const POLITE = { porFavor: /\bpor\s*favor\b|\bplis\b|\bplz\b|\bplease\b/giu, gracias: /\bgracias\b|\bthanks?\b|\bthank you\b|\bthx\b/giu };
const PASTE = /\[(?:Pasted text|Image)[^\]]*\]/gi;
const SLANG = /\b(?:dale|porfa|plis|sip|nop|wey|bro|xd+|ok+|oki|vale|tmb|pq|q)\b/giu;
const LAUGH = /\b(?:j[aeh]j[aeh]+\w*|xd+|lol|lmao|haha+)\b/giu;

export const isCommand = (t) => /^\/[\w:-]+/.test(t.trim());

export function cleanPrompt(t) {
  return String(t || '').replace(PASTE, ' ').trim();
}

export function words(text) {
  return (text.toLowerCase().match(/\p{L}[\p{L}\p{N}_'-]*/gu) || [])
    .filter((w) => w.length >= 3 && w.length <= 24 && !STOP.has(w)); 
}

export function count(re, text) {
  return (text.match(re) || []).length;
}

export function textStats(prompts) {
  const freq = new Map();
  const repeated = new Map();
  let chars = 0, n = 0, swears = 0, questions = 0, shouting = 0, laughs = 0, short = 0, slang = 0;
  const polite = { porFavor: 0, gracias: 0 };
  let longest = null, shortest = null;

  for (const p of prompts) {
    const raw = p.text;
    if (isCommand(raw)) continue;
    const t = cleanPrompt(raw);
    if (!t) continue;
    n++;
    chars += t.length;
    if (!longest || t.length > longest.len) longest = { len: t.length, agent: p.agent, t: p.t, text: t };
    if (!shortest || t.length < shortest.len) shortest = { len: t.length, agent: p.agent, t: p.t, text: t };
    swears += count(SWEARS, t);
    polite.porFavor += count(POLITE.porFavor, t);
    polite.gracias += count(POLITE.gracias, t);
    laughs += count(LAUGH, t);
    if (t.includes('?')) questions++;
    if (t.length <= 15) short++;
    slang += count(SLANG, t);
    const letters = t.replace(/[^\p{L}]/gu, '');
    if (letters.length >= 6 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) shouting++;
    if (t.length <= 1500) for (const w of words(t)) freq.set(w, (freq.get(w) || 0) + 1);
    if (t.length <= 40) {
      const k = t.toLowerCase().replace(/[.!¡¿?\s]+$/g, '').trim();
      if (k) repeated.set(k, (repeated.get(k) || 0) + 1);
    }
  }

  const topWords = [...freq].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([word, count]) => ({ word, count }));
  const topRepeated = [...repeated].filter(([, c]) => c > 1).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([text, count]) => ({ text, count }));

  return {
    promptCount: n,
    avgLength: n ? Math.round(chars / n) : 0,
    totalChars: chars,
    topWords,
    topRepeated,
    swears, questions, shouting, laughs, polite, short, slang,
    longest: longest && { ...longest, text: longest.text.slice(0, 400) },
    shortest,
  };
}

const KEY_ROWS = ['qwertyuiop', 'asdfghjklñ', 'zxcvbnm', '1234567890'];
const keyboardRun = (w) => {
  w = w.toLowerCase();
  for (let i = 0; i + 4 <= w.length; i++) {
    const chunk = w.slice(i, i + 4);
    if (KEY_ROWS.some((row) => row.includes(chunk) || [...row].reverse().join('').includes(chunk))) return true;
  }
  return false;
};
const ZERO_CONTEXT = /^(arregla(lo)?|hazlo|haz eso|sigue|dale|mira|revisa|otra vez|de nuevo|y ahora|ahora qu[eé]|qu[eé] pas[oó]|no funciona|sigue sin funcionar|no sirve|igual|nada|eso|esto|ya|y\??|fix|fix it|again|still broken|why|por qu[eé])\b[^\n]{0,14}$/i;
const TECH = /^(html|http|https|ssh|sql|json|yaml|xml|css|grpc|mcp|npm|pnpm|cdn|dns|tls|ssl|jwt|rpc|crm|ctrl|cmd|src|dst|pr|prs|qwerty)$/i;

/** Higher = more nonsensical. Returns { score, reason }. */
export function nonsenseScore(raw) {
  const t = cleanPrompt(raw);
  if (!t || isCommand(t) || t.length > 120) return { score: 0 };
  let score = 0;
  const reasons = [];
  const add = (n, why) => { score += n; if (!reasons.includes(why)) reasons.push(why); };
  const ws = t.split(/\s+/).filter(Boolean);
  const letters = t.replace(/[^\p{L}]/gu, '');

  if (/^[^\p{L}\p{N}]+$/u.test(t)) add(4, 'ni una sola letra');
  if (/^\p{Extended_Pictographic}+$/u.test(t.replace(/\s/g, ''))) add(2, 'puro emoji');
  for (const w of ws) {
    // only plain words: code, paths, flags and identifiers are not gibberish
    if (!/^[\p{L}\p{N}]+[.,;:!?¿¡]*$/u.test(w.replace(/^[¿¡"'(]+/, ''))) continue;
    const clean = w.replace(/[^\p{L}\p{N}]/gu, '');
    if (clean.length < 4 || TECH.test(clean) || /\p{Lu}/u.test(clean.slice(1))) continue;
    if (keyboardRun(clean)) add(3, 'teclado aplastado');
    else if (/^[\p{Ll}]+$/u.test(clean) && /[^aeiouyáéíóúü]{5,}/i.test(clean)) add(2.5, 'teclado aplastado');
  }
  if (/(\p{L})\1{3,}/u.test(t)) add(1.5, 'letras estiradas');
  if (/[?!]{3,}/.test(t)) add(1.5, 'desesperación en signos');
  if (letters.length >= 6 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) add(1.5, 'GRITANDO');
  if (count(LAUGH, t)) add(1, 'risas');
  if (count(SWEARS, t)) add(1.2, 'palabrotas');
  if (ZERO_CONTEXT.test(t)) add(1.3, 'cero contexto');
  if (t.length <= 2 && !/^(ok|si|sí|no|y|n|go|\d+)$/i.test(t)) add(1.4, 'críptico');
  // Short and weird beats long and weird.
  if (score > 0 && t.length > 30) score *= 30 / t.length;
  return { score, reason: reasons.slice(0, 2).join(' + ') };
}

export function topNonsense(prompts, k = 3) {
  const seen = new Set();
  return prompts
    .map((p) => ({ ...p, ...nonsenseScore(p.text) }))
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score || a.text.length - b.text.length)
    .filter((p) => {
      const key = cleanPrompt(p.text).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, k)
    .map((p) => ({ text: cleanPrompt(p.text), agent: p.agent, t: p.t, score: +p.score.toFixed(2), reason: p.reason }));
}

/**
 * "Prompting age" (Spotify's Listening Age, for agents). Deliberately skews young:
 * long prompts and manners add years; short prompts, questions, slang and laughs take them away.
 */
export function promptAge(t) {
  const n = Math.max(1, t.promptCount);
  const questionRate = t.questions / n;
  const politeRate = (t.polite.porFavor + t.polite.gracias) / n;
  const shortShare = t.short / n;
  const slangRate = t.slang / n;
  let age = 6;
  age += Math.min(6, t.avgLength / 60);    // writing paragraphs = growing up
  age += Math.min(4, politeRate * 25);     // manners
  age -= Math.min(2.5, questionRate * 3);  // the "why?" phase
  age -= Math.min(2.5, shortShare * 6);    // one-word orders
  age -= Math.min(2, slangRate * 8);       // "dale", "xd", "porfa"
  age -= Math.min(1, (t.laughs + t.shouting) / n * 10);
  return {
    age: Math.max(4, Math.min(17, Math.round(age))),
    factors: {
      avgLength: t.avgLength,
      questions: t.questions, questionRate: +questionRate.toFixed(3),
      polite: t.polite.porFavor + t.polite.gracias, politeRate: +politeRate.toFixed(4),
      short: t.short, shortShare: +shortShare.toFixed(3),
      slang: t.slang,
    },
  };
}

export const PERSONALITIES = {
  owl: { name: 'El Noctámbulo', emoji: '🦉', blurb: 'Tus mejores ideas llegan cuando el resto duerme. Tus agentes ya conocen tu horario: de noche.' },
  conductor: { name: 'El Director de Orquesta', emoji: '🎼', blurb: 'No programas: diriges. Subagentes, hilos paralelos y tú en el podio.' },
  speedrunner: { name: 'El Speedrunner', emoji: '⚡', blurb: 'Prompts cortos, ritmo alto. "dale", "sigue", "arregla". Sin tiempo para adjetivos.' },
  architect: { name: 'El Arquitecto', emoji: '📐', blurb: 'Escribes especificaciones, no prompts. Tus agentes reciben planos completos.' },
  debugger: { name: 'El Cazador de Bugs', emoji: '🐛', blurb: 'Error, fix, falla, otra vez. Tu año fue una persecución y la ganaste.' },
  polyglot: { name: 'El Políglota', emoji: '🌐', blurb: 'Ningún agente te alcanza solo. Saltas entre modelos como quien cambia de playlist.' },
};

export function personality(f) {
  // f: { nightShare, subagentShare, avgLength, debugShare, agentBalance, promptsPerSession }
  const scores = {
    owl: f.nightShare * 3,
    conductor: f.subagentShare * 4 + (f.mcpShare || 0),
    speedrunner: f.avgLength < 80 ? (80 - f.avgLength) / 40 + Math.min(f.promptsPerSession / 20, 1) : 0,
    architect: f.avgLength > 250 ? Math.min((f.avgLength - 250) / 250, 2) : 0,
    debugger: f.debugShare * 5,
    polyglot: f.agentBalance * 2.2,
  };
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const [id] = ranked[0];
  return { id, ...PERSONALITIES[id], scores: Object.fromEntries(ranked.map(([k, v]) => [k, +v.toFixed(2)])) };
}

const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function bookTitle({ topWords, topProject, prompts, personality: p, year }) {
  const w1 = topWords[0]?.word || 'código';
  const w2 = topWords[1]?.word || 'bugs';
  const proj = topProject || 'mi repo';
  const templates = [
    [`Cien años de ${w1}`, `Una saga de ${prompts.toLocaleString('es')} prompts`],
    [`Crónica de un ${w2} anunciado`, `Basada en hechos reales en ${proj}`],
    [`El ${w1} y yo`, `Memorias de ${p.name.toLowerCase()}`],
    [`${cap(proj)}: la trilogía`, `Libro I: ${cap(w1)}. Libro II: ${cap(w2)}. Libro III: deploy.`],
    [`Amor en los tiempos del ${w1}`, `${year}, edición del autor`],
    [`Sinfonía para ${w1} y ${w2}`, `Interpretada por tus agentes`],
  ];
  const [title, subtitle] = templates[hash(w1 + w2 + proj) % templates.length];
  return { title, subtitle };
}
