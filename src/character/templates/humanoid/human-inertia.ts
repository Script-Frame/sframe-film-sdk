import type { HumanPose } from "./human-motion"

type Sample = (seconds: number) => HumanPose

export interface BodyResponse {
  headLead: number
  hipLag: number
  clothLag: number
  pelvis: number
  lumbar: number
  chest: number
  head: number
  counterReach: number
  counterLift: number
}

// A finite history gives identical results on direct seeks and reverse playback.
// Displacements are relative to the character's leg length, independent of frame rate.
export function balanceMotion(sample: Sample, side: number, leg: number, strength: number): Sample {
  if (!Number.isFinite(strength) || strength < 0 || strength > 1) throw RangeError("INVALID_INERTIA")
  if (strength === 0) return sample
  const interval = 0.065
  return (seconds) => {
    const pose = sample(seconds)
    if (pose.response) throw Error("DUPLICATE_BODY_RESPONSE")
    const recent = sample(Math.max(0, seconds - interval))
    const past = sample(Math.max(0, seconds - 2 * interval))
    const speed = (side * (pose.x - recent.x)) / leg
    const priorSpeed = (side * (recent.x - past.x)) / leg
    const acceleration = Math.tanh((speed - priorSpeed) * 4)
    const braking = Math.tanh((priorSpeed - speed) * 2)
    const extension = Math.tanh((pose.reach - past.reach) / 35)
    const drop = Math.tanh((pose.drop - past.drop) / 40)
    const compression = Math.tanh((past.height - pose.height) / 18)
    const load = strength * (1 - (pose.tuck ?? 0))
    // Use actor rotation only. A camera pan should never trigger a step.
    const delta = (pose.yaw ?? 0) - (recent.yaw ?? 0)
    const turn = Math.tanh(Math.atan2(Math.sin(delta), Math.cos(delta)) / 0.55)
    const response = {
      headLead: 0.48 * strength * turn,
      hipLag: 0.32 * strength * turn,
      clothLag: 0.83 * strength * turn,
      pelvis: load * (0.12 * acceleration + 0.06 * compression),
      lumbar: load * (0.09 * acceleration + 0.35 * (recent.lean - pose.lean)),
      chest: load * (0.12 * braking + 0.55 * (past.lean - pose.lean) + 0.07 * extension),
      head: load * (0.09 * braking - 0.13 * compression + 0.22 * (past.lean - pose.lean)),
      counterReach: load * (-14 * extension - 10 * Math.tanh(speed)),
      counterLift: load * (15 * drop + 10 * compression),
    }
    return { ...pose, response }
  }
}
