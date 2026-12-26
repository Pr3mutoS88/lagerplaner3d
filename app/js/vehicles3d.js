// Detaillierte 3D-Modelle für Flurförderzeuge und LKW (ab Version 0.4.3).
// Ersetzt die einfachen Quader-Modelle aus models.js. Schnittstelle bleibt gleich:
// userData.vehicle {kind, mast, stages, carriage, turret, freeLift, lift} und info.footprint.
// Koordinaten: vorne = +X (Gabelrichtung), oben = +Y, rechts = +Z. Einheiten: Meter.
// Teile mit gleichem Material werden zu einem Mesh zusammengeführt (wenige Draw-Calls).
import * as THREE from 'three';
import { CATALOG, mat, TURRET_REST, setLift, setTurret } from './models.js';

const V3 = THREE.Vector3, V2 = THREE.Vector2;
const UP = new V3(0, 1, 0);

// ---------------------------------------------------------------- Materialien
const MC = {};
const once = (key, make) => MC[key] || (MC[key] = make());
const std = (key, o) => once(key, () => new THREE.MeshStandardMaterial(o));
export function paint(hex) {
  const c = new THREE.Color(hex);
  return once('paint' + c.getHexString(), () => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.15, roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
}
function K() {
  return {
    rubber: std('v_rubber', { color: 0x1c1c1e, roughness: 0.93, metalness: 0 }),
    tireSE: std('v_tireSE', { color: 0x202022, roughness: 0.88, metalness: 0 }),
    tireW: std('v_tireW', { color: 0xd9d6cf, roughness: 0.85, metalness: 0 }),   // helle Vollgummireifen (spurlos)
    rim: std('v_rim', { color: 0xc4c8cc, roughness: 0.32, metalness: 0.8 }),
    rimDark: std('v_rimDark', { color: 0x3a3e44, roughness: 0.45, metalness: 0.5 }),
    rimRed: std('v_rimRed', { color: 0xa8231c, roughness: 0.45, metalness: 0.3 }),
    steel: std('v_steel', { color: 0x2d3137, roughness: 0.42, metalness: 0.55 }),
    steel2: std('v_steel2', { color: 0x40454c, roughness: 0.4, metalness: 0.6 }),
    fork: std('v_fork', { color: 0x1d1f22, roughness: 0.5, metalness: 0.5 }),
    chrome: std('v_chrome', { color: 0xe8ebee, roughness: 0.1, metalness: 1.0 }),
    alu: std('v_alu', { color: 0xc9ced3, roughness: 0.28, metalness: 0.85 }),
    plastic: std('v_plastic', { color: 0x232529, roughness: 0.72, metalness: 0.05 }),
    plastic2: std('v_plastic2', { color: 0x4d535a, roughness: 0.6, metalness: 0.1 }),
    seat: std('v_seat', { color: 0x1d1e20, roughness: 0.96, metalness: 0 }),
    chassis: std('v_chassis', { color: 0x17181a, roughness: 0.6, metalness: 0.35 }),
    chain: std('v_chain', { color: 0x3c3f43, roughness: 0.35, metalness: 0.9 }),
    white: std('v_white', { color: 0xf1f2f3, roughness: 0.45, metalness: 0.1 }),
    grey: std('v_greyT', { color: 0xa9afb5, roughness: 0.5, metalness: 0.3 }),
    glass: once('v_glass', () => new THREE.MeshPhysicalMaterial({ color: 0x9ab8c8, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide })),
    glassDark: once('v_glassD', () => new THREE.MeshPhysicalMaterial({ color: 0x1d2a33, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.82, clearcoat: 1 })),
    lightW: std('v_lightW', { color: 0xfffaf0, emissive: 0xfff2d6, emissiveIntensity: 0.9, roughness: 0.2 }),
    lightR: std('v_lightR', { color: 0xc01818, emissive: 0x9a0d0d, emissiveIntensity: 0.7, roughness: 0.3 }),
    lightO: std('v_lightO', { color: 0xff9a1a, emissive: 0xe0700a, emissiveIntensity: 0.9, roughness: 0.3 }),
    lightB: std('v_lightB', { color: 0x3aa0ff, emissive: 0x1a6fd0, emissiveIntensity: 1.2, roughness: 0.3 }),
    screen: std('v_screen', { color: 0x10202c, emissive: 0x2a6d96, emissiveIntensity: 0.55, roughness: 0.2 }),
    yellow: std('v_yellow', { color: 0xf3c010, roughness: 0.45, metalness: 0.15 }),
    red: std('v_red', { color: 0xd02a22, roughness: 0.45, metalness: 0.1 }),
    green: std('v_green', { color: 0x2e9e5b, roughness: 0.5 }),
    cargoTop: std('v_cargoTop', { color: 0xb59a6e, roughness: 0.9 }),
  };
}

// Textur-Materialien (brauchen UV, daher eigene Meshes)
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function hazardMat() {
  return once('v_hazard', () => new THREE.MeshStandardMaterial({ roughness: 0.5, map: canvasTex(256, 64, (x, w, h) => {
    x.fillStyle = '#f3c010'; x.fillRect(0, 0, w, h); x.fillStyle = '#151515';
    for (let i = -2; i < 10; i++) { x.beginPath(); x.moveTo(i * 32, h); x.lineTo(i * 32 + 16, h); x.lineTo(i * 32 + 16 + h, 0); x.lineTo(i * 32 + h, 0); x.fill(); }
  }) }));
}
function plane(g, material, w, h, x, y, z, ry = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); m.receiveShadow = true; g.add(m); return m;
}

// ---------------------------------------------------------------- Geometrie-Bausteine
const GC = new Map();
const cached = (key, f) => { if (!GC.has(key)) GC.set(key, f()); return GC.get(key); };
const r3 = v => Math.round(v * 1000) / 1000;

// Kantennormalen glätten (wie toCreasedNormals): weiche Rundungen, scharfe Kanten bleiben scharf
function crease(geo, angle = 0.62) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.attributes.position, n = pos.count, cosA = Math.cos(angle);
  const a = new V3(), b = new V3(), c = new V3(), faces = [];
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2);
    faces.push(c.clone().sub(b).cross(a.clone().sub(b)).normalize());
  }
  const map = new Map(), key = i => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  for (let i = 0; i < n; i++) { const k = key(i); (map.get(k) || map.set(k, []).get(k)).push(i); }
  const out = new Float32Array(n * 3), s = new V3();
  for (let i = 0; i < n; i++) {
    const f = faces[(i / 3) | 0]; s.set(0, 0, 0);
    for (const j of map.get(key(i))) { const fj = faces[(j / 3) | 0]; if (f.dot(fj) >= cosA) s.add(fj); }
    if (s.lengthSq() < 1e-12) s.copy(f);
    s.normalize(); out[i * 3] = s.x; out[i * 3 + 1] = s.y; out[i * 3 + 2] = s.z;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

function rrectShape(w, h, r, cx = 0, cy = 0) {
  r = Math.max(0.0005, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4));
  const s = new THREE.Shape(), x0 = cx - w / 2, y0 = cy - h / 2, x1 = cx + w / 2, y1 = cy + h / 2;
  s.moveTo(x0 + r, y0); s.lineTo(x1 - r, y0); s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x1, y1 - r); s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  s.lineTo(x0 + r, y1); s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x0, y0 + r); s.absarc(x0 + r, y0 + r, r, Math.PI, 1.5 * Math.PI, false);
  return s;
}
function extrude(shape, depth, bev, segs = 6) {
  bev = Math.max(0, Math.min(bev, depth / 2 - 1e-4));
  const d = Math.max(1e-4, depth - 2 * bev);
  const g = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: bev > 0 ? 3 : 1, curveSegments: segs, steps: 1 });
  g.translate(0, 0, -d / 2);
  return crease(g);
}
// Quader mit gerundeten Kanten: r = Eckradius in XY, bev = Kantenrundung in Z
export function rbox(w, h, d, r = 0.03, bev = 0.015) {
  return cached(`rb${r3(w)}|${r3(h)}|${r3(d)}|${r3(r)}|${r3(bev)}`, () => extrude(rrectShape(w, h, r), d, bev));
}
// Quader, in der Draufsicht (XZ) gerundet
function rboxPlan(w, h, d, r = 0.03, bev = 0.015) {
  return cached(`rp${r3(w)}|${r3(h)}|${r3(d)}|${r3(r)}|${r3(bev)}`, () => { const g = extrude(rrectShape(w, d, r), h, bev); g.rotateX(-Math.PI / 2); return g; });
}
// Seitenprofil (XY), in Z-Richtung extrudiert und zentriert
function dedupe(pts) {
  const o = [];
  for (const p of pts) { const q = o[o.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5) o.push(p); }
  while (o.length > 2 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 1e-5) o.pop();
  return o;
}
function profileGeo(pts, depth, bev = 0.02) {
  const s = new THREE.Shape(dedupe(pts).map(p => new V2(p[0], p[1])));
  return extrude(s, depth, bev, 4);
}
// Grundriss (XZ), nach oben extrudiert: Y von 0 bis h
function planGeo(pts, h, bev = 0.02) {
  const s = new THREE.Shape(dedupe(pts).map(p => new V2(p[0], -p[1])));
  const g = extrude(s, h, bev, 4); g.rotateX(-Math.PI / 2); g.translate(0, h / 2, 0); return g;
}
const arcPts = (cx, cy, r, a0, a1, n = 12) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
// Unterkante mit Radläufen (von x0 nach x1 bei Höhe y); arches: [mitteX, mitteY, radius]
function archLine(x0, x1, y, arches) {
  const out = [];
  const list = arches.slice().sort((a, b) => (x0 < x1 ? a[0] - b[0] : b[0] - a[0]));
  for (const [cx, cy, r] of list) {
    const s = (y - cy) / r; if (Math.abs(s) >= 1) continue;
    const aL = Math.PI - Math.asin(s), aR = Math.asin(s);
    const pts = arcPts(cx, cy, r, aL, aR, 14);
    out.push(...(x0 < x1 ? pts : pts.reverse()));
  }
  return out;
}

const BOXG = new THREE.BoxGeometry(1, 1, 1);
const CYLG = n => cached('cyl' + n, () => new THREE.CylinderGeometry(1, 1, 1, n, 1));
const SPHG = cached('sph', () => new THREE.SphereGeometry(1, 16, 10));
const TORG = (R, r, arc = Math.PI * 2) => cached(`tor${r3(R)}|${r3(r)}|${r3(arc)}`, () => new THREE.TorusGeometry(R, r, 10, 36, arc));

// Reifen (Rotationskörper, Achse Z). tread: 'se' Superelastik, 'truck' Längsrillen, 'lug' Stollen
function tireGeo(R, W, rIn, tread = 'se') {
  return cached(`tire${r3(R)}|${r3(W)}|${r3(rIn)}|${tread}`, () => {
    const hw = W / 2, sh = Math.min(R * 0.2, W * 0.32), p = [];
    p.push(new V2(rIn, -hw * 0.86), new V2(rIn + (R - rIn) * 0.45, -hw));
    for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + i / 5 * Math.PI / 2; p.push(new V2(R - sh + sh * Math.cos(a), -hw + sh + sh * Math.sin(a))); }
    const grooves = tread === 'truck' ? [-0.24, 0, 0.24] : tread === 'se' ? [-0.15, 0.15] : [];
    for (const gq of grooves) { const yy = gq * W, gw = W * 0.035; p.push(new V2(R, yy - gw), new V2(R - 0.012, yy - gw * 0.6), new V2(R - 0.012, yy + gw * 0.6), new V2(R, yy + gw)); }
    for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; p.push(new V2(R - sh + sh * Math.cos(a), hw - sh + sh * Math.sin(a))); }
    p.push(new V2(rIn + (R - rIn) * 0.45, hw), new V2(rIn, hw * 0.86));
    const g = new THREE.LatheGeometry(p, 40); g.rotateX(Math.PI / 2); return g;
  });
}
// Felge mit Schüssel und Nabe, Außenseite = +Z
function rimGeo(rr, W, style = 'disc') {
  return cached(`rim${r3(rr)}|${r3(W)}|${style}`, () => {
    const hw = W / 2, hub = rr * 0.36;
    const p = style === 'deep'
      ? [[0.001, hw * 0.25], [hub * 0.8, hw * 0.25], [hub, hw * 0.12], [rr * 0.75, hw * 0.05], [rr * 0.92, hw * 0.6], [rr * 1.02, hw * 0.82], [rr, hw * 0.9], [rr * 0.96, -hw * 0.8], [rr * 0.9, -hw * 0.8]]
      : [[0.001, hw * 0.78], [hub * 0.75, hw * 0.78], [hub, hw * 0.62], [hub * 1.1, hw * 0.45], [rr * 0.82, hw * 0.5], [rr * 0.95, hw * 0.78], [rr * 1.03, hw * 0.86], [rr, hw * 0.9], [rr * 0.97, -hw * 0.8], [rr * 0.9, -hw * 0.8]];
    const g = new THREE.LatheGeometry(p.map(q => new V2(q[0], q[1])).reverse(), 32); g.rotateX(Math.PI / 2); return g;
  });
}

// Rohr entlang eines Polygonzugs mit gerundeten Ecken
function tubeGeo(pts, r, cr = 0.1, radial = 10) {
  const P = pts.map(p => new V3(...p)), path = new THREE.CurvePath();
  let prev = P[0].clone();
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1];
    const d1 = b.clone().sub(a), d2 = c.clone().sub(b);
    const rr = Math.min(cr, d1.length() / 2, d2.length() / 2);
    const p1 = b.clone().sub(d1.normalize().multiplyScalar(rr)), p2 = b.clone().add(d2.normalize().multiplyScalar(rr));
    if (prev.distanceTo(p1) > 1e-4) path.add(new THREE.LineCurve3(prev, p1));
    path.add(new THREE.QuadraticBezierCurve3(p1, b.clone(), p2)); prev = p2;
  }
  path.add(new THREE.LineCurve3(prev, P[P.length - 1]));
  return new THREE.TubeGeometry(path, Math.max(12, Math.ceil(path.getLength() / 0.035)), r, radial, false);
}
// C-Profil (Hubgerüst), Grundriss in XZ, nach oben extrudiert. open = Öffnung nach ±Z
function channelGeo(dx, dz, h, open, t = 0.014) {
  return cached(`ch${r3(dx)}|${r3(dz)}|${r3(h)}|${open}`, () => {
    const x0 = -dx / 2, x1 = dx / 2, zo = open * dz / 2, zb = -open * dz / 2, tw = -open * t;
    const pts = [[x0, zb], [x1, zb], [x1, zo], [x1 - t * 1.6, zo], [x1 - t * 1.6, zb - tw], [x0 + t * 1.6, zb - tw], [x0 + t * 1.6, zo], [x0, zo]];
    return planGeo(open > 0 ? pts : pts.reverse(), h, 0.004);
  });
}

// Gabelzinke: Profil mit Rücken, Hohlkehle und angeschrägter Spitze. Rücken bei x=0, Unterseite y=0
function forkGeo(len, shank = 0.5, t = 0.045, w = 0.12) {
  return cached(`fork${r3(len)}|${r3(shank)}|${r3(t)}|${r3(w)}`, () => {
    const pts = [[0, 0], [len - 0.02, 0], [len, 0.006], [len, 0.012], [len - 0.32, t], [t + 0.05, t]];
    pts.push(...arcPts(t + 0.05, t + 0.05, 0.05, -Math.PI / 2, -Math.PI, 5).slice(1));
    pts.push([t, shank], [0.01, shank], [0, shank - 0.01]);
    return profileGeo(pts, w, 0.006);
  });
}

