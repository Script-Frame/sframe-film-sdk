import { freeze } from "sframe-character-sdk/immutable"
import { componentSchema, entitySchema } from "./schema"
import type { Entity, Component } from "./schema"

function unique(e: Entity) {
  const seen = new Set<string>()
  for (const c of e.components) {
    if (seen.has(c.kind)) throw Error("DUPLICATE_COMPONENT " + e.id + " " + c.kind)
    seen.add(c.kind)
  }
  return e
}
export function createPrefab(input: unknown) {
  const template = freeze(unique(entitySchema.parse(input)))
  return (
    id: string,
    overrides: { label?: string; parentId?: string; transform?: Partial<Entity["transform"]> } = {},
  ) => {
    const entity = entitySchema.parse({
      ...template,
      label: overrides.label ?? template.label,
      parentId: overrides.parentId ?? template.parentId,
      id,
      transform: { ...template.transform, ...overrides.transform },
    })
    return freeze(unique(entity))
  }
}
export function addComponent(entity: Entity, input: unknown) {
  const component = componentSchema.parse(input)
  return freeze(unique({ ...entity, components: [...entity.components, component] }))
}
export function removeComponent(entity: Entity, kind: Component["kind"]) {
  const components = entity.components.filter((c) => c.kind !== kind)
  if (components.length === entity.components.length)
    throw Error("MISSING_COMPONENT " + entity.id + " " + kind)
  return freeze({ ...entity, components })
}
