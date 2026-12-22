import { pivots, soleHeight } from "./solvers/foot-solver"
import { spineLengths } from "./human-balance"
import { measureProfile } from "../../appearance/morphology/geometry"
import type { HumanProportions } from "../../appearance/morphology/human-proportions"
import type { CharacterRig } from "../../character-rig"
import type { HumanModules } from "./human-rig"
import { addScaleBlink } from "../../behavior/actions/gestures"

export interface ProfileEquipment {
  skirt?: boolean
  ribbon?: boolean
  ponytail?: boolean
  held?: { id: string; name: string; asset: string; hand: "left" | "right" }
}

export function attachProfile(rig: CharacterRig, shape: Required<HumanProportions>, modules: HumanModules) {
  const { arm, leg, shoulder, head } = measureProfile(shape)
  const { torsoWidth, torsoLength, limbWidth, armLength, legLength, headSize } = shape
  const equipment = modules.equipment
  if (equipment?.held && !["left", "right"].includes(equipment.held.hand))
    throw Error("INVALID_HELD_HAND")
  const { lumbar, thoracic } = spineLengths(shoulder)
  function pivot(id: string, name: string, parentId?: string, y = 0) {
    rig.addPart({ id, name, selectable: false, joint: { parentId, y } })
  }
  pivot("pelvis", "Hông")
  pivot("lowerSpine", "Lưng dưới", "pelvis")
  pivot("upperSpine", "Lưng trên", "lowerSpine", -lumbar)
  pivot("chest", "Ngực", "upperSpine", -thoracic)
  pivot("neck", "Cổ", "chest")
  const body = rig.addPart({ id: "body", joint: { parentId: "upperSpine", y: lumbar }, name: "Thân", asset: "body", sortingOrder: 15, artworkScale: [torsoWidth, torsoLength] })
  if (equipment?.skirt) body.addPart({ id: "skirt", name: "Tà áo", asset: "skirt", joint: { parentId: "pelvis", x: -8, y: 5 }, sortingOrder: 10 })
  if (equipment?.ribbon) body.addPart({ id: "ribbon", name: "Đai lụa", asset: "ribbon", joint: { parentId: "pelvis", x: -16, y: -4 }, sortingOrder: 11 })
  const artworkScale: [number, number] = [headSize, headSize]
  const skull = rig.addPart({ id: "head", name: "Đầu", asset: "head", artworkScale, joint: { parentId: "neck", x: 2, y: shoulder - head }, sortingOrder: 20 })
  if (equipment?.ponytail && modules.hair === false) throw Error("PONYTAIL_REQUIRES_HAIR")
  if (modules.hair !== false) {
    const hair = skull.addPart({ id: "hair", name: "Tóc", asset: "hair", artworkScale, sortingOrder: 22 })
    if (equipment?.ponytail) hair.addPart({ id: "tail", name: "Đuôi tóc", asset: "tail", joint: { x: -24 * headSize, y: -30 * headSize }, sortingOrder: 1 })
  }
  const eye = skull.addPart({ id: "eye", name: "Mắt", asset: "eye", artworkScale, joint: { x: 17 * headSize, y: 3 * headSize }, sortingOrder: 23 })
  addScaleBlink(eye)
  if (modules.profileTurn) {
    skull.addPart({ id: "otherEye", name: "Mắt bên kia", asset: "eye", artworkScale, joint: { y: 3 * headSize }, sortingOrder: 23 })
    if (modules.profileExpression)
      skull.addPart({ id: "otherBrow", name: "Mày bên kia", asset: "brow", artworkScale, joint: { y: -3 * headSize }, sortingOrder: 24 })
    skull.addPart({ id: "nose", name: "Mũi", asset: "nose", artworkScale, joint: { y: 7 * headSize }, sortingOrder: 21 })
    skull.addPart({ id: "frontHead", name: "Mặt chính diện", asset: "frontHead", artworkScale, sortingOrder: 21 })
    body.addPart({ id: "frontBody", name: "Vạt trước", asset: "frontBody", artworkScale: [torsoWidth, torsoLength], sortingOrder: 16 })
    skull.addPart({ id: "rearHead", name: "Gáy", asset: "rearHead", artworkScale, sortingOrder: 25 })
    body.addPart({ id: "rearBody", name: "Lưng áo", asset: "rearBody", artworkScale: [torsoWidth, torsoLength], sortingOrder: 16 })
  }
  if (modules.profileExpression) {
    skull.addPart({ id: "brow", name: "Lông mày", asset: "brow", artworkScale, joint: { x: 16 * headSize, y: -3 * headSize }, sortingOrder: 24 })
    skull.addPart({ id: "mouth", name: "Miệng", asset: "mouth", artworkScale, joint: { x: 19 * headSize, y: 15 * headSize }, sortingOrder: 24 })
  }
  for (const side of ["left", "right"] as const) {
    pivot(side + "Clavicle", "Xương đòn " + side, "chest")
    const near = side === "right"
    const label = near ? " phải" : " trái"
    function limb(kind: "arm" | "leg") {
      const isArm = kind === "arm"
      const length = isArm ? arm : leg
      const order = isArm ? (near ? 30 : 2) : (near ? 7 : 4)
      const artworkScale: [number, number] = [isArm ? armLength : legLength, limbWidth]
      const start = rig.addPart({
        id: side + (isArm ? "Arm" : "Leg"), name: (isArm ? "Tay" : "Chân") + label,
        asset: isArm ? "arm" : "leg", artworkScale, sortingOrder: order,
        joint: { parentId: isArm ? side + "Clavicle" : "pelvis", rotation: Math.PI / 2 },
      })
      const middle = start.addPart({
        id: side + (isArm ? "Elbow" : "Knee"), name: (isArm ? "Cẳng tay" : "Cẳng chân") + label,
        asset: isArm ? "forearm" : "shin", artworkScale, joint: { x: length }, sortingOrder: order + 1,
      })
      return middle.addPart({
        id: side + (isArm ? "Hand" : "Foot"), name: (isArm ? "Bàn tay" : "Bàn chân") + label,
        asset: isArm ? "hand" : "foot", joint: { x: length, rotation: -Math.PI / 2 }, sortingOrder: order + 2,
        anchors: isArm ? [{ id: side + "Grip", local: [0, 0] }] : [
          { id: side + "Sole", local: [pivots.sole, soleHeight] },
          { id: side + "Heel", local: [pivots.heel, soleHeight] },
          { id: side + "ToePivot", local: [pivots.toe, soleHeight] },
        ],
      })
    }
    const hand = limb("arm")
    const held = equipment?.held
    if (held?.hand === side) hand.addPart({ id: held.id, name: held.name, asset: held.asset, sortingOrder: 40 })
    modules.hands?.attach(hand, side)
    const foot = limb("leg")
    modules.feet?.attach(foot, side)
  }
}
