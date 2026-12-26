// Planprüfung: Gangbreiten, Hubhöhen, Kollisionen, Hallengrenzen + Kennzahlen + Stückliste
import { CATALOG, pointInPoly } from './models.js';
import { DEFAULT_RULES, clearance } from './norms.js';

// Achsparallele Grundfläche eines Objekts in Weltkoordinaten (Drehung in 90°-Schritten)
export function rect(o) {
  const fp = o.info.footprint; const cx = o.info.center ? o.info.center.x : 0, cz = o.info.center ? o.info.center.z : 0;
  if (o.type === 'hall' || o.type === 'flow' || o.type === 'path') return { x0: o.x + cx - fp.w / 2, x1: o.x + cx + fp.w / 2, z0: o.z + cz - fp.d / 2, z1: o.z + cz + fp.d / 2, along: 'x', rotFree: false };
  const rot = ((Math.round(o.rotY / (Math.PI / 2)) % 4) + 4) % 4;
  const along = rot % 2 === 0 ? 'x' : 'z';
  const hw = (rot % 2 === 0 ? fp.w : fp.d) / 2, hd = (rot % 2 === 0 ? fp.d : fp.w) / 2;
  return { x0: o.x - hw, x1: o.x + hw, z0: o.z - hd, z1: o.z + hd, along, rotFree: Math.abs(o.rotY / (Math.PI / 2) - Math.round(o.rotY / (Math.PI / 2))) > 0.01 };
}
const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
const f2 = v => v.toFixed(2).replace('.', ',');

