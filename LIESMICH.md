# Lagerplaner 3D – Version 1.3.2

© 2026 Maximilian Baumbach

**Ausführliches Handbuch:** im Programm über **Hilfe → Handbuch** (F1), den Link „Handbuch“ in der Fußzeile oder als PDF unter
`/opt/lagerplaner3d/Handbuch_Lagerplaner3D_1.3.2.pdf` (**Hilfe → Handbuch als PDF öffnen**).

Lokale Software für die 3D-Lagerplanung und Visualisierung. Eigenständiges Desktop-Programm, läuft komplett offline (Linux Mint / Ubuntu, 64 Bit).

## Installation

`lagerplaner3d_1.3.2_amd64.deb` doppelt anklicken → **Paket installieren** → mit dem eigenen Passwort bestätigen.
Oder im Terminal: `sudo apt install ./lagerplaner3d_1.3.2_amd64.deb`

Danach: Startmenü **Büro → Lagerplaner 3D** oder `lagerplaner3d` im Terminal. Programm in `/opt/lagerplaner3d`, keine Internetverbindung nötig.

- **Umstieg von 0.x (install.sh im Projektordner):** Paket installieren und einmal starten – die alten Starter werden automatisch ersetzt,
  der Datenordner (`Daten/` im Projektordner) bleibt erhalten. `app/`, `desktop/`, `runtime/` im Projektordner können danach gelöscht werden; `Daten/` behalten.
- **Aktualisieren:** Programm schließen, neues Paket genauso installieren.
- **Datenordner:** Standard `~/Lagerplaner3D` (bzw. der bisherige); ändern über **Datei → Datenordner wählen …**
- **Deinstallieren:** `sudo apt remove lagerplaner3d` – Projekte und Exporte bleiben erhalten.
- **Probleme:** Diagnoseprotokoll `lagerplaner3d-diagnose.log` im Datenordner; Notlösung `lagerplaner3d --browser`.

## Funktionen

**Projekte**
- Startseite mit allen eigenen Projekten (Vorschaubild, Kunde, Datum, Stellplätze); Öffnen, Löschen (in den Papierkorb-Ordner), Importieren
- Neues Projekt mit Einrichtungs-Assistent: Hallenmaße, Regalarten, Flurförderzeuge, Lage von Warenein- und -ausgang, Ladebrücken/Rampen/Rolltore
- Der Assistent legt Halle, Tore (mit LKW) und Flächen für WE/WA an; der Rest wird Schritt für Schritt eingerichtet
- Automatisches Speichern im Projektordner kurz nach jeder Änderung
- Leitfaden mit 8 Schritten und Fortschrittsanzeige; Produktkatalog mit Varianten, gefiltert nach den Antworten im Assistenten

**Kommissionierung** (ab 0.6.0, optional – Menü „Kommissionierung“ oder Schritt 6 im Assistenten)
- Prinzip: Person-zur-Ware, Ware-zur-Person, automatisch/Roboter; Kommissioniereinheit Palette, Lage, Karton, Stück
- Organisationsformen: auftragsweise, Batch/Multi-Order, Cluster-Picking, zweistufig mit Sortierung (Put-to-Wall), Zonen Pick & Pass, Zonen parallel, Wellenkommissionierung, Pick & Pack
- Wegstrategien: Schleife (S-Shape), Stichgang (Return), Mittelpunkt (Midpoint), größte Lücke (Largest Gap), **Optimiert** (Touroptimierung: Nächster Nachbar + 2-opt, ab 0.9.0), Bestwert je Auftrag
- **Mehrblock-Layouts (ab 0.9.0):** Quergänge werden erkannt und von der Touroptimierung genutzt
- **Kommissionierung auf Bühnen (ab 0.9.0):** Fachbodenregale auf Bühnen als Plätze je Ebene, Weg über die Treppe mit Wegäquivalent je Meter Höhe und Zeitzuschlag je Besuch; Langsamdreher automatisch nach oben
- Lagerplatzvergabe: ABC nach Wegnähe, gangweise (Querverteilung), am Ganganfang (Längsverteilung), chaotisch
- Technik: Pick-by-Paper, Scan (MDE), Voice, Light, Vision, Put-to-Light; Fortbewegung zu Fuß, Horizontal-/Vertikal-Kommissionierer, Routenzug
- Berechnung auf dem eigenen Regallayout: Gänge und Lagerplätze werden aus den Regalen erkannt, 160 Stichprobenaufträge nach ABC-Verteilung
  → Weg je Auftrag für jede Wegstrategie, Zeit je Auftrag, Positionen/h je Mitarbeiter, benötigte Mitarbeiter je Schicht für alle Organisationsformen,
  Arbeitsplätze bzw. Roboterzellen für Ware-zur-Person; Mengengerüst und Zeitwerte anpassbar
