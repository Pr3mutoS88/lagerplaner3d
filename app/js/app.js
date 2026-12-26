// Lagerplaner 3D – Editor
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { CATALOG, pointInPoly, setLift, setTurret, materials, TURRET_REST } from './models.js';
import './models2.js';
import './models3.js';
import { PATH_KINDS } from './models4.js';
import { pickerFigure } from './vehicles3d.js';
import { floorChecks, floorReportHTML, labelsHTML, rackList, escapePlanHTML, standpoints, exportDXF } from './docs.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { DEFAULT_SIM, runFleetSim, heatImage, simParamsHTML, simResultHTML, simReportHTML } from './multisim.js';
import { wrapperChecks, wrapperSummaryHTML } from './wrapper.js';
import { normStrategy, strategyChecks, usablePlaces, strategyHTML, strategyReportHTML, fixFlows, patchCatalog } from './strategy.js';
import { DEFAULT_AUTO, autoLayout, autoDialogHTML, vehicleSpec } from './autolayout.js';
import { normEcon, econSummary, costHTML, econParamsHTML, fleetHTML, econReportHTML, compareHTML, fleetPlan } from './economics.js';
import { STRAT, DEFAULT_PICKING, simulate, pickChecks, buildPickOverlay, pickDialogHTML, pickResultHTML, pickReportHTML, pickDataHTML, importPickData, decodeText, CSV_TEMPLATE } from './picking.js';
import { analyse, rect, bomCSV } from './checks.js';
import { DEFAULT_RULES, RULE_LABELS, NORM_LIST } from './norms.js';
import { parseDXF } from './dxf.js';
import { planSVG, reportHTML } from './plan2d.js';
import { PRODUCTS, CATEGORIES, RACK_TYPES, VEHICLE_TYPES } from './products.js';
import { MAKERS } from './makers.js';
import { initHome } from './wizard.js';
import { FOOTER_TEXT, APP_VERSION } from './version.js';

const $ = s => document.querySelector(s);
const f2 = v => (+v).toFixed(2).replace('.', ',');
const VERSION = 1;

// ================================================================ Renderer & Szene
const canvas = $('#c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const NONE = -1; // keine Kamerafunktion auf dieser Maustaste
let dirty = 3;
let viewMode = '3d';
function invalidate() { dirty = Math.max(dirty, 2); }
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xd9dde1);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8478, 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e5, 2.2);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const ground = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ color: 0xc9ccc6, roughness: 1 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.userData.isFloor = true; scene.add(ground);
const grid = new THREE.GridHelper(400, 400, 0x9aa0a6, 0xb5babf); grid.position.y = 0.004; grid.material.transparent = true; grid.material.opacity = 0.35; scene.add(grid);

const persp = new THREE.PerspectiveCamera(45, 1, 0.1, 3000);
persp.position.set(38, 32, 46);
const ortho = new THREE.OrthographicCamera(-50, 50, 30, -30, 0.1, 3000);
ortho.position.set(0, 200, 0); ortho.up.set(0, 0, -1); ortho.lookAt(0, 0, 0);
let camera = persp;

let orbit = makeOrbit(persp);
// Kamera wie im CAD: Mitte = schwenken, Shift+Mitte = drehen, Rad = zoomen zum Mauszeiger.
// Rechts = drehen (für Touchpads), Shift+Rechts = schwenken. Links gehört der Auswahl;
// Linksziehen auf freier Fläche schwenkt die Ansicht.
function makeOrbit(cam) {
  const o = new OrbitControls(cam, canvas);
  o.enableDamping = true; o.dampingFactor = 0.18; o.maxPolarAngle = Math.PI * 0.495; o.screenSpacePanning = true;
  o.zoomToCursor = true; o.zoomSpeed = 1.2; o.rotateSpeed = 0.8; o.panSpeed = 1.0;
  o.mouseButtons = { LEFT: NONE, MIDDLE: THREE.MOUSE.PAN, RIGHT: cam.isOrthographicCamera ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE };
  if (cam.isOrthographicCamera) o.enableRotate = false;
  o.addEventListener('change', invalidate);
  return o;
}

