import type { DrawItem } from "../scene/types"

type Drawing = Omit<DrawItem, "drawOrder">

// The map preserves traversal order within each layer. A nested group is one
// entry in the outer layer, so its children never compete with other actors.
export class DrawGroup {
  readonly #layers = new Map<number, (Drawing | DrawGroup)[]>()

  add(item: Drawing | DrawGroup, order: number) {
    if (!Number.isSafeInteger(order)) throw Error("INVALID_SORTING_ORDER " + order)
    const layer = this.#layers.get(order)
    if (layer) layer.push(item)
    else this.#layers.set(order, [item])
  }

  emit(items: DrawItem[]) {
    const keys = [...this.#layers.keys()].sort((a, b) => a - b)
    for (const key of keys) {
      for (const item of this.#layers.get(key)!) {
        if (item instanceof DrawGroup) item.emit(items)
        else items.push({ ...item, drawOrder: items.length })
      }
    }
  }
}