// ---------------------------------------------------------------- Sammel-Mesh
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3();
class Kit {
  constructor() { this.m = new Map(); }
  add(geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    return this.addM(geo, material, _m);
  }
  addM(geo, material, matrix) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!this.m.has(material)) this.m.set(material, []);
    this.m.get(material).push(g); return this;
  }
  box(material, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { return this.add(BOXG, material, x, y, z, rx, ry, rz, w, h, d); }
  rb(material, w, h, d, x, y, z, r = 0.03, bev = 0.015, rx = 0, ry = 0, rz = 0) { return this.add(rbox(w, h, d, r, bev), material, x, y, z, rx, ry, rz); }
  cyl(material, r, len, x, y, z, rx = 0, ry = 0, rz = 0, n = 18) { return this.add(CYLG(n), material, x, y, z, rx, ry, rz, r, len, r); }
  cylZ(material, r, len, x, y, z, n = 18) { return this.cyl(material, r, len, x, y, z, Math.PI / 2, 0, 0, n); }
  cylX(material, r, len, x, y, z, n = 18) { return this.cyl(material, r, len, x, y, z, 0, 0, Math.PI / 2, n); }
  sph(material, r, x, y, z, sx = 1, sy = 1, sz = 1) { return this.add(SPHG, material, x, y, z, 0, 0, 0, r * sx, r * sy, r * sz); }
  // Zylinder (Stange) zwischen zwei Punkten
  rod(material, a, b, r, n = 14) {
    const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), len = d.length();
    _m.compose(A.add(B).multiplyScalar(0.5), _q.setFromUnitVectors(UP, d.normalize()), _s.set(r, len, r));
    return this.addM(CYLG(n), material, _m);
  }
  tube(material, pts, r, cr = 0.1) { return this.addM(tubeGeo(pts, r, cr), material, _m.identity()); }
  // Quader zwischen zwei Punkten (Querschnitt w × d)
  bar(material, a, b, w, d = w) {
    const A = new V3(...a), B = new V3(...b), dir = B.clone().sub(A), len = dir.length();
    _m.compose(A.add(B).multiplyScalar(0.5), _q.setFromUnitVectors(UP, dir.normalize()), _s.set(w, len, d));
    return this.addM(BOXG, material, _m);
  }
  build(group) {
    for (const [material, list] of this.m) {
      let n = 0; for (const g of list) n += g.attributes.position.count;
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
      for (const g of list) { P.set(g.attributes.position.array, o); N.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; g.dispose(); }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.BufferAttribute(P, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      bg.computeBoundingSphere(); bg.computeBoundingBox();
      const mesh = new THREE.Mesh(bg, material);
      mesh.castShadow = !material.transparent; mesh.receiveShadow = true; group.add(mesh);
    }
    this.m.clear(); return group;
  }
}

// Rad (Reifen + Felge + Radmuttern). Außenseite zeigt von der Fahrzeugmitte weg.
function wheel(kit, k, x, y, z, R, W, o = {}) {
  const side = o.side ?? (z >= 0 ? 1 : -1), rIn = o.rIn ?? R * 0.6, ry = side > 0 ? 0 : Math.PI;
  kit.add(tireGeo(R, W, rIn, o.tread || 'se'), o.tire || k.rubber, x, y, z, 0, ry, 0);
  kit.add(rimGeo(rIn, W * 0.98, o.style || 'disc'), o.rim || k.rim, x, y, z, 0, ry, 0);
  const nNuts = o.nuts ?? (R > 0.25 ? 6 : 0);
  for (let i = 0; i < nNuts; i++) {
    const a = i / nNuts * Math.PI * 2, rr = rIn * 0.5;
    kit.cylZ(k.chrome, rIn * 0.06, 0.03, x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + side * (o.style === 'deep' ? W * 0.14 : W * 0.4));
  }
}

// Lampe: Gehäuse + leuchtende Scheibe in Richtung dir ('x', '-x', 'z', '-z')
function lamp(kit, k, x, y, z, dir, lens, w = 0.1, h = 0.06) {
  const d = 0.05;
  if (dir === 'x' || dir === '-x') { const s = dir === 'x' ? 1 : -1; kit.rb(k.plastic, d, h + 0.02, w + 0.02, x, y, z, 0.01, 0.005); kit.rb(lens, 0.01, h, w, x + s * d / 2, y, z, 0.008, 0.003); }
  else { const s = dir === 'z' ? 1 : -1; kit.rb(k.plastic, w + 0.02, h + 0.02, d, x, y, z, 0.01, 0.005); kit.rb(lens, w, h, 0.01, x, y, z + s * d / 2, 0.008, 0.003); }
}
function beacon(kit, k, x, y, z, lens) { kit.cyl(k.plastic, 0.055, 0.04, x, y + 0.02, z); kit.cyl(lens || k.lightO, 0.045, 0.08, x, y + 0.08, z); kit.sph(lens || k.lightO, 0.045, x, y + 0.12, z, 1, 0.5, 1); }

// ---------------------------------------------------------------- Polygon-Hilfen
// Halbebenen-Schnitt (Sutherland–Hodgman): behält Punkte mit p[axis] <= v (keepLess) bzw. >= v
function clipHalf(pts, axis, v, keepLess) {
  const inside = p => keepLess ? p[axis] <= v + 1e-9 : p[axis] >= v - 1e-9, out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (v - a[axis]) / (b[axis] - a[axis]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out.filter((p, i, arr) => { const q = arr[(i + 1) % arr.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-5; });
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Grundriss: Rechteck mit gerundeten Ecken hinten (x0) und optional vorn (x1)
function planRect(x0, x1, hw, rr, rf = 0) {
  const p = [];
  if (rf > 0) { p.push(...arcPts(x1 - rf, -hw + rf, rf, -Math.PI / 2, 0, 6), ...arcPts(x1 - rf, hw - rf, rf, 0, Math.PI / 2, 6)); } else p.push([x1, -hw], [x1, hw]);
  if (rr > 0) { p.push(...arcPts(x0 + rr, hw - rr, rr, Math.PI / 2, Math.PI, 10), ...arcPts(x0 + rr, -hw + rr, rr, Math.PI, 1.5 * Math.PI, 10)); } else p.push([x0, hw], [x0, -hw]);
  return p;
}
// Kotflügel / Radlaufschale (Ringsegment in XY, Breite in Z)
function fenderGeo(r0, r1, a0, a1, w) {
  return cached(`fd${r3(r0)}|${r3(r1)}|${r3(a0)}|${r3(a1)}|${r3(w)}`, () => {
    const s = new THREE.Shape(); s.absarc(0, 0, r1, a0, a1, false); s.absarc(0, 0, r0, a1, a0, true);
    return extrude(s, w, 0.008, 10);
  });
}

// ---------------------------------------------------------------- Hubgerüst-Auslegung (aus Datenblatt h1/h3 oder Richtwert)
// std = Standard-Duplex (Gabelträger und Innenmast fahren gemeinsam), free = Voll-Freihub (Triplex/Quad)
function mastPlan(p, D) {
  const lift = Math.max(0.2, p.liftHeight || 3);
  let h1 = D.h1 && D.h3 && Math.abs(D.h3 - lift) < 0.06 ? D.h1 : 0;
  if (!h1) h1 = lift <= 3.7 && !D.triplex ? Math.max(1.4, (lift - 0.15) / 2 + 0.55) : Math.max(1.9, (lift + 1.3) / 3);
  if (D.minH1) h1 = Math.max(h1, D.minH1);
  if (!D.triplex && (lift - 0.15) / (h1 - 0.55) <= 2.0) return { collapsed: h1, fl: Math.min(0.15, lift), n: 1, mode: 'std' };
  const fl = Math.max(0.2, h1 - 0.7);
  return { collapsed: h1, fl, n: Math.max(2, Math.ceil((lift - fl) / (h1 - 0.25))), mode: 'free' };
}

function buildMast(c, o) {
  const { k } = c, MP = o.plan || { collapsed: 0, fl: c.p.liftHeight, n: 0, mode: 'free' }, collapsed = MP.collapsed;
  const mast = new THREE.Group(), carriage = new THREE.Group(), stages = [], nStages = MP.n, chains = [];
  let chainTop = 0;
  if (collapsed > 0) {
    const kit = new Kit(), W = o.mastW, ud = o.heavy ? 0.17 : 0.13, uw = o.heavy ? 0.1 : 0.078;
    for (const s of [-1, 1]) kit.add(channelGeo(ud, uw, collapsed, -s), k.steel, 0, 0.05, s * W / 2);
    kit.rb(k.steel, ud * 0.9, 0.09, W, 0, collapsed, 0, 0.02, 0.01);
    kit.rb(k.steel, ud * 0.9, 0.14, W, 0, 0.16, 0, 0.02, 0.01);
    kit.rb(k.steel, 0.05, 0.12, W - uw, -ud / 2 - 0.02, collapsed * 0.55, 0, 0.02, 0.01);
    kit.cylZ(k.steel2, 0.05, 0.06, -ud / 2 - 0.06, collapsed - 0.06, 0);             // Schlauchrolle (Seitenschieber)
    kit.tube(k.plastic, [[-ud / 2 - 0.03, 0.4, 0.03], [-ud / 2 - 0.03, collapsed - 0.06, 0.03], [-ud / 2 - 0.1, collapsed - 0.02, 0.03]], 0.012, 0.05);
    kit.tube(k.plastic, [[-ud / 2 - 0.03, 0.4, -0.03], [-ud / 2 - 0.03, collapsed - 0.06, -0.03], [-ud / 2 - 0.1, collapsed - 0.02, -0.03]], 0.012, 0.05);
    for (const s of [-1, 1]) {
      kit.cyl(k.steel2, 0.045, collapsed - 0.25, -ud / 2 - 0.055, 0.13 + (collapsed - 0.25) / 2, s * (W / 2 - 0.02));
      kit.cyl(k.steel2, 0.052, 0.06, -ud / 2 - 0.055, collapsed - 0.12, s * (W / 2 - 0.02));
      kit.rb(k.steel, 0.12, 0.1, 0.08, -0.02, 0.62, s * (W / 2 + uw / 2 + 0.02), 0.02, 0.01);
      kit.cylZ(k.chrome, 0.035, 0.03, 0, collapsed - 0.12, s * (W / 2 - uw / 2 - 0.02)); // Mastrollen
    }
    kit.build(mast);
    let parent = mast;
    for (let i = 0; i < nStages; i++) {
      const sg = new THREE.Group(), sk = new Kit(), dz = (i + 1) * uw * 0.92, xs = 0.05 * (i + 1), m2 = i % 2 ? k.steel : k.steel2;
      for (const s of [-1, 1]) {
        sk.add(channelGeo(ud * 0.88, uw * 0.86, collapsed - 0.05, s), m2, xs, 0.1, s * (W / 2 - dz));
        sk.cylZ(k.chrome, 0.032, 0.03, xs, 0.25, s * (W / 2 - dz + uw * 0.45));          // Rollen
      }
      sk.rb(m2, ud * 0.8, 0.08, W - 2 * dz + uw * 0.8, xs, collapsed + 0.04, 0, 0.02, 0.01);
      if (i === 0) for (const s of [-1, 1]) { sk.cyl(k.chrome, 0.026, collapsed - 0.3, -ud / 2 - 0.055, 0.3 + (collapsed - 0.3) / 2, s * (W / 2 - 0.02)); sk.bar(m2, [-ud / 2 - 0.055, collapsed + 0.04, s * (W / 2 - 0.02)], [xs, collapsed + 0.04, s * (W / 2 - dz)], 0.06, 0.08); }
      if (i === nStages - 1) {
        const zc = W / 2 - dz - 0.1;
        for (const s of [-1, 1]) { sk.cylZ(k.steel2, 0.06, 0.05, xs + 0.04, collapsed - 0.04, s * zc); sk.cylZ(k.chrome, 0.02, 0.07, xs + 0.04, collapsed - 0.04, s * zc); }
        if (MP.mode === 'free') { sk.cyl(k.steel2, 0.05, collapsed * 0.45, xs - 0.02, 0.15 + collapsed * 0.225, 0); sk.cyl(k.chrome, 0.03, collapsed * 0.4, xs - 0.02, 0.2 + collapsed * 0.6, 0); } // Freihubzylinder
        chainTop = collapsed - 0.04;
        for (const s of [-1, 1]) {
          const ch = new THREE.Mesh(BOXG, k.chain); ch.castShadow = true;
          ch.scale.set(0.022, 1, 0.045); ch.position.set(xs + 0.1, collapsed / 2, s * zc);
          sg.add(ch); chains.push(ch);
        }
      }
      sk.build(sg); parent.add(sg); stages.push(sg); parent = sg;
    }
  }
  const cx = 0.05 * nStages;
  if (o.std) {
    const kit = new Kit(), W = o.carrW ?? (o.mastW + 0.22), fw = o.fw ?? 0.6, bh = o.backrest ?? 1.25, fy = o.forkY ?? 0.03;
    const fs = o.fs ?? 0.045, fe = o.fe ?? 0.12;
    kit.rb(k.steel, 0.07, 0.1, W, cx + 0.115, fy + 0.11, 0, 0.015, 0.008);
    kit.rb(k.steel, 0.07, 0.12, W, cx + 0.115, fy + 0.49, 0, 0.015, 0.008);
    for (const s of [-1, 1]) kit.rb(k.steel, 0.14, 0.52, 0.022, cx + 0.09, fy + 0.3, s * (W / 2 - 0.011), 0.02, 0.005);
    for (const s of [-1, 1]) kit.rb(k.steel2, 0.1, 0.4, 0.06, cx + 0.04, fy + 0.3, s * (o.mastW / 2 - 0.12), 0.02, 0.008);
    kit.rb(k.steel2, 0.03, 0.3, W - 0.1, cx + 0.07, fy + 0.3, 0, 0.01, 0.005);
    for (const s of [-1, 1]) kit.cylX(k.chrome, 0.02, 0.06, cx + 0.06, fy + 0.3, s * 0.18);   // Seitenschieberzylinder
    if (bh > 0) {
      const bw = W - 0.04, x = cx + 0.12, y0 = fy + 0.53, y1 = y0 + bh;
      kit.tube(k.steel, [[x, y0, -bw / 2], [x, y1, -bw / 2], [x, y1, bw / 2], [x, y0, bw / 2]], 0.022, 0.08);
      const nb = Math.max(3, Math.round(bw / 0.17));
      for (let i = 1; i < nb; i++) kit.box(k.steel, 0.02, bh - 0.04, 0.025, x, y0 + (bh - 0.04) / 2, -bw / 2 + i * bw / nb);
      kit.box(k.steel, 0.025, 0.035, bw, x, y0 + bh * 0.55, 0);
    }
    for (const s of [-1, 1]) {
      kit.add(forkGeo(o.forkLen, 0.56, fs, fe), k.fork, cx + 0.15, fy, s * fw / 2);
      kit.rb(k.fork, 0.06, 0.06, fe, cx + 0.15, fy + 0.53, s * fw / 2, 0.01, 0.005);
    }
    kit.build(carriage);
  }
  const v = { kind: c.kind, mast, stages, carriage, turret: null, freeLift: MP.fl, lift: 0, chains, loadDY: o.loadDY || 0 };
  v.after = () => {
    if (!chains.length) return;
    const bottom = carriage.position.y + 0.58, len = Math.max(0.05, chainTop - bottom);
    for (const ch of chains) { ch.scale.y = len; ch.position.y = bottom + len / 2; }
  };
  if (MP.mode === 'std' && stages.length === 1) {
    v.onLift = h => { const per = Math.max(0, h - MP.fl) / 2; stages[0].position.y = per; carriage.position.y = Math.min(h, MP.fl) + per; v.after(); };
  }
  return { mast, carriage, stages, v, nStages, cx, last: stages.length ? stages[stages.length - 1] : mast };
}

// ---------------------------------------------------------------- Fahrerschutzdach
function overheadGuard(kit, k, xr, xf, yr, yf, top, hw, o = {}) {
  const r = o.r ?? 0.034, xf2 = o.xfTop ?? xf - 0.2;
  for (const s of [-1, 1]) {
    if (o.noFront) kit.tube(k.steel, [[xr, yr, s * hw], [xr, top, s * hw], [xf2, top, s * hw]], r, 0.14);
    else kit.tube(k.steel, [[xr, yr, s * hw], [xr, top, s * hw], [xf2, top, s * hw], [xf, yf, s * hw]], r, 0.14);
  }
  kit.rod(k.steel, [xr + 0.08, top, -hw], [xr + 0.08, top, hw], r * 0.9);
  kit.rod(k.steel, [xf2 - 0.08, top, -hw], [xf2 - 0.08, top, hw], r * 0.9);
  const n = o.slats ?? 7, len = (xf2 - 0.1) - (xr + 0.1);
  for (let i = 0; i < n; i++) kit.rb(k.steel, len, 0.02, 0.055, (xr + xf2) / 2, top + 0.005, -hw + 0.1 + i * (2 * hw - 0.2) / (n - 1), 0.008, 0.004);
  if (o.panel) kit.rb(k.glass, len, 0.01, 2 * hw - 0.1, (xr + xf2) / 2, top + 0.025, 0, 0.02, 0.004);
  for (const s of [-1, 1]) kit.rb(k.chassis, 0.1, 0.03, 0.1, xr, yr + 0.015, s * hw, 0.01, 0.005);
  if (!o.noFront && o.grab !== false) {                                   // Haltegriff am Einstieg (links)
    const t = 0.35, gx = xf + (xf2 - xf) * t, gy = yf + (top - yf) * t, gx2 = xf + (xf2 - xf) * 0.75, gy2 = yf + (top - yf) * 0.75;
    kit.tube(k.yellow, [[gx, gy, -hw - 0.01], [gx - 0.02, gy, -hw - 0.07], [gx2 - 0.02, gy2, -hw - 0.07], [gx2, gy2, -hw - 0.01]], 0.016, 0.03);
  }
  if (o.mirror !== false) for (const s of [-1, 1]) { kit.rod(k.plastic, [xf2, top - 0.05, s * hw], [xf2 + 0.03, top - 0.08, s * (hw + 0.12)], 0.01); kit.rb(k.plastic, 0.04, 0.12, 0.17, xf2 + 0.03, top - 0.12, s * (hw + 0.14), 0.02, 0.01); kit.rb(k.chrome, 0.004, 0.1, 0.15, xf2 + 0.01, top - 0.12, s * (hw + 0.14), 0.01, 0.002); }
}

// ---------------------------------------------------------------- Sitz
function seat(kit, k, x, y, z, ry = 0, o = {}) {
  const c = Math.cos(ry), s = Math.sin(ry), at = (dx, dz) => [x + dx * c + dz * s, z - dx * s + dz * c];
  const w = o.w ?? 0.48;
  let [a, b] = at(0, 0); kit.rb(k.chassis, 0.36, 0.08, 0.36, a, y + 0.04, b, 0.02, 0.01, 0, ry);
  kit.rb(k.seat, 0.5, 0.11, w, a, y + 0.135, b, 0.05, 0.04, 0, ry);
  [a, b] = at(-0.25, 0); kit.rb(k.seat, 0.12, 0.56, w - 0.02, a, y + 0.44, b, 0.05, 0.04, 0, ry, 0.17);
  if (o.belt !== false) { [a, b] = at(-0.2, 0); kit.rb(k.orange || k.red, 0.02, 0.05, w - 0.08, a + 0.02, y + 0.23, b, 0.005, 0.002, 0, ry); }
  if (o.arm !== false) { [a, b] = at(-0.02, w / 2 + 0.04); kit.rb(k.plastic, 0.36, 0.06, 0.09, a, y + 0.33, b, 0.025, 0.015, 0, ry); for (let i = 0; i < 4; i++) { [a, b] = at(0.06 + i * 0.035, w / 2 + 0.04); kit.cyl(i === 0 ? k.red : k.plastic2, 0.009, 0.06, a, y + 0.39, b); } }
}

// ---------------------------------------------------------------- Fahrerfigur (neutral, Warnweste)
const CAPS = (r, l) => cached(`cap${r3(r)}|${r3(l)}`, () => new THREE.CapsuleGeometry(r, l, 4, 10));
function personMats() {
  return {
    skin: std('p_skin', { color: 0xc99a76, roughness: 0.7 }),
    vest: std('p_vest', { color: 0xd4ec10, roughness: 0.6, emissive: 0x2a3000, emissiveIntensity: 0.3 }),
    shirt: std('p_shirt', { color: 0x30384a, roughness: 0.85 }),
    pants: std('p_pants', { color: 0x262c38, roughness: 0.85 }),
    shoe: std('p_shoe', { color: 0x161616, roughness: 0.7 }),
    hair: std('p_hair', { color: 0x3a2a1c, roughness: 0.9 }),
    refl: std('p_refl', { color: 0xd8dde2, roughness: 0.3, metalness: 0.5 }),
  };
}
// pose: 'sit' (Ursprung = Sitzfläche), 'stand' (Ursprung = Standfläche), 'walk' (Mitgänger an der Deichsel)
// hands: Zielpunkt der Hände relativ zum Ursprung (lokal, Blickrichtung +x)
function person(kit, x, y, z, ry = 0, pose = 'sit', hands = null, feetAt = null) {
  const P = personMats(), c = Math.cos(ry), s = Math.sin(ry);
  const T = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  const limb = (a, b, r, m) => {
    const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A), len = d.length();
    _m.compose(A.add(B).multiplyScalar(0.5), _q.setFromUnitVectors(UP, d.normalize()), _s.set(1, 1, 1));
    kit.addM(CAPS(r, Math.max(0.001, len)), m, _m);
  };
  let hip, sh, head, knees, feet;
  if (pose === 'sit') {
    hip = 0.12; sh = 0.62; head = 0.86; feet = feetAt ? feetAt.slice() : [0.5, -0.36];
    const L1 = 0.43, L2 = 0.47; let dx = feet[0], dy = feet[1] - hip, d = Math.hypot(dx, dy);
    if (d > L1 + L2 - 0.01) { const f = (L1 + L2 - 0.01) / d; dx *= f; dy *= f; d = L1 + L2 - 0.01; feet = [dx, hip + dy]; }
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, L1 * L1 - a * a)), ux = dx / d, uy = dy / d;
    knees = [a * ux - hh * uy, hip + a * uy + hh * ux];
  }
  else { hip = 0.95; sh = 1.45; head = 1.68; knees = pose === 'walk' ? [0.06, 0.5] : [0.02, 0.5]; feet = [0.0, 0.06]; }
  const lean = pose === 'walk' ? 0.08 : 0;
  // Beine
  for (const sd of [-1, 1]) {
    const hp = T(0, hip, sd * 0.1), kn = T(knees[0] + (pose === 'walk' ? sd * 0.12 : 0), knees[1], sd * 0.11), ft = T(feet[0] + (pose === 'walk' ? sd * 0.22 : 0), feet[1], sd * 0.12);
    limb(hp, kn, 0.075, P.pants); limb(kn, ft, 0.06, P.pants);
    const fp = T(feet[0] + (pose === 'walk' ? sd * 0.22 : 0) + 0.06, feet[1] - 0.04, sd * 0.12);
    kit.add(rbox(0.26, 0.08, 0.1, 0.03, 0.02), P.shoe, fp[0], fp[1], fp[2], 0, ry, 0);
  }
  // Rumpf mit Warnweste und Reflexstreifen
  const tc = T(lean, (hip + sh) / 2 + 0.02, 0);
  kit.add(rbox(0.25, sh - hip + 0.12, 0.4, 0.1, 0.06), P.vest, tc[0], tc[1], tc[2], 0, ry, pose === 'sit' ? 0.08 : -lean);
  for (const yy of [hip + 0.18, hip + 0.3]) { const r = T(lean, yy, 0); kit.add(rbox(0.262, 0.035, 0.412, 0.01, 0.005), P.refl, r[0], r[1], r[2], 0, ry, 0); }
  const nk = T(lean * 1.2, sh + 0.08, 0); kit.add(CAPS(0.05, 0.06), P.skin, nk[0], nk[1], nk[2]);
  const hd = T(lean * 1.3 + 0.01, head, 0); kit.sph(P.skin, 0.1, hd[0], hd[1], hd[2], 0.95, 1.12, 0.9);
  const hr = T(lean * 1.3 - 0.015, head + 0.04, 0); kit.sph(P.hair, 0.1, hr[0], hr[1], hr[2], 1.0, 0.85, 0.95);
  // Arme zu den Händen (Lenkrad, Bedienpult oder Deichsel)
  const hnd = hands || (pose === 'sit' ? [0.42, 0.5, 0.16] : [0.35, 1.05, 0.2]);
  for (const sd of [-1, 1]) {
    const shp = T(lean, sh - 0.02, sd * 0.21), hp = T(hnd[0], hnd[1], sd * hnd[2]);
    const mid = [(shp[0] + hp[0]) / 2, Math.min(shp[1], hp[1]) - 0.12, (shp[2] + hp[2]) / 2 + (sd * 0.05) * c];
    limb(shp, mid, 0.05, P.shirt); limb(mid, hp, 0.042, P.shirt);
    kit.sph(P.skin, 0.045, hp[0], hp[1], hp[2]);
  }
}

