// Antigravity CLI (agy): ~/.gemini/antigravity-cli/{history.jsonl, conversation_summaries.db, conversations/<id>.db}
import fs from 'node:fs';
import path from 'node:path';
import { home, exists, listFiles, readJsonl, openDb, newSession, touch, inc, toMs } from '../util.js';

export const meta = { id: 'agy', name: 'Antigravity', color: '#4C8DF6' };

const MODEL_RE = /\b(gemini-\d[\d.]*-[a-z]+|claude-[a-z]+-\d+(?:-\d+)?|gpt-\d[\d.]*(?:-[a-z]+)?)/;
const GAP_CAP = 15 * 60e3;      // gaps longer than this are breaks
const TAIL = 2 * 60e3;          // assumed work after the last prompt

export async function collect({ root = home('.gemini') } = {}) {
  const dirs = ['antigravity-cli', 'antigravity', 'antigravity-ide', 'antigravity-backup']
    .map((d) => path.join(root, d)).filter(exists);
  if (!dirs.length) return null;

  const sessions = new Map();
  const get = (id) => {
    if (!sessions.has(id)) sessions.set(id, newSession('agy', id));
    return sessions.get(id);
  };
  const extras = { steps: 0, generations: 0, slashCommands: {} };
  const prompts = [];
  const seenPrompt = new Set();

  for (const dir of dirs) {
    // Summaries (titles, step counts)
    const sum = openDb(path.join(dir, 'conversation_summaries.db'));
    if (sum) {
      try {
        for (const r of sum.prepare(
          'SELECT conversation_id, title, step_count, last_modified_time, last_user_input_time, workspace_uris, parent_conversation_id FROM conversation_summaries'
        ).all()) {
          const s = get(r.conversation_id);
          if (r.title && !s.title) s.title = r.title;
          s.messages = Math.max(s.messages, r.step_count || 0);
          touch(s, toMs(r.last_modified_time));
          touch(s, toMs(r.last_user_input_time));
          if (r.parent_conversation_id) s.isSubagent = true;
          if (!s.cwd && r.workspace_uris) {
            const m = String(r.workspace_uris).match(/file:\/\/([^"\s,\]]+)/);
            if (m) s.cwd = decodeURIComponent(m[1]);
          }
        }
      } catch { /* schema drift */ }
      sum.close();
    }

    // Per-conversation databases: models used per generation
    const convDir = path.join(dir, 'conversations');
    for (const f of listFiles(convDir, (p) => p.endsWith('.db'))) {
      const db = openDb(f);
      if (!db) continue;
      const s = get(path.basename(f, '.db'));
      try {
        for (const r of db.prepare('SELECT data FROM gen_metadata').all()) {
          extras.generations++;
          const m = Buffer.from(r.data).toString('latin1').match(MODEL_RE);
          if (m) inc(s.models, m[1]);
        }
        const steps = db.prepare('SELECT COUNT(*) n FROM steps').get()?.n || 0;
        s.messages = Math.max(s.messages, steps);
      } catch { /* ignore */ }
      db.close();
      try { touch(s, fs.statSync(f).mtimeMs); } catch { /* ignore */ }
    }

    // Prompt history
    const hfile = path.join(dir, 'history.jsonl');
    if (exists(hfile)) {
      for await (const h of readJsonl(hfile)) {
        if (!h.display) continue;
        const t = toMs(h.timestamp);
        const key = `${t}:${h.display.length}`;
        if (seenPrompt.has(key)) continue;
        seenPrompt.add(key);
        const text = String(h.display);
        if (text.startsWith('/')) { inc(extras.slashCommands, text.split(/\s/)[0]); }
        prompts.push({ t, text, sessionId: h.conversationId, project: h.workspace });
        if (h.conversationId) {
          const s = get(h.conversationId);
          touch(s, t);
          if (!s.cwd && h.workspace) s.cwd = h.workspace;
          if (!text.startsWith('/')) s.prompts++;
        }
      }
    }
  }

  // Estimate active time from prompt rhythm (agy doesn't store turn durations).
  const bySession = {};
  for (const p of prompts) if (p.sessionId && p.t) (bySession[p.sessionId] ||= []).push(p.t);
  for (const [id, ts] of Object.entries(bySession)) {
    ts.sort((a, b) => a - b);
    let ms = TAIL;
    for (let i = 1; i < ts.length; i++) ms += Math.min(ts[i] - ts[i - 1], GAP_CAP);
    const s = sessions.get(id);
    if (s) s.activeMs = ms;
  }
  for (const s of sessions.values()) extras.steps += s.messages;

  return {
    ...meta,
    sessions: [...sessions.values()].filter((s) => s.start != null && (s.messages || s.prompts)),
    prompts,
    extras,
    notes: ['Antigravity no guarda tokens: se muestran pasos y generaciones; el tiempo activo es estimado.'],
  };
}
