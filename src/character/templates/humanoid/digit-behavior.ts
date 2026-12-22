import type { PartPrefab } from "../../rig/part-prefab"
import { addGestures } from "../../behavior/actions/gestures"

const curl = [[0, 0], [3, 1], [7, 1], [10, 0]] as const

export function addDigitActions(base: PartPrefab, tip: PartPrefab, spread: number, sign: number, hand: boolean, index: number) {
  const inward = index === 0 ? sign : -sign
        addGestures(base, { property: "rotation", amplitude: -spread * sign * 0.9, kind: "motion", actions: { curl } })
        addGestures(tip, { property: "rotation", amplitude: -inward * (hand ? 0.72 : 0.43), kind: "motion", actions: { curl } })
        addGestures(base, { property: "scaleY", amplitude: -0.46, kind: "motion", actions: { fold: curl } })
}
