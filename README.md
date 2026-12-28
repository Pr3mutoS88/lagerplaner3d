# Lagerplaner 3D

Desktop-Programm für Linux, mit dem sich Lager in 3D planen, prüfen, auswerten und präsentieren lassen – komplett offline.

**[Produktseite](https://pr3mutos88.github.io/lagerplaner3d/)** · Version 1.3.2 vom 28.12.2026 · [Versionsverlauf](CHANGELOG.md)

![3D-Rendering eines geplanten Distributionszentrums, erstellt mit Lagerplaner 3D](docs/img/hero.webp)

## Downloads

Alle Dateien liegen beim [neuesten Release](https://github.com/Pr3mutoS88/lagerplaner3d/releases/latest).

| Datei | Für wen |
|---|---|
| [`lagerplaner3d_amd64.deb`](https://github.com/Pr3mutoS88/lagerplaner3d/releases/latest/download/lagerplaner3d_amd64.deb) | Linux Mint, Ubuntu und Debian (64 Bit) – Programm mit Laufzeitumgebung, ca. 78 MB |
| [`Handbuch_Lagerplaner3D.pdf`](https://github.com/Pr3mutoS88/lagerplaner3d/releases/latest/download/Handbuch_Lagerplaner3D.pdf) | alle – ausführliches Handbuch (auch im Programm mit `F1`) |
| [`SHA256SUMS.txt`](https://github.com/Pr3mutoS88/lagerplaner3d/releases/latest/download/SHA256SUMS.txt) | zum Prüfen der Downloads |
| [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md), `LICENSES.chromium.html` | Hinweise zu enthaltenen Bausteinen Dritter |

**Systemvoraussetzungen:** Linux x86-64 – getestet mit Linux Mint 22.3 und Ubuntu 24.04, andere aktuelle Debian-basierte Systeme sollten ebenso funktionieren, OpenGL/WebGL2-fähige Grafik (integrierte Grafik wie Intel UHD 620 reicht), 8 GB Arbeitsspeicher (16 GB empfohlen), ca. 300 MB Speicherplatz. Python 3 ist vorinstalliert und wird nur für die Browser-Variante gebraucht.

## Installation und Update

**Empfohlen – mit automatischen Updates:** einmal pro Rechner die signierte Paketquelle einrichten. Das Skript installiert Lagerplaner 3D gleich mit (eine vorhandene Installation wird übernommen); danach kommen neue Versionen über die **Aktualisierungsverwaltung** bzw. `sudo apt upgrade`.

```sh
wget -qO /tmp/lagerplaner3d-setup.sh https://pr3mutos88.github.io/lagerplaner3d/setup.sh
less /tmp/lagerplaner3d-setup.sh      # optional: Skript ansehen
sudo bash /tmp/lagerplaner3d-setup.sh
```

Das Skript prüft den Signierschlüssel anhand seines Fingerprints (`47C2 7FD9 68ED 7007 F37B  6EFB 1F13 5406 357C 7CA5`, „Lagerplaner 3D Releases“). Ganz automatisch (Linux Mint): `sudo mintupdate-automation upgrade enable`. Paketquelle entfernen: `sudo rm /etc/apt/sources.list.d/lagerplaner3d.sources /etc/apt/keyrings/lagerplaner3d.asc`.

**Ohne Paketquelle:**

```sh
wget -O /tmp/lagerplaner3d.deb https://github.com/Pr3mutoS88/lagerplaner3d/releases/latest/download/lagerplaner3d_amd64.deb
sudo apt install /tmp/lagerplaner3d.deb
```

Oder die `.deb`-Datei im Dateimanager doppelt anklicken → **Paket installieren**. Danach Startmenü **Büro → Lagerplaner 3D** oder `lagerplaner3d` im Terminal.

- **Update:** mit Paketquelle über die Aktualisierungsverwaltung, sonst die neue Version genauso installieren. Projekte und Einstellungen bleiben erhalten.
- **Datenordner:** Standard `~/Lagerplaner3D`, änderbar über **Datei → Datenordner wählen …**
- **Entfernen:** `sudo apt remove lagerplaner3d` – Projekte und Exporte bleiben erhalten.
- **Probleme:** Diagnoseprotokoll `lagerplaner3d-diagnose.log` im Datenordner; Notlösung `lagerplaner3d --browser`.

## Funktionen

- **Lagersysteme:** 20 Regal- und Lagerarten – Palettenregal, Fachboden, Kragarm, Verschiebe-, Einfahr-, Durchlauf-, Einschub- und Shuttleregal, Hochregallager, AKL, Würfellager, Wabenregal, Hängewarenlager u. v. m., alle parametrisch.
- **Flurförderzeuge:** 11 Fahrzeugklassen (Frontstapler, Schubmast, Schmalgang, Kommissionierer, Routenzug, AMR …) mit Arbeitsgangbreite, Hubhöhe und Tragfähigkeit, dazu 80 Herstellermodelle.
- **Gebäude & Sicherheit:** Halle mit Stützenraster, Tore und Ladebrücken, Innenwände mit Türen und Toren, Wege, Fluchtwege, Anfahrschutz, Lagerbühnen, DXF-Grundriss als Unterlage.
- **Auto-Layout:** komplettes Regallayout aus Stellplatzbedarf, Ladeeinheit, Fahrzeug und Halle – mit Vorschau, Alternativen und Varianten.
- **Laufende Prüfung:** Gangbreiten, Freimaße DIN EN 15620, Flucht- und Verkehrswege (ASR A1.8, A2.3), Anfahrschutz DIN EN 15635, Bühnen, Bodenbelastung, Lagerstrategie, Palettenwickler.
- **Kommissionierung:** alle Prinzipien, Organisationsformen und Wegstrategien, Touroptimierung über Quergänge, Bühnen, CSV-Import eigener Auftragsdaten mit ABC/XYZ-Analyse.
- **Lagerstrategien:** FIFO, FEFO, LIFO je Projekt und Regal mit Eignung, Kanalverlust und nutzbaren Stellplätzen.
- **Palettenwickler** (neu in 1.3): fünf Bauarten, Bedarf aus dem Warenausgang, Schutzzaun-Prüfung, Folien- und Energiekosten.
- **Auswertung:** Investition und Betriebskosten, Flottenbedarf mit Ladeplätzen, Mehrfahrzeug-Simulation mit Verkehrs-Heatmap, Variantenvergleich.
- **Ausgaben:** Planbericht (PDF), Flucht- und Rettungsplan, Belastungsschilder, DXF, SVG, Stückliste, glTF/GLB, Bilder bis 8K, Videos.

> Die automatischen Prüfungen, Kosten- und Leistungsrechnungen sind Planungs- und Dokumentationshilfen mit Richtwerten. Sie ersetzen nicht den aktuellen Normtext, die statische Bemessung des Regalherstellers, die Gefährdungsbeurteilung, das Brandschutzkonzept und die Prüfung durch eine befähigte Person.

![Hauptfenster von Lagerplaner 3D](docs/img/main.webp)

## Aufbau der Ordner

| Ordner / Datei | Inhalt |
|---|---|
| `app/` | Anwendung (HTML, CSS, JavaScript-Module mit three.js), lokaler Server `server.py` |
| `app/handbuch/` | Handbuch (HTML, Bilder, Schrift) – Grundlage des PDF |
| `desktop/` | Electron-Hülle (Fenster, Menüs, Dateizugriff) |
| `tools/` | `build_handbuch.py` (Handbuch-PDF), `build_deb.sh` (Installationspaket), `third_party_notices.py`, `build_apt_repo.sh` + `apt_setup_template.sh` (signierte Paketquelle) |
| `package.json` | Versionen von Electron und three.js an einer Stelle, damit GitHub bekannte Lücken meldet; liegt dem Paket nicht bei |
| `tests/` | `bausteine.mjs` (three.js unverändert?), `programm.mjs` (Oberflächentest mit dem installierten Programm) |
| `docs/` | Produktseite (GitHub Pages) |
| `.github/workflows/release.yml` | baut und veröffentlicht ein Release, sobald auf `main` eine neue Version steht, danach Seite und Paketquelle |
| `.github/workflows/pages.yml` | Produktseite und signierte Paketquelle auf GitHub Pages |
| `RELEASING.md` | Signierschlüssel einrichten, neue Version veröffentlichen |
| `LIESMICH.md` | Kurzanleitung, liegt dem Paket bei |

## Entwicklung

Im Browser starten, ohne Paket:

```sh
python3 app/server.py
```

Neue Version veröffentlichen: siehe [RELEASING.md](RELEASING.md).

Lokal bauen (Electron 45.8.2 für Linux x64 als ZIP; die Prüfsumme wird kontrolliert):

```sh
python3 app/server.py --no-browser &
python3 tools/build_handbuch.py http://127.0.0.1:8765/ Handbuch_Lagerplaner3D_1.3.2.pdf
python3 tools/third_party_notices.py electron-v45.8.2-linux-x64.zip
tools/build_deb.sh electron-v45.8.2-linux-x64.zip release/
```

---

© 2026 Maximilian Baumbach · Alle Rechte vorbehalten.

Eigentümer und Ersteller von Programm, Skripten, Handbuch und Produktseite ist Maximilian Baumbach. Das veröffentlichte Programm darf zum privaten Gebrauch genutzt werden. Der Quellcode ist zur Ansicht veröffentlicht; eine weitergehende Lizenz wird nicht erteilt. Vervielfältigung, Weitergabe oder Veränderung – auch auszugsweise – nur mit schriftlicher Zustimmung des Eigentümers.

Für enthaltene Bausteine Dritter gelten deren eigene Lizenzen, siehe [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
