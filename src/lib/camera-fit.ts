// Portrait canvases see less width at the default distance, so the vest would lose its shoulders.
export function fittingDistance(width: number, height: number) {
  const aspect = width / Math.max(height, 1);
  const halfFov = Math.tan((42 * Math.PI) / 360);
  const base = Math.hypot(5.7, 0.15);
  return Math.max(base, 1.62 / (halfFov * aspect), 1.9 / halfFov);
}
