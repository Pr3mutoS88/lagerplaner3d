// Lagerplaner 3D – Desktop-Programm (Electron-Hauptprozess)
// © 2026 Maximilian Baumbach
// Liefert die Oberfläche über das eigene Protokoll app:// aus und speichert Projekte direkt im Datenordner.
// Kein Browser, kein Hintergrund-Server, kein Netzwerkzugriff.
'use strict';
const { app, BrowserWindow, protocol, Menu, shell, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const os = require('os');

const APP_DIR = path.resolve(__dirname, '..', 'app');
const VERSION = (() => { try { return /APP_VERSION\s*=\s*'([^']+)'/.exec(fs.readFileSync(path.join(APP_DIR, 'js', 'version.js'), 'utf8'))[1]; } catch (e) { return '?'; } })();
const COPYRIGHT = '© 2026 Maximilian Baumbach';
const TITLE = `Lagerplaner 3D – Version ${VERSION} · ${COPYRIGHT}`;
const CONFIG = path.join(os.homedir(), '.config', 'lagerplaner3d', 'config.json');
const PACKAGED = __dirname.startsWith('/opt/lagerplaner3d');           // installiert als Debian-Paket
const STATE = path.join(os.homedir(), '.config', 'lagerplaner3d', 'window.json');

function dataDir() {
  if (process.env.LAGER3D_DATA) return process.env.LAGER3D_DATA;
  try { const d = JSON.parse(fs.readFileSync(CONFIG, 'utf8')).data_dir; if (d) return d.replace(/^~(?=$|\/)/, os.homedir()); } catch (e) { /* Standard */ }
  return path.join(os.homedir(), 'Lagerplaner3D');
}
const DATA = dataDir();
const PROJ = path.join(DATA, 'Projekte'), EXP = path.join(DATA, 'Exporte'), PHOTO = path.join(DATA, 'Fotos');
for (const d of [PROJ, EXP, PHOTO]) fs.mkdirSync(d, { recursive: true });

// Dateinamen wie im Python-Server bereinigen
function safe(name, ext) {
  let n = String(name || '').replace(/[^\p{L}\p{N}_ äöüÄÖÜß.\-]/gu, '_').replace(/^[ .]+|[ .]+$/g, '') || 'Unbenannt';
  n = n.slice(0, 120);
  if (ext && !n.toLowerCase().endsWith(ext)) n += ext;
  return n;
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.json': 'application/json', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8' };

async function api(req, u) {
  const q = u.searchParams, p = u.pathname;
  try {
    if (req.method === 'GET') {
      if (p === '/api/ping') return json({ ok: true, data: DATA, desktop: true, version: VERSION });
      if (p === '/api/projects') {
        const items = [];
        for (const f of await fsp.readdir(PROJ)) {
          if (!f.endsWith('.lager3d.json')) continue;
          const fp = path.join(PROJ, f), st = await fsp.stat(fp), it = { name: f.slice(0, -13), mtime: st.mtimeMs / 1000 };
          try { const d = JSON.parse(await fsp.readFile(fp, 'utf8')); Object.assign(it, { title: d.name || it.name, thumb: d.thumb, meta: d.meta || {}, customer: (d.setup || {}).customer || '' }); } catch (e) { /* Kurzinfo optional */ }
          items.push(it);
        }
        items.sort((a, b) => b.mtime - a.mtime);
        return json(items);
      }
      if (p === '/api/project') {
        const fp = path.join(PROJ, safe(q.get('name'), '.lager3d.json'));
        if (!fs.existsSync(fp)) return json({ error: 'nicht gefunden' }, 404);
        return new Response(await fsp.readFile(fp), { headers: { 'content-type': 'application/json; charset=utf-8' } });
      }
      if (p === '/api/photo') {
        const fp = path.resolve(PHOTO, q.get('p') || '');
        if (!fp.startsWith(path.resolve(PHOTO) + path.sep) || !fs.existsSync(fp)) return json({ error: 'nicht gefunden' }, 404);
        return new Response(await fsp.readFile(fp), { headers: { 'content-type': 'image/jpeg' } });
      }
    } else if (req.method === 'POST') {
      const body = Buffer.from(await req.arrayBuffer());
      if (p === '/api/project') {
        JSON.parse(body.toString('utf8'));                       // muss gültiges JSON sein
        const fp = path.join(PROJ, safe(q.get('name'), '.lager3d.json'));
        if (fs.existsSync(fp)) await fsp.copyFile(fp, fp + '.bak'); // Sicherung der vorherigen Version
        await fsp.writeFile(fp, body);
        return json({ ok: true, path: fp });
      }
      if (p === '/api/export') {
        const fp = path.join(EXP, safe(q.get('name')));
        await fsp.writeFile(fp, body);
        return json({ ok: true, path: fp });
      }
      if (p === '/api/photo') {
        const proj = safe(q.get('project')), name = safe(q.get('name'), '.jpg'), d = path.join(PHOTO, proj);
        await fsp.mkdir(d, { recursive: true }); await fsp.writeFile(path.join(d, name), body);
        return json({ ok: true, ref: `${proj}/${name}` });
      }
      if (p === '/api/delete') {                                  // nicht endgültig löschen: Papierkorb-Ordner
        const name = safe(q.get('name'), '.lager3d.json'), src = path.join(PROJ, name);
        if (fs.existsSync(src)) {
          const trash = path.join(PROJ, '_Papierkorb'); await fsp.mkdir(trash, { recursive: true });
          const t = new Date(), pad = n => String(n).padStart(2, '0');
          const stamp = `${t.getFullYear()}${pad(t.getMonth() + 1)}${pad(t.getDate())}-${pad(t.getHours())}${pad(t.getMinutes())}${pad(t.getSeconds())}_`;
          await fsp.rename(src, path.join(trash, stamp + name));
        }
        return json({ ok: true });
      }
      if (p === '/api/rename') {
        const a = path.join(PROJ, safe(q.get('from'), '.lager3d.json')), b = path.join(PROJ, safe(q.get('to'), '.lager3d.json'));
        if (fs.existsSync(a) && !fs.existsSync(b)) await fsp.rename(a, b);
        return json({ ok: true });
      }
      if (p === '/api/open-folder') { shell.openPath(q.get('what') === 'exports' ? EXP : PROJ); return json({ ok: true }); }
    }
  } catch (e) { return json({ error: String(e.message || e) }, 400); }
  return json({ error: 'unbekannt' }, 404);
}

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } }]);

