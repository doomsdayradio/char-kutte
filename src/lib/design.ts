import { z } from "zod";
import { LOCAL_PATCH_IDS, localPatchUrl } from "./local-patches";

export const MAX_HEX = 8192;
export const MAX_PATCHES = 32;
export const MAX_EXTRAS = 64;
export const DEFAULT_SEED = "b1ac6d00d";
export const categorySchema = z.enum(["band", "film", "book"]);
export type Category = z.infer<typeof categorySchema>;
export type Side = "front" | "back";
export const EXTRA_TYPES = ["stud", "star", "blade", "spike", "chain", "ring", "safety-pin", "lightning"] as const;
export const ITEM_NAMES = { patch: "Patch", stud: "Niete", star: "Dreizack-Stern", blade: "Rasierklinge", spike: "Spike", chain: "Kette", ring: "Metallring", "safety-pin": "Sicherheitsnadel", lightning: "Blitz" };
export const EXTRA_ICONS = { stud: "◆", star: "✦", blade: "▱", spike: "▲", chain: "⛓", ring: "○", "safety-pin": "♧", lightning: "ϟ" };
export const CURRENT_VERSION = 4;
export const WEAR_NAMES = ["Neu", "Getragen", "Vernarbt", "Ödland"] as const;
export const DEFAULT_WEAR = 1;
export const PATCH_SHAPES = ["rocker-top", "rocker-bottom"] as const;
export type PatchShape = (typeof PATCH_SHAPES)[number];
export const ROCKER_PRESETS: Record<PatchShape, { x: number; y: number; scale: number; rotation: number }> = {
  "rocker-top": { x: 0, y: 0.6, scale: 1.5, rotation: 0 },
  "rocker-bottom": { x: 0, y: -0.95, scale: 1.5, rotation: 0 },
};

export const imageSchema = z.discriminatedUnion("provider", [
  z.object({ provider: z.literal("tmdb"), path: z.string().regex(/^\/[a-zA-Z0-9_-]+\.jpg$/) }).strict(),
  z.object({ provider: z.literal("openlibrary"), id: z.number().int().positive().max(1000000000) }).strict(),
  z.object({ provider: z.literal("local"), id: z.enum(LOCAL_PATCH_IDS) }).strict(),
]);
export type PatchImage = z.infer<typeof imageSchema>;

const placement = {
  id: z.string().min(1).max(64),
  side: z.enum(["front", "back"]),
  x: z.number().finite().min(-1).max(1),
  y: z.number().finite().min(-1.5).max(1.2),
  scale: z.number().finite().min(0.12).max(1.65),
  rotation: z.number().finite().min(-180).max(180),
};
export const itemSchema = z.discriminatedUnion("kind", [
  z.object({
    ...placement,
    kind: z.literal("patch"),
    category: categorySchema,
    label: z.string().trim().min(1).max(100),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    sourceId: z.string().max(100).optional(),
    image: imageSchema.optional(),
    main: z.boolean().optional(),
    shape: z.enum(PATCH_SHAPES).optional(),
  }).strict(),
  z.object({ ...placement, kind: z.enum(EXTRA_TYPES) }).strict(),
]);
export type Item = z.infer<typeof itemSchema>;
export type Patch = Extract<Item, { kind: "patch" }>;

export function isRocker(item: Item): item is Patch & { shape: PatchShape } {
  return item.kind === "patch" && item.shape !== undefined;
}

export function footprint(item: Item) {
  const angle = item.rotation * Math.PI / 180;
  // A rocker is a bent band; these half extents enclose its arc including the band width.
  const w = item.scale * (isRocker(item) ? 0.545 : 0.5);
  const h = item.scale * (isRocker(item) ? 0.16 : item.kind === "patch" ? (item.image?.provider === "local" ? 0.5 : 0.31) : 0.5);
  return {
    x: Math.abs(Math.cos(angle)) * w + Math.abs(Math.sin(angle)) * h,
    y: Math.abs(Math.sin(angle)) * w + Math.abs(Math.cos(angle)) * h,
  };
}

export function fitsSurface(item: Item): boolean {
  if (item.kind === "patch" && item.main) {
    if (item.shape || item.side !== "back" || item.x !== 0 || item.rotation !== 0 || item.scale < 0.9) return false;
  } else if (item.scale > (isRocker(item) ? 1.65 : 0.85)) return false;
  const extent = footprint(item);
  return Math.abs(item.x) + extent.x <= 0.96
    && item.y - extent.y >= -1.43
    && item.y + extent.y <= 0.92
    && (item.side === "back" || Math.abs(item.x) - extent.x >= 0.14);
}

