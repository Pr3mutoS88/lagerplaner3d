// Weitere Lagersysteme (Stand der Technik 2026): Kompaktlager, automatische Lager, Bühnen, Sonderregale, Fördertechnik.
// Alle parametrisch; Ursprung = Mitte der Grundfläche, X = Länge (Front), +Z = Bedienseite.
import * as THREE from 'three';
import { CATALOG, Batch, materials, mat, rng, pallet, palletLoad, palletRow, CARGO_COLORS, BIN_COLORS, floorText } from './models.js';

const sel = (k, l, opts) => [k, l, 'sel', opts];
const num = (k, l, a, b, s) => [k, l, 'num', a, b, s];
const int = (k, l, a, b) => [k, l, 'int', a, b];
const bool = (k, l) => [k, l, 'bool'];
const grp = l => ['#', l];

// ------------------------------------------------------------------ Kanalregale (Einfahr, Einschub, Durchlauf, Shuttle)
// Gemeinsamer Aufbau: Kanäle nebeneinander (X), Tiefe in Paletten (Z), Ebenen übereinander.
function laneRack(p, seed, style) {
  const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
  const across = style === 'drivein' || style === 'shuttle';         // Palette quer (1200 quer zum Kanal)
  const palW = across ? 1.2 : 0.8, palL = across ? 0.8 : 1.2;
  const pitch = palL + (style === 'flow' || style === 'pushback' ? 0.06 : 0.05);
  const laneW = p.laneWidth, uw = 0.1;
  const L = p.lanes * (laneW + uw) + uw, D = p.depth * pitch + 0.25;
  const H = p.height, lh = H / p.levels, loadH = Math.max(0.3, p.loadHeight || 1.2);
  const incline = style === 'flow' ? 0.04 : style === 'pushback' ? 0.03 : 0;   // Gefälle zur Entnahmeseite
  const frames = Math.max(2, Math.round(D / 1.35) + 1);
  // Stützen an allen Kanalgrenzen, über die Tiefe verteilt
  for (let i = 0; i <= p.lanes; i++) {
    const x = -L / 2 + uw / 2 + i * (laneW + uw);
    for (let k = 0; k < frames; k++) {
      const z = -D / 2 + 0.05 + k * (D - 0.1) / (frames - 1);
      b.box(m.upright, uw, H, 0.08, x, H / 2, z);
    }
    for (let k = 0; k < frames - 1; k++) { // Längsverband
      const z0 = -D / 2 + 0.05 + k * (D - 0.1) / (frames - 1), z1 = z0 + (D - 0.1) / (frames - 1);
      b.strut(m.upright, 0.03, new THREE.Vector3(x, 0.2, z0), new THREE.Vector3(x, Math.min(H, 2.5), z1));
    }
  }
  let places = 0;
  for (let lv = 0; lv < p.levels; lv++) {
    const y0 = lv * lh;
    for (let i = 0; i < p.lanes; i++) {
      const xc = -L / 2 + uw + laneW / 2 + i * (laneW + uw);
      if (lv > 0) {
        if (style === 'drivein') for (const s of [-1, 1]) b.box(m.beam, 0.08, 0.06, D, xc + s * (laneW / 2 - 0.04), y0 - 0.03, 0); // Auflageschienen
        else if (style === 'shuttle') for (const s of [-1, 1]) b.box(m.galv, 0.12, 0.08, D, xc + s * (palW / 2 - 0.12), y0 - 0.04, 0); // Shuttle-Profilschienen
        else {
          for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) b.box(m.beam, laneW, 0.12, 0.05, xc, y0 - 0.06 + (z > 0 ? 0 : incline * D), z);
          if (style === 'flow') for (const s of [-1, 1]) { // Rollenbahnen
            const tx = xc + s * 0.28, n = Math.floor(D / 0.18);
            b.box(m.galv, 0.06, 0.05, D, tx, y0 + incline * D / 2 - 0.02, 0, -Math.atan(incline), 0, 0);
            for (let k = 0; k < n; k++) { const z = -D / 2 + 0.1 + k * 0.18; b.cyl(m.chrome, 0.025, 0.12, tx, y0 + 0.02 + incline * (D / 2 - z), z, 0, 0, Math.PI / 2); }
          } else for (const s of [-1, 1]) b.box(m.galv, 0.08, 0.1, D, xc + s * 0.3, y0 + incline * D / 2 - 0.04, 0, -Math.atan(incline), 0, 0);
        }
      } else if (style === 'flow' || style === 'pushback' || style === 'shuttle') {
        // Bodenebene: bei Durchlauf/Einschub/Shuttle ebenfalls auf Bahnen
        if (style === 'shuttle') for (const s of [-1, 1]) b.box(m.galv, 0.12, 0.08, D, xc + s * (palW / 2 - 0.12), 0.25, 0);
      }
      const baseY = lv === 0 ? (style === 'shuttle' ? 0.29 : style === 'flow' || style === 'pushback' ? 0.0 : 0) : y0;
      const fill = p.fill ?? 0.8;
      for (let k = 0; k < p.depth; k++) {
        places++;
        if (r() > fill) continue;
        const z = D / 2 - 0.15 - palL / 2 - k * pitch;
        const y = baseY + incline * (D / 2 - z);
        if (style === 'pushback' && lv > 0) b.box(m.dark, palW - 0.1, 0.05, palL - 0.05, xc, y + 0.02, z); // Einschubwagen
        pallet(b, m, xc, y + (style === 'pushback' && lv > 0 ? 0.05 : 0), z, palW, palL);
        palletLoad(b, m, r, xc, y + (style === 'pushback' && lv > 0 ? 0.05 : 0), z, Math.min(loadH, lh - 0.25) - 0.144, palW, palL);
      }
    }
    // Querverbindungen oben
  }
  for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) b.box(m.upright, L, 0.12, 0.06, 0, H - 0.06, z);
  if (style === 'drivein' && p.mode !== 'Durchfahrregal (FIFO)') for (let i = 0; i <= p.lanes; i++) b.strut(m.upright, 0.03, new THREE.Vector3(-L / 2 + i * (laneW + uw), 0.2, -D / 2 + 0.02), new THREE.Vector3(-L / 2 + Math.min(i + 1, p.lanes) * (laneW + uw), H - 0.2, -D / 2 + 0.02));
  if (style === 'shuttle') { // einige Shuttles in den Kanälen
    const sm = mat('shuttleY', { color: 0xf3c010, roughness: 0.45, metalness: 0.2 });
    for (let i = 0; i < Math.min(p.lanes, Math.ceil(p.lanes / 3)); i++) {
      const xc = -L / 2 + uw + laneW / 2 + (i * 3) * (laneW + uw), lv = Math.min(p.levels - 1, i % p.levels), y = lv === 0 ? 0.29 : lv * lh;
      b.box(sm, palW - 0.2, 0.16, 1.0, xc, y - 0.02, D / 2 - 0.9); b.box(m.red, 0.12, 0.05, 0.05, xc, y + 0.08, D / 2 - 0.38);
    }
  }
  for (const s of [-1, 1]) b.box(m.yellow, 0.1, 0.4, D + 0.1, s * (L / 2 + 0.1), 0.2, 0); // Anfahrschutz
  if (style === 'drivein' || style === 'shuttle') for (let i = 0; i <= p.lanes; i++) b.box(m.yellow, 0.12, 0.4, 0.12, -L / 2 + uw / 2 + i * (laneW + uw), 0.2, D / 2 - 0.02); // Stützenschutz an Einfahrt
  b.build(g);
  const fifo = style === 'flow' || (style === 'drivein' && p.mode === 'Durchfahrregal (FIFO)') || (style === 'shuttle' && p.mode === 'FIFO (beidseitig)');
  if (fifo) { // Bodenbeschriftung der FIFO-Seiten
    const swap = p.feedSide === 'Vorderseite';
    for (const [txt, sz, col] of [['Beschickung (FIFO)', swap ? 1 : -1, 0x2e7dd1], ['Entnahme (FIFO)', swap ? -1 : 1, 0x2e9e5b]]) {
      const t = floorText(txt, col, Math.min(L * 0.8, 4.5), 0.55); t.position.set(0, 0.012, sz * (D / 2 + 0.55)); if (sz < 0) t.rotation.z = Math.PI; g.add(t);
    }
  }
  return { group: g, info: { kind: 'rack', places, height: H, topLevel: (p.levels - 1) * lh, loadTop: (p.levels - 1) * lh + loadH, compact: true, fifo, footprint: { w: L + 0.3, d: D } } };
}

