// Rechenkern ohne Bezug zur Oberfläche.
export const OSTEN = new Set(["12", "13", "14", "15", "16"]); // Länder ohne Berlin
export const LAENDER = { "01": "Schleswig-Holstein", "02": "Hamburg", "03": "Niedersachsen", "04": "Bremen", "05": "Nordrhein-Westfalen", "06": "Hessen", "07": "Rheinland-Pfalz", "08": "Baden-Württemberg", "09": "Bayern", "10": "Saarland", "11": "Berlin", "12": "Brandenburg", "13": "Mecklenburg-Vorpommern", "14": "Sachsen", "15": "Sachsen-Anhalt", "16": "Thüringen" };

export const land = kreis => LAENDER[kreis.slice(0, 2)];
// 2026 → "2026/27", 1999 → "1999/2000"
export const saisonText = s => `${s}/${s % 100 === 99 ? s + 1 : String((s + 1) % 100).padStart(2, "0")}`;
// Zeitraum in Worten, etwa für „Profis seit 2000“.
export const zeitText = (von, bis, saison) => von === bis ? `in der Saison ${saisonText(von)}` : bis === saison ? `seit ${von}` : `von ${saisonText(von)} bis ${saisonText(bis)}`;
export const TITEL = { w: "Weltmeister", c: "Champions-League-Sieger", m: "Deutscher Meister" };
// Filter { von, bis, vereine, titel }: Zeitraum und Verein müssen zur selben Station gehören, titel "alle" heißt mindestens einer.
export const passt = (spieler, { von, bis, vereine = [], titel = "" }) =>
  spieler.vereine.some(v => v[1] <= bis && v[2] >= von && (!vereine.length || vereine.includes(v[0]))) && (!titel || (titel === "alle" ? spieler.titel !== "" : spieler.titel.includes(titel)));
// "1. FC Köln" steht in der Auswahl unter K.
export const vereinSchluessel = name => name.replace(/^((1\.|\d+|FC|FSV|KFC|MSV|RB|SC|SG|SpVgg|SSV|SV|TSG|TSV|VfB|VfL) )+/, "");
export const letzteSaison = spieler => Math.max(...spieler.vereine.map(v => v[2]));
export const saisonZahl = (spieler, ab = 0, ende = Infinity) => new Set(spieler.vereine.flatMap(([, von, bis]) => Array.from({ length: bis - von + 1 }, (_, i) => von + i)).filter(s => s >= ab && s <= ende)).size;

// Name mit Zusatz, wenn Stadt und Landkreis gleich heißen: "München (Landkreis)".
export function benenne(kreise) {
  const zahl = new Map();
  for (const k of kreise) zahl.set(k.name, (zahl.get(k.name) ?? 0) + 1);
  return kreise.map(k => ({ ...k, titel: zahl.get(k.name) > 1 ? `${k.name} (${k.stadt ? "Stadt" : "Landkreis"})` : k.name }));
}

// Je Kreis: Anzahl der Spieler, Zahl je 100.000 Einwohner und Platz (gleiche Werte, gleicher Platz).
export function auswertung(kreise, spieler) {
  const anzahl = new Map();
  for (const s of spieler) anzahl.set(s.kreis, (anzahl.get(s.kreis) ?? 0) + 1);
  const liste = kreise.map(k => ({ id: k.id, anzahl: anzahl.get(k.id) ?? 0, dichte: ((anzahl.get(k.id) ?? 0) / k.einwohner) * 1e5 }));
  const plaetze = new Map(liste.map(k => [k.id, { ...k, platz: 1 + liste.filter(a => a.dichte > k.dichte).length }]));
  return plaetze;
}

// Drei Farbgrenzen der Karte in halben Schritten, passend zur Verteilung im Zeitraum.
export function farbgrenzen(plaetze) {
  const werte = [...plaetze.values()].map(k => k.dichte).filter(d => d > 0).sort((a, b) => a - b), grenzen = [];
  for (const anteil of [0.3, 0.7, 0.9]) grenzen.push(Math.max((grenzen.at(-1) ?? 0) + 0.5, Math.round((werte[Math.floor(werte.length * anteil)] ?? 0) * 2) / 2));
  return grenzen;
}

export function rangliste(plaetze, nach, laenge) {
  const feld = nach === "anzahl" ? ["anzahl", "dichte"] : ["dichte", "anzahl"];
  return [...plaetze.values()].filter(k => k.anzahl > 0).sort((a, b) => b[feld[0]] - a[feld[0]] || b[feld[1]] - a[feld[1]]).slice(0, laenge);
}

// Anteil der im Osten Geborenen an allen in Deutschland geborenen Spielern eines Zeitraums.
export function ostAnteil(spieler, von, bis) {
  const dabei = spieler.filter(s => passt(s, { von, bis }));
  const osten = dabei.filter(s => OSTEN.has(s.kreis.slice(0, 2))).length;
  return { gesamt: dabei.length, osten, anteil: dabei.length ? osten / dabei.length : 0 };
}
export function ostBevoelkerung(kreise) {
  const summe = liste => liste.reduce((s, k) => s + k.einwohner, 0);
  return summe(kreise.filter(k => OSTEN.has(k.id.slice(0, 2)))) / summe(kreise);
}

export const naechste = (karte, id, zahl) => {
  const hier = karte.find(k => k.id === id)?.mitte;
  if (!hier) return [];
  const weg = k => Math.hypot(k.mitte[0] - hier[0], k.mitte[1] - hier[1]);
  return karte.filter(k => k.id !== id).sort((a, b) => weg(a) - weg(b)).slice(0, zahl).map(k => k.id);
};

// "Köln" und "koeln" und "Koln" finden dasselbe.
export const schlicht = text => text.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/([aou])e/g, "$1").replace(/[^a-z0-9]+/g, " ").trim();

// eintraege: { art, text, schluessel, ... } in der gewünschten Reihenfolge. Anfang schlägt Wortanfang, genaue Treffer zuerst.
export function suche(eintraege, eingabe, laenge = 7) {
  const q = schlicht(eingabe);
  if (q.length < 2) return [];
  const stufen = [[], [], []];
  for (const e of eintraege) {
    const stufe = e.schluessel === q ? 0 : e.schluessel.startsWith(q) ? 1 : e.schluessel.includes(" " + q) ? 2 : -1;
    if (stufe >= 0 && stufen[stufe].length < laenge) stufen[stufe].push(e);
  }
  return stufen.flat().slice(0, laenge);
}