// ---------------------------------------------------------------- Maße je Fahrzeugart (Richtwerte; Datenblattwerte aus p.dims haben Vorrang)
function dimsFor(kind, p) {
  const q = p.capacity || 1.5, d = p.dims || {}, ic = p.drive === 'Diesel' || p.drive === 'Treibgas (LPG)';
  let D = {};
  if (kind === 'counterbalance') {
    if (q >= 9) D = { l2: 3.3 + (q - 9) * 0.12, b1: 2.2 + (q - 9) * 0.04, h6: 2.75, h7: 1.75, y: 2.75 + (q - 9) * 0.07, x: 0.75, fD: 1.12, fW: 0.3, rD: 1.12, rW: 0.3, twin: true, m: 0.3 };
    else if (q >= 4) D = { l2: 2.8 + (q - 4) * 0.12, b1: 1.45 + (q - 4) * 0.05, h6: 2.3, h7: 1.3, y: 2.05 + (q - 4) * 0.06, x: 0.55, fD: 0.83, fW: 0.25, rD: 0.73, rW: 0.2, twin: q >= 6, m: 0.2 };
    else if (q <= 1.81 && !ic) D = { l2: 1.89, b1: 1.06, h6: 2.04, h7: 0.92, y: 1.36, x: 0.345, fD: 0.457, fW: 0.178, rD: 0.383, rW: 0.14, three: true, rearTrack: 0.176 };
    else D = { l2: 2.25 + (q - 2) * 0.2 + (ic ? 0.3 : 0), b1: q >= 3 ? 1.23 : 1.17, h6: 2.15, h7: 1.1, y: 1.5 + (q - 2) * 0.15 + (ic ? 0.35 : 0), x: 0.43, fD: 0.66, fW: 0.2, rD: 0.57, rW: 0.165 };
  } else if (kind === 'reach') D = { l2: 1.22 + (q - 1.4) * 0.15, b1: 1.27, h6: 2.22, h7: 1.16, y: 1.3 + (q - 1.4) * 0.3, b4: 0.92, h8: q > 1.8 ? 0.373 : 0.308, dD: 0.36, dW: 0.13, lD: q > 1.8 ? 0.35 : 0.285, lW: 0.1 };
  else if (kind === 'vna') D = { l2: 3.45, b1: 1.21, h6: p.manUp === false ? 2.35 : 2.55, y: 1.95, fD: 0.38, fW: 0.19, rD: 0.4, rW: 0.16, triplex: true };
  else if (kind === 'stacker') D = { l2: 0.68, b1: 0.8, y: 1.24, h8: 0.08, dD: 0.23, dW: 0.075, lD: 0.085, fs: 0.055, fe: 0.182, b5: 0.56, h14: 1.05, armsUnder: true };
  else if (kind === 'pallettruck') D = { l2: q >= 2.4 ? 0.95 : 0.49, b1: 0.72, y: 1.25, dD: 0.23, dW: 0.07, lD: 0.085, fs: 0.055, fe: 0.172, b5: 0.535, h14: 1.0, platform: q >= 2.4 };
  else if (kind === 'picker_h') D = { l2: 1.47, b1: 0.79, y: 1.4, dD: 0.254, lD: 0.085, fs: 0.055, fe: 0.18, b5: 0.56 };
  else if (kind === 'picker_v') D = { l2: 1.75, b1: 0.98, h6: 2.26, y: 1.4, triplex: true };
  else if (kind === 'tugger') D = { L: 1.35, b1: 0.81, y: 0.98 };
  return { ...D, ...d };
}

// Hersteller-Akzent: dunkler Unterbau bei Herstellermodellen
const ACCENT = 0x2e3236;

