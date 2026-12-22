import { skinSchema } from "../appearance-schema"
import type { SkinInput } from "../appearance-schema"
import { applySkinMaterials } from "./materials"
import type { SkinMaterials } from "./materials"

interface SkinExtension extends Pick<SkinInput, "id" | "name" | "revision"> {
  replace?: SkinInput["assets"]
  add?: SkinInput["assets"]
  remove?: readonly string[]
  inheritVariants?: boolean
  materials?: SkinMaterials
}

// Compose a concrete skin at authoring time. The result has no reference to its parent.
export function extendSkin(parent: SkinInput, extension: SkinExtension): SkinInput {
  const skin = skinSchema.parse(parent)
  const { id, name, revision, replace = {}, add = {}, remove = [], inheritVariants = true, materials } = extension
  if (id === skin.id && revision <= skin.revision) throw Error("STALE_SKIN_REVISION " + id)
  const touched = new Set<string>()
  function claim(key: string, existing: boolean) {
    if (touched.has(key)) throw Error("DUPLICATE_SKIN_EDIT " + key)
    if (Object.hasOwn(skin.assets, key) !== existing)
      throw Error((existing ? "UNKNOWN_ARTWORK " : "EXISTING_ARTWORK ") + key)
    touched.add(key)
  }
  for (const key of remove) {
    claim(key, true)
    delete skin.assets[key]
  }
  for (const [key, art] of Object.entries(replace)) {
    claim(key, true)
    skin.assets[key] = art
  }
  for (const [key, art] of Object.entries(add)) {
    claim(key, false)
    skin.assets[key] = art
  }
  const result = skinSchema.parse({
    ...skin,
    id,
    name,
    revision,
    alternatives: inheritVariants ? skin.alternatives : {},
  })
  return materials ? applySkinMaterials(result, materials) : result
}
