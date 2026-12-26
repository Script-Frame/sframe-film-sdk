import { buildCharacterGraph, createCharacterCore } from "../../character-graph"
import { createRigSampler } from "../../../rig/blocks/rig-graph"
import { unwrap } from "../../../lego/core/result"
import type { CharacterInstance } from "../../character-instance"
import { freeze } from "../../../core/compiler/immutable"
import type { FilmNode } from "../../../core/drawing/drawing-types"
import { scheduleSchema } from "../behavior-schema"
import { compileConstraints } from "../../rig/skeleton/pose-solver"
import { compileLayers } from "./layers"
import { addPerformance, createActionSampler } from "../../../behavior/blocks/performance-block"

let registry: ReturnType<typeof createCharacterCore> | undefined

export type PoseDriver = (tick: number, nodes: ReadonlyMap<string, FilmNode>) => void
export function compilePerformance(actor: CharacterInstance, input: unknown, drive?: PoseDriver) {
  actor.check()
  const schedule = freeze(scheduleSchema.parse(input))
  const layers = compileLayers(actor, schedule.layers)
  const constraints = compileConstraints(actor.definition, schedule.contacts)
  registry ??= createCharacterCore()
  const base = buildCharacterGraph(actor.definition, actor.instance.slots, schedule.changes)
  const graph = freeze(addPerformance(base, actor.definition, actor.instance.id, schedule))
  const program = unwrap(registry.compile(graph))
  try {
    const actions = createActionSampler(program, schedule.ticksPerSecond)
    const slots = actor.slots.compileSlots(schedule, program)
    const rig = createRigSampler(actor.definition, program)
    const dispose = actor.ownProgram(program)
    return { actor, schedule, graph, rig, slots, actions, layers, drive, constraints, dispose }
  } catch (error) {
    program.dispose()
    throw error
  }
}
export type CharacterPerformance = ReturnType<typeof compilePerformance>
