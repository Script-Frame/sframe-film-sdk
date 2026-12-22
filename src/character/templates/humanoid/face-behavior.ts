import type { PartPrefab } from "../../rig/part-prefab"
import { addGaze, addGestures } from "../../behavior/actions/gestures"

const peak = [[0, 0], [2, 1], [8, 1], [10, 0]] as const
const trough = [[0, 0], [2, -1], [8, -1], [10, 0]] as const
export function addMouthOpening(mouth: PartPrefab) {
  addGestures(mouth, {
      property: "scaleY",
      amplitude: 0.35,
      kind: "expression",
      actions: {
        open: [
          [0, 0],
          [1, 1],
          [2, 0],
        ],
      },
    })
}

export function addNoseMotion(nose: PartPrefab, size: number) {
  addGestures(nose, { property: "y", amplitude: -2 * size, kind: "expression", actions: { wrinkle: peak } })
}

export function addBrowMotion(brow: PartPrefab, size: number, sign: number) {
  addGestures(brow, { property: "y", amplitude: -3 * size, kind: "expression", actions: { raise: peak, lower: trough } })
        addGestures(brow, { property: "rotation", amplitude: sign * 0.42, kind: "expression", actions: { worry: peak, knit: trough } })
}

export function addCheekMotion(cheek: PartPrefab, size: number) {
  addGestures(cheek, { property: "y", amplitude: -3 * size, kind: "expression", actions: { lift: peak, drop: trough } })
}

export function addCornerMotion(corner: PartPrefab, sign: number) {
  addGestures(corner, { property: "rotation", amplitude: -sign * 0.68, kind: "expression", actions: { smile: peak, frown: trough } })
}

export function addMouthWidth(mouth: PartPrefab) {
  addGestures(mouth, { property: "scaleX", amplitude: -0.35, kind: "expression", actions: { round: peak, wide: trough } })
}

export function addLipMotion(part: PartPrefab, size: number) {
  addGestures(part, { property: "y", amplitude: size, kind: "expression", actions: { lift: trough, drop: peak } })
}

export function addPupilMotion(pupil: PartPrefab, size: number) {
  addGaze(pupil, 2.4 * size, 2 * size)
}
