import { sampleTrack } from "sframe-character-sdk/track-sampler"
import type { FilmNode } from "sframe-character-sdk/drawing-types"
import type { Entity } from "./schema"
import { checkKeys } from "sframe-character-sdk/key-order"

export function compileVisuals(
  e: Entity,
  nodes: FilmNode[],
  updates: ((tick: number, nodes: Map<string, FilmNode>) => void)[],
  cameras: { start: number; end: number }[],
  durationTicks: number,
) {
  const { id, components, transform } = e
  const actor = components.some((c) => c.kind === "character"),
    body = components.some((c) => c.kind === "body"),
    camera = components.some((c) => c.kind === "camera")
  for (const c of components) {
    if ("startTicks" in c) {
      const end = c.durationTicks === undefined ? durationTicks : c.startTicks + c.durationTicks
      if (c.startTicks >= end || end > durationTicks) throw Error("INVALID_INTERVAL " + id)
      const active = (t: number) => t >= c.startTicks && t < end
      if (c.kind === "camera") {
        if (
          body ||
          actor ||
          e.parentId ||
          transform.opacity !== 1 ||
          transform.scaleX !== 1 ||
          transform.scaleY !== 1 ||
          cameras.some((r) => r.start < end && r.end > c.startTicks)
        )
          throw Error("INVALID_CAMERA " + id)
        cameras.push({ start: c.startTicks, end })
        const lens: FilmNode = { kind: "camera", id: id + ".lens", parentId: id, zoom: c.zoom }
        // Only the active lens participates in the Film camera pass.
        updates.push((t, map) => {
          if (active(t)) map.set(lens.id, { ...lens })
        })
      } else if (c.kind === "light") {
        const layers = 16
        for (let i = 1; i <= layers; i++) {
          const key = id + ".glow" + i
          nodes.push({
            id: key,
            parentId: id,
            kind: "circle",
            radius: (c.radius * i) / layers,
            fill: c.color,
            opacity: 1 - (1 - c.intensity) ** ((2 * (layers + 1 - i)) / (layers * (layers + 1))),
            blend: "screen",
          })
          updates.push((t, map) => {
            map.get(key)!.visible = active(t)
          })
        }
      } else {
        const keys: string[] = []
        for (const n of c.nodes) {
          if (
            n.id === "lens" ||
            n.kind === "camera" ||
            n.kind === "model" ||
            n.objectId ||
            n.id.includes(".")
          )
            throw Error("INVALID_VISUAL " + id + "." + n.id)
          const key = id + "." + n.id
          keys.push(key)
          nodes.push({ ...n, id: key, objectId: id, parentId: n.parentId ? id + "." + n.parentId : id })
        }
        updates.push((t, map) => {
          if (!active(t)) for (const k of keys) map.get(k)!.visible = false
        })
      }
    }
  }
  const motion = components.find((c) => c.kind === "motion")
  if (motion) {
    const props = new Set<string>()
    for (const track of motion.tracks) {
      const prop = track.property
      if (
        props.has(prop) ||
        (body && prop !== "opacity") ||
        (camera && prop === "opacity") ||
        (prop === "zoom" && !camera) ||
        (camera && ["scaleX", "scaleY"].includes(prop))
      )
        throw Error("INVALID_TRACK " + id + "." + prop)
      props.add(prop)
      checkKeys(track.keys, durationTicks)
      updates.push((t, map) => {
        const node = map.get(prop === "zoom" ? id + ".lens" : id)
        if (!node && prop === "zoom") return
        const value = sampleTrack(track, t)
        if (
          !Number.isFinite(value) ||
          (prop === "opacity" && (value < 0 || value > 1)) ||
          (["zoom", "scaleX", "scaleY"].includes(prop) && value <= 0)
        )
          throw Error("Invalid motion " + id)
        Object.assign(node!, { [prop]: value })
      })
    }
  }
}
