import { createSkinControls } from "./skin-controls"
import { z } from "zod"
import type { CharacterSpawn } from "../../character-model"
import type { CharacterRig } from "../../character-rig"
import { skinSchema } from "../appearance-schema"
import type { Schedule } from "../../behavior/behavior-schema"
import type { SkinInput } from "../appearance-schema"

type SkinSlot = Pick<Schedule["changes"][number], "slot" | "value">
type SkinSpan = Pick<Schedule["changes"][number], "id" | "startTicks" | "durationTicks">
const selectionSchema = z.strictObject({
  include: z.array(z.string()).optional(),
  exclude: z.array(z.string()).default([]),
  subtree: z.string().optional(),
})
type SkinSelection = {
  include?: string[]
  exclude?: string[]
  subtree?: string
}

export function compileSkins(rig: CharacterRig, base: SkinInput, skins: SkinInput[], patches: SkinInput[]) {
  const input = skinSchema.parse(base)
  const parts = [...rig.descendants()]
  const required = new Set(rig.requiredAssets)
  const labels = new Map([[input.id, input.name]])
  const choices = new Map<string, SkinSlot[]>()
  choices.set(input.id, parts.filter(part => part.asset).map(({ id }) => ({ slot: id, value: { id, revision: input.revision } })))

  // Group authored data-variant artwork by name, retaining its exact slot coverage.
  for (const [slot, variants] of Object.entries(input.alternatives)) {
    for (const id of Object.keys(variants)) {
      if (id === input.id) throw Error("DUPLICATE_SKIN " + id)
      const slots = choices.get(id) ?? []
      slots.push({ slot, value: { id: slot + "_" + id, revision: input.revision } })
      choices.set(id, slots)
      labels.set(id, id)
    }
  }

  function register(entry: SkinInput, partial: boolean) {
    const skin = skinSchema.parse(entry)
    if (choices.has(skin.id)) throw Error("DUPLICATE_SKIN " + skin.id)
    if (Object.keys(skin.alternatives).length) throw Error("NESTED_SKIN_VARIANTS " + skin.id)
    for (const key of Object.keys(skin.assets))
      if (!required.has(key)) throw Error("UNUSED_ARTWORK " + key)
    const slots: SkinSlot[] = []
    for (const { id, asset } of parts) {
      if (!asset) continue
      if (!Object.hasOwn(skin.assets, asset)) {
        if (partial) continue
        throw Error("MISSING_ARTWORK " + id + " " + asset)
      }
      if (!Object.hasOwn(input.alternatives, id)) input.alternatives[id] = {}
      const variants = input.alternatives[id]
      if (Object.hasOwn(variants, skin.id)) throw Error("DUPLICATE_SKIN_VARIANT " + id)
      variants[skin.id] = skin.assets[asset]
      slots.push({ slot: id, value: { id: id + "_" + skin.id, revision: input.revision } })
    }
    if (!slots.length) throw Error("EMPTY_SKIN " + skin.id)
    labels.set(skin.id, skin.name)
    choices.set(skin.id, slots)
  }
  for (const skin of skins) register(skin, false)
  for (const patch of patches) register(patch, true)
  const model = rig.bindSkin(input)
  const parents = new Map(model.definition.parts.map(part => [part.id, part.parentId]))

  function select(skinId: string, selection: SkinSelection) {
    const slots = choices.get(skinId)
    if (!slots) throw Error("UNKNOWN_SKIN " + skinId)
    const { include, exclude, subtree } = selectionSchema.parse(selection)
    if (subtree !== undefined && !parents.has(subtree)) throw Error("UNKNOWN_PART " + subtree)
    function inGroup(id: string) {
      if (subtree === undefined) return true
      for (let part: string | undefined = id; part; part = parents.get(part))
        if (part === subtree) return true
      return false
    }
    const group = slots.filter(item => inGroup(item.slot))
    const available = new Set(group.map(item => item.slot))
    for (const id of [...(include ?? []), ...exclude])
      if (!available.has(id)) throw Error("UNKNOWN_SKIN_SLOT " + id)
    const selected = group.filter(({ slot }) => (!include || include.includes(slot)) && !exclude.includes(slot))
    if (!selected.length) throw Error("EMPTY_SKIN_SELECTION")
    return selected
  }

  return {
    ...model,
    artworkSlots() { return model.definition.slots.map(slot=>slot.id) },
    skinSlots(skinId:string) {
      return select(skinId,{}).map(item=>item.slot)
    },
    createSkinControls(actorId: string) {
      return createSkinControls(actorId, parents, Array.from(choices, ([id, slots]) => ({
        id, name: labels.get(id)!, slots,
      })))
    },
    listSkins() {
      return Array.from(choices, ([id, slots]) => ({ id, slots: slots.map(item => item.slot) }))
    },
    replaceSkin(spawn: CharacterSpawn, skinId: string, selection: SkinSelection = {}) {
      const slots = { ...spawn.slots }
      for (const { slot, value } of select(skinId, selection)) slots[slot] = { ...value }
      return { ...spawn, slots }
    },
    scheduleSkinChange(skinId: string, span: SkinSpan, selection: SkinSelection = {}) {
      return select(skinId, selection).map(({ slot, value }, index) => ({
        ...span, id: span.id + "_" + index, slot, value: { ...value },
      }))
    },
  }
}
