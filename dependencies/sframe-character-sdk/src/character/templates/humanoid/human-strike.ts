export interface StrikeTiming {
  prepare: number
  contact: number
  recover: number
}

// Independent wind-up and recovery durations, with zero velocity at contact.
export function strikeWeight(time: number, { prepare, contact, recover }: StrikeTiming) {
  if (![time, prepare, contact, recover].every(Number.isFinite) || !(prepare < contact && contact < recover))
    throw RangeError("INVALID_STRIKE_TIMING")
  if (time <= prepare || time >= recover) return 0
  const u = time < contact ? (time - prepare) / (contact - prepare) : (recover - time) / (recover - contact)
  return u * u * (3 - 2 * u)
}

// Peak times advance along the kinetic chain. No state is integrated across frames.
export function sampleStrike(time: number, timing: StrikeTiming, power = 1) {
  if (!Number.isFinite(power) || power < 0 || power > 1) throw RangeError("INVALID_STRIKE_POWER")
  const { prepare, contact, recover } = timing
  const wrist = strikeWeight(time, timing) * power
  const load = (phase: number) =>
    strikeWeight(time, {
      prepare,
      contact: prepare + (contact - prepare) * phase,
      recover: contact,
    }) * power
  const recoil =
    strikeWeight(time, { prepare: contact, contact: contact + (recover - contact) * 0.25, recover }) * power
  const windup = load(0.25)
  const push = load(0.62)
  return {
    loadRight: 0.5 - 0.28 * windup + 0.36 * push + 0.18 * wrist - 0.22 * recoil,
    lean: -0.13 * windup + 0.19 * load(0.75) + 0.08 * wrist - 0.14 * recoil,
    shoulderLift: 6 * load(0.86) - 3 * recoil,
    reach: -12 * windup + 5 * load(0.93) - 11 * recoil,
    angle: -0.35 * windup - 0.31 * recoil,
    exertion: wrist,
  }
}

interface Blade {
  x: number
  y: number
  angle: number
  lengthScale: number
  side: 1 | -1
  length: number
}

function vector(blade: Blade) {
  const { x, y, side, angle, length, lengthScale } = blade
  if (
    ![x, y, angle, length, lengthScale].every(Number.isFinite) ||
    length <= 0 ||
    lengthScale < 0 ||
    Math.abs(side) !== 1
  )
    throw RangeError("INVALID_BLADE")
  return { x: side * length * lengthScale * Math.cos(angle), y: length * lengthScale * Math.sin(angle) }
}

// Finite segments only. Parallel blades do not define a unique point of impact.
export function bladeContact(a: Blade, b: Blade) {
  const u = vector(a),
    v = vector(b)
  const det = u.x * v.y - u.y * v.x
  if (Math.abs(det) < 1e-8) return null
  const dx = b.x - a.x,
    dy = b.y - a.y
  const t = (dx * v.y - dy * v.x) / det
  const s = (dx * u.y - dy * u.x) / det
  if (t < 0 || t > 1 || s < 0 || s > 1) return null
  return { x: a.x + t * u.x, y: a.y + t * u.y }
}
