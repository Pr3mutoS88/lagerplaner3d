// Kommissionierung: Strategiekatalog, Wegberechnung auf dem Regallayout, Zeitmodell, 3D-Darstellung.
// © 2026 Maximilian Baumbach
// Wegstrategien nach den klassischen Heuristiken für Ein-Block-Layouts (Quergänge vorn und hinten):
// Schleife (S-Shape), Stichgang (Return), Mittelpunkt (Midpoint), Größte Lücke (Largest Gap), Bestwert je Auftrag.
// Zeiten und Leistungswerte sind Richtwerte und im Dialog anpassbar.
import * as THREE from 'three';
import { rect } from './checks.js';
import { floorText } from './models.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f0 = v => Math.round(v).toLocaleString('de-DE');
const f1 = v => (+v).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// ---------------------------------------------------------------- Strategiekatalog
export const STRAT = {
  principle: { label: 'Prinzip', opts: {
    p2g: { l: 'Person-zur-Ware', d: 'Statische Bereitstellung: Kommissionierer gehen oder fahren zu den Lagerplätzen (Fachboden-, Durchlauf-, Palettenregal).', pro: 'flexibel, geringe Investition, gut skalierbar über Personal', con: 'hoher Wegzeitanteil (oft 50–60 %), Leistung je Person begrenzt', fit: 'mittleres Volumen, breites Sortiment, wechselnde Mengen' },
    g2p: { l: 'Ware-zur-Person', d: 'Dynamische Bereitstellung: Behälter oder Tablare kommen aus einem automatischen Lager (AKL, Shuttle, Würfellager, ACR, Vertikallift) zum Arbeitsplatz.', pro: 'keine Wege, sehr hohe Leistung je Arbeitsplatz, ergonomisch, wenig Fehler', con: 'hohe Investition, begrenzte Flexibilität bei Spitzen, Behälterformat vorgegeben', fit: 'Kleinteile, E-Commerce, hohe Auftragszahlen, Personalmangel' },
    robot: { l: 'Automatisch / Roboter', d: 'Greifroboter am Ware-zur-Person-Platz (Stückgut) oder Lagenkommissionierer/Palettierroboter (Lagen, Kartons).', pro: 'personalunabhängig, 24/7, gleichbleibende Qualität', con: 'Greifbarkeit je Artikel prüfen, Ausnahmen manuell, hohe Investition', fit: 'standardisierte Verpackungen, hohe Stückzahlen' },
  } },
  unit: { label: 'Kommissioniereinheit', multi: true, opts: {
    pal: { l: 'Vollpalette', d: 'Ganze Paletten werden ausgelagert (Stapler, Schubmast, Schmalgang).' },
    layer: { l: 'Lage', d: 'Lagenweise Entnahme von der Palette, oft mit Lagengreifer.' },
    case: { l: 'Karton (Case Picking)', d: 'Ganze Kartons/Gebinde, typisch aus Palettenregal Bodenebene oder Durchlaufregal.' },
    piece: { l: 'Stück (Piece Picking)', d: 'Einzelstücke aus Behältern oder Fachböden, typisch E-Commerce und Ersatzteile.' },
  } },
  org: { label: 'Organisationsform', opts: {
    order: { l: 'Auftragsweise (einstufig, seriell)', d: 'Ein Kommissionierer bearbeitet einen Auftrag vollständig in einer Tour.', pro: 'einfach, keine Sortierung, schnelle Einzelaufträge', con: 'viele Wege bei kleinen Aufträgen', fit: 'große Aufträge, wenige Positionen je Gang' },
    batch: { l: 'Batch / Multi-Order (Sammelentnahme)', d: 'Mehrere Aufträge werden in einer Tour gesammelt; die Positionen werden anschließend getrennt.', pro: 'deutlich kürzere Wege je Auftrag', con: 'Nachsortierung nötig, Wartezeit bis der Batch voll ist', fit: 'viele kleine Aufträge mit gleichen Artikeln' },
    cluster: { l: 'Cluster-Picking (Multi-Order-Wagen)', d: 'Mehrere Aufträge gleichzeitig, direkt beim Pick in Fächer des Wagens sortiert (oft mit Put-to-Light am Wagen).', pro: 'Wegersparnis wie Batch, kein zweiter Sortierschritt', con: 'Sortierzeit am Wagen, begrenzte Wagenkapazität', fit: 'E-Commerce, 1–5 Positionen je Auftrag' },
    twostage: { l: 'Zweistufig: Sammelentnahme + Sortierung', d: 'Stufe 1 artikelweise Sammelentnahme für viele Aufträge, Stufe 2 Verteilen auf Aufträge (Put-to-Wall, Sorter, Pocket Sorter).', pro: 'sehr kurze Wege, hohe Gesamtleistung', con: 'zusätzlicher Sortierschritt und Fläche/Technik', fit: 'sehr viele kleine Aufträge, hohe Artikelüberschneidung' },
    zone_pp: { l: 'Zonen – Pick & Pass (seriell)', d: 'Lager in Zonen geteilt; der Auftragsbehälter läuft von Zone zu Zone (meist Fördertechnik).', pro: 'kurze Wege je Zone, Kommissionierer kennen ihre Zone', con: 'Übergaben, Abstimmung der Zonenauslastung', fit: 'große Kommissionierbereiche, Fördertechnik vorhanden' },
    zone_par: { l: 'Zonen – parallel mit Zusammenführung', d: 'Alle Zonen kommissionieren gleichzeitig ihre Teilaufträge, danach Zusammenführung.', pro: 'kurze Durchlaufzeit je Auftrag', con: 'Konsolidierung nötig (Fläche, Zeit)', fit: 'eilige Aufträge, viele Positionen' },
    wave: { l: 'Wellenkommissionierung', d: 'Aufträge werden in Zeitfenstern (z. B. je Tour oder Abholzeit) freigegeben; innerhalb der Welle auftragsweise oder als Batch.', pro: 'termingerechter Versand, planbare Auslastung', con: 'Leerlauf zwischen Wellen, Freigabesteuerung (LVS) nötig', fit: 'feste Abholzeiten, Tourenversand' },
    pickpack: { l: 'Pick & Pack', d: 'Direkt in den Versandkarton kommissionieren; Packen entfällt als eigener Schritt.', pro: 'keine Umpackzeit, weniger Handling', con: 'Kartongröße vorab bestimmen, Packtisch am Wagen', fit: 'Paketversand, kleine Aufträge' },
  } },
  routing: { label: 'Wegstrategie', opts: {
    s_shape: { l: 'Schleifenstrategie (S-Shape)', d: 'Jeder Gang mit Pick wird vollständig durchlaufen; bei ungerader Anzahl wird der letzte Gang als Stich bedient.' },
    return: { l: 'Stichgangstrategie (Return)', d: 'In jeden Gang mit Pick bis zum hintersten Platz hinein und wieder zurück.' },
    midpoint: { l: 'Mittelpunktstrategie (Midpoint)', d: 'Picks der vorderen Ganghälfte von vorn, der hinteren von hinten; äußere Gänge werden durchlaufen.' },
    largest_gap: { l: 'Größte-Lücke-Strategie (Largest Gap)', d: 'Je Gang wird die größte Lücke zwischen Picks nicht durchlaufen; Picks davor von vorn, danach von hinten.' },
    opt: { l: 'Optimiert (Touroptimierung)', d: 'Kürzeste Tour je Auftrag über alle Gänge und Quergänge (Nächster Nachbar + 2-opt) – entspricht der Wegoptimierung eines Lagerverwaltungssystems und nutzt Quergänge in Mehrblock-Layouts.' },
    best: { l: 'Bestwert (kombiniert)', d: 'Für jeden Auftrag die kürzeste aller Strategien einschließlich Touroptimierung.' },
  } },
  slotting: { label: 'Lagerplatzvergabe', opts: {
    abc_dist: { l: 'ABC nach Wegnähe zur Basis', d: 'Schnelldreher (A) auf den Plätzen mit dem kürzesten Weg zur Kommissionierbasis.' },
    abc_aisle: { l: 'ABC gangweise (Querverteilung)', d: 'Ganze Gänge nahe der Basis für A-Artikel – passt gut zur Schleifenstrategie.' },
    abc_front: { l: 'ABC am Ganganfang (Längsverteilung)', d: 'A-Artikel am vorderen Ende jedes Gangs – passt gut zur Stichgang- und Mittelpunktstrategie.' },
    random: { l: 'Chaotisch / gleichverteilt', d: 'Keine Zuordnung nach Umschlag – Referenzwert ohne Optimierung.' },
  } },
  tech: { label: 'Kommissioniertechnik', opts: {
    paper: { l: 'Pick-by-Paper (Beleg)', t: 14, err: 0.35, d: 'Kommissionierliste auf Papier, Quittierung von Hand.' },
    scan: { l: 'Pick-by-Scan (MDE, Ringscanner)', t: 11, err: 0.1, d: 'Mobile Datenerfassung, Platz- und Artikelscan.' },
    voice: { l: 'Pick-by-Voice', t: 9, err: 0.08, d: 'Sprachführung über Headset, Hände und Augen frei.' },
    light: { l: 'Pick-by-Light', t: 6, err: 0.04, d: 'Fachanzeigen zeigen Platz und Menge, Quittiertaste – sehr schnell bei hoher Zugriffsdichte.' },
    vision: { l: 'Pick-by-Vision (Datenbrille)', t: 8, err: 0.05, d: 'Einblendung in der Datenbrille, Scan per Kamera.' },
    putlight: { l: 'Put-to-Light / Put-to-Wall', t: 8, err: 0.05, d: 'Verteilen auf Auftragsfächer mit Lichtanzeige (für Batch/zweistufig).' },
  } },
  travel: { label: 'Fortbewegung', opts: {
    walk: { l: 'zu Fuß mit Kommissionierwagen', v: 0.9 },
    picker_h: { l: 'Horizontal-Kommissionierer', v: 1.8 },
    picker_v: { l: 'Vertikal-Kommissionierer (Mann-oben)', v: 1.2 },
    tugger: { l: 'Routenzug / Kommissionierzug', v: 2.2 },
  } },
};
export const DEFAULT_PICKING = {
  on: true, principle: 'p2g', units: ['case', 'piece'], org: 'order', routing: 's_shape', slotting: 'abc_dist', tech: 'scan', travel: 'walk', base: '',
  P: { ordersDay: 600, posOrder: 4, shifts: 1, hours: 7.5, eff: 0.85, tBase: 60, batch: 8, zones: 3, sortTime: 3, packTime: 40, handover: 10, consolid: 30, gtpRate: 400, robotRate: 500, aPlaces: 20, aShare: 80, bPlaces: 30, bShare: 15, stairEq: 3, mezzTime: 20 },
  show: false,
};
export const PARAM_LABELS = {
  ordersDay: ['Aufträge je Tag', 1, 100000, 1], posOrder: ['Positionen je Auftrag', 1, 200, 0.1], shifts: ['Schichten je Tag', 1, 3, 1], hours: ['Netto-Stunden je Schicht', 1, 12, 0.25],
  eff: ['Leistungsgrad (0–1)', 0.4, 1, 0.01], tBase: ['Basiszeit je Auftrag/Tour [s]', 0, 600, 1], batch: ['Aufträge je Batch / Wagen', 2, 60, 1], zones: ['Anzahl Zonen', 2, 12, 1],
  sortTime: ['Sortierzeit je Position [s]', 0, 30, 0.5], packTime: ['Packzeit je Auftrag [s]', 0, 600, 1], handover: ['Übergabezeit je Zone [s]', 0, 120, 1], consolid: ['Zusammenführung je Auftrag [s]', 0, 300, 1],
  gtpRate: ['Ware-zur-Person: Positionen/h je Platz', 50, 2000, 10], robotRate: ['Roboter: Positionen/h je Zelle', 50, 2000, 10],
  stairEq: ['Bühne: Wegäquivalent je m Treppenhöhe [m]', 1, 10, 0.5], mezzTime: ['Bühne: Zeitzuschlag je Besuch (Wagen abstellen) [s]', 0, 120, 1],
  aPlaces: ['A-Plätze [%]', 1, 80, 1], aShare: ['A-Zugriffe [%]', 1, 99, 1], bPlaces: ['B-Plätze [%]', 1, 80, 1], bShare: ['B-Zugriffe [%]', 0, 98, 1],
};
const PITCH = { shelf: 1.0, cartonflow: 1.0, garment: 1.0, mobileshelf: 1.0, flowrack: 1.35, pallet: 1.35, pushback: 1.35, cantilever: 1.5, honeycomb: 1.5 };
// Fächer je Platz (Artikel nebeneinander übereinander): Fachböden je Ebene, bei Paletten Boden- und 1. Ebene
const capFor = o => ({ shelf: o.params.levels || 5, cartonflow: o.params.levels || 4, mobileshelf: o.params.levels || 6, cantilever: o.params.levels || 3, honeycomb: 4, garment: 2, pallet: 2, flowrack: 2, pushback: 2 }[o.type] || 1);
const AUTO_G2P = ['akl', 'shuttle', 'cube', 'acr', 'vertical', 'carousel', 'hrl'];