async function serve(req) {
  const u = new URL(req.url);
  if (u.pathname.startsWith('/api/')) return api(req, u);
  let rel = decodeURIComponent(u.pathname); if (rel === '/' || rel === '') rel = '/index.html';
  const fp = path.resolve(APP_DIR, '.' + rel);
  if (!fp.startsWith(APP_DIR + path.sep)) return new Response('Verboten', { status: 403 });
  try {
    const data = await fsp.readFile(fp);
    return new Response(data, { headers: { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' } });
  } catch (e) { return new Response('Nicht gefunden', { status: 404 }); }
}

// ---------------------------------------------------------------- Diagnose (Tastatur, Umgebung) → Daten/lagerplaner3d-diagnose.log
const DIAG = path.join(DATA, 'lagerplaner3d-diagnose.log');
function dlog(msg) { try { fs.appendFileSync(DIAG, `${new Date().toISOString()} ${msg}\n`); } catch (e) { /* egal */ } }
function diagnose(w) {
  try { fs.writeFileSync(DIAG, ''); } catch (e) { /* egal */ }
  const env = ['XDG_SESSION_TYPE', 'XDG_CURRENT_DESKTOP', 'GTK_IM_MODULE', 'QT_IM_MODULE', 'XMODIFIERS', 'LANG', 'WAYLAND_DISPLAY', 'DISPLAY'].map(k => `${k}=${process.env[k] || ''}`).join(' ');
  dlog(`Lagerplaner ${VERSION} · Electron ${process.versions.electron} · Chrome ${process.versions.chrome} · ${os.release()} · Sandbox=${!app.commandLine.hasSwitch('no-sandbox')}`);
  dlog(env);
  let nMain = 0, nPage = 0;
  w.webContents.on('before-input-event', (e, input) => { if (input.type === 'keyDown' && nMain++ < 15) dlog(`Taste erreicht Fenster: ${input.key} (${input.code})`); });
  w.webContents.on('console-message', (e, level, message) => { if (message.startsWith('§KEY') && nPage++ < 15) dlog('Taste erreicht Seite: ' + message.slice(5)); else if (level >= 3) dlog('Fehler Seite: ' + message.slice(0, 300)); });
  w.webContents.on('did-finish-load', () => w.webContents.executeJavaScript(`document.addEventListener('keydown', e => console.log('§KEY ' + e.key + ' → ' + (e.target.id || e.target.tagName) + (e.defaultPrevented ? ' (blockiert)' : '')), true); document.addEventListener('input', e => console.log('§KEY Eingabe in ' + (e.target.id || e.target.tagName)), true);`).catch(() => {}));
  w.on('focus', () => dlog('Fenster hat Fokus')); w.on('blur', () => dlog('Fenster verliert Fokus'));
  w.webContents.on('render-process-gone', (e, d) => dlog('Oberfläche abgestürzt: ' + d.reason));
}

// ---------------------------------------------------------------- Umstieg von der alten Installation (install.sh im Projektordner)
// Entfernt die alten Starter im Benutzerordner, damit Menü und Schreibtisch das installierte Paket starten.
// Der Datenordner (config.json) bleibt unverändert – alle Projekte sind weiter da.
function migrateOldInstall() {
  if (!PACKAGED) return;
  const home = os.homedir(), oldBin = path.join(home, '.local', 'bin', 'lagerplaner3d');
  let txt = ''; try { txt = fs.readFileSync(oldBin, 'utf8'); } catch (e) { return; }
  if (!txt.includes('runtime/electron')) return;
  for (const f of [oldBin, path.join(home, '.local', 'share', 'applications', 'lagerplaner3d.desktop'), path.join(home, '.local', 'share', 'icons', 'lagerplaner3d.svg'), path.join(home, '.local', 'share', 'icons', 'lagerplaner3d.png')]) {
    try { fs.unlinkSync(f); } catch (e) { /* nicht vorhanden */ }
  }
  let desk = ''; try { desk = require('child_process').execFileSync('xdg-user-dir', ['DESKTOP'], { encoding: 'utf8' }).trim(); } catch (e) { /* Standard */ }
  for (const d of [desk, path.join(home, 'Schreibtisch'), path.join(home, 'Desktop')].filter(Boolean)) {
    const f = path.join(d, 'lagerplaner3d.desktop');
    try { if (fs.readFileSync(f, 'utf8').includes('.local/bin/lagerplaner3d')) { fs.copyFileSync('/usr/share/applications/lagerplaner3d.desktop', f); fs.chmodSync(f, 0o755); } } catch (e) { /* keine Verknüpfung */ }
  }
  dlog('Alte Starter aus dem Benutzerordner entfernt (Umstieg auf das installierte Paket).');
}
async function chooseDataDir() {
  const r = await dialog.showOpenDialog(win, { title: 'Datenordner wählen', defaultPath: DATA, properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Als Datenordner verwenden' });
  if (r.canceled || !r.filePaths[0] || r.filePaths[0] === DATA) return;
  const d = r.filePaths[0];
  const q = await dialog.showMessageBox(win, { type: 'question', title: 'Datenordner wechseln', message: `Neuer Datenordner:\n${d}`, detail: 'Projekte und Exporte werden künftig dort gespeichert (Unterordner Projekte, Exporte). Vorhandene Dateien im bisherigen Ordner bleiben dort und werden nicht verschoben. Jetzt speichern und neu starten?', buttons: ['Wechseln und neu starten', 'Abbrechen'], defaultId: 0, cancelId: 1 });
  if (q.response !== 0) return;
  fs.mkdirSync(path.dirname(CONFIG), { recursive: true });
  let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(CONFIG, 'utf8')); } catch (e) { /* neu */ }
  fs.writeFileSync(CONFIG, JSON.stringify({ ...cfg, data_dir: d }, null, 1));
  app.relaunch(); win.close();
}

// ---------------------------------------------------------------- Fenster
let win = null;
function loadState() { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { return { width: 1600, height: 960, max: true }; } }
function saveState() {
  if (!win || win.isDestroyed()) return;
  const b = win.getNormalBounds();
  try { fs.mkdirSync(path.dirname(STATE), { recursive: true }); fs.writeFileSync(STATE, JSON.stringify({ ...b, max: win.isMaximized() })); } catch (e) { /* egal */ }
}
const run = js => win && !win.isDestroyed() && win.webContents.executeJavaScript(js).catch(() => {});
const click = sel => run(`(()=>{const e=document.querySelector(${JSON.stringify(sel)}); if(e) e.click();})()`);
const key = k => run(`window.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(k)}}))`);

function createWindow() {
  const st = loadState();
  win = new BrowserWindow({
    width: st.width || 1600, height: st.height || 960, x: st.x, y: st.y, minWidth: 1024, minHeight: 640,
    title: TITLE, icon: path.join(__dirname, 'icon.png'), backgroundColor: '#15181c', show: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, backgroundThrottling: false },
  });
  win.on('page-title-updated', e => e.preventDefault());           // Version und © bleiben im Fenstertitel
  // Tastaturfokus sicher an die Oberfläche geben (manche Fenstermanager, z. B. Cinnamon, geben ihn sonst nicht weiter)
  const grabFocus = () => { if (win && !win.isDestroyed()) { win.focus(); win.webContents.focus(); } };
  win.once('show', () => { if (st.max) win.maximize(); setTimeout(grabFocus, 150); });
  win.on('focus', () => { if (win && !win.isDestroyed()) win.webContents.focus(); });
  win.webContents.on('did-finish-load', () => { grabFocus(); setTimeout(grabFocus, 600); });
  diagnose(win);
  win.loadURL('app://lager/index.html');
  // nur eigene Inhalte; externe Links im Standardbrowser
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || url === '' || url.startsWith('app://')) {
      return { action: 'allow', overrideBrowserWindowOptions: { width: 1100, height: 900, title: 'Planbericht – ' + TITLE, icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: false, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } } };
    }
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('did-create-window', child => {
    child.setMenu(Menu.buildFromTemplate([
      { label: 'Bericht', submenu: [
        { label: 'Als PDF im Exportordner speichern', accelerator: 'CmdOrCtrl+S', click: () => reportPdf(child) },
        { label: 'Drucken …', accelerator: 'CmdOrCtrl+P', click: () => child.webContents.print({ printBackground: true }) },
        { type: 'separator' }, { label: 'Schließen', accelerator: 'CmdOrCtrl+W', click: () => child.close() },
      ] },
    ]));
    child.on('page-title-updated', e => { e.preventDefault(); });
  });
  let closing = false;
  win.on('close', e => {                                             // vor dem Beenden speichern
    saveState();
    if (closing) return;
    e.preventDefault(); closing = true;
    const t = setTimeout(() => win.destroy(), 4000);
    win.webContents.executeJavaScript('window.lager && window.lager.isOpen && window.lager.isOpen() ? window.lager.saveProject(true).then(()=>true) : true')
      .catch(() => {}).finally(() => { clearTimeout(t); win.destroy(); });
  });
  win.on('closed', () => { win = null; });
}

