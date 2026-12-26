import { z } from "zod"
import { point, positive } from "sframe-character-sdk/character-schema"
import { compileRigFabric, fabricGrid } from "sframe-character-sdk/fabric"
import { registerBlock } from "sframe-character-sdk/register-block"
import type { LegoCore } from "sframe-character-sdk/lego-contract"
const boundary = { type: "physics.boundary", version: 1 }
const constraints = z.strictObject({
  pins: z.array(point),
  circles: z.array(z.strictObject({ center: point, radius: z.number().positive() })),
  wind: point,
})
export function registerFabric(core: LegoCore) {
  registerBlock(
    core,
    {
      typeId: "boundary",
      kind: "physics.boundary",
      parameters: { pins: { type: "array" }, circles: { type: "array" }, wind: { type: "array" } },
      provides: { boundary },
    },
    (p) => {
      const data = constraints.parse(p)
      return { evaluate: () => ({ boundary: data }) }
    },
  )
  registerBlock(
    core,
    {
      typeId: "fabric",
      kind: "physics.fabric",
      parameters: {
        points: { type: "array" },
        columns: { type: "number" },
        gravity: { type: "array" },
        damping: { type: "number", min: 0, max: 1 },
        stepsPerSecond: { type: "number" },
        iterations: { type: "number" },
      },
      requires: { boundary },
      provides: { points: { type: "rig.points", unit: "px", version: 1 } },
    },
    (p) => {
      const grid = fabricGrid(z.array(point).parse(p.points), positive.parse(p.columns))
      const config = {
        ...grid,
        gravity: point.parse(p.gravity),
        damping: Number(p.damping),
        stepsPerSecond: positive.parse(p.stepsPerSecond),
        iterations: positive.parse(p.iterations),
      }
      let previous: unknown, sample: ReturnType<typeof compileRigFabric> | undefined
      return {
        evaluate(time, input) {
          const data = input.boundary[0]
          if (!sample || data !== previous) {
            const limits = constraints.parse(data)
            sample = compileRigFabric(config, () => limits)
            previous = data
          }
          return { points: sample(time.tick / time.ticksPerSecond) }
        },
      }
    },
  )
}
