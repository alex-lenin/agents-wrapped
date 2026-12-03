// Serve the generated wrapped on the local network so it can be opened from a phone.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

/** Best-guess LAN IPv4 (prefers Wi-Fi/Ethernet over VPN/bridges). */
export function lanAddress() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    for (const a of addrs || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      let score = 0;
      if (/^(en|eth|wlan|wl)/.test(name)) score += 2;
      if (/^(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) score += 1;
      if (/^(utun|tun|bridge|vmnet|docker|veth|awdl|llw)/.test(name)) score -= 3;
      candidates.push({ address: a.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.address || null;
}

function listen(server, port, tries = 10) {
  return new Promise((resolve, reject) => {
    const attempt = (p, left) => {
      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE' && left > 0) attempt(p + 1, left - 1);
        else reject(err);
      });
      server.listen(p, '0.0.0.0', () => resolve(p));
    };
    attempt(port, tries);
  });
}

export async function serve(file, { port = 8080 } = {}) {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname !== '/' && url.pathname !== '/index.html') {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('No encontrado');
      return;
    }
    // Read on every request so a regenerated wrapped shows up on reload.
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(500); res.end(String(err.message)); return; }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(buf);
    });
  });

  const actual = await listen(server, port);
  const ip = lanAddress();
  const local = `http://localhost:${actual}`;
  const lan = ip ? `http://${ip}:${actual}` : null;

  console.error(`\n📡 Sirviendo ${path.basename(path.dirname(file))}/index.html`);
  console.error(`   En esta compu:   ${local}`);
  if (lan) {
    console.error(`   En tu teléfono:  ${lan}  (misma red Wi‑Fi)`);
  } else {
    console.error('   No encontré una IP de red local: conecta la compu a una red Wi‑Fi o Ethernet.');
  }
  console.error('   ⚠  Cualquiera en esta red puede abrir la página. Usa --redact si no es tu red.');
  console.error('   Ctrl+C para detener.\n');

  const stop = () => server.close(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  return { server, port: actual, local, lan };
}
