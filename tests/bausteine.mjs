// Prüft, dass die mitgelieferten three.js-Dateien genau der Version in package.json entsprechen.
// Aufruf: npm ci --ignore-scripts && node tests/bausteine.mjs
// © 2026 Maximilian Baumbach
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '..'), eigen = join(root, 'app/vendor/three'), paket = join(root, 'node_modules/three');
const version = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).dependencies.three;
const dateien = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? dateien(p) : [p]; });
let fehler = 0;
const liste = dateien(eigen);
for (const f of liste) {
  const rel = relative(eigen, f);
  const quelle = join(paket, rel === 'LICENSE' ? rel : rel.startsWith('addons/') ? rel.replace('addons/', 'examples/jsm/') : join('build', rel));
  if (!existsSync(quelle) || !readFileSync(f).equals(readFileSync(quelle))) { console.error(`FEHLER: app/vendor/three/${rel} passt nicht zu three ${version}`); fehler++; }
}
if (!liste.length) { console.error('FEHLER: app/vendor/three ist leer'); fehler++; }
if (fehler) process.exit(1);
console.log(`ok  ${liste.length} Dateien entsprechen three ${version}`);
