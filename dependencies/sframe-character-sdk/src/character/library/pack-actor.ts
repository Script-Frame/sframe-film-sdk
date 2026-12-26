import type { CharacterRig } from "../character-rig"
import { bindPackRig } from "./pack-rig"

// Editable characters_pack sources. Compiled Lego graphs use character-pack.ts.
type Table<T> = Readonly<Record<string, T>>
type Limits = { min: number; max: number; default: number }
type Action = { name: string; description: string; gestures: Table<number> }
export type ActorDefinition = {
  schema_version: 1
  id: string
  name: string
  description: string
  action: string
  skin: string
  actions: Table<Action>
  gestures: Table<Limits>
}
export type SkinIndex = { schema_version: 1; skins: Table<{ name: string; colors: Table<string> }> }
export type ActorCue = {
  start: number
  end: number
  x: number
  y: number
  scale: number
  action?: string
  skin?: string
  gestures?: Table<number>
  continuous?: boolean
  performanceStart?: number
  intensity?: number
}
export type ActorBinding = {
  rig: CharacterRig
  channels: readonly string[]
  colors: readonly string[]
  validatePose?: (values: Table<number>) => void
}

function lookup<T>(table: Table<T>, key: string, path: string): T {
  if (typeof key !== "string" || !Object.hasOwn(table, key)) throw Error("Unknown " + path + ": " + key)
  return table[key]
}

function label(value: string, field: string) {
  if (typeof value !== "string" || !value.trim()) throw Error("Missing " + field)
  return value
}

function apply(values: Record<string, number>, updates: Table<number>, ranges: Table<Limits>) {
  if (!updates || typeof updates !== "object" || Array.isArray(updates)) throw Error("Expected a gesture map")
  for (const [id, value] of Object.entries(updates)) {
    const { min, max } = lookup(ranges, id, "gesture")
    if (!Number.isFinite(value) || value < min || value > max) throw Error(id + " outside " + min + ".." + max)
    values[id] = value
  }
  return values
}

export function createPackActor(model: ActorDefinition, index: SkinIndex, binding: ActorBinding) {
  if (model.schema_version !== 1 || index.schema_version !== 1) throw Error("Invalid character or skin version")
  const id = label(model.id, "actor id")
  const name = label(model.name, "actor name")
  const defaults = Object.create(null) as Record<string, number>
  for (const [key, range] of Object.entries(model.gestures)) {
    if (![range.min, range.max, range.default].every(Number.isFinite) ||
        range.default < range.min || range.default > range.max) throw Error("Invalid gesture limits " + key)
    if (!binding.channels.includes(key)) throw Error("Unsupported gesture " + key)
    defaults[key] = range.default
  }
  for (const key of binding.channels) lookup(defaults, key, "required gesture")
  const presets = Object.create(null) as Record<string, Table<number>>
  const actions = Object.create(null) as Record<string, { name: string; description: string }>
  for (const [key, action] of Object.entries(model.actions)) {
    actions[key] = {
      name: label(action.name, "actions." + key + ".name"),
      description: label(action.description, "actions." + key + ".description"),
    }
    presets[key] = apply({ ...defaults }, action.gestures, model.gestures)
    binding.validatePose?.(presets[key])
  }
  const skins = Object.create(null) as Record<string, string>
  for (const [key, skin] of Object.entries(index.skins)) {
    if (Object.keys(skin.colors).length !== binding.colors.length) throw Error("Invalid skin slots " + key)
    for (const slot of binding.colors) {
      const color = lookup(skin.colors, slot, "skin color")
      if (typeof color !== "string" || !/^#[a-fA-F0-9]{6}$/.test(color)) throw Error("Invalid skin color " + key + "." + slot)
    }
    skins[key] = label(skin.name, "skins." + key + ".name")
  }
  lookup(presets, model.action, "action")
  lookup(skins, model.skin, "skin")
  return {
    id, name, actions, skins,
    rig: bindPackRig(binding.rig, name),
    prepare(cue: ActorCue) {
      const { action = model.action, skin = model.skin, gestures = {}, start, end, x, y, scale } = cue
      if (![start, end, x, y, scale].every(Number.isFinite) || end <= start || scale <= 0)
        throw Error("Invalid character placement")
      const values = apply({ ...lookup(presets, action, "action") }, gestures, model.gestures)
      binding.validatePose?.(values)
      const colors = lookup(index.skins, skin, "skin").colors
      const endPosition = { x: x + scale * (values.move_x ?? 0), y: y + scale * (values.move_y ?? 0) }
      return { ...cue, action, skin, gestures: values, colors, endPosition }
    },
  }
}
