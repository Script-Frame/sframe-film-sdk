import type { Matrix2D, Transform2D, XY } from "../drawing/drawing-types"

export const identity: Matrix2D = [1, 0, 0, 1, 0, 0]
export function multiply([a, b, c, d, x, y]: Matrix2D, [e, f, g, h, u, v]: Matrix2D): Matrix2D {
  return [a * e + c * f, b * e + d * f, a * g + c * h, b * g + d * h, a * u + c * v + x, b * u + d * v + y]
}
export function transform(node: Transform2D): Matrix2D {
  const { x = 0, y = 0, rotation = 0, scaleX = 1, scaleY = 1, pivot: [px, py] = [0, 0] } = node
  const cos = Math.cos(rotation),
    sin = Math.sin(rotation)
  const a = cos * scaleX,
    b = sin * scaleX,
    c = -sin * scaleY,
    d = cos * scaleY
  return [a, b, c, d, x - a * px - c * py, y - b * px - d * py]
}
export function inverse([a, b, c, d, x, y]: Matrix2D): Matrix2D {
  const det = a * d - b * c
  if (!det) throw Error("Camera has a singular transform")
  return [d / det, -b / det, -c / det, a / det, (c * y - d * x) / det, (b * x - a * y) / det]
}
export function project([a, b, c, d, x, y]: Matrix2D, [u, v]: XY): XY {
  return [a * u + c * v + x, b * u + d * v + y]
}
