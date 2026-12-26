import type { createCharacterInstance } from "../../character-instance"
import type { Schedule } from "../behavior-schema"
import { indexAtTick } from "../../../core/evaluation/timeline-search"
import { isActiveAt } from "../../../core/time-span"

type Layer = Schedule["layers"][number]

// Resolve by semantic ancestry. A joint can be attached to a different physical parent.
export function compileLayers(actor: ReturnType<typeof createCharacterInstance>, layers: readonly Layer[]) {
  const root = actor.instance.id
  const known = actor.subtree(root)
  const defaults = new Map(actor.definition.parts.map((part) => [actor.qualify(part.id), part.sortingOrder]))
  const branches = Array.from(known, (id) => ({
    id,
    parentId: actor.object(id).parent?.id,
    order: id === root ? actor.instance.zIndex : defaults.get(id),
  }))
  const tracks = new Map<string, Layer[]>()
  for (const layer of [...layers].sort((a, b) => a.startTicks - b.startTicks)) {
    if (!known.has(layer.objectId)) throw Error("UNKNOWN_LAYER_TARGET " + layer.objectId)
    const track = tracks.get(layer.objectId) ?? []
    const previous = track.at(-1)
    if (previous && isActiveAt(previous, layer.startTicks)) throw Error("LAYER_CONFLICT " + layer.objectId)
    track.push(layer)
    tracks.set(layer.objectId, track)
  }
  return (tick: number) => {
    const orders = new Map<string, number>()
    for (const { id, parentId, order } of branches) {
      const track = tracks.get(id)
      const event = track?.[indexAtTick(track, tick, (layer) => layer.startTicks)]
      const inherited = parentId && parentId !== root ? orders.get(parentId)! : 0
      orders.set(id, event && isActiveAt(event, tick) ? event.sortingOrder : (order ?? inherited))
    }
    return orders
  }
}
