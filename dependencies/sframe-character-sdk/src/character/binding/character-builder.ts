import type { bindAppearance } from "../appearance/appearance"
import type { CharacterSpawn } from "../character-model"
import type { CharacterClock } from "../behavior/behavior"
import type { CharacterPerformance } from "../behavior/animation/performance"
import type { PlayOptions, ScheduleInput } from "../behavior/behavior-schema"
import { playOptionsSchema } from "../behavior/behavior-schema"

type Model = ReturnType<typeof bindAppearance>
type Compile = (spawn: CharacterSpawn, clock: CharacterClock, actions: ScheduleInput["actions"]) => CharacterPerformance

// Edits affect the next compilation. Previously compiled performances remain immutable.
export function createCharacterBuilder(model: Model, initial: CharacterSpawn, compile: Compile) {
  let spawn = { ...initial, slots: { ...initial.slots } }
  const actions: ScheduleInput["actions"] = []
  function equip(slot: string, item: string | null) {
    const value = model.equipment(slot, item)
    spawn = { ...spawn, slots: { ...spawn.slots, [slot]: value } }
  }
  return {
    appearance: {
      setSkin(id: string) {
        spawn = model.replaceSkin(spawn, id, { include: model.artworkSlots() })
      },
      replace(group: string, id: string) {
        const groupSlots = model.groupSlots(group)
        const available = new Set(model.skinSlots(id))
        const include = groupSlots.filter((slot) => available.has(slot))
        if (!include.length) throw Error("INCOMPATIBLE_SKIN_GROUP " + group + " " + id)
        spawn = model.replaceSkin(spawn, id, { include })
      },
      attach(slot: string, item: string) {
        equip(slot, item)
      },
      detach(slot: string) {
        equip(slot, null)
      },
    },
    behavior: {
      play(capabilityId: string, options: PlayOptions) {
        const capability = model.definition.capabilities.find((c) => c.id === capabilityId)
        if (!capability) throw Error("UNSUPPORTED_CAPABILITY " + capabilityId)
        const event = playOptionsSchema.parse(options)
        actions.push({
          ...event,
          capabilityId,
          objectId: capability.binding ? spawn.id + "." + capability.binding.partId : undefined,
        })
      },
    },
    perform(clock: CharacterClock) {
      return compile(spawn, clock, actions)
    },
  }
}
