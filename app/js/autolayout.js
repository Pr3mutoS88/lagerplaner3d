// Auto-Layout: Regalreihen, Gänge, Quergänge und Vorzone aus Stellplatzbedarf, Fahrzeug und Halle erzeugen.
// Rechnet feldgenau: Hallenstützen, Wände, Türen, Wege und Flächen schneiden Felder heraus; Reihenversatz wird optimiert.
import { CATALOG, pointInPoly, PALLET_TYPES } from './models.js';
import { rect } from './checks.js';
import { clearance } from './norms.js';

export const AUTO_RACKS = { pallet: 'Palettenregal', shelf: 'Fachbodenregal' };
export const DEFAULT_AUTO = {
  rack: 'pallet', target: 0, vehicle: 'reach', orient: 'auto', front: 'auto', vorzone: 10, mainAisle: 0, bothEnds: true,
  crossEvery: 30, crossW: 0, singles: true, wallGap: 0.6, aisleExtra: 0.1, replace: true, addVehicle: true, addZone: true,
  palletType: 'Euro 800×1200 (längs)', loadHeight: 1.2, loadWeight: 1000, maxLevels: 0,
  shelfBay: 1.0, shelfDepth: 0.5, shelfHeight: 2.5, shelfLevels: 6, manualAisle: 1.2,
};
export const AUTO_VEHICLES = ['counterbalance', 'reach', 'vna', 'stacker', 'multiway', 'picker_v', 'picker_h', 'pallettruck'];

