import type { FilmNode, FilmKey } from "../types"
import { sampleTrack } from "../../core/evaluation/track-sampler"
import type { Component } from "./schema"
export function checkKeys(keys: readonly FilmKey[], duration: number) {
  if (keys.some((k, i) => k.tick > duration || (i > 0 && keys[i - 1].tick >= k.tick)))
    throw Error("Invalid key order or time")
}
function tint(a: string, b: string, t: number) {
  if (a.length !== 7) throw Error("Expected RGB morph colors")
  return (
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  )
}
export function compileMorph(
  m: Extract<Component, { kind: "morph" }>,
  prefix: string,
  source: Map<string, FilmNode>,
  duration: number,
) {
  checkKeys(m.weight, duration)
  if (m.weight.some((k) => k.value < 0 || k.value > 1)) throw Error("Invalid morph weight")
  const ids = new Set<string>()
  const landmarks = m.landmarks.map(({ target, to }) => {
    const id = prefix + "." + target,
      n = source.get(id)
    if (!n || ids.has(id) || !Object.keys(to).length) throw Error("Invalid morph target " + id)
    ids.add(id)
    if (to.fill && (!("fill" in n) || n.fill.length !== 7)) throw Error("Cannot tint " + id)
    return { id, to }
  })
  return (tick: number, nodes: Map<string, FilmNode>) => {
    const weight = sampleTrack({ keys: m.weight }, tick)
    if (weight < 0 || weight > 1) throw Error("Morph weight outside [0,1]")
    for (const { id, to } of landmarks) {
      const n = nodes.get(id)!
      for (const k of ["x", "y", "scaleX", "scaleY", "rotation", "opacity"] as const) {
        const dest = to[k]
        if (dest === undefined) continue
        const from = n[k] ?? (["scaleX", "scaleY", "opacity"].includes(k) ? 1 : 0)
        n[k] = from + (dest - from) * weight
      }
      if (to.fill && "fill" in n) n.fill = tint(n.fill, to.fill, weight)
    }
  }
}
