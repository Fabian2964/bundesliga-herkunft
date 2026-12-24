// Wer stand wann bei einem Bundesligisten im Kader? Reine Funktionen, ohne Netz testbar.
// Eine Saison trägt das Jahr ihres Beginns: 2026 steht für 2026/27.

const jahr = text => /^\d{4}-/.test(text ?? "") ? Number(text.slice(0, 4)) : null;
const KEIN_VEREIN = /nationalmannschaft|national.*team|auswahl|\bU ?-?\d\d\b| II$/i;

// Männermannschaften tragen in Wikidata teils eine eigene Kennung neben dem Verein.
// zeilen: { saison, team, name }, eltern: { team, verein, name }. Liefert Map verein → { name, saisons }.
export function vereine(zeilen, eltern) {
  const direkt = new Set(zeilen.map(z => z.team)), zu = new Map(), namen = new Map();
  for (const e of [...eltern].sort((a, b) => (a.verein < b.verein ? -1 : 1))) {
    if (e.verein === e.team) continue;
    // Bevorzugt der Verein, der selbst als Teilnehmer vorkommt.
    if (!zu.has(e.team) || (direkt.has(e.verein) && !direkt.has(zu.get(e.team)))) zu.set(e.team, e.verein);
    namen.set(e.verein, e.name);
  }
  const ergebnis = new Map(), teamZuVerein = new Map();
  for (const { saison, team, name } of zeilen) {
    const verein = zu.get(team) ?? team;
    teamZuVerein.set(team, verein).set(verein, verein);
    if (!ergebnis.has(verein)) ergebnis.set(verein, { name: namen.get(verein) ?? name, saisons: new Set() });
    ergebnis.get(verein).saisons.add(jahr(saison));
  }
  return { vereine: ergebnis, teamZuVerein };
}

// Saison, in die ein Datum fällt. Ab Juli zählt die neue.
const saisonAm = datum => { const j = jahr(datum); return j === null ? null : j - (Number(datum.slice(5, 7)) < 7 ? 1 : 0); };

// Viele alte Stationen haben in Wikidata nie ein Ende bekommen. Als aktuell gilt eine offene Station nur,
// wenn ihr Beginn oder ihr Datenstand (P585) in dieser oder der vorigen Saison liegt.
const nochDa = (station, heute) => jahr(station.von) >= heute.saison - 1 || saisonAm(station.stand) >= heute.saison - 1;

// Ende unbekannt: Die Seite schreibt dann „ab 2012“ und behauptet kein Ende.
export const endeOffen = (station, { naechsterVerein, heute }) => jahr(station.bis) === null && !naechsterVerein && !nochDa(station, heute);

// Bundesliga-Spielzeiten einer Station. Wikidata nennt meist nur Jahre, deshalb gilt:
// Beginn im Jahr a und Ende im Jahr e heißt Kader von Saison a bis e-1.
export function saisonsDerStation(station, saisons, { geboren, naechsterVerein, heute }) {
  if (station.spiele === "0") return [];
  const a = jahr(station.von);
  if (a === null || !geboren) return [];
  // Ohne Spielzahl sind frühe Stationen meist Jugendmannschaften, sehr späte Ehrenmitglieder.
  if (!station.spiele && a - geboren < 17) return [];
  let e = jahr(station.bis);
  if (e === null) {
    if (naechsterVerein) e = naechsterVerein;
    else e = nochDa(station, heute) ? heute.saison + 1 : Math.max(a, saisonAm(station.stand) ?? a) + 1;
  }
  // Kam und ging im selben Jahr: Winter- und Sommerhälfte sind nicht zu trennen.
  const moeglich = s => s - geboren >= 16 && s - geboren <= 44;
  if (e === a) return saisons.has(a) && saisons.has(a - 1) && moeglich(a) ? [a] : [];
  return [...saisons].filter(s => s >= a && s < e && moeglich(s)).sort((x, y) => x - y);
}

// Beginn der ersten späteren Station bei einem anderen Verein, für Stationen ohne Enddatum.
export function naechsterBeginn(laufbahn, team, von) {
  const a = jahr(von);
  const spaeter = laufbahn.filter(s => s.team !== team && !KEIN_VEREIN.test(s.name ?? "") && jahr(s.von) > a).map(s => jahr(s.von));
  return spaeter.length ? Math.min(...spaeter) : null;
}

// [2001, 2002, 2005] → [[2001, 2002], [2005, 2005]]
export function abschnitte(saisons) {
  const liste = [];
  for (const s of [...new Set(saisons)].sort((a, b) => a - b)) {
    if (liste.length && liste.at(-1)[1] === s - 1) liste.at(-1)[1] = s;
    else liste.push([s, s]);
  }
  return liste;
}

// Landkreis eines Geburtsorts: eigener Gemeindeschlüssel, sonst der des übergeordneten Gebiets,
// sonst die nächstgelegene Gemeinde. ebenen: Schlüssel vom Ort aufwärts. Steht nur „Deutschland“
// oder ein Bundesland da, ist punkt leer und es gibt keinen Kreis.
export function kreisDesOrts(ebenen, punkt, kreise, gemeinden) {
  for (const schluessel of ebenen) {
    const treffer = [...new Set(schluessel.map(s => s.slice(0, 5)).filter(s => kreise.has(s)))];
    if (treffer.length === 1) return treffer[0];
  }
  const p = /^Point\((\S+) (\S+)\)$/.exec(punkt ?? "");
  if (!p) return null;
  const [laenge, breite] = [Number(p[1]), Number(p[2])];
  let beste = null, abstand = 5; // Kilometer
  for (const g of gemeinden) {
    const km = 111.2 * Math.hypot((g.laenge - laenge) * Math.cos((breite * Math.PI) / 180), g.breite - breite);
    if (km < abstand) [beste, abstand] = [g.kreis, km];
  }
  return beste;
}

// Bis 2020 sind die Kader gut gepflegt, danach trägt Wikidata noch nach. Zu Saisonbeginn sind es am wenigsten.
export const mindestSpieler = saison => (saison <= 2020 ? 180 : 40);

// Vereine, denen bis 2020 in einer Saison fast alle Spieler fehlen. Fängt falsch zugeordnete Vereine ab.
export function kleineKader(vereine, kader, mindestens = 5) {
  const zahl = new Map();
  for (const { jeVerein } of kader) for (const [v, jahre] of jeVerein) for (const s of new Set(jahre)) zahl.set(`${v} ${s}`, (zahl.get(`${v} ${s}`) ?? 0) + 1);
  return [...vereine].flatMap(([id, v]) => [...v.saisons].filter(s => s <= 2020 && (zahl.get(`${id} ${s}`) ?? 0) < mindestens).map(s => `${v.name} ${s}`));
}
