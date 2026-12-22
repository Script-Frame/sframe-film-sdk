import { artworkId } from "../character/appearance/skin/artwork-binding"
import type { CharacterInstance } from "../character/character-instance"
import type { SkinInput } from "../character/appearance/appearance-schema"
import type { Template } from "./template-parser"
import type { Shape } from "./vector-art"
// A skin library describes artwork only. The prefab owns all attachment transforms.
export function skinFromTemplate(template: Template, revision = 1): SkinInput {
  if (template.kind !== "group" || template.anchors.length)
    throw Error("Expected a skin group " + template.id)
  type VectorArt = Shape["node"][]
  const assets: Record<string, VectorArt> = Object.create(null)
  const alternatives: Record<string, Record<string, VectorArt>> = Object.create(null)
  for (const bone of template.bones) {
    if (bone.parentId || bone.x || bone.y || bone.rotation || bone.zIndex)
      throw Error("Skin slots must be flat and untransformed: " + bone.id)
    assets[bone.id] = []
  }
  for (const { node, variant } of template.shapes) {
    const { parentId, ...shape } = node
    if (!parentId || !Object.hasOwn(assets, parentId)) throw Error("Missing skin slot for " + node.id)
    if (variant !== null) {
      if (!variant) throw Error("Empty skin variant on " + node.id)
      const options = alternatives[parentId] ??= Object.create(null)
      const art = options[variant] ??= []
      art.push(shape)
    } else {
      assets[parentId].push(shape)
    }
  }
  // A slot may supply only an alternative for one side of a shared asset.
  for (const [slot, art] of Object.entries(assets)) {
    if (!art.length) {
      if (!Object.hasOwn(alternatives, slot)) throw Error("Empty skin slot " + slot)
      delete assets[slot]
    }
  }
  return { schemaVersion: 1, id: template.id, name: template.label, revision, assets, alternatives }
}


// Map authored SVG elements to the qualified nodes actually drawn by this actor.
export function skinSources(actor: CharacterInstance, base: Template, patches: readonly Template[]) {
  const result: Record<string, { file: string; key: string }> = Object.create(null)
  const sources = new Map(patches.map(template => [template.id, template]))
  for (const variant of actor.definition.variants) {
    const prefix = variant.slotId + "_"
    const patch = variant.id.startsWith(prefix) ? sources.get(variant.id.slice(prefix.length)) : undefined
    const template = patch ?? base
    const ids = new Set(variant.shapes.map(shape => shape.node.id))
    for (const shape of template.shapes) {
      const id = artworkId(variant.id, shape.node.id)
      if (ids.has(id)) result[actor.qualify(id)] = shape.source
    }
  }
  return result
}
