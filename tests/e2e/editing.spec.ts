import { expect, test, type Locator, type Page } from "@playwright/test";
import * as THREE from "three";
import { decodeDesign, encodeDesign } from "../../src/lib/codec";
import { surfacePoint, upgradeDesign, type Item } from "../../src/lib/design";
import { generateDesign } from "../../src/lib/seed";

async function patchPoint(canvas: Locator, item: Item) {
  const box = (await canvas.boundingBox())!;
  const camera = new THREE.PerspectiveCamera(42, box.width / box.height, 0.1, 100);
  const distance = Math.hypot(5.7, 0.15);
  camera.position.set(0, Math.sin(0.025) * distance, Math.cos(0.025) * distance);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const point = surfacePoint(item.x, item.y, item.side);
  const projected = new THREE.Vector3(point.x, point.y, point.z + 0.025).project(camera);
  return { x: box.width * (projected.x + 1) / 2, y: box.height * (1 - projected.y) / 2 };
}

// SwiftShader can flip a single pixel between frames. A real camera turn changes thousands.
async function changedPixels(page: Page, before: Buffer, after: Buffer) {
  return page.evaluate(async ([left, right]) => {
    const load = async (b64: string) => {
      const image = new Image();
      image.src = `data:image/png;base64,${b64}`;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    };
    const first = await load(left);
    const second = await load(right);
    let changed = 0;
    for (let i = 0; i < first.length; i += 4) {
      if (first[i] !== second[i] || first[i + 1] !== second[i + 1] || first[i + 2] !== second[i + 2]) changed++;
    }
    return changed;
  }, [before.toString("base64"), after.toString("base64")]);
}

test.beforeEach(async ({ page }) => { await page.emulateMedia({ reducedMotion: "reduce" }); });

