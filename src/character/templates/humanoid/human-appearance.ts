import type { CharacterSkin } from "../../appearance/appearance"

const artworkGroups = {
  head: ["head", "frontHead", "rearHead", "nose", "cheek"],
  hair: ["hair", "tail"],
  eyes: ["eye", "pupil", "glint", "lid", "brow"],
  mouth: ["mouth", "corner", "upperLip", "lowerLip", "teeth", "tongue"],
  clothing: ["skirt", "ribbon"],
  body: ["body", "frontBody", "rearBody"],
  arms: ["arm", "forearm", "hand", "finger", "fingerTip"],
  legs: ["leg", "shin", "foot", "toe", "toeTip"],
} as const

// Optional facial and digit modules extend the set of required artwork.
export function humanAppearanceGroups(skin: CharacterSkin, held?: string) {
  const required = new Set(Object.keys(skin.base.assets))
  const groups: Record<string, string[]> = {}
  for (const [name, keys] of Object.entries(artworkGroups)) {
    const active = keys.filter((key) => required.has(key))
    if (active.length) groups[name] = active
    for (const key of active) required.delete(key)
  }
  if (held) {
    required.delete(held)
    groups.accessories = [held]
  }
  for (const key of required) {
    if (Object.hasOwn(groups, key)) throw Error("AMBIGUOUS_APPEARANCE_GROUP " + key)
    groups[key] = [key]
  }
  return groups
}
