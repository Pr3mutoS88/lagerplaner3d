// Parametrische 3D-Modelle für Regale, Halle und Flurförderzeuge.
// Einheiten: Meter. Y = oben. Ursprung jedes Objekts = Mitte der Grundfläche auf Bodenhöhe.
// Lokale X-Achse = Regallänge (Gangrichtung), lokale Z-Achse = Regaltiefe.
import * as THREE from 'three';

export const DRIVES = ['Elektro Li-Ion', 'Elektro Blei-Säure', 'Treibgas (LPG)', 'Diesel', 'Brennstoffzelle (H₂)'];

// ---------------------------------------------------------------- Materialien
const M = {};
export function mat(key, opts) {
  if (!M[key]) { M[key] = new THREE.MeshStandardMaterial(opts); M[key].name = key; }
  return M[key];
}
export function materials() {
  return {
    upright:  mat('upright',  { color: 0x1f4e8c, metalness: 0.35, roughness: 0.45 }),
    beam:     mat('beam',     { color: 0xe8711a, metalness: 0.3,  roughness: 0.45 }),
    galv:     mat('galv',     { color: 0xc3c9cf, metalness: 0.75, roughness: 0.32 }),
    grey:     mat('grey',     { color: 0x7d858e, metalness: 0.4,  roughness: 0.5 }),
    dark:     mat('dark',     { color: 0x2b2f35, metalness: 0.4,  roughness: 0.55 }),
    black:    mat('black',    { color: 0x151515, metalness: 0.0,  roughness: 0.85 }),
    wood:     mat('wood',     { color: 0xc8a273, metalness: 0.0,  roughness: 0.9 }),
    cargo:    mat('cargo',    { color: 0xffffff, metalness: 0.0,  roughness: 0.8 }),
    yellow:   mat('yellow',   { color: 0xf3c010, metalness: 0.2,  roughness: 0.5 }),
    red:      mat('red',      { color: 0xc8312b, metalness: 0.2,  roughness: 0.5 }),
    concrete: mat('concrete', { color: 0xb9b6ae, metalness: 0.0,  roughness: 0.92 }),
    glass:    mat('glass',    { color: 0x9fc3d6, metalness: 0.1,  roughness: 0.1, transparent: true, opacity: 0.35 }),
    chrome:   mat('chrome',   { color: 0xdfe3e6, metalness: 0.95, roughness: 0.18 }),
  };
}

// ---------------------------------------------------------------- Instanz-Bündelung
// Sammelt viele Quader/Zylinder und baut pro Material ein InstancedMesh (schnell auch bei tausenden Teilen).
const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
export class Batch {
  constructor() { this.items = new Map(); }
  _add(geoKey, matObj, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0, color = null) {
    const key = geoKey + '|' + matObj.uuid;
    if (!this.items.has(key)) this.items.set(key, { geo: geoKey === 'box' ? BOX : CYL, mat: matObj, list: [] });
    this.items.get(key).list.push({ sx, sy, sz, x, y, z, rx, ry, rz, color });
  }
  box(m, sx, sy, sz, x, y, z, rx, ry, rz, color) { this._add('box', m, sx, sy, sz, x, y, z, rx, ry, rz, color); }
  cyl(m, r, len, x, y, z, rx, ry, rz, color) { this._add('cyl', m, 2 * r, len, 2 * r, x, y, z, rx, ry, rz, color); }
  // Strebe zwischen zwei Punkten (Quader mit Querschnitt w×w)
  strut(m, w, a, b) {
    const d = new THREE.Vector3().subVectors(b, a); const len = d.length();
    const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    this.box(m, w, len, w, mid.x, mid.y, mid.z, e.x, e.y, e.z);
  }
  build(group) {
    const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (const { geo, mat: m, list } of this.items.values()) {
      const im = new THREE.InstancedMesh(geo, m, list.length), colored = list.some(o => o.color !== null), c = new THREE.Color();
      list.forEach((it, i) => {
        e.set(it.rx, it.ry, it.rz); q.setFromEuler(e);
        p.set(it.x, it.y, it.z); s.set(it.sx, it.sy, it.sz);
        mtx.compose(p, q, s); im.setMatrixAt(i, mtx);
        if (colored) im.setColorAt(i, c.set(it.color ?? 0xffffff));
      });
      // Paletten und Ladegut in großen Regalen werfen keine Schatten (spart den halben Dreiecksaufwand im Schattendurchlauf)
      im.castShadow = !(list.length > 400 && (m.name === 'wood' || m.name === 'cargo')); im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    }
    return group;
  }
}

// deterministischer Zufall, damit Beladung beim Neuaufbau gleich bleibt
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const CARGO_COLORS = [0xb8895a, 0xc49a68, 0xa97c4f, 0xd8d4c8, 0xe9e7e0, 0x6b8fb3, 0xb3c4a0];
export const BIN_COLORS = [0x2d6fb7, 0x2d6fb7, 0xd23c33, 0xf0b400, 0x3a8f4b, 0x8c949c];


// ---------------------------------------------------------------- Bodenbeschriftung (Text als Textur)
export const ZONE_COLORS = { 'Wareneingang': 0x2e7dd1, 'Warenausgang': 0x2e9e5b, 'Bereitstellung': 0xe3a008, 'Kommissionierung': 0x8a5cc9, 'Verpackung': 0xd9480f, 'Verkehrsweg': 0x9aa3ad, 'Puffer / Leergut': 0x6b7280, 'Sperrfläche': 0xd63b2f, 'Büro / Sozial': 0x0f766e };
export function floorText(text, color, widthM, heightM, billboard = false) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), fs = 64;
  x.font = `700 ${fs}px Inter, Ubuntu, sans-serif`;
  const tw = Math.ceil(x.measureText(text).width) + 40;
  c.width = Math.min(2048, tw); c.height = fs + 30;
  x.font = `700 ${fs}px Inter, Ubuntu, sans-serif`;
  if (billboard) { x.fillStyle = 'rgba(25,28,32,0.85)'; x.beginPath(); x.roundRect(0, 0, c.width, c.height, 24); x.fill(); x.fillStyle = '#fff'; }
  else x.fillStyle = '#' + new THREE.Color(color).getHexString();
  x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const h = heightM, w = widthM || h * c.width / c.height, hh = widthM ? Math.min(h, widthM * c.height / c.width) : h;
  if (billboard) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    sp.scale.set(hh * c.width / c.height, hh, 1); sp.position.y = 1; sp.renderOrder = 12; sp.center.set(0.5, 0); return sp;
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, widthM ? hh : h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = 2; return m;
}

// ---------------------------------------------------------------- Geometrie-Helfer
export function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
export function distToPoly(x, z, poly) {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2));
    d = Math.min(d, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
  }
  return d;
}

// ---------------------------------------------------------------- Bausteine
export const PALLET_TYPES = { 'Euro 800×1200 (längs)': [0.8, 1.2], 'Industrie 1000×1200': [1.0, 1.2], 'Euro 1200×800 (quer)': [1.2, 0.8] };
export function pallet(b, m, x, y, z, w = 0.8, l = 1.2) {
  // Palette: w = Breite entlang der Traverse (X), l = Tiefe (Z), Höhe 144 mm
  b.box(m.wood, w, 0.022, l, x, y + 0.133, z);                               // Deckbretter
  for (const o of [-0.5, 0, 0.5]) b.box(m.wood, w, 0.1, 0.145, x, y + 0.072, z + o * (l - 0.145)); // Klotzreihen
  for (const o of [-0.5, 0, 0.5]) b.box(m.wood, 0.1, 0.022, l, x + o * (w - 0.1), y + 0.011, z);  // Bodenbretter
}
export function palletLoad(b, m, r, x, y, z, h, w = 0.8, l = 1.2) {
  h = Math.max(0.2, h * (0.85 + 0.15 * r()));
  const c = CARGO_COLORS[Math.floor(r() * CARGO_COLORS.length)];
  b.box(m.cargo, w - 0.02, h, l - 0.02, x, y + 0.144 + h / 2, z, 0, 0, 0, c);
}

