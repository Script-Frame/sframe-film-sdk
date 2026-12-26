import type { GeometryHit, ObjectIndex } from "sframe-sdk/contract"
import type { XY } from "sframe-character-sdk/drawing-types"

// Separating axes for convex outlines, including edge-only intersections.
function separated(a: readonly XY[], b: readonly XY[]) {
  return a.some(([x, y], i) => {
    const [u, v] = a[(i + 1) % a.length]
    const dot = ([px, py]: XY) => (px - x) * (v - y) - (py - y) * (u - x)
    const left = a.map(dot),
      right = b.map(dot)
    return Math.max(...left) < Math.min(...right) || Math.max(...right) < Math.min(...left)
  })
}

export function createIndex(
  entries: GeometryHit[],
  acceptsPoint?: (hit: GeometryHit, point: XY) => boolean,
): ObjectIndex {
  return {
    listGeometry: () => entries.slice().reverse(),
    query(shape) {
      const area = shape.type === "point" ? [shape.point] : shape.polygon
      const hits: GeometryHit[] = []
      const seen = new Set<string>()
      for (let i = entries.length - 1; i >= 0; i--) {
        const hit = entries[i]
        if (seen.has(hit.objectId) || separated(hit.outline, area) || separated(area, hit.outline)) continue
        if (shape.type === "point" && acceptsPoint && !acceptsPoint(hit, shape.point)) continue
        hits.push(hit)
        seen.add(hit.objectId)
      }
      return hits
    },
    dispose() {
      acceptsPoint = undefined
      entries.length = 0
    },
  }
}
