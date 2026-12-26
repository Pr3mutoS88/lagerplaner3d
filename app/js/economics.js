// Wirtschaftlichkeit: Investition (Richtpreise 2026), Betriebskosten, Flottenbedarf mit Ladeinfrastruktur, Kennzahlen für den Variantenvergleich.
// © 2026 Maximilian Baumbach
// Alle Preise sind Richtwerte (netto, inkl. Montage, ohne Halle) und im Dialog anpassbar.
import { flowPath } from './strategy.js';
import { wrapperInvest, wrapperOpex, wrapperPrices } from './wrapper.js';
import { plen } from './route.js';
import { rect } from './checks.js';
import { CATALOG } from './models.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f0 = v => Math.round(v).toLocaleString('de-DE');
const f1 = v => (+v).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const eur = v => Math.round(v).toLocaleString('de-DE') + ' €';
const keur = v => (v / 1000).toLocaleString('de-DE', { maximumFractionDigits: v >= 1e6 ? 0 : 1 }) + ' T€';

// ---------------------------------------------------------------- Richtpreise [€] – Schlüssel: Typ.Einheit
export const PRICES = {
  'pallet.sp': [75, 'Palettenregal je Stellplatz'], 'mobile.sp': [230, 'Verschieberegal je Stellplatz'], 'drivein.sp': [110, 'Einfahrregal je Stellplatz'],
  'pushback.sp': [260, 'Einschubregal je Stellplatz'], 'flowrack.sp': [480, 'Paletten-Durchlaufregal je Stellplatz'], 'shuttle.sp': [320, 'Kanallager je Stellplatz'], 'shuttle.unit': [38000, 'Palettenshuttle je Gerät'],
  'hrl.sp': [950, 'Hochregallager je Stellplatz inkl. RBG'], 'akl.bin': [140, 'AKL je Behälterplatz inkl. Technik'], 'cube.bin': [180, 'Würfellager je Behälter (ohne Roboter)'], 'cube.robot': [28000, 'Würfellager-Roboter'],
  'acr.bin': [160, 'ACR-Lager je Behälterplatz'], 'acr.robot': [140000, 'ACR-Roboter'], 'vertical.unit': [48000, 'Vertikallift / Paternoster'], 'carousel.unit': [65000, 'Horizontal-Karussell'],
  'shelf.fb': [32, 'Fachbodenregal je Fachboden'], 'cartonflow.fb': [520, 'Behälter-Durchlaufregal je Kanalebene'], 'mobileshelf.fb': [55, 'Rollregal je Fachboden'], 'garment.m': [110, 'Hängewarenlager je lfd. m Stange'],
  'cantilever.arm': [70, 'Kragarmregal je Armpaar'], 'honeycomb.cas': [650, 'Wabenregal je Kassette'], 'mezzanine.m2': [260, 'Lager-/Regalbühne je m² Nutzfläche'], 'conveyor.m': [950, 'Fördertechnik je lfd. m'], 'blockstack.sp': [0, 'Blocklager (nur Markierung)'],
  'counterbalance.unit': [36000, 'Frontstapler Elektro bis 2,5 t'], 'counterbalance.heavy': [85000, 'Frontstapler 4–8 t'], 'counterbalance.xl': [260000, 'Schwerlaststapler ab 9 t'],
  'reach.unit': [48000, 'Schubmaststapler'], 'vna.unit': [145000, 'Schmalgangstapler'], 'pallettruck.unit': [7500, 'Elektro-Niederhubwagen'], 'stacker.unit': [15000, 'Hochhubwagen'],
  'picker_h.unit': [19000, 'Horizontal-Kommissionierer'], 'picker_v.unit': [78000, 'Vertikal-Kommissionierer'], 'multiway.unit': [72000, 'Mehrwegestapler'], 'tugger.unit': [32000, 'Schlepper'], 'tugger.trailer': [4500, 'Routenzug-Anhänger'],
  'amr.unit': [48000, 'Unterfahr-AMR'], 'telehandler.unit': [115000, 'Teleskopstapler'], 'auto.factor': [1.9, 'Faktor autonomes Fahrzeug (inkl. Sensorik, Inbetriebnahme)'], 'liion.factor': [1.15, 'Faktor Li-Ion statt Blei-Säure'],
  'gate.dock': [19500, 'Ladebrücke mit Sektionaltor und Torabdichtung'], 'gate.roll': [8500, 'Rolltor ebenerdig'], 'gate.ramp': [26000, 'Außenrampe'],
  'door.exit': [3200, 'Notausgang mit Panikbeschlag'], 'door.t30': [4200, 'Brandschutztür T30'], 'door.fast': [24000, 'Schnelllauftor'], 'door.std': [1800, 'Tür'],
  'wall.m2': [120, 'Innenwand je m² (Mittelwert)'], 'wall.fire': [340, 'Brandwand F90 je m²'], 'barrier.unit': [260, 'Anfahrschutz je Stück'], 'barrier.m': [130, 'Leitplanke / Geländer je m'],
  'safety.unit': [180, 'Sicherheitseinrichtung (Mittelwert)'], 'safety.aed': [1900, 'Defibrillator'], 'path.m': [14, 'Bodenmarkierung Weg je m'], 'zone.m': [9, 'Bodenmarkierung Fläche je m Umfang'],
  'station.packtisch': [3500, 'Packtisch'], 'station.gtp': [65000, 'Ware-zur-Person-Arbeitsplatz'], 'station.pal': [260000, 'Palettierroboter'], 'station.wrap': [28000, 'Stretchwickler'],
  'station.sorter': [420000, 'Taschensorter'], 'station.charge': [2800, 'Ladeplatz Flurförderzeuge'], 'station.scale': [9000, 'Kontroll-/Wiegeplatz'], 'hall.m2': [780, 'Hallenneubau je m² (optional)'],
};Object.assign(PRICES, wrapperPrices());

