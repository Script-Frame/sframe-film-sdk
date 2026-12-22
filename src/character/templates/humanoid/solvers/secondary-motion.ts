import type { LimbFrame } from "./limb-projection"
import type { HumanPose } from "../human-motion"
import { followThrough } from "../human-balance"
import { soleHeight } from "./foot-solver"

export function applySecondaryMotion(
  frame: LimbFrame,
  p: HumanPose,
  sample: (seconds: number) => HumanPose,
  t: number,
  side: number,
  sway: number,
  legLength: number,
) {
  const { art, bone, bones, torso, turn } = frame
  const exertion = p.exertion ?? 0
  const drag = followThrough(sample, t, side, p)
  if (bones.has("tail")) turn("tail", -0.32 + drag.hair + 0.04 * sway)
  if (bones.has("ribbon")) turn("ribbon", -0.24 + drag.ribbon - torso.pelvis)
  if (bones.has("skirt")) turn("skirt", drag.skirt - torso.pelvis + 0.12 * p.stride)
  if (bones.has("brow")) turn("brow", 0.14 + 0.36 * exertion)
  if (bones.has("mouth")) bone("mouth").scaleY = 1 + exertion * 2.4
  const eye = bone("eye")
  eye.scaleY = (eye.scaleY ?? 1) * (1 - 0.32 * exertion) * Math.min(1, 0.08 + Math.abs(Math.sin(t * 1.36 + side)) * 15)
  art?.applyView()
  if (p.hemLength !== undefined) {
    if (!Number.isFinite(p.hemLength) || p.hemLength <= 0) throw RangeError("INVALID_HEM_LENGTH")
    const skirt = bone("skirt")
    const clearance = p.height * legLength + p.jump + soleHeight - Math.hypot(skirt.x ?? 0, skirt.y ?? 0)
    if (clearance <= 0) throw RangeError("NO_HEM_CLEARANCE")
    skirt.scaleX = skirt.scaleY = Math.min(1, clearance / p.hemLength)
  }
}
