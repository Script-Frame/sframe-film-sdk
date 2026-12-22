import type { HumanProportions } from "./human-proportions"

export const humanBuilds = {
  average: {},
  tall: { torsoLength: 1.12, armLength: 1.16, legLength: 1.25 },
  short: { torsoLength: 0.9, armLength: 0.88, legLength: 0.8 },
  slim: { torsoWidth: 0.82, limbWidth: 0.84 },
  broad: { torsoWidth: 1.28, limbWidth: 1.18 },
} as const satisfies Record<string, HumanProportions>
