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
    await page.getByRole("combobox", { name: "Ort, Landkreis oder Spieler" }).fill("ham");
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
  await page.getByRole("combobox", { name: "Ort, Landkreis oder Spieler" }).fill("pulh");
  await page.getByRole("option", { name: /Pulheim/ }).click();
  await expect(page.locator("#region")).toHaveText("Rhein-Erft-Kreis");
  await expect(page.locator("#ortsinfo")).toContainText("Pulheim selbst");
  await expect(page.locator("#spieler li").filter({ hasText: "Florian Wirtz" })).toBeVisible();
});

test("lässt sich mit der Tastatur bedienen", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#quellen li").first()).toBeAttached();
  await page.getByRole("combobox", { name: "Ort, Landkreis oder Spieler" }).fill("toni kroos");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page.locator("#region")).toHaveText("Landkreis Vorpommern-Greifswald");
  await expect(page.locator("#spieler li").first()).toContainText("Toni Kroos");
  await expect(page.getByRole("listbox")).toBeHidden();
});

test("meldet, wenn nichts gefunden wird", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#quellen li").first()).toBeAttached();
  await page.getByRole("combobox", { name: "Ort, Landkreis oder Spieler" }).fill("xyzxyz");
  await expect(page.locator("#suchhinweis")).toContainText("Nichts gefunden");
});

test("Karte, Zeitraum, Rangliste und Adresse hängen zusammen", async ({ page }) => {
  await page.goto("/#13003");
  await expect(page.locator("#region")).toHaveText("Rostock");
  await page.getByRole("button", { name: "Region vergrößern" }).click();
  await expect(page.locator("#karte")).toHaveClass(/nah/);
  await page.locator('#karte [data-id="13072"]').dispatchEvent("click");
  await expect(page).toHaveURL(/#13072$/);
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
  await page.getByRole("combobox", { name: "Ort, Landkreis oder Spieler" }).fill("florian wirtz");
  await page.keyboard.press("Enter");
  await expect(page.locator("#spieler li").first()).toContainText("Florian Wirtz");
  await expect(page.locator("#filterstand")).toContainText("Filter zurückgesetzt");
  await expect(page.getByLabel("Titel")).toHaveValue("");
});

test("einzelne Treffer in großen Städten stehen nicht als 0,0 da", async ({ page }) => {
  await page.goto("/#11000&verein=fc-bayern-munchen&titel=w");
  await expect(page.locator("#anzahl")).toHaveText("1 Profi");
  await expect(page.locator("#einordnung")).toContainText("Unter 0,1 je 100.000 Einwohner");
});
