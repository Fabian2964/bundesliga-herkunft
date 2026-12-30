# Welche Bundesliga-Profis kommen aus meiner Region?

Ort, Landkreis, Bundesland, Verein oder Spieler eingeben und sehen, welche Bundesliga-Profis dort geboren sind, seit 1963. Statische Seite in `docs/`, alle Eingaben bleiben im Browser. Region, Sortierung und Geburtsjahr merkt sich die Seite im `localStorage`, der Standort wird im Browser auf die Karte umgerechnet. Geteilte Links enthalten Region, Ort, Spieler und Filter, aber nie das Geburtsjahr.

## Daten

Quellen mit Lizenz, Stand und zulässigem Alter stehen in `docs/daten/quellen.json`. Die Seite zeigt sie an.

| Datei | Inhalt | Quelle |
|---|---|---|
| `spieler.json` | in Deutschland geborene Spieler mit Geburtsort, Kreis und Vereinen | Wikidata |
| `umfang.json` | Zahl aller Spieler, je Saison, ohne Geburtsort | Wikidata |
| `kreise.json`, `gemeinden.json` | Kreise mit Einwohnern, alle Gemeinden | Destatis, Gemeindeverzeichnis |
| `karte.json` | vereinfachte Kreisgrenzen | BKG, VG250 |

Eine Saison trägt das Jahr ihres Beginns, 2026 steht für 2026/27. In `vereine` stehen erste und letzte Saison.

### So entsteht der Kader

Wikidata nennt für jede Bundesliga-Saison die Vereine und für jeden Spieler die Vereinsstationen. `werkzeug/kader.mjs` verbindet beides:

- Beginn im Jahr a und Ende im Jahr e zählt als Kader der Saisons a bis e-1. Meist stehen nur Jahre da, Abweichungen um eine Saison sind möglich.
- Beginn und Ende im selben Jahr zählt nur, wenn der Verein in beiden angrenzenden Saisons erstklassig war.
- Fehlt das Ende, gilt der Beginn beim nächsten Verein. Sonst zählt die Station nur bis heute, wenn ihr Beginn oder ihr Datenstand (P585) in dieser oder der vorigen Saison liegt. In allen übrigen Fällen zählt sie bis zum letzten belegten Jahr, mindestens die erste Saison. In `vereine` steht dann als viertes Feld eine 1, die Seite schreibt „ab 2012“.
- Stationen mit null Einsätzen zählen nicht. Fehlt die Einsatzzahl, zählt die Station trotzdem, außer der Spieler war zu Beginn jünger als 17.

Der Kreis kommt aus dem Gemeindeschlüssel des Geburtsorts oder des übergeordneten Gebiets, sonst aus der nächstgelegenen Gemeinde (höchstens 5 Kilometer).

### Titel

`titel` enthält je Spieler die Buchstaben w (Weltmeister), c (Champions League und Landesmeisterpokal), m (Deutscher Meister seit 1963/64). Weltmeister stehen fest in `werkzeug/weltmeister.mjs`, bei einem neuen Titel dort ergänzen. Die übrigen ergeben sich aus dem Sieger einer Saison laut Wikidata und dem Kader dieser Saison, bei der Champions League auch mit Stationen im Ausland. Wer mitten in der Titelsaison wechselte, kann falsch zugeordnet sein.

### Bekannte Lücken

- Bei Spielern bis in die achtziger Jahre fehlt öfter der Geburtsort (Zahl in `umfang.json`).
- Kader seit etwa 2015 sind unvollständig, die laufende Saison am stärksten (Zahlen je Saison in `umfang.json`). Vielen Stationen fehlt das Ende, auch bei aktiven Spielern wie Christian Günter oder Oliver Baumann. Aussagen stützen sich deshalb auf Jahrzehnte, nicht auf die laufende Saison.
- Stationen ohne Anfangsjahr fehlen.
- West-Berlin und Ost-Berlin zählen zu Berlin. Steht als Geburtsort nur „Bundesrepublik Deutschland“ oder „DDR“, fehlt der Spieler.
- Spieler ohne Einsatz können enthalten sein.

### Aktualisieren

Die automatische Aktualisierung (`aktualisieren.yml`) ist seit Dezember 2026 auf Fabians Wunsch in GitHub abgeschaltet. Von Hand geht es mit `npm run daten`. Eingeschaltet lädt GitHub Spieler und Einwohner jeden Dienstag. Der Lauf bricht ab, wenn eine Saison bis 2020/21 weniger als 180 oder eine spätere weniger als 40 Spieler hat, bis 2020/21 ein Verein fast ohne Spieler ist, Vereine fehlen oder mehr als ein Zehntel der Einträge wegfällt. Ändern sich Kreise zum Jahreswechsel, schlägt ein Test fehl. Dann `npm run karte` ausführen und, falls der Test zum Standort fehlschlägt, `WEST`, `NORD` und `MASS` in `docs/rechnen.js` anpassen. Die Kreisgrenzen aktualisiert GitHub nicht selbst.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm start` | Vorschau unter http://localhost:8123 |
| `npm run daten` | Spieler und Gemeinden laden, etwa zwei Minuten |
| `npm run karte` | Kreisgrenzen neu erzeugen |
| `npm test` | Rechenkern, Kaderregeln und Daten testen |
| `npm run pruefen` | zeigt, was für den Entwurf noch fehlt |
| `npm run pruefen:veroeffentlichen` | zeigt, was vor der Veröffentlichung noch fehlt |
| `npm run test:e2e` | Bedienung und Barrierefreiheit, legt Bilder in `bilder/` ab |

## Grenzen

Der Geburtsort ist nicht der Heimatverein. Städte mit Geburtsklinik liegen je Einwohner vorn, das Umland zurück. Die Einwohnerzahlen sind die heutigen, auch für Spieler früherer Jahrzehnte.

## Später

- Nähe zu Nachwuchsleistungszentren
- Ranglisten für Nationalspieler, Torjäger, Torhüter
- Quiz zum Geburtsort
- zweite Liga und Frauen-Bundesliga

## Veröffentlichen

Erst wenn `freigabe` in `projekt.json` gesetzt ist, etwa `{ "von": "Fabian", "am": "2027-01-15" }`, stellt GitHub die Seite online. Diesen Eintrag gibt es nur nach Fabians ausdrücklichem Ja.
