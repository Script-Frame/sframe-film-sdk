import type { CharacterDefinition } from "sframe-character-sdk/character-schema"
import type { Template } from "./template-parser"
type TemplateBindings = Pick<CharacterDefinition, "controls" | "capabilities" | "visemes"> & {
  variants: Omit<CharacterDefinition["variants"][number], "shapes" | "excludes">[]
}

export function characterFromTemplate(template: Template, bindings: TemplateBindings) {
  const { id, label, bones, parts, anchors, shapes } = template
  const roots = bones.filter((bone) => !bone.parentId)
  if (template.kind !== "character" || roots.length !== 1) throw Error("Expected one root bone in " + id)
  const slots = new Map<string, CharacterDefinition["slots"][number]>()
  const variants: CharacterDefinition["variants"] = bindings.variants.map((variant) => {
    const { slotId, id, revision } = variant
    if (!slots.has(slotId)) slots.set(slotId, { id: slotId, initial: { id, revision } })
    return { ...variant, excludes: [], shapes: [] }
  })
  const byId = new Map(variants.map((variant) => [variant.id, variant]))
  if (byId.size !== variants.length) throw Error("Duplicate variant in " + id)
  for (const { node, variant } of shapes) {
    const target = variant && byId.get(variant)
    if (!target || !node.parentId) throw Error("Invalid attachment " + id + "." + node.id)
    target.shapes.push({ partId: node.parentId, node })
  }
  const { controls, capabilities, visemes } = bindings
  return {
    schemaVersion: 1,
    space: "2d",
    revision: 1,
    id,
    name: label,
    rootId: roots[0].id,
    bones,
    parts,
    anchors,
    controls,
    capabilities,
    visemes,
    slots: [...slots.values()],
    variants,
  }
}
