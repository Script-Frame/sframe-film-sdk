import { readCharacterPack } from "./character-pack"
import type { CharacterRig } from "../character-rig"
import type { SkinInput } from "../appearance/appearance-schema"
import { skinSchema } from "../appearance/appearance-schema"

type Pack = ReturnType<typeof readCharacterPack>

// A library can be shared by multiple Comps without sharing actor instances.
export function createPartLibrary() {
  const packs = new Map<string, Pack>()
  function get(key: string) {
    const pack = packs.get(key)
    if (!pack) throw Error("UNKNOWN_CHARACTER_PACK " + key)
    return pack
  }
  return {
    register(json: string) {
      const pack = readCharacterPack(json)
      const { id, revision } = pack.model.definition
      const key = id + "@" + revision
      if (packs.has(key)) throw Error("DUPLICATE_CHARACTER_PACK " + key)
      packs.set(key, pack)
      return key
    },
    get,
    part(key: string, id: string): SkinInput {
      const part = get(key).parts.find((p) => p.id === id)
      if (!part) throw Error("UNKNOWN_PACK_PART " + id)
      return skinSchema.parse(part)
    },
    list(rig: CharacterRig, base: SkinInput) {
      rig.bindSkin(base)
      return Array.from(packs, ([key, pack]) =>
        pack.parts.map((part) => {
          const info = { key, id: part.id, name: part.name, revision: part.revision }
          try {
            rig.bindSkins(base, [], [part])
            return { ...info, compatible: true as const }
          } catch (error) {
            return { ...info, compatible: false as const, reason: String(error) }
          }
        }),
      ).flat()
    },
  }
}
