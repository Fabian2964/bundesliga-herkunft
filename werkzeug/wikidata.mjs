// Abfragen an Wikidata (query.wikidata.org), in Paketen und höchstens drei gleichzeitig.
import { hole } from "./holen.mjs";

const URL_ABFRAGE = "https://query.wikidata.org/sparql";
const kurz = text => text.replace("http://www.wikidata.org/entity/", "");

export async function frage(sparql) {
  const antwort = await hole(URL_ABFRAGE, {
    method: "POST",
    headers: { "User-Agent": "bundesliga-herkunft/1.0 (statische Seite, woechentlicher Abruf)", Accept: "application/sparql-results+json" },
    body: new URLSearchParams({ query: sparql }),
    pause: 5000,
  });
  const { results } = await antwort.json();
  return results.bindings.map(zeile => Object.fromEntries(Object.entries(zeile).map(([k, w]) => [k, kurz(w.value)])));
}

// Teilt lange Listen von Kennungen auf. baue(werte) liefert die Abfrage zu einem Paket.
export async function frageAlle(ids, groesse, baue) {
  const pakete = [], zeilen = [];
  const liste = [...new Set(ids)].sort();
  for (let i = 0; i < liste.length; i += groesse) pakete.push(liste.slice(i, i + groesse).map(id => `wd:${id}`).join(" "));
  const arbeite = async () => {
    for (let paket; (paket = pakete.shift());) for (const zeile of await frage(baue(paket))) zeilen.push(zeile);
  };
  await Promise.all([arbeite(), arbeite(), arbeite()]);
  return zeilen;
}
