#!/usr/bin/env bash
# Baut das Installationspaket lagerplaner3d_<Version>_amd64.deb
# Aufruf: tools/build_deb.sh <electron-v<Version>-linux-x64.zip> <Zielordner>
# Erwartet das Handbuch als Handbuch_Lagerplaner3D_<Version>.pdf im Projektordner (tools/build_handbuch.py).
# © 2026 Maximilian Baumbach
set -euo pipefail
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EZIP="$1"; OUT="$2"
# Versionen der Bausteine stehen in package.json. Nach einem Electron-Wechsel hier die Prüfsumme aus SHASUMS256.txt des Electron-Releases eintragen.
baustein() { python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['dependencies'][sys.argv[2]])" "$SRC/package.json" "$1"; }
EV="$(baustein electron)"; TV="r$(baustein three | cut -d. -f2)"; ESUM="fac4e412c83c71d4fe78c098aba46486db84e76e7511bce28dfe914ee2c737a3"
VER="$(sed -n "s/.*APP_VERSION = '\([^']*\)'.*/\1/p" "$SRC/app/js/version.js")"
echo "$ESUM  $EZIP" | sha256sum -c --quiet - || { echo "Electron-Archiv: Prüfsumme falsch"; exit 1; }
ST="$(mktemp -d)"; trap 'rm -rf "$ST"' EXIT
P="$ST/lagerplaner3d_${VER}_amd64"; O="$P/opt/lagerplaner3d"
mkdir -p "$O" "$P/DEBIAN" "$P/usr/bin" "$P/usr/share/applications" "$P/usr/share/icons/hicolor/scalable/apps" "$P/usr/share/icons/hicolor/256x256/apps" "$P/usr/share/doc/lagerplaner3d"

# Programm
cp -a "$SRC/app" "$O/app"; find "$O/app" -name '__pycache__' -prune -exec rm -rf {} +
cp -a "$SRC/desktop" "$O/desktop"
cp "$SRC/LIESMICH.md" "$SRC/THIRD-PARTY-NOTICES.md" "$O/"; cp "$SRC"/Handbuch_Lagerplaner3D_"$VER".pdf "$O/"
# Laufzeit (default_app.asar muss erhalten bleiben)
mkdir -p "$O/electron"; python3 -c "import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" "$EZIP" "$O/electron"
chmod 755 "$O/electron/electron" "$O/electron/chrome_crashpad_handler"; chmod 4755 "$O/electron/chrome-sandbox"
echo "$EV" > "$O/electron/.version"
find "$O" -type d -exec chmod 755 {} +; find "$O/app" "$O/desktop" -type f -exec chmod 644 {} +

# Starter
cat > "$P/usr/bin/lagerplaner3d" <<'EOS'
#!/bin/sh
# Lagerplaner 3D starten. Mit --browser: Variante im Webbrowser (lokaler Server).
# © 2026 Maximilian Baumbach
D=/opt/lagerplaner3d
if [ "${1:-}" = "--browser" ]; then shift; exec python3 "$D/app/server.py" "$@"; fi
# Eingabemethode eingestellt, aber nicht gestartet → Standard-Tastatureingabe
if [ -n "${GTK_IM_MODULE:-}" ] && ! pgrep -x ibus-daemon >/dev/null && ! pgrep -x fcitx5 >/dev/null && ! pgrep -x fcitx >/dev/null; then unset GTK_IM_MODULE XMODIFIERS; fi
START=$(date +%s)
"$D/electron/electron" --class=Lagerplaner3D "$D/desktop" "$@"
RC=$?
# Startet die Chromium-Sandbox auf diesem System nicht, ohne Sandbox erneut starten (nur lokale Inhalte)
if [ $RC -ne 0 ] && [ $(( $(date +%s) - START )) -lt 6 ]; then exec "$D/electron/electron" --no-sandbox --class=Lagerplaner3D "$D/desktop" "$@"; fi
exit $RC
EOS
chmod 755 "$P/usr/bin/lagerplaner3d"

cat > "$P/usr/share/applications/lagerplaner3d.desktop" <<EOS
[Desktop Entry]
Type=Application
Name=Lagerplaner 3D
GenericName=3D-Lagerplanung
Comment=Regale, Flurförderzeuge, Kommissionierung und Materialfluss in 3D planen – © 2026 Maximilian Baumbach
Exec=/usr/bin/lagerplaner3d %F
Icon=lagerplaner3d
Terminal=false
Categories=Office;Graphics;Engineering;
Keywords=Lager;Regal;Stapler;Planung;Logistik;3D;
StartupWMClass=Lagerplaner3D
StartupNotify=true
EOS
cp "$SRC/app/icon.svg" "$P/usr/share/icons/hicolor/scalable/apps/lagerplaner3d.svg"
python3 - "$SRC/desktop/icon.png" "$P/usr/share/icons/hicolor/256x256/apps/lagerplaner3d.png" <<'PY'
import sys
from PIL import Image
Image.open(sys.argv[1]).convert('RGBA').resize((256, 256), Image.LANCZOS).save(sys.argv[2])
PY

