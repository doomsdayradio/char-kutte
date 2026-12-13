import { garmentSurface, neckEdge, neckWarp } from "./cloth";
import { garmentShade, grain, markDistance, markRim, surfaceStretch, type WearMark } from "./textile";

export const GARMENT_ROWS = 88;
export const GARMENT_COLUMNS = 160;
const STRIDE = GARMENT_COLUMNS + 1;
const LIFT = 1.004;
const WEFT = [0.89, 0.9, 0.86] as const;
const WARP = [0.42, 0.5, 0.62] as const;

export function isArmhole(theta: number, y: number) {
  return Math.abs(Math.sin(theta)) > 0.82 && y > 0.48 && y < 1.36;
}

const cellTheta = (column: number) => -Math.PI + (column + 0.5) / GARMENT_COLUMNS * Math.PI * 2;
const cellY = (row: number) => -1.55 + (row + 0.5) / GARMENT_ROWS * 3.1;
const rowY = (row: number) => -1.55 + row / GARMENT_ROWS * 3.1;
const columnTheta = (column: number) => -Math.PI + column / GARMENT_COLUMNS * Math.PI * 2;

// Surface angle of a point given in vest coordinates, the inverse of garmentSurface's x.
export function surfaceTheta(x: number, y: number, side: "front" | "back") {
  const radius = 1.13 + 0.08 * Math.sin((y + 1.55) / 3.1 * Math.PI);
  const across = Math.max(-1, Math.min(1, x / radius));
  return Math.atan2(across, (side === "front" ? 1 : -1) * Math.sqrt(1 - across * across));
}

// Cells are cut at their unwarped centres; the neck warp then bends the cut into one clean V.
export function isCut(row: number, column: number) {
  const theta = cellTheta(column);
  return isArmhole(theta, cellY(row)) || Math.abs(theta) < 0.1;
}

export function garmentMesh(denim: boolean, wear: number) {
  const count = (GARMENT_ROWS + 1) * STRIDE;
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const wearUvs = new Float32Array(count * 2);
  const colors = new Float32Array(count * 3);
  const indices: number[] = [];
  for (let row = 0; row <= GARMENT_ROWS; row++) {
    const y = rowY(row);
    const edgeTheta = y < 0.95 ? 0.12 : neckEdge(y) + 0.002;
    for (let column = 0; column <= GARMENT_COLUMNS; column++) {
      const vertex = row * STRIDE + column;
      const theta = neckWarp(columnTheta(column), y);
      const point = garmentSurface(theta, y);
      const u = (theta + Math.PI) / (Math.PI * 2);
      positions.set(point, vertex * 3);
      uvs.set([u * 2.5, row / GARMENT_ROWS * 1.5], vertex * 2);
      wearUvs.set([u, row / GARMENT_ROWS], vertex * 2);
      colors.set(garmentShade(theta, point[0], point[1], denim, wear, edgeTheta), vertex * 3);
    }
  }
  for (let row = 0; row < GARMENT_ROWS; row++) {
    for (let column = 0; column < GARMENT_COLUMNS; column++) {
      if (isCut(row, column)) continue;
      const a = row * STRIDE + column;
      const b = a + STRIDE;
      indices.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return { positions, uvs, wearUvs, colors, indices };
}

// Loose denim threads: a frayed hem from level 2, frayed armholes and threads across holes at level 3.
export function garmentThreads(denim: boolean, wear: number, marks: readonly WearMark[], salt: number) {
  const positions: number[] = [];
  const colors: number[] = [];
  if (!denim || wear < 2) return { positions: new Float32Array(), colors: new Float32Array() };
  let serial = 0;
  const random = (k: number) => grain(serial, k, salt + 4057);
  const mix = (t: number) => WEFT.map((value, index) => value + (WARP[index] - value) * t);
  const add = (points: readonly (readonly [number, number])[], color: readonly number[]) => {
    for (let i = 1; i < points.length; i++) {
      for (const [theta, y] of [points[i - 1], points[i]]) {
        const [x, py, z] = garmentSurface(theta, y);
        positions.push(x * LIFT, py, z * LIFT);
        colors.push(...color);
      }
    }
  };
  const hem = wear >= 3 ? 320 : 190;
  for (let i = 0; i < hem; i++, serial++) {
    const theta = -Math.PI + (i + random(1)) / hem * Math.PI * 2;
    if (Math.abs(theta) < 0.125) continue;
    const length = 0.01 + random(2) ** 2 * 0.04;
    add([[theta, -1.546], [theta + (random(3) - 0.5) * 0.015, -1.55 - length]], mix(random(4)));
  }
  if (wear < 3) return { positions: new Float32Array(positions), colors: new Float32Array(colors) };
  for (let row = 0; row < GARMENT_ROWS; row++) {
    for (let column = 0; column < GARMENT_COLUMNS; column++) {
      if (!isArmhole(cellTheta(column), cellY(row))) continue;
      for (const [rows, columns] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        if (isCut(row + rows, (column + columns + GARMENT_COLUMNS) % GARMENT_COLUMNS)) continue;
        for (let k = 0; k < 2; k++, serial++) {
          const t = random(1);
          const length = (0.006 + random(2) * 0.026) * (rows === -1 ? 0.6 : 1);
          if (rows !== 0) {
            const theta = columnTheta(column + t);
            const edge = rowY(row + (rows > 0 ? 1 : 0));
            add([[theta, edge + rows * 0.004], [theta + (random(3) - 0.5) * 0.02, edge - rows * length]], mix(random(4)));
          } else {
            const theta = columnTheta(column + (columns > 0 ? 1 : 0));
            const y = rowY(row + t);
            const stretch = surfaceStretch(theta);
            add([[theta + columns * 0.004 / stretch, y], [theta - columns * length / stretch, y - random(3) * 0.012]], mix(random(4)));
          }
        }
      }
    }
  }
  for (const mark of marks) {
    if (mark.kind !== "hole") continue;
    const stretch = surfaceStretch(mark.theta);
    const rim = (angle: number, scale: number) => {
      const radius = markRim(mark, angle) * scale;
      return [mark.theta + Math.cos(angle) * radius / stretch, mark.y + Math.sin(angle) * radius] as const;
    };
    for (let i = 0; i < 28; i++, serial++) {
      const angle = (i + random(1)) / 28 * Math.PI * 2;
      add([rim(angle, 1.08), rim(angle + (random(2) - 0.5) * 0.3, 0.55 + random(3) * 0.35)], mix(random(4)));
    }
    const wefts = 4 + Math.floor(random(5) * 3);
    for (let k = 0; k < wefts; k++, serial++) {
      const y = mark.y + (-0.7 + (k + random(6)) / wefts * 1.4) * mark.radius;
      if (markDistance(mark, mark.theta, y) >= 1) continue;
      const reach = (sign: number) => {
        let offset = 0;
        while (offset < mark.radius * 2 && markDistance(mark, mark.theta + sign * offset / stretch, y) < 1) offset += mark.radius / 40;
        return offset + 0.006;
      };
      const left = reach(-1);
      const right = reach(1);
      const sag = 0.003 + random(7) * 0.008;
      const segments = 2 + Math.floor(random(8) * 2);
      add(Array.from({ length: segments + 1 }, (_, s) => {
        const f = s / segments;
        return [mark.theta + (-left + f * (left + right)) / stretch, y - sag * 4 * f * (1 - f)] as const;
      }), WEFT);
    }
  }
  return { positions: new Float32Array(positions), colors: new Float32Array(colors) };
}
