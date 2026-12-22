import type { LegoBlock, LegoCore, SampleTime, InputValues, Params, Processor } from "./lego-contract"
import { attempt, unwrap } from "./result"

type Evaluation = { keyTicks?: readonly number[]; evaluate: (time: SampleTime, inputs: InputValues) => Params }
export function registerBlock(
  core: LegoCore,
  block: Omit<LegoBlock, "version">,
  compile: (p: Params) => Evaluation,
  measure?: Processor["measure"],
) {
  const cache = new WeakMap<Params, Evaluation>()
  unwrap(
    core.register(block.kind, {
      measure,
      validate(_, p) {
        const result = attempt(() => compile(p))
        if (!result.ok) return result.issues
        cache.set(p, result.value)
        return []
      },
      compile(_, p) {
        return attempt(() => {
          const evaluator = cache.get(p) ?? compile(p)
          cache.delete(p)
          return {
            keyTicks: evaluator.keyTicks,
            sample: (time, inputs) => attempt(() => evaluator.evaluate(time, inputs)),
            dispose() {},
          }
        })
      },
    }),
  )
  unwrap(core.define({ ...block, version: "1.0.0" }))
}