export const designSchema = z.object({
  version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  seed: z.string().regex(/^[0-9a-f]+$/).max(MAX_HEX),
  material: z.enum(["denim", "leather"]),
  wear: z.number().int().min(0).max(WEAR_NAMES.length - 1).optional(),
  items: z.array(itemSchema).max(MAX_PATCHES + MAX_EXTRAS),
}).strict().superRefine((design, context) => {
  if (design.version < 3 && (design.wear !== undefined || design.items.some((item) => item.kind === "patch" && item.shape))) {
    context.addIssue({ code: "custom", message: "Spuren und Schriftzüge gibt es erst ab Link-Version 3." });
  }
  if (design.version >= 3 && design.wear === undefined) {
    context.addIssue({ code: "custom", path: ["wear"], message: "Ab Version 3 braucht die Gestaltung eine Angabe zu den Spuren." });
  }
  if (design.version < 4 && design.items.some((item) => item.kind === "patch" && item.image?.provider === "local")) {
    context.addIssue({ code: "custom", message: "Eigene Patch-Bilder gibt es erst ab Link-Version 4." });
  }
  if (design.items.filter((item) => item.kind === "patch").length > MAX_PATCHES) {
    context.addIssue({ code: "custom", message: `Höchstens ${MAX_PATCHES} Patches erlaubt.` });
  }
  if (design.items.filter((item) => item.kind !== "patch").length > MAX_EXTRAS) {
    context.addIssue({ code: "custom", message: `Höchstens ${MAX_EXTRAS} Extras erlaubt.` });
  }
  if (new Set(design.items.map((item) => item.id)).size !== design.items.length) {
    context.addIssue({ code: "custom", message: "Objekt-IDs müssen eindeutig sein." });
  }
  if (design.items.filter((item) => item.kind === "patch" && item.main).length > 1) {
    context.addIssue({ code: "custom", message: "Es darf nur einen Rücken-Hauptpatch geben." });
  }
  design.items.forEach((item, index) => {
    if (!fitsSurface(item)) {
      context.addIssue({ code: "custom", path: ["items", index], message: "Das Objekt muss vollständig auf der Stofffläche bleiben." });
    }
  });
});
export type Design = z.infer<typeof designSchema>;

export function designWear(design: Design): number {
  return design.wear ?? DEFAULT_WEAR;
}

// Edits always store the newest format; older links keep their exact bytes until changed.
export function upgradeDesign(design: Design): Design {
  return design.version === CURRENT_VERSION ? design : { ...design, version: CURRENT_VERSION, wear: designWear(design) };
}

function plainPatch(patch: Patch): Patch {
  const next = { ...patch };
  delete next.shape;
  return next;
}

function fittedPatch(patch: Patch): Patch | null {
  const result = itemSchema.safeParse(patch);
  return result.success && result.data.kind === "patch" && fitsSurface(result.data) ? result.data : null;
}

function scaleCap(item: Item) {
  if (item.kind === "patch" && item.main) return 1.65;
  if (isRocker(item)) return 1.65;
  return 0.85;
}

function scaleFloor(item: Item) {
  return item.kind === "patch" && item.main ? 0.9 : 0.12;
}

function shrinkingScales(start: number, floor: number) {
  const scales = [start];
  for (let scale = Math.round((start - 0.01) * 100) / 100; scale >= floor - 1e-9; scale = Math.round((scale - 0.01) * 100) / 100) scales.push(scale);
  return scales;
}

export function maxFittingScale(item: Item): number {
  const cap = scaleCap(item);
  const floor = scaleFloor(item);
  let best = 0;
  for (let scale = cap; scale >= floor - 1e-9; scale = Math.round((scale - 0.01) * 100) / 100) {
    const candidate = itemSchema.safeParse({ ...item, scale });
    if (candidate.success && fitsSurface(candidate.data)) { best = scale; break; }
  }
  // Links may store a finer scale than the slider grid; keep that value when it still fits.
  if (fitsSurface(item) && item.scale > best) return item.scale;
  return best || Math.min(item.scale, cap);
}

