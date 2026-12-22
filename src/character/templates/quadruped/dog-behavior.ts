import type { PartPrefab } from "../../rig/part-prefab"
import { addGestures } from "../../behavior/actions/gestures"

export function addPant(tongue: PartPrefab) {
  addGestures(tongue, {
        property: "y", amplitude: 3, kind: "secondary",
        actions: { pant: [[0, 0], [2, 1], [4, 0]] },
      })
}
