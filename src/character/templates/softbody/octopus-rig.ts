import { CharacterRig } from "../../character-rig"
import { createOctopusMotion } from "./octopus-behavior"
import { installAnimalExpressions } from "../animal-expressions"

export class OctopusRig extends CharacterRig {
  constructor() {
    const arms = Array.from({ length: 8 }, (_, i) => "arm" + i)
    const chains = arms.map(id => [id, id + "Mid", id + "Tip"])
    super(createOctopusMotion(chains))
    const mantle = this.addPart({ id: "mantle", name: "Đầu", asset: "mantle" })
    for (const left of [true, false]) {
      mantle.addPart({ id: left ? "leftEye" : "rightEye", name: left ? "Mắt trái" : "Mắt phải",
        asset: "eye", joint: { x: left ? -18 : 18, y: 4, zIndex: 1 } })
    }
    mantle.addPart({ id: "mouth", name: "Miệng", asset: "mouth", joint: { y: 13, zIndex: 1 } })
    for (const [i,[base,mid,tip]] of chains.entries()) {
      const spread = (i - 3.5) / 3.5
      const arm = this.addPart({ id: base, name: "Tua " + (i + 1), asset: "arm",
        joint: { parentId: mantle.id, x: spread * 28, y: 22, rotation: -spread * 1.3, zIndex: -1 } })
      const middle = arm.addPart({ id: mid, name: "Đốt giữa", asset: "middle", joint: { y: 21 } })
      middle.addPart({ id: tip, name: "Đầu tua", asset: "tip", anchors: [{ id: tip + "End", local: [0, 14] }], joint: { y: 18 } })
    }
    installAnimalExpressions(this, { eyes: ["leftEye", "rightEye"] })
  }
}