async function reportPdf(child) {
  try {
    const pdf = await child.webContents.printToPDF({ printBackground: true, pageSize: 'A4', preferCSSPageSize: true });
    const title = await child.webContents.executeJavaScript('document.title').catch(() => 'Planbericht');
    const d = new Date(), pad = n => String(n).padStart(2, '0');
    const kind = /Handbuch/.test(title) ? 'Handbuch' : 'Planbericht';
    const fp = path.join(EXP, safe(`${kind === 'Handbuch' ? 'Lagerplaner3D' : title.replace(/ – Planbericht$/, '')}_${kind}_${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`, '.pdf'));
    await fsp.writeFile(fp, pdf);
    const r = await dialog.showMessageBox(child, { type: 'info', title: kind + ' gespeichert', message: (kind === 'Handbuch' ? 'Das Handbuch' : 'Der Planbericht') + ' wurde als PDF gespeichert.', detail: fp, buttons: ['PDF öffnen', 'Ordner öffnen', 'OK'], defaultId: 0 });
    if (r.response === 0) shell.openPath(fp); else if (r.response === 1) shell.showItemInFolder(fp);
  } catch (e) { dialog.showErrorBox('PDF konnte nicht gespeichert werden', String(e.message || e)); }
}

function about() {
  dialog.showMessageBox(win, {
    type: 'info', title: 'Über Lagerplaner 3D', icon: path.join(__dirname, 'icon.png'),
    message: `Lagerplaner 3D\nVersion ${VERSION}`,
    detail: `${COPYRIGHT}\n\n3D-Lagerplanung mit Regalen, Flurförderzeugen, Gebäude und Materialfluss.\nLäuft vollständig lokal auf diesem Rechner.\n\nDatenordner: ${DATA}\nProgrammordner: ${path.dirname(APP_DIR)}\n\nEnthält Electron ${process.versions.electron} und three.js (MIT-Lizenz).`,
    buttons: ['OK'],
  });
}

