import { z } from "zod"
import { point } from "../../character/character-schema"
import { bindSkin } from "../../character/rig/deformation/mesh-binding"
import { registerBlock } from "../../lego/core/register-block"
import { fail } from "../../lego/core/result"
import type { LegoCore } from "../../lego/core/lego-contract"
import type { Matrix2D } from "../../core/drawing/drawing-types"

const vertices = z.array(
  z.strictObject({ point, weights: z.array(z.strictObject({ bone: z.string(), weight: z.number() })) }),
)
const matrix = z.tuple([z.number(), z.number(), z.number(), z.number(), z.number(), z.number()])
export function registerMesh(core: LegoCore) {
  registerBlock(
    core,
    {
      typeId: "mesh",
      kind: "rig.mesh",
      parameters: { bindings: { type: "array" }, vertices: { type: "array" } },
      requires: { bones: { type: "rig.matrix", version: 1, max: "many" } },
      provides: { points: { type: "rig.points", unit: "px", version: 1 } },
    },
    (p) => {
      const bindings = z
        .array(z.strictObject({ id: z.string(), rest: matrix }))
        .min(1)
        .parse(p.bindings)
      const rest = new Map<string, Matrix2D>(bindings.map((b) => [b.id, b.rest]))
      if (rest.size !== bindings.length) return fail("DUPLICATE_ID", "bindings")
      const deform = bindSkin(rest, vertices.parse(p.vertices))
      return {
        evaluate(_, inputs) {
          if (inputs.bones.length !== bindings.length) return fail("BIND_COUNT")
          return { points: deform(new Map(bindings.map((b, i) => [b.id, matrix.parse(inputs.bones[i])]))) }
        },
      }
    },
    (a, b) => {
      const left = z.array(point).parse(a.points),
        right = z.array(point).parse(b.points)
      if (left.length !== right.length) return fail("RETARGET_ERROR", "vertex count")
      return {
        position: left.reduce((max, [x, y], i) => Math.max(max, Math.hypot(x - right[i][0], y - right[i][1])), 0),
        rotation: 0,
      }
    },
  )
}
