import { inverse, multiply, project } from "../../../core/math/math"
import type { XY, Matrix2D } from "../../../core/drawing/drawing-types"

type Vertex = { point: XY; weights: readonly { bone: string; weight: number }[] }
function matrix(pose: ReadonlyMap<string, Matrix2D>, id: string) {
  const m = pose.get(id)
  if (!m || !m.every(Number.isFinite)) throw Error("INVALID_SKIN_MATRIX " + id)
  return m
}
// World-space bind vertices, linear blend skinning with cached inverse binds.
export function bindSkin(rest: ReadonlyMap<string, Matrix2D>, vertices: readonly Vertex[]) {
  if (!vertices.length) throw Error("EMPTY_SKIN")
  const binds = new Map<string, Matrix2D>()
  const skin = vertices.map(({ point, weights }) => {
    const ids = new Set(weights.map((w) => w.bone))
    if (
      !point.every(Number.isFinite) ||
      ids.size !== weights.length ||
      Math.abs(weights.reduce((s, w) => s + w.weight, 0) - 1) > 1e-6
    )
      throw Error("INVALID_SKIN_VERTEX")
    for (const { bone, weight } of weights) {
      if (!Number.isFinite(weight) || weight <= 0) throw Error("INVALID_SKIN_WEIGHT")
      if (!binds.has(bone)) binds.set(bone, inverse(matrix(rest, bone)))
    }
    return { point: [...point] as XY, weights: weights.map((w) => ({ ...w })) }
  })
  return (pose: ReadonlyMap<string, Matrix2D>): XY[] => {
    const palette = new Map([...binds].map(([id, bind]) => [id, multiply(matrix(pose, id), bind)]))
    return skin.map(({ point, weights }) => {
      let x = 0,
        y = 0
      for (const { bone, weight } of weights) {
        const p = project(palette.get(bone)!, point)
        x += p[0] * weight
        y += p[1] * weight
      }
      return [x, y]
    })
  }
}

// Triangle IDs remain stable across all poses, including folds.
export function bindMesh(
  rest: ReadonlyMap<string, Matrix2D>,
  vertices: readonly Vertex[],
  faces: readonly (readonly [number, number, number])[],
) {
  const sample = bindSkin(rest, vertices)
  if (!faces.length) throw Error("EMPTY_MESH")
  const seen = new Set<string>()
  const topology = faces.map((face) => {
    const key = [...face].sort((a, b) => a - b).join(",")
    if (face.length !== 3 || seen.has(key) || face.some((i) => !Number.isSafeInteger(i) || !vertices[i]))
      throw Error("INVALID_FACE " + key)
    seen.add(key)
    const [a, b, c] = face.map((i) => vertices[i].point)
    if ((b[0] - a[0]) * (c[1] - a[1]) === (b[1] - a[1]) * (c[0] - a[0])) throw Error("DEGENERATE_FACE " + key)
    return [...face] as const
  })
  return (pose: ReadonlyMap<string, Matrix2D>) => {
    const points = sample(pose)
    return topology.map(([a, b, c]) => [points[a], points[b], points[c]] as const)
  }
}
