import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';

export const HOME = os.homedir();
export const home = (...p) => path.join(HOME, ...p);

export const exists = (p) => {
  try { fs.accessSync(p); return true; } catch { return false; }
};

/** Iterate parsed JSON lines of a file (.jsonl or .jsonl.zst). Bad lines are skipped. */
export async function* readJsonl(file) {
  if (file.endsWith('.zst')) {
    let text;
    try { text = zlib.zstdDecompressSync(fs.readFileSync(file)).toString('utf8'); } catch { return; }
    for (const line of text.split('\n')) {
      if (!line) continue;
      try { yield JSON.parse(line); } catch { /* skip */ }
    }
    return;
  }
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!line) continue;
    try { yield JSON.parse(line); } catch { /* skip */ }
  }
}

/** Open a SQLite file read-only, ignoring WAL locks (immutable). Returns null if unavailable. */
export function openDb(file) {
  if (!exists(file)) return null;
  try {
    return new DatabaseSync(`file:${encodeURI(file)}?immutable=1`, { readOnly: true });
  } catch {
    return null;
  }
}

export function listFiles(dir, filter = () => true, recursive = false) {
  if (!exists(dir)) return [];
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (recursive) out.push(...listFiles(p, filter, true));
    } else if (filter(p)) out.push(p);
  }
  return out;
}

export const toMs = (v) => {
  if (v == null || v === '') return null;
  const t = typeof v === 'number' ? (v < 1e12 ? v * 1000 : v) : Date.parse(v);
  // Reject zero-values like "0001-01-01" (which Date.parse may map to 2001) and garbage.
  if (typeof v === 'string' && /^0{3}1-/.test(v)) return null;
  return Number.isFinite(t) && t > 1262304000000 ? t : null; // after 2010
};

export const emptyTokens = () => ({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, total: 0 });

export function newSession(agent, id) {
  return {
    agent, id,
    start: null, end: null,
    activeMs: 0,
    cwd: null,
    title: null,
    models: {},          // model -> message/turn count
    tokens: emptyTokens(),
    tools: {},           // tool name -> count
    prompts: 0,
    messages: 0,
    isSubagent: false,
  };
}

export function touch(s, t) {
  if (t == null) return;
  if (s.start == null || t < s.start) s.start = t;
  if (s.end == null || t > s.end) s.end = t;
}

export const inc = (obj, key, n = 1) => { if (key) obj[key] = (obj[key] || 0) + n; };

export const inYear = (t, year) => t != null && new Date(t).getFullYear() === year;
