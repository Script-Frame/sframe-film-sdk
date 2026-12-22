import type { LegoBlock, Processor, Ref, Params, Json } from "./lego-contract"
import { canonical, key } from "../serialization/graph-codec"
import { fail } from "./result"
import { freeze } from "../../core/compiler/immutable"

export function indexBy<T>(items: readonly T[], id: (item: T) => string) {
  const result = new Map<string, T>()
  for (const item of items) {
    const k = id(item)
    if (result.has(k)) fail("DUPLICATE_ID", k)
    result.set(k, item)
  }
  return result
}
export function resolveDefinitions(definitions: readonly LegoBlock[], processors: ReadonlyMap<string, Processor>) {
  const raw = indexBy(definitions, key),
    resolved = new Map<string, LegoBlock>(),
    visiting = new Set<string>()
  function resolve(ref: Ref): LegoBlock {
    const id = key(ref),
      cached = resolved.get(id)
    if (cached) return cached
    const d = raw.get(id)
    if (!d) return fail("UNKNOWN_DEFINITION", id)
    if (visiting.has(id)) fail("INHERITANCE_CYCLE", ...visiting, id)
    visiting.add(id)
    const parent = d.extends ? resolve(d.extends) : undefined
    if (parent && parent.kind !== d.kind) fail("INCOMPATIBLE_KIND", id)
    if (d.kind !== "composite" && !processors.has(d.kind)) fail("UNKNOWN_KIND", d.kind)
    const children = indexBy(d.children ?? [], (c) => c.instanceId)
    for (const c of parent?.children ?? []) if (!children.has(c.instanceId)) children.set(c.instanceId, c)
    const merged: LegoBlock = {
      ...parent,
      ...d,
      children: [...children.values()],
      parameters: { ...parent?.parameters, ...d.parameters },
      requires: { ...parent?.requires, ...d.requires },
      provides: { ...parent?.provides, ...d.provides },
    }
    if (d.kind !== "composite" && (children.size || merged.bindings?.length)) fail("INVALID_GRAPH", id)
    for (const side of ["requires", "provides"] as const)
      for (const [name, p] of Object.entries(merged[side] ?? {})) {
        const old = parent?.[side]?.[name]
        if (old && canonical(old) !== canonical(p)) fail("PORT_MISMATCH", id, name)
        if (typeof p.max === "number" && p.max < (p.min ?? (side === "requires" ? 1 : 0)))
          fail("PORT_CAPACITY", id, name)
      }
    for (const [name, p] of Object.entries(merged.parameters ?? {})) {
      if (parent?.parameters?.[name] && parent.parameters[name].type !== p.type) fail("INVALID_PARAMETER", id, name)
      if ((p.min ?? -Infinity) > (p.max ?? Infinity)) fail("INVALID_PARAMETER", id, name)
    }
    parameters(merged, {}, true)
    visiting.delete(id)
    resolved.set(id, freeze(merged))
    return merged
  }
  for (const d of definitions) resolve(d)
  const done = new Set<string>()
  function visit(ref: Ref) {
    const k = key(ref)
    if (done.has(k)) return
    if (visiting.has(k)) fail("DEPENDENCY_CYCLE", ...visiting, k)
    visiting.add(k)
    for (const child of resolve(ref).children ?? []) {
      visit(child)
      parameters(resolve(child), child.overrides)
    }
    visiting.delete(k)
    done.add(k)
  }
  for (const d of definitions) visit(d)
  return resolve
}
export function parameters(d: LegoBlock, values: Params = {}, partial = false) {
  const result: Record<string, Json> = Object.create(null)
  for (const name of Object.keys(values)) if (!Object.hasOwn(d.parameters ?? {}, name)) fail("UNKNOWN_PARAMETER", name)
  for (const [name, p] of Object.entries(d.parameters ?? {})) {
    const v = Object.hasOwn(values, name) ? values[name] : p.defaultValue
    if (v === undefined && partial) continue
    if (
      v === undefined ||
      v === null ||
      (Array.isArray(v) ? "array" : typeof v) !== p.type ||
      (typeof v === "number" && (v < (p.min ?? -Infinity) || v > (p.max ?? Infinity))) ||
      (p.choices && !p.choices.some((c) => canonical(c) === canonical(v)))
    )
      fail("INVALID_PARAMETER", name)
    result[name] = v
  }
  return freeze(result)
}
