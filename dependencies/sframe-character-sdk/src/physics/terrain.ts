import type { XY } from "../core/drawing/drawing-types"

// Piecewise linear ground in design pixels (+Y down). Explicit domain, no extrapolation.
export function compileTerrain(input: readonly XY[]) {
  if (
    input.length < 2 ||
    input.some(([x, y], i) => !Number.isFinite(x) || !Number.isFinite(y) || (i > 0 && x <= input[i - 1][0]))
  )
    throw Error("INVALID_TERRAIN")
  const points = input.map(([x, y]) => [x, y] as const)
  function sample(x: number) {
    if (!Number.isFinite(x) || x < points[0][0] || x > points.at(-1)![0]) throw Error("OUTSIDE_TERRAIN " + x)
    const i = points.findIndex((p, j) => j > 0 && p[0] >= x)
    const [u, v] = points[i - 1],
      [w, z] = points[i]
    return { y: v + ((z - v) * (x - u)) / (w - u), angle: Math.atan2(z - v, w - u) }
  }
  function support(x: number, halfSpan: number) {
    if (!Number.isFinite(halfSpan) || halfSpan <= 0) throw Error("INVALID_SUPPORT_SPAN")
    const left = sample(x - halfSpan).y,
      right = sample(x + halfSpan).y
    return { y: (left + right) / 2, angle: Math.atan2(right - left, 2 * halfSpan) }
  }
  return { sample, support }
}