- 3D: ABC-Zonen vor den Regalfronten (grün/gelb/rot), Beispieltour mit Pfeilen und Pickpunkten, Kommissionierer mit Wagen läuft die Tour ab
- **Eigene Daten (ab 0.6.1):** Auftragspositionen (Auftragsnummer, Artikelnummer, Menge, Datum) und/oder Artikelstamm mit Zugriffen als CSV importieren
  (Excel „CSV (Trennzeichen-getrennt)“, Semikolon/Komma/Tab, UTF-8 oder Windows-1252, Spaltennamen werden erkannt; Vorlage im Dialog).
  Daraus: ABC-Analyse mit Lorenzkurve, XYZ-Analyse (Schwankung der Tagesmengen), Positionen je Auftrag, Aufträge je Tag.
  Die Artikel werden nach Zugriffen auf die Fächer verteilt (Fachböden je Regalfeld zählen mit), die Wegberechnung läuft mit echten Aufträgen.
  Hinweis, wenn Fächer fehlen, mit Anzahl zusätzlich nötiger Regale.
- Prüfhinweise (z. B. fehlender Ware-zur-Person-Arbeitsplatz, Fördertechnik für Pick & Pass, Griffzone für A-Artikel) und eigener Abschnitt im Planbericht

**Materialfluss**
- Flüsse als Pfeile einzeichnen, fängt an Toren, Flächen und Regalstirnseiten
- Menge je Tag, Einheit, Farbe und Fahrzeug je Fluss; Pfeilbreite nach Menge
- Auswertung: Weglänge, Fahrstrecke je Tag, Fahrzeit-Richtwert; Summe in den Kennzahlen und im Planbericht
- Animation „Materialfluss abspielen“: zugeordnete Fahrzeuge fahren ihre Flüsse beladen hin, setzen ab (auch in Regalebenen) und fahren leer zurück; Flüsse ohne Fahrzeug als bewegte Paletten (auch als Video)

**Lagersysteme (Stand 2026)**
- Palettenregal, Einfahr-/Durchfahrregal (LIFO/FIFO), Einschubregal (Push-back), Paletten-Durchlaufregal, Kanallager mit Palettenshuttle (LIFO/FIFO), Verschieberegal
- Fachboden-/Weitspannregal, Behälter-Durchlaufregal, Kragarmregal, Wabenregal (Langgut-Kassetten, manuell oder mit Bediengerät), Bodenblocklager (Gitterbox, Palette, Big Bag, KLT)
- Rollregal / Archiv-Verschiebeanlage (Handrad oder elektrisch), Hängewarenlager (ein- oder mehrgeschossig)
- Automatisch: Hochregallager mit Regalbediengeräten (bis 50 m, ein-/doppeltief, I-Punkt), Automatisches Kleinteilelager (Shuttle oder Miniload), Würfellager (Grid mit Robotern), ACR-Behälterlager mit Case-Handling-Robotern, Vertikallift/Paternoster, Horizontal-Karussell (Drehregal)
- Fördertechnik: Rollenbahn, Kettenförderer, Behälter- und Gurtförderer
- Arbeitsstationen: Packtisch, Ware-zur-Person-Arbeitsplatz, Palettierroboter, **Palettenwickler** (ab 1.3.0: Drehteller, mit Auffahrrampe, Dreharm, Ringwickler vollautomatisch, mobiler Wickelroboter – mit Leistung/Bedarf aus dem Warenausgang, Sicherheitsprüfung, Folien- und Energiekosten), Taschensorter (Pocket Sorter), Ladeplatz für Flurförderzeuge, Kontroll-/Wiegeplatz