export const DEFAULT_ECON = {
  building: false, days: 250, shifts: 2, hours: 7.5, wage: 24, wageDriver: 27, power: 0.24, filmPrice: 2.4, diesel: 1.65, lpg: 1.25, interest: 5,
  deprRack: 10, deprVehicle: 8, deprAuto: 10, deprBuilding: 33, maintVehicle: 5, maintAuto: 4, maintRack: 0.5, inspectBase: 600, inspectRack: 15,
  leasing: false, leaseFactor: 2.3, util: 70, prices: {},
  fleet: { shifts: 2, hours: 7.5, avail: 85, handling: 30, liftSpeed: 0.35, speedFactor: 70 },
};
export const ECON_LABELS = {
  days: ['Arbeitstage je Jahr', 1, 365, 1], shifts: ['Schichten je Tag', 1, 3, 1], hours: ['Netto-Stunden je Schicht', 1, 12, 0.25], util: ['Einsatzgrad Fahrzeuge [%]', 10, 100, 1],
  wage: ['Lohnkosten Lager [€/h]', 10, 80, 0.5], wageDriver: ['Lohnkosten Staplerfahrer [€/h]', 10, 80, 0.5], power: ['Strompreis [€/kWh]', 0.05, 1, 0.01], filmPrice: ['Stretchfolie [€/kg]', 0.5, 10, 0.05], diesel: ['Diesel [€/l]', 0.5, 4, 0.01], lpg: ['Treibgas [€/kg]', 0.5, 4, 0.01],
  interest: ['Kalkulatorischer Zins [%]', 0, 15, 0.1], deprRack: ['Nutzungsdauer Regale [Jahre]', 3, 40, 1], deprVehicle: ['Nutzungsdauer Fahrzeuge [Jahre]', 2, 20, 1], deprAuto: ['Nutzungsdauer Automatik [Jahre]', 3, 30, 1],
  maintVehicle: ['Wartung Fahrzeuge [% Invest/Jahr]', 0, 20, 0.5], maintAuto: ['Wartung Automatik [% Invest/Jahr]', 0, 20, 0.5], maintRack: ['Instandhaltung Regale [% Invest/Jahr]', 0, 10, 0.1],
  inspectBase: ['Regalprüfung Grundbetrag [€/Jahr]', 0, 10000, 10], inspectRack: ['Regalprüfung je Regal [€/Jahr]', 0, 500, 1], leaseFactor: ['Leasingfaktor Fahrzeuge [%/Monat]', 0.5, 5, 0.05],
};
export const FLEET_LABELS = { shifts: ['Schichten je Tag', 1, 3, 1], hours: ['Netto-Stunden je Schicht', 1, 12, 0.25], avail: ['Verfügbarkeit / Leistungsgrad [%]', 30, 100, 1], handling: ['Aufnehmen + Abgeben je Spiel [s]', 0, 300, 1], liftSpeed: ['Hubgeschwindigkeit [m/s]', 0.1, 1, 0.01], speedFactor: ['Mittlere Fahrgeschwindigkeit [% von v max]', 20, 100, 1] };
export function normEcon(e) { const d = JSON.parse(JSON.stringify(DEFAULT_ECON)); return { ...d, ...(e || {}), prices: { ...(e && e.prices) }, fleet: { ...d.fleet, ...((e && e.fleet) || {}) } }; }
const price = (E, k) => (E.prices[k] ?? PRICES[k][0]);

// Leistungsaufnahme im Betrieb [kW] bzw. Verbrauch je Stunde und Batteriekapazität [kWh]
const POWER = { counterbalance: 4.5, reach: 3.2, vna: 6.5, pallettruck: 0.9, stacker: 1.4, picker_h: 1.6, picker_v: 3.5, multiway: 4.5, tugger: 3.5, amr: 0.6, telehandler: 9 };
const BATT = { counterbalance: 30, reach: 24, vna: 40, pallettruck: 5, stacker: 7, picker_h: 10, picker_v: 25, multiway: 30, tugger: 25, amr: 3, telehandler: 0 };

