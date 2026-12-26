import type { LegoCore, Graph, LegoBlock, Processor, Instance, Edge } from "../../lego/core/lego-contract"
import { unwrap, attempt, fail } from "../../lego/core/result"
import { isActiveAt } from "../../core/time-span"
import { ref } from "../../character/character-schema"
import type { Schedule } from "../../character/behavior/behavior-schema"

const variantPort = { type: "skin.variant", version: 1 }
const cue: LegoBlock = {
  kind: "behavior.skinCue",
  typeId: "skinCue",
  version: "1.0.0",
  parameters: {
    startTicks: { type: "number", min: 0 },
    durationTicks: { type: "number", min: 1 },
    value: { type: "object" },
  },
  provides: { variant: variantPort },
}
const slot: LegoBlock = {
  kind: "skin.slot",
  typeId: "skinSlot",
  version: "1.0.0",
  parameters: { initial: { type: "object" } },
  requires: { override: { ...variantPort, min: 0 }, changes: { ...variantPort, min: 0, max: "many" } },
  provides: { variant: variantPort },
}
const cueProcessor: Processor = {
  validate(_, p) {
    return Number.isSafeInteger(p.startTicks) && Number.isSafeInteger(p.durationTicks) && ref.safeParse(p.value).success
      ? []
      : [{ code: "INVALID_CUE", message: "Invalid variant or tick range", relatedIds: [] }]
  },
  compile(_, p) {
    const span = { startTicks: Number(p.startTicks), durationTicks: Number(p.durationTicks) }
    return {
      ok: true,
      value: {
        sample({ tick }) {
          return { ok: true, value: { variant: isActiveAt(span, tick) ? p.value : null } }
        },
        dispose() {},
      },
    }
  },
}
const slotProcessor: Processor = {
  validate(_, p) {
    return ref.safeParse(p.initial).success
      ? []
      : [{ code: "INVALID_VARIANT", message: "Invalid initial variant", relatedIds: [] }]
  },
  compile(_, p) {
    return {
      ok: true,
      value: {
        sample({ tick }, inputs) {
          return attempt(() => {
            const active = inputs.changes?.filter((v) => v !== null) ?? []
            if (active.length > 1) return fail("SLOT_CONFLICT", String(tick))
            return {
              variant: inputs.override
                ? ref.parse(inputs.override[0])
                : active.length
                  ? ref.parse(active[0])
                  : p.initial,
            }
          })
        },
        dispose() {},
      },
    }
  },
}
export function registerSkinBlocks(core: LegoCore) {
  for (const [block, processor] of [
    [cue, cueProcessor],
    [slot, slotProcessor],
  ] as const) {
    unwrap(core.register(block.kind, processor))
    unwrap(core.define(block))
  }
}
export function buildSkinGraph(
  initial: ReadonlyMap<string, { id: string; revision: number }>,
  changes: Schedule["changes"],
): Graph {
  const instances: Instance[] = [],
    edges: Edge[] = []
  for (const [name, { id, revision }] of initial)
    instances.push({
      instanceId: "slot_" + name,
      typeId: slot.typeId,
      version: slot.version,
      parentId: null,
      overrides: { initial: { id, revision } },
    })
  for (const { id, slot: name, startTicks, durationTicks, value } of changes) {
    const parentId = "slot_" + name,
      instanceId = "cue_" + id
    instances.push({
      instanceId,
      parentId,
      typeId: cue.typeId,
      version: cue.version,
      overrides: { startTicks, durationTicks, value },
    })
    edges.push({
      id: "bind_" + id,
      from: { instanceId, port: "variant" },
      to: { instanceId: parentId, port: "changes" },
    })
  }
  return { format: "sframe-lego", schemaVersion: 1, revision: 0, definitions: [slot, cue], instances, edges }
}
