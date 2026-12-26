#!/usr/bin/env python3
"""Lagerplaner 3D – lokaler Server.
Liefert die Oberfläche aus und speichert Projekte und Exporte im Benutzerordner.
Lauscht nur auf 127.0.0.1 (nicht im Netzwerk erreichbar)."""
import json, os, re, sys, time, shutil, socket, subprocess, threading, webbrowser
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

APP_DIR = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(os.path.expanduser('~'), '.config', 'lagerplaner3d', 'config.json')


def _data_dir():
    # Reihenfolge: Umgebungsvariable → Konfigurationsdatei (vom Installer) → ~/Lagerplaner3D
    if os.environ.get('LAGER3D_DATA'):
        return os.environ['LAGER3D_DATA']
    try:
        with open(CONFIG, encoding='utf-8') as fh:
            d = json.load(fh).get('data_dir')
            if d:
                return os.path.expanduser(d)
    except Exception:
        pass
    return os.path.join(os.path.expanduser('~'), 'Lagerplaner3D')


DATA_DIR = _data_dir()
PROJ_DIR = os.path.join(DATA_DIR, 'Projekte')
EXP_DIR = os.path.join(DATA_DIR, 'Exporte')
PHOTO_DIR = os.path.join(DATA_DIR, 'Fotos')
MAX_BODY = 1024 * 1024 * 1024  # 1 GB (Videos)
IDLE_EXIT = 20 * 60  # Server beendet sich, wenn 20 min kein Fenster mehr offen ist
LAST_SEEN = [time.time()]


