import { fail } from "../core/result"

// Mutate history only after the caller validates and publishes its candidate.
export function createRevisionHistory<T>(undo: T[] = [], redo: T[] = []) {
  function move<R>(current: T, from: T[], to: T[], publish: (candidate: T) => R) {
    if (!from.length) return fail("EMPTY_HISTORY")
    const result = publish(from[from.length - 1])
    from.pop()
    to.push(current)
    return result
  }
  return {
    commit<R>(current: T, publish: () => R) {
      const result = publish()
      undo.push(current)
      redo.length = 0
      return result
    },
    undo: <R>(current: T, publish: (candidate: T) => R) => move(current, undo, redo, publish),
    redo: <R>(current: T, publish: (candidate: T) => R) => move(current, redo, undo, publish),
    snapshot: <S>(encode: (state: T) => S) => ({ undo: undo.map(encode), redo: redo.map(encode) }),
  }
}
