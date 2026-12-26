import { spritePointTest } from "../inspection/sprite-picking"
import type { GeometryHit } from "sframe-sdk/contract"
import { screenTransform, screenOutline, screenMask } from "./compositing"
import { createIndex } from "../inspection/picking"
import type { FilmRenderer, SceneSnapshot } from "../scene/types"
import type { XY } from "sframe-character-sdk/drawing-types"

function box(width: number, height: number): XY[] {
  return [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ]
}

function paint(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  snapshot: SceneSnapshot,
  images: ReadonlyMap<string, ImageBitmap> | undefined,
  geometry?: GeometryHit[],
  nodeIds?: ReadonlySet<string>,
) {
  for (const item of snapshot.items) {
    const { node, alpha } = item
    if (nodeIds && !nodeIds.has(node.id)) continue
    const matrix = screenTransform(snapshot, item)
    if (matrix[0] * matrix[3] === matrix[1] * matrix[2]) continue
    ctx.save()
    try {
      const mask = screenMask(snapshot, item)
      if (mask) {
        if (mask.length < 3) continue
        ctx.beginPath()
        for (const point of mask) ctx.lineTo(...point)
        ctx.closePath()
        ctx.clip()
      }
      ctx.globalCompositeOperation = node.blend && node.blend !== "normal" ? node.blend : "source-over"
      ctx.transform(...matrix)
      ctx.globalAlpha = alpha
      if ("fill" in node) {
        if (node.fill.length === 9 && node.fill.endsWith("00")) continue
        ctx.fillStyle = node.fill
      }
      let outline: XY[] | undefined
      switch (node.kind) {
        case "model":
          throw Error("Model nodes require a 3D renderer")
        case "triangle":
          ctx.beginPath()
          ctx.moveTo(...node.points[0])
          ctx.lineTo(...node.points[1])
          ctx.lineTo(...node.points[2])
          ctx.closePath()
          ctx.fill()
          outline = [...node.points]
          break
        case "rect":
          ctx.fillRect(0, 0, node.width, node.height)
          outline = box(node.width, node.height)
          break
        case "circle":
          ctx.beginPath()
          ctx.arc(0, 0, node.radius, 0, Math.PI * 2)
          ctx.fill()
          if (geometry && node.objectId)
            outline = Array.from({ length: 48 }, (_, i) => [
              Math.cos((i * Math.PI) / 24) * node.radius,
              Math.sin((i * Math.PI) / 24) * node.radius,
            ])
          break
        case "text":
          if (!node.text) continue
          ctx.textBaseline = "top"
          ctx.font = node.fontSize + 'px "' + node.fontId.replace(/["\\]/g, "\\$&") + '"'
          ctx.fillText(node.text, 0, 0)
          outline = box(ctx.measureText(node.text).width, node.fontSize)
          break
        case "sprite": {
          const image = images?.get(node.assetId)
          if (!image) throw Error("Missing image " + node.assetId)
          ctx.drawImage(image, 0, 0)
          outline = box(image.width, image.height)
          break
        }
      }
      if (geometry && node.objectId && outline) {
        const projected = screenOutline(matrix, outline, snapshot, item)
        if (projected.length >= 3)
          geometry.push({
            objectId: node.objectId,
            nodeId: node.id,
            shotId: item.shotId ?? snapshot.shotId,
            evidence: node.kind === "sprite" || node.kind === "text" ? "bounds" : "geometry",
            outline: projected,
          })
      }
    } finally {
      ctx.restore()
    }
  }
}

function drawThumbnail(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  snapshot: SceneSnapshot,
  images: ReadonlyMap<string, ImageBitmap> | undefined,
  shapes: GeometryHit[],
  nodeIds: ReadonlySet<string>,
) {
  const points = shapes.filter((hit) => nodeIds.has(hit.nodeId)).flatMap((hit) => hit.outline)
  if (!points.length) return
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const [x, y] of points) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  const { width, height } = context.canvas
  const scale = Math.min(width / (right - left), height / (bottom - top)) * 0.92
  if (!Number.isFinite(scale)) return
  context.save()
  try {
    context.setTransform(
      scale,
      0,
      0,
      scale,
      (width - (left + right) * scale) / 2,
      (height - (top + bottom) * scale) / 2,
    )
    paint(context, snapshot, images, undefined, nodeIds)
  } finally {
    context.restore()
  }
}

export function createCanvasRenderer(): FilmRenderer {
  let ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | undefined
  let drawn: SceneSnapshot | undefined
  let geometry: GeometryHit[] = []
  let images: ReadonlyMap<string, ImageBitmap> | undefined
  return {
    rendererId: "canvas2d",
    async init(surface, viewport, signal, assets) {
      signal.throwIfAborted()
      surface.width = viewport.width
      surface.height = viewport.height
      const context = surface.getContext("2d")
      if (!context || !("fillRect" in context)) throw Error("Canvas 2D unavailable")
      ctx = context
      images = assets.images
    },
    async render(snapshot, signal) {
      if (!ctx) throw Error("Canvas renderer not mounted")
      signal.throwIfAborted()
      geometry = []
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
      paint(ctx, snapshot, images, geometry)
      drawn = snapshot
    },
    drawSkinThumbnail(context, frame, ids) {
      const nodes = new Set(frame.items.filter(item => item.node.objectId && ids.has(item.node.objectId)).map(item => item.node.id))
      const hits: GeometryHit[] = []
      paint(context, frame, images, hits, nodes)
      context.clearRect(0, 0, context.canvas.width, context.canvas.height)
      drawThumbnail(context, frame, images, hits, nodes)
    },
    createObjectIndex(snapshot) {
      if (snapshot !== drawn) throw Error("Cannot inspect a stale frame")
      const shapes = geometry
      return {
        ...createIndex(shapes, spritePointTest(snapshot, images!)),
        drawThumbnail(context, nodeIds) {
          drawThumbnail(context, snapshot, images, shapes, nodeIds)
        },
      }
    },
    async dispose() {
      ctx = undefined
      images = undefined
      drawn = undefined
      geometry = []
    },
  }
}
