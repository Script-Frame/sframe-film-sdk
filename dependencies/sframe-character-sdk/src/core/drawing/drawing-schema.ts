import { z } from "zod"

export const id = z.string().min(1).max(128).regex(/^\S+$/)
export const tick = z.int().nonnegative()
const color = z.string().regex(/^#[a-fA-F0-9]{6}([a-fA-F0-9]{2})?$/)
const size = z.number().positive()
export const transform = {
  id,
  parentId: id.optional(),
  objectId: id.optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  scaleX: z.number().optional(),
  scaleY: z.number().optional(),
  rotation: z.number().optional(),
  opacity: z.number().min(0).max(1).optional(),
  visible: z.boolean().optional(),
  pivot: z.tuple([z.number(), z.number()]).optional(),
  parallax: z.number().nonnegative().optional(),
  mask: z.strictObject({ x: z.number(), y: z.number(), width: size, height: size }).optional(),
  blend: z.enum(["normal", "multiply", "screen"]).optional(),
  zIndex: z.number().optional(),
  sortingOrder: z.int().optional(),
}
const vertex = z.tuple([z.number(), z.number()])
export const node = z.discriminatedUnion("kind", [
  z.strictObject({
    ...transform,
    kind: z.literal("group"),
    rigJoint: z.boolean().optional(),
    sortingGroup: z.boolean().optional(),
    clipRect: transform.mask,
  }),
  z.strictObject({ ...transform, kind: z.literal("model"), modelId: id }),
  z.strictObject({ ...transform, kind: z.literal("circle"), radius: size, fill: color }),
  z.strictObject({
    ...transform,
    kind: z.literal("triangle"),
    points: z.tuple([vertex, vertex, vertex]),
    fill: color,
  }),
  z.strictObject({ ...transform, kind: z.literal("rect"), width: size, height: size, fill: color }),
  z.strictObject({ ...transform, kind: z.literal("camera"), zoom: size }),
  z.strictObject({ ...transform, kind: z.literal("sprite"), assetId: id }),
  z.strictObject({
    ...transform,
    kind: z.literal("text"),
    text: z.string(),
    fontId: id,
    fontSize: size,
    fill: color,
  }),
])
const unit = z.number().min(0).max(1)
export const key = z.strictObject({
  tick,
  value: z.number(),
  easing: z
    .union([
      z.enum(["linear", "step", "easeInOut"]),
      z.strictObject({ bezier: z.tuple([unit, z.number(), unit, z.number()]) }),
    ])
    .optional(),
})
export const assets = z.array(
  z.strictObject({
    id,
    kind: z.enum(["image", "font"]),
    path: z.string().regex(/^(?!\/|.*(?:^|\/)\.\.(?:\/|$))[^:\\%?#]+$/),
  }),
)

export function validValue(property: string, value: unknown) {
  if (property === "fill") return color.safeParse(value).success
  if (property === "text") return typeof value === "string"
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    (property !== "zoom" || value > 0) &&
    (property !== "opacity" || (value >= 0 && value <= 1))
  )
}