const f2 = v => (Math.round(v * 100) / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f0 = v => Math.round(v).toLocaleString('de-DE');
const up05 = v => Math.ceil(v * 20 - 1e-6) / 20;

// Abmessungen eines Regaltyps durch Probebau ermitteln (Feldraster, Endmaß, Tiefe, Plätze je Feld)
const probeCache = new Map();
function probe(type, params) {
  const key = type + JSON.stringify(params);
  if (probeCache.has(key)) return probeCache.get(key);
  const mk = n => {
    const { group, info } = CATALOG[type].build({ ...CATALOG[type].defaults, ...params, bays: n, pallets: false, fill: 0 }, 1, {});
    group.traverse(c => { if (c.isMesh && c.geometry && c.geometry.type !== 'BoxGeometry' && c.geometry.type !== 'CylinderGeometry') c.geometry.dispose(); });
    return info;
  };
  const a = mk(1), b = mk(2), pitch = b.footprint.w - a.footprint.w;
  const r = { pitch, base: a.footprint.w - pitch, d: a.footprint.d, perBay: (b.places || 0) - (a.places || 0), shelvesPerBay: (b.shelves || 0) - (a.shelves || 0) };
  probeCache.set(key, r); return r;
}

// Fahrzeug: aus dem Plan (Objekt-ID) oder Katalogtyp
export function vehicleSpec(objects, id) {
  const o = objects.find(q => q.id === id && q.info.kind === 'vehicle');
  if (o) return { type: o.type, params: o.params, name: o.name, existing: o };
  const t = CATALOG[id] ? id : 'reach';
  return { type: t, params: { ...CATALOG[t].defaults }, name: CATALOG[t].label, existing: null };
}

// Regalparameter passend zu Halle, Fahrzeug und Ladeeinheit
export function rackParams(A, hallH, veh, rules) {
  if (A.rack === 'shelf') {
    const H = Math.min(A.shelfHeight, hallH - rules.ceilingClearance);
    return { type: 'shelf', params: { bayWidth: A.shelfBay, depth: A.shelfDepth, height: Math.max(1, Math.floor(H * 10) / 10), levels: A.shelfLevels }, note: `Fachbodenregal ${f2(A.shelfBay)} × ${f2(A.shelfDepth)} m, Höhe ${f2(Math.max(1, Math.floor(H * 10) / 10))} m, ${A.shelfLevels} Fachböden` };
  }
  const [pw, pl] = PALLET_TYPES[A.palletType] || [0.8, 1.2];
  const loadH = A.loadHeight, liftH = +veh.params.liftHeight || 5, limitH = hallH - rules.ceilingClearance;
  let best = null;
  for (let n = Math.min(15, A.maxLevels || 15); n >= 1; n--) {
    let lh = loadH + 0.12 + 0.1;
    for (let k = 0; k < 3; k++) lh = loadH + 0.12 + clearance(rules, (n - 1) * lh).y + 0.02;
    const H = up05(n * lh), top = (n - 1) * H / n;
    if (n > 1 && top > liftH + 1e-6) continue;
    if (Math.max(H, top + loadH) > limitH + 1e-6) continue;
    best = { n, H, top }; break;
  }
  if (!best) best = { n: 1, H: up05(loadH + 0.3), top: 0 };
  const cx = clearance(rules, best.top).x, nPal = pw <= 0.85 ? 3 : 2;
  const bw = Math.max(1.0, up05(nPal * pw + (nPal + 1) * cx));
  const depth = Math.max(0.6, up05(pl - 0.1));
  const lim = best.n >= (A.maxLevels || 99) ? 'Vorgabe' : best.top + (best.H / best.n) > liftH ? 'Hubhöhe des Fahrzeugs' : 'Hallenhöhe';
  return { type: 'pallet', params: { bays: 1, bayWidth: bw, depth, height: best.H, levels: best.n, palletType: A.palletType, loadHeight: loadH, loadWeight: A.loadWeight, doubleRow: true, flue: 0.2, protection: true },
    note: `${best.n} Ebenen, oberste Traverse ${f2(best.top)} m (begrenzt durch ${lim}), Feld ${f2(bw)} m für ${nPal} Paletten, Rahmentiefe ${f2(depth)} m` };
}

// Hindernisse in Weltkoordinaten (Rechtecke)
function obstacles(objects, A, hall) {
  const R = [];
  const add = (x0, x1, z0, z1, why) => R.push({ x0, x1, z0, z1, why });
  for (const c of hall.info.columns || []) add(hall.x + c.x - 0.3, hall.x + c.x + 0.3, hall.z + c.z - 0.3, hall.z + c.z + 0.3, 'Stütze');
  for (const o of objects) {
    if (o === hall || o.type === 'flow' || o.info.kind === 'vehicle') continue;
    if (o.info.kind === 'rack' && A.replace) continue;
    if (o.info.kind === 'zone' && o.params.label === 'Vorzone / Bereitstellung' && A.addZone) continue;
    if (o.type === 'path') {
      const pts = o.params.pts || [], w = (o.params.width || 1) / 2 + 0.1;
      for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; add(o.x + Math.min(a.x, b.x) - w, o.x + Math.max(a.x, b.x) + w, o.z + Math.min(a.z, b.z) - w, o.z + Math.max(a.z, b.z) + w, 'Weg'); }
      continue;
    }
    const r = rect(o), e = o.info.kind === 'door' ? 1.5 : o.type === 'gate' ? 0.5 : 0.1;
    add(r.x0 - e, r.x1 + e, r.z0 - e, r.z1 + e, o.name);
  }
  return R;
}

// Seite mit den meisten Toren = Vorderseite (Vorzone / Bereitstellung)
function frontSide(objects, H) {
  const cnt = { z0: 0, z1: 0, x0: 0, x1: 0 };
  for (const g of objects.filter(o => o.type === 'gate')) {
    const d = { z0: Math.abs(g.z - H.z0), z1: Math.abs(g.z - H.z1), x0: Math.abs(g.x - H.x0), x1: Math.abs(g.x - H.x1) };
    cnt[Object.keys(d).sort((a, b) => d[a] - d[b])[0]]++;
  }
  const best = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
  return cnt[best] ? best : 'z1';
}