let selBox = null;
let quality = 'draft'; // Standard: flüssig auf integrierter Grafik; Exporte werden immer in hoher Qualität gerendert
let composer = null;
function buildComposer() {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const ao = new GTAOPass(scene, camera, size.x, size.y);
  ao.updateGtaoMaterial({ radius: 0.6, distanceExponent: 1.5, thickness: 1.5, scale: 1.0, samples: 16 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  ao.blendIntensity = 0.85;
  composer.addPass(ao);
  composer.addPass(new OutputPass());
}

function resize(w, h, updateStyle = false) {
  renderer.setSize(w, h, updateStyle);
  const a = w / h;
  persp.aspect = a; persp.updateProjectionMatrix();
  const hh = (ortho.top - ortho.bottom) / 2; ortho.left = -hh * a; ortho.right = hh * a; ortho.updateProjectionMatrix();
  if (composer) composer.setSize(w, h);
}
let fixedSize = null; // während Video-Aufnahme feste Auflösung
function onResize() {
  if (fixedSize) return;
  const r = $('#view').getBoundingClientRect();
  resize(Math.max(50, r.width), Math.max(50, r.height));
}
new ResizeObserver(onResize).observe($('#view'));

function renderFrame() {
  if (quality === 'high') { if (!composer) buildComposer(); composer.render(); }
  else renderer.render(scene, camera);
}

// ================================================================ Planmodell
let objects = [];
let rules = JSON.parse(JSON.stringify(DEFAULT_RULES));
let keptInspections = null;
let setup = {};          // Antworten aus dem Einrichtungs-Assistenten
let picking = null;      // Kommissionierkonzept (optional)
patchCatalog(CATALOG);
let strategy = normStrategy(null); // Lagerstrategie FIFO/LIFO/FEFO
let econ = normEcon(null); // Kostensätze, Richtpreise, Flottenannahmen
let simCfg = { ...DEFAULT_SIM }, lastSim = null, heatMesh = null, heatMode = 'off', simPlay = null; // Mehrfahrzeug-Simulation
let autoCfg = { ...DEFAULT_AUTO }; // Auto-Layout-Vorgaben
let variants = [], activeVariant = null; // Layoutvarianten im Projekt
let projectFile = null;  // Dateiname im Projektordner
let projectOpen = false;
let underlay = null; // DXF-Grundriss {name, segs, scale, ox0, oy0, x, z, rot, visible, opacity}
let selId = null;
let nextId = 1;
const counters = {};

function makeName(type) { counters[type] = (counters[type] || 0) + 1; return `${CATALOG[type].label} ${counters[type]}`; }

function addObject(type, opts = {}) {
  const o = {
    id: opts.id || 'o' + (nextId++), type, name: opts.name || makeName(type),
    params: { ...CATALOG[type].defaults, ...(opts.params || {}) },
    x: opts.x ?? 0, z: opts.z ?? 0, rotY: opts.rotY ?? 0, seed: opts.seed ?? Math.floor(Math.random() * 1e9),
    route: opts.route || [], anim: { storeHeight: null, ...(opts.anim || {}) },
  };
  build(o); objects.push(o);
  return o;
}
function build(o) {
  if (o.group) { scene.remove(o.group); disposeGroup(o.group); }
  const ctx = { floorHeight: hallFH(), hallHeight: hallH() };
  if (o.type === 'wall') { ctx.openings = wallOpenings(o); o._openSig = JSON.stringify(ctx.openings); }
  const { group, info } = CATALOG[o.type].build(o.params, o.seed, ctx);
  group.position.set(o.x, 0, o.z); group.rotation.y = o.rotY;
  group.userData.objId = o.id;
  group.traverse(c => { c.userData.objId = o.id; });
  o.group = group; o.info = info;
  scene.add(group);
  if (viewMode === 'top') group.traverse(c => { if (c.userData.wall || c.userData.roof) c.visible = false; });
  drawRoute(o);
  if (o.type === 'hall') { ground.position.y = -(o.params.floorHeight || 0) - 0.01; objects.filter(q => q.type === 'gate' || (q.type === 'column' && !(q.params.height > 0))).forEach(build); }
}
// Türen und Tore, die in einer Innenwand sitzen (Mitte auf der Wandachse, parallel zur Wand)
function wallDoors(w) {
  const c = Math.cos(w.rotY), sn = Math.sin(w.rotY), T = Math.max(0.05, +w.params.thickness || 0.2), L = +w.params.length || 0, out = [];
  for (const d of objects) {
    if (d.type !== 'door') continue;
    const dx = d.x - w.x, dz = d.z - w.z, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    if (Math.abs(lz) <= T / 2 + 0.15 && Math.abs(lx) <= L / 2 && Math.abs(Math.sin(d.rotY - w.rotY)) < 0.1) out.push({ d, lx });
  }
  return out;
}
function wallOpenings(w) {
  return wallDoors(w).map(({ d, lx }) => ({ c: Math.round(lx * 100) / 100, w: Math.round((+d.params.width + 0.16) * 100) / 100, h: Math.round((+d.params.height + 0.08) * 100) / 100 }));
}
// nach jeder Änderung: Wandöffnungen nachführen; Türen in Innenwänden sind kein Ausgang ins Freie
function syncWalls(live = false) { // live: während Platzieren/Ziehen nur Öffnungen nachführen
  const inWall = new Set();
  for (const w of objects.filter(o => o.type === 'wall')) {
    if (JSON.stringify(wallOpenings(w)) !== w._openSig) build(w);
    for (const { d } of wallDoors(w)) {
      inWall.add(d); if (live) continue;
      if (!d._inWall && d.params.exit) { d.params.exit = false; build(d); toast(`${d.name} sitzt in einer Innenwand – zählt nicht als Ausgang ins Freie (in den Eigenschaften änderbar).`, 5000); }
      d._inWall = true;
    }
  }
  if (!live) for (const d of objects) if (d.type === 'door' && d._inWall && !inWall.has(d)) d._inWall = false;
}
function hallH() { const h = objects.find(q => q.type === 'hall'); return h ? h.params.height : 10; }
function hallFH() { const h = objects.find(q => q.type === 'hall'); return h ? (h.params.floorHeight || 0) : 0; }
function disposeGroup(g) {
  const mats = new Set(Object.values(materials()));
  g.traverse(c => { if (c.isMesh && c.geometry && c.geometry.type !== 'BoxGeometry' && c.geometry.type !== 'CylinderGeometry') c.geometry.dispose(); if (c.material && !mats.has(c.material) && c.material.dispose) c.material.dispose(); });
}
function removeObject(o) {
  scene.remove(o.group); disposeGroup(o.group);
  if (o.type === 'hall') ground.position.y = -0.01;
  if (o.routeObj) scene.remove(o.routeObj);
  objects = objects.filter(x => x !== o);
  if (selId === o.id) select(null);
}
const byId = id => objects.find(o => o.id === id);
const selected = () => byId(selId);

function analyseAll() { const a = analyse(objects, rules); if (picking && picking.on) a.msgs.push(...pickChecks(objects, picking)); a.msgs.push(...floorChecks(objects).msgs); a.msgs.push(...strategyChecks(objects, strategy)); a.msgs.push(...wrapperChecks(objects, econ)); a.kpi.usable = usablePlaces(objects, strategy).usable; return a; }

// ================================================================ Rückgängig / Speichern
function serialize() {
  return { app: 'Lagerplaner 3D', version: VERSION, appVersion: APP_VERSION, name: $('#projName').value, savedAt: new Date().toISOString(), setup,
    camera: { p: persp.position.toArray(), t: orbit.target.toArray() },
    ...(keptInspections ? { inspections: keptInspections } : {}), rules, picking, strategy, econ, auto: autoCfg, sim: simCfg, variants, activeVariant, underlay: underlay ? { ...underlay, segs: Array.from(underlay.segs, v => Math.round(v * 1000) / 1000) } : null,
    objects: objects.map(o => ({ id: o.id, type: o.type, name: o.name, params: o.params, x: +o.x.toFixed(3), z: +o.z.toFixed(3), rotY: o.rotY, seed: o.seed, route: o.route, anim: o.anim })) };
}
function load(data, keepCam = false) {
  stopAll();
  [...objects].forEach(removeObject);
  objects = []; Object.keys(counters).forEach(k => delete counters[k]);
  $('#projName').value = data.name || 'Lager';
  setup = data.setup || {}; projectFile = data._file || null; projectOpen = true; makerFilter = null;
  rules = { ...JSON.parse(JSON.stringify(DEFAULT_RULES)), ...(data.rules || {}) };
  picking = normPicking(data.picking || (data.setup && data.setup.picking) || null); stopPick();
  autoCfg = { ...DEFAULT_AUTO, ...(data.auto || {}) }; simCfg = { ...DEFAULT_SIM, ...(data.sim || {}) }; lastSim = null; showHeat('off');
  strategy = normStrategy(data.strategy || (data.setup && data.setup.strategy));
  econ = normEcon(data.econ); variants = data.variants || []; activeVariant = data.activeVariant || null; updateVariantTag();
  setUnderlay(data.underlay || null);
  keptInspections = data.inspections || null; // Prüfdaten aus älteren Versionen unverändert mitführen (Regalprüfung ist jetzt ein eigenes Programm)
  let maxId = 0; nextId = 1;
  const usedIds = new Set((data.objects || []).map(d => d.id).filter(Boolean));
  for (const d of data.objects || []) {
    if (!d.id) { while (usedIds.has('o' + nextId)) nextId++; d.id = 'o' + nextId; usedIds.add(d.id); }
    if (!CATALOG[d.type]) continue;
    const o = addObject(d.type, d);
    const n = parseInt(String(o.id).replace(/\D/g, '')) || 0; maxId = Math.max(maxId, n);
    const m = /(\d+)$/.exec(d.name || ''); if (m) counters[d.type] = Math.max(counters[d.type] || 0, +m[1]);
  }
  nextId = maxId + 1;
  objects.filter(q => q.type === 'gate').forEach(build);
  if (!keepCam && data.camera) { setView('3d'); persp.position.fromArray(data.camera.p); orbit.target.fromArray(data.camera.t); orbit.update(); }
  select(null); refreshAll();
  refreshPickOverlay();
}
const undoStack = [], redoStack = [];
let lastState = null;
// Rückgängig-Stände ohne Varianten und importierte Artikeldaten (die bleiben beim Rückgängigmachen erhalten) –
// hält den Speicherbedarf klein, auch bei vielen Varianten und großen CSV-Daten
function undoState() {
  const d = serialize(); delete d.variants; delete d.activeVariant;
  if (d.picking && d.picking.data) d.picking = { ...d.picking, data: null, _data: true };
  return JSON.stringify(d);
}
function restoreState(str) {
  const d = JSON.parse(str); d.variants = variants; d.activeVariant = activeVariant;
  if (d.picking && d.picking._data) { d.picking.data = picking && picking.data ? picking.data : null; delete d.picking._data; }
  const sel = selId; load(d, true); if (byId(sel)) select(sel);
}
function commit(label) {
  const s = undoState();
  if (s === lastState) { scheduleAutosave(); return; }
  if (lastState) undoStack.push(lastState);
  if (undoStack.length > 80) undoStack.shift();
  redoStack.length = 0; lastState = s;
  refreshAll(); scheduleAutosave();
}
// Automatisch im Projektordner speichern (kurz nach jeder Änderung)
let autoT = null, lastThumb = null;
function scheduleAutosave() {
  if (!projectOpen) return;
  setStatus('ungespeicherte Änderungen');
  clearTimeout(autoT); autoT = setTimeout(() => saveProject(true), 2500);
}
function setStatus(t) { const el = $('#footStatus'); if (el) el.textContent = t; }
function undo() { if (!undoStack.length) return; redoStack.push(lastState); lastState = undoStack.pop(); restoreState(lastState); }
function redo() { if (!redoStack.length) return; undoStack.push(lastState); lastState = redoStack.pop(); restoreState(lastState); }

// Lokaler Server (start.py) speichert Projekte & Exporte im Benutzerordner; ohne Server → Browser-Download
let api = false;
setInterval(() => fetch('api/ping').catch(() => {}), 30000); // hält den lokalen Server am Leben
fetch('api/ping').then(r => r.ok ? r.json() : null).then(j => { api = j && j.ok ? j : null; }).catch(() => { api = null; });
async function saveFile(name, blob) {
  if (api) {
    const r = await fetch('api/export?name=' + encodeURIComponent(name), { method: 'POST', body: blob });
    if (r.ok) { const j = await r.json(); toast('Gespeichert: ' + j.path, 5000); return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function saveProject(silent = false, withThumb = !silent) {
  if (!projectOpen) return;
  clearTimeout(autoT);
  // Vorschaubild: beim manuellen Speichern, sonst höchstens alle 60 s beim automatischen Speichern aktualisieren
  if (withThumb || !lastThumb || performance.now() - (saveProject.thumbT || 0) > 60000) { try { lastThumb = renderImage(480, 270, 0.75, false); saveProject.thumbT = performance.now(); } catch (e) { /* Vorschau optional */ } }
  const data = serialize(); data.thumb = lastThumb;
  const k = analyseAll().kpi; data.meta = { places: k.palletPlaces, shelves: k.shelves, area: k.hallArea };
  const name = fileName(data.name);
  const body = JSON.stringify(data, null, 1);
  if (api) {
    if (projectFile && projectFile !== name) { await fetch(`api/rename?from=${encodeURIComponent(projectFile)}&to=${encodeURIComponent(name)}`, { method: 'POST' }); }
    const r = await fetch('api/project?name=' + encodeURIComponent(name), { method: 'POST', body });
    if (r.ok) { const j = await r.json(); projectFile = name; setStatus('gespeichert ' + new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })); if (!silent) toast('Projekt gespeichert: ' + j.path, 4000); return; }
    setStatus('Speichern fehlgeschlagen');
  }
  else { try { localStorage.setItem('lager3d-autosave', body); } catch (e) { /* Browser-Speicher voll oder nicht verfügbar */ } }
  if (!silent) saveFile(name + '.lager3d.json', new Blob([body], { type: 'application/json' }));
}
const fileName = n => (n || 'Lager').replace(/[^\wäöüÄÖÜß \-]/g, '_').trim() || 'Lager';
async function openDialog() {
  let list = [];
  if (api) { try { list = await (await fetch('api/projects')).json(); } catch (e) { list = []; } }
  dialog(`<h2>Projekt öffnen</h2>
    ${api ? (list.length ? `<ul>${list.map(p => `<li data-n="${encodeURIComponent(p.name)}"><span>${esc(p.name)}</span><small>${new Date(p.mtime * 1000).toLocaleString('de-DE')}</small></li>`).join('')}</ul>` : '<p class="muted">Noch keine gespeicherten Projekte.</p>') : '<p class="muted">Projektordner nicht verfügbar – Datei importieren:</p>'}
    <div class="dlgBtns"><button type="button" id="dImp">Datei importieren…</button><button value="x">Abbrechen</button></div>`);
  $('#dImp').onclick = () => { $('#dlg').close(); $('#fileIn').click(); };
  $('#dlgBody').querySelectorAll('li').forEach(li => li.onclick = async () => {
    const d = await (await fetch('api/project?name=' + li.dataset.n)).json(); $('#dlg').close(); load(d); commit('Öffnen'); toast('Geöffnet: ' + d.name);
  });
}
$('#fileIn').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const d = JSON.parse(await f.text()); delete d._file; home.hide(); openProject(d); toast('Importiert: ' + f.name); } catch (err) { toast('Datei konnte nicht gelesen werden'); } e.target.value = ''; };

// ================================================================ Auswahl & UI
// Auswahl: selId = Hauptobjekt, selSet = alle ausgewählten (Mehrfachauswahl mit Strg/Shift oder Rahmen)
let selSet = new Set();
function select(id, add = false) {
  if (add && id) {
    if (selSet.has(id)) { selSet.delete(id); if (selId === id) selId = [...selSet][selSet.size - 1] || null; }
    else { selSet.add(id); selId = id; }
  } else { selSet = new Set(id ? [id] : []); selId = id; }
  [...selSet].forEach(i => { if (!byId(i)) selSet.delete(i); });
  rebuildSelBox(); setHover(null); renderProps(); renderList(); invalidate();
}
function selectMany(ids) { selSet = new Set(ids); selId = ids[ids.length - 1] || null; rebuildSelBox(); setHover(null); renderProps(); renderList(); invalidate(); }
const selObjs = () => [...selSet].map(byId).filter(Boolean);
function rebuildSelBox() {
  if (selBox) { scene.remove(selBox); selBox.children.forEach(c => c.geometry.dispose()); selBox = null; }
  if (!selSet.size) return;
  selBox = new THREE.Group();
  for (const o of selObjs()) { const h = new THREE.BoxHelper(o.group, o.id === selId ? 0x3d7bd9 : 0x7fb0ff); h.material.depthTest = false; h.renderOrder = 10; selBox.add(h); }
  selBox.update = () => selBox.children.forEach(c => c.update());
  scene.add(selBox);
}
function updateSelBox() { if (selBox) selBox.update(); }

function renderList() {
  $('#objList').innerHTML = objects.map(o => `<li data-id="${o.id}" class="${selSet.has(o.id) ? 'sel' : ''}"><span>${esc(o.name)}</span><small>${o.info.kind === 'rack' && o.info.places ? o.info.places + ' SP' : ''}</small></li>`).join('');
  $('#objList').querySelectorAll('li').forEach(li => li.onclick = e => { if (e.ctrlKey || e.shiftKey) { select(li.dataset.id, true); return; } select(li.dataset.id); focusOn(selected()); });
}
// ---------------------------------------------------------------- Produktkatalog
let showAllProducts = false, catFilter = '';
const productIcon = p => (CATALOG[p.type] && CATALOG[p.type].icon) || '■';
let makerFilter = null; // null = Projekt-Hersteller aus dem Assistenten, sonst 'alle' | 'neutral' | Herstellerschlüssel
const projMakers = () => (setup && setup.makers) || [];
function activeMaker() { return makerFilter ?? (projMakers().length ? 'projekt' : 'alle'); }
function productVisible(p) {
  const mk = activeMaker();
  if (mk === 'neutral' && p.maker) return false;
  if (mk === 'projekt' && p.maker && !projMakers().includes(p.maker)) return false;
  if (!['alle', 'neutral', 'projekt'].includes(mk) && p.maker && p.maker !== mk) return false;
  if (showAllProducts || catFilter.trim() || (p.maker && makerFilter && makerFilter !== 'projekt') || !setup || (!setup.racks && !setup.vehicles)) return true;
  if (p.type in RACK_TYPES && p.type !== 'mezzanine') return (setup.racks || []).includes(p.type);
  if (p.type in VEHICLE_TYPES) return (setup.vehicles || []).includes(p.type);
  return true;
}
function renderCatalog() {
  const q = catFilter.toLowerCase();
  const list = PRODUCTS.filter(p => productVisible(p) && (!q || (p.name + ' ' + p.sub).toLowerCase().includes(q)));
  const hidden = PRODUCTS.filter(p => !productVisible(p)).length;
  const mk = activeMaker();
  $('#catalog').innerHTML = `<input id="catSearch" class="search" placeholder="Produkt oder Modell suchen …" value="${esc(catFilter)}">
    <select id="catMaker" class="search" title="Hersteller">${[...(projMakers().length ? [['projekt', `Projekt: ${projMakers().map(k => MAKERS[k].label).join(', ')} + neutral`]] : []), ['alle', 'Alle Hersteller'], ['neutral', 'Herstellerneutral'], ...Object.entries(MAKERS).map(([k, v]) => [k, `${v.label} (${v.group})`])].map(([k, l]) => `<option value="${k}" ${mk === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
    ${CATEGORIES.map(([k, l, fn]) => { const ps = list.filter(fn); return ps.length ? `<div class="catGroup"><div class="gl">${l}</div>${ps.map(p => `<button class="prod" data-p="${p.id}" title="Klicken und in der Ansicht absetzen – oder in die Ansicht ziehen"><span class="ic" ${p.maker ? `style="color:${MAKERS[p.maker].color}"` : ''}>${productIcon(p)}</span><span><b>${esc(p.name)}</b><small>${esc(p.sub)}</small></span></button>`).join('')}</div>` : ''; }).join('')}
    <label class="chk1 small"><input type="checkbox" id="catAll" ${showAllProducts ? 'checked' : ''}> Alle Produkte zeigen${hidden && !showAllProducts ? ` (${hidden} ausgeblendet)` : ''}</label>
    <div class="catGroup"><div class="gl">Materialfluss</div><button class="prod" id="catFlow"><span class="ic">➜</span><span><b>Materialfluss zeichnen</b><small>Weg von Tor zu Fläche zu Regal …</small></span></button></div>
    <div class="catGroup"><div class="gl">Grundriss / CAD</div><div id="underlayPanel"></div></div>`;
  renderUnderlayPanel();
  const s = $('#catSearch'); s.oninput = () => { catFilter = s.value; renderCatalog(); const n = $('#catSearch'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
  $('#catAll').onchange = e => { showAllProducts = e.target.checked; renderCatalog(); };
  $('#catMaker').onchange = e => { makerFilter = e.target.value; renderCatalog(); };
  $('#catFlow').onclick = startFlow;
  $('#catalog').querySelectorAll('.prod[data-p]').forEach(b => {
    const p = PRODUCTS.find(x => x.id === b.dataset.p);
    b.draggable = true;
    const go = () => { if (p.type === 'path') { startPath({ ...p.params }); return false; } startPlacing(p.type, 0, p.params, p.name); return true; };
    b.onclick = go;
    b.ondragstart = e => { if (!go()) { e.preventDefault(); return; } e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'copy'; };
  });
}

// ---------------------------------------------------------------- Linke Spalte: Leitfaden / Katalog / Objekte
let leftTab = 'guide';
function setLeftTab(t) {
  leftTab = t;
  document.querySelectorAll('#leftTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  ['guide', 'cat', 'list'].forEach(k => { $('#tab-' + k).hidden = k !== t; });
  if (t === 'guide') renderGuide(); if (t === 'cat') renderCatalog();
}
document.querySelectorAll('#leftTabs button').forEach(b => b.onclick = () => setLeftTab(b.dataset.t));
function guideSteps() {
  const has = k => objects.some(o => o.info.kind === k);
  const msgs = analyseAll().msgs, errs = msgs.filter(m => m.level === 'err').length;
  return [
    { t: 'Halle & Tore', d: 'Maße, Stützen, Tore und Rampen prüfen. Halle in der Liste anklicken zum Bearbeiten.', done: objects.some(o => o.type === 'hall'), act: ['Halle bearbeiten', () => { const h = objects.find(o => o.type === 'hall'); if (h) { select(h.id); } }] },
    { t: 'Funktionsflächen', d: 'Bereitstellung, Kommissionierung, Verkehrswege, Leergut als Bodenflächen anlegen.', done: objects.filter(o => o.info.kind === 'zone').length > (setup.shared ? 1 : 2) || objects.filter(o => o.info.kind === 'zone').length >= 3, act: ['Flächen wählen', () => { setLeftTab('cat'); scrollCat('Funktionsflächen'); }] },
    { t: 'Regale einplanen', d: `Passende Regale aus dem Katalog in die Halle ziehen. Sie rasten an Wänden und auf Gangbreite ein – oder mit „Auto-Layout“ (oben) aus Stellplatzbedarf und Fahrzeug erzeugen lassen.${setup.racks ? ' Gewählt: ' + setup.racks.map(k => RACK_TYPES[k].label).join(', ') + '.' : ''}`, done: has('rack'), act: ['Regale wählen', () => { setLeftTab('cat'); scrollCat('Regale'); }] },
    { t: 'Flurförderzeuge', d: `Fahrzeuge platzieren – daraus ergeben sich die nötigen Gangbreiten.${setup.vehicles ? ' Gewählt: ' + setup.vehicles.map(k => VEHICLE_TYPES[k].label).join(', ') + '.' : ''}`, done: has('vehicle'), act: ['Fahrzeuge wählen', () => { setLeftTab('cat'); scrollCat('Flurförderzeuge'); }] },
    { t: 'Gebäude & Sicherheit', d: 'Türen und Notausgänge an die Wände setzen, Flucht-, Fuß- und Fahrwege zeichnen, Anfahrschutz, Feuerlöscher und Erste Hilfe platzieren. Die Prüfung misst die Fluchtweglängen.', done: objects.some(o => o.info.kind === 'door' && o.info.exit) && objects.some(o => o.info.kind === 'path' && o.params.kind === 'Fluchtweg'), act: ['Gebäude & Sicherheit', () => { setLeftTab('cat'); scrollCat('Gebäude & Sicherheit'); }] },
    { t: 'Materialfluss aufzeichnen', d: 'Wege vom Wareneingang über Lager und Kommissionierung zum Warenausgang einzeichnen, Mengen eintragen.', done: has('flow'), act: ['Materialfluss zeichnen', startFlow] },
    { t: 'Kommissionierung (optional)', d: picking && picking.on ? `${STRAT.org.opts[picking.org].l} · ${STRAT.routing.opts[picking.routing].l} · ${STRAT.tech.opts[picking.tech].l}` : 'Kommissionierprinzip, Organisationsform, Wegstrategie, Lagerplatzvergabe und Technik wählen und auf dem Layout vergleichen.', done: !!(picking && picking.on), act: ['Kommissionierung', openPicking] },
    { t: 'Prüfen', d: errs ? `${errs} Fehler in der Prüfung unten – bitte beheben.` : 'Keine Fehler in der Prüfung. Hinweise unten beachten.', done: has('rack') && errs === 0, act: null },
    { t: 'Präsentieren', d: 'Bilder, Videos, Planbericht mit Draufsicht und Stückliste erzeugen.', done: false, act: ['Ausgaben', () => $('#bOut').click()] },
  ];
}
function renderGuide() {
  if (leftTab !== 'guide') return;
  const el = $('#tab-guide'); if (!el) return;
  if (!projectOpen) { el.innerHTML = '<p class="muted">Kein Projekt geöffnet.</p>'; return; }
  const steps = guideSteps(), next = steps.findIndex(s => !s.done);
  const done = steps.filter(s => s.done).length;
  el.innerHTML = `<div class="gHead"><b>${esc($('#projName').value)}</b>${setup.customer ? `<small>${esc(setup.customer)}</small>` : ''}<div class="bar"><i style="width:${Math.round(done / steps.length * 100)}%"></i></div><small>${done} von ${steps.length} Schritten erledigt</small></div>
    <ol class="guide">${steps.map((s, i) => `<li class="${s.done ? 'done' : ''} ${i === next ? 'next' : ''}"><div class="gt"><i>${s.done ? '✓' : i + 1}</i><b>${s.t}</b></div><p>${s.d}</p>${s.act ? `<button data-i="${i}" class="${i === next ? 'accent' : ''}">${s.act[0]}</button>` : ''}</li>`).join('')}</ol>`;
  el.querySelectorAll('button[data-i]').forEach(b => b.onclick = () => steps[+b.dataset.i].act[1]());
}
function scrollCat(label) { setTimeout(() => { const g = [...document.querySelectorAll('#catalog .gl')].find(x => x.textContent === label); if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); }

// freien Platz in Blickrichtung suchen
function freeSpot(type, opt = {}) {
  const t = opt.at || orbit.target.clone(), rotY = opt.rotY || 0;
  const tmp = { info: opt.info || CATALOG[type].build(CATALOG[type].defaults, 1).info, rotY };
  const hall = objects.find(o => o.type === 'hall'), hp = hall && opt.inHall ? hall.info.poly.map(q => ({ x: q.x + hall.x, z: q.z + hall.z })) : null;
  const soft = o => opt.soft && ['zone', 'flow', 'path'].includes(o.info.kind || o.type);
  for (let r = 0; r < 60; r += opt.step || 1) for (let a = 0; a < 16; a++) {
    const x = Math.round((t.x + r * Math.cos(a * Math.PI / 8)) * 2) / 2, z = Math.round((t.z + r * Math.sin(a * Math.PI / 8)) * 2) / 2;
    tmp.x = x; tmp.z = z; const R = rect(tmp);
    if (hp && ![[R.x0, R.z0], [R.x1, R.z0], [R.x1, R.z1], [R.x0, R.z1]].every(([px, pz]) => pointInPoly(px, pz, hp))) continue;
    const hit = objects.some(o => o.type !== 'hall' && o !== opt.self && !soft(o) && (() => { const q = rect(o); return Math.min(R.x1, q.x1) - Math.max(R.x0, q.x0) > -0.5 && Math.min(R.z1, q.z1) - Math.max(R.z0, q.z0) > -0.5; })());
    if (!hit) return { x, z };
  }
  return { x: t.x, z: t.z };
}

function field(key, label, type, a, b, step, val) {
  if (key === '#') return `<div class="grp">${label}</div>`;
  const id = 'p_' + key;
  if (type === 'bool') return `<div class="f"><label for="${id}">${label}</label><input type="checkbox" id="${id}" data-k="${key}" ${val ? 'checked' : ''}></div>`;
  if (type === 'sel') return `<div class="f"><label for="${id}">${label}</label><select id="${id}" data-k="${key}">${a.map(o => `<option ${o === val ? 'selected' : ''}>${o}</option>`).join('')}</select></div>`;
  if (type === 'text') return `<div class="f wide"><label for="${id}">${label}</label><input type="text" id="${id}" data-k="${key}" value="${esc(val ?? '')}"></div>`;
  if (type === 'color') return `<div class="f"><label for="${id}">${label}</label><input type="color" id="${id}" data-k="${key}" value="${val}"></div>`;
  return `<div class="f"><label for="${id}">${label}</label><input type="number" id="${id}" data-k="${key}" data-t="${type}" min="${a}" max="${b}" step="${type === 'int' ? 1 : step}" value="${val}"></div>`;
}
function renderProps() {
  if (selSet.size > 1) { renderMultiProps(); return; }
  const o = selected(); const el = $('#props');
  if (!o) { el.innerHTML = `<p class="muted">Objekt anklicken oder aus dem Katalog links in die Ansicht ziehen.</p>${HELP}`; return; }
  const c = CATALOG[o.type]; const inf = o.info;
  let facts = '';
  if (inf.kind === 'rack') {
    facts = `Grundfläche ${f2(inf.footprint.w)} × ${f2(inf.footprint.d)} m · Höhe ${f2(inf.height)} m`;
    if (inf.places) facts += `<br><b>${inf.places}</b> Palettenstellplätze · ${inf.frames} Rahmen · ${inf.beamPairs} Traversenpaare<br>Oberste Ebene: ${f2(inf.topLevel)} m`;
    if (inf.shelves) facts += `<br><b>${inf.shelves}</b> Fachböden`;
    if (inf.armPairs) facts += `<br><b>${inf.armPairs}</b> Kragarm-Ebenen (Seiten)`;
  } else if (inf.kind === 'vehicle') facts = `Länge inkl. Gabel ≈ ${f2(inf.footprint.w)} m · Breite ${f2(inf.footprint.d)} m<br>Richtwerte – bitte mit Herstellerdatenblatt abgleichen.`;
  else if (o.type === 'hall') facts = `Fläche ${Math.round(inf.area)} m² · ${inf.columns.length} Stützen`;
  el.innerHTML = `<h2>${esc(c.label)}</h2><div class="sub">${o.type === 'hall' ? 'Gebäude' : 'Ziehen zum Verschieben · R drehen · Pfeiltasten feinjustieren'}</div>
    <div class="f"><label>Name</label><input type="text" id="pName" value="${esc(o.name)}"></div>
    ${c.schema.map(s => field(s[0], s[1], s[2], s[3], s[4], s[5], o.params[s[0]])).join('')}
    ${lengthField(o)}
    ${o.type === 'flow' ? `<div class="f wide"><label>Flurförderzeug</label><select id="pVeh"><option value="">– keins –</option>${objects.filter(v => v.info.kind === 'vehicle').map(v => `<option value="${v.id}" ${o.params.vehicle === v.id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></div>
      <div class="btns"><button id="bFlowRedo">Weg neu zeichnen</button><button id="bFlowRev">Richtung umkehren</button></div>` : ''}
    <div class="grp">Lage</div><div><div class="f"><label>Position X [m]</label><input type="number" id="pX" step="0.05" value="${o.x.toFixed(2)}"></div>
    <div class="f"><label>Position Z [m]</label><input type="number" id="pZ" step="0.05" value="${o.z.toFixed(2)}"></div>
    <div class="f"><label>Drehung [°]</label><input type="number" id="pR" step="1" value="${Math.round(o.rotY * 180 / Math.PI)}"></div>
    ${o.type !== 'hall' ? `<div class="btns"><button id="bRot">⟳ 90°</button><button id="bCopy" title="Kopieren (Strg+C), danach Einfügen an derselben Stelle (Strg+V)">Kopieren</button><button id="bPaste" title="An derselben Stelle einfügen (Strg+V)">Einfügen</button><button id="bDup" title="Kopie versetzt daneben (Strg+D)">Duplizieren</button><button id="bDel" class="danger">Löschen</button></div>` : ''}</div>
    ${inf.kind === 'vehicle' ? `<div class="sect"><b>Fahrauftrag</b><p class="muted">Route im Boden anklicken. Am Ziel fährt das Fahrzeug zum nächsten Regal, hebt auf die Einlagerhöhe, setzt die Palette ab und fährt zurück.</p>
      <div class="f"><label>Einlagerhöhe [m]</label><input type="number" id="pStore" step="0.1" min="0" value="${o.anim.storeHeight ?? ''}" placeholder="auto"></div>
      <div class="btns"><button id="bRoute" class="${routeEdit === o.id ? 'on' : ''}">${routeEdit === o.id ? 'Route fertig' : 'Route zeichnen'}</button><button id="bRouteClr">Route löschen</button><button id="bRun">▶ Abspielen</button></div>
      <div class="muted">${o.route.length} Wegpunkte</div></div>` : ''}
    ${o.type === 'hall' ? `<div class="sect"><b>Hallengrundriss</b><p class="muted">Rechteck über Länge/Breite oder frei als Polygon zeichnen. Beim Zeichnen wird an Punkten eines importierten DXF-Grundrisses gefangen.</p><div class="btns"><button id="bHallDraw">Umriss zeichnen</button>${o.params.shape === 'Polygon' ? '<button id="bHallRect">Zurück zu Rechteck</button>' : ''}</div>
      <b>Stützen</b><p class="muted">Das Raster erzeugt Stützen automatisch. Zum Verschieben, Löschen oder Ändern einzelner Stützen das Raster in Einzelstützen umwandeln; weitere Stützen gibt es im Katalog unter „Gebäude & Sicherheit“.</p>
      <div class="btns">${o.params.columns && o.info.columns.length ? '<button id="bColSplit">In Einzelstützen umwandeln</button>' : ''}</div></div>` : ''}
    ${o.type === 'path' ? `<div class="btns"><button id="bPathRedo">Weg neu zeichnen</button></div>` : ''}
    <div class="sect info" id="pFacts">${factsHTML(o)}</div>`;
  $('#pName').onchange = e => { o.name = e.target.value; commit('Name'); };
  // Werte wirken sofort (Zahlen nach kurzer Pause), ohne dass das Feld den Fokus verliert
  el.querySelectorAll('[data-k]').forEach(inp => {
    const apply = (final) => {
      const k = inp.dataset.k; let v;
      if (inp.type === 'checkbox') v = inp.checked;
      else if (inp.type === 'number') { v = parseFloat(String(inp.value).replace(',', '.')); if (isNaN(v)) return; v = Math.min(+inp.max, Math.max(+inp.min, v)); if (inp.dataset.t === 'int') v = Math.round(v); if (final) inp.value = v; }
      else v = inp.value;
      if (o.params[k] === v) return;
      o.params[k] = v; rebuildKeepUI(o); clearTimeout(commitT); commitT = setTimeout(() => commit('Parameter'), 600);
    };
    let t = null;
    if (inp.type === 'number') {
      inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => apply(false), 250); });
      inp.addEventListener('change', () => { clearTimeout(t); apply(true); });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { inp.blur(); } if (e.key === 'Escape') { inp.value = o.params[inp.dataset.k]; inp.blur(); } });
      inp.addEventListener('wheel', e => { if (document.activeElement !== inp) return; e.preventDefault(); e.deltaY < 0 ? inp.stepUp() : inp.stepDown(); clearTimeout(t); apply(true); }, { passive: false });
    } else inp.addEventListener(inp.type === 'color' ? 'input' : 'change', () => apply(true));
  });
  if ($('#pVeh')) $('#pVeh').onchange = e => { o.params.vehicle = e.target.value; rebuildKeepUI(o); commit('Materialfluss'); };
  if ($('#bFlowRev')) $('#bFlowRev').onclick = () => { o.params.pts.reverse(); rebuildKeepUI(o); commit('Materialfluss'); };
  if ($('#bFlowRedo')) $('#bFlowRedo').onclick = () => { removeObject(o); commit('Materialfluss'); startFlow(); };
  if ($('#pLen')) $('#pLen').onchange = e => { const L = parseFloat(String(e.target.value).replace(',', '.')); if (isNaN(L)) return; setLength(o, L); rebuildKeepUI(o); commit('Länge'); renderProps(); };
  const pos = () => { o.x = parseFloat($('#pX').value) || 0; o.z = parseFloat($('#pZ').value) || 0; o.rotY = (parseFloat($('#pR').value) || 0) * Math.PI / 180; o.group.position.set(o.x, 0, o.z); o.group.rotation.y = o.rotY; drawRoute(o); updateSelBox(); commit('Position'); };
  $('#pX').onchange = pos; $('#pZ').onchange = pos; $('#pR').onchange = pos;
  if ($('#bHallDraw')) $('#bHallDraw').onclick = () => startHall(o);
  if ($('#bColSplit')) $('#bColSplit').onclick = () => {
    const cols = o.info.columns.slice(); o.params.columns = false; build(o);
    cols.forEach((c, i) => addObject('column', { name: `Stütze ${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 26) + 1}`, x: o.x + c.x, z: o.z + c.z, params: { section: 'Beton 50 × 50 cm', height: 0, protection: !c.edge } }));
    commit('Stützen'); select(o.id); toast(`${cols.length} Einzelstützen angelegt – jetzt einzeln verschieb- und löschbar.`, 4000);
  };
  if ($('#bPathRedo')) $('#bPathRedo').onclick = () => { const prm = { kind: o.params.kind, width: o.params.width, signs: o.params.signs }; removeObject(o); commit('Weg'); startPath(prm); };
  if ($('#bHallRect')) $('#bHallRect').onclick = () => { o.params.shape = 'Rechteck'; build(o); select(o.id); commit('Halle'); };
  if ($('#bRot')) { $('#bRot').onclick = () => rotateSel(); $('#bDup').onclick = () => duplicateSel(); $('#bCopy').onclick = () => copySel(); $('#bPaste').onclick = () => pasteClip(); $('#bDel').onclick = () => deleteSel(); }
  if ($('#bRoute')) {
    $('#bRoute').onclick = () => { routeEdit = routeEdit === o.id ? null : o.id; setHint(); renderProps(); };
    $('#bRouteClr').onclick = () => { o.route = []; drawRoute(o); commit('Route'); renderProps(); };
    $('#bRun').onclick = () => playJobs([o]);
    $('#pStore').onchange = e => { const v = parseFloat(e.target.value); o.anim.storeHeight = isNaN(v) ? null : v; commit('Animation'); };
  }
}
let commitT = null;
const HELP = `<div class="info"><b>Bedienung</b><br>
  <b>Objekt ziehen</b> (linke Maus): verschieben, rastet an Nachbarregalen, Gangbreiten und Hallenwand ein · <b>Alt</b> = ohne Raster<br>
  <b>Mittlere Maus</b>: Ansicht schieben · <b>Shift + Mitte</b> oder <b>rechte Maus</b>: drehen · <b>Rad</b>: zoomen zum Mauszeiger<br>
  Linksziehen auf freier Fläche schiebt ebenfalls die Ansicht<br>
  <b>R</b> drehen 90° · <b>Pfeiltasten</b> 10 cm (Shift 1 m, Alt 1 cm) · <b>Entf</b> löschen · <b>Strg+D</b> duplizieren<br>
  <b>F</b> / Doppelklick: Objekt zeigen · <b>Pos1</b>: Gesamtansicht · <b>Strg+Z</b> rückgängig</div>`;
