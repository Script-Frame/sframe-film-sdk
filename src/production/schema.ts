import { z } from "zod"
const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,47}$/)
const time = z.int().nonnegative()
const positive = z.int().positive()
const point = z.tuple([z.number(), z.number()])
const span = { id, startTicks: time, durationTicks: positive }
const owner = z.strictObject({ actorId: id, hand: z.enum(["left", "right"]), grip: id })
const base = { ...span, actorId: id }
const arm = { ...base, hand: owner.shape.hand, propId: id, grip: id }
const action = z.discriminatedUnion("kind", [
  z.strictObject({ ...base, kind: z.enum(["walk", "run"]), to: point, strides: positive }),
  z.strictObject({
    ...base,
    kind: z.enum(["sit", "stand", "turn", "smile", "listen"]),
    amount: z.number().min(-1).max(1),
  }),
  z.strictObject({ ...base, kind: z.literal("lookAt"), targetId: id }),
  z.strictObject({ ...arm, kind: z.literal("reach") }),
  z.strictObject({ ...arm, kind: z.enum(["lift", "sip", "putDown"]), to: point, angle: z.number() }),
  z.strictObject({ ...arm, kind: z.enum(["grab", "release"]) }),
  z.strictObject({ ...arm, kind: z.literal("handOver"), receiver: owner, transferTicks: time }),
])
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const actor = z.strictObject({
  id,
  name: z.string().min(1),
  facing: z.union([z.literal(1), z.literal(-1)]).default(1),
  glasses: z.boolean().default(false),
  coat: color,
  hair: color,
  skin: color,
  upper: z.number().positive(),
  lower: z.number().positive(),
})
const prop = z.strictObject({ id, name: z.string().min(1), grips: z.record(id, point) })
const pose = z.strictObject({ position: point, angle: z.number(), owner: owner.nullable() })
const entry = z.strictObject({ actors: z.record(id, point), props: z.record(id, pose) })
const weight = z.number().min(0).max(1)
const dialogue = z.strictObject({
  characterId: id,
  cueId: id,
  assetId: id,
  startTicks: time,
  durationTicks: positive,
  visemes: z.array(z.strictObject({ startTicks: time, endTicks: positive, weight, shape: id })),
})
const scene = z.strictObject({
  id,
  setId: id,
  durationTicks: positive,
  continuityFrom: id.optional(),
  entry,
  cast: z.array(id),
  props: z.array(id),
  actions: z.array(action),
  dialogue: z.array(dialogue),
  shots: z
    .array(
      z.strictObject({
        ...span,
        zoom: z.number().positive(),
        endZoom: z.number().positive(),
        focus: point,
        follow: id.optional(),
      }),
    )
    .min(1),
})
export const productionSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  seed: z.uint32(),
  ticksPerSecond: positive,
  viewport: z.strictObject({ width: positive, height: positive }),
  cast: z.array(actor),
  props: z.array(prop),
  sets: z.array(z.strictObject({ id, sky: color, wall: color })),
  scenes: z.array(scene).min(1),
})
export type Production = z.infer<typeof productionSchema>
export type Action = z.infer<typeof action>
export type Owner = z.infer<typeof owner>
export type PropState = z.infer<typeof pose>
export type Entry = z.infer<typeof entry>
export type StoryScene = z.infer<typeof scene>
