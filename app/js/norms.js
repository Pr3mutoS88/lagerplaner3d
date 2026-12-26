// Regelwerk für die Planprüfung.
// Alle Werte sind editierbar (Dialog „Regelwerk“) und werden im Projekt gespeichert.
// WICHTIG: Die Werte sind planerische Richtwerte aus den genannten Regelwerken bzw. gängiger Praxis.
// Sie ersetzen nicht den Normtext, die Herstellerangaben und die Abnahme durch eine befähigte Person.

export const DEFAULT_RULES = {
  // DGUV Regel 108-007 / ASR A1.8: Sicherheitsabstand zwischen Flurförderzeug (bzw. Last) und Regal je Seite.
  // Gänge ohne diesen Abstand gelten als Schmalgang → Personenschutzmaßnahmen erforderlich.
  safetyClearance: 0.5,
  // ASR A1.8: Mindestbreite von Nebengängen an Lagereinrichtungen, die nur von Hand be-/entladen werden
  manualAisleMin: 0.75,
  // ASR A2.3: Mindestbreite Flucht- und Rettungswege (bis 5 Personen 0,875 m; bis 20 Personen 1,00 m)
  escapeWidth: 0.875,
  // ASR A2.3: max. Fluchtweglänge (Luftlinie) – 35 m allgemein, 25 m brandgefährdet; nach MIndBauRL mit Brandmelde-/Löschanlage ggf. länger
  escapeMax: 35,
  // DIN EN 15635: Anfahrschutz an Gangenden/Ecken, Mindesthöhe
  protectionHeight: 0.4,
  // Abstand Oberkante Ladegut ↔ Hallendecke / Sprinkler (Brandschutzkonzept, z. B. VdS CEA 4001 prüfen)
  ceilingClearance: 0.5,
  // DIN EN 15620: Freimaße bei Palettenregalen (Klasse 400, nicht geführte Fahrzeuge), abhängig von der Traversenhöhe.
  // [bis Höhe m, horizontal X (mm), vertikal Y (mm)]
  en15620: [[3.0, 75, 75], [6.0, 75, 100], [9.0, 75, 125], [13.0, 100, 150], [99, 100, 150]],
  // DIN EN 15635: Belastungsschilder und Prüfintervall
  inspectionMonths: 12,
};

export const RULE_LABELS = {
  safetyClearance: ['Sicherheitsabstand Fahrzeug–Regal je Seite [m]', 'DGUV Regel 108-007 / ASR A1.8 (unterschritten = Schmalgang)'],
  manualAisleMin: ['Mindestbreite Gang, manuelle Lagerung [m]', 'ASR A1.8'],
  escapeWidth: ['Mindestbreite Fluchtweg [m]', 'ASR A2.3'],
  escapeMax: ['Max. Fluchtweglänge, Luftlinie [m]', 'ASR A2.3 (35 m; brandgefährdet 25 m; MIndBauRL ggf. länger)'],
  protectionHeight: ['Anfahrschutz Mindesthöhe [m]', 'DIN EN 15635'],
  ceilingClearance: ['Abstand Ladegut ↔ Decke/Sprinkler [m]', 'Brandschutzkonzept / VdS CEA 4001'],
  inspectionMonths: ['Regalinspektion durch befähigte Person [Monate]', 'DIN EN 15635'],
};

export function clearance(rules, beamHeight) {
  const row = rules.en15620.find(r => beamHeight <= r[0]) || rules.en15620[rules.en15620.length - 1];
  return { x: row[1] / 1000, y: row[2] / 1000 };
}

export const NORM_LIST = [
  ['DIN EN 15635', 'Anwendung und Wartung von Lagereinrichtungen – Betreiberpflichten, Belastungsschilder, Anfahrschutz, Inspektionen, Schadensbewertung (grün/gelb/rot)'],
  ['DIN EN 15620', 'Toleranzen, Verformungen und Freiräume bei verstellbaren Palettenregalen'],
  ['DIN EN 15512', 'Grundlagen der statischen Bemessung verstellbarer Palettenregale (Statik durch Hersteller)'],
  ['DIN EN 15629', 'Spezifikation von Lagereinrichtungen (Angaben, die der Betreiber liefern muss)'],
  ['DIN EN 15878', 'Begriffe für ortsfeste Regalsysteme'],
  ['DIN EN 15095', 'Kraftbetriebene verfahrbare Regale (Verschieberegale) – sicherheitstechnische Anforderungen'],
  ['DGUV Regel 108-007', 'Lagereinrichtungen und -geräte (u. a. Sicherheitsabstände, Schmalgänge)'],
  ['DGUV Information 208-030', 'Personenschutz beim Einsatz von Flurförderzeugen in Schmalgängen'],
  ['ASR A1.8', 'Verkehrswege'], ['ASR A2.3', 'Fluchtwege und Notausgänge, Flucht- und Rettungsplan'], ['ASR A1.3', 'Sicherheits- und Gesundheitsschutzkennzeichnung'],
  ['ASR A2.1', 'Schutz vor Absturz (Geländer auf Bühnen)'], ['DIN EN ISO 14122-3', 'Treppen, Podeste und Geländer'], ['ASR A2.2', 'Maßnahmen gegen Brände (Feuerlöscher)'], ['MIndBauRL', 'Muster-Industriebaurichtlinie (Brandabschnitte, Rettungswege)'],
];
