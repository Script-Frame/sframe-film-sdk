import { buildLegoPack, loadLegoPack } from "../../library/lego-pack"
import { buildCharacterGraph, createCharacterCore } from "../character-graph"
import { unwrap } from "../../lego/core/result"
import { encode } from "../../lego/serialization/graph-codec"
import { z } from "zod"
import { assets } from "../../core/drawing/drawing-schema"
import { freeze } from "../../core/compiler/immutable"
import { compileCharacter } from "../character-definition"
import { bindCharacterDefinition } from "../character-model"
import type { BoundCharacter } from "../character-model"
import { skinSchema } from "../appearance/appearance-schema"
import type { SkinInput } from "../appearance/appearance-schema"
import { definitionSchema, id, partControlSchema, prefabPartSchema } from "../character-schema"

import type { PartModule } from "../binding/part-modules"
import { editParts } from "../binding/part-modules"

const moduleSchema = z.strictObject({
  parent: id,
  part: prefabPartSchema.omit({ asset: true }),
  artwork: skinSchema.shape.assets.valueType.optional(),
  controls: z.array(partControlSchema).optional(),
  actions: z
    .array(z.strictObject({ name: id, motion: definitionSchema.shape.capabilities.element.omit({ binding: true }) }))
    .optional(),
})

const pack = z.strictObject({
  definition: definitionSchema,
  modules: z.array(moduleSchema),
  assets,
  parts: z.array(skinSchema),
  files: z.record(z.string(), z.array(z.int().min(0).max(255)).min(1)),
})

// Data only. No dynamic imports or filesystem access during unpack.
export function readCharacterPack(json: string) {
  const core = createCharacterCore()
  const loaded = unwrap(loadLegoPack(core, json))
  const data = pack.parse({
    ...pack.omit({ files: true }).parse(loaded.model),
    files: Object.fromEntries(loaded.manifest.assets.map((path) => [path, loaded.files[path]])),
  })
  const definition = compileCharacter(data.definition)
  if (loaded.manifest.pack.typeId !== definition.id || loaded.manifest.pack.version !== definition.revision + ".0.0")
    throw Error("PACK_VERSION")
  const expected = buildCharacterGraph(definition)
  const actual = { ...loaded.graph, definitions: loaded.graph.definitions.map(({ source, ...block }) => block) }
  if (unwrap(core.serialize(expected)) !== encode(actual)) throw Error("PACK_RIG_MISMATCH")
  const paths = new Set(data.assets.map((a) => a.path))
  const ids = new Set(data.assets.map((a) => a.id))
  if (ids.size !== data.assets.length) throw Error("DUPLICATE_PACK_ASSET")
  for (const variant of definition.variants)
    for (const { node } of variant.shapes) {
      const ref = node.kind === "sprite" ? node.assetId : node.kind === "text" ? node.fontId : undefined
      if (ref && !data.assets.some((a) => a.id === ref && a.kind === (node.kind === "sprite" ? "image" : "font")))
        throw Error("MISSING_PACK_ASSET " + ref)
    }
  editParts(data.modules, [])
  for (const module of data.modules) {
    const art = module.artwork
    if (art && !Array.isArray(art)) paths.add(art.path)
  }
  const keys = new Set<string>()
  for (const part of data.parts) {
    if (keys.has(part.id)) throw Error("DUPLICATE_PACK_PART " + part.id)
    keys.add(part.id)
    for (const art of [
      ...Object.values(part.assets),
      ...Object.values(part.alternatives).flatMap((group) => Object.values(group)),
    ]) {
      if (!Array.isArray(art)) paths.add(art.path)
    }
  }
  for (const path of paths) if (!Object.hasOwn(data.files, path)) throw Error("MISSING_PACK_FILE " + path)
  for (const path of Object.keys(data.files)) if (!paths.has(path)) throw Error("UNUSED_PACK_FILE " + path)
  freeze(data)
  return {
    model: bindCharacterDefinition(definition, data.assets),
    parts: data.parts,
    modules: data.modules,
    file(path: string) {
      if (!paths.has(path)) throw Error("UNKNOWN_PACK_FILE " + path)
      return Uint8Array.from(data.files[path])
    },
  }
}

export function writeCharacterPack(
  model: BoundCharacter,
  {
    parts = [],
    files = new Map(),
    modules = [],
  }: {
    parts?: readonly SkinInput[]
    files?: ReadonlyMap<string, Uint8Array>
    modules?: readonly PartModule[]
  } = {},
) {
  const { id, revision } = model.definition
  const json = unwrap(
    buildLegoPack(
      createCharacterCore(),
      { typeId: id, version: revision + ".0.0" },
      model.graph,
      Object.fromEntries(Array.from(files, ([path, bytes]) => [path, Array.from(bytes)])),
      { definition: model.definition, assets: model.assets, parts, modules },
    ),
  )
  readCharacterPack(json)
  return json
}
