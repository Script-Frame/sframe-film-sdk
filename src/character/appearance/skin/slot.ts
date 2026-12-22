import type { CharacterDefinition } from "../../schema"

type Variant = CharacterDefinition["variants"][number]
export type SlotReference = Pick<Variant, "id" | "revision">
export function getVariantKey(ref: SlotReference) {
  return ref.id + "@" + ref.revision
}
