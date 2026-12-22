import { z } from "zod"
const ratio = z.number().min(0.6).max(1.5).default(1)
const proportions = z.strictObject({
  torsoLength: ratio,
  torsoWidth: ratio,
  armLength: ratio,
  legLength: ratio,
  limbWidth: ratio,
  headSize: ratio,
})

export interface HumanProportions {
  torsoLength?: number
  torsoWidth?: number
  armLength?: number
  legLength?: number
  limbWidth?: number
  headSize?: number
}
export function parseHumanProportions(input: HumanProportions): Required<HumanProportions> {
  return proportions.parse(input)
}
