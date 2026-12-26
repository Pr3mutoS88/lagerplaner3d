// Minimaler DXF-Leser (ASCII-DXF) für Grundriss-Unterlagen.
// Unterstützt LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, ARC, ELLIPSE (angenähert) sowie Blockreferenzen (INSERT).
// Ergebnis: Liniensegmente in Metern [x1, y1, x2, y2, …] (DXF-Y wird später zur Plan-Z-Achse).

const UNIT_TO_M = { 0: null, 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 14: 0.1 };

function pairs(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  for (let i = 0; i + 1 < lines.length; i += 2) out.push([parseInt(lines[i].trim(), 10), lines[i + 1].trim()]);
  return out;
}

// Entitäten einer Sektion/eines Blocks lesen
function readEntities(P, i, endTags) {
  const ents = [];
  let cur = null;
  const flush = () => { if (cur) ents.push(cur); cur = null; };
  for (; i < P.length; i++) {
    const [c, v] = P[i];
    if (c === 0) {
      if (endTags.includes(v)) { flush(); return { ents, i }; }
      if (v === 'VERTEX' && cur && cur.type === 'POLYLINE') { cur.verts.push({}); continue; }
      if (v === 'SEQEND' && cur && cur.type === 'POLYLINE') { continue; }
      flush(); cur = { type: v, verts: [], pts: [], layer: '' }; continue;
    }
    if (!cur) continue;
    const num = parseFloat(v);
    if (c === 8) cur.layer = v;
    if (c === 2) cur.name = v;
    if (cur.type === 'LWPOLYLINE') {
      if (c === 10) cur.pts.push({ x: num, y: 0, b: 0 });
      else if (c === 20 && cur.pts.length) cur.pts[cur.pts.length - 1].y = num;
      else if (c === 42 && cur.pts.length) cur.pts[cur.pts.length - 1].b = num;
      else if (c === 70) cur.flags = parseInt(v, 10);
      continue;
    }
    if (cur.type === 'POLYLINE' && cur.verts.length) {
      const vt = cur.verts[cur.verts.length - 1];
      if (c === 10) vt.x = num; else if (c === 20) vt.y = num; else if (c === 42) vt.b = num;
      continue;
    }
    if (cur.type === 'POLYLINE' && c === 70) { cur.flags = parseInt(v, 10); continue; }
    cur['c' + c] = num;
  }
  flush();
  return { ents, i };
}

function bulgeArc(out, a, b, bulge) {
  // Kreisbogen zwischen a und b mit Bulge-Faktor (DXF) als Segmente
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (Math.abs(bulge) < 1e-9 || d < 1e-9) { out.push(a.x, a.y, b.x, b.y); return; }
  const th = 4 * Math.atan(bulge);                       // Öffnungswinkel, positiv = gegen Uhrzeigersinn
  const R = Math.abs(d / (2 * Math.sin(th / 2)));
  const nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d;     // linke Normale der Sehne
  const off = (d / 2) / Math.tan(th / 2);
  const cx = (a.x + b.x) / 2 + nx * off, cy = (a.y + b.y) / 2 + ny * off;
  const a0 = Math.atan2(a.y - cy, a.x - cx);
  const n = Math.max(4, Math.ceil(Math.abs(th) / (Math.PI / 18)));
  let px = a.x, py = a.y;
  for (let k = 1; k <= n; k++) {
    const ang = a0 + th * k / n, x = k === n ? b.x : cx + R * Math.cos(ang), y = k === n ? b.y : cy + R * Math.sin(ang);
    out.push(px, py, x, y); px = x; py = y;
  }
}

function arc(out, cx, cy, r, a0, a1) {
  if (a1 < a0) a1 += Math.PI * 2;
  const n = Math.max(6, Math.ceil((a1 - a0) / (Math.PI / 24)));
  let px = cx + r * Math.cos(a0), py = cy + r * Math.sin(a0);
  for (let k = 1; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a); out.push(px, py, x, y); px = x; py = y; }
}

