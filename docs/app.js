import { standText, zuAlt } from "./aktuell.js";
import { aehnliche, aufKarte, auswertung, benenne, farbgrenzen, jahre, kreisBei, LAENDER, land, laufbahn, letzteSaison, naechste, ostAnteil, ostBevoelkerung, passt, rangliste, saisonText, saisonZahl, schlicht, SORTIERUNG, sortiere, suche, TITEL, vereinSchluessel, zeitText } from "./rechnen.js";

const $ = id => document.getElementById(id);
const ganz = n => n.toLocaleString("de-DE");
const komma = n => n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// Einzelne Treffer in großen Städten sollen nicht als 0,0 erscheinen.
const dichte = d => d > 0 && d < 0.05 ? "unter 0,1" : komma(d);
const prozent = n => `${Math.round(n * 100)} Prozent`;
const wahl = name => document.querySelector(`input[name=${name}]:checked`).value;
const element = (name, text = "", klasse = "") => Object.assign(document.createElement(name), { textContent: text, className: klasse });
const profis = n => n === 1 ? "1 Profi" : `${ganz(n)} Profis`;
const SVG = "http://www.w3.org/2000/svg";
const START = "06412", KURZ = 6, VIELE = 100, ALLE = "de", ERSTE = 1963, SCHRITTE = [1963, 1990, 2000, 2010, 2020];

// Übliche Kurznamen, die nicht im Vereinsnamen stehen.
const KURZNAMEN = { "Borussia Dortmund": "BVB", "Borussia Mönchengladbach": "Gladbach", "FC Bayern München": "FCB", "FC Schalke 04": "S04", "Hamburger SV": "HSV" };
// Gemerktes bleibt im Browser. Ohne Speicher, etwa im privaten Modus, läuft die Seite trotzdem.
const merke = (name, wert) => { try { localStorage.setItem(`herkunft:${name}`, wert); } catch { /* kein Speicher */ } };
const gemerkt = name => { try { return localStorage.getItem(`herkunft:${name}`) ?? ""; } catch { return ""; } };

async function lade(datei) {
  const antwort = await fetch(`daten/${datei}`);
  if (!antwort.ok) throw new Error(`${datei}: HTTP ${antwort.status}`);
  return antwort.json();
}

function zeigeQuellen(quellen) {
  $("quellen").replaceChildren(...quellen.map(q => {
    const punkt = document.createElement("li");
    punkt.append(Object.assign(element("a", q.name), { href: q.url, rel: "noopener" }), ` Stand ${standText(q.stand)}. Lizenz: `, Object.assign(element("a", q.lizenz.name), { href: q.lizenz.url, rel: "noopener" }), q.bearbeitet ? `. ${q.bearbeitet}` : ".");
    if (q.datenquellen) punkt.append(" ", Object.assign(element("a", "Datenquellen"), { href: q.datenquellen, rel: "noopener" }), ".");
    return punkt;
  }));
  $("warnung").hidden = !quellen.some(q => q.rolle === "Hauptdaten" && zuAlt(q));
}

