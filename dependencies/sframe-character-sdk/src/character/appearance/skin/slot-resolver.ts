import type { CompiledGraph, InputValues } from "../../../lego/core/lego-contract"
import { unwrap } from "../../../lego/core/result"
import { getVariantKey } from "./slot"
import type { SlotReference } from "./slot"
import type { CharacterDefinition, InstanceData } from "../../character-schema"
import type { Schedule } from "../../behavior/behavior-schema"

export function createSlotResolver(d: CharacterDefinition, instance: InstanceData) {
  const variants = new Map(d.variants.map((v) => [getVariantKey(v), v]))
  const available = new Set(d.slots.map((s) => s.id))
  const anchors = new Set(d.anchors.map((a) => a.id))
  function lookup(slot: string, value: SlotReference) {
    const v = variants.get(getVariantKey(value))
    if (!available.has(slot) || !v || v.slotId !== slot)
      throw Error("UNKNOWN_VARIANT " + slot + " " + getVariantKey(value))
    for (const key of v.requiredAnchors)
      if (!anchors.has(key)) throw Error("MISSING_ANCHOR " + key + " " + slot)
    return v
  }
  const initial = new Map(d.slots.map((s) => [s.id, lookup(s.id, s.initial)]))
  for (const [slot, value] of Object.entries(instance.slots)) initial.set(slot, lookup(slot, value))
  function resolveSlots(tick: number, selected?: ReadonlyMap<string, SlotReference>) {
    const result = new Map(initial)
    if (selected) for (const [name, value] of selected) result.set(name, lookup(name, value))
    const ids = new Set(Array.from(result.values(), (v) => v.id))
    for (const v of result.values())
      for (const blocked of v.excludes)
        if (ids.has(blocked)) throw Error("SLOT_CONFLICT " + v.id + " " + blocked + " @" + tick)
    return result
  }
  function compileSlots({ changes, ticksPerSecond }: Schedule, program: CompiledGraph) {
    const edges = new Set([0])
    const until = new Map<string, number>()
    for (const c of [...changes].sort((a, b) => a.startTicks - b.startTicks)) {
      if ((until.get(c.slot) ?? 0) > c.startTicks) throw Error("SLOT_CONFLICT " + c.id + " @" + c.startTicks)
      lookup(c.slot, c.value)
      const end = c.startTicks + c.durationTicks
      until.set(c.slot, end)
      edges.add(c.startTicks)
      edges.add(end)
    }
    const evaluate = unwrap(program.plan([...initial.keys()].map((name) => "slot_" + name)))
    function sample(tick: number, overrides?: InstanceData["slots"]) {
      const inputs = new Map<string, InputValues>()
      for (const [name, value] of Object.entries(overrides ?? {})) {
        lookup(name, value)
        inputs.set("slot_" + name, { override: [value] })
      }
      const { outputs } = unwrap(evaluate({ tick, ticksPerSecond }, inputs))
      const selected = new Map<string, SlotReference>()
      for (const name of initial.keys())
        selected.set(name, outputs.get("slot_" + name)!.variant as SlotReference)
      return resolveSlots(tick, selected)
    }
    for (const t of edges) sample(t)
    return sample
  }
  return { validateInitial: () => resolveSlots(0), compileSlots }
}
