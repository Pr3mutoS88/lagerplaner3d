// Oberflächentest mit dem installierten Programm: Projekt anlegen, speichern, nach einem Neustart wieder öffnen, PDF drucken.
// Aufruf: xvfb-run -a node tests/programm.mjs      (anderer Ort: LAGER3D_PROGRAMM=/pfad/zu/opt/lagerplaner3d)
// © 2026 Maximilian Baumbach
import { _electron } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..'), prog = process.env.LAGER3D_PROGRAMM || '/opt/lagerplaner3d';
const soll = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).dependencies.electron;
const daten = mkdtempSync(join(tmpdir(), 'lager3d-daten-')), home = mkdtempSync(join(tmpdir(), 'lager3d-home-'));
const { NODE_OPTIONS, ELECTRON_RUN_AS_NODE, ...umgebung } = process.env;
const fehler = [], ok = t => console.log('ok ', t);

async function starten() {
  const app = await _electron.launch({
    executablePath: join(prog, 'electron/electron'),
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', join(prog, 'desktop')],
    env: { ...umgebung, HOME: home, LAGER3D_DATA: daten }
  });
  const w = await app.firstWindow();
  w.on('pageerror', e => fehler.push(e.message));
  w.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
  await w.waitForFunction(() => window.lager && document.querySelector('#hNew')?.offsetParent, null, { timeout: 60000 });
  return { app, w };
}
const beenden = app => Promise.all([app.waitForEvent('close', { timeout: 30000 }), app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach(f => f.close()))]);

try {
  let { app, w } = await starten();
  assert.equal(await app.evaluate(() => process.versions.electron), soll);
  ok(`Programm startet mit Electron ${soll}`);

  await w.click('#hNew');
  await w.fill('input[placeholder*="Lager Halle"]', 'Testhalle');
  const anlegen = w.getByRole('button', { name: /Projekt anlegen/ });
  for (let i = 0; i < 15 && !(await anlegen.isVisible()); i++) { await w.getByRole('button', { name: /^Weiter/ }).last().click(); await w.waitForTimeout(300); }
  await anlegen.click();
  await w.waitForFunction(() => window.lager.isOpen() && window.lager.objects().length > 0, null, { timeout: 60000 });
  const anzahl = await w.evaluate(() => window.lager.objects().length);
  ok(`Projekt mit dem Assistenten angelegt (${anzahl} Objekte)`);

  await w.evaluate(() => window.lager.saveProject(true));
  const dateien = readdirSync(join(daten, 'Projekte')).filter(f => f.endsWith('.lager3d.json'));
  assert.equal(dateien.length, 1);
  assert.match(readFileSync(join(daten, 'Projekte', dateien[0]), 'utf8'), /Testhalle/);
  ok(`Projekt gespeichert (${dateien[0]})`);

  const [hb] = await Promise.all([app.waitForEvent('window'), w.evaluate(() => { window.open('handbuch/index.html', '_blank'); })]);
  await hb.waitForLoadState();
  const pdf = await app.evaluate(async ({ BrowserWindow }) => {
    const f = BrowserWindow.getAllWindows().find(x => x.webContents.getURL().includes('handbuch'));
    return (await f.webContents.printToPDF({ printBackground: true, pageSize: 'A4', preferCSSPageSize: true })).subarray(0, 5).toString();
  });
  assert.equal(pdf, '%PDF-');
  ok('Handbuch öffnet sich und lässt sich als PDF drucken');
  await hb.close();
  await beenden(app);

  ({ app, w } = await starten());
  await w.locator('.pcard', { hasText: 'Testhalle' }).locator('.thumb').click();
  await w.waitForFunction(n => window.lager.isOpen() && window.lager.objects().length === n, anzahl, { timeout: 60000 });
  ok('Projekt nach dem Neustart wieder geöffnet, alle Objekte da');
  await beenden(app);

  assert.deepEqual(fehler, []);
  ok('keine Fehler in der Oberfläche');
} finally {
  rmSync(daten, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
}
console.log('\nAlle Tests bestanden');
process.exit(0);
