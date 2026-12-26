import { z } from "zod"
import { id, positive, tick, point, ref } from "../character-schema"
const span = { id, startTicks: tick, durationTicks: positive }
export const layerOptionsSchema = z.strictObject({ ...span, sortingOrder: z.int() })
export type LayerOptions = z.input<typeof layerOptionsSchema>
export const contactSchema = z.strictObject({
  ...span,
  chainId: id,
  target: point,
  endTarget: point.optional(),
  bend: z.union([z.literal(1), z.literal(-1)]).optional(),
  weight: z.number().min(0).max(1).default(1),
  fadeInTicks: tick.default(0),
  fadeOutTicks: tick.default(0),
}).refine(c => c.fadeInTicks + c.fadeOutTicks < c.durationTicks &&
  (!c.endTarget || c.durationTicks > 1), "Invalid contact timing")
export type ContactInput = z.input<typeof contactSchema>

export const scheduleSchema = z.strictObject({
  durationTicks: positive,
  ticksPerSecond: positive,
  layers: z.array(layerOptionsSchema.extend({ objectId: z.string().min(1) })).default([]),
  changes: z.array(z.strictObject({ ...span, slot: id, value: ref })).default([]),
  actions: z.array(
    z.strictObject({
      ...span,
      capabilityId: id,
      objectId: z.string().min(1).optional(),
      priority: z.int().default(0),
      weight: z.number().min(0).max(1).default(1),
      blend: z.enum(["replace", "add"]).default("replace"),
      repeat: positive.default(1),
    }),
  ),
  contacts: z.array(contactSchema).default([]),
  cues: z
    .array(
      z.strictObject({
        cueId: id,
        characterId: id,
        startTicks: tick,
        durationTicks: positive,
        visemes: z.array(
          z.strictObject({
            startTicks: tick,
            endTicks: positive,
            shape: id,
            weight: z.number().min(0).max(1),
          }),
        ),
      }),
    )
    .default([]),
})
export type Schedule = z.infer<typeof scheduleSchema>
export const playOptionsSchema = scheduleSchema.shape.actions.element.omit({
  capabilityId: true,
  objectId: true,
})
export type PlayOptions = z.input<typeof playOptionsSchema>

export type ScheduleInput = z.input<typeof scheduleSchema>
