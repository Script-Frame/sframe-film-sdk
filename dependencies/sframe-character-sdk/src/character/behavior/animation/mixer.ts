import { sampleTrack } from "../../../core/evaluation/track-sampler"
import { key } from "../../../core/drawing/drawing-schema"
import { checkKeys } from "../../../core/evaluation/key-order"
import type { FilmNode, FilmKey } from "../../../core/drawing/drawing-types"
import type { PoseDriver } from "./performance"

type Field = "rotation" | "x" | "y" | "scaleX" | "scaleY" | "opacity"
type Channel = { bone: string; property: Field } & (
  { sample: (localTick: number) => number; keys?: never } | { keys: readonly FilmKey[]; sample?: never }
)
type Layer = {
  id: string
  startTicks: number
  durationTicks: number
  priority: number
  blend: "add" | "replace"
  weight: number
  fadeInTicks?: number
  fadeOutTicks?: number
  mask: readonly string[]
  channels: readonly Channel[]
}
const channelKey = (c: Channel) => c.bone + "." + c.property
// Same-priority replacements form a weighted average. Additive tracks supply deltas.
export function compileMixer(layers: readonly Layer[]): PoseDriver {
  const ids = new Set<string>()
  type ReadyLayer = Omit<Layer, "channels"> & {
    channels: readonly Extract<Channel, { sample: (tick: number) => number }>[]
  }
  const groups = new Map<number, ReadyLayer[]>()
  for (const layer of layers) {
    const {
      id,
      startTicks,
      durationTicks,
      priority,
      weight,
      mask,
      channels,
      fadeInTicks = 0,
      fadeOutTicks = 0,
    } = layer
    if (
      !id ||
      ids.has(id) ||
      ![startTicks, durationTicks, priority, fadeInTicks, fadeOutTicks, startTicks + durationTicks].every(
        Number.isSafeInteger,
      ) ||
      startTicks < 0 ||
      durationTicks <= 0 ||
      fadeInTicks < 0 ||
      fadeOutTicks < 0 ||
      fadeInTicks + fadeOutTicks > durationTicks ||
      !Number.isFinite(weight) ||
      weight < 0 ||
      weight > 1 ||
      !["add", "replace"].includes(layer.blend)
    )
      throw Error("INVALID_LAYER " + id)
    ids.add(id)
    const selected = new Set(mask)
    const active = channels
      .filter((c) => selected.has(c.bone))
      .map((c) => {
        if (c.keys === undefined) return c
        if (c.sample !== undefined) throw Error("AMBIGUOUS_CHANNEL " + id)
        const keys = key.array().min(1).parse(c.keys)
        checkKeys(keys, durationTicks)
        return { bone: c.bone, property: c.property, sample: (t: number) => sampleTrack({ keys }, t) }
      })
    if (
      !active.length ||
      selected.size !== mask.length ||
      new Set(active.map(channelKey)).size !== active.length ||
      new Set(active.map((c) => c.bone)).size !== selected.size ||
      active.some(
        (c) =>
          !["x", "y", "rotation", "scaleX", "scaleY", "opacity"].includes(c.property) ||
          typeof c.sample !== "function",
      )
    )
      throw Error("INVALID_LAYER_MASK " + id)
    const group = groups.get(priority) ?? []
    group.push({ ...layer, channels: active })
    groups.set(priority, group)
  }
  const ordered = [...groups].sort(([a], [b]) => a - b)
  return (tick, nodes) => {
    if (!Number.isSafeInteger(tick) || tick < 0) throw Error("INVALID_MIX_TICK")
    for (const [, group] of ordered) {
      const totals = new Map<
        string,
        { node: FilmNode; field: Field; replace: number; weight: number; add: number }
      >()
      for (const layer of group) {
        const t = tick - layer.startTicks
        if (t < 0 || t >= layer.durationTicks) continue
        const weight =
          layer.weight *
          Math.min(
            1,
            layer.fadeInTicks ? t / layer.fadeInTicks : 1,
            layer.fadeOutTicks ? (layer.durationTicks - t) / layer.fadeOutTicks : 1,
          )
        if (!weight) continue
        for (const c of layer.channels) {
          const node = nodes.get(c.bone)
          if (!node || node.kind !== "group") throw Error("MISSING_LAYER_BONE " + c.bone)
          const v = c.sample(t)
          if (!Number.isFinite(v)) throw Error("INVALID_LAYER_SAMPLE " + layer.id)
          const id = channelKey(c),
            sum = totals.get(id) ?? { node, field: c.property, replace: 0, weight: 0, add: 0 }
          if (layer.blend === "replace") {
            sum.replace += v * weight
            sum.weight += weight
          } else sum.add += v * weight
          totals.set(id, sum)
        }
      }
      for (const { node, field, replace, weight, add } of totals.values()) {
        const base = node[field] ?? (["opacity", "scaleX", "scaleY"].includes(field) ? 1 : 0)
        node[field] = base * Math.max(0, 1 - weight) + replace / Math.max(1, weight) + add
      }
    }
  }
}
