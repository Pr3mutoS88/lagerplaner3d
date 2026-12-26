#!/usr/bin/env bash
# Erzeugt aus fertigen .deb-Paketen eine signierte apt-Paketquelle für Lagerplaner 3D.
#
#   tools/build_apt_repo.sh <deb-ordner> <ziel-ordner> <basis-url> <gpg-fingerprint>
#
# Ergebnis im Zielordner (wird zusammen mit docs/ auf GitHub Pages veröffentlicht):
#   pool/main/*.deb
#   dists/stable/main/binary-amd64/Packages(.gz)
#   dists/stable/Release, InRelease (signiert), Release.gpg
#   lagerplaner3d.asc   öffentlicher Schlüssel
#   setup.sh            Einrichtung pro Rechner (URL und Fingerprint eingesetzt)
#
# Benötigt: dpkg-scanpackages (dpkg-dev), gzip, gpg mit dem geheimen Schlüssel.
# © 2026 Maximilian Baumbach
set -euo pipefail

if [ "$#" -ne 4 ]; then
  echo "Aufruf: $0 <deb-ordner> <ziel-ordner> <basis-url> <gpg-fingerprint>" >&2
  exit 2
fi
DEB_DIR="$1"; OUT="$2"; BASE_URL="${3%/}"; FPR="$4"
SUITE="stable"; COMPONENT="main"; ARCH="amd64"
HERE="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"

case "$BASE_URL" in https://*) ;; *) echo "Basis-URL muss mit https:// beginnen: $BASE_URL" >&2; exit 2 ;; esac
[[ "$FPR" =~ ^[0-9A-F]{40}$ ]] || { echo "Fingerprint muss aus 40 Hex-Zeichen (Großbuchstaben) bestehen: $FPR" >&2; exit 2; }

shopt -s nullglob
debs=("$DEB_DIR"/*.deb)
[ "${#debs[@]}" -gt 0 ] || { echo "Keine .deb-Dateien in $DEB_DIR" >&2; exit 1; }
for d in "${debs[@]}"; do
  [ "$(dpkg-deb -f "$d" Package)" = "lagerplaner3d" ] || { echo "Fremdes Paket: $d" >&2; exit 1; }
done

mkdir -p "$OUT/pool/$COMPONENT" "$OUT/dists/$SUITE/$COMPONENT/binary-$ARCH"
for d in "${debs[@]}"; do
  v="$(dpkg-deb -f "$d" Version)"
  cp -- "$d" "$OUT/pool/$COMPONENT/lagerplaner3d_${v}_amd64.deb"
done

# Paketliste (Pfade relativ zur Wurzel der Paketquelle)
( cd "$OUT" && dpkg-scanpackages --multiversion "pool" /dev/null > "dists/$SUITE/$COMPONENT/binary-$ARCH/Packages" )
gzip -9nkf "$OUT/dists/$SUITE/$COMPONENT/binary-$ARCH/Packages"

# Release-Datei mit Prüfsummen, signiert
(
  cd "$OUT/dists/$SUITE"
  files=("$COMPONENT/binary-$ARCH/Packages" "$COMPONENT/binary-$ARCH/Packages.gz")
  {
    echo "Origin: Lagerplaner 3D"
    echo "Label: Lagerplaner 3D"
    echo "Suite: $SUITE"
    echo "Codename: $SUITE"
    echo "Date: $(LC_ALL=C date -Ru)"
    echo "Architectures: $ARCH"
    echo "Components: $COMPONENT"
    echo "Description: Paketquelle für Lagerplaner 3D – © 2026 Maximilian Baumbach"
    echo "MD5Sum:"
    for f in "${files[@]}"; do printf ' %s %s %s\n' "$(md5sum "$f" | cut -d' ' -f1)" "$(stat -c%s "$f")" "$f"; done
    echo "SHA256:"
    for f in "${files[@]}"; do printf ' %s %s %s\n' "$(sha256sum "$f" | cut -d' ' -f1)" "$(stat -c%s "$f")" "$f"; done
  } > Release
  gpg --batch --yes --local-user "$FPR" --digest-algo SHA512 --clearsign -o InRelease Release
  gpg --batch --yes --local-user "$FPR" --digest-algo SHA512 -abs -o Release.gpg Release
)

# Öffentlicher Schlüssel
gpg --batch --armor --export "$FPR" > "$OUT/lagerplaner3d.asc"
exported="$(gpg --batch --show-keys --with-colons "$OUT/lagerplaner3d.asc" | awk -F: '/^fpr:/ {print $10; exit}')"
[ "$exported" = "$FPR" ] || { echo "Exportierter Schlüssel passt nicht zum Fingerprint ($exported ≠ $FPR)" >&2; exit 1; }

# Einrichtungsskript mit eingesetzter URL und Fingerprint
sed -e "s#@REPO_URL@#${BASE_URL}#g" -e "s#@FINGERPRINT@#${FPR}#g" "$HERE/apt_setup_template.sh" > "$OUT/setup.sh"
chmod 0644 "$OUT/setup.sh"
! grep -q '@[A-Z_]*@' "$OUT/setup.sh" || { echo "setup.sh enthält noch Platzhalter" >&2; exit 1; }

echo "Paketquelle erstellt: $OUT (Versionen: $(ls "$OUT/pool/$COMPONENT" | tr '\n' ' '), Schlüssel $FPR)"
