import { addTongueFlick } from "./snake-behavior"
import { z } from "zod"
import { CharacterRig } from "../../character-rig"
import type { PartPrefab } from "../../rig/part-prefab"
import { createSnakeMotion } from "./snake-behavior"

export class SnakeRig extends CharacterRig {
  constructor(count = 12) {
    const segments = Array.from({ length: z.int().min(3).max(32).parse(count) }, (_, i) => "segment" + i)
    super(createSnakeMotion(segments))
    const head = this.addPart({ id: "head", name: "Đầu", asset: "head", joint: { zIndex: 1 } })
    head.addPart({ id: "eye", name: "Mắt", asset: "eye", joint: { x: 6, y: -4, zIndex: 1 } })
    const tongue = head.addPart({ id: "tongue", name: "Lưỡi", asset: "tongue", joint: { x: 12, y: 4, zIndex: -1 } })
    addTongueFlick(tongue)
    let parent: PartPrefab = head
    for (const [i,id] of segments.entries()) {
      const size = Math.min(1, (count - i + 1) / 6)
      parent = parent.addPart({ id, name: "Đốt " + (i + 1), asset: "segment",
        artworkScale: [1, size], joint: { x: -14, zIndex: -1 } })
    }
  }
}
