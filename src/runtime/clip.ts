import { compileFilm } from "../core/compiler/film-compiler"
import { evaluate } from "../core/evaluation/evaluator"
import type { ObjectIndex, Registration } from "sframe-sdk/contract"
import type { FilmInstance, MountFilmOptions, SceneSnapshot } from "../scene/types"

export async function mountFilm({
  root,
  context,
  film,
  renderer,
  paramTypes = {},
  samplePose,
}: MountFilmOptions): Promise<FilmInstance> {
  const { viewport, durationTicks, ticksPerSecond, objects, signal } = context
  const program = compileFilm(film, { viewport, durationTicks, ticksPerSecond, paramTypes })
  const surfaces = root.querySelectorAll<HTMLCanvasElement>("canvas[data-film-surface]")
  if (surfaces.length !== 1) throw Error("Expected one Film canvas")
  // Inspection metadata lives on the presented surface only, outside the film pixels.
  const surface: HTMLCanvasElement & {
    sframeSkin?: (ctx: CanvasRenderingContext2D, id: string, skin: string) => void
    sframeRig?: { tick: number; layers: SceneSnapshot["rigLayers"] } } = surfaces[0]
  const handles: Registration[] = []
  const images = new Map<string, ImageBitmap>()
  const assets = new Map(program.definition.assets.map((asset) => [asset.id, asset]))
  const fonts = new Set<string>()
  const selectable = new Set(program.definition.objects?.filter((o) => o.selectable).map((o) => o.id))
  let latest: { tick: number; index: ObjectIndex } | undefined
  let closing: Promise<void> | undefined

  function dispose() {
    closing ??= Promise.resolve().then(async () => {
      try {
        await renderer.dispose()
      } finally {
        if (!objects) latest?.index.dispose()
        delete surface.sframeSkin
        delete surface.sframeRig
        latest = undefined
        for (const handle of handles.reverse()) handle.unregister()
        for (const image of images.values()) image.close()
        images.clear()
      }
    })
    return closing
  }
  try {
    signal.throwIfAborted()
    const remaining = new Map(program.definition.objects?.map((o) => [o.id, o]))
    if (objects) {
      while (remaining.size)
        for (const [id, item] of remaining) {
          if (item.parentId && remaining.has(item.parentId)) continue
          handles.push(objects.register(item))
          remaining.delete(id)
        }
    }
    await renderer.init(surfaces[0], viewport, signal, { images })
    signal.throwIfAborted()
  } catch (error) {
    await dispose()
    throw error
  }
  return {
    async renderAt(tick, params, frameSignal) {
      if (closing) throw Error("Film disposed")
      frameSignal.throwIfAborted()
      const snapshot = evaluate(program, tick, params, samplePose)
      if (assets.size) {
        const live = new Set<string>()
        for (const { node } of snapshot.items) {
          if (node.kind === "sprite") live.add(node.assetId)
          if (node.kind === "text" && !fonts.has(node.fontId)) {
            await context.fonts.ready(node.fontId, frameSignal)
            frameSignal.throwIfAborted()
            fonts.add(node.fontId)
          }
        }
        for (const id of live)
          if (!images.has(id)) {
            const bytes = await context.assets.bytes(assets.get(id)!.path, frameSignal)
            frameSignal.throwIfAborted()
            const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
            if (closing || frameSignal.aborted) {
              bitmap.close()
              frameSignal.throwIfAborted()
              throw Error("Film disposed")
            }
            images.set(id, bitmap)
          }
        for (const [id, image] of images)
          if (!live.has(id)) {
            images.delete(id)
            image.close()
          }
      }
      await renderer.render(snapshot, frameSignal)
      frameSignal.throwIfAborted()
      if (closing) throw Error("Film disposed")
      const index = renderer.createObjectIndex(snapshot)
      if (objects) {
        try {
          objects.stage(index, renderer.rendererId, frameSignal)
        } catch (error) {
          index.dispose()
          throw error
        }
      } else latest?.index.dispose()
      surface.sframeRig = snapshot.rigLayers?.length ? { tick, layers: snapshot.rigLayers } : undefined
      if (renderer.drawSkinThumbnail && root.dataset.filmSkins) {
        surface.sframeSkin = (ctx, id, skin) => {
          const ids = new Set([id])
          for (const object of program.definition.objects ?? [])
            if (object.parentId && ids.has(object.parentId)) ids.add(object.id)
          const choices = { ...(params.filmSkins as Record<string, string>), [id]: skin }
          const preview = evaluate(program, tick, { ...params, filmSkins: choices, filmShotSkins: {} }, samplePose)
          renderer.drawSkinThumbnail!(ctx, preview, ids)
        }
      }
      latest = { tick, index }
    },
    inspectRegion(query) {
      if (!latest || latest.tick !== query.timeTicks) throw Error("Frame not available for inspection")
      const polygon = (query.placementPolygon ?? query.polygon).map(
        ([x, y]) =>
          [
            (x * viewport.width) / query.viewport.width,
            (y * viewport.height) / query.viewport.height,
          ] as const,
      )
      return latest.index
        .query({ type: "polygon", polygon })
        .filter((hit) => selectable.has(hit.objectId))
        .map((hit) => ({ id: hit.objectId, renderer: renderer.rendererId }))
    },
    dispose,
  }
}