function vehiclePrice(o, E) {
  const p = o.params, q = p.capacity || 2;
  let base = o.type === 'counterbalance' ? price(E, q >= 9 ? 'counterbalance.xl' : q >= 4 ? 'counterbalance.heavy' : 'counterbalance.unit') * (q < 4 ? Math.max(0.8, q / 2.5) ** 0.5 : 1) : price(E, o.type + '.unit');
  if (o.type === 'tugger') base += (p.trailers || 3) * price(E, 'tugger.trailer');
  if (p.drive === 'Elektro Li-Ion') base *= price(E, 'liion.factor');
  if (p.drive === 'Brennstoffzelle (H₂)') base *= 1.4;
  if (p.autonomous) base *= price(E, 'auto.factor');
  return base;
}
// Investitionsposten je Objekt: [{cat, label, qty, unit, price, sum, life, maint}]
export function investItems(objects, E) {
  const items = [], add = (o, cat, label, qty, unit, pr, life, maint) => { if (qty > 0 && pr > 0) items.push({ id: o.id, name: o.name, cat, label, qty, unit, price: pr, sum: qty * pr, life, maint }); };
  for (const o of objects) {
    const i = o.info, p = o.params, t = o.type, k = i.kind;
    if (t === 'hall') { if (E.building) add(o, 'Gebäude', 'Halle', i.area || (p.length * p.width), 'm²', price(E, 'hall.m2'), E.deprBuilding, 0.5); continue; }
    if (k === 'rack') {
      const auto = !!i.automated, life = auto ? E.deprAuto : E.deprRack, mt = auto ? E.maintAuto : E.maintRack;
      if (PRICES[t + '.sp'] && i.places) add(o, auto ? 'Automatik' : 'Regale', PRICES[t + '.sp'][1], i.places, 'SP', price(E, t + '.sp'), life, mt);
      if (t === 'shuttle') add(o, 'Automatik', PRICES['shuttle.unit'][1], p.shuttles || Math.max(1, Math.round((p.levels || 4) / 2)), 'Stk', price(E, 'shuttle.unit'), E.deprAuto, E.maintAuto);
      const bins = i.bins || i.totes || 0;
      if (PRICES[t + '.bin'] && bins) add(o, 'Automatik', PRICES[t + '.bin'][1], bins, 'Plätze', price(E, t + '.bin'), life, mt);
      if (t === 'cube') add(o, 'Automatik', PRICES['cube.robot'][1], p.robots || Math.max(2, Math.round(bins / 800)), 'Stk', price(E, 'cube.robot'), E.deprAuto, E.maintAuto);
      if (t === 'acr') add(o, 'Automatik', PRICES['acr.robot'][1], p.robots || Math.max(1, Math.round(bins / 2500)), 'Stk', price(E, 'acr.robot'), E.deprAuto, E.maintAuto);
      if ((t === 'vertical' || t === 'carousel')) add(o, 'Automatik', PRICES[t + '.unit'][1], p.count || 1, 'Stk', price(E, t + '.unit'), E.deprAuto, E.maintAuto);
      if (PRICES[t + '.fb'] && i.shelves) add(o, 'Regale', PRICES[t + '.fb'][1], i.shelves, 'Ebenen', price(E, t + '.fb'), life, mt);
      if (t === 'garment') add(o, 'Regale', PRICES['garment.m'][1], (i.footprint.w || 1) * (p.levels || 1) * (p.doubleSided === false ? 1 : 2), 'm', price(E, 'garment.m'), life, mt);
      if (t === 'cantilever' && i.armPairs) add(o, 'Regale', PRICES['cantilever.arm'][1], i.armPairs, 'Armpaare', price(E, 'cantilever.arm'), life, mt);
      if (t === 'honeycomb' && i.cassettes) add(o, i.automated ? 'Automatik' : 'Regale', PRICES['honeycomb.cas'][1], i.cassettes, 'Kass.', price(E, 'honeycomb.cas'), life, mt);
      continue;
    }
    if (t === 'mezzanine') { add(o, 'Regale', PRICES['mezzanine.m2'][1], i.deckArea || i.area || 0, 'm²', price(E, 'mezzanine.m2'), E.deprRack, E.maintRack); continue; }
    if (t === 'conveyor') { add(o, 'Automatik', PRICES['conveyor.m'][1], p.length || 0, 'm', price(E, 'conveyor.m'), E.deprAuto, E.maintAuto); continue; }
    if (k === 'vehicle') { add(o, 'Fahrzeuge', (CATALOG[t] ? CATALOG[t].label : t) + (p.model ? ` (${p.model})` : ''), 1, 'Stk', vehiclePrice(o, E), E.deprVehicle, E.maintVehicle); continue; }
    if (k === 'gate') { const key = p.kind === 'Ladebrücke' ? 'gate.dock' : p.kind === 'Außenrampe' ? 'gate.ramp' : 'gate.roll'; add(o, 'Gebäude & Sicherheit', PRICES[key][1], 1, 'Stk', price(E, key), 20, 1.5); continue; }
    if (k === 'door') { const key = p.exit ? 'door.exit' : /T30/.test(p.kind) ? 'door.t30' : /Schnell/.test(p.kind) ? 'door.fast' : 'door.std'; add(o, 'Gebäude & Sicherheit', PRICES[key][1], 1, 'Stk', price(E, key), 20, 1); continue; }
    if (i.structure === 'wall') { add(o, 'Gebäude & Sicherheit', /Brand/.test(p.kind) ? PRICES['wall.fire'][1] : PRICES['wall.m2'][1], (p.length || 0) * (p.height || 0), 'm²', price(E, /Brand/.test(p.kind) ? 'wall.fire' : 'wall.m2'), 25, 0.5); continue; }
    if (k === 'barrier') { const lin = /Leitplanke|Geländer/.test(p.kind); add(o, 'Gebäude & Sicherheit', lin ? PRICES['barrier.m'][1] : PRICES['barrier.unit'][1], lin ? (p.length || 1) : 1, lin ? 'm' : 'Stk', price(E, lin ? 'barrier.m' : 'barrier.unit'), 10, 1); continue; }
    if (k === 'safety') { const aed = /AED/.test(p.kind); add(o, 'Gebäude & Sicherheit', aed ? PRICES['safety.aed'][1] : PRICES['safety.unit'][1], 1, 'Stk', price(E, aed ? 'safety.aed' : 'safety.unit'), 10, 3); continue; }
    if (k === 'path') { add(o, 'Gebäude & Sicherheit', PRICES['path.m'][1], i.length || 0, 'm', price(E, 'path.m'), 5, 5); continue; }
    if (k === 'zone') { add(o, 'Gebäude & Sicherheit', PRICES['zone.m'][1], 2 * ((p.width || 0) + (p.depth || 0)), 'm', price(E, 'zone.m'), 5, 5); continue; }
    if (t === 'wrapper') { for (const [l, pr] of wrapperInvest(o, E, price)) add(o, 'Automatik', l, 1, 'Stk', pr, E.deprAuto, E.maintAuto); continue; }
    if (k === 'station') {
      const kd = String(p.kind), key = /Packtisch/.test(kd) ? 'station.packtisch' : /Ware-zur/.test(kd) ? 'station.gtp' : /Palettier/.test(kd) ? 'station.pal' : /Stretch/.test(kd) ? 'station.wrap' : /sorter/i.test(kd) ? 'station.sorter' : /Ladeplatz/.test(kd) ? 'station.charge' : 'station.scale';
      add(o, /Ladeplatz/.test(kd) ? 'Gebäude & Sicherheit' : 'Automatik', PRICES[key][1], p.count || 1, 'Stk', price(E, key), 10, 3); continue;
    }
  }
  return items;
}

