import assert from "node:assert/strict";
import { WELTMEISTER } from "../werkzeug/weltmeister.mjs";
import { readFileSync } from "node:fs";
import test from "node:test";
import { abschnitte, endeOffen, kleineKader, kreisDesOrts, mindestSpieler, naechsterBeginn, saisonsDerStation, vereine } from "../werkzeug/kader.mjs";
import { umrisse } from "../werkzeug/umriss.mjs";

const lies = datei => JSON.parse(readFileSync(new URL(`../docs/daten/${datei}`, import.meta.url), "utf8"));
const liga = new Set([2001, 2002, 2004, 2005, 2025, 2026]);
const rahmen = { geboren: 1983, naechsterVerein: null, heute: { saison: 2026 } };
const j = n => (n ? `${n}-01-01T00:00:00Z` : undefined);
const station = (von, bis, spiele) => ({ von: j(von), bis: j(bis), spiele });

test("nur Spielzeiten, in denen der Verein erstklassig war", () => {
  assert.deepEqual(saisonsDerStation(station(2002, 2005, "9"), liga, rahmen), [2002, 2004]);
  assert.deepEqual(saisonsDerStation(station(2002, 2005, "0"), liga, rahmen), []);
  assert.deepEqual(saisonsDerStation(station(null, 2005, "9"), liga, rahmen), []);
});
test("Wechsel im selben Jahr zählt nur bei zwei Erstligajahren", () => {
  assert.deepEqual(saisonsDerStation(station(2002, 2002, "9"), liga, rahmen), [2002]);
  assert.deepEqual(saisonsDerStation(station(2004, 2004, "9"), liga, rahmen), []);
});
test("Jugendjahre und Ehrenmitglieder zählen nicht", () => {
  assert.deepEqual(saisonsDerStation(station(2001, 2005), liga, { ...rahmen, geboren: 1990 }), []);
  assert.deepEqual(saisonsDerStation(station(2001, 2003), liga, { ...rahmen, geboren: 1950 }), []);
});
test("ohne Enddatum: bis zum nächsten Verein, sonst nur mit frischem Beleg bis heute", () => {
  const jung = { ...rahmen, geboren: 2000 };
  assert.deepEqual(saisonsDerStation(station(2025, null, "9"), liga, jung), [2025, 2026]);
  assert.deepEqual(saisonsDerStation({ ...station(2005, null, "9"), stand: "2026-10-10T00:00:00Z" }, liga, rahmen), [2005, 2025, 2026]);
  assert.deepEqual(saisonsDerStation({ ...station(2002, null, "9"), stand: "2005-03-01T00:00:00Z" }, liga, rahmen), [2002, 2004]);
  assert.equal(endeOffen(station(2005, null, "9"), rahmen), true);
  assert.equal(endeOffen(station(2025, null, "9"), jung), false);
  assert.deepEqual(saisonsDerStation(station(2001, null, "9"), liga, rahmen), [2001]);
  assert.deepEqual(saisonsDerStation(station(2001, null, "9"), liga, { ...rahmen, naechsterVerein: 2005 }), [2001, 2002, 2004]);
  const laufbahn = [{ team: "N", name: "Deutsche Fußballnationalmannschaft", von: j(2003) }, { team: "B", name: "B", von: j(2004) }];
  assert.equal(naechsterBeginn(laufbahn, "A", j(2001)), 2004);
});
test("Mannschaft und Verein werden zusammengeführt", () => {
  const { vereine: v, teamZuVerein } = vereine([{ saison: j(1970), team: "Q1", name: "FC" }, { saison: j(1990), team: "Q2", name: "FC" }], [{ team: "Q1", verein: "Q2", name: "FC" }]);
  assert.deepEqual([...v.get("Q2").saisons], [1970, 1990]);
  assert.equal(teamZuVerein.get("Q1"), "Q2");
  assert.deepEqual(abschnitte([2005, 2001, 2002]), [[2001, 2002], [2005, 2005]]);
});
test("Kreis: Schlüssel vor Lage, ohne beides keiner", () => {
  const kreise = new Map([["05315", {}], ["05362", {}]]), gemeinden = [{ kreis: "05362", laenge: 6.8, breite: 51 }];
  assert.equal(kreisDesOrts([["05315000"]], "Point(6.8 51)", kreise, gemeinden), "05315");
  assert.equal(kreisDesOrts([["99999000"]], "Point(6.81 51)", kreise, gemeinden), "05362");
  assert.equal(kreisDesOrts([], "Point(9 48)", kreise, gemeinden), null);
  assert.equal(kreisDesOrts([], null, kreise, gemeinden), null);
});
test("Umrisse teilen sich die Grenze", () => {
  const quadrat = x => [{ type: "Polygon", coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] }];
  const [a, b] = umrisse(new Map([["a", quadrat(0)], ["b", quadrat(1)]]));
  assert.match(a.pfad, /^M\d+ \d+l(-?\d+ -?\d+ ?){3}z$/);
  assert.deepEqual(a.mitte, [160, 160]);
  assert.deepEqual(b.mitte, [480, 160]);
});
test("ausgelieferte Daten passen zusammen", () => {
  const kreise = new Set(lies("kreise.json").map(k => k.id)), karte = lies("karte.json").map(k => k.id);
  assert.deepEqual(karte, [...kreise].sort());
  for (const s of lies("spieler.json")) {
    assert.ok(kreise.has(s.kreis) && s.name && s.ort && s.jahr && s.vereine.length, s.id);
    for (const [verein, von, bis] of s.vereine) assert.ok(verein && von >= 1963 && bis >= von, s.id);
  }
  const { jeSaison, saison } = lies("umfang.json")[0];
  for (let i = 1963; i <= saison; i++) assert.ok(jeSaison[i] >= mindestSpieler(i), `Saison ${i}`);
});
test("fast leere Kader fallen auf", () => {
  const liga = new Map([["a", { name: "A", saisons: new Set([2000, 2001]) }]]), kader = [{ jeVerein: new Map([["a", [2000]]]) }];
  assert.deepEqual(kleineKader(liga, kader, 1), ["A 2001"]);
});
test("Borussia Dortmund, VfB Stuttgart und in West-Berlin Geborene sind vollständig dabei", () => {
  const spieler = lies("spieler.json"), stationen = name => spieler.find(s => s.name === name)?.vereine.map(v => v[0]) ?? [];
  assert.ok(stationen("Kevin Großkreutz").includes("Borussia Dortmund"));
  assert.ok(stationen("Guido Buchwald").includes("VfB Stuttgart"));
  assert.equal(spieler.find(s => s.name === "Jérôme Boateng")?.kreis, "11000");
});
test("Titel stimmen bei bekannten Spielern", () => {
  const titel = name => lies("spieler.json").find(s => s.name === name)?.titel;
  // Kroos: Weltmeister 2014, Champions League mit Bayern und Real Madrid, Meister mit Bayern. Reus gewann keinen der drei Titel.
  for (const [name, erwartet] of [["Toni Kroos", "wcm"], ["Franz Beckenbauer", "wcm"], ["Andreas Möller", "wcm"], ["Guido Buchwald", "wm"], ["Kai Havertz", "c"], ["Florian Wirtz", "m"], ["Marco Reus", ""]]) assert.equal(titel(name), erwartet, name);
  assert.equal(lies("spieler.json").filter(s => s.titel.includes("w")).length, Object.values(WELTMEISTER).flatMap(Object.keys).length);
});
