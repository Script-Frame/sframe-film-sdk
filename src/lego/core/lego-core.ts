import type { LegoCore, Processor, LegoBlock, Graph } from "./lego-contract"
import { attempt, fail } from "./result"
import { resolveDefinitions } from "./registry"
import { canonical, encode, key, parseDefinition, parseGraph } from "../serialization/graph-codec"
import { compileGraph } from "../composition/compiler"
import { createWorkspace, report } from "../graph/workspace"
import { validateGraph } from "../validation/validate-graph"
import { freeze } from "../../core/compiler/immutable"

export function createLegoCore(): LegoCore {
  const processors = new Map<string, Processor>(),
    registry = new Map<string, LegoBlock>()
  function define(input: LegoBlock) {
    return attempt(() => {
      const d = freeze(parseDefinition(input)),
        k = key(d)
      if (registry.has(k)) fail("DUPLICATE_ID", k)
      resolveDefinitions([...registry.values(), d], processors)
      registry.set(k, d)
      return { typeId: d.typeId, version: d.version }
    })
  }
  function read(input: Graph) {
    const g = parseGraph(input)
    const defs = [...g.definitions]
    for (const d of defs) {
      const old = registry.get(key(d))
      if (old && canonical({ ...d, source: undefined }) !== canonical({ ...old, source: undefined }))
        fail("DUPLICATE_ID", key(d))
    }
    for (const [k, d] of registry) if (!defs.some((other) => key(other) === k)) defs.push(d)
    return freeze({ ...g, definitions: defs })
  }
  function checked(input: Graph) {
    const g = read(input)
    validateGraph(g, processors)
    return g
  }
  return {
    register(kind, processor) {
      return attempt(() => {
        if (kind === "composite" || processors.has(kind)) fail("DUPLICATE_KIND", kind)
        if (!kind || typeof processor?.validate !== "function" || typeof processor.compile !== "function")
          fail("UNKNOWN_KIND", kind)
        processors.set(kind, processor)
      })
    },
    define,
    extend: (base, child) => define({ ...child, extends: base }),
    create: (graph) => attempt(() => createWorkspace(checked(graph), processors)),
    validate(graph) {
      const r = attempt(() => read(graph))
      return r.ok
        ? report(
            r.value,
            processors,
            r.value.instances.map((i) => i.instanceId),
          )
        : { ok: false, issues: r.issues, affectedIds: [] }
    },
    compile: (graph) => attempt(() => compileGraph(read(graph), processors)),
    serialize: (graph) => attempt(() => encode(checked(graph))),
    deserialize: (json) => attempt(() => checked(JSON.parse(json))),
  }
}
