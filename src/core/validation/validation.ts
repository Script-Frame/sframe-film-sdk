import { schema, validValue } from "../../scene/schema"
import type { FilmDefinition, FilmLimits, FilmNode, FilmIssue } from "../../scene/types"

export function checkTree(
  items: readonly { id: string; parentId?: string }[],
  path: string,
  fail: (path: string, message: string) => void,
) {
  const byId = new Map(items.map((item) => [item.id, item]))
  if (byId.size !== items.length) fail(path, "Duplicate ID")
  const done = new Set<string>()
  for (const item of items) {
    const visiting = new Set<string>()
    let current = item
    while (!done.has(current.id)) {
      if (visiting.has(current.id)) {
        fail(path, "Parent cycle at " + current.id)
        break
      }
      visiting.add(current.id)
      if (!current.parentId) break
      const parent = byId.get(current.parentId)
      if (!parent) {
        fail(path, "Unknown parent " + current.parentId)
        break
      }
      current = parent
    }
    for (const id of visiting) done.add(id)
  }
}

export function supports(node: FilmNode, property: string) {
  if (property === "fill" || property === "text" || property === "zoom") return property in node
  return ["x", "y", "rotation", "scaleX", "scaleY", "opacity"].includes(property)
}

export function validateFilm(input: unknown, limits: FilmLimits): FilmIssue[] {
  return parseFilm(input, limits).issues
}

export function parseFilm(
  input: unknown,
  limits: FilmLimits,
): { issues: FilmIssue[]; definition?: FilmDefinition } {
  const result = schema.safeParse(input)
  if (!result.success)
    return {
      issues: result.error.issues.map((i) => ({ code: i.code, path: i.path.join("."), message: i.message })),
    }
  const film: FilmDefinition = result.data
  const issues: FilmIssue[] = []
  const fail = (path: string, message: string) => {
    issues.push({ code: "INVALID_DEFINITION", path, message })
  }
  if (
    ![limits.ticksPerSecond, limits.durationTicks, limits.viewport.width, limits.viewport.height].every(
      (v) => Number.isSafeInteger(v) && v > 0,
    )
  )
    fail("limits", "Expected positive integer dimensions and clock")
  checkTree(film.objects ?? [], "objects", fail)
  const objects = new Set(film.objects?.map((o) => o.id))
  const assets = new Map(film.assets.map((a) => [a.id, a.kind]))
  if (assets.size !== film.assets.length) fail("assets", "Duplicate asset")
  const nodes = new Map<string, FilmNode>()
  const targets = new Set<string>()
  const shots = new Set<string>()
  let start = 0
  for (const [i, shot] of film.shots.entries()) {
    const path = "shots." + i
    if (shots.has(shot.id)) fail(path, "Duplicate shot")
    shots.add(shot.id)
    const overlap = shot.transition?.durationTicks ?? 0
    if (
      overlap &&
      (!i ||
        overlap >= shot.durationTicks ||
        overlap + (film.shots[i - 1].transition?.durationTicks ?? 0) >= film.shots[i - 1].durationTicks)
    )
      fail(path, "Invalid transition overlap")
    start -= overlap
    if (shot.startTicks !== start) fail(path, "Gap or overlap between shots")
    start += shot.durationTicks
    checkTree(shot.nodes, path + ".nodes", fail)
    const local = new Set(shot.nodes.map((n) => n.id))
    if (shot.nodes.filter((n) => n.kind === "camera").length > 1) fail(path, "Multiple cameras")
    for (const n of shot.nodes) {
      if ((n.kind === "camera" || n.kind === "group") && (n.blend || n.mask || n.parallax !== undefined))
        fail(path, "Compositing requires a drawable node")
      if (nodes.has(n.id)) fail(path, "Duplicate node " + n.id)
      nodes.set(n.id, n)
      if (n.objectId && !objects.has(n.objectId)) fail(path, "Unknown object " + n.objectId)
      if (n.kind === "sprite" && assets.get(n.assetId) !== "image") fail(path, "Missing sprite " + n.assetId)
      if (n.kind === "text" && assets.get(n.fontId) !== "font") fail(path, "Missing font " + n.fontId)
    }
    for (const [j, track] of shot.tracks.entries()) {
      const p = path + ".tracks." + j
      const target = nodes.get(track.target)
      const key = track.target + "/" + track.property
      if (!target || !local.has(track.target) || !supports(target, track.property) || targets.has(key))
        fail(p, "Invalid or duplicate track " + key)
      targets.add(key)
      let tick = -1
      for (const k of track.keys) {
        if (k.tick <= tick || k.tick > shot.durationTicks || !validValue(track.property, k.value))
          fail(p, "Invalid key at " + k.tick)
        tick = k.tick
      }
    }
  }
  if (start !== limits.durationTicks) fail("shots", "Shots must cover the Comp duration")
  for (const { target, property, param } of film.bindings ?? []) {
    const node = nodes.get(target)
    const type = property === "fill" ? "color" : property === "text" ? "string" : "number"
    if (
      !node ||
      !supports(node, property) ||
      limits.paramTypes[param] !== type ||
      targets.has(target + "/" + property)
    )
      fail("bindings", "Invalid binding " + param)
    targets.add(target + "/" + property)
  }
  for (const obj of film.objects ?? [])
    for (const b of obj.bindings) {
      if (
        b.scope === "source"
          ? nodes.get(b.nodeId)?.objectId !== obj.id
          : !film.bindings?.some(
              (p) =>
                p.param === b.param && p.property === b.property && nodes.get(p.target)?.objectId === obj.id,
            )
      )
        fail("objects", "Invalid edit binding on " + obj.id)
    }
  return { issues, definition: film }
}