// Querschnitt: Folge aus Einzelreihen (S), Doppelreihen (D) und Gängen mit möglichst vielen Regalseiten
function crossPattern(W, dS, dD, a, singles) {
  let best = null;
  const leads = singles ? ['S', 'A'] : ['A'];
  for (const L of leads) for (const T of leads) for (let k = 0; k < 300; k++) {
    let w, rows;
    if (k === 0) { if (L === 'S' && T === 'S') { w = 2 * dS + a; rows = 2; } else if (L === 'S' && T === 'A') { w = dS + a; rows = 1; } else continue; }
    else { w = (L === 'S' ? dS + a : a) + k * dD + (k - 1) * a + (T === 'S' ? a + dS : a); rows = 2 * k + (L === 'S') + (T === 'S'); }
    if (w > W + 1e-6) break;
    if (!best || rows > best.rows || (rows === best.rows && w < best.w)) best = { L, T, k, w, rows };
  }
  if (!best) return null;
  const out = []; let v = 0;
  if (best.k === 0) {
    out.push({ v0: 0, v1: dS, double: false }); v = dS + a;
    if (best.rows === 2) { out.push({ v0: v, v1: v + dS, double: false }); v += dS; }
  } else {
    if (best.L === 'S') { out.push({ v0: 0, v1: dS, double: false }); v = dS + a; } else v = a;
    for (let i = 0; i < best.k; i++) { out.push({ v0: v, v1: v + dD, double: true }); v += dD + (i < best.k - 1 ? a : 0); }
    v += a;
    if (best.T === 'S') { out.push({ v0: v, v1: v + dS, double: false }); v += dS; }
  }
  return { rows: out, width: v, nRows: best.rows, aisles: best.k === 0 ? 1 : best.k + 1 };
}

