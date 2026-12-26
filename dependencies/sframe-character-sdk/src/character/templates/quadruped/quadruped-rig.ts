import { parseQuadrupedProportions } from "../../appearance/morphology/quadruped-proportions"
import type { QuadrupedProportions } from "../../appearance/morphology/quadruped-proportions"
import { CharacterRig } from "../../character-rig"
import { installAnimalExpressions } from "../animal-expressions"

import { legs, createQuadrupedMotion } from "./quadruped-behavior"

// Side view. Selection follows anatomy while all limbs inherit body motion.
export class QuadrupedRig extends CharacterRig {
  constructor(input: QuadrupedProportions = {}) {
    const shape = parseQuadrupedProportions(input)
    const tail = Array.from({ length: shape.tailSegments }, (_, i) => "tail" + i)
    super(createQuadrupedMotion(tail))
    const body = this.addPart({ id: "body", name: "Thân", asset: "body", joint: { y: -45 } })
    body.addPart({ id: "chest", name: "Ngực", asset: "chest", joint: { zIndex: 1 } })
    const head = this.addPart({
      id: "head", name: "Đầu", joint: { parentId: body.id, x: -44, y: -32, zIndex: 5 },
    })
    head.addPart({ id: "face", name: "Khuôn mặt", asset: "face" })
    const eyes = head.addPart({ id: "eyes", name: "Mắt", joint: { x: -5, y: -1, zIndex: 2 } })
    const muzzle = head.addPart({ id: "muzzle", name: "Mõm", joint: { x: shape.muzzleX, y: 9, zIndex: 3 } })
    for (const side of ["left", "right"] as const) {
      const left = side === "left"
      const label = left ? " trái" : " phải"
      head.addPart({
        id: left ? "earLeft" : "earRight", name: "Tai" + label, asset: "ear",
        artworkScale: [1, shape.earLength],
        anchors: [{ id: side + "EarTip", local: [0, -24 * shape.earLength] }],
        joint: {
          x: left ? -28 : 25, y: left ? -23 : -25, zIndex: -1,
          rotation: left ? -0.35 - shape.earAngle : 0.38 + shape.earAngle,
        },
      })
      eyes.addPart({ id: side + "Eye", name: "Mắt" + label, asset: "eye", joint: { x: left ? -18 : 18 } })
      muzzle.addPart({ id: side + "Cheek", name: "Má" + label, asset: side + "Cheek" })
    }
    muzzle.addPart({ id: "nose", name: "Mũi", asset: "nose" })
    muzzle.addPart({ id: "mouth", name: "Miệng", asset: "mouth" })
    for (const [i, id] of tail.entries()) {
      const parent = i ? this.getPart(tail[i - 1]) : this
      parent.addPart({
        id, name: i ? "Đốt đuôi " + i : "Đuôi", asset: id,
        joint: i ? { x: 16, rotation: -0.22, zIndex: -2 } : { parentId: body.id, x: 40, y: -1, rotation: -0.62, zIndex: -2 },
      })
    }
    for (const [i, id] of legs.entries()) {
      const label = ["sau xa", "trước xa", "sau gần", "trước gần"][i]
      const leg = this.addPart({
        id, name: "Chân " + label, asset: i < 2 ? "farLeg" : "nearLeg",
        artworkScale: [id.startsWith("back") ? shape.hindWidth : 1, 1],
        joint: { parentId: body.id, x: [25, -43, 34, -34][i], y: 4, zIndex: i < 2 ? -1 : 1 },
      })
      leg.addPart({ id: id + "Paw", name: "Bàn chân " + label, asset: i < 2 ? "farPaw" : "nearPaw", anchors: [{ id: id + "Pad", local: [-3, 34] }], joint: { zIndex: 1 } })
    }
    installAnimalExpressions(this, { eyes: ["leftEye", "rightEye"], head: { dip: 4, tilt: 0.16 }, mouth: { opening: 0.4 } })
  }
}
