import { compilePerformance } from "../../behavior/animation/performance"
import type { CharacterPerformance } from "../../behavior/animation/performance"
import { scheduleSchema } from "../../behavior/behavior-schema"

export function listCompatibleVariants(
  p: CharacterPerformance,
  slot: string,
  startTicks: number,
  durationTicks: number,
) {
  p.actor.check()
  const choices = p.actor.definition.variants.filter((v) => v.slotId === slot)
  if (!choices.length) throw Error("UNKNOWN_SLOT " + slot)
  return choices.map(({ id, revision }) => {
    const value = { id, revision }
    try {
      const changes = [...p.schedule.changes, { id: "candidate", slot, startTicks, durationTicks, value }]
      const schedule = scheduleSchema.parse({ ...p.schedule, changes })
      if (startTicks + durationTicks > schedule.durationTicks) throw Error("INVALID_INTERVAL")
      compilePerformance(p.actor, schedule, p.drive).dispose()
      return { value, compatible: true }
    } catch (e) {
      return { value, compatible: false, reason: String(e) }
    }
  })
}
