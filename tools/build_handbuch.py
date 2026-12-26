#!/usr/bin/env python3
# Erzeugt das Handbuch als PDF mit Kopf- und Fußzeile und Seitenzahlen im Inhaltsverzeichnis.
# Aufruf: python3 tools/build_handbuch.py <URL der App, z. B. http://127.0.0.1:8765/> <Zieldatei.pdf>
# Voraussetzungen: Python-Paket playwright mit Chromium, poppler-utils (pdfinfo, pdftotext)
# © 2026 Maximilian Baumbach
import sys, re, subprocess, tempfile, os, json
from playwright.sync_api import sync_playwright

base, target = sys.argv[1].rstrip('/'), sys.argv[2]
app = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app')
ver = re.search(r"APP_VERSION\s*=\s*'([^']+)'", open(os.path.join(app, 'js', 'version.js')).read()).group(1)
FONT = 'font-family: \'DejaVu Sans\', Ubuntu, sans-serif; font-size: 8px; color: #5d6670; width: 100%; box-sizing: border-box; padding: 0 18mm; -webkit-print-color-adjust: exact;'
HEAD = f'<div style="{FONT} display:flex; justify-content:space-between; border-bottom: 0.5pt solid #d5dae0; padding-bottom: 1.5mm;"><span style="font-weight:600;color:#1d2126">Lagerplaner 3D · Handbuch</span><span>Version {ver}</span></div>'
FOOT = f'<div style="{FONT} display:flex; justify-content:space-between; border-top: 0.5pt solid #d5dae0; padding-top: 1.5mm;"><span>© 2026 Maximilian Baumbach · Alle Rechte vorbehalten</span><span>Seite <span class="pageNumber"></span> von <span class="totalPages"></span></span></div>'

def render(pg, pages, out):
    pg.add_init_script(f'window.__tocPages = {json.dumps(pages)};')
    pg.goto(base + '/handbuch/index.html?pdf'); pg.wait_for_function('window.__tocReady === true')
    pg.wait_for_load_state('networkidle'); pg.evaluate('document.fonts.ready')
    pg.pdf(path=out, format='A4', print_background=True, display_header_footer=True, header_template=HEAD, footer_template=FOOT,
           margin={'top': '22mm', 'bottom': '20mm', 'left': '18mm', 'right': '18mm'})

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    tmp = tempfile.mktemp(suffix='.pdf')
    render(pg, {}, tmp)
    heads = pg.evaluate("[...document.querySelectorAll('#doc h2, #doc h3')].map(h => [h.id, h.querySelector('.num').textContent, h.textContent.replace(h.querySelector('.num').textContent, '').trim()])")
    n = int(re.search(r'Pages:\s+(\d+)', subprocess.run(['pdfinfo', tmp], capture_output=True, text=True).stdout).group(1))
    texts = [subprocess.run(['pdftotext', '-layout', '-f', str(i), '-l', str(i), tmp, '-'], capture_output=True, text=True).stdout for i in range(1, n + 1)]
    # Verzeichnisseiten: ab der ersten Seite mit „Inhaltsverzeichnis“ alle folgenden Seiten mit mindestens zwei Kapiteltiteln
    # (Inhaltsseiten haben höchstens einen, da jedes Kapitel auf einer neuen Seite beginnt; das Wort kann später erneut vorkommen)
    chap = [re.compile(r'^\s*' + re.escape(num) + r'\s+' + re.escape(' '.join(title.split()[:3])), re.M) for hid, num, title in heads if '.' not in num]
    first = next((i for i, t in enumerate(texts) if 'Inhaltsverzeichnis' in t), 1); toc_end = first
    while toc_end + 1 < n and sum(1 for c in chap if c.search(texts[toc_end + 1])) >= 2: toc_end += 1
    pages, start = {}, toc_end + 1
    for hid, num, title in heads:
        pat = re.compile(r'^\s*' + re.escape(num) + r'\s+' + re.escape(' '.join(title.split()[:3])), re.M)
        for i in range(start, n):
            if pat.search(texts[i]): pages[hid] = i + 1; start = i; break
    missing = [h[1] for h in heads if h[0] not in pages]
    render(pg, pages, target)
    b.close()
    os.remove(tmp)
print(f'Handbuch {ver}: {target} ({n} Seiten), Kapitel ohne Seitenzahl: {missing or "keine"}')
