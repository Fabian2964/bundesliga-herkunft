// Macht aus Kreisgrenzen kleine SVG-Pfade. Jede Grenze zwischen zwei Kreisen wird genau einmal
// vereinfacht, deshalb passen Nachbarn auch danach lückenlos aneinander.
export const BREITE = 640;
const TOLERANZ = 0.45, KLEINSTE = 0.6; // in Einheiten der Karte, eine Einheit ist rund ein Kilometer

const ringe = g => g.type === "Polygon" ? g.coordinates : g.type === "MultiPolygon" ? g.coordinates.flat() : [];
const flaeche = r => Math.abs(r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0) / 2);
const gleich = (p, q) => p[0] === q[0] && p[1] === q[1];

// Douglas-Peucker: lässt Punkte weg, die weniger als die Toleranz neben der Linie liegen.
function vereinfache(linie) {
  const behalten = new Set([0, linie.length - 1]), offen = [[0, linie.length - 1]];
  while (offen.length) {
    const [a, b] = offen.pop(), [ax, ay] = linie[a], [dx, dy] = [linie[b][0] - ax, linie[b][1] - ay], l = Math.hypot(dx, dy);
    let weit = TOLERANZ, wo = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [linie[i][0] - ax, linie[i][1] - ay];
      const abstand = l ? Math.abs(px * dy - py * dx) / l : Math.hypot(px, py);
      if (abstand > weit) [weit, wo] = [abstand, i];
    }
    if (wo > 0) { behalten.add(wo); offen.push([a, wo], [wo, b]); }
  }
  return linie.filter((_, i) => behalten.has(i));
}

// kreise: Map Schlüssel → Liste von GeoJSON-Geometrien in Metern.
export function umrisse(kreise) {
  const punkte = [...kreise.values()].flat().flatMap(g => ringe(g).flat());
  let [x0, x1, y1] = [Infinity, -Infinity, -Infinity];
  for (const [x, y] of punkte) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const mass = BREITE / (x1 - x0), rund = n => Math.round(n * 100) / 100;
  const alle = [...kreise].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, geometrien]) => ({
    id,
    ringe: geometrien.flatMap(ringe).map(r => r.map(([x, y]) => [rund((x - x0) * mass), rund((y1 - y) * mass)])
      .filter((p, i, l) => i === 0 || !gleich(p, l[i - 1])).slice(0, -1)).filter(r => r.length > 2),
  }));

  // Knoten sind Punkte, an denen mehr als zwei Linien zusammenkommen.
  const nachbarn = new Map();
  for (const { ringe: liste } of alle) for (const r of liste) r.forEach((p, i) => {
    const menge = nachbarn.get(String(p)) ?? new Set();
    nachbarn.set(String(p), menge.add(String(r[(i + 1) % r.length])).add(String(r.at(i - 1))));
  });
  const fertig = new Map();
  const teil = linie => {
    const hin = linie.join(" "), her = [...linie].reverse().join(" "), vorwaerts = hin <= her, name = vorwaerts ? hin : her;
    if (!fertig.has(name)) fertig.set(name, vereinfache(vorwaerts ? linie : [...linie].reverse()));
    return vorwaerts ? fertig.get(name) : [...fertig.get(name)].reverse();
  };
  const kleiner = r => {
    let knoten = r.flatMap((p, i) => nachbarn.get(String(p)).size > 2 ? [i] : []);
    if (knoten.length < 2) {
      // Insel oder Enklave: an zwei festen, für beide Seiten gleichen Punkten teilen.
      const erste = knoten[0] ?? r.reduce((b, p, i) => (p[0] < r[b][0] || (p[0] === r[b][0] && p[1] < r[b][1]) ? i : b), 0);
      const weg = p => Math.hypot(p[0] - r[erste][0], p[1] - r[erste][1]);
      knoten = [erste, r.reduce((b, p, i) => (weg(p) > weg(r[b]) || (weg(p) === weg(r[b]) && String(p) < String(r[b])) ? i : b), erste)].sort((a, b) => a - b);
    }
    return knoten.flatMap((a, n) => {
      const b = knoten[(n + 1) % knoten.length], laenge = (b - a + r.length) % r.length || r.length;
      return teil(Array.from({ length: laenge + 1 }, (_, i) => r[(a + i) % r.length])).slice(0, -1);
    });
  };

  return alle.map(({ id, ringe: liste }) => {
    const zehntel = liste.map(r => kleiner(r).map(p => p.map(n => Math.round(n * 10))).filter((p, i, l) => !gleich(p, l.at(i - 1)))).filter(r => r.length > 2);
    const gross = zehntel.filter(r => flaeche(r) / 100 >= KLEINSTE);
    const gezeigt = gross.length ? gross : zehntel;
    if (!gezeigt.length) throw new Error(`Kreis ${id}: kein Umriss`);
    const groesster = gezeigt.reduce((a, b) => (flaeche(b) > flaeche(a) ? b : a));
    const grenzen = i => [Math.min(...groesster.map(p => p[i])), Math.max(...groesster.map(p => p[i]))];
    const mitte = [0, 1].map(i => Math.round((grenzen(i)[0] + grenzen(i)[1]) / 20));
    const pfad = gezeigt.map(r => r.map(([x, y], i) => i === 0 ? `M${x / 10} ${y / 10}l` : `${(x - r[i - 1][0]) / 10} ${(y - r[i - 1][1]) / 10}`).join(" ").replace("l ", "l") + "z").join("");
    return { id, mitte, unten: Math.ceil(Math.max(...gezeigt.flat().map(p => p[1])) / 10), pfad };
  });
}
