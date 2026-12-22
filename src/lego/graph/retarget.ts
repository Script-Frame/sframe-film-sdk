import type { CompiledGraph, Graph, Processor, Retarget } from "../core/lego-contract"
import { compileGraph } from "../composition/compiler"
import { fail, unwrap } from "../core/result"
import { resolveDefinitions } from "../core/registry"

export function verifyRetarget(
  original: Graph,
  candidate: CompiledGraph,
  processors: ReadonlyMap<string, Processor>,
  policies: readonly Retarget[],
) {
  if (!policies.length) return
  const resolve = resolveDefinitions(original.definitions, processors)
  const measurements = original.instances.flatMap((instance) => {
    const processor = processors.get(resolve(instance).kind)
    return processor?.measure ? [{ id: instance.instanceId, measure: processor.measure }] : []
  })
  if (!measurements.length) fail("RETARGET_ERROR", "No measurable output")
  const previous = compileGraph(original, processors)
  try {
    for (const policy of policies) {
      const { startTick, endTick, stepTicks, ticksPerSecond, maxPositionErrorPx, maxRotationErrorRad } = policy
      if (
        ![startTick, endTick, stepTicks, ticksPerSecond].every(Number.isSafeInteger) ||
        startTick < 0 ||
        endTick < startTick ||
        stepTicks <= 0 ||
        ticksPerSecond <= 0 ||
        ![maxPositionErrorPx, maxRotationErrorRad].every((n) => Number.isFinite(n) && n >= 0)
      )
        fail("RETARGET_ERROR", "Invalid sampling interval or tolerance")
      const keys = [...new Set([startTick, endTick, ...previous.keyTicks, ...candidate.keyTicks])].sort((a, b) => a - b)
      let step = startTick
      for (const key of keys) {
        if (key < startTick || key > endTick) continue
        for (; step < key; step += stepTicks) compare(step)
        compare(key)
        if (step === key) step += stepTicks
      }
      function compare(tick: number) {
        const time = { tick, ticksPerSecond }
        const before = unwrap(previous.sample(time, new Map())).outputs
        const after = unwrap(candidate.sample(time, new Map())).outputs
        for (const { id, measure } of measurements) {
          const a = before.get(id),
            b = after.get(id)
          if (!a || !b) return fail("RETARGET_ERROR", id, String(tick))
          const { position, rotation } = measure(a, b)
          if (
            !Number.isFinite(position) ||
            !Number.isFinite(rotation) ||
            position > maxPositionErrorPx ||
            rotation > maxRotationErrorRad
          )
            fail("RETARGET_ERROR", id, String(tick), String(position), String(rotation))
        }
      }
    }
  } finally {
    previous.dispose()
  }
}
