import type { Graph } from "../core/lego-contract"

export function subtree(graph: Graph, rootId: string) {
  const children = new Map<string, string[]>()
  for (const node of graph.instances) {
    if (node.parentId === null) continue
    const ids = children.get(node.parentId) ?? []
    ids.push(node.instanceId)
    children.set(node.parentId, ids)
  }
  const branch = new Set([rootId])
  for (const id of branch) for (const child of children.get(id) ?? []) branch.add(child)
  return branch
}
