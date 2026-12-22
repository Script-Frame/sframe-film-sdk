import type { DrawItem, Matrix2D, SceneSnapshot, XY } from "../scene/types"
import { inverse, multiply, project } from "../core/math/math"

export type Rect = { x: number; y: number; width: number; height: number }
export function intersect(a: Rect, b: Rect): Rect {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y)
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  }
}

// Clip a convex polygon against the four edges of an axis-aligned viewport mask.
export function clipOutline(points: XY[], mask: Rect) {
  const { x, y, width, height } = mask
  for (const [axis, edge, sign] of [
    [0, x, 1],
    [0, x + width, -1],
    [1, y, 1],
    [1, y + height, -1],
  ] as const) {
    const next: XY[] = []
    let a = points[points.length - 1]
    for (const b of points) {
      const inside = (b[axis] - edge) * sign >= 0
      if ((a[axis] - edge) * sign >= 0 !== inside) {
        const t = (edge - a[axis]) / (b[axis] - a[axis])
        next.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])])
      }
      if (inside) next.push(b)
      a = b
    }
    points = next
  }
  return points
}

function viewTransform(frame: SceneSnapshot, item: DrawItem): Matrix2D {
  const [a, b, c, d, x, y] = item.view ?? frame.view
  const factor = item.node.parallax ?? 1
  return [a, b, c, d, x * factor, y * factor]
}

export function screenTransform(frame: SceneSnapshot, item: DrawItem) {
  return multiply(viewTransform(frame, item), item.world)
}

function corners({ x, y, width, height }: Rect): XY[] {
  return [
    [x, y],
    [x + width, y],
    [x + width, y + height],
    [x, y + height],
  ]
}

// Intersect in each ancestor's own coordinates, including rotated or reflected groups.
function clipToGroups(frame: SceneSnapshot, item: DrawItem, points?: XY[]): XY[] | undefined {
  if (!item.clips) return points
  const view = viewTransform(frame, item)
  for (const { world, rect } of item.clips) {
    const matrix = multiply(view, world)
    const local = inverse(matrix)
    const polygon = points
      ? clipOutline(
          points.map((p) => project(local, p)),
          rect,
        )
      : corners(rect)
    points = polygon.map((p) => project(matrix, p))
  }
  return points
}

export function screenMask(frame: SceneSnapshot, item: DrawItem) {
  return clipToGroups(frame, item, item.mask && corners(item.mask))
}

export function screenOutline(matrix: Matrix2D, points: XY[], frame: SceneSnapshot, item: DrawItem) {
  const outline = clipToGroups(
    frame,
    item,
    points.map((p) => project(matrix, p)),
  )!
  return item.mask ? clipOutline(outline, item.mask) : outline
}
