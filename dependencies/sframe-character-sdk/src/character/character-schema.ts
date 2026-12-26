import { z } from "zod"
import { key, node } from "../core/drawing/drawing-schema"

export const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,47}$/)
export const tick = z.int().nonnegative()
export const positive = z.int().positive()
export const point = z.tuple([z.number(), z.number()])
export const ref = z.strictObject({ id, revision: positive })
const tree = { id, parentId: id.optional() }
const shape = z.strictObject({ partId: id, node })
const control = z.strictObject({
  id,
  min: z.number(),
  max: z.number(),
  defaultValue: z.number(),
  targets: z
    .array(
      z.strictObject({
        boneId: id,
        property: z.enum(["x", "y", "rotation", "scaleX", "scaleY", "opacity", "closure"]),
        factor: z.number(),
      }),
    )
    .min(1),
})
const variant = ref.extend({
  slotId: id,
  requiredAnchors: z.array(id),
  shapes: z.array(shape),
  excludes: z.array(id).default([]),
})
const motion = z.strictObject({
  binding: z.strictObject({ partId: id, name: id }).optional(),
  id,
  kind: z.enum(["motion", "expression", "secondary", "speech"]),
  durationTicks: positive,
  tracks: z.array(z.strictObject({ controlId: id, keys: z.array(key).min(1) })).min(1),
})
export const definitionSchema = ref.extend({
  schemaVersion: z.literal(1),
  name: z.string().min(1),
  rootId: id,
  space: z.literal("2d"),
  parts: z
    .array(
      z.strictObject({
        ...tree,
        sortingOrder: z.int().optional(),
        name: z.string().min(1),
        roles: z.array(id),
        selectable: z.boolean(),
      }),
    )
    .min(1),
  bones: z
    .array(
      z.strictObject({
        ...tree,
        x: z.number(),
        y: z.number(),
        rotation: z.number(),
        zIndex: z.number().optional(),
        limits: point.optional(),
        aperture: z
          .strictObject({
            lidId: id,
            width: z.number().positive(),
            height: z.number().positive(),
            upperShare: z.number().min(0).max(1),
          })
          .optional(),
      }),
    )
    .min(1),
  anchors: z.array(z.strictObject({ id, boneId: id, local: point, rotation: z.number().optional() })),
  chains: z
    .array(
      z.union([
        z.strictObject({ id, mode: z.literal("aim"), upper: id, tipAngle: z.number().default(0) }),
        z.strictObject({
          id,
          upper: id,
          lower: id,
          length: z.number().positive(),
          tipAngle: z.number().default(0),
          bend: z.union([z.literal(1), z.literal(-1)]),
        }),
      ]),
    )
    .default([]),
  slots: z.array(z.strictObject({ id, initial: ref })),
  variants: z.array(variant),
  controls: z.array(control),
  capabilities: z.array(motion),
  voiceProfileId: id.optional(),
  visemes: z.array(z.strictObject({ id, controlId: id })).default([]),
})
export const instanceSchema = z.strictObject({
  id,
  characterId: id,
  zIndex: z.int().optional(),
  revision: positive,
  x: z.number(),
  y: z.number(),
  rotation: z.number().default(0),
  scaleX: z.number().positive().default(1),
  scaleY: z.number().positive().default(1),
  slots: z.record(id, ref).default({}),
})
export type CharacterDefinition = z.infer<typeof definitionSchema>
export type InstanceData = z.infer<typeof instanceSchema>

const fields = definitionSchema.shape
const appearance = fields.variants.element.omit({ slotId: true, shapes: true }).extend({
  requiredAnchors: fields.variants.element.shape.requiredAnchors.default([]),
  nodes: z.array(fields.variants.element.shape.shapes.element.shape.node),
})
export const branchSchema = fields.parts.element.omit({ parentId: true }).extend({
  selectable: z.boolean().default(true),
  roles: fields.parts.element.shape.roles.default([]),
  joint: fields.bones.element.omit({ id: true }).partial().default({}),
  anchors: z.array(fields.anchors.element.omit({ boneId: true })).default([]),
  appearance: z
    .strictObject({
      initial: fields.slots.element.shape.initial,
      options: z.array(appearance).min(1),
    })
    .optional(),
  children: z.array(z.unknown()).default([]),
})
export const assemblySchema = definitionSchema
  .pick({
    id: true,
    name: true,
    revision: true,
    controls: true,
    capabilities: true,
    chains: true,
    voiceProfileId: true,
    visemes: true,
  })
  .extend({
    controls: fields.controls.default([]),
    capabilities: fields.capabilities.default([]),
    children: z.array(z.unknown()).min(1),
  })

export type BranchInput = z.input<typeof branchSchema>
export type AssemblyInput = z.input<typeof assemblySchema>

export const prefabPartSchema = branchSchema.omit({ appearance: true, children: true }).extend({
  asset: id.optional(),
  artworkScale: z.tuple([z.number().positive(), z.number().positive()]).optional(),
})
export type PrefabPartInput = z.input<typeof prefabPartSchema>
export const partControlSchema = control.omit({ targets: true }).extend({
  property: control.shape.targets.element.shape.property,
  factor: z.number().default(1),
})
export type PartControlInput = z.input<typeof partControlSchema>
export type PartMotion = Omit<z.input<typeof motion>, "binding">
