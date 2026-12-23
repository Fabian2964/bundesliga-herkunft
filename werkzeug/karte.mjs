// Erzeugt docs/daten/karte.json aus den amtlichen Kreisgrenzen (VG250). Von Hand, einmal im Jahr
// nach dem Gebietsstand vom 1. Januar oder wenn die Tests einen neuen Kreis melden: npm run karte
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { hole, speichere } from "./holen.mjs";
import { umrisse } from "./umriss.mjs";

const ordner = fileURLToPath(new URL("../docs/daten/", import.meta.url));
const DIENST = "https://sgx.geodatenzentrum.de/wfs_vg250?service=WFS&version=2.0.0&request=GetFeature&typeNames=vg250:vg250_krs&srsName=EPSG:25832&outputFormat=application/json";

const { features } = await (await hole(DIENST)).json();
const kreise = new Map();
let stand = "";
for (const { properties: p, geometry } of features) {
  if (Number(p.gf) !== 4) continue; // 4: Landfläche, sonst Küstengewässer und Bodensee
  kreise.set(p.ags, [...(kreise.get(p.ags) ?? []), geometry]);
  if (String(p.wsk ?? "").slice(0, 10) > stand) stand = String(p.wsk).slice(0, 10); // letzte rechtliche Änderung
}
const soll = JSON.parse(await readFile(new URL("../docs/daten/kreise.json", import.meta.url), "utf8")).map(k => k.id);
const fehlend = soll.filter(id => !kreise.has(id)), fremd = [...kreise.keys()].filter(id => !soll.includes(id));
if (fehlend.length || fremd.length) throw new Error(`Kreise passen nicht: es fehlen ${fehlend}, unbekannt ${fremd}`);
const eintraege = umrisse(kreise);
await speichere(ordner, { quelle: "vg250", datei: "karte.json", stand, eintraege });
console.log(`karte.json: ${eintraege.length} Kreise, letzte Gebietsänderung ${stand}`);
