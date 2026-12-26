import { mkdtemp, rm } from "node:fs/promises"
import { createHash } from "node:crypto"
import { join, relative } from "node:path"
const root = process.cwd()
const manifest = await Bun.file("package.json").json()
const name = manifest.name
const sources = Object.values(manifest.exports) as string[]
// Film documents pin one browser entry. Bundle the public Character API once at this boundary.
if (name === "sframe-film-sdk") {
  const dependency = Bun.resolveSync("sframe-character-sdk/character", root)
  const characterRoot = join(dependency, "../../..")
  const character = await Bun.file(join(characterRoot, "package.json")).json()
  for (const path of Object.values(character.exports) as string[]) {
    sources.push("./" + relative(root, join(characterRoot, path)))
  }
  sources.push("./examples/rigs/stage.js")
}

const entries: string[] = []
const owners = new Map<string, string>()
for (const path of sources) {
  if (path.endsWith("schema.ts") || path.endsWith("/graph-codec.ts")) continue
  const names = Object.keys(await import(join(root, path))).sort()
  for (const name of names) {
    if (owners.has(name)) throw Error(`Duplicate browser API ${name} in ${owners.get(name)} and ${path}`)
    owners.set(name, path)
  }
  if (names.length) entries.push(`export { ${names.join(", ")} } from "../${path.slice(2)}"`)
}

const filename = name + ".min.js"
async function bundle() {
  const directory = await mkdtemp(join(root, ".browser-"))
  try {
    const entry = join(directory, "browser.js")
    await Bun.write(entry, entries.join("\n"))
    return await Bun.build({ entrypoints: [entry], target: "browser", format: "esm", minify: true })
  } finally {
    await rm(directory, { recursive: true })
  }
}
const result = await bundle()
if (!result.success) throw new AggregateError(result.logs, "Browser SDK build failed")
if (result.outputs.length !== 1) throw Error("Browser SDK must be a single self-contained module")
const bytes = new Uint8Array(await result.outputs[0].arrayBuffer())
const integrity = "sha256-" + createHash("sha256").update(bytes).digest("base64")
const url = `https://cdn.jsdelivr.net/gh/Script-Frame/${name}@v${manifest.version}/dist/${filename}`
const map = { imports: { [name]: url }, integrity: { [url]: integrity } }
await Bun.write(join(root, "dist", filename), bytes)
await Bun.write(join(root, "dist", name.slice("sframe-".length, -"-sdk".length) + "-importmap.json"), JSON.stringify(map, null, 2) + "\n")
console.log(url, integrity, owners.size, "exports")
