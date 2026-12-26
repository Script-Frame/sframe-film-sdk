import type { XY } from "sframe-character-sdk/drawing-types"

export function smooth(t: number) {
  const u = Math.max(0, Math.min(1, t))
  return u * u * (3 - 2 * u)
}
export function mix(a: XY, b: XY, t: number): [number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}
// One foot stays planted through each half-stride. Both land on the final mark.
export function gait(from: XY, to: XY, progress: number, strides: number, running: boolean) {
  const phase = progress * strides
  const base = mix(from, to, progress)
  const feet = [0, 0.5].map((offset) => {
    const cycle = Math.floor(phase + offset),
      u = phase + offset - cycle
    const advance = (cycle - offset + smooth((u - 0.5) * 2)) / strides
    const [x, y] = mix(from, to, Math.max(0, Math.min(1, advance)))
    return [x, y - (u > 0.5 ? Math.sin((u - 0.5) * 2 * Math.PI) * (running ? 20 : 10) : 0)] as XY
  })
  return { base, feet, bob: Math.sin(phase * 4 * Math.PI) * (running ? 5 : 2) }
}
export function idle(seed: number, id: string, seconds: number) {
  let hash = seed
  for (const c of id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0
  const phase = (hash / 4294967296) * Math.PI * 2
  const t = seconds + phase
  const blink = t % (2.7 + phase * 0.18)
  return {
    breath: Math.sin(t * 2.4) * 1.7,
    blink: 1 - 0.96 * Math.max(0, 1 - Math.abs(blink - 0.09) / 0.09),
    sway: Math.sin(t * 1.45 + phase) * 0.035,
  }
}

export function armSocket(base: XY, upper: number, hand: "left" | "right"): XY {
  return [base[0] + (hand === "left" ? -1 : 1) * upper * 0.32, base[1]]
}
