// Wegsuche auf dem Hallenraster (0,5 m): Belegung aus Regalen und Bauteilen, A* mit Wegglättung.
// Genutzt von der Mehrfahrzeug-Simulation und für Materialflüsse an FIFO-Regalen. © 2026 Maximilian Baumbach
import { rect } from './checks.js';

export const CELL = 0.5;
// Belegungsraster: Regale, Bauteile, Stationen, Förderer sind Hindernisse
export function buildGrid(objects) {
  const hall = objects.find(o => o.type === 'hall');
  const H = hall ? rect(hall) : { x0: -50, x1: 50, z0: -50, z1: 50 };
  const x0 = H.x0 - 15, z0 = H.z0 - 15, nx = Math.ceil((H.x1 - H.x0 + 30) / CELL), nz = Math.ceil((H.z1 - H.z0 + 30) / CELL);
  const blk = new Uint8Array(nx * nz);
  const solid = objects.filter(o => ['rack', 'structure', 'station', 'conveyor'].includes(o.info.kind) && o.info.structure !== 'mezzanine');
  for (const o of solid) {
    const r = rect(o);
    const i0 = Math.max(0, Math.floor((r.x0 - x0) / CELL)), i1 = Math.min(nx - 1, Math.floor((r.x1 - x0) / CELL)), k0 = Math.max(0, Math.floor((r.z0 - z0) / CELL)), k1 = Math.min(nz - 1, Math.floor((r.z1 - z0) / CELL));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) blk[k * nx + i] = 1;
  }
  for (const c of (hall && hall.info.columns) || []) {
    const i = Math.floor((hall.x + c.x - x0) / CELL), k = Math.floor((hall.z + c.z - z0) / CELL);
    if (i >= 0 && k >= 0 && i < nx && k < nz) blk[k * nx + i] = 1;
  }
  return { x0, z0, nx, nz, blk, H };
}
export const cellOf = (G, x, z) => [Math.max(0, Math.min(G.nx - 1, Math.floor((x - G.x0) / CELL))), Math.max(0, Math.min(G.nz - 1, Math.floor((z - G.z0) / CELL)))];

// Hindernisse um den halben Fahrzeugquerschnitt aufweiten
export function inflate(G, r) {
  const n = Math.ceil(r / CELL), out = new Uint8Array(G.blk.length);
  for (let k = 0; k < G.nz; k++) for (let i = 0; i < G.nx; i++) {
    if (!G.blk[k * G.nx + i]) continue;
    for (let dk = -n; dk <= n; dk++) for (let di = -n; di <= n; di++) {
      const ii = i + di, kk = k + dk; if (ii < 0 || kk < 0 || ii >= G.nx || kk >= G.nz) continue;
      if (di * di + dk * dk <= n * n) out[kk * G.nx + ii] = 1;
    }
  }
  return out;
}

// A* (8 Nachbarn) mit Wegglättung
export function astar(G, blk, a, b) {
  const [si, sk] = cellOf(G, a.x, a.z), [ti, tk] = cellOf(G, b.x, b.z), N = G.nx * G.nz;
  const free = (i, k) => i >= 0 && k >= 0 && i < G.nx && k < G.nz && !blk[k * G.nx + i];
  const s = sk * G.nx + si, t = tk * G.nx + ti;
  if (s === t) return [a, b];
  const gS = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = []; const push = (n, f) => { heap.push([f, n]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  const h = n => { const i = n % G.nx, k = (n / G.nx) | 0, dx = Math.abs(i - ti), dk = Math.abs(k - tk); return Math.max(dx, dk) + 0.414 * Math.min(dx, dk); };
  gS[s] = 0; push(s, h(s));
  let found = false, it = 0;
  while (heap.length && it++ < 400000) {
    const [, n] = pop(); if (closed[n]) continue; closed[n] = 1;
    if (n === t) { found = true; break; }
    const i = n % G.nx, k = (n / G.nx) | 0;
    for (let dk = -1; dk <= 1; dk++) for (let di = -1; di <= 1; di++) {
      if (!di && !dk) continue;
      const ii = i + di, kk = k + dk, m = kk * G.nx + ii;
      if (ii < 0 || kk < 0 || ii >= G.nx || kk >= G.nz || closed[m]) continue;
      const corner = di && dk && (!free(i + di, k) || !free(i, k + dk));
      const g = gS[n] + (di && dk ? 1.414 : 1) + (m !== t && blk[m] ? 25 : 0) + (corner ? 25 : 0);
      if (g < gS[m]) { gS[m] = g; from[m] = n; push(m, g + h(m)); }
    }
  }
  if (!found) return [a, { x: a.x, z: b.z }, b]; // kein Weg im Raster – vereinfachte Anfahrt
  const cells = []; for (let n = t; n !== -1; n = from[n]) cells.push(n); cells.reverse();
  const pts = cells.map(n => ({ x: G.x0 + (n % G.nx + 0.5) * CELL, z: G.z0 + (((n / G.nx) | 0) + 0.5) * CELL }));
  pts[0] = { x: a.x, z: a.z }; pts[pts.length - 1] = { x: b.x, z: b.z };
  // Sichtlinien-Glättung
  const sees = (p, q) => { const L = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(L / (CELL / 2)); for (let j = 1; j < n; j++) { const x = p.x + (q.x - p.x) * j / n, z = p.z + (q.z - p.z) * j / n; const [ci, ck] = cellOf(G, x, z); if (blk[ck * G.nx + ci]) return false; } return true; };
  const out = [pts[0]]; let i = 0;
  while (i < pts.length - 1) { let j = pts.length - 1; while (j > i + 1 && !sees(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
  return out;
}

// freie Gangbreite quer zur Fahrtrichtung
export function freeWidth(G, x, z, dx, dz) {
  const nx = -dz, nz = dx; let w = 0;
  for (const s of [-1, 1]) for (let d = CELL / 2; d < 8; d += CELL / 2) { const [i, k] = cellOf(G, x + nx * d * s, z + nz * d * s); if (G.blk[k * G.nx + i]) break; w += CELL / 2; }
  return w;
}

export const plen = pts => { let L = 0; for (let i = 0; i < pts.length - 1; i++) L += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z); return L; };


// Weg zwischen zwei Punkten um Hindernisse herum (Fahrzeughalbbreite r); Raster wird je Objektstand zwischengespeichert
let cache = { key: null, G: null, blk: new Map() };
export function routeAround(objects, a, b, r = 0.6) {
  const key = objects.length + ':' + objects.reduce((s, o) => s + o.x * 3 + o.z * 7 + (o.rotY || 0), 0).toFixed(3);
  if (cache.key !== key) cache = { key, G: buildGrid(objects), blk: new Map() };
  const k = Math.round(r * 2) / 2; if (!cache.blk.has(k)) cache.blk.set(k, inflate(cache.G, k));
  return astar(cache.G, cache.blk.get(k), a, b);
}