cat > "$P/usr/share/doc/lagerplaner3d/copyright" <<EOS
Lagerplaner 3D $VER

© 2026 Maximilian Baumbach · Alle Rechte vorbehalten.

Eigentümer und Ersteller von Programm, Skripten, Handbuch und Produktseite ist Maximilian Baumbach. Das veröffentlichte Programm darf zum privaten Gebrauch genutzt werden. Der Quellcode ist zur Ansicht veröffentlicht; eine weitergehende Lizenz wird nicht erteilt. Vervielfältigung, Weitergabe oder Veränderung – auch auszugsweise – nur mit schriftlicher Zustimmung des Eigentümers.

Für enthaltene Bausteine Dritter gelten deren eigene Lizenzen, siehe /opt/lagerplaner3d/THIRD-PARTY-NOTICES.md
(Electron $EV, Chromium: /opt/lagerplaner3d/electron/LICENSES.chromium.html; three.js $TV; Schrift Inter).
EOS

SIZE=$(du -sk "$P/opt" "$P/usr" | awk '{s+=$1} END {print s}')
cat > "$P/DEBIAN/control" <<EOS
Package: lagerplaner3d
Version: $VER
Section: graphics
Priority: optional
Architecture: amd64
Maintainer: Maximilian Baumbach <Pr3mutoS88@users.noreply.github.com>
Homepage: https://pr3mutos88.github.io/lagerplaner3d/
Installed-Size: $SIZE
Depends: libgtk-3-0 | libgtk-3-0t64, libnss3, libgbm1, libasound2 | libasound2t64, libxss1, libxtst6, libnotify4, libsecret-1-0, xdg-utils, python3
Description: Lagerplaner 3D – 3D-Lagerplanung
 Lokale Software für die Planung, Prüfung und Visualisierung von Lagern:
 Regalsysteme, Flurförderzeuge, Gebäude und Sicherheit, Auto-Layout,
 Materialfluss, Kommissionierung, Mehrfahrzeug-Simulation, Kosten,
 Variantenvergleich, Pläne, Berichte, Bilder und Videos.
 © 2026 Maximilian Baumbach
EOS
cat > "$P/DEBIAN/postinst" <<'EOS'
#!/bin/sh
set -e
chmod 4755 /opt/lagerplaner3d/electron/chrome-sandbox 2>/dev/null || true
command -v update-desktop-database >/dev/null && update-desktop-database -q /usr/share/applications || true
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true
# Umstieg von der Ordner-Installation (bis 0.9): alte Starter im Benutzerordner überdecken das Paket → entfernen,
# Schreibtisch-Verknüpfung auf das Paket umstellen. Datenordner und Einstellungen bleiben unverändert.
for h in /home/* /root; do
  b="$h/.local/bin/lagerplaner3d"
  if [ -f "$b" ] && grep -q "runtime/electron" "$b" 2>/dev/null; then
    rm -f "$b" "$h/.local/share/applications/lagerplaner3d.desktop" "$h/.local/share/icons/lagerplaner3d.svg" "$h/.local/share/icons/lagerplaner3d.png"
    for d in "$h/Schreibtisch" "$h/Desktop" "$h/Arbeitsfläche"; do
      f="$d/lagerplaner3d.desktop"
      if [ -f "$f" ] && grep -q ".local/bin/lagerplaner3d" "$f" 2>/dev/null; then
        cp /usr/share/applications/lagerplaner3d.desktop "$f"; chmod 755 "$f"; chown --reference="$d" "$f" 2>/dev/null || true
      fi
    done
    echo "Lagerplaner 3D: alte Starter in $h entfernt (Umstieg auf das installierte Paket)."
  fi
done
exit 0
EOS
cat > "$P/DEBIAN/postrm" <<'EOS'
#!/bin/sh
set -e
command -v update-desktop-database >/dev/null && update-desktop-database -q /usr/share/applications || true
exit 0
EOS
chmod 755 "$P/DEBIAN/postinst" "$P/DEBIAN/postrm"
mkdir -p "$OUT"
dpkg-deb --root-owner-group -Zxz -z9 --build "$P" "$OUT/lagerplaner3d_${VER}_amd64.deb" >/dev/null
ls -la "$OUT/lagerplaner3d_${VER}_amd64.deb"
