import type { HumanProportions } from "./human-proportions"

// Joint offsets and IK lengths share one set of design-space measurements.
export function measureHuman({ torsoLength, torsoWidth, armLength, legLength, headSize }: Required<HumanProportions>) {
  const hip = 32 * torsoLength
  const shinLength = 27 * legLength
  return {
    hip, shinLength,
    forearmLength: 27 * armLength,
    upperArmLength: 30 * armLength,
    shoulderX: 36 * torsoWidth,
    shoulderY: -20 * torsoLength,
    hipX: 16 * torsoWidth,
    headY: -(36 * torsoLength + 34 * headSize),
    bodyY: -(hip + 2 * shinLength + 8),
  }
}

// Side-view art uses a hip origin and each limb extends along its local +X axis.
export function measureProfile({ torsoLength, armLength, legLength, headSize }: Required<HumanProportions>) {
  return {
    shoulder: 47 * torsoLength,
    head: 53 * torsoLength + 28 * headSize,
    arm: 39 * armLength,
    leg: 51 * legLength,
  }
}
