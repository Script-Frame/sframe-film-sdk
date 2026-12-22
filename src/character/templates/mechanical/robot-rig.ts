import { addHover, addScan, addWave } from "./robot-behavior"
import { CharacterRig } from "../../character-rig"

export class RobotRig extends CharacterRig {
  constructor() {
    super()
    const body = this.addPart({ id: "body", name: "Thân", asset: "body" })
    addHover(body)
    this.addPart({ id: "base", name: "Đế", asset: "base", joint: { parentId: body.id, y: 33, zIndex: -1 } })
    const head = this.addPart({ id: "head", name: "Đầu", asset: "head", joint: { parentId: body.id, y: -64, zIndex: 1 } })
    addScan(head)
    for (const side of ["left","right"]) {
      const sign = side === "left" ? -1 : 1
      const label = sign < 0 ? " trái" : " phải"
      head.addPart({ id: side + "Eye", name: "Mắt" + label, asset: "eye", joint: { x: sign * 19, zIndex: 1 } })
      const arm = this.addPart({ id: side + "Arm", name: "Tay" + label, asset: "arm",
        joint: { parentId: body.id, x: sign * 35, y: -15 } })
      arm.addPart({ id: side + "Hand", name: "Bàn tay" + label, asset: "hand", joint: { y: 34 } })
      addWave(arm, sign)
    }
  }
}