export function autoLayout(objects, A, rules) {
  const hall = objects.find(o => o.type === 'hall');
  if (!hall) return { err: 'Keine Halle im Plan – zuerst eine Halle anlegen.' };
  const H = rect(hall), poly = hall.info.poly.map(q => ({ x: q.x + hall.x, z: q.z + hall.z }));
  const veh = vehicleSpec(objects, A.vehicle);
  const R = rackParams(A, hall.params.height, veh, rules);
  const manual = R.type === 'shelf' && !['picker_h', 'picker_v', 'pallettruck'].includes(veh.type);
  const aisle = manual ? Math.max(A.manualAisle, rules.manualAisleMin) : (+veh.params.ast || 3) + A.aisleExtra;
  const mainW = A.mainAisle > 0 ? A.mainAisle : manual ? Math.max(2.0, aisle) : Math.max(aisle, 3.0);
  const crossW = A.crossW > 0 ? A.crossW : manual ? Math.max(1.2, aisle) : mainW;
  const pD = probe(R.type, { ...R.params, doubleRow: true }), pS = probe(R.type, { ...R.params, doubleRow: false });
  const front = A.front === 'auto' ? frontSide(objects, H) : A.front;
  const obs = obstacles(objects, A, hall);
  const g = A.wallGap, vz = A.vorzone;
  const reg = { x0: H.x0 + g, x1: H.x1 - g, z0: H.z0 + g, z1: H.z1 - g };
  if (vz > 0) { if (front === 'z0') reg.z0 = H.z0 + vz; if (front === 'z1') reg.z1 = H.z1 - vz; if (front === 'x0') reg.x0 = H.x0 + vz; if (front === 'x1') reg.x1 = H.x1 - vz; }
  const lx = H.x1 - H.x0, lz = H.z1 - H.z0;
  const orients = A.orient === 'auto' ? ['x', 'z'] : A.orient === 'längs' ? [lx >= lz ? 'x' : 'z'] : [lx >= lz ? 'z' : 'x'];
  let best = null;
  for (const along of orients) {
    const U = along === 'x' ? [reg.x0, reg.x1] : [reg.z0, reg.z1], V = along === 'x' ? [reg.z0, reg.z1] : [reg.x0, reg.x1];
    const frontOnU = (along === 'x' && (front === 'x0' || front === 'x1')) || (along === 'z' && (front === 'z0' || front === 'z1'));
    const frontAt0 = front === 'x0' || front === 'z0';
    // Hauptgänge an den Stirnseiten (zur Vorzone hin übernimmt die Vorzone den Gang)
    let u0 = U[0], u1 = U[1];
    if (frontOnU) { if (vz <= 0) { if (frontAt0) u0 += mainW; else u1 -= mainW; } if (A.bothEnds) { if (frontAt0) u1 -= mainW; else u0 += mainW; } }
    else { u0 += mainW; if (A.bothEnds) u1 -= mainW; }
    const Lu = u1 - u0; if (Lu < pS.base + pS.pitch) continue;
    const nSeg = A.crossEvery > 0 ? Math.max(1, Math.ceil((Lu + crossW) / (A.crossEvery + crossW))) : 1;
    const segL = (Lu - (nSeg - 1) * crossW) / nSeg;
    const segs = []; for (let i = 0; i < nSeg; i++) segs.push(u0 + i * (segL + crossW));
    const pat = crossPattern(V[1] - V[0], pS.d, pD.d, aisle, A.singles);
    if (!pat) continue;
    const slack = V[1] - V[0] - pat.width, steps = Math.min(40, Math.max(0, Math.floor(slack / 0.1)));
    for (let si = 0; si <= steps; si++) {
      const shift = steps ? slack * si / steps : 0;
      const racks = []; let cut = 0;
      for (const row of pat.rows) {
        const P = row.double ? pD : pS, va = V[0] + shift + row.v0, vb = V[0] + shift + row.v1;
        for (const us of segs) {
          const nb = Math.floor((segL - P.base) / P.pitch + 1e-6); if (nb < 1) continue;
          const ok = [];
          for (let k = 0; k < nb; k++) {
            const ua = us + k * P.pitch, ub = ua + P.pitch + P.base;
            const r = along === 'x' ? { x0: ua, x1: ub, z0: va, z1: vb } : { x0: va, x1: vb, z0: ua, z1: ub };
            const inside = [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]].every(([x, z]) => pointInPoly(x, z, poly));
            const hit = inside && obs.some(o => o.x0 < r.x1 - 0.02 && o.x1 > r.x0 + 0.02 && o.z0 < r.z1 - 0.02 && o.z1 > r.z0 + 0.02);
            ok.push(inside && !hit); if (!inside || hit) cut++;
          }
          for (let k = 0; k < nb;) {
            if (!ok[k]) { k++; continue; }
            let e = k; while (e + 1 < nb && ok[e + 1]) e++;
            const n = e - k + 1, ua = us + k * P.pitch, len = n * P.pitch + P.base, uc = ua + len / 2, vc = (va + vb) / 2;
            const dist = frontOnU ? (frontAt0 ? uc - U[0] : U[1] - uc) : (frontAt0 ? vc - V[0] : V[1] - vc);
            racks.push({ type: R.type, params: { ...R.params, bays: n, doubleRow: row.double }, x: along === 'x' ? uc : vc, z: along === 'x' ? vc : uc, rotY: along === 'x' ? 0 : Math.PI / 2,
              n, places: n * P.perBay, shelves: n * P.shelvesPerBay, dist, len, along, dW: P.d, frontOnU });
            k = e + 1;
          }
        }
      }
      const places = racks.reduce((s, r) => s + r.places, 0), shelves = racks.reduce((s, r) => s + r.shelves, 0);
      const score = R.type === 'shelf' ? shelves : places;
      if (!best || score > best.score + 1e-6) best = { score, racks, places, shelves, along, pat, segs, segL, cut };
    }
  }
  if (!best || !best.racks.length) return { err: 'Die Halle ist für dieses Regal mit diesem Fahrzeug zu klein (Gänge, Vorzone und Wandabstand abziehen).' };
  const capPlaces = best.places, capShelves = best.shelves, cap = R.type === 'shelf' ? capShelves : capPlaces;
  // Bedarf: nur so viele Felder wie nötig, von der Vorzone aus nach hinten
  let racks = best.racks.slice().sort((a, b) => a.dist - b.dist);
  const need = +A.target || 0;
  if (need > 0) {
    const out = []; let have = 0;
    for (const r of racks) {
      if (have >= need) break;
      const val = R.type === 'shelf' ? r.shelves : r.places, per = val / r.n, rest = need - have;
      if (val <= rest) { out.push(r); have += val; continue; }
      const n = Math.max(1, Math.ceil(rest / per)), P = r.params.doubleRow ? pD : pS, len = n * P.pitch + P.base, d = (r.len - len) / 2;
      const toward = r.frontOnU ? ((front === 'x0' || front === 'z0') ? -1 : 1) : -1; // gekürztes Regal zur Vorzone hin
      const nr = { ...r, params: { ...r.params, bays: n }, n, len, places: n * (r.places / r.n), shelves: n * (r.shelves / r.n) };
      if (r.along === 'x') nr.x = r.x + toward * d; else nr.z = r.z + toward * d;
      out.push(nr); have += per * n;
    }
    racks = out;
  }
  const places = racks.reduce((s, r) => s + r.places, 0), shelves = racks.reduce((s, r) => s + r.shelves, 0);
  let zone = null;
  if (vz > 0) {
    const zr = front === 'z0' ? { x0: H.x0 + g, x1: H.x1 - g, z0: H.z0 + 0.2, z1: H.z0 + vz - 0.5 } : front === 'z1' ? { x0: H.x0 + g, x1: H.x1 - g, z0: H.z1 - vz + 0.5, z1: H.z1 - 0.2 }
      : front === 'x0' ? { x0: H.x0 + 0.2, x1: H.x0 + vz - 0.5, z0: H.z0 + g, z1: H.z1 - g } : { x0: H.x1 - vz + 0.5, x1: H.x1 - 0.2, z0: H.z0 + g, z1: H.z1 - g };
    const horiz = front === 'z0' || front === 'z1';
    zone = { type: 'zone', params: { kind: 'Bereitstellung', label: 'Vorzone / Bereitstellung', width: Math.floor((horiz ? zr.x1 - zr.x0 : zr.z1 - zr.z0) * 2) / 2, depth: Math.floor((horiz ? zr.z1 - zr.z0 : zr.x1 - zr.x0) * 2) / 2 },
      x: (zr.x0 + zr.x1) / 2, z: (zr.z0 + zr.z1) / 2, rotY: horiz ? 0 : Math.PI / 2, rect: zr };
  }
  const area = hall.info.area;
  const notes = [R.note, 'Selektive Regale mit direktem Zugriff auf jede Einheit – für FIFO, FEFO und LIFO ohne Kanalverlust geeignet', manual ? `Gangbreite ${f2(aisle)} m für manuelle Bedienung (ASR A1.8)` : `Arbeitsgang ${f2(aisle)} m (Ast ${f2(+veh.params.ast)} m + ${f2(A.aisleExtra)} m), Hauptgang ${f2(mainW)} m`,
    best.segs.length > 1 ? `${best.segs.length - 1} Quergang/Quergänge à ${f2(crossW)} m (Regalzeilen max. ${f2(best.segL)} m)` : `keine Quergänge (Regalzeilen ${f2(best.segL)} m)`,
    best.cut ? `${best.cut} Felder wegen Stützen, Türen, Wegen oder Flächen ausgelassen` : '',
    need > 0 && cap < need ? `Bedarf ${f0(need)} nicht erreichbar – maximal ${f0(cap)} in dieser Halle` : ''].filter(Boolean);
  return { racks, places, shelves, cap, need, along: best.along, front, aisle, mainW, crossW, nAisles: best.pat.aisles, rows: best.pat.nRows,
    rack: R, veh, zone, notes, area, ppm2: area ? places / area : 0, hall, obs, short: need > 0 && cap < need };
}

