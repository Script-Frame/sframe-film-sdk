import { subtree } from "../graph/subtree"
import type { Graph, Ref, Edge, Port, LegoBlock, Result } from "../core/lego-contract"
import { attempt, fail } from "../core/result"
import { indexBy } from "../core/registry"
import { key } from "../serialization/graph-codec"

// Collapse an ownership subtree. Keep external edge IDs and expose only the boundary.
export function groupBlocks(graph: Graph, rootId: string, ref: Ref): Result<Graph> {
  return attempt(() => {
    const nodes = indexBy(graph.instances, (i) => i.instanceId)
    const defs = indexBy(graph.definitions, key)
    if (defs.has(key(ref))) return fail("DUPLICATE_ID", key(ref))
    const root = nodes.get(rootId) ?? fail("UNKNOWN_INSTANCE", rootId)
    const group = subtree(graph, rootId)
    const requires: Record<string, Port> = Object.create(null),
      provides: Record<string, Port> = Object.create(null)
    const bindings: { from: string; to: string }[] = []
    const edges: Edge[] = []
    for (const e of graph.edges) {
      const inside = group.has(e.from.instanceId),
        target = group.has(e.to.instanceId)
      const from = e.from.instanceId + "." + e.from.port,
        to = e.to.instanceId + "." + e.to.port
      if (inside && target) {
        bindings.push({ from, to })
        continue
      }
      if (!inside && !target) {
        edges.push(e)
        continue
      }
      const side = inside ? "from" : "to",
        endpoint = e[side]
      const definition = defs.get(key(nodes.get(endpoint.instanceId)!))
      const port = definition?.[inside ? "provides" : "requires"]?.[endpoint.port]
      if (!port) return fail("UNKNOWN_PORT", endpoint.instanceId, endpoint.port)
      const name = e.id
      if (inside) {
        provides[name] = { ...port, min: 0 }
        bindings.push({ from, to: "self." + name })
      } else {
        requires[name] = { ...port, min: 1, max: 1 }
        bindings.push({ from: "self." + name, to })
      }
      edges.push({ ...e, [side]: { instanceId: rootId, port: name } })
    }
    const composite: LegoBlock = {
      ...ref,
      kind: "composite",
      requires,
      provides,
      bindings,
      children: graph.instances.filter((i) => group.has(i.instanceId)).map(({ parentId, ...child }) => child),
    }
    return {
      ...graph,
      definitions: [...graph.definitions, composite],
      edges,
      instances: [
        ...graph.instances.filter((i) => !group.has(i.instanceId)),
        { ...ref, instanceId: rootId, parentId: root.parentId },
      ],
    }
  })
}
