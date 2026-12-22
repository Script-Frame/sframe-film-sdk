// A full cycle alternates the supporting foot twice. Travel is measured in design pixels.
export function sampleGait(mode: "walk" | "run", distance: number) {
  if (!Number.isFinite(distance) || (mode !== "walk" && mode !== "run")) throw RangeError("INVALID_GAIT")
  const running = mode === "run"
  const cycle = running ? 180 : 112
  const phase = (distance / cycle) * 2 * Math.PI
  const support = running ? 0.38 : 0.5
  function foot(offset: number) {
    const progress = distance / cycle + offset
    const fraction = progress - Math.floor(progress)
    if (fraction < support) {
      const stance = fraction / support
      const phase = stance < 0.18 ? "heel" : stance < 0.42 ? "load" : stance < 0.72 ? "stance" : "push"
      const toe = Math.max(0, (stance - 0.72) / 0.28)
      const heel = Math.max(0, 1 - stance / 0.18)
      return { x: cycle * (support / 2 - fraction), lift: 0, phase, roll: 0.28 * toe * toe - 0.16 * heel * heel }
    }
    const u = (fraction - support) / (1 - support)
    return {
      phase: "swing",
      roll: 0.28 * (1 - u) - 0.16 * u + 0.17 * Math.sin(2 * Math.PI * u),
      // Match the planted velocity at toe-off and touchdown.
      x: cycle * (u * u * (3 - 2 * u) - (1 - support) * u - support / 2),
      lift: (running ? 34 : 18) * Math.sin(Math.PI * u) ** 2,
    }
  }
  const right = foot(0)
  const left = foot(0.5)
  return {
    right,
    left,
    stride: Math.sin(phase),
    height: (running ? 72 : 83) + 4 * Math.cos(2 * phase),
    jump: running ? Math.min(right.lift, left.lift) : 0,
    lean: running ? 0.37 : 0.09,
  }
}

export function jumpHeight(progress: number, peak: number) {
  if (!(progress >= 0 && progress <= 1 && Number.isFinite(peak) && peak >= 0)) throw RangeError("INVALID_JUMP")
  return 4 * progress * (1 - progress) * peak
}

export interface JumpTiming {
  prepare: number
  takeoff: number
  land: number
  settle: number
  peak: number
  crouch: number
}

// Height above the floor and knee compression are separate so the sole stays planted.
export function sampleJump(seconds: number, timing: JumpTiming) {
  const { prepare, takeoff, land, settle, peak, crouch } = timing
  if (
    ![seconds, prepare, takeoff, land, settle, peak, crouch].every(Number.isFinite) ||
    !(prepare < takeoff && takeoff < land && land < settle) ||
    peak < 0 ||
    crouch < 0
  )
    throw RangeError("INVALID_JUMP_TIMING")
  const progress = Math.min(1, Math.max(0, (seconds - takeoff) / (land - takeoff)))
  const airborne = seconds > takeoff && seconds < land
  let compression = 0
  if (seconds > prepare && seconds < takeoff) {
    const u = (seconds - prepare) / (takeoff - prepare)
    compression = crouch * 6.75 * u * u * (1 - u)
  } else if (seconds > land && seconds < settle) {
    const u = (seconds - land) / (settle - land)
    compression = crouch * 6.75 * u * (1 - u) ** 2
  }
  return { progress, airborne, compression, jump: jumpHeight(progress, peak) }
}
