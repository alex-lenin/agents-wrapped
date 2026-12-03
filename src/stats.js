// Aggregate normalized collector output into the wrapped.json consumed by the web app.
import path from 'node:path';
import { HOME, inYear, emptyTokens } from './util.js';
import { textStats, topNonsense, personality, promptAge, bookTitle, isCommand, cleanPrompt } from './text.js';

const TOOL_GROUPS = [
  [/^(Bash|commandExecution|shell|run_command|PowerShell)$/i, 'Terminal'],
  [/^(Edit|MultiEdit|Write|NotebookEdit|fileChange|apply_patch)$/i, 'Editar archivos'],
  [/^(Read|Glob|Grep|LS|view_file|imageView)$/i, 'Leer y buscar'],
  [/^(WebSearch|WebFetch|webSearch|web-fetch)$/i, 'Web'],
  [/^(mcp__|mcpToolCall)/i, 'MCP'],
  [/^(Task|Agent|SendMessage|spawn|thread_spawn)/i, 'Subagentes'],
  [/^(TodoWrite|plan|ExitPlanMode|EnterPlanMode)$/i, 'Planificar'],
  [/^(AskUserQuestion)$/i, 'Preguntarte'],
  [/^(Artifact|mcp__claude-artifacts)/i, 'Artifacts'],
  [/^(imageGeneration)$/i, 'Imágenes'],
];
const toolGroup = (name) => TOOL_GROUPS.find(([re]) => re.test(name))?.[1] || name;

