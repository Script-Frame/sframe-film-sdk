import type { InstanceData } from "../../character-schema"

type Slot = { slot: string; value: InstanceData["slots"][string] }
type Choice = { id: string; name: string; slots: Slot[] }

// Build only from registered artwork. Parents apply first, then more specific selections.
export function createSkinControls(actorId: string, parents: Map<string, string | undefined>, choices: Choice[]) {
  const catalog: Record<string, Record<string, string>> = Object.create(null)
  const groups = new Map<string, Map<string, Slot[]>>()
  for (const { id, name, slots } of choices) {
    for (const slot of slots) {
      let part: string | undefined = slot.slot
      while (true) {
        const objectId = part ? actorId + "." + part : actorId
        let options = groups.get(objectId)
        if (!options) {
          options = new Map()
          groups.set(objectId, options)
          catalog[objectId] = Object.create(null)
        }
        catalog[objectId][id] = name
        const pieces = options.get(id) ?? []
        pieces.push(slot)
        options.set(id, pieces)
        if (!part) break
        part = parents.get(part)
      }
    }
  }
  // Assembly emits parents before children. The order of JSON keys must not affect a pose.
  const order = [actorId, ...Array.from(parents.keys(), id => actorId + "." + id)]
  return {
    catalog,
    resolve(input: unknown): InstanceData["slots"] {
      const result: InstanceData["slots"] = Object.create(null)
      if (input === undefined) return result
      if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("INVALID_FILM_SKINS")
      for (const id of Object.keys(input))
        if (id.startsWith(actorId + ".") && !groups.has(id)) throw Error("UNKNOWN_SKIN_OBJECT " + id)
      for (const id of order) {
        if (!Object.hasOwn(input, id)) continue
        const key = (input as Record<string, unknown>)[id]
        const slots = typeof key === "string" && groups.get(id)?.get(key)
        if (!slots) throw Error("UNKNOWN_SKIN " + id + " " + String(key))
        for (const { slot, value } of slots) result[slot] = { ...value }
      }
      return result
    },
  }
}