**Begehbare Bühnen**
- Lagerbühne (freitragend, Stahlstützen) und Regalbühne (regalgestützt, Fachbodenregal trägt die Laufebenen)
- 1 bis 4 Ebenen, Geschosshöhe, Stützraster, Flächenlast (kg/m²) und Belag (Gitterrost, Spanplatte, Tränenblech) einstellbar
- Podesttreppe oder gerade Treppe an jeder Ecke, optional zweite Fluchttreppe gegenüber
- Geländer 1,1 m mit Knie- und Fußleiste ringsum, offen nur an Treppen und Übergabetoren (Wippschranke oder Schwenktor, Anzahl wählbar)
- Regale auf allen Ebenen, nur oben oder nur unten; Belastungsschild je Ebene
- Prüfung: Fluchtweglänge auf der Bühne bis zur Treppe, zweite Treppe bei großen Bühnen, Hinweis auf Statik und Abnahme

**Gebäude & Sicherheit**
- Hallen-Stützenraster per Knopfdruck in Einzelstützen umwandeln, Stützen danach einzeln verschieben, löschen oder ergänzen (Beton, Stahl HEB, rund; mit Stützenschutz)
- Innenwände: Mauerwerk, Brandwand F90, Sandwichpaneel, Gitter-Trennwand, Glaswand
- Türen und Tore: Notausgang (mit Panikstange und Rettungszeichen), Tür ein-/zweiflügelig, Brandschutztür T30, Schnelllauftor, Rolltor, Feuerschutz-Schiebetor T90 – rasten an der Hallenwand **und an Innenwänden** ein (ab 1.2.0: Innenwand erhält automatisch eine Öffnung, Türen wandern mit der Wand)
- Wege als Linienzug zeichnen: Fluchtweg, Fußgängerweg, Fahrweg für Flurförderzeuge, Gemeinsamer Verkehrsweg – mit Bodenmarkierung, Richtungspfeilen, Zebrastreifen und Fluchtwegschildern
- Anfahrschutz: Rammschutzbügel, Poller, Leitplanke, Fußgänger-Schutzgeländer, Regal-Endschutz, Eckschutz
- Sicherheitseinrichtungen: Feuerlöscher, Wandhydrant, Erste Hilfe, Augendusche, Defibrillator (AED), Sammelplatz, Brandmelder
- Der Assistent schlägt Notausgänge an allen Hallenwänden vor (abschaltbar)

