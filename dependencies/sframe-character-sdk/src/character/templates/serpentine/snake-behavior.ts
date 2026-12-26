import type { PartPrefab } from "../../rig/part-prefab"
import { addGestures } from "../../behavior/actions/gestures"
import { channel, movement, wave } from "../../behavior/animation/animal-motion"

export function createSnakeMotion(segments: string[]) {
  return {
    controls: segments.map((id,i) => channel(id, id, "rotation", i ? 0.42 : 0.21)),
    capabilities: [movement("slither", "motion", Object.fromEntries(
      segments.map((id,i) => [id, wave(-i * 0.82)]),
    ))],
  }
}

export function addTongueFlick(tongue: PartPrefab) {
  addGestures(tongue, { property: "x", amplitude: 12, kind: "motion", actions: { flick: [[0,0],[2,1],[3,0.5],[4,1],[6,0]] } })
}
