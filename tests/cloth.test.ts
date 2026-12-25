import { describe, expect, it } from "vitest";
import { Cloth } from "../src/lib/cloth";

describe("cloth simulation", () => {
  it("holds shoulders while the hem yields to gravity and wind without unbounded stretching", () => {
    const cloth = new Cloth();
    const initial = cloth.positions.slice();
    for (let i = 0; i < 300; i++) cloth.advance(1 / 30);
    let hemMotion = 0;
    for (let node = 0; node < cloth.pinned.length; node++) {
      const index = node * 3;
      const distance = Math.hypot(...[0, 1, 2].map((axis) => cloth.positions[index + axis] - initial[index + axis]));
      if (cloth.pinned[node]) expect(distance).toBe(0);
      if (cloth.rest[index + 1] < -1) hemMotion = Math.max(hemMotion, distance);
      expect(distance).toBeLessThan(0.53);
      expect(Number.isFinite(distance)).toBe(true);
    }
    expect(hemMotion).toBeGreaterThan(0.025);
    expect(hemMotion).toBeLessThan(0.3);
    for (let row = 0; row < 16; row++) {
      for (let column = 1; column < 27; column++) {
        const a = (row * (cloth.columns + 1) + column) * 3;
        const b = a + (cloth.columns + 1) * 3;
        const restLength = Math.hypot(...[0, 1, 2].map((axis) => cloth.rest[a + axis] - cloth.rest[b + axis]));
        const length = Math.hypot(...[0, 1, 2].map((axis) => cloth.positions[a + axis] - cloth.positions[b + axis]));
        expect(length / restLength).toBeLessThan(1.2);
      }
    }
  });

  it("gives attached objects the same surface displacement and keeps the back seam joined", () => {
    const cloth = new Cloth();
    for (let i = 0; i < 60; i++) cloth.advance(1 / 30);
    const node = 6 * (cloth.columns + 1) + 20;
    const index = node * 3;
    const delta = cloth.sample(cloth.base[index], cloth.base[index + 1], cloth.base[index + 2], { x: 0, y: 0, z: 0 });
    expect(delta.x).toBeCloseTo(cloth.positions[index] - cloth.base[index], 5);
    expect(delta.y).toBeCloseTo(cloth.positions[index + 1] - cloth.base[index + 1], 5);
    expect(delta.z).toBeCloseTo(cloth.positions[index + 2] - cloth.base[index + 2], 5);
    const left = cloth.sample(-0.00001, -1, -0.42, { x: 0, y: 0, z: 0 });
    const right = cloth.sample(0.00001, -1, -0.42, { x: 0, y: 0, z: 0 });
    expect(Math.hypot(left.x - right.x, left.y - right.y, left.z - right.z)).toBeLessThan(0.001);
  });

  it("samples side nodes from their rest position even after the simulated depth crosses zero", () => {
    const cloth = new Cloth();
    for (let i = 0; i < 90; i++) cloth.advance(1 / 30);
    const stride = cloth.columns + 1;
    let crossed = 0;
    for (let row = 4; row < 20; row++) {
      for (const column of [12, 13, 14, 50, 51, 52]) {
        const index = (row * stride + column) * 3;
        if (cloth.base[index + 2] >= -0.02 || cloth.positions[index + 2] < 0) continue;
        const delta = cloth.sample(cloth.base[index], cloth.base[index + 1], cloth.base[index + 2], { x: 0, y: 0, z: 0 });
        expect(delta.x).toBeCloseTo(cloth.positions[index] - cloth.base[index], 5);
        expect(delta.y).toBeCloseTo(cloth.positions[index + 1] - cloth.base[index + 1], 5);
        expect(delta.z).toBeCloseTo(cloth.positions[index + 2] - cloth.base[index + 2], 5);
        crossed++;
      }
    }
    expect(crossed).toBeGreaterThan(0);
  });

  it("resets reproducibly, bounds long frame gaps and rejects invalid time steps", () => {
    const cloth = new Cloth();
    const rest = cloth.positions.slice();
    cloth.advance(20);
    expect(Array.from(cloth.positions).every(Number.isFinite)).toBe(true);
    cloth.reset();
    expect(cloth.positions).toEqual(rest);
    const other = new Cloth();
    for (let i = 0; i < 30; i++) { cloth.advance(1 / 30); other.advance(1 / 30); }
    expect(cloth.positions).toEqual(other.positions);
    for (const value of [-1, NaN, Infinity]) expect(() => cloth.advance(value)).toThrow();
  });
});
