import { registerPerformance } from "../behavior/blocks/performance-block"
import { freeze } from "../core/compiler/immutable"
import { buildRigGraph, createRigCore } from "../rig/blocks/rig-graph"
import { buildSkinGraph, registerSkinBlocks } from "../appearance/skin/skin-graph"
import type { Graph } from "../lego/core/lego-contract"
import type { CharacterDefinition, InstanceData } from "./character-schema"
import type { Schedule } from "./behavior/behavior-schema"

export function createCharacterCore() {
  const core = createRigCore()
  registerSkinBlocks(core)
  registerPerformance(core)
  return core
}

const templates = new WeakMap<CharacterDefinition, Graph>()

export function buildCharacterGraph(
  definition: CharacterDefinition,
  overrides: InstanceData["slots"] = {},
  changes: Schedule["changes"] = [],
): Graph {
  const reusable = Object.isFrozen(definition) && !changes.length && !Object.keys(overrides).length
  const template = reusable && templates.get(definition)
  if (template) return template
  const rig = buildRigGraph(definition)
  const initial = new Map(definition.slots.map((slot) => [slot.id, slot.initial]))
  for (const [name, value] of Object.entries(overrides)) {
    if (!initial.has(name)) throw Error("UNKNOWN_SLOT " + name)
    initial.set(name, value)
  }
  const skin = buildSkinGraph(initial, changes)
  const graph = freeze({
    ...rig,
    definitions: [...rig.definitions, ...skin.definitions],
    instances: [...rig.instances, ...skin.instances],
    edges: [...rig.edges, ...skin.edges],
  })
  if (reusable) templates.set(definition, graph)
  return graph
}
