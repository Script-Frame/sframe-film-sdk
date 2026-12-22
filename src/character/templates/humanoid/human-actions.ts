import { copyHumanPose } from "./copy-human-pose"
import type { HumanPose } from "./human-motion"
import { sampleStrike } from "./human-strike"
import type { StrikeTiming } from "./human-strike"

export interface HumanAction {
  id: string
  start: number
  end: number
  apply(pose: HumanPose, localSeconds: number, progress: number): void
}

// Compose intent before IK, in authored order. Sampling never advances a cursor.
export function compileHumanActions(base: (seconds: number) => HumanPose, actions: readonly HumanAction[]) {
  const ids = new Set<string>()
  const schedule = actions.map(({ id, start, end, apply }) => {
    if (
      !id ||
      ids.has(id) ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      start >= end ||
      typeof apply !== "function"
    )
      throw Error("INVALID_HUMAN_ACTION " + id)
    ids.add(id)
    return { start, end, apply }
  })
  return (seconds: number) => {
    if (!Number.isFinite(seconds) || seconds < 0) throw RangeError("INVALID_ACTION_TIME")
    const pose = copyHumanPose(base(seconds))
    for (const { start, end, apply } of schedule) {
      if (seconds < start || seconds >= end) continue
      apply(pose, seconds - start, (seconds - start) / (end - start))
    }
    return pose
  }
}

export function strikeAction(id: string, timing: StrikeTiming, power = 1): HumanAction {
  const { prepare, contact, recover } = timing
  const local = { prepare: 0, contact: contact - prepare, recover: recover - prepare }
  sampleStrike(0, local, power)
  return {
    id,
    start: prepare,
    end: recover,
    apply(pose, time) {
      const strike = sampleStrike(time, local, power)
      pose.lean += strike.lean
      pose.angle += strike.angle
      pose.reach += strike.reach
      pose.loadRight = strike.loadRight
      pose.exertion = Math.max(pose.exertion ?? 0, strike.exertion)
      pose.shoulderLift = (pose.shoulderLift ?? 0) + strike.shoulderLift
    },
  }
}
