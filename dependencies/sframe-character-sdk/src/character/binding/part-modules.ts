import type { CharacterLayers } from "../character"
import type { PrefabPartInput, PartControlInput, PartMotion } from "../character-schema"
import type { Artwork } from "../appearance/skin/assets"
import type { SkinInput } from "../appearance/appearance-schema"
import { skinSchema } from "../appearance/appearance-schema"

export interface PartModule {
  parent: string
  part: Omit<PrefabPartInput, "asset">
  artwork?: Artwork
  controls?: readonly PartControlInput[]
  actions?: readonly { name: string; motion: PartMotion }[]
}

function partIndex(modules: readonly PartModule[]) {
  const parts = new Map<string, PartModule>()
  for (const item of modules) {
    if (parts.has(item.part.id)) throw Error("DUPLICATE_PART " + item.part.id)
    parts.set(item.part.id, item)
  }
  return parts
}

type Edit = { type: "add" | "replace"; module: PartModule } | { type: "remove"; id: string }

// Replacing keeps child links by ID. Removing drops the complete branch.
export function editParts(modules: readonly PartModule[], edits: readonly Edit[]) {
  const parts = partIndex(modules)
  for (const edit of edits) {
    const id = edit.type === "remove" ? edit.id : edit.module.part.id
    if (edit.type === "add" && parts.has(id)) throw Error("DUPLICATE_PART " + id)
    if (edit.type !== "add" && !parts.has(id)) throw Error("UNKNOWN_PART " + id)
    if (edit.type === "remove") {
      const branch = new Set([id])
      for (const parent of branch) {
        for (const [child, item] of parts) if (item.parent === parent) branch.add(child)
        parts.delete(parent)
      }
    } else parts.set(id, edit.module)
  }
  for (const key of parts.keys()) {
    const seen = new Set<string>()
    let current = key
    while (parts.has(current)) {
      if (seen.has(current)) throw Error("PART_CYCLE " + current)
      seen.add(current)
      current = parts.get(current)!.parent
    }
  }
  return [...parts.values()]
}

// Assemble by dependency, independent of input ordering. The original prefab remains reusable.
export function withParts<M>(layers: CharacterLayers<M>, modules: readonly PartModule[]): CharacterLayers<M> {
  const { appearance } = layers
  const additions = partIndex(modules)
  const groups = appearance.skin.groups && { ...appearance.skin.groups }
  for (const item of modules) {
    const id = item.part.id
    if (item.artwork && groups) {
      if (Object.hasOwn(groups, id)) throw Error("OCCUPIED_GROUP " + id)
      groups[id] = [id]
    }
  }
  function dress(input: SkinInput) {
    const skin = skinSchema.parse(input)
    for (const [id, item] of additions) {
      if (!item.artwork) continue
      if (Object.hasOwn(skin.assets, id)) throw Error("OCCUPIED_ARTWORK " + id)
      skin.assets[id] = item.artwork
    }
    return skinSchema.parse(skin)
  }
  return {
    ...layers,
    appearance: {
      ...appearance,
      skin: { ...appearance.skin, groups, base: dress(appearance.skin.base), skins: appearance.skin.skins?.map(dress) },
    },
    rig(shape) {
      const rig = layers.rig(shape).fork()
      const ready = new Map(Array.from(rig.descendants(), (p) => [p.id, p]))
      const pending = new Map(additions)
      while (pending.size) {
        const count = pending.size
        for (const [id, item] of pending) {
          if (ready.has(id)) throw Error("OCCUPIED_PART " + id)
          const parent = ready.get(item.parent)
          if (!parent) continue
          const child = parent.addPart({ ...item.part, asset: item.artwork ? id : undefined })
          for (const control of item.controls ?? []) child.defineControl(control)
          for (const action of item.actions ?? []) child.defineAction(action.name, action.motion)
          ready.set(id, child)
          pending.delete(id)
        }
        if (pending.size === count)
          throw Error("UNRESOLVED_PART_LINKS " + [...pending].map(([id, m]) => id + "->" + m.parent).join(","))
      }
      return rig
    },
  }
}
