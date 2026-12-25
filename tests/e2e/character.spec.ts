import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { decodeDesign, encodeDesign, MAGIC } from "../../src/lib/codec";
import type { Patch } from "../../src/lib/design";
import { CREW_NAMES, generateDesign, ZONE_NAMES } from "../../src/lib/seed";

function hex(page: Page) { return new URL(page.url()).hash.slice(1); }
function design(page: Page) { return decodeDesign(hex(page)); }

async function openEditor(page: Page, hash = "") {
  await page.goto(`/editor${hash ? `#${hash}` : ""}`);
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await expect.poll(() => hex(page).startsWith(MAGIC)).toBe(true);
}

async function addTextPatch(page: Page, text: string) {
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.getByLabel("Oder deine eigenen Worte").fill(text);
  await page.getByRole("button", { name: "Text-Patch hinzufügen" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: "reduce" }); });

test("wear and rocker shapes are stored in the live hex", async ({ page }) => {
  test.setTimeout(180000);
  await openEditor(page);
  expect(design(page)).toMatchObject({ version: 4, wear: 1, items: [] });
  await page.getByRole("slider", { name: "Spuren" }).fill("3");
  await expect.poll(() => design(page).wear).toBe(3);
  await expect(page.locator(".wear-setting")).toContainText("Ödland");

  await page.getByRole("button", { name: "Hinten", exact: true }).click();
  await addTextPatch(page, "ROSTKRÄHEN");
  await page.getByRole("button", { name: "Bogen oben", exact: true }).click();
  await expect.poll(() => design(page).items[0]).toMatchObject({ label: "ROSTKRÄHEN", side: "back", shape: "rocker-top", x: 0, y: 0.6, scale: 1.5 });
  await expect(page.getByRole("button", { name: "Bogen oben", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Als Rücken-Hauptpatch setzen" })).toHaveCount(0);
  await expect(page.locator("#item-select option:checked")).toHaveText("Hinten · ⌒ ROSTKRÄHEN");
  await page.getByRole("button", { name: "Bogen unten", exact: true }).click();
  await expect.poll(() => design(page).items[0]).toMatchObject({ shape: "rocker-bottom", y: -0.95 });
  await page.getByRole("button", { name: "Rechteck", exact: true }).click();
  await expect.poll(() => design(page).items[0]).not.toHaveProperty("shape");
  expect(design(page).items[0].scale).toBeLessThanOrEqual(0.85);
  await expect(page.getByRole("button", { name: "Als Rücken-Hauptpatch setzen" })).toBeVisible();
});

test("older links stay byte-exact until the first edit stores version 4", async ({ page }) => {
  test.setTimeout(180000);
  const legacy = generateDesign("cafe");
  await openEditor(page, encodeDesign(legacy));
  expect(hex(page)).toBe(encodeDesign(legacy));
  await expect(page.locator(".wear-setting")).toContainText("Getragen");
  await page.getByRole("slider", { name: "Spuren" }).fill("2");
  await expect.poll(() => design(page).version).toBe(4);
  expect(design(page)).toMatchObject({ wear: 2, seed: legacy.seed, material: legacy.material });
  expect(design(page).items).toEqual(legacy.items);
});

test("undo and redo walk the live hex without new history entries", async ({ page }) => {
  test.setTimeout(180000);
  await openEditor(page);
  const historyLength = await page.evaluate(() => history.length);
  const undo = page.getByRole("button", { name: "Rückgängig", exact: true });
  const redo = page.getByRole("button", { name: "Wiederholen", exact: true });
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  const empty = hex(page);
  await page.getByRole("button", { name: /^Leder/ }).click();
  await expect.poll(() => hex(page)).not.toBe(empty);
  const leather = hex(page);
  await addTextPatch(page, "FUNKSTILLE");
  await expect.poll(() => design(page).items).toHaveLength(1);
  const added = hex(page);
  const motif = page.getByRole("textbox", { name: "Patch-Motiv" });
  await motif.press("End");
  await motif.pressSequentially(" 9", { delay: 30 });
  await expect.poll(() => design(page).items[0]).toMatchObject({ label: "FUNKSTILLE 9" });
  const typed = hex(page);

  await undo.click();
  await expect.poll(() => hex(page)).toBe(added);
  await expect(motif).toHaveValue("FUNKSTILLE");
  await undo.click();
  await expect.poll(() => hex(page)).toBe(leather);
  await expect(page.locator("#item-select option")).toHaveCount(1);
  await redo.click();
  await expect.poll(() => hex(page)).toBe(added);
  await page.keyboard.press("Control+Shift+Z");
  await expect.poll(() => hex(page)).toBe(typed);
  await expect(redo).toBeDisabled();
  await page.keyboard.press("Control+Z");
  await expect.poll(() => hex(page)).toBe(added);
  await expect(redo).toBeEnabled();

  await page.getByRole("button", { name: /^Jeans/ }).click();
  await expect.poll(() => design(page).material).toBe("denim");
  await expect(redo).toBeDisabled();
  expect(await page.evaluate(() => history.length)).toBe(historyLength);
});

test("dice rolls a whole character that one undo takes back", async ({ page }) => {
  test.setTimeout(180000);
  await openEditor(page);
  const empty = hex(page);
  await page.getByRole("button", { name: "Würfeln", exact: true }).click();
  await expect.poll(() => hex(page)).not.toBe(empty);
  const rolled = design(page);
  expect(rolled.version).toBe(4);
  expect(rolled.wear).toBeGreaterThanOrEqual(1);
  const crew = rolled.items.find((item): item is Patch => item.kind === "patch" && item.shape === "rocker-top");
  const zone = rolled.items.find((item): item is Patch => item.kind === "patch" && item.shape === "rocker-bottom");
  expect(CREW_NAMES).toContain(crew?.label);
  expect(ZONE_NAMES).toContain(zone?.label);
  await expect(page.locator("#item-select option")).toHaveCount(rolled.items.length + 1);
  await page.getByRole("button", { name: "Rückgängig", exact: true }).click();
  await expect.poll(() => hex(page)).toBe(empty);
  await expect(page.locator("#item-select option")).toHaveCount(1);
});

test("the share popup saves the current Kutte as an opaque PNG", async ({ page }) => {
  test.setTimeout(180000);
  await openEditor(page);
  await page.getByRole("button", { name: "Würfeln", exact: true }).click();
  await page.getByRole("button", { name: "DEINE KUTTE TEILEN" }).click();
  const dialog = page.getByRole("dialog", { name: "Teilen" });
  await expect(dialog).toBeVisible();
  const downloading = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Bild speichern" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe("kutte.png");
  const bytes = await readFile(await download.path());
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const image = await page.evaluate(async (data) => {
    const source = new Image();
    source.src = `data:image/png;base64,${data}`;
    await source.decode();
    const canvas = document.createElement("canvas");
    canvas.width = source.width; canvas.height = source.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(source, 0, 0);
    const alpha = (x: number, y: number) => context.getImageData(x, y, 1, 1).data[3];
    return { width: source.width, corners: [alpha(0, 0), alpha(source.width - 1, source.height - 1)] };
  }, bytes.toString("base64"));
  expect(image.width).toBeGreaterThan(100);
  expect(image.corners).toEqual([255, 255]);
  await expect(dialog.getByRole("button", { name: "Bild speichern" })).toBeEnabled();
});
