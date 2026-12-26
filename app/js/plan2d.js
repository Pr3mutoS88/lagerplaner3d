// Bemaßte 2D-Draufsicht (SVG) und druckbarer Planbericht (→ PDF über „Drucken“)
import { CATALOG } from './models.js';
import { rect, bomCSV } from './checks.js';
import { NORM_LIST, RULE_LABELS } from './norms.js';
import { ZONE_COLORS } from './models.js';
import { FOOTER_TEXT, APP_VERSION, COPYRIGHT } from './version.js';

const f2 = v => (+v).toFixed(2).replace('.', ',');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FILL = { column: '#9ca3af', wall: '#6b7280', barrier: '#f3c010', mezzanine: '#e5e7eb', garment: '#e7d8f0', mobileshelf: '#d9e4ef', carousel: '#cfe0f5', acr: '#dbe7f3', station: '#fde4c8', telehandler: '#cfe9d4', gate: '#ddd', zone: '#eee', pallet: '#f6d7b8', mobile: '#f3c9a2', shelf: '#d9e4ef', cantilever: '#dfe7d3', counterbalance: '#ffe7a3', reach: '#cfe0f5', vna: '#f7c6bc', pallettruck: '#cfe9d4' };
const STROKE = { column: '#374151', wall: '#111827', barrier: '#a16207', mezzanine: '#4b5563', garment: '#7c3aed', mobileshelf: '#4c6f93', carousel: '#2f6fb3', acr: '#0ea5e9', station: '#c2600f', telehandler: '#2e9e5b', pallet: '#c2600f', mobile: '#a24f0c', shelf: '#4c6f93', cantilever: '#5b7a3a', counterbalance: '#a07800', reach: '#2f6fb3', vna: '#b0382a', pallettruck: '#3b8a4c' };

function dimLine(x1, y1, x2, y2, text, off, s) {
  // Maßlinie zwischen (x1,y1) und (x2,y2), um off senkrecht versetzt
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy); if (L < 1e-6) return '';
  const nx = -dy / L, ny = dx / L;
  const ax = x1 + nx * off, ay = y1 + ny * off, bx = x2 + nx * off, by = y2 + ny * off;
  const t = 0.18 * s, ang = Math.atan2(dy, dx) * 180 / Math.PI;
  const tick = (x, y) => `<line x1="${x - (dx / L + nx) * t}" y1="${y - (dy / L + ny) * t}" x2="${x + (dx / L + nx) * t}" y2="${y + (dy / L + ny) * t}" />`;
  const mx = (ax + bx) / 2 + nx * 0.25 * s, my = (ay + by) / 2 + ny * 0.25 * s;
  const rot = ang > 90 || ang < -90 ? ang + 180 : ang;
  return `<g class="dim"><line x1="${x1}" y1="${y1}" x2="${ax + nx * 0.15 * s}" y2="${ay + ny * 0.15 * s}" class="ext"/><line x1="${x2}" y1="${y2}" x2="${bx + nx * 0.15 * s}" y2="${by + ny * 0.15 * s}" class="ext"/>
    <line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}"/>${tick(ax, ay)}${tick(bx, by)}
    <text x="${mx}" y="${my}" transform="rotate(${rot} ${mx} ${my})" text-anchor="middle" dominant-baseline="auto">${text}</text></g>`;
}

