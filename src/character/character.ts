import { createCharacterBuilder } from "./binding/character-builder"
import type { ScheduleInput } from "./behavior/behavior-schema"
import { bindAppearance } from "./appearance/appearance"
import type { Appearance } from "./appearance/appearance"
import { compileBehavior } from "./behavior/behavior"
import type { Behavior, CharacterClock } from "./behavior/behavior"
import type { CharacterInstance } from "./character-instance"
import type { CharacterSpawn } from "./character-model"
import type { CharacterRig } from "./character-rig"

type Model = ReturnType<typeof bindAppearance>
export interface CharacterLayers<Morphology> {
  rig(morphology: Morphology): CharacterRig
  appearance: Appearance<Morphology>
  behavior(actor: CharacterInstance, clock: CharacterClock, model: Model): Behavior
}

export function createCharacter<Morphology>({ rig, appearance, behavior }: CharacterLayers<Morphology>) {
  const model = bindAppearance(rig, appearance)
  function compile(spawn: CharacterSpawn, clock: CharacterClock, actions: ScheduleInput["actions"]) {
    const actor = model.instantiate(spawn)
    try {
      const plan = behavior(actor, clock, model)
      return compileBehavior(actor, clock, { ...plan, actions: [...(plan.actions ?? []), ...actions] })
    } catch (error) {
      actor.dispose()
      throw error
    }
  }
  return {
    model,
    spawn(initial: CharacterSpawn) {
      return createCharacterBuilder(model, initial, compile)
    },
    perform(spawn: CharacterSpawn, clock: CharacterClock) {
      return compile(spawn, clock, [])
    },
  }
}