// Länge des Regals vorgeben → Anzahl Felder/Ständer wird berechnet
const UPRIGHT = { pallet: 0.1, shelf: 0.04, mobile: 0.1 };
function lengthField(o) {
  if (!(o.type in UPRIGHT) && o.type !== 'cantilever') return '';
  return `<div class="f" title="Gewünschte Regallänge eingeben – Felder bzw. Ständer werden passend berechnet"><label>Länge vorgeben [m]</label><input type="number" id="pLen" step="0.1" value="${o.info.footprint.w.toFixed(2)}"></div>`;
}
function setLength(o, L) {
  const p = o.params;
  if (o.type === 'cantilever') p.columns = Math.max(2, Math.min(40, Math.floor(L / p.spacing) + 1));
  else { const uw = UPRIGHT[o.type], extra = o.type === 'pallet' && p.protection ? 0.3 : o.type === 'mobile' ? 0.8 : 0; p.bays = Math.max(1, Math.min(80, Math.floor((L - extra - uw) / (p.bayWidth + uw)))); }
}
// Objekt neu aufbauen, ohne das Eigenschaften-Panel neu zu zeichnen (Fokus bleibt im Feld)
function rebuildKeepUI(o) {
  build(o);
  rebuildSelBox();
  const f = $('#pFacts'); if (f) f.innerHTML = factsHTML(o);
  if ($('#pLen') && document.activeElement !== $('#pLen')) $('#pLen').value = o.info.footprint.w.toFixed(2);
  renderList(); scheduleAnalyse(); fitShadow(); invalidate();
}
function factsHTML(o) {
  const inf = o.info; let facts = '';
  if (inf.kind === 'rack') {
    facts = `Grundfläche ${f2(inf.footprint.w)} × ${f2(inf.footprint.d)} m · Höhe ${f2(inf.height)} m`;
    if (inf.places) facts += `<br><b>${inf.places}</b> Palettenstellplätze · ${inf.frames} Rahmen · ${inf.beamPairs} Traversenpaare<br>Oberste Ebene: ${f2(inf.topLevel)} m`;
    if (inf.shelves) facts += `<br><b>${inf.shelves}</b> Fachböden`;
    if (inf.armPairs) facts += `<br><b>${inf.armPairs}</b> Kragarm-Ebenen (Seiten)`;
  } else if (inf.kind === 'vehicle') facts = `Länge inkl. Gabel ≈ ${f2(inf.footprint.w)} m · Breite ${f2(inf.footprint.d)} m<br>Richtwerte – bitte mit Herstellerdatenblatt abgleichen.`;
  else if (o.type === 'hall') facts = `Fläche ${Math.round(inf.area)} m² · ${inf.columns.length} Stützen${inf.floorHeight ? ` · Hallenboden ${f2(inf.floorHeight)} m über Hof` : ''}`;
  else if (inf.kind === 'flow') { const s = flowStats(o); facts = `Weglänge <b>${f2(s.L)} m</b><br>Fahrstrecke (hin + zurück): <b>${f2(s.km)} km/Tag</b><br>Fahrzeit ≈ <b>${f2(s.hours)} h/Tag</b>${s.v ? ` mit ${esc(s.v.name)}` : ''}<br><small>inkl. 40 s Lastaufnahme/-abgabe je Spiel, 60 % der Fahrgeschwindigkeit</small>`; }
  else if (inf.kind === 'path') facts = `${esc(o.params.kind)} · Länge ${f2(inf.length)} m · Breite ${f2(o.params.width)} m`;
  else if (inf.kind === 'door') facts = `${esc(o.params.kind)} · lichte Breite ${f2(o.params.width)} m${inf.exit ? ' · <b>Ausgang ins Freie</b>' : ''}<br>Rastet beim Ziehen an der Hallenwand oder an einer Innenwand ein – die Innenwand erhält automatisch eine Öffnung. Notausgänge müssen in Fluchtrichtung aufschlagen.`;
  else if (inf.structure === 'mezzanine') facts = `${inf.rackSupported ? 'Regalbühne' : 'Lagerbühne'} · ${inf.floors} begehbare Ebene(n) · ${Math.round(inf.area)} m² Nutzfläche · ${inf.shelves} Fachböden<br>Max. ${inf.load} kg/m² · ${inf.stairs} Treppe(n) · weiteste Stelle bis Treppe ${f2(inf.escapeFar)} m`;
  else if (inf.kind === 'gate') facts = `${esc(o.params.kind)} · ${esc(o.params.role)} · ${f2(o.params.width)} × ${f2(o.params.height)} m<br>Rastet beim Ziehen an der nächsten Hallenwand ein.`;
  else if (inf.kind === 'zone') facts = `Fläche ${f2(o.params.width * o.params.depth)} m²`;
  return facts;
}
function fillPosFields(o) { if ($('#pX')) { $('#pX').value = o.x.toFixed(2); $('#pZ').value = o.z.toFixed(2); } }
function rotateSel() {
  if (!placing && selSet.size > 1) { rotateGroup(); return; }
  const o = placing || selected(); if (!o || o.type === 'hall') return;
  o.rotY = Math.round((o.rotY + Math.PI / 2) / (Math.PI / 2)) * Math.PI / 2 % (2 * Math.PI); o.group.rotation.y = o.rotY;
  if (o === placing) { movePlacing(); return; }
  updateSelBox(); drawRoute(o); commit('Drehen'); renderProps();
}
function duplicateSel() {
  if (selSet.size > 1) { duplicateGroup(); return; }
  const o = selected(); if (!o || o.type === 'hall') return;
  const R = rect(o); const along = R.along === 'x';
  const n = addObject(o.type, { params: JSON.parse(JSON.stringify(o.params)), x: along ? o.x : o.x + (R.x1 - R.x0) + 3, z: along ? o.z + (R.z1 - R.z0) + 3 : o.z, rotY: o.rotY });
  commit('Duplizieren'); select(n.id);
}
// Kopieren / Ausschneiden / Einfügen (an derselben Stelle) – auch zwischen Projekten
let clip = null;
try { clip = JSON.parse(localStorage.getItem('lager3d-clip') || 'null'); } catch (e) { clip = null; }
function copySel(cut = false) {
  const list = (selSet.size > 1 ? selObjs() : [selected()]).filter(o => o && o.type !== 'hall');
  if (!list.length) { toast('Nichts ausgewählt – Objekt anklicken, dann Strg+C'); return; }
  clip = list.map(o => ({ type: o.type, params: JSON.parse(JSON.stringify(o.params)), x: o.x, z: o.z, rotY: o.rotY, route: JSON.parse(JSON.stringify(o.route || [])), anim: { ...o.anim } }));
  try { localStorage.setItem('lager3d-clip', JSON.stringify(clip)); } catch (e) { /* nur in dieser Sitzung */ }
  if (cut) { list.forEach(removeObject); selSet.clear(); commit('Ausschneiden'); select(null); toast(`${list.length} Objekt(e) ausgeschnitten – Strg+V fügt sie an derselben Stelle wieder ein`); }
  else toast(`${list.length} Objekt(e) kopiert – Strg+V fügt die Kopie an derselben Stelle ein`);
}
function pasteClip() {
  if (!clip || !clip.length) { toast('Zwischenablage leer – zuerst ein Objekt mit Strg+C kopieren'); return; }
  const ids = clip.filter(c => CATALOG[c.type] && c.type !== 'hall').map(c => addObject(c.type, { params: JSON.parse(JSON.stringify(c.params)), x: c.x, z: c.z, rotY: c.rotY, route: JSON.parse(JSON.stringify(c.route || [])), anim: { ...c.anim } }).id);
  commit('Einfügen'); if (ids.length > 1) selectMany(ids); else select(ids[0]);
  toast(`${ids.length} Objekt(e) an derselben Stelle eingefügt – jetzt ziehen oder mit den Pfeiltasten verschieben`, 4000);
}
// Bearbeiten-Menü der Desktop-App: in Eingabefeldern Text, sonst Objekte
function editCmd(cmd) {
  const a = document.activeElement;
  if (a && a.matches && a.matches('input, textarea, select')) { document.execCommand(cmd); return; }
  if (cmd === 'copy') copySel(); else if (cmd === 'cut') copySel(true); else if (cmd === 'paste') pasteClip();
}
function deleteSel() {
  if (selSet.size > 1) { const list = selObjs().filter(o => o.type !== 'hall'); list.forEach(removeObject); selSet.clear(); commit('Löschen'); select(null); toast(`${list.length} Objekte gelöscht – Strg+Z macht es rückgängig`); return; }
  const o = selected(); if (!o) return; if (o.type === 'hall' && !confirm('Halle wirklich löschen?')) return; removeObject(o); commit('Löschen'); }

function refreshAll() { syncWalls(); invalidate(); if (picking && picking.show) { clearTimeout(refreshAll.pt); refreshAll.pt = setTimeout(refreshPickOverlay, 300); } renderList(); renderGuide(); if ($('#props').contains(document.activeElement) && selected()) { const f = $('#pFacts'); if (f) f.innerHTML = factsHTML(selected()); } else renderProps(); runAnalyse(); fitShadow(); updateSelBox(); }

// ================================================================ Prüfung & Kennzahlen
let anaTimer = null;
function scheduleAnalyse() { clearTimeout(anaTimer); anaTimer = setTimeout(runAnalyse, 120); }
function runAnalyse() {
  const { msgs, kpi } = analyseAll();
  const order = { err: 0, warn: 1, ok: 2, info: 3 }; msgs.sort((a, b) => order[a.level] - order[b.level]);
  $('#checks').innerHTML = msgs.length ? msgs.map(m => `<li class="${m.level}">${esc(m.text)}</li>`).join('') : '<li class="warn">Noch nichts zu prüfen – Regale und Fahrzeuge hinzufügen.</li>';
  const ne = msgs.filter(m => m.level === 'err').length, nw = msgs.filter(m => m.level === 'warn').length;
  $('#checkSummary').innerHTML = `<span style="color:var(--err)">${ne} Fehler</span> · <span style="color:var(--warn)">${nw} Hinweise</span>`;
  $('#kpi').innerHTML = [
    [kpi.palletPlaces.toLocaleString('de-DE'), 'Palettenstellplätze'], [kpi.shelves.toLocaleString('de-DE'), 'Fachböden'],
    kpi.usable < kpi.palletPlaces - 0.5 ? [Math.round(kpi.usable).toLocaleString('de-DE'), `nutzbar (${strategy.mode}, Kanalverlust)`] : [kpi.armPairs, 'Kragarm-Ebenen'], [kpi.vehicles, 'Flurförderzeuge'],
    [kpi.hallArea ? Math.round(kpi.hallArea).toLocaleString('de-DE') + ' m²' : '–', 'Hallenfläche'],
    [kpi.hallArea ? f2(kpi.placesPerM2) : '–', 'Stellplätze je m²'],
    [kpi.gates, 'Tore / Rampen'], [kpi.flowKm ? f2(kpi.flowKm) + ' km' : '–', 'Transportweg je Tag'],
  ].map(([v, l]) => `<div class="k"><b>${v}</b><span>${l}</span></div>`).join('');
}

// Schatten-Kamera an Planausdehnung anpassen
function fitShadow() {
  const box = new THREE.Box3();
  objects.forEach(o => box.expandByObject(o.group));
  if (box.isEmpty()) box.set(new THREE.Vector3(-20, 0, -20), new THREE.Vector3(20, 10, 20));
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const r = Math.max(s.x, s.z) * 0.6 + 5;
  sun.position.set(c.x - r * 0.55, Math.max(40, s.y * 4), c.z + r * 0.8); sun.target.position.copy(c);
  const sc = sun.shadow.camera; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 400; sc.updateProjectionMatrix();
}

// ================================================================ Maus: Auswahl, Ziehen, Platzieren, Routen
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let downAt = null, routeEdit = null, drag = null, placing = null, hoverId = null, hoverBox = null, spaceDown = false;
function setRay(e) { const r = canvas.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera); }
function floorAt(e) { setRay(e); return ray.ray.intersectPlane(FLOOR, new THREE.Vector3()); }
// Treffer auf ein Objekt (Halle nur über Wände/Stützen, nie über den Boden)
function pickObject(e) {
  setRay(e);
  const hits = ray.intersectObjects(objects.filter(o => o !== placing).map(o => o.group), true).filter(h => !h.object.userData.isFloor && h.object.visible);
  const pri = h => { const o = byId(h.object.userData.objId); return !o ? 9 : o.type === 'hall' ? 3 : (o.info.kind === 'zone' || o.info.kind === 'flow' || o.info.kind === 'path') ? 2 : 1; };
  const h = hits.slice().sort((p, q) => pri(p) - pri(q) || p.distance - q.distance)[0];
  return h ? byId(h.object.userData.objId) : null;
}
// Linksziehen auf freier Fläche → Ansicht schieben (vor OrbitControls entscheiden)
$('#view').addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target !== canvas) return;
  const busy = hallEdit || routeEdit || placing || flowEdit;
  const o = busy ? null : pickObject(e);
  const empty = !busy && (!o || o.type === 'hall');
  orbit.mouseButtons.LEFT = (empty && !e.shiftKey && !e.ctrlKey) || spaceDown ? THREE.MOUSE.PAN : NONE;
  if (empty && (e.shiftKey || e.ctrlKey) && !spaceDown) boxSel = { x0: e.clientX, y0: e.clientY, add: e.ctrlKey || e.shiftKey, el: null };
}, true);
// Rahmenauswahl (Shift oder Strg + Ziehen auf freier Fläche)
let boxSel = null;
function updateBoxSel(e) {
  const vr = $('#view').getBoundingClientRect();
  if (!boxSel.el) { boxSel.el = document.createElement('div'); boxSel.el.id = 'boxSel'; $('#view').appendChild(boxSel.el); }
  const x0 = Math.min(boxSel.x0, e.clientX), x1 = Math.max(boxSel.x0, e.clientX), y0 = Math.min(boxSel.y0, e.clientY), y1 = Math.max(boxSel.y0, e.clientY);
  Object.assign(boxSel.el.style, { left: x0 - vr.left + 'px', top: y0 - vr.top + 'px', width: x1 - x0 + 'px', height: y1 - y0 + 'px' });
  boxSel.rect = { x0, x1, y0, y1 };
}
function finishBoxSel() {
  const b = boxSel; boxSel = null; if (b.el) b.el.remove(); if (!b.rect) return false;
  const r = canvas.getBoundingClientRect();
  const ids = objects.filter(o => o.type !== 'hall').filter(o => {
    const c = new THREE.Box3().setFromObject(o.group).getCenter(new THREE.Vector3()).project(camera);
    const x = r.left + (c.x + 1) / 2 * r.width, y = r.top + (1 - c.y) / 2 * r.height;
    return x >= b.rect.x0 && x <= b.rect.x1 && y >= b.rect.y0 && y <= b.rect.y1;
  }).map(o => o.id);
  selectMany(b.add ? [...new Set([...selSet, ...ids])] : ids);
  if (ids.length) toast(`${selSet.size} Objekte ausgewählt`);
  return true;
}

canvas.addEventListener('pointerdown', e => {
  downAt = [e.clientX, e.clientY];
  if (e.button !== 0 || spaceDown) return;
  if (placing) return;
  if (hallEdit || routeEdit || flowEdit) return;
  if (boxSel) { canvas.setPointerCapture(e.pointerId); return; }
  const o = pickObject(e);
  if (o && o.type !== 'hall') {
    if (e.ctrlKey || e.shiftKey) { select(o.id, true); drag = null; return; }  // Auswahl ergänzen/entfernen
    if (!selSet.has(o.id)) select(o.id);
    const p = floorAt(e); if (!p) return;
    const group = selSet.size > 1 ? selObjs().filter(q => q.type !== 'hall') : [o];
    drag = { o, offX: p.x - o.x, offZ: p.z - o.z, x0: o.x, z0: o.z, moved: false, group: group.map(q => ({ q, x: q.x, z: q.z })) };
    canvas.setPointerCapture(e.pointerId);
  }
});
canvas.addEventListener('pointermove', e => {
  if (drag) {
    const p = floorAt(e); if (!p) return;
    if (!drag.moved && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4) return;
    drag.moved = true; canvas.style.cursor = 'grabbing';
    const s = snapPos(drag.o, p.x - drag.offX, p.z - drag.offZ, e.altKey);
    if (drag.group.length > 1) { // ganze Gruppe um denselben Versatz verschieben
      const dx = s.x - drag.x0, dz = s.z - drag.z0;
      for (const g2 of drag.group) moveObj(g2.q, Math.round((g2.x + dx) * 100) / 100, Math.round((g2.z + dz) * 100) / 100);
    } else moveObj(drag.o, s.x, s.z, s.rot);
    if (drag.o.type === 'door' || drag.group.some(g2 => g2.q.type === 'door')) syncWalls(true);
    showGuides(drag.o, s);
    return;
  }
  if (boxSel) { if (e.buttons & 1) updateBoxSel(e); return; }
  if (placing) { lastPtr = e; movePlacing(e); return; }
  if (flowEdit) { flowCursor = flowSnap(floorAt(e)); drawFlowPreview(); return; }
  if (hallEdit || routeEdit || e.buttons) return;
  const o = pickObject(e);
  setHover(o && o.type !== 'hall' && o.id !== selId ? o : null);
  canvas.style.cursor = o && o.type !== 'hall' ? 'grab' : 'default';
});
canvas.addEventListener('pointerup', e => {
  if (boxSel) { if (finishBoxSel()) return; }
  if (drag) {
    const d = drag; drag = null; canvas.style.cursor = ''; clearGuides();
    if (d.moved) { commit('Verschieben'); fillPosFields(d.o); }
    if (!d.moved && selSet.size > 1 && !(e.ctrlKey || e.shiftKey)) select(d.o.id); // Klick ohne Ziehen: nur dieses Objekt
    return;
  }
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4 || e.button !== 0) return;
  if (placing) { finishPlacing(e.shiftKey); return; }
  setRay(e);
  if (hallEdit) { hallClick(e); return; }
  if (flowEdit) { flowClick(e); return; }
  if (routeEdit) {
    const p = ray.ray.intersectPlane(FLOOR, new THREE.Vector3());
    const o = byId(routeEdit); if (p && o) { o.route.push({ x: +p.x.toFixed(2), z: +p.z.toFixed(2) }); drawRoute(o); commit('Route'); renderProps(); }
    return;
  }
  if (e.ctrlKey || e.shiftKey) return; // Mehrfachauswahl wurde schon beim Drücken geändert
  const o = pickObject(e);
  select(o ? o.id : null);
});
canvas.addEventListener('pointerleave', () => setHover(null));
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('dblclick', e => { const o = pickObject(e); if (o) { select(o.id); focusOn(o); } });

function moveObj(o, x, z, rot) {
  if (o.type === 'wall' && (rot === undefined || rot === null)) { // Türen in der Wand wandern mit
    const dx = x - o.x, dz = z - o.z; if (dx || dz) for (const { d } of wallDoors(o)) { d.x += dx; d.z += dz; d.group.position.set(d.x, 0, d.z); }
  }
  o.x = x; o.z = z; o.group.position.set(x, 0, z);
  if (rot !== undefined && rot !== null) { o.rotY = rot; o.group.rotation.y = rot; }
  drawRoute(o); updateSelBox(); scheduleAnalyse(); fillPosFields(o); invalidate();
}
function setHover(o) {
  if ((o ? o.id : null) === hoverId) return;
  hoverId = o ? o.id : null;
  if (hoverBox) { scene.remove(hoverBox); hoverBox.geometry.dispose(); hoverBox = null; }
  if (o) { hoverBox = new THREE.BoxHelper(o.group, 0x9fc3ff); hoverBox.material.transparent = true; hoverBox.material.opacity = 0.6; hoverBox.material.depthTest = false; hoverBox.renderOrder = 9; scene.add(hoverBox); }
  invalidate();
}

// ---------------------------------------------------------------- Einrasten
// Kanten an Nachbarobjekten und Hallenwand ausrichten, Gänge auf die Arbeitsgangbreite der Fahrzeuge im Plan
function snapPos(o, x, z, free) {
  if (o.type === 'gate' || o.type === 'door') return snapGate(o, x, z, free);
  if (o.type === 'flow' || o.type === 'path') return { x: Math.round(x * 20) / 20, z: Math.round(z * 20) / 20, gx: [], gz: [] };
  if (free) return { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, gx: [], gz: [] };
  x = Math.round(x * 20) / 20; z = Math.round(z * 20) / 20;
  const tol = Math.max(0.12, Math.min(0.6, camDist() * 0.006));
  const R = rect({ ...o, x, z });
  const others = objects.filter(q => q !== o && q !== placing && ['rack', 'vehicle', 'zone', 'station', 'conveyor'].includes(q.info.kind));
  const aisles = [...new Set(objects.filter(q => q.info.kind === 'vehicle').map(q => +q.params.ast))];
  if (o.info.manual || o.info.kind !== 'rack') aisles.push(rules.manualAisleMin);
  const cx = [], cz = []; // Kandidaten {d: Verschiebung, at: Weltkoordinate der Führungslinie, label}
  for (const q of others) {
    const Q = rect(q);
    const ovZ = Math.min(R.z1, Q.z1) - Math.max(R.z0, Q.z0), ovX = Math.min(R.x1, Q.x1) - Math.max(R.x0, Q.x0);
    // Kanten bündig (Anfang/Ende einer Regalzeile)
    for (const [a, b] of [[R.x0, Q.x0], [R.x1, Q.x1], [R.x0, Q.x1], [R.x1, Q.x0]]) cx.push({ d: b - a, at: b });
    for (const [a, b] of [[R.z0, Q.z0], [R.z1, Q.z1], [R.z0, Q.z1], [R.z1, Q.z0]]) cz.push({ d: b - a, at: b });
    // Gangbreite zu parallelen Nachbarn
    if (ovX > 0.3) for (const w of aisles) { cz.push({ d: (Q.z1 + w) - R.z0, at: Q.z1 + w, gap: w, from: Q.z1 }); cz.push({ d: (Q.z0 - w) - R.z1, at: Q.z0 - w, gap: w, from: Q.z0 }); }
    if (ovZ > 0.3) for (const w of aisles) { cx.push({ d: (Q.x1 + w) - R.x0, at: Q.x1 + w, gap: w, from: Q.x1 }); cx.push({ d: (Q.x0 - w) - R.x1, at: Q.x0 - w, gap: w, from: Q.x0 }); }
  }
  const hall = objects.find(q => q.type === 'hall');
  if (hall) { const H = rect(hall); for (const [a, b] of [[R.x0, H.x0], [R.x1, H.x1]]) cx.push({ d: b - a, at: b }); for (const [a, b] of [[R.z0, H.z0], [R.z1, H.z1]]) cz.push({ d: b - a, at: b }); }
  const best = list => list.filter(c => Math.abs(c.d) <= tol).sort((p, q) => Math.abs(p.d) - Math.abs(q.d) || (q.gap ? 1 : 0) - (p.gap ? 1 : 0))[0];
  const bx = best(cx), bz = best(cz);
  return { x: x + (bx ? bx.d : 0), z: z + (bz ? bz.d : 0), gx: bx ? [bx] : [], gz: bz ? [bz] : [] };
}
function camDist() { return camera.isOrthographicCamera ? (ortho.top - ortho.bottom) / ortho.zoom / 2 : persp.position.distanceTo(orbit.target); }

