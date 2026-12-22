import type { PartPrefab } from "../../rig/part-prefab"
import { addGestures } from "../../behavior/actions/gestures"

export function addHover(body: PartPrefab) {
  addGestures(body, { property: "y", amplitude: -17, kind: "motion", actions: { hover: [[0,0],[5,1],[10,0]] } })
}

export function addScan(head: PartPrefab) {
  addGestures(head, { property: "rotation", amplitude: 0.22, kind: "motion", actions: { scan: [[0,0],[2,1],[6,-1],[8,0]] } })
}

export function addWave(arm: PartPrefab, sign: number) {
  addGestures(arm, { property: "rotation", amplitude: -sign * 2.4, kind: "motion",
          actions: { wave: [[0,0],[3,1],[5,0.72],[7,1],[10,0]] } })
}
