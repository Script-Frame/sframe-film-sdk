import { QuadrupedRig } from "./quadruped-rig"

export class CatRig extends QuadrupedRig {
  constructor() {
    super()
    for (const side of ["left", "right"]) {
      this.getPart("muzzle").addPart({
        id: side + "Whiskers",
        name: side === "left" ? "Râu trái" : "Râu phải",
        asset: side + "Whiskers",
        joint: { zIndex: 1 },
      })
    }
  }
}
