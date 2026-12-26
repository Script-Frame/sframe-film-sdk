import { buildCharacterGraph } from "./character-graph"
import { createCharacterInstance } from "./character-instance"
import type { Graph } from "../lego/core/lego-contract"
import type { InstanceData } from "./character-schema"
import type { FilmAsset } from "../core/drawing/drawing-types"
import { freeze } from "../core/compiler/immutable"
import { compileCharacter } from "./character-definition"
import { assemblySchema, branchSchema } from "./character-schema"
import type { AssemblyInput, BranchInput, CharacterDefinition } from "./character-schema"

export type CharacterPart = Omit<BranchInput, "children"> & { children?: CharacterPart[] }
export type CharacterAssembly = Omit<AssemblyInput, "children"> & { children: CharacterPart[] }

export type CharacterSpawn = Pick<InstanceData, "id" | "x" | "y"> &
  Partial<Omit<InstanceData, "characterId" | "revision">>
export interface BoundCharacter {
  readonly graph: Graph
  readonly definition: CharacterDefinition
  readonly assets: readonly FilmAsset[]
  instantiate(instance: CharacterSpawn): ReturnType<typeof createCharacterInstance>
}

export function buildCharacterModel(
  input: CharacterAssembly,
  assets: readonly FilmAsset[] = [],
): BoundCharacter {
  const { children, ...metadata } = assemblySchema.parse(input)
  const rootId = metadata.id
  const parts: CharacterDefinition["parts"] = []
  const bones: CharacterDefinition["bones"] = [{ id: rootId, x: 0, y: 0, rotation: 0 }]
  const anchors: CharacterDefinition["anchors"] = []
  const slots: CharacterDefinition["slots"] = []
  const variants: CharacterDefinition["variants"] = []
  const seen = new Set([rootId])
  const stack: { value: unknown; parentId?: string }[] = children.map((value) => ({ value })).reverse()
  while (stack.length) {
    const { value, parentId } = stack.pop()!
    const { children, joint, anchors: sockets, appearance, ...part } = branchSchema.parse(value)
    const { id } = part
    if (seen.has(id)) throw Error("DUPLICATE_ID " + id)
    seen.add(id)
    parts.push({ ...part, parentId })
    bones.push({ id, x: 0, y: 0, rotation: 0, ...joint, parentId: joint.parentId ?? parentId ?? rootId })
    for (const socket of sockets) anchors.push({ ...socket, boneId: id })
    if (appearance) {
      slots.push({ id, initial: appearance.initial })
      for (const { nodes, ...option } of appearance.options) {
        const shapes = nodes.map((node) => {
          if (node.parentId !== undefined || node.objectId !== undefined)
            throw Error("EXPLICIT_NODE_BINDING " + id + "." + node.id)
          return { partId: id, node: { ...node, parentId: id } }
        })
        variants.push({ ...option, slotId: id, shapes })
      }
    }
    for (let i = children.length - 1; i >= 0; i--) stack.push({ value: children[i], parentId: id })
  }
  const definition = compileCharacter({
    ...metadata,
    schemaVersion: 1,
    space: "2d",
    rootId,
    parts,
    bones,
    anchors,
    slots,
    variants,
  })
  return bindCharacterDefinition(definition, assets)
}

export function bindCharacterDefinition(
  definition: CharacterDefinition,
  assets: readonly FilmAsset[],
): BoundCharacter {
  return {
    definition,
    graph: buildCharacterGraph(definition),
    assets: freeze([...assets]),
    instantiate(instance) {
      return createCharacterInstance(definition, {
        ...instance,
        characterId: definition.id,
        revision: definition.revision,
      })
    },
  }
}