// ---------------------------------------------------------------- Flottenbedarf aus dem Materialfluss
export function fleetPlan(objects, E) {
  const F = E.fleet, avail = F.avail / 100, shiftH = F.shifts * F.hours;
  const veh = objects.filter(o => o.info.kind === 'vehicle'), flows = objects.filter(o => o.type === 'flow' && o.params.pts.length > 1);
  const racks = objects.filter(o => o.info.kind === 'rack');
  const rackAt = (x, z) => { let best = null, bd = 4; for (const r of racks) { const R = rect(r), dx = Math.max(R.x0 - x, 0, x - R.x1), dz = Math.max(R.z0 - z, 0, z - R.z1), d = Math.hypot(dx, dz); if (d < bd) { bd = d; best = r; } } return best; };
  const rows = [], byVeh = new Map();
  for (const f of flows) {
    const v = veh.find(o => o.id === f.params.vehicle), q = +f.params.qty || 0, L = plen(flowPath(f, objects).pts) || f.info.length || 0; // FIFO-Regale: richtige Seite
    if (!v) { rows.push({ f, v: null, q, L, note: 'kein Fahrzeug zugeordnet' }); continue; }
    const end = f.params.pts[f.params.pts.length - 1], rk = rackAt(end.x + f.x, end.z + f.z), start = f.params.pts[0], rk0 = rackAt(start.x + f.x, start.z + f.z);
    const hAvg = ((rk ? (rk.info.topLevel || 0) / 2 : 0) + (rk0 ? (rk0.info.topLevel || 0) / 2 : 0));
    const vAvg = Math.max(0.3, (+v.params.speed || 2) * F.speedFactor / 100);
    const per = v.type === 'tugger' ? Math.max(1, (v.params.trailers || 3) * 2) : v.type === 'amr' ? 1 : 1;
    const cycles = q / per, tCycle = 2 * L / vAvg + F.handling + (v.info.lifts !== false ? 2 * hAvg / Math.max(0.05, F.liftSpeed) : 0) + 4 * 5;
    const hours = cycles * tCycle / 3600;
    rows.push({ f, v, q, L, cycles, tCycle, hours, hAvg });
    const e = byVeh.get(v.id) || { v, hours: 0, flows: 0 }; e.hours += hours; e.flows++; byVeh.set(v.id, e);
  }
  const units = [...byVeh.values()].map(e => {
    const need = e.hours / (shiftH * avail), n = Math.max(1, Math.ceil(need - 1e-9)), drive = e.v.params.drive || '';
    const opH = e.hours / Math.max(1, n), kwh = (POWER[e.v.type] || 3) * opH, batt = BATT[e.v.type] || 20;
    const charges = batt ? kwh / (batt * 0.8) : 0;
    let charge = '', places = 0;
    if (/Li-Ion/.test(drive)) { places = Math.ceil(n * (charges > 1 ? 1 : 0.5)); charge = charges > 1 ? 'Zwischenladen in Pausen (Li-Ion)' : 'Laden nach Schichtende'; }
    else if (/Blei/.test(drive)) { places = n; charge = F.shifts > 1 || charges > 1 ? `Batteriewechsel: ${Math.ceil(n * Math.max(F.shifts, Math.ceil(charges)))} Batterien, Ladeplätze mit Lüftung nach DIN EN IEC 62485-3` : 'Laden im Batterieladeplatz (Lüftung nach DIN EN IEC 62485-3)'; }
    else if (/Brennstoff/.test(drive)) { places = 0; charge = 'H₂-Betankung (Indoor-Dispenser)'; }
    else if (/Treibgas/.test(drive)) { places = 0; charge = 'Gasflaschenlager / -wechselplatz im Freien'; }
    else if (/Diesel/.test(drive)) { places = 0; charge = 'Betankung außerhalb der Halle'; }
    else { places = Math.ceil(n * 0.5); charge = 'Laden'; }
    const have = 1 + veh.filter(o => o.params.fleetOf === e.v.id).length;
    return { ...e, need, n, have, missing: Math.max(0, n - have), util: e.hours / (n * shiftH * avail), kwh, charges, places, charge };
  });
  const placesTotal = units.reduce((s, u) => s + u.places, 0);
  const hasCharge = objects.filter(o => o.type === 'station' && /Ladeplatz/.test(o.params.kind)).reduce((s, o) => s + (o.params.count || 1), 0);
  return { rows, units, placesTotal, hasCharge, shiftH, avail };
}

