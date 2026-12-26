import { assertVectorAsset } from "./assets"
import { bindTexture } from "./textures"
import type { FilmAsset } from "../../../core/drawing/drawing-types"
import { skinSchema } from "../appearance-schema"
import type { SkinInput } from "../appearance-schema"
import type { Artwork } from "./assets"

export function artworkId(variantId: string, shapeId: string) {
  return variantId + "_" + shapeId
}

export function createArtworkBinding(input: SkinInput) {
  const skin = skinSchema.parse(input)
  const images = new Map<string, FilmAsset>()
  const used = new Set<string>()
  const slots = new Set<string>()
  function appearance(part: string, asset: string, [sx, sy]: [number, number] = [1, 1]) {
    if (!Object.hasOwn(skin.assets, asset)) throw Error("MISSING_ARTWORK " + part + " " + asset)
    used.add(asset)
    slots.add(part)
    function option(id: string, art: Artwork) {
      const revision = skin.revision
      if (Array.isArray(art)) {
        const nodes = art.map((node) => {
          assertVectorAsset(node, part)
          const shape = { ...node, id: artworkId(id, node.id) }
          if (sx !== 1 || sy !== 1) {
            shape.x = (node.x ?? 0) * sx
            shape.y = (node.y ?? 0) * sy
            shape.scaleX = (node.scaleX ?? 1) * sx
            shape.scaleY = (node.scaleY ?? 1) * sy
          }
          return shape
        })
        return { id, revision, nodes }
      }
      return { id, revision, nodes: [bindTexture(images, skin.id, id, art, sx, sy)] }
    }
    const base = option(part, skin.assets[asset])
    const options = [base]
    if (Object.hasOwn(skin.alternatives, part)) {
      for (const [name, art] of Object.entries(skin.alternatives[part]))
        options.push(option(part + "_" + name, art))
    }
    return { initial: { id: part, revision: skin.revision }, options }
  }
  function validateCoverage() {
    for (const key of Object.keys(skin.assets)) if (!used.has(key)) throw Error("UNUSED_ARTWORK " + key)
    for (const key of Object.keys(skin.alternatives))
      if (!slots.has(key)) throw Error("UNKNOWN_APPEARANCE_SLOT " + key)
  }
  return { skin, images, appearance, validateCoverage }
}