// Ein Palettenregal-Block (eine Reihe), Ursprung Mitte, zOff = Versatz in Tiefe
export function palletRow(b, m, p, zOff, r, yOff = 0) {
  const uw = 0.1, ud = 0.075;                    // Stützenprofil
  const L = p.bays * p.bayWidth + (p.bays + 1) * uw;
  const D = p.depth, H = p.height;
  const lh = H / p.levels;                        // Ebenenabstand
  const beamH = 0.12;
  // Rahmen
  for (let i = 0; i <= p.bays; i++) {
    const x = -L / 2 + uw / 2 + i * (p.bayWidth + uw);
    for (const sz of [-1, 1]) b.box(m.upright, uw, H, ud, x, yOff + H / 2, zOff + sz * (D / 2 - ud / 2));
    // Diagonalverband im Rahmen (Zickzack)
    const zf = zOff + D / 2 - ud, zb = zOff - D / 2 + ud;
    const n = Math.max(2, Math.round(H / 1.0));
    for (let k = 0; k < n; k++) {
      const y0 = yOff + 0.15 + k * (H - 0.3) / n, y1 = yOff + 0.15 + (k + 1) * (H - 0.3) / n;
      b.strut(m.upright, 0.03, new THREE.Vector3(x, y0, k % 2 ? zf : zb), new THREE.Vector3(x, y1, k % 2 ? zb : zf));
    }
    b.box(m.upright, 0.03, 0.03, D - 2 * ud, x, yOff + 0.15, zOff);
    b.box(m.upright, 0.03, 0.03, D - 2 * ud, x, yOff + H - 0.15, zOff);
    b.box(m.dark, 0.16, 0.01, 0.16, x, yOff + 0.005, zOff + D / 2 - ud / 2);
    b.box(m.dark, 0.16, 0.01, 0.16, x, yOff + 0.005, zOff - D / 2 + ud / 2);
  }
  // Anfahrschutz an den Stirnseiten (gelb)
  if (p.protection !== false) for (const sx of [-1, 1]) {
    b.box(m.yellow, 0.1, 0.4, D + 0.15, sx * (L / 2 + 0.12), yOff + 0.2, zOff);
  }
  const [pw, pl] = PALLET_TYPES[p.palletType] || [0.8, 1.2];
  const nPal = Math.max(1, Math.floor((p.bayWidth - 0.075) / (pw + 0.075)));
  const gap = (p.bayWidth - nPal * pw) / (nPal + 1);
  const loadH = Math.max(0.3, p.loadHeight || 1.2);                 // Ladeeinheit inkl. Palette
  let places = 0;
  for (let i = 0; i < p.bays; i++) {
    const x0 = -L / 2 + uw + i * (p.bayWidth + uw);
    for (let lv = 0; lv < p.levels; lv++) {
      const y = yOff + lv * lh;
      if (lv > 0) for (const sz of [-1, 1]) b.box(m.beam, p.bayWidth, beamH, 0.05, x0 + p.bayWidth / 2, y - beamH / 2, zOff + sz * (D / 2 - 0.025));
      for (let k = 0; k < nPal; k++) {
        places++;
        if (!p.pallets || r() > p.fill) continue;
        const px = x0 + gap + pw / 2 + k * (pw + gap);
        pallet(b, m, px, y, zOff, pw, pl);
        palletLoad(b, m, r, px, y, zOff, Math.min(loadH, lh - beamH - 0.02) - 0.144, pw, pl);
      }
    }
  }
  const levelY = Array.from({ length: p.levels }, (_, i) => i * lh);
  return { L, places, frames: p.bays + 1, beamPairs: p.bays * (p.levels - 1), topBeam: (p.levels - 1) * lh,
    clear: { x: gap, y: lh - beamH - loadH, nPal, levelY, loadH, palletDepth: pl, overhang: (pl - D) / 2, protection: p.protection !== false ? 0.4 : 0 } };
}

