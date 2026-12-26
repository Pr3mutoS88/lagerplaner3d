// Gebäudeplanung und Arbeitssicherheit: Einzelstützen, Wände, Türen/Notausgänge, Lauf- und Fluchtwege,
// Anfahrschutz, Sicherheitseinrichtungen – sowie die mehrgeschossige, begehbare Lager-/Regalbühne.
// Ursprung = Mitte der Grundfläche, X = Länge, +Z = Vorderseite (bei Türen: Hallen-Innenseite).
import * as THREE from 'three';
import { CATALOG, Batch, materials, mat, rng, CARGO_COLORS, BIN_COLORS, floorText } from './models.js';

const sel = (k, l, opts) => [k, l, 'sel', opts];
const num = (k, l, a, b, s) => [k, l, 'num', a, b, s];
const int = (k, l, a, b) => [k, l, 'int', a, b];
const bool = (k, l) => [k, l, 'bool'];
const grp = l => ['#', l];
const GREEN = 0x16a34a, SAFETY_RED = 0xdc2626;

export const PATH_KINDS = {
  'Fluchtweg': { color: 0x16a34a, width: 1.2 },
  'Fußgängerweg': { color: 0xf3c010, width: 1.0 },
  'Fahrweg (Flurförderzeuge)': { color: 0xe5e7eb, width: 3.5 },
  'Gemeinsamer Verkehrsweg': { color: 0xf08a24, width: 4.5 },
};

// Einfacher Bodenstreifen entlang einer Polylinie (Breite w) – als Dreiecksnetz
function stripGeometry(pts, w, y) {
  const pos = [], idx = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(n - 1, i + 1)];
    let dx = c.x - a.x, dz = c.z - a.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    let nx = -dz, nz = dx;
    // Gehrung an Knickpunkten
    if (i > 0 && i < n - 1) {
      const d1x = b.x - a.x, d1z = b.z - a.z, L1 = Math.hypot(d1x, d1z) || 1, n1x = -d1z / L1, n1z = d1x / L1;
      const dot = nx * n1x + nz * n1z; const k = 1 / Math.max(0.35, dot); nx *= k; nz *= k;
    }
    pos.push(b.x + nx * w / 2, y, b.z + nz * w / 2, b.x - nx * w / 2, y, b.z - nz * w / 2);
    if (i < n - 1) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function offsetLine(pts, d) {
  return pts.map((b, i) => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
    let dx = c.x - a.x, dz = c.z - a.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    let nx = -dz, nz = dx;
    if (i > 0 && i < pts.length - 1) { const d1x = b.x - a.x, d1z = b.z - a.z, L1 = Math.hypot(d1x, d1z) || 1; const dot = nx * (-d1z / L1) + nz * (d1x / L1); const k = 1 / Math.max(0.35, dot); nx *= k; nz *= k; }
    return { x: b.x + nx * d, z: b.z + nz * d };
  });
}

