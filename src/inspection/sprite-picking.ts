import { screenTransform } from "../renderer/compositing"
import { inverse, project } from "sframe-character-sdk/math"
import type { GeometryHit } from "sframe-sdk/contract"
import type { SceneSnapshot } from "../scene/types"
import type { Matrix2D, XY } from "sframe-character-sdk/drawing-types"

type Sprite = { image: ImageBitmap; local: Matrix2D }

// Read a single source texel only after the point passed the visible polygon test.
export function spritePointTest(frame: SceneSnapshot, images: ReadonlyMap<string, ImageBitmap>) {
  const sprites = new Map<string, Map<string, Sprite>>()
  for (const item of frame.items) {
    const { node } = item
    if (node.kind !== "sprite" || !node.objectId) continue
    const image = images.get(node.assetId)
    if (!image) throw Error("Missing image " + node.assetId)
    const matrix = screenTransform(frame, item)
    if (matrix[0] * matrix[3] === matrix[1] * matrix[2]) continue
    const shot = item.shotId ?? frame.shotId
    const entries = sprites.get(shot) ?? new Map<string, Sprite>()
    entries.set(node.id, { image, local: inverse(matrix) })
    sprites.set(shot, entries)
  }
  if (!sprites.size) return
  let ctx: OffscreenCanvasRenderingContext2D | undefined
  return (hit: GeometryHit, point: XY) => {
    const sprite = sprites.get(hit.shotId ?? frame.shotId)?.get(hit.nodeId)
    if (!sprite) return true
    const [x, y] = project(sprite.local, point)
    const { image } = sprite
    if (x < 0 || y < 0 || x >= image.width || y >= image.height) return false
    if (!ctx) {
      const context = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })
      if (!context) throw Error("Cannot sample sprite alpha")
      ctx = context
      ctx.imageSmoothingEnabled = false
    }
    ctx.clearRect(0, 0, 1, 1)
    ctx.drawImage(image, Math.floor(x), Math.floor(y), 1, 1, 0, 0, 1, 1)
    return ctx.getImageData(0, 0, 1, 1).data[3] !== 0
  }
}
