import { z } from "zod"
import { humanBuilds } from "./body-shape"
import type { HumanProportions } from "./human-proportions"

export interface HumanMorphology {
  bodyShape?: keyof typeof humanBuilds
  proportions?: HumanProportions
}

const parameters = z.strictObject({
  bodyShape: z.string().default("average"),
  proportions: z.record(z.string(), z.number()).default({}),
})

export function resolveHumanParameters(input: HumanMorphology): HumanProportions {
  const { bodyShape, proportions } = parameters.parse(input)
  if (!Object.hasOwn(humanBuilds, bodyShape)) throw Error("UNKNOWN_BODY_SHAPE " + bodyShape)
  return { ...humanBuilds[bodyShape as keyof typeof humanBuilds], ...proportions }
}
