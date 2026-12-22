import type { CharacterObject } from "../../character-instance"
import type { PlayOptions } from "../behavior-schema"

const expressions = {
  happy: ["raise", "lift", "smile"],
  sad: ["worry", "drop", "frown"],
  angry: ["knit", "lift", "frown"],
  surprised: ["raise", "drop", "round"],
} as const

export function playEmotion(face: CharacterObject, expression: keyof typeof expressions, options: PlayOptions) {
  if (!Object.hasOwn(expressions, expression)) throw Error("UNKNOWN_EXPRESSION " + expression)
  const [brow, cheek, lips] = expressions[expression]
  const mouth = face.child("mouth")
  const play = (part: CharacterObject, action: string) =>
    part.play(action, { ...options, id: options.id + "_" + action + "_" + part.partId })
  const actions = ["left", "right"].flatMap(side => [
    play(face.child(side + "Brow"), brow),
    play(face.child(side + "Cheek"), cheek),
  ])
  if (lips === "round") actions.push(play(mouth, "round"), play(mouth, "open"))
  else actions.push(play(mouth.child("leftCorner"), lips), play(mouth.child("rightCorner"), lips))
  return actions
}
