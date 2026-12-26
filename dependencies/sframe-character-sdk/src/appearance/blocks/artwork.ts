import { z } from "zod"
import { registerBlock } from "../../lego/core/register-block"
import type { LegoCore } from "../../lego/core/lego-contract"
import { multiply, transform } from "../../core/math/math"
import type { Matrix2D } from "../../core/drawing/drawing-types"
import { fail } from "../../lego/core/result"

const shape = { type: "appearance.geometry", version: 1 }
const material = { type: "appearance.material", version: 1 }
const view = { type: "appearance.view", version: 1 }
export const artwork = { type: "appearance.artwork", version: 1 }
export function registerArtwork(core: LegoCore) {
  registerBlock(
    core,
    {
      typeId: "morphology",
      kind: "appearance.morphology",
      parameters: { width: { type: "number" }, height: { type: "number" } },
      provides: { shape },
    },
    (p) => {
      if (Number(p.width) <= 0 || Number(p.height) <= 0) return fail("INVALID_PROPORTIONS")
      return { evaluate: () => ({ shape: transform({ scaleX: Number(p.width), scaleY: Number(p.height) }) }) }
    },
  )
  registerBlock(
    core,
    {
      typeId: "material",
      kind: "appearance.material",
      parameters: { fill: { type: "string" }, opacity: { type: "number", min: 0, max: 1, defaultValue: 1 } },
      provides: { material },
    },
    (p) => {
      z.string()
        .regex(/^#[a-fA-F0-9]{6}$/)
        .parse(p.fill)
      return { evaluate: () => ({ material: p }) }
    },
  )
  registerBlock(
    core,
    { typeId: "view", kind: "appearance.view", parameters: { direction: { type: "string" } }, provides: { view } },
    (p) => ({ evaluate: () => ({ view: p.direction }) }),
  )
  registerBlock(
    core,
    {
      typeId: "artwork",
      kind: "appearance.artwork",
      parameters: { assets: { type: "object" } },
      requires: {
        shape,
        view,
        material,
        pose: { type: "rig.matrix", version: 1 },
        variant: { type: "skin.variant", version: 1 },
      },
      provides: { artwork },
    },
    (p) => {
      const assets = z.record(z.string(), z.record(z.string(), z.string().min(1))).parse(p.assets)
      return {
        evaluate(_, inputs) {
          const variant = z.strictObject({ id: z.string(), revision: z.int().positive() }).parse(inputs.variant[0])
          const key = variant.id + "@" + variant.revision
          const direction = String(inputs.view[0])
          if (!Object.hasOwn(assets, key) || !Object.hasOwn(assets[key], direction))
            return fail("MISSING_VIEW", key, direction)
          return {
            artwork: {
              asset: assets[key][direction],
              material: inputs.material[0],
              world: multiply(inputs.pose[0] as Matrix2D, inputs.shape[0] as Matrix2D),
            },
          }
        },
      }
    },
  )
}
