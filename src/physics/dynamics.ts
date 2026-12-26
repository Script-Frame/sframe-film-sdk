import { fixedSteps } from "../core/math/steps"
import type { XY } from "sframe-character-sdk/drawing-types"

type Particle = { point: XY; pin?: (tick: number) => XY }
type Fabric = {
  particles: readonly Particle[]
  edges: readonly (readonly [number, number])[]
  acceleration: (tick: number, index: number) => XY
  damping: number
  iterations: number
}
function finite(p: XY) {
  if (p.length !== 2 || !p.every(Number.isFinite)) throw Error("INVALID_PARTICLE")
  return p
}
// Verlet integration and distance constraints, sampled on the shared checkpoint clock.
export function compileFabric(clock: Parameters<typeof fixedSteps>[1], fabric: Fabric) {
  const { particles, edges, damping, iterations, acceleration } = fabric
  if (
    !particles.length ||
    !edges.length ||
    !Number.isSafeInteger(iterations) ||
    iterations < 1 ||
    !(damping >= 0 && damping <= 1)
  )
    throw Error("INVALID_FABRIC")
  const state = new Float64Array(particles.length * 4)
  const pins = particles.map(({ point, pin }, i) => {
    const [x, y] = finite(pin ? pin(0) : point)
    state.set([x, y, x, y], 4 * i)
    return pin
  })
  const seen = new Set<string>()
  const links = edges.map(([a, b]) => {
    const key = [Math.min(a, b), Math.max(a, b)].join(",")
    if (
      !Number.isSafeInteger(a) ||
      !Number.isSafeInteger(b) ||
      !particles[a] ||
      !particles[b] ||
      seen.has(key)
    )
      throw Error("INVALID_LINK " + key)
    seen.add(key)
    const dx = state[b * 4] - state[a * 4],
      dy = state[b * 4 + 1] - state[a * 4 + 1]
    const length = Math.hypot(dx, dy)
    if (!length) throw Error("EMPTY_LINK " + key)
    return {
      a: a * 4,
      b: b * 4,
      length,
      dx,
      dy,
      wa: pins[a] ? 0 : pins[b] ? 1 : 0.5,
      wb: pins[b] ? 0 : pins[a] ? 1 : 0.5,
    }
  })
  const simulation = fixedSteps(state, clock, (s, dt, tick) => {
    for (const [i, pin] of pins.entries()) {
      const index = i * 4
      const v = finite(pin ? pin(tick) : acceleration(tick, i))
      for (let axis = 0; axis < 2; axis++) {
        const j = index + axis,
          old = s[j]
        s[j] = pin ? v[axis] : old + (old - s[j + 2]) * (1 - damping) + v[axis] * dt * dt
        s[j + 2] = old
      }
    }
    for (let pass = 0; pass < iterations; pass++)
      for (const link of links) {
        const { a, b, length, wa, wb } = link
        const x = s[b] - s[a],
          y = s[b + 1] - s[a + 1],
          distance = Math.hypot(x, y)
        const dx = distance ? x * (1 - length / distance) : -link.dx,
          dy = distance ? y * (1 - length / distance) : -link.dy
        s[a] += dx * wa
        s[a + 1] += dy * wa
        s[b] -= dx * wb
        s[b + 1] -= dy * wb
      }
  })
  return {
    sample(tick: number, signal?: AbortSignal) {
      const s = simulation.sample(tick, signal)
      return pins.map((_, i) => finite([s[4 * i], s[4 * i + 1]]))
    },
    dispose: simulation.dispose,
    get checkpointBytes() {
      return simulation.checkpointBytes
    },
  }
}
