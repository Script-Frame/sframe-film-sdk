import { channel, movement } from "../../behavior/animation/animal-motion"

export function createFishMotion() {
  return {
    controls: [
      channel("tail", "tail", "rotation", 0.44),
      channel("fin", "fin", "rotation", 0.42),
      channel("float", "body", "y", 9),
      channel("travel", "body", "x", 105),
    ],
    capabilities: [
      movement("swim", "motion", { tail: [0, 1, 0, -1, 0], fin: [0, -1, 0, 1, 0] }),
      movement("drift", "motion", { float: [0, -1, 0, 1, 0] }),
      movement("cross", "motion", { travel: [0, 1] }),
    ],
  }
}
