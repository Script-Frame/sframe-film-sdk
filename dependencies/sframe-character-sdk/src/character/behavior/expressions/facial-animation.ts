import { createDialogueTrack } from "../lip-sync/dialogue-track"
import type { Dialogue } from "../lip-sync/dialogue-track"
import { sampleTrack } from "../../../core/evaluation/track-sampler"
import type { FilmKey } from "../../../core/drawing/drawing-types"
import { checkKeys } from "../../../core/evaluation/key-order"

const channels = [
  "lidLeft",
  "lidRight",
  "browLeft",
  "browRight",
  "gazeLeftX",
  "gazeLeftY",
  "gazeRightX",
  "gazeRightY",
  "jaw",
  "round",
  "cornerLeft",
  "cornerRight",
] as const
type Channel = (typeof channels)[number]
type Expression = Partial<Record<Channel, readonly FilmKey[]>>
type Mouth = Partial<Record<"jaw" | "round" | "cornerLeft" | "cornerRight", number>>

export function compileFace(
  characterId: string,
  expression: Expression,
  lines: readonly Dialogue[],
  shapes: Record<string, Mouth>,
  blendTicks: number,
) {
  if (!Number.isSafeInteger(blendTicks) || blendTicks < 0) throw Error("INVALID_FACE_BLEND")
  const cues = lines.filter((c) => c.characterId === characterId)
  const dialogue = createDialogueTrack(cues)
  for (const cue of cues)
    for (const v of cue.visemes) if (!Object.hasOwn(shapes, v.shape)) throw Error("UNKNOWN_VISEME " + v.shape)
  const tracks = new Map<Channel, readonly FilmKey[]>()
  function check(channel: string, v: number) {
    if (
      !Number.isFinite(v) ||
      v > 1 ||
      v < (["jaw", "round", "lidLeft", "lidRight"].includes(channel) ? 0 : -1)
    )
      throw Error("FACE_RANGE " + channel)
  }
  for (const [key, keys] of Object.entries(expression)) {
    if (!channels.includes(key as Channel) || !keys.length) throw Error("INVALID_FACE_TRACK " + key)
    checkKeys(keys, Number.MAX_SAFE_INTEGER)
    for (const k of keys) {
      if (!Number.isSafeInteger(k.tick) || k.tick < 0) throw Error("INVALID_FACE_TIME")
      check(key, k.value)
    }
    tracks.set(key as Channel, keys)
  }
  for (const mouth of Object.values(shapes))
    for (const [key, v] of Object.entries(mouth)) {
      if (!["jaw", "round", "cornerLeft", "cornerRight"].includes(key)) throw Error("INVALID_MOUTH " + key)
      check(key, v)
    }
  return (tick: number) => {
    const cue = dialogue(characterId, tick)
    const result = {} as Record<Channel, number>
    for (const key of channels) {
      const keys = tracks.get(key)
      result[key] = keys ? sampleTrack({ keys }, tick) : 0
      check(key, result[key])
    }
    if (cue && cue.weight > 0) {
      const v = cues
        .find((c) => c.cueId === cue.cueId)!
        .visemes.find((v) => v.startTicks <= cue.localTicks && cue.localTicks < v.endTicks)!
      const edge = Math.min(blendTicks, (v.endTicks - v.startTicks) / 2)
      const weight =
        cue.weight *
        (edge ? Math.min(1, (cue.localTicks - v.startTicks) / edge, (v.endTicks - cue.localTicks) / edge) : 1)
      for (const key of ["jaw", "round", "cornerLeft", "cornerRight"] as const) {
        const value = shapes[v.shape][key]
        if (value !== undefined) result[key] += (value - result[key]) * weight
      }
    }
    return result
  }
}

type Phone = { symbol: string; startTicks: number; endTicks: number; weight: number }
export function alignVisemes(
  line: Omit<Dialogue, "visemes">,
  phones: readonly Phone[],
  dictionary: Readonly<Record<string, string>>,
): Dialogue {
  const visemes = phones.map(({ symbol, ...timing }) => {
    if (!symbol || !Object.hasOwn(dictionary, symbol) || !dictionary[symbol])
      throw Error("UNMAPPED_PHONEME " + symbol)
    return { ...timing, shape: dictionary[symbol] }
  })
  const cue = { ...line, visemes }
  createDialogueTrack([cue])
  return cue
}
