import type { Matrix2D, XY } from "../../core/drawing/drawing-types"
import { identity, inverse, multiply, project, transform } from "../../core/math/math"

type Canvas = Pick<CanvasRenderingContext2D, "save" | "restore" | "transform">
type Hit = (id: string, outline: XY[]) => void
type Bounds = [number, number, number, number]

// Draw in rig coordinates. A host camera may already be applied to the canvas.
export function drawCanvasRig(canvas: Canvas, actorId: string, matrices: ReadonlyMap<string, Matrix2D>,
  hit: Hit, paint: (drawing: {
    at(id: string, draw: () => void): void
    group(x: number, y: number, scale: number, rotation: number, draw: () => void): void
    part(key: string, bounds: Bounds): void
  }) => void) {
  let current = identity
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  function within(local: Matrix2D, world: Matrix2D, draw: () => void) {
    const parent = current
    canvas.save()
    try {
      canvas.transform(...local)
      current = world
      draw()
    } finally {
      current = parent
      canvas.restore()
    }
  }
  function at(id: string, draw: () => void) {
    const world = matrices.get(id)
    if (!world) throw Error("Unknown drawing joint " + id)
    within(current === identity ? world : multiply(inverse(current), world), world, draw)
  }
  function group(x: number, y: number, scale: number, rotation: number, draw: () => void) {
    const local = transform({ x, y, scaleX: scale, scaleY: scale, rotation })
    within(local, multiply(current, local), draw)
  }
  function part(key: string, [x, y, width, height]: Bounds) {
    const corners: XY[] = [[x,y], [x+width,y], [x+width,y+height], [x,y+height]]
    const outline = corners.map(point => project(current, point))
    for (const [u,v] of outline) {
      left = Math.min(left,u)
      top = Math.min(top,v)
      right = Math.max(right,u)
      bottom = Math.max(bottom,v)
    }
    hit(actorId + "." + key, outline)
  }
  paint({ at, group, part })
  if (left <= right) hit(actorId, [[left,top], [right,top], [right,bottom], [left,bottom]])
}
