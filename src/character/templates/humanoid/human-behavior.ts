import type { CharacterRig } from "../../character-rig"
import { addArmGestures, addGestures, addHeadGestures } from "../../behavior/actions/gestures"
import type { PartPrefab } from "../../rig/part-prefab"
export function installHumanActions(rig: CharacterRig, headSize: number, torsoLength: number) {
  const body = rig.getPart("body")
  const head = rig.getPart("head")
  addGestures(body, {
    property: "y", amplitude: 2 * torsoLength, kind: "secondary",
    actions: { breathe: [[0, 0], [4, -1], [10, 0]] },
  })
  addHeadGestures(head, 6 * headSize, 0.1)
  for (const side of ["left", "right"] as const) {
    const part = (joint: string) => rig.getPart(side + joint)
    addArmGestures(part("Arm"), part("Elbow"), part("Hand"), side)
    addLegGestures(part("Leg"), part("Knee"), part("Foot"), side === "left" ? -1 : 1)
  }
}

function addLegGestures(thigh: PartPrefab, knee: PartPrefab, foot: PartPrefab, direction: number) {
  const bend = [[0, 0], [4, 1], [6, 1], [10, 0]] as const
  addGestures(thigh, { property: "rotation", amplitude: -direction * 0.55, kind: "motion", actions: { lift: bend } })
  addGestures(knee, { property: "rotation", amplitude: direction * 1.1, kind: "motion", actions: { bend } })
  addGestures(foot, { property: "rotation", amplitude: -direction * 0.55, kind: "motion", actions: { point: bend } })
}
