import { scheduleStateActions } from "./state-machine/state-actions"
import type { StateActions } from "./state-machine/state-actions"
import type { CharacterInstance } from "../character-instance"
import type { ScheduleInput } from "./behavior-schema"
import { compilePerformance } from "./animation/performance"
import type { PoseDriver } from "./animation/performance"
import { compileStateMachine } from "./state-machine/state-machine"
import type { StateMachine } from "./state-machine/state-machine"

export type CharacterClock = Pick<ScheduleInput, "durationTicks" | "ticksPerSecond">
type Actions = ScheduleInput["actions"]
export interface Behavior {
  animations?: PoseDriver
  actions?: Actions
  expressions?: Actions
  emotions?: StateActions
  stateActions?: StateActions
  stateMachine?: StateMachine
  lipSync?: ScheduleInput["cues"]
  contacts?: ScheduleInput["contacts"]
  layers?: ScheduleInput["layers"]
  changes?: ScheduleInput["changes"]
}

export function compileBehavior(actor: CharacterInstance, clock: CharacterClock, behavior: Behavior) {
  const { emotions, stateActions, stateMachine, animations, actions = [], expressions = [], lipSync, contacts, layers, changes } = behavior
  const events = [...actions, ...expressions]
  if (!stateMachine && (emotions || stateActions)) throw Error("MISSING_STATE_MACHINE")
  if (stateMachine) {
    const spans = compileStateMachine(stateMachine, clock.durationTicks)
    if (stateActions) events.push(...scheduleStateActions(spans, stateActions))
    if (emotions) events.push(...scheduleStateActions(spans, emotions))
  }
  return compilePerformance(actor, { ...clock, actions: events, cues: lipSync, contacts, layers, changes }, animations)
}