**Flurförderzeuge**
- Frontstapler (bis Schwerlast 8 t), Schubmaststapler, Schmalgangstapler (Man-up/Man-down), Hochhubwagen, Elektro-Hubwagen, Horizontal- und Vertikal-Kommissionierer, Mehrwege-/Seitenstapler, Teleskopstapler, Routenzug (1–6 Anhänger), Unterfahr-AMR
- Maße nach Hersteller-Datenblatt (ab 0.5.0): Länge bis Gabelrücken, Breite, Höhe Fahrerschutzdach, Sitzhöhe, Radstand, Vorbau, Reifengrößen, Mastbauhöhe, Radarm-Innenabstand und -höhe, Gabelmaße – u. a. Linde X20/X35, Ri14–Ri18, L16, N20, V10; STILL RX 20, FM-X 14/20/22; Jungheinrich EFG 216, EKX 515/516a, EJE 120, EZS 350
- Bauformen: Drei- und Vierrad-Frontstapler (Dreirad mit Zwillings-Lenkrad und gerundetem Gegengewicht), Schwerlast mit Zwillingsbereifung, Linde-Bauart mit Neigezylindern am Fahrerschutzdach, Linde XiRoadster ohne A-Säule, Hochhubwagen mit Radarmen unter den Gabeln, Niederhubwagen mit Standplattform; Hubgerüst automatisch als Duplex (Standard) oder Triplex/Quad mit Vollfreihub
- Fahrer mit Warnweste (sitzend, stehend in der Kabine, als Mitgänger an der Deichsel) – je Fahrzeug abschaltbar, bei autonomen Fahrzeugen automatisch aus
- Herstellermodelle zweifarbig mit dunklem Unterbau; Formen herstellerneutral (keine Logos)
- Detaillierte 3D-Modelle (ab 0.4.3): gerundete Karosserie mit Radläufen, Reifen mit Felgen und Radmuttern, Hubgerüst aus C-Profilen mit Hubzylindern und mitlaufenden Hubketten, Gabelträger mit Lastschutzgitter und Gabelzinken mit Hohlkehle und Spitze, Fahrerschutzdach, Sitz mit Armlehne, Lenkrad, Display, Arbeitsscheinwerfer, Rundumleuchte, Rückleuchten und Warnmarkierung; Schmalgangstapler und Vertikal-Kommissionierer mit Kabine, Führungsrollen und Schwenkschubgabel; Routenzug mit E-Rahmen-Anhängern, Trolleys und KLT
- LKW an Ladebrücken (LKW-Typ je Tor wählbar: Sattelzug Plane, Koffer, Kühlkoffer mit Kühlaggregat, Wechselbrücke 7,45 m auf Motorwagen): Sattelzug mit Frontlenker-Zugmaschine (Kühlergrill, Scheinwerfer, Spiegel, Trittstufen, Tank, Zwillingsbereifung) und 13,6-m-Curtainsider (Planen mit Spanngurten, Konturmarkierung, Dreiachs-Aggregat, Seiten- und Heckunterfahrschutz, Stützwinden, geöffnete Hecktüren)
- Antrieb wählbar (Li-Ion, Blei-Säure, Treibgas, Diesel, Brennstoffzelle); jedes Fahrzeug optional autonom (FTF/AMR, mit Sensorik dargestellt)
- Herstellermodelle (Stand Oktober 2026), je Modell mit Tragfähigkeit, Hubhöhe, Arbeitsgangbreite und Antrieb:
  - Linde (KION): Xi-Baureihe X20/X35, XiRoadster, H25/H50/H160, Ri14/Ri16/Ri18, R20F, K, N20, V10, T20, L16, P250, R-MATIC, K-MATIC, L-MATIC, AMR
  - STILL (KION): RX 20, RX 60, RX 70, RCD, FM-X 14/20/22, FXR 14C–18C, FM-4W, MX-X, OPX, OPX-L, EK-X, EXH, EXH-S, EXV, EXD, LTX 50, iGo-Automatik (FM-X, MX-X, EXV, LTX)
  - Toyota/BT: Traigo 24/48/80, Tonero, BT Reflex R/E/O, BT Vector VRE 150/VCE 135/VCE 150A, BT Optio OSE/OME, BT Levio, BT Staxio, Schlepper, Autopilot
  - Jungheinrich: EFG 216/320/535, TFG 425, DFG 550, ETV 214/216, ETV Q20, EKX 515, EKX 516a, EKS 210, EKS 215a, ECE 225, ERE 225, EJE 120, EJC 216, ERC 215a, EZS 350, arculee
  - Herstellerfilter im Katalog; bevorzugte Hersteller lassen sich im Assistenten wählen
  - Kennzeichnung je Modell: „Datenblatt“ (aus veröffentlichtem Datenblatt) oder „Richtwert“ (typischer Wert der Baureihe)