// Keep the old placement when it still fits; otherwise shrink, then nudge slightly like a rocker that cannot stay put.
export function fitPatch(patch: Patch): Patch | null {
  const scales = shrinkingScales(Math.min(patch.scale, scaleCap(patch)), scaleFloor(patch));
  for (const scale of scales) {
    const candidate = fittedPatch({ ...patch, scale });
    if (candidate) return candidate;
  }
  if (patch.main) return null;
  const offsets: [number, number][] = [];
  for (const step of [0.02, 0.04, 0.06, 0.08, 0.12, 0.16]) offsets.push([0, -step], [0, step], [step, 0], [-step, 0]);
  for (const scale of scales) {
    for (const [dx, dy] of offsets) {
      const candidate = fittedPatch({
        ...patch, scale,
        x: Math.round((patch.x + dx) * 1000) / 1000,
        y: Math.round((patch.y + dy) * 1000) / 1000,
      });
      if (candidate) return candidate;
    }
  }
  return null;
}

export function withShape(patch: Patch, shape: PatchShape | undefined): Patch | null {
  if (patch.main && shape) return null;
  const next = shape ? { ...plainPatch(patch), shape } : plainPatch(patch);
  if (shape && patch.side === "back") {
    const preset = fittedPatch({ ...next, ...ROCKER_PRESETS[shape] });
    if (preset) return preset;
  }
  const scales = [next.scale];
  for (let scale = Math.min(next.scale, shape ? 1.65 : 0.85); scale >= 0.12; scale = Math.round((scale - 0.05) * 100) / 100) scales.push(scale);
  for (const scale of scales) {
    const candidate = fittedPatch({ ...next, scale });
    if (candidate) return candidate;
  }
  return null;
}

// A copy lands beside the original; the first offset that stays on the fabric wins. Main patches and rockers become plain patches.
export function duplicateItem(item: Item, id: string): Item | null {
  let base: Item = item;
  if (item.kind === "patch") {
    const plain = plainPatch(item);
    delete plain.main;
    base = { ...plain, scale: item.main || isRocker(item) ? 0.6 : Math.min(item.scale, 0.85), ...(item.main || isRocker(item) ? { rotation: 0 } : {}) };
  }
  const step = Math.max(0.12, footprint(base).x * 0.6);
  const offsets: [number, number][] = [[step, 0], [-step, 0], [0, -step], [0, step], [step, -step], [-step, -step], [step, step], [-step, step]];
  for (const [dx, dy] of offsets) {
    const result = itemSchema.safeParse({ ...base, id, x: Math.round((base.x + dx) * 1000) / 1000, y: Math.round((base.y + dy) * 1000) / 1000 });
    if (result.success && fitsSurface(result.data)) return result.data;
  }
  return null;
}

export function promoteMainPatch(design: Design, id: string): Design {
  const target = design.items.find((item) => item.id === id);
  if (!target || target.kind !== "patch") throw new Error("Bitte wähle einen Patch als Hauptpatch aus.");
  return designSchema.parse({
    ...upgradeDesign(design),
    items: design.items.map((item) => item.kind !== "patch" ? item : item.id === id
      ? { ...plainPatch(item), main: true, side: "back", x: 0, y: -0.15, rotation: 0, scale: 1.35 }
      : item.main ? { ...item, main: false, scale: 0.62 } : item),
  });
}

export function imageUrl(image: PatchImage): string {
  switch (image.provider) {
    case "tmdb": return `https://image.tmdb.org/t/p/w342${image.path}`;
    case "openlibrary": return `https://covers.openlibrary.org/b/id/${image.id}-M.jpg?default=false`;
    case "local": return localPatchUrl(image.id);
    default: {
      const exhaustive: never = image;
      return exhaustive;
    }
  }
}

export function surfacePoint(x: number, y: number, side: Side) {
  const radius = 1.13 + 0.08 * Math.sin((y + 1.55) / 3.1 * Math.PI);
  const depth = 0.42;
  const z = depth * Math.sqrt(Math.max(0, 1 - (x / radius) ** 2));
  const sign = side === "front" ? 1 : -1;
  return { x, y, z: sign * z, angle: sign * Math.atan2(depth * x, radius * radius * Math.sqrt(1 - (x / radius) ** 2)) + (side === "back" ? Math.PI : 0) };
}

export function validItemUpdate(item: Item, update: Partial<Pick<Item, "x" | "y" | "scale" | "rotation" | "side">>): Item | null {
  const result = itemSchema.safeParse({ ...item, ...update });
  return result.success && fitsSurface(result.data) ? result.data : null;
}
