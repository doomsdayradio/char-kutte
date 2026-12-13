import { describe, expect, it } from "vitest";
import { neckEdge, neckWarp } from "../src/lib/cloth";
import { GARMENT_COLUMNS, GARMENT_ROWS, garmentMesh, garmentThreads, isCut } from "../src/lib/garment";
import {
  garmentShade, markDistance, markShade, patchEdge, patchPoint, rockerPoint, stitchLayout, textilePixels,
  WEAR_MAP_UNIT, wearMarks, wearPixels, weathering, type WearMark,
} from "../src/lib/textile";

describe("procedural textile surfaces", () => {
  it("creates reproducible non-flat denim color, relief and roughness distinct from leather", () => {
    const denim = textilePixels(96, true);
    expect(textilePixels(96, true)).toEqual(denim);
    expect(textilePixels(96, false).color).not.toEqual(denim.color);
    for (const channel of [denim.color, denim.height, denim.roughness]) {
      expect(channel).toHaveLength(96 * 96 * 4);
      const values = Array.from(channel).filter((_, i) => i % 4 === 0);
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(15);
    }
  });

  it("varies stitches per patch while keeping their complete footprint within the border", () => {
    const stitches = stitchLayout(123);
    expect(stitchLayout(123)).toEqual(stitches);
    expect(stitchLayout(124)).not.toEqual(stitches);
    expect(new Set(stitches.map((stitch) => stitch.length)).size).toBeGreaterThan(20);
    for (const stitch of stitches) {
      expect(Math.abs(stitch.x) + stitch.length / 2).toBeLessThan(0.49);
      expect(Math.abs(stitch.y) + stitch.length / 2).toBeLessThan(0.3);
    }
    const edges = Array.from({ length: 50 }, (_, i) => patchEdge(-0.5 + i / 49, 0.31, 123));
    expect(new Set(edges.map((edge) => edge.y)).size).toBeGreaterThan(20);
    for (const edge of edges) {
      expect(Math.abs(edge.x)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(edge.y)).toBeLessThanOrEqual(0.31);
    }
  });

  it("bends rocker bands into arcs inside their footprint with stitches on the band", () => {
    expect(patchPoint(0.3, 0.1)).toEqual({ x: 0.3, y: 0.1, angle: 0 });
    expect(rockerPoint(0, 0, 1).y).toBeCloseTo(0.06);
    expect(rockerPoint(0.5, 0, 1).y).toBeCloseTo(-0.06);
    expect(rockerPoint(0, 0, -1).y).toBeCloseTo(-0.06);
    for (const dir of [1, -1] as const) {
      for (let i = 0; i <= 20; i++) {
        for (const v of [-0.1, 0, 0.1]) {
          const u = -0.5 + i / 20;
          const point = rockerPoint(u, v, dir);
          expect(Math.abs(point.x)).toBeLessThanOrEqual(0.545);
          expect(Math.abs(point.y)).toBeLessThanOrEqual(0.16);
          expect(rockerPoint(-u, v, dir).x).toBeCloseTo(-point.x);
        }
      }
    }
    const stitches = stitchLayout(5, 0.2);
    expect(stitches).toHaveLength(32 * 2 + 6 * 2);
    for (const stitch of stitches) expect(Math.abs(stitch.y) + stitch.length / 2).toBeLessThan(0.1);
    expect(Math.abs(patchEdge(0.2, 0.1, 5, 0.1).y)).toBeLessThanOrEqual(0.1);
    expect(patchEdge(0.2, 0.1, 5, 0.1).y).toBeLessThan(patchEdge(0.2, 0.1, 5).y);
  });
});