**Kopieren und Einfügen** (ab 1.2.0)
- Strg+C / Strg+X / Strg+V: Objekte kopieren, ausschneiden und an derselben Stelle einfügen (auch zwischen Projekten); Strg+D dupliziert versetzt

**Mehrfachauswahl**
- Strg- oder Shift-Klick, Rahmen ziehen mit Strg/Shift, Strg+A
- Gemeinsam verschieben (mit Einrasten), drehen, duplizieren, löschen, Pfeiltasten
- Ausrichten (links/rechts/oben/unten/Mitte), Abstände auf Gangbreite setzen oder gleichmäßig verteilen, Werte für alle gleichartigen Objekte gleichzeitig ändern

**Planung**
- Halle als Rechteck oder frei gezeichnetes Polygon, mit Stützenraster und Hallenboden auf Rampenhöhe
- Tore: Ladebrücke mit Torabdichtung, Rolltor ebenerdig, Außenrampe – rasten an der Hallenwand ein
- Funktionsflächen: Wareneingang, Warenausgang, Bereitstellung, Kommissionierung, Verpackung, Verkehrsweg, Leergut, Sperrfläche, Büro
- DXF-Grundriss als Unterlage importieren (Linien, Polylinien, Bögen, Kreise, Blöcke); beim Zeichnen wird an Grundrisspunkten gefangen
- Alle Lagersysteme und Fahrzeuge sind parametrisch; der Produktkatalog enthält über 160 vorkonfigurierte Varianten, davon 80 Herstellermodelle
- Objekte direkt mit der Maus ziehen; sie rasten an Nachbarregalen, an der Hallenwand und auf die Arbeitsgangbreite der Fahrzeuge ein (Alt = frei, sonst 5-cm-Raster); Live-Abstände beim Ziehen
- Neue Objekte aus dem Katalog in die Ansicht ziehen oder anklicken und absetzen (Shift+Klick setzt mehrere)
- Kamera wie im CAD: mittlere Maus schieben, Shift+Mitte oder rechte Maus drehen, Rad zoomt zum Mauszeiger; Linksziehen auf freier Fläche schiebt
- Pfeiltasten verschieben das gewählte Objekt um 10 cm (Shift 1 m, Alt 1 cm); ohne Auswahl sowie beim Zeichnen/Platzieren/Ziehen verschieben sie die Ansicht (Strg+Pfeil immer), +/− zoomt, am Bildrand wandert die Ansicht mit, R dreht 90°, Strg+D dupliziert, Strg+Z macht rückgängig, Pos1 zeigt alles
- Eigenschaften wirken sofort beim Tippen; Regallänge vorgeben → Felder werden berechnet

**Prüfung nach Regelwerk** (Werte unter „Regelwerk“ anpassbar)
- Gangbreite gegen Arbeitsgangbreite (Ast) jedes Fahrzeugs
- Schmalgang-Erkennung (Sicherheitsabstand 0,5 m, DGUV Regel 108-007 / DGUV Information 208-030)
- Mindestbreite für manuelle Gänge (ASR A1.8)
- Freimaße in Palettenregalen (DIN EN 15620), Anfahrschutz und Belastungsschilder (DIN EN 15635)
- Fluchtwege (ASR A2.3): Luftlinie von jedem Punkt der Halle zum nächsten Notausgang (Standard 35 m), Anzahl und Breite der Notausgänge, Breite gezeichneter Fluchtwege, Fluchtweg endet an einem Ausgang
- Verkehrswege (ASR A1.8): Fußwege mindestens 0,875 m, Fahrwege Fahrzeugbreite + 1,0 m, gemeinsame Verkehrswege Fahrzeugbreite + 1,75 m, Wege dürfen nicht durch Regale, Wände oder Stützen führen
- Feuerlöscher vorhanden (ASR A2.2)
- Hubhöhe gegen oberste Lagerebene, Abstand zur Hallendecke, Kollisionen mit Stützen und anderen Objekten

