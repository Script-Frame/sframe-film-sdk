import { blendRotation } from "../constraints/rotation"
import { solveArmAngles } from "./two-bone-ik"

export interface LimbControl {
  pole?: -1 | 1
  maxFlexion?: number
  fk?: { upper: number; bend: number; weight: number }
}

export interface LimbTarget {
  x: number
  y: number
  angle: number
}

function reachScale(distance: number, length: number) {
  const soft = length * 0.12
  const start = length * 2 - soft
  if (distance <= start) return 1
  return (start + soft * (1 - Math.exp(-(distance - start) / soft))) / distance
}

export function solveLimb(target: LimbTarget, length: number, bend: 1 | -1, control: LimbControl = {}, locked = false) {
  const { x, y, angle } = target
  const { pole = bend, maxFlexion = Math.PI, fk } = control
  if (
    ![1, -1].includes(pole) ||
    ![x, y, angle, length, maxFlexion].every(Number.isFinite) ||
    length <= 0 ||
    maxFlexion < 0 ||
    maxFlexion > Math.PI ||
    (fk !== undefined && (![fk.upper, fk.bend, fk.weight].every(Number.isFinite) || fk.weight < 0 || fk.weight > 1))
  )
    throw RangeError("INVALID_LIMB_CONTROL")
  const distance = Math.hypot(x, y)
  if (locked && (distance > length * 2 + 1e-7 || (fk && fk.weight > 0))) throw Error("UNREACHABLE_CONTACT")
  const ratio = locked ? 1 : reachScale(distance, length)
  const ik = solveArmAngles([x * ratio, y * ratio], length, length, pole)
  if (locked && Math.abs(ik.elbow) > maxFlexion + 1e-7) throw Error("CONTACT_EXCEEDS_LIMIT")
  const upper = fk ? blendRotation(ik.shoulder, fk.upper, fk.weight) : ik.shoulder
  const flexion = fk ? ik.elbow + (fk.bend - ik.elbow) * fk.weight : ik.elbow
  const lower = upper + Math.max(-maxFlexion, Math.min(maxFlexion, flexion))
  return {
    upper,
    lower,
    angle,
    x: length * (Math.cos(upper) + Math.cos(lower)),
    y: length * (Math.sin(upper) + Math.sin(lower)),
  }
}
