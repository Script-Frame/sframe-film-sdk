import { z } from "zod"
import { assets, id, tick, key, node } from "sframe-character-sdk/drawing-schema"

const numeric = z.enum(["x", "y", "scaleX", "scaleY", "rotation", "opacity", "zoom"])
const track = z.strictObject({ target: id, property: numeric, keys: z.array(key).min(1) })
const shot = z.strictObject({
  transition: z
    .strictObject({ version: z.literal(1), kind: z.literal("wipe"), durationTicks: z.int().positive() })
    .optional(),
  id,
  startTicks: tick,
  durationTicks: z.int().positive(),
  nodes: z.array(node),
  tracks: z.array(track),
})
const object = z.strictObject({
  id,
  label: z.string().min(1).max(128),
  kind: id,
  parentId: id.optional(),
  selectable: z.boolean(),
  bindings: z.array(
    z.discriminatedUnion("scope", [
      z.strictObject({ property: id, scope: z.literal("placement"), param: id }),
      z.strictObject({ property: id, scope: z.literal("source"), nodeId: id }),
    ]),
  ),
})
export const schema = z.strictObject({
  schemaVersion: z.literal(1),
  seed: z.uint32(),
  assets,
  objects: z.array(object).optional(),
  shots: z.array(shot).min(1),
  bindings: z
    .array(z.strictObject({ param: id, target: id, property: z.union([numeric, z.enum(["fill", "text"])]) }))
    .optional(),
})