// ---------------------------------------------------------------- Layout aus den Regalen ableiten
export function pickLayout(objects, pk) {
  const racks = objects.filter(o => o.info.kind === 'rack' && !o.info.automated && !o.info.block && PITCH[o.type]);
  if (!racks.length) return null;
  const R = racks.map(o => ({ o, r: rect(o) }));
  const nx = R.filter(q => q.r.along === 'x').length, along = nx >= R.length / 2 ? 'x' : 'z';
  const use = R.filter(q => q.r.along === along);
  const U = q => along === 'x' ? [q.r.x0, q.r.x1] : [q.r.z0, q.r.z1], V = q => along === 'x' ? [q.r.z0, q.r.z1] : [q.r.x0, q.r.x1];
  // Regalzeilen: gleiche Lage quer zum Gang
  const items = use.map(q => ({ ...q, u: U(q), v: V(q) })).sort((a, b) => a.v[0] - b.v[0]);
  const rows = [];
  for (const it of items) {
    const row = rows.find(r => Math.min(r.v1, it.v[1]) - Math.max(r.v0, it.v[0]) > 0.5 * Math.min(r.v1 - r.v0, it.v[1] - it.v[0]));
    if (row) { row.v0 = Math.min(row.v0, it.v[0]); row.v1 = Math.max(row.v1, it.v[1]); row.items.push(it); row.u0 = Math.min(row.u0, it.u[0]); row.u1 = Math.max(row.u1, it.u[1]); }
    else rows.push({ v0: it.v[0], v1: it.v[1], u0: it.u[0], u1: it.u[1], items: [it] });
  }
  rows.sort((a, b) => a.v0 - b.v0);
  const hall = objects.find(o => o.type === 'hall');
  const hr = hall ? rect(hall) : null, hv = hr ? (along === 'x' ? [hr.z0, hr.z1] : [hr.x0, hr.x1]) : [-1e9, 1e9];
  const aisles = [];
  const face = (row, side) => ({ row, side, v: side < 0 ? row.v0 : row.v1 });
  for (let i = -1; i < rows.length; i++) {
    const a = rows[i], b = rows[i + 1];
    const lo = a ? a.v1 : Math.max(hv[0], b.v0 - 2.5), hi = b ? b.v0 : Math.min(hv[1], a.v1 + 2.5);
    if (hi - lo < (a && b ? 0.6 : 1.0)) continue;
    const w = a && b ? hi - lo : Math.min(1.4, hi - lo);
    const vc = a && b ? (lo + hi) / 2 : a ? lo + w / 2 : hi - w / 2;
    const faces = []; if (a) faces.push(face(a, 1)); if (b) faces.push(face(b, -1));
    aisles.push({ vc, w, faces, u0: Math.min(...faces.map(f => f.row.u0)), u1: Math.max(...faces.map(f => f.row.u1)) });
  }
  if (!aisles.length) return null;
  const u0 = Math.min(...aisles.map(a => a.u0)), u1 = Math.max(...aisles.map(a => a.u1));
  // Kommissionierbasis
  let base = null;
  const zone = (pk && pk.base && objects.find(o => o.id === pk.base)) || ['Kommissionierung', 'Verpackung', 'Warenausgang', 'Bereitstellung'].map(k => objects.find(o => o.type === 'zone' && o.params.kind === k)).find(Boolean);
  if (zone) base = { x: zone.x, z: zone.z, name: zone.name };
  else { const vm = (aisles[0].vc + aisles[aisles.length - 1].vc) / 2; base = along === 'x' ? { x: u0 - 3, z: vm, name: 'Basis' } : { x: vm, z: u0 - 3, name: 'Basis' }; }
  const bu = along === 'x' ? base.x : base.z, bv = along === 'x' ? base.z : base.x;
  const frontLow = Math.abs(bu - u0) <= Math.abs(bu - u1);
  const uF = frontLow ? u0 - 1.0 : u1 + 1.0, dir = frontLow ? 1 : -1, Lb = (u1 - u0) + 2.0;
  const toS = u => (u - uF) * dir;
  // Lagerplätze entlang der Regalfronten
  const locs = [];
  aisles.forEach((a, ai) => {
    for (const f of a.faces) for (const it of f.row.items) {
      const p = PITCH[it.o.type] || 1.2, n = Math.max(1, Math.floor((it.u[1] - it.u[0]) / p));
      for (let k = 0; k < n; k++) { const u = it.u[0] + (k + 0.5) * (it.u[1] - it.u[0]) / n; locs.push({ a: ai, s: toS(u), side: f.side, rack: it.o.id, cap: capFor(it.o) }); }
    }
  });
  const bvc = Math.max(aisles[0].vc, Math.min(aisles[aisles.length - 1].vc, bv));
  const W = (s, v) => along === 'x' ? { x: uF + dir * s, z: v } : { x: v, z: uF + dir * s };
  // Quergänge (Mehrblock-Layout): Lücken längs der Gänge, die in allen Regalzeilen frei sind (≥ 1 m)
  let free = [[u0, u1]];
  for (const row of rows) {
    const occ = row.items.map(it => it.u).sort((a, b) => a[0] - b[0]), nf = [];
    for (const [a, b] of free) {
      let cur = a;
      for (const [o0, o1] of occ) { if (o1 <= cur || o0 >= b) continue; if (o0 > cur) nf.push([cur, Math.min(o0, b)]); cur = Math.max(cur, o1); if (cur >= b) break; }
      if (cur < b) nf.push([cur, b]);
    }
    free = nf;
  }
  const crossMid = free.filter(([a, b]) => b - a >= 1.0 && a > u0 + 0.3 && b < u1 - 0.3).map(([a, b]) => toS((a + b) / 2)).sort((a, b) => a - b);
  const cross = [0, ...crossMid, Lb];
  // Bühnen mit Fachbodenregalen: Plätze je Ebene, Zugang über die Treppe
  const mezz = [];
  for (const o of objects.filter(q => q.info.structure === 'mezzanine' && q.params.shelving && q.params.shelving !== 'keine')) {
    const p = o.params, fl = p.shelving === 'oben' ? [...Array(p.floors)].map((_, i) => i + 1) : p.shelving === 'unten' ? [0] : [...Array(p.floors + 1)].map((_, i) => i);
    const rowsN = Math.max(1, Math.floor(p.depth / (2 * p.shelfDepth + p.aisle))), per = Math.max(4, rowsN * 2 * Math.floor(p.width / 1.0));
    const st = String(p.stairs || 'vorne rechts'), lx = (st.includes('rechts') ? 1 : -1) * (p.width / 2 + 0.8), lz = (st.includes('vorne') ? 1 : -1) * (p.depth / 2 + 0.8);
    const c = Math.cos(o.rotY), sn = Math.sin(o.rotY), fx = o.x + lx * c + lz * sn, fz = o.z - lx * sn + lz * c;
    const fu = along === 'x' ? fx : fz, fv = along === 'x' ? fz : fx, foot = { s: toS(fu), v: fv, x: fx, z: fz };
    const mi = mezz.length; mezz.push({ o, foot, h: p.floorHeight, floors: fl, per, deckLen: p.width + p.depth / 2, name: o.name });
    for (const f of fl) for (let k = 0; k < per; k++) locs.push({ a: null, mz: mi, f, d: (k + 0.5) / per * (p.width + p.depth / 2), s: foot.s, side: 1, rack: o.id, cap: 5 });
  }
  const PP = (pk && pk.P) || DEFAULT_PICKING.P;
  return { along, aisles, rows, locs, Lb, base, bp: { s: 0, v: bvc }, toWorld: W, baseLeg: Math.hypot(...(along === 'x' ? [base.x - uF, base.z - bvc] : [base.x - bvc, base.z - uF])), racks: racks.length,
    cross, mezz, stairEq: PP.stairEq ?? 3, mezzT: PP.mezzTime ?? 20 };
}

