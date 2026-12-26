import { transform } from "../../../core/math/math"
import { checkTree } from "../../../core/validation/tree"
import type { CharacterDefinition } from "../../character-schema"

export function validateSkeleton(
  d: CharacterDefinition,
  fail: (code: string, path: string, message: string) => void,
) {
  for (const field of ["bones", "parts"] as const) {
    checkTree(d[field], field, (path, message) => fail("INVALID_TREE", path, message))
  }
  const bones = new Map(d.bones.map((b) => [b.id, b]))
  if (
    d.bones.filter((b) => !b.parentId).length !== 1 ||
    !bones.has(d.rootId) ||
    bones.get(d.rootId)?.parentId
  )
    fail("INVALID_ROOT", "rootId", d.rootId)
  for (const b of d.bones) {
    if (b.aperture && bones.get(b.aperture.lidId)?.parentId !== b.id)
      fail("INVALID_LID", "bones." + b.id, b.aperture.lidId)
    if (b.limits && (b.rotation < b.limits[0] || b.rotation > b.limits[1]))
      fail("JOINT_LIMIT", "bones." + b.id, b.id)
  }
  for (const a of d.anchors) if (!bones.has(a.boneId)) fail("UNKNOWN_BONE", "anchors." + a.id, a.boneId)
  for (const chain of d.chains) {
    if (!("lower" in chain)) {
      if (!bones.has(chain.upper)) fail("UNKNOWN_BONE", "chains." + chain.id, chain.upper)
      continue
    }
    const lower = bones.get(chain.lower)
    if (!lower || lower.parentId !== chain.upper || !Math.hypot(lower.x, lower.y))
      fail("INVALID_CHAIN", "chains." + chain.id, chain.lower)
  }
  for (const c of d.controls) {
    if (c.min > c.defaultValue || c.defaultValue > c.max) fail("CONTROL_RANGE", "controls." + c.id, c.id)
    for (const t of c.targets) {
      if (!bones.has(t.boneId)) fail("UNKNOWN_BONE", "controls." + c.id, t.boneId)
      if (t.property === "closure" && !bones.get(t.boneId)?.aperture)
        fail("MISSING_APERTURE", "controls." + c.id, t.boneId)
    }
  }
}

export function anchorTransform(anchor: CharacterDefinition["anchors"][number]) {
  const [x, y] = anchor.local
  return transform({ x, y, rotation: anchor.rotation })
}
