import { expect, test } from "@playwright/test";
import { decodeDesign, encodeDesign } from "../../src/lib/codec";
import { generateDesign } from "../../src/lib/seed";

const baseURL = process.env.KUTTE_TEST_URL ?? "http://127.0.0.1:3217";

test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: "reduce" }); });

test("editor shares an exact immutable design and the viewer has no visible controls", async ({ page, context }) => {
  await page.goto("/editor#cafe");
  const canvas = page.locator(".kutte-renderer canvas");
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveAttribute("aria-label", /Pfeiltasten/);
  await page.getByRole("button", { name: /^Leder/ }).click();
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.getByLabel("Oder deine eigenen Worte").fill("Über die Küste");
  await page.getByRole("button", { name: "Text-Patch hinzufügen" }).click();
  await page.getByRole("slider", { name: "Horizontal", exact: true }).fill("0.53");
  await page.getByRole("slider", { name: "Vertikal", exact: true }).fill("-0.2");
  await page.getByRole("slider", { name: "Größe", exact: true }).fill("0.48");
  await page.getByRole("slider", { name: "Drehung", exact: true }).fill("17");
  await page.getByRole("button", { name: /DEINE KUTTE TEILEN/ }).click();
  const url = await page.getByLabel("Dein unveränderlicher Link").inputValue();
  const design = decodeDesign(new URL(url).hash.slice(1));
  expect(design.material).toBe("leather");
  expect(design.items.some((item) => item.kind === "patch" && item.label === "Über die Küste")).toBe(true);
  expect(design.items.find((item) => item.kind === "patch" && item.label === "Über die Küste")).toMatchObject({ x: 0.53, y: -0.2, scale: 0.48, rotation: 17 });
  expect(design.items.filter((item) => item.side === "back").length).toBeGreaterThan(0);
  const visitor = await context.newPage();
  await visitor.emulateMedia({ reducedMotion: "reduce" });
  await visitor.goto(url);
  await expect(visitor.locator(".kutte-renderer canvas")).toBeVisible();
  await expect(visitor.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await expect(visitor.locator("main")).toHaveAttribute("class", "viewer");
  await expect(visitor.locator("main button, main a, main input")).toHaveCount(0);
  await visitor.locator(".kutte-renderer canvas").focus();
  const front = await visitor.locator(".kutte-renderer canvas").screenshot();
  for (let i = 0; i < 18; i++) await visitor.keyboard.press("ArrowRight");
  const back = await visitor.locator(".kutte-renderer canvas").screenshot();
  expect(back.equals(front)).toBe(false);
  for (let i = 0; i < 18; i++) await visitor.keyboard.press("ArrowRight");
  const box = (await visitor.locator(".kutte-renderer canvas").boundingBox())!;
  await visitor.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5);
  await visitor.mouse.down();
  await visitor.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5, { steps: 25 });
  await visitor.mouse.up();
  await expect(visitor.locator("main [role=alert]")).toHaveCount(0);
  await visitor.goto(`/editor#${new URL(url).hash.slice(1)}`);
  await expect(visitor.getByRole("button", { name: /^Leder/ })).toHaveAttribute("aria-pressed", "true");
  await expect(visitor.locator("#item-select option").filter({ hasText: "Über die Küste" })).toHaveCount(1);
});

test("hash changes, error states, back-side extras and catalog response races", async ({ page }) => {
  await page.goto("/editor#dead");
  await expect(page.locator(".kutte-renderer canvas")).toBeVisible();
  await page.getByRole("button", { name: "Hinten", exact: true }).click();
  await page.getByRole("button", { name: "Deko hinzufügen", exact: true }).click();
  await page.getByRole("button", { name: "Rasierklinge", exact: true }).click();
  await page.getByRole("slider", { name: "Drehung", exact: true }).fill("23");
  await page.getByRole("button", { name: /DEINE KUTTE TEILEN/ }).click();
  const design = decodeDesign(new URL(await page.getByLabel("Dein unveränderlicher Link").inputValue()).hash.slice(1));
  expect(design.items.find((item) => item.kind === "blade")).toMatchObject({ side: "back", rotation: 23 });
  await page.getByRole("button", { name: "Popup schließen" }).click();
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.route("**/api/catalog?**", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q");
    if (query === "old") await new Promise((resolve) => setTimeout(resolve, 900));
    await route.fulfill({ json: { items: [{ id: query, category: "band", title: query, detail: "test" }] } });
  });
  await page.getByRole("searchbox").fill("old");
  await page.waitForTimeout(600);
  await page.getByRole("searchbox").fill("new");
  await expect(page.locator(".search-results")).toContainText("new");
  await page.waitForTimeout(700);
  await expect(page.locator(".search-results")).not.toContainText("old");
  await page.evaluate(() => { location.hash = "zzzz"; });
  await expect(page.locator("main [role=alert]")).toContainText("Hex");
  await page.evaluate(() => { location.hash = "beef"; });
  await expect(page.locator(".kutte-renderer canvas")).toBeVisible();
});

