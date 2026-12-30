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
// kurz ist eine zweite Schreibweise wie "bvb".
export function suche(eintraege, eingabe, laenge = 7) {
  const q = schlicht(eingabe);
  if (q.length < 2) return [];
  const stufen = [[], [], []];
  for (const e of eintraege) {
    const stufe = e.schluessel === q || e.kurz === q ? 0 : e.schluessel.startsWith(q) ? 1 : e.schluessel.includes(" " + q) ? 2 : -1;
    if (stufe >= 0 && stufen[stufe].length < laenge) stufen[stufe].push(e);
  }
  return stufen.flat().slice(0, laenge);
}

// Kleinste Zahl an Tippfehlern (falscher, fehlender, überzähliger oder vertauschter Buchstabe),
// mit der die Eingabe zum Anfang des Wortes passt.
export function tippfehler(q, wort) {
  let vorvor = [], vor = Array.from({ length: wort.length + 1 }, (_, j) => j);
  for (let i = 1; i <= q.length; i++) {
    const zeile = [i];
    for (let j = 1; j <= wort.length; j++) {
      zeile[j] = Math.min(vor[j] + 1, zeile[j - 1] + 1, vor[j - 1] + (q[i - 1] === wort[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && q[i - 1] === wort[j - 2] && q[i - 2] === wort[j - 1]) zeile[j] = Math.min(zeile[j], vorvor[j - 2] + 1);
    }
    [vorvor, vor] = [vor, zeile];
  }
  return Math.min(...vor);
}

// Nur wenn die genaue Suche nichts findet: ein Tippfehler ab vier Buchstaben, zwei ab acht.
export function aehnliche(eintraege, eingabe, laenge = 5) {
  const q = schlicht(eingabe), erlaubt = q.length >= 8 ? 2 : 1;
  if (q.length < 4 || /\d/.test(q)) return [];
  const treffer = [];
  for (const e of eintraege) {
    const worte = e.schluessel.split(" ");
    let fehler = Infinity;
    for (let i = 0; i < worte.length; i++) {
      const rest = worte.slice(i).join(" ").slice(0, q.length + erlaubt);
      if (rest.length >= q.length - erlaubt) fehler = Math.min(fehler, tippfehler(q, rest) + (i ? 0.5 : 0));
    }
    if (fehler < erlaubt + 1) treffer.push([fehler, e]);
  }
  return treffer.sort((a, b) => a[0] - b[0]).slice(0, laenge).map(([, e]) => e);
}

// Nachname zum Sortieren: das letzte Wort, "Wolfgang de Beer" steht unter B. Bei "Cha Du-ri" steht der Nachname vorn.
export const nachname = name => /-\p{Ll}/u.test(name.split(" ").at(-1)) ? name.split(" ")[0] : name.split(" ").at(-1);
export const SORTIERUNG = { name: "Nachname", jahrgang: "Jahrgang, jüngste zuerst", saisons: "Meiste Saisons" };
export function sortiere(liste, nach, { von, bis } = {}) {
  const abc = (a, b) => nachname(a.name).localeCompare(nachname(b.name), "de") || a.name.localeCompare(b.name, "de");
  const zahl = new Map(nach === "saisons" ? liste.map(s => [s, saisonZahl(s, von, bis)]) : []);
  return [...liste].sort((a, b) => (nach === "jahrgang" ? b.jahr - a.jahr : nach === "saisons" ? zahl.get(b) - zahl.get(a) : 0) || abc(a, b));
}

// Jeder Verein einmal, dahinter die ganze Zeit in der Bundesliga: "1. FC Köln, VfL Bochum, 2010–2024".
export const jahre = ([, von, bis, offen], saison) => offen ? `ab ${von}` : bis === saison ? `${von}–heute` : von === bis ? saisonText(von) : `${von}–${bis + 1}`;
export function laufbahn(spieler, saison) {
  const letzte = spieler.vereine.reduce((a, b) => (b[2] > a[2] ? b : a)), erste = Math.min(...spieler.vereine.map(v => v[1]));
  return `${[...new Set(spieler.vereine.map(v => v[0]))].join(", ")}, ${jahre(["", erste, letzte[2], letzte[3]], saison)}`;
}

// Standort (Grad) auf die Karte umrechnen: UTM Zone 32, danach Ausschnitt und Maßstab aus werkzeug/umriss.mjs.
// Ändert sich die Karte, prüft tests/rechnen.test.mjs die Lage bekannter Städte.
const WEST = 280371.06, NORD = 6101486.88, MASS = 0.00099856252;
export function aufKarte(breite, laenge) {
  const a = 6378137, f = 1 / 298.257222101, k0 = 0.9996, e2 = f * (2 - f), es = e2 / (1 - e2), rad = Math.PI / 180;
  const p = breite * rad, s = Math.sin(p), c = Math.cos(p), t = Math.tan(p) ** 2, C = es * c * c, A = (laenge - 9) * rad * c, N = a / Math.sqrt(1 - e2 * s * s);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * p - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * p) + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * p) - (35 * e2 ** 3 / 3072) * Math.sin(6 * p));
  const ost = 500000 + k0 * N * (A + (1 - t + C) * A ** 3 / 6 + (5 - 18 * t + t * t + 72 * C - 58 * es) * A ** 5 / 120);
  const nord = k0 * (M + N * Math.tan(p) * (A * A / 2 + (5 - t + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * t + t * t + 600 * C - 330 * es) * A ** 6 / 720));
  return [(ost - WEST) * MASS, (NORD - nord) * MASS];
}
// Kreis, in dem ein Punkt der Karte liegt. Enklaven sind Löcher im umgebenden Kreis.
export function kreisBei(karte, [x, y]) {
  return karte.find(({ pfad }) => {
    let innen = false;
    for (const ring of pfad.split("z")) {
      const z = ring.match(/-?[\d.]+/g)?.map(Number);
      if (!z) continue;
      const punkte = [[z[0], z[1]]];
      for (let i = 2; i < z.length; i += 2) punkte.push([punkte.at(-1)[0] + z[i], punkte.at(-1)[1] + z[i + 1]]);
      punkte.forEach(([ax, ay], i) => {
        const [bx, by] = punkte.at(i - 1);
        if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax) innen = !innen;
      });
    }
    return innen;
  })?.id ?? null;
}
