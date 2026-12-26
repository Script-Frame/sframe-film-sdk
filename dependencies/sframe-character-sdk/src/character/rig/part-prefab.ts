import { freeze } from "../../core/compiler/immutable"
import type { CharacterPart } from "../character-model"
import { definitionSchema, partControlSchema, prefabPartSchema } from "../character-schema"
import type { PartControlInput, PartMotion, PrefabPartInput, CharacterDefinition } from "../character-schema"

const { controls, capabilities } = definitionSchema.shape
export type ResolveArtwork = (part: string, asset: string, scale?: [number, number]) => CharacterPart["appearance"]

export class PartContainer {
  readonly #children: PartPrefab[] = []
  get children(): readonly PartPrefab[] {
    return this.#children.slice()
  }
  addPart(input: PrefabPartInput) {
    const child = new PartPrefab(input)
    if (this.#children.some((item) => item.id === child.id)) throw Error("DUPLICATE_ID " + child.id)
    this.#children.push(child)
    return child
  }
  *descendants(): Generator<PartPrefab> {
    for (const child of this.#children) {
      yield child
      yield* child.descendants()
    }
  }
  getPart(id: string) {
    const matches = Array.from(this.descendants()).filter((item) => item.id === id)
    if (matches.length !== 1) throw Error((matches.length ? "DUPLICATE_ID " : "UNKNOWN_PART ") + id)
    return matches[0]
  }
}

export class PartPrefab extends PartContainer {
  readonly #controls: CharacterDefinition["controls"] = []
  readonly #motions: CharacterDefinition["capabilities"] = []
  defineControl(input: PartControlInput) {
    const { property, factor, ...control } = partControlSchema.parse(input)
    this.#controls.push({ ...control, targets: [{ boneId: this.id, property, factor }] })
    return control.id
  }
  defineAction(name: string, motion: PartMotion) {
    this.#motions.push(capabilities.element.parse({ ...motion, binding: { partId: this.id, name } }))
  }
  get controls() {
    return controls.parse(this.#controls)
  }
  get capabilities() {
    return capabilities.parse(this.#motions)
  }
  readonly #data: PrefabPartInput
  constructor(input: PrefabPartInput) {
    super()
    this.#data = freeze(prefabPartSchema.parse(input))
  }
  copyInto(container: PartContainer) {
    const part = container.addPart(this.#data)
    part.#controls.push(...this.controls)
    part.#motions.push(...this.capabilities)
    for (const child of this.children) child.copyInto(part)
  }
  get id() {
    return this.#data.id
  }
  get asset() {
    return this.#data.asset
  }
  get name() {
    return this.#data.name
  }
  /** Returns a detached authoring tree. A bound skin never retains mutable prefab nodes. */
  assemble(appearance: ResolveArtwork): CharacterPart {
    const { asset, artworkScale, ...part } = this.#data
    return {
      ...part,
      appearance: asset === undefined ? undefined : appearance(part.id, asset, artworkScale),
      children: this.children.map((child) => child.assemble(appearance)),
    }
  }
}
