import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { deflateSync } from "fflate";
import { assertHexLength, decodeDesign, encodeDesign, MAGIC } from "../src/lib/codec";
import { clothBindingKey } from "../src/lib/cloth-binding";
import { fittingDistance } from "../src/lib/camera-fit";
import { fallbackCaptionCenter } from "../src/lib/patch-caption";
import { DEFAULT_WEAR, type Design, designSchema, duplicateItem, EXTRA_TYPES, fitPatch, fitsSurface, footprint, imageUrl, MAX_HEX, maxFittingScale, type Patch, promoteMainPatch, ROCKER_PRESETS, type Item, upgradeDesign, validItemUpdate, withShape } from "../src/lib/design";
import { CREW_NAMES, emptyDesign, generateDesign, rollDesign, ZONE_NAMES } from "../src/lib/seed";

const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const rng = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const SMALL: Design = {
  version: 2, seed: "beef", material: "leather", items: [
    { id: "p", kind: "patch", side: "back", x: 0, y: -0.15, scale: 1.35, rotation: 0, category: "band", label: "DIO", color: "#d05043", main: true },
    { id: "s", kind: "safety-pin", side: "front", x: -0.5, y: -1.2, scale: 0.2, rotation: 12 },
  ],
};
const SMALL_HEX = "4b5554544502000001246a5026d4458fbd0ec2300c84dfc5aca14af95932b330f10088c1b42e44840625068150df9d4ba9d42de7b3efbe7ce92529fbd8935b19ca222d393a8b7464e8ce2ac973c02408eb5512865ee59ec91dbfe4cbea03a3ec5b2957dcdca0dee4aca10fb9a5adea2ddc8603ecba5a43a4a8ac631b766ebe1f23589b2b0e1bd45d62c225a2e0180a7c96d2bedb1f8a1f434c508bd66eed663d027a24697aca60269e3cf37429f6fa07020aca0b535d956ffe916c79cf4435d48494b913fd2c1f881f4ec30f";

describe("seed and hex contract", () => {
  it("creates empty denim drafts that stay empty when shared and preserve legacy designs", () => {
    const empty = emptyDesign("CAFE");
    expect(empty).toEqual({ version: 4, seed: "cafe", material: "denim", wear: DEFAULT_WEAR, items: [] });
    expect(decodeDesign(encodeDesign(empty))).toEqual(empty);
    expect(() => emptyDesign("invalid")).toThrow();
    expect(decodeDesign("cafe").items.length).toBeGreaterThan(0);
  });
  it("is deterministic, case-normalized and produces different designs", () => {
    expect(decodeDesign("CAFE")).toEqual(decodeDesign("cafe"));
    expect(generateDesign("cafe")).toEqual(generateDesign("cafe"));
    expect(generateDesign("cafe")).not.toEqual(generateDesign("caff"));
    expect(generateDesign("00cafe")).not.toEqual(generateDesign("cafe"));
    for (let i = 0; i < 100; i++) expect(designSchema.safeParse(generateDesign(i.toString(16))).success).toBe(true);
  });

  it("roundtrips material, Unicode, both sides and all extras", () => {
    const design = generateDesign("deadbeef");
    design.material = "leather";
    design.items[0] = { ...design.items[0], kind: "patch", category: "book", label: "Über die Küste — 日本語", color: "#aabbcc", image: { provider: "openlibrary", id: 1234 } };
    design.items.push({ id: "blade", kind: "blade", side: "back", x: 0, y: -0.9, scale: 0.23, rotation: 23 });
    expect(decodeDesign(encodeDesign(design))).toEqual(design);
  });

  it("rejects corrupt, unsupported and oversize keys", () => {
    const hex = encodeDesign(generateDesign("abc"));
    for (const value of ["", "xyz", hex.slice(0, -3), `${MAGIC}00${hex.slice(12)}`, `${MAGIC}04${hex.slice(12)}`, `${hex.slice(0, 20)}ffffffff${hex.slice(28)}`, "f".repeat(MAX_HEX + 1)]) {
      expect(() => decodeDesign(value)).toThrow();
    }
    expect(() => assertHexLength("a".repeat(MAX_HEX - 1))).not.toThrow();
    expect(() => assertHexLength("a".repeat(MAX_HEX))).not.toThrow();
    expect(() => assertHexLength("a".repeat(MAX_HEX + 1))).toThrow();
    expect(decodeDesign("a".repeat(MAX_HEX)).seed).toHaveLength(MAX_HEX);
  });

  it("bounds decompression and rejects a false declared size", () => {
    const bomb = deflateSync(new Uint8Array(1000000).fill(65));
    const packet = new Uint8Array(14 + bomb.length);
    packet.set([0x4b, 0x55, 0x54, 0x54, 0x45, 1]);
    new DataView(packet.buffer).setUint32(6, 32);
    packet.set(bomb, 14);
    const hex = Array.from(packet, (byte) => byte.toString(16).padStart(2, "0")).join("");
    expect(() => decodeDesign(hex)).toThrow(/Prüfsumme/);
  });

  it("rejects an actually encoded oversized design without changing its objects", () => {
    const design = generateDesign("abc");
    const patch = design.items.find((item) => item.kind === "patch")!;
    let state = 123456;
    const text = (length: number) => Array.from({ length }, () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return String.fromCharCode(33 + (state >>> 16) % 94);
    }).join("");
    design.items = Array.from({ length: 32 }, () => ({ ...patch, id: text(64), label: text(100), sourceId: text(100) }));
    expect(designSchema.safeParse(design).success).toBe(true);
    expect(() => encodeDesign(design)).toThrow(/8192/);
    expect(design.items).toHaveLength(32);
  });
});

