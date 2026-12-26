import type { XY } from "../../../core/drawing/drawing-types"

// Local two-bone solution relative to the shoulder. Unreachable targets stop at the reach limit.
export function solveArmAngles([x, y]: XY, upper: number, lower: number, bend: 1 | -1 = 1) {
  if (![x, y, upper, lower].every(Number.isFinite) || upper <= 0 || lower <= 0 || Math.abs(bend) !== 1)
    throw Error("Invalid arm")
  const cosine = (x * x + y * y - upper * upper - lower * lower) / (2 * upper * lower)
  const elbow = bend * Math.acos(Math.min(1, Math.max(-1, cosine)))
  const shoulder = Math.atan2(y, x) - Math.atan2(lower * Math.sin(elbow), upper + lower * Math.cos(elbow))
  return { shoulder, elbow }
}

// Offsets are authored in each joint's local space, not necessarily along +X.
export function solveTwoBoneIK(target: XY, offset: XY, length: number, bend: 1 | -1 = 1, tipAngle = 0) {
  if (!Number.isFinite(tipAngle)) throw Error("Invalid tip angle")
  const axis = Math.atan2(offset[1], offset[0])
  const { shoulder, elbow } = solveArmAngles(target, Math.hypot(...offset), length, bend)
  const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle))
  return { upper: wrap(shoulder - axis), lower: wrap(elbow + axis - tipAngle) }
}
