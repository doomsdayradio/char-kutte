import { type Category, type Design, DEFAULT_SEED, DEFAULT_WEAR, designSchema, EXTRA_TYPES, fitsSurface, type Item, ROCKER_PRESETS, type Side, WEAR_NAMES } from "./design";

const titles: Record<Category, readonly string[]> = {
  band: ["BLACK SABBATH", "IRON MAIDEN", "MOTÖRHEAD", "JUDAS PRIEST", "DIO", "GOJIRA", "SLAYER", "OPETH", "DEATH", "TOOL", "METALLICA", "BATHORY"],
  film: ["ALIEN", "BLADE RUNNER", "MAD MAX", "THE THING", "DUNE"],
  book: ["DUNE", "DER HERR DER RINGE", "FRANKENSTEIN", "DRACULA", "NEUROMANCER"],
};
const colors = ["#e6d5a4", "#d05043", "#bdc5c6", "#bb9f6a", "#dce8dc"];
export const CREW_NAMES = ["ROSTKRÄHEN", "ASCHEKINDER", "DÜNENGEISTER", "SANDWÖLFE", "SCHROTTENGEL", "STAUBPROPHETEN", "FUNKSTILLE", "LETZTE WELLE"] as const;
export const ZONE_NAMES = ["ZONE 7", "SEKTOR ASCHE", "ÖDLAND OST", "KRATERSTADT", "DÜNENRAND", "TOTE MEILE", "FUNKTURM 9"] as const;
const extraSlots: readonly { side: Side; x: number; y: number }[] = [
  { side: "front", x: -0.53, y: 0.34 }, { side: "front", x: 0.53, y: 0.34 },
  { side: "front", x: -0.53, y: -0.2 }, { side: "front", x: 0.53, y: -0.2 },
  { side: "front", x: -0.53, y: -0.74 }, { side: "front", x: 0.53, y: -0.74 },
  { side: "front", x: -0.53, y: -1.3 }, { side: "front", x: 0.53, y: -1.3 },
  { side: "back", x: -0.8, y: -0.3 }, { side: "back", x: 0.8, y: -0.3 },
  { side: "back", x: -0.45, y: -1.3 }, { side: "back", x: 0.45, y: -1.3 },
];

export function checksum(bytes: Uint8Array): number {
  let hash = 2166136261;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 16777619);
  return hash >>> 0;
}

export function emptyDesign(seed = DEFAULT_SEED): Design {
  if (!/^[0-9a-f]+$/i.test(seed)) throw new Error("Ein Seed darf nur Hex-Zeichen enthalten.");
  return { version: 3, seed: seed.toLowerCase(), material: "denim", wear: DEFAULT_WEAR, items: [] };
}

export function randomSeed(random: () => number = Math.random, length = 12): string {
  return Array.from({ length }, () => Math.min(15, Math.floor(random() * 16)).toString(16)).join("");
}

// A complete Doomsday Radio character: crew name above, home zone below, worn to taste.
export function rollDesign(random: () => number = Math.random): Design {
  const pick = <T,>(list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  const seed = randomSeed(random);
  const base = generateDesign(seed, 2);
  const color = pick(colors);
  // Seed layouts may repeat a title; a rolled character wears each one only once.
  const used = new Set<string>();
  const items: Item[] = base.items
    .filter((item) => item.id !== "seed-star" && !item.id.startsWith("seed-back-0-") && !item.id.startsWith("seed-back-3-"))
    .map((item) => {
      if (item.kind !== "patch") return item;
      const free = titles[item.category].filter((title) => !used.has(title));
      const label = used.has(item.label) && free.length ? pick(free) : item.label;
      used.add(label);
      return label === item.label ? item : { ...item, label };
    });
  items.push(
    { id: "roll-crew", kind: "patch", category: "band", label: pick(CREW_NAMES), color, shape: "rocker-top", side: "back", ...ROCKER_PRESETS["rocker-top"] },
    { id: "roll-zone", kind: "patch", category: "band", label: pick(ZONE_NAMES), color, shape: "rocker-bottom", side: "back", ...ROCKER_PRESETS["rocker-bottom"] },
  );
  const kinds = EXTRA_TYPES.filter((kind) => kind !== "stud");
  const slots = [...extraSlots];
  for (let count = 3 + Math.floor(random() * 4); count > 0 && slots.length; count--) {
    const [slot] = slots.splice(Math.floor(random() * slots.length) % slots.length, 1);
    const extra: Item = { id: `roll-extra-${count}`, kind: pick(kinds), ...slot, scale: Math.round((0.13 + random() * 0.05) * 100) / 100, rotation: Math.round(random() * 50 - 25) + 0 };
    if (fitsSurface(extra)) items.push(extra);
  }
  return designSchema.parse({ version: 3, seed, material: random() < 0.55 ? "denim" : "leather", wear: 1 + Math.floor(random() * (WEAR_NAMES.length - 1)) % (WEAR_NAMES.length - 1), items });
}

export function generateDesign(seed = DEFAULT_SEED, version: 1 | 2 = 2): Design {
  if (!/^[0-9a-f]+$/i.test(seed)) throw new Error("Ein Seed darf nur Hex-Zeichen enthalten.");
  seed = seed.toLowerCase();
  let state = checksum(new TextEncoder().encode(seed));
  const random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const items: Design["items"] = [];
  for (const side of ["front", "back"] as const) {
    for (let row = 0; row < 4; row++) {
      for (const column of [-1, 1]) {
        const category: Category = row < 2 ? "band" : pick(["band", "film", "book"] as const);
        items.push({
          id: `seed-${side}-${row}-${column}`, kind: "patch", category, side,
          x: column * 0.53, y: 0.61 - row * 0.54, scale: 0.62,
          rotation: Math.round(random() * 12 - 6) + 0, label: pick(titles[category]), color: pick(colors),
        });
      }
    }
    for (let i = 0; i < 6; i++) {
      items.push({ id: `stud-${side}-${i}`, kind: "stud", side, x: i < 3 ? -0.89 : 0.89, y: 0.6 - (i % 3) * 0.6, scale: 0.12, rotation: 0 });
    }
  }
  items.push({ id: "seed-star", kind: "star", side: "back", x: 0, y: -0.17, scale: 0.26, rotation: 0 });
  const design: Design = { version, seed, material: random() > 0.4 ? "denim" : "leather", items };
  if (version === 2) {
    const main = items.find((item) => item.id === "seed-back-1--1")!;
    design.items = items.filter((item) => !item.id.startsWith("seed-back-1-") && !item.id.startsWith("seed-back-2-"));
    if (main.kind === "patch") design.items.push({ ...main, id: "seed-main", main: true, x: 0, y: -0.15, rotation: 0, scale: 1.35 });
    const star = design.items.find((item) => item.id === "seed-star")!;
    star.y = -1.25;
  }
  return design;
}
