import { assertVectorAsset } from "./assets"
import { z } from "zod"
import { skinSchema } from "../appearance-schema"
import type { SkinInput } from "../appearance-schema"
import { resolveColor } from "./colors"
import { transform } from "../../../core/drawing/drawing-schema"

export interface SkinMaterials {
  colors: Readonly<Record<string, string>>
  materials: Readonly<Record<string, { color?: string; opacity?: number; blend?: "normal" | "screen" | "multiply" }>>
  assignments: Readonly<Record<string, string>>
}

const materialSchema = z.strictObject({
  color: z.string().min(1).optional(),
  opacity: transform.opacity,
  blend: transform.blend,
})

// Resolve named materials during authoring. The serialized skin contains ordinary Film nodes.
export function applySkinMaterials(input: SkinInput, style: SkinMaterials): SkinInput {
  const skin = skinSchema.parse(input)
  for (const [key, name] of Object.entries(style.assignments)) {
    if (!Object.hasOwn(skin.assets, key)) throw Error("UNKNOWN_ARTWORK " + key)
    if (!Object.hasOwn(style.materials, name)) throw Error("UNKNOWN_MATERIAL " + name)
    const art = skin.assets[key]
    if (!Array.isArray(art)) throw Error("EXPECTED_VECTOR_ARTWORK " + key)
    const { color, opacity, blend } = materialSchema.parse(style.materials[name])
    const fill = color === undefined ? undefined : resolveColor(style.colors, color)
    for (const shape of art) {
      assertVectorAsset(shape, key)
      if (fill !== undefined) shape.fill = fill
      if (opacity !== undefined) shape.opacity = opacity
      if (blend !== undefined) shape.blend = blend
    }
  }
  return skin
}
