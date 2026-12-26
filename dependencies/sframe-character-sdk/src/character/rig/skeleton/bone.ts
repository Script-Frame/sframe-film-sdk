import type { FilmNode } from "../../../core/drawing/drawing-types"
import type { CharacterDefinition } from "../../character-schema"

export function createPoseBones(d: CharacterDefinition, values: Map<string, number>, tick: number,
  prepare?: (bones: ReadonlyMap<string, FilmNode>) => void,
) {
  const bones = new Map(
    d.bones.map(({ id, parentId, x, y, rotation, zIndex }) => [
      id,
      {
        kind: "group",
        id,
        parentId,
        x,
        y,
        rotation,
        zIndex,
        scaleX: 1,
        scaleY: 1,
        opacity: 1,
      } satisfies FilmNode,
    ]),
  )
  const closure = new Map<string, number>()
  for (const c of d.controls) {
    const value = values.get(c.id)!
    if (!Number.isFinite(value) || value < c.min || value > c.max)
      throw Error("CONTROL_RANGE " + c.id + " @" + tick)
    for (const t of c.targets) {
      if (t.property === "closure") closure.set(t.boneId, (closure.get(t.boneId) ?? 0) + value * t.factor)
      else bones.get(t.boneId)![t.property] += value * t.factor
    }
  }
  for (const [id, value] of closure) {
    if (value < 0 || value > 1) throw Error("CLOSURE_RANGE " + id + " @" + tick)
    const aperture = d.bones.find((b) => b.id === id)!.aperture!
    bones.get(aperture.lidId)!.y += value * aperture.height * aperture.upperShare
  }
  if (prepare) {
    prepare(bones)
    for (const b of d.bones) {
      const n = bones.get(b.id)!
      if (
        n.id !== b.id ||
        n.parentId !== b.parentId ||
        ![n.x, n.y, n.rotation, n.scaleX, n.scaleY, n.opacity].every(Number.isFinite) ||
        !n.scaleX ||
        !n.scaleY
      )
        throw Error("INVALID_DRIVEN_BONE " + b.id)
    }
  }
  return { bones, closure }
}
