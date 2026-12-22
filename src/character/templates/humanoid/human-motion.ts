import { balanceMotion } from "./human-inertia"
import type { BodyResponse } from "./human-inertia"
import { createTurnArt, sampleProfileView } from "./human-turn"
import { torsoPose } from "./human-balance"
import { project, transform } from "../../../core/math/math"
import type { LimbControl, LimbTarget } from "../../rig/ik/limb-ik"
import { solveLimb } from "../../rig/ik/limb-ik"
import { footTarget, soleHeight } from "./solvers/foot-solver"
import { applySecondaryMotion } from "./solvers/secondary-motion"
import { applyLimb } from "./solvers/limb-projection"
import { createHumanPipeline } from "./solvers/human-pipeline"
import type { HumanSolvers } from "./solvers/human-pipeline"
import { measureProfile } from "../../appearance/morphology/geometry"
import { parseHumanProportions } from "../../appearance/morphology/human-proportions"
import { resolveHumanParameters } from "../../appearance/morphology/parameters"
import type { HumanMorphology } from "../../appearance/morphology/parameters"
import type { PoseDriver } from "../../behavior/animation/performance"
import { sampleGait } from "./human-gait"

export interface HumanPose {
  x: number
  y: number
  height: number
  jump: number
  lean: number
  stride: number
  reach: number
  drop: number
  angle: number
  response?: BodyResponse
  gait?: ReturnType<typeof sampleGait>
  yaw?: number
  cameraYaw?: number
  pitch?: number
  focalLength?: number
  rotation?: number
  tuck?: number
  gaitWeight?: number
  footRoll?: Partial<Record<"left" | "right", number>>
  support?: {
    foot: "left" | "right"
    x: number
    y: number
    weight: number
    pivot?: "heel" | "sole" | "toe"
    angle?: number
  }
  exertion?: number
  punch?: number
  kick?: number
  limbs?: Partial<Record<"rightArm" | "leftArm" | "rightLeg" | "leftLeg", LimbControl>>
  loadRight?: number
  gaze?: number
  shoulderLift?: number
  offHand?: LimbTarget
  secondaryGrip?: number
  hemLength?: number
}

