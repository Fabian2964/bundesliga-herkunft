import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Allgemeine Prüfungen, gelten für jede Themenseite.
for (const farbe of ["light", "dark"]) {
  test(`ist barrierefrei und zeigt keine Fehler (${farbe})`, async ({ page }) => {
    const fehler = [];
    page.on("console", m => m.type() === "error" && fehler.push(m.text()));
    page.on("pageerror", e => fehler.push(e.message));
    await page.emulateMedia({ colorScheme: farbe, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("#quellen li").first()).toBeAttached();
    for (const auf of await page.locator("details > summary").all()) await auf.click();
    await page.getByRole("combobox", { name: "Ort, Verein oder Spieler" }).fill("ham");
    await expect(page.getByRole("option").first()).toBeVisible();
    // Vor axe prüfen: Testwerkzeuge fügen eigene Stile ein, die die Inhaltsrichtlinie in WebKit meldet.
    expect(fehler).toEqual([]);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(" | ")}`)).toEqual([]);
  });

  test(`legt ein Bild ab (${farbe})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: farbe, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("#quellen li").first()).toBeAttached();
    await page.screenshot({ path: `bilder/${info.project.name}-${farbe}.png`, fullPage: true });
  });
}

test("passt auf 320 Pixel Breite", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(page.locator("#quellen li").first()).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("sendet nichts nach außen", async ({ page }) => {
  const fremd = [];
  page.on("request", r => new URL(r.url()).origin !== "http://localhost:8123" && fremd.push(r.url()));
  await page.goto("/");
  await expect(page.locator("#quellen li").first()).toBeAttached();
  expect(fremd).toEqual([]);
});

// Bedienung dieser Seite, von der Eingabe bis zum Ergebnis.
test("findet über den Ort die Profis der Region", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#region")).toHaveText("Frankfurt am Main");
  await page.getByRole("combobox", { name: "Ort, Verein oder Spieler" }).fill("pulh");
  await page.getByRole("option", { name: /Pulheim/ }).click();
  await expect(page.locator("#region")).toHaveText("Rhein-Erft-Kreis");
  await expect(page.locator("#ortsinfo")).toContainText("Pulheim selbst");
  await expect(page.locator("#spieler li").filter({ hasText: "Florian Wirtz" })).toBeVisible();
});

test("lässt sich mit der Tastatur bedienen", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#quellen li").first()).toBeAttached();
  await page.getByRole("combobox", { name: "Ort, Verein oder Spieler" }).fill("toni kroos");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page.locator("#region")).toHaveText("Landkreis Vorpommern-Greifswald");
  await expect(page.locator("#spieler .person").first()).toContainText("Toni Kroos");
  await expect(page.getByRole("listbox")).toBeHidden();
});

test("meldet, wenn nichts gefunden wird", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#quellen li").first()).toBeAttached();
  await page.getByRole("combobox", { name: "Ort, Verein oder Spieler" }).fill("xyzxyz");
  await expect(page.locator("#suchhinweis")).toContainText("Nichts gefunden");
});

