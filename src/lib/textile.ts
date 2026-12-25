import type { PatchShape } from "./design";

export function grain(x: number, y: number, salt = 0): number {
  let value = Math.imul(x + salt * 101, 374761393) ^ Math.imul(y + salt * 67, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, y: number, period: number, salt: number, periodY = period): number {
  const ix = Math.floor(x); const iy = Math.floor(y);
  const fx = x - ix; const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
  const sample = (a: number, b: number) => grain((a + period) % period, (b + periodY) % periodY, salt);
  const top = sample(ix, iy) * (1 - sx) + sample(ix + 1, iy) * sx;
  const bottom = sample(ix, iy + 1) * (1 - sx) + sample(ix + 1, iy + 1) * sx;
  return top * (1 - sy) + bottom * sy;
}

export function textilePixels(size: number, denim: boolean) {
  const color = new Uint8ClampedArray(size * size * 4);
  const height = new Uint8ClampedArray(size * size * 4);
  const roughness = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = (y * size + x) * 4;
      const u = x / size; const v = y / size;
      const wash = denim ? smoothNoise(u * 4, v * 4, 4, 7) * 0.55
        + smoothNoise(u * 16, v * 16, 16, 11) * 0.3 + smoothNoise(u * 64, v * 64, 64, 13) * 0.15
        : smoothNoise(u * 8, v * 8, 8, 7);
      const fiber = grain(x, y, 3);
      const yarns = 256;
      const warp = ((Math.floor(u * yarns) - Math.floor(v * yarns) + yarns) % 4) < 3;
      const thread = Math.sin((warp ? u : v) * yarns * Math.PI) ** 2;
      const slub = smoothNoise(u * 64, v * 4, 64, 19, 4);
      const relief = denim ? 80 + thread * 72 + (warp ? 15 : -9) + slub * 24 + fiber * 14 : 90 + fiber * 35 + wash * 60;
      const fade = wash * 25 + slub * 6 + fiber * 4;
      const value = denim ? thread * 3 + fade : wash * 8 + fiber * 3;
      color[index] = denim ? (warp ? 34 : 43) + value : 18 + value;
      color[index + 1] = denim ? (warp ? 56 : 64) + value : 19 + value;
      color[index + 2] = denim ? (warp ? 84 : 89) + value * 0.86 : 21 + value;
      color[index + 3] = 255;
      height[index] = height[index + 1] = height[index + 2] = relief;
      height[index + 3] = 255;
      roughness[index] = roughness[index + 1] = roughness[index + 2] = denim ? 206 + wash * 30 + fiber * 15 : 145 + wash * 45;
      roughness[index + 3] = 255;
    }
  }
  return { color, height, roughness };
}

export const PATCH_RATIO = 0.62;
export const LOCAL_PATCH_RATIO = 1;
export const ROCKER_RATIO = 0.2;
export const ROCKER_SAG = 0.12;

export function patchEdge(x: number, y: number, salt: number, halfHeight = PATCH_RATIO / 2) {
  const horizontal = Math.abs(y) >= halfHeight - 0.001;
  const t = horizontal ? x : y;
  const ripple = (Math.sin(t * 91 + salt) + Math.sin(t * 173 + salt * 2) * 0.45) * 0.003;
  return {
    x: x * (1 - 0.014 * (1 + Math.sin(y * 47 + salt))) - (horizontal ? 0 : Math.sign(x) * Math.abs(ripple)),
    y: y * (1 - 0.021 * (1 + Math.sin(x * 53 + salt))) - (horizontal ? Math.sign(y) * Math.abs(ripple) : 0),
  };
}

export function stitchLayout(salt: number, ratio = PATCH_RATIO) {
  const stitches: { x: number; y: number; angle: number; length: number }[] = [];
  const row = ratio / 2 - 0.03;
  const span = ratio - 0.09;
  for (let edge = 0; edge < 4; edge++) {
    const horizontal = edge < 2;
    const count = horizontal ? 32 : Math.max(3, Math.round(19 * ratio / PATCH_RATIO));
    for (let i = 0; i < count; i++) {
      const jitter = grain(i, edge, salt);
      const t = (i + 0.5) / count;
      stitches.push({
        x: horizontal ? -0.465 + t * 0.93 : (edge === 2 ? -0.469 : 0.469) + (jitter - 0.5) * 0.008,
        y: horizontal ? (edge === 0 ? -row : row) + (jitter - 0.5) * 0.009 : -span / 2 + t * span,
        angle: (horizontal ? 0 : Math.PI / 2) + (jitter - 0.5) * 0.48,
        length: 0.013 + grain(i, edge, salt + 4) * 0.008,
      });
    }
  }
  return stitches;
}

