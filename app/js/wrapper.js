// Palettenwickler (Stretchfolien-Wickelmaschinen): Bauarten, 3D-Modell, Leistung und Bedarf, Sicherheitsprüfung, Kosten.
// Lokal: X = Breite, +Z = Bedienseite (Anfahrseite für Stapler/Hubwagen bzw. Einlauf der Fördertechnik bei −Z/+Z).
// © 2026 Maximilian Baumbach
import * as THREE from 'three';
import { CATALOG, Batch, materials, mat, pallet, floorText } from './models.js';
import { rect } from './checks.js';

const sel = (k, l, opts) => [k, l, 'sel', opts];
const num = (k, l, a, b, s) => [k, l, 'num', a, b, s];
const int = (k, l, a, b) => [k, l, 'int', a, b];
const bool = (k, l) => [k, l, 'bool'];
const grp = l => ['#', l];
const f0 = v => Math.round(v).toLocaleString('de-DE');
const f1 = v => (Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Typische Werte je Bauart (Marktübersicht 2026, Richtwerte)
export const WRAP_KINDS = {
  'Drehteller': { perH: 30, kw: 1.5, price: 13000, auto: false, d: 'Palette steht auf einem Drehteller, Folienwagen fährt am Mast auf und ab. Beladen mit Stapler; Standard für bis zu ca. 100 Paletten am Tag.' },
  'Drehteller mit Auffahrrampe': { perH: 25, kw: 1.5, price: 16500, auto: false, d: 'Flacher Drehteller mit Rampe – Beladen mit dem Handhubwagen, ohne Stapler.' },
  'Dreharm (Rotationsarm)': { perH: 40, kw: 2.5, price: 34000, auto: false, d: 'Palette steht still, der Arm dreht um die Ladung – für schwere, hohe oder instabile Ladungen.' },
  'Ringwickler vollautomatisch': { perH: 90, kw: 7.0, price: 125000, auto: true, d: 'Wickelring umfährt die Palette, Ein- und Auslauf über Rollenbahn – für hohe Durchsätze in automatisierten Linien.' },
  'Wickelroboter mobil': { perH: 15, kw: 0.8, price: 22000, auto: false, mobile: true, d: 'Akkubetriebener Roboter fährt um die abgestellte Palette – flexibel, ohne feste Stellfläche, auch für Übermaße.' },
};
const STRETCH = { 'Bremsrolle (ca. 50 %)': 0.26, 'Motorvorstreckung 250 %': 0.16, 'Motorvorstreckung 400 %': 0.12 }; // kg Folie je Palette
export const WRAP_OPTS = { topSheet: [15000, 'Deckblattauflage'], scale: [6500, 'Waage'], labeler: [18000, 'Etikettierer'], fence: [5500, 'Schutzzaun'], conveyor: [19000, 'Rollenbahn Ein-/Auslauf'] };

CATALOG.wrapper = {
  label: 'Palettenwickler', group: 'station', icon: '◎',
  defaults: { kind: 'Drehteller', tableDia: 1.65, maxHeight: 2.4, prestretch: 'Motorvorstreckung 250 %', topSheet: false, scale: false, labeler: false, conveyor: false, fence: false, perH: 0, loadsDay: 0 },
  schema: [grp('Bauart'), sel('kind', 'Bauart', Object.keys(WRAP_KINDS)), num('tableDia', 'Drehteller-Ø bzw. Ringgröße [m]', 1.5, 2.4, 0.05), num('maxHeight', 'max. Ladehöhe [m]', 1.5, 3.2, 0.05),
    sel('prestretch', 'Folienvorstreckung', Object.keys(STRETCH)),
    grp('Ausstattung'), bool('conveyor', 'Rollenbahn Ein-/Auslauf'), bool('topSheet', 'Deckblattauflage'), bool('scale', 'Waage'), bool('labeler', 'Etikettierer'), bool('fence', 'Schutzzaun'),
    grp('Leistung'), int('perH', 'Leistung [Paletten/h] (0 = typisch)', 0, 200), int('loadsDay', 'Paletten je Tag (0 = aus Warenausgang)', 0, 20000)],
  build(p) {
    const g = new THREE.Group(), m = materials(), b = new Batch(), K = p.kind;
    const acc = mat('wrapAcc', { color: 0xf08a24, roughness: 0.5 }), film = mat('stretch', { color: 0xdfe8ef, roughness: 0.15, metalness: 0.0, transparent: true, opacity: 0.6 });
    const steel = m.grey, dark = m.dark, R = p.tableDia / 2, H = p.maxHeight, ring = K.startsWith('Ring'), arm = K.startsWith('Dreharm'), robot = K.startsWith('Wickelroboter');
    const conv = p.conveyor || ring;
    let W = 2 * R + 1.0, D = 2 * R + 0.4, y0 = 0.08;
    const load = (x, z, y) => { pallet(b, m, x, y, z, 0.8, 1.2); b.box(film, 0.84, Math.min(H, 1.5) - 0.15, 1.24, x, y + 0.144 + (Math.min(H, 1.5) - 0.15) / 2, z); };
    if (K === 'Drehteller' || K === 'Drehteller mit Auffahrrampe') {
      const low = K !== 'Drehteller'; y0 = low ? 0.05 : 0.08;
      b.cyl(steel, R, y0, 0, y0 / 2, 0); b.cyl(dark, R * 0.35, 0.01, 0, y0 + 0.005, 0);
      b.box(dark, 0.25, H + 0.4, 0.25, R + 0.35, (H + 0.4) / 2, 0); b.box(acc, 0.4, 0.45, 0.45, R + 0.15, 1.1, 0); b.cyl(m.cargo, 0.06, 0.5, R + 0.0, 1.1, 0.15, 0, 0, 0, 0xffffff);
      b.box(steel, 0.5, 1.2, 0.35, R + 0.4, 0.6, -R + 0.1); // Schaltschrank
      if (low) { b.box(steel, 2 * R * 0.7, 0.05, 1.0, 0, 0.025, R + 0.5, Math.atan(0.05), 0, 0); D += 1.0; } // Auffahrrampe
      load(0, 0, y0);
    } else if (arm) {
      W = 2 * R + 1.4; D = 2 * R + 1.4;
      for (const sx of [-1, 1]) b.box(steel, 0.18, H + 0.9, 0.18, sx * (R + 0.55), (H + 0.9) / 2, -R - 0.4);
      b.box(steel, 2 * R + 1.3, 0.2, 0.2, 0, H + 0.9, -R - 0.4); b.box(steel, 0.2, 0.2, R + 0.4, 0, H + 0.9, -R / 2 - 0.2); // Portal + Ausleger
      b.cyl(dark, 0.18, 0.3, 0, H + 0.75, 0); b.box(acc, R + 0.1, 0.12, 0.12, R / 2, H + 0.65, 0); b.box(dark, 0.12, H + 0.5, 0.12, R + 0.1, (H + 0.5) / 2 + 0.25, 0);
      b.box(acc, 0.35, 0.4, 0.35, R - 0.05, 1.2, 0); b.cyl(m.cargo, 0.06, 0.5, R - 0.2, 1.2, 0, 0, 0, 0, 0xffffff);
      load(0, 0, conv ? 0.45 : 0);
    } else if (ring) {
      W = 2 * R + 1.4; D = 2 * R + 0.6;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(steel, 0.2, H + 0.8, 0.2, sx * (R + 0.5), (H + 0.8) / 2, sz * (R * 0.6));
      for (const sx of [-1, 1]) b.box(steel, 0.2, 0.25, 1.4 * R, sx * (R + 0.5), H + 0.8, 0);
      const t = new THREE.Mesh(new THREE.TorusGeometry(R + 0.15, 0.07, 10, 48), acc); t.rotation.x = Math.PI / 2; t.position.set(0, 1.3, 0); t.castShadow = true; g.add(t);
      b.box(dark, 1.0, 0.08, 1.3, 0, H + 0.3, 0); // Niederhalter
      load(0, 0, 0.45);
    } else if (robot) {
      W = 3.2; D = 3.2;
      b.box(acc, 0.6, 0.35, 0.5, 1.15, 0.2, 0); b.box(dark, 0.12, H + 0.2, 0.12, 1.25, (H + 0.2) / 2 + 0.3, 0); b.box(acc, 0.3, 0.35, 0.3, 1.05, 1.1, 0); b.box(m.yellow, 0.4, 0.05, 0.05, 0.75, 0.3, 0); // Führungsrad am Tastarm
      load(0, 0, 0);
      const ringM = new THREE.Mesh(new THREE.RingGeometry(1.45, 1.52, 48), new THREE.MeshBasicMaterial({ color: 0xf3c010, transparent: true, opacity: 0.8 })); ringM.rotation.x = -Math.PI / 2; ringM.position.y = 0.012; g.add(ringM);
    }
    if (conv && !robot) { // Rollenbahn Ein- und Auslauf in Z
      for (const sz of [-1, 1]) { const zc = sz * (R + 0.2 + 1.0); for (const sx of [-0.5, 0.5]) b.box(steel, 0.08, 0.12, 2.0, sx * 1.0, 0.39, zc); for (let k = 0; k < 12; k++) b.cyl(m.chrome, 0.03, 1.0, 0, 0.42, zc - 0.95 + k * 0.17, 0, 0, Math.PI / 2); for (const sx of [-0.5, 0.5]) for (const zz of [-0.9, 0.9]) b.box(dark, 0.06, 0.36, 0.06, sx * 1.0, 0.18, zc + zz); }
      D += 4.4;
    }
    if (p.topSheet && !robot) { b.box(steel, 0.15, H + 1.0, 0.15, -R - 0.4, (H + 1.0) / 2, 0); b.box(steel, R + 0.5, 0.15, 0.15, -R / 2 - 0.15, H + 1.0, 0); b.box(m.cargo, 0.9, 0.25, 0.9, -R - 0.1, H + 0.75, 0, 0, 0, 0, 0xe5e7eb); }
    if (p.scale && !robot) b.box(dark, 1.5, 0.04, 1.5, 0, 0.02, conv ? R + 1.2 : 0);
    if (p.labeler && !robot) { b.box(steel, 0.6, 1.5, 0.6, -R - 0.55, 0.75, R * 0.4); b.box(acc, 0.35, 0.35, 0.35, -R - 0.35, 1.2, R * 0.4); }
    if (p.fence || ring) { // Schutzzaun mit Öffnungen an Ein-/Auslauf bzw. Bedienseite
      const fW = W + 0.6, fD = 2 * R + 1.6, fence = mat('stFence', { color: 0xf3c010, roughness: 0.5, transparent: true, opacity: 0.85 });
      for (const sx of [-1, 1]) b.box(fence, 0.05, 2.0, fD, sx * fW / 2, 1.0, 0);
      if (!conv) b.box(fence, fW, 2.0, 0.05, 0, 1.0, -fD / 2); else for (const sz of [-1, 1]) for (const sx of [-1, 1]) b.box(fence, (fW - 1.4) / 2, 2.0, 0.05, sx * (fW / 2 - (fW - 1.4) / 4), 1.0, sz * fD / 2);
      W = Math.max(W, fW + 0.1); D = Math.max(D, fD + 0.1);
    }
    b.build(g);
    const lbl = floorText('Palettenwickler', 0xf08a24, Math.min(2.2, W * 0.8), 0.35); lbl.position.set(0, 0.012, Math.min(D / 2 - 0.25, R + 0.6)); g.add(lbl);
    return { group: g, info: { kind: 'station', stationKind: 'Palettenwickler', wrapper: true, footprint: { w: W, d: D }, height: H + 1 } };
  },
};

// ---------------------------------------------------------------- Leistung und Bedarf
// Paletten je Tag: Vorgabe oder Summe der Materialflüsse, die an einem Warenausgang (Tor WA bzw. Fläche Warenausgang) enden
export function outboundPerDay(objects) {
  const targets = objects.filter(o => (o.type === 'gate' && /WA/.test(o.params.role)) || (o.type === 'zone' && o.params.kind === 'Warenausgang'));
  let sum = 0;
  for (const f of objects.filter(o => o.type === 'flow' && (o.params.pts || []).length > 1)) {
    const e = f.params.pts[f.params.pts.length - 1], x = e.x + f.x, z = e.z + f.z;
    if (targets.some(t => { const r = rect(t); return x > r.x0 - 4 && x < r.x1 + 4 && z > r.z0 - 4 && z < r.z1 + 4; })) sum += +f.params.qty || 0;
  }
  return sum;
}
export function wrapperPlan(objects, E) {
  const W = objects.filter(o => o.type === 'wrapper'); if (!W.length) return null;
  const F = (E && E.fleet) || { shifts: 2, hours: 7.5 }, hoursDay = (F.shifts || 2) * (F.hours || 7.5) * 0.85;
  const given = W.reduce((s, o) => s + (+o.params.loadsDay || 0), 0), auto = outboundPerDay(objects), loads = given || auto;
  const cap = W.reduce((s, o) => s + (+o.params.perH || WRAP_KINDS[o.params.kind].perH) * hoursDay, 0);
  const avgPerH = cap / hoursDay / W.length, need = loads / (avgPerH * hoursDay);
  return { W, loads, source: given ? 'Vorgabe' : auto ? 'Materialfluss zum Warenausgang' : 'keine Angabe', cap, need, have: W.length, util: cap ? loads / cap : 0, hoursDay };
}

// ---------------------------------------------------------------- Prüfung (DIN EN 415-6, EN ISO 13857, ASR A1.8)
export function wrapperChecks(objects, E) {
  const msgs = [], W = objects.filter(o => o.type === 'wrapper'); if (!W.length) return msgs;
  const solid = objects.filter(o => ['rack', 'structure', 'station', 'conveyor'].includes(o.info.kind) && o.info.structure !== 'mezzanine');
  const veh = objects.filter(o => o.info.kind === 'vehicle'), ast = veh.length ? Math.min(...veh.map(v => +v.params.ast || 3)) : 3.0;
  const roads = objects.filter(o => (o.type === 'zone' && o.params.kind === 'Verkehrsweg') || (o.type === 'path' && /Fahrweg|Verkehrsweg|Fußgänger/.test(o.params.kind)));
  const free = (o, lx0, lx1, lz0, lz1) => { // Prüffläche in lokalen Koordinaten → frei von Hindernissen?
    const c = Math.cos(o.rotY), s = Math.sin(o.rotY), pts = [];
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 3; j++) { const lx = lx0 + (lx1 - lx0) * i / 4, lz = lz0 + (lz1 - lz0) * j / 3; pts.push({ x: o.x + lx * c + lz * s, z: o.z - lx * s + lz * c }); }
    return solid.find(q => q !== o && pts.some(p => { const r = rect(q); return p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1; }));
  };
  for (const o of W) {
    const p = o.params, K = WRAP_KINDS[p.kind], fp = o.info.footprint, conv = p.conveyor || p.kind.startsWith('Ring');
    if (K.auto && !p.fence && !p.kind.startsWith('Ring')) msgs.push({ level: 'err', text: `${o.name}: vollautomatischer Wickler ohne Schutzzaun – trennende Schutzeinrichtung nach DIN EN 415-6 / EN ISO 13857 erforderlich.` });
    if (conv && !p.fence && !p.kind.startsWith('Ring')) msgs.push({ level: 'warn', text: `${o.name}: Fördertechnik-Ein-/Auslauf ohne Schutzzaun – bei automatischem Betrieb Zugang absichern (Lichtgitter/Zaun).` });
    if (!conv && !p.kind.startsWith('Wickelroboter')) { // Anfahrseite für Stapler/Hubwagen
      const need = p.kind === 'Drehteller mit Auffahrrampe' ? 2.0 : ast;
      const hit = free(o, -fp.w / 2 + 0.3, fp.w / 2 - 0.3, fp.d / 2, fp.d / 2 + need);
      if (hit) msgs.push({ level: 'err', text: `${o.name}: Anfahrseite nicht frei (${hit.name}) – mind. ${f1(need)} m zum Be- und Entladen mit ${p.kind === 'Drehteller mit Auffahrrampe' ? 'Hubwagen' : 'Stapler'}.` });
    }
    if (conv) for (const [sz, side] of [[-1, 'Einlauf'], [1, 'Auslauf']]) { const hit = free(o, -0.6, 0.6, sz > 0 ? fp.d / 2 : -fp.d / 2 - 1.5, sz > 0 ? fp.d / 2 + 1.5 : -fp.d / 2); if (hit) msgs.push({ level: 'warn', text: `${o.name}: ${side} der Rollenbahn durch ${hit.name} verstellt.` }); }
    const sweep = (p.kind.startsWith('Wickelroboter') ? 1.6 : Math.hypot(0.6, 0.9) + 0.5); // Drehbereich Ladung + 0,5 m
    const hitS = free(o, -sweep, sweep, -sweep, sweep);
    if (hitS) msgs.push({ level: 'err', text: `${o.name}: im Drehbereich (Ø ${f1(2 * sweep)} m) steht ${hitS.name} – Quetsch- und Stoßgefahr.` });
    const R = rect(o);
    const road = roads.find(q => { const r = rect(q); return Math.min(R.x1, r.x1) - Math.max(R.x0, r.x0) > -0.5 && Math.min(R.z1, r.z1) - Math.max(R.z0, r.z0) > -0.5; });
    if (road) msgs.push({ level: 'warn', text: `${o.name}: weniger als 0,5 m Abstand zu „${road.params.label || road.params.kind || road.name}“ – Arbeitsbereich vom Verkehrsweg trennen und kennzeichnen (ASR A1.8).` });
    if (p.kind.startsWith('Wickelroboter')) msgs.push({ level: 'info', text: `${o.name}: Wickelroboter umfährt die Palette – Arbeitsbereich (Ø 3,2 m) am Boden kennzeichnen, Personen fernhalten.` });
    if (p.maxHeight > 2.6 && !p.kind.startsWith('Ring') && !p.kind.startsWith('Dreharm')) msgs.push({ level: 'info', text: `${o.name}: Ladehöhe über 2,6 m – Mast-Verlängerung erforderlich; für hohe, instabile Ladungen Dreharmwickler erwägen.` });
  }
  const P = wrapperPlan(objects, E);
  if (P && P.loads) {
    const lvl = P.need > P.have ? 'warn' : 'ok';
    msgs.push({ level: lvl, text: `Palettenwickler: ${f0(P.loads)} Paletten/Tag (${P.source}) – Kapazität ${f0(P.cap)} Paletten/Tag, Auslastung ${f0(P.util * 100)} %, Bedarf ${f1(P.need)} Wickler${lvl === 'warn' ? ` – ${Math.ceil(P.need) - P.have} weitere(r) nötig` : ''}.` });
  } else if (P) msgs.push({ level: 'info', text: 'Palettenwickler: keine Palettenmenge – Materialfluss zum Warenausgang zeichnen oder „Paletten je Tag“ eintragen.' });
  return msgs;
}

