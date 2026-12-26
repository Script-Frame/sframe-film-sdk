import type { XY } from "../../../core/drawing/drawing-types"

// FABRIK preserves the authored bend at each seek. Unsolved targets are explicit.
export function solveChainIK(
  rest: readonly XY[],
  target: XY,
  tolerance = 0.001,
  iterations = 64,
  limits?: readonly (readonly [number, number])[],
) {
  if (
    rest.length < 2 ||
    !rest.every((p) => p.every(Number.isFinite)) ||
    !target.every(Number.isFinite) ||
    !Number.isFinite(tolerance) ||
    tolerance <= 0 ||
    !Number.isSafeInteger(iterations) ||
    iterations < 1
  )
    throw Error("INVALID_CHAIN")
  const distance = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1])
  const lengths = rest.slice(1).map((p, i) => distance(p, rest[i]))
  if (lengths.some((l) => !l)) throw Error("ZERO_SEGMENT")
  const points = rest.slice(),
    last = points.length - 1
  if (
    limits &&
    (limits.length !== last - 1 ||
      limits.some(
        (range) =>
          range.length !== 2 ||
          !range.every(Number.isFinite) ||
          range[0] < -Math.PI ||
          range[1] > Math.PI ||
          range[0] > range[1],
      ))
  )
    throw Error("INVALID_BEND_LIMIT")
  function constrain(i: number) {
    if (!limits || i < 2) return
    const [min, max] = limits[i - 2]
    const [x, y] = points[i - 1]
    const prior = Math.atan2(y - points[i - 2][1], x - points[i - 2][0])
    const diff = Math.atan2(points[i][1] - y, points[i][0] - x) - prior
    const turn = Math.atan2(Math.sin(diff), Math.cos(diff))
    if (turn >= min && turn <= max) return
    const angle = prior + Math.max(min, Math.min(max, turn))
    points[i] = [x + lengths[i - 1] * Math.cos(angle), y + lengths[i - 1] * Math.sin(angle)]
  }
  const reach = lengths.reduce((a, b) => a + b, 0),
    span = distance(rest[0], target)
  function place(i: number, j: number) {
    const [x, y] = points[j],
      d = distance(points[i], points[j])
    const l = lengths[Math.min(i, j)]
    points[i] = d
      ? [x + (l * (points[i][0] - x)) / d, y + (l * (points[i][1] - y)) / d]
      : [x + rest[i][0] - rest[j][0], y + rest[i][1] - rest[j][1]]
  }
  if (span >= reach && !limits) {
    for (let i = 1; i <= last; i++) {
      points[i] = target
      place(i, i - 1)
    }
  } else {
    // Seed straight chains off axis so a collinear target can fold the limb.
    if (distance(points[last], target) > tolerance) {
      const dx = target[0] - rest[0][0],
        dy = target[1] - rest[0][1]
      if (rest.every(([x, y]) => Math.abs((x - rest[0][0]) * dy - (y - rest[0][1]) * dx) < 1e-9)) {
        const angle = Math.atan2(dy, dx)
        for (let i = 1; i < last; i++) {
          const offset = Math.sin((Math.PI * i) / last) * reach * 0.25
          points[i] = [points[i][0] - Math.sin(angle) * offset, points[i][1] + Math.cos(angle) * offset]
        }
      }
    }
    for (
      let n = 0;
      n < iterations && ((n === 0 && limits !== undefined) || distance(points[last], target) > tolerance);
      n++
    ) {
      points[last] = target
      for (let i = last - 1; i >= 0; i--) place(i, i + 1)
      points[0] = rest[0]
      for (let i = 1; i <= last; i++) {
        place(i, i - 1)
        constrain(i)
      }
    }
  }
  const error = distance(points[last], target)
  return { points, error, reached: error <= tolerance }
}