export function planSVG(objects, analysis, underlay, meta = {}) {
  const hall = objects.find(o => o.type === 'hall');
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const o of objects) { const r = rect(o); x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1); z0 = Math.min(z0, r.z0); z1 = Math.max(z1, r.z1); }
  if (!isFinite(x0)) { x0 = -10; x1 = 10; z0 = -10; z1 = 10; }
  const span = Math.max(x1 - x0, z1 - z0), s = Math.max(0.6, span / 60); // Grundgröße für Text/Striche
  const pad = 4.5 * s;
  const vb = [x0 - pad, z0 - pad, (x1 - x0) + 2 * pad, (z1 - z0) + 2 * pad];
  const parts = [];
  // Unterlage (DXF)
  if (underlay && underlay.segs && underlay.visible !== false) {
    const u = underlay, c = Math.cos(u.rot || 0), sn = Math.sin(u.rot || 0), sc = u.scale;
    let d = '';
    for (let k = 0; k < u.segs.length; k += 4) {
      const p = (x, y) => { const X = (x - u.ox0) * sc, Y = -(y - u.oy0) * sc; return [u.x + X * c + Y * sn, u.z - X * sn + Y * c]; };
      const a = p(u.segs[k], u.segs[k + 1]), b = p(u.segs[k + 2], u.segs[k + 3]);
      d += `M${a[0].toFixed(3)} ${a[1].toFixed(3)}L${b[0].toFixed(3)} ${b[1].toFixed(3)}`;
    }
    parts.push(`<path d="${d}" class="underlay"/>`);
  }
  // Halle
  if (hall) {
    const r = rect(hall);
    parts.push(`<polygon points="${hall.info.poly.map(q => `${q.x + hall.x},${q.z + hall.z}`).join(' ')}" class="hall"/>`);
    if (hall.params.shape === 'Polygon') hall.info.poly.forEach((a, i) => { const c = hall.info.poly[(i + 1) % hall.info.poly.length]; parts.push(dimLine(a.x + hall.x, a.z + hall.z, c.x + hall.x, c.z + hall.z, f2(Math.hypot(c.x - a.x, c.z - a.z)) + ' m', -1.2 * s, s)); });
    const xs = [...new Set((hall.info.columns || []).map(c => +(hall.x + c.x).toFixed(3)))].sort((a, b) => a - b);
    const zs = [...new Set((hall.info.columns || []).map(c => +(hall.z + c.z).toFixed(3)))].sort((a, b) => a - b);
    xs.forEach((x, i) => parts.push(`<line x1="${x}" y1="${r.z0 - 2.2 * s}" x2="${x}" y2="${r.z1 + 0.5 * s}" class="axis"/><circle cx="${x}" cy="${r.z0 - 2.8 * s}" r="${0.6 * s}" class="axisc"/><text x="${x}" y="${r.z0 - 2.8 * s}" class="axist">${String.fromCharCode(65 + i)}</text>`));
    zs.forEach((z, i) => parts.push(`<line x1="${r.x0 - 2.2 * s}" y1="${z}" x2="${r.x1 + 0.5 * s}" y2="${z}" class="axis"/><circle cx="${r.x0 - 2.8 * s}" cy="${z}" r="${0.6 * s}" class="axisc"/><text x="${r.x0 - 2.8 * s}" y="${z}" class="axist">${i + 1}</text>`));
    for (const c of hall.info.columns || []) parts.push(`<rect x="${hall.x + c.x - 0.25}" y="${hall.z + c.z - 0.25}" width="0.5" height="0.5" class="col"/>`);
    if (hall.params.shape !== 'Polygon') { parts.push(dimLine(r.x0, r.z1, r.x1, r.z1, `${f2(r.x1 - r.x0)} m`, 1.6 * s, s)); parts.push(dimLine(r.x1, r.z1, r.x1, r.z0, `${f2(r.z1 - r.z0)} m`, 1.6 * s, s)); }
  }
  // Regale und Fahrzeuge
  // Funktionsflächen
  for (const o of objects.filter(o => o.info.kind === 'zone')) {
    const r = rect(o), col = '#' + (ZONE_COLORS[o.params.kind] || 0x888888).toString(16).padStart(6, '0');
    parts.push(`<rect x="${r.x0}" y="${r.z0}" width="${r.x1 - r.x0}" height="${r.z1 - r.z0}" fill="${col}" fill-opacity="0.15" stroke="${col}" stroke-width="${0.12 * s}"/>`);
    parts.push(`<text x="${(r.x0 + r.x1) / 2}" y="${(r.z0 + r.z1) / 2}" class="lbl" style="font-size:${Math.min(0.9 * s, (r.x1 - r.x0) / 8)}px;fill:${col}">${esc(o.params.label || o.params.kind)}</text>`);
  }
  // Tore
  for (const o of objects.filter(o => o.info.kind === 'gate')) {
    const hw = o.params.width / 2, c = Math.cos(o.rotY), sn = Math.sin(o.rotY), nx = sn, nz = c; // Wandrichtung (c,-sn), innen (sn,c)
    const ax = o.x - c * hw, az = o.z + sn * hw, bx = o.x + c * hw, bz = o.z - sn * hw;
    const col = o.params.role === 'WE' ? '#2e7dd1' : o.params.role === 'WA' ? '#2e9e5b' : '#8a5cc9';
    parts.push(`<line x1="${ax}" y1="${az}" x2="${bx}" y2="${bz}" stroke="${col}" stroke-width="${0.6 * s}"/>`);
    if (o.params.kind === 'Ladebrücke') parts.push(`<polygon points="${ax + nx * 0.25},${az + nz * 0.25} ${bx + nx * 0.25},${bz + nz * 0.25} ${bx + nx * 2.5},${bz + nz * 2.5} ${ax + nx * 2.5},${az + nz * 2.5}" fill="#555" fill-opacity="0.35"/>`);
    parts.push(`<text x="${o.x - nx * 1.4 * s}" y="${o.z - nz * 1.4 * s}" class="lbl" style="font-size:${0.6 * s}px;fill:${col}">${esc(o.params.role)}</text>`);
  }
  // Wege (Flucht-, Fuß-, Fahrwege)
  const PCOL = { 'Fluchtweg': '#16a34a', 'Fußgängerweg': '#d4a00a', 'Fahrweg (Flurförderzeuge)': '#9ca3af', 'Gemeinsamer Verkehrsweg': '#f08a24' };
  for (const o of objects.filter(o => o.info.kind === 'path' && o.params.pts.length > 1)) {
    const pts = o.params.pts.map(p => `${p.x + o.x},${p.z + o.z}`).join(' '), col = PCOL[o.params.kind] || '#888';
    parts.push(`<polyline points="${pts}" fill="none" stroke="${col}" stroke-opacity="0.18" stroke-width="${o.params.width}" stroke-linejoin="round"/>`);
    parts.push(`<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${0.06 * s}" stroke-dasharray="${0.5 * s} ${0.3 * s}" marker-end="url(#fa)" style="color:${col}"/>`);
    const i = Math.floor((o.params.pts.length - 1) / 2), a = o.params.pts[i], b = o.params.pts[i + 1];
    parts.push(`<text x="${(a.x + b.x) / 2 + o.x}" y="${(a.z + b.z) / 2 + o.z}" class="lbl" style="font-size:${0.5 * s}px;fill:${col}">${esc(o.params.kind)} ${f2(o.params.width)} m</text>`);
  }
  // Türen mit Aufschlag
  for (const o of objects.filter(o => o.info.kind === 'door')) {
    const hw = o.params.width / 2, c = Math.cos(o.rotY), sn = Math.sin(o.rotY), nx = sn, nz = c;
    const ax = o.x - c * hw, az = o.z + sn * hw, bx = o.x + c * hw, bz = o.z - sn * hw, col = o.info.exit ? '#16a34a' : '#555';
    parts.push(`<line x1="${ax}" y1="${az}" x2="${bx}" y2="${bz}" stroke="#fff" stroke-width="${0.45 * s}"/>`);
    parts.push(`<path d="M${ax} ${az} L${ax + nx * o.params.width} ${az + nz * o.params.width} A${o.params.width} ${o.params.width} 0 0 ${c * nz - (-sn) * nx > 0 ? 1 : 0} ${bx} ${bz}" fill="none" stroke="${col}" stroke-width="${0.06 * s}"/>`);
    if (o.info.exit) parts.push(`<rect x="${o.x + nx * 0.9 * s - 0.4 * s}" y="${o.z + nz * 0.9 * s - 0.25 * s}" width="${0.8 * s}" height="${0.5 * s}" fill="#16a34a"/><text x="${o.x + nx * 0.9 * s}" y="${o.z + nz * 0.9 * s}" class="lbl" style="font-size:${0.3 * s}px;fill:#fff">EXIT</text>`);
  }
  // Sicherheitseinrichtungen
  for (const o of objects.filter(o => o.info.kind === 'safety')) {
    const col = ['Erste-Hilfe-Station', 'Augendusche', 'Defibrillator (AED)', 'Sammelplatz'].includes(o.params.kind) ? '#16a34a' : '#dc2626';
    parts.push(`<circle cx="${o.x}" cy="${o.z}" r="${0.4 * s}" fill="${col}"/><text x="${o.x}" y="${o.z}" class="lbl" style="font-size:${0.35 * s}px;fill:#fff">${esc(o.info.label)}</text>`);
  }
  // Materialflüsse
  for (const o of objects.filter(o => o.info.kind === 'flow' && o.params.pts.length > 1)) {
    const pts = o.params.pts.map(p => `${p.x + o.x},${p.z + o.z}`).join(' ');
    const w = Math.min(1.2, 0.25 + Math.sqrt(Math.max(0, o.params.qty)) * 0.03);
    parts.push(`<polyline points="${pts}" fill="none" stroke="${o.params.color}" stroke-opacity="0.8" stroke-width="${w}" stroke-linejoin="round" marker-end="url(#fa)" style="color:${o.params.color}"/>`);
    const i = Math.floor((o.params.pts.length - 1) / 2), a = o.params.pts[i], b = o.params.pts[i + 1];
    parts.push(`<text x="${(a.x + b.x) / 2 + o.x}" y="${(a.z + b.z) / 2 + o.z - 0.8 * s}" class="lbl" style="font-size:${0.55 * s}px;fill:${o.params.color}">${esc(o.params.name)} · ${o.params.qty}/Tag</text>`);
  }
  for (const o of objects.filter(o => o.type !== 'hall' && !['zone', 'gate', 'flow', 'path', 'door', 'safety'].includes(o.info.kind))) {
    const r = rect(o), w = r.x1 - r.x0, h = r.z1 - r.z0;
    parts.push(`<rect x="${r.x0}" y="${r.z0}" width="${w}" height="${h}" fill="${FILL[o.type] || '#eee'}" stroke="${STROKE[o.type] || '#555'}" class="obj"/>`);
    // Feldteilung bei Palettenregalen
    if ((o.type === 'pallet' || o.type === 'mobile') && o.params.bays) {
      const n = o.params.bays, along = r.along === 'x', len = along ? w : h;
      for (let i = 1; i < n; i++) { const t = i / n; parts.push(along ? `<line x1="${r.x0 + t * len}" y1="${r.z0}" x2="${r.x0 + t * len}" y2="${r.z1}" class="bay"/>` : `<line x1="${r.x0}" y1="${r.z0 + t * len}" x2="${r.x1}" y2="${r.z0 + t * len}" class="bay"/>`); }
      if (o.params.doubleRow || o.type === 'mobile') parts.push(along ? `<line x1="${r.x0}" y1="${(r.z0 + r.z1) / 2}" x2="${r.x1}" y2="${(r.z0 + r.z1) / 2}" class="bay"/>` : `<line x1="${(r.x0 + r.x1) / 2}" y1="${r.z0}" x2="${(r.x0 + r.x1) / 2}" y2="${r.z1}" class="bay"/>`);
    }
    if (o.info.kind === 'vehicle') {
      // Fahrtrichtungspfeil
      const cx = o.x, cz = o.z, L = o.info.footprint.w / 2, dx = Math.cos(o.rotY), dz = -Math.sin(o.rotY);
      parts.push(`<line x1="${cx - dx * L * 0.6}" y1="${cz - dz * L * 0.6}" x2="${cx + dx * L * 0.9}" y2="${cz + dz * L * 0.9}" class="arrow" marker-end="url(#ah)"/>`);
      if (o.route && o.route.length) parts.push(`<polyline points="${[[o.x, o.z], ...o.route.map(p => [p.x, p.z])].map(p => p.join(',')).join(' ')}" class="route"/>`);
    }
    if (o.info.structure === 'column' || o.info.kind === 'barrier') continue;
    const lbl = o.info.kind === 'rack' ? `${esc(o.name)}${o.info.places ? ` · ${o.info.places} SP` : ''}` : esc(o.name);
    const vertical = r.along === 'z' && h > w;
    const fs = Math.min(0.75 * s, (vertical ? h : w) / Math.max(6, lbl.length) * 1.6);
    parts.push(`<text x="${(r.x0 + r.x1) / 2}" y="${(r.z0 + r.z1) / 2}" class="lbl" style="font-size:${fs}px" ${vertical ? `transform="rotate(-90 ${(r.x0 + r.x1) / 2} ${(r.z0 + r.z1) / 2})"` : ''}>${lbl}</text>`);
    // Objektmaße (Länge) außen
    if (o.info.kind === 'rack') parts.push(r.along === 'x' ? dimLine(r.x0, r.z0, r.x1, r.z0, f2(w), -0.7 * s, s * 0.7) : dimLine(r.x0, r.z1, r.x0, r.z0, f2(h), -0.7 * s, s * 0.7));
  }
  // Gangbreiten
  for (const g of (analysis.aisles || []).filter(g => !g.internal && g.width < 6)) {
    const A = rect(g.a), B = rect(g.b);
    if (A.along === 'x') {
      const xm = (Math.max(A.x0, B.x0) + Math.min(A.x1, B.x1)) / 2;
      const [za, zb] = A.z1 <= B.z0 ? [A.z1, B.z0] : [B.z1, A.z0];
      parts.push(dimLine(xm, za, xm, zb, f2(g.width), 0, s * 0.8));
    } else {
      const zm = (Math.max(A.z0, B.z0) + Math.min(A.z1, B.z1)) / 2;
      const [xa, xb] = A.x1 <= B.x0 ? [A.x1, B.x0] : [B.x1, A.x0];
      parts.push(dimLine(xa, zm, xb, zm, f2(g.width), 0, s * 0.8));
    }
  }
  const css = `
    .hall{fill:#fafaf8;stroke:#222;stroke-width:${0.35 * s}}
    .col{fill:#666}
    .axis{stroke:#888;stroke-width:${0.04 * s};stroke-dasharray:${0.8 * s} ${0.3 * s} ${0.1 * s} ${0.3 * s}}
    .axisc{fill:#fff;stroke:#555;stroke-width:${0.06 * s}}
    .axist{font-size:${0.8 * s}px;text-anchor:middle;dominant-baseline:central;fill:#333;font-family:sans-serif}
    .obj{stroke-width:${0.08 * s}}
    .bay{stroke:#00000040;stroke-width:${0.03 * s}}
    .lbl{text-anchor:middle;dominant-baseline:central;fill:#222;font-family:sans-serif;font-weight:600}
    .dim line{stroke:#1a4f9c;stroke-width:${0.04 * s}} .dim .ext{stroke-width:${0.025 * s}}
    .dim text{font-size:${0.85 * s}px;font-weight:600;fill:#1a4f9c;font-family:sans-serif}
    .arrow{stroke:#222;stroke-width:${0.1 * s}}
    .route{fill:none;stroke:#f08a24;stroke-width:${0.08 * s};stroke-dasharray:${0.4 * s} ${0.25 * s}}
    .underlay{fill:none;stroke:#9aa3ad;stroke-width:${0.04 * s}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" width="100%" preserveAspectRatio="xMidYMid meet" data-w="${vb[2]}" data-h="${vb[3]}">
<defs><style>${css}</style><marker id="fa" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="2.2" markerHeight="2.2" orient="auto"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10z" fill="#222"/></marker></defs>
<rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="#fff"/>
${parts.join('\n')}
<g transform="translate(${vb[0] + pad * 0.3} ${vb[1] + vb[3] - pad * 0.35})"><line x1="0" y1="0" x2="10" y2="0" stroke="#222" stroke-width="${0.12 * s}"/><line x1="0" y1="${-0.3 * s}" x2="0" y2="${0.3 * s}" stroke="#222" stroke-width="${0.06 * s}"/><line x1="5" y1="${-0.2 * s}" x2="5" y2="${0.2 * s}" stroke="#222" stroke-width="${0.06 * s}"/><line x1="10" y1="${-0.3 * s}" x2="10" y2="${0.3 * s}" stroke="#222" stroke-width="${0.06 * s}"/><text x="5" y="${-0.55 * s}" style="font-size:${0.5 * s}px;font-family:sans-serif" text-anchor="middle">10 m</text></g>
<text x="${vb[0] + vb[2] - pad * 0.3}" y="${vb[1] + vb[3] - pad * 0.3}" text-anchor="end" style="font-size:${0.45 * s}px;font-family:sans-serif;fill:#666">${esc(FOOTER_TEXT)}</text>
</svg>`;
}

