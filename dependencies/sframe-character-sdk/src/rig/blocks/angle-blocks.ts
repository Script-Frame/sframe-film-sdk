import type { Json, LegoBlock, Processor } from "../../lego/core/lego-contract"
import { attempt, fail } from "../../lego/core/result"
import { solveTwoBoneIK } from "../../character/rig/ik/two-bone-ik"
import type { XY } from "../../core/drawing/drawing-types"

export const anglePort = { type: "rig.angle", version: 1, unit: "rad" }
function vector(value: Json): XY {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(Number.isFinite)) return fail("INVALID_VECTOR")
  return [value[0], value[1]]
}
export const ik: LegoBlock = {
  typeId: "twoBoneIK",
  kind: "rig.ik",
  version: "1.0.0",
  parameters: {
    offset: { type: "array" },
    length: { type: "number", unit: "px" },
    bend: { type: "number", choices: [1, -1], defaultValue: 1 },
    tipAngle: { type: "number", unit: "rad", defaultValue: 0 },
    target: { type: "array" },
  },
  requires: { target: { type: "rig.point", unit: "px", version: 1, min: 0 } },
  provides: { upper: anglePort, lower: anglePort },
}
export const constraint: LegoBlock = {
  typeId: "angleLimit",
  kind: "rig.constraint",
  version: "1.0.0",
  parameters: { minimum: { type: "number", unit: "rad" }, maximum: { type: "number", unit: "rad" } },
  requires: { angle: anglePort },
  provides: { angle: anglePort },
}
export const ikProcessor: Processor = {
  validate(_, p) {
    const check = attempt(() => solveTwoBoneIK(vector(p.target), vector(p.offset), Number(p.length)))
    return check.ok ? [] : check.issues
  },
  compile(_, p) {
    const offset = vector(p.offset)
    return {
      ok: true,
      value: {
        sample(_, inputs) {
          return attempt(() =>
            solveTwoBoneIK(
              vector(inputs.target ? inputs.target[0] : p.target),
              offset,
              Number(p.length),
              p.bend as 1 | -1,
              Number(p.tipAngle),
            ),
          )
        },
        dispose() {},
      },
    }
  },
}
export const constraintProcessor: Processor = {
  validate(_, p) {
    return Number(p.minimum) <= Number(p.maximum)
      ? []
      : [{ code: "INVALID_LIMITS", message: "Reversed angle interval", relatedIds: [] }]
  },
  compile(_, p) {
    return {
      ok: true,
      value: {
        sample(_, inputs) {
          const angle = inputs.angle[0]
          return attempt(() => {
            if (typeof angle !== "number" || !Number.isFinite(angle)) return fail("INVALID_ANGLE")
            return { angle: Math.min(Number(p.maximum), Math.max(Number(p.minimum), angle)) }
          })
        },
        dispose() {},
      },
    }
  },
}