// ---------------------------------------------------------------- Frontstapler (3- und 4-Rad, Elektro/Verbrenner, Schwerlast)
function counterbalance(c, D) {
  const { kit, k, body, acc, p } = c;
  const MP = mastPlan(p, D), nSt = MP.n, cx = 0.05 * nSt, heavy = !!D.twin || (p.capacity || 0) >= 4;
  const ud = heavy ? 0.17 : 0.13, fR = D.fD / 2, rR = D.rD / 2, hw = D.b1 / 2;
  const xF = D.x, mastX = xF - cx - 0.195, xr = xF - D.l2, xb = -D.y, m = D.m ?? 0.13;
  const xfB = Math.min(fR * 0.55, mastX - ud / 2 - 0.05);
  const hf = clamp(fR + 0.2, 0.45, 1.0), hh = D.h7 - 0.12, hc = D.h7 + 0.16, hwt = D.h7 + 0.1;
  const xcw = D.three ? xb + 0.3 : xb + rR * 0.75;
  const xh0 = Math.min(xcw + Math.max(0.5, (xfB - 0.35 - xcw) * 0.62), xfB - 0.5);
  const ys = c.twoTone ? Math.min(hf - 0.05, 0.62) : -1;
  // Seitenprofil (Front, Fußraum, Batteriehaube, ggf. Gegengewicht)
  const top = [[xfB, m + 0.04], [xfB + 0.03, hf + 0.04], [xfB - 0.02, hc - 0.22], [xfB - 0.1, hc - 0.02], [xfB - 0.22, hc + 0.02], [xfB - 0.29, hc - 0.1], [xfB - 0.31, hf + 0.02], [xh0 + 0.03, hf + 0.02], [xh0, hh - 0.06], [xh0 - 0.05, hh]];
  let prof;
  if (D.three) {
    prof = [...top, [xcw + 0.02, hh], [xcw + 0.02, m]];
    prof.push(...archLine(xcw + 0.02, xfB + 0.4, m, [[0, fR, fR + 0.05]]));
  } else {
    prof = [...top, [xcw + 0.06, hh], [xcw, hh + 0.07], [xcw - 0.07, hwt], [xr + 0.25, hwt + 0.03], [xr + 0.07, hwt - 0.1], [xr, hwt - 0.35], [xr, 0.42], [xr + 0.08, m]];
    prof.push(...archLine(xr + 0.08, xfB + 0.4, m, [[xb, rR, rR + 0.05], [0, fR, fR + 0.05]]));
  }
  prof = clipHalf(prof, 0, xfB + 0.03, true);
  const addBody = (pts, dep, bev) => {
    if (ys > 0) { const lo = clipHalf(pts, 1, ys, true), hi = clipHalf(pts, 1, ys, false); if (lo.length > 2) kit.add(profileGeo(lo, dep, bev), acc); if (hi.length > 2) kit.add(profileGeo(hi, dep, bev), body); }
    else kit.add(profileGeo(pts, dep, bev), body);
  };
  addBody(prof, 2 * hw, 0.045);
  if (D.three) {                                                          // gerundetes Gegengewicht (Dreirad)
    const rr = Math.min(0.42, hw * 0.75), pl = planRect(xr, xcw + 0.04, hw, rr);
    if (ys > 0) { kit.add(planGeo(pl, ys - m, 0.015), acc, 0, m, 0); kit.add(planGeo(pl, hwt - ys, 0.06), body, 0, ys, 0); }
    else kit.add(planGeo(pl, hwt - m, 0.06), body, 0, m, 0);
  }
  for (const s of [-1, 1]) kit.add(fenderGeo(fR + 0.035, fR + 0.07, 0.5, Math.PI - 0.35, D.fW + 0.05), body, 0, fR, s * (hw - D.fW / 2 - 0.01));
  kit.rb(k.chassis, (xfB - xr) * 0.9, hf - m - 0.12, Math.max(0.3, 2 * hw - 2 * D.fW - 0.12), (xfB + xr) / 2, m + (hf - m - 0.12) / 2 + 0.02, 0, 0.04, 0.02);
  kit.rb(k.plastic, xcw - xh0 + 0.04, 0.025, 2 * hw - 0.12, (xh0 + xcw) / 2, hh + 0.012, 0, 0.02, 0.01); // Batteriehaube
  kit.rb(k.plastic, xfB - 0.31 - xh0, 0.02, 2 * hw - 0.16, (xfB - 0.31 + xh0) / 2, hf + 0.03, 0, 0.02, 0.008);  // Bodenblech
  for (let i = 0; i < 2; i++) kit.rb(k.plastic2, 0.07, 0.025, 0.11, xfB - 0.36, hf + 0.06 + i * 0.02, (i ? 0.08 : -0.08), 0.01, 0.005, 0, 0, 0.5); // Pedale
  kit.rb(k.plastic2, 0.2, 0.02, 2 * hw - 0.2, xfB - 0.16, hc + 0.025, 0, 0.02, 0.008, 0, 0, -0.18);
  kit.rb(k.chassis, 0.16, 0.2, D.three ? hw * 0.9 : 2 * hw + 0.04, xr - 0.01, m + 0.13, 0, 0.05, 0.03); // Stoßfänger
  kit.cylZ(k.steel2, 0.03, 0.14, xr - 0.06, m + 0.28, 0);
  kit.rb(k.chassis, 0.32, 0.03, 0.14, (xh0 + xfB) / 2 - 0.1, 0.36, -hw - 0.03, 0.01, 0.005);    // Trittstufe
  const xs = Math.max(xcw + 0.22, xh0 - 0.25);
  seat(kit, k, xs, hh, 0);
  const swx = Math.min(xfB - 0.22, xs + 0.55), swy = hc + 0.26;
  if (c.driver) person(kit, xs - 0.04, hh + 0.19, 0, 0, 'sit', [swx - xs + 0.02, swy - hh - 0.21, 0.15], [((xh0 + xfB - 0.31) / 2) - xs + 0.06, hf + 0.07 - hh - 0.19]);
  kit.rod(k.plastic, [xfB - 0.12, hc, 0], [swx, swy, 0], 0.035);
  const q0 = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), new V3(-0.14, 0.26, 0).normalize());
  kit.addM(TORG(0.165, 0.018), k.plastic, new THREE.Matrix4().compose(new V3(swx - 0.01, swy + 0.02, 0), q0, new V3(1, 1, 1)));
  kit.cyl(k.plastic2, 0.02, 0.05, swx - 0.05, swy + 0.08, 0.12);
  kit.rb(k.plastic, 0.06, 0.15, 0.22, xfB - 0.1, hc + 0.1, 0.28, 0.02, 0.01, 0, 0, 0.35); kit.rb(k.screen, 0.008, 0.11, 0.17, xfB - 0.125, hc + 0.105, 0.28, 0.01, 0.003, 0, 0, 0.35);
  const gtop = D.h6 - 0.03, gxr = xcw - 0.05, gxf = xfB - 0.12, gtopX = mastX - ud / 2 - 0.06;
  overheadGuard(kit, k, gxr, gxf, D.three ? hwt : hwt, hc - 0.02, gtop, hw - 0.05, { xfTop: gtopX, noFront: !!D.noApillar, panel: !!c.style });
  for (const s of [-1, 1]) { lamp(kit, k, gtopX + 0.04, gtop - 0.08, s * (hw - 0.05), 'x', k.lightW, 0.09, 0.06); lamp(kit, k, gxr - 0.05, gtop - 0.2, s * (hw - 0.05), '-x', k.lightR, 0.06, 0.05); lamp(kit, k, xr - 0.01, hwt - 0.25, s * (hw - 0.14), '-x', k.lightR, 0.12, 0.07); }
  beacon(kit, k, gxr + 0.15, gtop + 0.01, 0);
  plane(c.g, hazardMat(), Math.min(0.9, 2 * hw - 0.4), 0.14, xr - 0.007, m + 0.45, 0, -Math.PI / 2);
  const mastW = clamp(D.b3 ? D.b3 * 0.75 : D.b1 * 0.68, 0.6, 1.4);
  if (D.tiltTop) {                                                        // Neigezylinder am Fahrerschutzdach (Linde-Bauart)
    for (const s of [-1, 1]) { const z = s * (mastW / 2 + 0.06); kit.rod(k.steel2, [gtopX - 0.38, gtop - 0.06, z], [gtopX - 0.05, gtop - 0.09, z], 0.045); kit.rod(k.chrome, [gtopX - 0.05, gtop - 0.09, z], [mastX - ud / 2 + 0.02, gtop - 0.1, z], 0.024); kit.rb(k.steel, 0.12, 0.1, 0.08, gtopX - 0.4, gtop - 0.04, z, 0.02, 0.01); }
  } else for (const s of [-1, 1]) {
    kit.rod(k.steel2, [xfB - 0.12, hf + 0.15, s * 0.29], [xfB + 0.03, hf + 0.18, s * 0.29], 0.045);
    kit.rod(k.chrome, [xfB + 0.03, hf + 0.18, s * 0.29], [mastX - ud / 2, hf + 0.2, s * 0.29], 0.024);
  }
  const tire = p.whiteTires ? k.tireW : k.rubber, tread = D.fD > 0.6 ? 'truck' : 'se';
  for (const s of [-1, 1]) {
    wheel(kit, k, 0, fR, s * (hw - D.fW / 2 - 0.01), fR, D.fW, { rIn: fR * 0.55, tire, tread, rim: c.rim });
    if (D.twin) wheel(kit, k, 0, fR, s * (hw - D.fW * 1.5 - 0.03), fR, D.fW, { rIn: fR * 0.55, tire, tread, rim: k.rimDark, nuts: 0 });
    if (D.three) wheel(kit, k, xb, rR, s * (D.rearTrack || 0.18) / 2, rR, D.rW, { rIn: rR * 0.55, tire, rim: c.rim, nuts: 0 });
    else wheel(kit, k, xb, rR, s * (hw - D.rW / 2 - 0.035), rR, D.rW, { rIn: rR * 0.55, tire, tread, rim: c.rim });
  }
  if (p.drive === 'Treibgas (LPG)') {
    const bx = xr + 0.36;
    kit.cylZ(k.white, 0.16, 0.72, bx, hwt + 0.2, 0); kit.sph(k.white, 0.16, bx, hwt + 0.2, 0.36, 1, 1, 0.45); kit.sph(k.white, 0.16, bx, hwt + 0.2, -0.36, 1, 1, 0.45);
    for (const s of [-0.22, 0.22]) kit.add(TORG(0.165, 0.012), k.chassis, bx, hwt + 0.2, s);
    kit.cyl(k.alu, 0.03, 0.06, bx, hwt + 0.2, 0.47, Math.PI / 2, 0, 0);
    kit.rb(k.chassis, 0.4, 0.05, 0.7, bx, hwt + 0.03, 0, 0.02, 0.01);
  }
  if (p.drive === 'Diesel') { kit.tube(k.chrome, [[gxr - 0.07, hwt, -hw + 0.12], [gxr - 0.07, D.h6 + 0.12, -hw + 0.12], [gxr, D.h6 + 0.2, -hw + 0.12]], 0.035, 0.08); for (let i = 0; i < 6; i++) kit.box(k.chassis, 0.01, 0.025, 0.6, xr - 0.005, hwt - 0.6 + i * 0.045, 0); }
  return { mastX, mastW, plan: MP, heavy, carrW: D.b3 || Math.min(D.b1 - 0.08, mastW + 0.3), xr: xr - 0.08, xTip: xF + (D.forkL || 1.15), b1: D.b1, top: D.h6, ax: gxr + 0.15, fs: D.fs, fe: D.fe };
}

// ---------------------------------------------------------------- Schubmaststapler
function reach(c, D) {
  const { kit, k, body, acc, p } = c;
  const MP = mastPlan(p, D), cx = 0.05 * MP.n, hw = D.b1 / 2, ud = 0.13;
  const xF = D.l2, mastX = xF - cx - 0.195, xB = mastX - ud / 2 - 0.1;
  const dR = D.dD / 2, lR = D.lD / 2, xd = 0.42, xl = xd + D.y, legW = Math.max(0.12, (D.b1 - D.b4) / 2 - 0.005), legZ = D.b4 / 2 + legW / 2;
  const rc = Math.min(0.42, hw * 0.65), pl = planRect(0, xB, hw, rc, 0.04), floor = 0.36, hTop = 1.05;
  kit.add(planGeo(pl, floor - 0.06, 0.03), acc, 0, 0.06, 0);                                  // Unterbau
  kit.add(planGeo(clipHalf(pl, 0, xB - 0.3, false), hTop - floor, 0.03), body, 0, floor, 0);     // Batteriehaube vorn
  kit.add(planGeo(clipHalf(clipHalf(pl, 0, xB - 0.3, true), 1, -0.1, true), hTop - 0.03 - floor, 0.03), body, 0, floor, 0); // rechte Seitenwand
  kit.add(planGeo(clipHalf(clipHalf(pl, 0, 0.11, true), 1, -0.05, false), hTop - 0.12 - floor, 0.02), body, 0, floor, 0);     // Rückwand
  kit.add(planGeo(clipHalf(clipHalf(pl, 0, 0.36, true), 1, hw - 0.07, false), hTop - 0.12 - floor, 0.02), body, 0, floor, 0); // Seitenwand links hinten
  kit.rb(k.plastic, 0.3, 0.025, 2 * hw - 0.08, xB - 0.15, hTop + 0.012, 0, 0.03, 0.01);
  kit.rb(k.plastic, xB - 0.55, 0.02, hw - 0.1, (xB - 0.42) / 2 + 0.05, floor + 0.01, hw / 2, 0.03, 0.008);
  const xs = Math.max(0.3, (0.11 + xB - 0.3) / 2), zs = hw * 0.4, sy = Math.max(floor + 0.35, D.h7 - 0.32);
  kit.cyl(k.chassis, 0.05, sy - floor, xs, (sy + floor) / 2, zs);
  seat(kit, k, xs, sy, zs, 0, { w: 0.42, arm: true });
  if (c.driver) person(kit, xs - 0.04, sy + 0.19, zs, 0, 'sit', [0.38, 0.3, 0.14], [0.42, floor + 0.07 - sy - 0.19]);
  kit.rod(k.plastic, [xB - 0.5, hTop - 0.02, -0.15], [xB - 0.5, hTop + 0.12, -0.15], 0.03); kit.add(TORG(0.14, 0.016), k.plastic, xB - 0.5, hTop + 0.13, -0.15, Math.PI / 2, 0, 0);
  kit.rb(k.plastic, 0.05, 0.17, 0.3, xB - 0.44, hTop + 0.12, zs, 0.02, 0.01, 0, 0, -0.35); kit.rb(k.screen, 0.008, 0.13, 0.24, xB - 0.467, hTop + 0.125, zs, 0.01, 0.003, 0, 0, -0.35);
  const ph = D.h6 - 0.03, gx0 = 0.12, gx1 = xB - 0.06;
  for (const s of [-1, 1]) kit.tube(k.steel, [[gx0, s > 0 ? hTop - 0.12 : hTop - 0.03, s * (hw - 0.1)], [gx0, ph, s * (hw - 0.1)], [gx1, ph, s * (hw - 0.04)], [gx1, hTop, s * (hw - 0.04)]], 0.034, 0.12);
  kit.rod(k.steel, [gx0 + 0.07, ph, -hw + 0.1], [gx0 + 0.07, ph, hw - 0.1], 0.03); kit.rod(k.steel, [gx1 - 0.07, ph, -hw + 0.04], [gx1 - 0.07, ph, hw - 0.04], 0.03);
  for (let i = 0; i < 6; i++) kit.rb(k.steel, gx1 - gx0 - 0.15, 0.02, 0.05, (gx0 + gx1) / 2, ph + 0.005, -hw + 0.16 + i * (2 * hw - 0.32) / 5, 0.008, 0.004);
  kit.rb(k.glass, gx1 - gx0 - 0.15, 0.008, 2 * hw - 0.25, (gx0 + gx1) / 2, ph + 0.02, 0, 0.02, 0.003);
  for (const s of [-1, 1]) { lamp(kit, k, gx1 + 0.02, ph - 0.07, s * (hw - 0.04), 'x', k.lightW, 0.09, 0.06); lamp(kit, k, -0.005, 0.8, s * (hw - 0.22), '-x', k.lightR, 0.08, 0.05); }
  beacon(kit, k, gx0 + 0.12, ph + 0.01, 0);
  plane(c.g, hazardMat(), 0.6, 0.12, -0.007, 0.22, 0, -Math.PI / 2);
  const legEnd = xl + lR + 0.07, h8 = D.h8;
  for (const s of [-1, 1]) {
    kit.add(profileGeo([[xB - 0.35, lR * 0.9], [legEnd - 0.1, lR * 0.9], [legEnd, lR * 1.2], [legEnd - 0.02, h8 - 0.08], [legEnd - 0.18, h8], [xB - 0.35, h8 + 0.02]], legW, 0.02), body, 0, 0, s * legZ);
    kit.rb(k.chassis, legEnd - xB - 0.1, 0.012, legW + 0.005, (legEnd + xB) / 2 - 0.12, h8 + 0.004, s * legZ, 0.005, 0.003);
    wheel(kit, k, xl, lR, s * legZ, lR, D.lW, { rIn: lR * 0.6, nuts: 0, side: s, tire: k.tireSE, rim: k.rimDark });
  }
  kit.rb(k.chassis, 0.34, 0.24, D.b4 - 0.04, mastX - 0.04, 0.2, 0, 0.03, 0.015);           // Schubrahmen
  for (const s of [-1, 1]) kit.rb(k.steel2, 0.5, 0.05, 0.05, mastX - 0.05, 0.3, s * (D.b4 / 2 - 0.04), 0.01, 0.005);
  wheel(kit, k, xd, dR, -hw * 0.35, dR, D.dW, { rIn: dR * 0.55, nuts: 0, side: -1, rim: c.rim }); wheel(kit, k, xd + 0.1, 0.09, hw * 0.55, 0.09, 0.07, { rIn: 0.05, nuts: 0 });
  return { mastX, mastW: 0.72, plan: MP, carrW: D.b3 || 0.77, xr: -0.01, xTip: xF + (D.forkL || 1.15), b1: D.b1, top: D.h6, ax: gx0 + 0.12, fs: D.fs, fe: D.fe };
}

