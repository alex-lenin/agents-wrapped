// Claude Code: ~/.claude/projects/<project>/<sessionId>.jsonl + ~/.claude/history.jsonl
import fs from 'node:fs';
import path from 'node:path';
import { home, exists, listFiles, readJsonl, newSession, touch, inc, toMs } from '../util.js';

export const meta = { id: 'claude', name: 'Claude Code', color: '#D97757' };

export async function collect({ root = home('.claude') } = {}) {
  const projectsDir = path.join(root, 'projects');
  if (!exists(projectsDir)) return null;

  const sessions = new Map();
  const seenMsg = new Set();
  const extras = { costUSD: 0, linesAdded: 0, linesRemoved: 0, prs: 0, subagents: 0, compactions: 0, interrupted: 0 };
  const prSet = new Set();
  const transcriptPrompts = [];

  const files = [];
  for (const dir of fs.readdirSync(projectsDir, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    const pdir = path.join(projectsDir, dir.name);
    for (const f of listFiles(pdir, (p) => p.endsWith('.jsonl'))) files.push({ file: f, sub: false });
    for (const f of listFiles(pdir, (p) => p.endsWith('.jsonl') && p.includes(`${path.sep}subagents${path.sep}`), true)) {
      files.push({ file: f, sub: true });
    }
  }

  for (const { file, sub } of files) {
    if (sub) { extras.subagents++; }
    const id = sub ? `sub:${path.basename(file, '.jsonl')}` : path.basename(file, '.jsonl');
    const s = newSession('claude', id);
    s.isSubagent = sub;
    let cost = 0, added = 0, removed = 0;

    for await (const e of readJsonl(file)) {
      const t = toMs(e.timestamp);
      switch (e.type) {
        case 'user': {
          touch(s, t);
          if (!s.cwd && e.cwd) s.cwd = e.cwd;
          if (e.isMeta || e.isCompactSummary || e.isSidechain) break;
          const c = e.message?.content;
          let text = null;
          if (typeof c === 'string') text = c;
          else if (Array.isArray(c)) {
            if (c.some((b) => b.type === 'tool_result')) break;
            text = c.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
          }
          if (text && !text.startsWith('<') && !sub) {
            if (text.includes('[Request interrupted by user')) { extras.interrupted++; break; }
            s.prompts++;
            transcriptPrompts.push({ t, text, sessionId: s.id, project: e.cwd });
          }
          s.messages++;
          break;
        }
        case 'assistant': {
          touch(s, t);
          const m = e.message || {};
          const mid = m.id || e.requestId;
          if (mid && seenMsg.has(mid)) {
            // continuation line of the same API response: only collect tool_use blocks
            for (const b of m.content || []) if (b.type === 'tool_use') inc(s.tools, b.name);
            break;
          }
          if (mid) seenMsg.add(mid);
          s.messages++;
          if (m.model && !m.model.startsWith('<')) inc(s.models, m.model);
          const u = m.usage;
          if (u) {
            s.tokens.input += u.input_tokens || 0;
            s.tokens.output += u.output_tokens || 0;
            s.tokens.cacheRead += u.cache_read_input_tokens || 0;
            s.tokens.cacheWrite += u.cache_creation_input_tokens || 0;
            s.tokens.reasoning += u.output_tokens_details?.thinking_tokens || 0;
          }
          for (const b of m.content || []) if (b.type === 'tool_use') inc(s.tools, b.name);
          break;
        }
        case 'system':
          if (e.subtype === 'turn_duration' && e.durationMs) s.activeMs += e.durationMs;
          if (e.subtype === 'compact_boundary') extras.compactions++;
          break;
        case 'ai-title':
          if (e.aiTitle) s.title = e.aiTitle;
          break;
        case 'cost-state':
          // cumulative per session: keep the max
          cost = Math.max(cost, e.totalCostUSD || 0);
          added = Math.max(added, e.totalLinesAdded || 0);
          removed = Math.max(removed, e.totalLinesRemoved || 0);
          break;
        case 'pr-link':
          if (e.prUrl) prSet.add(e.prUrl);
          break;
        default:
          break;
      }
    }
    s.tokens.total = s.tokens.input + s.tokens.output + s.tokens.cacheRead + s.tokens.cacheWrite;
    extras.costUSD += cost;
    extras.linesAdded += added;
    extras.linesRemoved += removed;
    if (s.start != null) {
      // merge into existing session (same id can appear only once, but be safe)
      sessions.set(s.id, s);
    }
  }
  extras.prs = prSet.size;

  // Prompt history (what the user actually typed) — preferred source for text stats.
  const prompts = [];
  const histFile = path.join(root, 'history.jsonl');
  if (exists(histFile)) {
    for await (const h of readJsonl(histFile)) {
      if (!h.display) continue;
      prompts.push({ t: toMs(h.timestamp), text: h.display, sessionId: h.sessionId, project: h.project });
    }
  }
  // Add transcript prompts that are older than the history file covers.
  const histStart = prompts.reduce((m, p) => Math.min(m, p.t ?? Infinity), Infinity);
  for (const p of transcriptPrompts) if (p.t < histStart) prompts.push(p);

  return { ...meta, sessions: [...sessions.values()], prompts, extras };
}
