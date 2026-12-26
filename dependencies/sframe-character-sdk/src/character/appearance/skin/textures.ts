import type { FilmAsset } from "../../../core/drawing/drawing-types"
import type { SkinInput } from "../appearance-schema"

type Texture = Extract<SkinInput["assets"][string], { path: string }>

export function bindTexture(
  images: Map<string, FilmAsset>,
  skinId: string,
  id: string,
  art: Texture,
  sx: number,
  sy: number,
) {
  let image = images.get(art.path)
  if (!image) {
    image = { id: skinId + "." + id, kind: "image", path: art.path }
    images.set(art.path, image)
  }
  const { pivot, scaleX, scaleY } = art
  return {
    kind: "sprite" as const,
    id: id + "_sprite",
    assetId: image.id,
    pivot,
    x: (art.x ?? 0) * sx,
    y: (art.y ?? 0) * sy,
    rotation: art.rotation ?? 0,
    scaleX: (scaleX ?? 1) * sx,
    scaleY: (scaleY ?? 1) * sy,
  }
}