function entsToSegs(ents, blocks, out, depth = 0) {
  for (const e of ents) {
    switch (e.type) {
      case 'LINE': out.push(e.c10, e.c20, e.c11, e.c21); break;
      case 'LWPOLYLINE': case 'POLYLINE': {
        const pts = e.type === 'LWPOLYLINE' ? e.pts : e.verts.filter(v => v.x !== undefined).map(v => ({ x: v.x, y: v.y || 0, b: v.b || 0 }));
        const closed = (e.flags || 0) & 1;
        for (let i = 0; i < pts.length - 1; i++) bulgeArc(out, pts[i], pts[i + 1], pts[i].b || 0);
        if (closed && pts.length > 2) bulgeArc(out, pts[pts.length - 1], pts[0], pts[pts.length - 1].b || 0);
        break;
      }
      case 'CIRCLE': arc(out, e.c10, e.c20, e.c40, 0, Math.PI * 2); break;
      case 'ARC': arc(out, e.c10, e.c20, e.c40, (e.c50 || 0) * Math.PI / 180, (e.c51 || 0) * Math.PI / 180); break;
      case 'ELLIPSE': {
        const cx = e.c10, cy = e.c20, mx = e.c11, my = e.c21, ratio = e.c40 || 1;
        const t0 = e.c41 || 0, t1 = e.c42 ?? Math.PI * 2, rot = Math.atan2(my, mx), R = Math.hypot(mx, my);
        const n = 48; let p = null;
        for (let k = 0; k <= n; k++) { const t = t0 + (t1 - t0) * k / n; const lx = R * Math.cos(t), ly = R * ratio * Math.sin(t); const x = cx + lx * Math.cos(rot) - ly * Math.sin(rot), y = cy + lx * Math.sin(rot) + ly * Math.cos(rot); if (p) out.push(p[0], p[1], x, y); p = [x, y]; }
        break;
      }
      case 'INSERT': {
        const blk = blocks[e.name]; if (!blk || depth > 6) break;
        const sub = []; entsToSegs(blk.ents, blocks, sub, depth + 1);
        const sx = e.c41 ?? 1, sy = e.c42 ?? 1, rot = (e.c50 || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot);
        const bx = blk.bx || 0, by = blk.by || 0, ix = e.c10 || 0, iy = e.c20 || 0;
        for (let k = 0; k < sub.length; k += 2) {
          const x = (sub[k] - bx) * sx, y = (sub[k + 1] - by) * sy;
          out.push(ix + x * cs - y * sn, iy + x * sn + y * cs);
        }
        break;
      }
      default: break;
    }
  }
}

export function parseDXF(text) {
  if (/^AC10\d\d/.test(text.slice(0, 6))) throw new Error('Das ist eine DWG-Datei – bitte zuerst in DXF umwandeln.');
  const P = pairs(text);
  let units = 0;
  const blocks = {};
  let ents = [];
  for (let i = 0; i < P.length; i++) {
    const [c, v] = P[i];
    if (c === 9 && v === '$INSUNITS') { units = parseInt(P[i + 1][1], 10); }
    if (c === 2 && v === 'BLOCKS' && P[i - 1][1] === 'SECTION') {
      // Blöcke: BLOCK … ENDBLK
      i++;
      while (i < P.length && !(P[i][0] === 0 && P[i][1] === 'ENDSEC')) {
        if (P[i][0] === 0 && P[i][1] === 'BLOCK') {
          let name = '', bx = 0, by = 0; i++;
          while (i < P.length && P[i][0] !== 0) { if (P[i][0] === 2) name = P[i][1]; if (P[i][0] === 10) bx = +P[i][1]; if (P[i][0] === 20) by = +P[i][1]; i++; }
          const r = readEntities(P, i, ['ENDBLK']);
          blocks[name] = { ents: r.ents, bx, by }; i = r.i + 1;
        } else i++;
      }
    }
    if (c === 2 && v === 'ENTITIES' && P[i - 1][1] === 'SECTION') {
      const r = readEntities(P, i + 1, ['ENDSEC']); ents = r.ents; i = r.i;
    }
  }
  const segs = [];
  entsToSegs(ents, blocks, segs);
  // Ausdehnung
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < segs.length; k += 2) { const x = segs[k], y = segs[k + 1]; if (!isFinite(x) || !isFinite(y)) continue; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  let scale = UNIT_TO_M[units] ?? null;
  if (!scale) { const ext = Math.max(x1 - x0, y1 - y0); scale = ext > 2000 ? 0.001 : ext > 500 ? 0.01 : 1; } // Einheit raten: mm / cm / m
  return { segs, scale, units, bounds: { x0, y0, x1, y1 }, count: segs.length / 4 };
}
