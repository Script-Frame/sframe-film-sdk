import { channel, movement, wave } from "../../behavior/animation/animal-motion"

export function createInsectMotion(legs: string[]) {
  return {
    controls: [
      channel("float", "thorax", "y", 16),
      channel("tilt", "abdomen", "rotation", 0.14),
      channel("near", "nearWing", "rotation", 0.46),
      channel("far", "farWing", "rotation", -0.54),
      ...legs.map(id => channel(id, id, "rotation", 0.32)),
    ],
    capabilities: [
      movement("hover", "motion", { float: wave(), tilt: wave(0.7) }),
      movement("flutter", "motion", { near: wave(), far: wave() }),
      movement("step", "motion", Object.fromEntries(legs.map((id,i) => [id, wave(i % 2 * Math.PI)]))),
    ],
  }
}