// ---------------------------------------------------------------- Betriebskosten
export function opex(objects, E, items, extra = {}) {
  const fl = fleetPlan(objects, E), year = E.days, shiftH = E.shifts * E.hours;
  const veh = objects.filter(o => o.info.kind === 'vehicle');
  const lines = [];
  // Abschreibung und Zinsen (oder Leasing für Fahrzeuge)
  let depr = 0, intr = 0, lease = 0, maint = 0;
  for (const it of items) {
    if (E.leasing && it.cat === 'Fahrzeuge') { lease += it.sum * E.leaseFactor / 100 * 12; continue; }
    depr += it.sum / Math.max(1, it.life); intr += it.sum / 2 * E.interest / 100; maint += it.sum * (it.maint || 0) / 100;
  }
  lines.push(['Abschreibung (linear)', depr], ['Kalkulatorische Zinsen', intr]);
  if (lease) lines.push([`Leasing Fahrzeuge (${String(E.leaseFactor).replace('.', ',')} %/Monat)`, lease]);
  lines.push(['Wartung und Instandhaltung', maint]);
  const racks = objects.filter(o => o.info.kind === 'rack' && !o.info.automated).length;
  if (racks) lines.push([`Regalprüfung DIN EN 15635 (${racks} Regale)`, E.inspectBase + racks * E.inspectRack]);
  // Personal: Fahrer je bemanntem Fahrzeug und Schicht, Kommissionierer aus der Kommissionierberechnung
  const manned = veh.filter(o => !o.params.autonomous && !['picker_h', 'picker_v'].includes(o.type) || (['picker_h', 'picker_v'].includes(o.type) && !extra.pickStaff));
  const drivers = manned.length * E.shifts;
  if (drivers) lines.push([`Fahrpersonal (${drivers} Personen: ${manned.length} Fahrzeuge × ${E.shifts} Schichten)`, drivers * E.hours * year * E.wageDriver]);
  if (extra.pickStaff) lines.push([`Kommissionierer (${f1(extra.pickStaff)} je Schicht × ${E.shifts} Schichten)`, extra.pickStaff * E.shifts * E.hours * year * E.wage]);
  // Energie
  let energy = 0;
  for (const o of veh) {
    const h = shiftH * year * E.util / 100, d = o.params.drive || '';
    energy += /Diesel/.test(d) ? h * 3.2 * E.diesel : /Treibgas/.test(d) ? h * 2.6 * E.lpg : /Brennstoff/.test(d) ? h * (POWER[o.type] || 3) * 0.06 * 12 : h * (POWER[o.type] || 3) * E.power * (/Blei/.test(d) ? 1.25 : 1.05);
  }
  const autoKW = objects.filter(o => o.info.automated).length * 12 + objects.filter(o => o.type === 'conveyor').reduce((s, o) => s + (o.params.length || 0) * 0.15, 0);
  energy += autoKW * shiftH * year * 0.6 * E.power;
  if (energy) lines.push(['Energie (Fahrzeuge, Automatik)', energy]);
  for (const l of wrapperOpex(objects, E)) if (l[1] > 0) lines.push(l);
  const total = lines.reduce((s, l) => s + l[1], 0);
  return { lines, total, fleet: fl };
}

