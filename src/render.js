// Build a single self-contained HTML file: inline CSS, JS and data (works from file://).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'web');

const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const safeJson = (data) => JSON.stringify(data).replace(/</g, '\\u003c').split(LS).join('\\u2028').split(PS).join('\\u2029');

export function render(data, outDir) {
  let html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  html = html.replace(/<link rel="stylesheet" href="([^"]+)">/g, (_, href) =>
    `<style>\n${fs.readFileSync(path.join(WEB, href), 'utf8')}\n</style>`);
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) =>
    `<script>\n${fs.readFileSync(path.join(WEB, src), 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>`);
  html = html.replace('<!--DATA-->', () => `<script>window.__WRAPPED__ = ${safeJson(data)};</script>`);
  fs.mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, 'index.html');
  fs.writeFileSync(file, html);
  return file;
}
