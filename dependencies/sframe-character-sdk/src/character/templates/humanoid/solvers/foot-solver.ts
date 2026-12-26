import type { HumanPose } from "../human-motion"
import type { sampleProfileView } from "../human-turn"
import type { HumanProportions } from "../../../appearance/morphology/human-proportions"

function mix(a: number, b: number, weight: number) {
  return a + (b - a) * weight
}

export const soleHeight = 8
export const pivots = { heel: -12, sole: 0, toe: 23 } as const

export function footTarget(
  p: HumanPose,
  foot: "left" | "right",
  hips: ReturnType<typeof sampleProfileView>,
  side: number,
  dimensions: Required<HumanProportions>,
  leg: number,
) {
  const sign = foot === "right" ? 1 : -1
  const { gaitWeight = 1, tuck = 0, support } = p
  const extension = sign > 0 ? (p.kick ?? 0) : 0
  const spread = 36 + (90 - p.height) * 0.9
  const step = Math.max(0, sign * p.stride) * Math.min(16, Math.abs(90 - p.height))
  const lift = p.jump * (sign > 0 ? 0.33 : 0.13)
  const target = p.gait?.[foot]
  const x = target ? mix(sign * spread, target.x, gaitWeight) : sign * spread
  const y = p.height - (target ? mix(step + lift, target.lift, gaitWeight) : step + lift)
  const ankleX = mix(mix(x, sign * 23, tuck) * dimensions.legLength, leg * 1.9, extension)
  const pivot = p.jump === 0 ? Math.max(0, sign * (p.response?.hipLag ?? 0) * hips.front) : 0
  const ankleY = mix(mix(y - 42 * pivot, 15, tuck) * dimensions.legLength, -0.4 * leg, extension)
  const roll = p.footRoll?.[foot] ?? 0
  if (!Number.isFinite(roll) || Math.abs(roll) >= Math.PI / 2) throw RangeError("INVALID_FOOT_ROLL")
  const angle = mix(roll - 0.004 * sign * p.jump, -0.36, extension)
  const pivotX = roll < 0 ? pivots.heel : pivots.toe
  const rollX = pivotX * (1 - Math.cos(roll)) + soleHeight * Math.sin(roll)
  const rollY = soleHeight * (1 - Math.cos(roll)) - pivotX * Math.sin(roll)
  const freeX = ankleX + rollX * (1 - extension)
  const freeY = ankleY + rollY * (1 - extension)
  if (support?.foot !== foot || support.weight === 0) return { x: freeX, y: freeY, angle }
  const anchor = pivots[support.pivot ?? "sole"]
  const pitch = support.angle ?? 0
  if (!Number.isFinite(anchor) || !Number.isFinite(pitch) || Math.abs(pitch) >= Math.PI / 2)
    throw RangeError("INVALID_FOOT_PIVOT")
  const direction = hips.unproject(Math.cos(pitch), Math.sin(pitch))
  const local = Math.atan2(direction.y, direction.x)
  const projectedX =
    side * (support.x - p.x) - hips.offset(false, sign) - anchor * Math.cos(pitch) + soleHeight * Math.sin(pitch)
  const projectedY = support.y - p.y - anchor * Math.sin(pitch) - soleHeight * Math.cos(pitch)
  const { x: dx, y: dy } = hips.unproject(projectedX, projectedY)
  if (Math.hypot(dx, dy) > 2 * leg) throw RangeError("UNREACHABLE_SUPPORT " + foot)
  return {
    x: mix(freeX, dx, support.weight),
    y: mix(freeY, dy, support.weight),
    angle: mix(angle, local, support.weight),
  }
}
