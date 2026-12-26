export const isActiveAt = (span: { startTicks: number; durationTicks: number }, tick: number) =>
  span.startTicks <= tick && tick < span.startTicks + span.durationTicks
