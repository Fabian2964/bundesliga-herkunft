import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { auswertung, benenne, farbgrenzen, letzteSaison, naechste, ostAnteil, ostBevoelkerung, passt, rangliste, saisonText, saisonZahl, schlicht, suche, vereinSchluessel, zeitText } from "../docs/rechnen.js";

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
