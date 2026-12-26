import { CharacterRig } from "../../character-rig"
import type { PartPrefab } from "../../rig/part-prefab"
import type { PrefabPartInput } from "../../character-schema"

export type CustomPart = PrefabPartInput & { children?: readonly CustomPart[] }

export class CustomRig extends CharacterRig {
  constructor(parts: readonly CustomPart[], options: ConstructorParameters<typeof CharacterRig>[0] = {}) {
    super(options)
    if (!parts.length) throw Error("EMPTY_CUSTOM_RIG")
    function attach(parent: CharacterRig | PartPrefab, nodes: readonly CustomPart[]) {
      for (const { children, ...part } of nodes) {
        const child = parent.addPart(part)
        if (children) attach(child, children)
      }
    }
    attach(this, parts)
  }
}
