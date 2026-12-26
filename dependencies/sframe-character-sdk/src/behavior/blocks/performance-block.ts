import { z } from "zod"
import { registerBlock } from "../../lego/core/register-block"
import type { CompiledGraph, Graph, LegoCore } from "../../lego/core/lego-contract"
import { unwrap } from "../../lego/core/result"
import { definitionSchema, id } from "../../character/character-schema"
import type { CharacterDefinition } from "../../character/character-schema"
import { scheduleSchema } from "../../character/behavior/behavior-schema"
import type { Schedule } from "../../character/behavior/behavior-schema"
import { scheduleActions } from "../../character/behavior/actions/actions"

const channels = definitionSchema.pick({ controls: true, capabilities: true, visemes: true, chains: true })
const performanceType = "performance"
const version = "1.0.0"

export function registerPerformance(core: LegoCore) {
  registerBlock(
    core,
    {
      typeId: performanceType,
      kind: "behavior.performance",
      parameters: { actorId: { type: "string" }, channels: { type: "object" }, schedule: { type: "object" } },
      provides: {
        values: { type: "behavior.controls", version: 1 },
        writers: { type: "behavior.writers", version: 1 },
      },
    },
    (params) => {
      const schedule = scheduleSchema.parse(params.schedule)
      const evaluate = scheduleActions(
        channels.parse(params.channels),
        { id: id.parse(params.actorId) },
        schedule,
      )
      return {
        keyTicks: [...schedule.actions, ...schedule.cues].flatMap((event) => [
          event.startTicks,
          event.startTicks + event.durationTicks - 1,
        ]),
        evaluate({ tick, ticksPerSecond }) {
          if (ticksPerSecond !== schedule.ticksPerSecond || tick >= schedule.durationTicks)
            throw Error("INVALID_PERFORMANCE_TIME " + tick)
          const { values, writers } = evaluate(tick)
          return { values: Object.fromEntries(values), writers: Object.fromEntries(writers) }
        },
      }
    },
  )
}

export function addPerformance(
  graph: Graph,
  d: CharacterDefinition,
  actorId: string,
  schedule: Schedule,
): Graph {
  const { controls, capabilities, visemes, chains } = d
  return {
    ...graph,
    instances: [
      ...graph.instances,
      {
        instanceId: performanceType,
        typeId: performanceType,
        version,
        parentId: null,
        overrides: z
          .record(z.string(), z.json())
          .parse(
            JSON.parse(
              JSON.stringify({ actorId, channels: { controls, capabilities, visemes, chains }, schedule }),
            ),
          ),
      },
    ],
  }
}

export function createActionSampler(program: CompiledGraph, ticksPerSecond: number) {
  const evaluate = unwrap(program.plan([performanceType]))
  return (tick: number) => {
    const data = unwrap(evaluate({ tick, ticksPerSecond }, new Map())).outputs.get(performanceType)!
    return {
      values: new Map(Object.entries(data.values as Record<string, number>)),
      writers: new Map(Object.entries(data.writers as Record<string, string[]>)),
    }
  }
}
