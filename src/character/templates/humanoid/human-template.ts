import { HumanRig } from "./human-rig"
import type { HumanModules } from "./human-rig"
import { resolveHumanParameters } from "../../appearance/morphology/parameters"
import type { HumanMorphology } from "../../appearance/morphology/parameters"
import { humanAppearanceGroups } from "./human-appearance"
import type { CharacterLayers } from "../../character"

export interface HumanTemplate extends Omit<CharacterLayers<HumanMorphology>, "rig"> {
  modules?: HumanModules
  rigClass?: typeof HumanRig
}

export function createHumanTemplate({
  modules,
  appearance,
  behavior,
  rigClass = HumanRig,
}: HumanTemplate): CharacterLayers<HumanMorphology> {
  const { skin } = appearance
  const held = modules?.equipment?.held
  const groups = skin.groups ?? humanAppearanceGroups(skin, held?.asset)
  return {
    appearance: { ...appearance, skin: { ...skin, groups } },
    rig: (shape) => new rigClass(resolveHumanParameters(shape), modules),
    behavior(actor, clock, model) {
      const plan = behavior(actor, clock, model)
      if (modules?.profileTurn && !plan.animations) throw Error("TURN_REQUIRES_PROFILE_MOTION")
      return plan
    },
  }
}
