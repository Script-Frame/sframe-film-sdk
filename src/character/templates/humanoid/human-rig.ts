import { humanProjection } from "./human-view"
import type { HumanDirection } from "./human-view"
import { attachProfile } from "./human-profile"
import type { ProfileEquipment } from "./human-profile"
import { measureHuman } from "../../appearance/morphology/geometry"
import { CharacterRig } from "../../character-rig"
import { blinkMotion } from "./blink"
import { attachFace } from "./human-face-rig"
import type { HumanFaceRig } from "./human-face-rig"
import type { HandRig } from "./hand-rig"
import type { FootRig } from "./foot-rig"

import { parseHumanProportions } from "../../appearance/morphology/human-proportions"
import { installHumanActions } from "./human-behavior"
import type { HumanProportions } from "../../appearance/morphology/human-proportions"
export interface HumanModules {
  direction?: HumanDirection
  equipment?: ProfileEquipment
  hair?: boolean
  profileTurn?: boolean
  profileExpression?: boolean
  face?: HumanFaceRig
  hands?: HandRig
  feet?: FootRig
}

const sides = ["left", "right"] as const

// Origin at the ground between the feet. All measurements use design pixels.
export class HumanRig extends CharacterRig {
  readonly proportions: Readonly<Required<HumanProportions>>

  constructor(input: HumanProportions = {}, modules: HumanModules = {}) {
    const dimensions = parseHumanProportions(input)
    const { torsoLength, torsoWidth, armLength, legLength, limbWidth, headSize } = dimensions
    const projection = humanProjection(modules.direction ?? "front")
    if (modules.profileTurn && !projection.profile) throw Error("TURN_REQUIRES_PROFILE")
    if (modules.face && (projection.profile || projection.rear)) throw Error("FACE_REQUIRES_FRONT_VIEW")
    if (modules.profileExpression && !projection.profile) throw Error("EXPRESSION_REQUIRES_PROFILE")
    if (modules.equipment && !projection.profile) throw Error("EQUIPMENT_REQUIRES_PROFILE")
    const geometry = measureHuman(dimensions)
    const { shinLength, forearmLength, hip } = geometry
    super({
      chains: projection.profile ? [] : sides.flatMap(side => {
        const bend = side === "left" ? 1 as const : -1 as const
        return [
          { id: side + "HandAim", mode: "aim" as const, upper: side + "Hand", tipAngle: Math.PI / 2 },
          { id: side + "Reach", upper: side + "Arm", lower: side + "Elbow", length: forearmLength, bend, tipAngle: Math.PI / 2 },
          { id: side + "Step", upper: side + "Leg", lower: side + "Knee", length: shinLength, bend, tipAngle: Math.PI / 2 },
        ]
      }),
      capabilities: projection.profile || projection.rear ? [] : [blinkMotion()],
    })
    this.proportions = Object.freeze(dimensions)
    if (projection.profile) {
      attachProfile(this, dimensions, modules)
      installHumanActions(this, headSize, torsoLength)
      return
    }
    const body = this.addPart({
      id: "body", name: "Thân", asset: "body", artworkScale: [torsoWidth, torsoLength],
      joint: { y: geometry.bodyY },
    })
    const head = this.addPart({
      id: "head", name: "Đầu", asset: "head", sortingOrder: 2,
      artworkScale: [headSize, headSize],
      joint: { parentId: body.id, y: geometry.headY },
    })
    if (modules.hair !== false) head.addPart({
      id: "hair", name: "Tóc", asset: "hair", artworkScale: [headSize, headSize],
      joint: { y: -34 * headSize, zIndex: 2 },
    })
    if (!projection.rear) attachFace(head, headSize, modules.face, projection.offset)
    for (const side of sides) {
      const direction = side === "left" ? -1 : 1
      const label = side === "left" ? " trái" : " phải"
      const arm = this.addPart({
        id: side + "Arm",
        name: "Cánh tay" + label,
        asset: "arm", artworkScale: [limbWidth, armLength],
        sortingOrder: 1,
        joint: { parentId: body.id, x: direction * geometry.shoulderX * projection.width, y: geometry.shoulderY },
      })
      const elbow = arm.addPart({
        id: side + "Elbow",
        name: "Cẳng tay" + label,
        asset: "forearm", artworkScale: [limbWidth, armLength],
        joint: { y: geometry.upperArmLength },
      })
      const hand = elbow.addPart({
        id: side + "Hand",
        name: "Bàn tay" + label,
        asset: "hand",
        joint: { y: forearmLength, zIndex: 1 },
        anchors: [{ id: side + "Grip", local: [0, 5] }],
      })
      modules.hands?.attach(hand, side)
      const thigh = this.addPart({
        id: side + "Leg", name: "Đùi" + label, asset: "leg", sortingOrder: -1,
        artworkScale: [limbWidth, legLength],
        joint: { parentId: body.id, x: direction * geometry.hipX * projection.width, y: hip },
      })
      const knee = thigh.addPart({
        id: side + "Knee", name: "Cẳng chân" + label, asset: "shin",
        artworkScale: [limbWidth, legLength], joint: { y: shinLength },
      })
      const foot = knee.addPart({
        id: side + "Foot", name: "Bàn chân" + label, asset: "foot", joint: { y: shinLength },
        anchors: [{ id: side + "Sole", local: [0, 8] }],
      })
      modules.feet?.attach(foot, side)
    }
    installHumanActions(this, headSize, torsoLength)
  }
}
