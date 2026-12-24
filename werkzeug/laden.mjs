// Lädt Spieler aus Wikidata und Gemeinden von Destatis nach docs/daten/. Läuft wöchentlich in GitHub Actions.
import { fileURLToPath } from "node:url";
import { hole, speichere } from "./holen.mjs";
import { liesGemeinden } from "./gemeinden.mjs";
import { abschnitte, endeOffen, kleineKader, kreisDesOrts, mindestSpieler, naechsterBeginn, saisonsDerStation, vereine } from "./kader.mjs";
import { frage, frageAlle } from "./wikidata.mjs";
import { WELTMEISTER } from "./weltmeister.mjs";
import { blatt } from "./xlsx.mjs";

const ordner = fileURLToPath(new URL("../docs/daten/", import.meta.url));
const BUNDESLIGA = "wd:Q82595", CHAMPIONS_LEAGUE = "wd:Q18756", MANN = "Q6581097", DEUTSCHLAND = "Q183";
const DESTATIS = "https://www.destatis.de/DE/Themen/Laender-Regionen/Regionales/Gemeindeverzeichnis/Administrativ/Archiv/GVAuszugQ/";
const NAME = (was, ziel) => ["de", "mul", "en"].map(s => `OPTIONAL { ${was} rdfs:label ${ziel}_${s} FILTER(LANG(${ziel}_${s}) = "${s}") }`).join(" ") + ` BIND(COALESCE(${ziel}_de, ${ziel}_mul, ${ziel}_en) AS ${ziel})`;
const FRUEHER_BERLIN = ["Q56036", "Q56037"]; // West-Berlin und Ost-Berlin haben keinen Gemeindeschlüssel.
const gruppiere = (zeilen, feld) => zeilen.reduce((m, z) => m.set(z[feld], [...(m.get(z[feld]) ?? []), z]), new Map());

async function ladeGemeinden() {
  // Vier Dateien, eine je Quartal. Es zählt die mit dem jüngsten Bevölkerungsstand.
  let beste = null;
  for (const quartal of [1, 2, 3, 4]) {
    const antwort = await hole(`${DESTATIS}AuszugGV${quartal}QAktuell.xlsx?__blob=publicationFile`);
    const daten = liesGemeinden(blatt(Buffer.from(await antwort.arrayBuffer()), 2));
    if (!beste || daten.stand > beste.stand) beste = daten;
  }
  return beste;
}

async function ladeOrte(orte) {
  // Vom Geburtsort aufwärts, bis ein Gemeinde- oder Kreisschlüssel gefunden ist.
  const ebenen = new Map(orte.map(o => [o, FRUEHER_BERLIN.includes(o) ? [["11000000"]] : []]));
  let lage = new Map(orte.filter(o => !FRUEHER_BERLIN.includes(o)).map(o => [o, [o]]));
  for (let stufe = 0; stufe < 5 && lage.size; stufe++) {
    const zeilen = gruppiere(await frageAlle([...lage.values()].flat(), 300, w => `SELECT ?g ?ags ?ueber WHERE { VALUES ?g { ${w} } OPTIONAL { ?g wdt:P439 ?ags } OPTIONAL { ?g wdt:P131 ?ueber } }`), "g");
    const naechste = new Map();
    for (const [ort, gebiete] of lage) {
      const treffer = gebiete.flatMap(g => zeilen.get(g) ?? []);
      const ags = [...new Set(treffer.map(t => t.ags).filter(a => /^\d{5,8}$/.test(a ?? "")))];
      if (ags.length) ebenen.get(ort).push(ags);
      const ueber = [...new Set(treffer.map(t => t.ueber).filter(Boolean))];
      if (!ags.length && ueber.length) naechste.set(ort, ueber);
    }
    lage = naechste;
  }
  return ebenen;
}

