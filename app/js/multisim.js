// Mehrfahrzeug-Simulation: alle Materialflüsse gleichzeitig, Fahrzeugpools (Original + ergänzte Fahrzeuge),
// Wegsuche um Regale (A* im 0,5-m-Raster), Begegnungen/Stau in Gängen, Auslastung, Heatmap und Aufzeichnung für die Wiedergabe.
import { rect } from './checks.js';
import { CELL, buildGrid, cellOf, inflate, astar, freeWidth, plen } from './route.js';
import { flowPath } from './strategy.js';

export const DEFAULT_SIM = { minutes: 60, peak: 130, dmin: 2.6, seed: 7 };
export const SIM_LABELS = { minutes: 'Simulierte Zeit [min]', peak: 'Spitzenfaktor [% des Ø-Stundenwerts]', dmin: 'Mindestabstand zwischen Fahrzeugen [m]' };

const f1 = v => (Math.round(v * 10) / 10).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f0 = v => Math.round(v).toLocaleString('de-DE');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 1e9) / 1e9; }; }

export function runFleetSim(objects, E, S = DEFAULT_SIM) {
  const F = E.fleet, rnd = rng(S.seed || 7), T = Math.max(5, S.minutes) * 60, dt = 0.5;
  const veh = objects.filter(o => o.info.kind === 'vehicle');
  const flows = objects.filter(o => o.type === 'flow' && o.params.pts.length > 1 && veh.some(v => v.id === o.params.vehicle));
  if (!flows.length) return { err: 'Keine Materialflüsse mit zugeordnetem Fahrzeug. Materialfluss wählen und rechts ein Flurförderzeug zuordnen.' };
  const G = buildGrid(objects), blkCache = new Map();
  const blkFor = r => { const k = Math.round(r * 2) / 2; if (!blkCache.has(k)) blkCache.set(k, inflate(G, k)); return blkCache.get(k); };
  const racks = objects.filter(o => o.info.kind === 'rack');
  const rackAt = (x, z) => { let best = null, bd = 4; for (const r of racks) { const R = rect(r), d = Math.hypot(Math.max(R.x0 - x, 0, x - R.x1), Math.max(R.z0 - z, 0, z - R.z1)); if (d < bd) { bd = d; best = r; } } return best; };
  // Fahrzeugpools
  const pools = new Map();
  for (const f of flows) { const base = veh.find(v => v.id === f.params.vehicle); const id = base.params.fleetOf && veh.some(v => v.id === base.params.fleetOf) ? base.params.fleetOf : base.id; if (!pools.has(id)) pools.set(id, { id, queue: [], members: [] }); }
  const V = [];
  for (const [id, P] of pools) for (const o of veh.filter(v => v.id === id || v.params.fleetOf === id)) {
    const w = Math.max(0.8, Math.min(o.info.footprint.d || 1.2, 2.5));
    const st = { o, pool: P, x: o.x, z: o.z, dir: { x: Math.cos(-o.rotY), z: Math.sin(-o.rotY) }, w, r: Math.max(0.35, w / 2 - 0.1), speed: Math.max(0.3, (+o.params.speed || 2) * F.speedFactor / 100),
      legs: [], li: 0, pi: 0, waitRun: 0, pass: 0, deadlocks: 0, hold: 0, lift: 0, liftTo: 0, loaded: false, task: null, busy: 0, wait: 0, dist: 0, done: 0, waitEvents: 0, waiting: false, idx: V.length };
    P.members.push(st); V.push(st);
  }
  // Aufträge erzeugen (Poisson-Ankünfte über die simulierte Zeit)
  const tasks = [];
  const shiftH = Math.max(1, F.shifts * F.hours);
  for (const f of flows) {
    const base = veh.find(v => v.id === f.params.vehicle), pid = base.params.fleetOf && pools.has(base.params.fleetOf) ? base.params.fleetOf : base.id;
    const per = base.type === 'tugger' ? Math.max(1, (base.params.trailers || 3) * 2) : 1;
    const rate = (+f.params.qty || 0) / per / (shiftH * 3600) * (S.peak / 100);
    const pts = flowPath(f, objects).pts; // an FIFO-Regalen: Einlagern hinten, Auslagern vorn
    const e = pts[pts.length - 1], s0 = pts[0], rk = rackAt(e.x, e.z), rk0 = rackAt(s0.x, s0.z);
    const hAvg = (rk ? (rk.info.topLevel || 0) / 2 : 0) + (rk0 ? (rk0.info.topLevel || 0) / 2 : 0);
    const st = { f, pts, hAvg, n: 0, done: 0, lead: 0, maxQ: 0, rev: pts.slice().reverse(), lifts: base.info.lifts !== false };
    f._sim = st;
    if (rate <= 0) continue;
    let t = -Math.log(1 - rnd()) / rate * 0.5;
    while (t < T) { tasks.push({ t, f: st, pool: pools.get(pid) }); st.n++; t += -Math.log(1 - rnd()) / rate; }
  }
  tasks.sort((a, b) => a.t - b.t);
  const heat = new Float32Array(G.nx * G.nz), jam = new Float32Array(G.nx * G.nz);
  const frames = []; let ti = 0, nextRec = 0;
  const legFor = (v, kind, pts, extra = {}) => ({ kind, pts, ...extra });
  const assign = (v, task) => {
    const fs = task.f, start = fs.pts[0];
    const blk = blkFor(v.r);
    const to = astar(G, blk, { x: v.x, z: v.z }, start);
    const hUp = fs.lifts ? fs.hAvg : 0, tl = fs.lifts ? 2 * fs.hAvg / Math.max(0.05, F.liftSpeed) : 0;
    v.legs = [legFor(v, 'drive', to), legFor(v, 'hold', null, { t: F.handling / 2 + tl / 2 + 5, liftTo: hUp / 2, pick: true }), legFor(v, 'drive', fs.pts, { loaded: true }),
      legFor(v, 'hold', null, { t: F.handling / 2 + tl / 2 + 5, liftTo: hUp, drop: true }), legFor(v, 'drive', fs.rev)];
    v.li = 0; v.pi = 0; v.task = task; task.start = task.start ?? null;
  };
  for (let t = 0; t < T; t += dt) {
    while (ti < tasks.length && tasks[ti].t <= t) { const k = tasks[ti++]; k.pool.queue.push(k); k.pool.maxQ = Math.max(k.pool.maxQ || 0, k.pool.queue.length); k.f.maxQ = Math.max(k.f.maxQ, k.pool.queue.filter(q => q.f === k.f).length); }
    for (const P of pools.values()) while (P.queue.length) {
      const idle = P.members.filter(v => !v.task); if (!idle.length) break;
      const k = P.queue[0], s = k.f.pts[0];
      idle.sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z));
      P.queue.shift(); assign(idle[0], k);
    }
    for (const v of V) {
      v.waiting = false;
      if (!v.task) { // Rückkehr der Hubhöhe im Leerlauf
        v.lift += Math.sign(0 - v.lift) * Math.min(Math.abs(v.lift), F.liftSpeed * dt); continue;
      }
      v.busy += dt;
      const L = v.legs[v.li];
      if (!L) { v.task.f.done++; v.task.f.lead += t - v.task.t; v.done++; v.task = null; v.loaded = false; continue; }
      if (L.kind === 'hold') {
        L.e = (L.e || 0) + dt;
        v.lift += Math.sign(L.liftTo - v.lift) * Math.min(Math.abs(L.liftTo - v.lift), F.liftSpeed * dt);
        if (L.e >= L.t) { if (L.pick) v.loaded = true; if (L.drop) v.loaded = false; v.li++; v.pi = 0; }
        continue;
      }
      if (v.pi >= L.pts.length - 1) { v.li++; v.pi = 0; continue; }
      v.lift += Math.sign(0.15 - v.lift) * Math.min(Math.abs(0.15 - v.lift), F.liftSpeed * dt);
      const tgt = L.pts[v.pi + 1], dx = tgt.x - v.x, dz = tgt.z - v.z, d = Math.hypot(dx, dz);
      if (d < 1e-3) { v.pi++; continue; }
      const ux = dx / d, uz = dz / d;
      // Begegnungen: vorausfahrendes oder entgegenkommendes Fahrzeug im Mindestabstand?
      let blocked = false;
      if (v.pass > 0) v.pass -= dt; // Blockade aufgelöst: kurz zurücksetzen/ausweichen lassen
      else for (const o of V) {
        if (o === v || !o.task) continue;
        const rx = o.x - v.x, rz = o.z - v.z, dist = Math.hypot(rx, rz);
        if (dist > S.dmin + 0.3 || dist < 1e-3) continue;
        const ahead = (rx * ux + rz * uz) / dist; if (ahead < 0.55) continue;
        const odir = o.dir, dot = odir.x * ux + odir.z * uz;
        if (dot > 0.3) { blocked = true; break; } // gleiche Richtung: hinten warten
        if (dot < -0.3) { // Gegenverkehr: in engen Gängen hat das beladene / früher eingefahrene Fahrzeug Vorrang
          const wide = freeWidth(G, (v.x + o.x) / 2, (v.z + o.z) / 2, ux, uz) >= v.w + o.w + 0.4;
          if (wide) continue;
          const prioV = (v.loaded ? 2 : 0) + (v.task.t < o.task.t ? 1 : 0), prioO = (o.loaded ? 2 : 0) + (o.task.t < v.task.t ? 1 : 0);
          if (prioV < prioO || (prioV === prioO && v.idx > o.idx)) { blocked = true; break; }
        } else if (o.legs[o.li] && o.legs[o.li].kind === 'hold') { blocked = true; break; } // steht beim Ein-/Auslagern im Weg
      }
      if (blocked && v.waitRun > 20) { // gegenseitige Blockade (Deadlock): ein Fahrzeug weicht aus, 15 s Zeitzuschlag
        blocked = false; v.pass = 4; v.waitRun = 0; v.deadlocks++; v.wait += 15; v.busy += 15;
      }
      if (blocked) {
        v.waitRun += dt;
        if (!v.waitingPrev) v.waitEvents++;
        v.waiting = true; v.wait += dt; const [i, k] = cellOf(G, v.x, v.z); jam[k * G.nx + i] += dt; continue;
      }
      v.waitRun = 0;
      const step = Math.min(d, v.speed * dt);
      v.x += ux * step; v.z += uz * step; v.dist += step; v.dir = { x: ux, z: uz };
      if (step >= d - 1e-6) v.pi++;
    }
    for (const v of V) { v.waitingPrev = v.waiting; if (v.task) { const [i, k] = cellOf(G, v.x, v.z); heat[k * G.nx + i] += dt; } }
    if (t >= nextRec) { frames.push(V.map(v => [v.x, v.z, -Math.atan2(v.dir.z, v.dir.x), v.lift, v.loaded ? 1 : 0, v.waiting ? 1 : 0])); nextRec += 1; }
  }
  // Ergebnisse
  const hours = T / 3600;
  const vrows = V.map(v => ({ name: v.o.name, model: v.o.params.model || '', util: Math.min(1, v.busy / T), waitMin: v.wait / 60, waitShare: v.busy ? v.wait / v.busy : 0, km: v.dist / 1000, done: v.done, perH: v.done / hours, events: v.waitEvents }));
  const frows = flows.map(f => { const s = f._sim; return { name: f.params.name || f.name, n: s.n, done: s.done, open: s.n - s.done, lead: s.done ? s.lead / s.done : 0, maxQ: s.maxQ, veh: veh.find(v => v.id === f.params.vehicle).name }; });
  const tot = { tasks: tasks.length, done: frows.reduce((s, r) => s + r.done, 0), wait: V.reduce((s, v) => s + v.wait, 0) / 60, busy: V.reduce((s, v) => s + v.busy, 0) / 60, deadlocks: V.reduce((s, v) => s + v.deadlocks, 0) };
  // Engpässe: Zellen mit der längsten Wartezeit (zusammengefasst in 3-m-Bereichen)
  const spots = [], bucket = new Map(), B = Math.round(3 / CELL);
  for (let k = 0; k < G.nz; k++) for (let i = 0; i < G.nx; i++) { const w = jam[k * G.nx + i]; if (!w) continue; const key = ((k / B) | 0) * 10000 + ((i / B) | 0); bucket.set(key, (bucket.get(key) || 0) + w); }
  for (const [key, w] of bucket) { const bi = key % 10000, bk = (key / 10000) | 0; spots.push({ x: G.x0 + (bi + 0.5) * B * CELL, z: G.z0 + (bk + 0.5) * B * CELL, min: w / 60 }); }
  spots.sort((a, b) => b.min - a.min);
  let maxHeat = 0; for (const h of heat) maxHeat = Math.max(maxHeat, h);
  let maxJam = 0; for (const h of jam) maxJam = Math.max(maxJam, h);
  flows.forEach(f => delete f._sim);
  return { T, hours, vrows, frows, tot, spots: spots.slice(0, 6), grid: { x0: G.x0, z0: G.z0, nx: G.nx, nz: G.nz, cell: CELL }, heat, jam, maxHeat, maxJam, frames, ids: V.map(v => v.o.id), S };
}

