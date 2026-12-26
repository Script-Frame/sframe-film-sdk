import { attempt, fail, unwrap } from "sframe-character-sdk/result"
import { indexBy } from "sframe-character-sdk/registry"
import { key } from "sframe-character-sdk/graph-codec"
import type {
  LegoCore,
  Result,
  Frame,
  Workspace,
  InputValues,
  SampleTime,
  Graph,
  CompiledGraph,
  Source,
} from "sframe-character-sdk/lego-contract"

function indexScene(graph: Graph) {
  const definitions = indexBy(graph.definitions, key)
  const nodes = indexBy(graph.instances, (i) => i.instanceId)
  const byId = new Map<string, { id: string; parentId: string | null; source?: Source; kind: string }>()
  for (const node of nodes.values()) {
    const definition = definitions.get(key(node))!
    byId.set(node.instanceId, {
      id: node.instanceId,
      parentId: node.parentId,
      source: definition.source,
      kind: definition.kind,
    })
  }
  return byId
}
export function createFilmPreview(core: LegoCore, workspace: Workspace) {
  let active: { program: CompiledGraph; objects: ReturnType<typeof indexScene> } | undefined
  let selected: string | undefined,
    closed = false
  return {
    select(id: string) {
      return attempt(() => {
        if (closed) return fail("DISPOSED")
        const target = active?.objects.get(id)
        if (!target) return fail("UNKNOWN_INSTANCE", id)
        selected = id
        return { ...target }
      })
    },
    sample(time: SampleTime, inputs: ReadonlyMap<string, InputValues>): Result<Frame & { selected?: string }> {
      return attempt(() => {
        if (closed) return fail("DISPOSED")
        const next = workspace.snapshot()
        if (active?.program.revision === next.revision)
          return { ...unwrap(active.program.sample(time, inputs)), selected }
        const objects = indexScene(next)
        const program = unwrap(core.compile(next))
        const result = program.sample(time, inputs)
        if (!result.ok) {
          program.dispose()
          return unwrap<never>(result)
        }
        const previous = active
        active = { program, objects }
        if (selected && !objects.has(selected)) selected = undefined
        previous?.program.dispose()
        return { ...result.value, selected }
      })
    },
    dispose() {
      if (closed) return
      closed = true
      active?.program.dispose()
      active = undefined
    },
  }
}