// Bends a flat band (u across, v up) into a rocker arc; dir 1 arches up, -1 hangs down.
export function rockerPoint(u: number, v: number, dir: 1 | -1, sag = ROCKER_SAG) {
  const slope = -8 * sag * u * dir;
  const length = Math.hypot(slope, 1);
  return {
    x: u - slope * v / length,
    y: dir * sag * (1 - 4 * u * u) - dir * sag / 2 + v / length,
    angle: Math.atan(slope),
  };
}

export function patchPoint(u: number, v: number, shape?: PatchShape) {
  return shape ? rockerPoint(u, v, shape === "rocker-top" ? 1 : -1) : { x: u, y: v, angle: 0 };
}

export type WearMark = { kind: "stain" | "burn" | "hole"; theta: number; y: number; radius: number; phase: number };
export const WEAR_EDGE = [0.3, 1, 1.4, 1.8] as const;
const DENIM_BASE = [[0.78, 0.8, 0.86], [0.86, 0.88, 0.92], [0.9, 0.91, 0.94], [0.94, 0.94, 0.95]] as const;
const DENIM_FADE = [[0.14, 0.12, 0.08], [0.14, 0.12, 0.08], [0.2, 0.17, 0.11], [0.26, 0.22, 0.14]] as const;
const WEATHER = [0, 0, 0.35, 0.6] as const;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smoothstep = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

// Stains, burns and holes sit at fixed places per seed, so more wear only adds marks.
export function wearMarks(salt: number, wear: number): WearMark[] {
  const marks: WearMark[] = [];
  const value = (i: number, k: number) => grain(i, k, salt + 7919);
  const add = (kind: WearMark["kind"], i: number, theta: number, y: number, radius: number) =>
    marks.push({ kind, theta, y, radius, phase: value(i, 20 + marks.length) * Math.PI * 2 });
  if (wear < 2) return marks;
  for (let i = 0; i < (wear >= 3 ? 6 : 3); i++) add("stain", i, -Math.PI + value(i, 1) * Math.PI * 2, -1.25 + value(i, 2) * 2.1, 0.08 + value(i, 3) * 0.1);
  if (wear < 3) return marks;
  for (let i = 0; i < 3 + (value(0, 4) < 0.5 ? 0 : 1); i++) add("burn", i, -Math.PI + value(i, 5) * Math.PI * 2, -1.2 + value(i, 6) * 2, 0.05 + value(i, 7) * 0.04);
  for (const side of [-1, 1]) add("hole", side + 1, side * (1.57 + (value(side + 1, 8) - 0.5) * 0.3), -0.8 + value(side + 1, 9), 0.05 + value(side + 1, 10) * 0.03);
  add("hole", 3, (value(3, 8) < 0.5 ? -1 : 1) * (0.35 + value(3, 9) * 2.4), -1.42, 0.05 + value(3, 10) * 0.03);
  return marks;
}

// Horizontal arc length per radian around the flattened vest body.
export function surfaceStretch(theta: number) {
  return Math.hypot(Math.cos(theta) * 1.17, Math.sin(theta) * 0.42);
}

// Radius of a mark's frayed outline in the given direction.
export function markRim(mark: WearMark, angle: number) {
  const p = mark.phase;
  return mark.radius * (1 + 0.22 * Math.sin(3 * angle + p) + 0.12 * Math.sin(5 * angle + 2 * p)
    + 0.05 * Math.sin(11 * angle + 3 * p) + 0.03 * Math.sin(17 * angle + p));
}

// Distance to a mark on the unrolled garment surface; 1 is its rim.
export function markDistance(mark: WearMark, theta: number, y: number) {
  let turn = theta - mark.theta;
  turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
  const dx = turn * surfaceStretch(mark.theta); const dy = y - mark.y;
  return Math.hypot(dx, dy) / markRim(mark, Math.atan2(dy, dx));
}

// RGB multipliers and opacity of one mark at a normalised distance.
export function markShade(mark: WearMark, distance: number, denim: boolean): [number, number, number, number] {
  if (distance >= 1.6) return [1, 1, 1, 1];
  if (mark.kind === "stain") {
    const stain = smoothstep(1, 0.55, distance) * 0.7 + Math.exp(-(((distance - 0.92) / 0.07) ** 2)) * 0.25;
    return [1 - stain * 0.38, 1 - stain * 0.4, 1 - stain * 0.45, 1];
  }
  if (mark.kind === "burn") {
    const core = smoothstep(0.75, 0.35, distance);
    const halo = smoothstep(1.35, 0.75, distance) * (1 - core);
    return [(1 - core * 0.82) * (1 - halo * 0.38), (1 - core * 0.85) * (1 - halo * 0.5), (1 - core * 0.87) * (1 - halo * 0.62), 1];
  }
  const alpha = clamp((distance - 1) * 4 + 0.5);
  const rim = smoothstep(1.5, 1, distance);
  return denim ? [1 + rim * 0.8, 1 + rim * 0.75, 1 + rim * 0.5, alpha] : [1 - rim * 0.35, 1 - rim * 0.35, 1 - rim * 0.35, alpha];
}

