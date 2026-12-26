import { bindWardrobe } from "../binding/wardrobe-binding"
import type { CharacterDefinition } from "../character-schema"
import type { Garment } from "./skin/clothing/wardrobe"
import type { SkinInput } from "./appearance-schema"
import type { CharacterRig } from "../character-rig"

export interface Appearance<Morphology> {
  morphology: Morphology
  skin: CharacterSkin
  anchors?: readonly CharacterDefinition["anchors"][number][]
  wardrobe?: readonly Garment[]
}

export interface CharacterSkin {
  base: SkinInput
  library?: readonly SkinInput[]
  skins?: SkinInput[]
  patches?: SkinInput[]
  groups?: Readonly<Record<string, readonly string[]>>
}

// Groups describe artwork keys. A single asset may dress multiple joints.
export function bindAppearance<Morphology>(
  createRig: (morphology: Morphology) => CharacterRig,
  appearance: Appearance<Morphology>,
) {
  const rig = createRig(appearance.morphology)
  const { base, skins = [], patches = [], groups } = appearance.skin
  const required = new Set(rig.requiredAssets)
  const shared = (appearance.skin.library ?? []).filter(item =>
    item.id !== base.id && required.size === Object.keys(item.assets).length &&
    Object.keys(item.assets).every(key => required.has(key)))
  const model = rig.bindSkins(base, [...skins, ...shared], patches)
  const slots = new Map<string, string[]>()
  if (groups === undefined) {
    for (const part of rig.descendants()) {
      if (!part.asset) continue
      const members = slots.get(part.asset) ?? []
      members.push(part.id)
      slots.set(part.asset, members)
    }
  } else {
    const assets = new Set(rig.requiredAssets)
    for (const [name, keys] of Object.entries(groups)) {
      if (!name.trim() || !keys.length) throw Error("EMPTY_APPEARANCE_GROUP " + name)
      for (const key of keys) {
        if (!assets.delete(key)) throw Error("UNKNOWN_OR_DUPLICATE_ARTWORK " + key)
      }
      const parts = Array.from(rig.descendants()).filter((part) => part.asset && keys.includes(part.asset))
      slots.set(
        name,
        parts.map((part) => part.id),
      )
    }
    if (assets.size) throw Error("UNGROUPED_ARTWORK " + [...assets].join(", "))
  }
  const wardrobe = bindWardrobe(model, appearance.wardrobe ?? [], appearance.anchors ?? [])
  return {
    ...model,
    ...wardrobe.character,
    equipment: wardrobe.equipment,
    catalog() {
      return {
        groups: Object.fromEntries(Array.from(slots, ([group, ids]) => [group, [...ids]])),
        skins: model.listSkins(),
        equipment: wardrobe.list(),
        anchors: wardrobe.character.definition.anchors.map((anchor) => anchor.id),
      }
    },
    groupSlots(name: string) {
      const ids = slots.get(name)
      if (!ids) throw Error("UNKNOWN_APPEARANCE_GROUP " + name)
      return [...ids]
    },
  }
}
