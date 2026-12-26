import { anchorTransform } from "../../../rig/skeleton/armature"
import { sampleCharacter } from "../../../behavior/animation/character-pose"
import { inverse, project, multiply } from "../../../../core/math/math"
import type { XY } from "../../../../core/drawing/drawing-types"

type Performance = Parameters<typeof sampleCharacter>[0]
type Hold = { performance: Performance; anchorId: string; startTicks: number; durationTicks: number }

// Free objects retain their own identity and last world position between holds.
export function compileAttachment(id: string, initial: XY, holds: readonly Hold[]) {
  const ordered = [...holds].sort((a, b) => a.startTicks - b.startTicks)
  let end = 0
  const rate = ordered[0]?.performance.schedule.ticksPerSecond
  for (const h of ordered) {
    if (
      !Number.isSafeInteger(h.startTicks) ||
      !Number.isSafeInteger(h.durationTicks) ||
      h.durationTicks <= 0 ||
      h.startTicks < end ||
      h.startTicks + h.durationTicks > h.performance.schedule.durationTicks ||
      h.performance.schedule.ticksPerSecond !== rate
    )
      throw Error("INVALID_HOLD " + id + " @" + h.startTicks)
    if (!h.performance.actor.definition.anchors.some((a) => a.id === h.anchorId))
      throw Error("MISSING_ANCHOR " + h.anchorId)
    end = h.startTicks + h.durationTicks
  }
  function anchor(h: Hold, tick: number) {
    const pose = sampleCharacter(h.performance, tick)
    const socket = h.performance.actor.definition.anchors.find((a) => a.id === h.anchorId)!
    const matrix = multiply(pose.matrices.get(socket.boneId)!, anchorTransform(socket))
    return { matrix, rotation: Math.atan2(matrix[1], matrix[0]) }
  }
  type Grip = { hold: Hold; offset: XY; turn: number }
  function sample(g: Grip, tick: number) {
    const h = g.hold,
      release = h.startTicks + h.durationTicks
    const frame = anchor(h, Math.min(tick, release - 1))
    return {
      id,
      position: project(frame.matrix, g.offset),
      rotation: frame.rotation + g.turn,
      owner: tick < release ? h.performance.actor.instance.id : null,
    }
  }
  const grips: Grip[] = []
  for (const hold of ordered) {
    const previous = grips.at(-1)
    let offset: XY = [0, 0],
      turn = 0
    if (previous && previous.hold.startTicks + previous.hold.durationTicks === hold.startTicks) {
      const last = sample(previous, hold.startTicks - 1)
      const next = anchor(hold, hold.startTicks)
      offset = project(inverse(next.matrix), last.position)
      turn = last.rotation - next.rotation
    }
    grips.push({ hold, offset, turn })
  }
  return (tick: number) => {
    if (!Number.isSafeInteger(tick) || tick < 0) throw RangeError("Invalid attachment tick")
    for (let i = grips.length - 1; i >= 0; i--)
      if (grips[i].hold.startTicks <= tick) return sample(grips[i], tick)
    return { id, position: initial, rotation: 0, owner: null }
  }
}
