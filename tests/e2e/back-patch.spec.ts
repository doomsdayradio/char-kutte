import { expect, test } from "@playwright/test";
import { decodeDesign } from "../../src/lib/codec";
import { EXTRA_TYPES, ITEM_NAMES } from "../../src/lib/design";

test("centered back patch can be replaced and all decorations can be shared", async ({ page }) => {
  test.setTimeout(180000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/editor#cafe");
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  const front = await page.locator(".kutte-renderer canvas").screenshot();
  await page.getByRole("button", { name: "Hinten", exact: true }).click();
  await expect.poll(async () => (await page.locator(".kutte-renderer canvas").screenshot()).equals(front)).toBe(false);
  await page.getByRole("combobox", { name: "Objekt auswählen" }).selectOption("seed-main");
  await expect(page.getByRole("slider", { name: "Horizontal", exact: true })).toBeDisabled();
  await expect(page.getByRole("slider", { name: "Größe", exact: true })).toHaveValue("1.35");
  await page.getByRole("textbox", { name: "Patch-Motiv" }).fill("MEIN MAIN PATCH");
  await page.getByRole("slider", { name: "Größe", exact: true }).fill("1.5");
  for (const kind of EXTRA_TYPES) {
    await page.getByRole("button", { name: "Deko hinzufügen", exact: true }).click();
    await page.getByRole("button", { name: ITEM_NAMES[kind], exact: true }).click();
  }
  await page.getByRole("button", { name: /DEINE KUTTE TEILEN/ }).click();
  const url = await page.getByLabel("Dein unveränderlicher Link").inputValue();
  const design = decodeDesign(new URL(url).hash.slice(1));
  expect(design.items.find((item) => item.kind === "patch" && item.main)).toMatchObject({ side: "back", x: 0, scale: 1.5, label: "MEIN MAIN PATCH" });
  for (const kind of EXTRA_TYPES) expect(design.items.some((item) => item.kind === kind)).toBe(true);
  await page.goto(`/editor#${new URL(url).hash.slice(1)}`);
  await page.getByRole("combobox", { name: "Objekt auswählen" }).selectOption("seed-main");
  await expect(page.getByRole("textbox", { name: "Patch-Motiv" })).toHaveValue("MEIN MAIN PATCH");
  await page.getByRole("combobox", { name: "Objekt auswählen" }).selectOption("seed-front-0--1");
  await page.getByRole("button", { name: "Als Rücken-Hauptpatch setzen" }).click();
  await expect(page.getByRole("button", { name: "Hinten", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: /DEINE KUTTE TEILEN/ }).click();
  const replaced = decodeDesign(new URL(await page.getByLabel("Dein unveränderlicher Link").inputValue()).hash.slice(1));
  expect(replaced.items.filter((item) => item.kind === "patch" && item.main)).toHaveLength(1);
  expect(replaced.items.find((item) => item.id === "seed-front-0--1")).toMatchObject({ main: true, side: "back", x: 0 });
  await expect(page.locator("main [role=alert]")).toHaveCount(0);
});
