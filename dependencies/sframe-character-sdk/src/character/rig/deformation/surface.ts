import type { XY, Matrix2D } from "../../../core/drawing/drawing-types"
import { bindSkin } from "./mesh-binding"
import { inverse, multiply } from "../../../core/math/math"

type Face = readonly [number, number, number]
type Context = Pick<
  CanvasRenderingContext2D,
  "save" | "restore" | "beginPath" | "moveTo" | "lineTo" | "closePath" | "clip" | "transform" | "drawImage"
>

function basis([a, b, c]: readonly XY[]): Matrix2D {
  return [b[0] - a[0], b[1] - a[1], c[0] - a[0], c[1] - a[1], a[0], a[1]]
}

// Bind image pixel coordinates to corresponding vertices in the posed surface.
export function bindTextureMesh(uv: readonly XY[], faces: readonly Face[]) {
  const triangles = faces.map((face) => {
    if (face.length !== 3 || face.some((i) => !Number.isInteger(i) || !uv[i]?.every(Number.isFinite)))
      throw Error("INVALID_UV_FACE")
    return { indices: [...face], local: inverse(basis(face.map((i) => uv[i]))) }
  })
  if (!triangles.length) throw Error("EMPTY_TEXTURE_MESH")
  const count = uv.length
  return (ctx: Context, image: CanvasImageSource, points: readonly XY[]) => {
    if (points.length !== count || points.some((p) => !p.every(Number.isFinite))) throw Error("INVALID_SURFACE")
    for (const { indices, local } of triangles) {
      const dst = indices.map((i) => points[i])
      const transform = multiply(basis(dst), local)
      if (Math.abs(transform[0] * transform[3] - transform[1] * transform[2]) < 1e-9) continue
      ctx.save()
      try {
        ctx.beginPath()
        ctx.moveTo(...dst[0])
        ctx.lineTo(...dst[1])
        ctx.lineTo(...dst[2])
        ctx.closePath()
        ctx.clip()
        ctx.transform(...transform)
        ctx.drawImage(image, 0, 0)
      } finally {
        ctx.restore()
      }
    }
  }
}

// Weight vertices by distance to nearby bone segments.
export function bindSurface(
  rest: ReadonlyMap<string, Matrix2D>,
  points: readonly XY[],
  segments: readonly (readonly [string, string])[],
  radius: number,
) {
  if (!segments.length || !Number.isFinite(radius) || radius <= 0) throw Error("INVALID_BIND_RADIUS")
  const lines = segments.map(([bone, tip]) => {
    const a = rest.get(bone),
      b = rest.get(tip)
    if (!a || !b) throw Error("MISSING_SEGMENT " + bone)
    const dx = b[4] - a[4],
      dy = b[5] - a[5],
      length = dx * dx + dy * dy
    if (!length) throw Error("EMPTY_SEGMENT " + bone)
    return {
      bone,
      distance([x, y]: XY) {
        const u = Math.min(1, Math.max(0, ((x - a[4]) * dx + (y - a[5]) * dy) / length))
        return Math.hypot(x - a[4] - dx * u, y - a[5] - dy * u)
      },
    }
  })
  return bindSkin(
    rest,
    points.map((point) => {
      const distances = new Map<string, number>()
      for (const line of lines)
        distances.set(line.bone, Math.min(distances.get(line.bone) ?? Infinity, line.distance(point)))
      const nearest = Math.min(...distances.values())
      const weights = Array.from(distances, ([bone, d]) => ({
        bone,
        weight: Math.max(0, 1 - (d - nearest) / radius) ** 2,
      })).filter((w) => w.weight > 0)
      const total = weights.reduce((sum, w) => sum + w.weight, 0)
      return { point, weights: weights.map((w) => ({ ...w, weight: w.weight / total })) }
    }),
  )
}
