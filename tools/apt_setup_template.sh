#!/usr/bin/env bash
# Richtet die Paketquelle für Lagerplaner 3D ein und installiert bzw. aktualisiert das Programm.
#
# Einmalig pro Rechner (Linux Mint / Ubuntu / Debian):
#   wget -qO /tmp/lagerplaner3d-setup.sh @REPO_URL@/setup.sh
#   sudo bash /tmp/lagerplaner3d-setup.sh
#
# Danach kommen neue Versionen über die Aktualisierungsverwaltung bzw. "sudo apt upgrade".
# Projekte und Einstellungen bleiben bei jedem Update erhalten.
# © 2026 Maximilian Baumbach
set -euo pipefail

REPO_URL="@REPO_URL@"
FINGERPRINT="@FINGERPRINT@"
KEYRING="/etc/apt/keyrings/lagerplaner3d.asc"
SOURCES="/etc/apt/sources.list.d/lagerplaner3d.sources"

if [ "$(id -u)" -ne 0 ]; then
  echo "Bitte mit Administratorrechten ausführen: sudo bash $0"
  exit 1
fi
if [ "$(dpkg --print-architecture)" != "amd64" ]; then
  echo "Lagerplaner 3D gibt es nur für 64-Bit-Systeme (amd64)."
  exit 1
fi
if ! command -v gpg >/dev/null 2>&1; then
  apt-get update
  apt-get install -y gnupg
fi

download() { # <url> <ziel>
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --proto '=https' --tlsv1.2 "$1" -o "$2"
  else
    wget -q --https-only --secure-protocol=TLSv1_2 -O "$2" "$1"
  fi
}

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

echo "==> Lade den Signierschlüssel …"
download "$REPO_URL/lagerplaner3d.asc" "$tmp/key.asc"

# Nur den erwarteten Schlüssel akzeptieren
actual="$(gpg --batch --show-keys --with-colons "$tmp/key.asc" 2>/dev/null | awk -F: '/^fpr:/ {print $10; exit}')"
if [ "$actual" != "$FINGERPRINT" ]; then
  echo "!! Der Schlüssel passt nicht zum erwarteten Fingerprint – Abbruch."
  echo "   erwartet: $FINGERPRINT"
  echo "   erhalten: ${actual:-(keiner)}"
  exit 1
fi
echo "    Fingerprint geprüft: $FINGERPRINT"

install -d -m 0755 /etc/apt/keyrings
install -m 0644 "$tmp/key.asc" "$KEYRING"

echo "==> Richte die Paketquelle ein …"
cat > "$SOURCES" <<EOS
Types: deb
URIs: $REPO_URL
Suites: stable
Components: main
Architectures: amd64
Signed-By: $KEYRING
EOS
chmod 0644 "$SOURCES"

echo "==> Aktualisiere die Paketlisten …"
apt-get update

# apt meldet eine nicht erreichbare Quelle nur als Warnung – deshalb ausdrücklich prüfen
policy="$(apt-cache policy lagerplaner3d 2>/dev/null || true)"
if ! grep -qF "$REPO_URL" <<<"$policy"; then
  echo
  echo "!! Die Paketquelle konnte nicht geladen werden ($REPO_URL)."
  echo "   Bitte Internetverbindung prüfen und das Skript erneut starten."
  echo "   Details: sudo apt-get update"
  exit 1
fi

echo "==> Installiere bzw. aktualisiere Lagerplaner 3D …"
apt-get install -y lagerplaner3d
echo "    Installiert: $(dpkg-query -W -f='${Version}' lagerplaner3d)"

echo
echo "Fertig. Neue Versionen kommen ab jetzt über die Aktualisierungsverwaltung."
echo "Ganz automatisch (Linux Mint):  sudo mintupdate-automation upgrade enable"
echo "Paketquelle wieder entfernen:   sudo rm $SOURCES $KEYRING"