test("Karte, Zeitraum, Rangliste und Adresse hängen zusammen", async ({ page }) => {
  await page.goto("/#13003");
  await expect(page.locator("#region")).toHaveText("Rostock");
  await page.getByRole("button", { name: "Region vergrößern" }).click();
  await expect(page.locator("#karte")).toHaveClass(/nah/);
  await page.locator('#karte [data-id="13072"]').dispatchEvent("click");
  await expect(page).toHaveURL(/#13072$/);
  await expect(page.locator("#kartenname")).toHaveText("Landkreis Rostock");
  const vorher = await page.locator("#rang li").first().textContent();
  await page.getByRole("radio", { name: "Nach Anzahl" }).check();
  await expect(page.locator("#rang li").first()).toContainText("Berlin");
  await page.getByLabel("Zeitraum").selectOption("2010");
  await expect(page.locator("#rang-hinweis")).toContainText("seit 2010");
  expect(vorher).not.toContain("Berlin");
  await page.locator("#rang button").first().click();
  await expect(page.locator("#region")).toHaveText("Berlin");
});

test("ein Filter gilt für Region, Karte, Rangliste und Adresse", async ({ page }) => {
  await page.goto("/");
  const zahl = async () => parseInt(await page.locator("#anzahl").textContent());
  await expect(page.locator("#anzahl")).toContainText("Profis");
  const alle = await zahl();
  await page.getByLabel("Zeitraum").selectOption("2000");
  expect(await zahl()).toBeLessThan(alle);
  await expect(page.getByLabel("Von Saison")).toBeHidden();
  await page.getByLabel("Zeitraum").selectOption("eigen");
  await page.getByLabel("Bis Saison").selectOption("1999");
  await expect(page.getByLabel("Von Saison")).toHaveValue("1999");
  await page.getByLabel("Von Saison").selectOption("1990");
  await page.getByLabel("Verein", { exact: true }).selectOption("FC Bayern München");
  await page.getByLabel("Verein", { exact: true }).selectOption("Borussia Dortmund");
  await page.getByLabel("Titel").selectOption("w");
  for (const id of ["#karte-hinweis", "#rang-hinweis"]) await expect(page.locator(id)).toContainText("von 1990/91 bis 1999/2000, FC Bayern München oder Borussia Dortmund, Weltmeister");
  const adresse = /#06412&zeit=1990-1999&verein=fc-bayern-munchen,borussia-dortmund&titel=w$/, stand = await page.locator("#filterstand").textContent();
  await expect(page).toHaveURL(adresse);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(v => v.id)).toEqual([]);
  await page.setViewportSize({ width: 320, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.reload();
  await expect(page.locator("#filterstand")).toHaveText(stand);
  await page.getByRole("button", { name: "Borussia Dortmund entfernen" }).click();
  await expect(page).toHaveURL(/verein=fc-bayern-munchen&/);
  await page.getByRole("button", { name: "Zurücksetzen" }).click();
  await expect(page).toHaveURL(/#06412$/);
  expect(await zahl()).toBe(alle);
});

test("ein gesuchter Spieler ist trotz Filter zu sehen", async ({ page }) => {
  await page.goto("/#06412&titel=w");
  await expect(page.locator("#filterstand")).toContainText("Profis in ganz Deutschland");
  await page.getByRole("combobox", { name: "Ort, Verein oder Spieler" }).fill("florian wirtz");
  await page.keyboard.press("Enter");
  await expect(page.locator("#spieler .person").first()).toContainText("Florian Wirtz");
  await expect(page.locator("#filterstand")).toContainText("Filter zurückgesetzt");
  await expect(page.getByLabel("Titel")).toHaveValue("");
});

test("einzelne Treffer in großen Städten stehen nicht als 0,0 da", async ({ page }) => {
  await page.goto("/#11000&verein=fc-bayern-munchen&titel=w");
  await expect(page.locator("#anzahl")).toHaveText("1 Profi");
  await expect(page.locator("#einordnung")).toContainText("Unter 0,1 je 100.000 Einwohner");
});

const suchfeld = page => page.getByRole("combobox", { name: "Ort, Verein oder Spieler" });
const bereit = page => expect(page.locator("#quellen li").first()).toBeAttached();
const namen = page => page.locator("#spieler .person b").allTextContents();

test("Spieler lassen sich sortieren und aufklappen", async ({ page }) => {
  await page.goto("/#05315");
  await bereit(page);
  const abc = await namen(page), nach = n => n.split(" ").at(-1);
  expect(abc.map(nach)).toEqual(abc.map(nach).sort((a, b) => a.localeCompare(b, "de")));
  await page.getByLabel("Spieler sortieren nach").selectOption("jahrgang");
  const jahre = (await page.locator("#spieler .person").allTextContents()).map(t => Number(t.match(/Jahrgang (\d{4})/)[1]));
  expect(jahre).toEqual([...jahre].sort((a, b) => b - a));
  await page.getByLabel("Spieler sortieren nach").selectOption("saisons");
  const horn = page.locator("#spieler > li").filter({ hasText: "Timo Horn" });
  await expect(horn.locator(".stationen")).toBeHidden();
  await horn.getByRole("button").click();
  await expect(horn.locator(".stationen li")).toHaveCount(4);
  await page.reload();
  await expect(page.getByLabel("Spieler sortieren nach")).toHaveValue("saisons");
  await page.locator("#mehr").click();
  await expect(page.locator("#mehr")).toBeHidden();
  await expect(page.locator("#spieler .person").nth(6)).toBeFocused();
});

test("Suche kennt Vereine, Länder und Tippfehler", async ({ page }) => {
  await page.goto("/");
  await bereit(page);
  await suchfeld(page).fill("BVB");
  await page.keyboard.press("Enter");
  await expect(page.locator("#region")).toHaveText("Deutschland");
  await expect(page).toHaveURL(/#de&verein=borussia-dortmund$/);
  await expect(page.getByLabel("Verein", { exact: true }).locator("option").first()).toHaveText("Borussia Dortmund");
  await page.getByRole("button", { name: "Zurücksetzen" }).click();
  await suchfeld(page).fill("Bayern");
  await page.keyboard.press("Enter");
  await expect(page.locator("#region")).toHaveText("Bayern");
  await expect(page.locator("#einordnung")).toContainText("von 16 Bundesländern");
  await expect(page.locator("#nachbarn")).toBeHidden();
  await suchfeld(page).fill("Frankfrut");
  await expect(page.locator("#suchhinweis")).toContainText("Meinten Sie");
  await page.keyboard.press("Enter");
  await expect(page.locator("#region")).toHaveText("Frankfurt am Main");
  await suchfeld(page).fill("50667");
  await expect(page.locator("#suchhinweis")).toContainText("Postleitzahlen");
});

test("merkt sich Region und Geburtsjahr, der Link nur Ort und Spieler", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#ortsinfo")).toContainText("Beispiel");
  await suchfeld(page).fill("pulheim");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#05362&ort=Pulheim$/);
  await page.getByLabel("Ihr Geburtsjahr").fill("2003");
  await expect(page.locator("#jahrgang-hinweis")).toContainText("Jahrgang 2003");
  await expect(page.locator("#gleichalt .person").first()).toContainText("Jahrgang 2003");
  await page.goto("about:blank");
  await page.goto("/");
  await expect(page.locator("#region")).toHaveText("Rhein-Erft-Kreis");
  await expect(page.locator("#ortsinfo")).toContainText("Pulheim selbst");
  await expect(page.getByLabel("Ihr Geburtsjahr")).toHaveValue("2003");
  await suchfeld(page).fill("florian wirtz");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/spieler=Q\d+$/);
  expect(page.url()).not.toContain("2003");
  await page.reload();
  await expect(page.locator("#spieler .person").first()).toContainText("Florian Wirtz");
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(v => v.id)).toEqual([]);
});

test("Teilen reicht den Link weiter", async ({ page }) => {
  await page.addInitScript(() => { navigator.share = async daten => { window.geteilt = daten; }; });
  await page.goto("/");
  await bereit(page);
  await page.getByRole("button", { name: "Ergebnis teilen" }).click();
  const daten = await page.evaluate(() => window.geteilt);
  expect(daten.url).toMatch(/#06412$/);
  expect(daten.text).toMatch(/^Frankfurt am Main: \d+ Profis in der Bundesliga, seit 1963\.$/);
});

test("Standort wählt den Kreis", async ({ page, context }) => {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ latitude: 48.1372, longitude: 11.5755 });
  await page.goto("/");
  await bereit(page);
  await page.getByRole("button", { name: "Meinen Standort verwenden" }).click();
  await expect(page.locator("#region")).toHaveText("München");
  await context.setGeolocation({ latitude: 48.2082, longitude: 16.3738 });
  await page.reload();
  await page.getByRole("button", { name: "Meinen Standort verwenden" }).click();
  await expect(page.locator("#suchhinweis")).toContainText("außerhalb Deutschlands");
});

test("nach dem Tippen bleibt die Karte stehen und zeigt das Ergebnis", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/#05315");
  await bereit(page);
  await page.locator("#karte").evaluate(k => k.scrollIntoView());
  const oben = () => page.locator("#karte").evaluate(k => Math.round(k.getBoundingClientRect().top)), vorher = await oben();
  await page.locator('#karte [data-id="16069"]').dispatchEvent("click");
  await expect(page.locator("#kartenname")).toHaveText("Landkreis Hildburghausen");
  expect(Math.abs(await oben() - vorher)).toBeLessThanOrEqual(2);
  await page.locator('#karte [data-id="09162"]').dispatchEvent("click");
  await page.getByRole("button", { name: "Spieler ansehen" }).click();
  await expect(page.locator("#region")).toBeInViewport();
});
