import { bindCharacterDefinition } from "../character-model"
import type { BoundCharacter } from "../character-model"
import { dressCharacter } from "../appearance/skin/clothing/wardrobe"
import type { Garment } from "../appearance/skin/clothing/wardrobe"
import type { CharacterDefinition } from "../character-schema"
import { definitionSchema } from "../character-schema"

export function bindWardrobe(
  model: BoundCharacter,
  wardrobe: readonly Garment[],
  anchors: readonly CharacterDefinition["anchors"][number][],
) {
  const items = new Map<string, Map<string, number>>()
  for (const item of wardrobe) {
    if (model.definition.slots.some((slot) => slot.id === item.slotId)) throw Error("OCCUPIED_SKIN_SLOT " + item.slotId)
    const options = items.get(item.slotId) ?? new Map<string, number>()
    if (options.has(item.id)) throw Error("DUPLICATE_EQUIPMENT " + item.id)
    options.set(item.id, item.revision)
    items.set(item.slotId, options)
  }
  const definition =
    wardrobe.length || anchors.length
      ? dressCharacter(
          {
            ...model.definition,
            anchors: [...model.definition.anchors, ...definitionSchema.shape.anchors.parse(anchors)],
          },
          wardrobe,
        )
      : model.definition
  return {
    character: bindCharacterDefinition(definition, model.assets),
    list() {
      return Object.fromEntries(Array.from(items, ([slot, options]) => [slot, [...options.keys()]]))
    },
    equipment(slot: string, item: string | null) {
      const options = items.get(slot)
      if (!options) throw Error("UNKNOWN_EQUIPMENT_SLOT " + slot)
      if (item === null) return { ...definition.slots.find((s) => s.id === slot)!.initial }
      const revision = options.get(item)
      if (revision === undefined) throw Error("UNKNOWN_EQUIPMENT " + slot + " " + item)
      return { id: item, revision }
    },
  }
}
