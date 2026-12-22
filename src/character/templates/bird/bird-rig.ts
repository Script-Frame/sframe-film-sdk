import { CharacterRig } from "../../character-rig"
import { createBirdMotion } from "./bird-behavior"
import { installAnimalExpressions } from "../animal-expressions"

export class BirdRig extends CharacterRig {
  constructor() {
    super(createBirdMotion())
    const body = this.addPart({ id: "body", name: "Thân", asset: "body" })
    const head = this.addPart({ id: "head", name: "Đầu", asset: "head", joint: { parentId: body.id, x: 32, y: -12, zIndex: 2 } })
    head.addPart({ id: "eye", name: "Mắt", asset: "eye", joint: { x: 6, y: -4, zIndex: 1 } })
    head.addPart({ id: "beak", name: "Mỏ", asset: "beak", joint: { x: 19, y: 2 } })
    this.addPart({ id: "tail", name: "Đuôi", asset: "tail", anchors: [{ id: "tailEnd", local: [-35, 0] }], joint: { parentId: body.id, x: -35, zIndex: -1 } })
    for (const near of [false, true]) {
      this.addPart({
        id: near ? "nearWing" : "farWing", name: near ? "Cánh gần" : "Cánh xa",
        asset: near ? "nearWing" : "farWing", anchors: [{ id: near ? "nearTip" : "farTip", local: [-48, -48] }],
        joint: { parentId: body.id, x: near ? -8 : 4, y: -8, zIndex: near ? 1 : -2 },
      })
    }
    installAnimalExpressions(this, { eyes: ["eye"], head: { dip: 3, tilt: 0.18 } })
  }
}