describe("worn garment", () => {
  const legacy = (theta: number, x: number, y: number) => {
    const hem = Math.exp(-(((y + 1.49) / 0.075) ** 2));
    const placket = Math.exp(-(((Math.abs(theta) - 0.12) / 0.055) ** 2)) * (y < 0.95 ? 1 : 0);
    const arm = y > 0.45 && y < 1.39 ? Math.exp(-(((Math.abs(Math.sin(theta)) - 0.82) / 0.045) ** 2)) : 0;
    const wear = Math.min(1, hem + placket + arm);
    const fold = Math.sin(x * 9 + Math.sin(y * 4) * 0.8) * 0.025;
    return [0.86 + wear * 0.14 + fold, 0.88 + wear * 0.12 + fold, 0.92 + wear * 0.08 + fold];
  };

  it("keeps the familiar look at the default wear and leaves new leather untouched", () => {
    for (let i = 0; i < 200; i++) {
      const theta = -Math.PI + (i * 0.731 % 1) * Math.PI * 2;
      const y = -1.55 + (i * 0.377 % 1) * 2.49;
      const x = Math.sin(theta) * 1.2;
      expect(garmentShade(theta, x, y, true, 1)).toEqual(legacy(theta, x, y));
      for (const wear of [0, 1]) expect(garmentShade(theta, x, y, false, wear)).toEqual([1, 1, 1]);
    }
    expect(garmentShade(0, 0, -0.5, true, 0)[2]).toBeLessThan(garmentShade(0, 0, -0.5, true, 1)[2]);
  });

  it("adds deterministic marks per seed and only cuts holes at the highest level", () => {
    expect(wearMarks(9, 0)).toEqual([]);
    expect(wearMarks(9, 1)).toEqual([]);
    expect(wearMarks(9, 2).map((mark) => mark.kind)).toEqual(["stain", "stain", "stain"]);
    const worst = wearMarks(9, 3);
    expect(wearMarks(9, 3)).toEqual(worst);
    expect(worst.slice(0, 3)).toEqual(wearMarks(9, 2));
    expect(worst.filter((mark) => mark.kind === "hole")).toHaveLength(3);
    expect(worst.filter((mark) => mark.kind === "burn").length).toBeGreaterThanOrEqual(3);
    expect(wearMarks(10, 3)).not.toEqual(worst);
    for (const hole of worst.filter((mark) => mark.kind === "hole")) {
      expect(markDistance(hole, hole.theta, hole.y)).toBe(0);
      expect(markShade(hole, 0, true)[3]).toBe(0);
      expect(markShade(hole, 1.2, true)[0]).toBeGreaterThan(1);
      expect(markShade(hole, 1.2, false)[0]).toBeLessThan(1);
    }
    for (const mark of worst) expect(markShade(mark, 1.6, true)).toEqual([1, 1, 1, 1]);
    const hem = weathering(3, -1.45, false, 3);
    const chest = weathering(3, 0.4, false, 3);
    expect(hem[0]).toBeGreaterThan(chest[0] + 0.3);
    expect(weathering(3, -1.45, false, 2)[0]).toBeLessThan(hem[0]);
  });

  it("paints marks into a seamlessly wrapping wear map that stays neutral elsewhere", () => {
    const neutral = [WEAR_MAP_UNIT, 255, WEAR_MAP_UNIT, WEAR_MAP_UNIT];
    const blank = wearPixels(16, 8, [], true);
    for (let i = 0; i < blank.length; i += 4) expect(Array.from(blank.slice(i, i + 4))).toEqual(neutral);
    const hole: WearMark = { kind: "hole", theta: 1.2, y: 0, radius: 0.08, phase: 0 };
    const burn: WearMark = { kind: "burn", theta: -1, y: -0.5, radius: 0.08, phase: 1 };
    const stain: WearMark = { kind: "stain", theta: Math.PI - 0.01, y: 0.5, radius: 0.12, phase: 2 };
    const pixels = wearPixels(512, 256, [hole, burn, stain], true);
    const at = (theta: number, y: number) => {
      const index = (Math.floor((y + 1.55) / 3.1 * 256) * 512 + Math.floor((theta + Math.PI) / (Math.PI * 2) * 512)) * 4;
      return Array.from(pixels.slice(index, index + 4));
    };
    expect(at(hole.theta, hole.y)[1]).toBe(0);
    expect(at(burn.theta, burn.y)[0]).toBeLessThan(WEAR_MAP_UNIT * 0.3);
    expect(at(Math.PI - 0.005, 0.5)[0]).toBeLessThan(WEAR_MAP_UNIT);
    expect(at(-Math.PI + 0.005, 0.5)[0]).toBeLessThan(WEAR_MAP_UNIT);
    expect(at(0, 1.2)).toEqual(neutral);
  });

  it("builds the vest with one smooth V-neck line and no flipped cells", () => {
    const mesh = garmentMesh(true, 1);
    const stride = GARMENT_COLUMNS + 1;
    expect(mesh.positions).toHaveLength((GARMENT_ROWS + 1) * stride * 3);
    const theta = (row: number, column: number) => mesh.wearUvs[(row * stride + column) * 2] * Math.PI * 2 - Math.PI;
    for (let row = 0; row < GARMENT_ROWS; row++) {
      const front = Array.from({ length: 40 }, (_, i) => 60 + i).filter((column) => isCut(row, column));
      expect(front).toEqual([77, 78, 79, 80, 81, 82]);
    }
    for (let row = 0; row <= GARMENT_ROWS; row++) {
      const y = -1.55 + row / GARMENT_ROWS * 3.1;
      expect(theta(row, 77)).toBeCloseTo(-neckEdge(y), 5);
      expect(theta(row, 83)).toBeCloseTo(neckEdge(y), 5);
    }
    let smallest = Infinity;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const [a, b, c] = mesh.indices.slice(i, i + 3).map((index) => [mesh.wearUvs[index * 2], mesh.wearUvs[index * 2 + 1]]);
      smallest = Math.min(smallest, (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    }
    expect(smallest).toBeGreaterThan(0);
  });

  it("frays only worn denim: the hem first, then armholes and holes", () => {
    const marks = wearMarks(9, 3);
    for (const [denim, wear] of [[false, 3], [true, 0], [true, 1]] as const) {
      expect(garmentThreads(denim, wear, marks, 9).positions).toHaveLength(0);
    }
    const hem = garmentThreads(true, 2, wearMarks(9, 2), 9);
    const worst = garmentThreads(true, 3, marks, 9);
    expect(garmentThreads(true, 3, marks, 9)).toEqual(worst);
    expect(hem.positions.length).toBeGreaterThan(150 * 6);
    for (let i = 1; i < hem.positions.length; i += 3) expect(hem.positions[i]).toBeLessThan(-1.54);
    expect(worst.positions.length).toBeGreaterThan(hem.positions.length * 3);
    expect(worst.colors).toHaveLength(worst.positions.length);
    expect(worst.positions.every(Number.isFinite)).toBe(true);
  });

  it("warps the neck columns into a smooth monotonic V without moving the rest of the vest", () => {
    expect(neckWarp(0.05, 0.5)).toBe(0.05);
    expect(neckWarp(-2, 1.4)).toBe(-2);
    expect(neckWarp(Math.PI * 6 / 160, 1.3)).toBeCloseTo(neckEdge(1.3));
    for (const y of [0.94, 1.1, 1.3, 1.55]) {
      let previous = -Infinity;
      for (let i = 0; i <= 160; i++) {
        const theta = neckWarp(-Math.PI + i / 80 * Math.PI, y);
        expect(theta).toBeGreaterThan(previous);
        previous = theta;
      }
    }
  });
});