// Tore rasten auf der nächsten Hallenwand ein und drehen sich nach innen
function snapGate(o, x, z, free) {
  const hall = objects.find(q => q.type === 'hall'); if (!hall) return { x, z, gx: [], gz: [] };
  const poly = hall.info.poly.map(q => ({ x: q.x + hall.x, z: q.z + hall.z }));
  let area2 = 0; poly.forEach((a, i) => { const c = poly[(i + 1) % poly.length]; area2 += a.x * c.z - c.x * a.z; });
  const sgn = Math.sign(area2) || 1;
  let best = null;
  poly.forEach((a, i) => {
    const c = poly[(i + 1) % poly.length], dx = c.x - a.x, dz = c.z - a.z, L2 = dx * dx + dz * dz || 1, L = Math.sqrt(L2);
    let t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
    const half = (o.params.width / 2 + 0.3) / L; t = Math.max(Math.min(half, 0.5), Math.min(1 - Math.min(half, 0.5), t));
    if (!free) t = Math.round(t * L * 10) / 10 / L;
    const px = a.x + t * dx, pz = a.z + t * dz, d = Math.hypot(px - x, pz - z);
    if (!best || d < best.d) { const nx = -dz / L * sgn, nz = dx / L * sgn; best = { d, x: px + nx * 0.02, z: pz + nz * 0.02, rot: Math.atan2(nx, nz) }; }
  });
  if (o.type === 'door') for (const w of objects.filter(q => q.type === 'wall')) { // Türen und Tore auch in Innenwände
    const c = Math.cos(w.rotY), sn = Math.sin(w.rotY), L = +w.params.length, half = Math.min(L / 2, o.params.width / 2 + 0.1);
    const dx = x - w.x, dz = z - w.z; let t = dx * c - dz * sn; const side = dx * sn + dz * c;
    t = Math.max(-L / 2 + half, Math.min(L / 2 - half, t)); if (!free) t = Math.round(t * 10) / 10;
    const px = w.x + t * c, pz = w.z - t * sn, d = Math.hypot(px - x, pz - z);
    if (d < best.d && d < 3) best = { d, x: px, z: pz, rot: w.rotY + (side < 0 ? Math.PI : 0), wall: w };
  }
  return { x: best.x, z: best.z, rot: best.rot, gx: [], gz: [] };
}

// ---------------------------------------------------------------- Materialfluss zeichnen
let flowEdit = false, flowPts = [], flowCursor = null, flowPrev = null, lineMode = 'flow', lineParams = {};
function flowSnap(p) {
  if (!p) return null;
  // Fang: Mittelpunkte von Toren und Flächen, Stirnseiten von Regalen, Endpunkte anderer Flüsse
  let best = null, bd = Math.max(0.8, camDist() * 0.02);
  const cand = [];
  for (const o of objects) {
    if (o.info.kind === 'gate' || o.info.kind === 'door') { const n = { x: Math.sin(o.rotY), z: Math.cos(o.rotY) }; const d = o.info.kind === 'door' ? (lineParams.width || 1.2) / 2 + 0.05 : 1.5; cand.push({ x: o.x + n.x * d, z: o.z + n.z * d, what: o.name }); }
    if (o.info.kind === 'path') for (const q of o.params.pts) cand.push({ x: q.x + o.x, z: q.z + o.z, what: o.params.kind });
    if (o.info.kind === 'zone') cand.push({ x: o.x, z: o.z, what: o.params.label || o.params.kind });
    if (o.info.kind === 'rack') { const R = rect(o); const cx = (R.x0 + R.x1) / 2, cz = (R.z0 + R.z1) / 2; cand.push(R.along === 'x' ? { x: R.x0 - 1, z: cz, what: o.name } : { x: cx, z: R.z0 - 1, what: o.name }, R.along === 'x' ? { x: R.x1 + 1, z: cz, what: o.name } : { x: cx, z: R.z1 + 1, what: o.name }); }
    if (o.info.kind === 'flow') for (const q of [o.params.pts[0], o.params.pts[o.params.pts.length - 1]]) if (q) cand.push({ x: q.x + o.x, z: q.z + o.z, what: o.params.name });
  }
  for (const c of cand) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c; } }
  return best ? { x: +best.x.toFixed(2), z: +best.z.toFixed(2), what: best.what } : { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 };
}
function startFlow() { startLine('flow', {}); }
function startPath(params) { startLine('path', params); }
function lineLabel() { return lineMode === 'path' ? (lineParams.kind || 'Weg') : 'Materialfluss'; }
function startLine(mode, params) {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  cancelPlacing(); cancelHall(); routeEdit = null; select(null);
  lineMode = mode; lineParams = params || {};
  flowEdit = true; flowPts = []; flowCursor = null;
  setHint(`${lineLabel()}: Start und Wegpunkte auf den Boden klicken (fängt an Toren, Türen, Flächen und Regalen) · Shift = rechtwinklig · Rücktaste = Punkt zurück · Enter oder Doppelklick = fertig · Pfeiltasten oder Bildrand verschieben die Ansicht, +/− zoomt`);
  canvas.style.cursor = 'crosshair'; invalidate();
}
function flowClick(e) {
  const s = flowSnap(floorAt(e)); if (!s) return;
  const l0 = flowPts[flowPts.length - 1];
  if (e.shiftKey && l0 && !s.what) { if (Math.abs(s.x - l0.x) > Math.abs(s.z - l0.z)) s.z = l0.z; else s.x = l0.x; }
  const l = flowPts[flowPts.length - 1];
  if (l && Math.hypot(l.x - s.x, l.z - s.z) < 0.3) { finishFlow(); return; } // Doppelklick auf letzten Punkt
  flowPts.push(s); drawFlowPreview();
}
function drawFlowPreview() {
  if (flowPrev) { scene.remove(flowPrev); flowPrev.traverse(c => c.geometry && c.geometry.dispose()); flowPrev = null; }
  const pts = [...flowPts, ...(flowCursor ? [flowCursor] : [])];
  if (pts.length) {
    const g = new THREE.Group();
    if (pts.length > 1) { const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(q => new THREE.Vector3(q.x, 0.08, q.z))), new THREE.LineBasicMaterial({ color: 0xf08a24, depthTest: false })); ln.renderOrder = 12; g.add(ln); }
    const dm = new THREE.MeshBasicMaterial({ color: 0xf08a24, depthTest: false });
    pts.forEach((q, i) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(i === pts.length - 1 && flowCursor ? 0.18 : 0.28, 0.28, 0.02, 16), dm); d.position.set(q.x, 0.09, q.z); d.renderOrder = 12; g.add(d); });
    flowPrev = g; scene.add(g);
  }
  if (flowCursor && flowCursor.what) setHint(`${lineLabel()}: fängt an „${flowCursor.what}“ · Enter = fertig · Pfeiltasten verschieben die Ansicht`);
  invalidate();
}
function finishFlow() {
  const pts = flowPts.slice(); flowEdit = false; flowPts = []; flowCursor = null; drawFlowPreview(); canvas.style.cursor = ''; setHint();
  if (pts.length < 2) { if (pts.length) toast('Mindestens zwei Punkte setzen.'); return; }
  if (lineMode === 'path') {
    const k = lineParams.kind || 'Fluchtweg';
    const o = addObject('path', { params: { ...lineParams, kind: k, width: lineParams.width || PATH_KINDS[k].width, pts: pts.map(({ x, z }) => ({ x, z })) } });
    let n = 1; while (objects.some(q => q !== o && q.name === `${k} ${n}`)) n++; o.name = `${k} ${n}`;
    commit('Weg'); select(o.id); return;
  }
  const n = objects.filter(o => o.type === 'flow').length;
  const cols = ['#f08a24', '#2e7dd1', '#2e9e5b', '#8a5cc9', '#d63b2f', '#0f766e', '#c026d3'];
  const veh = objects.find(o => o.info.kind === 'vehicle');
  const o = addObject('flow', { name: `Materialfluss ${n + 1}`, params: { name: guessFlowName(pts), pts: pts.map(({ x, z }) => ({ x, z })), color: cols[n % cols.length], vehicle: veh ? veh.id : '' } });
  commit('Materialfluss'); select(o.id);
}
function guessFlowName(pts) {
  const a = pts[0].what || '', b = pts[pts.length - 1].what || '';
  if (/WE|Wareneingang/.test(a)) return b ? `Einlagerung → ${b}` : 'Einlagerung';
  if (/WA|Warenausgang/.test(b)) return a ? `${a} → Versand` : 'Auslagerung → Versand';
  return a && b ? `${a} → ${b}` : 'Materialfluss';
}
function flowStats(o) {
  const v = byId(o.params.vehicle), L = o.info.length, q = +o.params.qty || 0;
  const km = 2 * L * q / 1000, speed = v ? +v.params.speed : 2.0;
  return { L, km, hours: km * 1000 / Math.max(0.3, speed * 0.6) / 3600 + q * 40 / 3600, v }; // mittlere Fahrgeschwindigkeit ~60 % + 40 s je Spiel
}

// ---------------------------------------------------------------- Führungslinien und Live-Abstände
let guideObj = null;
const measureLayer = document.createElement('div'); measureLayer.id = 'measure'; $('#view').appendChild(measureLayer);
function clearGuides() { if (guideObj) { scene.remove(guideObj); guideObj.geometry.dispose(); guideObj = null; } measureLayer.innerHTML = ''; invalidate(); }
function showGuides(o, s) {
  clearGuides();
  const R = rect(o), pts = [], L = 400;
  s.gx.forEach(g => pts.push(g.at, 0.03, R.z0 - L, g.at, 0.03, R.z1 + L));
  s.gz.forEach(g => pts.push(R.x0 - L, 0.03, g.at, R.x1 + L, 0.03, g.at));
  // Abstände zu den nächsten Nachbarn in allen vier Richtungen
  const labels = [];
  const others = objects.filter(q => q !== o && ['rack', 'vehicle', 'zone', 'station', 'conveyor'].includes(q.info.kind));
  const hall = objects.find(q => q.type === 'hall'), H = hall ? rect(hall) : null;
  const near = (dir) => {
    let best = null;
    for (const q of others) {
      const Q = rect(q);
      const ov = dir === 'x+' || dir === 'x-' ? Math.min(R.z1, Q.z1) - Math.max(R.z0, Q.z0) : Math.min(R.x1, Q.x1) - Math.max(R.x0, Q.x0);
      if (ov < 0.1) continue;
      const gap = dir === 'x+' ? Q.x0 - R.x1 : dir === 'x-' ? R.x0 - Q.x1 : dir === 'z+' ? Q.z0 - R.z1 : R.z0 - Q.z1;
      if (gap < -0.01) continue;
      if (!best || gap < best.gap) best = { gap, Q };
    }
    if (!best && H) { const gap = dir === 'x+' ? H.x1 - R.x1 : dir === 'x-' ? R.x0 - H.x0 : dir === 'z+' ? H.z1 - R.z1 : R.z0 - H.z0; if (gap >= 0) best = { gap, wall: true }; }
    return best;
  };
  const cxm = (R.x0 + R.x1) / 2, czm = (R.z0 + R.z1) / 2;
  for (const dir of ['x+', 'x-', 'z+', 'z-']) {
    const n = near(dir); if (!n || n.gap > 30) continue;
    let a, b;
    if (dir === 'x+') { a = [R.x1, czm]; b = [R.x1 + n.gap, czm]; } else if (dir === 'x-') { a = [R.x0, czm]; b = [R.x0 - n.gap, czm]; }
    else if (dir === 'z+') { a = [cxm, R.z1]; b = [cxm, R.z1 + n.gap]; } else { a = [cxm, R.z0]; b = [cxm, R.z0 - n.gap]; }
    pts.push(a[0], 0.05, a[1], b[0], 0.05, b[1]);
    const ok = n.wall ? null : objects.filter(v => v.info.kind === 'vehicle').some(v => Math.abs(v.params.ast - n.gap) < 0.005);
    labels.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, t: `${f2(n.gap)} m${n.wall ? ' zur Wand' : ''}`, ok });
  }
  if (pts.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    guideObj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf08a24, depthTest: false, transparent: true, opacity: 0.9 }));
    guideObj.renderOrder = 11; scene.add(guideObj);
  }
  const r = canvas.getBoundingClientRect(), vr = $('#view').getBoundingClientRect();
  measureLayer.innerHTML = labels.map(l => { const v = new THREE.Vector3(l.x, 0.05, l.z).project(camera); return `<span class="${l.ok ? 'ok' : ''}" style="left:${r.left - vr.left + (v.x + 1) / 2 * r.width}px;top:${r.top - vr.top + (1 - v.y) / 2 * r.height}px">${l.t}</span>`; }).join('');
  invalidate();
}

// ---------------------------------------------------------------- Platzieren aus dem Katalog
let lastPtr = null;
function startPlacing(type, rotY = 0, params = {}, pname = null) {
  cancelPlacing(); select(null); if (flowEdit) finishFlow();
  const t = orbit.target;
  placing = addObject(type, { x: t.x, z: t.z, rotY, params: JSON.parse(JSON.stringify(params)) });
  placing.productName = pname;
  if (params.model) { let n = 1; while (objects.some(q => q !== placing && q.name === `${params.model} ${n}`)) n++; placing.name = `${params.model} ${n}`; }
  setHint('Platzieren: Objekt mit der Maus führen · Klick setzt es ab · R dreht · Shift+Klick setzt mehrere · Pfeiltasten/Bildrand verschieben die Ansicht · Esc bricht ab');
  canvas.style.cursor = 'copy';
  if (lastPtr) movePlacing(lastPtr);
  invalidate();
}
function movePlacing(e) {
  if (!placing) return;
  e = e || lastPtr; if (!e) return;
  const p = floorAt(e); if (!p) return;
  const s = snapPos(placing, p.x, p.z, e.altKey);
  placing.x = s.x; placing.z = s.z; placing.group.position.set(s.x, 0, s.z);
  if (s.rot !== undefined) { placing.rotY = s.rot; placing.group.rotation.y = s.rot; }
  if (placing.type === 'door' || placing.type === 'wall') syncWalls(true); // Vorschau: Öffnung in der Innenwand sofort zeigen
  showGuides(placing, s); invalidate();
}
function finishPlacing(more) {
  const o = placing; if (!o) return;
  placing = null; clearGuides(); canvas.style.cursor = '';
  commit('Hinzufügen');
  if (more) { startPlacing(o.type, o.rotY, o.params, o.productName); return; }
  setHint(); select(o.id);
}
function cancelPlacing() {
  if (!placing) return;
  const o = placing; placing = null; removeObject(o); syncWalls(true); clearGuides(); canvas.style.cursor = ''; setHint(); runAnalyse(); renderList(); invalidate();
}
// Ziehen & Ablegen aus dem Katalog
canvas.addEventListener('dragover', e => { if (!placing) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; lastPtr = e; movePlacing(e); });
canvas.addEventListener('drop', e => { if (!placing) return; e.preventDefault(); movePlacing(e); finishPlacing(false); });
document.addEventListener('dragend', () => { if (placing) cancelPlacing(); });

function drawRoute(o) {
  if (o.routeObj) { scene.remove(o.routeObj); o.routeObj.traverse(c => c.geometry && c.geometry.dispose()); o.routeObj = null; }
  if (!o.route || !o.route.length) return;
  const g = new THREE.Group();
  const pts = [new THREE.Vector3(o.x, 0.05, o.z), ...o.route.map(p => new THREE.Vector3(p.x, 0.05, p.z))];
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xf08a24, dashSize: 0.4, gapSize: 0.25, depthTest: false }));
  line.computeLineDistances(); line.renderOrder = 5; g.add(line);
  const dotMat = new THREE.MeshBasicMaterial({ color: 0xf08a24, depthTest: false });
  o.route.forEach(p => { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 16), dotMat); d.position.set(p.x, 0.06, p.z); d.renderOrder = 6; g.add(d); });
  g.visible = showRoutes; o.routeObj = g; scene.add(g);
}
let showRoutes = true;

function setHint(t) {
  $('#hint').textContent = t ?? (routeEdit ? 'Route zeichnen: Wegpunkte auf den Boden klicken · Esc = fertig · Pfeiltasten verschieben die Ansicht' : '');
}


// ================================================================ Hallenumriss zeichnen
let hallEdit = null, hallPts = [], hallPrev = null, hallCursor = null;
function snapPoint(p, shift) {
  let x = p.x, z = p.z, how = 'Raster';
  // Fang an Endpunkten der DXF-Unterlage
  if (underlay && underlay.visible !== false && underlayPts) {
    let best = null, bd = 0.6;
    for (let k = 0; k < underlayPts.length; k += 2) { const d = Math.hypot(underlayPts[k] - x, underlayPts[k + 1] - z); if (d < bd) { bd = d; best = k; } }
    if (best !== null) return { x: underlayPts[best], z: underlayPts[best + 1], how: 'Grundrisspunkt' };
  }
  x = Math.round(x * 10) / 10; z = Math.round(z * 10) / 10;
  if (shift && hallPts.length) { const l = hallPts[hallPts.length - 1]; if (Math.abs(x - l.x) > Math.abs(z - l.z)) z = l.z; else x = l.x; how = 'orthogonal'; }
  return { x, z, how };
}
function hallClick(e) {
  const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (!p) return;
  const s = snapPoint(p, e.shiftKey);
  if (hallPts.length >= 3 && Math.hypot(s.x - hallPts[0].x, s.z - hallPts[0].z) < 0.6) { finishHall(); return; }
  hallPts.push({ x: s.x, z: s.z }); drawHallPreview();
}
canvas.addEventListener('pointermove', e => {
  if (!hallEdit) return;
  const r = canvas.getBoundingClientRect();
  mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(mouse, camera);
  const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3()); if (!p) return;
  hallCursor = snapPoint(p, e.shiftKey); drawHallPreview();
  const l = hallPts[hallPts.length - 1];
  setHint(`Hallenumriss: Ecken anklicken · Shift = rechtwinklig · Rücktaste = letzten Punkt löschen · Enter oder Startpunkt = fertig · Esc = abbrechen · Pfeiltasten verschieben die Ansicht   [${hallCursor.how}${l ? ` · ${f2(Math.hypot(hallCursor.x - l.x, hallCursor.z - l.z))} m` : ''}]`);
});
function drawHallPreview() {
  if (hallPrev) { scene.remove(hallPrev); hallPrev.traverse(c => c.geometry && c.geometry.dispose()); hallPrev = null; }
  const pts = [...hallPts, ...(hallCursor ? [hallCursor] : [])];
  if (!pts.length) return;
  const g = new THREE.Group();
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(q => new THREE.Vector3(q.x, 0.06, q.z))), new THREE.LineBasicMaterial({ color: 0xd9480f, depthTest: false }));
  line.renderOrder = 7; g.add(line);
  const dm = new THREE.MeshBasicMaterial({ color: 0xd9480f, depthTest: false });
  hallPts.forEach(q => { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 16), dm); d.position.set(q.x, 0.07, q.z); d.renderOrder = 8; g.add(d); });
  hallPrev = g; scene.add(g); invalidate();
}
function startHall(o) { hallEdit = o.id; hallPts = []; hallCursor = null; select(null); setView('top'); toast('Hallenumriss zeichnen – Ecken nacheinander anklicken'); }
function cancelHall() { hallEdit = null; hallPts = []; hallCursor = null; drawHallPreview(); setHint(); }
function finishHall() {
  const o = byId(hallEdit);
  if (!o || hallPts.length < 3) { toast('Mindestens 3 Eckpunkte nötig'); return; }
  o.params.shape = 'Polygon'; o.params.poly = hallPts.map(q => ({ x: +(q.x - o.x).toFixed(3), z: +(q.z - o.z).toFixed(3) }));
  cancelHall(); build(o); commit('Hallenumriss'); select(o.id); fitShadow();
}

