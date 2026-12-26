import { z } from "zod"
import { attempt, fail, unwrap } from "../lego/core/result"
import { indexBy } from "../lego/core/registry"
import { canonical, key, parseDefinition } from "../lego/serialization/graph-codec"
import type { Graph, LegoCore, Ref, LegoBlock, Port } from "../lego/core/lego-contract"
import { compatible } from "../lego/validation/validate-graph"
import { freeze } from "../core/compiler/immutable"

const path = z.string().regex(/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.(?:json|png|webp|jpg|jpeg|wav|ogg|woff2|ttf|otf)$/)
const manifest = z.strictObject({
  format: z.literal("sframe-lego-pack"),
  schemaVersion: z.literal(1),
  pack: z.strictObject({
    typeId: z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
  }),
  model: path.optional(),
  graph: path,
  blocks: z.array(path),
  assets: z.array(path),
})
const bytes = z.array(z.int().min(0).max(255)).nonempty()
const bundle = z.strictObject({ manifest, files: z.record(path, z.union([z.string(), bytes])) })
function load(core: LegoCore, json: string, lock?: Ref) {
  const parsed = JSON.parse(json)
  if (parsed?.manifest?.format !== "sframe-lego-pack" || parsed.manifest.schemaVersion !== 1)
    return fail("UNSUPPORTED_FORMAT")
  const { manifest: m, files } = bundle.parse(parsed)
  if (lock && key(lock) !== key(m.pack)) return fail("PACK_VERSION", key(lock), key(m.pack))
  const paths = indexBy([m.graph, ...(m.model ? [m.model] : []), ...m.blocks, ...m.assets], (s) => s)
  for (const file of Object.keys(files)) if (!paths.has(file)) fail("UNDECLARED_FILE", file)
  function read(file: string) {
    const value = files[file]
    if (!file.endsWith(".json") || typeof value !== "string") return fail("INVALID_MANIFEST", file)
    return JSON.parse(value)
  }
  for (const file of m.assets) {
    if (file.endsWith(".json") || !Array.isArray(files[file])) fail("INVALID_ASSET", file)
  }
  const definitions = m.blocks.map((file) => {
    const block = parseDefinition(read(file))
    if (
      !block.source ||
      block.source.file !== file ||
      key(block.source.pack) !== key(m.pack) ||
      block.source.key !== key(block)
    )
      return fail("INVALID_SOURCE", file)
    return block
  })
  const graph = read(m.graph)
  if (!Array.isArray(graph?.definitions) || graph.definitions.length) return fail("INVALID_MANIFEST", m.graph)
  const data = unwrap(core.deserialize(JSON.stringify({ ...graph, definitions })))
  // A receiver's registry must never supply definitions missing from a portable pack.
  const bundled = indexBy(definitions, key)
  for (const d of definitions) {
    if (d.extends && !bundled.has(key(d.extends))) fail("UNKNOWN_DEFINITION", key(d.extends))
  }
  for (const i of [...data.instances, ...definitions.flatMap((d) => d.children ?? [])]) {
    const block = bundled.get(key(i))
    if (!block) return fail("UNKNOWN_DEFINITION", key(i))
    if (block.kind === "appearance.artwork") {
      const views = i.overrides?.assets ?? block.parameters?.assets?.defaultValue
      for (const map of Object.values(z.record(z.string(), z.record(z.string(), path)).parse(views)))
        for (const file of Object.values(map)) if (!m.assets.includes(file)) fail("INVALID_ASSET", file)
    }
  }
  return freeze({ graph: data, manifest: m, files, model: m.model ? (read(m.model) as unknown) : undefined })
}
export function loadLegoPack(core: LegoCore, json: string, lock?: Ref) {
  return attempt(() => load(core, json, lock))
}
export function buildLegoPack(
  core: LegoCore,
  pack: Ref,
  graph: Graph,
  assets: Record<string, number[]>,
  model?: unknown,
) {
  return attempt(() => {
    const files: Record<string, string | number[]> = { ...assets }
    const complete = unwrap(core.deserialize(unwrap(core.serialize(graph))))
    const blocks = complete.definitions.map((block) => {
      const file = "blocks/" + block.typeId.replaceAll(".", "/") + "/" + block.version.replaceAll(".", "-") + ".json"
      if (Object.hasOwn(files, file)) return fail("DUPLICATE_ID", file)
      files[file] = canonical({ ...block, source: { pack, file, key: key(block) } })
      return file
    })
    if (model !== undefined) files["model.json"] = canonical(model)
    files["character.json"] = canonical({ ...complete, definitions: [] })
    const json = canonical({
      manifest: {
        format: "sframe-lego-pack",
        schemaVersion: 1,
        pack,
        model: model !== undefined ? "model.json" : undefined,
        graph: "character.json",
        blocks,
        assets: Object.keys(assets).sort(),
      },
      files,
    })
    load(core, json, pack)
    return json
  })
}
export function compatibleBlocks(definitions: readonly LegoBlock[], output: Port) {
  return definitions.flatMap(({ typeId, version, requires }) =>
    Object.entries(requires ?? {})
      .filter(([, p]) => compatible(output, p))
      .map(([input]) => ({ typeId, version, input })),
  )
}
