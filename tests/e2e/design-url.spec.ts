import { expect, test, type Page } from "@playwright/test";
import { decodeDesign, encodeDesign, MAGIC } from "../../src/lib/codec";
import { MAX_HEX } from "../../src/lib/design";
import { emptyDesign, generateDesign } from "../../src/lib/seed";

function hex(page: Page) { return new URL(page.url()).hash.slice(1); }
function design(page: Page) { return decodeDesign(hex(page)); }
function noise(length: number, alphabet: string) {
  let state = 123456789;
  return Array.from({ length }, () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return alphabet[(state >>> 16) % alphabet.length];
  }).join("");
}

test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: "reduce" }); });

test("live hex persists edits without remounts, reloads or edit history entries", async ({ page, context }) => {
  test.setTimeout(180000);
  await page.goto("/");
  await expect.poll(() => hex(page).startsWith(MAGIC)).toBe(true);
  expect(design(page)).toMatchObject({ material: "denim", items: [] });
  await expect(page.locator("main button, main a, main input")).toHaveCount(0);

  await page.goto("/editor?preview=1");
  await expect.poll(() => hex(page).startsWith(MAGIC)).toBe(true);
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await page.locator(".kutte-renderer canvas").evaluate((canvas) => { canvas.dataset.liveUrlIdentity = "original"; });
  const historyLength = await page.evaluate(() => history.length);
  const initialHex = hex(page);
  await page.getByRole("button", { name: /^Leder/ }).click();
  expect(hex(page)).not.toBe(initialHex);
  expect(design(page).material).toBe("leather");
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.getByLabel("Oder deine eigenen Worte").fill("FIRST");
  await page.getByRole("button", { name: "Text-Patch hinzufügen" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const id = design(page).items[0].id;
  await expect(page.locator("#item-select")).toHaveValue(id);
  const motif = page.getByRole("textbox", { name: "Patch-Motiv" });
  await motif.fill("");
  const beforeTyping = hex(page);
  await motif.pressSequentially("Über die Küste", { delay: 30 });
  expect(hex(page)).not.toBe(beforeTyping);
  await expect(motif).toHaveValue("Über die Küste");
  await expect(motif).toBeFocused();
  await expect(page.locator("#item-select")).toHaveValue(id);
  await expect(page.locator(".scene-stage")).toHaveClass(/is-placing/);
  await page.getByRole("slider", { name: "Horizontal", exact: true }).fill("0.53");
  await page.getByRole("slider", { name: "Vertikal", exact: true }).fill("-0.2");
  await page.getByRole("slider", { name: "Größe", exact: true }).fill("0.48");
  await page.getByRole("slider", { name: "Drehung", exact: true }).fill("17");
  expect(design(page).items[0]).toMatchObject({ id, label: "Über die Küste", x: 0.53, y: -0.2, scale: 0.48, rotation: 17 });
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("data-live-url-identity", "original");
  expect(new URL(page.url()).search).toBe("?preview=1");
  expect(await page.evaluate(() => history.length)).toBe(historyLength);

  const savedHex = hex(page);
  const savedDesign = design(page);
  await page.reload();
  await expect(page.locator("#item-select option")).toHaveCount(2);
  await expect(page.getByRole("button", { name: /^Leder/ })).toHaveAttribute("aria-pressed", "true");
  expect(hex(page)).toBe(savedHex);
  expect(design(page)).toEqual(savedDesign);
  await page.locator("#item-select").selectOption(id);
  await expect(motif).toHaveValue("Über die Küste");
  await page.getByRole("button", { name: "DEINE KUTTE TEILEN" }).click();
  const shared = await page.getByLabel("Dein unveränderlicher Link").inputValue();
  expect(new URL(shared).hash.slice(1)).toBe(savedHex);
  await page.getByRole("button", { name: "Popup schließen" }).click();
  await motif.fill("CHANGED AGAIN");
  expect(hex(page)).not.toBe(savedHex);

  const visitor = await context.newPage();
  await visitor.emulateMedia({ reducedMotion: "reduce" });
  await visitor.goto(shared);
  await expect(visitor.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  expect(design(visitor)).toEqual(savedDesign);
  await expect(visitor.locator("main button, main a, main input")).toHaveCount(0);
  await visitor.close();
});

test("raw seeds and real hash/back/forward navigation retain their own designs", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/editor#cafe");
  await expect.poll(() => hex(page).startsWith(MAGIC)).toBe(true);
  expect(design(page)).toEqual(generateDesign("cafe"));
  const initial = design(page);
  await page.getByRole("button", { name: initial.material === "denim" ? /^Leder/ : /^Jeans/ }).click();
  const editedHex = hex(page);
  const edited = design(page);
  await page.evaluate(() => { location.hash = "beef"; });
  await expect.poll(() => hex(page)).toBe(encodeDesign(generateDesign("beef")));
  await expect(page.locator("#item-select option")).toHaveCount(generateDesign("beef").items.length + 1);
  const secondHex = hex(page);
  await page.goBack();
  await expect.poll(() => hex(page)).toBe(editedHex);
  await expect(page.getByRole("button", { name: edited.material === "denim" ? /^Jeans/ : /^Leder/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#item-select option")).toHaveCount(edited.items.length + 1);
  expect(design(page)).toEqual(edited);
  await page.goForward();
  await expect.poll(() => hex(page)).toBe(secondHex);
  await expect(page.locator("#item-select option")).toHaveCount(generateDesign("beef").items.length + 1);
  await page.evaluate(() => { location.hash = "zzzz"; });
  await expect(page.locator("main [role=alert]")).toContainText("Hex");
  expect(hex(page)).toBe("zzzz");
  await page.goBack();
  await expect.poll(() => hex(page)).toBe(secondHex);
  await expect(page.locator("#item-select option")).toHaveCount(generateDesign("beef").items.length + 1);
});

test("over-limit edits leave the accepted design and URL intact and prevent draft sharing", async ({ page }) => {
  test.setTimeout(180000);
  const seed = noise(MAX_HEX, "0123456789abcdef");
  const original = emptyDesign();
  const patch = generateDesign("cafe").items.find((item) => item.kind === "patch" && item.side === "front");
  if (!patch || patch.kind !== "patch") throw new Error("The URL-limit fixture needs a front patch.");
  original.items = [{ ...patch, label: "OLD" }];
  let low = 1, high = seed.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    try { encodeDesign({ ...original, seed: seed.slice(0, mid) }); low = mid; }
    catch (error) {
      if (!(error instanceof Error) || !error.message.includes("8192")) throw error;
      high = mid - 1;
    }
  }
  original.seed = seed.slice(0, low);
  const originalHex = encodeDesign(original);
  const oversized = noise(100, "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789");
  expect(() => encodeDesign({ ...original, items: [{ ...patch, label: oversized }] })).toThrow(/8192/);
  await page.goto(`/editor#${originalHex}`);
  await expect(page.locator("#item-select option")).toHaveCount(2);
  await page.locator("#item-select").selectOption(patch.id);
  const motif = page.getByRole("textbox", { name: "Patch-Motiv" });
  await motif.fill(oversized);
  await expect(page.locator(".notice")).toContainText("8192");
  await expect(motif).toHaveValue(oversized);
  await expect(motif).toHaveAttribute("aria-invalid", "true");
  expect(hex(page)).toBe(originalHex);
  expect(design(page)).toEqual(original);
  await expect(page.locator("#item-select option").last()).toContainText("OLD");
  await page.getByRole("button", { name: /^Jeans/ }).click();
  await expect(motif).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator(".notice")).toContainText("Motiv ist noch nicht gespeichert");
  expect(hex(page)).toBe(originalHex);
  await page.getByRole("button", { name: "DEINE KUTTE TEILEN" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".notice")).toContainText("Motiv konnte nicht gespeichert");
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.getByLabel("Oder deine eigenen Worte").fill(oversized);
  await page.getByRole("button", { name: "Text-Patch hinzufügen" }).click();
  await expect(page.getByRole("dialog", { name: "Patch", exact: true })).toBeVisible();
  await expect(page.getByLabel("Oder deine eigenen Worte")).toHaveValue(oversized);
  await expect(page.locator("dialog .notice")).toContainText("8192");
  expect(hex(page)).toBe(originalHex);
  expect(design(page)).toEqual(original);
  await page.getByRole("button", { name: "Popup schließen" }).click();
  await motif.fill("OLD");
  await expect(motif).toHaveAttribute("aria-invalid", "false");
  await expect(page.locator(".notice")).toHaveCount(0);
  await page.getByRole("button", { name: "DEINE KUTTE TEILEN" }).click();
  expect(new URL(await page.getByLabel("Dein unveränderlicher Link").inputValue()).hash.slice(1)).toBe(originalHex);
});

test("browser write failures reject edits and initial URL failures remain visible", async ({ page }) => {
  await page.goto("/editor");
  await expect.poll(() => hex(page).startsWith(MAGIC)).toBe(true);
  const savedHex = hex(page);
  await page.evaluate(() => {
    const original = history.replaceState;
    Reflect.defineProperty(history, "restoreTestHistory", {
      configurable: true,
      value: () => { history.replaceState = original; Reflect.deleteProperty(history, "restoreTestHistory"); },
    });
    history.replaceState = () => { throw new DOMException("Browser rejected the URL write", "SecurityError"); };
  });
  await page.getByRole("button", { name: /^Leder/ }).click();
  await expect(page.locator(".notice")).toContainText("Browser rejected the URL write");
  await expect(page.getByRole("button", { name: /^Jeans/ })).toHaveAttribute("aria-pressed", "true");
  expect(hex(page)).toBe(savedHex);
  expect(design(page).material).toBe("denim");
  await page.evaluate(() => {
    const restore = Reflect.get(history, "restoreTestHistory");
    if (typeof restore !== "function") throw new Error("Missing history restoration");
    restore();
  });
  await page.getByRole("button", { name: /^Leder/ }).click();
  await expect(page.locator(".notice")).toHaveCount(0);
  expect(design(page).material).toBe("leather");

  const oversizedSeed = noise(MAX_HEX, "0123456789abcdef");
  expect(() => encodeDesign(generateDesign(oversizedSeed))).toThrow(/8192/);
  await page.goto(`/#${oversizedSeed}`);
  const notice = page.locator("main [role=alert]");
  await expect(notice).toContainText("8192");
  await expect(notice).toBeInViewport();
  expect(hex(page)).toBe(oversizedSeed);
});
