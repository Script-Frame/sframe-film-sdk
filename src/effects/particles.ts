import { fixedSteps } from "../core/math/steps"
import type { XY } from "sframe-character-sdk/drawing-types"

export type ParticleConfig = {
  seed: number
  count: number
  origin: XY
  velocity: XY
  spread: number
  gravity: number
  floor: number
  restitution: number
  ticksPerSecond: number
  stepTicks: number
  durationTicks: number
  checkpointSteps: number
  maxCheckpointBytes: number
}

// State = x, y, vx, vy for each particle. Never expose mutable checkpoint arrays.
export function createParticles(options: ParticleConfig) {
  const {
    seed,
    count,
    origin,
    velocity,
    spread,
    gravity,
    floor,
    restitution,
    ticksPerSecond,
    stepTicks,
    durationTicks,
    checkpointSteps,
    maxCheckpointBytes,
  } = options
  const bytes = count * 4 * Float64Array.BYTES_PER_ELEMENT
  if (
    ![count, ticksPerSecond, stepTicks, durationTicks, checkpointSteps, maxCheckpointBytes].every(
      (n) => Number.isSafeInteger(n) && n > 0,
    ) ||
    !Number.isSafeInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff ||
    ![...origin, ...velocity, spread, gravity, floor, restitution].every(Number.isFinite) ||
    origin[1] > floor ||
    spread < 0 ||
    restitution < 0 ||
    restitution > 1 ||
    bytes > maxCheckpointBytes
  )
    throw Error("Invalid particle configuration or insufficient checkpoint budget")
  let rng = seed
  function jitter() {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0
    return (rng / 2147483648 - 1) * spread
  }
  const initial = new Float64Array(count * 4)
  for (let i = 0; i < initial.length; i += 4)
    initial.set([...origin, velocity[0] + jitter(), velocity[1] + jitter()], i)
  return fixedSteps(initial, options, (state, dt) => {
    for (let i = 0; i < state.length; i += 4) {
      state[i] += state[i + 2] * dt
      state[i + 3] += gravity * dt
      state[i + 1] += state[i + 3] * dt
      if (state[i + 1] > floor) {
        state[i + 1] = floor
        state[i + 3] = -state[i + 3] * restitution
      }
    }
  })
}