// ---------------------------------------------------------------- Schmalgangstapler (Kombistapler / Man-down)
function vna(c, D) {
  const { kit, k, body, acc, p } = c, hw = D.b1 / 2;
  const MP = mastPlan(p, D), cabL = 1.05, tx = 0.12 + cabL + 0.36;
  const xF = D.l2, mastX = xF - 0.24 - tx, xr = 0, fR = D.fD / 2, rR = D.rD / 2;
  const rb = mastX - 0.11, cabTop = D.h6 - 0.03;
  kit.add(planGeo([[rb, -hw], [rb, hw], [0.15, hw], [0, hw - 0.15], [0, -hw + 0.15], [0.15, -hw]], 1.45, 0.05), body, 0, 0.12, 0);
  kit.add(planGeo([[rb, -hw], [rb, hw], [0.15, hw], [0, hw - 0.15], [0, -hw + 0.15], [0.15, -hw]], 0.25, 0.02), acc, 0, 0.1, 0);
  kit.rb(k.plastic, rb - 0.15, 0.03, 2 * hw - 0.1, rb / 2 + 0.03, 1.585, 0, 0.04, 0.01);
  for (let i = 0; i < 4; i++) kit.rb(k.plastic2, rb - 0.4, 0.008, 0.012, rb / 2, 1.6, -0.3 + i * 0.2, 0.004, 0.002);
  const fx0 = rb, fx1 = mastX + 0.12 + cabL + 0.02;
  kit.rb(body, fx1 - fx0, 0.33, 2 * hw, (fx0 + fx1) / 2, 0.285, 0, 0.05, 0.03);
  kit.rb(k.chassis, fx1 - 0.0, 0.06, 2 * hw - 0.04, fx1 / 2, 0.11, 0, 0.03, 0.01);
  for (const s of [-1, 1]) for (const x of [fx1 - 0.05, 0.1]) { kit.rb(k.steel, 0.16, 0.08, 0.1, x, 0.16, s * (hw + 0.02), 0.02, 0.01); kit.cyl(k.tireW, 0.055, 0.07, x, 0.16, s * (hw + 0.07)); }
  const xfw = 0.45 + D.y;
  for (const s of [-1, 1]) { wheel(kit, k, xfw, fR, s * (hw * 0.62), fR, D.fW, { rIn: fR * 0.58, nuts: 0, rim: k.rimDark }); lamp(kit, k, -0.01, 1.3, s * (hw - 0.1), '-x', k.lightR, 0.1, 0.06); }
  wheel(kit, k, 0.45, rR, 0, rR, D.rW, { rIn: rR * 0.58, nuts: 0, side: 1 });
  plane(c.g, hazardMat(), 2 * hw - 0.25, 0.14, -0.012, 0.45, 0, -Math.PI / 2);
  for (let i = 0; i < 7; i++) kit.box(k.chassis, 0.01, 0.025, 0.5, -0.008, 0.85 + i * 0.05, hw * 0.4);
  return { mastX, mastW: Math.min(1.1, D.b1 - 0.1), heavy: true, plan: MP, cabL, tx, cabTop, hw, xr: -0.02, xTip: xF + 1.15, b1: D.b1, top: cabTop + 0.1, ax: 0.5 };
}
function vnaCab(kit, k, body, x0, x1, floorY, hw, roofY, driver) {
  const xm = (x0 + x1) / 2, L = x1 - x0;
  kit.rb(body, L, 0.1, 2 * hw, xm, floorY - 0.05, 0, 0.03, 0.02);
  kit.rb(k.plastic, L - 0.06, 0.015, 2 * hw - 0.06, xm, floorY + 0.008, 0, 0.02, 0.005);
  kit.rb(body, 0.06, 0.6, 2 * hw - 0.1, x1 - 0.03, floorY + 0.3, 0, 0.02, 0.02);
  kit.rb(k.glass, 0.015, roofY - floorY - 0.75, 2 * hw - 0.2, x1 - 0.03, floorY + 0.6 + (roofY - floorY - 0.75) / 2 + 0.05, 0, 0.02, 0.004);
  for (const x of [x0 + 0.04, x1 - 0.04]) for (const s of [-1, 1]) kit.rb(k.steel, 0.06, roofY - floorY, 0.06, x, (floorY + roofY) / 2, s * (hw - 0.04), 0.015, 0.008);
  kit.rb(body, L + 0.04, 0.08, 2 * hw + 0.04, xm, roofY + 0.02, 0, 0.04, 0.02);
  kit.rb(k.plastic, L, 0.04, 2 * hw, xm, roofY - 0.04, 0, 0.03, 0.01);
  for (let i = 0; i < 6; i++) kit.box(k.steel, 0.012, roofY - floorY - 0.1, 0.012, x0 + 0.03, (floorY + roofY) / 2, -hw + 0.2 + i * (2 * hw - 0.4) / 5);
  for (const s of [-1, 1]) kit.tube(k.yellow, [[x0 + 0.1, floorY + 0.05, s * (hw - 0.02)], [x0 + 0.1, floorY + 0.95, s * (hw - 0.02)], [x1 - 0.12, floorY + 0.95, s * (hw - 0.02)], [x1 - 0.12, floorY + 0.6, s * (hw - 0.02)]], 0.022, 0.08);
  seat(kit, k, x0 + 0.3, floorY + 0.38, 0, 0, { w: 0.42, arm: false, belt: false });
  for (const s of [-1, 1]) { kit.rb(k.plastic, 0.32, 0.07, 0.34, x1 - 0.22, floorY + 0.92, s * (hw - 0.26), 0.03, 0.015, 0, 0, -0.25); kit.cyl(k.plastic2, 0.02, 0.1, x1 - 0.25, floorY + 1.0, s * (hw - 0.26)); kit.sph(k.plastic, 0.03, x1 - 0.25, floorY + 1.06, s * (hw - 0.26)); }
  kit.rb(k.plastic, 0.05, 0.2, 0.32, x1 - 0.08, floorY + 1.15, 0, 0.02, 0.01, 0, 0, 0.2); kit.rb(k.screen, 0.008, 0.15, 0.26, x1 - 0.107, floorY + 1.155, 0, 0.01, 0.003, 0, 0, 0.2);
  for (const s of [-1, 1]) lamp(kit, k, x1 - 0.02, roofY - 0.1, s * (hw - 0.15), 'x', k.lightW, 0.1, 0.05);
  beacon(kit, k, x0 + 0.2, roofY + 0.06, 0);
  kit.rb(k.chassis, 0.4, 0.02, 0.3, x0 + 0.55, floorY + 0.02, 0, 0.01, 0.005);    // Totmannmatte
  if (driver) person(kit, x0 + 0.45, floorY + 0.02, 0, 0, 'stand', [x1 - 0.25 - x0 - 0.45, 1.06, hw - 0.26]);
}

// ---------------------------------------------------------------- Mitgänger-Antriebsteil mit Deichsel
function pedestrianUnit(c, x0, x1, hw, h, D, o = {}) {
  const noTiller = !!c.p.autonomous;
  const { kit, k, body, acc } = c;
  const rr = Math.min(hw, (x1 - x0) * 0.95), pl = planRect(x0, x1, hw, rr, 0.03);
  kit.add(planGeo(pl, h - 0.1, 0.04), body, 0, 0.12, 0);
  kit.add(planGeo(pl, 0.1, 0.02), acc, 0, 0.03, 0, 0, 0, 0, 1, 1, 1.02);
  kit.add(planGeo(pl, 0.035, 0.012), k.plastic, 0, 0.02 + h, 0, 0, 0, 0, 0.995, 1, 0.97);
  kit.cyl(k.red, 0.032, 0.05, x1 - 0.12, h + 0.08, hw * 0.55); kit.cyl(k.yellow, 0.042, 0.02, x1 - 0.12, h + 0.065, hw * 0.55);
  kit.rb(k.screen, 0.12, 0.008, 0.1, x1 - 0.14, h + 0.06, -hw * 0.45, 0.01, 0.003);
  // Deichsel: Gelenk vorn auf dem Antriebsteil, Kopf hinter dem Fahrzeug in Fahrstellung
  const px = x0 + rr * 0.95, py = h + 0.02, th = D.h14 || 1.05, hx = x0 - 0.42, hy = th;
  plane(c.g, hazardMat(), Math.min(0.5, hw * 1.2), 0.07, x0 - 0.003, 0.08, 0, -Math.PI / 2);
  if (noTiller) { kit.rb(k.plastic, 0.3, 0.22, 0.4, x0 + rr * 0.6, h + 0.13, 0, 0.05, 0.02); return { hx: x0 + 0.37, hy, px }; }
  kit.rb(k.chassis, 0.18, 0.08, 0.22, px, py, 0, 0.03, 0.015);
  kit.rod(k.plastic, [px, py, 0], [hx + 0.06, hy - 0.04, 0], 0.035);
  kit.rod(k.chassis, [px - 0.02, py + 0.03, 0.05], [px - 0.2, py + 0.22, 0.05], 0.018);
  kit.rb(k.plastic, 0.22, 0.09, 0.22, hx + 0.04, hy, 0, 0.04, 0.02, 0, 0, -0.55);
  for (const s of [-1, 1]) kit.tube(k.plastic, [[hx + 0.06, hy, s * 0.09], [hx - 0.07, hy + 0.04, s * 0.21], [hx - 0.17, hy + 0.05, s * 0.13]], 0.022, 0.06);
  kit.rod(k.plastic, [hx - 0.17, hy + 0.05, -0.14], [hx - 0.17, hy + 0.05, 0.14], 0.024);
  kit.cyl(k.red, 0.016, 0.02, hx - 0.02, hy + 0.07, 0.0);
  for (const s of [-1, 1]) kit.cylX(k.plastic2, 0.02, 0.04, hx - 0.04, hy + 0.06, s * 0.13);
  if (o.platform) {                                                       // Standplattform mit Seitenschutz
    kit.rb(k.chassis, 0.5, 0.06, 2 * hw - 0.06, x0 - 0.25, 0.14, 0, 0.03, 0.015);
    kit.rb(k.plastic2, 0.46, 0.01, 2 * hw - 0.12, x0 - 0.25, 0.175, 0, 0.01, 0.003);
    for (const s of [-1, 1]) kit.tube(k.yellow, [[x0 + 0.02, h - 0.1, s * (hw - 0.04)], [x0 - 0.45, h - 0.1, s * (hw - 0.04)], [x0 - 0.45, 0.5, s * (hw - 0.04)]], 0.022, 0.06);
  }
  return { hx, hy, px };
}
function lowForks(kit, k, body, len, fw, fe, x0 = 0, fy = 0) {
  kit.rb(body, 0.07, 0.72, fw + fe + 0.08, x0 - 0.01, fy + 0.42, 0, 0.03, 0.02);
  kit.rb(k.chassis, 0.02, 0.06, fw + fe, x0 + 0.03, fy + 0.74, 0, 0.01, 0.005);
  for (const s of [-1, 1]) kit.rb(k.chassis, 0.025, 0.5, 0.06, x0 + 0.03, fy + 0.45, s * (fw / 2 + fe / 2 - 0.02), 0.01, 0.005);
  for (const s of [-1, 1]) {
    kit.add(profileGeo([[0, 0.02], [len - 0.1, 0.02], [len - 0.02, 0.03], [len, 0.045], [len - 0.03, 0.08], [0, 0.08]], fe, 0.012), body, x0, fy, s * fw / 2);
    kit.cylZ(k.tireSE, 0.035, fe * 0.42, x0 + len - 0.13, fy + 0.035, s * fw / 2 - fe * 0.24); kit.cylZ(k.tireSE, 0.035, fe * 0.42, x0 + len - 0.13, fy + 0.035, s * fw / 2 + fe * 0.24);
    kit.cylZ(k.tireSE, 0.025, fe * 0.7, x0 + len - 0.03, fy + 0.04, s * fw / 2);
  }
}

function stacker(c, D) {
  const { kit, k, body, p } = c, hw = D.b1 / 2;
  const MP = mastPlan(p, { ...D, minH1: 1.6 }), cx = 0.05 * MP.n;
  const xF = D.l2, mastX = xF - cx - 0.195, x1 = mastX - 0.08;
  const fw = (D.b5 || 0.56) - (D.fe || 0.18), armY = D.h8 || 0.08, dR = D.dD / 2, lR = D.lD / 2, xd = Math.max(0.12, x1 - 0.32);
  const U = pedestrianUnit(c, Math.min(0, x1 - 0.6), x1, hw, 0.95, D, { platform: D.platform });
  // Radarme unter den Gabeln (Initialhub) oder außen (Spreizbeine)
  const legEnd = xd + D.y + lR + 0.05, legZ = D.armsUnder ? fw / 2 : hw - 0.06, legW = D.armsUnder ? (D.fe || 0.18) * 0.8 : 0.12;
  for (const s of [-1, 1]) {
    kit.add(profileGeo([[x1 - 0.1, 0.012], [legEnd - 0.05, 0.012], [legEnd, 0.04], [legEnd - 0.04, armY], [x1 - 0.1, armY]], legW, 0.012), c.acc, 0, 0, s * legZ);
    wheel(kit, k, xd + D.y, lR, s * legZ, lR, legW * 0.85, { rIn: lR * 0.6, nuts: 0, side: s, tire: k.tireSE, rim: k.rimDark });
  }
  wheel(kit, k, xd, dR, 0.0, dR, D.dW, { rIn: dR * 0.6, nuts: 0, side: 1 });
  if (c.driver) person(kit, U.hx - 0.55, 0, 0, 0, 'walk', [0.38, U.hy - 0.0 + 0.05, 0.12]);
  return { mastX, mastW: Math.min(0.66, D.b1 - 0.12), plan: MP, carrW: Math.max((D.b5 || 0.56) + 0.06, Math.min(0.66, D.b1 - 0.12) + 0.1), xr: U.hx - 0.2, xTip: xF + (D.forkL || 1.15), b1: D.b1, top: 1.25, ax: x1 - 0.3, backrest: 0.9, fw, fs: D.fs, fe: D.fe, forkY: armY + 0.01, loadDY: armY + 0.01 - 0.03 };
}

function pallettruck(c, D) {
  const { kit, k, body } = c, hw = D.b1 / 2;
  const xF = D.l2, mastX = xF - 0.03, x1 = mastX - 0.07, plat = !!D.platform;
  const x0 = plat ? Math.min(x1 - 0.45, 0.45) : Math.min(0, x1 - 0.48);
  const U = pedestrianUnit(c, x0, x1, hw, 0.82, D, { platform: plat });
  const dR = D.dD / 2;
  wheel(kit, k, x1 - 0.25, dR, 0, dR, D.dW, { rIn: dR * 0.6, nuts: 0, side: 1 });
  for (const s of [-1, 1]) wheel(kit, k, x1 - 0.12, 0.05, s * (hw - 0.1), 0.05, 0.04, { rIn: 0.03, nuts: 0, side: s });
  if (c.driver) { if (plat) person(kit, x0 - 0.22, 0.18, 0, 0, 'stand', [0.12, 1.0, 0.12]); else person(kit, U.hx - 0.55, 0, 0, 0, 'walk', [0.38, U.hy + 0.05, 0.12]); }
  return { mastX, mastW: 0.6, plan: null, forkLen: D.forkL || 1.15, xr: plat ? x0 - 0.5 : U.hx - 0.2, xTip: mastX + (D.forkL || 1.15), b1: D.b1, top: 1.25, ax: x1 - 0.3, fw: (D.b5 || 0.535) - (D.fe || 0.172), fe: D.fe || 0.172 };
}

function picker_h(c, D) {
  const { kit, k, body, acc } = c, hw = D.b1 / 2;
  const xF = D.l2, mastX = xF - 0.03, x1 = mastX - 0.07, xp = 0.6;
  kit.add(planGeo(planRect(xp, x1, hw, 0.0, 0.08), 0.85, 0.04), body, 0, 0.13, 0);
  kit.add(planGeo(planRect(xp, x1, hw, 0.0, 0.08), 0.1, 0.02), acc, 0, 0.04, 0);
  kit.rb(k.plastic, x1 - xp - 0.04, 0.03, 2 * hw - 0.06, (xp + x1) / 2, 0.995, 0, 0.06, 0.01);
  kit.rb(k.chassis, xp, 0.07, 2 * hw, xp / 2, 0.11, 0, 0.03, 0.015);
  kit.rb(k.plastic2, xp - 0.05, 0.012, 2 * hw - 0.06, xp / 2, 0.15, 0, 0.02, 0.004);
  kit.rb(body, 0.09, 1.2, 2 * hw, 0.0, 0.72, 0, 0.04, 0.03);
  kit.rb(k.seat, 0.05, 0.4, 0.4, 0.06, 1.05, 0, 0.03, 0.02);
  for (const s of [-1, 1]) kit.tube(k.yellow, [[0.03, 1.05, s * (hw - 0.02)], [xp - 0.15, 1.05, s * (hw)], [xp, 0.95, s * (hw)]], 0.022, 0.08);
  kit.rb(k.plastic, 0.28, 0.12, 0.6, xp + 0.1, 1.1, 0, 0.04, 0.02, 0, 0, 0.3);
  kit.add(TORG(0.12, 0.015), k.plastic, xp + 0.1, 1.2, -0.12, Math.PI / 2, 0, 0);
  kit.rb(k.screen, 0.12, 0.008, 0.18, xp + 0.1, 1.17, 0.15, 0.01, 0.003, 0, 0, 0.3);
  wheel(kit, k, xp + 0.25, D.dD / 2, 0, D.dD / 2, 0.1, { rIn: 0.08, nuts: 0, side: 1 });
  for (const s of [-1, 1]) wheel(kit, k, 0.12, 0.06, s * (hw - 0.1), 0.06, 0.05, { rIn: 0.03, nuts: 0, side: s });
  beacon(kit, k, 0.0, 1.32, 0, k.lightB);
  if (c.driver) person(kit, xp * 0.5, 0.155, 0, 0, 'stand', [xp * 0.5 + 0.15, 1.12, 0.14]);
  const fl = c.p.forkLen || D.forkL || (c.p.liftHeight >= 0 ? 2.4 : 2.4);
  return { mastX, mastW: 0.6, plan: null, forkLen: fl, xr: -0.05, xTip: mastX + fl, b1: D.b1, top: 1.35, ax: 0.3, fw: (D.b5 || 0.56) - (D.fe || 0.18), fe: D.fe || 0.18 };
}

