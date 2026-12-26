// Dokumente und Austausch: Flucht- und Rettungsplan (ASR A2.3), Belastungsschilder (DIN EN 15635),
// Regalliste für das Regalprüfprogramm, Bodenbelastung, DXF-Export der Draufsicht.
// © 2026 Maximilian Baumbach
import { CATALOG } from './models.js';
import { rect } from './checks.js';
import { FOOTER_TEXT, APP_VERSION, COPYRIGHT } from './version.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f0 = v => Math.round(v).toLocaleString('de-DE');
const f1 = v => (+v).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f2 = v => (+v).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---------------------------------------------------------------- Hallenboden-Parameter (Bodenbelastung)
if (CATALOG.hall && !CATALOG.hall.schema.some(r => r[0] === 'floorPoint')) {
  CATALOG.hall.schema.push(['#', 'Hallenboden (Tragfähigkeit)'],
    ['floorPoint', 'zul. Punktlast je Regalfuß [kN]', 'num', 5, 500, 1],
    ['floorArea', 'zul. Flächenlast [kN/m²]', 'num', 5, 300, 1],
    ['footPlate', 'Fußplattenfläche Regal [cm²]', 'num', 50, 2000, 10],
    ['floorSlab', 'Bodenplatte', 'text']);
  Object.assign(CATALOG.hall.defaults, { floorPoint: 100, floorArea: 60, footPlate: 150, floorSlab: 'Stahlfaserbeton C25/30, 20 cm' });
}

