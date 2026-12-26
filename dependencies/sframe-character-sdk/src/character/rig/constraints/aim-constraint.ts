import type { FilmNode, XY } from "../../../core/drawing/drawing-types"

export function solveAimConstraint(bone: Required<Pick<FilmNode, "x" | "y" | "scaleX" | "scaleY">>, target: XY, tipAngle: number, id: string, tick: number) {
  const dx = target[0] - bone.x, dy = target[1] - bone.y
  if (Math.hypot(dx, dy) < 1e-8) throw Error("AIM_AT_PIVOT " + id + " @" + tick)
  const axis = Math.atan2(bone.scaleY * Math.sin(tipAngle), bone.scaleX * Math.cos(tipAngle))
  const delta = Math.atan2(dy, dx) - axis
  return Math.atan2(Math.sin(delta), Math.cos(delta))
}