// Draufsicht als SVG (Vorschau im Dialog)
export function layoutSVG(res, objects, w = 560) {
  const hall = res.hall, H = rect(hall), pad = 1.5, W = H.x1 - H.x0 + 2 * pad, D = H.z1 - H.z0 + 2 * pad, s = w / W, h = Math.round(D * s);
  const X = x => ((x - H.x0 + pad) * s).toFixed(1), Z = z => ((z - H.z0 + pad) * s).toFixed(1);
  const rc = (r, cls) => `<rect class="${cls}" x="${X(r.x0)}" y="${Z(r.z0)}" width="${((r.x1 - r.x0) * s).toFixed(1)}" height="${((r.z1 - r.z0) * s).toFixed(1)}"/>`;
  const poly = hall.info.poly.map(q => `${X(q.x + hall.x)},${Z(q.z + hall.z)}`).join(' ');
  const out = [`<svg class="alSvg" viewBox="0 0 ${w} ${h}" width="100%" xmlns="http://www.w3.org/2000/svg"><polygon class="alHall" points="${poly}"/>`];
  if (res.zone) out.push(rc(res.zone.rect, 'alZone'));
  for (const o of res.obs) out.push(rc(o, o.why === 'Stütze' ? 'alCol' : 'alObs'));
  for (const r of res.racks) {
    const hu = r.len / 2, hv = r.dW / 2;
    out.push(rc(r.along === 'x' ? { x0: r.x - hu, x1: r.x + hu, z0: r.z - hv, z1: r.z + hv } : { x0: r.x - hv, x1: r.x + hv, z0: r.z - hu, z1: r.z + hu }, 'alRack'));
  }
  for (const gt of objects.filter(o => o.type === 'gate')) out.push(`<circle class="alGate" cx="${X(gt.x)}" cy="${Z(gt.z)}" r="${Math.max(2.5, 1.2 * s).toFixed(1)}"/>`);
  out.push('</svg>');
  return out.join('');
}