function picker_v(c, D) {
  const { kit, k, body, acc, p } = c, hw = D.b1 / 2;
  const MP = mastPlan(p, D), mastX = D.l2 - 1.0, rb = mastX - 0.1, cabTop = D.h6 - 0.03;
  kit.add(planGeo([[rb, -hw], [rb, hw], [0.12, hw], [0, hw - 0.12], [0, -hw + 0.12], [0.12, -hw]], 1.3, 0.05), body, 0, 0.1, 0);
  kit.add(planGeo([[rb, -hw], [rb, hw], [0.12, hw], [0, hw - 0.12], [0, -hw + 0.12], [0.12, -hw]], 0.22, 0.02), acc, 0, 0.08, 0);
  kit.rb(k.plastic, rb - 0.12, 0.03, 2 * hw - 0.08, rb / 2 + 0.03, 1.415, 0, 0.04, 0.01);
  const fx1 = mastX + 0.95;
  kit.rb(body, fx1 - rb, 0.32, 2 * hw, (rb + fx1) / 2, 0.26, 0, 0.05, 0.03);
  for (const s of [-1, 1]) {
    kit.add(profileGeo([[fx1 - 0.2, 0.04], [mastX + 2.0, 0.04], [mastX + 2.07, 0.08], [mastX + 2.03, 0.14], [fx1 - 0.2, 0.16]], 0.1, 0.015), acc, 0, 0, s * (hw - 0.06));
    wheel(kit, k, mastX + 1.95, 0.065, s * (hw - 0.06), 0.065, 0.07, { rIn: 0.04, nuts: 0, side: s, rim: k.rimDark });
    for (const x of [fx1 - 0.05, 0.08]) { kit.rb(k.steel, 0.14, 0.07, 0.09, x, 0.15, s * (hw + 0.02), 0.02, 0.01); kit.cyl(k.tireW, 0.05, 0.06, x, 0.15, s * (hw + 0.07)); }
    lamp(kit, k, -0.01, 1.2, s * (hw - 0.1), '-x', k.lightR, 0.09, 0.06);
  }
  wheel(kit, k, 0.4, 0.2, 0, 0.2, 0.16, { rIn: 0.12, nuts: 0, side: 1 });
  plane(c.g, hazardMat(), 2 * hw - 0.2, 0.13, -0.012, 0.4, 0, -Math.PI / 2);
  return { mastX, mastW: Math.min(0.95, D.b1 - 0.05), heavy: true, plan: MP, cabTop, hw, xr: -0.02, xTip: mastX + 1.0 + 1.15, b1: D.b1, top: cabTop + 0.1, ax: 0.4 };
}

function multiway(c) {
  const { kit, k, body, p } = c, hw = 0.75;
  const top = [[1.25, 0.18], [1.27, 0.7], [-0.5, 0.7], [-0.5, 1.15], [-1.45, 1.15], [-1.47, 0.18]];
  kit.add(profileGeo([...top, ...archLine(-1.47, 1.25, 0.18, [[-0.95, 0.25, 0.3], [0.85, 0.25, 0.3]])], 2 * hw, 0.04), body);
  kit.rb(k.chassis, 2.6, 0.36, 0.9, -0.1, 0.38, 0, 0.04, 0.02);
  kit.rb(k.plastic2, 1.62, 0.025, 1.4, 0.43, 0.715, 0, 0.02, 0.008);
  for (let i = 0; i < 9; i++) kit.box(k.chassis, 1.6, 0.006, 0.02, 0.43, 0.73, -0.64 + i * 0.16);
  const x0 = -1.45, x1 = -0.52, y0 = 1.15, y1 = 2.72;
  for (const x of [x0 + 0.04, x1 - 0.04]) for (const s of [-1, 1]) kit.rb(k.steel, 0.06, y1 - y0, 0.06, x, (y0 + y1) / 2, s * (hw - 0.04), 0.015, 0.008);
  kit.rb(body, x1 - x0 + 0.06, 0.08, 2 * hw + 0.02, (x0 + x1) / 2, y1 + 0.03, 0, 0.04, 0.02);
  kit.rb(k.glass, 0.015, y1 - y0 - 0.1, 2 * hw - 0.12, x1 - 0.02, (y0 + y1) / 2, 0, 0.02, 0.004);
  kit.rb(k.glass, x1 - x0 - 0.1, y1 - y0 - 0.1, 0.015, (x0 + x1) / 2, (y0 + y1) / 2, hw - 0.02, 0.02, 0.004);
  kit.rb(k.glass, x1 - x0 - 0.1, y1 - y0 - 0.1, 0.015, (x0 + x1) / 2, (y0 + y1) / 2, -hw + 0.02, 0.02, 0.004);
  seat(kit, k, -1.05, 1.15, 0.1);
  if (c.driver) person(kit, -1.09, 1.34, 0.1, 0, 'sit', [0.33, 0.25, 0.15], [0.45, -0.15]);
  kit.rod(k.plastic, [-0.6, 1.2, 0.1], [-0.72, 1.55, 0.1], 0.03); kit.add(TORG(0.15, 0.016), k.plastic, -0.74, 1.6, 0.1, 0, Math.PI / 2, -0.5);
  for (const s of [-1, 1]) { lamp(kit, k, x1, y1 - 0.08, s * (hw - 0.12), 'x', k.lightW, 0.1, 0.06); lamp(kit, k, -1.48, 0.9, s * 0.6, '-x', k.lightR, 0.1, 0.07); }
  beacon(kit, k, -1.2, y1 + 0.07, 0);
  for (const s of [-1, 1]) for (const x of [-0.95, 0.85]) wheel(kit, k, x, 0.25, s * (hw - 0.13), 0.25, 0.2, { rIn: 0.14, rim: c.rim });
  const MP = mastPlan(p, {});
  return { mastX: 0.5, mastW: 0.9, plan: MP, forkLen: 1.2, xr: -1.5, xTip: 1.3, b1: 1.55, top: 2.8, ax: -1.0 };
}

function tugger(c, D) {
  const { kit, k, body, acc, p } = c, hw = D.b1 / 2, L = D.L, sc = L / 1.45;
  const X = v => v * sc;
  const top = [[X(0.74), 0.16], [X(0.79), 0.6], [X(0.66), 0.88], [X(0.3), 0.93], [X(0.25), 0.6], [X(-0.12), 0.6], [X(-0.15), 0.95], [X(-0.66), 0.97], [X(-0.72), 0.8], [X(-0.73), 0.16]];
  const wR = 0.2;
  kit.add(profileGeo([...top, ...archLine(X(-0.73), X(0.74), 0.16, [[-D.y / 2, wR, wR + 0.04], [D.y / 2, wR, wR + 0.04]])], 2 * hw, 0.04), body);
  kit.rb(k.chassis, X(1.35), 0.3, 2 * hw - 0.4, 0, 0.3, 0, 0.03, 0.015);
  kit.rb(acc, 0.1, 0.2, 2 * hw + 0.04, X(0.8), 0.3, 0, 0.04, 0.02);
  kit.rb(k.plastic, X(0.38), 0.02, 2 * hw - 0.1, X(0.05), 0.61, 0, 0.02, 0.008);
  seat(kit, k, X(-0.38), 0.96, 0, 0, { w: 0.44 });
  if (c.driver) person(kit, X(-0.42), 1.15, 0, 0, 'sit', [X(0.55), 0.06, 0.14], [X(0.6), -0.5]);
  kit.rod(k.plastic, [X(0.35), 0.92, 0], [X(0.18), 1.2, 0], 0.03);
  const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), new V3(-0.17, 0.28, 0).normalize());
  kit.addM(TORG(0.15, 0.016), k.plastic, new THREE.Matrix4().compose(new V3(X(0.17), 1.22, 0), q, new V3(1, 1, 1)));
  if (D.guard !== false) overheadGuard(kit, k, X(-0.68), X(0.38), 0.97, 0.9, 2.0, hw - 0.04, { xfTop: X(0.25), slats: 6, grab: false });
  for (const s of [-1, 1]) { lamp(kit, k, X(0.8), 0.62, s * (hw - 0.14), 'x', k.lightW, 0.1, 0.06); lamp(kit, k, X(-0.74), 0.7, s * (hw - 0.12), '-x', k.lightR, 0.08, 0.05); }
  beacon(kit, k, X(-0.55), D.guard !== false ? 2.01 : 0.98, D.guard !== false ? 0 : hw - 0.12);
  kit.rb(k.steel2, 0.25, 0.06, 0.12, X(-0.84), 0.36, 0, 0.02, 0.01);
  for (const s of [-1, 1]) for (const x of [-D.y / 2, D.y / 2]) wheel(kit, k, x, wR, s * (hw - 0.09), wR, 0.15, { rIn: 0.11, rim: c.rim });
  const n = Math.max(1, Math.min(6, p.trailers || 3)), bins = [0x2d6fb7, 0xd23c33, 0xf0b400, 0x3a8f4b], x00 = X(-0.73) - 1.02;
  for (let i = 0; i < n; i++) {
    const x = x00 - i * 2.05, bm = paint(bins[i % 4]);
    kit.tube(k.steel, [[x + 0.9, 0.32, -0.5], [x - 0.9, 0.32, -0.5], [x - 0.9, 0.32, 0.5], [x + 0.9, 0.32, 0.5]], 0.03, 0.06);
    for (const xx of [x - 0.88, x + 0.88]) kit.tube(body, [[xx, 0.32, -0.5], [xx, 1.15, -0.5], [xx, 1.15, 0.5], [xx, 0.32, 0.5]], 0.028, 0.08);
    kit.rod(k.steel, [x + 0.9, 0.32, 0], [x + 1.12, 0.36, 0], 0.03); kit.rb(k.steel2, 0.12, 0.05, 0.1, x + 1.12, 0.36, 0, 0.02, 0.01);
    for (const s of [-1, 1]) for (const dx of [-0.6, 0.6]) wheel(kit, k, x + dx, 0.13, s * 0.42, 0.13, 0.08, { rIn: 0.07, nuts: 0, side: s });
    for (const cxx of [x - 0.42, x + 0.42]) {
      kit.rb(k.steel2, 0.78, 0.04, 0.88, cxx, 0.42, 0, 0.02, 0.01);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.cyl(k.steel, 0.012, 0.6, cxx + sx * 0.37, 0.72, sz * 0.42);
      kit.rb(k.steel2, 0.78, 0.025, 0.88, cxx, 0.75, 0, 0.01, 0.005);
      for (const [yy, sz] of [[0.44, -0.22], [0.44, 0.22], [0.765, 0.22]]) { kit.rb(bm, 0.58, 0.28, 0.39, cxx, yy + 0.14, sz, 0.02, 0.012); kit.rb(k.cargoTop, 0.52, 0.006, 0.33, cxx, yy + 0.281, sz, 0.01, 0.002); }
    }
  }
  return { mastX: 0, mastW: 0.5, plan: null, forkLen: 0, xr: x00 - (n - 1) * 2.05 - 0.92, xTip: X(0.86), b1: Math.max(1.05, D.b1), top: 2.0, ax: X(-0.5) };
}

function amr(c) {
  const { kit, k, body } = c;
  kit.add(rboxPlan(1.25, 0.24, 0.9, 0.14, 0.04), body, 0, 0.18, 0);
  kit.add(rboxPlan(1.27, 0.05, 0.92, 0.15, 0.015), k.chassis, 0, 0.055, 0);
  kit.add(rboxPlan(1.262, 0.018, 0.912, 0.145, 0.006), mat('amr_led', { color: 0x7fe3ff, emissive: 0x29b6e8, emissiveIntensity: 1.1 }), 0, 0.2, 0);
  for (const [x, z] of [[0.56, 0.38], [-0.56, -0.38]]) { kit.cyl(k.plastic, 0.055, 0.08, x, 0.19, z); kit.cyl(k.screen, 0.045, 0.03, x, 0.2, z); }
  kit.rb(k.screen, 0.008, 0.06, 0.2, 0.627, 0.15, 0, 0.01, 0.003);
  for (const s of [-1, 1]) wheel(kit, k, 0, 0.08, s * 0.36, 0.08, 0.06, { rIn: 0.045, nuts: 0, side: s });
  return { mastX: 0, mastW: 0.5, plan: null, forkLen: 0, xr: -0.635, xTip: 0.635, b1: 0.92, top: 0.3, ax: 0.3 };
}

const BUILDERS = { counterbalance, reach, vna, stacker, pallettruck, picker_h, picker_v, multiway, tugger, amr };