// ---------------------------------------------------------------- Katalog
// Jeder Typ: label, group (Regal/Fahrzeug/Bau), defaults, schema (Eigenschaftsfelder), build(params) → {group, info}
export const CATALOG = {
  hall: {
    label: 'Halle', group: 'bau', icon: '▭',
    defaults: { shape: 'Rechteck', length: 60, width: 36, height: 10, floorHeight: 0, walls: true, columns: true, gridX: 20, gridZ: 18, door: false, poly: [] },
    schema: [
      ['#', 'Grundriss'], ['shape', 'Form', 'sel', ['Rechteck', 'Polygon']],
      ['length', 'Länge [m] (Rechteck)', 'num', 5, 400, 0.5], ['width', 'Breite [m] (Rechteck)', 'num', 5, 400, 0.5],
      ['height', 'Höhe (UK Binder) [m]', 'num', 3, 45, 0.1], ['floorHeight', 'Hallenboden über Hof (Rampenhöhe) [m]', 'num', 0, 1.6, 0.05],
      ['#', 'Bauteile'], ['walls', 'Wände anzeigen', 'bool'], ['columns', 'Hallenstützen', 'bool'], ['gridX', 'Stützenraster X [m]', 'num', 5, 60, 0.5],
      ['gridZ', 'Stützenraster Z [m]', 'num', 5, 60, 0.5], ['door', 'Rolltor', 'bool'],
    ],
    build(p) {
      const g = new THREE.Group(), m = materials(), b = new Batch();
      const H = p.height;
      const isPoly = p.shape === 'Polygon' && p.poly && p.poly.length >= 3;
      const poly = isPoly ? p.poly.map(q => ({ x: q.x, z: q.z })) : [{ x: -p.length / 2, z: -p.width / 2 }, { x: p.length / 2, z: -p.width / 2 }, { x: p.length / 2, z: p.width / 2 }, { x: -p.length / 2, z: p.width / 2 }];
      let area2 = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], c = poly[(i + 1) % poly.length]; area2 += a.x * c.z - c.x * a.z; }
      const sgn = Math.sign(area2) || 1, area = Math.abs(area2) / 2;
      const xs = poly.map(q => q.x), zs = poly.map(q => q.z);
      const bx0 = Math.min(...xs), bx1 = Math.max(...xs), bz0 = Math.min(...zs), bz1 = Math.max(...zs);
      const inward = (a, c) => { const dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz) || 1; return { x: -dz / l * sgn, z: dx / l * sgn }; };
      const cols = [];
      if (p.columns) {
        const addCol = (x, z, edge) => { if (cols.some(c => Math.hypot(c.x - x, c.z - z) < 1)) return; b.box(m.concrete, 0.5, H, 0.5, x, H / 2, z); cols.push({ x, z, edge }); };
        // Randstützen entlang der Außenwände
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i], c = poly[(i + 1) % poly.length], n = inward(a, c), len = Math.hypot(c.x - a.x, c.z - a.z);
          const n0 = inward(poly[(i - 1 + poly.length) % poly.length], a);
          const k = Math.max(1, Math.round(len / p.gridX));
          for (let j = 0; j < k; j++) {
            const t = j / k, x = a.x + (c.x - a.x) * t, z = a.z + (c.z - a.z) * t;
            const off = j === 0 ? { x: n.x + n0.x, z: n.z + n0.z } : n;
            addCol(x + off.x * 0.25, z + off.z * 0.25, true);
          }
        }
        // Innenstützen im Raster (nur im Inneren, mit Abstand zur Wand)
        const nx = Math.max(1, Math.round((bx1 - bx0) / p.gridX)), nz = Math.max(1, Math.round((bz1 - bz0) / p.gridZ));
        for (let i = 1; i < nx; i++) for (let k = 1; k < nz; k++) {
          const x = bx0 + i * (bx1 - bx0) / nx, z = bz0 + k * (bz1 - bz0) / nz;
          if (pointInPoly(x, z, poly) && distToPoly(x, z, poly) > 1.0) addCol(x, z, false);
        }
        if (!isPoly) for (let i = 0; i <= nx; i++) { // Binder über den Stützenachsen
          const x = bx0 + i * (bx1 - bx0) / nx + (i === 0 ? 0.25 : i === nx ? -0.25 : 0);
          b.box(m.grey, 0.25, 0.9, bz1 - bz0, x, H + 0.45, (bz0 + bz1) / 2);
        }
      }
      b.build(g);
      g.children.forEach(c => { if (c.isInstancedMesh && c.material === m.grey) c.userData.roof = true; });
      // Boden als Polygon
      const shape = new THREE.Shape(poly.map(q => new THREE.Vector2(q.x, -q.z)));
      const fg = new THREE.ShapeGeometry(shape);
      const uv = fg.attributes.uv, pos = fg.attributes.position;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 6, pos.getY(i) / 6);
      const floor = new THREE.Mesh(fg, floorMaterial(6, 6));
      floor.material.map.repeat.set(1, 1);
      floor.rotation.x = -Math.PI / 2; floor.position.y = 0.002; floor.receiveShadow = true; floor.userData.isFloor = true;
      g.add(floor);
      if (p.walls) {
        const wallMat = new THREE.MeshStandardMaterial({ color: 0xdfe2e4, roughness: 0.8, metalness: 0.1, side: THREE.FrontSide });
        // Wände zeigen nach innen → von außen durchsichtig (Rückseiten werden nicht gerendert)
        const sb = new Batch();
        let longest = 0;
        poly.forEach((a, i) => { const c = poly[(i + 1) % poly.length]; if (Math.hypot(c.x - a.x, c.z - a.z) > Math.hypot(poly[(longest + 1) % poly.length].x - poly[longest].x, poly[(longest + 1) % poly.length].z - poly[longest].z)) longest = i; });
        poly.forEach((a, i) => {
          const c = poly[(i + 1) % poly.length], n = inward(a, c), len = Math.hypot(c.x - a.x, c.z - a.z);
          const wall = new THREE.Mesh(new THREE.PlaneGeometry(len, H + 0.9), wallMat);
          wall.position.set((a.x + c.x) / 2, (H + 0.9) / 2, (a.z + c.z) / 2); wall.rotation.y = Math.atan2(n.x, n.z); wall.receiveShadow = true; wall.userData.wall = true; g.add(wall);
          const ang = -Math.atan2(c.z - a.z, c.x - a.x);
          sb.box(m.concrete, len, 0.6, 0.02, (a.x + c.x) / 2 + n.x * 0.011, 0.3, (a.z + c.z) / 2 + n.z * 0.011, 0, ang, 0);
          if (p.door && i === longest && len > 6) { // Rolltor
            const t = 0.3, dx = a.x + (c.x - a.x) * t + n.x * 0.06, dz = a.z + (c.z - a.z) * t + n.z * 0.06, ux = (c.x - a.x) / len, uz = (c.z - a.z) / len;
            const dh = Math.min(4.5, H - 0.5);
            sb.box(m.grey, 4.0, dh - 0.1, 0.04, dx, (dh - 0.1) / 2, dz, 0, ang, 0);
            sb.box(m.yellow, 4.2, 0.15, 0.12, dx + n.x * 0.02, dh, dz + n.z * 0.02, 0, ang, 0);
            for (const s2 of [-1, 1]) sb.box(m.yellow, 0.15, dh, 0.12, dx + ux * 2.1 * s2 + n.x * 0.02, dh / 2, dz + uz * 2.1 * s2 + n.z * 0.02, 0, ang, 0);
          }
        });
        sb.build(g);
        g.traverse(o => { if (o.isInstancedMesh) o.castShadow = false; });
      }
      if (p.floorHeight > 0) { // Hallenbodenplatte über Hofniveau (Rampenhalle)
        const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: p.floorHeight, bevelEnabled: false }), m.concrete);
        slab.rotation.x = -Math.PI / 2; slab.position.y = -p.floorHeight; slab.receiveShadow = true; slab.castShadow = false; slab.userData.isFloor = true; g.add(slab);
      }
      return { group: g, info: { area, columns: cols, height: H, poly, floorHeight: p.floorHeight || 0, footprint: { w: bx1 - bx0, d: bz1 - bz0 }, center: { x: (bx0 + bx1) / 2, z: (bz0 + bz1) / 2 } } };
    },
  },

  pallet: {
    label: 'Palettenregal', group: 'regal', icon: '▥',
    defaults: { bays: 6, bayWidth: 2.7, depth: 1.1, height: 7.5, levels: 5, palletType: 'Euro 800×1200 (längs)', loadHeight: 1.2, loadWeight: 1000, doubleRow: true, flue: 0.2, pallets: true, fill: 0.85, protection: true },
    schema: [
      ['#', 'Maße'], ['bays', 'Felder', 'int', 1, 60], ['bayWidth', 'Feldbreite (lichte Traverse) [m]', 'num', 0.9, 4.5, 0.05],
      ['depth', 'Rahmentiefe [m]', 'num', 0.6, 1.6, 0.05], ['height', 'Rahmenhöhe [m]', 'num', 1.5, 45, 0.1],
      ['doubleRow', 'Doppelregal (Rücken an Rücken)', 'bool'], ['flue', 'Längsfuge [m]', 'num', 0.05, 0.6, 0.05],
      ['#', 'Ebenen & Ladeeinheit'], ['levels', 'Lagerebenen (inkl. Boden)', 'int', 1, 15], ['palletType', 'Ladungsträger', 'sel', Object.keys(PALLET_TYPES)],
      ['loadHeight', 'Höhe Ladeeinheit inkl. Palette [m]', 'num', 0.3, 2.5, 0.05], ['loadWeight', 'Gewicht je Ladeeinheit [kg]', 'int', 50, 2000],
      ['#', 'Darstellung & Sicherheit'], ['protection', 'Anfahrschutz', 'bool'], ['pallets', 'Paletten anzeigen', 'bool'],
      ['fill', 'Belegungsgrad', 'num', 0, 1, 0.05],
    ],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      let res;
      if (p.doubleRow) {
        const off = (p.depth + p.flue) / 2;
        res = palletRow(b, m, p, -off, r); const r2 = palletRow(b, m, p, off, r); res.places += r2.places; res.frames += r2.frames; res.beamPairs += r2.beamPairs;
      } else res = palletRow(b, m, p, 0, r);
      b.build(g);
      const dd = Math.max(p.depth, res.clear.palletDepth);   // Paletten-Überstand zählt zur Grundfläche
      const d = p.doubleRow ? p.depth + p.flue + dd : dd;
      return { group: g, info: { kind: 'rack', places: res.places, frames: res.frames, beamPairs: res.beamPairs, topLevel: res.topBeam, height: p.height,
        loadTop: res.topBeam + res.clear.loadH, clear: res.clear, footprint: { w: res.L + (p.protection ? 0.3 : 0), d } } };
    },
  },

  shelf: {
    label: 'Fachbodenregal', group: 'regal', icon: '☰',
    defaults: { bays: 6, bayWidth: 1.0, depth: 0.5, height: 2.5, levels: 6, doubleRow: true, fill: 0.75 },
    schema: [
      ['#', 'Maße'], ['bays', 'Felder', 'int', 1, 80], ['bayWidth', 'Feldbreite [m]', 'num', 0.6, 1.5, 0.05],
      ['depth', 'Fachtiefe [m]', 'num', 0.3, 1.0, 0.05], ['height', 'Höhe [m]', 'num', 1.0, 6.0, 0.1],
      ['doubleRow', 'Doppelseitig', 'bool'], ['#', 'Ebenen & Darstellung'], ['levels', 'Fachböden', 'int', 2, 14], ['fill', 'Belegungsgrad', 'num', 0, 1, 0.05],
    ],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const uw = 0.04, L = p.bays * p.bayWidth + (p.bays + 1) * uw;
      const rows = p.doubleRow ? [-(p.depth / 2 + 0.01), p.depth / 2 + 0.01] : [0];
      let shelves = 0;
      for (const zc of rows) {
        for (let i = 0; i <= p.bays; i++) {
          const x = -L / 2 + uw / 2 + i * (p.bayWidth + uw);
          for (const sz of [-1, 1]) b.box(m.galv, uw, p.height, uw, x, p.height / 2, zc + sz * (p.depth / 2 - uw / 2));
          if (i === 0 || i === p.bays) { // Seitenverband
            b.strut(m.galv, 0.012, new THREE.Vector3(x, 0.1, zc - p.depth / 2 + uw), new THREE.Vector3(x, p.height - 0.1, zc + p.depth / 2 - uw));
            b.strut(m.galv, 0.012, new THREE.Vector3(x, 0.1, zc + p.depth / 2 - uw), new THREE.Vector3(x, p.height - 0.1, zc - p.depth / 2 + uw));
          }
        }
        for (let i = 0; i < p.bays; i++) {
          const x0 = -L / 2 + uw + i * (p.bayWidth + uw), xc = x0 + p.bayWidth / 2;
          if (i % 3 === 0 && !p.doubleRow) { // Rückwandkreuz
            b.strut(m.galv, 0.012, new THREE.Vector3(x0, 0.1, zc - p.depth / 2), new THREE.Vector3(x0 + p.bayWidth, p.height - 0.1, zc - p.depth / 2));
            b.strut(m.galv, 0.012, new THREE.Vector3(x0 + p.bayWidth, 0.1, zc - p.depth / 2), new THREE.Vector3(x0, p.height - 0.1, zc - p.depth / 2));
          }
          for (let k = 0; k < p.levels; k++) {
            const y = 0.12 + k * (p.height - 0.17) / (p.levels - 1);
            b.box(m.galv, p.bayWidth, 0.03, p.depth - 0.01, xc, y, zc); shelves++;
            if (k === p.levels - 1) continue;
            const free = (p.height - 0.17) / (p.levels - 1) - 0.06;
            // Kleinladungsträger / Kartons
            let cx = x0 + 0.02;
            while (cx < x0 + p.bayWidth - 0.2) {
              const w = [0.2, 0.3, 0.3, 0.4][Math.floor(r() * 4)];
              if (cx + w > x0 + p.bayWidth - 0.02) break;
              if (r() < p.fill) {
                const isBin = r() < 0.55;
                const h = isBin ? Math.min(free, 0.15 + 0.1 * Math.floor(r() * 2)) : Math.min(free, 0.12 + r() * 0.25);
                const col = isBin ? BIN_COLORS[Math.floor(r() * BIN_COLORS.length)] : CARGO_COLORS[Math.floor(r() * 3)];
                b.box(m.cargo, w - 0.015, h, p.depth - 0.06, cx + w / 2, y + 0.015 + h / 2, zc, 0, 0, 0, col);
              }
              cx += w;
            }
          }
        }
      }
      b.build(g);
      const d = p.doubleRow ? 2 * p.depth + 0.02 : p.depth;
      return { group: g, info: { kind: 'rack', shelves, places: 0, height: p.height, topLevel: p.height - 0.05, manual: true, footprint: { w: L, d } } };
    },
  },

  cantilever: {
    label: 'Kragarmregal', group: 'regal', icon: '⊣',
    defaults: { columns: 5, spacing: 1.5, armLength: 1.0, height: 4.5, levels: 4, doubleSided: true, goods: 'Rohre', fill: 0.8 },
    schema: [
      ['#', 'Maße'], ['columns', 'Ständer', 'int', 2, 40], ['spacing', 'Ständerabstand [m]', 'num', 0.8, 3.0, 0.05],
      ['armLength', 'Kragarmlänge [m]', 'num', 0.4, 2.0, 0.05], ['height', 'Ständerhöhe [m]', 'num', 1.5, 10, 0.1],
      ['doubleSided', 'Doppelseitig', 'bool'], ['#', 'Ebenen & Ladegut'], ['levels', 'Armebenen', 'int', 1, 12],
      ['goods', 'Ladegut', 'sel', ['Rohre', 'Bretter', 'Profile', 'keins']], ['fill', 'Belegungsgrad', 'num', 0, 1, 0.05],
    ],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), b = new Batch(), r = rng(seed);
      const L = (p.columns - 1) * p.spacing;
      const sides = p.doubleSided ? [-1, 1] : [1];
      const zCol = p.doubleSided ? 0 : -p.armLength / 2;
      const footLen = p.doubleSided ? 2 * p.armLength + 0.1 : p.armLength + 0.15;
      const footZ = p.doubleSided ? 0 : zCol + p.armLength / 2 - 0.02;
      for (let i = 0; i < p.columns; i++) {
        const x = -L / 2 + i * p.spacing;
        b.box(m.upright, 0.14, p.height, 0.22, x, p.height / 2, zCol);
        b.box(m.upright, 0.14, 0.18, footLen, x, 0.09, footZ);
        for (let k = 0; k < p.levels; k++) {
          const y = 0.35 + (k + 1) * (p.height - 0.45) / p.levels;
          for (const s of sides) {
            const al = p.armLength;
            b.box(m.beam, 0.08, 0.12, al, x, y, zCol + s * (0.11 + al / 2));
            b.box(m.beam, 0.08, 0.06, 0.04, x, y + 0.08, zCol + s * (0.11 + al - 0.02)); // Endanschlag
          }
        }
      }
      // Diagonalverband zwischen den Ständern
      for (let i = 0; i < p.columns - 1; i++) {
        if (i % 2) continue;
        const x0 = -L / 2 + i * p.spacing + 0.07, x1 = x0 + p.spacing - 0.14;
        b.strut(m.upright, 0.04, new THREE.Vector3(x0, 0.3, zCol), new THREE.Vector3(x1, p.height - 0.2, zCol));
        b.strut(m.upright, 0.04, new THREE.Vector3(x1, 0.3, zCol), new THREE.Vector3(x0, p.height - 0.2, zCol));
      }
      // Langgut
      const levelsLoaded = [{ y: 0.18, ground: true }];
      for (let k = 0; k < p.levels; k++) levelsLoaded.push({ y: 0.35 + (k + 1) * (p.height - 0.45) / p.levels + 0.06 });
      const lenGoods = L + 0.8;
      let armPairs = 0;
      levelsLoaded.slice(1).forEach(lv => {
        for (const s of sides) {
          armPairs++;
          if (p.goods === 'keins' || r() > p.fill) continue;
          const z0 = zCol + s * 0.16, zLen = p.armLength * (0.6 + 0.35 * r());
          if (p.goods === 'Rohre') {
            const rad = [0.03, 0.045, 0.06][Math.floor(r() * 3)], col = [0x9aa3ab, 0x5a6a7a, 0x3a3f45, 0xc0c4c8][Math.floor(r() * 4)];
            const n = Math.max(1, Math.floor(zLen / (2 * rad)));
            const rows = Math.min(3, 1 + Math.floor(r() * 3));
            for (let rr = 0; rr < rows; rr++) for (let j = 0; j < n - rr; j++)
              b.cyl(m.cargo, rad, lenGoods, 0, lv.y + rad + rr * rad * 1.73, z0 + s * (rad + j * 2 * rad + rr * rad), 0, 0, Math.PI / 2, col);
          } else if (p.goods === 'Bretter') {
            const h = 0.15 + r() * 0.35;
            b.box(m.wood, lenGoods, h, zLen, 0, lv.y + h / 2, z0 + s * zLen / 2);
            b.box(m.wood, 0.06, 0.06, zLen, -L / 2, lv.y - 0.03, z0 + s * zLen / 2);
          } else {
            const n = Math.floor(zLen / 0.12);
            for (let j = 0; j < n; j++) for (let rr = 0; rr < 2; rr++) b.box(m.cargo, lenGoods, 0.1, 0.1, 0, lv.y + 0.05 + rr * 0.1, z0 + s * (0.06 + j * 0.12), 0, 0, 0, 0x8a9198);
          }
        }
      });
      b.build(g);
      const d = p.doubleSided ? 2 * p.armLength + 0.25 : p.armLength + 0.25;
      return { group: g, info: { kind: 'rack', armPairs, places: 0, height: p.height, topLevel: levelsLoaded[levelsLoaded.length - 1].y, longGoods: true, footprint: { w: Math.max(L + 0.14, lenGoods), d } } };
    },
  },

  mobile: {
    label: 'Verschieberegal', group: 'regal', icon: '⇔',
    defaults: { units: 6, bays: 5, bayWidth: 2.7, depth: 1.1, height: 6.0, levels: 4, palletType: 'Euro 800×1200 (längs)', loadHeight: 1.2, loadWeight: 1000, aisleWidth: 3.0, openAisle: 3, pallets: true, fill: 0.85 },
    schema: [
      ['#', 'Maße'], ['units', 'Fahrwagen (Doppelregale)', 'int', 2, 30], ['bays', 'Felder je Reihe', 'int', 1, 40],
      ['bayWidth', 'Feldbreite [m]', 'num', 0.9, 4.5, 0.05], ['depth', 'Rahmentiefe [m]', 'num', 0.6, 1.6, 0.05],
      ['height', 'Rahmenhöhe [m]', 'num', 1.5, 15, 0.1], ['aisleWidth', 'Bediengang (offen) [m]', 'num', 1.0, 5.0, 0.05],
      ['#', 'Ebenen & Ladeeinheit'], ['levels', 'Lagerebenen (inkl. Boden)', 'int', 1, 10],
      ['palletType', 'Ladungsträger', 'sel', Object.keys(PALLET_TYPES)], ['loadHeight', 'Höhe Ladeeinheit inkl. Palette [m]', 'num', 0.3, 2.5, 0.05],
      ['loadWeight', 'Gewicht je Ladeeinheit [kg]', 'int', 50, 2000],
      ['#', 'Darstellung'], ['openAisle', 'Offener Gang nach Wagen Nr.', 'int', 0, 30],
      ['pallets', 'Paletten anzeigen', 'bool'], ['fill', 'Belegungsgrad', 'num', 0, 1, 0.05],
    ],
    build(p, seed) {
      const g = new THREE.Group(), m = materials(), r = rng(seed);
      const flue = 0.2, base = 0.22;
      const unitD = 2 * p.depth + flue + 0.1; // Doppelregal auf Fahrwagen
      // Endreihen fest (einfach), dazwischen Fahrwagen
      const sub = { ...p, protection: false };
      const units = [];
      let places = 0, frames = 0, beamPairs = 0, L = 0, top = 0, clear = null;
      const total = p.units * unitD + 2 * (p.depth + 0.1) + (p.units + 1) * 0.08 + p.aisleWidth;
      let z = -total / 2;
      const placeUnit = (kind) => {
        const ug = new THREE.Group(); const b = new Batch();
        let res;
        if (kind === 'fixed') { res = palletRow(b, m, sub, 0, r, 0); b.box(m.dark, res.L, 0.05, p.depth + 0.1, 0, 0.025, 0); }
        else {
          res = palletRow(b, m, sub, -(p.depth + flue) / 2, r, base);
          const r2 = palletRow(b, m, sub, (p.depth + flue) / 2, r, base);
          res.places += r2.places; res.frames += r2.frames; res.beamPairs += r2.beamPairs;
          b.box(m.dark, res.L + 0.1, base - 0.05, unitD, 0, base / 2 + 0.02, 0);         // Fahrwagen
          b.box(m.yellow, 0.35, 1.1, unitD - 0.1, -res.L / 2 - 0.25, 0.55 + base, 0);   // Antriebs-/Bedienkonsole
          b.box(m.red, 0.05, 0.12, 0.12, -res.L / 2 - 0.43, 1.2 + base, 0);
          for (let k = 0; k < Math.max(2, Math.round(res.L / 2.5)); k++) for (const s of [-1, 1])
            b.cyl(m.black, 0.07, 0.08, -res.L / 2 + 0.3 + k * (res.L - 0.6) / Math.max(1, Math.round(res.L / 2.5) - 1), 0.08, s * (unitD / 2 - 0.15), Math.PI / 2, 0, 0);
        }
        b.build(ug);
        places += res.places; frames += res.frames; beamPairs += res.beamPairs; L = res.L; top = res.topBeam; clear = res.clear;
        return { ug, d: kind === 'fixed' ? p.depth + 0.1 : unitD, kind };
      };
      const seq = [placeUnit('fixed')];
      for (let i = 0; i < p.units; i++) seq.push(placeUnit('mobile'));
      seq.push(placeUnit('fixed'));
      const open = Math.min(Math.max(0, p.openAisle), p.units);
      seq.forEach((u, i) => {
        if (i > 0) z += 0.08;
        if (i === open + 1) z += p.aisleWidth;
        u.ug.position.z = z + u.d / 2; z += u.d;
        g.add(u.ug); units.push({ obj: u.ug, d: u.d, kind: u.kind });
      });
      // Schienen quer zu den Regalreihen
      const rb = new Batch();
      const nR = Math.max(2, Math.round(L / 2.5));
      for (let k = 0; k < nR; k++) rb.box(m.chrome, 0.07, 0.012, total, -L / 2 + 0.3 + k * (L - 0.6) / (nR - 1), 0.006, 0);
      rb.build(g);
      g.userData.mobileUnits = units; g.userData.mobileGap = 0.08;
      return { group: g, info: { kind: 'rack', places, frames, beamPairs, height: p.height + base, topLevel: top + base, loadTop: top + base + clear.loadH, clear, mobile: true, internalAisle: p.aisleWidth, footprint: { w: L + 0.8, d: total } } };
    },
  },

  // ---------------------------------------------------------------- Fahrzeuge
  counterbalance: veh('Frontstapler', 'counterbalance', { capacity: 2.5, liftHeight: 5.0, ast: 3.9, color: '#e0a21a', speed: 3.0 }),
  reach: veh('Schubmaststapler', 'reach', { capacity: 1.6, liftHeight: 10.0, ast: 2.9, color: '#2f6fb3', speed: 2.5 }),
  vna: veh('Schmalgangstapler', 'vna', { capacity: 1.2, liftHeight: 14.0, ast: 1.75, color: '#d4482f', speed: 2.2, manUp: true }, [['#', 'Bauart'], ['manUp', 'Man-up (Fahrerplatz hebt mit)', 'bool']]),
  pallettruck: veh('Elektro-Hubwagen', 'pallettruck', { capacity: 2.0, liftHeight: 0.2, ast: 2.2, color: '#3b8a4c', speed: 1.6 }),
  stacker: veh('Hochhubwagen / Deichselstapler', 'stacker', { capacity: 1.4, liftHeight: 3.3, ast: 2.3, color: '#4b7f52', speed: 1.6 }),
  picker_h: veh('Horizontal-Kommissionierer', 'picker_h', { capacity: 2.5, liftHeight: 0.8, ast: 2.6, color: '#b5651d', speed: 3.0 }),
  picker_v: veh('Vertikal-Kommissionierer', 'picker_v', { capacity: 1.0, liftHeight: 9.0, ast: 1.6, color: '#7a4fb3', speed: 2.2 }),
  multiway: veh('Mehrwege- / Seitenstapler', 'multiway', { capacity: 3.0, liftHeight: 6.0, ast: 2.1, color: '#c96f0d', speed: 2.2 }),
  tugger: veh('Routenzug (Schlepper)', 'tugger', { capacity: 3.0, liftHeight: 0, ast: 3.2, color: '#d0453b', speed: 3.5, trailers: 3 }, [['#', 'Zug'], ['trailers', 'Anhänger', 'int', 1, 6]]),
  amr: veh('Unterfahr-AMR', 'amr', { capacity: 1.0, liftHeight: 0.06, ast: 1.6, color: '#e9ecef', speed: 1.5, autonomous: true }),
  // ---------------------------------------------------------------- Tore, Ladebrücken, Rampen
  gate: {
    label: 'Tor / Ladebrücke', group: 'tor', icon: '⊓',
    defaults: { role: 'WE', kind: 'Ladebrücke', width: 3.0, height: 3.2, truck: true, rampDepth: 3.0 },
    schema: [
      ['#', 'Funktion'], ['role', 'Bereich', 'sel', ['WE', 'WA', 'WE/WA']],
      ['kind', 'Art', 'sel', ['Ladebrücke', 'Rolltor ebenerdig', 'Außenrampe']],
      ['#', 'Maße'], ['width', 'Torbreite [m]', 'num', 2.0, 8.0, 0.1], ['height', 'Torhöhe [m]', 'num', 2.0, 7.0, 0.1],
      ['rampDepth', 'Rampentiefe außen [m]', 'num', 1.5, 8, 0.1],
      ['#', 'Darstellung'], ['truck', 'LKW anzeigen', 'bool'],
    ],
    build(p, seed, ctx = {}) {
      // Lokal: X entlang der Wand, +Z zeigt in die Halle. Hallenboden = 0, Hof = -fh.
      const g = new THREE.Group(), m = materials(), b = new Batch();
      const fh = ctx.floorHeight || 0, W = p.width, H = p.height;
      const roleCol = p.role === 'WE' ? 0x2e7dd1 : p.role === 'WA' ? 0x2e9e5b : 0x8a5cc9;
      const roleMat = new THREE.MeshStandardMaterial({ color: roleCol, roughness: 0.6 });
      for (const s of [-1, 1]) b.box(m.yellow, 0.16, H, 0.16, s * (W / 2 + 0.08), H / 2, 0.05);
      b.box(m.yellow, W + 0.32, 0.16, 0.16, 0, H + 0.08, 0.05);
      b.box(m.grey, W + 0.2, 0.45, 0.45, 0, H + 0.4, 0.3);                       // Rolltor-Wickelkasten (offen)
      b.box(roleMat, 0.9, 0.35, 0.03, 0, H + 0.4, 0.54);                          // Torschild WE/WA
      if (p.kind === 'Ladebrücke') {
        b.box(m.dark, W - 0.5, 0.04, 2.5, 0, 0.0, 1.25);                          // Überladebrücke (bündig)
        b.box(m.yellow, W - 0.5, 0.03, 0.08, 0, 0.02, 2.5);
        b.box(m.dark, W - 0.5, 0.04, 0.45, 0, -0.02, -0.22, -0.25, 0, 0);         // Vorschubkeil
        for (const s of [-1, 1]) b.box(m.black, 0.25, 0.25, 0.12, s * (W / 2 - 0.4), -0.25, -0.08); // Puffer
        // Torabdichtung außen
        for (const s of [-1, 1]) b.box(m.black, 0.6, H + 0.4, 0.5, s * (W / 2 + 0.15), H / 2 - 0.2, -0.3);
        b.box(m.black, W + 0.9, 0.6, 0.5, 0, H + 0.2, -0.3);
        if (fh > 0) b.box(m.concrete, W + 1.2, fh, 0.3, 0, -fh / 2, -0.15);      // Rampenwand
      } else if (p.kind === 'Außenrampe') {
        const D = p.rampDepth, top = fh > 0 ? 0 : 1.2, bot = fh > 0 ? -fh : 0;
        b.box(m.concrete, W + 3, top - bot, D, 0, (top + bot) / 2, -D / 2 - 0.05);
        b.box(m.yellow, W + 3, 0.02, 0.1, 0, top + 0.01, -D + 0.05);
        for (const s of [-1, 1]) b.box(m.black, 0.25, 0.25, 0.12, s * (W / 2), top - 0.25, -D - 0.08);
      } else {
        // ebenerdiges Rolltor: Bodenmarkierung innen
        for (const s of [-1, 1]) b.box(m.yellow, 0.1, 0.006, 3.0, s * (W / 2), 0.004, 1.5);
      }
      b.build(g);
      if (p.truck && p.kind !== 'Rolltor ebenerdig') {
        // Sattelauflieger + Zugmaschine (stilisiert), Ladefläche auf Hallenbodenhöhe
        const t = new Batch(), off = p.kind === 'Außenrampe' ? -p.rampDepth - 0.1 : -0.35;
        const floorY = p.kind === 'Außenrampe' ? (fh > 0 ? 0 : 1.2) : 0, ground = floorY - 1.2;
        const L = 13.6, BW = 2.55, tm = new THREE.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.6, metalness: 0.1 });
        t.box(tm, BW, 2.75, L, 0, floorY + 1.4, off - L / 2);
        t.box(m.dark, BW - 0.2, 0.25, L - 0.5, 0, floorY - 0.15, off - L / 2);
        for (const zz of [L - 1.6, L - 2.9, L - 4.2]) for (const s of [-1, 1]) t.cyl(m.black, 0.48, 0.4, s * 0.95, ground + 0.48, off - zz, 0, 0, Math.PI / 2);
        const cab = new THREE.MeshStandardMaterial({ color: roleCol, roughness: 0.45, metalness: 0.2 });
        t.box(cab, BW, 2.9, 2.3, 0, ground + 2.1, off - L - 1.5);
        t.box(m.glass, BW - 0.2, 1.0, 0.05, 0, ground + 2.7, off - L - 2.66);
        t.box(m.dark, BW - 0.4, 0.5, 4.0, 0, ground + 0.8, off - L - 1.0);
        for (const zz of [L + 0.3, L + 2.2]) for (const s of [-1, 1]) t.cyl(m.black, 0.5, 0.45, s * 1.0, ground + 0.5, off - zz, 0, 0, Math.PI / 2);
        t.build(g);
      }
      return { group: g, info: { kind: 'gate', footprint: { w: W + 0.4, d: 0.5 }, role: p.role, gateKind: p.kind } };
    },
  },

  // ---------------------------------------------------------------- Funktionsflächen (Bodenmarkierung)
  zone: {
    label: 'Funktionsfläche', group: 'flaeche', icon: '▢',
    defaults: { kind: 'Wareneingang', width: 10, depth: 6, label: '' },
    schema: [
      ['#', 'Fläche'], ['kind', 'Art', 'sel', Object.keys(ZONE_COLORS)], ['label', 'Beschriftung (leer = Art)', 'text'],
      ['#', 'Maße'], ['width', 'Breite [m]', 'num', 1, 200, 0.5], ['depth', 'Tiefe [m]', 'num', 1, 200, 0.5],
    ],
    build(p) {
      const g = new THREE.Group(), col = ZONE_COLORS[p.kind] || 0x888888;
      const fill = new THREE.Mesh(new THREE.PlaneGeometry(p.width, p.depth), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, depthWrite: false }));
      fill.rotation.x = -Math.PI / 2; fill.position.y = 0.006; fill.renderOrder = 1; g.add(fill);
      const mb = new Batch(), lineM = mat('zone_' + col, { color: col, roughness: 0.7 }), w = 0.1;
      mb.box(lineM, p.width, 0.008, w, 0, 0.006, -p.depth / 2 + w / 2); mb.box(lineM, p.width, 0.008, w, 0, 0.006, p.depth / 2 - w / 2);
      mb.box(lineM, w, 0.008, p.depth, -p.width / 2 + w / 2, 0.006, 0); mb.box(lineM, w, 0.008, p.depth, p.width / 2 - w / 2, 0.006, 0);
      mb.build(g); g.traverse(c => { c.castShadow = false; });
      const txt = floorText(p.label || p.kind, col, Math.min(p.width * 0.85, Math.max(2, p.label ? p.label.length : p.kind.length) * 0.75), Math.min(p.depth * 0.5, 1.4));
      txt.position.y = 0.012; g.add(txt);
      return { group: g, info: { kind: 'zone', zoneKind: p.kind, footprint: { w: p.width, d: p.depth } } };
    },
  },

  // ---------------------------------------------------------------- Materialfluss
  flow: {
    label: 'Materialfluss', group: 'fluss', icon: '➜',
    defaults: { name: 'Materialfluss', qty: 100, unit: 'Paletten/Tag', color: '#f08a24', vehicle: '', pts: [] },
    schema: [
      ['#', 'Materialfluss'], ['name', 'Bezeichnung', 'text'], ['qty', 'Menge je Tag', 'num', 0, 100000, 1],
      ['unit', 'Einheit', 'sel', ['Paletten/Tag', 'Behälter/Tag', 'Pakete/Tag', 'Gitterboxen/Tag', 'Langgut-Bunde/Tag']],
      ['color', 'Farbe', 'color'],
    ],
    build(p) {
      const g = new THREE.Group(), pts = p.pts || [];
      const col = new THREE.Color(p.color), matF = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 });
      const w = Math.min(1.2, 0.25 + Math.sqrt(Math.max(0, p.qty)) * 0.03);
      let len = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < pts.length; i++) { x0 = Math.min(x0, pts[i].x); x1 = Math.max(x1, pts[i].x); z0 = Math.min(z0, pts[i].z); z1 = Math.max(z1, pts[i].z); }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], c = pts[i + 1], dx = c.x - a.x, dz = c.z - a.z, L = Math.hypot(dx, dz); if (L < 0.01) continue;
        len += L;
        const last = i === pts.length - 2, head = Math.min(L * 0.5, w * 2.2), segL = last ? L - head : L;
        const ang = -Math.atan2(dz, dx);
        const seg = new THREE.Mesh(new THREE.PlaneGeometry(segL, w), matF);
        seg.rotation.set(-Math.PI / 2, 0, ang); seg.position.set(a.x + dx / L * segL / 2, 0.06 + i * 0.001, a.z + dz / L * segL / 2); seg.renderOrder = 6; g.add(seg);
        if (i > 0) { const j = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 20), matF); j.rotation.x = -Math.PI / 2; j.position.set(a.x, 0.06, a.z); j.renderOrder = 6; g.add(j); }
        if (last) {
          const sh = new THREE.Shape([new THREE.Vector2(0, -w * 1.1), new THREE.Vector2(head, 0), new THREE.Vector2(0, w * 1.1)]);
          const hm = new THREE.Mesh(new THREE.ShapeGeometry(sh), matF);
          hm.rotation.set(-Math.PI / 2, 0, ang); hm.position.set(a.x + dx / L * segL, 0.065, a.z + dz / L * segL); hm.renderOrder = 6; g.add(hm);
        }
      }
      g.traverse(c => { c.castShadow = false; c.receiveShadow = false; c.userData.flow = true; });
      if (pts.length >= 2) {
        const i = Math.floor((pts.length - 1) / 2), a = pts[i], c = pts[i + 1];
        const t = floorText(`${p.name} · ${p.qty} ${p.unit.replace('/Tag', '')}/Tag`, new THREE.Color(p.color).getHex(), 0, 0.9, true);
        t.position.set((a.x + c.x) / 2, 0.05, (a.z + c.z) / 2); t.rotation.z = 0; g.add(t);
      }
      return { group: g, info: { kind: 'flow', length: len, footprint: { w: Math.max(0.5, x1 - x0), d: Math.max(0.5, z1 - z0) }, center: { x: (x0 + x1) / 2 || 0, z: (z0 + z1) / 2 || 0 } } };
    },
  },

};

