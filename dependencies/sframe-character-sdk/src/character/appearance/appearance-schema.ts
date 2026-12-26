import { z } from "zod"
import { node, assets } from "../../core/drawing/drawing-schema"
import { id, positive, point, definitionSchema } from "../character-schema"
const spriteArtwork = z.strictObject({
  path: assets.element.shape.path,
  pivot: point,
  x: z.number().optional(),
  y: z.number().optional(),
  rotation: z.number().optional(),
  scaleX: z.number().positive().optional(),
  scaleY: z.number().positive().optional(),
})
const artwork = z.union([spriteArtwork, z.array(node).min(1)])
export const skinSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  name: definitionSchema.shape.name,
  revision: positive,
  assets: z.record(id, artwork),
  alternatives: z.record(id, z.record(id, artwork)).default({}),
})
export type SkinInput = z.input<typeof skinSchema>

const segment = z.tuple([point, point])
export const skinLayoutSchema = z.record(
  id,
  z.strictObject({
    source: id,
    fit: z.strictObject({ from: segment, to: segment }).optional(),
  }),
)
export type SkinLayout = z.input<typeof skinLayoutSchema>