def safe(name, ext=None):
    name = re.sub(r'[^\w äöüÄÖÜß.\-]', '_', name or '').strip(' .') or 'Unbenannt'
    name = name[:120]
    if ext and not name.lower().endswith(ext):
        name += ext
    return name


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=APP_DIR, **kw)

    def log_message(self, fmt, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def _json(self, obj, code=200):
        b = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def _body(self):
        n = int(self.headers.get('Content-Length') or 0)
        if n > MAX_BODY:
            raise ValueError('zu groß')
        return self.rfile.read(n)

    def do_GET(self):
        LAST_SEEN[0] = time.time()
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if u.path == '/api/ping':
            return self._json({'ok': True, 'data': DATA_DIR})
        if u.path == '/api/projects':
            items = []
            for f in os.listdir(PROJ_DIR):
                if f.endswith('.lager3d.json'):
                    p = os.path.join(PROJ_DIR, f)
                    it = {'name': f[:-13], 'mtime': os.path.getmtime(p)}
                    try:  # Vorschaubild und Kurzinfo für die Startseite
                        with open(p, encoding='utf-8') as fh:
                            d = json.load(fh)
                        it.update({'title': d.get('name') or f[:-13], 'thumb': d.get('thumb'), 'meta': d.get('meta') or {}, 'customer': (d.get('setup') or {}).get('customer', '')})
                    except Exception:
                        pass
                    items.append(it)
            items.sort(key=lambda x: -x['mtime'])
            return self._json(items)
        if u.path == '/api/project':
            p = os.path.join(PROJ_DIR, safe(q.get('name', [''])[0], '.lager3d.json'))
            if not os.path.isfile(p):
                return self._json({'error': 'nicht gefunden'}, 404)
            with open(p, 'rb') as fh:
                b = fh.read()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json; charset=utf-8')
            self.send_header('Content-Length', str(len(b)))
            self.end_headers()
            self.wfile.write(b)
            return
        if u.path == '/api/photo':
            rel = q.get('p', [''])[0]
            p = os.path.realpath(os.path.join(PHOTO_DIR, rel))
            if not p.startswith(os.path.realpath(PHOTO_DIR) + os.sep) or not os.path.isfile(p):
                return self._json({'error': 'nicht gefunden'}, 404)
            with open(p, 'rb') as fh:
                b = fh.read()
            self.send_response(200)
            self.send_header('Content-Type', 'image/jpeg')
            self.send_header('Content-Length', str(len(b)))
            self.end_headers()
            self.wfile.write(b)
            return
        return super().do_GET()

    def do_POST(self):
        LAST_SEEN[0] = time.time()
        u = urlparse(self.path)
        q = parse_qs(u.query)
        try:
            body = self._body()
            if u.path == '/api/project':
                json.loads(body)  # muss gültiges JSON sein
                p = os.path.join(PROJ_DIR, safe(q.get('name', [''])[0], '.lager3d.json'))
                if os.path.exists(p):  # einfache Sicherung der vorherigen Version
                    shutil.copy2(p, p + '.bak')
                with open(p, 'wb') as fh:
                    fh.write(body)
                return self._json({'ok': True, 'path': p})
            if u.path == '/api/export':
                p = os.path.join(EXP_DIR, safe(q.get('name', [''])[0]))
                with open(p, 'wb') as fh:
                    fh.write(body)
                return self._json({'ok': True, 'path': p})
            if u.path == '/api/photo':
                proj = safe(q.get('project', [''])[0])
                name = safe(q.get('name', [''])[0], '.jpg')
                d = os.path.join(PHOTO_DIR, proj)
                os.makedirs(d, exist_ok=True)
                with open(os.path.join(d, name), 'wb') as fh:
                    fh.write(body)
                return self._json({'ok': True, 'ref': f'{proj}/{name}'})
            if u.path == '/api/delete':
                # nicht endgültig löschen: in den Papierkorb-Ordner verschieben
                name = safe(q.get('name', [''])[0], '.lager3d.json')
                src = os.path.join(PROJ_DIR, name)
                if os.path.isfile(src):
                    trash = os.path.join(PROJ_DIR, '_Papierkorb')
                    os.makedirs(trash, exist_ok=True)
                    shutil.move(src, os.path.join(trash, time.strftime('%Y%m%d-%H%M%S_') + name))
                return self._json({'ok': True})
            if u.path == '/api/rename':
                a = os.path.join(PROJ_DIR, safe(q.get('from', [''])[0], '.lager3d.json'))
                b = os.path.join(PROJ_DIR, safe(q.get('to', [''])[0], '.lager3d.json'))
                if os.path.isfile(a) and not os.path.exists(b):
                    os.rename(a, b)
                return self._json({'ok': True})
            if u.path == '/api/open-folder':
                subprocess.Popen(['xdg-open', EXP_DIR if q.get('what', [''])[0] == 'exports' else PROJ_DIR])
                return self._json({'ok': True})
        except Exception as e:  # noqa
            return self._json({'error': str(e)}, 400)
        return self._json({'error': 'unbekannt'}, 404)


def free_port(start):
    for p in range(start, start + 50):
        with socket.socket() as s:
            try:
                s.bind(('127.0.0.1', p))
                return p
            except OSError:
                continue
    raise SystemExit('Kein freier Port gefunden')


def open_window(url):
    # bevorzugt ein eigenes App-Fenster (Chromium/Chrome), sonst Standardbrowser
    for b in ('chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'brave-browser', 'microsoft-edge'):
        exe = shutil.which(b)
        if exe:
            subprocess.Popen([exe, f'--app={url}', '--class=Lagerplaner3D', '--ignore-gpu-blocklist',
                              f'--user-data-dir={os.path.join(DATA_DIR, ".browser")}'],
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            return
    webbrowser.open(url)


def running_instance():
    # läuft schon ein Lagerplaner? Dann nur Fenster öffnen.
    try:
        import urllib.request
        with open(os.path.join(DATA_DIR, '.port')) as fh:
            port = int(fh.read().strip())
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/ping', timeout=1) as r:
            if json.loads(r.read()).get('ok'):
                return port
    except Exception:
        return None


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    port = running_instance()
    if port and '--no-browser' not in sys.argv:
        open_window(f'http://127.0.0.1:{port}/')
        return
    os.makedirs(PROJ_DIR, exist_ok=True)
    os.makedirs(EXP_DIR, exist_ok=True)
    os.makedirs(PHOTO_DIR, exist_ok=True)
    port = free_port(int(os.environ.get('LAGER3D_PORT', '8765')))
    srv = ThreadingHTTPServer(('127.0.0.1', port), Handler)
    url = f'http://127.0.0.1:{port}/'
    with open(os.path.join(DATA_DIR, '.port'), 'w') as fh:
        fh.write(str(port))

    def watchdog():
        while True:
            time.sleep(30)
            if time.time() - LAST_SEEN[0] > IDLE_EXIT:
                srv.shutdown()
                return
    threading.Thread(target=watchdog, daemon=True).start()
    print('Lagerplaner 3D 1.3.1 – © 2026 Maximilian Baumbach')
    print(f'Lagerplaner 3D läuft unter {url}  (Projekte: {PROJ_DIR})  – Beenden mit Strg+C')
    if '--no-browser' not in sys.argv:
        threading.Timer(0.6, open_window, args=(url,)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
