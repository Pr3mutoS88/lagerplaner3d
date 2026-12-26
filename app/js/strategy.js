// Lagerstrategien FIFO / LIFO / FEFO: Zugriffsart je Regal, Eignung, Bediengänge an FIFO-Regalen,
// Belegungsverlust in Kanallagern, Materialflüsse an der richtigen Regalseite.
// © 2026 Maximilian Baumbach
import { rect } from './checks.js';
import { pointInPoly } from './models.js';
import { routeAround, plen } from './route.js';

export const STRATEGIES = {
  FIFO: { l: 'FIFO – First in, first out', d: 'Was zuerst eingelagert wurde, wird zuerst ausgelagert. Standard für die meisten Waren, verhindert Überalterung.' },
  FEFO: { l: 'FEFO – First expired, first out', d: 'Die Charge mit dem frühesten Mindesthaltbarkeits- bzw. Verfallsdatum zuerst. Pflicht bei Lebensmitteln, Pharma, Chemie mit MHD.' },
  LIFO: { l: 'LIFO – Last in, first out', d: 'Die zuletzt eingelagerte Einheit zuerst. Nur für nicht verderbliche, gleichartige Ware (z. B. Schüttgut, Baustoffe, Leergut).' },
  ANY: { l: 'beliebig / chaotisch', d: 'Keine Reihenfolge vorgeschrieben – das Lagerverwaltungssystem wählt den günstigsten Platz.' },
};
export const DEFAULT_STRATEGY = { mode: 'FIFO', chargeLanes: 1, overrides: {} };
export const normStrategy = s => ({ ...DEFAULT_STRATEGY, ...(s || {}), overrides: { ...((s && s.overrides) || {}) } });
const f0 = v => Math.round(v).toLocaleString('de-DE');
const f1 = v => (Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Beschickungsseite für FIFO-Regale als Eigenschaft ergänzen (Standard: Rückseite, Entnahme vorn)
export function patchCatalog(CATALOG) {
  for (const t of ['drivein', 'shuttle', 'flowrack', 'cartonflow']) {
    const c = CATALOG[t]; if (!c || c.schema.some(r => r[0] === 'feedSide')) continue;
    c.schema.push(['#', 'FIFO-Betrieb'], ['feedSide', 'Beschickungsseite (FIFO)', 'sel', ['Rückseite', 'Vorderseite']]);
    c.defaults.feedSide = 'Rückseite';
  }
}

// ---------------------------------------------------------------- Zugriffsart je Regal
// direct = jede Einheit direkt greifbar · fifo = Kanal, hinten beschickt, vorn entnommen · lifo = Kanal/Stapel, nur von vorn
export function access(o) {
  const p = o.params, t = o.type;
  if (o.info.kind !== 'rack') return null;
  if (t === 'drivein') return p.mode === 'Durchfahrregal (FIFO)'
    ? { kind: 'fifo', n: p.depth * p.levels, channels: p.lanes, label: `FIFO-Kanal, ${p.depth} tief × ${p.levels} Ebenen je Gasse` }
    : { kind: 'lifo', n: p.depth * p.levels, channels: p.lanes, label: `LIFO-Kanal, ${p.depth} tief × ${p.levels} Ebenen je Gasse` };
  if (t === 'shuttle') return p.mode === 'FIFO (beidseitig)'
    ? { kind: 'fifo', n: p.depth, channels: p.lanes * p.levels, label: `FIFO-Kanal, ${p.depth} tief (Shuttle beidseitig)` }
    : { kind: 'lifo', n: p.depth, channels: p.lanes * p.levels, label: `LIFO-Kanal, ${p.depth} tief (Shuttle einseitig)` };
  if (t === 'flowrack') return { kind: 'fifo', n: p.depth, channels: p.lanes * p.levels, label: `FIFO-Durchlaufkanal, ${p.depth} tief` };
  if (t === 'pushback') return { kind: 'lifo', n: p.depth, channels: p.lanes * p.levels, label: `LIFO-Einschubkanal, ${p.depth} tief` };
  if (t === 'cartonflow') return { kind: 'fifo', n: 0, channels: 0, manual: true, label: 'FIFO-Durchlauf für Behälter (manuell)' };
  if (t === 'blockstack') return { kind: 'lifo', n: p.rows * p.stack, channels: p.cols, label: `LIFO-Blockreihe, ${p.rows} tief × ${p.stack} hoch` };
  if (t === 'hrl' && p.deep === 'doppeltief') return { kind: 'lifo', n: 2, channels: Math.round((o.info.places || 0) / 2), label: 'doppeltief (LIFO je Fachtiefe)' };
  return { kind: 'direct', n: 1, channels: 0, label: 'direkter Zugriff auf jede Einheit' };
}
export const modeOf = (o, S) => (S.overrides[o.id] && S.overrides[o.id] !== 'PROJ') ? S.overrides[o.id] : S.mode;

// Belegungsverlust (Wabenverlust): ein Kanal enthält nur einen Artikel bzw. eine Charge; der jeweils angebrochene Kanal
// ist im Mittel nur halb belegt → je Artikel/Charge gehen (n − 1) / 2 Plätze verloren.
export function laneLoss(o, S) {
  const a = access(o); if (!a || a.kind === 'direct' || !a.channels || a.n < 2) return { places: o.info.places || 0, usable: o.info.places || 0, loss: 0, a };
  const places = o.info.places || 0, charges = a.channels / Math.max(0.2, S.chargeLanes || 1);
  const loss = Math.min(places, Math.min(a.channels, charges) * (a.n - 1) / 2);
  return { places, usable: places - loss, loss, a };
}
export function usablePlaces(objects, S) {
  let places = 0, usable = 0;
  for (const o of objects.filter(q => q.info.kind === 'rack')) { const l = laneLoss(o, S); places += o.info.places || 0; usable += l.usable; }
  return { places, usable, loss: places - usable };
}

// ---------------------------------------------------------------- Regalseiten (FIFO: Rückseite = Beschickung, Vorderseite = Entnahme)
// Lokal: Kanäle verlaufen in Tiefenrichtung z; +z = Vorderseite (Entnahme/Einfahrt), −z = Rückseite. Mit „Beschickungsseite = Vorderseite“ getauscht.
function faces(o) {
  const fp = o.info.footprint, c = Math.cos(o.rotY), s = Math.sin(o.rotY), swap = o.params.feedSide === 'Vorderseite';
  const at = lz => ({ x: o.x + lz * s, z: o.z + lz * c, nx: Math.sign(lz) * s, nz: Math.sign(lz) * c });
  const front = at(fp.d / 2), back = at(-fp.d / 2);
  return { feed: swap ? front : back, pick: swap ? back : front, len: fp.w, depth: fp.d };
}
const toLocal = (o, x, z) => { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.rotY), s = Math.sin(o.rotY); return { lx: dx * c - dz * s, lz: dx * s + dz * c }; };
function attachedRack(objects, pt) {
  let best = null, bd = 3.0;
  for (const o of objects.filter(q => q.info.kind === 'rack')) {
    const a = access(o); if (!a || a.kind !== 'fifo') continue;
    const r = rect(o), d = Math.hypot(Math.max(r.x0 - pt.x, 0, pt.x - r.x1), Math.max(r.z0 - pt.z, 0, pt.z - r.z1));
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
// Seite, an der ein Punkt am Regal liegt: 'feed' oder 'pick'
function sideOf(o, pt) { const { lz } = toLocal(o, pt.x, pt.z), swap = o.params.feedSide === 'Vorderseite'; return (lz < 0) !== swap ? 'feed' : 'pick'; }

// Materialfluss mit korrigierten Enden: Einlagern in ein FIFO-Regal über die Beschickungsseite, Auslagern über die Entnahmeseite
export function flowPath(f, objects) {
  let pts = (f.params.pts || []).map(p => ({ x: p.x + f.x, z: p.z + f.z }));
  const out = { pts, extra: 0, fixes: [] };
  if (pts.length < 2) return out;
  const L0 = plen(pts);
  const fix = (idx, want) => {
    const pt = pts[idx], o = attachedRack(objects, pt); if (!o) return;
    if (sideOf(o, pt) === want) return;
    const F = faces(o)[want], target = { x: F.x + F.nx * 1.2, z: F.z + F.nz * 1.2 };
    if (idx === pts.length - 1) { const from = pts[pts.length - 2]; const r = routeAround(objects, from, target); pts = [...pts.slice(0, -1), ...r.slice(1)]; }
    else { const to = pts[1]; const r = routeAround(objects, target, to); pts = [...r.slice(0, -1), ...pts.slice(1)]; }
    out.fixes.push({ rack: o, want, at: idx === 0 ? 'Start' : 'Ziel' });
  };
  fix(pts.length - 1, 'feed');   // Ziel im Regal = Einlagerung
  fix(0, 'pick');                // Start am Regal = Auslagerung
  out.pts = pts; out.extra = Math.max(0, plen(pts) - L0);
  return out;
}

// ---------------------------------------------------------------- Prüfung
export function strategyChecks(objects, S) {
  const msgs = [], racks = objects.filter(o => o.info.kind === 'rack'), hall = objects.find(o => o.type === 'hall');
  const hp = hall ? hall.info.poly.map(q => ({ x: q.x + hall.x, z: q.z + hall.z })) : null;
  const solid = objects.filter(o => ['rack', 'structure', 'station', 'conveyor'].includes(o.info.kind) && o.info.structure !== 'mezzanine');
  const veh = objects.filter(o => o.info.kind === 'vehicle'), ast = veh.length ? Math.min(...veh.map(v => +v.params.ast || 3)) : 2.5;
  let direct = 0;
  for (const o of racks) {
    const a = access(o), m = modeOf(o, S); if (!a) continue;
    if (a.kind === 'direct') { direct++; continue; }
    if (a.kind === 'lifo' && (m === 'FIFO' || m === 'FEFO'))
      msgs.push({ level: 'warn', text: `${o.name}: ${a.label} – mit ${m} nur nutzbar, wenn jeder Kanal genau eine Charge enthält (Kanal erst leeren, dann neu belegen). Sonst Durchfahrregal, Paletten-Durchlaufregal oder Shuttle-Kanallager FIFO wählen.` });
    if (a.kind === 'fifo' && m === 'LIFO')
      msgs.push({ level: 'warn', text: `${o.name}: ${a.label} – LIFO ist in einem FIFO-Kanal nicht möglich (Entnahme nur in Einlagerreihenfolge).` });
    if (a.kind === 'fifo') { // beide Seiten müssen bedienbar sein
      const F = faces(o), need = a.manual ? 1.0 : ast;
      for (const [k, side] of [['feed', 'Beschickungsseite'], ['pick', 'Entnahmeseite']]) {
        const fc = F[k], ux = -fc.nz, uz = fc.nx; // entlang der Regalfront
        const pts = []; for (let t = -0.4; t <= 0.4; t += 0.2) for (const dd of [0.3, need / 2, need - 0.1]) pts.push({ x: fc.x + ux * t * F.len + fc.nx * dd, z: fc.z + uz * t * F.len + fc.nz * dd });
        const out = hp && pts.some(p => !pointInPoly(p.x, p.z, hp));
        const hit = solid.find(q => q !== o && pts.some(p => { const r = rect(q); return p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1; }));
        if (out || hit) msgs.push({ level: 'err', text: `${o.name}: ${side} nicht frei (${out ? 'Hallenwand' : hit.name}) – FIFO braucht vorn und hinten einen Bediengang von mind. ${f1(need)} m.` });
      }
    }
  }
  for (const f of objects.filter(q => q.type === 'flow')) {
    const r = flowPath(f, objects);
    for (const x of r.fixes) msgs.push({ level: 'warn', text: `${f.params.name || f.name}: ${x.at === 'Ziel' ? 'Einlagerung in' : 'Auslagerung aus'} ${x.rack.name} über die falsche Seite – FIFO wird ${x.want === 'feed' ? 'hinten beschickt' : 'vorn entnommen'}. Weg dadurch +${f0(r.extra)} m (in Flotte und Simulation berücksichtigt; „Lagerstrategie → Flüsse anpassen“).` });
  }
  const U = usablePlaces(objects, S);
  if (U.loss > 0.5) msgs.push({ level: 'info', text: `Kanallager: ${f0(U.loss)} von ${f0(U.places)} Palettenplätzen (${f0(U.loss / U.places * 100)} %) im Mittel nicht nutzbar (je Kanal ein Artikel bzw. eine Charge) – nutzbar ${f0(U.usable)}.` });
  if (racks.length && S.mode !== 'ANY') msgs.push({ level: 'ok', text: `Lagerstrategie ${S.mode}: ${direct} von ${racks.length} Regalen mit direktem Zugriff – uneingeschränkt geeignet.` });
  return msgs;
}

// ---------------------------------------------------------------- Flüsse anpassen (Zeichnung übernehmen)
export function fixFlows(objects) {
  let n = 0;
  for (const f of objects.filter(q => q.type === 'flow')) {
    const r = flowPath(f, objects); if (!r.fixes.length) continue;
    f.params.pts = simplify(r.pts).map(p => ({ x: Math.round((p.x - f.x) * 100) / 100, z: Math.round((p.z - f.z) * 100) / 100 })); n++;
  }
  return n;
}
function simplify(pts) { // kollineare Punkte entfernen
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) { const a = out[out.length - 1], b = pts[i], c = pts[i + 1]; if (Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)) > 0.05) out.push(b); }
  out.push(pts[pts.length - 1]); return out;
}

