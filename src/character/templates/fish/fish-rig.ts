import { CharacterRig } from "../../character-rig"
import { installAnimalExpressions } from "../animal-expressions"
import { createFishMotion } from "./fish-behavior"

// Side view, facing right. The body carries the entire fish through the water.
export class FishRig extends CharacterRig {
  constructor() {
    super(createFishMotion())
    this.addPart({ id: "body", name: "Thân", asset: "body" })
    this.addPart({ id: "tail", name: "Đuôi", asset: "tail", anchors: [{ id: "tailEnd", local: [-16, 0] }], joint: { parentId: "body", x: -19, zIndex: -1 } })
    this.addPart({ id: "fin", name: "Vây", asset: "fin", anchors: [{ id: "finTip", local: [-12, 0] }], joint: { parentId: "body", y: 6, zIndex: 1 } })
    this.addPart({ id: "eye", name: "Mắt", asset: "eye", joint: { parentId: "body", x: 12, y: -2, zIndex: 1 } })
    installAnimalExpressions(this, { eyes: ["eye"] })
  }
}
