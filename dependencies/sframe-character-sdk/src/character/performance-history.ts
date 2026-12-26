import { createRevisionHistory } from "../lego/graph/revision-history"
import { canonical } from "../lego/serialization/graph-codec"
import { compilePerformance } from "./behavior/animation/performance"
import { planCharacterEdit } from "./character-edit"

// One independent immutable history per placement. The host owns persistence.
export function createPerformanceHistory(initial: ReturnType<typeof compilePerformance>, saved?: string) {
  let current = initial
  const undo: (typeof initial)[] = [],
    redo: (typeof initial)[] = []
  const identity = () =>
    canonical([initial.actor.definition, initial.actor.instance, initial.schedule, initial.graph])
  if (saved !== undefined) {
    const data = JSON.parse(saved)
    if (
      data?.format !== "sframe-performance-history" ||
      data.version !== 1 ||
      data.identity !== identity() ||
      !Array.isArray(data.undo) ||
      !Array.isArray(data.redo)
    )
      throw Error("STALE_HISTORY")
    const restored: (typeof initial)[] = []
    function restore(schedule: unknown) {
      const performance = compilePerformance(initial.actor, schedule, initial.drive)
      restored.push(performance)
      return performance
    }
    try {
      current = restore(data.current)
      for (const entry of data.undo) undo.push(restore(entry))
      for (const entry of data.redo) redo.push(restore(entry))
    } catch (error) {
      for (const performance of restored) performance.dispose()
      throw error
    }
  }
  const revisions = createRevisionHistory(undo, redo)
  function move(direction: "undo" | "redo") {
    current.actor.check()
    return revisions[direction](current, (next) => {
      current = next
      return current
    })
  }
  return {
    read: () => current,
    serialize() {
      current.actor.check()
      return JSON.stringify({
        format: "sframe-performance-history",
        version: 1,
        identity: identity(),
        current: current.schedule,
        ...revisions.snapshot((p) => p.schedule),
      })
    },
    apply(
      expected: typeof initial,
      selection: Parameters<typeof planCharacterEdit>[1],
      changes: Parameters<typeof planCharacterEdit>[2],
    ) {
      if (current !== expected || !changes.length) throw Error("STALE_EDIT")
      return revisions.commit(current, () => {
        current = planCharacterEdit(current, selection, changes).after
        return current
      })
    },
    undo: () => move("undo"),
    redo: () => move("redo"),
  }
}
