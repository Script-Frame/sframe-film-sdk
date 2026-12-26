import type { HumanPose } from "./human-motion"

// Segment lengths sum to the hip-to-shoulder distance in the rest pose.
export function spineLengths(shoulder: number) {
  return { lumbar: shoulder * .42, thoracic: shoulder * .58 }
}

// Absolute segment angles. Local rotations are differences along the kinematic chain.
export function torsoPose(pose: HumanPose, shoulder: number, forward: number) {
  const { lean, stride, tuck = 0, exertion = 0 } = pose
  const pelvis = lean * .32 + stride * .07 + (pose.response?.pelvis ?? 0) * forward
  const lumbar = lean * .78 + tuck * .24 + (pose.response?.lumbar ?? 0) * forward
  const chest = lean * 1.14 + exertion * .12 + tuck * .32 + (pose.response?.chest ?? 0) * forward
  const neck = chest * .55 - exertion * .1
  const { lumbar: lower, thoracic: upper } = spineLengths(shoulder)
  const x = lower * Math.sin(lumbar) + upper * Math.sin(chest)
  const y = -lower * Math.cos(lumbar) - upper * Math.cos(chest)
  const advance = shoulder * (.11 * exertion - .055 * stride)
  return { pelvis, lumbar, chest, neck, x, y, advance }
}

// Sample past poses rather than integrating across rendered frames. Seeks stay deterministic.
export function followThrough(sample: (seconds: number) => HumanPose, t: number, side: number, current: HumanPose) {
  const recent = sample(Math.max(0, t - .075))
  const past = sample(Math.max(0, t - .19))
  const drag = (point: HumanPose) => Math.tanh(
    (point.x - current.x) * side / 75 + (current.y - point.y) / 95 +
    (point.lean - current.lean) + ((point.rotation ?? 0) - (current.rotation ?? 0)) * .45,
  )
  const fast = drag(recent)
  const slow = drag(past)
  return {
    hair: .42 * fast + .16 * slow,
    ribbon: .21 * fast + .55 * slow,
    skirt: .28 * fast + .12 * slow,
  }
}
