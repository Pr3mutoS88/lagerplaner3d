// Startseite (Projektübersicht) und Einrichtungs-Assistent für neue Projekte
import { RACK_TYPES, VEHICLE_TYPES } from './products.js';
import { MAKERS } from './makers.js';
import { STRAT } from './picking.js';
import { FOOTER_TEXT, APP_VERSION } from './version.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = v => (+v).toLocaleString('de-DE', { maximumFractionDigits: 2 });
const WALLS = { N: 'Nordwand (oben)', S: 'Südwand (unten)', W: 'Westwand (links)', E: 'Ostwand (rechts)' };
const GATE_KINDS = {
  'Ladebrücke': 'LKW docken an, Hallenboden auf Rampenhöhe (≈ 1,20 m)',
  'Rolltor ebenerdig': 'Befahrung mit Stapler von außen, Hallenboden auf Hofniveau',
  'Außenrampe': 'Vorgelagerte Rampe außen, z. B. für Seiten- oder Heckentladung',
};

export function initHome(ctx) {
  const root = document.createElement('div'); root.id = 'home'; document.body.appendChild(root);

  // ------------------------------------------------------------ Startseite
  async function show() {
    root.hidden = false; document.body.classList.add('home-open');
    let list = [];
    if (ctx.api()) { try { list = await (await fetch('api/projects')).json(); } catch (e) { list = []; } }
    let local = null;
    if (!ctx.api()) { try { local = JSON.parse(localStorage.getItem('lager3d-autosave') || 'null'); } catch (e) { local = null; } }
    root.innerHTML = `
      <div class="homeInner">
        <header class="homeHead"><img src="icon.svg" alt=""><div><h1>Lagerplaner 3D</h1><p>3D-Lagerplanung, Materialfluss und Visualisierung</p></div></header>
        <div class="homeGrid">
          <button class="pcard newCard" id="hNew"><span class="plus">＋</span><b>Neues Projekt</b><small>Halle, Regale, Fahrzeuge, Tore, Kommissionierung – geführt Schritt für Schritt</small></button>
          ${list.map(p => `
            <div class="pcard" data-n="${encodeURIComponent(p.name)}">
              <div class="thumb">${p.thumb ? `<img src="${p.thumb}" alt="">` : '<span>Keine Vorschau</span>'}</div>
              <div class="pinfo"><b>${esc(p.title || p.name)}</b>${p.customer ? `<small>${esc(p.customer)}</small>` : ''}
                <small>${new Date(p.mtime * 1000).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}${p.meta && p.meta.places ? ` · ${p.meta.places} Stellplätze` : ''}</small></div>
              <div class="pact"><button class="accent" data-a="open">Öffnen</button><button data-a="del" title="In den Papierkorb verschieben">Löschen</button></div>
            </div>`).join('')}
          ${local && local.objects ? `<div class="pcard" id="hLocal"><div class="thumb"><span>Zwischenstand</span></div><div class="pinfo"><b>${esc(local.name || 'Letzter Stand')}</b><small>im Browser gespeichert</small></div><div class="pact"><button class="accent">Weiterarbeiten</button></div></div>` : ''}
        </div>
        ${!list.length && ctx.api() ? '<p class="muted center">Noch keine Projekte – lege oben dein erstes Projekt an.</p>' : ''}
        <div class="homeTools"><button id="hImp">Projektdatei importieren …</button><button id="hHelp" title="Handbuch öffnen (F1)">Handbuch</button>${ctx.api() ? '<button id="hDir">Projektordner öffnen</button>' : ''}${ctx.hasProject() ? '<button id="hBack">Zurück zum aktuellen Projekt</button>' : ''}</div>
      </div>
      <footer class="appFooter">${FOOTER_TEXT}</footer>`;
    root.querySelector('#hNew').onclick = () => wizard();
    root.querySelector('#hImp').onclick = () => { $('#fileIn').click(); };
    root.querySelector('#hHelp').onclick = () => window.open('handbuch/index.html', '_blank');
    if (root.querySelector('#hDir')) root.querySelector('#hDir').onclick = () => fetch('api/open-folder?what=projects', { method: 'POST' });
    if (root.querySelector('#hBack')) root.querySelector('#hBack').onclick = hide;
    if (root.querySelector('#hLocal')) root.querySelector('#hLocal').onclick = () => { ctx.loadData(local); hide(); };
    root.querySelectorAll('.pcard[data-n]').forEach(c => {
      const name = decodeURIComponent(c.dataset.n);
      const open = async () => { const d = await (await fetch('api/project?name=' + encodeURIComponent(name))).json(); d._file = name; ctx.loadData(d); hide(); };
      c.querySelector('.thumb').onclick = open;
      c.querySelector('[data-a=open]').onclick = open;
      c.querySelector('[data-a=del]').onclick = async e => {
        e.stopPropagation();
        if (!confirm(`Projekt „${name}“ löschen?\n\nEs wird in den Ordner Daten/Projekte/_Papierkorb verschoben und kann dort wiederhergestellt werden.`)) return;
        await fetch('api/delete?name=' + encodeURIComponent(name), { method: 'POST' }); show();
      };
    });
  }
  function hide() { root.hidden = true; document.body.classList.remove('home-open'); ctx.onHide && ctx.onHide(); }
  const $ = s => document.querySelector(s);

  // ------------------------------------------------------------ Einrichtungs-Assistent
  function wizard() {
    const A = {
      name: '', customer: '', site: '',
      hall: { length: 60, width: 36, height: 10, columns: true, gridX: 20, gridZ: 18 },
      racks: ['pallet'], vehicles: ['reach'], makers: [],
      we: { side: 'S', pos: 10 }, wa: { side: 'S', pos: 40 }, shared: false,
      dock: { we: { kind: 'Ladebrücke', count: 3 }, wa: { kind: 'Ladebrücke', count: 3 }, height: 1.2, trucks: true }, exits: true,
      picking: { on: false, principle: 'p2g', org: 'order', routing: 's_shape', slotting: 'abc_dist', tech: 'scan', ordersDay: 600, posOrder: 4 },
    };
    const steps = ['Projekt', 'Halle', 'Regale', 'Flurförderzeuge', 'Warenein-/ausgang', 'Rampe / Ladebrücke', 'Kommissionierung', 'Übersicht'];
    let st = 0;
    const w = document.createElement('div'); w.id = 'wiz'; root.appendChild(w);
    const close = () => w.remove();

    function render() {
      w.innerHTML = `<div class="wizBox">
        <div class="wizSteps">${steps.map((s, i) => `<div class="${i === st ? 'cur' : i < st ? 'done' : ''}"><i>${i < st ? '✓' : i + 1}</i><span>${s}</span></div>`).join('')}</div>
        <div class="wizBody">${body()}</div>
        <div class="wizNav"><button id="wCancel">Abbrechen</button><span></span>${st > 0 ? '<button id="wBack">Zurück</button>' : ''}<button class="accent" id="wNext">${st === steps.length - 1 ? 'Projekt anlegen' : 'Weiter'}</button></div>
        <footer class="appFooter">${FOOTER_TEXT}</footer></div>`;
      w.querySelector('#wCancel').onclick = close;
      if (w.querySelector('#wBack')) w.querySelector('#wBack').onclick = () => { read(); st--; render(); };
      w.querySelector('#wNext').onclick = () => { read(); const err = validate(); if (err) { alert(err); return; } if (st === steps.length - 1) { finish(); return; } st++; render(); };
      bind();
      const first = w.querySelector('.wizBody input'); if (first && st <= 1) first.focus();
    }
    const card = (group, key, info, on) => `<label class="choice ${on ? 'on' : ''}"><input type="checkbox" data-g="${group}" value="${key}" ${on ? 'checked' : ''}><b>${info.label}</b><small>${info.text}</small></label>`;
    function body() {
      const H = A.hall;
      if (st === 0) return `<h2>Neues Projekt</h2><p class="muted">Wie soll das Projekt heißen?</p>
        <div class="wf"><label>Projektname *</label><input id="wName" value="${esc(A.name)}" placeholder="z. B. Lager Halle 3 – Umbau 2027"></div>
        <div class="wf"><label>Kunde / Firma</label><input id="wCust" value="${esc(A.customer)}" placeholder="optional"></div>
        <div class="wf"><label>Standort</label><input id="wSite" value="${esc(A.site)}" placeholder="optional"></div>`;
      if (st === 1) return `<h2>1. Wie groß ist deine Halle?</h2><p class="muted">Innenmaße. Unregelmäßige Grundrisse kannst du später zeichnen oder als DXF importieren.</p>
        <div class="wrow"><div class="wf"><label>Länge [m]</label><input type="number" id="wL" step="0.5" min="5" value="${H.length}"></div>
        <div class="wf"><label>Breite [m]</label><input type="number" id="wB" step="0.5" min="5" value="${H.width}"></div>
        <div class="wf"><label>Höhe bis Unterkante Binder [m]</label><input type="number" id="wH" step="0.1" min="3" value="${H.height}"></div></div>
        <label class="chk1"><input type="checkbox" id="wCol" ${H.columns ? 'checked' : ''}> Hallenstützen im Raster</label>
        <div class="wrow" id="wGrid" ${H.columns ? '' : 'hidden'}><div class="wf"><label>Stützenraster Länge [m]</label><input type="number" id="wGX" step="0.5" value="${H.gridX}"></div><div class="wf"><label>Stützenraster Breite [m]</label><input type="number" id="wGZ" step="0.5" value="${H.gridZ}"></div></div>
        <div class="hint2">Fläche: <b>${f1(H.length * H.width)} m²</b> · Rauminhalt: <b>${f1(H.length * H.width * H.height)} m³</b></div>`;
      if (st === 2) return `<h2>2. Was für Regale möchtest du bauen?</h2><p class="muted">Mehrfachauswahl. Der Produktkatalog zeigt dir danach passende Varianten.</p>
        <div class="choices">${Object.entries(RACK_TYPES).map(([k, i]) => card('racks', k, i, A.racks.includes(k))).join('')}</div>`;
      if (st === 3) return `<h2>3. Welche Flurförderzeuge möchtest du verwenden?</h2><p class="muted">Bestimmt die nötigen Gangbreiten und Hubhöhen.</p>
        <div class="choices">${Object.entries(VEHICLE_TYPES).map(([k, i]) => card('vehicles', k, i, A.vehicles.includes(k))).join('')}</div>
        ${hintVehicles()}
        <h3 class="wh">Bevorzugte Hersteller (optional)</h3><p class="muted">Der Produktkatalog zeigt dann deren Modelle. Ohne Auswahl: herstellerneutrale und alle Herstellermodelle.</p>
        <div class="makerChips">${Object.entries(MAKERS).map(([k, m]) => `<label class="chip ${A.makers.includes(k) ? 'on' : ''}" style="--mc:${m.color}"><input type="checkbox" data-mk="${k}" ${A.makers.includes(k) ? 'checked' : ''}><b>${m.label}</b><small>${m.group}</small></label>`).join('')}</div>`;
      if (st === 4) return `<h2>4. Wo sind Warenein- und Warenausgang?</h2><p class="muted">Wähle oben, was du setzen willst, und klicke dann auf die Hallenwand.</p>
        <div class="seg wseg"><button type="button" data-m="we" class="on">Wareneingang</button><button type="button" data-m="wa" ${A.shared ? 'disabled' : ''}>Warenausgang</button></div>
        <label class="chk1"><input type="checkbox" id="wShared" ${A.shared ? 'checked' : ''}> Warenein- und -ausgang an denselben Toren</label>
        <div class="hallPick">${hallSVG()}</div>
        <div class="wrow"><div class="wf"><label>Wareneingang – Wand</label><select id="weSide">${Object.entries(WALLS).map(([k, l]) => `<option value="${k}" ${A.we.side === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="wf"><label>Abstand von Ecke [m]</label><input type="number" id="wePos" step="0.5" value="${A.we.pos}"></div></div>
        <div class="wrow" ${A.shared ? 'hidden' : ''}><div class="wf"><label>Warenausgang – Wand</label><select id="waSide">${Object.entries(WALLS).map(([k, l]) => `<option value="${k}" ${A.wa.side === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="wf"><label>Abstand von Ecke [m]</label><input type="number" id="waPos" step="0.5" value="${A.wa.pos}"></div></div>`;
      if (st === 5) {
        const sel = (k) => `<div class="wf"><label>Art</label><select id="${k}Kind">${Object.keys(GATE_KINDS).map(g => `<option ${A.dock[k].kind === g ? 'selected' : ''}>${g}</option>`).join('')}</select><small class="muted">${GATE_KINDS[A.dock[k].kind]}</small></div><div class="wf"><label>Anzahl Tore</label><input type="number" id="${k}Cnt" min="1" max="30" value="${A.dock[k].count}"></div>`;
        return `<h2>5. Gibt es eine Laderampe oder Ladebrücken?</h2><p class="muted">Ladebrücken setzen den Hallenboden auf Rampenhöhe; die Halle wird dann auf einem Sockel dargestellt.</p>
          <h3 class="wh">${A.shared ? 'Warenein- und -ausgang' : 'Wareneingang'}</h3><div class="wrow">${sel('we')}</div>
          ${A.shared ? '' : `<h3 class="wh">Warenausgang</h3><div class="wrow">${sel('wa')}</div>`}
          <div class="wrow"><div class="wf"><label>Rampenhöhe / Hallenboden über Hof [m]</label><input type="number" id="dH" step="0.05" min="0" max="1.6" value="${A.dock.height}"></div></div>
          <label class="chk1"><input type="checkbox" id="dTr" ${A.dock.trucks ? 'checked' : ''}> LKW an den Toren anzeigen</label>
          <label class="chk1"><input type="checkbox" id="dEx" ${A.exits ? 'checked' : ''}> Notausgänge automatisch vorschlagen (max. 35 m Fluchtweg nach ASR A2.3)</label>`;
      }
      if (st === 6) {
        const K = A.picking, sel = (grp, key) => `<div class="wf"><label>${STRAT[grp].label}</label><select id="pk_${key}">${Object.entries(STRAT[grp].opts).map(([k, o]) => `<option value="${k}" ${K[key] === k ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select><small class="muted">${esc(STRAT[grp].opts[K[key]].d)}</small></div>`;
        return `<h2>6. Wie soll kommissioniert werden? <small class="muted">(optional)</small></h2>
          <p class="muted">Vorauswahl des Kommissionierkonzepts. Im Projekt vergleichst du später alle Strategien auf deinem Regallayout (Menü „Kommissionierung“).</p>
          <label class="chk1"><input type="checkbox" id="pkOn" ${K.on ? 'checked' : ''}> Kommissionierkonzept jetzt vorauswählen</label>
          ${K.on ? `<div class="choices">${Object.entries(STRAT.principle.opts).map(([k, o]) => `<label class="choice ${K.principle === k ? 'on' : ''}"><input type="radio" name="pkPr" value="${k}" ${K.principle === k ? 'checked' : ''}><b>${esc(o.l)}</b><small>${esc(o.d)}</small></label>`).join('')}</div>
          <div class="wrow">${sel('org', 'org')}${sel('routing', 'routing')}</div>
          <div class="wrow">${sel('slotting', 'slotting')}${sel('tech', 'tech')}</div>
          <div class="wrow"><div class="wf"><label>Aufträge je Tag</label><input type="number" id="pkOD" min="1" value="${K.ordersDay}"></div><div class="wf"><label>Positionen je Auftrag</label><input type="number" id="pkPO" min="1" step="0.5" value="${K.posOrder}"></div></div>` : '<p class="muted">Übersprungen – du kannst das Konzept jederzeit später festlegen.</p>'}`;
      }
      // Übersicht
      const v = A.vehicles.map(k => VEHICLE_TYPES[k].label).join(', ') || '–', r = A.racks.map(k => RACK_TYPES[k].label).join(', ') || '–';
      return `<h2>Übersicht</h2><p class="muted">Das wird angelegt. Regale und Fahrzeuge setzt du danach selbst aus dem Produktkatalog – Schritt für Schritt.</p>
        <table class="sum">
          <tr><td>Projekt</td><td><b>${esc(A.name)}</b>${A.customer ? ` · ${esc(A.customer)}` : ''}${A.site ? ` · ${esc(A.site)}` : ''}</td></tr>
          <tr><td>Halle</td><td>${f1(H.length)} × ${f1(H.width)} m, Höhe ${f1(H.height)} m${H.columns ? `, Stützenraster ${f1(H.gridX)} × ${f1(H.gridZ)} m` : ''}</td></tr>
          <tr><td>Regale</td><td>${r}</td></tr><tr><td>Flurförderzeuge</td><td>${v}${A.makers.length ? ` · Hersteller: ${A.makers.map(k => MAKERS[k].label).join(', ')}` : ''}</td></tr>
          <tr><td>Wareneingang</td><td>${A.dock.we.count} × ${A.dock.we.kind}, ${WALLS[A.we.side]}, ab ${f1(A.we.pos)} m</td></tr>
          ${A.shared ? '<tr><td>Warenausgang</td><td>an denselben Toren</td></tr>' : `<tr><td>Warenausgang</td><td>${A.dock.wa.count} × ${A.dock.wa.kind}, ${WALLS[A.wa.side]}, ab ${f1(A.wa.pos)} m</td></tr>`}
          <tr><td>Kommissionierung</td><td>${A.picking.on ? `${STRAT.principle.opts[A.picking.principle].l} · ${STRAT.org.opts[A.picking.org].l} · ${STRAT.routing.opts[A.picking.routing].l} · ${STRAT.tech.opts[A.picking.tech].l}` : 'später festlegen'}</td></tr>
          <tr><td>Notausgänge</td><td>${A.exits ? 'werden automatisch an den freien Wänden vorgeschlagen' : 'keine – später selbst setzen'}</td></tr>
          <tr><td>Hallenboden</td><td>${needsDock() ? `${f1(A.dock.height)} m über Hof (Rampenhalle)` : 'auf Hofniveau'}</td></tr>
        </table>
        <p class="muted">Vor den Toren werden Flächen für Warenein- und -ausgang angelegt.</p>`;
    }
    function hintVehicles() {
      const ast = { counterbalance: 3.9, reach: 2.9, vna: 1.75, pallettruck: 2.1, stacker: 2.3, picker_h: 2.6, picker_v: 1.6, multiway: 2.1, tugger: 3.2, amr: 1.6 };
      const list = A.vehicles.map(k => `${VEHICLE_TYPES[k].label}: ${k === 'tugger' ? 'Fahrweg' : 'Arbeitsgang'} ≈ ${f1(ast[k])} m`);
      return list.length ? `<div class="hint2">${list.join(' · ')}<br><small>Richtwerte – später je Fahrzeug anpassbar.</small></div>` : '';
    }
    function hallSVG() {
      const H = A.hall, s = Math.min(560 / H.length, 260 / H.width), W = H.length * s, D = H.width * s, x0 = 30, y0 = 30;
      const mark = (o, cls, label) => {
        const along = o.side === 'N' || o.side === 'S' ? H.length : H.width, t = Math.max(0, Math.min(along, o.pos)) * s;
        const [x, y] = o.side === 'N' ? [x0 + t, y0] : o.side === 'S' ? [x0 + t, y0 + D] : o.side === 'W' ? [x0, y0 + t] : [x0 + W, y0 + t];
        return `<g class="${cls}"><circle cx="${x}" cy="${y}" r="9"/><text x="${x}" y="${y + (o.side === 'N' ? -14 : o.side === 'S' ? 24 : 4)}" dx="${o.side === 'W' ? -26 : o.side === 'E' ? 26 : 0}">${label}</text></g>`;
      };
      return `<svg viewBox="0 0 ${W + 60} ${D + 60}" width="${W + 60}" height="${D + 60}">
        <rect x="${x0}" y="${y0}" width="${W}" height="${D}" class="hp-hall"/>
        <line data-w="N" x1="${x0}" y1="${y0}" x2="${x0 + W}" y2="${y0}" class="hp-wall"/><line data-w="S" x1="${x0}" y1="${y0 + D}" x2="${x0 + W}" y2="${y0 + D}" class="hp-wall"/>
        <line data-w="W" x1="${x0}" y1="${y0}" x2="${x0}" y2="${y0 + D}" class="hp-wall"/><line data-w="E" x1="${x0 + W}" y1="${y0}" x2="${x0 + W}" y2="${y0 + D}" class="hp-wall"/>
        <text x="${x0 + W / 2}" y="${y0 + D / 2}" class="hp-dim">${f1(H.length)} × ${f1(H.width)} m</text>
        <text x="${x0 - 4}" y="${y0 - 10}" class="hp-corner">Ecke</text>
        ${mark(A.we, 'hp-we', A.shared ? 'WE/WA' : 'WE')}${A.shared ? '' : mark(A.wa, 'hp-wa', 'WA')}
      </svg>`;
    }
    let pickMode = 'we';
    function bind() {
      w.querySelectorAll('input[data-g], input[data-mk]').forEach(c => c.onchange = () => { read(); render(); });
      const col = w.querySelector('#wCol'); if (col) col.onchange = () => { read(); render(); };
      w.querySelectorAll('#pkOn, input[name=pkPr], select[id^=pk_]').forEach(e => e.onchange = () => { read(); render(); });
      ['#wL', '#wB', '#wH'].forEach(id => { const i = w.querySelector(id); if (i) i.oninput = () => { read(); w.querySelector('.hint2').innerHTML = `Fläche: <b>${f1(A.hall.length * A.hall.width)} m²</b> · Rauminhalt: <b>${f1(A.hall.length * A.hall.width * A.hall.height)} m³</b>`; }; });
      w.querySelectorAll('.wseg button').forEach(b => { if (b.dataset.m === pickMode) b.classList.add('on'); else b.classList.remove('on'); b.onclick = () => { pickMode = b.dataset.m; bind(); }; });
      const sh = w.querySelector('#wShared'); if (sh) sh.onchange = () => { read(); pickMode = 'we'; render(); };
      ['#weSide', '#wePos', '#waSide', '#waPos', '#weKind', '#waKind'].forEach(id => { const i = w.querySelector(id); if (i) i.onchange = () => { read(); render(); }; });
      const svg = w.querySelector('.hallPick svg');
      if (svg) svg.querySelectorAll('.hp-wall').forEach(l => l.onclick = e => {
        const r = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, sx = vb.width / r.width;
        const px = (e.clientX - r.left) * sx, py = (e.clientY - r.top) * sx;
        const H = A.hall, s = Math.min(560 / H.length, 260 / H.width), side = l.dataset.w;
        const pos = side === 'N' || side === 'S' ? (px - 30) / s : (py - 30) / s;
        const t = A[pickMode]; t.side = side; t.pos = Math.max(0, Math.round(pos * 2) / 2);
        if (!A.shared && pickMode === 'we') pickMode = 'wa';
        render();
      });
    }
    function read() {
      const v = id => w.querySelector(id), num = (id, d) => { const e = v(id); return e ? (parseFloat(String(e.value).replace(',', '.')) || d) : d; };
      if (v('#wName')) { A.name = v('#wName').value.trim(); A.customer = v('#wCust').value.trim(); A.site = v('#wSite').value.trim(); }
      if (v('#wL')) { A.hall.length = num('#wL', 60); A.hall.width = num('#wB', 36); A.hall.height = num('#wH', 10); A.hall.columns = v('#wCol').checked; if (v('#wGX')) { A.hall.gridX = num('#wGX', 20); A.hall.gridZ = num('#wGZ', 18); } }
      if (w.querySelector('input[data-g]')) { const g = w.querySelector('input[data-g]').dataset.g; A[g] = [...w.querySelectorAll(`input[data-g="${g}"]:checked`)].map(c => c.value); }
      if (w.querySelector('input[data-mk]')) A.makers = [...w.querySelectorAll('input[data-mk]:checked')].map(c => c.dataset.mk);
      if (v('#wShared')) { A.shared = v('#wShared').checked; A.we.side = v('#weSide').value; A.we.pos = num('#wePos', 0); if (v('#waSide')) { A.wa.side = v('#waSide').value; A.wa.pos = num('#waPos', 0); } }
      if (v('#pkOn')) { const K = A.picking; K.on = v('#pkOn').checked; if (K.on && v('#pk_org')) { const r = w.querySelector('input[name=pkPr]:checked'); if (r) K.principle = r.value; ['org', 'routing', 'slotting', 'tech'].forEach(k => { K[k] = v('#pk_' + k).value; }); K.ordersDay = num('#pkOD', 600); K.posOrder = num('#pkPO', 4); } }
      if (v('#weKind')) { A.dock.we.kind = v('#weKind').value; A.dock.we.count = Math.round(num('#weCnt', 1)); if (v('#waKind')) { A.dock.wa.kind = v('#waKind').value; A.dock.wa.count = Math.round(num('#waCnt', 1)); } A.dock.height = num('#dH', 1.2); A.dock.trucks = v('#dTr').checked; A.exits = v('#dEx').checked; }
    }
    function needsDock() { return A.dock.we.kind === 'Ladebrücke' || (!A.shared && A.dock.wa.kind === 'Ladebrücke'); }
    function validate() {
      if (st === 0 && !A.name) return 'Bitte einen Projektnamen eingeben.';
      if (st === 1 && (A.hall.length < 5 || A.hall.width < 5 || A.hall.height < 3)) return 'Bitte gültige Hallenmaße eingeben (mind. 5 × 5 m, Höhe mind. 3 m).';
      if (st === 2 && !A.racks.length) return 'Bitte mindestens eine Regalart wählen.';
      if (st === 4) for (const k of A.shared ? ['we'] : ['we', 'wa']) { const o = A[k], along = o.side === 'N' || o.side === 'S' ? A.hall.length : A.hall.width; if (o.pos > along) return `Die Position liegt außerhalb der Wand (max. ${f1(along)} m).`; }
      return '';
    }
    function finish() {
      const H = A.hall, L = H.length, W = H.width;
      const fh = needsDock() ? A.dock.height : 0;
      const objs = [{ type: 'hall', name: 'Halle', params: { length: L, width: W, height: H.height, columns: H.columns, gridX: H.gridX, gridZ: H.gridZ, floorHeight: fh, door: false } }];
      // Tore entlang der Wand verteilen, Fläche davor anlegen
      const place = (o, role, dock, zoneKind) => {
        const gw = dock.kind === 'Rolltor ebenerdig' ? 4.0 : dock.kind === 'Außenrampe' ? 3.5 : 3.0, pitch = gw + (dock.kind === 'Ladebrücke' ? 1.0 : 1.5);
        const along = o.side === 'N' || o.side === 'S' ? L : W;
        const n = Math.max(1, dock.count), span = (n - 1) * pitch;
        const start = Math.min(Math.max(o.pos, gw / 2 + 0.5), Math.max(gw / 2 + 0.5, along - span - gw / 2 - 0.5));
        const rot = { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 }[o.side];
        const pt = (t, inset) => o.side === 'N' ? [-L / 2 + t, -W / 2 + inset] : o.side === 'S' ? [-L / 2 + t, W / 2 - inset] : o.side === 'W' ? [-L / 2 + inset, -W / 2 + t] : [L / 2 - inset, -W / 2 + t];
        for (let i = 0; i < n; i++) {
          const [x, z] = pt(start + i * pitch, 0.02);
          objs.push({ type: 'gate', name: `Tor ${role} ${i + 1}`, x, z, rotY: rot, params: { role, kind: dock.kind, width: gw, height: dock.kind === 'Rolltor ebenerdig' ? 4.5 : 3.2, truck: A.dock.trucks && dock.kind !== 'Rolltor ebenerdig' } });
        }
        const zw = Math.min(along - 1, span + gw + 4), zd = Math.min(8, (o.side === 'N' || o.side === 'S' ? W : L) / 4);
        const [zx, zz] = pt(start + span / 2, (dock.kind === 'Ladebrücke' ? 3.0 : 1.0) + zd / 2);
        objs.push({ type: 'zone', name: zoneKind === 'WE/WA' ? 'Fläche WE/WA' : `Fläche ${zoneKind}`, x: zx, z: zz, rotY: (o.side === 'W' || o.side === 'E') ? Math.PI / 2 : 0, params: { kind: zoneKind === 'Warenausgang' ? 'Warenausgang' : 'Wareneingang', width: Math.round(zw * 2) / 2, depth: Math.round(zd * 2) / 2, label: zoneKind === 'WE/WA' ? 'Warenein-/ausgang' : '' } });
      };
      if (A.shared) place(A.we, 'WE/WA', A.dock.we, 'WE/WA');
      else { place(A.we, 'WE', A.dock.we, 'Wareneingang'); place(A.wa, 'WA', A.dock.wa, 'Warenausgang'); }
      if (A.exits) { // Notausgänge auf den Wänden ohne Tore, gleichmäßig verteilt (≤ ca. 40 m Abstand)
        // Torbereiche je Wand (entlang der Wand gemessen), damit Notausgänge nicht in Toren landen
        const spans = { N: [], S: [], W: [], E: [] };
        for (const o of objs.filter(o => o.type === 'gate')) {
          const sd = Math.abs(o.z + W / 2) < 0.1 ? 'N' : Math.abs(o.z - W / 2) < 0.1 ? 'S' : Math.abs(o.x + L / 2) < 0.1 ? 'W' : 'E';
          const t = sd === 'N' || sd === 'S' ? o.x + L / 2 : o.z + W / 2; spans[sd].push([t - o.params.width / 2 - 1.5, t + o.params.width / 2 + 1.5]);
        }
        for (const sd of ['N', 'S', 'W', 'E']) {
          const along = sd === 'N' || sd === 'S' ? L : W, n = Math.max(1, Math.round(along / 40));
          const rot = { N: 0, S: Math.PI, W: Math.PI / 2, E: -Math.PI / 2 }[sd];
          for (let i = 0; i < n; i++) {
            let t = along * (i + 0.5) / n;
            for (let k = 0; k < 6; k++) { const hit = spans[sd].find(([a, b]) => t > a && t < b); if (!hit) break; t = (t - hit[0] < hit[1] - t && hit[0] > 1.5) ? hit[0] : hit[1]; }
            if (t < 1 || t > along - 1) continue;
            const [x, z] = sd === 'N' ? [-L / 2 + t, -W / 2 + 0.02] : sd === 'S' ? [-L / 2 + t, W / 2 - 0.02] : sd === 'W' ? [-L / 2 + 0.02, -W / 2 + t] : [L / 2 - 0.02, -W / 2 + t];
            objs.push({ type: 'door', name: `Notausgang ${sd}${i + 1}`, x, z, rotY: rot, params: { kind: 'Notausgang', width: 1.0, height: 2.1, exit: true } });
          }
        }
      }
      const K = A.picking, pick = K.on ? { on: true, principle: K.principle, org: K.org, routing: K.routing, slotting: K.slotting, tech: K.tech, P: { ordersDay: K.ordersDay, posOrder: K.posOrder } } : null;
      const data = { name: A.name, setup: { customer: A.customer, site: A.site, racks: A.racks, vehicles: A.vehicles, makers: A.makers, hall: H, we: A.we, wa: A.wa, shared: A.shared, dock: A.dock, picking: pick, created: new Date().toISOString(), version: APP_VERSION }, picking: pick, objects: objs, isNew: true };
      close(); hide(); ctx.create(data);
    }
    render();
  }

  return { show, hide, wizard, isOpen: () => !root.hidden };
}
