import { compileVisuals } from "./visuals"
import { compileFilm } from "../../core/compiler/film-compiler"
import { checkTree } from "sframe-character-sdk/tree"
import type { FilmLimits, PoseSampler } from "../types"
import type { FilmNode, FilmObject, FilmAsset } from "sframe-character-sdk/drawing-types"
import { sampleCharacter, bindCharacterPose } from "sframe-character-sdk/character-pose"
import { createPhysics } from "../../physics/physics"
import { compileMorph } from "./morph"
import { physicsSchema, entitySchema } from "./schema"
import type { Component, Entity, Physics } from "./schema"

type Body = Extract<Component, { kind: "body" }>
type Performance = Parameters<typeof sampleCharacter>[0]
type Options = {
  entities: readonly Entity[]
  limits: FilmLimits
  seed: number
  physics?: Physics
  assets?: readonly FilmAsset[]
  performances?: ReadonlyMap<string, Performance>
}
export function compileWorld(options: Options) {
  const { limits, seed } = options
  const entities = options.entities.map((e) => entitySchema.parse(e))
  checkTree(entities, "entities", (path, msg) => {
    throw Error(path + " " + msg)
  })
  const nodes: FilmNode[] = [],
    objects: FilmObject[] = [],
    bodies: { entity: Entity; body: Body }[] = []
  const updates: ((tick: number, nodes: Map<string, FilmNode>) => void)[] = []
  const cameras: { start: number; end: number }[] = []
  const { durationTicks, ticksPerSecond } = limits
  for (const e of entities) {
    const { id, transform, components } = e
    if (new Set(components.map((c) => c.kind)).size !== components.length)
      throw Error("DUPLICATE_COMPONENT " + id)
    const root: FilmNode = { kind: "group", id, parentId: e.parentId, ...transform }
    const actor = components.find((c) => c.kind === "character"),
      body = components.find((c) => c.kind === "body")
    if (actor) {
      const p = options.performances?.get(actor.performanceId)
      if (
        !p ||
        p.actor.instance.id !== id ||
        p.schedule.ticksPerSecond !== ticksPerSecond ||
        p.schedule.durationTicks !== durationTicks
      )
        throw Error("CHARACTER_MISMATCH " + id)
      const initial = sampleCharacter(p, 0)
      objects.push(
        ...p.actor.objects.map((o) => (o.id === id ? { ...o, parentId: e.parentId, label: e.label } : o)),
      )
      nodes.push(...initial.nodes)
      updates.push((tick, map) => bindCharacterPose(sampleCharacter(p, tick), map))

      const instance = p.actor.instance
      if (instance.x || instance.y || instance.rotation || instance.scaleX !== 1 || instance.scaleY !== 1)
        throw Error("Use entity transform for " + id)
      updates.push((_, map) => Object.assign(map.get(id)!, root))
    } else {
      objects.push({
        id,
        label: e.label,
        parentId: e.parentId,
        kind: "entity",
        selectable: true,
        bindings: [],
      })
      nodes.push(root)
    }
    if (body) bodies.push({ entity: e, body })
    compileVisuals(e, nodes, updates, cameras, durationTicks)
    const morph = components.find((c) => c.kind === "morph")
    if (morph) updates.push(compileMorph(morph, id, new Map(nodes.map((n) => [n.id, n])), durationTicks))
  }
  const film = compileFilm(
    {
      schemaVersion: 1,
      assets: options.assets ?? [],
      seed,
      objects,
      shots: [{ id: "world", startTicks: 0, durationTicks, nodes, tracks: [] }],
    },
    limits,
  ).definition
  if (bodies.length && !options.physics) throw Error("Missing simulation settings")
  const simulation = bodies.length
    ? createPhysics(bodies, physicsSchema.parse(options.physics), ticksPerSecond, durationTicks)
    : undefined
  let disposed = false
  const samplePose: PoseSampler = (tick, _, map) => {
    if (disposed || !Number.isSafeInteger(tick) || tick < 0 || tick >= durationTicks)
      throw Error("World frame unavailable")
    for (const update of updates) update(tick, map)
    if (simulation) {
      const state = simulation.sample(tick)
      bodies.forEach(({ entity }, i) => {
        const n = map.get(entity.id)!
        n.x = state[4 * i]
        n.y = state[4 * i + 1]
      })
    }
  }
  return {
    film,
    samplePose,
    dispose() {
      simulation?.dispose()
      disposed = true
    },
  }
}
