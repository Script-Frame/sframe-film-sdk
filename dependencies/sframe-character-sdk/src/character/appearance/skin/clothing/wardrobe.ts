import { anchorTransform } from "../../../rig/skeleton/armature"
import { project } from "../../../../core/math/math"
import { compileCharacter } from "../../../character-definition"
import type { CharacterDefinition } from "../../../character-schema"
import { node } from "../../../../core/drawing/drawing-schema"

export type Garment = {
  id: string
  revision: number
  slotId: string
  label: string
  excludes?: string[]
  pieces: readonly { anchorId: string; node: unknown }[]
}

// Bind portable garment pieces by semantic anchor, without assuming a particular skeleton.
export function dressCharacter(definition: CharacterDefinition, items: readonly Garment[]) {
  const d = {
    ...definition,
    slots: [...definition.slots],
    parts: [...definition.parts],
    variants: [...definition.variants],
  }
  const anchors = new Map(d.anchors.map((a) => [a.id, a]))
  for (const item of items) {
    if (!item.pieces.length) throw Error("EMPTY_GARMENT " + item.id)
    const slotId = item.slotId
    const partId = "wear_" + slotId
    if (!d.slots.some((s) => s.id === slotId)) {
      const initial = { id: "bare_" + slotId, revision: 1 }
      d.slots.push({ id: slotId, initial })
      d.variants.push({ ...initial, slotId, requiredAnchors: [], shapes: [], excludes: [] })
    }
    if (!d.parts.some((p) => p.id === partId))
      d.parts.push({ id: partId, name: slotId, roles: ["equipment"], selectable: true })
    const itemPart = "item_" + item.id + "_" + item.revision
    d.parts.push({ id: itemPart, name: item.label, parentId: partId, roles: ["garment"], selectable: true })
    const shapes = item.pieces.map(({ anchorId, node: input }) => {
      const shape = node.parse(input)
      const a = anchors.get(anchorId)
      if (!a) throw Error("MISSING_ANCHOR " + item.id + " " + anchorId)
      if (shape.parentId !== undefined || shape.objectId !== undefined)
        throw Error("Garment node must be local: " + item.id)
      const [x, y] = project(anchorTransform(a), [shape.x ?? 0, shape.y ?? 0])
      return {
        partId: itemPart,
        node: {
          ...shape,
          id: itemPart + "_" + shape.id,
          parentId: a.boneId,
          x,
          y,
          rotation: (shape.rotation ?? 0) + (a.rotation ?? 0),
        },
      }
    })
    d.variants.push({
      id: item.id,
      revision: item.revision,
      slotId,
      shapes,
      requiredAnchors: [...new Set(item.pieces.map((p) => p.anchorId))],
      excludes: item.excludes ?? [],
    })
  }
  return compileCharacter(d)
}
