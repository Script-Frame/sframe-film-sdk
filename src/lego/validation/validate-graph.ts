import type { Graph, Processor, Placement, Port, Params, LegoBlock, Endpoint, Issue } from "../core/lego-contract"
import { indexBy, parameters, resolveDefinitions } from "../core/registry"
import { fail, ValidationError } from "../core/result"
import { key, ordered } from "../serialization/graph-codec"

export function compatible(a: Port, b: Port) {
  return a.type === b.type && a.version === b.version && a.unit === b.unit
}
export type Step = {
  id: string
  definition: LegoBlock
  params: Params
  relay?: string
  inputs: Map<string, Endpoint[]>
}
export function validateGraph(g: Graph, processors: ReadonlyMap<string, Processor>, draft = false) {
  const resolve = resolveDefinitions(g.definitions, processors)
  const instances = indexBy(g.instances, (i) => i.instanceId)
  indexBy(g.edges, (e) => e.id)
  const steps = new Map<string, Step>(),
    defs = new Map<string, LegoBlock>(),
    counts = new Map<string, number>()
  const issues: Issue[] = []
  for (const i of instances.values()) {
    const chain = new Set<string>()
    let parent: string | null = i.instanceId
    while (parent !== null) {
      if (chain.has(parent)) fail("CONTAINMENT_CYCLE", ...chain, parent)
      chain.add(parent)
      const item = instances.get(parent)
      if (!item) return fail("UNKNOWN_INSTANCE", parent)
      parent = item.parentId
    }
  }
  function port(id: string, side: "requires" | "provides", name: string): Port {
    const ports = defs.get(id)?.[side]
    if (!ports || !Object.hasOwn(ports, name)) return fail("UNKNOWN_PORT", id, side, name)
    return ports[name]
  }
  function wire(from: Endpoint, to: Endpoint, scope?: string) {
    const out = from.instanceId === scope ? "requires" : "provides",
      input = to.instanceId === scope ? "provides" : "requires"
    const source = port(from.instanceId, out, from.port),
      target = port(to.instanceId, input, to.port)
    if (!compatible(source, target)) fail("PORT_MISMATCH", from.instanceId, from.port, to.instanceId, to.port)
    function location(e: Endpoint, side: string) {
      return defs.get(e.instanceId)?.kind === "composite" ? e.instanceId + ":" + side + ":" + e.port : e.instanceId
    }
    const step = steps.get(location(to, input))!
    const sources = step.inputs.get(to.port) ?? []
    sources.push({ instanceId: location(from, out), port: from.port })
    step.inputs.set(to.port, sources)
    for (const [e, side] of [
      [from, out],
      [to, input],
    ] as const) {
      if (e.instanceId === scope) continue
      const k = e.instanceId + ":" + side + ":" + e.port
      counts.set(k, (counts.get(k) ?? 0) + 1)
    }
  }
  function expand(i: Placement, id: string, parents: Set<string>) {
    const d = resolve(i),
      k = key(d)
    if (parents.has(k)) fail("DEPENDENCY_CYCLE", ...parents, k)
    defs.set(id, d)
    const params = parameters(d, i.overrides)
    if (d.kind !== "composite") {
      steps.set(id, { id, definition: d, params, inputs: new Map() })
      if (!draft)
        for (const issue of processors.get(d.kind)!.validate(d, params)) issues.push({ ...issue, instanceId: id })
      return
    }
    for (const side of ["requires", "provides"] as const)
      for (const name of Object.keys(d[side] ?? {})) {
        const relay = id + ":" + side + ":" + name
        steps.set(relay, { id: relay, definition: d, params, relay: name, inputs: new Map() })
      }
    const path = new Set(parents).add(k)
    for (const child of d.children ?? []) expand(child, id + "/" + child.instanceId, path)
    function endpoint(s: string) {
      const parts = s.split(".")
      if (parts.length !== 2) fail("UNKNOWN_PORT", s)
      return { instanceId: parts[0] === "self" ? id : id + "/" + parts[0], port: parts[1] }
    }
    for (const b of d.bindings ?? []) wire(endpoint(b.from), endpoint(b.to), id)
    for (const name of Object.keys(d.provides ?? {})) {
      if (steps.get(id + ":provides:" + name)!.inputs.get(name)?.length !== 1) fail("REQUIRED_PORT", id, name)
    }
  }
  for (const i of ordered(g.instances, (i) => i.instanceId)) expand(i, i.instanceId, new Set())
  for (const edge of ordered(g.edges, (e) => e.id)) wire(edge.from, edge.to)
  for (const [id, d] of defs)
    for (const side of ["requires", "provides"] as const)
      for (const [name, p] of Object.entries(d[side] ?? {})) {
        const count = counts.get(id + ":" + side + ":" + name) ?? 0
        const max = p.max ?? (side === "requires" ? 1 : "many")
        if (max !== "many" && count > max) fail("PORT_CAPACITY", id, name)
        if (!draft && count < (p.min ?? (side === "requires" ? 1 : 0)))
          issues.push({ code: "REQUIRED_PORT", message: id + "." + name, instanceId: id, port: name, relatedIds: [id] })
      }
  const sorted: Step[] = [],
    done = new Set<string>(),
    active = new Set<string>()
  function visit(id: string) {
    if (done.has(id)) return
    if (active.has(id)) fail("DEPENDENCY_CYCLE", ...active, id)
    active.add(id)
    const step = steps.get(id)!
    for (const sources of step.inputs.values()) for (const source of sources) visit(source.instanceId)
    active.delete(id)
    done.add(id)
    sorted.push(step)
  }
  for (const id of steps.keys()) visit(id)
  if (issues.length) throw new ValidationError(issues)
  return { sorted, defs, resolve }
}
