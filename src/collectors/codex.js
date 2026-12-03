// Codex CLI: ~/.codex/state_5.sqlite (threads), thread_history_1.sqlite (turns/items), history.jsonl (prompts)
import path from 'node:path';
import { home, exists, listFiles, readJsonl, openDb, newSession, touch, inc, toMs } from '../util.js';

export const meta = { id: 'codex', name: 'Codex', color: '#10A37F' };

const pickDb = (root, prefix) =>
  listFiles(root, (p) => path.basename(p).startsWith(prefix) && p.endsWith('.sqlite'))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];

/** "/bin/zsh -lc \"cd x && npm test\"" -> "npm" */
export function commandName(cmd) {
  if (!cmd) return null;
  let c = String(cmd);
  const m = c.match(/^\S*(?:ba|z)?sh\s+-l?c\s+(['"])([\s\S]*)\1\s*$/);
  if (m) c = m[2];
  const parts = c.split(/&&|\|\||;|\|/).map((x) => x.trim()).filter(Boolean);
  for (const part of parts) {
    const words = part.split(/\s+/).filter((w) => !/^\w+=/.test(w));
    let w = words[0];
    if (!w || w === 'cd') continue;
    if (w === 'sudo' || w === 'env' || w === 'time') w = words[1];
    if (!w) continue;
    return path.basename(w.replace(/^['"]|['"]$/g, ''));
  }
  return null;
}

export async function collect({ root = home('.codex') } = {}) {
  if (!exists(root)) return null;
  const sessions = new Map();
  const extras = { commands: {}, mcp: {}, turns: { completed: 0, interrupted: 0, failed: 0 }, subagents: 0, webSearches: 0, fileChanges: 0 };

  const stateFile = pickDb(root, 'state_');
  const state = stateFile && openDb(stateFile);
  if (state) {
    const rows = state.prepare(
      `SELECT id, created_at, updated_at, model, model_provider, reasoning_effort, cwd, title, tokens_used,
              source, thread_source, agent_role, agent_nickname
         FROM threads`
    ).all();
    for (const r of rows) {
      const s = newSession('codex', r.id);
      touch(s, toMs(r.created_at));
      touch(s, toMs(r.updated_at));
      s.cwd = r.cwd || null;
      s.title = r.title || null;
      if (r.model) inc(s.models, r.model);
      s.tokens.total = r.tokens_used || 0;
      s.isSubagent = Boolean(r.agent_role || r.agent_nickname || (r.thread_source && r.thread_source !== 'user') || String(r.source || '').startsWith('{'));
      if (s.isSubagent) extras.subagents++;
      sessions.set(r.id, s);
    }
    state.close();
  }

  const histFile = pickDb(root, 'thread_history_');
  const hist = histFile && openDb(histFile);
  if (hist) {
    for (const r of hist.prepare('SELECT thread_id, status, started_at, completed_at, duration_ms FROM thread_turns').all()) {
      const s = sessions.get(r.thread_id);
      if (r.status in extras.turns) extras.turns[r.status]++;
      if (!s) continue;
      s.activeMs += r.duration_ms || 0;
      s.messages++;
      touch(s, toMs(r.started_at));
      touch(s, toMs(r.completed_at));
    }
    for (const r of hist.prepare('SELECT thread_id, item_type, COUNT(*) n FROM thread_items GROUP BY thread_id, item_type').all()) {
      const s = sessions.get(r.thread_id);
      if (r.item_type === 'webSearch') extras.webSearches += r.n;
      if (r.item_type === 'fileChange') extras.fileChanges += r.n;
      if (!s) continue;
      if (r.item_type === 'userMessage') s.prompts += r.n;
      else if (!['reasoning', 'agentMessage', 'contextCompaction'].includes(r.item_type)) inc(s.tools, r.item_type, r.n);
    }
    try {
      for (const r of hist.prepare(
        `SELECT json_extract(item_json, '$.command') cmd FROM thread_items WHERE item_type = 'commandExecution'`
      ).all()) inc(extras.commands, commandName(r.cmd));
      for (const r of hist.prepare(
        `SELECT json_extract(item_json, '$.server') server, COUNT(*) n FROM thread_items WHERE item_type = 'mcpToolCall' GROUP BY 1`
      ).all()) inc(extras.mcp, r.server, r.n);
    } catch { /* json1 missing: skip */ }
    hist.close();
  }

  const prompts = [];
  const hfile = path.join(root, 'history.jsonl');
  if (exists(hfile)) {
    for await (const h of readJsonl(hfile)) {
      if (!h.text) continue;
      const s = sessions.get(h.session_id);
      prompts.push({ t: toMs(h.ts), text: h.text, sessionId: h.session_id, project: s?.cwd });
    }
  }

  return { ...meta, sessions: [...sessions.values()].filter((s) => s.start != null), prompts, extras };
}