async function ladeSpieler({ kreise, gemeinden }) {
  const heute = new Date();
  const saisonTeams = await frage(`SELECT ?saison ?team ?name WHERE { ?s wdt:P3450 ${BUNDESLIGA}; wdt:P580 ?saison; wdt:P1923 ?team . OPTIONAL { ?team rdfs:label ?name FILTER(LANG(?name) = "de") } }`);
  // Nur P831 (Stammverein). P361 (Teil von) führt auch zu Aktiengesellschaften und zum Börsenindex CDAX.
  const eltern = await frageAlle(saisonTeams.map(z => z.team), 100, w => `SELECT ?team ?verein ?name WHERE { VALUES ?team { ${w} } ?team wdt:P831 ?verein . ?verein rdfs:label ?name FILTER(LANG(?name) = "de") }`);
  const liga = vereine(saisonTeams, eltern);
  const saison = Math.max(...[...liga.vereine.values()].flatMap(v => [...v.saisons]));
  for (let s = 1963; s <= saison; s++) {
    const n = [...liga.vereine.values()].filter(v => v.saisons.has(s)).length;
    if (n < 16 || n > 20) throw new Error(`Wikidata: Saison ${s} hat ${n} Vereine`);
  }

  const ladeStationen = teams => frageAlle(teams, 6, w => `SELECT ?p ?team ?von ?bis ?spiele ?stand WHERE { VALUES ?team { ${w} } ?x ps:P54 ?team . ?p p:P54 ?x . MINUS { ?x wikibase:rank wikibase:DeprecatedRank } ?x pq:P580 ?von . OPTIONAL { ?x pq:P582 ?bis } OPTIONAL { ?x pq:P1350 ?spiele } OPTIONAL { ?x pq:P585 ?stand } }`);
  const sieger = async wettbewerb => (await frage(`SELECT ?saison ?team WHERE { ?s wdt:P3450 ${wettbewerb}; wdt:P580 ?saison; wdt:P1346 ?team }`)).map(z => ({ jahr: Number(z.saison.slice(0, 4)), team: liga.teamZuVerein.get(z.team) ?? z.team }));
  const [stationen, meister, europa] = await Promise.all([ladeStationen([...liga.teamZuVerein.keys()]), sieger(BUNDESLIGA), sieger(CHAMPIONS_LEAGUE)]);
  for (let s = 1963; s < saison; s++) if (!meister.some(m => m.jahr === s && liga.vereine.has(m.team)) || !europa.some(m => m.jahr === s)) throw new Error(`Wikidata: Titelträger der Saison ${s} fehlt`);
  // Folgestationen für alle, deren Station kein Ende hat.
  const ladeLaufbahnen = liste => frageAlle(liste.filter(s => !s.bis).map(s => s.p), 300, w => `SELECT ?p ?team ?name ?von WHERE { VALUES ?p { ${w} } ?p p:P54 ?x . ?x ps:P54 ?team; pq:P580 ?von . OPTIONAL { ?team rdfs:label ?name FILTER(LANG(?name) = "de") } }`);
  const [personen, laufbahnen] = await Promise.all([
    frageAlle(stationen.map(s => s.p), 400, w => `SELECT ?p ?name ?geboren ?ort ?ortname ?punkt ?land WHERE { VALUES ?p { ${w} } ?p wdt:P21 wd:${MANN} . OPTIONAL { ?p wdt:P569 ?geboren } OPTIONAL { ?p wdt:P19 ?ort . OPTIONAL { ?ort wdt:P625 ?punkt } OPTIONAL { ?ort wdt:P17 ?land FILTER(?land = wd:${DEUTSCHLAND}) } ${NAME("?ort", "?ortname")} } ${NAME("?p", "?name")} }`),
    ladeLaufbahnen(stationen),
  ]);
  const laufbahn = gruppiere(laufbahnen, "p"), jePerson = gruppiere(stationen, "p"), person = gruppiere(personen, "p");

  const kader = new Map();
  for (const [p, liste] of jePerson) {
    const angaben = person.get(p);
    if (!angaben) continue;
    const geboren = Number(angaben[0].geboren?.slice(0, 4)) || null, jeVerein = new Map(), offen = new Map();
    for (const s of liste) {
      const verein = liga.teamZuVerein.get(s.team);
      const rahmen = { geboren, heute: { saison }, naechsterVerein: s.bis ? null : naechsterBeginn(laufbahn.get(p) ?? [], s.team, s.von) };
      const jahre = saisonsDerStation(s, liga.vereine.get(verein).saisons, rahmen);
      if (jahre.length && endeOffen(s, rahmen)) offen.set(verein, Math.max(jahre.at(-1), offen.get(verein) ?? 0));
      if (jahre.length) jeVerein.set(verein, [...(jeVerein.get(verein) ?? []), ...jahre]);
    }
    if (jeVerein.size) kader.set(p, { geboren, angaben, jeVerein, offen });
  }

  // Champions League auch mit ausländischen Vereinen, etwa Toni Kroos mit Real Madrid.
  const titelVon = (liste, verein) => new Set(liste.filter(t => t.team === verein).map(t => t.jahr));
  const imAusland = (await ladeStationen(europa.map(t => t.team).filter(t => !liga.vereine.has(t)))).filter(s => kader.has(s.p));
  const danach = gruppiere(await ladeLaufbahnen(imAusland), "p"), europasieger = new Set();
  for (const s of imAusland) {
    const rahmen = { geboren: kader.get(s.p).geboren, heute: { saison }, naechsterVerein: s.bis ? null : naechsterBeginn(danach.get(s.p) ?? [], s.team, s.von) };
    if (saisonsDerStation(s, titelVon(europa, s.team), rahmen).length) europasieger.add(s.p);
  }
  const weltmeister = new Set(Object.values(WELTMEISTER).flatMap(Object.keys));
  const titel = (id, jeVerein) => {
    const gewann = liste => [...jeVerein].some(([v, jahre]) => jahre.some(j => titelVon(liste, v).has(j)));
    return [weltmeister.has(id) && "w", (europasieger.has(id) || gewann(europa)) && "c", gewann(meister) && "m"].filter(Boolean).join("");
  };

  const orte = await ladeOrte([...new Set([...kader.values()].flatMap(k => k.angaben.map(a => a.ort)).filter(o => /^Q\d+$/.test(o ?? "")))]);
  // Staat und Bundesländer (Q1221156) haben einen Mittelpunkt, der als Geburtsort falsch wäre.
  const zuGross = new Set([DEUTSCHLAND, ...(await frage("SELECT ?l WHERE { ?l wdt:P31 wd:Q1221156 }")).map(z => z.l)]);
  const spieler = [], zaehler = { gesamt: kader.size, ohneOrt: 0, ausserhalb: 0 }, jeSaison = {}, luecken = kleineKader(liga.vereine, kader.values());
  if (luecken.length) throw new Error(`Wikidata: Kader fast leer: ${luecken.slice(0, 10).join(", ")}`);
  for (const [id, { geboren, angaben, jeVerein, offen }] of [...kader].sort(([a], [b]) => Number(a.slice(1)) - Number(b.slice(1)))) {
    for (const s of new Set([...jeVerein.values()].flat())) jeSaison[s] = (jeSaison[s] ?? 0) + 1;
    const geburtsorte = angaben.filter(a => orte.has(a.ort)).sort((a, b) => (a.ort < b.ort ? -1 : 1));
    if (!geburtsorte.length) { zaehler.ohneOrt++; continue; }
    const treffer = geburtsorte.map(a => ({ ort: a.ortname, kreis: kreisDesOrts(orte.get(a.ort), a.land === DEUTSCHLAND && !zuGross.has(a.ort) ? a.punkt : null, kreise, gemeinden) })).find(t => t.kreis);
    if (!treffer) { zaehler.ausserhalb++; continue; }
    if (!angaben[0].name) continue;
    const vereinsliste = [...jeVerein].flatMap(([v, jahre]) => abschnitte(jahre).map(([von, bis]) => [liga.vereine.get(v).name, von, bis, ...(offen.get(v) === bis ? [1] : [])])).sort((a, b) => a[1] - b[1] || a[2] - b[2]);
    spieler.push({ id, name: angaben[0].name.replace(/ \([^)]*\)$/, ""), jahr: geboren, ort: treffer.ort, kreis: treffer.kreis, vereine: vereinsliste, titel: titel(id, jeVerein) });
  }
  for (let s = 1963; s <= saison; s++) if (!(jeSaison[s] >= mindestSpieler(s))) throw new Error(`Wikidata: Saison ${s} nur ${jeSaison[s] ?? 0} Spieler`);
  console.log(`Wikidata: ${zaehler.gesamt} Spieler im Kader, ${spieler.length} in Deutschland geboren, ${zaehler.ausserhalb} im Ausland oder ohne genauen Ort, ${zaehler.ohneOrt} ohne Geburtsort`);
  return { stand: heute.toISOString().slice(0, 7), spieler, umfang: [{ ...zaehler, deutschland: spieler.length, saison, vereine: [...liga.vereine.values()].filter(v => v.saisons.has(saison)).map(v => v.name).sort(), jeSaison }] };
}

const gebiete = await ladeGemeinden();
const wikidata = await ladeSpieler(gebiete);
for (const [quelle, datei, stand, eintraege] of [
  ["gemeinden", "kreise.json", gebiete.stand, [...gebiete.kreise.values()]],
  ["gemeinden", "gemeinden.json", gebiete.stand, gebiete.gemeinden.sort((a, b) => b.einwohner - a.einwohner).map(g => [g.name, g.kreis])],
  ["wikidata", "umfang.json", wikidata.stand, wikidata.umfang],
  ["wikidata", "spieler.json", wikidata.stand, wikidata.spieler],
]) {
  const neu = await speichere(ordner, { quelle, datei, stand, eintraege });
  console.log(`${datei}: Stand ${stand}, ${eintraege.length} Einträge, ${neu ? "aktualisiert" : "unverändert"}`);
}