function start([quellen, rohKreise, spieler, karte, umfang, gemeinden]) {
  const kreise = benenne(rohKreise), kreis = new Map(kreise.map(k => [k.id, k]));
  const jeKreis = Map.groupBy ? Map.groupBy(spieler, s => s.kreis) : spieler.reduce((m, s) => m.set(s.kreis, [...(m.get(s.kreis) ?? []), s]), new Map());
  const { saison, gesamt, deutschland, ohneOrt } = umfang[0];
  const hoehe = Math.max(...karte.map(k => k.unten)) + 8;
  const zustand = { kreis: START, ort: null, spieler: null, gezeigt: KURZ, plaetze: null, beispiel: false };
  let sortierung = Object.hasOwn(SORTIERUNG, gemerkt("sortierung")) ? gemerkt("sortierung") : "name";
  const ohneFilter = () => ({ von: ERSTE, bis: saison, vereine: [], titel: "" });
  let filter = ohneFilter(), eigeneJahre = false, passende = spieler;

  // Ein Gebiet ist ein Kreis (06412), ein Land (06) oder ganz Deutschland (de). Stadtstaaten mit einem Kreis zählen als Kreis.
  const laender = Object.keys(LAENDER).filter(id => kreise.filter(k => k.id.startsWith(id)).length > 1);
  const istKreis = id => kreis.has(id), gibtEs = id => istKreis(id) || laender.includes(id) || id === ALLE;
  const imGebiet = (id, k) => id === ALLE || k.startsWith(id);
  const einwohner = id => kreise.filter(k => imGebiet(id, k.id)).reduce((s, k) => s + k.einwohner, 0);
  const gebietsname = id => {
    if (id === ALLE) return "Deutschland";
    const k = kreis.get(id);
    return !k ? LAENDER[id] : k.stadt || /kreis|region/i.test(k.name) ? k.name : `Landkreis ${k.name}`;
  };
  const alleVereine = [...new Set([...umfang[0].vereine, ...spieler.flatMap(s => s.vereine.map(v => v[0]))])].sort((a, b) => vereinSchluessel(a).localeCompare(vereinSchluessel(b), "de"));

  // Suche: Kreise zuerst, dann Länder und Vereine, dann Gemeinden nach Größe, dann Spieler nach Zahl der Spielzeiten.
  const eintraege = [
    ...kreise.map(k => ({ art: k.stadt ? "Stadt" : "Landkreis", text: k.name, zusatz: land(k.id), kreis: k.id })),
    ...laender.map(id => ({ art: "Bundesland", text: LAENDER[id], zusatz: "", kreis: id })),
    { art: "Ganzes Land", text: "Deutschland", zusatz: "", kreis: ALLE },
    ...alleVereine.map(v => ({ art: "Verein", text: v, zusatz: "alle Profis", kreis: ALLE, verein: v, kurz: schlicht(KURZNAMEN[v] ?? "") || undefined })),
    ...gemeinden.filter(([name, id]) => !(kreis.get(id).stadt && kreis.get(id).name === name)).map(([name, id]) => ({ art: "Ort", text: name, zusatz: kreis.get(id).titel, kreis: id, ort: name })),
    ...spieler.map(s => [saisonZahl(s), s]).sort((a, b) => b[0] - a[0]).map(([, s]) => ({ art: "Spieler", text: s.name, zusatz: `geboren in ${s.ort}`, kreis: s.kreis, spieler: s.id })),
  ].map(e => ({ ...e, schluessel: schlicht(e.text) }));

  // Eine Zeile je Spieler, beim Antippen klappen alle Stationen auf.
  function spielerZeile(s) {
    const auf = s.id === zustand.spieler, zeile = element("li", "", auf ? "gewaehlt" : ""), knopf = element("button", "", "person"), kopf = element("span", "", "kopf");
    const stationen = element("ul", "", "stationen");
    knopf.type = "button";
    kopf.append(element("b", s.name));
    if (letzteSaison(s) === saison) kopf.append(element("span", saisonText(saison), "aktuell"));
    knopf.append(kopf, element("span", `${s.ort}, Jahrgang ${s.jahr}`, "klein"), element("span", laufbahn(s, saison), "klein"));
    if (s.titel) knopf.append(element("span", [...s.titel].map(t => TITEL[t]).join(", "), "klein titelzeile"));
    stationen.setAttribute("aria-label", `Stationen von ${s.name}`);
    stationen.append(...s.vereine.map(v => { const p = element("li"); p.append(element("span", v[0]), element("span", jahre(v, saison), "wert")); return p; }));
    const klappe = offen => { stationen.hidden = !offen; knopf.setAttribute("aria-expanded", String(offen)); };
    knopf.addEventListener("click", () => klappe(stationen.hidden));
    klappe(auf);
    zeile.append(knopf, stationen);
    return zeile;
  }

  // Zeigt höchstens die ersten Spieler. Überschriften erscheinen nur, wenn es mehrere Gruppen gibt.
  function fuelle(liste, knopf, gruppen, hoechstens) {
    const gefuellt = gruppen.filter(g => g[1].length), gesamt = gefuellt.reduce((n, g) => n + g[1].length, 0);
    let frei = hoechstens;
    liste.replaceChildren(...gefuellt.flatMap(([titel, leute]) => {
      const teil = leute.slice(0, frei);
      frei -= teil.length;
      return teil.length ? [...(gefuellt.length > 1 ? [element("li", titel, "abschnitt")] : []), ...teil.map(spielerZeile)] : [];
    }));
    liste.hidden = !gesamt;
    knopf.hidden = gesamt <= hoechstens;
    knopf.textContent = gesamt <= VIELE ? `Alle ${gesamt} zeigen` : `Weitere ${Math.min(VIELE, gesamt - hoechstens)} von ${ganz(gesamt)} zeigen`;
  }
  const mehrAls = n => n < VIELE ? VIELE : n + VIELE;
  // Nach „Alle zeigen“ geht es beim ersten neuen Spieler weiter.
  function weiter(liste, bisher) {
    liste.querySelectorAll(".person")[bisher]?.focus({ preventScroll: true });
  }

  function zeigeRegion() {
    const id = zustand.kreis, wert = zustand.plaetze.get(id), alle = spieler.filter(s => imGebiet(id, s.kreis)), liste = sortiere(alle.filter(s => passt(s, filter)), sortierung, filter);
    $("region").textContent = gebietsname(id);
    $("anzahl").textContent = profis(liste.length);
    const jeKopf = liste.length / einwohner(id) * 1e5, satz = `${dichte(jeKopf).replace("unter", "Unter")} je 100.000 Einwohner.`;
    const vorn = Object.keys(LAENDER).filter(l => passende.filter(s => imGebiet(l, s.kreis)).length / einwohner(l) * 1e5 > jeKopf).length;
    $("einordnung").textContent = liste.length
      ? wert ? `${satz} Platz ${wert.platz} von ${kreise.length} Kreisen.` : id === ALLE ? satz : `${satz} Platz ${vorn + 1} von 16 Bundesländern.`
      : alle.length
        ? `Mit diesem Filter ist hier niemand dabei. Ohne Filter: ${profis(alle.length)}.`
        : "Hier ist noch kein Bundesliga-Profi geboren. Oft liegt die Geburtsklinik im Nachbarkreis.";
    const { ort } = zustand, imOrt = liste.filter(s => s.ort === ort).length;
    $("ortsinfo").textContent = zustand.beispiel ? "Das ist ein Beispiel. Suchen Sie oben Ihren Ort." : ort ? `${ort} selbst: ${imOrt ? profis(imOrt) : "kein Profi"}` : "";
    const gesucht = s => s.id === zustand.spieler, hier = s => !gesucht(s) && ort && s.ort === ort;
    fuelle($("spieler"), $("mehr"), [["Gesucht", liste.filter(gesucht)], [`Geboren in ${ort}`, liste.filter(hier)], [ort ? "Übrige Region" : "Weitere aus der Region", liste.filter(s => !gesucht(s) && !hier(s))]], zustand.gezeigt);
    $("sortierfeld").hidden = liste.length < 2;
    $("nachbarn").hidden = !istKreis(id);
    $("nahe").replaceChildren(...naechste(karte, id, 3).map(n => kreisKnopf(n, profis(zustand.plaetze.get(n).anzahl))));
    $("kartenname").textContent = gebietsname(id);
    $("kartenzahl").textContent = `${profis(liste.length)}, ${dichte(jeKopf)} je 100.000 Einwohner`;
    $("ansehen").hidden = !liste.length;
    $("teilhinweis").textContent = "";
    zeigeAusschnitt();
    markiereKarte();
    zeigeJahrgang();
  }

  function markiereKarte() {
    const id = zustand.kreis;
    $("karte").classList.toggle("land", !istKreis(id));
    for (const p of [...$("karte").querySelectorAll("path")]) {
      const dabei = id !== ALLE && imGebiet(id, p.dataset.id);
      p.classList.toggle("gewaehlt", dabei);
      if (dabei) p.parentNode.append(p);
    }
  }

  // Wer im selben Jahr geboren ist, erst aus der Region, dann aus dem übrigen Deutschland.
  let gleichaltGezeigt = KURZ;
  function zeigeJahrgang() {
    const eingabe = $("geburtsjahr").value.trim(), jahr = /^\d{4}$/.test(eingabe) ? Number(eingabe) : 0, id = zustand.kreis;
    const alle = jahr ? sortiere(passende.filter(s => s.jahr === jahr), "saisons", filter) : [], nah = alle.filter(s => imGebiet(id, s.kreis)), name = gebietsname(id);
    fuelle($("gleichalt"), $("gleichalt-mehr"), id === ALLE ? [["", alle]] : [[name, nah], [nah.length ? "Übriges Deutschland" : "", alle.filter(s => !nah.includes(s))]], gleichaltGezeigt);
    const juengster = Math.max(...spieler.map(s => s.jahr)), aeltester = Math.min(...spieler.map(s => s.jahr));
    $("jahrgang-hinweis").textContent = !jahr ? "Welche Profis sind so alt wie Sie? Vier Ziffern eingeben."
      : alle.length ? `${profis(alle.length)} Jahrgang ${jahr} in ganz Deutschland${id === ALLE ? "" : `, ${nah.length ? `davon ${ganz(nah.length)}` : "aber niemand"} aus: ${name}`}${aktiv() ? ` (${gezaehlt()})` : ""}. Die mit den meisten Saisons stehen vorn.`
      : aktiv() && spieler.some(s => s.jahr === jahr) ? `Mit diesem Filter ist niemand vom Jahrgang ${jahr} dabei.`
      : `Kein Profi vom Jahrgang ${jahr} erfasst. Die Jahrgänge reichen von ${aeltester} bis ${juengster}.`;
  }

  function kreisKnopf(id, wert) {
    const knopf = element("button", "", "zeile");
    knopf.type = "button";
    knopf.append(element("span", kreis.get(id).titel), element("span", wert, "wert"));
    knopf.addEventListener("click", () => { waehle({ kreis: id }); springe(); });
    return knopf;
  }

  function waehle({ kreis: id, ort = null, spieler: person = null, verein }) {
    Object.assign(zustand, { kreis: id, ort, spieler: person, gezeigt: KURZ, beispiel: false });
    if (verein) return setzeFilter({ vereine: [verein] });
    if (!person && id !== ALLE) merke("region", adresse(false));
    const gewaehlt = person && spieler.find(s => s.id === person);
    if (gewaehlt && !passt(gewaehlt, filter)) {
      setzeFilter(ohneFilter());
      $("filterstand").textContent = `Filter zurückgesetzt, damit ${gewaehlt.name} zu sehen ist.`;
      return;
    }
    merkeAdresse();
    zeigeRegion();
  }
  // Adresse zum Weitergeben: #06412 oder mit Ort, Spieler und Filter #05362&ort=Pulheim&zeit=1990-1999&verein=fc-bayern-munchen&titel=w
  const kurzname = verein => schlicht(verein).replaceAll(" ", "-");
  const zeitAktiv = () => filter.von !== ERSTE || filter.bis !== saison;
  const aktiv = () => zeitAktiv() || filter.vereine.length > 0 || filter.titel !== "";
  const adresse = (mitFilter = true) => ["#" + zustand.kreis, zustand.ort && `ort=${encodeURIComponent(zustand.ort)}`, zustand.spieler && `spieler=${zustand.spieler}`, ...(mitFilter ? [zeitAktiv() && `zeit=${filter.von}-${filter.bis}`, filter.vereine.length && `verein=${filter.vereine.map(kurzname).join(",")}`, filter.titel && `titel=${filter.titel}`] : [])].filter(Boolean).join("&");
  const merkeAdresse = () => history.replaceState(null, "", adresse());
  const gezaehlt = () => [zeitText(filter.von, filter.bis, saison), filter.vereine.join(" oder "), filter.titel && (TITEL[filter.titel] ?? "mit Titel")].filter(Boolean).join(", ");

  // Auswahlfelder: Das Vereinsfeld nimmt mehrere Vereine auf, erneutes Wählen entfernt einen.
  const heutige = new Set(umfang[0].vereine);
  const gruppe = (titel, optionen) => { const g = document.createElement("optgroup"); g.label = titel; g.append(...optionen); return g; };
  function zeigeFilter() {
    const { von, bis, vereine, titel } = filter;
    $("eigen").hidden = !eigeneJahre;
    $("zeit").value = eigeneJahre ? "eigen" : von;
    $("von").value = von;
    $("bis").value = bis;
    $("titel").value = titel;
    const option = v => new Option(`${vereine.includes(v) ? "✓ " : ""}${v}`, v);
    $("verein").replaceChildren(
      new Option(vereine.length > 1 ? `${vereine.length} Vereine` : vereine[0] ?? "Alle", ""),
      ...(vereine.length ? [new Option("Alle Vereine", "alle")] : []),
      gruppe(`Bundesliga ${saisonText(saison)}`, alleVereine.filter(v => heutige.has(v)).map(option)),
      gruppe("Früher in der Bundesliga", alleVereine.filter(v => !heutige.has(v)).map(option)));
    for (const id of ["zeit", "verein", "titel"]) $(id).parentNode.classList.toggle("aktiv", { zeit: zeitAktiv(), verein: vereine.length > 0, titel: titel !== "" }[id]);
    $("marken").hidden = !vereine.length;
    $("marken").replaceChildren(...vereine.map(v => {
      const punkt = document.createElement("li"), knopf = element("button", v);
      knopf.type = "button";
      knopf.setAttribute("aria-label", `${v} entfernen`);
      knopf.addEventListener("click", () => { setzeFilter({ vereine: vereine.filter(w => w !== v) }); $("verein").focus(); });
      punkt.append(knopf);
      return punkt;
    }));
    $("zurueck").hidden = !aktiv() && !eigeneJahre;
    $("filterstand").textContent = !aktiv() ? "" : `${passende.length ? profis(passende.length) : "Kein Profi"} in ganz Deutschland.${von >= 2015 ? " Kader seit etwa 2015 sind noch unvollständig." : ""}`;
  }

  // Ein Filter für Region, Spieler, Karte und Rangliste.
  function setzeFilter(neu) {
    filter = { ...filter, ...neu };
    eigeneJahre = neu.eigen ?? (filter.bis !== saison || !SCHRITTE.includes(filter.von));
    delete filter.eigen;
    passende = spieler.filter(s => passt(s, filter));
    Object.assign(zustand, { gezeigt: KURZ, plaetze: auswertung(kreise, passende) });
    if (!zustand.beispiel || aktiv()) merkeAdresse();
    zeigeFilter();
    zeigeKarte();
    zeigeRegion();
  }
  function springe() {
    $("ergebnis").focus({ preventScroll: true });
    $("form").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  // Ganz Deutschland oder die Umgebung des gewählten Kreises, damit kleine Städte gut zu treffen sind.
  function zeigeAusschnitt() {
    const nah = istKreis(zustand.kreis) && $("lupe").getAttribute("aria-pressed") === "true", mitte = karte.find(k => k.id === zustand.kreis)?.mitte;
    const breite = 200, hoch = Math.round(breite * hoehe / 648);
    $("karte").setAttribute("viewBox", nah && mitte ? `${mitte[0] - breite / 2} ${mitte[1] - hoch / 2} ${breite} ${hoch}` : `-4 -4 648 ${hoehe}`);
    $("karte").classList.toggle("nah", nah);
    $("lupe").hidden = !istKreis(zustand.kreis);
    $("lupe").textContent = nah ? "Ganz Deutschland zeigen" : "Region vergrößern";
  }

  function zeigeKarte() {
    const grenzen = farbgrenzen(zustand.plaetze);
    $("karte-hinweis").textContent = `Profis je 100.000 Einwohner, ${gezaehlt()}. Kreis antippen.`;
    const stufe = d => d === 0 ? 0 : 1 + grenzen.filter(g => d >= g).length;
    for (const p of $("karte").querySelectorAll("path")) p.setAttribute("class", `s${stufe(zustand.plaetze.get(p.dataset.id)?.dichte ?? 0)}`);
    const namen = ["keiner", `unter ${komma(grenzen[0])}`, ...grenzen.slice(0, -1).map(g => `ab ${komma(g)}`), `ab ${komma(grenzen.at(-1))}`];
    $("legende").replaceChildren(...namen.map((n, i) => element("li", n, `s${i}`)));
    zeigeRang();
  }

  function zeigeRang() {
    const nach = wahl("nach");
    $("rang").replaceChildren(...rangliste(zustand.plaetze, nach, 10).map(k => {
      const zeile = document.createElement("li");
      zeile.append(kreisKnopf(k.id, nach === "anzahl" ? ganz(k.anzahl) : dichte(k.dichte)));
      return zeile;
    }));
    $("rang").hidden = !passende.length;
    $("rang-hinweis").textContent = !passende.length ? "Zu diesem Filter passt niemand." : nach === "anzahl"
      ? `Profis, ${gezaehlt()}. Große Städte liegen vorn, weil dort mehr Menschen leben.`
      : `Profis je 100.000 Einwohner, ${gezaehlt()}. Kleine Städte mit Geburtsklinik liegen oft vorn, weil dort auch Kinder aus dem Umland zur Welt kommen.`;
  }

  function zeigeOsten() {
    const jahrzehnte = [1990, 2000, 2010, 2020].map(von => ({ von, ...ostAnteil(spieler, von, von + 9) }));
    const anteil = ostBevoelkerung(kreise), neu = jahrzehnte.at(-1), hoechstens = 0.2;
    $("osten-aussage").textContent = `Von ${neu.gesamt} erfassten Spielern seit 2020, die in Deutschland geboren sind, kommen ${neu.osten} aus den ostdeutschen Ländern. Das sind ${prozent(neu.anteil)}. In der Bevölkerung sind es ${prozent(anteil)}.`;
    $("balken").replaceChildren(...[...jahrzehnte.map(j => [`${j.von}er`, j.anteil, "ost"]), ["Bevölkerung", anteil, "vergleich"]].map(([name, wert, art]) => {
      const zeile = element("div", "", `balken ${art}`), spur = element("div", "", "spur"), i = document.createElement("i");
      i.style.width = `${(wert / hoechstens) * 100}%`;
      spur.append(i);
      zeile.append(element("span", name), spur, element("b", `${Math.round(wert * 100)} %`));
      return zeile;
    }));
    $("osten-hinweis").textContent = `Anteil der im Osten Geborenen an allen in Deutschland geborenen Bundesligaspielern. Ohne Berlin. Die 2020er reichen bis ${saisonText(saison)}, die Kader sind dort noch nicht vollständig erfasst. Der Filter oben ändert diesen Vergleich nicht.`;
  }

  // Karte aufbauen
  const flaechen = document.createElementNS(SVG, "g");
  for (const k of karte) {
    const p = document.createElementNS(SVG, "path");
    p.setAttribute("d", k.pfad);
    p.dataset.id = k.id;
    flaechen.append(p);
  }
  $("karte").replaceChildren(flaechen);
  $("karte").addEventListener("click", e => {
    if (!e.target.dataset.id) return;
    // Die Liste darüber wird länger oder kürzer. Die Karte bleibt trotzdem unter dem Finger stehen.
    const oben = $("karte").getBoundingClientRect().top;
    waehle({ kreis: e.target.dataset.id });
    scrollBy({ top: $("karte").getBoundingClientRect().top - oben, behavior: "instant" });
  });
  $("ansehen").addEventListener("click", springe);
  $("karte").addEventListener("pointermove", e => {
    const id = e.target.dataset.id;
    $("schild").hidden = !id || e.pointerType === "touch";
    if ($("schild").hidden) return;
    const wert = zustand.plaetze.get(id), rahmen = $("karte").parentNode.getBoundingClientRect(), x = e.clientX - rahmen.left;
    $("schild").replaceChildren(element("b", kreis.get(id).titel), element("span", `${profis(wert.anzahl)}, ${dichte(wert.dichte)} je 100.000`));
    $("schild").style.left = `${Math.min(Math.max(x, 90), rahmen.width - 90)}px`;
    $("schild").style.top = `${e.clientY - rahmen.top}px`;
  });
  $("lupe").addEventListener("click", () => { $("lupe").setAttribute("aria-pressed", String($("lupe").getAttribute("aria-pressed") !== "true")); zeigeAusschnitt(); });
  $("karte").addEventListener("pointerleave", () => { $("schild").hidden = true; });

  // Suchfeld mit Vorschlägen
  let vorschlaege = [], markiert = -1;
  const feld = $("suche");
  function markiere(i) {
    markiert = i;
    [...$("treffer").children].forEach((li, n) => li.setAttribute("aria-selected", n === i));
    if (i >= 0) { feld.setAttribute("aria-activedescendant", `t${i}`); $(`t${i}`).scrollIntoView({ block: "nearest" }); } else feld.removeAttribute("aria-activedescendant");
  }
  function schliesse() { $("treffer").hidden = true; feld.setAttribute("aria-expanded", "false"); markiere(-1); }
  function nimm(e) {
    feld.value = e.text;
    $("suchhinweis").textContent = "";
    schliesse();
    waehle(e);
    feld.blur();
  }
  function schlageVor() {
    $("leeren").hidden = !feld.value;
    vorschlaege = suche(eintraege, feld.value);
    const geraten = !vorschlaege.length;
    if (geraten) vorschlaege = aehnliche(eintraege, feld.value);
    $("treffer").replaceChildren(...vorschlaege.map((e, i) => {
      const li = element("li");
      Object.assign(li, { id: `t${i}` });
      li.setAttribute("role", "option");
      li.append(element("span", e.text), element("small", e.art === "Ort" ? e.zusatz : [e.art, e.zusatz].filter(Boolean).join(", ")));
      li.addEventListener("pointerdown", ev => ev.preventDefault());
      li.addEventListener("click", () => nimm(e));
      return li;
    }));
    const auf = vorschlaege.length > 0;
    $("treffer").hidden = !auf;
    feld.setAttribute("aria-expanded", String(auf));
    markiere(-1);
    $("suchhinweis").textContent = auf ? (geraten ? "Kein genauer Treffer. Meinten Sie einen dieser Vorschläge?" : "")
      : /^\s*\d{4,5}\s*$/.test(feld.value) ? "Postleitzahlen kennt die Suche nicht. Bitte geben Sie den Ort ein."
      : schlicht(feld.value).length > 1 ? "Nichts gefunden. Versuchen Sie den Namen der Gemeinde oder des Landkreises." : "";
  }
  feld.addEventListener("input", schlageVor);
  feld.addEventListener("focus", () => { feld.select(); if (feld.value) schlageVor(); });
  feld.addEventListener("blur", schliesse);
  feld.addEventListener("keydown", e => {
    const n = vorschlaege.length;
    if (e.key === "Escape") schliesse();
    if (!n || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    if ($("treffer").hidden) schlageVor();
    markiere(e.key === "ArrowDown" ? (markiert + 1) % n : (markiert - 1 + n) % n);
  });
  $("form").addEventListener("submit", e => {
    e.preventDefault();
    if ($("treffer").hidden) schlageVor();
    if (vorschlaege.length) nimm(vorschlaege[Math.max(markiert, 0)]);
  });
  $("leeren").addEventListener("click", () => { feld.value = ""; schlageVor(); feld.focus(); });

  $("mehr").addEventListener("click", () => {
    const bisher = zustand.gezeigt;
    zustand.gezeigt = mehrAls(bisher);
    zeigeRegion();
    weiter($("spieler"), bisher);
  });
  $("gleichalt-mehr").addEventListener("click", () => {
    const bisher = gleichaltGezeigt;
    gleichaltGezeigt = mehrAls(bisher);
    zeigeJahrgang();
    weiter($("gleichalt"), bisher);
  });
  $("sortierung").append(...Object.entries(SORTIERUNG).map(([k, name]) => new Option(name, k)));
  $("sortierung").value = sortierung;
  $("sortierung").addEventListener("change", e => { sortierung = e.target.value; merke("sortierung", sortierung); zeigeRegion(); });
  $("geburtsjahr").value = gemerkt("jahr");
  $("geburtsjahr").addEventListener("input", e => {
    if (/^(\d{4})?$/.test(e.target.value.trim())) merke("jahr", e.target.value.trim());
    gleichaltGezeigt = KURZ;
    zeigeJahrgang();
  });

  $("teilen").addEventListener("click", async () => {
    merkeAdresse();
    const text = `${gebietsname(zustand.kreis)}: ${$("anzahl").textContent} in der Bundesliga, ${gezaehlt()}.`;
    try {
      if (navigator.share) await navigator.share({ title: document.title, text, url: location.href });
      else {
        await navigator.clipboard.writeText(`${text} ${location.href}`);
        $("teilhinweis").textContent = "Link kopiert.";
      }
    } catch (fehler) {
      if (fehler.name !== "AbortError") $("teilhinweis").textContent = "Teilen hat nicht geklappt. Kopieren Sie die Adresse aus der Adresszeile.";
    }
  });

  // Der Standort wird nur hier auf die Karte umgerechnet und nicht verschickt.
  $("standort").hidden = !navigator.geolocation;
  $("standort").addEventListener("click", () => {
    $("suchhinweis").textContent = "Standort wird bestimmt.";
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const id = kreisBei(karte, aufKarte(coords.latitude, coords.longitude));
      $("suchhinweis").textContent = id ? "" : "Ihr Standort liegt außerhalb Deutschlands. Bitte geben Sie einen Ort ein.";
      if (!id) return;
      feld.value = "";
      $("leeren").hidden = true;
      waehle({ kreis: id });
    }, fehler => {
      $("suchhinweis").textContent = fehler.code === 1 ? "Der Standort ist nicht freigegeben. Bitte geben Sie einen Ort ein." : "Der Standort ließ sich nicht bestimmen. Bitte geben Sie einen Ort ein.";
    }, { timeout: 10000, maximumAge: 600000 });
  });
  $("zeit").append(...SCHRITTE.map(j => new Option(j === ERSTE ? "Alle" : `Seit ${j}`, j)), new Option("Von – bis", "eigen"));
  $("titel").append(new Option("Alle", ""), ...Object.entries(TITEL).map(([k, name]) => new Option(name, k)), new Option("Mindestens ein Titel", "alle"));
  $("zeit").addEventListener("change", e => setzeFilter(e.target.value === "eigen" ? { eigen: true } : { von: Number(e.target.value), bis: saison }));
  $("titel").addEventListener("change", e => setzeFilter({ titel: e.target.value }));
  $("verein").addEventListener("change", e => {
    const v = e.target.value, { vereine } = filter;
    setzeFilter({ vereine: v === "alle" ? [] : !v ? vereine : vereine.includes(v) ? vereine.filter(w => w !== v) : [...vereine, v] });
  });
  for (const id of ["von", "bis"]) {
    $(id).append(...Array.from({ length: saison - ERSTE + 1 }, (_, i) => new Option(saisonText(saison - i), saison - i)));
    // Liegt „Von“ nach „Bis“, zieht das andere Feld mit.
    $(id).addEventListener("change", () => {
      const wert = Number($(id).value);
      setzeFilter({ von: id === "von" ? wert : Math.min(filter.von, wert), bis: id === "bis" ? wert : Math.max(filter.bis, wert), eigen: true });
    });
  }
  $("zurueck").addEventListener("click", () => { setzeFilter(ohneFilter()); $("zeit").focus(); });
  for (const knopf of document.querySelectorAll("input[name=nach]")) knopf.addEventListener("change", zeigeRang);
  const orte = new Set([...gemeinden.map(([name, id]) => id + name), ...spieler.map(s => s.kreis + s.ort)]);
  const ausAdresse = () => {
    // Ohne Angabe in der Adresse gilt die zuletzt gewählte Region, beim ersten Besuch ein Beispiel.
    const teile = text => text.slice(1).split("&"), inAdresse = gibtEs(teile(location.hash)[0]), quelle = inAdresse ? location.hash : gemerkt("region");
    const [id, ...rest] = teile(quelle), wunsch = new URLSearchParams(rest.join("&").replaceAll("+", "%2B"));
    if (gibtEs(id)) {
      const ort = wunsch.get("ort"), person = spieler.find(s => s.id === wunsch.get("spieler") && s.kreis === id);
      Object.assign(zustand, { kreis: id, ort: orte.has(id + ort) ? ort : null, spieler: person?.id ?? null, beispiel: false });
    } else zustand.beispiel = true;
    const [, von, bis] = (wunsch.get("zeit")?.match(/^(\d{4})-(\d{4})$/) ?? []).map(Number), namen = wunsch.get("verein")?.split(",") ?? [], titel = wunsch.get("titel");
    setzeFilter({
      ...ohneFilter(),
      ...(von >= ERSTE && von <= bis && bis <= saison ? { von, bis } : {}),
      vereine: alleVereine.filter(v => namen.includes(kurzname(v))),
      titel: titel === "alle" || Object.hasOwn(TITEL, titel ?? "") ? titel : "",
    });
  };
  addEventListener("hashchange", ausAdresse);

  $("umfang").textContent = `Von ${ganz(gesamt)} Spielern sind ${ganz(deutschland)} einem deutschen Kreis zugeordnet. Bei ${ganz(ohneOrt)} fehlt der Geburtsort, die übrigen sind im Ausland geboren oder haben keine genaue Ortsangabe.`;
  zeigeQuellen(quellen);
  zeigeOsten();
  ausAdresse();
}

try {
  start(await Promise.all(["quellen.json", "kreise.json", "spieler.json", "karte.json", "umfang.json", "gemeinden.json"].map(lade)));
} catch (fehler) {
  console.error(fehler);
  $("einordnung").textContent = "Die Daten konnten nicht geladen werden. Bitte laden Sie die Seite neu.";
}

// In einem iframe meldet die Seite nur ihre Höhe.
if (parent !== window) {
  new ResizeObserver(() => parent.postMessage({ typ: "bundesliga-herkunft:hoehe", hoehe: document.body.scrollHeight }, "*")).observe(document.body);
}
