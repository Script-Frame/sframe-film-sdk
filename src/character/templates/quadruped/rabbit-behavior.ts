import type { PartPrefab } from "../../rig/part-prefab"
import { addGestures } from "../../behavior/actions/gestures"

export function addNoseTwitch(nose: PartPrefab) {
  addGestures(nose, {
        property: "y", amplitude: -1.5, kind: "secondary",
        actions: { twitch: [[0, 0], [2, 1], [4, 0]] },
      })
}
