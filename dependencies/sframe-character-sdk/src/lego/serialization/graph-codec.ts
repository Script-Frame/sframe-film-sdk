import { z } from "zod"
import type { Graph, LegoBlock, Ref } from "../core/lego-contract"
import { fail } from "../core/result"
const name = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]*$/)
  .refine((s) => s !== "self" && s !== "constructor" && s !== "prototype")
const token = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_.-]*$/)
const ref = z.strictObject({ typeId: token, version: z.string().regex(/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/) })
const port = z.strictObject({
  type: token,
  version: z.int().positive(),
  unit: token.optional(),
  min: z.int().nonnegative().optional(),
  max: z.union([z.int().nonnegative(), z.literal("many")]).optional(),
})
const parameter = z.strictObject({
  type: z.enum(["boolean", "number", "string", "array", "object"]),
  unit: token.optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  defaultValue: z.json().optional(),
  choices: z.array(z.json()).optional(),
})
const placement = ref.extend({ instanceId: name, overrides: z.record(name, z.json()).optional() })
const definition = ref.extend({
  kind: token,
  extends: ref.optional(),
  parameters: z.record(name, parameter).optional(),
  requires: z.record(name, port).optional(),
  provides: z.record(name, port).optional(),
  children: z.array(placement).optional(),
  bindings: z.array(z.strictObject({ from: token, to: token })).optional(),
  source: z.strictObject({ pack: ref, file: z.string().min(1), key: z.string().min(1) }).optional(),
})
const endpoint = z.strictObject({ instanceId: name, port: name })
const graph = z.strictObject({
  format: z.literal("sframe-lego"),
  schemaVersion: z.literal(1),
  revision: z.int().nonnegative(),
  definitions: z.array(definition),
  instances: z.array(placement.extend({ parentId: name.nullable() })),
  edges: z.array(z.strictObject({ id: name, from: endpoint, to: endpoint })),
})
export function graphSchemaJson(): string {
  return JSON.stringify(z.toJSONSchema(graph), null, 2)
}
export function parseDefinition(input: LegoBlock): LegoBlock {
  return definition.parse(input)
}
export function parseGraph(input: Graph): Graph {
  if (input?.format !== "sframe-lego" || input.schemaVersion !== 1) fail("UNSUPPORTED_FORMAT")
  return graph.parse(input)
}
export function key(r: Ref) {
  return r.typeId + "@" + r.version
}
export function canonical(value: unknown): string {
  return JSON.stringify(value, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  )
}
export function ordered<T>(items: readonly T[], id: (item: T) => string) {
  return [...items].sort((a, b) => (id(a) < id(b) ? -1 : id(a) > id(b) ? 1 : 0))
}
export function encode(g: Graph) {
  return canonical({
    ...g,
    definitions: ordered(g.definitions, key),
    instances: ordered(g.instances, (i) => i.instanceId),
    edges: ordered(g.edges, (e) => e.id),
  })
}