// ---------------------------------------------------------------- Kosten
export function wrapperInvest(o, E, price) {
  const p = o.params, out = [[`Palettenwickler ${p.kind}`, price(E, 'wrap.' + p.kind) ]];
  for (const [k, [, l]] of Object.entries(WRAP_OPTS)) if (p[k] && !(k === 'conveyor' && p.kind.startsWith('Ring')) && !(k === 'fence' && p.kind.startsWith('Ring'))) out.push([`${l} (Palettenwickler)`, price(E, 'wrapopt.' + k)]);
  return out;
}
export function wrapperOpex(objects, E) {
  const P = wrapperPlan(objects, E); if (!P || !P.loads) return [];
  let kwh = 0, filmKg = 0;
  for (const o of P.W) {
    const share = P.loads / P.W.length, perH = +o.params.perH || WRAP_KINDS[o.params.kind].perH;
    kwh += WRAP_KINDS[o.params.kind].kw * share / perH * E.days; filmKg += (STRETCH[o.params.prestretch] || 0.16) * share * E.days;
  }
  return [[`Stretchfolie Palettenwickler (${f0(filmKg / 1000)} t/Jahr, ${String(E.filmPrice ?? 2.4).replace('.', ',')} €/kg)`, filmKg * (E.filmPrice ?? 2.4)], ['Energie Palettenwickler', kwh * E.power]];
}
export function wrapperPrices() { // Richtpreise für die Preisliste der Auswertung
  const out = {};
  for (const [k, v] of Object.entries(WRAP_KINDS)) out['wrap.' + k] = [v.price, `Palettenwickler ${k}`];
  for (const [k, [v, l]] of Object.entries(WRAP_OPTS)) out['wrapopt.' + k] = [v, `Palettenwickler: ${l}`];
  return out;
}
export function wrapperSummaryHTML(objects, E) {
  const P = wrapperPlan(objects, E); if (!P) return '';
  const rows = P.W.map(o => { const K = WRAP_KINDS[o.params.kind]; return `<tr><td>${o.name}</td><td>${o.params.kind}</td><td style="text-align:right">${f0(+o.params.perH || K.perH)}</td><td>${o.params.prestretch}</td></tr>`; }).join('');
  return `<section class="page"><h2>Palettenwickler</h2><table><tr><th>Wickler</th><th>Bauart</th><th style="text-align:right">Paletten/h</th><th>Vorstreckung</th></tr>${rows}</table>
    <p>${P.loads ? `${f0(P.loads)} Paletten/Tag (${P.source}), Kapazität ${f0(P.cap)} Paletten/Tag bei ${f1(P.hoursDay)} h Netto-Betriebszeit – Auslastung ${f0(P.util * 100)} %, Bedarf ${f1(P.need)} Wickler.` : 'Keine Palettenmenge angegeben.'}</p></section>`;
}
