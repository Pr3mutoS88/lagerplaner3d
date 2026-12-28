#!/usr/bin/env python3
# Erzeugt THIRD-PARTY-NOTICES.md aus den tatsächlich mitgelieferten Dateien.
# Aufruf: python3 tools/third_party_notices.py [<electron-Ordner oder -ZIP>]  → schreibt THIRD-PARTY-NOTICES.md
# © 2026 Maximilian Baumbach
import sys, os, re, io, json, zipfile, html
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
EV = json.load(open(os.path.join(ROOT, 'package.json'), encoding='utf-8'))['dependencies']['electron']   # einzige Stelle für die Version: package.json

def electron_files(src):
    if not src: return None, None
    if zipfile.is_zipfile(src):
        z = zipfile.ZipFile(src); return z.read('LICENSE').decode(), z.read('LICENSES.chromium.html').decode('utf-8', 'ignore')
    return open(os.path.join(src, 'LICENSE')).read(), open(os.path.join(src, 'LICENSES.chromium.html'), encoding='utf-8', errors='ignore').read()

three = open(os.path.join(ROOT, 'app/vendor/three/LICENSE')).read().strip()
three_rev = (re.search(r'REVISION\s*=\s*"(\d+)"', open(os.path.join(ROOT, 'app/vendor/three/three.module.min.js')).read()) or re.search(r'"(1\d\d)"', open(os.path.join(ROOT, 'app/vendor/three/three.module.min.js')).read()))
inter = open(os.path.join(ROOT, 'app/handbuch/fonts/LICENSE-Inter.txt')).read()
ofl = re.search(r'^License: OFL-1\.1\n(.*?)(?=^License: |\Z)', inter, re.M | re.S).group(1)
ofl = '\n'.join(l[1:] if l.startswith(' ') else l for l in ofl.splitlines()).replace('\n.\n', '\n\n').strip()
el_lic, chromium = electron_files(sys.argv[1] if len(sys.argv) > 1 else None)

out = ['# Hinweise zu Bausteinen Dritter', '',
       'Lagerplaner 3D enthält die folgenden Bausteine Dritter. Für sie gelten ausschließlich deren eigene Lizenzen; '
       'der Urheberhinweis von Lagerplaner 3D erstreckt sich nicht auf sie.', '',
       '| Baustein | Version | Lizenz | Enthalten in |', '|---|---|---|---|',
       f'| three.js | r{three_rev.group(1) if three_rev else "170"} | MIT | Quellcode (`app/vendor/three/`), Installationspaket |',
       '| Inter (Schrift) | 4.0 | SIL Open Font License 1.1 | Quellcode (`app/handbuch/fonts/`), Installationspaket, Handbuch-PDF |',
       f'| Electron | {EV} | MIT | Installationspaket (`/opt/lagerplaner3d/electron/`) |',
       f'| Chromium und dessen Bausteine (u. a. ffmpeg, Node.js, NSS, ICU) | mit Electron {EV} | verschiedene, u. a. BSD, MIT, Apache-2.0, MPL-2.0, LGPL-2.1 | Installationspaket, Lizenztexte in `/opt/lagerplaner3d/electron/LICENSES.chromium.html` |',
       '', '---', '', '## three.js', '', 'Quelle: https://threejs.org', '', '```', three, '```', '',
       '## Inter', '', 'Copyright 2016–2023 The Inter Project Authors (https://github.com/rsms/inter). ',
       'Für den Druck des Handbuchs in TrueType umgewandelt (keine Änderung der Glyphen); Reserved Font Name wird nicht verwendet.', '',
       '```', 'SIL OPEN FONT LICENSE Version 1.1', '', ofl, '```', '']
if el_lic:
    out += ['## Electron', '', 'Quelle: https://www.electronjs.org', '', '```', el_lic.strip(), '```', '']
if chromium:
    blocks = re.split(r'<div class="product">', chromium)[1:]
    names = sorted({html.unescape(m.group(1)) for b in blocks for m in [re.search(r'class="title">(.*?)<', b)] if m}, key=str.lower)
    lgpl = sorted({html.unescape(re.search(r'class="title">(.*?)<', b).group(1)) for b in blocks if re.search(r'class="title">', b) and re.search(r'Lesser General Public|LGPL', b)}, key=str.lower)
    out += ['## Chromium (in Electron)', '',
            f'Electron enthält Chromium mit {len(names)} Bausteinen. Die vollständigen Copyright-Vermerke und Lizenztexte liegen dem Installationspaket als '
            '`/opt/lagerplaner3d/electron/LICENSES.chromium.html` bei und werden mit jedem Release als `LICENSES.chromium.html` veröffentlicht.', '',
            'Laut `LICENSES.chromium.html` stehen folgende Bausteine (auch) unter der GNU Lesser General Public License: ' + ', '.join(lgpl) + '. '
            'ffmpeg ist als eigene, austauschbare Bibliothek `libffmpeg.so` eingebunden.', '',
            '<details><summary>Alle Bausteine</summary>', '', ', '.join(names), '', '</details>', '']
open(os.path.join(ROOT, 'THIRD-PARTY-NOTICES.md'), 'w').write('\n'.join(out))
print('THIRD-PARTY-NOTICES.md:', len(out), 'Zeilen', '· Electron' if el_lic else '· ohne Electron-Angaben')
