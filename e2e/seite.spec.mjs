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
    await page.getByRole("combobox").fill("ham");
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
  await page.getByRole("combobox").fill("pulh");
  await page.getByRole("option", { name: /Pulheim/ }).click();
  await expect(page.locator("#region")).toHaveText("Rhein-Erft-Kreis");
  await expect(page.locator("#ortsinfo")).toContainText("Pulheim selbst");
  await expect(page.locator("#spieler li").filter({ hasText: "Florian Wirtz" })).toBeVisible();
});

test("lässt sich mit der Tastatur bedienen", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#quellen li").first()).toBeAttached();
  await page.getByRole("combobox").fill("toni kroos");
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
  await page.getByRole("combobox").fill("xyzxyz");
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
  await page.getByRole("radio", { name: "Seit 2015" }).check();
  await expect(page.locator("#rang-hinweis")).toContainText("seit 2015");
  expect(vorher).not.toContain("Berlin");
  await page.locator("#rang button").first().click();
  await expect(page.locator("#region")).toHaveText("Berlin");
});