describe("surface and object limits", () => {
  it("generates one centered larger back patch and preserves legacy design packets", () => {
    const design = generateDesign("cafe");
    const main = design.items.filter((item) => item.kind === "patch" && item.main);
    expect(main).toHaveLength(1);
    expect(main[0]).toMatchObject({ side: "back", x: 0, rotation: 0, scale: 1.35 });
    expect(designSchema.safeParse(design).success).toBe(true);
    const legacy = generateDesign("cafe", 1);
    expect(legacy.items.filter((item) => item.kind === "patch")).toHaveLength(16);
    expect(decodeDesign(encodeDesign(legacy))).toEqual(legacy);
    expect(decodeDesign(encodeDesign(design))).toEqual(design);
  });

  it("promotes a selected patch, demotes the previous main and rejects invalid main placement", () => {
    const base = generateDesign("abc");
    const next = promoteMainPatch(base, base.items[0].id);
    const main = next.items.find((item) => item.id === base.items[0].id)!;
    expect(main).toMatchObject({ main: true, side: "back", x: 0, scale: 1.35 });
    expect(next.items.filter((item) => item.kind === "patch" && item.main)).toHaveLength(1);
    for (const update of [{ x: 0.1 }, { side: "front" as const }, { rotation: 15 }, { scale: 0.8 }]) expect(validItemUpdate(main, update)).toBeNull();
    expect(validItemUpdate(main, { scale: 1.65 })).not.toBeNull();
    expect(decodeDesign(encodeDesign(next))).toEqual(next);
  });

  it("shares every decoration type without losing its placement", () => {
    const design = generateDesign("abc");
    design.items.push(...EXTRA_TYPES.map((kind) => ({ id: `extra-${kind}`, kind, side: "back" as const, x: 0, y: 0, scale: 0.3, rotation: 13 })));
    expect(decodeDesign(encodeDesign(design))).toEqual(design);
    expect(designSchema.safeParse({ ...design, items: [...design.items, { ...design.items[0], scale: 1.35 }] }).success).toBe(false);
  });
  it("rejects crossing the opening, edge, armholes and invalid numeric values", () => {
    const item = generateDesign("abc").items[0];
    expect(fitsSurface(item)).toBe(true);
    for (const update of [{ x: 0 }, { x: 0.95 }, { y: 1.1 }, { scale: NaN }, { rotation: Infinity }]) {
      expect(validItemUpdate(item, update)).toBeNull();
    }
    expect(validItemUpdate(item, { side: "back", x: 0 })).not.toBeNull();
  });

  it("enforces exact patch/extra counts and unique IDs", () => {
    const base = generateDesign("abc");
    const patch = base.items.find((item) => item.kind === "patch")!;
    const extra = base.items.find((item) => item.kind === "stud")!;
    const make = (count: number, item: Item) => Array.from({ length: count }, (_, i) => ({ ...item, id: `${item.kind}-${i}` }));
    for (const count of [31, 32]) expect(designSchema.safeParse({ ...base, items: make(count, patch) }).success).toBe(true);
    expect(designSchema.safeParse({ ...base, items: make(33, patch) }).success).toBe(false);
    for (const count of [63, 64]) expect(designSchema.safeParse({ ...base, items: make(count, extra) }).success).toBe(true);
    expect(designSchema.safeParse({ ...base, items: make(65, extra) }).success).toBe(false);
    expect(designSchema.safeParse({ ...base, items: [patch, patch] }).success).toBe(false);
  });
});

