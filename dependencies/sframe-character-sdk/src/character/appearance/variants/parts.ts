import { compileCharacter } from "../../character-definition"
import type { CharacterDefinition } from "../../character-schema"
import { getVariantKey } from "../skin/slot"

type Variant = CharacterDefinition["variants"][number]
type PartKit = {
  characterId: string
  revision: number
  partId: string
  slotId: string
  source: Pick<Variant, "id" | "revision">
  options: readonly {
    id: string
    revision: number
    requiredAnchors: string[]
    nodes: Variant["shapes"][number]["node"][]
  }[]
}
// Move the selected geometry into an independent slot. Bone and part IDs stay stable.
export function installPartKit(d: CharacterDefinition, kit: PartKit) {
  const { characterId, revision, partId, source, slotId, options } = kit
  if (characterId !== d.id || revision !== d.revision) throw Error("STALE_PART_KIT " + partId)
  const original = d.variants.find((v) => getVariantKey(v) === getVariantKey(source))
  if (
    !original ||
    d.variants.filter((v) => v.slotId === original.slotId).length !== 1 ||
    d.slots.some((s) => s.id === slotId) ||
    !options.length
  )
    throw Error("INVALID_PART_SOURCE " + partId)
  const shapes = original.shapes.filter((s) => s.partId === partId)
  if (!shapes.length) throw Error("MISSING_PART_GEOMETRY " + partId)
  const sockets = new Set(shapes.map((s) => s.node.parentId))
  const initial = { id: slotId + "_base", revision: 1 }
  const anchors = new Set(d.anchors.map((a) => a.id))
  const additions = options.map(({ id, revision, nodes, requiredAnchors }) => {
    if (
      !nodes.length ||
      nodes.some((n) => !sockets.has(n.parentId)) ||
      requiredAnchors.some((a) => !anchors.has(a))
    )
      throw Error("INVALID_PART_BINDING " + id)
    return { id, revision, slotId, requiredAnchors, shapes: nodes.map((node) => ({ partId, node })) }
  })
  return compileCharacter({
    ...d,
    slots: [...d.slots, { id: slotId, initial }],
    variants: [
      ...d.variants.map((v) =>
        v === original ? { ...v, shapes: v.shapes.filter((s) => s.partId !== partId) } : v,
      ),
      { ...initial, slotId, shapes, requiredAnchors: original.requiredAnchors },
      ...additions,
    ],
  })
}
