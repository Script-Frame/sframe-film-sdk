import { addDigitActions } from "./digit-behavior"
import { CharacterRig } from "../../character-rig"
import type { PartPrefab } from "../../rig/part-prefab"
import type { CharacterObject } from "../../character-instance"
import type { PlayOptions } from "../../behavior/behavior-schema"

type Side = "left" | "right"
const digits = ["Thumb", "Index", "Middle", "Ring", "Little"]
const labels = ["cái", "trỏ", "giữa", "áp út", "út"]

export abstract class DigitRig {
  abstract readonly kind: "finger" | "toe"

  createStandaloneRig(side: Side) {
    const rig = new CharacterRig()
    const hand = this.kind === "finger"
    const parent = rig.addPart({
      id: side + (hand ? "Hand" : "Foot"), name: hand ? "Bàn tay" : "Bàn chân",
      asset: hand ? "hand" : "foot",
    })
    this.attach(parent, side)
    return rig
  }

  private digitId(side: Side, index: number) {
    return side + (this.kind === "finger" ? digits[index] : "Toe" + (index + 1))
  }

  attach(parent: PartPrefab, side: Side) {
    if (side !== "left" && side !== "right") throw Error("INVALID_SIDE " + side)
    const hand = this.kind === "finger"
    const sign = side === "left" ? -1 : 1
    const suffix = side === "left" ? " trái" : " phải"
    for (const index of digits.keys()) {
      const id = this.digitId(side, index)
      const name = (hand ? "Ngón tay " : "Ngón chân ") + labels[index] + suffix
      const length = hand ? [3.2, 4.5, 5, 4.5, 3.6][index] : 2.5 - index * 0.25
      const spread = hand ? [0.92, 0.19, 0.04, -0.13, -0.32][index] : [0.28, 0.14, 0.03, -0.14, -0.28][index]
      const x = sign * (hand ? [-7, -5.8, -1.9, 2, 5.9][index] : (index - 2) * 5)
      const base = parent.addPart({
        id, name, asset: this.kind, artworkScale: [1, length / 4],
        joint: { x, y: hand ? (index ? 6 : 1) : 3, rotation: spread * sign, zIndex: 1 },
      })
      const tip = base.addPart({
        id: id + "Tip", name: "Đầu " + name.toLowerCase(), asset: this.kind + "Tip",
        artworkScale: [1, length / 4], joint: { y: length },
        anchors: [{ id: id + "End", local: [0, length] }],
      })
      addDigitActions(base, tip, spread, sign, hand, index)
    }
  }

  curl(parent: CharacterObject, options: PlayOptions) {
    const name = this.kind === "finger" ? "Hand" : "Foot"
    if (parent.partId !== "left" + name && parent.partId !== "right" + name)
      throw Error("INVALID_DIGIT_PARENT " + parent.id)
    const side = parent.partId === "left" + name ? "left" : "right"
    return digits.flatMap((_, index) => {
      const id = this.digitId(side, index)
      const base = parent.child(id)
      const cue = options.id + "_" + index
      return [
        base.play("curl", { ...options, id: cue + "_bend" }),
        base.play("fold", { ...options, id: cue + "_fold" }),
        base.child(id + "Tip").play("curl", { ...options, id: cue + "_tip" }),
      ]
    })
  }
}
