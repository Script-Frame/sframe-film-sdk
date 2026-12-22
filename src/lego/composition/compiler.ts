import type { Graph, Processor, CompiledBlock, CompiledGraph, Params, Json } from "../core/lego-contract"
import { validateGraph } from "../validation/validate-graph"
import { attempt, fail, unwrap } from "../core/result"
import { freeze } from "../../core/compiler/immutable"

export function compileGraph(graph: Graph, processors: ReadonlyMap<string, Processor>): CompiledGraph {
  const { sorted, defs } = validateGraph(graph, processors)
  const compiled = new Map<string, CompiledBlock>()
  let disposed = false
  function dispose() {
    if (disposed) return
    disposed = true
    const errors: unknown[] = []
    for (const block of [...compiled.values()].reverse())
      try {
        block.dispose()
      } catch (e) {
        errors.push(e)
      }
    compiled.clear()
    if (errors.length) throw new AggregateError(errors, "DISPOSE_FAILED")
  }
  try {
    for (const step of sorted)
      if (!step.relay)
        compiled.set(
          step.id,
          unwrap(processors.get(step.definition.kind)!.compile(step.definition, step.params)),
        )
  } catch (error) {
    dispose()
    throw error
  }
  function sampler(steps: typeof sorted): CompiledGraph["sample"] {
    return (time, inputs) => {
      return attempt(() => {
        if (disposed) fail("DISPOSED")
        if (
          !Number.isSafeInteger(time.tick) ||
          time.tick < 0 ||
          !Number.isSafeInteger(time.ticksPerSecond) ||
          time.ticksPerSecond <= 0
        )
          fail("INVALID_TICK")
        const outputs = new Map<string, Params>(),
          values = new Map<string, Params>()
        for (const [id, ports] of inputs) {
          const d = defs.get(id)
          if (!d || id.includes("/")) fail("UNKNOWN_INSTANCE", id)
          for (const [name, list] of Object.entries(ports)) {
            const p = d?.requires?.[name]
            if (!p) return fail("UNKNOWN_PORT", id, name)
            if (!Array.isArray(list) || !list.length) fail("INVALID_INPUT", id, name)
            const max = p.max ?? 1
            if (max !== "many" && list.length > max) fail("PORT_CAPACITY", id, name)
          }
        }
        for (const step of steps) {
          const { id, relay } = step
          const fields: Record<string, readonly Json[]> = Object.create(null)
          const owner = relay ? id.split(":")[0] : id
          const external = relay
            ? id.includes(":requires:")
              ? inputs.get(owner)?.[relay]
              : undefined
            : inputs.get(owner)
          if (relay) {
            if (external) fields[relay] = external as readonly Json[]
          } else Object.assign(fields, external)
          for (const [name, sources] of step.inputs) {
            if (Object.hasOwn(fields, name)) fail("PORT_CAPACITY", id, name)
            fields[name] = sources.flatMap((source) => {
              const v = values.get(source.instanceId)!
              if (source.instanceId.includes(":requires:")) return v[source.port] as readonly Json[]
              return [v[source.port]]
            })
          }
          if (relay) {
            const out = id.includes(":provides:")
            const v = fields[relay] ?? []
            if (out && v.length !== 1) fail("REQUIRED_PORT", id, relay)
            values.set(id, { [relay]: out ? v[0] : v })
            if (out) outputs.set(owner, { ...outputs.get(owner), [relay]: v[0] })
          } else {
            for (const [name, ports] of Object.entries(fields)) {
              const spec = step.definition.requires![name]
              if (ports.length < (spec.min ?? 1)) fail("REQUIRED_PORT", id, name)
              const max = spec.max ?? 1
              if (max !== "many" && ports.length > max) fail("PORT_CAPACITY", id, name)
              if (!ports.length) delete fields[name]
            }
            const data = unwrap(compiled.get(id)!.sample(time, fields))
            for (const k of Object.keys(step.definition.provides ?? {}))
              if (!Object.hasOwn(data, k)) fail("REQUIRED_PORT", id, k)
            for (const k of Object.keys(data))
              if (!Object.hasOwn(step.definition.provides ?? {}, k)) fail("UNKNOWN_PORT", id, k)
            values.set(id, data)
            outputs.set(id, freeze(data))
          }
        }
        return { tick: time.tick, revision: graph.revision, outputs }
      })
    }
  }
  return {
    keyTicks: Object.freeze([...new Set([...compiled.values()].flatMap((b) => b.keyTicks ?? []))]),
    revision: graph.revision,
    dispose,
    sample: sampler(sorted),
    plan(targets) {
      return attempt(() => {
        if (disposed) fail("DISPOSED")
        const needed = new Set<string>()
        for (const id of targets) {
          const definition = defs.get(id)
          if (!definition) return fail("UNKNOWN_INSTANCE", id)
          if (definition.kind === "composite") {
            for (const port of Object.keys(definition.provides ?? {})) needed.add(id + ":provides:" + port)
          } else needed.add(id)
        }
        // Reverse topological order visits each dependency after its consumers.
        for (let i = sorted.length - 1; i >= 0; i--) {
          const step = sorted[i]
          if (!needed.has(step.id)) continue
          for (const sources of step.inputs.values())
            for (const source of sources) needed.add(source.instanceId)
        }
        return sampler(sorted.filter((step) => needed.has(step.id)))
      })
    },
  }
}