// ABC-Klassen und Zugriffswahrscheinlichkeiten
function rankLocs(L, pk) {
  const eq = l => { const M = L.mezz[l.mz]; return Math.abs(M.foot.v - L.bp.v) + Math.abs(M.foot.s) + l.f * M.h * L.stairEq + l.d + L.mezzT * 0.9; };
  const k0 = {
    abc_dist: l => Math.abs(L.aisles[l.a].vc - L.bp.v) + l.s,
    abc_aisle: l => Math.abs(L.aisles[l.a].vc - L.bp.v) * 1000 + l.s,
    abc_front: l => l.s * 1000 + Math.abs(L.aisles[l.a].vc - L.bp.v),
    random: () => 0,
  }[pk.slotting] || (() => 0);
  const key = l => l.mz != null ? (pk.slotting === 'abc_dist' ? eq(l) : pk.slotting === 'random' ? 0 : 1e9 + eq(l)) : k0(l);
  const idx = L.locs.map((l, i) => i).sort((i, j) => key(L.locs[i]) - key(L.locs[j]) || i - j);
  if (pk.slotting === 'random') { const r = rng(99); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } }
  return idx;
}
// Echte Artikeldaten: Artikel nach Zugriffen auf die Plätze in Rangfolge der Lagerplatzvergabe
function slotData(L, pk, D) {
  const idx = rankLocs(L, pk), n = idx.length, cls = new Array(n).fill(''), locOfItem = new Array(D.items.length).fill(-1);
  let it = 0;
  for (let r = 0; r < n && it < D.items.length; r++) { const li = idx[r]; cls[li] = D.items[it].c; for (let k = 0; k < (L.locs[li].cap || 1) && it < D.items.length; k++) locOfItem[it++] = li; }
  const placed = it, lost = D.items.slice(placed).reduce((s, x) => s + x.h, 0) / Math.max(1, D.stats.lines);
  const slots = L.locs.reduce((s, l) => s + (l.cap || 1), 0), missing = Math.max(0, D.items.length - slots);
  return { cls, locOfItem, placed, slots, missing, lostShare: lost, extraRacks: missing ? Math.ceil(missing / Math.max(1, slots / L.racks)) : 0 };
}
export function slot(L, pk) {
  const P = pk.P, idx = rankLocs(L, pk);
  const n = idx.length, nA = Math.max(1, Math.round(n * P.aPlaces / 100)), nB = Math.max(1, Math.round(n * P.bPlaces / 100));
  const cls = new Array(n), w = new Array(n);
  const sa = P.aShare / 100, sb = P.bShare / 100, sc = Math.max(0.0001, 1 - sa - sb);
  idx.forEach((i, r) => { const c = pk.slotting === 'random' ? 'B' : r < nA ? 'A' : r < nA + nB ? 'B' : 'C'; cls[i] = c; });
  if (pk.slotting === 'random') for (let i = 0; i < n; i++) w[i] = 1 / n;
  else idx.forEach((i, r) => { w[i] = r < nA ? sa / nA : r < nA + nB ? sb / nB : sc / Math.max(1, n - nA - nB); });
  const cum = []; let acc = 0; for (let i = 0; i < n; i++) { acc += w[i]; cum.push(acc); }
  return { cls, cum, total: acc };
}
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function draw(S, r) { const x = r() * S.total; let lo = 0, hi = S.cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (S.cum[m] < x) lo = m + 1; else hi = m; } return lo; }

// ---------------------------------------------------------------- Wegstrategien (Wegpunkte in s/v; s = Abstand vom vorderen Quergang)
function routeOf(L, picks, method, base = L.bp) {
  const by = new Map();
  for (const p of picks) { if (!by.has(p.a)) by.set(p.a, []); by.get(p.a).push(p.s); }
  const A = [...by.keys()].sort((a, b) => L.aisles[a].vc - L.aisles[b].vc);
  if (!A.length) return [base];
  const V = a => L.aisles[a].vc, Lb = L.Lb, pts = [{ s: base.s, v: base.v }];
  const go = (s, v) => { const q = pts[pts.length - 1]; if (q.s !== s && q.v !== v) pts.push({ s: q.s, v }); pts.push({ s, v }); };
  const smax = a => Math.max(...by.get(a)), smin = a => Math.min(...by.get(a));
  if (method === 'return' || A.length === 1 && method !== 's_shape') {
    for (const a of A) { go(0, V(a)); go(smax(a), V(a)); go(0, V(a)); }
  } else if (method === 's_shape') {
    let atFront = true;
    A.forEach((a, i) => {
      const last = i === A.length - 1;
      if (last && atFront && A.length % 2 === 1) { go(0, V(a)); go(smax(a), V(a)); go(0, V(a)); return; }
      go(atFront ? 0 : Lb, V(a)); go(atFront ? Lb : 0, V(a)); atFront = !atFront;
    });
    if (!atFront) { const a = A[A.length - 1]; go(0, V(a)); }
  } else {                                                             // Mittelpunkt / Größte Lücke
    const aL = A[0], aR = A[A.length - 1], mid = A.slice(1, -1), split = new Map();
    for (const a of mid) {
      const s = by.get(a).slice().sort((x, y) => x - y);
      if (method === 'midpoint') split.set(a, { front: s.filter(x => x <= Lb / 2), back: s.filter(x => x > Lb / 2) });
      else {
        const g = [s[0] - 0, ...s.slice(1).map((x, i) => x - s[i]), Lb - s[s.length - 1]];
        const j = g.indexOf(Math.max(...g));
        split.set(a, { front: s.slice(0, j), back: s.slice(j) });
      }
    }
    go(0, V(aL)); go(Lb, V(aL));
    for (const a of mid) { const b = split.get(a).back; if (b.length) { go(Lb, V(a)); go(Math.min(...b), V(a)); go(Lb, V(a)); } }
    go(Lb, V(aR)); go(0, V(aR));
    for (const a of mid.slice().reverse()) { const f = split.get(a).front; if (f.length) { go(0, V(a)); go(Math.max(...f), V(a)); go(0, V(a)); } }
  }
  go(base.s, base.v);
  return pts;
}
const plen = pts => pts.reduce((s, p, i) => i ? s + Math.abs(p.s - pts[i - 1].s) + Math.abs(p.v - pts[i - 1].v) : 0, 0);
// Touroptimierung: Abstand zwischen Punkten über Gänge und Quergänge (Mehrblock), Nächster Nachbar + 2-opt
function gdist(L, p, q) {
  const vp = p.a == null ? p.v : L.aisles[p.a].vc, vq = q.a == null ? q.v : L.aisles[q.a].vc;
  if (p.a != null && p.a === q.a) return Math.abs(p.s - q.s);
  let best = Infinity;
  for (const c of L.cross) { const d = Math.abs(p.s - c) + Math.abs(vp - vq) + Math.abs(q.s - c); if (d < best) best = d; }
  return best;
}
function gpath(L, p, q, pts) {
  const vp = p.a == null ? p.v : L.aisles[p.a].vc, vq = q.a == null ? q.v : L.aisles[q.a].vc;
  if (p.a != null && p.a === q.a) { pts.push({ s: q.s, v: vq }); return; }
  let bc = 0, best = Infinity;
  for (const c of L.cross) { const d = Math.abs(p.s - c) + Math.abs(vp - vq) + Math.abs(q.s - c); if (d < best) { best = d; bc = c; } }
  pts.push({ s: bc, v: vp }, { s: bc, v: vq }, { s: q.s, v: vq });
}
function optRoute(L, picks, base) {
  const seen = new Set(), P = [];
  for (const p of picks) { const k = p.a + ':' + Math.round(p.s * 10); if (!seen.has(k)) { seen.add(k); P.push(p); } }
  const B = { a: null, s: base.s, v: base.v };
  if (!P.length) return [base];
  // Nächster Nachbar
  const left = P.slice(), tour = []; let cur = B;
  while (left.length) { let bi = 0, bd = Infinity; left.forEach((q, i) => { const d = gdist(L, cur, q); if (d < bd) { bd = d; bi = i; } }); cur = left.splice(bi, 1)[0]; tour.push(cur); }
  // 2-opt (Basis fest am Anfang und Ende)
  const seq = [B, ...tour, B], n = seq.length, D = (i, j) => gdist(L, seq[i], seq[j]);
  if (n <= 160) for (let pass = 0, imp = true; imp && pass < 40; pass++) {
    imp = false;
    for (let i = 1; i < n - 2; i++) for (let j = i + 1; j < n - 1; j++) {
      const delta = D(i - 1, j) + D(i, j + 1) - D(i - 1, i) - D(j, j + 1);
      if (delta < -1e-6) { for (let a = i, b = j; a < b; a++, b--) [seq[a], seq[b]] = [seq[b], seq[a]]; imp = true; }
    }
  }
  const pts = [{ s: base.s, v: base.v }];
  for (let i = 1; i < n; i++) gpath(L, seq[i - 1], seq[i], pts);
  return pts;
}
function groundRoute(L, picks, method, base) {
  if (method === 'opt') return optRoute(L, picks, base);
  return routeOf(L, picks, method, base);
}
// Bühnen: Abstecher von der Basis zur Treppe, Treppensteigen als Wegäquivalent, Weg auf der Ebene als Stichgang
function mezzLeg(L, picks, base, pts) {
  const by = new Map(); for (const p of picks) { if (!by.has(p.mz)) by.set(p.mz, []); by.get(p.mz).push(p); }
  let len = 0;
  for (const [mi, ps] of by) {
    const M = L.mezz[mi], foot = M.foot, fMax = Math.max(...ps.map(p => p.f));
    const toFoot = Math.abs(foot.v - base.v) + Math.abs(foot.s - base.s);
    const floors = new Map(); for (const p of ps) floors.set(p.f, Math.max(floors.get(p.f) || 0, p.d));
    len += 2 * toFoot + 2 * fMax * M.h * L.stairEq + [...floors.values()].reduce((s, d) => s + 2 * d, 0) + L.mezzT * 0.9;
    pts.push({ s: base.s, v: foot.v }, { s: foot.s, v: foot.v, mz: mi }, { s: base.s, v: foot.v }, { s: base.s, v: base.v });
  }
  return len;
}
const METHODS = ['s_shape', 'return', 'midpoint', 'largest_gap', 'opt'];
export function route(L, picks, method, base = L.bp) {
  const G = picks.filter(p => p.mz == null), M = picks.filter(p => p.mz != null);
  let pts, used = method;
  if (method === 'best') {
    let best = null;
    for (const m of METHODS) { const r = groundRoute(L, G, m, base); const l = plen(r); if (!best || l < best.l - 1e-6) best = { r, l, m }; }
    pts = best.r; used = best.m;
  } else pts = groundRoute(L, G, method, base);
  let len = plen(pts);
  if (M.length) { const extra = mezzLeg(L, M, base, pts); len += extra; }
  return { pts, len, used, mezzVisits: new Set(M.map(p => p.mz)).size, mezzPicks: M.length };
}