describe("link version 3 and Doomsday characters", () => {
  it("keeps every existing v1 and v2 link byte-identical", () => {
    const v2 = encodeDesign(generateDesign("cafe"));
    const v1 = encodeDesign(generateDesign("cafe", 1));
    expect([sha(v2), v2.length]).toEqual(["96a35d420238e1c151e2da4db6c4d489f42ed027853f774350bb1285fedf6cb2", 1156]);
    expect([sha(v1), v1.length]).toEqual(["45ec38254d22e1e58ffe6ad9c18ccbf1ecc14d55b17fbbb283d0fb4558ecc049", 1224]);
    expect(encodeDesign(SMALL)).toBe(SMALL_HEX);
    expect(decodeDesign(SMALL_HEX)).toEqual(SMALL);
  });

  it("rejects a header whose version differs from the stored design", () => {
    const hex = encodeDesign(generateDesign("abc"));
    expect(() => decodeDesign(`${MAGIC}03${hex.slice(12)}`)).toThrow(/Link-Version stimmt nicht/);
    const v3 = encodeDesign(upgradeDesign(generateDesign("abc")));
    expect(() => decodeDesign(`${MAGIC}02${v3.slice(12)}`)).toThrow(/Link-Version stimmt nicht/);
  });

  it("stores wear and rocker shapes only in version 3", () => {
    const legacy = generateDesign("abc");
    const patch = legacy.items.find((item): item is Patch => item.kind === "patch" && !item.main)!;
    expect(designSchema.safeParse({ ...legacy, wear: 2 }).success).toBe(false);
    expect(designSchema.safeParse({ ...legacy, items: [{ ...patch, shape: "rocker-top" }] }).success).toBe(false);
    expect(designSchema.safeParse({ ...legacy, version: 3 }).success).toBe(false);
    for (const wear of [-1, 4, 1.5]) expect(designSchema.safeParse({ ...upgradeDesign(legacy), wear }).success).toBe(false);
    const rocker = withShape({ ...patch, side: "back" }, "rocker-bottom")!;
    const design = { ...upgradeDesign(legacy), wear: 3, items: [rocker] };
    expect(decodeDesign(encodeDesign(design))).toEqual(design);
    expect(encodeDesign(design).slice(10, 12)).toBe("04");
    const version3 = { ...design, version: 3 as const };
    expect(encodeDesign(version3).slice(10, 12)).toBe("03");
    expect(decodeDesign(encodeDesign(version3))).toEqual(version3);
  });

  it("stores local patch images only from version 4", () => {
    const legacy = generateDesign("abc");
    const patch = legacy.items.find((item): item is Patch => item.kind === "patch" && !item.main)!;
    const local = { ...patch, image: { provider: "local" as const, id: "astro" as const } };
    expect(designSchema.safeParse({ ...upgradeDesign(legacy), version: 3, items: [local] }).success).toBe(false);
    const design = { ...upgradeDesign(legacy), items: [local] };
    expect(design.version).toBe(4);
    expect(decodeDesign(encodeDesign(design))).toEqual(design);
    expect(imageUrl(local.image)).toBe("/patches/astro.webp");
    expect(designSchema.safeParse({ ...design, items: [{ ...local, image: { provider: "local", id: "unknown" } }] }).success).toBe(false);
    const placed = { ...local, side: "front" as const, x: -0.53, y: 0, scale: 0.6, rotation: 0 };
    expect(footprint(placed).y).toBeGreaterThan(footprint({ ...placed, image: undefined }).y);
    expect(fitsSurface(placed)).toBe(true);
  });

  it("refits a local motif that would leave a top seed patch", () => {
    const cafe = generateDesign("cafe");
    const top = cafe.items.find((item): item is Patch => item.id === "seed-front-0--1");
    expect(top).toBeDefined();
    const local = { ...top!, image: { provider: "local" as const, id: "astro" as const } };
    expect(fitsSurface(local)).toBe(false);
    const fitted = fitPatch(local)!;
    expect(fitted).toMatchObject({ id: top!.id, image: local.image, rotation: top!.rotation });
    expect(fitted.scale).toBeLessThan(top!.scale);
    expect(fitsSurface(fitted)).toBe(true);
    expect(designSchema.safeParse({ ...upgradeDesign(cafe), items: cafe.items.map((item) => item.id === fitted.id ? fitted : item) }).success).toBe(true);
    expect(maxFittingScale(fitted)).toBeLessThan(0.85);
    expect(maxFittingScale(fitted)).toBeGreaterThanOrEqual(fitted.scale);
    expect(validItemUpdate(fitted, { scale: 0.85 })).toBeNull();
    const offGrid = { ...fitted, scale: Math.round((fitted.scale + 0.005) * 1000) / 1000 };
    if (fitsSurface(offGrid)) expect(maxFittingScale(offGrid)).toBeGreaterThanOrEqual(offGrid.scale);
    expect(fallbackCaptionCenter(true)).toBe(256);
    expect(fallbackCaptionCenter(false)).toBe(150);
    expect(fittingDistance(1200, 700)).toBe(Math.hypot(5.7, 0.15));
    expect(fittingDistance(390, 844)).toBeGreaterThan(8);
  });

  it("promotes and demotes a square local patch without leaving the vest", () => {
    const cafe = upgradeDesign(generateDesign("cafe"));
    const top = cafe.items.find((item): item is Patch => item.id === "seed-front-0--1")!;
    const fitted = fitPatch({ ...top, image: { provider: "local", id: "astro" } })!;
    const design = { ...cafe, items: cafe.items.map((item) => item.id === fitted.id ? fitted : item) };
    const promoted = promoteMainPatch(design, fitted.id);
    const main = promoted.items.find((item): item is Patch => item.id === fitted.id)!;
    expect(main).toMatchObject({ main: true, side: "back", x: 0, y: -0.15, rotation: 0, scale: 1.35, image: fitted.image });
    expect(fitsSurface(main)).toBe(true);
    const demoted = { ...main, main: false, scale: 0.62 };
    expect(fitsSurface(demoted)).toBe(true);
  });

  it("keeps cloth bindings stable across label edits and updates them for placement", () => {
    const design = upgradeDesign(generateDesign("cafe"));
    const patch = design.items.find((item): item is Patch => item.kind === "patch" && item.side === "front")!;
    const labeled = { ...design, items: design.items.map((item) => item.id === patch.id && item.kind === "patch" ? { ...item, label: "NEUER TEXT" } : item) };
    const moved = { ...design, items: design.items.map((item) => item.id === patch.id ? { ...item, y: item.y - 0.04 } : item) };
    expect(clothBindingKey(labeled)).toBe(clothBindingKey(design));
    expect(clothBindingKey(moved)).not.toBe(clothBindingKey(design));
  });

  it("upgrades old designs on edit without changing their objects or a chosen wear", () => {
    const legacy = generateDesign("abc");
    const upgraded = upgradeDesign(legacy);
    expect(upgraded).toEqual({ ...legacy, version: 4, wear: DEFAULT_WEAR });
    expect(legacy.version).toBe(2);
    expect(upgradeDesign({ ...legacy, version: 2, wear: 3 } as Design).wear).toBe(3);
    const current = { ...upgraded, wear: 0 };
    expect(upgradeDesign(current)).toBe(current);
    const promoted = promoteMainPatch(legacy, legacy.items[0].id);
    expect(promoted).toMatchObject({ version: 4, wear: DEFAULT_WEAR });
  });

  it("shapes patches into rockers that fit the vest and back into rectangles", () => {
    const legacy = generateDesign("abc");
    const main = legacy.items.find((item): item is Patch => item.kind === "patch" && !!item.main)!;
    const front = legacy.items.find((item): item is Patch => item.kind === "patch" && item.side === "front")!;
    expect(withShape(main, "rocker-top")).toBeNull();
    const top = withShape({ ...front, side: "back", x: 0.4 }, "rocker-top")!;
    expect(top).toMatchObject({ shape: "rocker-top", side: "back", ...ROCKER_PRESETS["rocker-top"] });
    const bent = withShape(front, "rocker-bottom")!;
    expect(bent).toMatchObject({ shape: "rocker-bottom", x: front.x, y: front.y, side: "front" });
    for (const shaped of [top, bent]) expect(fitsSurface(shaped)).toBe(true);
    const flat = withShape(top, undefined)!;
    expect("shape" in flat).toBe(false);
    expect(flat.scale).toBeLessThanOrEqual(0.85);
    expect(fitsSurface(flat)).toBe(true);
    const promoted = promoteMainPatch({ ...upgradeDesign(legacy), items: [...legacy.items.filter((item) => item.id !== main.id && item.id !== top.id), top] }, top.id);
    expect(promoted.items.find((item) => item.id === top.id)).not.toHaveProperty("shape");
    expect(validItemUpdate(top, { scale: 1.65 })).not.toBeNull();
    expect(validItemUpdate(front, { scale: 1.2 })).toBeNull();
  });

  it("duplicates items beside the original and demotes main patches and rockers", () => {
    const legacy = generateDesign("abc");
    const main = legacy.items.find((item): item is Patch => item.kind === "patch" && !!item.main)!;
    const front = legacy.items.find((item): item is Patch => item.kind === "patch" && item.side === "front")!;
    const rocker = withShape({ ...front, side: "back", x: 0.4 }, "rocker-top")!;
    const copy = duplicateItem(front, "copy")!;
    expect(copy).toMatchObject({ id: "copy", kind: "patch", label: front.label, side: front.side });
    expect(copy.x !== front.x || copy.y !== front.y).toBe(true);
    for (const source of [main, rocker]) {
      const plain = duplicateItem(source, "plain")!;
      expect(plain).not.toHaveProperty("main");
      expect(plain).not.toHaveProperty("shape");
      expect(plain.scale).toBeLessThanOrEqual(0.85);
      expect(fitsSurface(plain)).toBe(true);
    }
    expect(duplicateItem({ id: "x", kind: "stud", side: "front", x: -0.5, y: -0.2, scale: 0.22, rotation: 0 }, "y")).toMatchObject({ kind: "stud", id: "y" });
  });

  it("rolls complete, valid and shareable characters reproducibly", () => {
    expect(rollDesign(rng(7))).toEqual(rollDesign(rng(7)));
    expect(rollDesign(rng(7))).not.toEqual(rollDesign(rng(8)));
    for (let seed = 0; seed < 60; seed++) {
      const design = rollDesign(rng(seed));
      expect(design.version).toBe(4);
      expect(design.wear).toBeGreaterThanOrEqual(1);
      expect(design.wear).toBeLessThanOrEqual(3);
      const rockers = design.items.filter((item): item is Patch => item.kind === "patch" && !!item.shape);
      expect(rockers.map((item) => item.shape)).toEqual(["rocker-top", "rocker-bottom"]);
      expect(CREW_NAMES).toContain(rockers[0].label);
      expect(ZONE_NAMES).toContain(rockers[1].label);
      expect(design.items.filter((item) => item.kind === "patch" && item.main)).toHaveLength(1);
      expect(design.items.filter((item) => item.id.startsWith("roll-extra-")).length).toBeGreaterThanOrEqual(3);
      const labels = design.items.flatMap((item) => item.kind === "patch" ? [item.label] : []);
      expect(new Set(labels).size).toBe(labels.length);
      expect(decodeDesign(encodeDesign(design))).toEqual(design);
    }
  });
});
