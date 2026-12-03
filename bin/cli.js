#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildWrapped } from '../src/stats.js';
import { render } from '../src/render.js';
import { serve } from '../src/serve.js';
import * as claude from '../src/collectors/claude.js';
import * as codex from '../src/collectors/codex.js';
import * as agy from '../src/collectors/agy.js';

process.removeAllListeners('warning'); // hide node:sqlite ExperimentalWarning noise

const COLLECTORS = { claude, codex, agy };
const { values: args } = parseArgs({
  options: {
    year: { type: 'string', default: String(new Date().getFullYear()) },
    out: { type: 'string' },
    agents: { type: 'string', default: Object.keys(COLLECTORS).join(',') },
    json: { type: 'boolean', default: false },
    redact: { type: 'boolean', default: false },
    sample: { type: 'boolean', default: false },
    serve: { type: 'boolean', default: false },
    port: { type: 'string', default: '8080' },
    'no-open': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

if (args.help) {
  console.log(`agents-wrapped — tu año con agentes de código, 100% local

  --year <yyyy>     Año a resumir (default: ${new Date().getFullYear()})
  --agents <list>   claude,codex,agy (default: todos)
  --out <dir>       Carpeta de salida (default: ./wrapped-<year>)
  --redact          Oculta el texto de tus prompts
  --json            Imprime los datos agregados y termina
  --sample          Usa datos de ejemplo (web/sample.json)
  --serve           Sirve el Wrapped en tu red local para abrirlo desde el teléfono
  --port <n>        Puerto para --serve (default: 8080; si está ocupado usa el siguiente)
  --no-open         No abrir el navegador`);
  process.exit(0);
}

const year = Number(args.year);
let data;
if (args.sample) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  data = JSON.parse(fs.readFileSync(path.join(here, '..', 'web', 'sample.json'), 'utf8'));
} else {
  const ids = args.agents.split(',').map((s) => s.trim()).filter((s) => COLLECTORS[s]);
  const results = [];
  for (const id of ids) {
    const t0 = Date.now();
    try {
      const r = await COLLECTORS[id].collect();
      if (!args.json) console.error(r ? `✓ ${COLLECTORS[id].meta.name}: ${r.sessions.length} sesiones, ${r.prompts.length} prompts (${Date.now() - t0} ms)` : `· ${COLLECTORS[id].meta.name}: no encontrado`);
      results.push(r);
    } catch (err) {
      console.error(`✗ ${COLLECTORS[id].meta.name}: ${err.message}`);
    }
  }
  data = buildWrapped(results, { year, redact: args.redact });
}

if (args.json) {
  process.stdout.write(JSON.stringify(data, null, 2) + '\n');
  process.exit(0);
}

if (!data.agents?.length) {
  console.error(`No encontré actividad de agentes en ${year}.`);
  process.exit(1);
}

const file = render(data, path.resolve(args.out || `wrapped-${data.year}`));
console.error(`\n✨ Tu Wrapped ${data.year} está listo: ${file}`);
const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
if (args.serve) {
  const { local } = await serve(file, { port: Number(args.port) || 8080 });
  if (!args['no-open']) execFile(opener, [local], () => {});
} else if (!args['no-open']) {
  execFile(opener, [file], () => {});
}
