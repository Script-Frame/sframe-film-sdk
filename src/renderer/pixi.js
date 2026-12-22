import { spritePointTest } from "../inspection/sprite-picking"
import { screenOutline, screenTransform, screenMask } from "./compositing"
import { createIndex } from "../inspection/picking"

// The caller imports the pinned PixiJS module. No shared ticker or global application.
/** @returns {import('./types').FilmRenderer} */
export function createPixiRenderer(PIXI) {
  let renderer, stage, drawn, hits, bitmaps
  const resources = new Map(),
    textures = new Map()
  function drawable(node) {
    switch (node.kind) {
      case "sprite": {
        const texture = textures.get(node.assetId)
        if (!texture) throw Error("Missing texture " + node.assetId)
        return new PIXI.Sprite(texture)
      }
      case "text":
        return new PIXI.Text({
          text: node.text,
          style: { fontFamily: node.fontId, fontSize: node.fontSize, fill: node.fill },
        })
      case "triangle":
      case "rect":
      case "circle":
        return new PIXI.Graphics()
      default:
        throw Error("Unsupported Pixi node " + node.kind)
    }
  }
  function remove(entry) {
    entry.display.mask = null
    entry.mask?.destroy()
    entry.display.destroy()
  }
  return {
    rendererId: "pixi",
    async init(surface, viewport, signal, { images }) {
      signal.throwIfAborted()
      renderer = new PIXI.WebGLRenderer()
      await renderer.init({
        canvas: surface,
        ...viewport,
        resolution: 1,
        backgroundAlpha: 0,
        preserveDrawingBuffer: true,
      })
      stage = new PIXI.Container()
      bitmaps = images
    },
    async render(frame, signal) {
      signal.throwIfAborted()
      for (const [id, image] of bitmaps)
        if (!textures.has(id)) textures.set(id, PIXI.Texture.from(image, true))
      stage.removeChildren()
      hits = []
      const live = new Set()
      for (const item of frame.items) {
        const { node, alpha } = item
        const m = screenTransform(frame, item)
        if (m[0] * m[3] === m[1] * m[2] || (node.fill?.length === 9 && node.fill.endsWith("00"))) continue
        const mask = screenMask(frame, item)
        if (mask && mask.length < 3) continue
        live.add(node.id)
        let entry = resources.get(node.id)
        if (!entry) {
          entry = { display: drawable(node) }
          resources.set(node.id, entry)
        }
        const d = entry.display
        if (node.kind === "text") {
          d.text = node.text
          d.style.fill = node.fill
        } else if (node.kind === "triangle" || (node.kind !== "sprite" && entry.fill !== node.fill)) {
          d.clear()
          if (node.kind === "rect") d.rect(0, 0, node.width, node.height)
          else if (node.kind === "triangle") d.poly(node.points.flat(), true)
          else d.circle(0, 0, node.radius)
          d.fill(node.fill)
          entry.fill = node.fill
        }
        d.setFromMatrix(new PIXI.Matrix(...m))
        d.alpha = alpha
        d.blendMode = node.blend ?? "normal"
        stage.addChild(d)
        if (mask) {
          entry.mask ??= new PIXI.Graphics()
          entry.mask.clear().poly(mask.flat(), true).fill(0xffffff)
          stage.addChild(entry.mask)
          d.mask = entry.mask
        } else if (entry.mask) d.mask = null
        if (node.objectId) {
          const {
            x,
            y,
            width: w,
            height: h,
          } = node.kind === "rect"
            ? { x: 0, y: 0, width: node.width, height: node.height }
            : node.kind === "sprite"
              ? { x: 0, y: 0, width: d.texture.width, height: d.texture.height }
              : d.getLocalBounds()
          const points =
            node.kind === "triangle"
              ? node.points
              : node.kind === "circle"
                ? Array.from({ length: 48 }, (_, i) => [
                    Math.cos((i * Math.PI) / 24) * node.radius,
                    Math.sin((i * Math.PI) / 24) * node.radius,
                  ])
                : [
                    [x, y],
                    [x + w, y],
                    [x + w, y + h],
                    [x, y + h],
                  ]
          const outline = screenOutline(m, points, frame, item)
          if (outline.length >= 3)
            hits.push({
              objectId: node.objectId,
              nodeId: node.id,
              shotId: item.shotId ?? frame.shotId,
              outline,
              evidence:
                node.kind === "triangle" || node.kind === "circle" || node.kind === "rect"
                  ? "geometry"
                  : "bounds",
            })
        }
      }
      for (const [id, entry] of resources)
        if (!live.has(id)) {
          remove(entry)
          resources.delete(id)
        }
      for (const [id, texture] of textures)
        if (!bitmaps.has(id)) {
          texture.destroy(true)
          textures.delete(id)
        }
      renderer.render(stage)
      drawn = frame
    },
    createObjectIndex(frame) {
      if (frame !== drawn) throw Error("Stale Pixi frame")
      return createIndex(hits, spritePointTest(frame, bitmaps))
    },
    async dispose() {
      for (const entry of resources.values()) remove(entry)
      for (const texture of textures.values()) texture.destroy(true)
      stage?.destroy()
      renderer?.destroy()
      resources.clear()
      textures.clear()
      renderer = stage = drawn = hits = bitmaps = undefined
    },
  }
}
