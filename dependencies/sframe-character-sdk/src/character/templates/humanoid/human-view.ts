import type { bindAppearance } from "../../appearance/appearance"
import type { CharacterSkin } from "../../appearance/appearance"

const directions = ["front", "frontRight", "right", "rearRight", "rear", "rearLeft", "left", "frontLeft"] as const
export type HumanDirection = (typeof directions)[number]
type Elevation = "high" | "level" | "low"
export type HumanViews<T = CharacterSkin> = Partial<Record<Elevation, Partial<Record<HumanDirection, T>>>>

// Angles in radians. Each drawing is authored in its own orientation.
export function selectHumanView<T>(views: HumanViews<T>, yaw: number, pitch = 0) {
  if (!Number.isFinite(yaw) || !Number.isFinite(pitch) || Math.abs(pitch) > Math.PI / 2)
    throw RangeError("INVALID_HUMAN_VIEW")
  const direction = directions[(Math.round(((yaw % (2 * Math.PI)) * 4) / Math.PI) + 8) % 8]
  const elevation = pitch > Math.PI / 8 ? "high" : pitch < -Math.PI / 8 ? "low" : "level"
  const skin = views[elevation]?.[direction]
  if (!skin) throw Error("MISSING_HUMAN_VIEW " + elevation + "." + direction)
  return { direction, elevation, skin }
}

export function humanProjection(direction: HumanDirection) {
  const index = directions.indexOf(direction)
  if (index < 0) throw Error("INVALID_HUMAN_DIRECTION " + direction)
  const profile = index === 2 || index === 6
  const rear = index >= 3 && index <= 5
  const facing = index > 4 ? -1 : 1
  const oblique = index % 2 === 1
  return { profile, rear, facing, width: oblique ? 0.72 : 1, offset: oblique ? facing * 8 : 0 }
}

// Compile explicit camera samples to coalesced, half-open skin events.
export function scheduleHumanViews(
  model: Pick<ReturnType<typeof bindAppearance>, "scheduleSkinChange">,
  views: HumanViews<string>,
  track: { id: string; endTicks: number; frames: readonly { tick: number; yaw: number; pitch?: number }[] },
) {
  const { id, endTicks, frames } = track
  if (!frames.length || !Number.isSafeInteger(endTicks)) throw Error("EMPTY_VIEW_TRACK")
  const changes: ReturnType<typeof model.scheduleSkinChange> = []
  let start = 0,
    previous = -1,
    active: string | undefined
  function flush(end: number) {
    if (active !== undefined)
      changes.push(
        ...model.scheduleSkinChange(active, { id: id + "_" + start, startTicks: start, durationTicks: end - start }),
      )
  }
  for (const frame of frames) {
    if (!Number.isSafeInteger(frame.tick) || frame.tick < 0 || frame.tick <= previous || frame.tick >= endTicks)
      throw Error("INVALID_VIEW_TICK")
    previous = frame.tick
    const { skin } = selectHumanView(views, frame.yaw, frame.pitch)
    if (skin !== active) {
      flush(frame.tick)
      active = skin
      start = frame.tick
    }
  }
  flush(endTicks)
  return changes
}