test("existing patches support direct clicking, orbit dragging and motif replacement", async ({ page }) => {
  test.setTimeout(180000);
  const design = generateDesign("cafe");
  const patch = design.items.find((item) => item.kind === "patch" && item.side === "front")!;
  const second = { ...patch, id: "second-front", x: 0.53 };
  design.items = [patch, second, { ...patch, id: "hidden-back", side: "back", x: 0.53, y: -0.6 }];
  await page.goto(`/editor#${encodeDesign(design)}`);
  const canvas = page.locator(".kutte-renderer canvas");
  await expect(canvas).toHaveAttribute("aria-label", /Pfeiltasten/);
  const point = await patchPoint(canvas, patch);
  const box = (await canvas.boundingBox())!;
  const before = await canvas.screenshot();
  await page.mouse.move(box.x + point.x, box.y + point.y);
  await page.mouse.down();
  await page.mouse.move(box.x + point.x + 160, box.y + point.y + 15, { steps: 12 });
  await page.mouse.up();
  await expect(page.locator("#item-select")).toHaveValue("");
  expect((await canvas.screenshot()).equals(before)).toBe(false);
  await page.getByRole("button", { name: "Hinten", exact: true }).click();
  await page.getByRole("button", { name: "Vorne", exact: true }).click();
  await canvas.screenshot();
  const bareCloth = await patchPoint(canvas, { ...patch, x: 0.53, y: -0.6 });
  await canvas.click({ position: bareCloth });
  await expect(page.locator("#item-select")).toHaveValue("");
  await canvas.click({ position: point });
  await expect(page.locator("#item-select")).toHaveValue(patch.id);
  const motif = page.getByRole("textbox", { name: "Patch-Motiv" });
  await motif.fill("");
  await expect(motif).toHaveValue("");
  await expect(motif).toHaveAttribute("aria-invalid", "true");
  await motif.fill("EDITED");
  await expect(motif).toHaveAttribute("aria-invalid", "false");
  await page.getByRole("button", { name: "✛ Verschieben", exact: true }).click();
  await expect(page.getByRole("button", { name: "↻ Drehen", exact: true })).toBeVisible();
  await expect(page.locator(".scene-stage")).toHaveClass(/is-placing/);
  await canvas.click({ position: await patchPoint(canvas, second) });
  await expect(page.locator("#item-select")).toHaveValue(second.id);
  await page.locator("#item-select").selectOption(patch.id);
  await expect(page.getByRole("slider", { name: "Horizontal", exact: true })).toHaveValue(String(patch.x));
  await expect(page.getByRole("slider", { name: "Vertikal", exact: true })).toHaveValue(String(patch.y));
  await page.getByRole("button", { name: "↻ Drehen", exact: true }).click();
  await expect(page.getByRole("button", { name: "✛ Verschieben", exact: true })).toBeVisible();
  await expect(page.locator(".scene-stage")).not.toHaveClass(/is-placing/);
  await page.getByRole("button", { name: "Motiv ändern", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Motiv ändern", exact: true })).toBeVisible();
  await page.route("**/api/catalog?**", (route) => route.fulfill({
    json: { items: [{ id: "artist-replacement", category: "band", title: "REPLACED", detail: "Test" }] },
  }));
  await page.getByRole("searchbox").fill("replacement");
  await page.locator(".search-results button").click();
  await expect(motif).toHaveValue("REPLACED");
  await page.getByRole("button", { name: "DEINE KUTTE TEILEN" }).click();
  const url = await page.getByLabel("Dein unveränderlicher Link").inputValue();
  const updated = decodeDesign(new URL(url).hash.slice(1));
  expect(updated.items).toHaveLength(design.items.length);
  expect(updated.items[0]).toMatchObject({ id: patch.id, x: patch.x, y: patch.y, scale: patch.scale, rotation: patch.rotation, label: "REPLACED", sourceId: "artist-replacement" });
  await page.getByRole("button", { name: "Popup schließen" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await canvas.scrollIntoViewIfNeeded();
  await canvas.screenshot();
  await canvas.click({ position: await patchPoint(canvas, patch) });
  await expect(page.getByRole("dialog", { name: "Bearbeiten", exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Patch-Motiv" }).fill("MOBILE EDIT");
  await page.getByRole("button", { name: "Popup schließen" }).click();
  await expect(page.getByRole("textbox", { name: "Patch-Motiv" })).toHaveValue("MOBILE EDIT");
  await page.getByRole("button", { name: "DEINE KUTTE TEILEN" }).click();
  const mobile = decodeDesign(new URL(await page.getByLabel("Dein unveränderlicher Link").inputValue()).hash.slice(1));
  expect(mobile.items[0]).toMatchObject({ label: "MOBILE EDIT", id: patch.id });
});

test("selected objects can be duplicated, deselected with Escape and removed with Delete", async ({ page }) => {
  test.setTimeout(180000);
  const design = generateDesign("cafe");
  design.items = [{ id: "solo", kind: "stud", side: "front", x: -0.5, y: -0.2, scale: 0.22, rotation: 0 }];
  await page.goto(`/editor#${encodeDesign(design)}`);
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await page.locator("#item-select").selectOption("solo");
  await page.getByRole("button", { name: "Objekt duplizieren" }).click();
  await expect(page.locator("#item-select option")).toHaveCount(3);
  const copyId = await page.locator("#item-select").inputValue();
  expect(copyId).not.toBe("solo");
  expect(decodeDesign(new URL(page.url()).hash.slice(1)).items).toHaveLength(2);
  await page.keyboard.press("Escape");
  await expect(page.locator("#item-select")).toHaveValue("");
  await page.locator("#item-select").selectOption(copyId);
  await page.locator(".kutte-renderer canvas").hover();
  await page.keyboard.press("Delete");
  await expect(page.locator("#item-select option")).toHaveCount(2);
  expect(decodeDesign(new URL(page.url()).hash.slice(1)).items.map((item) => item.id)).toEqual(["solo"]);
  await page.locator("#item-select").selectOption("solo");
  await page.getByRole("slider", { name: "Größe", exact: true }).focus();
  await page.keyboard.press("Backspace");
  await expect(page.locator("#item-select option")).toHaveCount(2);
  expect(decodeDesign(new URL(page.url()).hash.slice(1)).items.map((item) => item.id)).toEqual(["solo"]);
  await page.locator("#item-select").focus();
  await page.keyboard.press("Backspace");
  await expect(page.locator("#item-select")).toHaveValue("solo");
});

test("own patch art is stored as a version 4 local image", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/editor");
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Patch", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Eigene Patches", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "ASTRO", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => decodeDesign(new URL(page.url()).hash.slice(1))).toMatchObject({
    version: 4,
    items: [{ kind: "patch", label: "ASTRO", image: { provider: "local", id: "astro" } }],
  });
  await expect(page.getByText(/Bild\(er\) nicht verfügbar/)).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Patch-Motiv" })).toHaveCount(0);
});

test("replacing a top seed patch with local art refits it onto the vest", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/editor#cafe");
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await page.locator("#item-select").selectOption("seed-front-0--1");
  const before = decodeDesign(new URL(page.url()).hash.slice(1)).items.find((item) => item.id === "seed-front-0--1")!;
  await page.getByRole("button", { name: "Motiv ändern", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Eigene Patches", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "ASTRO", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => {
    const patch = decodeDesign(new URL(page.url()).hash.slice(1)).items.find((item) => item.id === "seed-front-0--1");
    return patch?.kind === "patch" ? patch.image : undefined;
  }).toEqual({ provider: "local", id: "astro" });
  const replaced = decodeDesign(new URL(page.url()).hash.slice(1)).items.find((item) => item.id === "seed-front-0--1")!;
  expect(replaced.kind).toBe("patch");
  if (replaced.kind === "patch") {
    expect(replaced.scale).toBeLessThan(before.scale);
    expect(replaced.rotation).toBe(before.rotation);
  }
  await expect(page.getByRole("textbox", { name: "Patch-Motiv" })).toHaveCount(0);
  expect(Number(await page.getByRole("slider", { name: "Größe", exact: true }).getAttribute("max"))).toBeLessThan(0.85);
});

test("a shared local motif reopens with the same image", async ({ page, context }) => {
  test.setTimeout(180000);
  await page.goto("/editor");
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.getByRole("button", { name: "ASTRO", exact: true }).click();
  await expect.poll(() => decodeDesign(new URL(page.url()).hash.slice(1)).items).toHaveLength(1);
  await page.getByRole("button", { name: /DEINE KUTTE TEILEN/ }).click();
  const url = await page.getByLabel("Dein unveränderlicher Link").inputValue();
  expect(decodeDesign(new URL(url).hash.slice(1)).items[0]).toMatchObject({ kind: "patch", label: "ASTRO", image: { provider: "local", id: "astro" } });
  const visitor = await context.newPage();
  await visitor.emulateMedia({ reducedMotion: "reduce" });
  await visitor.goto(url);
  await expect(visitor.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await expect(visitor.getByText(/Bild\(er\) nicht verfügbar/)).toHaveCount(0);
  expect(decodeDesign(new URL(visitor.url()).hash.slice(1)).items[0]).toMatchObject({ image: { provider: "local", id: "astro" } });
  await visitor.goto(`/editor#${new URL(url).hash.slice(1)}`);
  await expect(visitor.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await visitor.locator("#item-select").selectOption({ index: 1 });
  await expect(visitor.getByRole("textbox", { name: "Patch-Motiv" })).toHaveCount(0);
  await expect(visitor.getByText(/Bild\(er\) nicht verfügbar/)).toHaveCount(0);
});

test("a shared missing local image reports the fallback caption", async ({ page }) => {
  test.setTimeout(180000);
  await page.route("**/patches/astro.webp", (route) => route.abort());
  const design = upgradeDesign(decodeDesign("cafe"));
  const patch = design.items.find((item) => item.kind === "patch" && item.id === "seed-front-1--1")!;
  if (patch.kind !== "patch") throw new Error("Patch fehlt.");
  const local = { ...design, items: design.items.map((item) => item.id === patch.id ? { ...patch, image: { provider: "local" as const, id: "astro" as const } } : item) };
  await page.goto(`/#${encodeDesign(local)}`);
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await expect(page.getByText(/Bild\(er\) nicht verfügbar/)).toBeVisible();
});

test("moving a fitted local patch keeps the size slider within its maximum", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/editor#cafe");
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await page.locator("#item-select").selectOption("seed-front-0--1");
  await page.getByRole("button", { name: "Motiv ändern", exact: true }).click();
  await page.getByRole("button", { name: "ASTRO", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const slider = page.getByRole("slider", { name: "Größe", exact: true });
  expect(Number(await slider.inputValue())).toBeLessThanOrEqual(Number(await slider.getAttribute("max")));
  await page.getByRole("slider", { name: "Vertikal", exact: true }).fill("0.4");
  expect(Number(await slider.inputValue())).toBeLessThanOrEqual(Number(await slider.getAttribute("max")));
});

test("arrow keys leave the vest still while placing", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/editor#cafe");
  const canvas = page.locator(".kutte-renderer canvas");
  await expect(canvas).toHaveAttribute("aria-label", /Pfeiltasten/);
  await page.locator("#item-select").selectOption("seed-front-0--1");
  await page.getByRole("button", { name: "✛ Verschieben", exact: true }).click();
  await expect(page.locator(".scene-stage")).toHaveAttribute("data-cloth-motion", "paused");
  await canvas.focus();
  await expect.poll(async () => {
    const first = await canvas.screenshot();
    await page.waitForTimeout(250);
    return (await canvas.screenshot()).equals(first);
  }).toBe(true);
  const before = await canvas.screenshot();
  await canvas.press("ArrowRight");
  await expect.poll(async () => changedPixels(page, before, await canvas.screenshot())).toBeLessThan(20);
  await page.getByRole("button", { name: "↻ Drehen", exact: true }).click();
  await expect(page.locator(".scene-stage")).toHaveAttribute("data-cloth-motion", "reduced");
  await canvas.focus();
  await expect.poll(async () => {
    const first = await canvas.screenshot();
    await page.waitForTimeout(250);
    return (await canvas.screenshot()).equals(first);
  }).toBe(true);
  const turned = await canvas.screenshot();
  await canvas.press("ArrowRight");
  await expect.poll(async () => changedPixels(page, turned, await canvas.screenshot())).toBeGreaterThan(100);
});

test("a missing local patch image keeps the caption and reports the failure", async ({ page }) => {
  test.setTimeout(180000);
  await page.route("**/patches/astro.webp", (route) => route.abort());
  await page.goto("/editor");
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.getByRole("button", { name: "ASTRO", exact: true }).click();
  await expect(page.getByText(/Bild\(er\) nicht verfügbar/)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Patch-Motiv" })).toHaveValue("ASTRO");
  await page.getByRole("button", { name: "Motiv ändern", exact: true }).click();
  await page.getByLabel("Oder deine eigenen Worte").fill("OHNE BILD");
  await page.getByRole("button", { name: "Patch-Motiv speichern" }).click();
  await expect(page.getByText(/Bild\(er\) nicht verfügbar/)).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Patch-Motiv" })).toHaveValue("OHNE BILD");
});

test("new Kutten start empty and remain empty after reset, reload and sharing", async ({ page }) => {
  test.setTimeout(180000);
  await page.goto("/editor");
  await expect(page.locator(".kutte-renderer canvas")).toHaveAttribute("aria-label", /Pfeiltasten/);
  await expect(page.locator("#item-select option")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /^Jeans/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Patch hinzufügen", exact: true }).click();
  await page.getByLabel("Oder deine eigenen Worte").fill("DRAFT");
  await page.getByRole("button", { name: "Text-Patch hinzufügen" }).click();
  await expect(page.locator("#item-select option")).toHaveCount(2);
  await page.getByRole("button", { name: "Hilfe öffnen" }).click();
  await page.getByRole("button", { name: "Neue Kutte", exact: true }).click();
  const draftHex = new URL(page.url()).hash.slice(1);
  await page.getByRole("button", { name: "Leer starten", exact: true }).click();
  await expect(page.locator("#item-select option")).toHaveCount(1);
  expect(new URL(page.url()).hash.slice(1)).not.toBe(draftHex);
  expect(decodeDesign(new URL(page.url()).hash.slice(1))).toMatchObject({ version: 4, items: [] });
  await page.goBack();
  await expect(page.locator("#item-select option")).toHaveCount(2);
  expect(new URL(page.url()).hash.slice(1)).toBe(draftHex);
  await page.goForward();
  await expect(page.locator("#item-select option")).toHaveCount(1);
  await page.reload();
  await expect(page.locator("#item-select option")).toHaveCount(1);
  await page.getByRole("button", { name: "DEINE KUTTE TEILEN" }).click();
  const url = await page.getByLabel("Dein unveränderlicher Link").inputValue();
  expect(decodeDesign(new URL(url).hash.slice(1))).toMatchObject({ material: "denim", items: [] });
  await page.goto(`/editor#${new URL(url).hash.slice(1)}`);
  await expect(page.locator("#item-select option")).toHaveCount(1);
});
