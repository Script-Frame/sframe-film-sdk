import { createDialogueTrack } from "../lip-sync/dialogue-track"
import { sampleTrack } from "../../../core/evaluation/track-sampler"
import type { CharacterDefinition, InstanceData } from "../../character-schema"
import type { Schedule } from "../behavior-schema"
import { isActiveAt } from "../../../core/time-span"

export function scheduleActions(
  d: Pick<CharacterDefinition, "controls" | "capabilities" | "chains" | "visemes">,
  instance: Pick<InstanceData, "id">,
  s: Schedule,
) {
  const motions = new Map(d.capabilities.map((m) => [m.id, m]))
  const channels = new Map(d.visemes.map((v) => [v.id, v.controlId]))
  const dialogue = createDialogueTrack(s.cues)
  const used = new Set<string>()
  const occupied = new Map<string, number>()
  function reserve(channel: string, start: number, end: number) {
    if ((occupied.get(channel) ?? 0) > start) throw Error("CHANNEL_CONFLICT " + channel + " @" + start)
    occupied.set(channel, end)
  }
  for (const event of [...s.actions, ...s.layers, ...s.changes, ...s.contacts, ...s.cues]) {
    const id = "cueId" in event ? event.cueId : event.id
    if (used.has(id) || event.startTicks + event.durationTicks > s.durationTicks)
      throw Error("INVALID_EVENT " + id)
    used.add(id)
  }
  for (const cue of s.cues) {
    if (cue.characterId !== instance.id) throw Error("CUE_INSTANCE " + cue.cueId)
    for (const v of cue.visemes) if (!channels.has(v.shape)) throw Error("UNKNOWN_VISEME " + v.shape)
  }
  for (const c of [...s.contacts].sort((a, b) => a.startTicks - b.startTicks)) {
    const chain = d.chains.find((k) => k.id === c.chainId)
    if (!chain) throw Error("UNKNOWN_CHAIN " + c.chainId)
    if (!("lower" in chain) && c.bend !== undefined) throw Error("AIM_HAS_NO_BEND " + c.id)
    for (const bone of "lower" in chain ? [chain.upper, chain.lower] : [chain.upper])
      reserve("contact." + bone, c.startTicks, c.startTicks + c.durationTicks)
  }
  const actions = [...s.actions]
    .sort((a, b) => a.startTicks - b.startTicks)
    .map((action) => {
      const motion = motions.get(action.capabilityId)
      if (!motion) throw Error("UNSUPPORTED_CAPABILITY " + action.capabilityId + " " + action.id)
      const target = motion.binding ? instance.id + "." + motion.binding.partId : undefined
      if (action.objectId !== target)
        throw Error("ACTION_TARGET_MISMATCH " + action.id + " " + action.objectId)
      for (const track of motion.tracks) {
        if (action.blend === "replace")
          reserve(
            action.priority + "." + track.controlId,
            action.startTicks,
            action.startTicks + action.durationTicks,
          )
        if (
          [...channels.values()].includes(track.controlId) &&
          s.cues.some(
            (c) =>
              c.startTicks < action.startTicks + action.durationTicks &&
              action.startTicks < c.startTicks + c.durationTicks,
          )
        )
          throw Error("CUE_CONFLICT " + action.id)
      }
      return { action, motion }
    })
    .sort(
      (a, b) =>
        a.action.priority - b.action.priority ||
        Number(a.action.blend === "add") - Number(b.action.blend === "add"),
    )
  const defaults = new Map(d.controls.map((c) => [c.id, c.defaultValue]))
  return (tick: number) => {
    const values = new Map(defaults),
      writers = new Map<string, string[]>()
    function write(id: string, value: number, source: string, replace: boolean) {
      values.set(id, value)
      writers.set(id, [...(replace ? [] : (writers.get(id) ?? [])), source])
    }
    for (const { action, motion } of actions) {
      if (!isActiveAt(action, tick)) continue
      const local =
        ((((tick - action.startTicks) * action.repeat) % action.durationTicks) / action.durationTicks) *
        motion.durationTicks
      for (const track of motion.tracks) {
        const id = track.controlId,
          prior = values.get(id)!,
          target = sampleTrack(track, local)
        const base = action.blend === "add" ? defaults.get(id)! : prior
        write(
          id,
          prior + action.weight * (target - base),
          action.id,
          action.blend === "replace" && action.weight === 1,
        )
      }
    }
    const cue = dialogue(instance.id, tick)
    if (cue && cue.weight > 0) write(channels.get(cue.shape)!, cue.weight, cue.cueId, true)
    return { values, writers }
  }
}
