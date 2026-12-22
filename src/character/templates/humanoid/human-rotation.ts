import { jumpHeight } from "./human-gait"

export interface HumanRotation {
  /** Signed revolutions around the vertical axis, horizontal axis and screen normal. */
  yaw?: number
  pitch?: number
  roll?: number
  peak?: number
  tuck?: number
}

export const rotations = {
  turn: { yaw: .5 },
  spin: { yaw: 1 },
  forwardFlip: { roll: 1, tuck: 1 },
  backflip: { roll: -1, tuck: 1 },
  cartwheel: { roll: 1, tuck: 0 },
  depthFlip: { pitch: 1, tuck: 1 },
  twist: { yaw: 1, roll: -1, tuck: .8 },
} as const satisfies Record<string, HumanRotation>

// Yaw and pitch select authored drawings. Roll is continuous in the image plane.
export function sampleRotation(progress: number, motion: HumanRotation) {
  const { yaw = 0, pitch = 0, roll = 0, peak = 0, tuck = 0 } = motion
  if (![yaw, pitch, roll, tuck].every(Number.isFinite) || tuck < 0 || tuck > 1)
    throw RangeError("INVALID_HUMAN_ROTATION")
  const jump = jumpHeight(progress, peak)
  const phase = progress * progress * (3 - 2 * progress) * 2 * Math.PI
  const elevation = Math.atan2(Math.sin(pitch * phase), Math.cos(pitch * phase))
  const inverted = Math.abs(elevation) > Math.PI / 2
  return {
    yaw: yaw * phase + (inverted ? Math.PI : 0),
    pitch: Math.asin(Math.sin(elevation)),
    rotation: roll * phase + (inverted ? Math.PI : 0),
    jump,
    tuck: tuck * Math.sin(progress * Math.PI) ** 2,
  }
}
