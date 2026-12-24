import { standText, zuAlt } from "./aktuell.js";
import { auswertung, benenne, farbgrenzen, land, letzteSaison, naechste, ostAnteil, ostBevoelkerung, passt, rangliste, saisonText, saisonZahl, schlicht, suche, TITEL, vereinSchluessel, zeitText } from "./rechnen.js";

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
const START = "06412", KURZ = 6, ERSTE = 1963, SCHRITTE = [1963, 1990, 2000, 2010, 2020];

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
  const zustand = { kreis: START, ort: null, spieler: null, offen: false, plaetze: null };
  const ohneFilter = () => ({ von: ERSTE, bis: saison, vereine: [], titel: "" });
  let filter = ohneFilter(), eigeneJahre = false, passende = spieler;

  // Suche: Kreise zuerst, dann Gemeinden nach Größe, dann Spieler nach Zahl der Spielzeiten.
  const eintraege = [
    ...kreise.map(k => ({ art: k.stadt ? "Stadt" : "Landkreis", text: k.name, zusatz: land(k.id), kreis: k.id })),
    ...gemeinden.filter(([name, id]) => !(kreis.get(id).stadt && kreis.get(id).name === name)).map(([name, id]) => ({ art: "Ort", text: name, zusatz: kreis.get(id).titel, kreis: id, ort: name })),
    ...spieler.map(s => [saisonZahl(s), s]).sort((a, b) => b[0] - a[0]).map(([, s]) => ({ art: "Spieler", text: s.name, zusatz: `geboren in ${s.ort}`, kreis: s.kreis, spieler: s.id })),
  ].map(e => ({ ...e, schluessel: schlicht(e.text) }));

  function spielerZeile(s) {
    const zeile = element("li", "", s.id === zustand.spieler ? "gewaehlt" : ""), kopf = element("div", "", "kopf");
    kopf.append(element("b", s.name));
    if (letzteSaison(s) === saison) kopf.append(element("span", saisonText(saison), "aktuell"));
    const vereine = s.vereine.map(([v, von, bis, offen]) => `${v} ${offen ? `ab ${von}` : von === bis ? saisonText(von) : `${von}–${bis === saison ? "heute" : bis + 1}`}`);
    const passend = vereine.filter((_, i) => passt({ ...s, vereine: [s.vereine[i]] }, filter)).slice(0, 3);
    const mehrere = vereine.length > 3 ? [...passend, `${vereine.length - passend.length} weitere`] : vereine;
    zeile.append(kopf, element("span", `${s.ort}, Jahrgang ${s.jahr}`, "klein"), element("span", (s.id === zustand.spieler ? vereine : mehrere).join(", "), "klein"));
    if (s.titel) zeile.append(element("span", [...s.titel].map(t => TITEL[t]).join(", "), "klein titelzeile"));
    return zeile;
  }

  function zeigeRegion() {
    const k = kreis.get(zustand.kreis), wert = zustand.plaetze.get(k.id);
    const liste = (jeKreis.get(k.id) ?? []).filter(s => passt(s, filter));
    const vorn = s => (s.id === zustand.spieler ? 2 : zustand.ort && s.ort === zustand.ort ? 1 : 0);
    liste.sort((a, b) => vorn(b) - vorn(a) || saisonZahl(b, filter.von, filter.bis) - saisonZahl(a, filter.von, filter.bis) || a.name.localeCompare(b.name, "de"));
    $("region").textContent = k.stadt || /kreis|region/i.test(k.name) ? k.name : `Landkreis ${k.name}`;
    $("anzahl").textContent = profis(liste.length);
    $("einordnung").textContent = liste.length
      ? `${dichte(wert.dichte).replace("unter", "Unter")} je 100.000 Einwohner. Platz ${wert.platz} von ${kreise.length} Kreisen.`
      : jeKreis.has(k.id)
        ? `Mit diesem Filter ist hier niemand dabei. Ohne Filter: ${profis(jeKreis.get(k.id).length)}.`
        : "Hier ist noch kein Bundesliga-Profi geboren. Oft liegt die Geburtsklinik im Nachbarkreis.";
    const imOrt = liste.filter(s => s.ort === zustand.ort).length;
    $("ortsinfo").textContent = zustand.ort ? `${zustand.ort} selbst: ${imOrt ? profis(imOrt) : "kein Profi"}` : "";
    const gezeigt = zustand.offen ? liste : liste.slice(0, KURZ);
    $("spieler").replaceChildren(...gezeigt.map(spielerZeile));
    $("spieler").hidden = !liste.length;
    $("mehr").hidden = liste.length <= KURZ || zustand.offen;
    $("mehr").textContent = `Alle ${liste.length} zeigen`;
    $("nahe").replaceChildren(...naechste(karte, k.id, 3).map(id => kreisKnopf(id, profis(zustand.plaetze.get(id).anzahl))));
    for (const p of $("karte").querySelectorAll(".gewaehlt")) p.classList.remove("gewaehlt");
    const pfad = $("karte").querySelector(`[data-id="${k.id}"]`);
    zeigeAusschnitt();
    if (pfad) { pfad.classList.add("gewaehlt"); pfad.parentNode.append(pfad); }
  }

  function kreisKnopf(id, wert) {
    const knopf = element("button", "", "zeile");
    knopf.type = "button";
    knopf.append(element("span", kreis.get(id).titel), element("span", wert, "wert"));
    knopf.addEventListener("click", () => { waehle({ kreis: id }); springe(); });
    return knopf;
  }

  function waehle({ kreis: id, ort = null, spieler: person = null }) {
    Object.assign(zustand, { kreis: id, ort, spieler: person, offen: false });
    const gewaehlt = person && spieler.find(s => s.id === person);
    if (gewaehlt && !passt(gewaehlt, filter)) {
      setzeFilter(ohneFilter());
      $("filterstand").textContent = `Filter zurückgesetzt, damit ${gewaehlt.name} zu sehen ist.`;
      return;
    }
    merkeAdresse();
    zeigeRegion();
  }
  // Adresse zum Weitergeben: #06412 oder mit Filter #06412&zeit=1990-1999&verein=fc-bayern-munchen&titel=w
  const kurzname = verein => schlicht(verein).replaceAll(" ", "-");
  const zeitAktiv = () => filter.von !== ERSTE || filter.bis !== saison;
  const aktiv = () => zeitAktiv() || filter.vereine.length > 0 || filter.titel !== "";
  const merkeAdresse = () => history.replaceState(null, "", ["#" + zustand.kreis, zeitAktiv() && `zeit=${filter.von}-${filter.bis}`, filter.vereine.length && `verein=${filter.vereine.map(kurzname).join(",")}`, filter.titel && `titel=${filter.titel}`].filter(Boolean).join("&"));
  const gezaehlt = () => [zeitText(filter.von, filter.bis, saison), filter.vereine.join(" oder "), filter.titel && (TITEL[filter.titel] ?? "mit Titel")].filter(Boolean).join(", ");

  // Auswahlfelder: Das Vereinsfeld nimmt mehrere Vereine auf, erneutes Wählen entfernt einen.
  const heutige = new Set(umfang[0].vereine);
  const alleVereine = [...new Set([...heutige, ...spieler.flatMap(s => s.vereine.map(v => v[0]))])].sort((a, b) => vereinSchluessel(a).localeCompare(vereinSchluessel(b), "de"));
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
    Object.assign(zustand, { offen: false, plaetze: auswertung(kreise, passende) });
    merkeAdresse();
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
    const nah = $("lupe").getAttribute("aria-pressed") === "true", mitte = karte.find(k => k.id === zustand.kreis)?.mitte;
    const breite = 200, hoch = Math.round(breite * hoehe / 648);
    $("karte").setAttribute("viewBox", nah && mitte ? `${mitte[0] - breite / 2} ${mitte[1] - hoch / 2} ${breite} ${hoch}` : `-4 -4 648 ${hoehe}`);
    $("karte").classList.toggle("nah", nah);
    $("lupe").textContent = nah ? "Ganz Deutschland zeigen" : "Region vergrößern";
  }

  function zeigeKarte() {
    const grenzen = farbgrenzen(zustand.plaetze);
    $("karte-hinweis").textContent = `Profis je 100.000 Einwohner, ${gezaehlt()}. Kreis antippen.`;
    const stufe = d => d === 0 ? 0 : 1 + grenzen.filter(g => d >= g).length;
    for (const p of $("karte").querySelectorAll("path")) p.setAttribute("class", `s${stufe(zustand.plaetze.get(p.dataset.id)?.dichte ?? 0)}${p.dataset.id === zustand.kreis ? " gewaehlt" : ""}`);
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
  $("karte").addEventListener("click", e => e.target.dataset.id && waehle({ kreis: e.target.dataset.id }));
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
    $("treffer").replaceChildren(...vorschlaege.map((e, i) => {
      const li = element("li");
      Object.assign(li, { id: `t${i}` });
      li.setAttribute("role", "option");
      li.append(element("span", e.text), element("small", e.art === "Ort" ? e.zusatz : `${e.art}, ${e.zusatz}`));
      li.addEventListener("pointerdown", ev => ev.preventDefault());
      li.addEventListener("click", () => nimm(e));
      return li;
    }));
    const auf = vorschlaege.length > 0;
    $("treffer").hidden = !auf;
    feld.setAttribute("aria-expanded", String(auf));
    markiere(-1);
    $("suchhinweis").textContent = !auf && schlicht(feld.value).length > 1 ? "Nichts gefunden. Versuchen Sie den Namen der Gemeinde oder des Landkreises." : "";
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
    zustand.offen = true;
    zeigeRegion();
    const erste = $("spieler").children[KURZ];
    erste.tabIndex = -1;
    erste.focus({ preventScroll: true });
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
  const ausAdresse = () => {
    const [id, ...rest] = location.hash.slice(1).split("&"), wunsch = new URLSearchParams(rest.join("&"));
    if (kreis.has(id)) Object.assign(zustand, { kreis: id, ort: null, spieler: null });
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