// Heatmap als RGBA-Bild (für eine Bodentextur)
export function heatImage(R, mode = 'heat') {
  const { nx, nz } = R.grid, src = mode === 'jam' ? R.jam : R.heat, max = mode === 'jam' ? R.maxJam : R.maxHeat;
  const img = new Uint8ClampedArray(nx * nz * 4);
  if (!max) return { img, nx, nz };
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const v = src[k * nx + i]; if (!v) continue;
    const t = Math.min(1, Math.sqrt(v / max)), o = (k * nx + i) * 4;
    // blau → grün → gelb → rot
    const c = t < 0.33 ? [40, 120 + t * 3 * 135, 255 - t * 3 * 155] : t < 0.66 ? [40 + (t - 0.33) * 3 * 215, 255, 100 - (t - 0.33) * 3 * 100] : [255, 255 - (t - 0.66) * 3 * 220, 0];
    img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; img[o + 3] = 70 + t * 170;
  }
  return { img, nx, nz };
}

export function simParamsHTML(S, E) {
  const num = (k, l, min, max, step, v) => `<label class="f"><span>${l}</span><input type="number" data-s="${k}" value="${v}" min="${min}" max="${max}" step="${step}"></label>`;
  return `<div class="pkParams">${num('minutes', SIM_LABELS.minutes, 5, 480, 5, S.minutes)}${num('peak', SIM_LABELS.peak, 50, 400, 5, S.peak)}${num('dmin', SIM_LABELS.dmin, 1, 6, 0.1, S.dmin)}
    <p class="muted small">Schichtmodell, Verfügbarkeit, Geschwindigkeitsfaktor und Lastaufnahme aus „Auswertung → Flotte & Laden“ (${E.fleet.shifts} × ${f1(E.fleet.hours)} h).</p></div>`;
}