function veh(label, kind, defaults, extra = []) {
  return { label, group: 'fz', icon: '⛟', defaults: { drive: 'Elektro Li-Ion', autonomous: false, driver: true, ...defaults }, schema: vehicleSchema(extra), build(p) { return buildVehicle(kind, p); } };
}
function vehicleSchema(extra = []) {
  return [
    ...extra,
    ['#', 'Hersteller'], ['model', 'Hersteller / Modell', 'text'],
    ['#', 'Antrieb & Automatisierung'], ['drive', 'Antrieb', 'sel', DRIVES], ['autonomous', 'Autonom (FTF / AMR)', 'bool'],
    ['#', 'Technische Daten'], ['capacity', 'Tragfähigkeit [t]', 'num', 0.5, 50, 0.1], ['liftHeight', 'Hubhöhe [m]', 'num', 0.1, 20, 0.01],
    ['ast', 'Arbeitsgangbreite Ast [m]', 'num', 1.2, 6, 0.05], ['speed', 'Fahrgeschw. Animation [m/s]', 'num', 0.5, 6, 0.1],
    ['#', 'Darstellung'], ['color', 'Farbe', 'color'], ['driver', 'Fahrer anzeigen', 'bool'],
  ];
}

// Fahrzeug: vorne = +X (Gabeln zeigen nach +X; beim Schmalgangstapler drehbar nach ±Z)
function buildVehicle(kind, p) {
  const g = new THREE.Group(), m = materials();
  const body = new THREE.MeshStandardMaterial({ color: new THREE.Color(p.color), metalness: 0.3, roughness: 0.42 });
  const b = new Batch();
  const wheel = (x, z, r, w) => { b.cyl(m.black, r, w, x, r, z, Math.PI / 2, 0, 0); b.cyl(m.grey, r * 0.55, w + 0.01, x, r, z, Math.PI / 2, 0, 0); };
  const guard = (x0, x1, w, h) => {
    for (const x of [x0, x1]) for (const s of [-1, 1]) b.box(m.dark, 0.06, h, 0.06, x, h / 2, s * (w / 2 - 0.03));
    for (let i = 0; i < 6; i++) b.box(m.dark, (x1 - x0) + 0.06, 0.03, 0.03, (x0 + x1) / 2, h, -w / 2 + 0.05 + i * (w - 0.1) / 5);
    for (const s of [-1, 1]) b.box(m.dark, (x1 - x0) + 0.06, 0.06, 0.06, (x0 + x1) / 2, h, s * (w / 2 - 0.03));
  };
  let mastX, mastW, collapsed, forkLen = 1.15, chassis = {};
  const mast = new THREE.Group(), carriage = new THREE.Group();
  if (kind === 'counterbalance') {
    b.box(body, 1.9, 0.75, 1.1, -0.1, 0.55, 0);           // Rahmen
    b.box(body, 0.55, 0.85, 1.15, -0.95, 0.75, 0);         // Gegengewicht
    b.box(m.dark, 1.0, 0.1, 0.9, 0.0, 0.98, 0);            // Abdeckung
    b.box(m.black, 0.45, 0.45, 0.5, -0.25, 1.2, 0);         // Sitz
    b.box(m.black, 0.12, 0.6, 0.5, -0.47, 1.45, 0);
    b.cyl(m.black, 0.18, 0.03, 0.35, 1.45, 0, -0.5, 0, 0); // Lenkrad
    guard(-0.55, 0.55, 1.05, 2.15);
    wheel(0.55, 0.47, 0.32, 0.22); wheel(0.55, -0.47, 0.32, 0.22); wheel(-0.8, 0.45, 0.26, 0.18); wheel(-0.8, -0.45, 0.26, 0.18);
    mastX = 0.95; mastW = 0.82; collapsed = 2.2; chassis = { len: 3.1, w: 1.15 };
  } else if (kind === 'reach') {
    b.box(body, 1.15, 1.0, 1.2, -0.55, 0.6, 0);             // Antriebsteil/Batterie
    b.box(m.dark, 0.6, 0.06, 0.8, -0.65, 1.13, 0);
    b.box(m.black, 0.35, 0.5, 0.4, -0.75, 1.0, 0.25);       // Fahrerplatz seitlich
    for (const s of [-1, 1]) { b.box(body, 1.25, 0.25, 0.18, 0.55, 0.15, s * 0.5); wheel(1.05, s * 0.5, 0.15, 0.12); } // Radarme
    wheel(-0.85, 0.35, 0.18, 0.15);
    guard(-1.0, 0.0, 1.15, 2.2);
    mastX = 0.35; mastW = 0.72; collapsed = Math.min(4.5, Math.max(2.4, p.liftHeight / 2.8 + 0.6)); chassis = { len: 2.6, w: 1.2 };
  } else if (kind === 'vna') {
    b.box(body, 3.0, 0.7, 1.4, -0.4, 0.45, 0);
    b.box(body, 0.9, 1.3, 1.4, -1.5, 0.95, 0);
    for (const s of [-1, 1]) { b.box(m.dark, 0.1, 0.1, 0.12, 0.9, 0.15, s * 0.76); b.box(m.dark, 0.1, 0.1, 0.12, -1.8, 0.15, s * 0.76); } // Führungsrollen
    wheel(0.7, 0.4, 0.2, 0.18); wheel(0.7, -0.4, 0.2, 0.18); wheel(-1.4, 0, 0.25, 0.22);
    mastX = -0.9; mastW = 1.1; collapsed = Math.min(7.5, Math.max(3.0, p.liftHeight / 2.2 + 0.8)); chassis = { len: 3.6, w: 1.4 };
  } else if (kind === 'stacker') { // Hochhubwagen / Deichselstapler (Mitgänger oder Standplattform)
    b.box(body, 0.75, 1.1, 0.8, -0.35, 0.6, 0);
    b.box(m.dark, 0.75, 0.08, 0.8, -0.35, 1.18, 0);
    b.strut(m.dark, 0.05, new THREE.Vector3(-0.7, 0.95, 0), new THREE.Vector3(-1.1, 1.35, 0));
    b.box(m.black, 0.12, 0.08, 0.38, -1.13, 1.37, 0);
    for (const s2 of [-1, 1]) { b.box(body, 1.1, 0.1, 0.12, 0.6, 0.06, s2 * 0.42); wheel(1.05, s2 * 0.42, 0.06, 0.08); } // Radarme
    wheel(-0.45, 0, 0.12, 0.1);
    mastX = 0.05; mastW = 0.62; collapsed = Math.min(3.2, Math.max(1.9, p.liftHeight / 2.1 + 0.5)); chassis = { len: 2.0, w: 0.95 };
  } else if (kind === 'picker_h') { // Horizontal-Kommissionierer mit Langgabel (2 Paletten)
    b.box(body, 0.75, 1.0, 0.8, -0.35, 0.55, 0);
    b.box(m.dark, 0.6, 0.06, 0.75, -0.95, 0.12, 0);                 // Fahrerplattform
    b.box(body, 0.08, 1.2, 0.8, -1.25, 0.75, 0);                     // Rückenschutz
    b.box(m.black, 0.25, 0.1, 0.4, -0.05, 1.2, 0);                   // Bedienpult
    wheel(-0.45, 0, 0.13, 0.12);
    mastX = 0.05; mastW = 0.6; collapsed = 0; forkLen = 2.4; chassis = { len: 1.6, w: 0.85 };
  } else if (kind === 'picker_v') { // Vertikal-Kommissionierer (Fahrerplatz hebt mit)
    b.box(body, 2.2, 0.6, 1.2, -0.4, 0.4, 0);
    b.box(body, 0.7, 1.1, 1.2, -1.15, 0.85, 0);
    for (const s2 of [-1, 1]) { b.box(m.dark, 0.1, 0.1, 0.12, 0.7, 0.15, s2 * 0.66); b.box(m.dark, 0.1, 0.1, 0.12, -1.45, 0.15, s2 * 0.66); }
    wheel(0.55, 0.38, 0.17, 0.15); wheel(0.55, -0.38, 0.17, 0.15); wheel(-1.1, 0, 0.22, 0.2);
    mastX = -0.75; mastW = 0.95; collapsed = Math.min(6.5, Math.max(2.8, p.liftHeight / 2.2 + 0.8)); forkLen = 1.15; chassis = { len: 3.2, w: 1.2 };
  } else if (kind === 'multiway') { // Mehrwege-/Seitenstapler für Langgut, Gabel quer zur Fahrtrichtung
    b.box(body, 2.6, 0.55, 1.5, -0.1, 0.42, 0);
    b.box(body, 0.9, 1.0, 1.5, -1.0, 0.9, 0);                        // Fahrerkabine-Unterbau
    b.box(m.glass, 0.04, 1.3, 1.3, -0.56, 2.05, 0);
    b.box(m.dark, 0.95, 0.06, 1.5, -1.0, 2.72, 0);
    for (const s2 of [-1, 1]) for (const x of [-0.95, 0.85]) wheel(x, s2 * 0.62, 0.24, 0.2);
    b.box(m.dark, 1.6, 0.06, 1.3, 0.55, 0.72, 0);                    // Ladeplattform
    mastX = 0.5; mastW = 0.9; collapsed = Math.min(4.0, Math.max(2.3, p.liftHeight / 2.2 + 0.6)); forkLen = 1.2; chassis = { len: 2.9, w: 1.55 };
  } else if (kind === 'tugger') { // Routenzug: Schlepper + Anhänger
    b.box(body, 1.4, 0.8, 1.0, 0, 0.55, 0);
    b.box(m.black, 0.45, 0.45, 0.5, -0.2, 1.15, 0); b.box(m.black, 0.1, 0.55, 0.5, -0.45, 1.4, 0);
    guard(-0.6, 0.35, 0.95, 2.0);
    wheel(0.45, 0.42, 0.26, 0.2); wheel(0.45, -0.42, 0.26, 0.2); wheel(-0.5, 0.42, 0.26, 0.2); wheel(-0.5, -0.42, 0.26, 0.2);
    const n = Math.max(1, Math.min(6, p.trailers || 3));
    for (let i = 0; i < n; i++) {
      const x = -1.75 - i * 2.05;
      b.box(m.dark, 1.75, 0.08, 1.0, x, 0.45, 0); b.box(m.grey, 0.05, 0.8, 1.0, x - 0.85, 0.85, 0); b.box(m.grey, 0.05, 0.8, 1.0, x + 0.85, 0.85, 0);
      b.box(m.dark, 0.3, 0.04, 0.05, x + 1.0, 0.4, 0);
      for (const s2 of [-1, 1]) for (const dx of [-0.6, 0.6]) wheel(x + dx, s2 * 0.45, 0.13, 0.1);
      const c = new THREE.MeshStandardMaterial({ color: [0x2d6fb7, 0xd23c33, 0xf0b400, 0x3a8f4b][i % 4], roughness: 0.6 });
      b.box(c, 0.55, 0.3, 0.38, x - 0.4, 0.65, 0.22); b.box(c, 0.55, 0.3, 0.38, x + 0.25, 0.65, -0.2); b.box(c, 0.55, 0.3, 0.38, x - 0.4, 0.97, 0.22);
    }
    mastX = 0; mastW = 0.5; collapsed = 0; forkLen = 0; chassis = { len: 1.5 + n * 2.05, w: 1.05 };
  } else if (kind === 'amr') { // Autonomer Unterfahr-Roboter (hebt Last von unten)
    b.box(body, 1.25, 0.28, 0.9, 0, 0.16, 0);
    b.box(m.dark, 1.27, 0.04, 0.92, 0, 0.04, 0);
    wheel(0, 0.36, 0.08, 0.06); wheel(0, -0.36, 0.08, 0.06);
    mastX = 0; mastW = 0.5; collapsed = 0; forkLen = 0; chassis = { len: 1.25, w: 0.9 };
  } else { // pallettruck
    b.box(body, 0.6, 0.95, 0.75, -0.3, 0.5, 0);
    b.box(m.dark, 0.6, 0.08, 0.75, -0.3, 1.0, 0);
    b.strut(m.dark, 0.05, new THREE.Vector3(-0.55, 0.8, 0), new THREE.Vector3(-0.95, 1.25, 0)); // Deichsel
    b.box(m.black, 0.12, 0.08, 0.35, -0.98, 1.27, 0);
    wheel(-0.35, 0, 0.12, 0.08);
    mastX = 0.05; mastW = 0.6; collapsed = 0; forkLen = 1.15; chassis = { len: 1.75, w: 0.75 };
  }
  if (p.autonomous) { // Sensorik autonomer Fahrzeuge: 3D-Lidar, Warnleuchte, Sicherheits-Laserscanner, Blue-Spot
    const top = kind === 'amr' ? 0.3 : kind === 'pallettruck' || kind === 'stacker' || kind === 'picker_h' ? 1.25 : 2.3;
    const ax = kind === 'amr' ? 0.3 : kind === 'counterbalance' ? -0.2 : kind === 'reach' ? -0.6 : -0.4;
    b.cyl(m.dark, 0.09, 0.12, ax, top + 0.06, 0); b.cyl(m.black, 0.07, 0.06, ax, top + 0.15, 0);
    b.cyl(mat('beacon', { color: 0x3aa0ff, emissive: 0x1a6fd0, emissiveIntensity: 1.2 }), 0.05, 0.12, ax - 0.2, top + 0.08, 0);
    b.box(mat('scanner', { color: 0xf3c010, roughness: 0.4 }), 0.12, 0.1, 0.2, -chassis.len / 2 + 0.05, 0.18, 0);
  }
  if (p.drive === 'Treibgas (LPG)' && kind === 'counterbalance') { b.cyl(m.grey, 0.16, 0.75, -1.15, 1.45, 0, 0, 0, Math.PI / 2); }
  if (p.drive === 'Diesel' && kind === 'counterbalance') { b.cyl(m.dark, 0.04, 0.6, -0.6, 2.2, 0.45); }
  if (p.drive === 'Brennstoffzelle (H₂)') { b.box(mat('h2', { color: 0x3aa0ff, roughness: 0.4 }), 0.3, 0.12, 0.5, chassis.len ? -chassis.len / 2 + 0.6 : -0.6, 1.0, 0); }
  b.build(g);

  // Hubgerüst (Mast) mit ausfahrendem Innenmast und Gabelträger
  // Hubgerüst: Außenmast + n ausfahrende Innenmaste (Duplex/Triplex …), Gabelträger im obersten Mast
  const mb = new Batch(), cb = new Batch();
  const freeLift = collapsed > 0 ? Math.max(0.3, collapsed - 1.6) : p.liftHeight;
  const nStages = collapsed > 0 ? Math.max(1, Math.ceil((p.liftHeight - freeLift) / (collapsed - 0.4))) : 0;
  const stages = [];
  if (collapsed > 0) {
    for (const s of [-1, 1]) mb.box(m.dark, 0.1, collapsed, 0.08, 0, collapsed / 2 + 0.05, s * mastW / 2);
    mb.box(m.dark, 0.1, 0.1, mastW, 0, collapsed, 0); mb.box(m.dark, 0.1, 0.12, mastW, 0, 0.2, 0);
    mb.cyl(m.chrome, 0.04, collapsed * 0.85, -0.02, collapsed * 0.45 + 0.1, 0);
    let parent = mast;
    for (let i = 0; i < nStages; i++) {
      const sg = new THREE.Group(), sb = new Batch(), inset = 0.07 * (i + 1);
      for (const s of [-1, 1]) sb.box(i % 2 ? m.dark : m.grey, 0.08, collapsed - 0.05, 0.07, 0.05 * (i + 1), collapsed / 2 + 0.1, s * (mastW / 2 - inset));
      sb.box(i % 2 ? m.dark : m.grey, 0.08, 0.1, mastW - 2 * inset, 0.05 * (i + 1), collapsed + 0.02, 0);
      sb.build(sg); parent.add(sg); stages.push(sg); parent = sg;
    }
  }
  // Gabelträger + Gabeln
  const fw = kind === 'pallettruck' || kind === 'picker_h' ? 0.54 : 0.6;
  const cx = 0.05 * nStages;
  if (kind === 'tugger') { /* keine Gabel */ }
  else if (kind === 'amr') { cb.box(m.dark, 1.1, 0.04, 0.8, 0, 0.32, 0); }
  else if (kind === 'picker_h') { for (const s2 of [-1, 1]) { cb.box(body, forkLen, 0.08, 0.17, forkLen / 2, 0.06, s2 * fw / 2); for (const t of [0.6, 1.8]) cb.cyl(m.black, 0.04, 0.08, t + 0.3, 0.04, s2 * fw / 2, Math.PI / 2, 0, 0); } }
  else if (kind !== 'pallettruck') {
    cb.box(m.dark, 0.08, 0.5, mastW + 0.1, cx + 0.12, 0.3, 0);
    for (let i = 0; i < 5; i++) cb.box(m.dark, 0.03, 0.9, 0.03, cx + 0.12, 0.95, -mastW / 2 + i * mastW / 4); // Lastschutzgitter
    cb.box(m.dark, 0.03, 0.04, mastW + 0.1, cx + 0.12, 1.4, 0);
    for (const s of [-1, 1]) { cb.box(m.dark, forkLen, 0.05, 0.12, cx + 0.16 + forkLen / 2, 0.06, s * fw / 2); cb.box(m.dark, 0.05, 0.5, 0.12, cx + 0.16, 0.3, s * fw / 2); }
  } else {
    for (const s of [-1, 1]) { cb.box(body, forkLen, 0.08, 0.17, forkLen / 2, 0.06, s * fw / 2); cb.cyl(m.black, 0.04, 0.08, forkLen - 0.05, 0.04, s * fw / 2, Math.PI / 2, 0, 0); }
  }
  mb.build(mast);
  let turret = null;
  if (kind === 'picker_v') {
    const kab = new Batch();
    kab.box(body, 0.9, 0.1, 1.15, 0.55, 0.12, 0); kab.box(m.dark, 0.9, 0.06, 1.15, 0.55, 2.05, 0);
    for (const sx of [0.12, 0.98]) for (const s2 of [-1, 1]) kab.box(m.dark, 0.05, 1.9, 0.05, sx, 1.1, s2 * 0.55);
    kab.box(m.black, 0.25, 0.25, 0.35, 0.3, 1.1, 0);
    for (const s2 of [-1, 1]) kab.box(m.dark, forkLen, 0.05, 0.12, 1.0 + forkLen / 2, 0.06, s2 * 0.3);
    kab.build(carriage);
  } else if (kind === 'multiway') {
    turret = new THREE.Group(); turret.position.set(0.15, 0.2, 0);
    const inner = new THREE.Group(); inner.rotation.y = -TURRET_REST; turret.add(inner); // in Ruhe zeigt die Gabel quer (+Z)
    const tb = new Batch();
    tb.box(m.dark, 0.9, 0.5, 0.08, 0, 0.3, 0.05);
    for (const s2 of [-1, 1]) tb.box(m.dark, 0.12, 0.05, forkLen, s2 * 0.3, 0.05, 0.1 + forkLen / 2);
    tb.build(inner); carriage.add(turret);
  } else if (kind === 'vna') {
    // Schmalgangstapler (Man-up): mitfahrende Kabine und Schwenkschubgabel statt Frontgabeln
    const kab = new Batch();
    kab.box(body, 1.1, 0.12, 1.45, 0.65, 0.15, 0); kab.box(m.glass, 0.04, 1.6, 1.3, 1.17, 1.0, 0);
    kab.box(m.dark, 1.1, 0.08, 1.45, 0.65, 2.0, 0); for (const sx of [0.12, 1.17]) for (const s of [-1, 1]) kab.box(m.dark, 0.05, 1.85, 0.05, sx, 1.07, s * 0.7);
    kab.box(m.black, 0.3, 0.4, 0.35, 0.5, 0.45, 0);
    if (p.manUp === false) kab.build(g); else kab.build(carriage); // Man-down: Kabine bleibt unten
    turret = new THREE.Group(); turret.position.set(1.55, 0.15, 0);
    const tb = new Batch();
    tb.box(m.dark, 0.35, 0.6, 0.35, 0, 0.3, 0); tb.box(m.dark, 0.8, 0.5, 0.08, 0, 0.35, 0.18);
    for (const s of [-1, 1]) tb.box(m.dark, 0.12, 0.05, 1.15, s * 0.3, 0.05, 0.6);
    tb.build(turret); carriage.add(turret);
  } else cb.build(carriage);
  (stages.length ? stages[stages.length - 1] : mast).add(carriage);
  if (kind === 'picker_v') carriage.position.x = 0;
  mast.position.set(mastX, 0, 0);
  g.add(mast);
  g.userData.vehicle = { kind, mast, stages, carriage, turret, freeLift, lift: 0 };
  setLift(g, 0); setTurret(g, TURRET_REST);
  const fork = kind === 'vna' || kind === 'multiway' ? 0 : kind === 'picker_v' ? 1.2 : forkLen;
  if (kind === 'tugger') g.children.forEach(c => { c.position.x += chassis.len / 2 - 0.75; });
  return { group: g, info: { kind: 'vehicle', footprint: { w: chassis.len + fork, d: chassis.w }, ast: p.ast, liftHeight: p.liftHeight, sideForks: kind === 'vna' || kind === 'multiway', lifts: !['tugger'].includes(kind) } };
}

