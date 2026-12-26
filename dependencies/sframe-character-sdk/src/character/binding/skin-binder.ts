import { skinLayoutSchema, skinSchema } from "../appearance/appearance-schema"
import type { SkinInput, SkinLayout } from "../appearance/appearance-schema"
import type { Artwork } from "../appearance/skin/assets"

function fitArtwork(art: Artwork, fit: NonNullable<SkinLayout[string]["fit"]>, key: string): Artwork {
  const {
    from: [[x, y], [u, v]],
    to: [[a, b], [c, d]],
  } = fit
  const length = Math.hypot(u - x, v - y)
  const target = Math.hypot(c - a, d - b)
  if (!length || !target) throw Error("INVALID_SKIN_AXIS " + key)
  const scale = target / length
  const angle = Math.atan2(d - b, c - a) - Math.atan2(v - y, u - x)
  const cos = scale * Math.cos(angle),
    sin = scale * Math.sin(angle)
  function place(node: { x?: number; y?: number; rotation?: number; scaleX?: number; scaleY?: number }) {
    const dx = (node.x ?? 0) - x,
      dy = (node.y ?? 0) - y
    return {
      x: a + dx * cos - dy * sin,
      y: b + dx * sin + dy * cos,
      rotation: (node.rotation ?? 0) + angle,
      scaleX: (node.scaleX ?? 1) * scale,
      scaleY: (node.scaleY ?? 1) * scale,
    }
  }
  return Array.isArray(art) ? art.map((node) => ({ ...node, ...place(node) })) : { ...art, ...place(art) }
}

// Both axes use local design coordinates before the rig's morphology scale.
export function bindSkinLayout(input: SkinInput, layout: SkinLayout): SkinInput {
  const skin = skinSchema.parse(input)
  const bindings = skinLayoutSchema.parse(layout)
  const assets: SkinInput["assets"] = Object.create(null)
  const used = new Set<string>()
  for (const [target, { source, fit }] of Object.entries(bindings)) {
    if (!Object.hasOwn(skin.assets, source)) throw Error("MISSING_ARTWORK " + target + " " + source)
    used.add(source)
    const art = skin.assets[source]
    assets[target] = fit ? fitArtwork(art, fit, target) : art
  }
  for (const source of Object.keys(skin.assets)) if (!used.has(source)) throw Error("UNUSED_ARTWORK " + source)
  if (!used.size) throw Error("EMPTY_SKIN " + skin.id)
  return skinSchema.parse({ ...skin, assets })
}