const normModel = (m) => String(m).replace(/^[\w-]+\//, '').replace(/:free$/, '');

const dayKey = (t) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const projectName = (cwd) => {
  if (!cwd) return null;
  const p = cwd.replace(/^file:\/\//, '').replace(/\/+$/, '');
  if (p === HOME) return '~';
  return path.basename(p);
};

const sum = (arr, f) => arr.reduce((n, x) => n + (f(x) || 0), 0);
const top = (obj, k = 10) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, k);

export function buildWrapped(results, { year, redact = false } = {}) {
  const agents = results.filter(Boolean);

  // Year filter
  for (const a of agents) {
    a.sessions = a.sessions.filter((s) => inYear(s.start, year) || inYear(s.end, year));
    a.prompts = a.prompts.filter((p) => inYear(p.t, year)).map((p) => ({ ...p, agent: a.id }));
  }
  const live = agents.filter((a) => a.sessions.length || a.prompts.length);
  const allSessions = live.flatMap((a) => a.sessions);
  const mainSessions = allSessions.filter((s) => !s.isSubagent);
  const allPrompts = live.flatMap((a) => a.prompts).filter((p) => p.t).sort((a, b) => a.t - b.t);
  const userPrompts = allPrompts.filter((p) => !isCommand(p.text) && cleanPrompt(p.text));

  const hide = (text, max = 280) => {
    const t = cleanPrompt(text);
    if (redact) return `[oculto · ${t.length} caracteres]`;
    return t.length > max ? `${t.slice(0, max)}…` : t;
  };

  // ---- Per agent
  const agentSummaries = live.map((a) => {
    const tokens = emptyTokens();
    for (const s of a.sessions) for (const k of Object.keys(tokens)) tokens[k] += s.tokens[k] || 0;
    const firstSeen = Math.min(...a.sessions.map((s) => s.start).filter(Boolean), ...a.prompts.map((p) => p.t));
    const models = {};
    for (const s of a.sessions) for (const [m, n] of Object.entries(s.models)) models[normModel(m)] = (models[normModel(m)] || 0) + n;
    return {
      id: a.id, name: a.name, color: a.color,
      sessions: a.sessions.filter((s) => !s.isSubagent).length,
      subagents: a.sessions.filter((s) => s.isSubagent).length,
      prompts: a.prompts.filter((p) => !isCommand(p.text)).length,
      activeMs: sum(a.sessions, (s) => s.activeMs),
      tokens,
      firstSeen: Number.isFinite(firstSeen) ? firstSeen : null,
      topModels: top(models, 5).map(([name, count]) => ({ name, count })),
      notes: a.notes || [],
    };
  });

  // ---- Totals
  const tokens = emptyTokens();
  for (const a of agentSummaries) for (const k of Object.keys(tokens)) tokens[k] += a.tokens[k];
  const ex = (id) => live.find((a) => a.id === id)?.extras || {};
  const claudeEx = ex('claude'), codexEx = ex('codex'), agyEx = ex('agy');

  // ---- Calendar / time
  const calendar = {};
  const hours = Array(24).fill(0);
  const weekdays = Array(7).fill(0);
  const months = Array.from({ length: 12 }, (_, i) => ({ month: i, ...Object.fromEntries(live.map((a) => [a.id, 0])) }));
  for (const p of userPrompts) {
    const d = new Date(p.t);
    calendar[dayKey(p.t)] = (calendar[dayKey(p.t)] || 0) + 1;
    hours[d.getHours()]++;
    weekdays[d.getDay()]++;
    months[d.getMonth()][p.agent]++;
  }
  // Codex/Claude sessions without prompt history still count as activity in the month chart
  const monthTokens = Array.from({ length: 12 }, (_, i) => ({ month: i, ...Object.fromEntries(live.map((a) => [a.id, 0])) }));
  for (const s of allSessions) if (inYear(s.start, year)) monthTokens[new Date(s.start).getMonth()][s.agent] += s.tokens.total;

  const days = Object.keys(calendar).sort();
  let streak = 0, best = 0, bestEnd = null, prev = null;
  for (const d of days) {
    const t = Date.parse(d + 'T12:00:00');
    streak = prev && t - prev < 1.5 * 864e5 ? streak + 1 : 1;
    if (streak > best) { best = streak; bestEnd = d; }
    prev = t;
  }
  const busiest = top(calendar, 1)[0];
  const peakHour = hours.indexOf(Math.max(...hours));
  const night = hours.slice(22).concat(hours.slice(0, 6)).reduce((a, b) => a + b, 0);
  const nightShare = userPrompts.length ? night / userPrompts.length : 0;

  // ---- Models (cross agent)
  const modelUse = {};
  for (const s of allSessions) {
    const total = Object.values(s.models).reduce((a, b) => a + b, 0) || 1;
    for (const [m, n] of Object.entries(s.models)) {
      const name = normModel(m);
      const k = `${s.agent}:${name}`;
      modelUse[k] ||= { name, agent: s.agent, sessions: 0, tokens: 0, calls: 0 };
      modelUse[k].sessions++;
      modelUse[k].calls += n;
      modelUse[k].tokens += Math.round(s.tokens.total * (n / total));
    }
  }
  const models = Object.values(modelUse)
    .sort((a, b) => b.tokens - a.tokens || b.calls - a.calls)
    .slice(0, 8);

  // ---- Projects
  const projMap = {};
  for (const s of mainSessions) {
    const name = projectName(s.cwd);
    if (!name) continue;
    projMap[name] ||= { name, sessions: 0, activeMs: 0, tokens: 0, agents: {} };
    const pr = projMap[name];
    pr.sessions++;
    pr.activeMs += s.activeMs;
    pr.tokens += s.tokens.total;
    pr.agents[s.agent] = (pr.agents[s.agent] || 0) + 1;
  }
  for (const p of userPrompts) {
    const name = projectName(p.project);
    if (name && projMap[name]) projMap[name].prompts = (projMap[name].prompts || 0) + 1;
  }
  const projects = Object.values(projMap)
    .sort((a, b) => b.activeMs - a.activeMs || b.sessions - a.sessions)
    .slice(0, 5);

  // ---- Tools
  const toolMap = {};
  for (const s of allSessions) {
    for (const [name, n] of Object.entries(s.tools)) {
      const g = toolGroup(name);
      toolMap[g] ||= { name: g, count: 0, agents: {} };
      toolMap[g].count += n;
      toolMap[g].agents[s.agent] = (toolMap[g].agents[s.agent] || 0) + n;
    }
  }
  const tools = Object.values(toolMap).sort((a, b) => b.count - a.count).slice(0, 8);
  const toolCalls = sum(Object.values(toolMap), (t) => t.count);

  // ---- Longest session (by active time)
  const longestS = [...mainSessions].sort((a, b) => b.activeMs - a.activeMs)[0];
  const longestSession = longestS && {
    agent: longestS.agent,
    title: redact ? null : longestS.title,
    activeMs: longestS.activeMs,
    wallMs: longestS.end - longestS.start,
    start: longestS.start,
    prompts: longestS.prompts,
    messages: longestS.messages,
    tokens: longestS.tokens.total,
    project: projectName(longestS.cwd),
  };

  // ---- Text
  const text = textStats(allPrompts);
  if (text.longest) text.longest.text = hide(text.longest.text, 400);
  if (text.shortest) text.shortest.text = hide(text.shortest.text);
  if (redact) text.topRepeated = text.topRepeated.map((r) => ({ ...r, text: hide(r.text) }));
  const nonsense = topNonsense(userPrompts, 3).map((n) => ({ ...n, text: hide(n.text, 160) }));
  const first = userPrompts[0];
  const last = userPrompts[userPrompts.length - 1];

  const debugWords = /\b(error|errores|bug|bugs|fix|falla|fallo|arregla|arreglar|crash|broken|roto|no funciona|doesn'?t work)\b/i;
  const debugShare = userPrompts.length ? userPrompts.filter((p) => debugWords.test(p.text)).length / userPrompts.length : 0;
  const shares = agentSummaries.map((a) => a.prompts + a.sessions);
  const totalShare = shares.reduce((a, b) => a + b, 0) || 1;
  const agentBalance = agentSummaries.length > 1 ? 1 - Math.max(...shares) / totalShare : 0;
  const pers = personality({
    nightShare,
    subagentShare: allSessions.length ? (allSessions.length - mainSessions.length) / allSessions.length : 0,
    mcpShare: toolCalls ? (toolMap.MCP?.count || 0) / toolCalls : 0,
    avgLength: text.avgLength,
    debugShare,
    agentBalance: agentBalance * (agentSummaries.length / 2),
    promptsPerSession: mainSessions.length ? userPrompts.length / mainSessions.length : 0,
  });

  const activeMs = sum(agentSummaries, (a) => a.activeMs);
  const receipt = [
    ['Sesiones', mainSessions.length],
    ['Prompts', userPrompts.length],
    ['Tokens', tokens.total],
    ['Horas activas', +(activeMs / 3600e3).toFixed(1)],
    ['Llamadas a herramientas', toolCalls],
    ['Comandos en terminal', toolMap.Terminal?.count || 0],
    ['Líneas añadidas', claudeEx.linesAdded || 0],
    ['Líneas borradas', claudeEx.linesRemoved || 0],
    ['Pull requests', claudeEx.prs || 0],
    ['Subagentes', allSessions.length - mainSessions.length],
    ['Turnos interrumpidos', (codexEx.turns?.interrupted || 0) + (claudeEx.interrupted || 0)],
    ['Turnos fallidos', codexEx.turns?.failed || 0],
    ['Búsquedas web', toolMap.Web?.count || 0],
  ].filter(([, v]) => v);

  return {
    year,
    generatedAt: Date.now(),
    redacted: redact,
    agents: agentSummaries,
    totals: {
      sessions: mainSessions.length,
      subagents: allSessions.length - mainSessions.length,
      prompts: userPrompts.length,
      slashCommands: allPrompts.length - userPrompts.length,
      tokens,
      activeMs,
      costUSD: +(claudeEx.costUSD || 0).toFixed(2),
      linesAdded: claudeEx.linesAdded || 0,
      linesRemoved: claudeEx.linesRemoved || 0,
      prs: claudeEx.prs || 0,
      toolCalls,
      activeDays: days.length,
      longestStreak: best,
      longestStreakEnd: bestEnd,
      agySteps: agyEx.steps || 0,
    },
    firstPrompt: first && { t: first.t, agent: first.agent, text: hide(first.text) },
    lastPrompt: last && { t: last.t, agent: last.agent, text: hide(last.text) },
    models,
    projects,
    tools,
    commands: top(codexEx.commands || {}, 8).map(([name, count]) => ({ name, count })),
    slashCommands: top(agyEx.slashCommands || {}, 5).map(([name, count]) => ({ name, count })),
    longestSession,
    busiestDay: busiest && { date: busiest[0], prompts: busiest[1] },
    calendar,
    hours,
    weekdays,
    peakHour,
    nightShare: +nightShare.toFixed(3),
    months,
    monthTokens,
    text,
    nonsense,
    personality: pers,
    promptAge: promptAge(text),
    book: bookTitle({
      topWords: text.topWords,
      topProject: projects[0]?.name,
      prompts: userPrompts.length,
      personality: pers,
      year,
    }),
    receipt,
  };
}
