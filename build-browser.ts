import { mkdtemp, rm } from "node:fs/promises"
import { createHash } from "node:crypto"
import { join } from "node:path"
import manifest from "./package.json"

const entries: string[] = []
const owners = new Map<string, string>()
for (const path of [...Object.values(manifest.exports), "./examples/rigs/stage.js"]) {
  const names = Object.keys(await import(path)).sort()
  for (const name of names) {
    if (owners.has(name)) throw Error(`Duplicate browser API ${name} in ${owners.get(name)} and ${path}`)
    owners.set(name, path)
  }
  if (names.length) entries.push(`export { ${names.join(", ")} } from "../${path.slice(2)}"`)
}

const filename = "sframe-film-sdk.min.js"
async function bundle() {
  const directory = await mkdtemp(join(import.meta.dir, ".browser-"))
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
if (result.outputs.length !== 1) throw Error("Film SDK must be a single self-contained module")
const bytes = new Uint8Array(await result.outputs[0].arrayBuffer())
const integrity = "sha256-" + createHash("sha256").update(bytes).digest("base64")
const url = `https://cdn.jsdelivr.net/gh/2noScript/sframe-film-sdk@v${manifest.version}/dist/${filename}`
const map = { imports: { "sframe-film-sdk": url }, integrity: { [url]: integrity } }
await Bun.write(join(import.meta.dir, "dist", filename), bytes)
await Bun.write(join(import.meta.dir, "dist", "film-importmap.json"), JSON.stringify(map, null, 2) + "\n")
console.log(url, integrity, owners.size, "exports")