export function buildVehicleHQ(kind, p) {
  const g = new THREE.Group(), k = K(), kit = new Kit(), body = paint(p.color);
  const style = p.style || '';
  const c = { g, k, kit, body, p, kind, style, twoTone: !!style, acc: style ? paint(ACCENT) : body, rim: style === 'linde' ? k.rimDark : k.rim, driver: p.driver !== false && !p.autonomous };
  const D = dimsFor(kind, p);
  const d = BUILDERS[kind](c, D);
  if (p.autonomous) {
    const top = d.top, ax = d.ax;
    kit.cyl(k.plastic, 0.07, 0.05, ax, top + 0.04, 0); kit.cyl(k.screen, 0.06, 0.06, ax, top + 0.095, 0); kit.cyl(k.plastic, 0.065, 0.02, ax, top + 0.135, 0);
    if (kind !== 'amr') beacon(kit, k, ax - 0.2, top + 0.02, 0, k.lightB);
    const yS = kind === 'amr' ? 0.12 : 0.2, xs = d.xr + (kind === 'tugger' ? 0.1 : 0.06);
    if (kind !== 'tugger' && kind !== 'amr') { kit.rb(k.yellow, 0.1, 0.12, 0.18, xs, yS, 0, 0.02, 0.01); kit.rb(k.plastic, 0.012, 0.05, 0.14, xs - 0.055, yS, 0, 0.01, 0.004); }
    if (['pallettruck', 'stacker'].includes(kind)) kit.rb(k.yellow, 0.1, 0.12, 0.18, d.mastX - 0.1, 0.2, (d.b1 / 2 - 0.1), 0.02, 0.01);
  }
  if (p.drive === 'Brennstoffzelle (H₂)') kit.rb(mat('h2', { color: 0x3aa0ff, roughness: 0.4 }), 0.3, 0.12, 0.5, d.ax, 1.0, 0, 0.03, 0.01);
  kit.build(g);
  const fw = d.fw ?? 0.6, forkLen = d.forkLen ?? D.forkL ?? 1.15;
  const stdCarr = ['counterbalance', 'reach', 'stacker'].includes(kind);
  const M = buildMast(c, { plan: d.plan, mastW: d.mastW, heavy: d.heavy, std: stdCarr, forkLen, fw, backrest: d.backrest, carrW: d.carrW, fs: d.fs, fe: d.fe, forkY: d.forkY, loadDY: d.loadDY });
  const { mast, carriage, v } = M;
  let turret = null;
  const ck = new Kit();
  if (kind === 'amr') { ck.add(rboxPlan(1.08, 0.04, 0.78, 0.1, 0.012), k.chassis, 0, 0.32, 0); ck.add(rboxPlan(1.0, 0.012, 0.7, 0.08, 0.004), k.plastic2, 0, 0.345, 0); ck.build(carriage); }
  else if (kind === 'pallettruck' || kind === 'picker_h') { lowForks(ck, k, body, forkLen, fw, d.fe || 0.17, 0); ck.build(carriage); }
  else if (kind === 'picker_v') {
    vnaCab(ck, k, body, 0.1, 0.95, 0.5, d.hw - 0.02, d.cabTop, c.driver);
    ck.rb(k.steel, 0.08, 0.62, 0.78, 0.98, 0.34, 0, 0.02, 0.01);
    for (const s of [-1, 1]) ck.add(forkGeo(forkLen, 0.5), k.fork, 1.0, 0.03, s * 0.3);
    ck.build(carriage);
  } else if (kind === 'multiway') {
    turret = new THREE.Group(); turret.position.set(0.15, 0.2, 0);
    const inner = new THREE.Group(); inner.rotation.y = -TURRET_REST; turret.add(inner);
    const tk = new Kit();
    tk.rb(k.steel, 0.95, 0.55, 0.08, 0, 0.3, 0.05, 0.03, 0.015);
    for (const s of [-1, 1]) tk.add(forkGeo(forkLen, 0.5), k.fork, s * 0.3, 0.03, 0.09, 0, -Math.PI / 2, 0);
    tk.build(inner); carriage.add(turret);
    ck.rb(k.steel, 0.12, 0.6, d.mastW + 0.2, 0.12 + M.cx, 0.45, 0, 0.02, 0.01); ck.build(carriage);
  } else if (kind === 'vna') {
    const kab = new Kit();
    vnaCab(kab, k, body, 0.12, 0.12 + d.cabL, 0.5, d.hw - 0.01, d.cabTop, c.driver);
    if (p.manUp === false) kab.build(g); else kab.build(carriage);
    const tk0 = new Kit(), trx = 0.12 + d.cabL + 0.1;
    tk0.rb(k.steel, 0.16, 0.42, 2 * d.hw + 0.25, trx, 0.36, 0, 0.03, 0.015);
    tk0.rb(k.chassis, 0.04, 0.05, 2 * d.hw + 0.25, trx + 0.1, 0.5, 0, 0.01, 0.005); tk0.rb(k.chassis, 0.04, 0.05, 2 * d.hw + 0.25, trx + 0.1, 0.22, 0, 0.01, 0.005);
    tk0.build(carriage);
    turret = new THREE.Group(); turret.position.set(d.tx, 0.15, 0);
    const tk = new Kit();
    tk.rb(k.steel2, 0.36, 0.62, 0.34, 0, 0.32, 0, 0.05, 0.02);
    tk.cyl(k.steel, 0.2, 0.08, 0, 0.66, 0); tk.cyl(k.chrome, 0.06, 0.06, 0, 0.72, 0);
    tk.rb(k.steel, 0.84, 0.52, 0.08, 0, 0.33, 0.2, 0.03, 0.015);
    for (let i = 0; i < 5; i++) tk.box(k.steel, 0.02, 0.6, 0.02, -0.36 + i * 0.18, 0.88, 0.21);
    tk.box(k.steel, 0.8, 0.03, 0.03, 0, 1.18, 0.21);
    for (const s of [-1, 1]) tk.add(forkGeo(1.15, 0.5), k.fork, s * 0.3, 0.075, 0.24, 0, -Math.PI / 2, 0);
    tk.build(turret); carriage.add(turret);
  }
  M.last.add(carriage);
  mast.position.set(d.mastX, 0, 0); g.add(mast);
  v.turret = turret;
  g.userData.vehicle = v;
  setLift(g, 0); setTurret(g, TURRET_REST);
  // Ursprung in die Mitte der Grundfläche legen (Auswahlrahmen, Kollisionsprüfung, Drehen)
  const xmin = d.xr, xmax = d.xTip;
  const shift = -(xmin + xmax) / 2;
  g.children.forEach(ch => { ch.position.x += shift; });
  const len = xmax - xmin;
  return { group: g, info: { kind: 'vehicle', footprint: { w: len, d: d.b1 }, ast: p.ast, liftHeight: p.liftHeight, sideForks: kind === 'vna' || kind === 'multiway', lifts: !['tugger'].includes(kind), dims: D } };
}

// ---------------------------------------------------------------- Teleskopstapler
function buildTelehandlerHQ(p) {
  const g = new THREE.Group(), k = K(), kit = new Kit(), body = paint(p.color);
  kit.rb(body, 3.9, 0.5, 1.0, -0.2, 0.92, 0, 0.08, 0.04);
  kit.rb(k.chassis, 3.6, 0.3, 0.8, -0.2, 0.6, 0, 0.05, 0.02);
  for (const x of [1.15, -1.55]) { kit.cylZ(k.chassis, 0.11, 1.4, x, 0.62, 0); kit.rb(k.chassis, 0.4, 0.3, 0.5, x, 0.62, 0, 0.06, 0.03); }
  for (const x of [1.15, -1.55]) for (const s of [-1, 1]) {
    wheel(kit, k, x, 0.62, s * 0.86, 0.62, 0.44, { rIn: 0.3, tread: 'lug', rim: k.yellow, style: 'deep', nuts: 8 });
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2; kit.add(BOXG, k.rubber, x + Math.cos(a) * 0.61, 0.62 + Math.sin(a) * 0.61, s * 0.86 + (i % 2 ? 0.1 : -0.1), 0.0, 0, a, 0.05, 0.06, 0.2); }
    kit.add(fenderGeo(0.68, 0.74, 0.15, Math.PI - 0.15, 0.5), body, x, 0.62, s * 0.86);
  }
  const cx0 = -1.15, cx1 = -0.05, cy0 = 1.17, cy1 = 2.5, cz0 = 0.02, cz1 = 0.98, zm = (cz0 + cz1) / 2;
  kit.rb(body, cx1 - cx0, 0.12, cz1 - cz0, (cx0 + cx1) / 2, cy0 + 0.06, zm, 0.04, 0.02);
  for (const x of [cx0 + 0.04, cx1 - 0.04]) for (const z of [cz0 + 0.04, cz1 - 0.04]) kit.rb(k.chassis, 0.06, cy1 - cy0, 0.06, x, (cy0 + cy1) / 2, z, 0.02, 0.01);
  kit.rb(body, cx1 - cx0 + 0.08, 0.1, cz1 - cz0 + 0.06, (cx0 + cx1) / 2, cy1 + 0.04, zm, 0.05, 0.03);
  kit.rb(k.glass, 0.015, cy1 - cy0 - 0.15, cz1 - cz0 - 0.1, cx1 - 0.03, (cy0 + cy1) / 2 + 0.04, zm, 0.02, 0.004);
  kit.rb(k.glass, cx1 - cx0 - 0.1, cy1 - cy0 - 0.15, 0.015, (cx0 + cx1) / 2, (cy0 + cy1) / 2 + 0.04, cz1 - 0.02, 0.02, 0.004);
  kit.rb(k.glass, cx1 - cx0 - 0.1, cy1 - cy0 - 0.15, 0.015, (cx0 + cx1) / 2, (cy0 + cy1) / 2 + 0.04, cz0 + 0.02, 0.02, 0.004);
  seat(kit, k, -0.75, 1.23, zm);
  if (p.driver !== false && !p.autonomous) person(kit, -0.79, 1.42, zm, 0, 'sit', [0.4, 0.22, 0.15], [0.5, -0.15]);
  kit.rod(k.plastic, [-0.15, 1.3, zm], [-0.32, 1.65, zm], 0.03);
  kit.add(TORG(0.16, 0.016), k.plastic, -0.33, 1.68, zm, 0, Math.PI / 2, -0.5);
  kit.rb(body, 1.7, 0.72, 0.72, -1.15, 1.48, -0.5, 0.12, 0.05);
  for (let i = 0; i < 7; i++) kit.box(k.chassis, 0.02, 0.4, 0.5, -1.95 + i * 0.06 - 0.02, 1.5, -0.5);
  if (p.drive === 'Diesel') kit.tube(k.chrome, [[-0.75, 1.84, -0.7], [-0.75, 2.35, -0.7], [-0.68, 2.42, -0.7]], 0.04, 0.06);
  for (const s of [-1, 1]) { lamp(kit, k, -0.02, 2.45, 0.5 + s * 0.35, 'x', k.lightW, 0.1, 0.06); lamp(kit, k, -2.16, 1.0, s * 0.42, '-x', k.lightR, 0.1, 0.07); }
  beacon(kit, k, -0.6, 2.55, 0.5);
  kit.rb(k.steel, 0.5, 0.5, 0.5, -1.6, 1.45, -0.3, 0.05, 0.02);
  kit.build(g);
  const shift = -0.85;
  const boom = new THREE.Group(); boom.position.set(-1.6 + shift, 1.6, -0.3); g.add(boom);
  const bk = new Kit();
  bk.rb(body, 4.2, 0.42, 0.42, 2.1, 0, 0, 0.04, 0.02);
  bk.cylZ(k.steel2, 0.08, 0.5, 0, 0, 0);
  bk.rod(k.steel2, [1.2, -0.21, 0], [1.6, -0.45, 0], 0.07);
  bk.build(boom);
  const inner = new THREE.Group(); boom.add(inner);
  const ik = new Kit(); ik.rb(k.grey, 3.2, 0.32, 0.32, 1.6, 0, 0, 0.03, 0.015); ik.rb(k.steel, 0.3, 0.38, 0.36, 3.15, 0, 0, 0.03, 0.015); ik.build(inner);
  const carriage = new THREE.Group(); g.add(carriage);
  const ck = new Kit();
  ck.rb(k.steel, 0.1, 0.62, 1.25, 0.05, 0.33, 0, 0.02, 0.01);
  ck.tube(k.steel, [[0.07, 0.62, -0.6], [0.07, 1.4, -0.6], [0.07, 1.4, 0.6], [0.07, 0.62, 0.6]], 0.022, 0.08);
  for (let i = 1; i < 7; i++) ck.box(k.steel, 0.02, 0.78, 0.02, 0.07, 1.0, -0.6 + i * 0.17);
  for (const s of [-1, 1]) ck.add(forkGeo(1.2, 0.55, 0.05, 0.125), k.fork, 0.1, 0.0, s * 0.32);
  ck.build(carriage);
  g.children.forEach(ch => { if (ch !== boom && ch !== carriage) ch.position.x += shift; });
  const v = { kind: 'telehandler', stages: [], freeLift: 99, carriage, turret: null, lift: 0 };
  v.onLift = h => {
    const tx = 2.6 + Math.min(1.5, h * 0.12), ty = Math.max(0.05, h) - 1.6 + 0.3, len = Math.hypot(tx + 1.6, ty);
    boom.rotation.z = Math.atan2(ty, tx + 1.6); inner.position.x = Math.max(0, len - 4.3);
    carriage.position.set(tx + shift, Math.max(0.05, h), 0);
  };
  g.userData.vehicle = v; v.onLift(0);
  return { group: g, info: { kind: 'vehicle', footprint: { w: 6.2, d: 2.4 }, ast: p.ast, liftHeight: p.liftHeight, lifts: true } };
}

