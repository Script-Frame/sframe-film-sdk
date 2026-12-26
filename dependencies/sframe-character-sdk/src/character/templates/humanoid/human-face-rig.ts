import { addPupilMotion, addMouthOpening, addNoseMotion, addBrowMotion, addCheekMotion, addCornerMotion, addMouthWidth, addLipMotion } from "./face-behavior"
import { playEmotion } from "../../behavior/emotions/facial-emotions"
import { CharacterRig } from "../../character-rig"
import type { PartPrefab } from "../../rig/part-prefab"
import { addBlink, blinkMotion } from "./blink"

export function attachFace(head: PartPrefab, size: number, detail?: HumanFaceRig, offset = 0) {
  const artworkScale: [number, number] = [size, size]
  const face = head.addPart({ id: "face", name: "Khuôn mặt", joint: { x: offset * size, zIndex: 1 } })
  const mouth = face.addPart({
    id: "mouth",
    name: "Miệng",
    asset: "mouth", artworkScale,
    joint: { y: 18 * size, zIndex: 1 },
    anchors: [{ id: "lip", local: [0, 0] }],
  })
  addMouthOpening(mouth)
  detail?.attachFeatures(face, mouth, size)
  for (const side of ["left", "right"] as const) {
    const direction = side === "left" ? -1 : 1
    const label = side === "left" ? " trái" : " phải"
    const eye = face.addPart({
      id: side + "Eye",
      name: "Mắt" + label,
      asset: "eye", artworkScale,
      joint: {
        x: direction * 17 * size,
        zIndex: 1,
        aperture: { lidId: side + "Lid", width: 18 * size, height: 22 * size, upperShare: 0.55 },
      },
    })
    addBlink(eye, side + "Blink", side + "Wink")
    const pupil = eye.addPart({
      id: side + "Pupil",
      name: "Con ngươi" + label,
      asset: "pupil", artworkScale,
      joint: { zIndex: 1 },
    })
    addPupilMotion(pupil, size)
    pupil.addPart({
      id: side + "Glint",
      name: "Ánh mắt" + label,
      asset: "glint", artworkScale,
      joint: { x: size, y: -2 * size, zIndex: 1 },
    })
    eye.addPart({ id: side + "Lid", name: "Mí mắt" + label, asset: "lid", artworkScale, joint: { y: -7 * size, zIndex: 3 } })
  }
}

// Expressions expand into ordinary local actions. The scheduler still checks each channel.
export class HumanFaceRig {
  createStandaloneRig() {
    const rig = new CharacterRig({ capabilities: [blinkMotion()] })
    const head = rig.addPart({ id: "head", name: "Đầu", asset: "head" })
    head.addPart({ id: "hair", name: "Tóc", asset: "hair", joint: { y: -34, zIndex: 2 } })
    attachFace(head, 1, this)
    return rig
  }

  attachFeatures(face: PartPrefab, mouth: PartPrefab, size: number) {
    const artworkScale: [number, number] = [size, size]
    const feature = (parent: PartPrefab, id: string, name: string, asset: string, x: number, y: number) =>
      parent.addPart({ id, name, asset, artworkScale, joint: { x: x * size, y: y * size, zIndex: 1 } })
    const nose = feature(face, "nose", "Mũi", "nose", 0, 10)
    addNoseMotion(nose, size)
    for (const side of ["left", "right"]) {
      const sign = side === "left" ? -1 : 1
      const label = side === "left" ? " trái" : " phải"
      const brow = feature(face, side + "Brow", "Lông mày" + label, "brow", 17 * sign, -15)
      addBrowMotion(brow, size, sign)
      const cheek = feature(face, side + "Cheek", "Má" + label, "cheek", 31 * sign, 12)
      addCheekMotion(cheek, size)
      const corner = feature(mouth, side + "Corner", "Khóe miệng" + label, "corner", 7 * sign, 0)
      addCornerMotion(corner, sign)
    }
    addMouthWidth(mouth)
    const upper = feature(mouth, "upperLip", "Môi trên", "upperLip", 0, -3)
    feature(upper, "teeth", "Răng", "teeth", 0, 1.5)
    const jaw = mouth.addPart({ id: "jaw", name: "Hàm", joint: { y: size, zIndex: 2 } })
    const lower = feature(jaw, "lowerLip", "Môi dưới", "lowerLip", 0, 2)
    const tongue = feature(jaw, "tongue", "Lưỡi", "tongue", 0, 0)
    for (const part of [upper, lower, jaw, tongue]) {
      addLipMotion(part, size)
    }
  }

  readonly play = playEmotion
}
