// Liest das Gemeindeverzeichnis von Destatis: Kreise mit Einwohnern und alle Gemeinden.
const STAEDTISCH = new Set(["41", "42"]); // Textkennzeichen: kreisfreie Stadt, Stadtkreis
const ganz = text => Math.round(Number(text || 0));
const grad = text => Number(String(text).replace(",", "."));
// "Flensburg, Stadt" → "Flensburg"
export const ohneZusatz = name => name.split(",")[0].trim();

export function liesGemeinden(zeilen) {
  const kopf = zeilen.find(z => z[0] === "Satzart");
  if (!kopf || !/Regionalschlüssel/.test(kopf[2]) || kopf[7] !== "Gemeindename" || !/Bevölkerung/.test(kopf[9])) throw new Error("Gemeindeverzeichnis: Aufbau hat sich geändert");
  const tag = zeilen.flatMap(z => z.slice(8, 11)).map(t => /(\d\d)\.(\d\d)\.(\d{4})/.exec(t)).find(Boolean);
  if (!tag) throw new Error("Gemeindeverzeichnis: Stichtag der Bevölkerung fehlt");
  const kreise = new Map(), gemeinden = [];
  for (const z of zeilen) {
    const kreis = z.slice(2, 5).join("");
    if (z[0] === "40") kreise.set(kreis, { id: kreis, name: ohneZusatz(z[7]), stadt: STAEDTISCH.has(z[1]), einwohner: 0 });
    if (z[0] !== "60" || !ganz(z[9])) continue;
    if (!kreise.has(kreis)) throw new Error(`Gemeinde ${z[7]}: Kreis ${kreis} fehlt`);
    kreise.get(kreis).einwohner += ganz(z[9]);
    gemeinden.push({ name: ohneZusatz(z[7]), kreis, einwohner: ganz(z[9]), laenge: grad(z[14]), breite: grad(z[15]) });
  }
  const summe = [...kreise.values()].reduce((s, k) => s + k.einwohner, 0);
  if (kreise.size < 390 || kreise.size > 410 || summe < 78e6 || summe > 90e6) throw new Error(`Gemeindeverzeichnis: ${kreise.size} Kreise mit ${summe} Einwohnern sind unplausibel`);
  return { stand: `${tag[3]}-${tag[2]}-${tag[1]}`, kreise, gemeinden };
}