// ================================================================ DXF-Grundriss
let underlayObj = null, underlayPts = null;
function setUnderlay(u) {
  if (underlayObj) { scene.remove(underlayObj); underlayObj.geometry.dispose(); underlayObj = null; }
  underlay = u; underlayPts = null;
  if (!u) { renderUnderlayPanel(); invalidate(); return; }
  const n = u.segs.length / 4, arr = new Float32Array(n * 6), c = Math.cos(u.rot || 0), sn = Math.sin(u.rot || 0);
  const pts = new Float32Array(n * 4);
  for (let k = 0; k < n; k++) {
    for (let e = 0; e < 2; e++) {
      const X = (u.segs[k * 4 + e * 2] - u.ox0) * u.scale, Z = -(u.segs[k * 4 + e * 2 + 1] - u.oy0) * u.scale;
      arr[k * 6 + e * 3] = X; arr[k * 6 + e * 3 + 1] = 0.012; arr[k * 6 + e * 3 + 2] = Z;
      pts[k * 4 + e * 2] = u.x + X * c + Z * sn; pts[k * 4 + e * 2 + 1] = u.z - X * sn + Z * c;
    }
  }
  underlayPts = pts;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  underlayObj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x1d3f73, transparent: true, opacity: u.opacity ?? 0.8 }));
  underlayObj.position.set(u.x, 0, u.z); underlayObj.rotation.y = u.rot || 0; underlayObj.visible = u.visible !== false; underlayObj.renderOrder = 2;
  scene.add(underlayObj); renderUnderlayPanel(); invalidate();
}
function renderUnderlayPanel() {
  const el = $('#underlayPanel'); if (!el) return;
  el.innerHTML = underlay ? `<div class="muted" style="font-size:12px">${esc(underlay.name)} · ${Math.round(underlay.segs.length / 4).toLocaleString('de-DE')} Linien</div>
    <div class="btns"><button id="uSet">Einstellen</button><button id="uVis">${underlay.visible === false ? 'Einblenden' : 'Ausblenden'}</button><button id="uDel" class="danger">Entfernen</button></div>`
    : `<button class="catBtn" id="uImp"><span class="ic">⌗</span>Grundriss importieren (DXF)</button>`;
  if ($('#uImp')) $('#uImp').onclick = () => $('#dxfIn').click();
  if ($('#uSet')) {
    $('#uSet').onclick = underlayDialog;
    $('#uVis').onclick = () => { underlay.visible = underlay.visible === false; setUnderlay(underlay); commit('Grundriss'); };
    $('#uDel').onclick = () => { setUnderlay(null); commit('Grundriss'); };
  }
}
$('#dxfIn').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (/\.dwg$/i.test(f.name)) { dialog(`<h2>DWG-Datei</h2><p class="muted">DWG ist ein geschlossenes Format und kann nicht direkt gelesen werden. Bitte die Zeichnung als <b>DXF</b> speichern (in jedem CAD-Programm unter „Speichern unter“) oder mit dem kostenlosen <b>ODA File Converter</b> umwandeln, dann hier importieren.</p><div class="dlgBtns"><button value="x" class="accent">OK</button></div>`); return; }
  try {
    const r = parseDXF(await f.text());
    if (!r.count) { toast('Keine Linien in der DXF gefunden'); return; }
    const hall = objects.find(o => o.type === 'hall'); const hr = hall ? rect(hall) : { x0: 0, z1: 0 };
    setUnderlay({ name: f.name, segs: r.segs, scale: r.scale, ox0: r.bounds.x0, oy0: r.bounds.y0, x: hr.x0, z: hr.z1, rot: 0, visible: true, opacity: 0.8 });
    commit('Grundriss'); setView('top');
    toast(`${r.count.toLocaleString('de-DE')} Linien importiert · Einheit: ${r.units ? { 1: 'Zoll', 2: 'Fuß', 4: 'mm', 5: 'cm', 6: 'm' }[r.units] || r.units : 'automatisch erkannt'} · Ausdehnung ${f2((r.bounds.x1 - r.bounds.x0) * r.scale)} × ${f2((r.bounds.y1 - r.bounds.y0) * r.scale)} m`, 6000);
    underlayDialog();
  } catch (err) { dialog(`<h2>Import fehlgeschlagen</h2><p class="muted">${esc(err.message)}</p><div class="dlgBtns"><button value="x">OK</button></div>`); }
};
function underlayDialog() {
  const u = underlay; if (!u) return;
  const ext = () => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (let k = 0; k < u.segs.length; k += 2) { x0 = Math.min(x0, u.segs[k]); x1 = Math.max(x1, u.segs[k]); y0 = Math.min(y0, u.segs[k + 1]); y1 = Math.max(y1, u.segs[k + 1]); } return { w: (x1 - x0) * u.scale, h: (y1 - y0) * u.scale }; };
  const e = ext();
  dialog(`<h2>Grundriss einstellen</h2><p class="muted">Größe: ${f2(e.w)} × ${f2(e.h)} m. Stimmt das nicht, Einheit anpassen. Linke untere Ecke der Zeichnung liegt an der angegebenen Position.</p>
    <div class="f"><label>Einheit der Zeichnung</label><select id="uU">${[[0.001, 'Millimeter'], [0.01, 'Zentimeter'], [1, 'Meter'], [0.0254, 'Zoll'], [0.3048, 'Fuß']].map(([v, l]) => `<option value="${v}" ${Math.abs(v - u.scale) < 1e-9 ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="f"><label>Position X [m]</label><input type="number" id="uX" step="0.1" value="${u.x.toFixed(2)}"></div>
    <div class="f"><label>Position Z [m]</label><input type="number" id="uZ" step="0.1" value="${u.z.toFixed(2)}"></div>
    <div class="f"><label>Drehung [°]</label><input type="number" id="uR" step="1" value="${Math.round((u.rot || 0) * 180 / Math.PI)}"></div>
    <div class="f"><label>Deckkraft</label><input type="number" id="uO" step="0.1" min="0.1" max="1" value="${u.opacity ?? 0.8}"></div>
    <div class="dlgBtns"><button type="button" id="uFit">Halle an Grundriss anpassen</button><button value="x">Schließen</button><button type="button" class="accent" id="uOk">Übernehmen</button></div>`);
  const apply = () => { u.scale = +$('#uU').value; u.x = +$('#uX').value; u.z = +$('#uZ').value; u.rot = (+$('#uR').value) * Math.PI / 180; u.opacity = +$('#uO').value; setUnderlay(u); commit('Grundriss'); };
  $('#uOk').onclick = () => { apply(); $('#dlg').close(); };
  $('#uFit').onclick = () => {
    apply(); const hall = objects.find(o => o.type === 'hall'); if (!hall) return;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < underlayPts.length; k += 2) { x0 = Math.min(x0, underlayPts[k]); x1 = Math.max(x1, underlayPts[k]); z0 = Math.min(z0, underlayPts[k + 1]); z1 = Math.max(z1, underlayPts[k + 1]); }
    hall.params.shape = 'Rechteck'; hall.params.length = +(x1 - x0).toFixed(2); hall.params.width = +(z1 - z0).toFixed(2); hall.x = (x0 + x1) / 2; hall.z = (z0 + z1) / 2;
    build(hall); commit('Halle'); $('#dlg').close(); toast('Halle auf die Außenmaße des Grundrisses gesetzt – für unregelmäßige Hallen „Umriss zeichnen“ nutzen.', 5000);
  };
}

// ================================================================ Kommissionierung
function normPicking(p) {
  if (!p || p.on === false) return null;
  const d = JSON.parse(JSON.stringify(DEFAULT_PICKING));
  return { ...d, ...p, P: { ...d.P, ...(p.P || {}) }, units: p.units || d.units };
}
let pickGroup = null, pickSim = null;
function refreshPickOverlay() {
  if (pickGroup) { scene.remove(pickGroup); pickGroup.traverse(c => { if (c.geometry) c.geometry.dispose(); }); pickGroup = null; }
  if (!picking || !picking.on || !picking.show) { invalidate(); return; }
  pickSim = simulate(objects, picking);
  if (pickSim) { pickGroup = buildPickOverlay(pickSim); scene.add(pickGroup); }
  invalidate();
}
function openPicking() {
  const pk = picking ? JSON.parse(JSON.stringify(picking)) : normPicking({ ...DEFAULT_PICKING, ...(setup.picking || {}) });
  dialog(pickDialogHTML(pk, objects)); $('#dlg').classList.add('wide');
  const body = $('#dlgBody');
  let t = null;
  const apply = () => { picking = pk; commit('Kommissionierung'); refreshPickOverlay(); };
  const recalc = () => { clearTimeout(t); t = setTimeout(() => { const sim = simulate(objects, pk); $('#pkResult').innerHTML = pickResultHTML(sim, pk); apply(); }, 120); };
  const info = () => { const d = document.createElement('div'); d.innerHTML = pickDialogHTML(pk, objects); $('#pkInfo').innerHTML = d.querySelector('#pkInfo').innerHTML; };
  body.querySelectorAll('select[data-k]').forEach(el => el.onchange = () => { pk[el.dataset.k] = el.value; info(); recalc(); });
  body.querySelectorAll('input[data-u]').forEach(el => el.onchange = () => { pk.units = [...body.querySelectorAll('input[data-u]:checked')].map(c => c.dataset.u); el.closest('.chip').classList.toggle('on', el.checked); recalc(); });
  body.querySelectorAll('input[data-p]').forEach(el => el.oninput = () => { const v = parseFloat(el.value); if (!isNaN(v)) { pk.P[el.dataset.p] = v; recalc(); } });
  $('#pkShow').onchange = e => { pk.show = e.target.checked; apply(); };
  // Artikel- und Auftragsdaten (CSV)
  const bindData = () => {
    const rerender = () => { $('#pkDataBox').innerHTML = pickDataHTML(pk); bindData(); recalc(); };
    $('#pkImp').onclick = () => {
      const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.accept = '.csv,.txt,text/csv';
      inp.onchange = async () => {
        const files = []; for (const f of inp.files) files.push({ name: f.name, text: decodeText(await f.arrayBuffer()) });
        if (!files.length) return;
        toast('Daten werden ausgewertet …', 1500);
        setTimeout(() => {
          const res = importPickData(files);
          if (res.error) { alert('Import nicht möglich:\n\n' + res.error); return; }
          pk.data = res; pk.useData = true; rerender();
          toast(`${res.stats.items.toLocaleString('de-DE')} Artikel${res.stats.orders ? ', ' + res.stats.orders.toLocaleString('de-DE') + ' Aufträge' : ''} importiert`, 4000);
        }, 30);
      };
      inp.click();
    };
    $('#pkTpl').onclick = () => saveFile('Vorlage_Auftragspositionen.csv', new Blob([CSV_TEMPLATE], { type: 'text/csv' }));
    if ($('#pkDel')) $('#pkDel').onclick = () => { if (!confirm('Importierte Artikel- und Auftragsdaten aus dem Projekt entfernen?')) return; pk.data = null; rerender(); };
    if ($('#pkUse')) $('#pkUse').onchange = e => { pk.useData = e.target.checked; recalc(); };
  };
  bindData();
  $('#pkPlay').onclick = () => { pk.show = true; $('#pkShow').checked = true; apply(); $('#dlg').close(); playPick(); };
  $('#pkOff').onclick = () => { if (!confirm('Kommissionierkonzept aus dem Projekt entfernen?')) return; picking = null; stopPick(); refreshPickOverlay(); commit('Kommissionierung'); $('#dlg').close(); };
  $('#dlg').addEventListener('close', () => $('#dlg').classList.remove('wide'), { once: true });
  $('#pkResult').innerHTML = pickResultHTML(simulate(objects, pk), pk);
  apply();
}
// Kommissionierer läuft die Beispieltour ab (Zeitraffer, Halt an jedem Pick)
let pickAnim = null;
function playPick() {
  if (!picking || !picking.on) { openPicking(); return; }
  if (!picking.show) { picking.show = true; refreshPickOverlay(); }
  if (!pickGroup) { toast('Keine Tour berechenbar – manuelle Kommissionierregale mit Gängen einplanen.'); return; }
  stopPick();
  const path = pickGroup.userData.path, stops = pickGroup.userData.stops;
  const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
  const stopD = [];
  for (const sp of stops) { for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz; if (!L2) continue; const t = ((sp.x - a.x) * dx + (sp.z - a.z) * dz) / L2; if (t < -0.01 || t > 1.01) continue; const px = a.x + dx * t, pz = a.z + dz * t; if (Math.hypot(px - sp.x, pz - sp.z) < 0.3) { stopD.push(cum[i - 1] + Math.sqrt(L2) * t); break; } } }
  stopD.sort((a, b) => a - b);
  const fig = pickerFigure(); scene.add(fig);
  pickAnim = { fig, path, cum, stopD, d: 0, wait: 0, next: 0, speed: Math.max(1.5, (pickSim ? pickSim.v : 1) * 2.2) };
  select(null); toast('Kommissionierer läuft die Beispieltour ab (Zeitraffer)', 3000);
  // Kamera auf die Tour ausrichten
  if (camera !== persp) setView('3d');
  const box = new THREE.Box3(); path.forEach(q => box.expandByPoint(new THREE.Vector3(q.x, 0, q.z))); box.expandByPoint(new THREE.Vector3(box.min.x, 2.5, box.min.z));
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const dest = c.clone().add(new THREE.Vector3(0.3, 1.25, 0.55).normalize().multiplyScalar(Math.max(12, size * 1.0)));
  const f0 = { t: orbit.target.clone(), p: persp.position.clone() };
  tween(0.8, t => { orbit.target.lerpVectors(f0.t, c, t); persp.position.lerpVectors(f0.p, dest, t); });
}
function stepPick(dt) {
  const A = pickAnim; if (!A) return;
  if (A.wait > 0) { A.wait -= dt; return; }
  const total = A.cum[A.cum.length - 1];
  let nd = A.d + A.speed * dt;
  if (A.next < A.stopD.length && nd >= A.stopD[A.next]) { nd = A.stopD[A.next]; A.next++; A.wait = 0.7; }
  A.d = Math.min(nd, total);
  let i = 1; while (i < A.cum.length - 1 && A.cum[i] < A.d) i++;
  const a = A.path[i - 1], b = A.path[i], seg = A.cum[i] - A.cum[i - 1] || 1, t = (A.d - A.cum[i - 1]) / seg;
  A.fig.position.set(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t);
  if (Math.hypot(b.x - a.x, b.z - a.z) > 0.01) A.fig.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
  if (A.d >= total) { A.d = 0; A.next = 0; A.wait = 1.2; }
}
function stopPick() { if (pickAnim) { scene.remove(pickAnim.fig); pickAnim = null; invalidate(); } }
$('#bPick').onclick = openPicking;

// ================================================================ Auswertung: Kosten, Flotte, Varianten
function pickNow() {
  if (!picking || !picking.on) return null;
  const sim = simulate(objects, picking); if (!sim) return null;
  const org = sim.orgs.find(o => o.key === picking.org) || sim.orgs[0];
  return { sim, staff: picking.principle === 'p2g' ? org.need : 0, path: org.path, picksYear: sim.dayPos * econ.days };
}
function econNow() { const pk = pickNow(); return econSummary(objects, econ, { pickStaff: pk ? pk.staff : 0, picksYear: pk ? pk.picksYear : 0 }); }
function kpiNow() {
  const a = analyseAll(), k = a.kpi, pk = pickNow(), S = econSummary(objects, econ, { pickStaff: pk ? pk.staff : 0, picksYear: pk ? pk.picksYear : 0 }), FP = S.op.fleet;
  return { places: k.palletPlaces, usable: Math.round(k.usable), shelves: k.shelves, area: k.hallArea, ppm2: k.placesPerM2, racks: objects.filter(o => o.info.kind === 'rack').length, vehicles: k.vehicles,
    fleetNeed: FP.units.length ? FP.units.reduce((s, u) => s + u.n, 0) : k.vehicles, charge: FP.placesTotal, flowKm: k.flowKm, pickStaff: pk ? pk.staff : 0, pickPath: pk ? pk.path : 0,
    invest: S.invest, opex: S.op.total, perPlace: S.perPlace, errors: a.msgs.filter(m => m.level === 'err').length, warns: a.msgs.filter(m => m.level === 'warn').length };
}
function updateVariantTag() { const el = $('#varTag'); if (!el) return; const v = variants.find(q => q.id === activeVariant); el.textContent = v ? 'Variante: ' + v.name : ''; el.hidden = !v; }
function snapshot() { // Variante: Planstand ohne Varianten, Vorschaubild und importierte Artikeldaten (gelten projektweit)
  const d = serialize(); delete d.variants; delete d.activeVariant; delete d.thumb;
  if (d.picking && d.picking.data) d.picking = { ...d.picking, data: null, _data: true };
  return JSON.parse(JSON.stringify(d));
}
function saveVariant(name, id = null) {
  let thumb = null; try { thumb = renderImage(320, 180, 0.7, false); } catch (e) { /* optional */ }
  const v = { id: id || 'v' + Date.now().toString(36), name, created: new Date().toISOString(), data: snapshot(), kpi: kpiNow(), thumb };
  const i = variants.findIndex(q => q.id === v.id); if (i >= 0) variants[i] = { ...variants[i], ...v, created: variants[i].created }; else variants.push(v);
  activeVariant = v.id; updateVariantTag(); commit('Variante'); return v;
}
function openVariant(id) {
  const v = variants.find(q => q.id === id); if (!v) return;
  if (activeVariant && activeVariant !== id) saveVariant(variants.find(q => q.id === activeVariant).name, activeVariant);
  const keep = variants, d = JSON.parse(JSON.stringify(v.data));
  if (d.picking && d.picking._data) { d.picking.data = picking && picking.data ? picking.data : null; delete d.picking._data; } // Artikeldaten gelten projektweit
  load({ ...d, variants: keep, activeVariant: id }, true); commit('Variante öffnen'); toast('Variante geöffnet: ' + v.name);
}
let evalTab = 'cost';
function openEval(tab) {
  if (tab) evalTab = tab;
  const tabs = [['cost', 'Kosten'], ['fleet', 'Flotte & Laden'], ['sim', 'Simulation'], ['var', 'Varianten']];
  dialog(`<h2>Auswertung</h2><div class="seg evTabs">${tabs.map(([k, l]) => `<button type="button" data-t="${k}" class="${evalTab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="evBody"></div><div class="dlgBtns"><button value="x">Schließen</button></div>`);
  $('#dlg').classList.add('wide'); $('#dlg').addEventListener('close', () => $('#dlg').classList.remove('wide'), { once: true });
  $('#dlgBody').querySelectorAll('.evTabs button').forEach(b => b.onclick = () => { evalTab = b.dataset.t; $('#dlgBody').querySelectorAll('.evTabs button').forEach(x => x.classList.toggle('on', x === b)); renderEval(); });
  renderEval();
}
function renderEval() {
  const el = $('#evBody'); if (!el) return;
  let t = null; const later = fn => { clearTimeout(t); t = setTimeout(fn, 150); };
  if (evalTab === 'cost') {
    const S = econNow();
    el.innerHTML = costHTML(S, econ) + econParamsHTML(econ);
    el.querySelectorAll('[data-e]').forEach(i => i.oninput = () => { const v = parseFloat(i.value); if (!isNaN(v)) { econ[i.dataset.e] = v; later(() => { commit('Kosten'); renderEval(); }); } });
    el.querySelectorAll('[data-pr]').forEach(i => i.oninput = () => { const v = parseFloat(i.value); if (!isNaN(v)) { econ.prices[i.dataset.pr] = v; later(() => { commit('Kosten'); renderEval(); }); } });
    $('#ecBuild').onchange = e => { econ.building = e.target.checked; commit('Kosten'); renderEval(); };
    $('#ecLease').onchange = e => { econ.leasing = e.target.checked; commit('Kosten'); renderEval(); };
    el.querySelectorAll('details').forEach(d => d.ontoggle = () => { renderEval.open = renderEval.open || {}; renderEval.open[d.querySelector('summary').textContent.slice(0, 12)] = d.open; });
    el.querySelectorAll('details').forEach(d => { const k = d.querySelector('summary').textContent.slice(0, 12); if (renderEval.open && renderEval.open[k]) d.open = true; });
  } else if (evalTab === 'fleet') {
    const FP = fleetPlan(objects, econ);
    el.innerHTML = fleetHTML(FP, econ);
    el.querySelectorAll('[data-fl]').forEach(i => i.oninput = () => { const v = parseFloat(i.value); if (!isNaN(v)) { econ.fleet[i.dataset.fl] = v; later(() => { commit('Flotte'); renderEval(); }); } });
    if ($('#flAdd')) $('#flAdd').onclick = () => {
      for (const u of FP.units.filter(u => u.missing > 0)) for (let k = 1; k <= u.missing; k++) {
        const v = u.v, sp = freeSpot(v.type, { at: { x: v.x, z: v.z }, info: v.info, rotY: v.rotY, inHall: true, soft: true });
        addObject(v.type, { name: `${v.name} (${u.have + k})`, params: { ...JSON.parse(JSON.stringify(v.params)), fleetOf: v.id }, x: sp.x, z: sp.z, rotY: v.rotY });
      }
      commit('Fahrzeuge ergänzt'); toast('Fehlende Fahrzeuge neben den vorhandenen eingefügt'); renderEval();
    };
    if ($('#flCharge')) $('#flCharge').onclick = () => {
      const n = FP.placesTotal - FP.hasCharge, sp = freeSpot('station');
      addObject('station', { params: { ...CATALOG.station.defaults, kind: 'Ladeplatz Flurförderzeuge', count: Math.min(20, n) }, x: sp.x, z: sp.z });
      commit('Ladeplätze'); toast(`${n} Ladeplätze angelegt – an einen geeigneten Ort (Lüftung, Brandschutz) verschieben`, 5000); renderEval();
    };
  } else if (evalTab === 'sim') {
    el.innerHTML = `<p class="muted">Alle Materialflüsse laufen gleichzeitig mit den vorhandenen Fahrzeugen (inkl. ergänzter Fahrzeuge desselben Typs). Ergebnis: Auslastung, Wartezeiten durch Begegnungen und Stau, offene Aufträge, Heatmap.</p>
      ${simParamsHTML(simCfg, econ)}<div class="dlgBtns" style="justify-content:flex-start"><button type="button" class="accent" id="smRun">Simulation rechnen</button>
      <button type="button" id="smPlay" ${lastSim && !lastSim.err ? '' : 'disabled'}>In 3D abspielen</button>
      <label class="f" style="margin-left:12px"><span>Heatmap</span><select id="smHeat">${[['off', 'aus'], ['heat', 'Verkehr'], ['jam', 'Stau / Wartezeit']].map(([k, l]) => `<option value="${k}" ${heatMode === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
      <div id="smRes">${lastSim ? simResultHTML(lastSim) : ''}</div>`;
    el.querySelectorAll('[data-s]').forEach(i => i.oninput = () => { const v = parseFloat(i.value); if (!isNaN(v)) { simCfg[i.dataset.s] = v; later(() => commit('Simulation')); } });
    $('#smRun').onclick = () => { $('#smRun').disabled = true; $('#smRun').textContent = 'rechnet …'; setTimeout(() => { const t0 = performance.now(); lastSim = runFleetSim(objects, econ, simCfg); lastSim.ms = performance.now() - t0; if (!lastSim.err && heatMode === 'off') heatMode = 'heat'; showHeat(heatMode); renderEval(); }, 30); };
    $('#smPlay').onclick = () => { $('#dlg').close(); playSim(); };
    $('#smHeat').onchange = e => { heatMode = e.target.value; showHeat(heatMode); };
  } else {
    const list = [...variants, { name: 'Aktueller Stand', current: true, kpi: kpiNow() }];
    el.innerHTML = `<div class="varHead"><span>${activeVariant ? `Aktive Variante: <b>${esc((variants.find(v => v.id === activeVariant) || {}).name || '')}</b> – Änderungen werden beim Wechsel gespeichert.` : 'Noch keine Variante aktiv.'}</span><button type="button" class="accent" id="vNew">Aktuellen Stand als neue Variante speichern</button></div>
      <div class="varList">${variants.map(v => `<div class="varCard ${v.id === activeVariant ? 'on' : ''}">${v.thumb ? `<img src="${v.thumb}" alt="">` : '<div class="nothumb"></div>'}<b>${esc(v.name)}</b><small>${new Date(v.created).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</small>
        <div><button type="button" data-o="${v.id}" ${v.id === activeVariant ? 'disabled' : ''}>Öffnen</button><button type="button" data-u="${v.id}" title="Mit aktuellem Stand überschreiben">Aktualisieren</button><button type="button" data-r="${v.id}">Umbenennen</button><button type="button" data-d="${v.id}">Löschen</button></div></div>`).join('')}</div>
      <h3>Vergleich</h3>${compareHTML(list)}<p class="muted small">Grün = beste Ausprägung. Kosten und Flotte nach den Annahmen im Reiter „Kosten“ bzw. „Flotte & Laden“; Kennzahlen gespeicherter Varianten beziehen sich auf den Stand beim Speichern.</p>`;
    $('#vNew').onclick = () => { const n = prompt('Name der Variante:', `Variante ${String.fromCharCode(65 + variants.length)}`); if (!n) return; saveVariant(n.trim()); renderEval(); };
    el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { openVariant(b.dataset.o); renderEval(); });
    el.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { const v = variants.find(q => q.id === b.dataset.u); if (!confirm(`Variante „${v.name}“ mit dem aktuellen Stand überschreiben?`)) return; saveVariant(v.name, v.id); renderEval(); });
    el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const v = variants.find(q => q.id === b.dataset.r); const n = prompt('Neuer Name:', v.name); if (!n) return; v.name = n.trim(); updateVariantTag(); commit('Variante'); renderEval(); });
    el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const v = variants.find(q => q.id === b.dataset.d); if (!confirm(`Variante „${v.name}“ löschen? Der aktuelle Stand bleibt erhalten.`)) return; variants = variants.filter(q => q !== v); if (activeVariant === v.id) activeVariant = null; updateVariantTag(); commit('Variante'); renderEval(); });
  }
}
$('#bEval').onclick = () => openEval();

// ---------------------------------------------------------------- Heatmap und Wiedergabe der Simulation
function showHeat(mode) {
  heatMode = mode;
  if (heatMesh) { scene.remove(heatMesh); heatMesh.geometry.dispose(); heatMesh.material.map.dispose(); heatMesh.material.dispose(); heatMesh = null; }
  updateSimHud();
  if (mode === 'off' || !lastSim || lastSim.err) { invalidate(); return; }
  const { img, nx, nz } = heatImage(lastSim, mode), flip = new Uint8ClampedArray(img.length);
  for (let k = 0; k < nz; k++) flip.set(img.subarray(k * nx * 4, (k + 1) * nx * 4), (nz - 1 - k) * nx * 4);
  const tex = new THREE.DataTexture(flip, nx, nz, THREE.RGBAFormat); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; tex.colorSpace = THREE.SRGBColorSpace;
  const g = lastSim.grid, W = nx * g.cell, D = nz * g.cell;
  heatMesh = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6 }));
  heatMesh.rotation.x = -Math.PI / 2; heatMesh.position.set(g.x0 + W / 2, 0.05, g.z0 + D / 2); heatMesh.renderOrder = 8; heatMesh.userData.noPick = true;
  scene.add(heatMesh); invalidate();
}
function updateSimHud(text) {
  let h = $('#simHud');
  if (heatMode === 'off' && !simPlay) { if (h) h.remove(); return; }
  if (!h) { h = document.createElement('div'); h.id = 'simHud'; $('#view').appendChild(h); }
  const leg = heatMode !== 'off' ? `<div class="hudLeg"><span>${heatMode === 'jam' ? 'Wartezeit' : 'Verkehr'}</span><i></i><small>wenig</small><small>viel</small></div>` : '';
  h.innerHTML = `${text ? `<b>${text}</b>` : ''}${leg}<button type="button" id="hudX" title="Simulation/Heatmap ausblenden">×</button>`;
  $('#hudX').onclick = () => { stopSim(); showHeat('off'); };
}
function playSim() {
  if (!lastSim || lastSim.err) return;
  stopAll(); select(null);
  const loads = new Map();
  simPlay = { R: lastSim, t: 0, speed: Math.max(20, Math.round(lastSim.T / 90)), loads };
  for (const id of lastSim.ids) { const o = byId(id); if (o) setLift(o.group, 0); }
}
function stepSim(dt) {
  if (!simPlay) return;
  const P = simPlay, F = P.R.frames; P.t += dt * P.speed;
  if (P.t >= F.length - 1) { stopSim(); onSequenceEnd(); return; }
  const i = Math.floor(P.t), u = P.t - i, A = F[i], B = F[i + 1];
  P.R.ids.forEach((id, k) => {
    const o = byId(id); if (!o) return;
    const a = A[k], b = B[k], g = o.group;
    g.position.set(a[0] + (b[0] - a[0]) * u, 0, a[1] + (b[1] - a[1]) * u);
    g.rotation.y = a[2] + angDiff(a[2], b[2]) * u;
    setLift(g, Math.max(0, a[3] + (b[3] - a[3]) * u));
    const want = b[4] === 1;
    if (want && !P.loads.has(id)) { const l = makeLoad(); attachLoad(o, l); P.loads.set(id, l); }
    if (!want && P.loads.has(id)) { const l = P.loads.get(id); if (l.parent) l.parent.remove(l); P.loads.delete(id); }
  });
  const m = Math.floor(P.t / 60), sec = Math.floor(P.t % 60);
  if (!P.hudT || performance.now() - P.hudT > 200) { P.hudT = performance.now(); updateSimHud(`Simulation ${m}:${String(sec).padStart(2, '0')} / ${Math.round(P.R.T / 60)}:00 min · ${P.speed}× · wartende Fahrzeuge: ${A.filter(x => x[5]).length}`); }
}
function stopSim() {
  if (!simPlay) return;
  for (const [, l] of simPlay.loads) if (l.parent) l.parent.remove(l);
  for (const id of simPlay.R.ids) { const o = byId(id); if (o) { o.group.position.set(o.x, 0, o.z); o.group.rotation.y = o.rotY; setLift(o.group, 0); } }
  simPlay = null; updateSimHud(); invalidate();
}

// ================================================================ Auto-Layout
function autoDefaults() {
  const v = objects.find(o => o.info.kind === 'vehicle' && !['tugger', 'amr'].includes(o.type));
  if (v && !objects.some(o => o.id === autoCfg.vehicle)) autoCfg.vehicle = v.id;
  if (!objects.some(o => o.id === autoCfg.vehicle) && !CATALOG[autoCfg.vehicle]) autoCfg.vehicle = 'reach';
}
function autoAlts(A) {
  const ids = [...new Set([...objects.filter(o => o.info.kind === 'vehicle' && !['tugger', 'amr', 'pallettruck'].includes(o.type)).map(o => o.id), ...(A.rack === 'shelf' ? ['picker_h', 'picker_v'] : ['counterbalance', 'reach', 'vna'])])];
  return ids.map(id => { const sp = vehicleSpec(objects, id); return { id, label: sp.existing ? `${sp.name}${sp.params.model ? ' – ' + sp.params.model : ''}` : sp.name + ' (Standardwerte)', cur: id === A.vehicle, res: autoLayout(objects, { ...A, vehicle: id, target: 0 }, rules) }; });
}
function openAuto() {
  if (!objects.some(o => o.type === 'hall')) { toast('Zuerst eine Halle anlegen.'); return; }
  autoDefaults();
  let res = null, alts = [], t = null;
  const render = () => {
    res = autoLayout(objects, autoCfg, rules); alts = autoAlts(autoCfg);
    const sc = $('#dlgBody').querySelector('.alForm') ? $('#dlgBody').querySelector('.alForm').scrollTop : 0;
    $('#dlgBody').innerHTML = autoDialogHTML(autoCfg, objects, res, alts);
    const f = $('#dlgBody').querySelector('.alForm'); if (f) f.scrollTop = sc;
    $('#dlgBody').querySelectorAll('[data-a]').forEach(i => {
      const k = i.dataset.a;
      const upd = () => { if (i.type === 'checkbox') autoCfg[k] = i.checked; else if (i.type === 'number') { const v = parseFloat(i.value); if (isNaN(v)) return; autoCfg[k] = v; } else autoCfg[k] = i.value; };
      if (i.type === 'number') i.oninput = () => { upd(); clearTimeout(t); t = setTimeout(render, 350); };
      else i.onchange = () => { upd(); render(); };
    });
    $('#dlgBody').querySelectorAll('[data-alt]').forEach(b => b.onclick = () => { autoCfg.vehicle = alts[+b.dataset.alt].id; render(); });
    if ($('#alApply')) $('#alApply').onclick = () => { applyAuto(res); $('#dlg').close(); toast(`Auto-Layout übernommen: ${res.racks.length} Regale, ${(autoCfg.rack === 'shelf' ? res.shelves : res.places).toLocaleString('de-DE')} ${autoCfg.rack === 'shelf' ? 'Fachböden' : 'Stellplätze'}`, 5000); };
    if ($('#alVars')) $('#alVars').onclick = () => {
      const ok = alts.filter(a => !a.res.err); if (!ok.length) return;
      if (!variants.length) saveVariant('Ausgangsstand');
      else if (activeVariant) saveVariant(variants.find(v => v.id === activeVariant).name, activeVariant);
      const base = snapshot();
      for (const a of ok) {
        load({ ...JSON.parse(JSON.stringify(base)), variants, activeVariant: null }, true);
        applyAuto(autoLayout(objects, { ...autoCfg, vehicle: a.id }, rules), true);
        activeVariant = null; saveVariant('Auto-Layout ' + a.label.replace(' (Standardwerte)', ''));
      }
      $('#dlg').close(); toast(`${ok.length} Varianten angelegt`); openEval('var');
    };
  };
  dialog('<div></div>'); $('#dlg').classList.add('wide'); $('#dlg').addEventListener('close', () => $('#dlg').classList.remove('wide'), { once: true });
  render();
}
function applyAuto(res, quiet = false) {
  if (!res || res.err) return;
  if (autoCfg.replace) objects.filter(o => o.info.kind === 'rack').forEach(removeObject);
  for (const r of res.racks) addObject(r.type, { params: r.params, x: r.x, z: r.z, rotY: r.rotY });
  if (autoCfg.addZone && res.zone) {
    objects.filter(o => o.type === 'zone' && o.params.label === 'Vorzone / Bereitstellung').forEach(removeObject);
    addObject('zone', { params: res.zone.params, x: res.zone.x, z: res.zone.z, rotY: res.zone.rotY });
  }
  if (autoCfg.addVehicle && !objects.some(o => o.info.kind === 'vehicle' && +o.params.ast <= res.aisle + 1e-6)) {
    const sp = res.veh, vs = objects.filter(o => o.info.kind === 'vehicle');
    let at = null;
    if (res.zone) for (let i = 0; i < 30 && !at; i++) {
      const k = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 3.5, horiz = Math.abs(res.zone.rotY) < 0.1, c = { x: res.zone.x + (horiz ? k : 0), z: res.zone.z + (horiz ? 0 : k) };
      if (vs.every(v => Math.hypot(v.x - c.x, v.z - c.z) > 3.5)) at = c;
    }
    if (!at) at = freeSpot(sp.type);
    addObject(sp.type, { params: JSON.parse(JSON.stringify(sp.params)), x: at.x, z: at.z, rotY: res.along === 'x' ? 0 : Math.PI / 2 });
  }
  // Fahrzeuge, die jetzt in Regalen stünden, auf freie Plätze (bevorzugt Vorzone) setzen
  const rk = objects.filter(o => o.info.kind === 'rack').map(rect);
  for (const v of objects.filter(o => o.info.kind === 'vehicle')) {
    const r = rect(v);
    if (!rk.some(q => Math.min(r.x1, q.x1) - Math.max(r.x0, q.x0) > 0 && Math.min(r.z1, q.z1) - Math.max(r.z0, q.z0) > 0)) continue;
    const sp = freeSpot(v.type, { at: res.zone ? { x: res.zone.x, z: res.zone.z } : { x: v.x, z: v.z }, info: v.info, rotY: v.rotY, inHall: true, soft: true, self: v });
    v.x = sp.x; v.z = sp.z; v.group.position.set(v.x, 0, v.z);
  }
  commit('Auto-Layout'); if (!quiet) select(null);
}
$('#bAuto').onclick = () => openAuto();

// ================================================================ Lagerstrategie
function openStrategy() {
  dialog(strategyHTML(objects, strategy, picking && picking.data));
  $('#dlg').classList.add('wide'); $('#dlg').addEventListener('close', () => $('#dlg').classList.remove('wide'), { once: true });
  const body = $('#dlgBody'), again = () => { commit('Lagerstrategie'); openStrategy(); };
  body.querySelectorAll('input[name=stMode]').forEach(r => r.onchange = () => { strategy.mode = r.value; again(); });
  body.querySelectorAll('[data-ov]').forEach(sl => sl.onchange = () => { if (sl.value === 'PROJ') delete strategy.overrides[sl.dataset.ov]; else strategy.overrides[sl.dataset.ov] = sl.value; again(); });
  const cl = $('#stCL'); if (cl) cl.onchange = () => { const v = parseFloat(cl.value); if (v > 0) { strategy.chargeLanes = v; again(); } };
  const fx = $('#stFix'); if (fx) fx.onclick = () => { const n = fixFlows(objects); objects.filter(o => o.type === 'flow').forEach(build); toast(`${n} Materialfluss/-flüsse an die FIFO-Seiten angepasst`); again(); };
}
$('#bStrat').onclick = () => openStrategy();

// ================================================================ Regelwerk & Ausgaben
$('#bRules').onclick = () => {
  dialog(`<h2>Regelwerk</h2><p class="muted">Diese Werte nutzt die Planprüfung. Sie sind Richtwerte aus den genannten Regelwerken – bitte mit dem aktuellen Normtext und den Herstellerangaben abgleichen. Änderungen werden im Projekt gespeichert.</p>
    ${Object.entries(RULE_LABELS).map(([k, l]) => `<div class="f" title="${esc(l[1])}"><label>${l[0]}<br><small class="muted">${l[1]}</small></label><input type="number" step="0.005" data-r="${k}" value="${rules[k]}"></div>`).join('')}
    <div class="f wide"><label>Freimaße Palettenregal nach DIN EN 15620 (bis Traversenhöhe [m] : X [mm] / Y [mm])</label></div>
    ${rules.en15620.map((r, i) => `<div class="f" style="grid-template-columns:1fr 70px 70px 70px"><label>Zeile ${i + 1}</label><input type="number" step="0.5" data-e="${i}-0" value="${r[0]}"><input type="number" step="5" data-e="${i}-1" value="${r[1]}"><input type="number" step="5" data-e="${i}-2" value="${r[2]}"></div>`).join('')}
    <details style="margin-top:10px"><summary class="muted">Berücksichtigte Regelwerke</summary><ul style="max-height:180px">${NORM_LIST.map(n => `<li style="display:block;cursor:default"><b>${n[0]}</b> – <span class="muted">${n[1]}</span></li>`).join('')}</ul></details>
    <div class="dlgBtns"><button type="button" id="rDef">Standardwerte</button><button value="x">Abbrechen</button><button type="button" class="accent" id="rOk">Übernehmen</button></div>`);
  $('#rDef').onclick = () => { rules = JSON.parse(JSON.stringify(DEFAULT_RULES)); $('#dlg').close(); commit('Regelwerk'); toast('Standardwerte wiederhergestellt'); };
  $('#rOk').onclick = () => {
    $('#dlgBody').querySelectorAll('[data-r]').forEach(i => { const v = parseFloat(i.value); if (!isNaN(v)) rules[i.dataset.r] = v; });
    $('#dlgBody').querySelectorAll('[data-e]').forEach(i => { const [r, c] = i.dataset.e.split('-').map(Number); const v = parseFloat(i.value); if (!isNaN(v)) rules.en15620[r][c] = v; });
    $('#dlg').close(); commit('Regelwerk');
  };
};
function renderImage(w, h, jq = 0.9, hq = true) {
  const prevSel = selBox && selBox.visible; const prevHover = hoverBox && hoverBox.visible;
  if (selBox) selBox.visible = false; if (hoverBox) hoverBox.visible = false;
  const old = renderer.getSize(new THREE.Vector2()), oldPR = renderer.getPixelRatio();
  renderer.setPixelRatio(1); resize(w, h, false); composer = null;
  const q = quality; quality = hq ? 'high' : 'draft'; renderFrame(); quality = q;
  const url = canvas.toDataURL('image/jpeg', jq);
  if (selBox) selBox.visible = prevSel; if (hoverBox) hoverBox.visible = prevHover;
  renderer.setPixelRatio(oldPR); composer = null; resize(old.x, old.y, false); onResize(); invalidate();
  return url;
}
$('#bOut').onclick = () => {
  dialog(`<h2>Ausgaben</h2>
    <ul>
      <li id="oRep"><span><b>Planbericht (PDF)</b><br><small class="muted">3D-Ansicht, bemaßte Draufsicht, Prüfergebnisse, Fahrzeuge, Stückliste, Regelwerke</small></span></li>
      <li id="oSvg"><span><b>Bemaßte Draufsicht (SVG)</b><br><small class="muted">Vektorgrafik, z. B. für CAD, Inkscape oder zum Drucken</small></span></li>
      <li id="oCsv"><span><b>Stückliste (CSV)</b><br><small class="muted">für Excel / LibreOffice Calc</small></span></li>
      <li id="oEsc"><span><b>Flucht- und Rettungsplan (PDF)</b><br><small class="muted">nach ASR A2.3 mit Rettungszeichen, Standort „Sie sind hier“, Verhaltensregeln – A3 oder A4</small></span></li>
      <li id="oLab"><span><b>Belastungsschilder (PDF)</b><br><small class="muted">je Regal nach DIN EN 15635 mit Fach- und Feldlast, A5 quer</small></span></li>
      <li id="oList"><span><b>Regalliste für die Regalprüfung (CSV + JSON)</b><br><small class="muted">alle Regale mit Lage, Maßen, Lasten – zur Übernahme ins Regalprüfprogramm</small></span></li>
      <li id="oDxf"><span><b>Draufsicht als DXF</b><br><small class="muted">für CAD (AutoCAD, BricsCAD, LibreCAD) – Layer je Objektart, Maße in Metern</small></span></li>
      <li id="oGlb"><span><b>3D-Modell als glTF (GLB)</b><br><small class="muted">für Blender, 3D-Viewer, Architekten, VR/AR</small></span></li>
      ${api ? `<li id="oDir"><span><b>Exportordner öffnen</b><br><small class="muted">${esc(api.data)}</small></span></li>` : ''}
    </ul><div class="dlgBtns"><button value="x">Schließen</button></div>`);
  $('#oRep').onclick = () => { $('#dlg').close(); openReport(); };
  $('#oSvg').onclick = () => { $('#dlg').close(); saveFile(`${fileBase()}_Draufsicht.svg`, new Blob([planSVG(objects, analyseAll(), underlay)], { type: 'image/svg+xml' })); };
  $('#oCsv').onclick = () => { $('#dlg').close(); saveFile(`${fileBase()}_Stueckliste.csv`, new Blob(['﻿' + bomCSV(objects)], { type: 'text/csv' })); };
  if ($('#oDir')) $('#oDir').onclick = () => { $('#dlg').close(); fetch('api/open-folder?what=exports', { method: 'POST' }); };
  const meta = () => ({ name: $('#projName').value, customer: setup.customer, site: setup.site });
  $('#oLab').onclick = () => { $('#dlg').close(); const n = objects.filter(o => o.info.kind === 'rack').length; if (!n) { toast('Keine Regale im Projekt'); return; } openHTML(labelsHTML(objects, meta())); };
  $('#oList').onclick = () => { $('#dlg').close(); const L = rackList(objects, meta()); if (!L.count) { toast('Keine Regale im Projekt'); return; } saveFile(`${fileBase()}_Regalliste.csv`, new Blob([L.csv], { type: 'text/csv' })); setTimeout(() => saveFile(`${fileBase()}_Regalliste.json`, new Blob([L.json], { type: 'application/json' })), 400); };
  $('#oDxf').onclick = () => { $('#dlg').close(); saveFile(`${fileBase()}_Draufsicht.dxf`, new Blob([exportDXF(objects, meta())], { type: 'application/dxf' })); };
  $('#oGlb').onclick = () => { $('#dlg').close(); exportGLB(); };
  $('#oEsc').onclick = () => {
    const sp = standpoints(objects);
    dialog(`<h2>Flucht- und Rettungsplan</h2><p class="muted">Für jeden gewählten Standort entsteht ein eigener Plan mit „Sie sind hier“. Fluchtwege werden aus den gezeichneten Wegen der Art „Fluchtweg“ übernommen, Notausgänge und Sicherheitseinrichtungen aus dem Modell.</p>
      <div class="f"><label>Papierformat</label><select id="eP"><option value="A3">A3 quer (Aushang)</option><option value="A4">A4 quer</option></select></div>
      <div class="f wide"><label>Standorte</label></div><div class="spList">${sp.length ? sp.map((q, i) => `<label class="chk1"><input type="checkbox" data-i="${i}" ${i < 2 ? 'checked' : ''}> ${esc(q.label)}</label>`).join('') : '<p class="muted">Keine Türen oder Flächen – Plan ohne Standortmarkierung.</p>'}</div>
      ${objects.some(o => o.info.kind === 'path' && o.params.kind === 'Fluchtweg') ? '' : '<div class="hint2 warn">Noch keine Fluchtwege gezeichnet (Katalog → Gebäude & Sicherheit → Fluchtweg). Der Plan zeigt dann nur Notausgänge und Richtungspfeile.</div>'}
      <div class="dlgBtns"><button value="x">Abbrechen</button><button type="button" class="accent" id="eOk">Plan erstellen</button></div>`);
    $('#eOk').onclick = () => { const here = [...$('#dlgBody').querySelectorAll('.spList input:checked')].map(c => sp[+c.dataset.i]); const paper = $('#eP').value; $('#dlg').close(); openHTML(escapePlanHTML(objects, { ...meta(), here, paper })); };
  };
};
function openHTML(html) {
  const w = window.open('', '_blank');
  if (!w) { toast('Neues Fenster wurde blockiert – bitte Pop-ups für den Lagerplaner erlauben.'); return; }
  w.document.open(); w.document.write(html); w.document.close();
}
async function exportGLB() {
  toast('3D-Modell wird exportiert …', 2000);
  const root = new THREE.Group(); root.name = $('#projName').value || 'Lager';
  const keep = objects.map(o => o.group);
  keep.forEach(g => root.add(g));                  // vorübergehend umhängen, danach zurück in die Szene
  try {
    const glb = await new GLTFExporter().parseAsync(root, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
    saveFile(`${fileBase()}_3D-Modell.glb`, new Blob([glb], { type: 'model/gltf-binary' }));
  } catch (e) { toast('Export fehlgeschlagen: ' + e.message, 5000); }
  finally { keep.forEach(g => scene.add(g)); invalidate(); }
}
function openReport() {
  const w = window.open('', '_blank');
  if (!w) { toast('Neues Fenster wurde blockiert – bitte Pop-ups für den Lagerplaner erlauben.'); return; }
  w.document.write('<p style="font-family:sans-serif">Bericht wird erstellt …</p>');
  setTimeout(() => {
    const image = renderImage(1920, 1080);
    const html = reportHTML({ name: $('#projName').value, objects, analysis: analyseAll(), rules, underlay, image, flowStats, date: new Date().toLocaleDateString('de-DE'), extraHTML: (picking && picking.on ? pickReportHTML(simulate(objects, picking), picking) : '') + floorReportHTML(objects) + strategyReportHTML(objects, strategy) + wrapperSummaryHTML(objects, econ) + (() => { const S = econNow(); return econReportHTML(S, S.op.fleet); })() + simReportHTML(lastSim) + (variants.length ? `<section class="page"><h2>Variantenvergleich</h2>${compareHTML([...variants, { name: 'Aktueller Stand', current: true, kpi: kpiNow() }])}</section>` : '') });
    w.document.open(); w.document.write(html); w.document.close();
  }, 60);
}

// ================================================================ Tastatur
window.addEventListener('keydown', e => {
  if (e.target && e.target.matches && e.target.matches('input, select, textarea')) return; // Menübefehle senden Tasten an window
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); saveProject(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateSel(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'c') { e.preventDefault(); copySel(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'x') { e.preventDefault(); copySel(true); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'v') { e.preventDefault(); pasteClip(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'a') { e.preventDefault(); selectMany(objects.filter(o => o.type !== 'hall' && o.info.kind !== 'flow').map(o => o.id)); return; }
  if (k === ' ') { spaceDown = true; e.preventDefault(); return; }
  const drawing = flowEdit || hallEdit || routeEdit || placing || drag;
  if (k.startsWith('arrow') && (drawing || e.ctrlKey || !selected() || selected().type === 'hall')) { // Ansicht verschieben (Strg+Pfeil: immer)
    e.preventDefault(); const f = e.shiftKey ? 0.35 : 0.12;
    panView(k === 'arrowleft' ? -f : k === 'arrowright' ? f : 0, k === 'arrowup' ? f : k === 'arrowdown' ? -f : 0); return;
  }
  if (k.startsWith('arrow') && selected() && selected().type !== 'hall') { e.preventDefault(); nudge(k, e.shiftKey ? 1 : e.altKey ? 0.01 : 0.1); return; }
  if (k === '+' || k === 'add' || (k === '=' && !e.ctrlKey)) { zoomView(1.25); return; }
  if (k === '-' || k === 'subtract') { zoomView(0.8); return; }
  if (k === 'home') { overview(); return; }
  if (k === 'delete' || k === 'entf') { deleteSel(); return; }
  if (k === 'r') rotateSel();
  if (k === 'f') { const o = selected(); if (o) focusOn(o); }
  if (hallEdit && (k === 'enter')) { finishHall(); return; }
  if (hallEdit && k === 'escape') { cancelHall(); return; }
  if (hallEdit && k === 'backspace') { hallPts.pop(); drawHallPreview(); return; }
  if (flowEdit && (k === 'enter' || k === 'escape')) { e.preventDefault(); finishFlow(); return; }
  if (hallEdit && k === 'enter') e.preventDefault();
  if (flowEdit && k === 'backspace') { flowPts.pop(); drawFlowPreview(); return; }
  if (k === 'escape' && placing) { cancelPlacing(); return; }
  if (k === 'escape' && drag) { moveObj(drag.o, drag.x0, drag.z0); drag = null; clearGuides(); syncWalls(true); return; }
  if (k === 'escape') { if (routeEdit) { routeEdit = null; setHint(); renderProps(); } else select(null); }
});

window.addEventListener('keyup', e => { if (e.key === ' ') spaceDown = false; });
// ---------------------------------------------------------------- Gruppenoperationen
function groupRect(list) { const rs = list.map(rect); return { x0: Math.min(...rs.map(r => r.x0)), x1: Math.max(...rs.map(r => r.x1)), z0: Math.min(...rs.map(r => r.z0)), z1: Math.max(...rs.map(r => r.z1)) }; }
function rotateGroup() {
  const list = selObjs().filter(o => o.type !== 'hall'); const G = groupRect(list), cx = (G.x0 + G.x1) / 2, cz = (G.z0 + G.z1) / 2;
  for (const o of list) { // 90° um die Gruppenmitte (gegen Uhrzeigersinn in der Draufsicht)
    const dx = o.x - cx, dz = o.z - cz;
    o.x = Math.round((cx + dz) * 100) / 100; o.z = Math.round((cz - dx) * 100) / 100;
    o.rotY = (o.rotY + Math.PI / 2) % (2 * Math.PI); o.group.position.set(o.x, 0, o.z); o.group.rotation.y = o.rotY;
    if (o.type === 'flow' || o.type === 'path') { o.params.pts = o.params.pts.map(p => ({ x: p.z, z: -p.x })); o.rotY = 0; build(o); }
    drawRoute(o);
  }
  rebuildSelBox(); commit('Drehen');
}
function duplicateGroup() {
  const list = selObjs().filter(o => o.type !== 'hall'); const G = groupRect(list), dz = (G.z1 - G.z0) + 3;
  const ids = list.map(o => addObject(o.type, { params: JSON.parse(JSON.stringify(o.params)), x: o.x, z: o.z + dz, rotY: o.rotY }).id);
  commit('Duplizieren'); selectMany(ids);
}
function alignGroup(mode) {
  const list = selObjs().filter(o => o.type !== 'hall'); if (list.length < 2) return;
  const G = groupRect(list), ref = rect(selected());
  for (const o of list) {
    const R = rect(o); let dx = 0, dz = 0;
    if (mode === 'left') dx = ref.x0 - R.x0; if (mode === 'right') dx = ref.x1 - R.x1; if (mode === 'cx') dx = (ref.x0 + ref.x1) / 2 - (R.x0 + R.x1) / 2;
    if (mode === 'top') dz = ref.z0 - R.z0; if (mode === 'bottom') dz = ref.z1 - R.z1; if (mode === 'cz') dz = (ref.z0 + ref.z1) / 2 - (R.z0 + R.z1) / 2;
    moveObj(o, Math.round((o.x + dx) * 100) / 100, Math.round((o.z + dz) * 100) / 100);
  }
  commit('Ausrichten');
}
// Abstände gleichmäßig: entlang einer Achse; gap = fester Abstand (z. B. Gangbreite) oder null = gleichmäßig verteilen
function spaceGroup(axis, gap) {
  const list = selObjs().filter(o => o.type !== 'hall'); if (list.length < 2) return;
  const k0 = axis === 'x' ? 'x0' : 'z0', k1 = axis === 'x' ? 'x1' : 'z1';
  const items = list.map(o => ({ o, R: rect(o) })).sort((a, b) => a.R[k0] - b.R[k0]);
  let pos = items[0].R[k0];
  if (gap == null) { const total = items[items.length - 1].R[k1] - items[0].R[k0], sizes = items.reduce((s, it) => s + it.R[k1] - it.R[k0], 0); gap = (total - sizes) / (items.length - 1); }
  for (const it of items) { const d = pos - it.R[k0], r2 = v => Math.round(v * 100) / 100; moveObj(it.o, r2(it.o.x + (axis === 'x' ? d : 0)), r2(it.o.z + (axis === 'z' ? d : 0))); pos += (it.R[k1] - it.R[k0]) + gap; }
  commit('Abstände');
}
function renderMultiProps() {
  const list = selObjs(), el = $('#props'); const types = [...new Set(list.map(o => o.type))];
  const same = types.length === 1 ? CATALOG[types[0]] : null, o = selected();
  const asts = [...new Set(objects.filter(v => v.info.kind === 'vehicle').map(v => +v.params.ast))].sort((a, b) => a - b);
  el.innerHTML = `<h2>${list.length} Objekte ausgewählt</h2><div class="sub">${types.map(t => CATALOG[t].label).join(', ')} · Strg/Shift+Klick ändert die Auswahl</div>
    <div class="grp">Gemeinsam</div><div class="btns"><button id="gRot">⟳ 90° drehen</button><button id="gCopy">Kopieren</button><button id="gPaste">Einfügen</button><button id="gDup">Duplizieren</button><button id="gDel" class="danger">Löschen</button></div>
    <div class="grp">Ausrichten am Hauptobjekt</div><div class="btns abtn"><button data-al="left">⇤ Links</button><button data-al="cx">↔ Mitte</button><button data-al="right">Rechts ⇥</button><button data-al="top">⤒ Oben</button><button data-al="cz">↕ Mitte</button><button data-al="bottom">Unten ⤓</button></div>
    <div class="grp">Abstände</div>
    <div class="f"><label>Abstand / Gangbreite [m]</label><input type="number" id="gGap" step="0.05" value="${asts.length ? asts[0] : 3.0}"></div>
    ${asts.length ? `<div class="btns">${asts.map(a => `<button data-gap="${a}">${f2(a)} m</button>`).join('')}</div><div class="muted" style="font-size:11.5px;margin-top:-4px">Arbeitsgangbreiten der Fahrzeuge im Plan</div>` : ''}
    <div class="btns"><button id="gGapX">Abstand in X setzen</button><button id="gGapZ">Abstand in Z setzen</button><button id="gEqX">X gleichmäßig</button><button id="gEqZ">Z gleichmäßig</button></div>
    ${same ? `<div class="grp">${esc(same.label)} – Werte für alle</div>${same.schema.filter(s => s[0] !== '#').map(s => field(s[0], s[1], s[2], s[3], s[4], s[5], o.params[s[0]])).join('')}` : ''}`;
  $('#gRot').onclick = rotateGroup; $('#gDup').onclick = duplicateGroup; $('#gCopy').onclick = () => copySel(); $('#gPaste').onclick = () => pasteClip(); $('#gDel').onclick = deleteSel;
  el.querySelectorAll('[data-al]').forEach(b => b.onclick = () => alignGroup(b.dataset.al));
  el.querySelectorAll('[data-gap]').forEach(b => b.onclick = () => { $('#gGap').value = b.dataset.gap; });
  const gap = () => parseFloat(String($('#gGap').value).replace(',', '.')) || 0;
  $('#gGapX').onclick = () => spaceGroup('x', gap()); $('#gGapZ').onclick = () => spaceGroup('z', gap());
  $('#gEqX').onclick = () => spaceGroup('x', null); $('#gEqZ').onclick = () => spaceGroup('z', null);
  el.querySelectorAll('[data-k]').forEach(inp => inp.onchange = () => {
    let v = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? parseFloat(inp.value) : inp.value;
    if (inp.type === 'number') { if (isNaN(v)) return; v = Math.min(+inp.max, Math.max(+inp.min, v)); if (inp.dataset.t === 'int') v = Math.round(v); }
    for (const q of list) { q.params[inp.dataset.k] = v; build(q); }
    rebuildSelBox(); commit('Parameter');
  });
}
// Pfeiltasten verschieben relativ zur Blickrichtung (auf Weltachsen gerundet)
let nudgeT = null;
// Ansicht mit der Tastatur verschieben/zoomen – auch während Zeichnen, Platzieren und Ziehen
function panView(sx, sy) { // sx/sy in Bruchteilen der sichtbaren Breite/Höhe (rechts/oben positiv)
  let right, fwd, w;
  if (camera.isOrthographicCamera) { right = new THREE.Vector3(1, 0, 0); fwd = new THREE.Vector3(0, 0, -1); w = (ortho.right - ortho.left) / ortho.zoom; }
  else {
    fwd = new THREE.Vector3().subVectors(orbit.target, camera.position); fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
    right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    w = 2 * camDist() * Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)) * persp.aspect;
  }
  const h = camera.isOrthographicCamera ? (ortho.top - ortho.bottom) / ortho.zoom : w / persp.aspect;
  const d = right.multiplyScalar(sx * w).add(fwd.multiplyScalar(sy * h));
  camera.position.add(d); orbit.target.add(d); orbit.update();
  if (placing && lastPtr) movePlacing(lastPtr);
  invalidate();
}
function zoomView(f) {
  if (camera.isOrthographicCamera) { ortho.zoom = Math.max(0.02, Math.min(50, ortho.zoom * f)); ortho.updateProjectionMatrix(); }
  else { const v = new THREE.Vector3().subVectors(camera.position, orbit.target).multiplyScalar(1 / f); camera.position.copy(orbit.target).add(v); }
  orbit.update(); invalidate();
}
// Am Bildrand automatisch mitschieben, solange gezeichnet, platziert oder gezogen wird
const edgePtr = { x: 0, y: 0, on: false };
window.addEventListener('pointermove', e => { edgePtr.x = e.clientX; edgePtr.y = e.clientY; edgePtr.on = true; }, true);
document.addEventListener('pointerleave', () => { edgePtr.on = false; });
function stepEdgePan(dt) {
  if (!edgePtr.on || !(flowEdit || hallEdit || routeEdit || placing || (drag && drag.moved))) return;
  const r = canvas.getBoundingClientRect(), m = 28;
  if (edgePtr.y < r.top - 60 || edgePtr.y > r.bottom + 60 || edgePtr.x < r.left - 60 || edgePtr.x > r.right + 60) return; // weit außerhalb (z. B. im Menü)
  const sx = edgePtr.x < r.left + m ? -1 : edgePtr.x > r.right - m ? 1 : 0, sy = edgePtr.y < r.top + m ? 1 : edgePtr.y > r.bottom - m ? -1 : 0;
  if (sx || sy) panView(sx * 0.5 * dt, sy * 0.5 * dt);
}
function nudge(k, step) {
  const o = selected();
  const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0;
  if (camera.isOrthographicCamera || f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
  const fw = Math.abs(f.x) > Math.abs(f.z) ? new THREE.Vector3(Math.sign(f.x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(f.z));
  const rt = new THREE.Vector3(-fw.z, 0, fw.x);
  const d = k === 'arrowup' ? fw : k === 'arrowdown' ? fw.clone().negate() : k === 'arrowright' ? rt : rt.clone().negate();
  for (const q of selSet.size > 1 ? selObjs().filter(q => q.type !== 'hall') : [o]) moveObj(q, Math.round((q.x + d.x * step) * 100) / 100, Math.round((q.z + d.z * step) * 100) / 100);
  clearTimeout(nudgeT); nudgeT = setTimeout(() => commit('Verschieben'), 500);
}

// ================================================================ Kamera
function applyViewVisibility() { sun.castShadow = viewMode !== 'top'; objects.forEach(o => o.group.traverse(c => { if (c.userData.wall || c.userData.roof) c.visible = viewMode !== 'top'; })); }
function setView(v) {
  document.querySelectorAll('#viewSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  const target = orbit.target.clone(); orbit.dispose();
  camera = v === 'top' ? ortho : persp;
  if (v === 'top') {
    const box = new THREE.Box3(); objects.forEach(o => box.expandByObject(o.group));
    const c = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3()), s = box.isEmpty() ? new THREE.Vector3(60, 0, 40) : box.getSize(new THREE.Vector3());
    const a = persp.aspect, h = Math.max(s.z, s.x / a) * 0.58;
    ortho.top = h; ortho.bottom = -h; ortho.left = -h * a; ortho.right = h * a; ortho.zoom = 1; ortho.updateProjectionMatrix();
    ortho.position.set(c.x, 200, c.z); ortho.lookAt(c.x, 0, c.z); target.set(c.x, 0, c.z);
  }
  viewMode = v; applyViewVisibility();
  orbit = makeOrbit(camera); orbit.target.copy(target); orbit.update();
  composer = null;
}
document.querySelectorAll('#viewSeg button').forEach(b => b.onclick = () => setView(b.dataset.v));
function focusOn(o) {
  if (!o || camera !== persp) return;
  const box = new THREE.Box3().setFromObject(o.group), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).length();
  const dir = persp.position.clone().sub(orbit.target).normalize();
  tween(0.6, t => { orbit.target.lerpVectors(fStart.t, c, t); persp.position.lerpVectors(fStart.p, c.clone().add(dir.clone().multiplyScalar(Math.max(6, s * 1.2))), t); });
  const fStart = { t: orbit.target.clone(), p: persp.position.clone() };
}
function overview() {
  const box = new THREE.Box3(); objects.forEach(o => box.expandByObject(o.group));
  if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  const d = Math.max(s.x, s.z) * 0.85;
  orbit.target.set(c.x, 0, c.z); persp.position.set(c.x + d * 0.55, d * 0.6, c.z + d * 0.8); orbit.update();
}

// ================================================================ Animation
const tweens = [];
function tween(dur, fn, done) { const t = { dur, t: 0, fn, done }; tweens.push(t); return t; }
let jobs = [];   // laufende Fahraufträge
let orbitFly = null;
let followVeh = null;

function nearestRackFace(x, z) {
  let best = null;
  for (const o of objects.filter(o => o.info.kind === 'rack')) {
    const R = rect(o);
    const dx = x < R.x0 ? R.x0 - x : x > R.x1 ? x - R.x1 : 0, dz = z < R.z0 ? R.z0 - z : z > R.z1 ? z - R.z1 : 0;
    const d = Math.hypot(dx, dz);
    if (!best || d < best.d) {
      let dir;
      if (R.along === 'x') dir = z < (R.z0 + R.z1) / 2 ? -Math.PI / 2 : Math.PI / 2; // Fahrtrichtung zum Regal (rotY, 0 = +X)
      else dir = x < (R.x0 + R.x1) / 2 ? 0 : Math.PI;
      best = { o, d, R, dir };
    }
  }
  return best;
}
// Heading-Konvention: Fahrzeug-Vorderseite zeigt nach +X lokal; rotY = -atan2(dz, dx)
const headingTo = (ax, az, bx, bz) => -Math.atan2(bz - az, bx - ax);
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

function makeProgram(o) {
  const steps = []; const pts = [{ x: o.x, z: o.z }, ...o.route];
  let h = o.rotY;
  for (let i = 1; i < pts.length; i++) {
    const nh = headingTo(pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z);
    steps.push({ t: 'turn', to: h + angDiff(h, nh) }); h = h + angDiff(h, nh);
    steps.push({ t: 'move', to: pts[i] });
  }
  const end = pts[pts.length - 1];
  const face = nearestRackFace(end.x, end.z);
  const isVna = o.type === 'vna';
  let storeH = o.anim.storeHeight;
  if (storeH == null && face) { const lv = face.o.info.topLevel || 0; storeH = Math.min(o.params.liftHeight, Math.max(0, lv * (face.o.params.levels > 2 ? 0.5 : 1))); }
  storeH = Math.min(storeH ?? 2, o.params.liftHeight);
  if (face) {
    const want = face.dir; // Fahrzeug bzw. Gabel soll zum Regal zeigen
    if (isVna) steps.push({ t: 'turret', to: angDiff(h, want) > 0 ? Math.PI : 0 });
    else if (o.type !== 'pallettruck') { steps.push({ t: 'turn', to: h + angDiff(h, want) }); h = h + angDiff(h, want); }
  }
  steps.push({ t: 'lift', to: storeH + 0.12 });
  steps.push({ t: 'deposit', h: storeH });
  steps.push({ t: 'wait', d: 0.4 });
  steps.push({ t: 'lift', to: 0.15 });
  if (isVna) steps.push({ t: 'turret', to: TURRET_REST });
  // zurück zum Start
  for (let i = pts.length - 2; i >= 0; i--) {
    const cur = pts[i + 1], nx = pts[i];
    const nh = headingTo(cur.x, cur.z, nx.x, nx.z);
    steps.push({ t: 'turn', to: h + angDiff(h, nh) }); h = h + angDiff(h, nh);
    steps.push({ t: 'move', to: nx });
  }
  steps.push({ t: 'turn', to: h + angDiff(h, o.rotY) });
  return steps;
}
function makeLoad() {
  const g = new THREE.Group(), m = materials();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.144, 0.8), m.wood); deck.position.y = 0.072; g.add(deck);
  const load = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.1, 0.78), new THREE.MeshStandardMaterial({ color: 0xb8895a, roughness: 0.8 })); load.position.y = 0.144 + 0.55; g.add(load);
  g.traverse(c => { c.castShadow = c.receiveShadow = true; });
  return g;
}
// Last am Fahrzeug befestigen (Gabel, Schwenkgabel oder AMR-Plattform)
function attachLoad(o, load) {
  const v = o.group.userData.vehicle;
  if (o.type === 'vna' || o.type === 'multiway') { load.rotation.y = Math.PI / 2; load.position.set(0, 0.12, 0.6); (o.type === 'multiway' ? v.turret.children[0] : v.turret).add(load); if (o.type === 'multiway') { load.rotation.y = 0; load.position.set(0, 0.08, 0.7); } }
  else if (o.type === 'amr') { load.position.set(0, 0.34, 0); v.carriage.add(load); }
  else if (o.type === 'picker_v') { load.position.set(1.6, 0.08, 0); v.carriage.add(load); }
  else { load.position.set(o.type === 'pallettruck' || o.type === 'picker_h' ? 0.62 : 0.78 + 0.05 * v.stages.length, 0.08 + (v.loadDY || 0), 0); v.carriage.add(load); }
}
// Programm für ein Fahrzeug: alle zugeordneten Materialflüsse nacheinander, beladen hin, leer zurück, endlos
function makeFlowProgram(v, flows) {
  const steps = [];
  for (const f of flows) {
    const pts = f.params.pts.map(p => ({ x: p.x + f.x, z: p.z + f.z }));
    let h = headingTo(pts[0].x, pts[0].z, pts[1].x, pts[1].z);
    steps.push({ t: 'teleport', x: pts[0].x, z: pts[0].z, rot: h }, { t: 'pickup' });
    for (let i = 1; i < pts.length; i++) { const nh = headingTo(pts[i - 1].x, pts[i - 1].z, pts[i].x, pts[i].z); steps.push({ t: 'turn', to: h + angDiff(h, nh) }); h = h + angDiff(h, nh); steps.push({ t: 'move', to: pts[i] }); }
    const end = pts[pts.length - 1], face = nearestRackFace(end.x, end.z), lifts = v.info.lifts !== false && v.params.liftHeight > 0.3;
    let storeH = 0.15;
    if (face && face.d < 4 && lifts) {
      const top = face.o.info.topLevel || 0, lv = face.o.params.levels || 2;
      const pitch = lv > 1 ? top / (lv - 1) : 0, reach = pitch ? Math.floor(Math.min(top, v.params.liftHeight) / pitch) : 0;
      storeH = reach > 0 ? (1 + Math.floor(Math.random() * reach)) * pitch : 0.15;
      if (v.info.sideForks) steps.push({ t: 'turret', to: angDiff(h, face.dir) > 0 ? Math.PI : 0 });
      else if (v.type !== 'amr' && v.type !== 'tugger') { steps.push({ t: 'turn', to: h + angDiff(h, face.dir) }); h = h + angDiff(h, face.dir); }
    }
    if (lifts) steps.push({ t: 'lift', to: storeH + 0.12 });
    steps.push({ t: 'deposit' }, { t: 'wait', d: 0.4 });
    if (lifts) steps.push({ t: 'lift', to: 0.15 });
    if (v.info.sideForks) steps.push({ t: 'turret', to: TURRET_REST });
    for (let i = pts.length - 2; i >= 0; i--) { const cur = pts[i + 1], nx = pts[i], nh = headingTo(cur.x, cur.z, nx.x, nx.z); steps.push({ t: 'turn', to: h + angDiff(h, nh) }); h = h + angDiff(h, nh); steps.push({ t: 'move', to: nx }); }
  }
  return steps;
}
function playJobs(list) {
  stopJobs();
  list = (list || objects.filter(o => o.info.kind === 'vehicle')).filter(o => o.route && o.route.length);
  if (!list.length) { toast('Kein Fahrzeug mit Route – Fahrzeug wählen und „Route zeichnen“.'); return false; }
  select(null);
  for (const o of list) {
    const load = makeLoad();
    const v = o.group.userData.vehicle;
    if (o.type === 'vna') { load.rotation.y = Math.PI / 2; load.position.set(0, 0.12, 0.6); v.turret.add(load); }
    else { load.position.set(o.type === 'pallettruck' ? 0.62 : 0.78, 0.08, 0); v.carriage.add(load); }
    jobs.push({ o, steps: makeProgram(o), i: 0, st: null, load, h0: o.rotY, done: false });
  }
  followVeh = $('#aFollow').checked ? list[0] : null;
  return true;
}
function stopJobs() {
  for (const j of jobs) {
    if (j.load && j.load.parent) j.load.parent.remove(j.load);
    (j.dropped || []).forEach(d => d.load.parent && d.load.parent.remove(d.load));
    const o = j.o; o.group.position.set(o.x, 0, o.z); o.group.rotation.y = o.rotY; setLift(o.group, 0); setTurret(o.group, TURRET_REST);
  }
  jobs = []; followVeh = null;
}
function stepJobs(dt) {
  for (const j of jobs) {
    if (j.done) continue;
    const s = j.steps[j.i]; const g = j.o.group, v = g.userData.vehicle, speed = j.o.params.speed;
    if (j.dropped) for (const d of j.dropped.splice(0)) { d.t += dt; if (d.t < 8) j.dropped.push(d); else if (d.load.parent) d.load.parent.remove(d.load); }
    if (!s) { if (j.loop) { j.i = 0; continue; } j.done = true; continue; }
    let fin = false;
    if (s.t === 'turn') { const d = angDiff(g.rotation.y, s.to), w = 1.1 * dt; if (Math.abs(d) <= w) { g.rotation.y = s.to; fin = true; } else g.rotation.y += Math.sign(d) * w; }
    else if (s.t === 'move') { const dx = s.to.x - g.position.x, dz = s.to.z - g.position.z, d = Math.hypot(dx, dz), st = speed * dt; if (d <= st) { g.position.x = s.to.x; g.position.z = s.to.z; fin = true; } else { g.position.x += dx / d * st; g.position.z += dz / d * st; } }
    else if (s.t === 'lift') { const d = s.to - v.lift, st = 0.45 * dt; if (Math.abs(d) <= st) { setLift(g, s.to); fin = true; } else setLift(g, v.lift + Math.sign(d) * st); }
    else if (s.t === 'turret') { const d = s.to - v.turret.rotation.y, st = 1.2 * dt; if (Math.abs(d) <= st) { setTurret(g, s.to); fin = true; } else setTurret(g, v.turret.rotation.y + Math.sign(d) * st); }
    else if (s.t === 'deposit') { if (j.load) { scene.attach(j.load); if (j.dropped) j.dropped.push({ load: j.load, t: 0 }); j.load = null; } fin = true; }
    else if (s.t === 'teleport') { g.position.set(s.x, 0, s.z); g.rotation.y = s.rot; setLift(g, 0.15); if (v.turret) setTurret(g, TURRET_REST); fin = true; }
    else if (s.t === 'pickup') { if (!j.load && j.carry) { j.load = makeLoad(); attachLoad(j.o, j.load); } fin = true; }
    else if (s.t === 'wait') { s.e = (s.e || 0) + dt; fin = s.e >= s.d; }
    if (fin) j.i++;
  }
  if (jobs.length && jobs.every(j => j.done) && !jobs.finished) { jobs.finished = true; onSequenceEnd(); }
}

// Verschieberegal: Gang öffnen (animiert)
function playMobile() {
  const list = objects.filter(o => o.type === 'mobile' || o.type === 'mobileshelf');
  if (!list.length) { toast('Kein Verschieberegal oder Rollregal im Plan.'); return false; }
  for (const o of list) {
    const units = o.group.userData.mobileUnits, p = o.params;
    const from = Math.min(p.openAisle, p.units), to = from === 0 ? p.units : (from + Math.ceil(p.units / 2)) % (p.units + 1);
    const gap = o.group.userData.mobileGap ?? 0.08;
    const pos = open => { let z = -o.info.footprint.d / 2; return units.map((u, i) => { if (i > 0) z += gap; if (i === open + 1) z += p.aisleWidth; const c = z + u.d / 2; z += u.d; return c; }); };
    const a = pos(from), b = pos(to);
    const dist = Math.max(...a.map((v, i) => Math.abs(b[i] - v)));
    tween(Math.max(2, dist / 0.35), t => { const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; units.forEach((u, i) => u.obj.position.z = a[i] + (b[i] - a[i]) * e); },
      () => { o.params.openAisle = to; build(o); commit('Verschieberegal'); onSequenceEnd(); });
  }
  return true;
}
function playOrbit() {
  const c = orbit.target.clone(); const off = persp.position.clone().sub(c);
  const r = Math.hypot(off.x, off.z), y = off.y, a0 = Math.atan2(off.z, off.x);
  setView('3d');
  orbitFly = tween(24, t => { const a = a0 + t * Math.PI * 2; persp.position.set(c.x + r * Math.cos(a), c.y + y, c.z + r * Math.sin(a)); persp.lookAt(c); }, () => { orbitFly = null; onSequenceEnd(); });
  return true;
}
// Materialfluss als bewegte Ladeeinheiten entlang der Pfeile
let flowAnim = null;
function playFlows() {
  let flows = objects.filter(o => o.type === 'flow' && o.params.pts.length > 1);
  if (!flows.length) { toast('Noch kein Materialfluss gezeichnet – Leitfaden Schritt 5.'); return false; }
  stopFlows(); stopJobs(); select(null);
  // Fahrzeuge mit zugeordneten Flüssen fahren selbst
  const byVeh = new Map();
  for (const f of flows) { const v = byId(f.params.vehicle); if (v && v.info.kind === 'vehicle') { if (!byVeh.has(v)) byVeh.set(v, []); byVeh.get(v).push(f); } }
  for (const [v, fl] of byVeh) jobs.push({ o: v, steps: makeFlowProgram(v, fl), i: 0, load: null, carry: v.type !== 'tugger', loop: true, dropped: [], done: false });
  if (jobs.length) followVeh = $('#aFollow').checked ? jobs[0].o : null;
  flows = flows.filter(f => !byVeh.has(byId(f.params.vehicle)));
  if (!flows.length) { flowAnim = { grp: new THREE.Group(), items: [], t: 0 }; scene.add(flowAnim.grp); setTimeout(() => { if (flowAnim) { stopFlows(); stopJobs(); onSequenceEnd(); } }, 45000); return true; }
  const grp = new THREE.Group(), items = [], m = materials();
  for (const f of flows) {
    const pts = f.params.pts.map(p => new THREE.Vector3(p.x + f.x, 0, p.z + f.z));
    const segs = []; let L = 0; for (let i = 0; i < pts.length - 1; i++) { const l = pts[i].distanceTo(pts[i + 1]); segs.push({ a: pts[i], b: pts[i + 1], l, s: L }); L += l; }
    const n = Math.max(2, Math.min(14, Math.round(Math.sqrt(+f.params.qty || 1) / 1.5)));
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.params.color), roughness: 0.6 });
    for (let k = 0; k < n; k++) {
      const box = new THREE.Group();
      const pal = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.14, 1.2), m.wood); pal.position.y = 0.07; box.add(pal);
      const ld = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.9, 1.18), mat); ld.position.y = 0.6; box.add(ld);
      box.traverse(c => { c.castShadow = true; });
      grp.add(box); items.push({ box, segs, L, off: k / n, speed: 2.2 });
    }
  }
  scene.add(grp);
  flowAnim = { grp, items, t: 0 };
  setTimeout(() => { if (flowAnim) { stopFlows(); stopJobs(); onSequenceEnd(); } }, 45000);
  return true;
}
function stepFlows(dt) {
  if (!flowAnim) return;
  flowAnim.t += dt;
  for (const it of flowAnim.items) {
    const d = ((flowAnim.t * it.speed / it.L) + it.off) % 1 * it.L;
    const sg = it.segs.find(s => d >= s.s && d <= s.s + s.l) || it.segs[it.segs.length - 1];
    const t = Math.min(1, (d - sg.s) / sg.l);
    it.box.position.lerpVectors(sg.a, sg.b, t);
    it.box.rotation.y = -Math.atan2(sg.b.z - sg.a.z, sg.b.x - sg.a.x) + Math.PI / 2;
  }
}
function stopFlows() { if (!flowAnim) return; scene.remove(flowAnim.grp); flowAnim.grp.traverse(c => { if (c.geometry) c.geometry.dispose(); }); flowAnim = null; invalidate(); }
function stopAll() { stopSim(); stopPick(); stopFlows(); stopJobs(); invalidate(); tweens.length = 0; orbitFly = null; if (recorder) stopRecording(); }

// ================================================================ Video
let recorder = null, recChunks = [];
function startRecording() {
  const [w, h] = $('#aRes').value.split('x').map(Number);
  fixedSize = [w, h]; resize(w, h, false); composer = null;
  const stream = canvas.captureStream(60);
  const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mime = types.find(t => MediaRecorder.isTypeSupported(t));
  recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(w * h * 60 * 0.15) });
  recChunks = [];
  recorder.ondataavailable = e => e.data.size && recChunks.push(e.data);
  recorder.onstop = () => {
    const blob = new Blob(recChunks, { type: 'video/webm' });
    saveFile(`${fileBase()}_${stamp()}.webm`, blob);
  };
  recorder.start(250); $('#recBadge').hidden = false;
}
function stopRecording() {
  if (!recorder) return;
  recorder.stop(); recorder = null; $('#recBadge').hidden = true;
  fixedSize = null; composer = null; onResize(); invalidate();
}
function onSequenceEnd() { if (recorder && !jobs.some(j => !j.done) && !tweens.length && !flowAnim) setTimeout(() => { if (recorder) stopRecording(); }, 800); }
function startSeq(fn) {
  if ($('#aRec').checked && !recorder) startRecording();
  if (!fn()) { if (recorder) stopRecording(); }
  invalidate();
}
$('#aPlay').onclick = () => startSeq(() => playJobs());
$('#aMobile').onclick = () => startSeq(playMobile);
$('#aOrbit').onclick = () => startSeq(playOrbit);
$('#aFlow').onclick = () => startSeq(playFlows);
$('#aStop').onclick = () => stopAll();

// ================================================================ Bildexport
const fileBase = () => ($('#projName').value || 'Lager').replace(/[^\wäöüÄÖÜß\-]+/g, '_');
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
let exportCredit = true;
function exportImage(w, h, transparentBg = false) {
  const prevSel = selBox && selBox.visible, prevHover = hoverBox && hoverBox.visible;
  if (selBox) selBox.visible = false; if (hoverBox) hoverBox.visible = false;
  const old = renderer.getSize(new THREE.Vector2()), oldPR = renderer.getPixelRatio();
  renderer.setPixelRatio(1); resize(w, h, false); composer = null;
  const bg = scene.background; if (transparentBg) scene.background = null;
  const q = quality; quality = 'high'; renderFrame(); quality = q;
  let url = canvas.toDataURL('image/png');
  if (exportCredit) { // Versions- und Urheberrechtsvermerk unten rechts
    const c2 = document.createElement('canvas'); c2.width = w; c2.height = h; const x = c2.getContext('2d');
    x.drawImage(canvas, 0, 0); const fs = Math.max(12, Math.round(h / 90)); x.font = `500 ${fs}px Inter, Ubuntu, sans-serif`;
    const t = FOOTER_TEXT, tw = x.measureText(t).width; x.fillStyle = 'rgba(20,22,26,0.55)'; x.fillRect(w - tw - fs * 1.6, h - fs * 2.1, tw + fs * 1.6, fs * 2.1);
    x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(t, w - tw - fs * 0.8, h - fs * 1.05); url = c2.toDataURL('image/png');
  }
  scene.background = bg; if (selBox) selBox.visible = prevSel; if (hoverBox) hoverBox.visible = prevHover;
  renderer.setPixelRatio(oldPR); composer = null; resize(old.x, old.y, false); onResize(); invalidate();
  fetch(url).then(r => r.blob()).then(b => saveFile(`${fileBase()}_${w}x${h}_${stamp()}.png`, b));
}
$('#bShot').onclick = () => {
  const max = renderer.capabilities.maxRenderbufferSize || 8192;
  const opts = [[1920, 1080, 'Full HD'], [3840, 2160, '4K UHD'], [7680, 4320, '8K'], [4961, 3508, 'A4 quer, 300 dpi'], [7016, 4961, 'A3 quer, 300 dpi']].filter(o => o[0] <= max && o[1] <= max);
  dialog(`<h2>Bild exportieren</h2><p class="muted">Aktuelle Kameraansicht als PNG, gerendert in hoher Qualität mit Umgebungsverdeckung.</p>
    <div class="f"><label>Auflösung</label><select id="eRes">${opts.map((o, i) => `<option value="${i}" ${i === 1 ? 'selected' : ''}>${o[2]} (${o[0]}×${o[1]})</option>`).join('')}</select></div>
    <div class="f"><label>Transparenter Hintergrund</label><input type="checkbox" id="eTr"></div>
    <div class="f"><label>Version und © einblenden</label><input type="checkbox" id="eCr" checked></div>
    <div class="dlgBtns"><button value="x">Abbrechen</button><button type="button" class="accent" id="eGo">Exportieren</button></div>`);
  $('#eGo').onclick = () => { const o = opts[+$('#eRes').value], tr = $('#eTr').checked; exportCredit = $('#eCr').checked; $('#dlg').close(); toast('Bild wird gerendert …'); setTimeout(() => exportImage(o[0], o[1], tr), 50); };
};

// ================================================================ Allgemeine UI
function dialog(html) { $('#dlgBody').innerHTML = html; $('#dlg').showModal(); }
let toastT = null;
function toast(t, ms = 2600) { const el = $('#toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms); }
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

$('#bNew').onclick = async () => { if (projectOpen) await saveProject(true, true); home.show(); };
$('#bSave').onclick = () => saveProject(false);
$('#bUndo').onclick = undo; $('#bRedo').onclick = redo;
$('#projName').onchange = () => commit('Name');
$('#quality').onchange = e => { quality = e.target.value; composer = null; sun.shadow.mapSize.setScalar(quality === 'high' ? 4096 : 2048); sun.shadow.map?.dispose(); sun.shadow.map = null; };

// ================================================================ Regalprüfung (DIN EN 15635)
function focusPoint(p) {
  if (!p || camera !== persp) return;
  const c = new THREE.Vector3(p.x, p.y, p.z), dir = persp.position.clone().sub(orbit.target).normalize();
  const s = { t: orbit.target.clone(), p: persp.position.clone() };
  tween(0.6, t => { orbit.target.lerpVectors(s.t, c, t); persp.position.lerpVectors(s.p, c.clone().add(dir.clone().multiplyScalar(9)), t); });
}

// ================================================================ Beispiellager

// ================================================================ Start
renderCatalog();
$('#footText').innerHTML = `${esc(FOOTER_TEXT)} · <a href="handbuch/index.html" target="_blank" title="Handbuch öffnen (F1)">Handbuch</a>`;
window.addEventListener('keydown', e => { if (e.key === 'F1') { e.preventDefault(); window.open('handbuch/index.html', '_blank'); } });
document.title = `Lagerplaner 3D ${APP_VERSION}`;

// ================================================================ Projekte: Startseite, Assistent, Öffnen
function openProject(d, fresh = false) {
  undoStack.length = 0; redoStack.length = 0; lastState = null; lastThumb = null; saveProject.thumbT = 0;
  load(d);
  if (!d.camera || fresh) { setView('3d'); overview(); }
  commit('Öffnen'); setHint(); setLeftTab(fresh ? 'guide' : leftTab);
  if (fresh) { saveProject(true, true); toast('Projekt angelegt – jetzt Schritt für Schritt einrichten.', 4000); }
}
const home = initHome({
  api: () => api, hasProject: () => projectOpen,
  loadData: d => openProject(d), create: d => openProject(d, true), onHide: () => invalidate(),
});
(async function init() {
  // Startet immer mit der leeren Projektübersicht
  for (let i = 0; i < 20 && api === false; i++) await new Promise(r => setTimeout(r, 50)); // kurz auf den lokalen Server warten
  home.show(); setHint();
})();

// Rendern nur bei Änderungen (schont Akku und integrierte Grafik)
window.addEventListener('pointermove', e => { if (e.buttons) invalidate(); });
window.addEventListener('pointerup', invalidate); window.addEventListener('wheel', invalidate, { passive: true });
window.addEventListener('keydown', invalidate); window.addEventListener('change', invalidate, true); window.addEventListener('click', invalidate, true);
new ResizeObserver(invalidate).observe($('#view'));
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const animating = tweens.length > 0 || jobs.some(j => !j.done) || !!recorder || !!flowAnim || !!pickAnim || !!simPlay;
  stepFlows(dt); stepPick(dt); stepSim(dt); stepEdgePan(dt);
  for (let i = tweens.length - 1; i >= 0; i--) { const t = tweens[i]; t.t += dt; const k = Math.min(1, t.t / t.dur); t.fn(k); if (k >= 1) { tweens.splice(i, 1); t.done && t.done(); } }
  stepJobs(dt);
  if (followVeh) { const p = followVeh.group.position; const off = persp.position.clone().sub(orbit.target); orbit.target.lerp(new THREE.Vector3(p.x, 1.5, p.z), 0.08); persp.position.copy(orbit.target).add(off); }
  let moved = false;
  if (!orbitFly) moved = orbit.update();
  if (animating || moved || dirty > 0) { renderFrame(); if (dirty > 0) dirty--; }
});

// für Tests / Konsole
window.lager = { camTarget: () => orbit.target.toArray().map(v => +v.toFixed(2)), drawing: () => !!flowEdit, renderInfo: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geos: renderer.info.memory.geometries, tex: renderer.info.memory.textures, progs: renderer.info.programs.length }), catalog: () => CATALOG, home: () => home, saveProject, addObject, commit, setView, selectMany, playFlows, screenOf: (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera), r = canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; }, focusPoint, objects: () => objects, analyse: () => analyseAll(), rules: () => rules, load, serialize, exportImage, playJobs, playMobile, setView, select, overview, isOpen: () => projectOpen, duplicateSel, copySel, pasteClip, editCmd, openReport, openStrategy, strategy: () => strategy, setStrategy: st => { strategy = normStrategy(st); commit('Lagerstrategie'); }, openAuto, autoCfg: () => autoCfg, runSim: () => { lastSim = runFleetSim(objects, econ, simCfg); return lastSim; }, playSim, showHeat, simState: () => !!simPlay, openEval, kpiNow, saveVariant, openVariant, variants: () => variants, econ: () => econ, picking: () => picking, openPicking, setPicking: p => { picking = normPicking(p); commit('Kommissionierung'); refreshPickOverlay(); }, playPick };
