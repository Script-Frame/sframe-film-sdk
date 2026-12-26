import { freeze } from "../core/compiler/immutable"
import { definitionSchema } from "./character-schema"
import type { CharacterDefinition } from "./character-schema"
import { validateSkeleton } from "./rig/skeleton/armature"
import { createSlotResolver } from "./appearance/skin/slot-resolver"
import { getVariantKey } from "./appearance/skin/slot"

export type CharacterIssue = { code: string; path: string; message: string }
function readCharacter(input: unknown) {
  const parsed = definitionSchema.safeParse(input)
  const issues: CharacterIssue[] = []
  if (!parsed.success)
    return {
      issues: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message, code: i.code })),
    }
  const d = parsed.data
  function fail(code: string, path: string, message: string) {
    issues.push({ code, path, message })
  }
  for (const field of ["anchors", "controls", "capabilities", "slots", "chains", "visemes"] as const) {
    const ids = new Set<string>()
    for (const item of d[field]) {
      if (ids.has(item.id)) fail("DUPLICATE_ID", field, item.id)
      ids.add(item.id)
    }
  }
  validateSkeleton(d, fail)
  const controls = new Map(d.controls.map((c) => [c.id, c]))
  for (const v of d.visemes) {
    const c = controls.get(v.controlId)
    if (!c || c.min > 0 || c.max < 1) fail("INVALID_VISEME", "visemes." + v.id, v.controlId)
  }
  const bindings = new Set<string>()
  for (const m of d.capabilities) {
    if (m.binding) {
      const { partId, name } = m.binding
      const key = partId + "." + name
      if (!d.parts.some((part) => part.id === partId)) fail("UNKNOWN_PART", m.id, partId)
      if (bindings.has(key)) fail("DUPLICATE_PART_ACTION", m.id, key)
      bindings.add(key)
    }
    const used = new Set<string>()
    for (const tr of m.tracks) {
      const path = "capabilities." + m.id + "." + tr.controlId,
        c = controls.get(tr.controlId)
      if (!c || used.has(tr.controlId)) fail("INVALID_CONTROL", path, tr.controlId)
      if (m.binding && c?.targets.some((target) => target.boneId !== m.binding!.partId))
        fail("FOREIGN_ACTION_TARGET", path, m.binding.partId)
      used.add(tr.controlId)
      if (
        tr.keys.some(
          (k, i) =>
            k.tick > m.durationTicks ||
            (i > 0 && tr.keys[i - 1].tick >= k.tick) ||
            (c && (k.value < c.min || k.value > c.max)),
        )
      )
        fail("INVALID_KEYS", path, m.id)
    }
  }
  const ids = new Set(d.bones.map((b) => b.id)),
    variants = new Set<string>()
  const parts = new Set(d.parts.map((p) => p.id)),
    bones = new Set(ids)
  for (const v of d.variants) {
    const path = "variants." + getVariantKey(v)
    if (variants.has(path) || !d.slots.some((s) => s.id === v.slotId)) fail("INVALID_VARIANT", path, v.slotId)
    variants.add(path)
    for (const { node, partId } of v.shapes) {
      if (
        !parts.has(partId) ||
        !node.parentId ||
        !bones.has(node.parentId) ||
        node.objectId !== undefined ||
        node.kind === "camera" ||
        ids.has(node.id) ||
        !/^\w[\w-]*$/.test(node.id)
      )
        fail("INVALID_ATTACHMENT", path, node.id)
      ids.add(node.id)
    }
  }
  try {
    createSlotResolver(d, {
      id: d.id,
      characterId: d.id,
      revision: d.revision,
      x: 0,
      y: 0,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      slots: {},
    }).validateInitial()
  } catch (e) {
    fail("INVALID_DEFAULT", "slots", String(e))
  }
  return { issues, definition: d }
}
export function validateCharacter(input: unknown) {
  return readCharacter(input).issues
}
export function compileCharacter(input: unknown): CharacterDefinition {
  const { definition, issues } = readCharacter(input)
  if (!definition || issues.length) throw Error(JSON.stringify(issues))
  return freeze(definition)
}
export function describeCharacter(d: CharacterDefinition) {
  return {
    id: d.id,
    name: d.name,
    revision: d.revision,
    parts: d.parts,
    anchors: d.anchors,
    slots: d.slots,
    variants: d.variants.map(({ shapes, ...info }) => info),
    controls: d.controls.map(({ targets, ...control }) => control),
    capabilities: d.capabilities.map((m) => ({
      id: m.id,
      kind: m.kind,
      binding: m.binding,
      durationTicks: m.durationTicks,
      controls: m.tracks.map((t) => t.controlId),
    })),
  }
}
