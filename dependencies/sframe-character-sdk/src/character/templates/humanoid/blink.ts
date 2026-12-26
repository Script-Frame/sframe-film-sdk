import type { PartPrefab } from "../../rig/part-prefab"
import type { PartMotion } from "../../character-schema"

const blinkKeys = [
  { tick: 0, value: 0 },
  { tick: 4, value: 1 },
  { tick: 10, value: 0 },
]

export function addBlink(eye: PartPrefab, controlId: string, capabilityId: string) {
  eye.defineControl({ id: controlId, property: "closure", min: 0, max: 1, defaultValue: 0 })
  eye.defineAction("blink", {
    id: capabilityId,
    kind: "expression",
    durationTicks: 10,
    tracks: [{ controlId, keys: blinkKeys }],
  })
}

export function blinkMotion(): PartMotion {
  return {
    id: "blink", kind: "expression", durationTicks: 10,
    tracks: ["left", "right"].map(side => ({ controlId: side + "Blink", keys: blinkKeys })),
  }
}
