import { indexAtTick } from "./timeline-search"
import type { FilmTrack } from "../drawing/drawing-types"
function cubic(t: number, a: number, b: number) {
  return 3 * t * (1 - t) * ((1 - t) * a + t * b) + t * t * t
}
export function sampleTrack(track: Pick<FilmTrack, "keys">, shotTicks: number) {
  const i = indexAtTick(track.keys, shotTicks, (k) => k.tick)
  const left = track.keys[i],
    right = track.keys[i + 1]
  if (!left) throw Error("Empty track")
  if (!right || shotTicks <= left.tick || left.easing === "step") return left.value
  let u = (shotTicks - left.tick) / (right.tick - left.tick)
  if (left.easing === "easeInOut") u = u * u * (3 - 2 * u)
  if (typeof left.easing === "object") {
    const [a, b, c, d] = left.easing.bezier
    let lo = 0,
      hi = 1
    for (let n = 0; n < 24; n++) {
      const mid = (lo + hi) / 2
      if (cubic(mid, a, c) < u) lo = mid
      else hi = mid
    }
    u = cubic((lo + hi) / 2, b, d)
  }
  return left.value + (right.value - left.value) * u
}
