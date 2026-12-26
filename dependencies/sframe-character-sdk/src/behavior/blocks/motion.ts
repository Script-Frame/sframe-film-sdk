import { z } from "zod"
import { key } from "../../core/drawing/drawing-schema"
import { registerBlock } from "../../lego/core/register-block"
import { fail } from "../../lego/core/result"
import type { LegoCore } from "../../lego/core/lego-contract"
import { anglePort } from "../../rig/blocks/angle-blocks"
import { sampleTrack } from "../../core/evaluation/track-sampler"

export function registerMotion(core: LegoCore) {
  registerBlock(
    core,
    {
      typeId: "angleTrack",
      kind: "behavior.angleTrack",
      parameters: { keys: { type: "array" } },
      provides: { angle: anglePort },
    },
    (p) => {
      const keys = z.array(key).min(1).parse(p.keys)
      if (keys.some((k, i) => i > 0 && k.tick <= keys[i - 1].tick)) return fail("INVALID_KEY_ORDER")
      return { keyTicks: keys.map((k) => k.tick), evaluate: ({ tick }) => ({ angle: sampleTrack({ keys }, tick) }) }
    },
  )
  registerBlock(
    core,
    {
      typeId: "blendAngles",
      kind: "behavior.blendAngles",
      parameters: { weight: { type: "number", min: 0, max: 1 } },
      requires: { a: anglePort, b: anglePort },
      provides: { angle: anglePort },
    },
    (p) => ({
      evaluate(_, inputs) {
        const a = z.number().parse(inputs.a[0]),
          b = z.number().parse(inputs.b[0])
        return { angle: a + (b - a) * Number(p.weight) }
      },
    }),
  )
}
