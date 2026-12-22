import { z } from "zod"

export interface QuadrupedProportions {
  tailSegments?: number
  earLength?: number
  earAngle?: number
  muzzleX?: number
  hindWidth?: number
}

const quadrupedShape = z.strictObject({
  tailSegments: z.int().min(1).max(24).default(6),
  earLength: z.number().positive().default(1),
  earAngle: z.number().default(0),
  muzzleX: z.number().default(-6),
  hindWidth: z.number().positive().default(1),
})

export function parseQuadrupedProportions(input: QuadrupedProportions): Required<QuadrupedProportions> {
  return quadrupedShape.parse(input)
}
