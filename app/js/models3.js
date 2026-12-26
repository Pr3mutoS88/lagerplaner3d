// Ergänzungen aus der Marktrecherche 2026: Hängewarenlager, Rollregal (Archiv), Horizontal-Karussell,
// ACR-Behälterlager (Case-Handling-Roboter), Arbeitsstationen (Packtisch, Ware-zur-Person, Palettierroboter,
// Stretchwickler, Taschensorter, Ladeplatz) und Teleskopstapler.
// Ursprung = Mitte der Grundfläche, X = Länge (Front), +Z = Bedienseite.
import * as THREE from 'three';
import { CATALOG, Batch, materials, mat, rng, pallet, CARGO_COLORS, BIN_COLORS } from './models.js';

const sel = (k, l, opts) => [k, l, 'sel', opts];
const num = (k, l, a, b, s) => [k, l, 'num', a, b, s];
const int = (k, l, a, b) => [k, l, 'int', a, b];
const bool = (k, l) => [k, l, 'bool'];
const grp = l => ['#', l];
const GARMENT_COLORS = [0x1f2937, 0x374151, 0x7c2d12, 0x1e3a8a, 0x065f46, 0x9f1239, 0xd6d3d1, 0x57534e, 0x0f766e];

Object.assign(CATALOG, {
  // ---------------------------------------------------------------- Hängewarenlager (Kleidung auf Bügeln)
  garment: {
    label: 'Hängewarenlager', group: 'regal', icon: '⌒',
    defaults: { bays: 8, bayWidth: 1.5, rails: 2, tiers: 2, height: 4.0, doubleSided: true, fill: 0.85 },
    schema: [grp('Maße'), int('bays', 'Felder', 1, 80), num('bayWidth', 'Feldbreite [m]', 0.8, 2.5, 0.05), num('height', 'Höhe [m]', 1.8, 8, 0.1),
      int('tiers', 'Hängeebenen übereinander', 1, 4), int('rails', 'Hängestangen je Seite', 1, 3), bool('doubleSided', 'Doppelseitig'), grp('Darstellung'), num('fill', 'Belegungsgrad', 0, 1, 0.05)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const uw = 0.05, L = p.bays * (p.bayWidth + uw) + uw, sides = p.doubleSided ? [-1, 1] : [1], D = 0.6 * p.rails * sides.length + 0.1;
      for (let i = 0; i <= p.bays; i++) { const x = -L / 2 + uw / 2 + i * (p.bayWidth + uw); for (const s of [-1, 1]) b.box(m.galv, uw, p.height, uw, x, p.height / 2, s * (D / 2 - uw / 2)); }
      let hangers = 0;
      const tierH = p.height / p.tiers;
      for (let t = 0; t < p.tiers; t++) {
        const yRail = (t + 1) * tierH - 0.15;
        for (const s of sides) for (let k = 0; k < p.rails; k++) {
          const zz = p.doubleSided ? s * (0.3 + k * 0.6) : -D / 2 + 0.35 + k * 0.6;
          b.cyl(m.chrome, 0.015, L, 0, yRail, zz, 0, 0, Math.PI / 2);
          for (let i = 0; i < p.bays; i++) {
            const x0 = -L / 2 + uw + i * (p.bayWidth + uw);
            const n = Math.floor(p.bayWidth / 0.06);
            for (let h = 0; h < n; h++) {
              hangers++;
              if (r() > p.fill) continue;
              const len = Math.min(tierH - 0.35, 0.7 + r() * 0.6), col = GARMENT_COLORS[Math.floor(r() * GARMENT_COLORS.length)];
              b.box(m.cargo, 0.035, len, 0.5, x0 + 0.04 + h * 0.06, yRail - 0.08 - len / 2, zz, 0, 0, 0, col);
            }
          }
        }
        if (t > 0) b.box(m.galv, L, 0.04, D, 0, t * tierH, 0); // Gitterrost-Zwischenboden (begehbar)
      }
      b.build(g);
      return { group: g, info: { kind: 'rack', manual: true, hangers, places: 0, height: p.height, topLevel: p.height - 0.15, footprint: { w: L, d: D } } };
    },
  },

  // ---------------------------------------------------------------- Rollregal / Archiv-Verschiebeanlage
  mobileshelf: {
    label: 'Rollregal (Fachboden-Verschiebeanlage)', group: 'regal', icon: '⇔',
    defaults: { units: 8, bays: 6, bayWidth: 1.0, depth: 0.6, height: 2.6, levels: 7, aisleWidth: 1.0, openAisle: 4, drive: 'Handrad', fill: 0.8 },
    schema: [grp('Maße'), int('units', 'Fahrwagen (doppelseitig)', 2, 40), int('bays', 'Felder je Wagen', 1, 30), num('bayWidth', 'Feldbreite [m]', 0.6, 1.5, 0.05),
      num('depth', 'Fachtiefe je Seite [m]', 0.3, 0.8, 0.05), num('height', 'Höhe [m]', 1.5, 3.5, 0.1), int('levels', 'Fachböden', 3, 10),
      num('aisleWidth', 'Bediengang (offen) [m]', 0.75, 1.5, 0.05), int('openAisle', 'Offener Gang nach Wagen Nr.', 0, 40), sel('drive', 'Antrieb', ['Handrad', 'Elektrisch']), grp('Darstellung'), num('fill', 'Belegungsgrad', 0, 1, 0.05)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), r = rng(seed);
      const uw = 0.04, L = p.bays * (p.bayWidth + uw) + uw, unitD = 2 * p.depth + 0.04, gap = 0.04;
      const total = p.units * unitD + 2 * (p.depth + 0.02) + (p.units + 1) * gap + p.aisleWidth;
      const units = []; let z = -total / 2, shelves = 0;
      const mk = (kind) => {
        const ug = new THREE.Group(), b = new Batch();
        const rows = kind === 'fixed' ? [0] : [-(p.depth / 2 + 0.02), p.depth / 2 + 0.02], d = kind === 'fixed' ? p.depth + 0.02 : unitD;
        for (const zc of rows) {
          for (let i = 0; i <= p.bays; i++) { const x = -L / 2 + uw / 2 + i * (p.bayWidth + uw); for (const s of [-1, 1]) b.box(m.galv, uw, p.height, uw, x, p.height / 2 + 0.1, zc + s * (p.depth / 2 - uw / 2)); }
          for (let i = 0; i < p.bays; i++) {
            const x0 = -L / 2 + uw + i * (p.bayWidth + uw);
            for (let k = 0; k < p.levels; k++) {
              const y = 0.2 + k * (p.height - 0.25) / (p.levels - 1); b.box(m.galv, p.bayWidth, 0.025, p.depth - 0.02, x0 + p.bayWidth / 2, y, zc); shelves++;
              if (k === p.levels - 1) continue;
              const free = (p.height - 0.25) / (p.levels - 1) - 0.05;
              for (let cx = x0 + 0.02; cx < x0 + p.bayWidth - 0.1; cx += 0.09) { if (r() > p.fill) continue; const h = Math.min(free, 0.25 + r() * 0.08); b.box(m.cargo, 0.08, h, p.depth - 0.1, cx + 0.04, y + 0.013 + h / 2, zc, 0, 0, 0, [0x2d4a7a, 0x7a2d2d, 0x2d5a3a, 0xd8d4c8, 0x4b5563][Math.floor(r() * 5)]); }
            }
          }
        }
        const sideCol = mat('rollSide', { color: 0x6b8fb3, roughness: 0.5, metalness: 0.2 });
        b.box(sideCol, 0.03, p.height + 0.1, d, -L / 2 - 0.02, (p.height + 0.1) / 2 + 0.05, 0); // Stirnblende
        b.box(m.dark, L + 0.06, 0.1, d, 0, 0.05, 0);                                            // Fahrwagen
        if (kind !== 'fixed') {
          if (p.drive === 'Handrad') { b.cyl(m.chrome, 0.16, 0.03, -L / 2 - 0.08, 1.1, 0, 0, 0, Math.PI / 2); b.cyl(m.dark, 0.02, 0.1, -L / 2 - 0.06, 1.1, 0, 0, 0, Math.PI / 2); }
          else { b.box(m.dark, 0.06, 0.2, 0.15, -L / 2 - 0.05, 1.2, 0); b.box(m.red, 0.02, 0.04, 0.04, -L / 2 - 0.08, 1.25, 0.03); }
        }
        b.build(ug); return { obj: ug, d, kind };
      };
      const seq = [mk('fixed')]; for (let i = 0; i < p.units; i++) seq.push(mk('mobile')); seq.push(mk('fixed'));
      const open = Math.min(Math.max(0, p.openAisle), p.units);
      seq.forEach((u, i) => { if (i > 0) z += gap; if (i === open + 1) z += p.aisleWidth; u.obj.position.z = z + u.d / 2; z += u.d; g.add(u.obj); units.push(u); });
      const rb = new Batch(); for (let k = 0; k < Math.max(2, Math.round(L / 1.2)); k++) rb.box(m.chrome, 0.05, 0.01, total, -L / 2 + 0.2 + k * (L - 0.4) / Math.max(1, Math.round(L / 1.2) - 1), 0.005, 0); rb.build(g);
      g.userData.mobileUnits = units; g.userData.mobileGap = gap;
      return { group: g, info: { kind: 'rack', manual: true, shelves, places: 0, height: p.height + 0.15, topLevel: p.height, internalAisle: p.aisleWidth, footprint: { w: L + 0.2, d: total } } };
    },
  },

  // ---------------------------------------------------------------- Horizontal-Karussell (Drehregal)
  carousel: {
    label: 'Horizontal-Karussell (Drehregal)', group: 'auto', icon: '◎',
    defaults: { length: 12, height: 2.4, levels: 6 },
    schema: [grp('Maße'), num('length', 'Länge [m]', 4, 40, 0.5), num('height', 'Höhe [m]', 1.5, 4.0, 0.1), int('levels', 'Fachböden je Träger', 3, 12)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const W = 1.4, L = p.length, R = W / 2 - 0.3, straight = L - W;
      const frame = mat('carFrame', { color: 0x2f6fb3, roughness: 0.5, metalness: 0.2 });
      b.box(frame, L, 0.15, W, 0, 0.075, 0); b.box(frame, L, 0.12, W, 0, p.height + 0.06, 0);
      // Träger entlang der Umlaufbahn
      const per = 2 * straight + 2 * Math.PI * R, n = Math.floor(per / 0.62); let bins = 0;
      for (let i = 0; i < n; i++) {
        let s = i * per / n, x, z, ang;
        if (s < straight) { x = -straight / 2 + s; z = R; ang = 0; }
        else if ((s -= straight) < Math.PI * R) { const a = s / R; x = straight / 2 + Math.sin(a) * R; z = Math.cos(a) * R; ang = -a; }
        else if ((s -= Math.PI * R) < straight) { x = straight / 2 - s; z = -R; ang = Math.PI; }
        else { s -= straight; const a = s / R; x = -straight / 2 - Math.sin(a) * R; z = -Math.cos(a) * R; ang = Math.PI - a; }
        for (const sx of [-0.27, 0.27]) b.box(m.galv, 0.025, p.height - 0.2, 0.025, x + Math.cos(ang) * sx, p.height / 2 + 0.05, z - Math.sin(ang) * sx);
        for (let k = 0; k < p.levels; k++) {
          const y = 0.3 + k * (p.height - 0.45) / (p.levels - 1); b.box(m.galv, 0.56, 0.02, 0.5, x, y, z, 0, ang, 0);
          bins++; if (k < p.levels - 1 && r() < 0.8) b.box(m.cargo, 0.5, 0.18, 0.4, x, y + 0.1, z, 0, ang, 0, BIN_COLORS[Math.floor(r() * BIN_COLORS.length)]);
        }
      }
      b.box(m.dark, 1.0, 1.0, 0.6, 0, 0.5, W / 2 + 0.6); b.box(m.yellow, 0.3, 0.25, 0.05, 0, 1.15, W / 2 + 0.33); // Bedienplatz mit Pick-to-Light
      b.build(g);
      return { group: g, info: { kind: 'rack', automated: true, manual: true, bins, places: 0, height: p.height + 0.15, topLevel: p.height, footprint: { w: L, d: W + 1.2 } } };
    },
  },

  // ---------------------------------------------------------------- ACR-Behälterlager (Case-Handling-Roboter)
  acr: {
    label: 'ACR-Behälterlager (Roboter)', group: 'auto', icon: '▤',
    defaults: { rows: 6, length: 30, height: 8.0, levels: 18, robots: 6, aisle: 1.1, ports: 3 },
    schema: [grp('Maße'), int('rows', 'Regalzeilen', 2, 40), num('length', 'Zeilenlänge [m]', 5, 120, 0.5), num('height', 'Regalhöhe [m]', 3, 12, 0.1), int('levels', 'Behälterebenen', 5, 30), num('aisle', 'Robotergang [m]', 0.9, 1.6, 0.05),
      grp('Automatisierung'), int('robots', 'Roboter', 1, 200), int('ports', 'Arbeitsplätze', 1, 20)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const rd = 0.65, L = p.length, rowsD = p.rows * rd + Math.ceil(p.rows / 2) * p.aisle, lh = (p.height - 0.3) / p.levels;
      let z = -rowsD / 2, totes = 0; const aisles = [];
      for (let i = 0; i < p.rows; i++) {
        const zc = z + rd / 2;
        for (let x = -L / 2; x <= L / 2 + 0.01; x += 1.3) for (const s of [-1, 1]) b.box(m.upright, 0.06, p.height, 0.05, x, p.height / 2, zc + s * (rd / 2 - 0.03));
        for (let k = 0; k < p.levels; k++) {
          const y = 0.3 + k * lh; b.box(m.galv, L, 0.02, rd - 0.04, 0, y, zc);
          for (let x = -L / 2 + 0.25; x < L / 2 - 0.2; x += 0.45) { totes++; if (r() < 0.88) b.box(m.cargo, 0.4, Math.min(lh - 0.05, 0.28), 0.58, x, y + 0.015 + Math.min(lh - 0.05, 0.28) / 2, zc, 0, 0, 0, 0x3c4651); }
        }
        z += rd;
        if (i % 2 === 0 && i < p.rows - 1) { aisles.push(z + p.aisle / 2); z += p.aisle; }
      }
      // Roboter mit Mast und Pufferfächern
      const rob = mat('acrRobot', { color: 0xf4f6f8, roughness: 0.4, metalness: 0.2 }), acc = mat('acrAcc', { color: 0x0ea5e9, roughness: 0.4 });
      for (let i = 0; i < Math.min(p.robots, aisles.length * 6); i++) {
        const za = aisles[i % aisles.length], x = -L / 2 + 1 + r() * (L - 2), mh = Math.min(p.height + 0.3, 8.5);
        b.box(rob, 0.9, 0.35, 0.75, x, 0.2, za); b.box(acc, 0.92, 0.04, 0.77, x, 0.38, za);
        for (const s of [-1, 1]) b.box(m.dark, 0.06, mh, 0.06, x + s * 0.4, mh / 2 + 0.35, za - 0.25);
        for (let k = 0; k < 6; k++) { b.box(m.galv, 0.7, 0.02, 0.5, x, 0.7 + k * 0.6, za - 0.05); if (r() < 0.6) b.box(m.cargo, 0.4, 0.28, 0.58, x, 0.86 + k * 0.6, za - 0.05, 0, 0, 0, 0x3c4651); }
        const fy = 0.5 + r() * (p.height - 1); b.box(acc, 0.5, 0.08, 0.65, x, fy, za + 0.05); // Greifer
      }
      // Arbeitsplätze vorne (Ware zur Person)
      for (let k = 0; k < p.ports; k++) {
        const x = -L / 2 + 1.5 + k * 2.6; if (x > L / 2 - 1) break;
        b.box(m.grey, 1.4, 0.9, 1.0, x, 0.45, rowsD / 2 + 1.2); b.box(acc, 1.4, 0.04, 1.0, x, 0.92, rowsD / 2 + 1.2); b.box(m.dark, 0.5, 0.35, 0.04, x, 1.35, rowsD / 2 + 0.75);
      }
      b.build(g); g.children.forEach(c => { c.position.z -= 0.85; }); // Grundfläche inkl. Arbeitsplätze mittig
      return { group: g, info: { kind: 'rack', automated: true, totes, places: 0, height: p.height + 0.6, topLevel: p.height - lh, footprint: { w: L + 0.2, d: rowsD + 1.7 } } };
    },
  },

  // ---------------------------------------------------------------- Arbeitsstationen
  station: {
    label: 'Arbeitsstation', group: 'station', icon: '⌂',
    defaults: { kind: 'Packtisch', count: 1 },
    schema: [grp('Station'), sel('kind', 'Art', ['Packtisch', 'Ware-zur-Person-Arbeitsplatz', 'Palettierroboter', 'Stretchwickler', 'Taschensorter (Pocket Sorter)', 'Ladeplatz Flurförderzeuge', 'Kontroll- / Wiegeplatz']), int('count', 'Anzahl nebeneinander', 1, 20)],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const acc = mat('stAcc', { color: 0xf08a24, roughness: 0.5 }), wood = m.wood, fence = mat('stFence', { color: 0xf3c010, roughness: 0.5, transparent: true, opacity: 0.85 });
      let w = 2, d = 1.2;
      for (let i = 0; i < p.count; i++) {
        const k = p.kind;
        if (k === 'Packtisch') {
          w = 2.0; d = 1.0; const x = (i - (p.count - 1) / 2) * (w + 0.3);
          b.box(wood, 1.8, 0.05, 0.8, x, 0.9, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(m.grey, 0.05, 0.9, 0.05, x + sx * 0.85, 0.45, sz * 0.35);
          b.box(m.grey, 1.8, 0.04, 0.3, x, 1.6, -0.3); for (const sx of [-1, 1]) b.box(m.grey, 0.04, 0.75, 0.04, x + sx * 0.85, 1.25, -0.35);
          b.box(m.dark, 0.45, 0.3, 0.03, x + 0.5, 1.3, -0.33); b.box(m.cargo, 0.4, 0.25, 0.3, x - 0.4, 1.05, 0.1, 0, 0, 0, CARGO_COLORS[1]); b.cyl(m.chrome, 0.05, 0.6, x, 1.75, -0.3, 0, 0, Math.PI / 2);
        } else if (k === 'Ware-zur-Person-Arbeitsplatz') {
          w = 2.2; d = 1.8; const x = (i - (p.count - 1) / 2) * (w + 0.4);
          b.box(m.grey, 2.0, 0.85, 1.2, x, 0.425, -0.2); b.box(acc, 2.0, 0.04, 1.2, x, 0.87, -0.2);
          for (const sx of [-0.5, 0.5]) b.box(m.cargo, 0.6, 0.28, 0.4, x + sx, 1.03, -0.3, 0, 0, 0, BIN_COLORS[i % BIN_COLORS.length]);
          b.box(m.dark, 0.55, 0.35, 0.04, x, 1.45, -0.75); b.box(m.yellow, 1.6, 0.04, 0.04, x, 1.2, 0.35); // Pick-to-Light-Leiste
          b.box(m.black, 0.6, 0.02, 0.4, x, 0.01, 0.55); // Ergomatte
        } else if (k === 'Palettierroboter') {
          w = 4.5; d = 4.5; const x = (i - (p.count - 1) / 2) * (w + 0.5);
          b.box(acc, 0.8, 0.6, 0.8, x, 0.3, 0); b.cyl(acc, 0.3, 0.6, x, 0.9, 0); b.box(acc, 0.25, 1.4, 0.25, x, 1.7, 0, 0, 0, 0.35); b.box(acc, 1.3, 0.22, 0.22, x + 0.6, 2.35, 0, 0, 0, -0.25); b.box(m.dark, 0.5, 0.1, 0.4, x + 1.25, 2.1, 0);
          pallet(b, m, x + 1.4, 0, 0.8, 0.8, 1.2); for (let l = 0; l < 3; l++) for (let a = 0; a < 2; a++) for (let c = 0; c < 3; c++) b.box(m.cargo, 0.38, 0.28, 0.38, x + 1.2 + a * 0.4, 0.29 + l * 0.29, 0.4 + c * 0.4, 0, 0, 0, CARGO_COLORS[0]);
          for (const [fx, fz, fw, fd] of [[0, -2.2, 4.4, 0.04], [-2.2, 0, 0.04, 4.4], [2.2, 0, 0.04, 4.4]]) b.box(fence, fw, 2.0, fd, x + fx, 1.0, fz);
          b.box(m.grey, 2.5, 0.75, 0.6, x - 0.6, 0.375, 1.8); // Zuförderer
        } else if (k === 'Stretchwickler') {
          w = 2.8; d = 2.6; const x = (i - (p.count - 1) / 2) * (w + 0.5);
          b.cyl(m.grey, 1.0, 0.08, x, 0.04, 0); b.box(m.dark, 0.3, 2.6, 0.3, x + 1.3, 1.3, 0); b.box(acc, 0.35, 0.5, 0.35, x + 1.1, 1.2, 0);
          pallet(b, m, x, 0.08, 0, 0.8, 1.2); b.box(mat('stretch', { color: 0xdfe8ef, roughness: 0.15, metalness: 0.0, transparent: true, opacity: 0.6 }), 0.84, 1.3, 1.24, x, 0.87, 0);
        } else if (k === 'Taschensorter (Pocket Sorter)') {
          w = 10; d = 3; const x = (i - (p.count - 1) / 2) * (w + 0.5);
          for (const s of [-1, 1]) b.box(m.grey, 9.6, 0.12, 0.08, x, 3.0, s * 0.25);
          for (let t = 0; t < 40; t++) { const tx = x - 4.7 + t * 0.24; b.box(mat('pocket', { color: 0x2f6fb3, roughness: 0.7 }), 0.2, 0.55 + (r() < 0.6 ? 0.15 : 0), 0.35, tx, 2.6, 0); }
          for (const tx of [-4.5, -1.5, 1.5, 4.5]) for (const s of [-1, 1]) b.box(m.grey, 0.08, 3.0, 0.08, x + tx, 1.5, s * 0.3);
          b.box(m.grey, 1.2, 0.9, 0.8, x - 4.0, 0.45, 1.1); b.box(m.grey, 1.2, 0.9, 0.8, x + 4.0, 0.45, 1.1); // Be- und Entladestation
        } else if (k === 'Ladeplatz Flurförderzeuge') {
          w = 3.0; d = 2.0; const x = (i - (p.count - 1) / 2) * (w + 0.2);
          b.box(mat('charge', { color: 0x2e9e5b, roughness: 0.6, transparent: true, opacity: 0.25 }), 2.8, 0.01, 1.8, x, 0.006, 0);
          b.box(m.grey, 0.6, 1.4, 0.35, x, 0.7, -0.8); b.box(mat('chLED', { color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 0.6 }), 0.2, 0.06, 0.02, x, 1.2, -0.62);
          b.box(m.yellow, 0.15, 1.0, 0.15, x - 1.3, 0.5, -0.8); b.box(m.yellow, 0.15, 1.0, 0.15, x + 1.3, 0.5, -0.8);
        } else { // Kontroll- / Wiegeplatz
          w = 2.0; d = 2.0; const x = (i - (p.count - 1) / 2) * (w + 0.4);
          b.box(m.dark, 1.5, 0.08, 1.5, x, 0.04, 0); b.box(m.grey, 0.35, 1.3, 0.2, x + 0.95, 0.65, -0.6); b.box(mat('scaleLED', { color: 0x111827, emissive: 0x0ea5e9, emissiveIntensity: 0.3 }), 0.3, 0.18, 0.03, x + 0.95, 1.2, -0.49);
          pallet(b, m, x, 0.08, 0, 0.8, 1.2); b.box(m.cargo, 0.78, 0.8, 1.18, x, 0.62, 0, 0, 0, 0, CARGO_COLORS[3]);
        }
      }
      b.build(g);
      const W = p.count * w + (p.count - 1) * 0.4;
      return { group: g, info: { kind: 'station', stationKind: p.kind, footprint: { w: W, d } } };
    },
  },
});

