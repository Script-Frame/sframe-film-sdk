import { channel, movement, wave } from "../../behavior/animation/animal-motion"

export function createBirdMotion() {
  return {
    controls: [
      channel("lift", "body", "y", 10),
      channel("near", "nearWing", "rotation", 0.88),
      channel("far", "farWing", "rotation", -0.8),
      channel("fan", "tail", "rotation", 0.22),
    ],
    capabilities: [movement("fly", "motion", {
      lift: wave(-1), near: wave(), far: wave(), fan: wave(-0.6),
    })],
  }
}