export const WEAR_MAP_UNIT = 127;

// Wear map for the vest's second UV set. Multipliers are stored ×127 in R, B and A; G holds the
// opacity because three's alphaMap and shadow pass read that channel.
export function wearPixels(width: number, height: number, marks: readonly WearMark[], denim: boolean) {
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = pixels[i + 2] = pixels[i + 3] = WEAR_MAP_UNIT;
    pixels[i + 1] = 255;
  }
  for (const mark of marks) {
    const reach = mark.radius * 1.42 * 1.6;
    const bottom = Math.max(0, Math.floor((mark.y - reach + 1.55) / 3.1 * height));
    const top = Math.min(height - 1, Math.ceil((mark.y + reach + 1.55) / 3.1 * height));
    const span = Math.min(Math.floor(width / 2) - 1, Math.ceil(reach / surfaceStretch(mark.theta) / (Math.PI * 2) * width) + 1);
    const center = Math.round((mark.theta + Math.PI) / (Math.PI * 2) * width);
    for (let row = bottom; row <= top; row++) {
      const y = -1.55 + (row + 0.5) / height * 3.1;
      for (let step = -span; step <= span; step++) {
        const column = ((center + step) % width + width) % width;
        const [r, g, b, a] = markShade(mark, markDistance(mark, -Math.PI + (column + 0.5) / width * Math.PI * 2, y), denim);
        const index = (row * width + column) * 4;
        pixels[index] = Math.min(255, Math.round(pixels[index] * r));
        pixels[index + 1] = Math.round(pixels[index + 1] * a);
        pixels[index + 2] = Math.min(255, Math.round(pixels[index + 2] * g));
        pixels[index + 3] = Math.min(255, Math.round(pixels[index + 3] * b));
      }
    }
  }
  return pixels;
}

// Sun bleach and desert dust as RGB multipliers; exactly neutral below wear level 2.
export function weathering(theta: number, y: number, denim: boolean, wear: number): [number, number, number] {
  if (wear < 2) return [1, 1, 1];
  let r = 1; let g = 1; let b = 1;
  const u = (theta + Math.PI) / (Math.PI * 2);
  if (denim) {
    const bleach = smoothstep(0.5, 0.85, smoothNoise(u * 6, (y + 1.55) * 2, 6, 23, 64)) * WEATHER[wear];
    r *= 1 + bleach * 0.9; g *= 1 + bleach * 0.8; b *= 1 + bleach * 0.5;
  }
  const dust = clamp((-0.3 - y) / 1.25) ** 1.5 * WEATHER[wear] * (0.7 + 0.6 * smoothNoise(u * 12, (y + 1.55) * 4, 12, 29, 64));
  const tint = denim ? [2.2, 1.85, 1.25] : [3.2, 2.9, 2.4];
  return [r * (1 + (tint[0] - 1) * dust), g * (1 + (tint[1] - 1) * dust), b * (1 + (tint[2] - 1) * dust)];
}

// Vertex tint of the vest body: worn edges, slight folds, then weathering. edgeTheta follows the front opening.
export function garmentShade(theta: number, x: number, y: number, denim: boolean, wear: number, edgeTheta = 0.12): [number, number, number] {
  const hem = Math.exp(-(((y + 1.49) / 0.075) ** 2));
  const placket = Math.exp(-(((Math.abs(theta) - edgeTheta) / 0.055) ** 2));
  const arm = y > 0.45 && y < 1.39 ? Math.exp(-(((Math.abs(Math.sin(theta)) - 0.82) / 0.045) ** 2)) : 0;
  const edge = Math.min(1, (hem + placket + arm) * WEAR_EDGE[wear]);
  const [wr, wg, wb] = weathering(theta, y, denim, wear);
  if (!denim) {
    const scuff = wear >= 2 ? edge * 0.3 : 0;
    return [(1 + scuff) * wr, (1 + scuff * 0.95) * wg, (1 + scuff * 0.85) * wb];
  }
  const fold = Math.sin(x * 9 + Math.sin(y * 4) * 0.8) * 0.025;
  const base = DENIM_BASE[wear]; const fade = DENIM_FADE[wear];
  return [(base[0] + edge * fade[0] + fold) * wr, (base[1] + edge * fade[1] + fold) * wg, (base[2] + edge * fade[2] + fold) * wb];
}
