import { createCharacter } from "../../character"
import { withParts } from "../../binding/part-modules"
import type { PartModule } from "../../binding/part-modules"
import { createHumanTemplate } from "./human-template"
import type { HumanTemplate } from "./human-template"

interface HumanOptions extends Omit<HumanTemplate, "appearance" | "behavior"> {
  appearance: Omit<HumanTemplate["appearance"], "morphology"> & Partial<Pick<HumanTemplate["appearance"], "morphology">>
  parts?: readonly PartModule[]
  behavior?: HumanTemplate["behavior"]
}

export function createHuman({ appearance, parts = [], behavior = () => ({}), ...options }: HumanOptions) {
  const layers = createHumanTemplate({ ...options, appearance: { morphology: {}, ...appearance }, behavior })
  return createCharacter(parts.length ? withParts(layers, parts) : layers)
}
