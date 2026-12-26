import type { PartPrefab } from "../../rig/part-prefab"
import { addGestures } from "../../behavior/actions/gestures"

export function addWingFlap(wing: PartPrefab, near: boolean) {
  addGestures(wing, {
          property: "rotation", amplitude: near ? 0.85 : -0.85, kind: "motion",
          actions: { flap: [[0, 0], [4, 1], [8, 0], [12, -1], [16, 0]] },
        })
}
