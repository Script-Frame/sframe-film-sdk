import { createRevisionHistory } from "./revision-history"
import { verifyRetarget } from "./retarget"
import type {
  Workspace,
  Retarget,
  Graph,
  EditTransaction,
  Processor,
  Instance,
  Edge,
  Report,
  Change,
  Inspection,
  TransformPolicy,
} from "../core/lego-contract"
import { attempt, fail, unwrap } from "../core/result"
import { parameters, resolveDefinitions } from "../core/registry"
import { validateGraph } from "../validation/validate-graph"
import { compileGraph } from "../composition/compiler"
import { parseGraph } from "../serialization/graph-codec"
import { freeze } from "../../core/compiler/immutable"

import { subtree } from "./subtree"
function instance(g: Graph, id: string) {
  return g.instances.find((i) => i.instanceId === id) ?? fail("UNKNOWN_INSTANCE", id)
}
function inspect(g: Graph, id: string, processors: ReadonlyMap<string, Processor>): Inspection {
  const i = instance(g, id)
  const definition = resolveDefinitions(g.definitions, processors)(i)
  const connections = g.edges.filter((e) => e.from.instanceId === id || e.to.instanceId === id)
  return {
    instance: i,
    definition,
    resolved: parameters(definition, i.overrides),
    connections,
    dependents: connections.filter((e) => e.from.instanceId === id).map((e) => e.to.instanceId),
    children: g.instances.filter((i) => i.parentId === id).map((i) => i.instanceId),
  }
}
export function report(
  g: Graph,
  processors: ReadonlyMap<string, Processor>,
  affectedIds: readonly string[],
): Report {
  const result = attempt(() => validateGraph(g, processors))
  return { ok: result.ok, issues: result.ok ? [] : result.issues, affectedIds }
}
export function createWorkspace(initial: Graph, processors: ReadonlyMap<string, Processor>): Workspace {
  let current = freeze(initial)
  const revisions = createRevisionHistory<Graph>()
  function check(revision: number) {
    if (current.revision !== revision) fail("STALE_REVISION", String(revision), String(current.revision))
  }
  function publish(next: Graph, affectedIds: readonly string[], policies: readonly Retarget[] = []): Change {
    const candidate = freeze(parseGraph({ ...next, revision: current.revision + 1 }))
    const program = compileGraph(candidate, processors)
    try {
      verifyRetarget(current, program, processors, policies)
    } finally {
      program.dispose()
    }
    current = candidate
    return { revision: current.revision, affectedIds }
  }
  function history(revision: number, direction: "undo" | "redo") {
    return attempt(() => {
      check(revision)
      return revisions[direction](current, (next) =>
        publish(next, [...new Set([...current.instances, ...next.instances].map((i) => i.instanceId))]),
      )
    })
  }
  function begin(revision: number): EditTransaction {
    check(revision)
    let draft = current,
      closed = false
    const policies: Retarget[] = []
    const touched = new Set<string>()
    function open() {
      if (closed) fail("TRANSACTION_CLOSED")
    }
    function affected() {
      const ids = new Set(touched)
      for (const id of ids)
        for (const graph of [current, draft]) {
          for (const i of graph.instances) if (i.parentId === id) ids.add(i.instanceId)
          for (const edge of graph.edges) if (edge.from.instanceId === id) ids.add(edge.to.instanceId)
        }
      return [...ids].sort()
    }
    function mutate<T>(operation: (instances: Instance[], edges: Edge[]) => T) {
      return attempt(() => {
        open()
        const instances = [...draft.instances],
          edges = [...draft.edges]
        const value = operation(instances, edges)
        const next = parseGraph({ ...draft, instances, edges })
        validateGraph(next, processors, true)
        for (const i of [...draft.instances, ...instances])
          if (!draft.instances.includes(i) || !instances.includes(i)) touched.add(i.instanceId)
        for (const e of [...draft.edges, ...edges])
          if (!draft.edges.includes(e) || !edges.includes(e)) {
            touched.add(e.from.instanceId)
            touched.add(e.to.instanceId)
          }
        draft = freeze(next)
        return value
      })
    }
    function update(items: Instance[], id: string, patch: Partial<Instance>) {
      const old = instance(draft, id)
      items[items.indexOf(old)] = { ...old, ...patch }
    }
    function local(policy: TransformPolicy) {
      if (policy.preserve !== "local") fail("INVALID_TRANSFORM", policy.preserve)
    }
    return {
      add(block) {
        return mutate((items) => {
          items.push(block)
          return block.instanceId
        })
      },
      connect(edge) {
        return mutate((_, edges) => {
          edges.push(edge)
        })
      },
      disconnect(id) {
        return mutate((_, edges) => {
          const index = edges.findIndex((e) => e.id === id)
          if (index < 0) fail("UNKNOWN_EDGE", id)
          edges.splice(index, 1)
        })
      },
      insert(spec, policy) {
        const result = mutate((items, edges) => {
          const edge = edges.find((e) => e.id === spec.edgeId) ?? fail("UNKNOWN_EDGE", spec.edgeId)
          const target = instance(draft, edge.to.instanceId)
          const patch: Partial<Instance> =
            target.parentId === edge.from.instanceId ? { parentId: spec.block.instanceId } : {}
          if (policy.preserve !== "local") {
            const child = inspect(draft, edge.to.instanceId, processors)
            const inserted = resolveDefinitions(draft.definitions, processors)(spec.block)
            const transform = processors.get(child.definition.kind)?.insertBefore
            if (!transform) return fail("INVALID_TRANSFORM", child.instance.instanceId)
            const changes = unwrap(
              transform({
                child: child.resolved,
                inserted: parameters(inserted, spec.block.overrides),
                policy,
              }),
            )
            patch.overrides = { ...child.instance.overrides, ...changes }
          }
          if (Object.keys(patch).length) update(items, target.instanceId, patch)
          const instanceId = spec.block.instanceId
          items.push(spec.block)
          edges.splice(
            edges.indexOf(edge),
            1,
            { ...edge, to: { instanceId, port: spec.input } },
            { id: spec.nextEdgeId, from: { instanceId, port: spec.output }, to: edge.to },
          )
          return instanceId
        })
        if (result.ok && policy.preserve === "animation") policies.push({ ...policy.retarget })
        return result
      },
      replace(id, next, map) {
        return mutate((items, edges) => {
          update(items, id, { typeId: next.typeId, version: next.version })
          for (const [index, e] of edges.entries())
            for (const side of ["from", "to"] as const) {
              const p = e[side]
              if (p.instanceId === id && Object.hasOwn(map, p.port))
                edges[index] = { ...edges[index], [side]: { instanceId: id, port: map[p.port] } }
            }
        })
      },
      move(id, parentId, policy) {
        return mutate((items) => {
          local(policy)
          update(items, id, { parentId })
        })
      },
      remove(id, mode) {
        return mutate((items, edges) => {
          instance(draft, id)
          const branch = subtree(draft, id)
          if (mode !== "subtree" && branch.size > 1) fail("DEPENDENTS_EXIST", id)
          for (const e of [...edges]) {
            const a = branch.has(e.from.instanceId),
              b = branch.has(e.to.instanceId)
            if (a !== b) fail("DEPENDENTS_EXIST", id, e.id)
            if (a) edges.splice(edges.indexOf(e), 1)
          }
          for (const i of [...items]) if (branch.has(i.instanceId)) items.splice(items.indexOf(i), 1)
        })
      },
      clone(id, parentId, newId) {
        return mutate((items, edges) => {
          instance(draft, id)
          const mapping = new Map([...subtree(draft, id)].map((k) => [k, id === k ? newId : newId + "_" + k]))
          for (const [key, instanceId] of mapping) {
            const i = instance(draft, key)
            items.push({ ...i, instanceId, parentId: key === id ? parentId : mapping.get(i.parentId!)! })
          }
          for (const e of draft.edges)
            if (mapping.has(e.from.instanceId) && mapping.has(e.to.instanceId))
              edges.push({
                id: newId + "_" + e.id,
                from: { ...e.from, instanceId: mapping.get(e.from.instanceId)! },
                to: { ...e.to, instanceId: mapping.get(e.to.instanceId)! },
              })
          return mapping
        })
      },
      override(id, values) {
        return mutate((items) =>
          update(items, id, { overrides: { ...instance(draft, id).overrides, ...values } }),
        )
      },
      reset(id, keys) {
        return mutate((items) => {
          const { definition } = inspect(draft, id, processors)
          const overrides = { ...instance(draft, id).overrides }
          for (const k of keys) {
            if (!Object.hasOwn(definition.parameters ?? {}, k)) fail("UNKNOWN_PARAMETER", k)
            delete overrides[k]
          }
          update(items, id, { overrides })
        })
      },
      inspect(id) {
        return attempt(() => {
          open()
          return inspect(draft, id, processors)
        })
      },
      validate() {
        return closed
          ? {
              ok: false,
              issues: [{ code: "TRANSACTION_CLOSED", message: "Closed", relatedIds: [] }],
              affectedIds: [],
            }
          : report(draft, processors, affected())
      },
      commit() {
        return attempt(() => {
          open()
          check(revision)
          const change = revisions.commit(current, () => publish(draft, affected(), policies))
          closed = true
          return change
        })
      },
      cancel() {
        closed = true
      },
    }
  }
  return {
    snapshot: () => current,
    inspect: (id) => attempt(() => inspect(current, id, processors)),
    beginEdit: (r) => attempt(() => begin(r)),
    undo: (r) => history(r, "undo"),
    redo: (r) => history(r, "redo"),
  }
}
