import { channel, movement, wave } from "../../behavior/animation/animal-motion"

export function createOctopusMotion(chains: string[][]) {
  return {
    controls: [
      channel("float", "mantle", "y", 11),
      ...chains.flatMap(ids => ids.map((id,i) => channel(id, id, "rotation", i ? 0.48 : 0.12))),
    ],
    capabilities: [
      movement("drift", "motion", { float: wave() }),
      movement("curl", "secondary", Object.fromEntries(chains.flatMap((ids,i) =>
        ids.map((id,j) => [id, wave(i * 0.9 - j * 0.7)])))),
    ],
  }
}