// Schwenkgabel in Ruhestellung zeigt nach vorne (+X); 0 = nach +Z, π = nach −Z
export const TURRET_REST = Math.PI / 2;

// Gabelhöhe einstellen. Bis zum Freihub fährt nur der Gabelträger, danach fahren die Innenmaste gleichmäßig aus.
export function setLift(g, h) {
  const v = g.userData.vehicle; if (!v) return;
  v.lift = h;
  if (v.onLift) { v.onLift(h); return; } // Sonderkinematik (z. B. Teleskoparm)
  const ext = Math.max(0, h - v.freeLift), n = v.stages.length;
  v.stages.forEach(s => { s.position.y = ext / n; });
  v.carriage.position.y = n ? Math.min(h, v.freeLift) : h;
  if (v.after) v.after(h); // z. B. Hubketten nachführen
}
export function setTurret(g, angle) {
  const v = g.userData.vehicle; if (v && v.turret) v.turret.rotation.y = angle;
}

// ---------------------------------------------------------------- Hallenboden (prozedurale Betontextur)
let _floorTex = null;
function floorMaterial(L, W) {
  if (!_floorTex) {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d');
    x.fillStyle = '#9d9b96'; x.fillRect(0, 0, 512, 512);
    const r = rng(7);
    for (let i = 0; i < 9000; i++) { const v = 130 + r() * 60; x.fillStyle = `rgba(${v},${v - 2},${v - 6},${0.08 + r() * 0.1})`; x.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); }
    x.strokeStyle = 'rgba(60,60,60,0.25)'; x.lineWidth = 2; x.strokeRect(0, 0, 512, 512); // Fugen alle 6 m
    _floorTex = new THREE.CanvasTexture(c); _floorTex.wrapS = _floorTex.wrapT = THREE.RepeatWrapping;
    _floorTex.colorSpace = THREE.SRGBColorSpace; _floorTex.anisotropy = 8;
  }
  const t = _floorTex.clone(); t.needsUpdate = true; t.repeat.set(L / 6, W / 6);
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, metalness: 0.0 });
}