**Lagerstrategien** (ab 1.1.0, Schaltfläche „Strategie“)
- FIFO, FEFO, LIFO oder beliebig – für das Projekt und je Regal; Zugriffsart jedes Regals (direkt, FIFO-Kanal, LIFO-Kanal)
- Prüfung: Regalart passend zur Strategie, freie Beschickungs- und Entnahmeseite bei FIFO-Regalen, Materialflüsse über die richtige Seite
- Belegungsverlust in Kanallagern → nutzbare Stellplätze in Kennzahlen, Variantenvergleich und Bericht
- Flotte und Simulation fahren FIFO-Regale hinten an und vorn ab; „Flüsse in der Zeichnung anpassen“
- CSV-Import erkennt Charge und MHD und empfiehlt FEFO

**Auto-Layout** (ab 0.9.0, Schaltfläche „Auto-Layout“)
- Regalreihen (Paletten- oder Fachbodenregal), Arbeitsgänge, Hauptgänge, Quergänge und Vorzone aus Stellplatzbedarf, Fahrzeug und Halle
- Ebenen nach Hubhöhe und Hallenhöhe mit Freimaßen nach DIN EN 15620, Feldbreite nach Ladungsträger; Ausrichtung automatisch, längs oder quer
- Feldgenau um Stützen, Wände, Türen (1,5 m Vorfläche), Wege und Flächen herum; Reihenversatz optimiert
- Vorschau mit Kennzahlen, Vergleich mit anderen Fahrzeugen, „Alle als Varianten anlegen“

**Auswertung** (Schaltfläche „Auswertung“, vier Reiter)
- **Kosten:** Investition nach Richtpreisen 2026 (netto) je Bereich (Regale, Fahrzeuge, Automatik, Gebäude & Sicherheit) mit Positionsliste;
  Betriebskosten je Jahr (Abschreibung, Zinsen oder Leasing, Wartung, Regalprüfung, Fahrpersonal, Kommissionierer, Energie, optional Halle);
  Kennzahlen je Stellplatz, je Palettenbewegung und je Pick. Alle Kostensätze und Richtpreise sind änderbar und werden im Projekt gespeichert –
  für Angebote durch Lieferantenpreise ersetzen
- **Flotte & Laden:** Fahrzeugbedarf aus den Materialflüssen (Fahrten, Weglänge, Spielzeit mit Heben/Senken bis zur mittleren Regalhöhe,
  Schichtmodell, Verfügbarkeit), Auslastung und Energie je Fahrzeug, Ladekonzept (Li-Ion, Blei mit Batteriewechsel, H₂, Gas, Diesel) und Zahl der
  Ladeplätze. „Fehlende Fahrzeuge einfügen“ und „Ladeplätze anlegen“ übernehmen das Ergebnis direkt ins Layout
- **Simulation (ab 0.9.0):** alle Materialflüsse gleichzeitig mit allen Fahrzeugen (Spitzenfaktor, Mindestabstand, simulierte Zeit): Wegsuche um Regale,
  Folgen mit Abstand, Vorrang bei Gegenverkehr im engen Gang, Auflösen gegenseitiger Blockaden; Auslastung, Wartezeit, offene Aufträge, Durchlaufzeit,
  Stau-Schwerpunkte, Heatmap „Verkehr“ und „Stau“, Wiedergabe in 3D
- **Varianten:** beliebig viele Layoutvarianten im selben Projekt speichern, öffnen, aktualisieren, umbenennen und löschen; Vergleichstabelle mit
  Vorschaubild und Kennzahlen (Stellplätze, Fläche, Fahrzeuge, Transportweg, Kommissionierer, Investition, Betriebskosten, Prüfergebnis), beste Werte grün
