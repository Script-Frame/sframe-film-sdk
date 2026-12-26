import type { FilmNode } from "../../../core/drawing/drawing-types"
type Offset = Partial<Record<"x" | "y" | "rotation" | "scaleX" | "scaleY" | "opacity" | "zIndex", number>>
type View = { angle: number; parts: Record<string, Offset> }

// Apply once to fresh sampled nodes. Offsets are additive, scales and opacity multiplicative.
export function compileViews(input: readonly View[]) {
  const views = input
    .map((v) => ({ angle: v.angle, parts: new Map(Object.entries(v.parts).map(([k, p]) => [k, { ...p }])) }))
    .sort((a, b) => a.angle - b.angle)
  if (!views.length || !views[0].parts.size) throw Error("EMPTY_VIEWS")
  const ids = [...views[0].parts.keys()]
  for (const [i, v] of views.entries()) {
    if (!Number.isFinite(v.angle) || v.angle === views[i - 1]?.angle || v.parts.size !== ids.length)
      throw Error("INVALID_VIEW")
    for (const id of ids) {
      const p = v.parts.get(id)
      if (
        !p ||
        !Object.values(p).every(Number.isFinite) ||
        Object.keys(p).some(
          (key) => !["x", "y", "rotation", "scaleX", "scaleY", "opacity", "zIndex"].includes(key),
        ) ||
        (p.scaleX ?? 1) <= 0 ||
        (p.scaleY ?? 1) <= 0 ||
        (p.opacity ?? 1) < 0 ||
        (p.opacity ?? 1) > 1 ||
        !Number.isInteger(p.zIndex ?? 0)
      )
        throw Error("INVALID_VIEW_PART " + id)
    }
  }
  return (angle: number, nodes: ReadonlyMap<string, FilmNode>, prefix = "") => {
    if (!Number.isFinite(angle) || angle < views[0].angle || angle > views.at(-1)!.angle)
      throw RangeError("VIEW_RANGE")
    const i = views.findIndex((v) => v.angle >= angle),
      a = views[Math.max(0, i - 1)],
      b = views[i],
      u = i ? (angle - a.angle) / (b.angle - a.angle) : 0
    for (const id of ids) {
      const node = nodes.get(prefix + id)
      if (!node) throw Error("MISSING_VIEW_PART " + prefix + id)
      const from = a.parts.get(id)!,
        to = b.parts.get(id)!
      for (const key of ["x", "y", "rotation"] as const)
        node[key] = (node[key] ?? 0) + (from[key] ?? 0) * (1 - u) + (to[key] ?? 0) * u
      for (const key of ["scaleX", "scaleY", "opacity"] as const)
        node[key] = (node[key] ?? 1) * ((from[key] ?? 1) * (1 - u) + (to[key] ?? 1) * u)
      node.zIndex = (node.zIndex ?? 0) + ((u < 0.5 ? from : to).zIndex ?? 0)
    }
  }
}
