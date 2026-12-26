import { addPant } from "./dog-behavior"
import { QuadrupedRig } from "./quadruped-rig"

export class DogRig extends QuadrupedRig {
  constructor() {
    super({ tailSegments: 5, earLength: 1.3, earAngle: 1.85, muzzleX: -14 })
    const tongue = this.getPart("mouth").addPart({
      id: "tongue", name: "Lưỡi", asset: "tongue", joint: { y: 4, zIndex: 1 },
    })
    addPant(tongue)
  }
}
