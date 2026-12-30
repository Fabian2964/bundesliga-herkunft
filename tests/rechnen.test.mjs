import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { aehnliche, aufKarte, auswertung, benenne, farbgrenzen, kreisBei, laufbahn, letzteSaison, nachname, naechste, ostAnteil, ostBevoelkerung, passt, rangliste, saisonText, saisonZahl, schlicht, sortiere, suche, vereinSchluessel, zeitText } from "../docs/rechnen.js";

const lies = datei => JSON.parse(readFileSync(new URL(`../docs/daten/${datei}`, import.meta.url), "utf8"));
const kreise = [{ id: "01", name: "A", stadt: true, einwohner: 100000 }, { id: "14", name: "B", stadt: false, einwohner: 50000 }, { id: "09", name: "A", stadt: false, einwohner: 200000 }];
const spieler = [
  { kreis: "01", vereine: [["X", 1970, 1972], ["Y", 1972, 1973]] },
  { kreis: "14", vereine: [["X", 1999, 2001]] },
  { kreis: "09", vereine: [["X", 2020, 2026]] },
  { kreis: "09", vereine: [["X", 1964, 1964]] },
];

test("Spielzeiten zählen und benennen", () => {
  assert.equal(saisonText(1999), "1999/2000");
  assert.equal(saisonText(2008), "2008/09");
  assert.equal(saisonZahl(spieler[0]), 4);
  assert.equal(saisonZahl(spieler[0], 1971, 1972), 2);
  assert.equal(letzteSaison(spieler[0]), 1973);
  assert.equal(zeitText(2000, 2026, 2026), "seit 2000");
  assert.equal(zeitText(1990, 1999, 2026), "von 1990/91 bis 1999/2000");
  assert.equal(zeitText(2026, 2026, 2026), "in der Saison 2026/27");
});

test("Dichte, Platz und Zeitraum", () => {
  const wer = (von, bis) => auswertung(kreise, spieler.filter(s => passt(s, { von, bis }))), alle = wer(1963, 2026);
  assert.deepEqual(alle.get("14"), { id: "14", anzahl: 1, dichte: 2, platz: 1 });
  assert.equal(alle.get("01").platz, 2);
  assert.equal(alle.get("09").platz, 2);
  assert.equal(wer(2000, 2026).get("01").anzahl, 0);
  assert.equal(wer(1973, 1999).get("01").anzahl, 1);
  assert.equal(wer(1965, 2019).get("09").anzahl, 0);
  assert.deepEqual(rangliste(alle, "anzahl", 1).map(k => k.id), ["09"]);
  assert.deepEqual(rangliste(alle, "dichte", 9).map(k => k.id), ["14", "09", "01"]);
});

test("Filter nach Verein und Titel", () => {
  const s = { vereine: [["X", 1970, 1972], ["Y", 1980, 1981]], titel: "cm" }, alle = { von: 1963, bis: 2026 };
  assert.ok(passt(s, { ...alle, vereine: ["Y", "Z"] }));
  assert.ok(!passt(s, { von: 1970, bis: 1975, vereine: ["Y"] }), "Verein nur im Zeitraum");
  assert.ok(passt(s, { ...alle, titel: "c" }) && passt(s, { ...alle, titel: "alle" }) && !passt(s, { ...alle, titel: "w" }));
  assert.ok(!passt({ ...s, titel: "" }, { ...alle, titel: "alle" }));
  assert.deepEqual(["1. FC Köln", "FC 08 Homburg", "Hamburger SV", "TSG 1899 Hoffenheim"].map(vereinSchluessel), ["Köln", "Homburg", "Hamburger SV", "Hoffenheim"]);
});

test("Farbgrenzen steigen auch bei wenigen Werten", () => {
  assert.deepEqual(farbgrenzen(auswertung(kreise, [])), [0.5, 1, 1.5]);
  assert.deepEqual(farbgrenzen(new Map(Array.from({ length: 10 }, (_, i) => [i, { dichte: i + 1 }]))), [4, 8, 10]);
});

test("Osten ohne Berlin", () => {
  assert.deepEqual(ostAnteil(spieler, 2000, 2026), { gesamt: 2, osten: 1, anteil: 0.5 });
  assert.equal(ostAnteil(spieler, 1980, 1981).anteil, 0);
  assert.equal(ostBevoelkerung(kreise), 1 / 7);
});

test("gleichnamige Kreise unterscheiden, Nachbarn finden", () => {
  assert.deepEqual(benenne(kreise).map(k => k.titel), ["A (Stadt)", "B", "A (Landkreis)"]);
  assert.deepEqual(naechste([{ id: "a", mitte: [0, 0] }, { id: "b", mitte: [9, 0] }, { id: "c", mitte: [1, 0] }], "a", 1), ["c"]);
});