// ---------------------------------------------------------------- Simulation und Zeitmodell
export function simulate(objects, pk, nSample = 160) {
  const L = pickLayout(objects, pk); if (!L) return null;
  const D = pk.data && pk.data.items && pk.data.items.length && pk.useData !== false ? pk.data : null;
  const S = D ? slotData(L, pk, D) : slot(L, pk), r = rng(4711);
  const P = D ? { ...pk.P, ...(D.stats.ordersDay ? { ordersDay: D.stats.ordersDay } : {}), posOrder: D.stats.posOrder } : pk.P;
  const orders = [];
  if (D && D.orders && D.orders.length) {
    const step = Math.max(1, D.orders.length / 240);
    for (let k = 0; k < D.orders.length && orders.length < 240; k += step) { const o = D.orders[Math.floor(k)].map(i => S.locOfItem[i]).filter(i => i >= 0).map(i => L.locs[i]); if (o.length) orders.push(o); }
  }
  if (!orders.length) {
    const S2 = D ? (() => { const cum = []; let acc = 0; S.locOfItem.forEach((li, i) => { if (li >= 0) { acc += D.items[i].h; cum.push([acc, li]); } }); return { cum, total: acc }; })() : null;
    const pickLoc = () => { if (!S2) return L.locs[draw(S, r)]; const x = r() * S2.total; let lo = 0, hi = S2.cum.length - 1; while (lo < hi) { const m2 = (lo + hi) >> 1; if (S2.cum[m2][0] < x) lo = m2 + 1; else hi = m2; } return L.locs[S2.cum[lo][1]]; };
    for (let i = 0; i < nSample; i++) { const n = Math.max(1, Math.round(P.posOrder * (0.5 + r()))); const o = []; for (let j = 0; j < n; j++) o.push(pickLoc()); orders.push(o); }
  }
  const nPos = D && D.stats.orders ? D.stats.posOrder : orders.reduce((s, o) => s + o.length, 0) / orders.length; // Zeitmodell mit realer Positionszahl
  const leg = 2 * L.baseLeg;
  // Weg je Auftrag für jede Wegstrategie (auftragsweise)
  const routing = {};
  for (const m of Object.keys(STRAT.routing.opts)) routing[m] = orders.reduce((s, o) => s + route(L, o, m).len, 0) / orders.length + leg;
  const m = pk.routing, tech = STRAT.tech.opts[pk.tech] || STRAT.tech.opts.scan, v = (STRAT.travel.opts[pk.travel] || STRAT.travel.opts.walk).v;
  const tPos = tech.t + (pk.travel === 'picker_v' ? 6 : 0);
  const pathFor = groups => groups.reduce((s, g) => s + route(L, g, m).len + leg, 0);
  // Batches
  const b = Math.max(2, Math.round(P.batch)), batches = [];
  for (let i = 0; i + b <= orders.length; i += b) batches.push(orders.slice(i, i + b).flat());
  const batchPath = batches.length ? pathFor(batches) / (batches.length * b) : routing[m];
  const bigB = Math.min(orders.length, Math.max(b * 3, 24)), big = []; for (let i = 0; i + bigB <= orders.length; i += bigB) big.push(orders.slice(i, i + bigB).flat());
  const twoPath = big.length ? pathFor(big) / (big.length * bigB) : batchPath;
  // Zonen: Gänge in z zusammenhängende Gruppen, Basis vorn in der Zonenmitte
  const z = Math.max(2, Math.min(L.aisles.length, Math.round(P.zones)));
  const zoneOf = a => Math.min(z - 1, Math.floor(a * z / L.aisles.length));
  const zoneBase = k => { const as = L.aisles.map((x, i) => i).filter(i => zoneOf(i) === k); return { s: 0, v: (L.aisles[as[0]].vc + L.aisles[as[as.length - 1]].vc) / 2 }; };
  let zonePath = 0, zoneVisits = 0;
  for (const o of orders) { const per = new Map(); for (const p of o) { const k = zoneOf(p.a); if (!per.has(k)) per.set(k, []); per.get(k).push(p); } for (const [k, ps] of per) { zonePath += route(L, ps, m === 'best' ? 'best' : m, zoneBase(k)).len; zoneVisits++; } }
  zonePath /= orders.length; const zonesPerOrder = zoneVisits / orders.length;
  const row = (key, path, extra, baseShare = 1, note = '') => {
    const t = P.tBase * baseShare + nPos * tPos + path / v + extra;
    const posH = nPos / t * 3600, need = P.ordersDay * t / (P.shifts * P.hours * 3600 * P.eff);
    return { key, label: STRAT.org.opts[key].l, path, t, posH, need, note };
  };
  const orgs = [
    row('order', routing[m], 0),
    row('batch', batchPath, nPos * P.sortTime, 1 / b, `${b} Aufträge je Batch, Nachsortierung ${f1(P.sortTime)} s/Pos.`),
    row('cluster', batchPath, nPos * Math.max(1, P.sortTime * 0.6), 1 / b, `${b} Fächer am Wagen`),
    row('twostage', twoPath, nPos * P.sortTime, 1 / bigB, `Sammelentnahme für ${bigB} Aufträge + Put-to-Wall`),
    row('zone_pp', zonePath, zonesPerOrder * P.handover, 1, `${z} Zonen, Ø ${f1(zonesPerOrder)} Zonen je Auftrag`),
    row('zone_par', zonePath, P.consolid, 1, `${z} Zonen, Zusammenführung ${f0(P.consolid)} s`),
    row('wave', routing[m], 0, 1, 'Weg wie auftragsweise; Wirkung auf Termintreue'),
    row('pickpack', routing[m], P.packTime * 0.4, 1, 'Packen beim Pick, eigener Packschritt entfällt'),
  ];
  const dayPos = P.ordersDay * nPos, hoursDay = P.shifts * P.hours * P.eff;
  const g2p = { posH: P.gtpRate, need: dayPos / (P.gtpRate * hoursDay) }, robot = { posH: P.robotRate, need: dayPos / (P.robotRate * hoursDay) };
  // Beispieltour für die Darstellung
  const sample = pk.org === 'batch' || pk.org === 'cluster' ? orders.slice(0, b).flat() : pk.org === 'twostage' ? orders.slice(0, bigB).flat() : orders[0];
  const tour = route(L, sample, m);
  return { L, S, nPos, routing, orgs, g2p, robot, tour, sample, tech, v, dayPos, err: tech.err, P, D, nOrders: orders.length };
}

