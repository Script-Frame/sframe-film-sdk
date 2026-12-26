import type { ScheduleInput } from "../behavior-schema"
import type { StateSpan } from "./state-machine"

type Actions = ScheduleInput["actions"]
export type StateActions = Readonly<Record<string, (span: StateSpan) => Actions>>

export function scheduleStateActions(spans: readonly StateSpan[], handlers: StateActions): Actions {
  const events: Actions = []
  for (const span of spans) {
    if (!Object.hasOwn(handlers, span.state)) throw Error("MISSING_STATE_HANDLER " + span.state)
    for (const event of handlers[span.state]({ ...span })) {
      if (event.startTicks < span.startTicks || event.startTicks + event.durationTicks > span.startTicks + span.durationTicks)
        throw Error("ACTION_OUTSIDE_STATE " + event.id)
      events.push(event)
    }
  }
  return events
}