test("Suche verzeiht Umlaute und ordnet Treffer", () => {
  assert.equal(schlicht("Köln"), schlicht("koeln"));
  assert.equal(schlicht("Gießen"), "giessen");
  const liste = ["Bad Köln", "Kölnbach", "Köln"].map(text => ({ text, schluessel: schlicht(text) }));
  assert.deepEqual(suche(liste, "koln").map(e => e.text), ["Köln", "Kölnbach", "Bad Köln"]);
  assert.deepEqual(suche(liste, "k"), []);
});

// Geburtsorte aus: https://www.tagesspiegel.de/berlin/fussball-nationalmannschaft-nagelsmanns-wm-kader-mit-regionaler-unwucht-15628099.html
test("Geburtsorte stimmen mit dem Tagesspiegel überein", () => {
  const alle = lies("spieler.json"), namen = new Map(lies("kreise.json").map(k => [k.id, k.name]));
  for (const [name, ort, kreis] of [["Toni Kroos", "Greifswald", "Vorpommern-Greifswald"], ["Robert Andrich", "Potsdam", "Potsdam"], ["Maximilian Beier", "Brandenburg an der Havel", "Brandenburg an der Havel"]]) {
    const s = alle.find(p => p.name === name);
    assert.equal(s?.ort, ort);
    assert.equal(namen.get(s.kreis), kreis);
  }
});

test("Spieler sortieren", () => {
  assert.deepEqual(["Wolfgang de Beer", "Cha Du-ri", "Joselu", "Eric Maxim Choupo-Moting"].map(nachname), ["Beer", "Cha", "Joselu", "Choupo-Moting"]);
  const s = (name, jahr, von, bis) => ({ name, jahr, vereine: [["X", von, bis]] });
  const liste = [s("Timo Zorn", 1990, 2010, 2020), s("Uwe Özil", 1995, 2015, 2015), s("Anna Ott", 1990, 2012, 2013)];
  assert.deepEqual(sortiere(liste, "name").map(p => p.name), ["Anna Ott", "Uwe Özil", "Timo Zorn"]);
  assert.deepEqual(sortiere(liste, "jahrgang").map(p => p.name), ["Uwe Özil", "Anna Ott", "Timo Zorn"]);
  assert.deepEqual(sortiere(liste, "saisons").map(p => p.name), ["Timo Zorn", "Anna Ott", "Uwe Özil"]);
  assert.equal(sortiere(liste, "saisons", { von: 2012, bis: 2013 })[0].name, "Anna Ott");
});

test("Laufbahn nennt jeden Verein einmal", () => {
  assert.equal(laufbahn({ vereine: [["A", 2010, 2011], ["B", 2012, 2012], ["A", 2014, 2015]] }, 2026), "A, B, 2010–2016");
  assert.equal(laufbahn({ vereine: [["A", 2020, 2026]] }, 2026), "A, 2020–heute");
  assert.equal(laufbahn({ vereine: [["A", 2020, 2020]] }, 2026), "A, 2020/21");
  assert.equal(laufbahn({ vereine: [["A", 2012, 2014, 1]] }, 2026), "A, ab 2012");
});

test("Tippfehler und Kurznamen", () => {
  const liste = ["Frankfurt am Main", "Bayern", "Borussia Dortmund", "Florian Wirtz"].map(text => ({ text, schluessel: schlicht(text) }));
  assert.equal(aehnliche(liste, "Frankfrut")[0].text, "Frankfurt am Main");
  assert.equal(aehnliche(liste, "Dortmnud")[0].text, "Borussia Dortmund");
  assert.equal(aehnliche(liste, "Wirts")[0].text, "Florian Wirtz");
  assert.deepEqual(aehnliche(liste, "50667"), []);
  assert.deepEqual(aehnliche(liste, "xyzxyz"), []);
  assert.equal(suche([{ text: "HSV", schluessel: "hamburger sv", kurz: "hsv" }], "hsv").length, 1);
});

test("Standort trifft den richtigen Kreis", () => {
  const karte = lies("karte.json");
  const orte = { "06412": [50.1106, 8.6821], "11000": [52.5186, 13.4083], "09162": [48.1372, 11.5755], "02000": [53.5503, 9.9920], "05315": [50.9384, 6.9599], "14626": [51.1526, 14.9885], "01001": [54.7836, 9.4321], "08336": [47.6146, 7.6614], "13003": [54.0887, 12.1405], "05334": [50.7753, 6.0839], "09762": [47.8800, 10.6225], "09262": [48.5744, 13.4600] };
  for (const [id, [breite, laenge]] of Object.entries(orte)) assert.equal(kreisBei(karte, aufKarte(breite, laenge)), id);
  for (const [breite, laenge] of [[48.2082, 16.3738], [47.3769, 8.5417], [0, 0]]) assert.equal(kreisBei(karte, aufKarte(breite, laenge)), null);
});
