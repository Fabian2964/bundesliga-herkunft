// Liest ein Tabellenblatt aus einer Excel-Datei, ohne Bibliothek. Reicht für die Dateien von Destatis.
import { inflateRawSync } from "node:zlib";

function dateien(puffer) {
  const ende = puffer.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (ende < 0) throw new Error("Keine Excel-Datei");
  const inhalt = new Map();
  let ort = puffer.readUInt32LE(ende + 16);
  for (let i = puffer.readUInt16LE(ende + 10); i > 0; i--) {
    const [art, laenge] = [puffer.readUInt16LE(ort + 10), puffer.readUInt32LE(ort + 20)];
    const [n, m, k] = [28, 30, 32].map(o => puffer.readUInt16LE(ort + o));
    const kopf = puffer.readUInt32LE(ort + 42);
    const start = kopf + 30 + puffer.readUInt16LE(kopf + 26) + puffer.readUInt16LE(kopf + 28);
    const roh = puffer.subarray(start, start + laenge);
    inhalt.set(puffer.toString("utf8", ort + 46, ort + 46 + n), () => (art ? inflateRawSync(roh) : roh).toString("utf8"));
    ort += 46 + n + m + k;
  }
  return inhalt;
}

const ZEICHEN = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const klartext = t => t.replace(/&(#x?[\da-f]+|\w+);/gi, (_, z) => z[0] !== "#" ? ZEICHEN[z] ?? "" : String.fromCodePoint(z[1] === "x" ? parseInt(z.slice(2), 16) : Number(z.slice(1))));
const texte = xml => [...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map(t => klartext(t[1])).join("");
const spalte = bezug => [...bezug.replace(/\d+/, "")].reduce((n, z) => n * 26 + z.charCodeAt(0) - 64, 0) - 1;

// nummer: Blatt ab 1. Liefert Zeilen als Listen von Texten.
export function blatt(puffer, nummer) {
  const inhalt = dateien(puffer);
  const gemeinsam = [...(inhalt.get("xl/sharedStrings.xml")?.() ?? "").matchAll(/<si>(.*?)<\/si>/gs)].map(s => texte(s[1]));
  const xml = inhalt.get(`xl/worksheets/sheet${nummer}.xml`)?.();
  if (!xml) throw new Error(`Blatt ${nummer} fehlt`);
  return [...xml.matchAll(/<row\b[^>]*>(.*?)<\/row>/gs)].map(([, zeile]) => {
    const felder = [];
    for (const [, kopf, rumpf] of zeile.matchAll(/<c\b([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
      const wert = /<v>([^<]*)<\/v>/.exec(rumpf ?? "")?.[1] ?? "";
      const art = /\bt="(\w+)"/.exec(kopf)?.[1];
      felder[spalte(/\br="([A-Z]+\d+)"/.exec(kopf)[1])] = art === "s" ? gemeinsam[Number(wert)] : art === "inlineStr" ? texte(rumpf) : klartext(wert);
    }
    return Array.from(felder, f => f ?? "");
  });
}