Object.assign(CATALOG, {
  // ---------------------------------------------------------------- Einzelstütze
  column: {
    label: 'Stütze', group: 'gebaeude', icon: '■',
    defaults: { section: 'Beton 50 × 50 cm', height: 0, protection: true },
    schema: [grp('Stütze'), sel('section', 'Querschnitt', ['Beton 40 × 40 cm', 'Beton 50 × 50 cm', 'Beton 60 × 60 cm', 'Stahl HEB 300', 'Stahl HEB 400', 'Stahl rund Ø 30 cm']),
      num('height', 'Höhe [m] (0 = Hallenhöhe)', 0, 45, 0.1), bool('protection', 'Stützenschutz (Anfahrschutz)')],
    build(p, seed, ctx = {}) {
      const g = new THREE.Group(), m = materials(), b = new Batch();
      const H = p.height > 0 ? p.height : (ctx.hallHeight || 10);
      const s = p.section, steel = s.startsWith('Stahl'), sz = s.includes('60') ? 0.6 : s.includes('40 ×') ? 0.4 : s.includes('400') ? 0.4 : 0.3 + (s.includes('50') ? 0.2 : 0);
      const steelM = mat('steelCol', { color: 0x4b5563, metalness: 0.6, roughness: 0.4 });
      if (s.includes('rund')) b.cyl(steelM, 0.15, H, 0, H / 2, 0);
      else if (steel) { b.box(steelM, sz, H, 0.03, 0, H / 2, -sz / 2 + 0.015); b.box(steelM, sz, H, 0.03, 0, H / 2, sz / 2 - 0.015); b.box(steelM, 0.02, H, sz, 0, H / 2, 0); }
      else b.box(m.concrete, sz, H, sz, 0, H / 2, 0);
      if (p.protection) { const ps = sz + 0.25; for (const [x, z, w, d] of [[0, -ps / 2, ps, 0.06], [0, ps / 2, ps, 0.06], [-ps / 2, 0, 0.06, ps], [ps / 2, 0, 0.06, ps]]) b.box(m.yellow, w, 0.8, d, x, 0.4, z); for (let y = 0.15; y < 0.8; y += 0.3) b.box(m.black, ps + 0.01, 0.1, ps + 0.01, 0, y, 0); }
      b.build(g);
      const f = sz + (p.protection ? 0.3 : 0);
      return { group: g, info: { kind: 'structure', structure: 'column', height: H, footprint: { w: f, d: f } } };
    },
  },

  // ---------------------------------------------------------------- Wand / Trennwand
  wall: {
    label: 'Wand / Trennwand', group: 'gebaeude', icon: '▬',
    defaults: { kind: 'Mauerwerk', length: 10, height: 4, thickness: 0.24 },
    schema: [grp('Wand'), sel('kind', 'Art', ['Mauerwerk', 'Brandwand (F90)', 'Sandwichpaneel', 'Gitter-Trennwand', 'Glaswand (Büro)']),
      num('length', 'Länge [m]', 0.5, 200, 0.1), num('height', 'Höhe [m]', 1, 30, 0.1), num('thickness', 'Dicke [m]', 0.04, 0.5, 0.01)],
    build(p, seed, ctx = {}) {
      const g = new THREE.Group(), m = materials(), b = new Batch();
      const L = p.length, H = p.height, T = p.kind === 'Gitter-Trennwand' ? 0.05 : p.thickness;
      // Öffnungen für Türen und Tore in der Wand (ctx.openings: {c: Mitte entlang der Wand, w, h})
      const ops = (ctx.openings || []).map(o => ({ x0: Math.max(-L / 2, o.c - o.w / 2), x1: Math.min(L / 2, o.c + o.w / 2), h: Math.min(H, o.h) })).filter(o => o.x1 - o.x0 > 0.05).sort((a, c) => a.x0 - c.x0);
      const full = []; let cur = -L / 2;
      for (const o of ops) { if (o.x0 > cur + 0.01) full.push([cur, o.x0]); cur = Math.max(cur, o.x1); }
      if (cur < L / 2 - 0.01) full.push([cur, L / 2]);
      const piece = (x0, x1, y0, y1) => { // Wandstück in der Art der Wand
        const w = x1 - x0, xc = (x0 + x1) / 2, h = y1 - y0, yc = (y0 + y1) / 2; if (w < 0.01 || h < 0.01) return;
        if (p.kind === 'Gitter-Trennwand') {
          const grid = mat('meshWall', { color: 0x9ca3af, metalness: 0.5, roughness: 0.5, transparent: true, opacity: 0.45 });
          b.box(grid, w, h - (y0 ? 0.05 : 0.1), 0.01, xc, yc, 0); b.box(m.dark, w, 0.05, 0.05, xc, y1, 0); b.box(m.dark, w, 0.05, 0.05, xc, y0 ? y0 : 0.1, 0);
          for (const x of [x0, x1]) b.box(m.dark, 0.05, h, 0.05, x, yc, 0);
          for (let x = x0 + 2; x < x1 - 0.3; x += 2) b.box(m.dark, 0.05, h, 0.05, x, yc, 0);
        } else if (p.kind === 'Glaswand (Büro)') {
          if (y0 > 0) { b.box(m.grey, w, h, T, xc, yc, 0); return; }
          b.box(m.glass, w, h - 1.0, 0.02, xc, 1.0 + (h - 1.0) / 2, 0); b.box(m.grey, w, 1.0, T, xc, 0.5, 0); b.box(m.grey, w, 0.08, T, xc, y1 - 0.04, 0);
          for (const x of [x0, x1]) b.box(m.grey, 0.05, h, T, x, yc, 0);
          for (let x = x0 + 1.25; x < x1 - 0.3; x += 1.25) b.box(m.grey, 0.05, h, T, x, yc, 0);
        } else {
          const col = { 'Mauerwerk': 0xd6d3d1, 'Brandwand (F90)': 0xb8b5ae, 'Sandwichpaneel': 0xdfe3e6 }[p.kind];
          b.box(mat('wall_' + p.kind, { color: col, roughness: 0.85 }), w, h, T, xc, yc, 0);
          if (p.kind === 'Brandwand (F90)' && y1 > H - 0.3 && y0 < H - 0.5) b.box(mat('fwMark', { color: SAFETY_RED, roughness: 0.6 }), w, 0.15, T + 0.01, xc, H - 0.4, 0);
        }
      };
      for (const [x0, x1] of full) piece(x0, x1, 0, H);
      for (const o of ops) piece(o.x0, o.x1, o.h, H);                  // Sturz über der Öffnung
      b.build(g);
      return { group: g, info: { kind: 'structure', structure: 'wall', wallKind: p.kind, height: H, openings: ops.length, footprint: { w: L, d: Math.max(T, 0.05) } } };
    },
  },

  // ---------------------------------------------------------------- Tür / Notausgang
  door: {
    label: 'Tür / Notausgang', group: 'gebaeude', icon: '⌐',
    defaults: { kind: 'Notausgang', width: 1.0, height: 2.1, exit: true },
    schema: [grp('Tür'), sel('kind', 'Art', ['Notausgang', 'Tür einflügelig', 'Tür zweiflügelig', 'Brandschutztür T30', 'Schnelllauftor', 'Rolltor', 'Feuerschutz-Schiebetor T90']),
      num('width', 'Lichte Breite [m]', 0.8, 8, 0.05), num('height', 'Lichte Höhe [m]', 2.0, 6, 0.05), bool('exit', 'Ausgang ins Freie (zählt als Fluchtweg-Ausgang)')],
    build(p) {
      // Lokal: X entlang der Wand, +Z zeigt in die Halle
      const g = new THREE.Group(), m = materials(), b = new Batch();
      const W = p.width, H = p.height, fast = p.kind === 'Schnelllauftor' || p.kind === 'Rolltor', slide = p.kind.startsWith('Feuerschutz-Schiebetor');
      const frame = mat(p.kind === 'Notausgang' ? 'doorGreen' : 'doorFrame', { color: p.kind === 'Notausgang' ? GREEN : 0x6b7280, roughness: 0.5, metalness: 0.3 });
      for (const s of [-1, 1]) b.box(frame, 0.08, H + 0.08, 0.14, s * (W / 2 + 0.04), (H + 0.08) / 2, 0.03);
      b.box(frame, W + 0.16, 0.08, 0.14, 0, H + 0.04, 0.03);
      const roll = p.kind === 'Rolltor';
      const leaf = mat(roll ? 'rollDoor' : fast ? 'fastDoor' : p.kind.includes('Brand') || slide ? 'fireDoor' : 'doorLeaf', { color: roll ? 0x9ca3af : fast ? 0x2563eb : p.kind.includes('Brand') || slide ? 0xb91c1c : 0xe5e7eb, roughness: 0.6 });
      if (fast) { b.box(leaf, W, H * 0.25, 0.04, 0, H * 0.87, 0.02); if (roll) b.box(m.grey, W + 0.2, 0.45, 0.45, 0, H + 0.3, 0.25); } // geöffnet, Rolltor mit Wickelkasten
      else if (slide) { b.box(leaf, W, H, 0.08, W + 0.05, H / 2, 0.12); b.box(m.grey, 2 * W + 0.3, 0.12, 0.12, W / 2, H + 0.12, 0.12); } // geöffnet neben der Öffnung
      else if (p.kind === 'Tür zweiflügelig') for (const s of [-1, 1]) b.box(leaf, W / 2 - 0.02, H - 0.02, 0.05, s * W / 4, H / 2, 0.02);
      else b.box(leaf, W - 0.02, H - 0.02, 0.05, 0, H / 2, 0.02);
      if (!fast && !slide) { b.box(m.chrome, 0.15, 0.03, 0.06, W / 2 - 0.2, 1.05, 0.08); if (p.kind === 'Notausgang') b.box(m.chrome, W * 0.7, 0.04, 0.04, 0, 1.0, 0.1); } // Panikstange
      b.build(g);
      if (p.kind === 'Notausgang' || p.exit) { // Rettungszeichen E002 (stilisiert) über der Tür, innen
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), mat('exitSign', { color: GREEN, emissive: GREEN, emissiveIntensity: 0.5 }));
        sign.position.set(0, H + 0.35, 0.12); g.add(sign);
        const t = floorText('NOTAUSGANG', 0xffffff, 0.5, 0.12); t.rotation.set(0, 0, 0); t.position.set(0, H + 0.35, 0.125); g.add(t);
      }
      // Schwenkbereich am Boden
      if (!fast && !slide) {
        const arc = new THREE.Mesh(new THREE.RingGeometry(W - 0.03, W, 24, 1, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b7280, transparent: true, opacity: 0.6 }));
        arc.rotation.x = -Math.PI / 2; arc.position.set(-W / 2, 0.01, 0.05); arc.renderOrder = 2; g.add(arc);
      }
      return { group: g, info: { kind: 'door', exit: !!(p.exit || p.kind === 'Notausgang'), footprint: { w: W + 0.2, d: 0.2 } } };
    },
  },

  // ---------------------------------------------------------------- Lauf-, Flucht- und Fahrwege (Bodenmarkierung)
  path: {
    label: 'Weg (Lauf-/Fluchtweg)', group: 'gebaeude', icon: '⋯',
    defaults: { kind: 'Fluchtweg', width: 1.2, pts: [], signs: true },
    schema: [grp('Weg'), sel('kind', 'Art', Object.keys(PATH_KINDS)), num('width', 'Breite [m]', 0.6, 10, 0.05), bool('signs', 'Richtungspfeile / Rettungszeichen')],
    build(p) {
      const g = new THREE.Group(), pts = p.pts || [], k = PATH_KINDS[p.kind] || PATH_KINDS['Fußgängerweg'];
      let len = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (const q of pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
      for (let i = 0; i < pts.length - 1; i++) len += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
      if (pts.length >= 2) {
        const fill = new THREE.Mesh(stripGeometry(pts, p.width, 0.007), new THREE.MeshBasicMaterial({ color: k.color, transparent: true, opacity: p.kind.startsWith('Fahrweg') ? 0.08 : 0.18, depthWrite: false, side: THREE.DoubleSide }));
        fill.renderOrder = 1; g.add(fill);
        const lineM = new THREE.MeshBasicMaterial({ color: k.color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
        for (const s of [-1, 1]) { const e = new THREE.Mesh(stripGeometry(offsetLine(pts, s * (p.width / 2 - 0.05)), 0.1, 0.009), lineM); e.renderOrder = 2; g.add(e); }
        if (p.kind === 'Fußgängerweg' || p.kind === 'Gemeinsamer Verkehrsweg') { // Zebrastreifen am Anfang
          const a = pts[0], c = pts[1], L = Math.hypot(c.x - a.x, c.z - a.z) || 1, dx = (c.x - a.x) / L, dz = (c.z - a.z) / L;
          for (let i = 0; i < 5; i++) { const t = 0.3 + i * 0.5; const zb = new THREE.Mesh(new THREE.PlaneGeometry(0.25, p.width - 0.3), new THREE.MeshBasicMaterial({ color: 0xffffff })); zb.rotation.set(-Math.PI / 2, 0, -Math.atan2(dz, dx)); zb.position.set(a.x + dx * t, 0.01, a.z + dz * t); zb.renderOrder = 3; g.add(zb); }
        }
        if (p.signs) { // Pfeile alle ~8 m in Wegrichtung
          const arrowM = new THREE.MeshBasicMaterial({ color: p.kind === 'Fluchtweg' ? GREEN : 0x374151 });
          let acc = 4;
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i], c = pts[i + 1], L = Math.hypot(c.x - a.x, c.z - a.z); if (L < 0.01) continue;
            const ang = -Math.atan2(c.z - a.z, c.x - a.x), s = Math.min(0.5, p.width * 0.35);
            for (; acc < L; acc += 8) {
              const sh = new THREE.Shape([new THREE.Vector2(-s, -s * 0.5), new THREE.Vector2(0, -s * 0.5), new THREE.Vector2(0, -s), new THREE.Vector2(s, 0), new THREE.Vector2(0, s), new THREE.Vector2(0, s * 0.5), new THREE.Vector2(-s, s * 0.5)]);
              const ar = new THREE.Mesh(new THREE.ShapeGeometry(sh), arrowM); ar.rotation.set(-Math.PI / 2, 0, ang);
              ar.position.set(a.x + (c.x - a.x) * acc / L, 0.012, a.z + (c.z - a.z) * acc / L); ar.renderOrder = 3; g.add(ar);
            }
            acc -= L;
          }
          if (p.kind === 'Fluchtweg') { // Rettungszeichen-Schilder an Pfosten (alle ~15 m)
            const post = mat('signPost', { color: 0x9ca3af, metalness: 0.5 }), plate = mat('exitSign', { color: GREEN, emissive: GREEN, emissiveIntensity: 0.5 });
            let a2 = 2;
            for (let i = 0; i < pts.length - 1; i++) {
              const a = pts[i], c = pts[i + 1], L = Math.hypot(c.x - a.x, c.z - a.z); if (L < 0.01) continue;
              const nx = -(c.z - a.z) / L, nz = (c.x - a.x) / L, ang = -Math.atan2(c.z - a.z, c.x - a.x);
              for (; a2 < L; a2 += 15) {
                const x = a.x + (c.x - a.x) * a2 / L + nx * (p.width / 2 + 0.15), z = a.z + (c.z - a.z) * a2 / L + nz * (p.width / 2 + 0.15);
                const pm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 8), post); pm.position.set(x, 1.2, z); g.add(pm);
                const sg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.02), plate); sg.position.set(x, 2.35, z); sg.rotation.y = ang; g.add(sg);
              }
              a2 -= L;
            }
          }
        }
        const i = Math.floor((pts.length - 1) / 2), a = pts[i], c = pts[i + 1];
        const t = floorText(p.kind === 'Fluchtweg' ? 'FLUCHTWEG' : p.kind.split(' ')[0].toUpperCase(), k.color === 0xe5e7eb ? 0x6b7280 : k.color, Math.min(4, Math.max(1.5, p.width * 2)), Math.min(0.6, p.width * 0.4));
        t.position.set((a.x + c.x) / 2, 0.013, (a.z + c.z) / 2); t.rotation.set(-Math.PI / 2, 0, -Math.atan2(c.z - a.z, c.x - a.x)); g.add(t);
      }
      g.traverse(c => { c.castShadow = false; c.receiveShadow = false; c.userData.flow = true; });
      return { group: g, info: { kind: 'path', pathKind: p.kind, length: len, footprint: { w: Math.max(0.5, x1 - x0 + p.width), d: Math.max(0.5, z1 - z0 + p.width) }, center: { x: (x0 + x1) / 2 || 0, z: (z0 + z1) / 2 || 0 } } };
    },
  },

  // ---------------------------------------------------------------- Anfahrschutz (freistehend)
  barrier: {
    label: 'Anfahrschutz', group: 'gebaeude', icon: '⊓',
    defaults: { kind: 'Rammschutzbügel', length: 1.0 },
    schema: [grp('Anfahrschutz'), sel('kind', 'Art', ['Rammschutzbügel', 'Poller', 'Leitplanke (Anfahrschutz-Geländer)', 'Fußgänger-Schutzgeländer', 'Regal-Endschutz', 'Eckschutz']), num('length', 'Länge [m]', 0.2, 100, 0.05)],
    build(p) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), L = p.length, k = p.kind;
      const stripes = (x, h, w) => { for (let y = 0.1; y < h; y += 0.25) b.box(m.black, w + 0.005, 0.08, w + 0.005, x, y, 0); };
      let h = 0.4, d = 0.15;
      if (k === 'Rammschutzbügel') { h = 0.6; for (const s of [-1, 1]) { b.box(m.yellow, 0.09, h, 0.09, s * (L / 2 - 0.05), h / 2, 0); stripes(s * (L / 2 - 0.05), h, 0.09); } b.box(m.yellow, L, 0.09, 0.09, 0, h, 0); b.box(m.yellow, L, 0.07, 0.07, 0, 0.3, 0); }
      else if (k === 'Poller') { h = 1.0; const n = Math.max(1, Math.round(L / 1.5) + 1); for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : -L / 2 + i * L / (n - 1); b.cyl(m.yellow, 0.07, h, x, h / 2, 0); for (let y = 0.2; y < h; y += 0.3) b.cyl(m.black, 0.072, 0.08, x, y, 0); } d = 0.16; }
      else if (k === 'Leitplanke (Anfahrschutz-Geländer)') { h = 0.5; const n = Math.max(2, Math.ceil(L / 1.5) + 1); for (let i = 0; i < n; i++) b.box(m.yellow, 0.1, h, 0.1, -L / 2 + i * L / (n - 1), h / 2, 0); b.box(m.yellow, L, 0.2, 0.06, 0, 0.35, 0.06); b.box(m.black, L, 0.04, 0.065, 0, 0.35, 0.06); d = 0.25; }
      else if (k === 'Fußgänger-Schutzgeländer') { h = 1.1; const n = Math.max(2, Math.ceil(L / 1.5) + 1); for (let i = 0; i < n; i++) b.box(m.yellow, 0.06, h, 0.06, -L / 2 + i * L / (n - 1), h / 2, 0); for (const y of [0.15, 0.6, 1.1]) b.box(m.yellow, L, 0.05, 0.05, 0, y, 0); d = 0.1; }
      else if (k === 'Regal-Endschutz') { h = 0.4; for (const s of [-1, 1]) b.box(m.yellow, 0.12, h, 0.12, s * (L / 2 - 0.06), h / 2, 0); b.box(m.yellow, L, 0.15, 0.12, 0, 0.3, 0); b.box(m.black, L, 0.04, 0.125, 0, 0.3, 0); d = 0.15; }
      else { h = 0.4; b.box(m.yellow, 0.4, h, 0.06, 0, h / 2, -0.17); b.box(m.yellow, 0.06, h, 0.4, -0.17, h / 2, 0); stripes(-0.17, h, 0.06); d = 0.4; }
      b.build(g);
      return { group: g, info: { kind: 'barrier', barrierKind: k, height: h, footprint: { w: k === 'Eckschutz' ? 0.4 : L, d } } };
    },
  },

  // ---------------------------------------------------------------- Sicherheitseinrichtungen
  safety: {
    label: 'Sicherheitseinrichtung', group: 'gebaeude', icon: '✚',
    defaults: { kind: 'Feuerlöscher' },
    schema: [grp('Einrichtung'), sel('kind', 'Art', ['Feuerlöscher', 'Wandhydrant', 'Erste-Hilfe-Station', 'Augendusche', 'Defibrillator (AED)', 'Sammelplatz', 'Brandmelder (Handmelder)'])],
    build(p) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), k = p.kind;
      const red = mat('safRed', { color: SAFETY_RED, roughness: 0.5 }), green = mat('safGreen', { color: GREEN, roughness: 0.5 }), white = mat('safWhite', { color: 0xffffff, roughness: 0.6 });
      const post = (h) => b.box(m.grey, 0.06, h, 0.06, 0, h / 2, -0.1);
      let label = '', col = SAFETY_RED;
      if (k === 'Feuerlöscher') { post(1.6); b.cyl(red, 0.09, 0.55, 0, 0.95, 0); b.cyl(m.dark, 0.03, 0.12, 0, 1.28, 0); label = 'F'; }
      else if (k === 'Wandhydrant') { post(1.8); b.box(red, 0.75, 0.75, 0.25, 0, 1.2, 0); b.box(white, 0.5, 0.06, 0.01, 0, 1.25, 0.13); label = 'H'; }
      else if (k === 'Erste-Hilfe-Station') { post(1.8); b.box(green, 0.5, 0.4, 0.15, 0, 1.4, 0); b.box(white, 0.25, 0.07, 0.01, 0, 1.4, 0.08); b.box(white, 0.07, 0.25, 0.01, 0, 1.4, 0.08); label = '+'; col = GREEN; }
      else if (k === 'Augendusche') { post(1.6); b.box(green, 0.35, 0.25, 0.2, 0, 1.2, 0); b.cyl(m.chrome, 0.05, 0.12, 0, 1.0, 0.1); label = 'A'; col = GREEN; }
      else if (k === 'Defibrillator (AED)') { post(1.8); b.box(green, 0.4, 0.45, 0.18, 0, 1.4, 0); b.box(white, 0.18, 0.18, 0.01, 0, 1.42, 0.1); label = 'AED'; col = GREEN; }
      else if (k === 'Sammelplatz') { b.cyl(m.grey, 0.04, 2.5, 0, 1.25, 0); b.box(green, 0.6, 0.6, 0.03, 0, 2.3, 0); b.box(white, 0.4, 0.06, 0.01, 0, 2.3, 0.02); label = 'S'; col = GREEN; }
      else { post(1.5); b.box(red, 0.15, 0.15, 0.06, 0, 1.4, 0); b.box(white, 0.08, 0.08, 0.01, 0, 1.4, 0.035); label = 'M'; }
      b.build(g);
      const mark = new THREE.Mesh(new THREE.CircleGeometry(0.45, 24), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25 })); mark.rotation.x = -Math.PI / 2; mark.position.y = 0.008; g.add(mark);
      return { group: g, info: { kind: 'safety', safetyKind: k, label, footprint: { w: 0.6, d: 0.6 } } };
    },
  },

  // ---------------------------------------------------------------- Lagerbühne / Regalbühne (mehrgeschossig, begehbar)
  mezzanine: {
    label: 'Lagerbühne / Regalbühne', group: 'bau2', icon: '⊞',
    defaults: { type: 'Lagerbühne (freitragend)', width: 12, depth: 8, floors: 1, floorHeight: 3.2, gridX: 4, gridZ: 4, load: 500, deck: 'Gitterrost',
      stairs: 'vorne rechts', stairType: 'Podesttreppe', stairs2: false, gates: 1, gateType: 'Wippschranke (Palettenschleuse)', shelving: 'oben', shelfDepth: 0.5, aisle: 1.0 },
    schema: [
      grp('Bauart'), sel('type', 'Bauart', ['Lagerbühne (freitragend)', 'Regalbühne (regalgestützt)']), int('floors', 'Begehbare Ebenen (Geschosse über Boden)', 1, 4),
      grp('Maße'), num('width', 'Breite [m]', 3, 80, 0.5), num('depth', 'Tiefe [m]', 2, 60, 0.5), num('floorHeight', 'Geschosshöhe [m]', 2.2, 6, 0.05),
      num('gridX', 'Stützenraster Breite [m] (freitragend)', 2, 10, 0.5), num('gridZ', 'Stützenraster Tiefe [m] (freitragend)', 2, 10, 0.5),
      grp('Belag & Last'), sel('deck', 'Bodenbelag', ['Gitterrost', 'Spanplatte (P6/P7)', 'Stahl-Tränenblech']), int('load', 'Flächenlast [kg/m²]', 250, 2000),
      grp('Treppen & Übergabe'), sel('stairs', 'Haupttreppe', ['vorne rechts', 'vorne links', 'hinten rechts', 'hinten links']), sel('stairType', 'Treppenart', ['Podesttreppe', 'gerade Treppe']),
      bool('stairs2', 'Zweite Treppe (Fluchttreppe) gegenüber'), int('gates', 'Palettenübergabetore je Ebene', 0, 4), sel('gateType', 'Übergabetor', ['Wippschranke (Palettenschleuse)', 'Schwenktor']),
      grp('Regale'), sel('shelving', 'Fachbodenregale', ['oben', 'unten', 'alle Ebenen', 'keine']), num('shelfDepth', 'Regaltiefe je Seite [m]', 0.3, 0.8, 0.05), num('aisle', 'Gangbreite zwischen Regalen [m]', 0.75, 2.0, 0.05),
    ],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      // Kompatibilität mit älteren Projekten
      const FH = p.floorHeight ?? p.deckHeight ?? 3.2, floors = p.floors ?? 1, W = p.width, D = p.depth;
      const shelving = p.shelving ?? (p.shelvesTop && p.shelvesBelow ? 'alle Ebenen' : p.shelvesBelow ? 'unten' : p.shelvesTop === false ? 'keine' : 'oben');
      const stairsPos = ['vorne rechts', 'vorne links', 'hinten rechts', 'hinten links'].includes(p.stairs) ? p.stairs : 'vorne rechts';
      const rackSupported = (p.type || '').startsWith('Regalbühne');
      const deckM = p.deck === 'Spanplatte (P6/P7)' ? mat('deckWood', { color: 0xc9a46e, roughness: 0.9 }) : p.deck === 'Stahl-Tränenblech' ? mat('deckPlate', { color: 0x8b9299, metalness: 0.7, roughness: 0.35 }) : mat('grating', { color: 0x9aa1a8, metalness: 0.6, roughness: 0.5 });
      const sd = p.shelfDepth ?? 0.5, aisle = p.aisle ?? 1.0, rowPitch = 2 * sd + 0.04 + aisle;
      const rows = Math.max(1, Math.floor((D - 0.3) / rowPitch)), rowLen = W - 0.6, bayW = 1.0, bays = Math.max(1, Math.floor(rowLen / (bayW + 0.04)));
      const rowZ = k => -D / 2 + 0.3 + aisle / 2 + sd + 0.02 + k * rowPitch;
      let shelves = 0;
      const shelfLevel = (y0, h, structural) => {
        for (let k = 0; k < rows; k++) {
          const zc = rowZ(k); if (zc + sd > D / 2 - 0.1) break;
          for (const side of [-1, 1]) {
            const z = zc + side * (sd / 2 + 0.02);
            for (let i = 0; i <= bays; i++) { const x = -rowLen / 2 + i * (bayW + 0.04); for (const s of [-1, 1]) b.box(structural ? m.upright : m.galv, structural ? 0.06 : 0.04, h, structural ? 0.06 : 0.04, x, y0 + h / 2, z + s * (sd / 2 - 0.02)); }
            for (let i = 0; i < bays; i++) {
              const x = -rowLen / 2 + 0.02 + bayW / 2 + i * (bayW + 0.04);
              for (let l = 0; l < 5; l++) {
                const y = y0 + 0.12 + l * (h - 0.25) / 4; b.box(m.galv, bayW, 0.03, sd - 0.02, x, y, z); shelves++;
                if (l < 4 && r() < 0.72) b.box(m.cargo, bayW - 0.1, Math.min(0.3, (h - 0.25) / 4 - 0.05), sd - 0.08, x, y + 0.16, z, 0, 0, 0, r() < 0.5 ? BIN_COLORS[Math.floor(r() * BIN_COLORS.length)] : CARGO_COLORS[Math.floor(r() * 3)]);
              }
            }
          }
        }
      };
      // Tragwerk
      const nx = Math.max(1, Math.round(W / p.gridX)), nz = Math.max(1, Math.round(D / p.gridZ));
      for (let f = 1; f <= floors; f++) {
        const y = f * FH, y0 = (f - 1) * FH;
        if (!rackSupported) {
          for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) b.box(m.upright, 0.16, FH, 0.16, -W / 2 + i * W / nx, y0 + FH / 2, -D / 2 + k * D / nz);
          for (let i = 0; i <= nx; i++) b.box(m.upright, 0.12, 0.35, D, -W / 2 + i * W / nx, y - 0.2, 0);
          for (let k = 0; k <= nz; k++) b.box(m.upright, W, 0.25, 0.1, 0, y - 0.18, -D / 2 + k * D / nz);
        } else {
          for (const s of [-1, 1]) for (let i = 0; i <= nx; i++) b.box(m.upright, 0.08, FH, 0.08, -W / 2 + i * W / nx, y0 + FH / 2, s * (D / 2 - 0.04)); // Randstützen
          b.box(m.upright, W, 0.12, 0.08, 0, y - 0.06, -D / 2 + 0.04); b.box(m.upright, W, 0.12, 0.08, 0, y - 0.06, D / 2 - 0.04);
          for (let k = 0; k < rows; k++) b.box(m.upright, W, 0.1, 2 * sd + 0.1, 0, y - 0.05, rowZ(k));
        }
        b.box(deckM, W, 0.05, D, 0, y, 0);
        b.box(m.yellow, W, 0.12, 0.02, 0, y + 0.06, D / 2 + 0.01); // Fußleiste vorne
      }
      // Regale
      for (let f = 0; f <= floors; f++) {
        const y0 = f * FH + (f > 0 ? 0.03 : 0), h = f < floors ? Math.min(FH - 0.4, 2.5) : 2.2;
        const show = rackSupported && f < floors ? true : shelving === 'alle Ebenen' ? true : shelving === 'oben' ? f === floors : shelving === 'unten' ? f === 0 : false;
        if (show) shelfLevel(y0, rackSupported && f < floors ? FH - 0.15 : h, rackSupported && f < floors);
      }
      // Treppen
      const stairList = [{ pos: stairsPos }];
      if (p.stairs2) stairList.push({ pos: stairsPos.replace('vorne', 'X').replace('hinten', 'vorne').replace('X', 'hinten').replace('rechts', 'Y').replace('links', 'rechts').replace('Y', 'links') });
      const tread = 0.27, rise = 0.18, sw = 1.0;
      let extraX0 = 0, extraX1 = 0;
      const stairAccess = [];
      for (const st of stairList) {
        const right = st.pos.includes('rechts'), front = st.pos.startsWith('vorne');
        const sx = right ? W / 2 + (p.stairType === 'Podesttreppe' ? sw + 0.05 : sw / 2 + 0.05) : -W / 2 - (p.stairType === 'Podesttreppe' ? sw + 0.05 : sw / 2 + 0.05);
        if (right) extraX1 = Math.max(extraX1, p.stairType === 'Podesttreppe' ? 2 * sw + 0.1 : sw + 0.1); else extraX0 = Math.max(extraX0, p.stairType === 'Podesttreppe' ? 2 * sw + 0.1 : sw + 0.1);
        const zEdge = front ? D / 2 : -D / 2, dir = front ? -1 : 1; // Lauf entlang der Seite ins Innere der Grundfläche
        for (let f = 0; f < floors; f++) {
          const y0 = f * FH, steps = Math.ceil(FH / rise), rh = FH / steps;
          if (p.stairType === 'Podesttreppe') {
            const half = Math.ceil(steps / 2), run = half * tread, inner = right ? sx - sw / 2 - 0.02 : sx + sw / 2 + 0.02, outer = right ? sx + sw / 2 + 0.02 : sx - sw / 2 - 0.02;
            for (let s = 0; s < half; s++) b.box(m.galv, sw, 0.04, tread + 0.02, outer, y0 + (s + 1) * rh, zEdge + dir * (0.1 + s * tread + tread / 2));
            const zL = zEdge + dir * (0.1 + run + 0.6); b.box(m.galv, 2 * sw + 0.04, 0.05, 1.2, sx, y0 + half * rh, zL); // Zwischenpodest
            for (let s = 0; s < steps - half; s++) b.box(m.galv, sw, 0.04, tread + 0.02, inner, y0 + (half + s + 1) * rh, zEdge + dir * (0.1 + run - s * tread - tread / 2));
            b.box(m.galv, 2 * sw + 0.04, 0.05, 1.0, sx, y0 + FH, zEdge + dir * (-0.4)); // Austrittspodest
            for (const xs of [outer + (right ? sw / 2 : -sw / 2)]) { b.strut(m.yellow, 0.04, new THREE.Vector3(xs, y0 + 1.0, zEdge + dir * 0.1), new THREE.Vector3(xs, y0 + half * rh + 1.0, zEdge + dir * (0.1 + run))); }
            b.box(m.yellow, 0.04, 1.1, 1.2, outer + (right ? sw / 2 : -sw / 2), y0 + half * rh + 0.55, zL);
            for (const k of [-1, 1]) b.box(m.dark, 0.08, y0 + FH, 0.08, sx + k * sw, (y0 + FH) / 2, zL + 0.55 * dir); // Podeststützen
          } else {
            const run = steps * tread;
            for (let s = 0; s < steps; s++) b.box(m.galv, sw, 0.04, tread + 0.02, sx, y0 + (s + 1) * rh, zEdge + dir * (0.1 + run - s * tread - tread / 2));
            for (const k of [-1, 1]) b.strut(m.yellow, 0.04, new THREE.Vector3(sx + k * sw / 2, y0 + 1.0, zEdge + dir * (0.1 + run)), new THREE.Vector3(sx + k * sw / 2, y0 + FH + 1.0, zEdge + dir * 0.1));
            b.box(m.galv, sw + 0.04, 0.05, 0.9, sx, y0 + FH, zEdge + dir * (-0.35));
          }
        }
        stairAccess.push({ x: right ? W / 2 : -W / 2, z: zEdge + dir * -0.4 });
      }
      // Geländer: Handlauf 1,1 m, Knieleiste 0,5 m, Fußleiste – Lücken an Treppenaustritt und Übergabetoren
      const gates = p.gates ?? (p.gate ? 1 : 0), gateW = 2.6;
      const gateXs = Array.from({ length: gates }, (_, i) => -W / 2 + (i + 1) * W / (gates + 1));
      const rail = (x0, z0, x1, z1, y) => { const len = Math.hypot(x1 - x0, z1 - z0); if (len < 0.1) return; const ang = -Math.atan2(z1 - z0, x1 - x0); for (const yy of [0.5, 1.1]) b.box(m.yellow, len, 0.04, 0.04, (x0 + x1) / 2, y + yy, (z0 + z1) / 2, 0, ang, 0); b.box(m.yellow, len, 0.12, 0.02, (x0 + x1) / 2, y + 0.08, (z0 + z1) / 2, 0, ang, 0); for (let t = 0; t <= len + 0.01; t += 1.5) b.box(m.yellow, 0.04, 1.1, 0.04, x0 + (x1 - x0) * Math.min(1, t / len), y + 0.55, z0 + (z1 - z0) * Math.min(1, t / len)); };
      for (let f = 1; f <= floors; f++) {
        const y = f * FH;
        // vorne mit Toren
        let cur = -W / 2; for (const gx of gateXs) { rail(cur, D / 2, gx - gateW / 2, D / 2, y); cur = gx + gateW / 2; } rail(cur, D / 2, W / 2, D / 2, y);
        rail(-W / 2, -D / 2, W / 2, -D / 2, y);
        for (const sx of [-1, 1]) { // Seiten mit Öffnung am Treppenaustritt
          const acc = stairAccess.filter(a => Math.sign(a.x) === sx);
          if (!acc.length) { rail(sx * W / 2, -D / 2, sx * W / 2, D / 2, y); continue; }
          const az = acc[0].z, gap = 1.1; rail(sx * W / 2, -D / 2, sx * W / 2, Math.max(-D / 2, az - gap / 2), y); rail(sx * W / 2, Math.min(D / 2, az + gap / 2), sx * W / 2, D / 2, y);
        }
        for (const gx of gateXs) { // Übergabetore
          if ((p.gateType || '').startsWith('Wippschranke')) {
            for (const s of [-1, 1]) b.box(m.red, 0.08, 1.4, 0.08, gx + s * gateW / 2, y + 0.7, D / 2 - 0.05), b.box(m.red, 0.08, 1.4, 0.08, gx + s * gateW / 2, y + 0.7, D / 2 - 1.3);
            b.box(m.yellow, gateW, 0.06, 0.06, gx, y + 1.1, D / 2 - 0.05); b.box(m.yellow, gateW, 0.06, 0.06, gx, y + 1.1, D / 2 - 1.3); // eine Schranke immer zu
          } else { b.box(m.red, gateW, 0.06, 0.06, gx, y + 1.1, D / 2 + 0.4); for (const s of [-1, 1]) b.box(m.red, 0.06, 1.1, 0.06, gx + s * gateW / 2, y + 0.55, D / 2 + 0.4); }
        }
      }
      b.build(g);
      // Belastungsschilder je Ebene
      for (let f = 1; f <= floors; f++) { const sign = floorText(`max. ${p.load} kg/m²`, 0x111111, 1.2, 0.18); sign.rotation.set(0, 0, 0); sign.position.set(-W / 2 + 1, f * FH + 1.3, D / 2 + 0.03); g.add(sign); }
      // Fluchtweg auf der Bühne: weiteste Stelle bis zum nächsten Treppenaustritt (Luftlinie)
      let far = 0; for (const [cx, cz] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2], [0, 0]]) far = Math.max(far, Math.min(...stairAccess.map(a => Math.hypot(a.x - cx, a.z - cz))));
      // Grundfläche symmetrisch um Treppen erweitern
      const ext = Math.max(extraX0, extraX1);
      return { group: g, info: { kind: 'structure', structure: 'mezzanine', rackSupported, floors, area: W * D * floors, deckArea: W * D, shelves, stairs: stairList.length, escapeFar: far, load: p.load,
        height: floors * FH + 1.1 + (['oben', 'alle Ebenen'].includes(shelving) ? 2.2 : 0), footprint: { w: W + 2 * ext, d: D } } };
    },
  },
});