function buildMenu() {
  const noReg = (label, accelerator, fn) => ({ label, accelerator, registerAccelerator: false, click: fn });
  return Menu.buildFromTemplate([
    { label: '&Datei', submenu: [
      { label: 'Projektübersicht / Neues Projekt …', accelerator: 'CmdOrCtrl+N', click: () => click('#bNew') },
      { label: 'Speichern', accelerator: 'CmdOrCtrl+S', click: () => run('window.lager.saveProject(false)') },
      { type: 'separator' },
      { label: 'Bild exportieren …', accelerator: 'CmdOrCtrl+E', click: () => click('#bShot') },
      { label: 'Planbericht, Draufsicht, Stückliste …', click: () => click('#bOut') },
      { type: 'separator' },
      { label: 'Projektordner öffnen', click: () => shell.openPath(PROJ) },
      { label: 'Exportordner öffnen', click: () => shell.openPath(EXP) },
      { label: 'Datenordner wählen …', click: () => chooseDataDir() },
      { type: 'separator' },
      { label: 'Beenden', accelerator: 'CmdOrCtrl+Q', click: () => win && win.close() },
    ] },
    { label: '&Bearbeiten', submenu: [
      noReg('Rückgängig', 'CmdOrCtrl+Z', () => click('#bUndo')),
      noReg('Wiederholen', 'CmdOrCtrl+Y', () => click('#bRedo')),
      { type: 'separator' },
      // Strg+X/C/V: in Eingabefeldern Text, sonst Objekte (Kopie wird an derselben Stelle eingefügt)
      { label: 'Ausschneiden', accelerator: 'CmdOrCtrl+X', registerAccelerator: false, click: () => run("window.lager.editCmd('cut')") },
      { label: 'Kopieren', accelerator: 'CmdOrCtrl+C', registerAccelerator: false, click: () => run("window.lager.editCmd('copy')") },
      { label: 'Einfügen (an derselben Stelle)', accelerator: 'CmdOrCtrl+V', registerAccelerator: false, click: () => run("window.lager.editCmd('paste')") },
      { label: 'Duplizieren (versetzt)', accelerator: 'CmdOrCtrl+D', registerAccelerator: false, click: () => run('window.lager.duplicateSel()') },
      { type: 'separator' },
      { label: 'Regelwerk …', click: () => click('#bRules') },
    ] },
    { label: '&Ansicht', submenu: [
      { label: '3D-Ansicht', click: () => click('#viewSeg button[data-v="3d"]') },
      { label: 'Draufsicht', click: () => click('#viewSeg button[data-v="top"]') },
      noReg('Alles zeigen', 'Home', () => key('Home')),
      { type: 'separator' },
      { role: 'zoomIn', label: 'Oberfläche größer' }, { role: 'zoomOut', label: 'Oberfläche kleiner' }, { role: 'resetZoom', label: 'Originalgröße' },
      { type: 'separator' },
      { role: 'togglefullscreen', label: 'Vollbild' },
    ] },
    { label: '&Hilfe', submenu: [
      { label: 'Handbuch', accelerator: 'F1', click: () => run("window.open('handbuch/index.html', '_blank')") },
      { label: 'Handbuch als PDF öffnen', click: () => { const dir = path.dirname(APP_DIR); const f = fs.readdirSync(dir).filter(n => /^Handbuch_Lagerplaner3D_.*\.pdf$/.test(n)).sort().pop(); if (f) shell.openPath(path.join(dir, f)); else run("window.open('handbuch/index.html', '_blank')"); } },
      { label: 'Anleitung (LIESMICH) öffnen', click: () => shell.openPath(path.join(path.dirname(APP_DIR), 'LIESMICH.md')) },
      { label: 'Datenordner anzeigen', click: () => shell.openPath(DATA) },
      { type: 'separator' },
      { label: 'Entwicklerwerkzeuge', accelerator: 'CmdOrCtrl+Shift+I', click: () => win && win.webContents.toggleDevTools() },
      { label: 'Über Lagerplaner 3D', click: about },
    ] },
  ]);
}

