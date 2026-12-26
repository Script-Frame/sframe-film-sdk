import type { HumanPose } from "./human-motion"

// Action and solver callbacks own their sample, even when the shot reuses a key pose.
export function copyHumanPose(input: HumanPose): HumanPose {
  const pose = { ...input }
  if (input.gait) pose.gait = { ...input.gait, left: { ...input.gait.left }, right: { ...input.gait.right } }
  if (input.response) pose.response = { ...input.response }
  if (input.footRoll) pose.footRoll = { ...input.footRoll }
  if (input.support) pose.support = { ...input.support }
  if (input.offHand) pose.offHand = { ...input.offHand }
  if (input.limbs) {
    pose.limbs = {}
    for (const key of ["rightArm", "leftArm", "rightLeg", "leftLeg"] as const) {
      const control = input.limbs[key]
      if (control) pose.limbs[key] = control.fk ? { ...control, fk: { ...control.fk } } : { ...control }
    }
  }
  return pose
}