// ---------------------------------------------------------------- Prüfhinweise
export function pickChecks(objects, pk) {
  if (!pk || !pk.on) return [];
  const msgs = [], has = t => objects.some(o => o.type === t);
  const station = k => objects.some(o => o.type === 'station' && String(o.params.kind).startsWith(k));
  const pr = STRAT.principle.opts[pk.principle], org = STRAT.org.opts[pk.org];
  msgs.push({ level: 'info', text: `Kommissionierkonzept: ${pr ? pr.l : '–'} · ${org ? org.l : '–'} · ${STRAT.routing.opts[pk.routing].l} · ${STRAT.tech.opts[pk.tech].l}` });
  if (pk.principle === 'p2g') {
    const L = pickLayout(objects, pk);
    if (!L) msgs.push({ level: 'warn', text: 'Person-zur-Ware: keine manuellen Kommissionierregale (Fachboden-, Durchlauf-, Paletten-, Kragarmregal) gefunden.' });
    else if (L.aisles.length < 2) msgs.push({ level: 'info', text: 'Kommissionierung: nur ein Gang erkannt – Wegstrategien unterscheiden sich erst ab mehreren Gängen.' });
    if (L && L.mezz.length) msgs.push({ level: 'info', text: `Kommissionierung auf ${L.mezz.length} Bühne(n): Kommissionierwagen bleiben unten – Behälter/Tablett, Warenlift oder Übergabetor vorsehen; C-Artikel bevorzugt auf die oberen Ebenen (Lagerplatzvergabe „ABC nach Wegnähe“ berücksichtigt die Treppe).` });
    if (L && L.cross.length > 2 && !['opt', 'best'].includes(pk.routing)) msgs.push({ level: 'info', text: `Kommissionierung: Mehrblock-Layout mit ${L.cross.length - 2} Quergang/Quergängen – die Wegstrategie „Optimiert“ nutzt die Quergänge und ist hier meist kürzer.` });
  }
  if (pk.principle === 'g2p' || pk.principle === 'robot') {
    if (!AUTO_G2P.some(has)) msgs.push({ level: 'warn', text: 'Ware-zur-Person: kein automatisches Lager (AKL, Shuttle, Würfellager, ACR, Vertikallift, Karussell) im Layout.' });
    if (!station('Ware-zur-Person')) msgs.push({ level: 'warn', text: 'Ware-zur-Person: Kommissionierarbeitsplatz fehlt (Katalog → Arbeitsstationen).' });
    if (pk.principle === 'robot' && !station('Ware-zur-Person') && !station('Palettierroboter')) msgs.push({ level: 'info', text: 'Roboterkommissionierung: Roboterzelle am Arbeitsplatz bzw. Palettierroboter einplanen.' });
  }
  if ((pk.org === 'twostage' || pk.tech === 'putlight') && !station('Taschensorter') && !station('Packtisch')) msgs.push({ level: 'info', text: 'Zweistufige Kommissionierung / Put-to-Wall: Sortierplatz bzw. Packtische mit Auftragsfächern einplanen.' });
  if ((pk.org === 'zone_pp') && !has('conveyor')) msgs.push({ level: 'info', text: 'Pick & Pass: Behälter laufen meist auf Fördertechnik von Zone zu Zone – Förderstrecke einplanen.' });
  if (pk.org === 'zone_par' && !objects.some(o => o.type === 'zone' && o.params.kind === 'Bereitstellung')) msgs.push({ level: 'info', text: 'Parallele Zonen: Fläche zur Zusammenführung (Bereitstellung) vorsehen.' });
  if (pk.tech === 'light') { const L = pickLayout(objects, pk); if (L) msgs.push({ level: 'info', text: `Pick-by-Light: ca. ${f0(L.locs.length)} Fachanzeigen bei einer Anzeige je Platz in Griffhöhe.` }); }
  if (pk.travel === 'picker_v') msgs.push({ level: 'info', text: 'Mann-oben-Kommissionierung: Personenschutz in Schmalgängen nach DGUV Information 208-030 sicherstellen.' });
  if (pk.slotting !== 'random') msgs.push({ level: 'info', text: 'Lagerplatzvergabe: A-Artikel zusätzlich in die ergonomische Griffzone (ca. 0,8–1,5 m Höhe) legen – Lastenhandhabung nach DIN EN 1005-2 / ISO 11228-1.' });
  return msgs;
}

// ---------------------------------------------------------------- 3D-Darstellung: ABC-Zonen, Tour, Basis
const ABC = { A: 0x2e9e5b, B: 0xe3a008, C: 0xd9534f };
export function buildPickOverlay(sim) {
  const g = new THREE.Group(); g.userData.pickOverlay = true;
  if (!sim) return g;
  const { L, S, tour } = sim;
  // ABC-Markierung vor den Regalfronten
  const tile = new THREE.BoxGeometry(1, 1, 1), mats = {};
  for (const c of ['A', 'B', 'C']) {
    const list = L.locs.map((l, i) => [l, i]).filter(([l, i]) => S.cls[i] === c && l.a != null); if (!list.length) continue;
    mats[c] = new THREE.MeshBasicMaterial({ color: ABC[c], transparent: true, opacity: 0.85, depthWrite: false });
    const im = new THREE.InstancedMesh(tile, mats[c], list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion();
    list.forEach(([l], k) => {
      const a = L.aisles[l.a], f = a.faces.find(ff => ff.side === l.side) || a.faces[0], v = f.v + (l.side > 0 ? 0.22 : -0.22);
      const p = L.toWorld(l.s, v), sx = L.along === 'x' ? 0.8 : 0.3, sz = L.along === 'x' ? 0.3 : 0.8;
      m.compose(new THREE.Vector3(p.x, 0.02, p.z), q, new THREE.Vector3(sx, 0.01, sz)); im.setMatrixAt(k, m);
    });
    im.renderOrder = 3; g.add(im);
  }
  // Tour als Band mit Pfeilen
  const pts = tour.pts.map(p => L.toWorld(p.s, p.v)), base = L.base;
  const all = [{ x: base.x, z: base.z }, ...pts, { x: base.x, z: base.z }];
  const lm = new THREE.MeshBasicMaterial({ color: 0x1f6fd1, transparent: true, opacity: 0.9, depthWrite: false });
  for (let i = 0; i < all.length - 1; i++) {
    const a = all[i], b = all[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz); if (len < 0.05) continue;
    const seg = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.22), lm);
    seg.rotation.set(-Math.PI / 2, 0, -Math.atan2(dz, dx)); seg.position.set((a.x + b.x) / 2, 0.07 + i * 0.0003, (a.z + b.z) / 2); seg.renderOrder = 7; g.add(seg);
    for (let t = 1.5; t < len - 0.5; t += 3) {
      const sh = new THREE.Shape([new THREE.Vector2(-0.18, -0.2), new THREE.Vector2(0.22, 0), new THREE.Vector2(-0.18, 0.2)]);
      const ar = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: 0xffffff, depthWrite: false }));
      ar.rotation.set(-Math.PI / 2, 0, -Math.atan2(dz, dx)); ar.position.set(a.x + dx / len * t, 0.075, a.z + dz / len * t); ar.renderOrder = 8; g.add(ar);
    }
  }
  // Pickpunkte
  const pin = new THREE.CylinderGeometry(0.09, 0.09, 1.2, 12), pm = new THREE.MeshStandardMaterial({ color: 0x1f6fd1, emissive: 0x0b3a80, emissiveIntensity: 0.4 });
  for (const l of sim.sample) {
    if (l.mz != null) { // Pick auf einer Bühne: Markierung über der Treppe in Ebenenhöhe
      const M = L.mezz[l.mz], y = l.f * M.h;
      const m = new THREE.Mesh(pin, pm); m.position.set(M.foot.x, y + 0.6, M.foot.z); g.add(m);
      const h = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), pm); h.position.set(M.foot.x, y + 1.25, M.foot.z); g.add(h); continue;
    }
    const a = L.aisles[l.a], f = a.faces.find(ff => ff.side === l.side) || a.faces[0], p = L.toWorld(l.s, f.v + (l.side > 0 ? 0.15 : -0.15));
    const m = new THREE.Mesh(pin, pm); m.position.set(p.x, 0.6, p.z); g.add(m);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), pm); h.position.set(p.x, 1.25, p.z); g.add(h);
  }
  // Quergänge markieren
  for (const c of L.cross.slice(1, -1)) { const a = L.toWorld(c, L.aisles[0].vc), b = L.toWorld(c, L.aisles[L.aisles.length - 1].vc); const t2 = floorText('Quergang', 0x1f6fd1, 0, 0.45, true); t2.position.set((a.x + b.x) / 2, 0.1, (a.z + b.z) / 2); g.add(t2); }
  const t = floorText('Kommissionierbasis', 0x1f6fd1, 0, 0.7, true); t.position.set(base.x, 0.1, base.z); g.add(t);
  const legend = floorText(`Tour: ${STRAT.routing.opts[tour.used] ? STRAT.routing.opts[tour.used].l : ''} · ${f0(tour.len + 2 * L.baseLeg)} m · ${sim.sample.length} Picks`, 0x1f6fd1, 0, 0.6, true);
  const p0 = all[Math.floor(all.length / 2)]; legend.position.set(p0.x, 2.2, p0.z); g.add(legend);
  g.traverse(c => { c.castShadow = false; c.receiveShadow = false; });
  g.userData.path = all; g.userData.stops = sim.sample.map(l => l.mz != null ? { x: L.mezz[l.mz].foot.x, z: L.mezz[l.mz].foot.z } : L.toWorld(l.s, L.aisles[l.a].vc));
  return g;
}

