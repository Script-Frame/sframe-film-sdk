// Camera axes in rig units. A stride has two halves, each with one planted foot.
const ease = (phase: number) => (1 - Math.cos(Math.PI * phase)) / 2
export type Stride = { maxStrideX: number; maxStrideY: number; fullLiftX: number }

export function stepAt(phase: number, gestures: Readonly<Record<string, number>>, stride: Stride) {
  const { move_x: dx, move_y: dy, step_lift: height } = gestures
  const { maxStrideX, maxStrideY, fullLiftX } = stride
  if (![phase, dx, dy, height].every(Number.isFinite) || height < 0 ||
      ![maxStrideX, maxStrideY, fullLiftX].every(value => Number.isFinite(value) && value > 0))
    throw Error("Invalid step parameters")
  const count = Math.max(1, Math.ceil(Math.abs(dx) / maxStrideX), Math.ceil(Math.abs(dy) / maxStrideY))
  const step = Math.max(0, Math.min(phase, 1)) * count
  const index = Math.min(Math.floor(step), count - 1)
  const progress = step - index
  const root = ease(progress)
  const travel = (index + root) / count
  const lift = height * Math.min(1, Math.hypot(dx / fullLiftX, dy / maxStrideY) / count)

  // Both feet touch the ground briefly while weight passes to the leading leg.
  const swingFraction = .46
  function foot(leading: boolean) {
    const start = leading ? 0 : 1 - swingFraction
    const swing = Math.max(0, Math.min(1, (progress - start) / swingFraction))
    const offset = (ease(swing) - root) / count
    return { x: dx * offset, y: dy * offset - lift * Math.sin(Math.PI * swing) ** 2 }
  }

  const leftLeads = dx === 0 ? index % 2 === 0 : dx > 0
  const bob = -lift * .14 * Math.sin(2 * Math.PI * progress) ** 2
  return { x: dx * travel, y: dy * travel, bob, left: foot(leftLeads), right: foot(!leftLeads) }
}