export function autoDialogHTML(A, objects, res, alts) {
  const vehs = objects.filter(o => o.info.kind === 'vehicle');
  const opt = (v, l, cur) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`;
  const num = (k, l, min, max, step, title = '') => `<label class="f" ${title ? `title="${title}"` : ''}><span>${l}</span><input type="number" data-a="${k}" value="${A[k]}" min="${min}" max="${max}" step="${step}"></label>`;
  const chk = (k, l) => `<label class="chk1"><input type="checkbox" data-a="${k}" ${A[k] ? 'checked' : ''}> ${l}</label>`;
  const pallet = A.rack === 'pallet';
  const kpi = res && !res.err ? `<div class="kpiRow"><div><b>${f0(pallet ? res.places : res.shelves)}</b><span>${pallet ? 'Palettenstellplätze' : 'Fachböden'}${res.need ? ` (Bedarf ${f0(res.need)})` : ''}</span></div>
      <div><b>${res.racks.length}</b><span>Regale in ${res.rows} Reihen</span></div><div><b>${f2(res.aisle)} m</b><span>Arbeitsgang</span></div>
      <div><b>${res.rack.params.levels}</b><span>${pallet ? 'Ebenen' : 'Fachböden je Feld'}</span></div><div><b>${f2(res.ppm2)}</b><span>Stellplätze je m² Halle</span></div></div>
      <ul class="alNotes">${res.notes.map(n => `<li>${n}</li>`).join('')}</ul>` : res ? `<p class="alErr">${res.err}</p>` : '';
  const altT = alts && alts.length ? `<h3>Alternativen mit anderen Fahrzeugen</h3><table class="pkT"><tr><th>Fahrzeug</th><th class="num">Gang</th><th class="num">Ebenen</th><th class="num">${pallet ? 'Stellplätze max.' : 'Fachböden max.'}</th><th class="num">Regale</th><th></th></tr>
      ${alts.map((a, i) => `<tr class="${a.cur ? 'sel' : ''}"><td>${a.label}</td><td class="num">${a.res.err ? '–' : f2(a.res.aisle) + ' m'}</td><td class="num">${a.res.err ? '–' : a.res.rack.params.levels}</td><td class="num"><b>${a.res.err ? '–' : f0(a.res.cap)}</b></td><td class="num">${a.res.err ? '–' : a.res.racks.length}</td><td>${a.cur ? '' : `<button type="button" data-alt="${i}">wählen</button>`}</td></tr>`).join('')}</table>
      <div class="dlgBtns" style="justify-content:flex-start"><button type="button" id="alVars" title="Für jedes Fahrzeug eine Layoutvariante anlegen (Auswertung → Varianten)">Alle als Varianten anlegen und vergleichen</button></div>` : '';
  return `<h2>Auto-Layout</h2><p class="muted">Erzeugt Regalreihen, Arbeitsgänge, Hauptgänge, Quergänge und Vorzone aus Bedarf, Fahrzeug und Halle. Stützen, Türen (mit 1,5 m Vorfläche),
  Wege und Flächen bleiben frei. Das Ergebnis danach wie gewohnt prüfen und von Hand verfeinern.</p>
  <div class="alGrid"><div class="alForm">
    <h3>Bedarf</h3>
    <label class="f"><span>Regalart</span><select data-a="rack">${Object.entries(AUTO_RACKS).map(([k, l]) => opt(k, l, A.rack)).join('')}</select></label>
    ${num('target', pallet ? 'Stellplatzbedarf (0 = Halle füllen)' : 'Fachböden-Bedarf (0 = Halle füllen)', 0, 200000, 10)}
    <label class="f"><span>Fahrzeug</span><select data-a="vehicle">${vehs.map(v => opt(v.id, `Im Plan: ${v.name}${v.params.model ? ' – ' + v.params.model : ''}`, A.vehicle)).join('')}${AUTO_VEHICLES.map(t => opt(t, CATALOG[t].label + ' (Standardwerte)', A.vehicle)).join('')}</select></label>
    ${pallet ? `<label class="f"><span>Ladungsträger</span><select data-a="palletType">${Object.keys(PALLET_TYPES).map(k => opt(k, k, A.palletType)).join('')}</select></label>
      ${num('loadHeight', 'Höhe Ladeeinheit [m]', 0.3, 2.5, 0.05)}${num('loadWeight', 'Gewicht je Ladeeinheit [kg]', 50, 2000, 50)}${num('maxLevels', 'max. Ebenen (0 = automatisch)', 0, 15, 1)}`
      : `${num('shelfBay', 'Feldbreite [m]', 0.6, 1.5, 0.05)}${num('shelfDepth', 'Fachtiefe [m]', 0.3, 1.0, 0.05)}${num('shelfHeight', 'Höhe [m]', 1, 6, 0.1)}${num('shelfLevels', 'Fachböden', 2, 14, 1)}${num('manualAisle', 'Gangbreite manuell [m]', 0.9, 4, 0.05)}`}
    <h3>Anordnung</h3>
    <label class="f"><span>Ausrichtung der Reihen</span><select data-a="orient">${opt('auto', 'automatisch (meiste Plätze)', A.orient)}${opt('längs', 'längs zur Halle', A.orient)}${opt('quer', 'quer zur Halle', A.orient)}</select></label>
    <label class="f"><span>Vorzone an</span><select data-a="front">${[['auto', 'Torseite (automatisch)'], ['z1', 'Südseite (unten in der Draufsicht)'], ['z0', 'Nordseite (oben)'], ['x0', 'Westseite (links)'], ['x1', 'Ostseite (rechts)']].map(([k, l]) => opt(k, l, A.front)).join('')}</select></label>
    ${num('vorzone', 'Tiefe Vorzone [m]', 0, 60, 0.5)}${num('mainAisle', 'Hauptgang [m] (0 = automatisch)', 0, 10, 0.1)}${num('crossEvery', 'Quergang alle … m (0 = keiner)', 0, 200, 1, 'Quergänge verkürzen Flucht- und Fahrwege (ASR A2.3)')}
    ${num('crossW', 'Quergangbreite [m] (0 = automatisch)', 0, 10, 0.1)}${num('wallGap', 'Abstand zur Wand [m]', 0, 3, 0.05)}${num('aisleExtra', 'Zuschlag Arbeitsgang [m]', 0, 1, 0.05)}
    ${chk('singles', 'Einzelreihen an den Wänden')}${chk('bothEnds', 'Hauptgang an beiden Stirnseiten')}
    <h3>Übernahme</h3>${chk('replace', 'vorhandene Regale ersetzen')}${chk('addVehicle', 'Fahrzeug ergänzen, falls keins in den Gang passt')}${chk('addZone', 'Vorzone als Fläche anlegen')}
  </div><div class="alPrev">${res && !res.err ? layoutSVG(res, objects) : ''}${kpi}${altT}</div></div>
  <div class="dlgBtns"><button value="x">Abbrechen</button><button type="button" class="accent" id="alApply" ${res && !res.err ? '' : 'disabled'}>Layout übernehmen</button></div>`;
}
