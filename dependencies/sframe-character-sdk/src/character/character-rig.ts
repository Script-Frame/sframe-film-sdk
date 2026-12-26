import { createArtworkBinding } from "./appearance/skin/artwork-binding"
import { compileSkins } from "./appearance/skin/skins"
import type { BoundCharacter } from "./character-model"
import { buildCharacterModel } from "./character-model"
import { PartContainer } from "./rig/part-prefab"
import type { ResolveArtwork } from "./rig/part-prefab"
import { assemblySchema } from "./character-schema"
import type { AssemblyInput, CharacterDefinition } from "./character-schema"
import type { SkinInput } from "./appearance/appearance-schema"
import type { FilmAsset } from "../core/drawing/drawing-types"

const rigSchema = assemblySchema.omit({ id: true, revision: true, name: true, children: true })

type Rig = Omit<AssemblyInput, "id" | "revision" | "name" | "children">
type Identity = Pick<CharacterDefinition, "id" | "name" | "revision">

export class CharacterRig extends PartContainer {
  readonly #rig: Rig
  constructor(rig: Rig = {}) {
    super()
    this.#rig = rigSchema.parse(rig)
  }
  fork() {
    const rig = new CharacterRig(this.#rig)
    for (const child of this.children) child.copyInto(rig)
    return rig
  }
  get requiredAssets() {
    return [...new Set(Array.from(this.descendants()).flatMap((part) => (part.asset ? [part.asset] : [])))]
  }
  bindSkin(input: SkinInput): BoundCharacter {
    const binding = createArtworkBinding(input)
    const model = this.#compile(binding.skin, binding.appearance, binding.images)
    binding.validateCoverage()
    return model
  }
  // Compile all replacements once. Timeline changes carry only slot references.
  bindSkins(base: SkinInput, skins: SkinInput[], patches: SkinInput[] = []) {
    return compileSkins(this, base, skins, patches)
  }
  createSkeleton(identity: Identity): BoundCharacter {
    return this.#compile(identity, () => undefined, new Map())
  }
  #compile(
    { id, name, revision }: Identity,
    appearance: ResolveArtwork,
    images: Map<string, FilmAsset>,
  ): BoundCharacter {
    const children = this.children.map((part) => part.assemble(appearance))
    const controls = [...(this.#rig.controls ?? [])]
    const capabilities = [...(this.#rig.capabilities ?? [])]
    for (const part of this.descendants()) {
      controls.push(...part.controls)
      capabilities.push(...part.capabilities)
    }
    return buildCharacterModel(
      {
        ...this.#rig,
        id,
        name,
        revision,
        children,
        controls,
        capabilities,
      },
      [...images.values()],
    )
  }
}
