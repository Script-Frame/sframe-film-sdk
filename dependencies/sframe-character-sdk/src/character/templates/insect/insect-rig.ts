import { CharacterRig } from "../../character-rig"
import { createInsectMotion } from "./insect-behavior"
import { installAnimalExpressions } from "../animal-expressions"

export class InsectRig extends CharacterRig {
  constructor() {
    const legs = Array.from({ length: 6 }, (_, i) => "leg" + i)
    super(createInsectMotion(legs))
    const body = this.addPart({ id: "thorax", name: "Ngực", asset: "thorax" })
    this.addPart({ id: "abdomen", name: "Bụng", asset: "abdomen", joint: { parentId: body.id, x: -24, zIndex: -1 } })
    const head = this.addPart({ id: "head", name: "Đầu", asset: "head", joint: { parentId: body.id, x: 25, y: -5, zIndex: 3 } })
    head.addPart({ id: "eye", name: "Mắt", asset: "eye", joint: { x: 7, y: -2, zIndex: 1 } })
    for (const near of [true, false]) {
      head.addPart({ id: near ? "nearAntenna" : "farAntenna", name: near ? "Râu gần" : "Râu xa", asset: "antenna",
        joint: { x: near ? -6 : 6, y: -15, rotation: near ? -0.32 : 0.5, zIndex: -1 } })
      this.addPart({ id: near ? "nearWing" : "farWing", name: near ? "Cánh gần" : "Cánh xa", asset: "wing", anchors: [{ id: near ? "nearTip" : "farTip", local: [0, -46] }],
        joint: { parentId: body.id, x: near ? -5 : 3, y: -12, rotation: near ? -0.8 : -0.23, zIndex: near ? 1 : -2 } })
    }
    for (const [i,id] of legs.entries()) {
      const near = i < 3
      this.addPart({ id, name: "Chân " + (near ? "gần " : "xa ") + (i % 3 + 1), asset: "leg", anchors: [{ id: id + "End", local: [0, 23] }],
        joint: { parentId: body.id, x: (i % 3 - 1) * 13 + (near ? -3 : 3), y: 11,
          rotation: (1 - i % 3) * 0.58 + (near ? 0.17 : -0.17), zIndex: near ? 1 : -2 } })
    }
    installAnimalExpressions(this, { eyes: ["eye"] })
  }
}