// ---------------------------------------------------------------- Regallasten
// Liefert je Regal Fach-/Feldlast und die Last je Regalfuß (Stützenfuß) nach einfacher Lastverteilung.
const SHELF_LOAD = 150, ARM_LOAD = 500, G = 9.81 / 1000; // kg je Fachboden, kg je Kragarm, kg → kN
export function rackLoads(o) {
  const p = o.params, i = o.info, fp = i.footprint || { w: 1, d: 1 };
  let fach = 0, feld = 0, foot = 0, total = 0, unit = 'Traversenpaar', levels = p.levels || 1, bays = p.bays || 1, note = '', self = 0;
  const pal = ['pallet', 'mobile', 'pushback', 'flowrack', 'drivein', 'shuttle', 'hrl'].includes(o.type);
  if (pal && p.loadWeight) {
    const nPal = (i.clear && i.clear.nPal) || (o.type === 'pallet' ? 3 : 1);
    const rows = p.doubleRow || o.type === 'mobile' ? 2 : 1;
    fach = nPal * p.loadWeight * (['drivein', 'shuttle', 'flowrack', 'pushback'].includes(o.type) ? Math.max(1, Math.round((p.depth || 2.4) / 1.25)) : 1);
    feld = fach * Math.max(1, levels - 1);
    self = 25 * (i.height || p.height || 6) + 15 * levels;                   // Eigengewicht je Rahmenstütze grob [kg]
    foot = feld / 2 + self;                                                   // Innenrahmen trägt ein volles Feld, je Rahmen zwei Stützen
    total = (feld + fach) * bays * rows;                                      // inkl. Bodenebene
    unit = o.type === 'pallet' ? 'Traversenpaar' : 'Kanal/Ebene';
  } else if (['shelf', 'mobileshelf', 'cartonflow', 'garment'].includes(o.type)) {
    fach = o.type === 'cartonflow' ? 400 : o.type === 'garment' ? 120 : SHELF_LOAD;
    feld = Math.min(o.type === 'cartonflow' ? 3000 : 2000, fach * levels);
    self = 8 * (p.height || 2.5) + 6 * levels;
    foot = feld / 2 + self; total = feld * bays * (p.doubleRow ? 2 : 1) * (o.type === 'mobileshelf' ? (p.units || 1) : 1);
    unit = o.type === 'cartonflow' ? 'Kanalebene' : 'Fachboden';
  } else if (o.type === 'cantilever') {
    const sides = p.doubleSided ? 2 : 1;
    fach = ARM_LOAD; feld = ARM_LOAD * levels * sides; self = 60 * (p.height || 4.5);
    foot = feld + self; total = feld * (p.columns || 5); unit = 'Kragarm'; note = 'Last je Ständer (Standfuß)';
  } else if (o.type === 'blockstack' && p.loadWeight) {
    total = (i.places || 0) * p.loadWeight; note = 'Blocklager (Flächenlast)';
  } else if (o.type === 'mezzanine' && i.load) {
    const gx = p.gridX || 2.5, gz = p.gridZ || 2.5, fl = i.floors || 1;
    feld = i.load * gx * gz; self = 60 * gx * gz * fl;                          // Nutzlast + Eigengewicht je Stütze
    foot = feld * fl + self; total = (i.load + 60) * (i.deckArea || fp.w * fp.d); unit = 'Stützfeld'; note = 'Last je Bühnenstütze';
  } else return null;
  const area = fp.w * fp.d;
  return { fach, feld, footKN: foot * G, areaKN: total * G / Math.max(0.1, area), totalKg: total, unit, levels, bays, note, self };
}
export function floorChecks(objects) {
  const hall = objects.find(o => o.type === 'hall'), msgs = [];
  const zP = hall ? (hall.params.floorPoint ?? 100) : 100, zA = hall ? (hall.params.floorArea ?? 60) : 60, plate = (hall ? (hall.params.footPlate ?? 150) : 150) / 10000;
  const rows = [];
  for (const o of objects) { const L = rackLoads(o); if (!L) continue; rows.push({ o, L, uP: L.footKN / zP, uA: L.areaKN / zA }); }
  if (!rows.length) return { msgs, rows, zP, zA };
  for (const r of rows) {
    if (r.L.footKN && r.uP > 1) msgs.push({ level: 'err', text: `Bodenbelastung ${r.o.name}: ${f1(r.L.footKN)} kN je Fuß > zulässig ${f0(zP)} kN – größere Fußplatten/Lastverteilplatten oder Bodengutachten (Tragwerksplaner)` });
    else if (r.L.footKN && r.uP > 0.8) msgs.push({ level: 'warn', text: `Bodenbelastung ${r.o.name}: ${f1(r.L.footKN)} kN je Fuß = ${f0(r.uP * 100)} % der zulässigen Punktlast (${f0(zP)} kN)` });
    if (r.uA > 1) msgs.push({ level: 'err', text: `Flächenlast ${r.o.name}: ${f1(r.L.areaKN)} kN/m² > zulässig ${f0(zA)} kN/m²` });
  }
  const mP = rows.reduce((m, r) => r.L.footKN > m.L.footKN ? r : m, rows[0]), mA = rows.reduce((m, r) => r.L.areaKN > m.L.areaKN ? r : m, rows[0]);
  if (!msgs.length) msgs.push({ level: 'ok', text: `Bodenbelastung ok: max. ${f1(mP.L.footKN)} kN je Regalfuß (${esc(mP.o.name)}, zul. ${f0(zP)} kN; Pressung ${f2(mP.L.footKN / plate / 1000)} N/mm² bei ${f0(plate * 10000)} cm² Fußplatte), max. ${f1(mA.L.areaKN)} kN/m² (zul. ${f0(zA)} kN/m²)` });
  msgs.push({ level: 'info', text: 'Bodenbelastung: vereinfachte Lastverteilung (Innenrahmen trägt ein Feld). Zulässige Werte der Bodenplatte vom Tragwerksplaner bestätigen lassen (Regalstatik nach DIN EN 15512, Bodenplatte z. B. nach DAfStb-Richtlinie / TR 34).' });
  return { msgs, rows, zP, zA };
}
export function floorReportHTML(objects) {
  const F = floorChecks(objects); if (!F.rows.length) return '';
  return `<section class="page"><h2>Bodenbelastung</h2><p>Zulässig laut Projekt: Punktlast ${f0(F.zP)} kN je Regalfuß, Flächenlast ${f0(F.zA)} kN/m². Vereinfachte Lastannahme, keine Statik.</p>
  <table><tr><th>Objekt</th><th>Fachlast</th><th>Feldlast</th><th>Last je Fuß</th><th>Auslastung</th><th>Flächenlast</th><th>Auslastung</th></tr>
  ${F.rows.map(r => `<tr><td>${esc(r.o.name)}</td><td>${r.L.fach ? f0(r.L.fach) + ' kg/' + r.L.unit : '–'}</td><td>${r.L.feld ? f0(r.L.feld) + ' kg' : '–'}</td><td>${r.L.footKN ? f1(r.L.footKN) + ' kN' : '–'}</td><td style="color:${r.uP > 1 ? '#c62828' : r.uP > 0.8 ? '#b26a00' : '#2e7d32'}">${r.L.footKN ? f0(r.uP * 100) + ' %' : '–'}</td><td>${f1(r.L.areaKN)} kN/m²</td><td style="color:${r.uA > 1 ? '#c62828' : r.uA > 0.8 ? '#b26a00' : '#2e7d32'}">${f0(r.uA * 100)} %</td></tr>`).join('')}</table></section>`;
}