// ---------------------------------------------------------------- HTML: Dialog-Inhalt und Bericht
const opt = (grp, sel) => Object.entries(STRAT[grp].opts).map(([k, o]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(o.l)}</option>`).join('');
export function pickDialogHTML(pk, objects) {
  const zones = objects.filter(o => o.type === 'zone');
  const card = (grp, k) => { const o = STRAT[grp].opts[k]; return o ? `<div class="pkInfo"><b>${esc(o.l)}</b><p>${esc(o.d)}</p>${o.pro ? `<p><span class="ok">+</span> ${esc(o.pro)}</p><p><span class="no">–</span> ${esc(o.con)}</p><p class="muted">Geeignet für: ${esc(o.fit)}</p>` : ''}</div>` : ''; };
  return `<h2>Kommissionierung</h2>
  <p class="muted">Strategien auswählen und auf dem aktuellen Regallayout vergleichen. Zeiten und Leistungen sind Richtwerte und unten anpassbar.</p>
  <div class="pkGrid">
    <div class="pkCol">
      <div class="f"><label>Prinzip</label><select data-k="principle">${opt('principle', pk.principle)}</select></div>
      <div class="f"><label>Kommissioniereinheit</label><div class="pkChips">${Object.entries(STRAT.unit.opts).map(([k, o]) => `<label class="chip ${pk.units.includes(k) ? 'on' : ''}" title="${esc(o.d)}"><input type="checkbox" data-u="${k}" ${pk.units.includes(k) ? 'checked' : ''}><b>${esc(o.l)}</b></label>`).join('')}</div></div>
      <div class="f"><label>Organisationsform</label><select data-k="org">${opt('org', pk.org)}</select></div>
      <div class="f"><label>Wegstrategie</label><select data-k="routing">${opt('routing', pk.routing)}</select></div>
      <div class="f"><label>Lagerplatzvergabe</label><select data-k="slotting">${opt('slotting', pk.slotting)}</select></div>
      <div class="f"><label>Technik</label><select data-k="tech">${opt('tech', pk.tech)}</select></div>
      <div class="f"><label>Fortbewegung</label><select data-k="travel">${opt('travel', pk.travel)}</select></div>
      <div class="f"><label>Kommissionierbasis</label><select data-k="base"><option value="">automatisch (Fläche Kommissionierung / Verpackung / WA)</option>${zones.map(z => `<option value="${z.id}" ${pk.base === z.id ? 'selected' : ''}>${esc(z.name)}</option>`).join('')}</select></div>
    </div>
    <div class="pkCol" id="pkInfo">${card('principle', pk.principle)}${card('org', pk.org)}${card('routing', pk.routing)}${card('slotting', pk.slotting)}${card('tech', pk.tech)}</div>
  </div>
  <div id="pkDataBox">${pickDataHTML(pk)}</div>
  <details class="pkParams"><summary>Mengengerüst und Zeitwerte${pk.data && pk.useData !== false ? ' (Aufträge/Tag und Positionen je Auftrag kommen aus den importierten Daten)' : ''}</summary><div class="pkPGrid">${Object.entries(PARAM_LABELS).map(([k, [l, mi, ma, st]]) => `<div class="f"><label>${l}</label><input type="number" data-p="${k}" min="${mi}" max="${ma}" step="${st}" value="${pk.P[k]}"></div>`).join('')}</div></details>
  <div id="pkResult"></div>
  <div class="dlgBtns"><label class="chk1" style="margin-right:auto"><input type="checkbox" id="pkShow" ${pk.show ? 'checked' : ''}> ABC-Zonen und Tour im Modell zeigen</label><button type="button" id="pkPlay">Tour abspielen</button><button type="button" id="pkOff">Kommissionierung entfernen</button><button value="x">Schließen</button></div>`;
}
export function pickResultHTML(sim, pk) {
  if (!sim) return `<div class="hint2">Für die Wegberechnung werden manuelle Kommissionierregale benötigt (Fachboden-, Durchlauf-, Paletten- oder Kragarmregal mit Gängen dazwischen). ${pk.principle !== 'p2g' ? 'Bei Ware-zur-Person/Roboter siehe Leistungswerte unten.' : ''}</div>${g2pHTML(null, pk)}`;
  const bestR = Math.min(...Object.values(sim.routing));
  const rt = Object.entries(sim.routing).map(([k, l]) => `<tr class="${k === pk.routing ? 'sel' : ''}"><td>${esc(STRAT.routing.opts[k].l)}</td><td class="num">${f0(l)} m</td><td class="num">${l <= bestR + 0.5 ? '<b>kürzeste</b>' : '+' + f0((l / bestR - 1) * 100) + ' %'}</td><td class="num">${f1(l / sim.v / 60)} min</td></tr>`).join('');
  const bestO = Math.max(...sim.orgs.map(o => o.posH));
  const ot = sim.orgs.map(o => `<tr class="${o.key === pk.org ? 'sel' : ''}"><td>${esc(o.label)}<br><small class="muted">${esc(o.note)}</small></td><td class="num">${f0(o.path)} m</td><td class="num">${f1(o.t / 60)} min</td><td class="num">${o.posH >= bestO - 0.5 ? '<b>' + f0(o.posH) + '</b>' : f0(o.posH)}</td><td class="num">${f1(o.need)}</td></tr>`).join('');
  const dz = sim.D ? `<div class="hint2 ${sim.S.missing ? 'warn' : ''}">Datengrundlage: <b>${esc(sim.D.source)}</b> – ${f0(sim.D.items.length)} Artikel, ${f0(sim.nOrders)} reale Aufträge in der Wegberechnung${sim.D.stats.ordersDay ? `, ${f0(sim.D.stats.ordersDay)} Aufträge/Tag aus den Daten` : ''}.${sim.S.missing ? ` <b>${f0(sim.S.missing)} Artikel haben keinen Platz</b> (${f0(sim.S.lostShare * 100)} % der Zugriffe, im Weg nicht enthalten) – ca. ${f0(sim.S.extraRacks)} weitere Regale dieser Art einplanen oder C-Artikel in ein Reservelager.` : ` Alle Artikel haben einen Platz (${f0(sim.S.slots - sim.S.placed)} Fächer frei).`}</div>` : '';
  const mz = sim.L.mezz.length ? ` · ${sim.L.mezz.length} Bühne(n) mit ${f0(sim.L.locs.filter(l => l.mz != null).length)} Plätzen auf ${[...new Set(sim.L.mezz.flatMap(m => m.floors))].length} Ebene(n)` : '';
  const blocks = sim.L.cross.length - 1;
  return dz + `<div class="hint2">Layout: ${sim.L.racks} Regale · ${sim.L.aisles.length} Kommissioniergänge · ${blocks > 1 ? `${blocks} Blöcke (${blocks - 1} Quergang/Quergänge) · ` : ''} ${f0(sim.L.locs.length)} Plätze (${f0(sim.L.locs.reduce((s, l) => s + (l.cap || 1), 0))} Fächer)${mz} · Ø ${f1(sim.nPos)} Positionen je Auftrag · ${f0(sim.dayPos)} Positionen/Tag · Fehlerquote ${STRAT.tech.opts[pk.tech].l}: ca. ${String(sim.err).replace('.', ',')} %</div>
  <div class="pkTables"><div><h3>Wegstrategien (auftragsweise, Weg je Auftrag)</h3><table class="pkT"><tr><th>Strategie</th><th>Weg</th><th>Vergleich</th><th>Wegzeit</th></tr>${rt}</table></div>
  <div><h3>Organisationsformen (mit gewählter Wegstrategie)</h3><table class="pkT"><tr><th>Organisationsform</th><th>Weg/Auftrag</th><th>Zeit/Auftrag</th><th>Pos./h je MA</th><th>MA je Schicht</th></tr>${ot}</table></div></div>
  ${g2pHTML(sim, pk)}<p class="muted small">Berechnung ${blocks > 1 ? `als Mehrblock-Layout mit ${blocks - 1} Quergang/Quergängen (genutzt von „Optimiert“ und „Bestwert“; S-Shape, Return, Midpoint, Largest Gap in der klassischen Form über die ganze Ganglänge)` : 'als Ein-Block-Layout mit Quergängen vorn und hinten'}${sim.L.mezz.length ? `; Bühnen über die Treppe mit ${f1(sim.L.stairEq)} m Wegäquivalent je m Höhe und ${f0(sim.L.mezzT)} s je Besuch` : ''}, ${sim.D ? `${f0(sim.nOrders)} reale Aufträge, Artikel nach Zugriffshäufigkeit platziert` : `${sim.nOrders} Stichprobenaufträge, ABC-Annahme ${pk.P.aPlaces}/${pk.P.aShare} · ${pk.P.bPlaces}/${pk.P.bShare}`}. Zeitmodell: Basiszeit + Positionen × Greif-/Totzeit (${STRAT.tech.opts[pk.tech].t} s) + Weg / Geschwindigkeit (${f1(sim.v)} m/s) + Sortier-/Übergabezeiten.</p>`;
}
function g2pHTML(sim, pk) {
  const P = sim ? sim.P : pk.P, nPos = sim ? sim.nPos : P.posOrder, day = P.ordersDay * nPos, h = P.shifts * P.hours * P.eff;
  return `<table class="pkT" style="margin-top:6px"><tr><th>Ware-zur-Person / Roboter</th><th>Pos./h je Platz</th><th>Plätze bzw. Zellen</th></tr>
    <tr class="${pk.principle === 'g2p' ? 'sel' : ''}"><td>Ware-zur-Person-Arbeitsplatz (AKL, Shuttle, Würfel, ACR)</td><td class="num">${f0(P.gtpRate)}</td><td class="num">${f1(day / (P.gtpRate * h))}</td></tr>
    <tr class="${pk.principle === 'robot' ? 'sel' : ''}"><td>Roboter-Kommissionierzelle</td><td class="num">${f0(P.robotRate)}</td><td class="num">${f1(day / (P.robotRate * h))}</td></tr></table>`;
}
export function pickReportHTML(sim, pk) {
  if (!pk || !pk.on) return '';
  const row = (grp, k) => `<tr><td>${STRAT[grp].label}</td><td><b>${esc(STRAT[grp].opts[k] ? STRAT[grp].opts[k].l : '–')}</b><br><small>${esc(STRAT[grp].opts[k] ? STRAT[grp].opts[k].d : '')}</small></td></tr>`;
  return `<section class="page"><h2>Kommissionierkonzept</h2><table>${row('principle', pk.principle)}<tr><td>Kommissioniereinheit</td><td>${pk.units.map(k => STRAT.unit.opts[k].l).join(', ') || '–'}</td></tr>${row('org', pk.org)}${row('routing', pk.routing)}${row('slotting', pk.slotting)}${row('tech', pk.tech)}${row('travel', pk.travel)}
  <tr><td>Mengengerüst</td><td>${f0((sim ? sim.P : pk.P).ordersDay)} Aufträge/Tag · ${f1(sim ? sim.nPos : pk.P.posOrder)} Positionen je Auftrag · ${pk.P.shifts} Schicht(en) à ${f1(pk.P.hours)} h · Leistungsgrad ${f0(pk.P.eff * 100)} %${sim && sim.D ? ` · aus importierten Daten (${esc(sim.D.source)})` : ''}</td></tr></table>
  ${pk.data ? `<h3 style="margin-top:12px">Artikel- und Auftragsdaten</h3>${pickDataHTML(pk).replace(/<div class="pkDataBtns">[\s\S]*?<\/div>/g, '').replace(/<label class="chk1">[\s\S]*?<\/label>/g, '')}` : ''}
  <div style="margin-top:12px">${pickResultHTML(sim, pk).replace(/<details[\s\S]*?<\/details>/g, '')}</div></section>`;
}

// ---------------------------------------------------------------- Import echter Artikel- und Auftragsdaten (CSV)
// Unterstützt: Auftragspositionen (Auftrag, Artikel, Menge, Datum) und/oder Artikelstamm (Artikel, Bezeichnung, Zugriffe).
// Trennzeichen ; , Tab | werden erkannt, Dezimalkomma, Anführungszeichen, UTF-8 oder Windows-1252 (Excel).
export function decodeText(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); }
}
export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0] || '';
  const delim = [';', '\t', ',', '|'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
    else f += c;
  }
  row.push(f); if (row.some(x => x.trim() !== '')) rows.push(row);
  return { delim, rows };
}
const SYN = {
  order: ['auftrag', 'auftragsnr', 'auftragsnummer', 'order', 'orderid', 'ordernr', 'ordernumber', 'lieferschein', 'lieferscheinnr', 'beleg', 'belegnr', 'kommission', 'kommissionsnr', 'vorgang'],
  item: ['artikel', 'artikelnr', 'artikelnummer', 'artnr', 'material', 'materialnr', 'matnr', 'sku', 'item', 'itemid', 'itemno', 'article', 'teilenr', 'teilenummer', 'ean', 'produkt', 'produktnr'],
  qty: ['menge', 'anzahl', 'qty', 'quantity', 'stück', 'stueck', 'stk', 'pcs', 'pickmenge', 'auftragsmenge'],
  date: ['datum', 'date', 'lieferdatum', 'auftragsdatum', 'versanddatum', 'tag', 'day', 'buchungsdatum'],
  name: ['bezeichnung', 'name', 'beschreibung', 'description', 'text', 'artikelbezeichnung', 'kurztext'],
  charge: ['charge', 'chargennr', 'chargennummer', 'charg', 'losnr', 'losnummer', 'batch', 'batchnr', 'lot', 'lotnr', 'lotnumber', 'partie'],
  mhd: ['mhd', 'mindesthaltbarkeit', 'mindesthaltbarkeitsdatum', 'verfallsdatum', 'verfall', 'haltbarkeit', 'haltbarbis', 'bbd', 'bestbefore', 'expiry', 'expirydate', 'ablaufdatum', 'verwendbarbis'],
  hits: ['zugriffe', 'picks', 'pickanzahl', 'positionen', 'anzahlzugriffe', 'zugriffejahr', 'zugriffeprojahr', 'lines', 'orderlines', 'positionenjahr'],
};
const norm = h => String(h).toLowerCase().replace(/[\s._\-/()#:]/g, '').replace('nummer', 'nr').trim();
export function detectColumns(header) {
  const H = header.map(norm), col = {};
  for (const [k, list] of Object.entries(SYN)) {
    let i = H.findIndex(h => list.map(norm).includes(h));
    if (i < 0) i = H.findIndex(h => list.some(w => norm(w).length > 3 && h.startsWith(norm(w))));
    if (i >= 0 && !Object.values(col).includes(i)) col[k] = i;
  }
  return col;
}
const num = v => { const s = String(v ?? '').trim().replace(/\s/g, ''); if (!s) return NaN; return parseFloat(/,\d{1,3}$/.test(s) && !/\.\d{3},/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')); };
const dkey = v => { const s = String(v ?? '').trim(); let m;
  if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/.exec(s))) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) return `${m[1]}-${m[2]}-${m[3]}`;
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  return s.slice(0, 10) || null; };

// files: [{ name, text }]  →  Datenobjekt fürs Projekt (kompakt) oder { error }
export function importPickData(files) {
  const items = new Map(), orders = new Map(), names = new Map(), dates = new Set(), daily = new Map();
  let lines = 0, kinds = [], skipped = 0;
  for (const f of files) {
    const { rows } = parseCSV(f.text);
    if (rows.length < 2) return { error: `${f.name}: keine Datenzeilen gefunden.` };
    const col = detectColumns(rows[0]);
    if (col.item === undefined) return { error: `${f.name}: keine Artikelspalte erkannt. Erwartet z. B. „Artikelnummer“, „Artikel“, „Material“ oder „SKU“. Gefundene Spalten: ${rows[0].join(', ')}` };
    if (col.order !== undefined) {
      kinds.push('Auftragspositionen');
      for (const r of rows.slice(1)) {
        const it = String(r[col.item] ?? '').trim(), od = String(r[col.order] ?? '').trim(); if (!it || !od) { skipped++; continue; }
        lines++;
        const e = items.get(it) || { h: 0, q: 0 }; e.h++; e.q += col.qty !== undefined ? (num(r[col.qty]) || 0) : 1; items.set(it, e);
        if (col.charge !== undefined && String(r[col.charge] ?? '').trim()) (e.ch || (e.ch = new Set())).add(String(r[col.charge]).trim());
        if (col.mhd !== undefined && String(r[col.mhd] ?? '').trim()) e.mhd = 1;
        const dk = col.date !== undefined ? dkey(r[col.date]) : null, okey = dk ? od + '|' + dk : od;
        if (!orders.has(okey)) orders.set(okey, { items: [], d: dk });
        orders.get(okey).items.push(it);
        if (dk) { dates.add(dk); const m = daily.get(it) || new Map(); m.set(dk, (m.get(dk) || 0) + 1); daily.set(it, m); }
        if (col.name !== undefined && r[col.name]) names.set(it, String(r[col.name]).trim());
      }
    } else {
      kinds.push('Artikelstamm');
      for (const r of rows.slice(1)) {
        const it = String(r[col.item] ?? '').trim(); if (!it) { skipped++; continue; }
        if (col.name !== undefined && r[col.name]) names.set(it, String(r[col.name]).trim());
        const h = col.hits !== undefined ? num(r[col.hits]) : col.qty !== undefined ? num(r[col.qty]) : NaN;
        if (!isNaN(h) && !orders.size) { const e = items.get(it) || { h: 0, q: 0 }; e.h += h; e.q += h; items.set(it, e); lines += h; }
        else if (!items.has(it) && !orders.size) items.set(it, { h: 0, q: 0 });
        const e2 = items.get(it);
        if (e2 && col.charge !== undefined && String(r[col.charge] ?? '').trim()) { const v = String(r[col.charge]).trim(), nv = num(v); if (!isNaN(nv) && /^\d+$/.test(v) && nv < 1000 && /anzahl|anz/i.test(rows[0][col.charge])) e2.chn = Math.max(e2.chn || 0, nv); else (e2.ch || (e2.ch = new Set())).add(v); }
        if (e2 && col.mhd !== undefined && String(r[col.mhd] ?? '').trim()) e2.mhd = 1;
      }
    }
  }
  if (!items.size) return { error: 'Keine verwertbaren Artikel gefunden.' };
  // ABC nach Zugriffen (80 / 15 / 5 %)
  const list = [...items.entries()].map(([id, e]) => ({ id, n: (names.get(id) || '').slice(0, 40), h: e.h, q: Math.round(e.q * 100) / 100, ...(e.ch || e.chn ? { ch: e.chn || e.ch.size } : {}), ...(e.mhd ? { m: 1 } : {}) })).sort((a, b) => b.h - a.h);
  const withCh = list.filter(it => it.ch), charge = withCh.length ? { avg: withCh.reduce((s, it) => s + it.ch, 0) / withCh.length, max: Math.max(...withCh.map(it => it.ch)), multi: withCh.filter(it => it.ch > 1).length } : null;
  const nM = list.filter(it => it.m).length, mhd = nM ? { items: nM, share: nM / list.length } : null;
  const tot = list.reduce((s, it) => s + it.h, 0) || 1; let acc = 0;
  for (const it of list) { acc += it.h; const sh = (acc - it.h) / tot; it.c = sh < 0.8 ? 'A' : sh < 0.95 ? 'B' : 'C'; }
  const abc = {}; for (const c of ['A', 'B', 'C']) { const g = list.filter(it => it.c === c); abc[c] = { items: g.length, share: g.reduce((s, it) => s + it.h, 0) / tot }; }
  // XYZ nach Schwankung der täglichen Zugriffe (Variationskoeffizient)
  let xyz = null;
  if (dates.size >= 5) {
    xyz = { X: 0, Y: 0, Z: 0 }; const D = [...dates];
    for (const it of list) { const m = daily.get(it.id); if (!m) continue; const v = D.map(d => m.get(d) || 0), mu = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length), cv = mu ? sd / mu : 9; it.x = cv < 0.5 ? 'X' : cv < 1 ? 'Y' : 'Z'; xyz[it.x]++; }
  }
  // Lorenzkurve (Anteil Artikel → Anteil Zugriffe)
  const lorenz = []; acc = 0; const stepL = Math.max(1, Math.floor(list.length / 60));
  list.forEach((it, i) => { acc += it.h; if (i % stepL === 0 || i === list.length - 1) lorenz.push([(i + 1) / list.length, acc / tot]); });
  // Aufträge kompakt (Artikelindex), Stichprobe bis 3000 Aufträge
  const idx = new Map(list.map((it, i) => [it.id, i]));
  const allO = [...orders.values()], st = Math.max(1, allO.length / 3000), O = [];
  for (let k = 0; k < allO.length && O.length < 3000; k += st) O.push([...new Set(allO[Math.floor(k)].items)].map(id => idx.get(id)));
  const hist = new Array(11).fill(0); for (const o of allO) hist[Math.min(10, new Set(o.items).size) - 1 + (o.items.length ? 0 : 1)]++;
  const posOrder = allO.length ? allO.reduce((s, o) => s + new Set(o.items).size, 0) / allO.length : 0;
  const stats = { lines: orders.size ? lines : tot, orders: allO.length, items: list.length, days: dates.size, ordersDay: dates.size ? allO.length / dates.size : 0, posOrder: posOrder || 4, hist, abc, xyz, lorenz, skipped, kinds: [...new Set(kinds)], charge, mhd };
  return { source: files.map(f => f.name).join(' + '), imported: new Date().toISOString(), items: list.slice(0, 30000), orders: O, stats };
}
export const CSV_TEMPLATE = '﻿Auftragsnummer;Artikelnummer;Bezeichnung;Menge;Datum\nA-10001;4711;Schraube M8x40;20;06.10.2026\nA-10001;4712;Mutter M8;20;06.10.2026\nA-10002;5001;Kabelbinder 300 mm;2;06.10.2026\nA-10003;4711;Schraube M8x40;50;07.10.2026\n';

function lorenzSVG(L, abc) {
  const W = 260, H = 150, x = v => 30 + v * (W - 40), y = v => H - 22 - v * (H - 34);
  const pts = [[0, 0], ...L].map(([a, b]) => `${x(a).toFixed(1)},${y(b).toFixed(1)}`).join(' ');
  const ax = abc.A.items / Math.max(1, abc.A.items + abc.B.items + abc.C.items), bx = (abc.A.items + abc.B.items) / Math.max(1, abc.A.items + abc.B.items + abc.C.items);
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="lorenz"><rect x="${x(0)}" y="${y(1)}" width="${x(ax) - x(0)}" height="${y(0) - y(1)}" fill="#2e9e5b22"/><rect x="${x(ax)}" y="${y(1)}" width="${x(bx) - x(ax)}" height="${y(0) - y(1)}" fill="#e3a00822"/><rect x="${x(bx)}" y="${y(1)}" width="${x(1) - x(bx)}" height="${y(0) - y(1)}" fill="#d9534f22"/>
    <line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}" stroke="#888" stroke-dasharray="3 3"/><polyline points="${pts}" fill="none" stroke="#f08a24" stroke-width="2.2"/>
    <line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(0)}" stroke="#888"/><line x1="${x(0)}" y1="${y(0)}" x2="${x(0)}" y2="${y(1)}" stroke="#888"/>
    <text x="${x(0.5)}" y="${H - 4}" text-anchor="middle" font-size="10" fill="currentColor">Anteil Artikel</text><text x="10" y="${y(0.5)}" font-size="10" fill="currentColor" transform="rotate(-90 10 ${y(0.5)})" text-anchor="middle">Anteil Zugriffe</text>
    <text x="${(x(0) + x(ax)) / 2}" y="${y(1) + 12}" text-anchor="middle" font-size="10" fill="#2e9e5b">A</text><text x="${(x(ax) + x(bx)) / 2}" y="${y(1) + 12}" text-anchor="middle" font-size="10" fill="#c88a00">B</text><text x="${(x(bx) + x(1)) / 2}" y="${y(1) + 12}" text-anchor="middle" font-size="10" fill="#d9534f">C</text></svg>`;
}
export function pickDataHTML(pk) {
  const D = pk.data;
  if (!D) return `<div class="pkData"><div><b>Datengrundlage:</b> ABC-Annahme aus den Parametern. Für eine Rechnung auf dem echten Sortiment Auftragspositionen (Auftrag, Artikel, Menge, Datum) oder einen Artikelstamm mit Zugriffen als CSV importieren.</div>
    <div class="pkDataBtns"><button type="button" id="pkImp" class="accent">CSV importieren …</button><button type="button" id="pkTpl">Vorlage speichern</button></div></div>`;
  const s = D.stats, A = s.abc, pct = v => f0(v * 100) + ' %';
  const hist = s.hist.map((n, i) => `<div title="${i === 10 ? '11+' : i + 1} Positionen: ${f0(n)} Aufträge"><i style="height:${Math.round(n / Math.max(1, ...s.hist) * 46)}px"></i><small>${i === 10 ? '11+' : i + 1}</small></div>`).join('');
  return `<div class="pkData"><div class="pkDataHead"><b>Datengrundlage: ${esc(D.source)}</b> <small class="muted">(${s.kinds.join(', ')}, importiert ${new Date(D.imported).toLocaleDateString('de-DE')})</small>
      <label class="chk1"><input type="checkbox" id="pkUse" ${pk.useData !== false ? 'checked' : ''}> für die Berechnung verwenden</label></div>
    <div class="pkDataGrid">
      <div><table class="pkT"><tr><th></th><th>Artikel</th><th>Zugriffe</th></tr>
        ${['A', 'B', 'C'].map(c => `<tr><td><b class="abc${c}">${c}</b></td><td class="num">${f0(A[c].items)} (${pct(A[c].items / Math.max(1, s.items))})</td><td class="num">${pct(A[c].share)}</td></tr>`).join('')}</table>
        <p class="small">${f0(s.items)} Artikel · ${f0(s.lines)} ${s.orders ? 'Positionen' : 'Zugriffe'}${s.orders ? ` · ${f0(s.orders)} Aufträge · Ø ${f1(s.posOrder)} Pos./Auftrag` : ''}${s.days ? ` · ${f0(s.days)} Tage · Ø ${f0(s.ordersDay)} Aufträge/Tag` : ''}${s.skipped ? ` · ${f0(s.skipped)} Zeilen ohne Artikel/Auftrag übersprungen` : ''}${s.charge ? ` · Ø ${f1(s.charge.avg)} Chargen je Artikel` : ''}${s.mhd ? ` · ${f0(s.mhd.share * 100)} % mit MHD` : ''}</p>
        ${s.xyz ? `<p class="small">XYZ (Schwankung der täglichen Zugriffe): X ${f0(s.xyz.X)} · Y ${f0(s.xyz.Y)} · Z ${f0(s.xyz.Z)} Artikel</p>` : ''}</div>
      <div>${lorenzSVG(s.lorenz, A)}</div>
      ${s.orders ? `<div><div class="small muted">Positionen je Auftrag</div><div class="pkHist">${hist}</div></div>` : ''}
    </div>
    <div class="pkDataBtns"><button type="button" id="pkImp">Andere Daten importieren …</button><button type="button" id="pkTpl">Vorlage speichern</button><button type="button" id="pkDel">Daten entfernen</button></div></div>`;
}