export function analyse(objects, rules = DEFAULT_RULES) {
  const racks = objects.filter(o => o.info.kind === 'rack');
  const vehicles = objects.filter(o => o.info.kind === 'vehicle');
  const hall = objects.find(o => o.type === 'hall');
  const msgs = [];        // {level: ok|warn|err, text}
  const aisles = [];

  // --- Gänge: nächster paralleler Nachbar je Regal-Längsseite
  for (const a of racks) {
    const ra = rect(a);
    for (const dir of [-1, 1]) {
      let best = null;
      for (const b of racks) {
        if (b === a) continue;
        const rb = rect(b);
        if (rb.along !== ra.along) continue;
        let overlap, gap;
        if (ra.along === 'x') { overlap = ov(ra.x0, ra.x1, rb.x0, rb.x1); gap = dir > 0 ? rb.z0 - ra.z1 : ra.z0 - rb.z1; }
        else { overlap = ov(ra.z0, ra.z1, rb.z0, rb.z1); gap = dir > 0 ? rb.x0 - ra.x1 : ra.x0 - rb.x1; }
        if (overlap < 0.5 || gap < -0.01) continue;
        if (!best || gap < best.gap) best = { b, gap, overlap };
      }
      if (best && best.gap < 12) {
        const key = [a.id, best.b.id].sort().join('-');
        if (!aisles.find(x => x.key === key)) aisles.push({ key, a, b: best.b, width: best.gap, length: best.overlap });
      }
    }
  }
  // Verschieberegal: interner Bediengang
  racks.filter(o => o.info.internalAisle).forEach(o => aisles.push({ key: o.id + '-int', a: o, b: o, width: o.info.internalAisle, length: o.info.footprint.w, internal: true }));

  for (const g of aisles) {
    const name = g.internal ? `${g.a.name} (Bediengang)` : `${g.a.name} ↔ ${g.b.name}`;
    if (g.width < 0.05) { msgs.push({ level: 'err', text: `${name}: Regale stoßen aneinander / kein Gang` }); continue; }
    const fits = vehicles.filter(v => v.params.ast <= g.width + 1e-6);
    const nofit = vehicles.filter(v => v.params.ast > g.width + 1e-6).map(v => `${v.name} (braucht ${f2(v.params.ast)} m)`);
    const manual = g.a.info.manual && g.b.info.manual;
    let level = 'ok', text = `Gang ${name}: ${f2(g.width)} m`;
    if (manual) {
      level = g.width >= rules.manualAisleMin ? 'ok' : 'err';
      text += g.width >= rules.manualAisleMin ? ` – Gang für manuelle Lagerung ok (≥ ${f2(rules.manualAisleMin)} m, ASR A1.8)` : ` – unter ${f2(rules.manualAisleMin)} m Mindestbreite (ASR A1.8)`;
    } else if (!vehicles.length) { level = 'warn'; text += ' – kein Fahrzeug im Plan zum Prüfen'; }
    else if (!fits.length) { level = 'err'; text += ` – zu schmal für alle Fahrzeuge: ${nofit.join(', ')}`; }
    else {
      text += ` – befahrbar mit: ${fits.map(v => v.name).join(', ')}`;
      if (nofit.length) { level = 'warn'; text += `; nicht mit: ${nofit.join(', ')}`; }
      // Schmalgang nach DGUV: kein Sicherheitsabstand von 0,5 m je Seite zwischen Fahrzeug/Last und Regal
      const narrow = fits.filter(v => g.width < Math.max(v.info.footprint.d, 1.2) + 2 * rules.safetyClearance);
      if (narrow.length) msgs.push({ level: 'warn', text: `Gang ${name}: Schmalgang für ${narrow.map(v => v.name).join(', ')} (Sicherheitsabstand < ${f2(rules.safetyClearance)} m je Seite) – Personenschutzmaßnahmen nach DGUV Regel 108-007 / DGUV Information 208-030 erforderlich (z. B. Zugangssicherung, Personenschutzanlage)` });
    }
    msgs.push({ level, text });
  }

  // --- DIN EN 15620: Freimaße in Palettenregalen; DIN EN 15635: Anfahrschutz, Belastungsschilder
  for (const r of racks.filter(r => r.info.clear)) {
    const c = r.info.clear;
    const topBeam = c.levelY[c.levelY.length - 1];
    const req = clearance(rules, topBeam);
    if (c.x + 1e-6 < req.x) msgs.push({ level: 'err', text: `${r.name}: seitlicher Freiraum ${Math.round(c.x * 1000)} mm < ${Math.round(req.x * 1000)} mm (DIN EN 15620) – Feldbreite vergrößern oder weniger Paletten je Fach` });
    if (r.params.levels > 1) {
      if (c.y + 1e-6 < req.y) msgs.push({ level: 'err', text: `${r.name}: vertikaler Freiraum über Ladeeinheit ${Math.round(c.y * 1000)} mm < ${Math.round(req.y * 1000)} mm (DIN EN 15620, Traversenhöhe ${f2(topBeam)} m) – Ebenen reduzieren oder Ladeeinheit niedriger` });
      else msgs.push({ level: 'ok', text: `${r.name}: Freiräume ok – seitlich ${Math.round(c.x * 1000)} mm, vertikal ${Math.round(c.y * 1000)} mm (DIN EN 15620: ≥ ${Math.round(req.x * 1000)} / ${Math.round(req.y * 1000)} mm)` });
    }
    if (!r.info.mobile && c.protection < rules.protectionHeight) msgs.push({ level: 'err', text: `${r.name}: Anfahrschutz an den Stirnseiten fehlt oder niedriger als ${Math.round(rules.protectionHeight * 1000)} mm (DIN EN 15635)` });
    if (c.overhang > 0.1) msgs.push({ level: 'warn', text: `${r.name}: Palette steht ${Math.round(c.overhang * 1000)} mm je Seite über – Rahmentiefe prüfen` });
    if (r.params.loadWeight) {
      const fach = c.nPal * r.params.loadWeight;
      msgs.push({ level: 'info', text: `${r.name}: Belastungsschild (DIN EN 15635) – Fachlast ${fach.toLocaleString('de-DE')} kg je Traversenpaar (${c.nPal} × ${r.params.loadWeight} kg), Feldlast ${(fach * Math.max(1, r.params.levels - 1)).toLocaleString('de-DE')} kg ohne Bodenebene; Tragfähigkeit vom Hersteller bestätigen lassen` });
    }
  }
  if (racks.some(r => r.info.mobile)) msgs.push({ level: 'info', text: 'Verschieberegal: Anforderungen an kraftbetriebene verfahrbare Regale nach DIN EN 15095 (Personenschutz im Gang, Not-Halt, Lichtschranken) beachten' });
  if (racks.length) msgs.push({ level: 'info', text: `DIN EN 15635: Regalinspektion durch befähigte Person mindestens alle ${rules.inspectionMonths} Monate, dazu regelmäßige Sichtkontrollen durch den Betreiber; Lagerverantwortlichen (PRSES) benennen` });

  // --- Hubhöhe vs. oberste Lagerebene
  for (const r of racks.filter(r => !r.info.manual && !r.info.automated)) {
    const need = r.info.topLevel;
    const ok = vehicles.filter(v => v.params.liftHeight >= need - 1e-6);
    if (!vehicles.length) continue;
    if (!ok.length) msgs.push({ level: 'err', text: `${r.name}: oberste Ebene ${f2(need)} m – kein Fahrzeug erreicht diese Höhe` });
    else msgs.push({ level: 'ok', text: `${r.name}: oberste Ebene ${f2(need)} m – erreichbar mit ${ok.map(v => v.name).join(', ')}` });
  }

  // --- Überschneidungen (nur Regale und Fahrzeuge; Flächen werden gesondert geprüft)
  const solid = objects.filter(o => ['rack', 'vehicle', 'structure', 'conveyor', 'station'].includes(o.info.kind));
  const zones = objects.filter(o => o.info.kind === 'zone' && !['Verkehrsweg'].includes(o.params.kind));
  for (const r of racks) for (const z of zones) {
    const a = rect(r), b = rect(z);
    if (ov(a.x0, a.x1, b.x0, b.x1) > 0.05 && ov(a.z0, a.z1, b.z0, b.z1) > 0.05) msgs.push({ level: 'warn', text: `${r.name} steht in der Fläche „${z.params.label || z.params.kind}“` });
  }
  for (const r of racks) for (const z of objects.filter(o => o.info.kind === 'zone' && o.params.kind === 'Verkehrsweg')) {
    const a = rect(r), b = rect(z);
    if (ov(a.x0, a.x1, b.x0, b.x1) > 0.05 && ov(a.z0, a.z1, b.z0, b.z1) > 0.05) msgs.push({ level: 'err', text: `${r.name} ragt in den Verkehrsweg „${z.params.label || 'Verkehrsweg'}“` });
  }
  for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
    const a = rect(solid[i]), b = rect(solid[j]);
    if (ov(a.x0, a.x1, b.x0, b.x1) > 0.02 && ov(a.z0, a.z1, b.z0, b.z1) > 0.02)
      msgs.push({ level: 'err', text: `Überschneidung: ${solid[i].name} und ${solid[j].name}` });
  }
  // --- Halle: Grenzen, Stützen, Höhe
  if (hall) {
    const h = rect(hall);
    for (const o of [...solid.filter(q => !['column', 'wall'].includes(q.info.structure)), ...objects.filter(o => o.info.kind === 'zone')]) {
      const r = rect(o);
      const hp = hall.info.poly.map(q => ({ x: q.x + hall.x, z: q.z + hall.z }));
      const corners = [[r.x0, r.z0], [r.x1, r.z0], [r.x1, r.z1], [r.x0, r.z1]];
      if (corners.some(([x, z]) => !pointInPoly(x, z, hp))) msgs.push({ level: 'err', text: `${o.name} liegt (teilweise) außerhalb der Halle` });
      const top = o.info.kind === 'rack' ? Math.max(o.info.height, o.info.loadTop || 0) : 0;
      if (top > hall.params.height - rules.ceilingClearance)
        msgs.push({ level: top > hall.params.height ? 'err' : 'warn', text: `${o.name}: Oberkante ${f2(top)} m – weniger als ${f2(rules.ceilingClearance)} m Abstand zur Hallenhöhe ${f2(hall.params.height)} m (Sprinkler/Brandschutz prüfen)` });
      if (o.info.kind === 'rack') for (const c of hall.info.columns || []) {
        const cx = hall.x + c.x, cz = hall.z + c.z; // Halle ist nicht gedreht
        if (cx + 0.25 > r.x0 && cx - 0.25 < r.x1 && cz + 0.25 > r.z0 && cz - 0.25 < r.z1) { msgs.push({ level: 'err', text: `${o.name} kollidiert mit Hallenstütze bei (${f2(cx)} / ${f2(cz)})` }); break; }
      }
    }
  }
  objects.filter(o => o.info.kind === 'rack' && rect(o).rotFree).forEach(o => msgs.push({ level: 'warn', text: `${o.name} ist nicht im 90°-Raster gedreht – Gangprüfung ungenau` }));

  // --- Gebäude & Sicherheit: Fluchtwege (ASR A2.3), Wege, Bühnen
  const exits = objects.filter(o => o.info.kind === 'door' && o.info.exit);
  const paths = objects.filter(o => o.info.kind === 'path');
  const escMax = rules.escapeMax || 35;
  if (hall) {
    const hp = hall.info.poly.map(q => ({ x: q.x + hall.x, z: q.z + hall.z }));
    if (!exits.length) msgs.push({ level: 'warn', text: 'Keine Türen oder Notausgänge ins Freie geplant – Fluchtweglängen können nicht geprüft werden (ASR A2.3)' });
    else {
      // Raster über die Hallenfläche: Luftlinie zum nächsten Ausgang (ASR A2.3: Fluchtweglänge in Luftlinie, tatsächliche Laufweglänge max. 1,5-fach)
      const H = rect(hall), blocked = objects.filter(o => o.info.kind === 'rack' || o.info.structure === 'wall').map(rect);
      let worst = null, cnt = 0, bad = 0;
      for (let x = H.x0 + 1; x < H.x1; x += 2) for (let z = H.z0 + 1; z < H.z1; z += 2) {
        if (!pointInPoly(x, z, hp) || blocked.some(r => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) continue;
        cnt++;
        const d = Math.min(...exits.map(e => Math.hypot(e.x - x, e.z - z)));
        if (d > escMax) bad++;
        if (!worst || d > worst.d) worst = { d, x, z };
      }
      if (worst && worst.d > escMax) msgs.push({ level: 'err', text: `Fluchtweg zu lang: an Position (${f2(worst.x)} / ${f2(worst.z)}) ${f2(worst.d)} m Luftlinie bis zum nächsten Ausgang – zulässig ${f2(escMax)} m (ASR A2.3); ${Math.round(bad / Math.max(1, cnt) * 100)} % der Fläche betroffen – weiteren Notausgang vorsehen` });
      else if (worst) msgs.push({ level: 'ok', text: `Fluchtweglänge ok: höchstens ${f2(worst.d)} m Luftlinie bis zum nächsten Ausgang (ASR A2.3: ≤ ${f2(escMax)} m)` });
      if (hall.info.area > 1600 && exits.length < 2) msgs.push({ level: 'warn', text: `Nur ${exits.length} Ausgang für ${Math.round(hall.info.area)} m² – zweiten Fluchtweg in entgegengesetzter Richtung vorsehen` });
    }
    for (const e of exits) if (e.params.width < 0.875) msgs.push({ level: 'err', text: `${e.name}: lichte Breite ${f2(e.params.width)} m < 0,875 m (ASR A2.3, bis 5 Personen)` });
  }
  for (const pth of paths.filter(q => (q.params.pts || []).length >= 2)) {
    const k = pth.params.kind, w = pth.params.width;
    if (k === 'Fluchtweg' && w < (rules.escapeWidth || 0.875)) msgs.push({ level: 'err', text: `${pth.name}: Breite ${f2(w)} m < ${f2(rules.escapeWidth || 0.875)} m Mindestbreite Fluchtweg (ASR A2.3)` });
    if (k === 'Fußgängerweg' && w < 0.875) msgs.push({ level: 'warn', text: `${pth.name}: Breite ${f2(w)} m unter 0,875 m (ASR A1.8)` });
    const fz = objects.filter(v => v.info.kind === 'vehicle').map(v => v.info.footprint.d).reduce((a, b) => Math.max(a, b), 0);
    if (k.startsWith('Fahrweg') && fz && w < fz + 1.0) msgs.push({ level: 'warn', text: `${pth.name}: Fahrweg ${f2(w)} m – bei ${f2(fz)} m Fahrzeugbreite sind beidseitig 0,5 m Randzuschlag nötig (ASR A1.8)` });
    if (k === 'Gemeinsamer Verkehrsweg' && fz && w < fz + 1.75) msgs.push({ level: 'warn', text: `${pth.name}: gemeinsamer Verkehrsweg ${f2(w)} m – Fahrzeugbreite + 2 × 0,5 m + 0,75 m Gehweg empfohlen (ASR A1.8)` });
    // Weg darf nicht durch Regale/Wände führen
    const pts = pth.params.pts.map(q => ({ x: q.x + pth.x, z: q.z + pth.z }));
    const hits = new Set();
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z); for (let t = 0; t <= L; t += 0.25) { const x = a.x + (b.x - a.x) * t / L, z = a.z + (b.z - a.z) * t / L; for (const o of objects) { if (!(o.info.kind === 'rack' || o.info.structure === 'wall' || o.info.structure === 'column' || o.info.kind === 'station')) continue; const r = rect(o); if (x > r.x0 + 0.05 && x < r.x1 - 0.05 && z > r.z0 + 0.05 && z < r.z1 - 0.05) hits.add(o.name); } } }
    if (hits.size) msgs.push({ level: k === 'Fluchtweg' ? 'err' : 'warn', text: `${pth.name} führt durch: ${[...hits].join(', ')}` });
    if (k === 'Fluchtweg' && exits.length) { const end = pts[pts.length - 1], d = Math.min(...exits.map(e => Math.hypot(e.x - end.x, e.z - end.z))); if (d > 2.5) msgs.push({ level: 'warn', text: `${pth.name} endet nicht an einem Ausgang (nächster ${f2(d)} m entfernt) – Fluchtwege müssen ins Freie oder in einen gesicherten Bereich führen` }); }
  }
  if (hall && !objects.some(o => o.info.kind === 'safety' && o.params.kind === 'Feuerlöscher')) msgs.push({ level: 'info', text: 'Keine Feuerlöscher geplant – Anzahl nach Löschmitteleinheiten und Brandgefährdung bemessen (ASR A2.2), gut sichtbar an Fluchtwegen anordnen' });
  for (const mz of objects.filter(o => o.info.structure === 'mezzanine')) {
    if (mz.info.escapeFar > escMax) msgs.push({ level: 'err', text: `${mz.name}: ${f2(mz.info.escapeFar)} m bis zur Treppe – zweite Treppe/Fluchttreppe vorsehen (≤ ${f2(escMax)} m, ASR A2.3)` });
    if (mz.info.deckArea > 200 && mz.info.stairs < 2) msgs.push({ level: 'warn', text: `${mz.name}: ${Math.round(mz.info.deckArea)} m² je Ebene mit nur einer Treppe – zweiten Fluchtweg prüfen (Brandschutzkonzept)` });
    msgs.push({ level: 'info', text: `${mz.name}: Geländer 1,1 m mit Knie- und Fußleiste (DIN EN ISO 14122-3 / ASR A2.1), Belastungsschild ${mz.info.load} kg/m², Statiknachweis und Baugenehmigung/Brandschutz für Bühnen beachten` });
  }

  // --- Kennzahlen
  const k = {
    palletPlaces: racks.reduce((s, r) => s + (r.info.places || 0), 0),
    shelves: objects.reduce((s, r) => s + (r.info.shelves || 0), 0),
    armPairs: racks.reduce((s, r) => s + (r.info.armPairs || 0), 0),
    rackArea: racks.reduce((s, r) => s + r.info.footprint.w * r.info.footprint.d, 0),
    hallArea: hall ? hall.info.area : 0,
    vehicles: vehicles.length,
    bins: racks.reduce((s, r) => s + (r.info.bins || 0) + (r.info.trays || 0) + (r.info.cassettes || 0), 0),
    mezzArea: objects.filter(o => o.info.structure === 'mezzanine').reduce((s, o) => s + o.info.area, 0),
    flowKm: objects.filter(o => o.info.kind === 'flow').reduce((s, f) => s + 2 * f.info.length * (+f.params.qty || 0) / 1000, 0),
    gates: objects.filter(o => o.info.kind === 'gate').length,
  };
  k.placesPerM2 = k.hallArea ? k.palletPlaces / k.hallArea : 0;
  return { msgs, aisles, kpi: k };
}

export function bomCSV(objects) {
  const rows = [['Nr', 'Typ', 'Name', 'Länge [m]', 'Tiefe [m]', 'Höhe [m]', 'Felder/Ständer', 'Ebenen', 'Stellplätze', 'Rahmen', 'Traversenpaare', 'Fachböden', 'Kragarmpaare', 'Position X', 'Position Z', 'Drehung [°]']];
  objects.filter(o => !['flow', 'zone'].includes(o.info.kind)).forEach((o, i) => {
    const p = o.params, inf = o.info;
    rows.push([i + 1, CATALOG[o.type].label, o.name, f2(inf.footprint.w), f2(inf.footprint.d), f2(inf.height ?? 0),
      (o.type === 'hall' ? '' : p.bays ?? p.columns ?? ''), p.levels ?? '', inf.places || '', inf.frames || '', inf.beamPairs || '', inf.shelves || '', inf.armPairs || '',
      f2(o.x), f2(o.z), Math.round(o.rotY * 180 / Math.PI)]);
  });
  return rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n');
}