// ---------------------------------------------------------------- Belastungsschilder (DIN EN 15635)
export function labelsHTML(objects, meta = {}) {
  const racks = objects.filter(o => o.info.kind === 'rack' && rackLoads(o) && o.type !== 'blockstack');
  const today = new Date().toLocaleDateString('de-DE');
  const front = (o, L) => {
    const lv = o.info.clear && o.info.clear.levelY ? o.info.clear.levelY : Array.from({ length: L.levels }, (_, k) => k * (o.params.height || 2.5) / L.levels);
    const H = Math.max(o.info.height || o.params.height || 2.5, (lv[lv.length - 1] || 0) + 1), sc = 150 / H;
    return `<svg viewBox="0 0 160 170" width="160" height="170"><rect x="20" y="${160 - H * sc}" width="8" height="${H * sc}" fill="#1f4e8c"/><rect x="132" y="${160 - H * sc}" width="8" height="${H * sc}" fill="#1f4e8c"/>
      ${lv.map((y, k) => `<rect x="28" y="${160 - y * sc - 5}" width="104" height="5" fill="#e8711a"/><text x="80" y="${160 - y * sc - 9}" font-size="9" text-anchor="middle" fill="#111">${k === 0 && y < 0.05 ? 'Bodenebene' : f0(L.fach) + ' kg'}</text><text x="145" y="${160 - y * sc}" font-size="7" fill="#555">${f2(y)} m</text>`).join('')}
      <line x1="10" y1="160" x2="150" y2="160" stroke="#111" stroke-width="2"/></svg>`;
  };
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(meta.name || 'Lager')} – Belastungsschilder</title><style>
    @page { size: A5 landscape; margin: 8mm; } body { font-family: "Inter","Ubuntu",sans-serif; margin: 0; color: #111; }
    .lab { page-break-after: always; border: 3px solid #111; border-radius: 6px; padding: 10px 14px; height: 120mm; box-sizing: border-box; display: grid; grid-template-columns: 1fr 170px; gap: 10px; }
    .lab:last-child { page-break-after: auto; } h1 { font-size: 18pt; margin: 0; } .sub { font-size: 9pt; color: #444; margin-bottom: 6px; }
    table { border-collapse: collapse; width: 100%; font-size: 10.5pt; } td { padding: 3px 4px; border-bottom: 1px solid #ccc; } td:first-child { width: 46%; color: #333; }
    .big { font-size: 16pt; font-weight: 800; } .warn { background: #f3c010; padding: 4px 8px; font-size: 8.5pt; font-weight: 600; margin-top: 6px; }
    .foot { font-size: 7pt; color: #555; margin-top: 4px; } .bar { padding: 8px; background: #eee; font-family: sans-serif; } @media print { .bar { display: none; } }
  </style></head><body><div class="bar"><button onclick="window.print()">Drucken / als PDF speichern</button> ${racks.length} Schilder · Format A5 quer</div>
  ${racks.map(o => { const L = rackLoads(o), i = o.info, p = o.params; return `<div class="lab"><div>
    <h1>Belastungsschild</h1><div class="sub">nach DIN EN 15635 · ${esc(meta.customer || '')} ${esc(meta.site || '')}</div>
    <table><tr><td>Regal / Bezeichnung</td><td><b>${esc(o.name)}</b></td></tr><tr><td>Regaltyp</td><td>${esc(CATALOG[o.type] ? CATALOG[o.type].label : o.type)}</td></tr>
    <tr><td>Hersteller / Typ</td><td>${esc(p.maker || '__________________')}</td></tr>
    <tr><td>max. Last je ${esc(L.unit)}</td><td class="big">${f0(L.fach)} kg</td></tr>
    ${L.feld ? `<tr><td>max. Feldlast${L.note ? ` (${esc(L.note)})` : ''}</td><td class="big">${f0(L.feld)} kg</td></tr>` : ''}
    <tr><td>Anzahl Ebenen / Felder</td><td>${L.levels} Ebenen · ${L.bays} Felder</td></tr>
    ${p.loadWeight ? `<tr><td>Ladeeinheit</td><td>${esc(p.palletType || 'Palette')} · max. ${f0(p.loadWeight)} kg · Höhe ${f2(p.loadHeight || 1.2)} m</td></tr>` : ''}
    <tr><td>Lastannahme</td><td>gleichmäßig verteilte Last je ${esc(L.unit)}</td></tr>
    <tr><td>Aufgestellt / Stand</td><td>${today}</td></tr></table>
    <div class="warn">Werte nur gültig bei unveränderter Ebenenhöhe und Konfiguration. Änderungen nur nach Freigabe durch den Hersteller. Beschädigungen sofort melden – Regalinspektion durch befähigte Person mind. alle 12 Monate.</div>
    <div class="foot">Tragfähigkeit vom Regalhersteller bestätigen lassen (DIN EN 15512 / DIN EN 15629). ${esc(FOOTER_TEXT)}</div></div>
    <div>${front(o, L)}</div></div>`; }).join('')}</body></html>`;
}
export function rackList(objects, meta = {}) {
  const racks = objects.filter(o => o.info.kind === 'rack');
  const rows = racks.map(o => { const L = rackLoads(o) || {}, r = rect(o); return {
    id: o.id, bezeichnung: o.name, typ: o.type, typText: CATALOG[o.type] ? CATALOG[o.type].label : o.type,
    x: +o.x.toFixed(2), z: +o.z.toFixed(2), drehung: Math.round(o.rotY * 180 / Math.PI), laenge: +(r.x1 - r.x0).toFixed(2), tiefe: +(r.z1 - r.z0).toFixed(2), hoehe: +(o.info.height || o.params.height || 0).toFixed(2),
    felder: o.params.bays || o.params.columns || null, ebenen: o.params.levels || null, stellplaetze: o.info.places || 0, fachboeden: o.info.shelves || 0,
    fachlastKg: L.fach || null, feldlastKg: L.feld || null, lastEinheit: L.unit || null, anfahrschutz: !!o.params.protection, automatisch: !!o.info.automated,
    pruefintervallMonate: 12 }; });
  const json = JSON.stringify({ format: 'lagerplaner3d-regalliste', version: 1, app: APP_VERSION, copyright: COPYRIGHT, projekt: meta.name || '', kunde: meta.customer || '', standort: meta.site || '', erstellt: new Date().toISOString(), regale: rows }, null, 1);
  const cols = ['id', 'bezeichnung', 'typText', 'x', 'z', 'drehung', 'laenge', 'tiefe', 'hoehe', 'felder', 'ebenen', 'stellplaetze', 'fachboeden', 'fachlastKg', 'feldlastKg', 'lastEinheit', 'anfahrschutz', 'pruefintervallMonate'];
  const head = ['ID', 'Bezeichnung', 'Typ', 'X [m]', 'Z [m]', 'Drehung [°]', 'Länge [m]', 'Tiefe [m]', 'Höhe [m]', 'Felder', 'Ebenen', 'Stellplätze', 'Fachböden', 'Fachlast [kg]', 'Feldlast [kg]', 'Lastbezug', 'Anfahrschutz', 'Prüfintervall [Monate]'];
  const cell = v => { const s = v === null || v === undefined ? '' : typeof v === 'number' ? String(v).replace('.', ',') : typeof v === 'boolean' ? (v ? 'ja' : 'nein') : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const csv = '﻿' + [head.join(';'), ...rows.map(r => cols.map(c => cell(r[c])).join(';'))].join('\r\n');
  return { json, csv, count: rows.length };
}

// ---------------------------------------------------------------- Flucht- und Rettungsplan (ASR A2.3)
const SIGN = {
  exit: (s) => `<rect width="${s}" height="${s}" rx="${s * 0.06}" fill="#0a8f3c"/><g fill="#fff" transform="scale(${s / 100})"><circle cx="58" cy="18" r="8"/><path d="M50 30 L66 34 L74 50 L66 52 L60 42 L56 56 L68 66 L66 86 L58 86 L58 70 L46 62 L40 84 L30 82 L38 56 L42 40 L34 46 L28 40 Z"/><path d="M78 30 h14 v56 h-14 z" fill="none" stroke="#fff" stroke-width="4"/></g>`,
  arrow: (s, rot = 0) => `<rect width="${s}" height="${s}" rx="${s * 0.06}" fill="#0a8f3c"/><g transform="rotate(${rot} ${s / 2} ${s / 2}) scale(${s / 100})"><path d="M20 44 h40 v-16 l26 22 l-26 22 v-16 h-40 z" fill="#fff"/></g>`,
  fire: (s) => `<rect width="${s}" height="${s}" rx="${s * 0.06}" fill="#d0151b"/><g fill="#fff" transform="scale(${s / 100})"><rect x="40" y="34" width="22" height="52" rx="8"/><rect x="45" y="24" width="12" height="10"/><path d="M57 26 q16 -4 22 10 l-6 2 q-4 -8 -14 -6 z"/><path d="M26 30 q6 -14 18 -10 l-2 6 q-8 -2 -12 6 z"/></g>`,
  firstaid: (s) => `<rect width="${s}" height="${s}" rx="${s * 0.06}" fill="#0a8f3c"/><path transform="scale(${s / 100})" d="M38 18 h24 v20 h20 v24 h-20 v20 h-24 v-20 h-20 v-24 h20 z" fill="#fff"/>`,
  assembly: (s) => `<rect width="${s}" height="${s}" rx="${s * 0.06}" fill="#0a8f3c"/><g fill="#fff" transform="scale(${s / 100})">${[[38, 40], [62, 40], [38, 66], [62, 66]].map(([x, y]) => `<circle cx="${x}" cy="${y - 8}" r="5"/><rect x="${x - 5}" y="${y - 2}" width="10" height="14" rx="3"/>`).join('')}<path d="M10 50 l12 -10 v6 h6 v8 h-6 v6 z M90 50 l-12 -10 v6 h-6 v8 h6 v6 z M50 10 l-10 12 h6 v6 h8 v-6 h6 z M50 92 l-10 -12 h6 v-6 h8 v6 h6 z"/></g>`,
  alarm: (s) => `<rect width="${s}" height="${s}" rx="${s * 0.06}" fill="#d0151b"/><g fill="none" stroke="#fff" stroke-width="${s * 0.06}"><rect x="${s * 0.25}" y="${s * 0.25}" width="${s * 0.5}" height="${s * 0.5}"/></g><circle cx="${s / 2}" cy="${s / 2}" r="${s * 0.12}" fill="#fff"/>`,
  hydrant: (s) => `<rect width="${s}" height="${s}" rx="${s * 0.06}" fill="#d0151b"/><g fill="none" stroke="#fff" stroke-width="${s * 0.07}"><circle cx="${s * 0.45}" cy="${s * 0.5}" r="${s * 0.2}"/><path d="M${s * 0.65} ${s * 0.5} h${s * 0.2} v${s * 0.2}"/></g>`,
  aed: (s) => `<rect width="${s}" height="${s}" rx="${s * 0.06}" fill="#0a8f3c"/><g transform="scale(${s / 100})"><path d="M50 82 C20 60 14 44 22 32 C30 20 44 22 50 34 C56 22 70 20 78 32 C86 44 80 60 50 82 z" fill="#fff"/><path d="M54 36 L42 54 H52 L46 70 L60 48 H50 z" fill="#0a8f3c"/></g>`,
  eyewash: (s) => `<rect width="${s}" height="${s}" rx="${s * 0.06}" fill="#0a8f3c"/><g transform="scale(${s / 100})"><path d="M16 56 Q50 26 84 56 Q50 84 16 56 z" fill="#fff"/><circle cx="50" cy="56" r="11" fill="#0a8f3c"/><path d="M40 16 v10 M50 12 v12 M60 16 v10" stroke="#fff" stroke-width="5"/></g>`,
  here: (s) => `<circle cx="${s / 2}" cy="${s / 2}" r="${s * 0.45}" fill="#d0151b"/><circle cx="${s / 2}" cy="${s / 2}" r="${s * 0.22}" fill="#fff"/><circle cx="${s / 2}" cy="${s / 2}" r="${s * 0.12}" fill="#d0151b"/>`,
};
const SAFETY_SIGN = { 'Feuerlöscher': 'fire', 'Wandhydrant': 'hydrant', 'Erste-Hilfe-Station': 'firstaid', 'Augendusche': 'eyewash', 'Defibrillator (AED)': 'aed', 'Sammelplatz': 'assembly', 'Brandmelder (Handmelder)': 'alarm' };
const signFor = k => SAFETY_SIGN[k] || Object.entries(SAFETY_SIGN).find(([n]) => String(k).startsWith(n.split(' ')[0]))?.[1] || 'firstaid';
export const ESCAPE_TEXT = {
  fire: ['Ruhe bewahren', 'Brand melden – Handfeuermelder betätigen, Notruf 112', 'In Sicherheit bringen – gefährdete Personen warnen, Hilflose mitnehmen, Türen schließen, gekennzeichneten Fluchtwegen folgen, keinen Aufzug benutzen, Sammelstelle aufsuchen, auf Anweisungen achten', 'Löschversuch unternehmen – Feuerlöscher benutzen, Wandhydrant benutzen'],
  accident: ['Ruhe bewahren', 'Unfallstelle sichern', 'Eigene Sicherheit beachten', 'Erste Hilfe leisten', 'Notruf 112 – Wo? Was? Wie viele? Welche Verletzungen? Warten auf Rückfragen', 'Rettungsdienst einweisen'],
};
export function standpoints(objects) {
  const out = [];
  objects.filter(o => o.info.kind === 'door').forEach(o => out.push({ id: o.id, label: `${o.name} (${o.params.kind})`, x: o.x + Math.sin(o.rotY) * 1.2, z: o.z + Math.cos(o.rotY) * 1.2 }));
  objects.filter(o => o.type === 'zone').forEach(o => out.push({ id: o.id, label: o.name, x: o.x, z: o.z }));
  objects.filter(o => o.info.kind === 'gate').slice(0, 6).forEach(o => out.push({ id: o.id, label: o.name, x: o.x + Math.sin(o.rotY) * 2, z: o.z + Math.cos(o.rotY) * 2 }));
  return out;
}
function escapeSVG(objects, here, W, H) {
  const hall = objects.find(o => o.type === 'hall');
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const o of objects.filter(o => o.info.kind !== 'flow' && o.info.kind !== 'vehicle')) { const r = rect(o); x0 = Math.min(x0, r.x0); x1 = Math.max(x1, r.x1); z0 = Math.min(z0, r.z0); z1 = Math.max(z1, r.z1); }
  if (hall) { const r = rect(hall); x0 = r.x0; x1 = r.x1; z0 = r.z0; z1 = r.z1; }
  const pad = Math.max(x1 - x0, z1 - z0) * 0.07, vx = x0 - pad, vz = z0 - pad, vw = x1 - x0 + 2 * pad, vh = z1 - z0 + 2 * pad;
  const s = Math.max(vw, vh) / 60, P = [];
  if (hall) P.push(`<polygon points="${hall.info.poly.map(q => `${q.x + hall.x},${q.z + hall.z}`).join(' ')}" fill="#fff" stroke="#111" stroke-width="${0.45 * s}"/>`);
  for (const c of (hall && hall.info.columns) || []) P.push(`<rect x="${hall.x + c.x - 0.3}" y="${hall.z + c.z - 0.3}" width="0.6" height="0.6" fill="#111"/>`);
  for (const o of objects.filter(o => o.info.kind === 'zone')) { const r = rect(o); P.push(`<rect x="${r.x0}" y="${r.z0}" width="${r.x1 - r.x0}" height="${r.z1 - r.z0}" fill="none" stroke="#bbb" stroke-width="${0.06 * s}" stroke-dasharray="${0.4 * s} ${0.3 * s}"/><text x="${(r.x0 + r.x1) / 2}" y="${(r.z0 + r.z1) / 2}" font-size="${0.7 * s}" text-anchor="middle" fill="#888">${esc(o.params.label || o.params.kind)}</text>`); }
  for (const o of objects.filter(o => !['hall', 'zone', 'flow', 'path', 'door', 'safety', 'gate', 'vehicle'].includes(o.info.kind) && o.type !== 'hall')) {
    const r = rect(o), wall = o.info.structure === 'wall', col = o.info.structure === 'column';
    P.push(`<rect x="${r.x0}" y="${r.z0}" width="${r.x1 - r.x0}" height="${r.z1 - r.z0}" fill="${wall || col ? '#111' : o.type === 'mezzanine' ? '#f3f3f3' : '#cfcfcf'}" stroke="#777" stroke-width="${0.04 * s}"/>`);
    if (o.type === 'mezzanine') P.push(`<text x="${(r.x0 + r.x1) / 2}" y="${(r.z0 + r.z1) / 2}" font-size="${0.8 * s}" text-anchor="middle" fill="#555">Bühne</text>`);
  }
  for (const o of objects.filter(o => o.info.kind === 'gate')) { const hw = o.params.width / 2, c = Math.cos(o.rotY), sn = Math.sin(o.rotY); P.push(`<line x1="${o.x - c * hw}" y1="${o.z + sn * hw}" x2="${o.x + c * hw}" y2="${o.z - sn * hw}" stroke="#fff" stroke-width="${0.5 * s}"/><line x1="${o.x - c * hw}" y1="${o.z + sn * hw}" x2="${o.x + c * hw}" y2="${o.z - sn * hw}" stroke="#555" stroke-width="${0.12 * s}" stroke-dasharray="${0.3 * s} ${0.2 * s}"/>`); }
  // Fluchtwege grün
  for (const o of objects.filter(o => o.info.kind === 'path' && o.params.kind === 'Fluchtweg' && o.params.pts.length > 1)) {
    const pts = o.params.pts.map(p => `${p.x + o.x},${p.z + o.z}`).join(' ');
    P.push(`<polyline points="${pts}" fill="none" stroke="#0a8f3c" stroke-opacity="0.28" stroke-width="${Math.max(1.2, o.params.width)}" stroke-linejoin="round"/><polyline points="${pts}" fill="none" stroke="#0a8f3c" stroke-width="${0.25 * s}" marker-end="url(#ea)" stroke-linejoin="round"/>`);
  }
  // Notausgänge mit Rettungszeichen
  for (const o of objects.filter(o => o.info.kind === 'door')) {
    const hw = o.params.width / 2, c = Math.cos(o.rotY), sn = Math.sin(o.rotY), nx = sn, nz = c;
    P.push(`<line x1="${o.x - c * hw}" y1="${o.z + sn * hw}" x2="${o.x + c * hw}" y2="${o.z - sn * hw}" stroke="#fff" stroke-width="${0.55 * s}"/><path d="M${o.x - c * hw} ${o.z + sn * hw} L${o.x - c * hw + nx * o.params.width} ${o.z + sn * hw + nz * o.params.width}" stroke="#111" stroke-width="${0.08 * s}"/>`);
    if (o.info.exit) {
      const ax = o.x + nx * 3.2 * s, az = o.z + nz * 3.2 * s, ang = Math.atan2(-nz, -nx) * 180 / Math.PI, sz = 2.2 * s;
      P.push(`<line x1="${ax}" y1="${az}" x2="${o.x + nx * 0.6 * s}" y2="${o.z + nz * 0.6 * s}" stroke="#0a8f3c" stroke-width="${0.35 * s}" marker-end="url(#ea)"/>`);
      P.push(`<g transform="translate(${o.x - nx * 1.9 * s - sz / 2} ${o.z - nz * 1.9 * s - sz / 2})">${SIGN.exit(sz)}</g>`);
      void ang;
    }
  }
  for (const o of objects.filter(o => o.info.kind === 'safety')) { const sz = 1.8 * s, k = signFor(o.params.kind); P.push(`<g transform="translate(${o.x - sz / 2} ${o.z - sz / 2})">${SIGN[k](sz)}</g>`); }
  if (here) { const sz = 2.6 * s; P.push(`<g transform="translate(${here.x - sz / 2} ${here.z - sz / 2})">${SIGN.here(sz)}</g><text x="${here.x + sz * 0.7}" y="${here.z + sz * 0.2}" font-size="${1.1 * s}" font-weight="800" fill="#d0151b">Sie sind hier</text>`); }
  // Maßstab und Nordrichtung (Planoben = Hallenseite „Nord“ im Programm)
  const scaleLen = Math.pow(10, Math.floor(Math.log10(vw / 5))) * (vw / 5 / Math.pow(10, Math.floor(Math.log10(vw / 5))) > 5 ? 5 : vw / 5 / Math.pow(10, Math.floor(Math.log10(vw / 5))) > 2 ? 2 : 1);
  P.push(`<g transform="translate(${vx + pad * 0.4} ${vz + vh - pad * 0.4})"><rect x="0" y="${-0.25 * s}" width="${scaleLen / 2}" height="${0.5 * s}" fill="#111"/><rect x="${scaleLen / 2}" y="${-0.25 * s}" width="${scaleLen / 2}" height="${0.5 * s}" fill="#fff" stroke="#111" stroke-width="${0.06 * s}"/><text x="${scaleLen / 2}" y="${-0.6 * s}" font-size="${0.8 * s}" text-anchor="middle">${scaleLen} m</text></g>`);
  P.push(`<g transform="translate(${vx + vw - pad * 0.6} ${vz + pad * 0.7})"><path d="M0 ${-1.6 * s} L${0.7 * s} ${0.9 * s} L0 ${0.4 * s} L${-0.7 * s} ${0.9 * s} z" fill="#111"/><text x="0" y="${-2.0 * s}" font-size="${0.9 * s}" text-anchor="middle" font-weight="700">N</text></g>`);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vz} ${vw} ${vh}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet"><defs><marker id="ea" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10z" fill="#0a8f3c"/></marker></defs>${P.join('')}</svg>`, vw };
}
export function escapePlanHTML(objects, opts = {}) {
  const sp = opts.here && opts.here.length ? opts.here : [null], A3 = opts.paper !== 'A4';
  const pw = A3 ? 420 : 297, ph = A3 ? 297 : 210, planW = pw - 20 - 92, planH = ph - 20 - 26;
  const used = new Set(objects.filter(o => o.info.kind === 'safety').map(o => signFor(o.params.kind)));
  const legend = [['exit', 'Notausgang / Rettungsweg'], ['arrow', 'Richtungsangabe Fluchtweg'], ...[['fire', 'Feuerlöscher'], ['hydrant', 'Löschschlauch / Wandhydrant'], ['alarm', 'Brandmelder'], ['firstaid', 'Erste Hilfe'], ['aed', 'Defibrillator (AED)'], ['eyewash', 'Augenspüleinrichtung'], ['assembly', 'Sammelstelle']].filter(([k]) => used.has(k)), ['here', 'Standort']];
  const date = new Date().toLocaleDateString('de-DE');
  const page = (here, i) => {
    const { svg, vw } = escapeSVG(objects, here, `${planW}mm`, `${planH}mm`);
    const scale = Math.round(vw * 1000 / planW / 50) * 50;
    return `<section class="sheet"><header><h1>Flucht- und Rettungsplan</h1><div class="hm"><b>${esc(opts.name || '')}</b><span>${esc([opts.customer, opts.site].filter(Boolean).join(' · '))}</span></div></header>
    <div class="body"><div class="plan">${svg}</div><aside>
      <div class="rules fire"><h2>Verhalten im Brandfall</h2><ol>${ESCAPE_TEXT.fire.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>
      <div class="rules acc"><h2>Verhalten bei Unfällen</h2><ol>${ESCAPE_TEXT.accident.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>
      <div class="leg"><h2>Zeichenerklärung</h2>${legend.map(([k, t]) => `<div><svg width="18" height="18" viewBox="0 0 18 18">${SIGN[k](18)}</svg><span>${t}</span></div>`).join('')}<div><svg width="18" height="18"><rect x="1" y="6" width="16" height="6" fill="#0a8f3c" opacity="0.35"/></svg><span>Fluchtweg</span></div></div>
      <div class="meta"><div>Standort: <b>${esc(here ? here.label : '–')}</b></div><div>Plan-Nr.: FR-${String(i + 1).padStart(2, '0')} · Maßstab ca. 1:${f0(scale)}</div><div>Stand: ${date}</div><div>Notruf <b>112</b></div><div class="small">Erstellt mit ${esc(FOOTER_TEXT)} · Gestaltung nach ASR A2.3 / DIN ISO 23601, Sicherheitszeichen nach ASR A1.3 (vereinfachte Darstellung). Vor dem Aushang durch eine fachkundige Person prüfen lassen.</div></div>
    </aside></div></section>`;
  };
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(opts.name || 'Lager')} – Flucht- und Rettungsplan</title><style>
    @page { size: ${A3 ? 'A3' : 'A4'} landscape; margin: 10mm; } body { margin: 0; font-family: "Inter","Ubuntu","Noto Sans",sans-serif; color: #111; }
    .sheet { width: ${pw - 20}mm; height: ${ph - 20}mm; box-sizing: border-box; border: 2.5mm solid #0a8f3c; page-break-after: always; display: flex; flex-direction: column; }
    .sheet:last-child { page-break-after: auto; } header { background: #0a8f3c; color: #fff; display: flex; align-items: center; justify-content: space-between; padding: 2mm 5mm; }
    h1 { margin: 0; font-size: ${A3 ? 26 : 20}pt; letter-spacing: .5px; } .hm { text-align: right; font-size: 10pt; display: flex; flex-direction: column; }
    .body { flex: 1; display: grid; grid-template-columns: 1fr 88mm; min-height: 0; } .plan { display: flex; align-items: center; justify-content: center; padding: 3mm; }
    aside { border-left: 1.5mm solid #0a8f3c; padding: 3mm 4mm; display: flex; flex-direction: column; gap: 3mm; font-size: ${A3 ? 9.5 : 8}pt; }
    aside h2 { font-size: ${A3 ? 11 : 9.5}pt; margin: 0 0 1mm; padding: 1mm 2mm; color: #fff; } .fire h2 { background: #d0151b; } .acc h2 { background: #0a8f3c; } .leg h2 { background: #333; }
    ol { margin: 0; padding-left: 5mm; } li { margin: 0.6mm 0; } .leg div { display: flex; gap: 2mm; align-items: center; margin: 0.8mm 0; } .meta { margin-top: auto; border-top: 1px solid #999; padding-top: 2mm; }
    .small { font-size: 6.5pt; color: #555; margin-top: 1.5mm; } .bar { padding: 8px; background: #eee; font-family: sans-serif; } @media print { .bar { display: none; } }
  </style></head><body><div class="bar"><button onclick="window.print()">Drucken / als PDF speichern</button> ${sp.length} Plan/Pläne · ${A3 ? 'A3' : 'A4'} quer</div>${sp.map(page).join('')}</body></html>`;
}

// ---------------------------------------------------------------- DXF-Export der Draufsicht (AutoCAD R12, Meter)
export function exportDXF(objects, meta = {}) {
  const out = [], L = { HALLE: 7, STUETZEN: 8, WAENDE: 7, REGALE: 5, FAHRZEUGE: 30, TORE: 3, TUEREN: 3, FLAECHEN: 9, WEGE: 2, FLUCHTWEGE: 3, MATERIALFLUSS: 1, SICHERHEIT: 1, TEXT: 7 };
  const g = (c, v) => out.push(String(c), String(v));
  const Y = z => (-z).toFixed(4), X = x => (+x).toFixed(4);
  const line = (la, a, b) => { g(0, 'LINE'); g(8, la); g(10, X(a[0])); g(20, Y(a[1])); g(30, 0); g(11, X(b[0])); g(21, Y(b[1])); g(31, 0); };
  const poly = (la, pts, closed) => { for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) line(la, pts[i], pts[(i + 1) % pts.length]); };
  const text = (la, x, z, h, t) => { g(0, 'TEXT'); g(8, la); g(10, X(x)); g(20, Y(z)); g(30, 0); g(40, h.toFixed(3)); g(1, String(t).replace(/[\r\n]/g, ' ')); g(72, 1); g(11, X(x)); g(21, Y(z)); g(31, 0); };
  const box = (la, r) => poly(la, [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]], true);
  g(0, 'SECTION'); g(2, 'HEADER'); g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 6); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES'); g(0, 'TABLE'); g(2, 'LAYER'); g(70, Object.keys(L).length);
  for (const [n, c] of Object.entries(L)) { g(0, 'LAYER'); g(2, n); g(70, 0); g(62, c); g(6, 'CONTINUOUS'); }
  g(0, 'ENDTAB'); g(0, 'ENDSEC'); g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const o of objects) {
    const k = o.info.kind;
    if (o.type === 'hall') { poly('HALLE', o.info.poly.map(q => [q.x + o.x, q.z + o.z]), true); for (const c of o.info.columns || []) box('STUETZEN', { x0: o.x + c.x - 0.25, x1: o.x + c.x + 0.25, z0: o.z + c.z - 0.25, z1: o.z + c.z + 0.25 }); continue; }
    if ((k === 'flow' || k === 'path') && o.params.pts && o.params.pts.length > 1) { poly(k === 'flow' ? 'MATERIALFLUSS' : o.params.kind === 'Fluchtweg' ? 'FLUCHTWEGE' : 'WEGE', o.params.pts.map(p => [p.x + o.x, p.z + o.z]), false); continue; }
    if (k === 'gate' || k === 'door') { const hw = o.params.width / 2, c = Math.cos(o.rotY), sn = Math.sin(o.rotY); line(k === 'gate' ? 'TORE' : 'TUEREN', [o.x - c * hw, o.z + sn * hw], [o.x + c * hw, o.z - sn * hw]); text('TEXT', o.x + sn * 1.2, o.z + c * 1.2, 0.35, o.name); continue; }
    const r = rect(o);
    const la = o.info.structure === 'column' ? 'STUETZEN' : o.info.structure === 'wall' ? 'WAENDE' : k === 'rack' ? 'REGALE' : k === 'vehicle' ? 'FAHRZEUGE' : k === 'zone' ? 'FLAECHEN' : k === 'safety' ? 'SICHERHEIT' : 'REGALE';
    box(la, r);
    if (k === 'rack' && o.params.bays && r.along) { const n = o.params.bays; for (let i = 1; i < n; i++) { const t = i / n; if (r.along === 'x') line(la, [r.x0 + t * (r.x1 - r.x0), r.z0], [r.x0 + t * (r.x1 - r.x0), r.z1]); else line(la, [r.x0, r.z0 + t * (r.z1 - r.z0)], [r.x1, r.z0 + t * (r.z1 - r.z0)]); } }
    if (o.info.structure !== 'column') text('TEXT', (r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2, Math.max(0.2, Math.min(0.6, (r.x1 - r.x0) / 12)), o.name);
  }
  text('TEXT', 0, 0, 0.01, `${meta.name || ''} - ${FOOTER_TEXT}`);
  g(0, 'ENDSEC'); g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
