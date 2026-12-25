type Spring = { a: number; b: number; length: number; stiffness: number };
type Point = { x: number; y: number; z: number };

const NECK_EDGE = Math.PI * 6 / 160;
const NECK_FAR = 0.9;

export function garmentSurface(theta: number, y: number) {
  const radius = 1.13 + 0.08 * Math.sin((y + 1.55) / 3.1 * Math.PI);
  const fold = Math.sin(theta * 18 + Math.sin(y * 3)) * 0.006 * Math.sin((y + 1.55) / 3.1 * Math.PI);
  const shoulder = Math.max(0, (y - 1.36) / 0.19) * Math.abs(Math.sin(theta)) * 0.1;
  return [Math.sin(theta) * radius, y - shoulder, Math.cos(theta) * (0.42 + fold)];
}

export function garmentPoint(row: number, column: number, rows: number, columns: number) {
  return garmentSurface(-Math.PI + column / columns * Math.PI * 2, -1.55 + row / rows * 3.1);
}

export function neckEdge(y: number) {
  return NECK_EDGE + Math.max(0, y - 0.94) * 0.71;
}

// Bends the grid columns beside the front opening so the V-neck is one smooth line instead of cell steps.
export function neckWarp(theta: number, y: number) {
  const edge = neckEdge(y);
  const distance = Math.abs(theta);
  if (edge === NECK_EDGE || distance >= NECK_FAR) return theta;
  const warped = distance <= NECK_EDGE
    ? distance * edge / NECK_EDGE
    : edge + (distance - NECK_EDGE) * (NECK_FAR - edge) / (NECK_FAR - NECK_EDGE);
  return Math.sign(theta) * warped;
}

export class Cloth {
  readonly rows = 28;
  readonly columns = 64;
  readonly base = new Float32Array((this.rows + 1) * (this.columns + 1) * 3);
  readonly rest = new Float32Array(this.base.length);
  readonly positions = new Float32Array(this.base.length);
  readonly pinned = new Uint8Array(this.base.length / 3);
  private readonly previous = new Float32Array(this.base.length);
  private readonly active = new Uint8Array(this.pinned.length);
  private readonly springs: Spring[] = [];
  private time = 0;
  private remainder = 0;

  constructor(private readonly leather = false) {
    const stride = this.columns + 1;
    for (let row = 0; row <= this.rows; row++) {
      const y = -1.55 + row / this.rows * 3.1;
      const free = (1.55 - y) / 3.1;
      for (let column = 0; column <= this.columns; column++) {
        const node = row * stride + column;
        const index = node * 3;
        const theta = -Math.PI + column / this.columns * Math.PI * 2;
        this.base.set(garmentPoint(row, column, this.rows, this.columns), index);
        this.rest.set(this.base.subarray(index, index + 3), index);
        this.pinned[node] = y >= 1.36 ? 1 : 0;
        if (!this.pinned[node]) {
          this.rest[index + 1] += Math.sin(theta * 7 + 0.6) * 0.025 * free ** 4;
          this.rest[index + 2] += (Math.sin(theta * 13 + y * 2.5) * 0.025 + Math.sin(theta * 7 - y * 4) * 0.013) * free;
        }
      }
    }
    const edges = new Set<string>();
    const spring = (a: number, b: number, stiffness: number) => {
      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      if (edges.has(key)) return;
      edges.add(key);
      const length = Math.hypot(...[0, 1, 2].map((axis) => this.rest[a * 3 + axis] - this.rest[b * 3 + axis]));
      this.springs.push({ a, b, length, stiffness });
    };
    for (let row = 0; row < this.rows; row++) {
      for (let column = 0; column < this.columns; column++) {
        const theta = -Math.PI + (column + 0.5) / this.columns * Math.PI * 2;
        const y = -1.55 + (row + 0.5) / this.rows * 3.1;
        if (Math.abs(Math.sin(theta)) > 0.82 && y > 0.48 && y < 1.36) continue;
        if (Math.abs(theta) < (y > 0.94 ? 0.13 + (y - 0.94) * 0.71 : 0.1)) continue;
        const a = row * stride + column; const b = a + stride;
        for (const node of [a, a + 1, b, b + 1]) this.active[node] = 1;
        spring(a, a + 1, 0.95); spring(a, b, 0.95);
        spring(b, b + 1, 0.95); spring(a + 1, b + 1, 0.95);
        spring(a, b + 1, 0.65); spring(a + 1, b, 0.65);
      }
    }
    for (let row = 0; row <= this.rows; row++) {
      spring(row * stride, row * stride + this.columns, 1);
      for (let column = 0; column <= this.columns; column++) {
        const a = row * stride + column;
        for (const offset of [2, stride * 2]) {
          if (offset === 2 && column + 2 > this.columns) continue;
          const b = a + offset;
          if (b < this.active.length && this.active[a] && this.active[a + offset / 2] && this.active[b]) spring(a, b, leather ? 0.65 : 0.3);
        }
      }
    }
    this.reset();
  }

  reset() {
    this.positions.set(this.rest);
    this.previous.set(this.rest);
    this.time = this.remainder = 0;
  }