- Kosten, Flotte und Variantenvergleich erscheinen auch im Planbericht

**Ausgaben**
- **Flucht- und Rettungsplan** nach ASR A2.3 (A3/A4 quer, PDF): Grundriss, Fluchtwege grün mit Richtungspfeilen, Notausgänge, Feuerlöscher,
  Brandmelder, Erste Hilfe, AED, Sammelstelle mit Sicherheitszeichen (vereinfachte Darstellung), „Sie sind hier“ je gewähltem Standort, Verhalten im
  Brandfall / bei Unfällen, Zeichenerklärung, Maßstab, Nordpfeil, Plan-Nr. und Stand – vor dem Aushang fachkundig prüfen lassen
- **Belastungsschilder** nach DIN EN 15635 je Regal (A5 quer, PDF): Fach- und Feldlast, Ebenen, Ladeeinheit, Ansicht mit Ebenenhöhen
- **Regalliste** (CSV + JSON) mit Lage, Maßen, Ebenen, Lasten und Prüfintervall – zur Übernahme ins separate Regalprüfprogramm
- **Bodenbelastung:** Last je Regalfuß und Flächenlast für Palettenregale, Fachboden-, Kragarm-, Durchlauf-, Einfahrregale, Blocklager und Bühnen;
  Vergleich mit der zulässigen Punkt- und Flächenlast des Hallenbodens (Halle → „Hallenboden“), Pressung unter der Fußplatte, Tabelle im Planbericht
- **DXF-Export** der Draufsicht (AutoCAD R12, Meter, Layer je Objektart: Halle, Stützen, Wände, Regale mit Feldteilung, Fahrzeuge, Tore, Türen, Flächen, Wege, Fluchtwege, Materialfluss, Text)
- **3D-Modell als glTF/GLB** (für Blender, 3D-Viewer, Architekten, VR/AR); große Projekte mit vielen LKW ergeben Dateien von einigen 10 MB
- Bildexport bis 8K bzw. A3 300 dpi (PNG, optional transparent)
- Animation: Fahraufträge (Fahren, Einlagern, Zurückfahren), Verschieberegal öffnen, Kamera-Rundflug – als Video (WebM) aufnehmbar
- Planbericht als PDF: 3D-Ansicht, bemaßte Draufsicht mit Achsraster, Prüfergebnisse, Fahrzeuge, Stückliste, Regelwerke
- Bemaßte Draufsicht als SVG, Stückliste als CSV

## Wichtiger Hinweis

Die automatischen Prüfungen und die Bewertungshilfe sind Planungs- und Dokumentationshilfen. Die hinterlegten
Werte sind Richtwerte und müssen mit dem aktuellen Normtext und den Herstellerangaben abgeglichen werden.
Sie ersetzen nicht die statische Bemessung des Regalherstellers, die Gefährdungsbeurteilung, das Brandschutzkonzept
und die Prüfung durch eine befähigte Person.

Versionsangabe und Urheberrechtsvermerk stehen in der Fußzeile, auf der Startseite, in Berichten und Plänen sowie (abschaltbar) in exportierten Bildern.

---

© 2026 Maximilian Baumbach · Alle Rechte vorbehalten.

Eigentümer und Ersteller von Programm, Skripten, Handbuch und Produktseite ist Maximilian Baumbach. Das veröffentlichte Programm darf zum privaten Gebrauch genutzt werden. Der Quellcode ist zur Ansicht veröffentlicht; eine weitergehende Lizenz wird nicht erteilt. Vervielfältigung, Weitergabe oder Veränderung – auch auszugsweise – nur mit schriftlicher Zustimmung des Eigentümers.

Für enthaltene Bausteine Dritter gelten deren eigene Lizenzen, siehe THIRD-PARTY-NOTICES.md.