// ---------------------------------------------------------------- Start
app.commandLine.appendSwitch('ignore-gpu-blocklist');     // Intel-Grafik nicht ausbremsen
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.setName('Lagerplaner 3D');
if (!app.requestSingleInstanceLock()) { app.quit(); }
else {
  // Zweiter Start: läuft noch eine ältere Version, während inzwischen eine neue installiert wurde → Neustart anbieten
  app.on('second-instance', async () => {
    if (!win) return;
    if (win.isMinimized()) win.restore(); win.focus();
    let disk = VERSION;
    try { disk = /APP_VERSION\s*=\s*'([^']+)'/.exec(fs.readFileSync(path.join(APP_DIR, 'js', 'version.js'), 'utf8'))[1]; } catch (e) { /* unverändert */ }
    if (disk === VERSION) return;
    const r = await dialog.showMessageBox(win, { type: 'question', title: 'Neue Version installiert', message: `Version ${disk} ist installiert, geöffnet ist noch Version ${VERSION}.`, detail: 'Jetzt speichern und mit der neuen Version neu starten?', buttons: ['Neu starten', 'Später'], defaultId: 0, cancelId: 1 });
    if (r.response !== 0) return;
    app.relaunch(); win.close();                                     // speichert beim Schließen, danach beendet sich das Programm
  });
  app.whenReady().then(() => {
    protocol.handle('app', serve);
    Menu.setApplicationMenu(buildMenu());
    createWindow();
    try { migrateOldInstall(); } catch (e) { dlog('Umstieg: ' + e.message); }
  });
  app.on('window-all-closed', () => app.quit());
}