// ---------------------------------------------------------------- Dialog und Bericht
export function strategyHTML(objects, S, data) {
  const racks = objects.filter(o => o.info.kind === 'rack'), U = usablePlaces(objects, S);
  const blocked = strategyChecks(objects, S).filter(m => m.level === 'err').map(m => m.text);
  const opt = (v, l, cur) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${l}</option>`;
  const rows = racks.map(o => {
    const l = laneLoss(o, S), a = l.a, m = modeOf(o, S);
    const ok = a.kind === 'direct' || (a.kind === 'fifo' && m !== 'LIFO') || (a.kind === 'lifo' && (m === 'LIFO' || m === 'ANY'));
    return `<tr><td>${esc(o.name)}</td><td>${esc(a.label)}</td><td><select data-ov="${o.id}">${opt('PROJ', 'wie Projekt (' + S.mode + ')', S.overrides[o.id] || 'PROJ')}${Object.keys(STRATEGIES).map(k => opt(k, k === 'ANY' ? 'beliebig' : k, S.overrides[o.id])).join('')}</select></td>
      <td class="num">${o.info.places ? f0(l.places) : '–'}</td><td class="num">${o.info.places ? f0(l.usable) : '–'}</td><td>${blocked.some(t => t.startsWith(o.name + ':')) ? '<span class="no">✕ Seite zugestellt</span>' : ok ? '<span class="ok">✓ geeignet</span>' : '<span class="no">⚠ eingeschränkt</span>'}</td></tr>`;
  }).join('');
  const issues = objects.filter(q => q.type === 'flow').map(f => ({ f, r: flowPath(f, objects) })).filter(x => x.r.fixes.length);
  const st = data && data.stats ? data.stats : null, ch = st && st.charge, mhd = st && st.mhd;
  const dataBox = st ? `<div class="hint2">Aus den Artikeldaten (${esc(data.source)}): ${ch ? `Ø ${f1(ch.avg)} Chargen je Artikel, ${f0(ch.multi)} Artikel mit mehreren Chargen` : 'keine Chargenspalte'}${mhd ? ` · ${f0(mhd.share * 100)} % der Artikel mit MHD/Verfallsdatum` : ' · keine MHD-Spalte'}.
    ${mhd && mhd.share > 0.05 ? ' <b>Empfehlung: FEFO</b> – Chargen mit frühestem Datum zuerst; Kanalregale nur FIFO oder je Kanal eine Charge.' : ch && ch.avg > 1.2 ? ' Mehrere Chargen je Artikel: FIFO empfohlen; LIFO-Kanäle nur sortenrein je Charge.' : ''}</div>`
    : '<p class="muted small">Tipp: Beim CSV-Import der Kommissionierung werden die Spalten „Charge“ und „MHD“ erkannt – daraus folgt eine Empfehlung.</p>';
  return `<h2>Lagerstrategie</h2><p class="muted">Ein- und Auslagerreihenfolge für das Projekt und je Regal. Die Prüfung meldet Regale, deren Zugriffsart nicht passt, zugestellte FIFO-Seiten und Materialflüsse über die falsche Regalseite.</p>
  <div class="choices">${Object.entries(STRATEGIES).map(([k, v]) => `<label class="choice ${S.mode === k ? 'on' : ''}"><input type="radio" name="stMode" value="${k}" ${S.mode === k ? 'checked' : ''}><b>${esc(v.l)}</b><small>${esc(v.d)}</small></label>`).join('')}</div>
  ${dataBox}
  <div class="kpiRow"><div><b>${f0(U.places)}</b><span>Palettenstellplätze</span></div><div><b>${f0(U.usable)}</b><span>davon im Mittel nutzbar</span></div><div><b>${U.places ? f0(U.loss / U.places * 100) : 0} %</b><span>Belegungsverlust Kanallager</span></div>
    <div><label class="f" title="Wie viele Kanäle belegt ein Artikel bzw. eine Charge im Mittel? 1 = je Kanal eine eigene Charge (ungünstigster Fall)"><span>Kanäle je Charge Ø</span><input type="number" id="stCL" min="0.2" max="50" step="0.1" value="${S.chargeLanes}"></label></div></div>
  ${racks.length ? `<table class="pkT"><tr><th>Regal</th><th>Zugriff</th><th>Strategie</th><th class="num">Plätze</th><th class="num">nutzbar</th><th>Eignung</th></tr>${rows}</table>` : '<p class="muted">Noch keine Regale im Projekt.</p>'}
  ${issues.length ? `<div class="hint2 warn"><b>${issues.length} Materialfluss/-flüsse</b> an FIFO-Regalen über die falsche Seite: ${issues.map(x => esc(x.f.params.name || x.f.name)).join(', ')}. Flotte und Simulation rechnen bereits mit dem richtigen Weg.
    <button type="button" id="stFix">Flüsse in der Zeichnung anpassen</button></div>` : ''}
  <p class="muted small">Belegungsverlust: In einem Kanal (Einfahr-, Einschub-, Durchlauf-, Shuttle-, Blocklager, doppeltiefes HRL) liegt nur ein Artikel bzw. eine Charge. Der angebrochene Kanal ist im Mittel halb belegt – je Charge gehen (Kanaltiefe − 1) / 2 Plätze verloren. Selektive Regale (Paletten-, Fachboden-, Kragarmregal, HRL einfachtief, AKL) haben direkten Zugriff und eignen sich für jede Strategie.</p>
  <div class="dlgBtns"><button value="x">Schließen</button></div>`;
}
export function strategyReportHTML(objects, S) {
  const racks = objects.filter(o => o.info.kind === 'rack'); if (!racks.length) return '';
  const U = usablePlaces(objects, S);
  const rows = racks.filter(o => access(o).kind !== 'direct').map(o => { const l = laneLoss(o, S); return `<tr><td>${esc(o.name)}</td><td>${esc(l.a.label)}</td><td>${modeOf(o, S)}</td><td style="text-align:right">${f0(l.places)}</td><td style="text-align:right">${f0(l.usable)}</td></tr>`; }).join('');
  return `<section class="page"><h2>Lagerstrategie</h2><p><b>${esc(STRATEGIES[S.mode].l)}</b> – ${esc(STRATEGIES[S.mode].d)}</p>
    <p>Palettenstellplätze ${f0(U.places)}, im Mittel nutzbar ${f0(U.usable)} (Belegungsverlust in Kanallagern ${U.places ? f0(U.loss / U.places * 100) : 0} %, ${f1(S.chargeLanes)} Kanäle je Charge).</p>
    ${rows ? `<table><tr><th>Regal</th><th>Zugriff</th><th>Strategie</th><th style="text-align:right">Plätze</th><th style="text-align:right">nutzbar</th></tr>${rows}</table>` : '<p>Alle Regale mit direktem Zugriff – für jede Strategie geeignet.</p>'}</section>`;
}