const laneSchema = (extra = []) => [
  grp('Maße'), int('lanes', 'Kanäle nebeneinander', 1, 60), int('depth', 'Kanaltiefe [Paletten]', 2, 40), num('laneWidth', 'Kanalbreite lichte [m]', 0.9, 2.0, 0.05),
  num('height', 'Höhe [m]', 1.5, 30, 0.1), int('levels', 'Lagerebenen (inkl. Boden)', 1, 12), ...extra,
  grp('Ladeeinheit & Darstellung'), num('loadHeight', 'Höhe Ladeeinheit inkl. Palette [m]', 0.3, 2.5, 0.05), int('loadWeight', 'Gewicht je Ladeeinheit [kg]', 50, 2000), num('fill', 'Belegungsgrad', 0, 1, 0.05),
];

Object.assign(CATALOG, {
  drivein: {
    label: 'Einfahr-/Durchfahrregal', group: 'regal', icon: '▦',
    defaults: { lanes: 6, depth: 6, laneWidth: 1.45, height: 6.5, levels: 4, mode: 'Einfahrregal (LIFO)', loadHeight: 1.2, loadWeight: 1000, fill: 0.8 },
    schema: laneSchema([sel('mode', 'Bauart', ['Einfahrregal (LIFO)', 'Durchfahrregal (FIFO)'])]),
    build(p, seed) { return laneRack(p, seed, 'drivein'); },
  },
  pushback: {
    label: 'Einschubregal (Push-back)', group: 'regal', icon: '▤',
    defaults: { lanes: 5, depth: 4, laneWidth: 1.0, height: 6.0, levels: 4, loadHeight: 1.2, loadWeight: 1000, fill: 0.85 },
    schema: laneSchema(),
    build(p, seed) { return laneRack(p, seed, 'pushback'); },
  },
  flowrack: {
    label: 'Paletten-Durchlaufregal', group: 'regal', icon: '⇶',
    defaults: { lanes: 5, depth: 8, laneWidth: 1.0, height: 6.0, levels: 4, loadHeight: 1.2, loadWeight: 1000, fill: 0.85 },
    schema: laneSchema(),
    build(p, seed) { return laneRack(p, seed, 'flow'); },
  },
  shuttle: {
    label: 'Kanallager mit Palettenshuttle', group: 'regal', icon: '⇉',
    defaults: { lanes: 8, depth: 15, laneWidth: 1.45, height: 9.0, levels: 6, mode: 'LIFO (einseitig)', loadHeight: 1.2, loadWeight: 1000, fill: 0.8 },
    schema: laneSchema([sel('mode', 'Betrieb', ['LIFO (einseitig)', 'FIFO (beidseitig)'])]),
    build(p, seed) { return laneRack(p, seed, 'shuttle'); },
  },

  // ---------------------------------------------------------------- Behälter-Durchlaufregal (Kommissionierung)
  cartonflow: {
    label: 'Behälter-Durchlaufregal', group: 'regal', icon: '⇶',
    defaults: { bays: 4, bayWidth: 1.35, depth: 2.4, height: 2.2, levels: 4, fill: 0.9 },
    schema: [grp('Maße'), int('bays', 'Felder', 1, 40), num('bayWidth', 'Feldbreite [m]', 0.8, 2.7, 0.05), num('depth', 'Tiefe [m]', 0.8, 6, 0.1), num('height', 'Höhe [m]', 1.2, 3.0, 0.1), int('levels', 'Durchlaufebenen', 2, 8), grp('Darstellung'), num('fill', 'Belegungsgrad', 0, 1, 0.05)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const uw = 0.06, L = p.bays * p.bayWidth + (p.bays + 1) * uw, D = p.depth, slope = 0.12;
      for (let i = 0; i <= p.bays; i++) { const x = -L / 2 + uw / 2 + i * (p.bayWidth + uw); for (const z of [-D / 2, D / 2]) b.box(m.grey, uw, p.height + (z < 0 ? 0.3 : 0), uw, x, (p.height + (z < 0 ? 0.3 : 0)) / 2, z); }
      let bins = 0;
      for (let i = 0; i < p.bays; i++) {
        const x0 = -L / 2 + uw + i * (p.bayWidth + uw);
        for (let k = 0; k < p.levels; k++) {
          const yf = 0.35 + k * (p.height - 0.5) / p.levels, yb = yf + slope * D;
          const ang = Math.atan2(yb - yf, D), ym = (yf + yb) / 2;
          b.box(m.galv, p.bayWidth, 0.03, Math.hypot(D, yb - yf), x0 + p.bayWidth / 2, ym, 0, ang, 0, 0);
          const nb = Math.floor(p.bayWidth / 0.42), nd = Math.floor(D / 0.62);
          for (let a = 0; a < nb; a++) for (let c = 0; c < nd; c++) {
            bins++; if (r() > p.fill) continue;
            const z = D / 2 - 0.32 - c * 0.62, y = yf + slope * (D / 2 - z) + 0.12;
            b.box(m.cargo, 0.38, 0.22, 0.58, x0 + 0.21 + a * 0.42, y, z, ang, 0, 0, BIN_COLORS[Math.floor(r() * BIN_COLORS.length)]);
          }
        }
      }
      b.build(g);
      return { group: g, info: { kind: 'rack', manual: true, bins, places: 0, shelves: p.bays * p.levels, height: p.height + 0.3, topLevel: p.height, footprint: { w: L, d: D + 0.1 } } };
    },
  },

  // ---------------------------------------------------------------- Automatisches Hochregallager (HRL) mit Regalbediengeräten
  hrl: {
    label: 'Automatisches Hochregallager (RBG)', group: 'auto', icon: '▥',
    defaults: { aisles: 2, bays: 20, palletsPerBay: 1, height: 22, levels: 14, deep: 'einfachtief', loadHeight: 1.3, loadWeight: 1000, fill: 0.85, ipoint: true },
    schema: [grp('Maße'), int('aisles', 'Gassen', 1, 20), int('bays', 'Fächer je Regalzeile', 2, 120), int('palletsPerBay', 'Paletten je Fach', 1, 3),
      num('height', 'Höhe [m]', 6, 50, 0.5), int('levels', 'Lagerebenen', 2, 40), sel('deep', 'Lagertiefe', ['einfachtief', 'doppeltief']),
      grp('Ladeeinheit & Ausstattung'), num('loadHeight', 'Höhe Ladeeinheit [m]', 0.5, 2.5, 0.05), int('loadWeight', 'Gewicht je Ladeeinheit [kg]', 50, 2000), bool('ipoint', 'I-Punkt mit Fördertechnik'), num('fill', 'Belegungsgrad', 0, 1, 0.05)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const bayW = p.palletsPerBay * 0.875 + 0.075, aisleW = 1.55, D = 1.1, dd = p.deep === 'doppeltief' ? 2 : 1;
      const rowD = dd * D + (dd - 1) * 0.1;
      const sub = { bays: p.bays, bayWidth: bayW, depth: D, height: p.height, levels: p.levels, pallets: true, fill: p.fill, loadHeight: p.loadHeight, protection: false };
      let places = 0, L = 0, top = 0;
      const nRows = p.aisles + 1; // Regalzeilen: außen einfach, innen Rücken an Rücken
      let z = 0; const zs = [];
      for (let i = 0; i < nRows; i++) {
        const twoSided = i > 0 && i < nRows - 1;
        const rd = twoSided ? 2 * rowD + 0.2 : rowD;
        zs.push({ z: z + rd / 2, rd, twoSided }); z += rd + (i < nRows - 1 ? aisleW : 0);
      }
      const total = z;
      for (const row of zs) {
        const z0 = row.z - total / 2;
        const sides = row.twoSided ? [-1, 1] : [row === zs[0] ? 1 : -1];
        for (const s of sides) for (let k = 0; k < dd; k++) {
          const off = row.twoSided ? s * (0.1 + D / 2 + k * (D + 0.1)) : s * (row.rd / 2 - D / 2 - k * (D + 0.1));
          const res = palletRow(b, m, sub, z0 + off, r); places += res.places; L = res.L; top = res.topBeam;
        }
      }
      // RBG je Gasse: Fahrschiene, Kopfschiene, Mast, Hubwagen mit Teleskopgabel
      const rbgM = mat('rbg', { color: 0xf3c010, roughness: 0.45, metalness: 0.25 });
      for (let a = 0; a < p.aisles; a++) {
        const za = zs[a].z + zs[a].rd / 2 + aisleW / 2 - total / 2;
        b.box(m.dark, L + 6, 0.12, 0.12, 2.5, 0.06, za); b.box(m.dark, L + 6, 0.12, 0.12, 2.5, p.height + 0.4, za);
        const xr = -L / 2 + (0.2 + 0.6 * r()) * L;
        b.box(rbgM, 0.35, p.height + 0.5, 0.5, xr, (p.height + 0.5) / 2, za); b.box(rbgM, 2.2, 0.5, 0.8, xr, 0.35, za); b.box(rbgM, 1.6, 0.3, 0.6, xr, p.height + 0.55, za);
        const yc = (0.3 + 0.5 * r()) * p.height;
        b.box(m.grey, 1.4, 0.25, 1.3, xr + 0.9, yc, za); b.box(m.dark, 0.6, 0.6, 0.6, xr - 0.6, 0.9, za); // Hubwagen, Schaltschrank
        if (p.ipoint) { b.box(m.galv, 6, 0.5, 1.3, L / 2 + 3.5, 0.5, za); b.box(m.dark, 6, 0.06, 1.35, L / 2 + 3.5, 0.78, za); }
      }
      b.build(g);
      return { group: g, info: { kind: 'rack', automated: true, places, height: p.height, topLevel: top, loadTop: top + p.loadHeight, footprint: { w: L + (p.ipoint ? 13 : 6), d: total } } };
    },
  },

  // ---------------------------------------------------------------- Automatisches Kleinteilelager (AKL) mit Shuttles oder Miniload-RBG
  akl: {
    label: 'Automatisches Kleinteilelager (AKL)', group: 'auto', icon: '▤',
    defaults: { aisles: 3, length: 30, height: 10, levels: 24, tech: 'Shuttle je Ebene', deep: 'doppeltief', fill: 0.85 },
    schema: [grp('Maße'), int('aisles', 'Gassen', 1, 20), num('length', 'Länge [m]', 5, 150, 0.5), num('height', 'Höhe [m]', 2.5, 25, 0.1), int('levels', 'Behälterebenen', 4, 60),
      sel('deep', 'Lagertiefe', ['einfachtief', 'doppeltief']), sel('tech', 'Bediengerät', ['Shuttle je Ebene', 'Miniload-RBG']), grp('Darstellung'), num('fill', 'Belegungsgrad', 0, 1, 0.05)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const binL = 0.6, binW = 0.4, binH = Math.min(0.32, (p.height - 0.4) / p.levels - 0.05), lh = (p.height - 0.4) / p.levels;
      const dd = p.deep === 'doppeltief' ? 2 : 1, rowD = dd * (binL + 0.05) + 0.05, aisleW = 0.95;
      const nx = Math.floor(p.length / (binW + 0.05)), L = nx * (binW + 0.05) + 0.1;
      const total = p.aisles * (2 * rowD + aisleW);
      let bins = 0;
      for (let a = 0; a < p.aisles; a++) {
        const za = -total / 2 + a * (2 * rowD + aisleW) + rowD + aisleW / 2;
        for (const s of [-1, 1]) {
          const zr = za + s * (aisleW / 2 + rowD / 2);
          for (let i = 0; i <= nx; i += 4) b.box(m.galv, 0.05, p.height, rowD, -L / 2 + i * (binW + 0.05), p.height / 2, zr);
          for (let k = 0; k < p.levels; k++) {
            const y = 0.3 + k * lh;
            b.box(m.galv, L, 0.025, rowD, 0, y, zr);
            for (let i = 0; i < nx; i++) for (let d = 0; d < dd; d++) {
              bins++; if (r() > p.fill) continue;
              b.box(m.cargo, binW - 0.02, binH, binL - 0.02, -L / 2 + 0.05 + (binW + 0.05) * (i + 0.5), y + binH / 2 + 0.015, zr + s * (-rowD / 2 + 0.05 + (binL + 0.05) * (d + 0.5)), 0, 0, 0, BIN_COLORS[(i + k) % 2 ? 0 : Math.floor(r() * BIN_COLORS.length)]);
            }
          }
        }
        const sm = mat('shuttleY', { color: 0xf3c010, roughness: 0.45, metalness: 0.2 });
        if (p.tech === 'Shuttle je Ebene') for (let k = 0; k < p.levels; k += 3) b.box(sm, 0.7, 0.18, 0.8, -L / 2 + r() * L, 0.3 + k * lh + 0.1, za);
        else { const xr = -L / 2 + r() * L; b.box(sm, 0.25, p.height, 0.35, xr, p.height / 2, za); b.box(m.grey, 0.8, 0.3, 0.7, xr + 0.5, 0.5 + r() * (p.height - 1), za); }
        b.box(m.dark, 1.2, p.height, 1.2, L / 2 + 0.7, p.height / 2, za); // Heber / Lift
        b.box(m.galv, 4, 0.08, 0.5, L / 2 + 3.2, 0.75, za); // Fördertechnik zum Arbeitsplatz
      }
      b.box(m.grey, 1.6, 1.0, 1.0, L / 2 + 5.6, 0.5, -total / 2 + 1); // Kommissionierarbeitsplatz
      b.build(g);
      return { group: g, info: { kind: 'rack', automated: true, bins, places: 0, height: p.height, topLevel: p.height - lh, footprint: { w: L + 6.5, d: total } } };
    },
  },

  // ---------------------------------------------------------------- Würfellager / Grid-Lager (Behälter gestapelt, Roboter auf dem Raster)
  cube: {
    label: 'Würfellager (Grid mit Robotern)', group: 'auto', icon: '▩',
    defaults: { cols: 24, rows: 16, stack: 16, robots: 8, ports: 3, fill: 0.9 },
    schema: [grp('Maße'), int('cols', 'Rasterfelder Länge', 4, 200), int('rows', 'Rasterfelder Breite', 4, 200), int('stack', 'Behälter je Stapel', 4, 24),
      grp('Ausstattung'), int('robots', 'Roboter', 1, 400), int('ports', 'Arbeitsplätze (Ports)', 1, 60), num('fill', 'Belegungsgrad', 0, 1, 0.05)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const cw = 0.7, cd = 0.5, binH = 0.33, H = p.stack * binH + 0.3, L = p.cols * cw, D = p.rows * cd;
      const alu = mat('alu', { color: 0xd5d9de, metalness: 0.7, roughness: 0.35 });
      for (let i = 0; i <= p.cols; i += 2) for (let k = 0; k <= p.rows; k += 2) b.box(alu, 0.05, H, 0.05, -L / 2 + i * cw, H / 2, -D / 2 + k * cd);
      for (let i = 0; i <= p.cols; i++) b.box(alu, 0.04, 0.06, D, -L / 2 + i * cw, H, 0);
      for (let k = 0; k <= p.rows; k++) b.box(alu, L, 0.06, 0.04, 0, H, -D / 2 + k * cd);
      let bins = 0;
      for (let i = 0; i < p.cols; i++) for (let k = 0; k < p.rows; k++) {
        const n = Math.round(p.stack * Math.min(1, p.fill + (r() - 0.5) * 0.2)); bins += p.stack;
        if (n > 0) b.box(m.cargo, cw - 0.08, n * binH - 0.02, cd - 0.06, -L / 2 + (i + 0.5) * cw, n * binH / 2, -D / 2 + (k + 0.5) * cd, 0, 0, 0, i % 7 === 0 ? 0x2d6fb7 : 0x6b7280);
      }
      const rob = mat('robot', { color: 0xe9ecef, roughness: 0.4, metalness: 0.2 }), robTop = mat('robotTop', { color: 0xd63b2f, roughness: 0.5 });
      for (let i = 0; i < p.robots; i++) { const x = -L / 2 + (Math.floor(r() * p.cols) + 0.5) * cw, z = -D / 2 + (Math.floor(r() * p.rows) + 0.5) * cd; b.box(rob, cw - 0.05, 0.45, cd - 0.03, x, H + 0.28, z); b.box(robTop, cw - 0.15, 0.05, cd - 0.12, x, H + 0.53, z); }
      for (let i = 0; i < p.ports; i++) { const x = -L / 2 + (i + 0.5) * L / p.ports; b.box(m.grey, 1.2, 1.0, 1.0, x, 0.5, D / 2 + 0.6); b.box(m.dark, 1.0, 0.05, 0.8, x, 1.02, D / 2 + 0.55); }
      b.build(g);
      return { group: g, info: { kind: 'rack', automated: true, bins, places: 0, height: H + 0.6, topLevel: H, footprint: { w: L, d: D + 1.2 } } };
    },
  },

  // ---------------------------------------------------------------- Lagerbühne / Regalbühne
  mezzanine: {
    label: 'Lagerbühne / Regalbühne', group: 'bau2', icon: '⊞',
    defaults: { width: 12, depth: 8, deckHeight: 3.2, gridX: 4, gridZ: 4, load: 500, stairs: 'vorne rechts', gate: true, shelvesTop: true, shelvesBelow: false },
    schema: [grp('Maße'), num('width', 'Breite [m]', 3, 60, 0.5), num('depth', 'Tiefe [m]', 2, 40, 0.5), num('deckHeight', 'Höhe Bühnenbelag [m]', 2.2, 6, 0.1),
      num('gridX', 'Stützenraster Breite [m]', 2, 8, 0.5), num('gridZ', 'Stützenraster Tiefe [m]', 2, 8, 0.5), int('load', 'Flächenlast [kg/m²]', 250, 1500),
      grp('Ausstattung'), sel('stairs', 'Treppe', ['vorne rechts', 'vorne links', 'keine']), bool('gate', 'Palettenübergabetor'), bool('shelvesTop', 'Fachbodenregale oben'), bool('shelvesBelow', 'Fachbodenregale unten')],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const W = p.width, D = p.depth, H = p.deckHeight;
      const nx = Math.max(1, Math.round(W / p.gridX)), nz = Math.max(1, Math.round(D / p.gridZ));
      for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) b.box(m.upright, 0.15, H, 0.15, -W / 2 + i * W / nx, H / 2, -D / 2 + k * D / nz);
      for (let i = 0; i <= nx; i++) b.box(m.upright, 0.12, 0.35, D, -W / 2 + i * W / nx, H - 0.2, 0);
      for (let k = 0; k <= nz; k++) b.box(m.upright, W, 0.25, 0.1, 0, H - 0.18, -D / 2 + k * D / nz);
      b.box(mat('grating', { color: 0x9aa1a8, metalness: 0.6, roughness: 0.5 }), W, 0.05, D, 0, H, 0);
      // Geländer (Handlauf, Knieleiste, Fußleiste) an drei Seiten + vorne mit Treppenöffnung
      const rail = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), ang = -Math.atan2(z1 - z0, x1 - x0); for (const y of [0.55, 1.1]) b.box(m.yellow, len, 0.04, 0.04, (x0 + x1) / 2, H + y, (z0 + z1) / 2, 0, ang, 0); b.box(m.yellow, len, 0.12, 0.02, (x0 + x1) / 2, H + 0.08, (z0 + z1) / 2, 0, ang, 0); for (let t = 0; t <= len; t += 1.5) b.box(m.yellow, 0.04, 1.1, 0.04, x0 + (x1 - x0) * t / len, H + 0.55, z0 + (z1 - z0) * t / len); };
      rail(-W / 2, -D / 2, W / 2, -D / 2); rail(-W / 2, -D / 2, -W / 2, D / 2); rail(W / 2, -D / 2, W / 2, D / 2);
      const stairW = 1.0, sx = p.stairs === 'vorne links' ? -W / 2 + 0.7 : W / 2 - 0.7;
      const gateX = p.stairs === 'vorne links' ? W / 2 - 2 : -W / 2 + 2;
      rail(p.stairs === 'vorne links' ? -W / 2 + 1.3 : -W / 2, D / 2, p.gate ? gateX - 1.4 : (p.stairs === 'vorne links' ? W / 2 : W / 2 - 1.3), D / 2);
      if (p.gate) { rail(gateX + 1.4, D / 2, p.stairs === 'vorne links' ? W / 2 : W / 2 - 1.3, D / 2); b.box(m.red, 2.6, 0.08, 0.08, gateX, H + 1.1, D / 2 + 0.5); for (const s of [-1, 1]) b.box(m.red, 0.08, 1.1, 0.08, gateX + s * 1.3, H + 0.55, D / 2 + 0.5); }
      if (p.stairs !== 'keine') { // gerade Treppe nach vorne, Neigung ≈ 40°
        const steps = Math.ceil(H / 0.18), run = steps * 0.22;
        for (let s = 0; s < steps; s++) b.box(m.galv, stairW, 0.04, 0.26, sx, H - (s + 1) * H / steps, D / 2 + 0.13 + s * 0.22);
        for (const s2 of [-1, 1]) b.strut(m.dark, 0.06, new THREE.Vector3(sx + s2 * stairW / 2, H, D / 2), new THREE.Vector3(sx + s2 * stairW / 2, 0, D / 2 + run));
        for (const s2 of [-1, 1]) b.strut(m.yellow, 0.04, new THREE.Vector3(sx + s2 * stairW / 2, H + 1.0, D / 2), new THREE.Vector3(sx + s2 * stairW / 2, 1.0, D / 2 + run));
      }
      let shelves = 0;
      const shelfRows = (y0, h) => {
        const rows = Math.max(1, Math.floor((D - 1.2) / 1.6));
        for (let k = 0; k < rows; k++) {
          const zc = -D / 2 + 0.6 + 0.25 + k * 1.6, len = W - 1.6, bays = Math.floor(len / 1.04);
          for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) b.box(m.galv, 0.04, h, 0.04, -len / 2 + i * 1.04, y0 + h / 2, zc + s * 0.23);
          for (let i = 0; i < bays; i++) for (let l = 0; l < 5; l++) { shelves++; const y = y0 + 0.12 + l * (h - 0.2) / 4; b.box(m.galv, 1.0, 0.03, 0.48, -len / 2 + 0.52 + i * 1.04, y, zc); if (l < 4 && r() < 0.7) b.box(m.cargo, 0.9, 0.25, 0.42, -len / 2 + 0.52 + i * 1.04, y + 0.14, zc, 0, 0, 0, CARGO_COLORS[Math.floor(r() * 3)]); }
        }
      };
      if (p.shelvesTop) shelfRows(H + 0.03, 2.2);
      if (p.shelvesBelow) shelfRows(0, Math.min(2.2, H - 0.5));
      b.build(g);
      const sign = floorText(`max. ${p.load} kg/m²`, 0x111111, 1.2, 0.18); sign.rotation.set(0, 0, 0); sign.position.set(-W / 2 + 1, H + 1.3, D / 2 + 0.02); g.add(sign);
      return { group: g, info: { kind: 'structure', structure: 'mezzanine', area: W * D, shelves, height: H + 1.1 + (p.shelvesTop ? 2.2 : 0), footprint: { w: W, d: D } } };
    },
  },

  // ---------------------------------------------------------------- Wabenregal / Kassettenlager für Langgut und Platten
  honeycomb: {
    label: 'Wabenregal (Langgut-Kassetten)', group: 'regal', icon: '☷',
    defaults: { length: 6.5, sides: 2, height: 6.0, levels: 18, cassetteWidth: 0.8, rbg: true, goods: 'Rohre', fill: 0.85 },
    schema: [grp('Maße'), num('length', 'Kassettenlänge [m]', 3, 15, 0.1), int('sides', 'Regalseiten', 1, 2), num('height', 'Höhe [m]', 2.5, 15, 0.1), int('levels', 'Kassettenebenen je Seite', 4, 60), num('cassetteWidth', 'Kassettenbreite [m]', 0.5, 1.6, 0.05),
      grp('Ausstattung'), bool('rbg', 'Automatisches Bediengerät'), sel('goods', 'Ladegut', ['Rohre', 'Profile', 'Bleche']), num('fill', 'Belegungsgrad', 0, 1, 0.05)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const L = p.length, cw = p.cassetteWidth, aisle = 1.2, D = p.sides * (cw + 0.2) + aisle;
      const frames = Math.max(2, Math.round(L / 1.6) + 1), lh = (p.height - 0.3) / p.levels;
      let cassettes = 0;
      const zs = p.sides === 2 ? [-(aisle / 2 + cw / 2 + 0.1), aisle / 2 + cw / 2 + 0.1] : [aisle / 2 + cw / 2 + 0.1 - D / 2 + aisle / 2];
      for (const zc of zs) {
        for (let f = 0; f < frames; f++) { const x = -L / 2 + f * L / (frames - 1); for (const s of [-1, 1]) b.box(m.upright, 0.12, p.height, 0.12, x, p.height / 2, zc + s * (cw / 2 + 0.06)); }
        for (let k = 0; k < p.levels; k++) {
          const y = 0.25 + k * lh; cassettes++;
          for (let f = 0; f < frames; f++) b.box(m.beam, 0.08, 0.05, cw + 0.2, -L / 2 + f * L / (frames - 1), y - 0.03, zc);
          b.box(m.galv, L + 0.2, 0.04, cw, 0, y, zc);
          for (const s of [-1, 1]) b.box(m.galv, L + 0.2, 0.12, 0.03, 0, y + 0.06, zc + s * cw / 2);
          if (r() < p.fill) {
            if (p.goods === 'Bleche') b.box(m.chrome, L - 0.2, Math.min(lh - 0.1, 0.08 + r() * 0.15), cw - 0.1, 0, y + 0.1, zc);
            else { const rad = p.goods === 'Rohre' ? 0.03 + r() * 0.03 : 0.04; const n = Math.floor((cw - 0.1) / (2 * rad)); for (let i = 0; i < n; i++) if (p.goods === 'Rohre') b.cyl(m.cargo, rad, L - 0.2, 0, y + 0.02 + rad, zc - cw / 2 + 0.05 + rad + i * 2 * rad, 0, 0, Math.PI / 2, 0x8a939b); else b.box(m.cargo, L - 0.2, 0.08, 0.08, 0, y + 0.06, zc - cw / 2 + 0.1 + i * 0.1, 0, 0, 0, 0x6b7280); }
          }
        }
      }
      if (p.rbg) { // Bediengerät in der Mittelgasse mit Kassettenträger
        const rbgM = mat('rbg', { color: 0xf3c010, roughness: 0.45, metalness: 0.25 }), zA = p.sides === 2 ? 0 : zs[0] - cw / 2 - aisle / 2;
        for (const s of [-1, 1]) b.box(rbgM, 0.3, p.height + 0.4, 0.4, s * (L / 2 + 0.4), (p.height + 0.4) / 2, zA);
        b.box(rbgM, L + 1.1, 0.3, 0.5, 0, p.height + 0.4, zA);
        const yc = 0.25 + Math.floor(r() * p.levels) * lh; b.box(m.dark, L + 0.6, 0.15, 0.9, 0, yc, zA);
        b.box(m.grey, 2.5, 0.9, cw + 0.4, L / 2 + 2.2, 0.45, zA); // Übergabestation
      }
      b.build(g);
      return { group: g, info: { kind: 'rack', automated: p.rbg, cassettes, places: 0, longGoods: true, height: p.height + 0.6, topLevel: p.height - lh, footprint: { w: L + (p.rbg ? 3.6 : 0.4), d: D } } };
    },
  },

  // ---------------------------------------------------------------- Vertikallift / Paternoster
  vertical: {
    label: 'Vertikallift / Paternoster', group: 'auto', icon: '▯',
    defaults: { type: 'Vertikallift (Tablarlift)', width: 3.1, depth: 3.4, height: 8.0, openings: 1 },
    schema: [grp('Maße'), sel('type', 'Bauart', ['Vertikallift (Tablarlift)', 'Paternoster (Umlaufregal)']), num('width', 'Breite [m]', 1.5, 5.0, 0.1), num('depth', 'Tiefe [m]', 1.5, 5.0, 0.1), num('height', 'Höhe [m]', 2.5, 30, 0.1), int('openings', 'Bedienöffnungen', 1, 3)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const W = p.width, D = p.depth, H = p.height, isLift = p.type.startsWith('Vertikal');
      const shell = mat('vlmShell', { color: 0xdfe3e6, roughness: 0.55, metalness: 0.15 }), accent = mat('vlmAccent', { color: 0x2f6fb3, roughness: 0.5 });
      b.box(shell, W, H, D - 0.6, 0, H / 2, -0.3);
      for (let o = 0; o < p.openings; o++) {
        const y = 0.9 + o * 2.6; if (y + 0.8 > H) break;
        b.box(m.dark, W - 0.5, 0.75, 0.62, 0, y + 0.37, D / 2 - 0.31); // Bedienöffnung
        b.box(m.galv, W - 0.7, 0.04, 0.8, 0, y, D / 2 - 0.3);       // Tablar
        for (let i = 0; i < Math.floor((W - 0.8) / 0.42); i++) b.box(m.cargo, 0.38, 0.2 + r() * 0.15, 0.55, -W / 2 + 0.6 + i * 0.42, y + 0.15, D / 2 - 0.3, 0, 0, 0, BIN_COLORS[Math.floor(r() * BIN_COLORS.length)]);
        b.box(accent, 0.4, 0.5, 0.06, W / 2 - 0.35, y + 1.2, D / 2 - 0.27); // Bedienterminal
      }
      b.box(accent, W + 0.02, 0.25, D - 0.58, 0, H - 0.12, -0.3);
      b.build(g);
      const trays = isLift ? Math.floor((H - 0.6) / 0.25) : Math.floor(H / 0.45) * 2;
      return { group: g, info: { kind: 'rack', automated: true, trays, places: 0, height: H, topLevel: 1.2, footprint: { w: W, d: D } } };
    },
  },

  // ---------------------------------------------------------------- Bodenblocklager
  blockstack: {
    label: 'Bodenblocklager', group: 'regal', icon: '▦',
    defaults: { rows: 6, cols: 8, stack: 3, carrier: 'Gitterbox', fill: 0.85, lines: true },
    schema: [grp('Maße'), int('rows', 'Reihen (Tiefe)', 1, 60), int('cols', 'Stapel nebeneinander', 1, 100), int('stack', 'Stapelhöhe', 1, 6),
      sel('carrier', 'Ladungsträger', ['Gitterbox', 'Euro-Palette', 'Big Bag', 'Kleinladungsträger-Stapel']), grp('Darstellung'), bool('lines', 'Bodenmarkierung'), num('fill', 'Belegungsgrad', 0, 1, 0.05)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const dims = { 'Gitterbox': [1.24, 0.835, 0.97], 'Euro-Palette': [1.2, 0.8, 1.05], 'Big Bag': [1.0, 1.0, 1.2], 'Kleinladungsträger-Stapel': [1.2, 0.8, 1.0] }[p.carrier];
      const [cl, cw, ch] = dims, gap = 0.1, L = p.cols * (cw + gap), D = p.rows * (cl + gap);
      const gb = mat('gitterbox', { color: 0x8a929b, metalness: 0.6, roughness: 0.45, wireframe: false });
      let places = 0;
      for (let i = 0; i < p.cols; i++) for (let k = 0; k < p.rows; k++) {
        const x = -L / 2 + (i + 0.5) * (cw + gap), z = -D / 2 + (k + 0.5) * (cl + gap);
        places += p.stack;
        const n = r() < p.fill ? Math.max(1, Math.round(p.stack * (0.6 + 0.4 * r()))) : 0;
        for (let s = 0; s < n; s++) {
          const y = s * ch;
          if (p.carrier === 'Gitterbox') { for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(gb, 0.05, ch, 0.05, x + sx * (cw / 2 - 0.03), y + ch / 2, z + sz * (cl / 2 - 0.03)); b.box(gb, cw, 0.04, cl, x, y + 0.12, z); b.box(m.cargo, cw - 0.1, ch * 0.65, cl - 0.1, x, y + 0.14 + ch * 0.33, z, 0, 0, 0, 0xa97c4f); for (const sz of [-1, 1]) b.box(gb, cw, ch - 0.15, 0.015, x, y + 0.13 + (ch - 0.15) / 2, z + sz * (cl / 2 - 0.01)); }
          else if (p.carrier === 'Big Bag') b.box(m.cargo, cw, ch, cl, x, y + ch / 2, z, 0, 0, 0, 0xe9e7e0);
          else { pallet(b, m, x, y, z, cw, cl); b.box(m.cargo, cw - 0.02, ch - 0.16, cl - 0.02, x, y + 0.144 + (ch - 0.16) / 2, z, 0, 0, 0, CARGO_COLORS[Math.floor(r() * CARGO_COLORS.length)]); }
        }
        if (p.lines) b.box(m.yellow, cw + 0.02, 0.006, 0.04, x, 0.004, z + cl / 2 + gap / 2);
      }
      b.build(g); g.traverse(c => { if (c.isInstancedMesh && c.count < 3) c.castShadow = false; });
      return { group: g, info: { kind: 'rack', places, block: true, height: p.stack * ch, topLevel: (p.stack - 1) * ch, loadTop: p.stack * ch, footprint: { w: L, d: D } } };
    },
  },

  // ---------------------------------------------------------------- Fördertechnik
  conveyor: {
    label: 'Fördertechnik', group: 'foerder', icon: '═',
    defaults: { type: 'Rollenbahn (Paletten)', length: 8, elevation: 0.5, loads: true },
    schema: [grp('Förderer'), sel('type', 'Art', ['Rollenbahn (Paletten)', 'Kettenförderer (Paletten)', 'Behälterförderer', 'Gurtförderer (Pakete)']), num('length', 'Länge [m]', 1, 100, 0.5), num('elevation', 'Förderhöhe [m]', 0.2, 1.2, 0.05), bool('loads', 'Fördergut anzeigen')],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const pal = p.type.includes('Paletten'), W = pal ? 1.3 : p.type.includes('Behälter') ? 0.55 : 0.7, L = p.length, h = p.elevation;
      for (let x = -L / 2 + 0.3; x <= L / 2 - 0.2; x += 1.5) for (const s of [-1, 1]) b.box(m.grey, 0.06, h - 0.05, 0.06, x, (h - 0.05) / 2, s * (W / 2 - 0.05));
      for (const s of [-1, 1]) b.box(m.grey, L, 0.14, 0.04, 0, h - 0.07, s * W / 2);
      if (p.type.startsWith('Rollen') || p.type.startsWith('Behälter')) for (let x = -L / 2 + 0.08; x < L / 2; x += pal ? 0.15 : 0.1) b.cyl(m.chrome, pal ? 0.04 : 0.025, W - 0.08, x, h - 0.04, 0, Math.PI / 2, 0, 0);
      else if (p.type.startsWith('Ketten')) for (const s of [-1, 0, 1]) b.box(m.dark, L, 0.05, 0.08, 0, h - 0.03, s * (W / 2 - 0.25));
      else b.box(m.black, L, 0.02, W - 0.08, 0, h - 0.01, 0);
      if (p.loads) for (let x = -L / 2 + 1; x < L / 2 - 0.6; x += pal ? 1.8 : 0.9) {
        if (r() < 0.3) continue;
        if (pal) { pallet(b, m, x, h, 0, 1.2, 0.8); b.box(m.cargo, 1.18, 1.0, 0.78, x, h + 0.65, 0, 0, 0, 0, CARGO_COLORS[Math.floor(r() * CARGO_COLORS.length)]); }
        else b.box(m.cargo, 0.6, 0.3, 0.4, x, h + 0.16, 0, 0, 0, 0, p.type.includes('Behälter') ? BIN_COLORS[Math.floor(r() * BIN_COLORS.length)] : CARGO_COLORS[0]);
      }
      b.build(g);
      return { group: g, info: { kind: 'conveyor', footprint: { w: L, d: W }, height: h + 1.2 } };
    },
  },
});
