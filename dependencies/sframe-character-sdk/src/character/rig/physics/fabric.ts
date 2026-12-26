import type { XY } from "../../../core/drawing/drawing-types"

interface Fabric {
  points: readonly XY[]
  pins: readonly number[]
  links: readonly (readonly [number, number])[]
  gravity: XY
  damping: number
  stepsPerSecond: number
  iterations: number
}

interface Boundary {
  pins: readonly XY[]
  circles?: readonly { center: XY; radius: number }[]
  floor?: number
  wind?: XY
}
const valid = (p: XY) => p.length === 2 && p.every(Number.isFinite)
const copy = (points: readonly XY[]) => points.map(([x, y]): [number, number] => [x, y])

// Position based dynamics. Save fixed-rate checkpoints so a backwards seek never integrates backwards.
export function compileRigFabric(config: Fabric, boundary: (seconds: number) => Boundary) {
  const { points, stepsPerSecond: rate, damping, iterations } = config
  const [gx, gy] = config.gravity
  const pins = [...config.pins]
  const fixed = new Set(pins)
  const index = (i: number) => Number.isInteger(i) && i >= 0 && i < points.length
  if (
    !points.length ||
    !points.every(valid) ||
    !valid(config.gravity) ||
    !Number.isSafeInteger(rate) ||
    rate < 1 ||
    !Number.isSafeInteger(iterations) ||
    iterations < 1 ||
    !(damping >= 0 && damping <= 1) ||
    !pins.every(index) ||
    pins.length !== fixed.size
  )
    throw Error("INVALID_FABRIC")
  const links = config.links.map(([a, b]) => {
    if (!index(a) || !index(b)) throw Error("INVALID_FABRIC_LINK")
    const length = Math.hypot(points[a][0] - points[b][0], points[a][1] - points[b][1])
    if (!length) throw Error("EMPTY_FABRIC_LINK")
    return { a, b, length }
  })
  function frame(step: number) {
    const { pins: anchors, circles = [], floor, wind = [0, 0] } = boundary(step / rate)
    if (
      anchors.length !== pins.length ||
      !anchors.every(valid) ||
      !valid(wind) ||
      (floor !== undefined && !Number.isFinite(floor)) ||
      circles.some((c) => !valid(c.center) || !Number.isFinite(c.radius) || c.radius <= 0)
    )
      throw Error("INVALID_FABRIC_BOUNDARY")
    return { anchors, circles, floor, wind }
  }
  function advance(previous: readonly XY[], current: readonly XY[], step: number) {
    const { anchors, circles, floor, wind } = frame(step)
    const next = copy(current)
    for (const [i, p] of next.entries()) {
      if (fixed.has(i)) continue
      p[0] += (p[0] - previous[i][0]) * (1 - damping) + (gx + wind[0]) / (rate * rate)
      p[1] += (p[1] - previous[i][1]) * (1 - damping) + (gy + wind[1]) / (rate * rate)
    }
    pins.forEach((id, i) => {
      next[id] = [...anchors[i]]
    })
    for (let pass = 0; pass < iterations; pass++) {
      for (const { a, b, length } of links) {
        const A = next[a],
          B = next[b],
          dx = B[0] - A[0],
          dy = B[1] - A[1]
        const dist = Math.hypot(dx, dy)
        if (!dist) continue
        const correction = (1 - length / dist) * (fixed.has(a) || fixed.has(b) ? 1 : 0.5)
        if (!fixed.has(a)) {
          A[0] += dx * correction
          A[1] += dy * correction
        }
        if (!fixed.has(b)) {
          B[0] -= dx * correction
          B[1] -= dy * correction
        }
      }
      for (const [i, p] of next.entries()) {
        if (fixed.has(i)) continue
        for (const {
          center: [x, y],
          radius,
        } of circles) {
          const dx = p[0] - x,
            dy = p[1] - y,
            d = Math.hypot(dx, dy)
          if (d < radius) {
            p[0] = x + (d ? dx / d : 0) * radius
            p[1] = y + (d ? dy / d : -1) * radius
          }
        }
        if (floor !== undefined) p[1] = Math.min(p[1], floor)
      }
    }
    if (!next.every(valid)) throw Error("UNSTABLE_FABRIC")
    return next
  }
  const initial = copy(points)
  const start = frame(0)
  pins.forEach((id, i) => {
    initial[id] = [...start.anchors[i]]
  })
  const origin = { previous: initial, current: initial, step: 0 }
  let state = origin
  const checkpoints = new Map([[0, origin]])
  return (seconds: number): XY[] => {
    const step = Math.floor(seconds * rate)
    if (!Number.isSafeInteger(step) || step < 0) throw RangeError("INVALID_FABRIC_TIME")
    if (state.step > step) state = checkpoints.get(step - (step % rate)) ?? origin
    while (state.step < step) {
      const next = advance(state.previous, state.current, state.step + 1)
      state = { step: state.step + 1, previous: state.current, current: next }
      if (state.step % rate === 0) checkpoints.set(state.step, state)
    }
    return copy(state.current)
  }
}

// One column is a hair strand. Multiple columns add shear links and triangular cloth panels.
export function fabricGrid(points: readonly XY[], columns: number) {
  if (!Number.isSafeInteger(columns) || columns < 1 || points.length % columns || points.length < 2 * columns)
    throw Error("INVALID_FABRIC_GRID")
  const links: [number, number][] = [],
    faces: [number, number, number][] = []
  for (let i = 0; i < points.length; i++) {
    if (i % columns) links.push([i - 1, i])
    if (i < columns) continue
    links.push([i - columns, i])
    if (i % columns) {
      links.push([i - columns - 1, i], [i - columns, i - 1])
      faces.push([i - columns - 1, i - columns, i], [i - columns - 1, i, i - 1])
    }
  }
  return { points, links, faces, pins: Array.from({ length: columns }, (_, i) => i) }
}
