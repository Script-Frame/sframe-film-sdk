import type { CompiledGraph } from "../lego/core/lego-contract"
import { freeze } from "../core/compiler/immutable"
import type { FilmNode, FilmObject } from "../core/drawing/drawing-types"
import { instanceSchema } from "./character-schema"
import { layerOptionsSchema, playOptionsSchema } from "./behavior/behavior-schema"
import type { CharacterDefinition } from "./character-schema"
import type { LayerOptions, PlayOptions, Schedule } from "./behavior/behavior-schema"
import { createSlotResolver } from "./appearance/skin/slot-resolver"

export interface CharacterObject {
  readonly partId: string | undefined
  readonly id: string
  readonly label: string
  readonly parent: CharacterObject | undefined
  readonly children: readonly CharacterObject[]
  readonly actions: readonly string[]
  child(partId: string): CharacterObject
  layer(options: LayerOptions): Schedule["layers"][number]
  play(name: string, options: PlayOptions): Schedule["actions"][number]
  subtree(): ReadonlySet<string>
}

export function createCharacterInstance(d: CharacterDefinition, input: unknown) {
  const instance = freeze(instanceSchema.parse(input))
  if (instance.characterId !== d.id || instance.revision !== d.revision)
    throw Error("STALE_CHARACTER " + instance.id)
  const slots = createSlotResolver(d, instance)
  slots.validateInitial()
  const programs = new Set<CompiledGraph>()
  let disposed = false
  function check() {
    if (disposed) throw Error("Disposed instance " + instance.id)
  }
  const qualify = (id: string) => instance.id + "." + id
  const objects: FilmObject[] = [
    { id: instance.id, label: d.name, kind: "character", selectable: true, bindings: [] },
    ...d.parts.map((p) => ({
      id: qualify(p.id),
      label: p.name,
      kind: "part",
      parentId: p.parentId ? qualify(p.parentId) : instance.id,
      selectable: p.selectable,
      bindings: [],
    })),
  ]
  const objectIds = new Set(objects.map((object) => object.id))
  const children = new Map<string, string[]>()
  for (const object of objects) {
    if (!object.parentId) continue
    const group = children.get(object.parentId)
    if (group) group.push(object.id)
    else children.set(object.parentId, [object.id])
  }
  function subtree(objectId: string) {
    check()
    if (!objectIds.has(objectId)) throw Error("UNKNOWN_PART " + objectId)
    const result = new Set([objectId])
    for (const id of result) for (const child of children.get(id) ?? []) result.add(child)
    return result
  }
  const handles = new Map<string, CharacterObject>()
  function object(id: string): CharacterObject {
    check()
    const handle = handles.get(id)
    if (!handle) throw Error("UNKNOWN_PART " + id)
    return handle
  }
  const bindings = new Map<string, Map<string, string>>()
  for (const motion of d.capabilities) {
    if (!motion.binding) continue
    const target = qualify(motion.binding.partId)
    const actions = bindings.get(target) ?? new Map<string, string>()
    actions.set(motion.binding.name, motion.id)
    bindings.set(target, actions)
  }
  for (const { id, label, parentId } of objects) {
    const actions = bindings.get(id)
    handles.set(
      id,
      Object.freeze({
        id,
        partId: parentId ? id.slice(instance.id.length + 1) : undefined,
        label,
        get parent() {
          check()
          return parentId ? object(parentId) : undefined
        },
        get children() {
          check()
          return (children.get(id) ?? []).map(object)
        },
        get actions() {
          check()
          return [...(actions?.keys() ?? [])]
        },
        child(partId: string) {
          const child = object(qualify(partId))
          if (child.parent?.id !== id) throw Error("NOT_CHILD " + id + " " + partId)
          return child
        },
        layer(options: LayerOptions) {
          check()
          return { ...layerOptionsSchema.parse(options), objectId: id }
        },
        play(name: string, options: PlayOptions) {
          check()
          const capabilityId = actions?.get(name)
          if (!capabilityId) throw Error("UNKNOWN_PART_ACTION " + id + " " + name)
          return { ...playOptionsSchema.parse(options), objectId: id, capabilityId }
        },
        subtree: () => subtree(id),
      }),
    )
  }
  const root: FilmNode = {
    id: instance.id,
    kind: "group",
    sortingGroup: true,
    zIndex: instance.zIndex,
    x: instance.x,
    y: instance.y,
    rotation: instance.rotation,
    scaleX: instance.scaleX,
    scaleY: instance.scaleY,
  }
  const shapes = d.variants.flatMap((v) =>
    v.shapes.map(({ node, partId }) => ({
      variant: v,
      partId,
      boneId: node.parentId!,
      node: { ...node, id: qualify(node.id), objectId: qualify(partId), parentId: qualify(node.parentId!) },
    })),
  )
  return {
    definition: d,
    instance,
    objects,
    object,
    subtree,
    shapes,
    root,
    slots,
    check,
    qualify,
    ownProgram(program: CompiledGraph) {
      check()
      programs.add(program)
      return () => {
        if (programs.delete(program)) program.dispose()
      }
    },
    dispose() {
      disposed = true
      for (const program of programs) program.dispose()
      programs.clear()
    },
  }
}
export type CharacterInstance = ReturnType<typeof createCharacterInstance>
