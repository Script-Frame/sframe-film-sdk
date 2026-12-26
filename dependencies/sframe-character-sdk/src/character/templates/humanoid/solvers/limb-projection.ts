import type { FilmNode } from "../../../../core/drawing/drawing-types"
import type { solveLimb } from "../../../rig/ik/limb-ik"
import type { createTurnArt, sampleProfileView } from "../human-turn"
import type { torsoPose } from "../human-balance"

type View = ReturnType<typeof sampleProfileView>
export interface LimbFrame {
  view: View
  hips: View
  torso: ReturnType<typeof torsoPose>
  bones: ReadonlyMap<string, FilmNode>
  bone(id: string): FilmNode
  turn(id: string, angle: number): void
  art?: ReturnType<typeof createTurnArt>
}

export function applyLimb(
  frame: LimbFrame,
  prefix: "left" | "right",
  kind: "Arm" | "Leg",
  length: number,
  solution: ReturnType<typeof solveLimb>,
) {
  const { view, hips, torso, bone, bones, turn, art } = frame
  const isArm = kind === "Arm"
  const upper = prefix + kind
  const lower = prefix + (isArm ? "Elbow" : "Knee")
  const tip = prefix + (isArm ? "Hand" : "Foot")
  const projection = isArm ? view : hips
  const middle = projection.point(length * Math.cos(solution.upper), length * Math.sin(solution.upper))
  const tipPoint = projection.point(solution.x, solution.y)
  const first = { angle: Math.atan2(middle.y, middle.x), length: Math.hypot(middle.x, middle.y) / length }
  const dx = tipPoint.x - middle.x,
    dy = tipPoint.y - middle.y
  const second = { angle: Math.atan2(dy, dx), length: Math.hypot(dx, dy) / length }
  const end = projection.axis(solution.angle)
  turn(upper, first.angle - Math.PI / 2 - (isArm ? torso.chest : torso.pelvis))
  turn(lower, second.angle - first.angle)
  turn(tip, end.angle - second.angle + Math.PI / 2)
  if (!art) return
  const sign = prefix === "right" ? 1 : -1
  if (!isArm) {
    const shift = hips.offset(false, sign)
    bone(upper).x = Math.cos(torso.pelvis) * shift
    bone(upper).y = -Math.sin(torso.pelvis) * shift
  }
  bone(lower).x = length * first.length
  bone(tip).x = length * second.length
  const depth = sign * projection.forward
  const size = (1 + 0.09 * depth) * (1 + 0.08 * Math.sin((solution.lower - solution.upper) / 2) ** 2)
  const order = isArm ? (depth >= 0 ? 30 : 2) : depth >= 0 ? 7 : 4
  art.draw(upper, Math.max(0.18, first.length), size, order)
  art.draw(lower, Math.max(0.18, second.length), size * middle.scale, order + 1)
  art.draw(tip, isArm ? size * tipPoint.scale : 0.6 + 0.4 * end.length, size * tipPoint.scale, order + 2)
  if (isArm) {
    for (const node of bones.values()) {
      if (node.parentId === tip && node.kind === "group")
        art.draw(node.id, Math.max(0.03, end.length), 1, depth >= 0 ? 40 : 1)
    }
  }
}