// ---------------------------------------------------------------- Teleskopstapler (Telehandler)
CATALOG.telehandler = {
  label: 'Teleskopstapler', group: 'fz', icon: '⛟',
  defaults: { drive: 'Diesel', autonomous: false, driver: true, capacity: 3.5, liftHeight: 9.5, ast: 4.6, color: '#2e9e5b', speed: 3.0 },
  get schema() { return CATALOG.counterbalance.schema; },
  build(p) {
    const g = new THREE.Group(), m = materials(), b = new Batch();
    const body = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color), metalness: 0.3, roughness: 0.45 });
    b.box(body, 4.0, 0.7, 1.9, -0.2, 0.9, 0);                  // Rahmen
    b.box(body, 1.0, 1.9, 0.95, -0.6, 1.95, 0.42);              // Kabine
    b.box(m.glass, 0.98, 1.2, 0.02, -0.6, 2.2, 0.9);
    for (const x of [1.15, -1.55]) for (const s of [-1, 1]) { b.cyl(m.black, 0.62, 0.5, x, 0.62, s * 0.78, Math.PI / 2, 0, 0); b.cyl(m.grey, 0.3, 0.52, x, 0.62, s * 0.78, Math.PI / 2, 0, 0); }
    if (p.drive === 'Diesel') b.cyl(m.dark, 0.05, 0.7, -1.9, 2.0, -0.6);
    b.build(g);
    // Teleskoparm: Drehpunkt hinten, Neigung und Auszug folgen der Hubhöhe
    const boom = new THREE.Group(); boom.position.set(-1.6, 1.6, -0.3); g.add(boom);
    const bb = new Batch(); bb.box(body, 4.2, 0.4, 0.45, 2.1, 0, 0); bb.build(boom);
    const inner = new THREE.Group(); boom.add(inner); const ib = new Batch(); ib.box(m.grey, 3.2, 0.3, 0.35, 1.6, 0, 0); ib.build(inner);
    const carriage = new THREE.Group(); g.add(carriage);
    const cb = new Batch(); cb.box(m.dark, 0.1, 0.6, 1.2, 0.05, 0.3, 0); for (const s of [-1, 1]) cb.box(m.dark, 1.15, 0.06, 0.12, 0.65, 0.04, s * 0.32); cb.build(carriage);
    const v = { kind: 'telehandler', stages: [], freeLift: 99, carriage, turret: null, lift: 0 };
    v.onLift = h => {
      // Gabel bleibt waagerecht; Arm zielt vom Drehpunkt auf den Gabelträger vor dem Fahrzeug
      const tx = 2.6 + Math.min(1.5, h * 0.12), ty = Math.max(0.05, h) - 1.6 + 0.3, len = Math.hypot(tx + 1.6, ty);
      boom.rotation.z = Math.atan2(ty, tx + 1.6); inner.position.x = Math.max(0, len - 4.3);
      carriage.position.set(tx, Math.max(0.05, h), 0);
    };
    g.userData.vehicle = v; v.onLift(0);
    return { group: g, info: { kind: 'vehicle', footprint: { w: 6.2, d: 2.4 }, ast: p.ast, liftHeight: p.liftHeight, lifts: true } };
  },
};
