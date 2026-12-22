import { addWingFlap } from "./dragon-behavior"
import { QuadrupedRig } from "../quadruped/quadruped-rig"

export class DragonRig extends QuadrupedRig {
  constructor(options: ConstructorParameters<typeof QuadrupedRig>[0] = {}) {
    super(options)
    const head = this.getPart("head")
    for (const near of [false, true]) {
      const side = near ? "near" : "far"
      const label = near ? " gần" : " xa"
      head.addPart({
        id: side + "Horn", name: "Sừng" + label, asset: "horn",
        joint: { x: near ? 12 : -10, y: -27, zIndex: near ? 2 : -2 },
      })
      const wing = this.addPart({
        id: side + "Wing", name: "Cánh" + label, asset: side + "Wing",
        joint: { parentId: "body", x: -8, y: -12, zIndex: near ? 3 : -3 },
      })
      addWingFlap(wing, near)
    }
  }
}
