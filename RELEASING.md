# Veröffentlichen

Wie eine neue Version von Lagerplaner 3D zu GitHub-Release, Produktseite und Paketquelle kommt.

## Einmalig: Signierschlüssel für die Paketquelle

Eingerichtet am 26.12.2026 – Schlüssel „Lagerplaner 3D Releases“, Fingerprint `47C2 7FD9 68ED 7007 F37B  6EFB 1F13 5406 357C 7CA5` (ed25519, ohne Ablaufdatum). Der Fingerprint steht auch fest in `setup.sh` jedes Rechners.

Der Schlüssel unterschreibt die Paketquelle unter `https://pr3mutos88.github.io/lagerplaner3d/`. Eingerichtete Rechner akzeptieren nur Paketlisten mit dieser Unterschrift. Lagerplaner 3D hat einen **eigenen** Schlüssel – nicht den von anderen Projekten verwenden.

Auf dem eigenen Rechner im Terminal:

```bash
# 1. Schlüssel erzeugen (ohne Passphrase, damit GitHub Actions damit signieren kann)
gpg --batch --passphrase '' --quick-gen-key "Lagerplaner 3D Releases" ed25519 sign never

# 2. Fingerprint anzeigen und nur DIESEN Schlüssel exportieren
FPR=$(gpg --batch --list-secret-keys --with-colons "Lagerplaner 3D Releases" | awk -F: '/^fpr:/ {print $10; exit}')
echo "$FPR"
gpg --batch --armor --export-secret-keys "$FPR" > ~/lagerplaner3d-signierschluessel-PRIVAT.asc

# 3. Als Secret im Repository hinterlegen
gh secret set APT_SIGNING_KEY --repo Pr3mutoS88/lagerplaner3d < ~/lagerplaner3d-signierschluessel-PRIVAT.asc
```

Ohne `gh`: github.com/Pr3mutoS88/lagerplaner3d → **Settings → Secrets and variables → Actions → New repository secret**, Name `APT_SIGNING_KEY`, als Wert den gesamten Inhalt der Datei (ab `-----BEGIN PGP PRIVATE KEY BLOCK-----` bis zum Ende).

Danach die Datei `~/lagerplaner3d-signierschluessel-PRIVAT.asc` an einem sicheren Ort aufbewahren (Passwortmanager oder verschlüsselter USB-Stick) und vom Rechner löschen. Sie gehört **nie** ins Repository. Geht sie verloren, kann mit einem neuen Schlüssel weitergemacht werden – dann muss aber jeder Rechner `setup.sh` einmal neu ausführen, weil `setup.sh` den Fingerprint fest prüft.

Anschließend unter **Actions → Produktseite und Paketquelle → Run workflow** einmal starten.

## Neue Version

1. Version gleich setzen in `app/js/version.js` (mit Datum), `desktop/package.json`, `app/server.py`, `LIESMICH.md`, `README.md` und `docs/index.html`.
2. Handbuch fortschreiben (`app/handbuch/index.html`, Kapitel „Versionsverlauf“) und `CHANGELOG.md` ergänzen.
3. Als Pull Request anlegen; dort wird das Paket gebaut und gestartet, aber nicht veröffentlicht. Dann nach `main` zusammenführen.
4. Fertig. Es ist kein Tag und kein Release von Hand nötig.

Der Workflow **Release** erkennt die neue Version auf `main`, baut Handbuch-PDF, Installationspaket, `THIRD-PARTY-NOTICES.md` und Prüfsummen, legt Tag und Release an und veröffentlicht danach Produktseite und Paketquelle neu. Eingerichtete Rechner zeigen die neue Version anschließend in der Aktualisierungsverwaltung (Linux Mint prüft standardmäßig regelmäßig; sofort: `sudo apt update`).

Vorher prüfen: Neuinstallation, Update mit erhaltenen Projekten, Programmstart.

---

© 2026 Maximilian Baumbach · Alle Rechte vorbehalten.

Eigentümer und Ersteller von Programm, Skripten, Handbuch und Produktseite ist Maximilian Baumbach. Das veröffentlichte Programm darf zum privaten Gebrauch genutzt werden. Der Quellcode ist zur Ansicht veröffentlicht; eine weitergehende Lizenz wird nicht erteilt. Vervielfältigung, Weitergabe oder Veränderung – auch auszugsweise – nur mit schriftlicher Zustimmung des Eigentümers.

Für enthaltene Bausteine Dritter gelten deren eigene Lizenzen, siehe THIRD-PARTY-NOTICES.md.