// Targets are in unscaled design pixels relative to the shoulder or hip.
export function createProfileMotion(
  morphology: HumanMorphology,
  direction: "left" | "right",
  solvers: HumanSolvers = {},
) {
  if (direction !== "left" && direction !== "right") throw Error("EXPECTED_PROFILE_VIEW")
  const dimensions = parseHumanProportions(resolveHumanParameters(morphology))
  const { arm, leg, shoulder } = measureProfile(dimensions)
  const side = direction === "right" ? 1 : -1
  const solve = createHumanPipeline(dimensions, side, solvers, arm)

  function rootTransform(p: HumanPose) {
    return { x: p.x, y: p.y, scaleX: side, rotation: side * (p.rotation ?? 0) }
  }

  function projectPose(input: HumanPose) {
    const { pose: p, target, lift } = solve(input)
    const view = sampleProfileView((p.yaw ?? 0) - (p.cameraYaw ?? 0), dimensions, p.pitch, p.focalLength)
    const torso = torsoPose(
      { ...p, lean: p.lean * view.forward, stride: p.stride * view.forward },
      shoulder,
      view.forward,
    )
    const hand = solveLimb(target, arm, -1, p.limbs?.rightArm)
    return { view, torso, hand, p, lift }
  }

  function gripAt(input: HumanPose) {
    const { view, torso, hand: target, p, lift } = projectPose(input)
    const wrist = view.point(target.x, target.y)
    const [x, y] = project(transform(rootTransform(p)), [
      torso.x + torso.advance + view.offset(true, 1) + wrist.x,
      torso.y + wrist.y - lift,
    ])
    const blade = view.axis(target.angle)
    return { x, y, angle: blade.angle + (p.rotation ?? 0), lengthScale: blade.length }
  }

  // Signed distance follows the facing direction. All actors share the same ground line.
  function travel(mode: "walk" | "run", distance: number, ground: number): HumanPose {
    if (!Number.isFinite(ground)) throw RangeError("INVALID_GROUND")
    const gait = sampleGait(mode, distance / dimensions.legLength)
    const swing = gait.stride
    return {
      ...gait,
      gait,
      x: side * distance,
      y: ground - soleHeight - (gait.height + gait.jump) * dimensions.legLength,
      reach: 16 - 32 * swing,
      drop: mode === "walk" ? 57 : 26,
      angle: 1.3 + 0.38 * swing,
    }
  }

  function withInertia(sample: (seconds: number) => HumanPose, strength = 1) {
    return balanceMotion(sample, side, leg, strength)
  }

  function drive(rootId: string, sample: (seconds: number) => HumanPose, ticksPerSecond: number): PoseDriver {
    if (!Number.isSafeInteger(ticksPerSecond) || ticksPerSecond <= 0) throw RangeError("INVALID_CLOCK")
    return (tick, bones) => {
      const t = tick / ticksPerSecond
      const { view, torso, hand, p, lift } = projectPose(sample(t))
      const { punch = 0, kick = 0, exertion = 0, tuck = 0, gaitWeight = 1 } = p
      if (
        ![kick, punch, exertion, tuck, gaitWeight].every((n) => n >= 0 && n <= 1) ||
        p.jump < 0 ||
        p.height <= 0 ||
        Math.abs(p.stride) > 1
      )
        throw RangeError("INVALID_HUMAN_POSE @" + tick)
      const yaw = (p.yaw ?? 0) - (p.cameraYaw ?? 0)
      const hips = sampleProfileView(yaw - (p.response?.hipLag ?? 0), dimensions, p.pitch, p.focalLength)
      const head = sampleProfileView(yaw + (p.response?.headLead ?? 0), dimensions)
      const cloth = sampleProfileView(yaw - (p.response?.clothLag ?? 0), dimensions)
      const support = p.support
      if (
        support &&
        ((support.weight > 0 && hips.forward <= 1e-6) ||
          !["left", "right"].includes(support.foot) ||
          ![support.x, support.y, support.weight].every(Number.isFinite) ||
          support.weight < 0 ||
          support.weight > 1 ||
          (support.weight > 0 && Math.abs(Math.sin((p.rotation ?? 0) / 2)) > 1e-6))
      )
        throw RangeError("INVALID_SUPPORT @" + tick)
      const bone = (id: string) => {
        const node = bones.get(id)
        if (!node) throw Error("MISSING_PROFILE_BONE " + id)
        return node
      }
      function turn(id: string, angle: number) {
        const node = bone(id)
        node.rotation = (node.rotation ?? 0) + angle
      }
      const turning = bones.has("otherEye")
      if (!turning && (p.yaw || p.cameraYaw || p.pitch || p.focalLength)) throw Error("TURN_REQUIRES_PROFILE_ART")
      const art = turning ? createTurnArt(bones, view, head, cloth, dimensions.headSize) : undefined
      const frame = { view, hips, torso, bone, bones, turn, art }
      Object.assign(bone(rootId), rootTransform(p))
      const sway = Math.sin(6 * t + side)
      turn("pelvis", torso.pelvis)
      turn("lowerSpine", torso.lumbar - torso.pelvis)
      turn("upperSpine", torso.chest - torso.lumbar)
      turn("neck", torso.neck - torso.chest)
      turn("head", ((p.gaze ?? 0) + 0.16 * p.lean + (p.response?.head ?? 0)) * view.forward - torso.neck + tuck * 0.42)
      for (const arm of ["right", "left"]) {
        const clavicle = bone(arm + "Clavicle")
        const shift = (arm === "right" ? 1 : -1) * (torso.advance + view.offset(true, 1))
        const rise = arm === "right" ? lift : -lift * 0.4
        clavicle.x = Math.cos(torso.chest) * shift - Math.sin(torso.chest) * rise
        clavicle.y = -Math.sin(torso.chest) * shift - Math.cos(torso.chest) * rise
      }
      applySecondaryMotion(frame, p, sample, t, side, sway, dimensions.legLength)
      applyLimb(frame, "right", "Arm", arm, hand)
      const swing = p.stride * gaitWeight
      const distance = p.secondaryGrip
      if (distance !== undefined && (!Number.isFinite(distance) || p.offHand || Math.abs(view.forward) < 1e-6))
        throw Error("INVALID_SECONDARY_GRIP")
      let offHand = p.offHand
      if (distance !== undefined) {
        const wrist = view.point(hand.x, hand.y)
        const axis = view.axis(hand.angle)
        const x = wrist.x + Math.cos(axis.angle) * distance * axis.length + 2 * (torso.advance + view.offset(true, 1))
        const y = wrist.y + Math.sin(axis.angle) * distance * axis.length - lift * 1.4
        offHand = { ...view.unproject(x, y), angle: hand.angle }
      }
      offHand ??= {
        x: (-48 + 15 * swing + 25 * tuck + (p.response?.counterReach ?? 0)) * dimensions.armLength,
        y: (15 + 12 * sway + 19 * swing - (p.response?.counterLift ?? 0)) * dimensions.armLength,
        angle: -0.26 * swing,
      }
      applyLimb(frame, "left", "Arm", arm, solveLimb(offHand, arm, 1, p.limbs?.leftArm, distance !== undefined))
      for (const foot of ["right", "left"] as const) {
        const target = footTarget(p, foot, hips, side, dimensions, leg)
        const locked = support?.foot === foot && support.weight === 1
        const limb = solveLimb(target, leg, 1, p.limbs?.[`${foot}Leg`], locked)
        applyLimb(frame, foot, "Leg", leg, limb)
      }
    }
  }
  return { drive, gripAt, travel, withInertia }
}