// ---------------------------------------------------------------- LKW: Fahrerhaus, Auflieger-Varianten, Wechselbrücke
function boxMat(kind, col) {
  return once('v_box' + kind + col, () => new THREE.MeshStandardMaterial({ roughness: kind === 'plane' ? 0.75 : 0.45, metalness: kind === 'plane' ? 0 : 0.1, side: THREE.DoubleSide, map: canvasTex(2048, 512, (x, w, h) => {
    if (kind === 'plane') {
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f4f5f6'); gr.addColorStop(1, '#e3e5e7'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += 22) { x.fillStyle = `rgba(0,0,0,${0.025 + (i / 22 % 2) * 0.02})`; x.fillRect(i, 0, 11, h); }
      x.fillStyle = '#2b2f35'; for (let i = 30; i < w; i += 75) x.fillRect(i, h - 78, 8, 70);
    } else {
      x.fillStyle = kind === 'cool' ? '#f6f7f8' : '#eef0f2'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < w; i += kind === 'cool' ? 120 : 64) { x.fillStyle = 'rgba(0,0,0,0.07)'; x.fillRect(i, 0, 3, h); x.fillStyle = 'rgba(255,255,255,0.6)'; x.fillRect(i + 3, 0, 2, h); }
      x.fillStyle = 'rgba(0,0,0,0.05)'; x.fillRect(0, h - 40, w, 4);
    }
    x.fillStyle = '#' + new THREE.Color(col).getHexString(); x.fillRect(0, h * 0.42, w, 26);
    for (let i = 0; i < w; i += 40) { x.fillStyle = (i / 40) % 2 ? '#f1c400' : '#d42020'; x.fillRect(i, h - 8, 40, 8); }
  }) }));
}
// Fahrerhaus (Frontlenker) mit Fahrgestell-Front; cb = Rückwand-x, Vorderachse bei fa
function truckCab(kit, k, cab, cb, fa, cy0 = 1.05) {
  const cf = cb + 2.3, fR = 0.535;
  const prof = [[cb, cy0], [cf - 0.06, cy0], [cf, 1.25], [cf - 0.02, 2.05], [cf - 0.07, 2.18], [cf - 0.22, 3.18], [cf - 0.34, 3.7], [cf - 0.5, 3.86], [cb + 0.15, 3.9], [cb, 3.75]];
  kit.add(profileGeo(prof, 2.48, 0.07), cab);
  kit.rb(k.chassis, 0.04, 2.6, 2.3, cb - 0.01, 2.4, 0, 0.05, 0.01);
  const wsA = new V3(cf - 0.065, 2.2, 0), wsB = new V3(cf - 0.215, 3.15, 0), wsLen = wsA.distanceTo(wsB), wsAng = Math.atan2(wsB.y - wsA.y, wsB.x - wsA.x);
  kit.add(rbox(wsLen, 0.012, 2.25, 0.004, 0.003), k.glassDark, (wsA.x + wsB.x) / 2 + 0.012, (wsA.y + wsB.y) / 2, 0, 0, 0, wsAng);
  kit.rod(k.chassis, [cf - 0.06, 2.24, -0.55], [cf - 0.12, 2.75, -0.35], 0.012); kit.rod(k.chassis, [cf - 0.06, 2.24, 0.25], [cf - 0.12, 2.75, 0.45], 0.012); // Scheibenwischer
  for (const s of [-1, 1]) {
    kit.add(profileGeo([[cf - 0.95, 2.2], [cf - 0.1, 2.2], [cf - 0.24, 3.12], [cf - 0.95, 3.12]], 0.012, 0.003), k.glassDark, 0, 0, s * 1.245);
    kit.rb(k.chassis, 0.012, 1.85, 0.012, cf - 1.0, 2.05, s * 1.245, 0.004, 0.002);
    kit.rb(k.chassis, 0.6, 0.06, 0.24, cf - 0.6, 0.65, s * 1.12, 0.02, 0.01); kit.rb(k.chassis, 0.6, 0.06, 0.24, cf - 0.6, 0.95, s * 1.15, 0.02, 0.01);
    kit.rb(k.plastic, 0.12, 0.04, 0.04, cf - 0.75, 2.0, s * 1.25, 0.01, 0.005);
    kit.tube(k.plastic, [[cf - 0.25, 2.95, s * 1.22], [cf - 0.1, 3.05, s * 1.42], [cf - 0.2, 2.35, s * 1.48]], 0.02, 0.1);
    kit.rb(k.plastic, 0.1, 0.45, 0.22, cf - 0.22, 2.6, s * 1.5, 0.04, 0.02);
    kit.rb(k.plastic, 0.09, 0.2, 0.2, cf - 0.22, 2.2, s * 1.48, 0.04, 0.02);
    kit.rb(k.chassis, 0.06, 0.04, 0.6, cf - 0.36, 3.55, s * 0.7, 0.01, 0.005);
    lamp(kit, k, cf + 0.08, 1.0, s * 0.92, 'x', k.lightW, 0.3, 0.12);
    lamp(kit, k, cf + 0.08, 0.82, s * 1.08, 'x', k.lightO, 0.12, 0.05);
    kit.rb(k.lightO, 0.06, 0.06, 0.12, cf - 0.5, 3.88, s * 0.95, 0.02, 0.01);
    kit.rb(k.lightO, 0.02, 0.04, 0.1, cf - 1.1, 1.55, s * 1.245, 0.01, 0.003);                 // Seitenblinker
    const arch = new THREE.Shape(); arch.absarc(0, 0, 0.62, 0.15, Math.PI - 0.15, false); arch.absarc(0, 0, 0.58, Math.PI - 0.15, 0.15, true);
    kit.add(extrude(arch, 0.44, 0.005), k.plastic, fa, fR, s * 1.07);
  }
  kit.rb(k.chassis, 0.28, 0.5, 2.5, cf - 0.05, 0.95, 0, 0.06, 0.03);
  kit.rb(k.plastic, 0.03, 0.6, 1.5, cf + 0.005, 1.65, 0, 0.04, 0.01);
  for (let i = 0; i < 5; i++) kit.rb(k.chrome, 0.02, 0.025, 1.45, cf + 0.025, 1.42 + i * 0.12, 0, 0.008, 0.004);
  kit.rb(k.plastic, 0.3, 0.05, 2.3, cf - 0.3, 3.32, 0, 0.02, 0.01);
  kit.add(profileGeo([[cb + 0.02, 3.86], [cf - 0.55, 3.84], [cb + 0.3, 4.12], [cb + 0.02, 4.12]], 2.3, 0.04), cab);
  kit.cylZ(k.chassis, 0.07, 1.8, fa, fR, 0);
  for (const s of [-1, 1]) wheel(kit, k, fa, fR, s * 1.07, fR, 0.385, { rIn: 0.29, tread: 'truck', style: 'deep', nuts: 10, side: s });
  return cf;
}
// Kofferaufbau / Plane / Kühlkoffer: x0..x0+L, Boden auf hf
function cargoBody(g, kit, k, type, x0, L, hf, H, col) {
  const BW = 2.55, hw = BW / 2, x1 = x0 + L, cool = type === 'cool', plane_ = type === 'plane';
  kit.rb(k.white, L, 0.12, BW, x0 + L / 2, H - 0.06, 0, cool ? 0.08 : 0.04, 0.02);
  kit.rb(k.alu, L, 0.16, BW + 0.02, x0 + L / 2, hf - 0.03, 0, 0.02, 0.01);
  kit.rb(k.white, 0.08, H - hf, BW, x1 - 0.04, (H + hf) / 2, 0, 0.02, 0.01);
  for (const s of [-1, 1]) {
    kit.rb(k.alu, 0.12, H - hf, 0.1, x0 + 0.06, (H + hf) / 2, s * (hw - 0.05), 0.02, 0.01);
    kit.rb(k.alu, L, 0.08, 0.06, x0 + L / 2, H - 0.16, s * (hw - 0.02), 0.01, 0.005);
    if (plane_) for (const x of [x0 + L / 3, x0 + 2 * L / 3]) kit.rb(k.alu, 0.06, H - hf - 0.2, 0.04, x, (H + hf) / 2, s * (hw - 0.03), 0.01, 0.005);
    kit.rb(k.white, 1.24, H - hf - 0.15, 0.05, x0 + 0.64, (H + hf) / 2, s * (hw + 0.06), 0.03, 0.015);  // geöffnete Hecktüren
    for (const yy of [hf + 0.5, H - 0.5]) kit.rb(k.alu, 0.12, 0.05, 0.03, x0 + 0.08, yy, s * (hw + 0.03), 0.01, 0.005);
    for (const zz of [0.3, 0.7]) kit.cyl(k.alu, 0.015, H - hf - 0.4, x0 + 0.4 + zz, (H + hf) / 2, s * (hw + 0.09));
  }
  kit.rb(k.alu, 0.12, 0.16, BW, x0 + 0.06, H - 0.12, 0, 0.02, 0.01);
  const bm = boxMat(type, col);
  for (const s of [-1, 1]) { const pl = plane(g, bm, L - 0.2, H - hf - 0.25, x0 + L / 2 + 0.02, (H + hf) / 2 - 0.02, s * (hw - 0.005), s > 0 ? 0 : Math.PI); pl.castShadow = true; }
  if (cool) {                                                            // Kühlaggregat an der Stirnwand
    kit.rb(k.white, 0.45, 1.6, 2.0, x1 + 0.2, H - 1.05, 0, 0.08, 0.04);
    kit.rb(k.grey, 0.02, 1.2, 1.6, x1 + 0.43, H - 1.05, 0, 0.03, 0.005);
    for (let i = 0; i < 10; i++) kit.box(k.chassis, 0.01, 0.02, 1.5, x1 + 0.445, H - 1.55 + i * 0.1, 0);
    kit.rb(k.chassis, 0.6, 0.35, 0.9, x1 - 2.5, hf - 0.4, -0.6, 0.04, 0.02);   // Tank Kühlaggregat
  }
  for (const s of [-1, 1]) for (let x = x0 + 1.5; x < x1; x += 3) kit.rb(k.lightO, 0.06, 0.04, 0.02, x, hf - 0.18, s * (hw - 0.03), 0.01, 0.004);
}
function rearEnd(kit, k, x, BW) {
  kit.rb(k.steel2, 0.1, 0.18, BW - 0.3, x - 0.08, 0.5, 0, 0.02, 0.01);
  for (const s of [-1, 1]) { kit.rb(k.steel2, 0.08, 0.6, 0.08, x + 0.05, 0.75, s * 0.8, 0.01, 0.005); kit.rb(k.plastic, 0.06, 0.16, 0.5, x - 0.02, 0.62, s * 0.95, 0.02, 0.01); kit.rb(k.lightR, 0.01, 0.1, 0.22, x - 0.055, 0.62, s * 1.05, 0.01, 0.003); kit.rb(k.lightO, 0.01, 0.1, 0.1, x - 0.055, 0.62, s * 0.88, 0.01, 0.003); }
  kit.rb(k.white, 0.02, 0.11, 0.52, x - 0.05, 0.5, 0, 0.005, 0.002);    // Kennzeichen (leer)
}
export const TRUCK_TYPES = ['Sattelzug Plane', 'Sattelzug Koffer', 'Sattelzug Kühlkoffer', 'Wechselbrücke 7,45 m'];
export function buildTruck(o) {
  // Lokale Achsen: x = Fahrtrichtung (Heck bei x = 0), y = oben ab Fahrbahn, z = seitlich
  const g = new THREE.Group(), k = K(), kit = new Kit(), cab = paint(o.cabColor ?? 0x2e7dd1);
  const hf = o.floorH ?? 1.2, H = 4.0, BW = 2.55, hw = BW / 2, type = o.type || TRUCK_TYPES[0], col = o.stripe ?? o.cabColor ?? 0x2e7dd1;
  if (type.startsWith('Wechsel')) {
    // Motorwagen 6×2 mit Wechselbrücke 7,45 m
    const L = 7.45, H2 = 3.9;
    cargoBody(g, kit, k, 'box', 0, L, hf, H2, col);
    for (const s of [-1, 1]) kit.rb(k.chassis, 8.6, 0.28, 0.09, 4.4, 0.88, s * 0.43, 0.02, 0.01);
    for (const s of [-1, 1]) for (const x of [0.9, 6.4]) { kit.rb(k.steel, 0.08, hf - 0.4, 0.08, x, 0.4 + (hf - 0.4) / 2, s * 1.1, 0.01, 0.005); }  // eingeklappte Stützbeine
    const ax = [1.55, 2.9], tR = 0.506;
    for (const x of ax) { kit.cylZ(k.chassis, 0.09, 1.6, x, tR, 0); for (const s of [-1, 1]) { wheel(kit, k, x, tR, s * 1.11, tR, 0.315, { rIn: 0.29, tread: 'truck', style: 'deep', nuts: 10, side: s }); wheel(kit, k, x, tR, s * 0.78, tR, 0.315, { rIn: 0.29, tread: 'truck', style: 'deep', nuts: 0, side: s, rim: k.rimDark }); } }
    for (const s of [-1, 1]) kit.add(fenderGeo(0.58, 0.62, 0.15, Math.PI - 0.15, 0.72), k.plastic, 2.22, tR, s * 0.95);
    for (const s of [-1, 1]) for (const yy of [0.62, 0.95]) kit.rb(k.grey, 2.2, 0.07, 0.03, 4.8, yy, s * (hw - 0.06), 0.02, 0.008);
    kit.rb(k.alu, 1.2, 0.6, 0.6, 5.3, 0.82, -0.88, 0.25, 0.03);
    rearEnd(kit, k, 0, BW);
    truckCab(kit, k, cab, L + 0.12, L + 1.12);
  } else {
    const L = 13.6, tk = type.includes('Kühl') ? 'cool' : type.includes('Koffer') ? 'box' : 'plane';
    cargoBody(g, kit, k, tk, 0, L, hf, H, col);
    for (const s of [-1, 1]) kit.rb(k.chassis, L - 1.0, 0.36, 0.12, L / 2 + 0.2, hf - 0.3, s * 0.48, 0.02, 0.01);
    for (let x = 0.6; x < L - 0.3; x += 0.9) kit.box(k.chassis, 0.08, 0.12, BW - 0.2, x, hf - 0.17, 0);
    const axles = [3.0, 4.31, 5.62], tR = 0.536, tW = 0.385;
    for (const x of axles) {
      kit.cylZ(k.chassis, 0.07, BW - 0.6, x, tR, 0);
      for (const s of [-1, 1]) { wheel(kit, k, x, tR, s * (hw - tW / 2 - 0.02), tR, tW, { rIn: 0.29, tread: 'truck', style: 'deep', nuts: 10 }); kit.rb(k.chassis, 0.5, 0.12, 0.12, x, tR + 0.18, s * 0.6, 0.03, 0.01); }
    }
    for (const s of [-1, 1]) {
      for (const x of axles) kit.add(fenderGeo(0.6, 0.64, 0.05, Math.PI - 0.05, 0.42), k.plastic, x, tR, s * (hw - tW / 2 - 0.02));
      kit.rb(k.plastic, 0.03, 0.45, 0.42, axles[0] - 0.65, 0.42, s * (hw - tW / 2 - 0.02), 0.01, 0.005);
      for (const yy of [0.62, 0.95]) kit.rb(k.grey, 4.3, 0.07, 0.03, (axles[2] + 10.5) / 2 + 0.3, yy, s * (hw - 0.06), 0.02, 0.008);
      kit.rb(k.steel, 0.12, hf - 0.55, 0.12, 10.6, 0.3 + (hf - 0.55) / 2, s * 0.85, 0.02, 0.01);
      kit.rb(k.steel, 0.28, 0.04, 0.28, 10.6, 0.3, s * 0.85, 0.02, 0.01);
      kit.rb(k.grey, 0.25, 0.3, 0.4, 10.6, hf - 0.4, s * 0.85, 0.03, 0.015);
    }
    kit.rod(k.steel, [10.6, 0.8, -0.85], [10.6, 0.8, 0.85], 0.03);
    rearEnd(kit, k, 0, BW);
    // Zugmaschine 4×2
    const ra = 11.45, fa = 15.15, cb = 14.15;
    for (const s of [-1, 1]) kit.rb(k.chassis, 5.5, 0.28, 0.09, 13.45, 0.88, s * 0.43, 0.02, 0.01);
    kit.rb(k.chassis, 0.9, 0.12, 2.2, 11.95, 1.08, 0, 0.1, 0.03);
    kit.rb(k.steel, 0.75, 0.04, 2.0, 11.95, 1.15, 0, 0.3, 0.01);
    kit.rb(k.chassis, 0.6, 0.14, 0.6, 12.0, hf - 0.04, 0, 0.05, 0.02);
    const rR = 0.506, rW = 0.315;
    kit.cylZ(k.chassis, 0.1, 1.6, ra, rR, 0); kit.rb(k.chassis, 0.35, 0.35, 0.5, ra, rR, 0, 0.1, 0.04);
    for (const s of [-1, 1]) {
      wheel(kit, k, ra, rR, s * 1.11, rR, rW, { rIn: 0.29, tread: 'truck', style: 'deep', nuts: 10, side: s });
      wheel(kit, k, ra, rR, s * 0.78, rR, rW, { rIn: 0.29, tread: 'truck', style: 'deep', nuts: 0, side: s, rim: k.rimDark });
      kit.add(fenderGeo(0.58, 0.62, 0.15, Math.PI - 0.15, 0.72), k.plastic, ra, rR, s * 0.95);
      kit.rb(k.plastic, 0.03, 0.5, 0.65, ra - 0.62, 0.45, s * 0.95, 0.01, 0.005);
      lamp(kit, k, ra - 0.66, 0.85, s * 1.05, '-x', k.lightR, 0.18, 0.08);
    }
    kit.rb(k.alu, 1.3, 0.62, 0.62, 13.1, 0.82, -0.88, 0.25, 0.03);
    kit.rb(k.chassis, 0.8, 0.55, 0.55, 13.4, 0.82, 0.9, 0.06, 0.02);
    kit.rb(k.alu, 0.5, 0.5, 0.45, 12.7, 0.8, 0.92, 0.2, 0.02);
    truckCab(kit, k, cab, cb, fa);
    for (const [z, m] of [[-0.2, k.red], [0.0, k.yellow], [0.2, k.plastic]]) kit.tube(m, [[cb - 0.05, 1.6, z], [cb - 0.3, 1.5, z + 0.05], [L - 0.05, 1.5, z]], 0.012, 0.1);
  }
  kit.build(g);
  return g;
}

// ---------------------------------------------------------------- In den Katalog einhängen
for (const kind of Object.keys(BUILDERS)) {
  if (CATALOG[kind]) CATALOG[kind].build = p => buildVehicleHQ(kind, p);
}
if (CATALOG.telehandler) CATALOG.telehandler.build = p => buildTelehandlerHQ(p);
if (CATALOG.gate) {
  const G = CATALOG.gate, orig = G.build;
  if (!G.schema.some(r => r[0] === 'truckType')) { const i = G.schema.findIndex(r => r[0] === 'truck'); G.schema.splice(i + 1, 0, ['truckType', 'LKW-Typ', 'sel', TRUCK_TYPES]); }
  G.defaults.truckType = TRUCK_TYPES[0];
  G.build = function (p, seed, ctx = {}) {
    const res = orig.call(this, { ...p, truck: false }, seed, ctx);
    if (p.truck && p.kind !== 'Rolltor ebenerdig') {
      const fh = ctx.floorHeight || 0;
      const off = p.kind === 'Außenrampe' ? -p.rampDepth - 0.1 : -0.35;
      const floorY = p.kind === 'Außenrampe' ? (fh > 0 ? 0 : 1.2) : 0, ground = floorY - 1.2;
      const roleCol = p.role === 'WE' ? 0x2e7dd1 : p.role === 'WA' ? 0x2e9e5b : 0x8a5cc9;
      const t = buildTruck({ cabColor: roleCol, floorH: 1.2, type: p.truckType });
      t.rotation.y = Math.PI / 2; t.position.set(0, ground, off);
      res.group.add(t);
    }
    return res;
  };
}

// ---------------------------------------------------------------- Kommissionierer mit Wagen (für die Tour-Animation)
export function pickerFigure() {
  const g = new THREE.Group(), k = K(), kit = new Kit(), cart = paint(0x2d6fb7);
  person(kit, 0, 0, 0, 0, 'walk', [0.42, 1.0, 0.2]);
  const x0 = 0.55;                                                           // Kommissionierwagen vor der Person
  for (const yy of [0.25, 0.6, 0.95]) kit.rb(k.steel2, 0.8, 0.03, 0.5, x0 + 0.4, yy, 0, 0.01, 0.005);
  for (const sx of [0, 0.8]) for (const sz of [-0.23, 0.23]) kit.cyl(k.steel, 0.012, 0.85, x0 + sx, 0.55, sz);
  kit.tube(k.plastic, [[x0, 0.95, -0.22], [x0 - 0.06, 1.05, -0.22], [x0 - 0.06, 1.05, 0.22], [x0, 0.95, 0.22]], 0.016, 0.04);
  for (const sx of [0.05, 0.75]) for (const sz of [-0.2, 0.2]) kit.cylZ(k.rubber, 0.05, 0.03, x0 + sx, 0.06, sz);
  for (const [xx, sz] of [[x0 + 0.2, -0.12], [x0 + 0.55, 0.1], [x0 + 0.3, 0.12]]) kit.rb(cart, 0.3, 0.18, 0.2, xx, 0.36, sz, 0.015, 0.008);
  kit.rb(k.screen, 0.12, 0.08, 0.02, x0 - 0.02, 1.12, 0, 0.01, 0.003, 0.4, 0, 0);
  kit.build(g);
  return g;
}