export function reportHTML({ name, objects, analysis, rules, underlay, image, date, flowStats, extraHTML = '' }) {
  const k = analysis.kpi;
  const lv = { err: 'Fehler', warn: 'Hinweis', ok: 'OK', info: 'Info' };
  const csv = bomCSV(objects).split('\n').map(r => r.split(';').map(c => c.replace(/^"|"$/g, '').replace(/""/g, '"')));
  const svg = planSVG(objects, analysis, underlay);
  const veh = objects.filter(o => o.info.kind === 'vehicle');
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(name)} – Planbericht</title>
<style>
 @page { size: A4 landscape; margin: 12mm; }
 body { font-family: "Inter","Ubuntu","Noto Sans",sans-serif; color:#1d2125; margin:0; font-size:10.5pt; }
 .page { page-break-after: always; padding: 6mm 2mm; } .page:last-child { page-break-after: auto; }
 h1 { font-size: 22pt; margin: 0 0 4px; } h2 { font-size: 14pt; border-bottom: 2px solid #f08a24; padding-bottom: 4px; margin: 0 0 10px; }
 .meta { color:#5b6570; margin-bottom: 14px; }
 img.hero { width: 100%; max-height: 118mm; object-fit: cover; border-radius: 6px; }
 .kpis { display:grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin: 12px 0; }
 .kpi { border:1px solid #d9dde1; border-radius:6px; padding:8px; } .kpi b { font-size: 16pt; display:block; } .kpi span { color:#5b6570; font-size: 9pt; }
 table { border-collapse: collapse; width: 100%; font-size: 9pt; } th, td { border-bottom: 1px solid #e3e6e9; padding: 4px 6px; text-align: left; vertical-align: top; }
 th { background:#f3f4f6; }
 .err { color:#b42318; font-weight:600 } .warn { color:#a15c07; font-weight:600 } .ok { color:#1e7b45; font-weight:600 } .info { color:#2f5fa7; font-weight:600 }
 .plan svg { width: 100%; height: 165mm; border:1px solid #ccc; }
 .note { color:#5b6570; font-size: 8.5pt; margin-top: 10px; }
 .foot { position: fixed; bottom: 0; left: 0; right: 0; text-align: center; font-size: 8pt; color: #6b7280; }
 .bar { position: fixed; top: 10px; right: 10px; } .bar button { font-size: 12pt; padding: 8px 14px; background:#f08a24; border:0; border-radius:6px; cursor:pointer; font-weight:600 }
 @media print { .bar { display:none } }
</style></head><body>
<div class="bar"><button onclick="window.print()">Als PDF drucken / speichern</button></div>
<div class="foot">${esc(FOOTER_TEXT)}</div>
<section class="page"><h1>${esc(name)}</h1><div class="meta">Lagerplanung · Planbericht vom ${date} · erstellt mit Lagerplaner 3D ${APP_VERSION} · ${COPYRIGHT}</div>
 ${image ? `<img class="hero" src="${image}" alt="3D-Ansicht">` : ''}
 <div class="kpis">
  <div class="kpi"><b>${k.palletPlaces.toLocaleString('de-DE')}</b><span>Palettenstellplätze</span></div>
  <div class="kpi"><b>${k.shelves.toLocaleString('de-DE')}</b><span>Fachböden</span></div>
  <div class="kpi"><b>${k.armPairs}</b><span>Kragarm-Ebenen</span></div>
  <div class="kpi"><b>${k.vehicles}</b><span>Flurförderzeuge</span></div>
  <div class="kpi"><b>${k.hallArea ? Math.round(k.hallArea).toLocaleString('de-DE') + ' m²' : '–'}</b><span>Hallenfläche</span></div>
  <div class="kpi"><b>${k.hallArea ? f2(k.placesPerM2) : '–'}</b><span>Stellplätze je m²</span></div>
 </div></section>
<section class="page plan"><h2>Draufsicht (bemaßt, Maße in m)</h2>${svg}</section>
<section class="page"><h2>Prüfergebnisse</h2><table><tr><th style="width:70px">Status</th><th>Prüfpunkt</th></tr>
 ${analysis.msgs.map(m => `<tr><td class="${m.level}">${lv[m.level]}</td><td>${esc(m.text)}</td></tr>`).join('')}</table>
 <h2 style="margin-top:18px">Flurförderzeuge</h2><table><tr><th>Name</th><th>Typ</th><th>Hersteller / Modell</th><th>Antrieb</th><th>Tragfähigkeit</th><th>Hubhöhe</th><th>Arbeitsgangbreite Ast</th></tr>
 ${veh.map(v => `<tr><td>${esc(v.name)}</td><td>${CATALOG[v.type].label}${v.params.autonomous ? ' (autonom)' : ''}</td><td>${esc(v.params.model || '–')}</td><td>${esc(v.params.drive || '')}</td><td>${f2(v.params.capacity)} t</td><td>${f2(v.params.liftHeight)} m</td><td>${f2(v.params.ast)} m</td></tr>`).join('')}</table>
 <p class="note">Fahrzeugdaten sind Richtwerte; maßgeblich sind die Datenblätter des gewählten Herstellers.</p></section>
${objects.some(o => o.info.kind === 'flow') ? `<section class="page"><h2>Materialfluss</h2><table><tr><th>Materialfluss</th><th>Menge</th><th>Weglänge</th><th>Fahrstrecke hin + zurück</th><th>Fahrzeit (Richtwert)</th><th>Fahrzeug</th></tr>
 ${objects.filter(o => o.info.kind === 'flow').map(o => { const st = flowStats ? flowStats(o) : { L: o.info.length, km: 0, hours: 0 }; return `<tr><td><span style="display:inline-block;width:10px;height:10px;background:${o.params.color};border-radius:2px"></span> ${esc(o.params.name)}</td><td>${o.params.qty} ${esc(o.params.unit)}</td><td>${f2(st.L)} m</td><td>${f2(st.km)} km/Tag</td><td>${f2(st.hours)} h/Tag</td><td>${st.v ? esc(st.v.name) : '–'}</td></tr>`; }).join('')}
 <tr><td colspan="3"><b>Summe</b></td><td><b>${f2(k.flowKm || 0)} km/Tag</b></td><td colspan="2"></td></tr></table>
 <p class="note">Fahrzeit-Richtwert: 60 % der Fahrgeschwindigkeit, je Spiel 40 s für Lastaufnahme und -abgabe. Leerfahrten zurück sind enthalten.</p></section>` : ''}
${extraHTML}<section class="page"><h2>Stückliste</h2><table><tr>${csv[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr>${csv.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></section>
<section class="page"><h2>Berücksichtigte Regelwerke und Prüfwerte</h2>
 <table><tr><th style="width:170px">Regelwerk</th><th>Inhalt</th></tr>${NORM_LIST.map(n => `<tr><td>${n[0]}</td><td>${n[1]}</td></tr>`).join('')}</table>
 <table style="margin-top:12px"><tr><th>Prüfwert</th><th>Wert</th><th>Quelle</th></tr>${Object.entries(RULE_LABELS).map(([k2, l]) => `<tr><td>${l[0]}</td><td>${rules[k2]}</td><td>${l[1]}</td></tr>`).join('')}
 <tr><td>Freimaße Palettenregal (bis Traversenhöhe: X / Y in mm)</td><td>${rules.en15620.map(r => `≤ ${r[0] >= 99 ? '∞' : r[0] + ' m'}: ${r[1]} / ${r[2]}`).join(' · ')}</td><td>DIN EN 15620</td></tr></table>
 <p class="note">Die automatische Prüfung ist eine Planungshilfe. Sie ersetzt weder den Normtext noch die statische Bemessung und Montageanleitung des Regalherstellers, die Gefährdungsbeurteilung, das Brandschutzkonzept oder die Abnahme und wiederkehrende Prüfung durch eine befähigte Person.</p></section>
</body></html>`;
}