export function simResultHTML(R) {
  if (R.err) return `<p class="alErr">${esc(R.err)}</p>`;
  const pct = v => f0(v * 100) + ' %';
  const util = R.vrows.map(r => `<tr class="${r.util > 0.9 ? 'sel' : ''}"><td>${esc(r.name)}${r.model ? `<br><small class="muted">${esc(r.model)}</small>` : ''}</td><td class="num"><b>${pct(r.util)}</b></td><td class="num">${f0(r.done)}</td><td class="num">${f1(r.perH)}</td><td class="num">${f1(r.km)}</td><td class="num">${f1(r.waitMin)} min</td><td class="num">${pct(r.waitShare)}</td><td class="num">${r.events}</td></tr>`).join('');
  const fl = R.frows.map(r => `<tr class="${r.open > Math.max(2, r.n * 0.1) ? 'sel' : ''}"><td>${esc(r.name)}</td><td>${esc(r.veh)}</td><td class="num">${r.n}</td><td class="num">${r.done}</td><td class="num">${r.open}</td><td class="num">${f1(r.lead / 60)} min</td><td class="num">${r.maxQ}</td></tr>`).join('');
  const sp = R.spots.length ? `<ol class="alNotes">${R.spots.map(s => `<li>bei (${f1(s.x)} / ${f1(s.z)}): ${f1(s.min)} min Wartezeit</li>`).join('')}</ol>` : '<p class="muted">Keine Wartezeiten – keine Engpässe erkannt.</p>';
  const open = R.frows.reduce((s, r) => s + r.open, 0), over = R.vrows.filter(r => r.util > 0.9);
  const verdict = open > Math.max(3, R.tot.tasks * 0.08) || over.length ? `<p class="alErr"><b>Flotte reicht in der Spitze nicht:</b> ${open} Aufträge offen${over.length ? `, ausgelastet über 90 %: ${over.map(r => esc(r.name)).join(', ')}` : ''}. Fahrzeuge ergänzen (Auswertung → Flotte & Laden) oder Wege verkürzen.</p>`
    : `<p><b>Die Flotte schafft die Spitze.</b> ${f0(R.tot.done)} von ${f0(R.tot.tasks)} Aufträgen erledigt, Wartezeit gesamt ${f1(R.tot.wait)} min (${pct(R.tot.busy ? R.tot.wait / R.tot.busy : 0)} der Einsatzzeit).</p>`;
  return `${verdict}
  <h3>Fahrzeuge</h3><table class="pkT"><tr><th>Fahrzeug</th><th class="num">Auslastung</th><th class="num">Aufträge</th><th class="num">je h</th><th class="num">km</th><th class="num">Wartezeit</th><th class="num">Anteil</th><th class="num">Begegnungen</th></tr>${util}</table>
  <h3>Materialflüsse</h3><table class="pkT"><tr><th>Fluss</th><th>Fahrzeug</th><th class="num">Aufträge</th><th class="num">erledigt</th><th class="num">offen</th><th class="num">Ø Durchlaufzeit</th><th class="num">max. Warteschlange</th></tr>${fl}</table>
  <h3>Engpässe (Stau-Schwerpunkte)</h3>${sp}${R.tot.deadlocks ? `<p class="alErr">${R.tot.deadlocks}× gegenseitige Blockade (Gegenverkehr im engen Gang) – im Modell durch Ausweichen mit je 15 s Zeitzuschlag aufgelöst. Einbahnregelung, breitere Gänge oder Ausweichstellen prüfen.</p>` : ''}
  <p class="muted small">Simuliert ${f0(R.T / 60)} min mit ${R.S.peak} % des durchschnittlichen Stundenaufkommens. Anfahrt per Wegsuche um Regale und Bauteile; Fahrzeuge halten ${f1(R.S.dmin)} m Abstand,
  in Gängen unter Fahrzeugbreite × 2 + 0,4 m wartet das unbeladene bzw. später eingefahrene Fahrzeug. Rechenmodell zur Planung, keine exakte Ablaufsimulation.</p>`;
}

export function simReportHTML(R) {
  if (!R || R.err) return '';
  return `<section class="page"><h2>Mehrfahrzeug-Simulation</h2>${simResultHTML(R)}</section>`;
}
