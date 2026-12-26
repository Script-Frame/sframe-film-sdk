import { copyHumanPose } from "../copy-human-pose"
import type { HumanPose } from "../human-motion"
import type { HumanProportions } from "../../../appearance/morphology/human-proportions"
import type { LimbTarget } from "../../../rig/ik/limb-ik"
import { compilePosePipeline } from "../../../rig/pipeline/pose-pipeline"
import type { PoseSolver } from "../../../rig/pipeline/pose-pipeline"

export interface PoseContext {
  pose: HumanPose
  readonly side: number
  readonly arm: number
  readonly dimensions: Readonly<Required<HumanProportions>>
  target: LimbTarget
  lift: number
}

type Stage = "balance" | "spine" | "head" | "shoulder" | "arm" | "wrist" | "leg" | "foot"
export type HumanSolvers = Partial<Record<Stage, PoseSolver<PoseContext>>>

const defaults: Required<HumanSolvers> = {
  balance: {
    solve({ pose, side, dimensions }) {
      const weight = pose.loadRight ?? 0.5
      const shift = (weight - 0.5) * 32 * dimensions.legLength
      if (shift !== 0) pose.x += shift * side * Math.cos((pose.yaw ?? 0) - (pose.cameraYaw ?? 0))
    },
  },
  spine: {
    solve({ pose }) {
      pose.lean += ((pose.loadRight ?? 0.5) - 0.5) * 0.16
    },
  },
  head: {
    solve({ pose }) {
      pose.gaze = Math.max(-0.75, Math.min(0.75, pose.gaze ?? 0))
    },
  },
  shoulder: {
    solve(ctx) {
      const { pose, dimensions } = ctx
      ctx.lift = dimensions.torsoLength * ((pose.shoulderLift ?? 0) + Math.max(0, -pose.drop - 30) * 0.16)
    },
  },
  arm: {
    solve({ pose, target, arm }) {
      const punch = pose.punch ?? 0
      target.x += (2 * arm - target.x) * punch
      target.y *= 1 - punch
    },
  },
  wrist: {
    solve({ pose, target }) {
      target.angle *= 1 - (pose.punch ?? 0)
    },
  },
  leg: {
    solve({ pose }) {
      pose.kick = (pose.kick ?? 0) * (1 - (pose.tuck ?? 0))
    },
  },
  foot: {
    solve({ pose }) {
      if (!pose.gait) return
      const weight = pose.gaitWeight ?? 1
      pose.footRoll = {
        left: pose.gait.left.roll * weight,
        right: pose.gait.right.roll * weight,
        ...pose.footRoll,
      }
    },
  },
}

export function createHumanPipeline(
  dimensions: Required<HumanProportions>,
  side: number,
  solvers: HumanSolvers,
  arm: number,
) {
  const run = compilePosePipeline<PoseContext, Stage>(defaults, solvers)
  Object.freeze(dimensions)
  return (input: HumanPose) => {
    const pose = copyHumanPose(input)
    const target = { x: pose.reach * dimensions.armLength, y: pose.drop * dimensions.armLength, angle: pose.angle }
    const context = { pose, dimensions, side, arm, target, lift: 0 }
    if (![input.punch ?? 0, input.kick ?? 0, input.loadRight ?? 0.5].every((n) => n >= 0 && n <= 1))
      throw RangeError("INVALID_HUMAN_POSE")
    run(context)
    if (pose.support && pose.support.weight > 0 && pose.jump > 0) throw RangeError("AIRBORNE_SUPPORT")
    if (
      ![pose.x, pose.y, pose.lean, pose.height, pose.jump, pose.stride, pose.gaze ?? 0, context.lift].every(
        Number.isFinite,
      )
    )
      throw RangeError("INVALID_HUMAN_POSE")
    return context
  }
}
