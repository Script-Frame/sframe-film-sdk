import { addNoseTwitch } from "./rabbit-behavior"
import { QuadrupedRig } from "./quadruped-rig"

export class RabbitRig extends QuadrupedRig {
  constructor() {
    super({ tailSegments: 1, earLength: 2.2, earAngle: -0.2, muzzleX: -4, hindWidth: 1.55 })
    addNoseTwitch(this.getPart("nose"))
  }
}
