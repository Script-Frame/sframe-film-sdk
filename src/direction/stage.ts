import { createDialogueTrack } from "sframe-character-sdk/dialogue-track"
import { solveArmAngles } from "sframe-character-sdk/two-bone-ik"
import { gripPoint, indexById, progress, stateAt } from "../production/compile"
import type { ScenePlan } from "../production/compile"
import type { Owner } from "../production/schema"
import type { XY } from "sframe-character-sdk/drawing-types"
import { armSocket, gait, idle, mix, smooth } from "./motion"

export function compileBlocking(plan: ScenePlan) {
  const { scene, viewport, ticksPerSecond } = plan
  const props = indexById(plan.props, "props")
  const dialogue = createDialogueTrack(scene.dialogue)
  const starts = scene.actions.map((a) => stateAt(scene, a.startTicks))
  return (tick: number) => {
    if (!Number.isSafeInteger(tick) || tick < 0 || tick >= scene.durationTicks)
      throw RangeError(scene.id + " invalid tick")
    const state = stateAt(scene, tick)
    function position(id: string) {
      return state.actors[id] ?? state.props[id].position
    }
    function actorPose(actor: ScenePlan["cast"][number]) {
      const id = actor.id,
        base = state.actors[id]
      const seconds = tick / ticksPerSecond
      const rest = idle(plan.seed, id, seconds)
      let gaze: XY = [0, 0],
        smile = 0,
        nod = 0,
        sit = 0,
        turn = 0,
        bob = 0
      let feet: XY[] = [base, base]
      for (const [i, a] of scene.actions.entries()) {
        if (a.startTicks > tick) break
        if (a.actorId !== id) continue
        const u = progress(a, tick),
          t = smooth(u)
        if (a.kind === "lookAt") {
          const dest = position(a.targetId)
          const dx = dest[0] - base[0],
            dy = dest[1] - base[1] + (state.props[a.targetId] ? 64 : 0)
          const len = Math.max(1, Math.hypot(dx, dy))
          gaze = mix(gaze, [dx / len, dy / len], smooth(u * 3))
          nod += (dy / len) * smooth(u) * 0.09
        }
        if (a.kind === "smile") smile += (a.amount - smile) * t
        if (a.kind === "listen") nod += Math.sin(t * Math.PI * 2) * a.amount * 0.13
        if (a.kind === "turn") turn += (a.amount - turn) * t
        if (a.kind === "sit" || a.kind === "stand") sit += (a.amount - sit) * t
        if ((a.kind === "walk" || a.kind === "run") && u < 1) {
          const pose = gait(starts[i].actors[id], a.to, u, a.strides, a.kind === "run")
          feet = pose.feet
          bob = pose.bob
        }
      }
      const shoulder: XY = [base[0], base[1] + sit * 16 + bob]
      function arm(hand: Owner["hand"]) {
        const sign = hand === "right" ? 1 : -1
        const socket = armSocket(shoulder, actor.upper, hand)
        const home: XY = [
          socket[0] + sign * (actor.upper + actor.lower) * 0.25,
          socket[1] + (actor.upper + actor.lower) * 0.39,
        ]
        let target: XY = home,
          contact: string | undefined
        for (const a of scene.actions) {
          if (a.startTicks > tick) break
          if (!("propId" in a)) continue
          const prop = state.props[a.propId]
          const grip = (key: string) => gripPoint(prop, props.get(a.propId)!.grips[key])
          const owns = a.actorId === id && a.hand === hand
          const t = progress(a, tick)
          if (a.kind === "reach" && owns && t < 1) target = mix(home, grip(a.grip), smooth(t))
          if (a.kind === "release" && owns && t < 1) target = mix(grip(a.grip), home, smooth(t))
          if (a.kind === "handOver") {
            if (a.receiver.actorId === id && a.receiver.hand === hand && tick < a.transferTicks)
              target = mix(
                home,
                grip(a.receiver.grip),
                smooth((tick - a.startTicks) / (a.transferTicks - a.startTicks)),
              )
            if (owns && tick >= a.transferTicks && t < 1)
              target = mix(
                grip(a.grip),
                home,
                smooth((tick - a.transferTicks) / (a.startTicks + a.durationTicks - a.transferTicks)),
              )
          }
        }
        for (const [propId, p] of Object.entries(state.props)) {
          if (p.owner?.actorId !== id || p.owner.hand !== hand) continue
          contact = propId
          target = gripPoint(p, props.get(propId)!.grips[p.owner.grip])
        }
        const delta: XY = [target[0] - socket[0], target[1] - socket[1]]
        const { shoulder: angle, elbow } = solveArmAngles(delta, actor.upper, actor.lower, sign === 1 ? -1 : 1)
        const joint: XY = [
          socket[0] + actor.upper * Math.cos(angle),
          socket[1] + actor.upper * Math.sin(angle),
        ]
        const wrist: XY = [
          joint[0] + actor.lower * Math.cos(angle + elbow),
          joint[1] + actor.lower * Math.sin(angle + elbow),
        ]
        if (Math.hypot(wrist[0] - target[0], wrist[1] - target[1]) > 1e-5)
          throw Error(scene.id + "/" + id + "/" + hand + " unreachable @" + tick)
        return { socket, joint, wrist, contact }
      }
      return {
        id,
        shoulder,
        feet,
        gaze,
        smile,
        nod: nod + rest.sway,
        turn,
        rest,
        left: arm("left"),
        right: arm("right"),
        speech: dialogue(id, tick),
      }
    }
    const shot = scene.shots.find((s) => s.startTicks <= tick && tick < s.startTicks + s.durationTicks)!
    const zoom =
      shot.zoom + (shot.endZoom - shot.zoom) * smooth((tick - shot.startTicks) / shot.durationTicks)
    const center = shot.follow ? position(shot.follow) : shot.focus
    const camera = {
      zoom,
      x: center[0] - viewport.width / (2 * zoom),
      y: center[1] - viewport.height / (2 * zoom),
    }
    return { actorPose, props: state.props, camera, shotId: shot.id }
  }
}

export function directScene(plan: ScenePlan) {
  const sample = compileBlocking(plan)
  return (tick: number) => {
    const { actorPose, ...frame } = sample(tick)
    return { ...frame, actors: plan.cast.map(actorPose) }
  }
}
export type DirectionFrame = ReturnType<ReturnType<typeof directScene>>