test("mobile touch layout and object limits have explicit failures", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const design = generateDesign("abc");
  const patch = design.items.find((item) => item.kind === "patch")!;
  design.items = Array.from({ length: 32 }, (_, i) => ({ ...patch, id: `p-${i}` }));
  await page.goto(`/editor#${encodeDesign(design)}`);
  await expect(page.locator(".kutte-renderer canvas")).toBeVisible();
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.getByLabel("Oder deine eigenen Worte").fill("Too many");
  await page.getByRole("button", { name: "Text-Patch hinzufügen" }).click();
  await expect(page.getByRole("status")).toContainText("Maximal 32");
  await page.getByRole("button", { name: "Popup schließen" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator("#item-select").selectOption("p-0");
  await page.getByRole("button", { name: "Motiv ändern", exact: true }).click();
  await page.getByLabel("Oder deine eigenen Worte").fill("REPLACED AT LIMIT");
  await page.getByRole("button", { name: "Patch-Motiv speichern" }).click();
  await expect(page.getByRole("textbox", { name: "Patch-Motiv" })).toHaveValue("REPLACED AT LIMIT");
  await expect(page.locator("#item-select option")).toHaveCount(33);
  await page.getByRole("button", { name: "Objekt entfernen" }).click();
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.getByRole("button", { name: "Text-Patch hinzufügen" }).click();
  await page.getByRole("button", { name: /DEINE KUTTE TEILEN/ }).click();
  const url = await page.getByLabel("Dein unveränderlicher Link").inputValue();
  expect(decodeDesign(new URL(url).hash.slice(1)).items).toHaveLength(32);
});

test("touch rotation, image fallback and unavailable WebGL", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const design = generateDesign("abc");
  const patch = design.items.find((item) => item.kind === "patch")!;
  if (patch.kind === "patch") patch.image = { provider: "openlibrary", id: 1234 };
  await page.route("https://covers.openlibrary.org/**", (route) => route.abort());
  await page.goto(`${baseURL}/editor#${encodeDesign(design)}`);
  const canvas = page.locator(".kutte-renderer canvas");
  await expect(canvas).toHaveAttribute("aria-label", /Pfeiltasten/);
  await expect(page.getByText(/Bild\(er\) nicht verfügbar/)).toBeVisible();
  await page.locator("#item-select").selectOption(patch.id);
  await page.getByRole("button", { name: "Motiv ändern", exact: true }).click();
  await page.getByLabel("Oder deine eigenen Worte").fill("OHNE BILD");
  await page.getByRole("button", { name: "Patch-Motiv speichern" }).click();
  await expect(page.getByText(/Bild\(er\) nicht verfügbar/)).toHaveCount(0);
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const before = await canvas.screenshot();
  const cdp = await context.newCDPSession(page);
  const x = box.x + box.width * 0.3;
  const y = box.y + box.height * 0.5;
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let i = 1; i <= 20; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + i * 7, y }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  expect((await canvas.screenshot()).equals(before)).toBe(false);
  await context.close();

  const unsupported = await browser.newPage();
  await unsupported.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      value: function (this: HTMLCanvasElement, name: string, ...args: unknown[]) {
        return name.startsWith("webgl") ? null : Reflect.apply(getContext, this, [name, ...args]);
      },
    });
  });
  await unsupported.goto(`${baseURL}/#cafe`);
  await expect(unsupported.locator("main [role=alert]")).toContainText("WebGL");
  await unsupported.close();
});

test("maximum-object Kutte stays rotatable and reports frame timing", async ({ page }) => {
  const design = generateDesign("cafe");
  const patch = design.items.find((item) => item.kind === "patch")!;
  const stud = design.items.find((item) => item.kind === "stud")!;
  design.items = [
    ...Array.from({ length: 32 }, (_, i) => ({ ...patch, id: `p${i}`, side: i % 2 ? "back" as const : "front" as const })),
    ...Array.from({ length: 64 }, (_, i) => ({ ...stud, id: `s${i}`, side: i % 2 ? "back" as const : "front" as const })),
  ];
  await page.goto(`/#${encodeDesign(design)}`);
  const canvas = page.locator(".kutte-renderer canvas");
  await expect(canvas).toHaveAttribute("aria-label", /Pfeiltasten/);
  await canvas.focus();
  const timing = page.evaluate(() => new Promise<number>((resolve) => {
    const start = performance.now();
    let frames = 0;
    const tick = (time: number) => {
      frames++;
      if (time - start >= 2000) resolve(frames * 1000 / (time - start));
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  for (let i = 0; i < 60; i++) { await page.keyboard.press("ArrowRight"); await page.waitForTimeout(20); }
  console.log(`96 objects, Chromium/SwiftShader, animation frame rate: ${(await timing).toFixed(1)} fps`);
  await expect(page.locator("main [role=alert]")).toHaveCount(0);
});

test("a loaded image updates a resting demand-rendered Kutte", async ({ page }) => {
  await page.addInitScript(() => {
    const NativeImage = window.Image;
    window.Image = class extends NativeImage {
      constructor(width?: number, height?: number) {
        super(width, height);
        document.documentElement.dataset.imageLoads = String(Number(document.documentElement.dataset.imageLoads ?? 0) + 1);
      }
    };
  });
  const design = generateDesign("abc");
  const patch = design.items.find((item) => item.kind === "patch")!;
  if (patch.kind === "patch") patch.image = { provider: "openlibrary", id: 321 };
  let release: (() => void) | undefined;
  const ready = new Promise<void>((resolve) => { release = resolve; });
  await page.route("https://covers.openlibrary.org/**", async (route) => {
    await ready;
    await route.fulfill({
      contentType: "image/svg+xml", headers: { "Access-Control-Allow-Origin": "*" },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#ff4444"/></svg>',
    });
  });
  await page.goto(`/editor#${encodeDesign(design)}`);
  const canvas = page.locator(".kutte-renderer canvas");
  await expect(canvas).toHaveAttribute("aria-label", /Pfeiltasten/);
  const before = await canvas.screenshot();
  release!();
  await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
  const loads = await page.locator("html").getAttribute("data-image-loads");
  expect(Number(loads)).toBeGreaterThan(0);
  await page.locator("#item-select").selectOption(patch.id);
  await page.getByRole("slider", { name: "Horizontal", exact: true }).fill("0.53");
  await canvas.screenshot();
  await expect(page.locator("html")).toHaveAttribute("data-image-loads", loads!);
  await expect(page.locator("main [role=alert]")).toHaveCount(0);
});
