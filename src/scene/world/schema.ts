import { z } from "zod"
import { node, key } from "sframe-character-sdk/drawing-schema"
const id = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/)
const positive = z.number().positive(),
  unit = z.number().min(0).max(1)
const keys = z.array(key).min(1)
const point = z.tuple([z.number(), z.number()])
const body = z.strictObject({
  mass: z.number().nonnegative(),
  velocity: point,
  restitution: unit,
  friction: unit,
  shape: z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("circle"), radius: positive }),
    z.strictObject({ type: z.literal("box"), width: positive, height: positive }),
  ]),
})
const transform = z.strictObject({
  x: z.number().default(0),
  y: z.number().default(0),
  rotation: z.number().default(0),
  scaleX: positive.default(1),
  scaleY: positive.default(1),
  opacity: unit.default(1),
  zIndex: z.number().default(0),
})
const interval = {
  startTicks: z.int().nonnegative().default(0),
  durationTicks: z.int().positive().optional(),
}
const morph = z.strictObject({
  target: id,
  to: z.strictObject({
    x: z.number().optional(),
    y: z.number().optional(),
    rotation: z.number().optional(),
    scaleX: positive.optional(),
    scaleY: positive.optional(),
    opacity: unit.optional(),
    fill: z
      .string()
      .regex(/^#[a-fA-F0-9]{6}$/)
      .optional(),
  }),
})
export const componentSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("visual"), ...interval, nodes: z.array(node).min(1) }),
  z.strictObject({ kind: z.literal("character"), performanceId: id }),
  z.strictObject({ kind: z.literal("body"), ...body.shape }),
  z.strictObject({
    kind: z.literal("light"),
    ...interval,
    radius: positive,
    color: z.string().regex(/^#[a-fA-F0-9]{6}$/),
    intensity: unit,
  }),
  z.strictObject({ kind: z.literal("camera"), ...interval, zoom: positive }),
  z.strictObject({
    kind: z.literal("motion"),
    tracks: z
      .array(
        z.strictObject({
          property: z.enum(["x", "y", "rotation", "scaleX", "scaleY", "opacity", "zoom"]),
          keys,
        }),
      )
      .min(1),
  }),
  z.strictObject({ kind: z.literal("morph"), weight: keys, landmarks: z.array(morph).min(1) }),
])
export const entitySchema = z.strictObject({
  id,
  label: z.string().min(1),
  parentId: id.optional(),
  transform: transform.prefault({}),
  components: z.array(componentSchema),
})
export const physicsSchema = z.strictObject({
  gravity: point,
  stepTicks: z.int().positive(),
  checkpointSteps: z.int().positive(),
  maxCheckpointBytes: z.int().positive(),
  iterations: z.int().min(1).max(32),
})
export type Entity = z.infer<typeof entitySchema>
export type Component = z.infer<typeof componentSchema>
export type Physics = z.infer<typeof physicsSchema>