// ---------------------------------------------------------------- Kennzahlen (für Auswertung und Variantenvergleich)
export function econSummary(objects, E, extra = {}) {
  const items = investItems(objects, E), invest = items.reduce((s, i) => s + i.sum, 0);
  const cats = {}; for (const it of items) cats[it.cat] = (cats[it.cat] || 0) + it.sum;
  const op = opex(objects, E, items, extra);
  const places = objects.reduce((s, o) => s + (o.info.places || 0), 0), shelves = objects.reduce((s, o) => s + (o.info.shelves || 0), 0);
  const moves = objects.filter(o => o.type === 'flow').reduce((s, o) => s + (+o.params.qty || 0), 0) * E.days;
  return { items, invest, cats, op, places, shelves, moves, perPlace: places ? op.total / places : 0, perMove: moves ? op.total / moves : 0, perPick: extra.picksYear ? op.total / extra.picksYear : 0 };
}

// ---------------------------------------------------------------- HTML
const tableNum = (rows, head) => `<table class="pkT"><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table>`;
export function costHTML(S, E) {
  const byCat = Object.entries(S.cats).sort((a, b) => b[1] - a[1]);
  const grouped = {}; for (const it of S.items) { const k = it.cat + '|' + it.label + '|' + it.unit + '|' + it.price; (grouped[k] = grouped[k] || { ...it, qty: 0, sum: 0, n: 0 }); grouped[k].qty += it.qty; grouped[k].sum += it.sum; grouped[k].n++; }
  const rows = Object.values(grouped).sort((a, b) => a.cat.localeCompare(b.cat) || b.sum - a.sum);
  return `<div class="pkTables"><div><h3>Investition (Richtpreise, netto)</h3>${tableNum([...byCat.map(([c, v]) => `<tr><td>${esc(c)}</td><td class="num">${eur(v)}</td><td class="num">${f0(v / Math.max(1, S.invest) * 100)} %</td></tr>`), `<tr class="sel"><td><b>Summe</b></td><td class="num"><b>${eur(S.invest)}</b></td><td></td></tr>`], ['Bereich', 'Betrag', 'Anteil'])}
      <div class="kpiRow"><div><b>${S.places ? eur(S.invest / S.places) : '–'}</b><span>Invest je Palettenstellplatz</span></div><div><b>${eur(S.op.total)}</b><span>Betriebskosten je Jahr</span></div>
      <div><b>${S.places ? eur(S.perPlace) : '–'}</b><span>je Stellplatz und Jahr</span></div><div><b>${S.moves ? S.perMove.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €' : '–'}</b><span>je Palettenbewegung</span></div>${S.perPick ? `<div><b>${S.perPick.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €</b><span>je Pick</span></div>` : ''}</div></div>
    <div><h3>Betriebskosten je Jahr</h3>${tableNum([...S.op.lines.map(([l, v]) => `<tr><td>${esc(l)}</td><td class="num">${eur(v)}</td></tr>`), `<tr class="sel"><td><b>Summe je Jahr</b></td><td class="num"><b>${eur(S.op.total)}</b></td></tr>`], ['Kostenart', 'Betrag'])}</div></div>
  <details class="pkParams"><summary>Positionen im Detail (${rows.length})</summary>${tableNum(rows.map(r => `<tr><td>${esc(r.cat)}</td><td>${esc(r.label)}${r.n > 1 ? ` <small class="muted">(${r.n} Objekte)</small>` : ''}</td><td class="num">${f1(r.qty).replace(/,0$/, '')} ${esc(r.unit)}</td><td class="num">${eur(r.price)}</td><td class="num">${eur(r.sum)}</td></tr>`), ['Bereich', 'Position', 'Menge', 'Einzelpreis', 'Summe'])}</details>`;
}
export function econParamsHTML(E) {
  return `<details class="pkParams"><summary>Kostensätze und Richtpreise</summary>
    <label class="chk1"><input type="checkbox" id="ecBuild" ${E.building ? 'checked' : ''}> Hallenneubau einrechnen (${eur(price(E, 'hall.m2'))}/m²)</label>
    <label class="chk1"><input type="checkbox" id="ecLease" ${E.leasing ? 'checked' : ''}> Fahrzeuge leasen statt kaufen</label>
    <div class="pkPGrid">${Object.entries(ECON_LABELS).map(([k, [l, mi, ma, st]]) => `<div class="f"><label>${l}</label><input type="number" data-e="${k}" min="${mi}" max="${ma}" step="${st}" value="${E[k]}"></div>`).join('')}</div>
    <h3>Richtpreise 2026 (netto, inkl. Montage)</h3><div class="pkPGrid">${Object.entries(PRICES).map(([k, [v, l]]) => `<div class="f"><label>${esc(l)}</label><input type="number" data-pr="${k}" step="${v < 10 ? 0.05 : 1}" value="${E.prices[k] ?? v}"></div>`).join('')}</div>
    <p class="muted small">Richtwerte aus Marktpreisen 2025/26, je nach Hersteller, Menge und Ausstattung ±30 %. Für Angebote die Preise der Lieferanten eintragen.</p></details>`;
}
export function fleetHTML(FP, E) {
  const F = E.fleet;
  const rows = FP.rows.map(r => r.v ? `<tr><td>${esc(r.f.params.name || r.f.name)}</td><td>${esc(r.v.name)}</td><td class="num">${f0(r.q)}</td><td class="num">${f0(r.L)} m</td><td class="num">${f0(r.tCycle)} s</td><td class="num">${f1(r.hours)} h</td></tr>` : `<tr><td>${esc(r.f.params.name || r.f.name)}</td><td colspan="5" class="muted">kein Fahrzeug zugeordnet – im Materialfluss ein Flurförderzeug wählen</td></tr>`);
  const units = FP.units.map(u => `<tr class="${u.missing > 0 ? 'sel' : ''}"><td>${esc(u.v.name)}${u.v.params.model ? `<br><small class="muted">${esc(u.v.params.model)}</small>` : ''}</td><td class="num">${f1(u.hours)} h</td><td class="num">${f1(u.need)}</td><td class="num"><b>${u.n}</b>${u.missing > 0 ? ` <small>(+${u.missing})</small>` : ''}</td><td class="num">${f0(u.util * 100)} %</td><td class="num">${f1(u.kwh)} kWh</td><td>${esc(u.charge)}${u.places ? ` · <b>${u.places}</b> Ladeplätze` : ''}</td></tr>`);
  return `<p class="muted">Spielzeit je Fahrt: Hin- und Rückweg mit ${F.speedFactor} % der Höchstgeschwindigkeit + Aufnehmen/Abgeben (${F.handling} s) + Heben/Senken bis zur mittleren Regalhöhe (${String(F.liftSpeed).replace('.', ',')} m/s) + 4 Richtungswechsel à 5 s. Einsatzzeit ${F.shifts} × ${String(F.hours).replace('.', ',')} h, Verfügbarkeit ${F.avail} %.</p>
    ${FP.rows.length ? tableNum(rows, ['Materialfluss', 'Fahrzeug', 'Fahrten/Tag', 'Weglänge', 'Spielzeit', 'Fahrzeit/Tag']) : '<div class="hint2">Noch keine Materialflüsse – im Leitfaden „Materialfluss aufzeichnen“ und je Fluss ein Fahrzeug zuordnen.</div>'}
    ${FP.units.length ? `<h3>Bedarf je Fahrzeug</h3>${tableNum(units, ['Fahrzeug', 'Einsatz/Tag', 'rechnerisch', 'benötigt', 'Auslastung', 'Energie/Fzg./Tag', 'Laden'])}
    <div class="kpiRow"><div><b>${FP.units.reduce((s, u) => s + u.n, 0)}</b><span>Fahrzeuge benötigt</span></div><div><b>${FP.units.reduce((s, u) => s + Math.max(0, u.missing), 0)}</b><span>fehlen im Layout</span></div><div><b>${FP.placesTotal}</b><span>Ladeplätze empfohlen</span></div><div><b>${FP.hasCharge}</b><span>Ladeplätze im Layout</span></div></div>
    <div class="dlgBtns" style="justify-content:flex-start"><button type="button" id="flAdd" ${FP.units.some(u => u.missing > 0) ? '' : 'disabled'}>Fehlende Fahrzeuge einfügen</button><button type="button" id="flCharge" ${FP.placesTotal > FP.hasCharge ? '' : 'disabled'}>Ladeplätze anlegen</button></div>` : ''}
    <details class="pkParams"><summary>Annahmen</summary><div class="pkPGrid">${Object.entries(FLEET_LABELS).map(([k, [l, mi, ma, st]]) => `<div class="f"><label>${l}</label><input type="number" data-fl="${k}" min="${mi}" max="${ma}" step="${st}" value="${F[k]}"></div>`).join('')}</div></details>`;
}
export function econReportHTML(S, FP) {
  const rows = S.op.lines.map(([l, v]) => `<tr><td>${esc(l)}</td><td style="text-align:right">${eur(v)}</td></tr>`).join('');
  return `<section class="page"><h2>Investition und Betriebskosten</h2><p>Richtpreise 2026 (netto, inkl. Montage, ohne Halle sofern nicht anders angegeben) – für Angebote durch Lieferantenpreise ersetzen.</p>
    <table><tr><th>Bereich</th><th style="text-align:right">Investition</th></tr>${Object.entries(S.cats).map(([c, v]) => `<tr><td>${esc(c)}</td><td style="text-align:right">${eur(v)}</td></tr>`).join('')}<tr><td><b>Summe</b></td><td style="text-align:right"><b>${eur(S.invest)}</b></td></tr></table>
    <h2 style="margin-top:16px">Betriebskosten je Jahr</h2><table>${rows}<tr><td><b>Summe</b></td><td style="text-align:right"><b>${eur(S.op.total)}</b></td></tr></table>
    <p>${S.places ? `Invest je Stellplatz ${eur(S.invest / S.places)} · Kosten je Stellplatz und Jahr ${eur(S.perPlace)}` : ''}${S.moves ? ` · Kosten je Palettenbewegung ${S.perMove.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : ''}</p>
    ${FP && FP.units.length ? `<h2 style="margin-top:16px">Flottenbedarf</h2><table><tr><th>Fahrzeug</th><th>Einsatz/Tag</th><th>benötigt</th><th>Auslastung</th><th>Laden</th></tr>${FP.units.map(u => `<tr><td>${esc(u.v.name)}</td><td>${f1(u.hours)} h</td><td>${u.n}</td><td>${f0(u.util * 100)} %</td><td>${esc(u.charge)}${u.places ? ` · ${u.places} Ladeplätze` : ''}</td></tr>`).join('')}</table>` : ''}</section>`;
}
export function compareHTML(list) {
  if (!list.length) return '<p class="muted">Noch keine Varianten gespeichert.</p>';
  const keys = [['places', 'Palettenstellplätze', f0], ['usable', 'davon nutzbar (Kanalverlust)', v => v ? f0(v) : '–'], ['shelves', 'Fachböden', f0], ['area', 'Hallenfläche [m²]', f0], ['ppm2', 'Stellplätze je m²', v => f1(v)], ['racks', 'Regale', f0], ['vehicles', 'Fahrzeuge im Layout', f0],
    ['fleetNeed', 'Fahrzeuge benötigt', f0], ['charge', 'Ladeplätze empfohlen', f0], ['flowKm', 'Transportweg je Tag [km]', v => f1(v)], ['pickStaff', 'Kommissionierer je Schicht', v => v ? f1(v) : '–'], ['pickPath', 'Kommissionierweg je Auftrag [m]', v => v ? f0(v) : '–'],
    ['invest', 'Investition', keur], ['opex', 'Betriebskosten je Jahr', keur], ['perPlace', 'Kosten je Stellplatz/Jahr', v => v ? eur(v) : '–'], ['errors', 'Fehler in der Prüfung', f0], ['warns', 'Hinweise', f0]];
  const best = {}; const lowGood = ['invest', 'opex', 'perPlace', 'errors', 'warns', 'flowKm', 'pickStaff', 'pickPath', 'fleetNeed', 'vehicles'];
  for (const [k] of keys) { const vals = list.map(v => v.kpi[k]).filter(x => typeof x === 'number' && x > 0); if (vals.length > 1) best[k] = lowGood.includes(k) ? Math.min(...vals) : Math.max(...vals); }
  return `<table class="pkT cmp"><tr><th>Kennzahl</th>${list.map(v => `<th>${esc(v.name)}${v.current ? ' <small>(aktuell)</small>' : ''}</th>`).join('')}</tr>
    <tr><td></td>${list.map(v => `<td>${v.thumb ? `<img src="${v.thumb}" alt="" style="width:150px;border-radius:4px">` : ''}</td>`).join('')}</tr>
    ${keys.map(([k, l, fm]) => `<tr><td>${l}</td>${list.map(v => { const x = v.kpi[k]; return `<td class="num ${best[k] !== undefined && x === best[k] ? 'best' : ''}">${x === undefined || x === null ? '–' : fm(x)}</td>`; }).join('')}</tr>`).join('')}</table>`;
}
