import { isValidTick } from "../../../core/validation/value-checks"

export interface StateMachine {
  initial: string
  states: Readonly<Record<string, readonly string[]>>
  transitions: readonly { at: number; to: string }[]
}

export interface StateSpan {
  state: string
  startTicks: number
  durationTicks: number
}

// Compile in timeline order so backward seeks have no dependence on previous frames.
export function compileStateMachine(machine: StateMachine, durationTicks: number): StateSpan[] {
  const { states, transitions, initial } = machine
  if (!isValidTick(durationTicks) || !durationTicks) throw Error("INVALID_STATE_DURATION")
  function checkState(name: string) {
    if (!name.trim() || !Object.hasOwn(states, name)) throw Error("UNKNOWN_STATE " + name)
  }
  checkState(initial)
  for (const [name, targets] of Object.entries(states)) {
    checkState(name)
    for (const target of targets) checkState(target)
  }
  const spans: StateSpan[] = []
  let state = initial
  let startTicks = 0
  for (const { at, to } of transitions) {
    if (!isValidTick(at) || at <= startTicks || at >= durationTicks) throw Error("INVALID_TRANSITION_TIME " + at)
    if (!states[state].includes(to)) throw Error("INVALID_TRANSITION " + state + " -> " + to)
    spans.push({ state, startTicks, durationTicks: at - startTicks })
    state = to
    startTicks = at
  }
  spans.push({ state, startTicks, durationTicks: durationTicks - startTicks })
  return spans
}
