import { addGestures, addHeadGestures, addScaleBlink } from "../behavior/actions/gestures"
import type { CharacterRig } from "../character-rig"

interface AnimalExpressions {
  eyes: readonly string[]
  head?: { dip: number; tilt: number }
  mouth?: { opening: number }
}

export function installAnimalExpressions(rig: CharacterRig, { eyes, head, mouth }: AnimalExpressions) {
  for (const id of eyes) addScaleBlink(rig.getPart(id))
  if (head) addHeadGestures(rig.getPart("head"), head.dip, head.tilt)
  if (mouth) {
    addGestures(rig.getPart("mouth"), {
      property: "scaleY", amplitude: mouth.opening, kind: "expression",
      actions: { open: [[0, 0], [1, 1], [2, 0]] },
    })
  }
}