  advance(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new Error("Ungültiger Zeitschritt für die Stoffsimulation.");
    this.remainder += Math.min(seconds, 0.1);
    const dt = 1 / 60;
    while (this.remainder >= dt) {
      this.remainder -= dt;
      this.time += dt;
      for (let node = 0; node < this.active.length; node++) {
        if (!this.active[node] || this.pinned[node]) continue;
        const index = node * 3;
        const free = (1.55 - this.rest[index + 1]) / 3.1;
        const gust = Math.sin(this.time * 1.7 + this.rest[index] * 2.4) + Math.sin(this.time * 2.9 - this.rest[index + 1] * 2) * 0.4;
        for (let axis = 0; axis < 3; axis++) {
          const current = this.positions[index + axis];
          const wind = axis === 2 ? gust * free * (this.leather ? 0.3 : 0.6) : axis === 0 ? gust * free * 0.14 : -0.65;
          const force = wind + (this.rest[index + axis] - current) * (this.leather ? 12 : 6.5);
          this.positions[index + axis] = current + (current - this.previous[index + axis]) * 0.975 + force * dt * dt;
          this.previous[index + axis] = current;
        }
      }
      for (let pass = 0; pass < 5; pass++) {
        for (const { a, b, length, stiffness } of this.springs) {
          const dx = this.positions[b * 3] - this.positions[a * 3];
          const dy = this.positions[b * 3 + 1] - this.positions[a * 3 + 1];
          const dz = this.positions[b * 3 + 2] - this.positions[a * 3 + 2];
          const distance = Math.hypot(dx, dy, dz);
          const movable = Number(!this.pinned[a]) + Number(!this.pinned[b]);
          if (distance < 1e-8 || movable === 0) continue;
          const correction = (distance - length) / distance * stiffness / movable;
          if (!this.pinned[a]) {
            this.positions[a * 3] += dx * correction;
            this.positions[a * 3 + 1] += dy * correction;
            this.positions[a * 3 + 2] += dz * correction;
          }
          if (!this.pinned[b]) {
            this.positions[b * 3] -= dx * correction;
            this.positions[b * 3 + 1] -= dy * correction;
            this.positions[b * 3 + 2] -= dz * correction;
          }
        }
      }
      for (let i = 0; i < this.positions.length; i++) {
        this.positions[i] = Math.max(this.rest[i] - 0.3, Math.min(this.rest[i] + 0.3, this.positions[i]));
      }
    }
  }

  private locate(theta: number, y: number) {
    const u = (theta + Math.PI) / (Math.PI * 2) * this.columns;
    const v = Math.max(0, Math.min(this.rows, (y + 1.55) / 3.1 * this.rows));
    const column = Math.min(this.columns - 1, Math.floor(u));
    const row = Math.min(this.rows - 1, Math.floor(v));
    return { column, row, fx: u - column, fy: v - row };
  }

  private interpolate(buffer: Float32Array, column: number, row: number, fx: number, fy: number, axis: number) {
    const a = (row * (this.columns + 1) + column) * 3;
    const b = a + (this.columns + 1) * 3;
    const v00 = buffer[a + axis];
    const v10 = buffer[a + 3 + axis];
    const v01 = buffer[b + axis];
    const v11 = buffer[b + 3 + axis];
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
  }

  private distanceToBase(spot: { column: number; row: number; fx: number; fy: number }, x: number, y: number, z: number) {
    const bx = this.interpolate(this.base, spot.column, spot.row, spot.fx, spot.fy, 0);
    const by = this.interpolate(this.base, spot.column, spot.row, spot.fx, spot.fy, 1);
    const bz = this.interpolate(this.base, spot.column, spot.row, spot.fx, spot.fy, 2);
    return (bx - x) ** 2 + (by - y) ** 2 + (bz - z) ** 2;
  }

  sample(x: number, y: number, z: number, out: Point) {
    const radius = 1.13 + 0.08 * Math.sin(Math.max(0, Math.min(1, (y + 1.55) / 3.1)) * Math.PI);
    const angle = Math.asin(Math.max(-1, Math.min(1, x / radius)));
    let backTheta = Math.PI - angle;
    if (backTheta > Math.PI) backTheta -= Math.PI * 2;
    const front = this.locate(angle, y);
    const back = this.locate(backTheta, y);
    // Side vertices sit near z = 0; after motion their current z can cross the midline.
    // The nearer rest surface keeps a drifted point on its original side.
    const spot = this.distanceToBase(front, x, y, z) <= this.distanceToBase(back, x, y, z) ? front : back;
    out.x = this.interpolate(this.positions, spot.column, spot.row, spot.fx, spot.fy, 0) - this.interpolate(this.base, spot.column, spot.row, spot.fx, spot.fy, 0);
    out.y = this.interpolate(this.positions, spot.column, spot.row, spot.fx, spot.fy, 1) - this.interpolate(this.base, spot.column, spot.row, spot.fx, spot.fy, 1);
    out.z = this.interpolate(this.positions, spot.column, spot.row, spot.fx, spot.fy, 2) - this.interpolate(this.base, spot.column, spot.row, spot.fx, spot.fy, 2);
    return out;
  }
}
