export function fixedSteps(
  initial: Float64Array,
  {
    ticksPerSecond,
    stepTicks,
    durationTicks,
    checkpointSteps,
    maxCheckpointBytes,
  }: {
    ticksPerSecond: number
    stepTicks: number
    durationTicks: number
    checkpointSteps: number
    maxCheckpointBytes: number
  },
  advance: (state: Float64Array, dt: number, tick: number) => void,
) {
  const bytes = initial.byteLength
  if (
    !bytes ||
    ![ticksPerSecond, stepTicks, durationTicks, checkpointSteps, maxCheckpointBytes].every(
      (n) => Number.isSafeInteger(n) && n > 0,
    ) ||
    bytes > maxCheckpointBytes
  )
    throw Error("Invalid simulation clock or checkpoint budget")
  const checkpoints = new Map<number, Float64Array>()
  checkpoints.set(0, initial)
  const dt = stepTicks / ticksPerSecond
  return {
    get checkpointBytes() {
      return checkpoints.size * bytes
    },
    sample(tick: number, signal?: AbortSignal) {
      if (!checkpoints.size || !Number.isSafeInteger(tick) || tick < 0 || tick >= durationTicks)
        throw RangeError("Simulation frame unavailable")
      signal?.throwIfAborted()
      const step = Math.floor(tick / stepTicks)
      let start = 0
      for (const key of checkpoints.keys()) if (key <= step && key > start) start = key
      const state = checkpoints.get(start)!.slice()
      for (let s = start + 1; s <= step; s++) {
        signal?.throwIfAborted()
        advance(state, dt, s * stepTicks)
        if (s % checkpointSteps === 0 && maxCheckpointBytes >= 2 * bytes) {
          if ((checkpoints.size + 1) * bytes > maxCheckpointBytes)
            for (const key of checkpoints.keys())
              if (key !== 0) {
                checkpoints.delete(key)
                break
              }
          checkpoints.set(s, state.slice())
        }
      }
      return state
    },
    dispose() {
      checkpoints.clear()
    },
  }
}
