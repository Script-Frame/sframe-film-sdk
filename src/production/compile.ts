import { productionSchema } from "./schema"
import type { Production, Entry, Action, Owner, StoryScene } from "./schema"
import { createDialogueTrack } from "../character/behavior/lip-sync/dialogue-track"
import { armSocket, mix, smooth } from "../direction/motion"
import { project, transform } from "../core/math/math"

export function indexById<T extends { id: string }>(items: T[], path: string) {
  const map = new Map<string, T>()
  for (const item of items) {
    if (map.has(item.id)) throw Error(path + " duplicate " + item.id)
    map.set(item.id, item)
  }
  return map
}
export function gripPoint(state: Entry["props"][string], offset: [number, number]) {
  return project(transform({ x: state.position[0], y: state.position[1], rotation: state.angle }), offset)
}
export function progress(action: Action, tick: number) {
  return Math.max(0, Math.min(1, (tick - action.startTicks) / action.durationTicks))
}
function sameOwner(a: Owner | null, b: Owner) {
  return a?.actorId === b.actorId && a.hand === b.hand && a.grip === b.grip
}
// Resolve from the scene's input, never from a previously rendered frame.
export function stateAt(scene: StoryScene, tick: number) {
  const actors = { ...scene.entry.actors },
    props = { ...scene.entry.props }
  for (const a of scene.actions) {
    if (a.startTicks > tick) break
    const t = progress(a, tick)
    if (a.kind === "walk" || a.kind === "run") actors[a.actorId] = mix(actors[a.actorId], a.to, t)
    if (!("propId" in a)) continue
    const current = props[a.propId],
      owner = { actorId: a.actorId, hand: a.hand, grip: a.grip }
    const fail = (reason: string) => {
      throw Error(scene.id + "/actions/" + a.id + " @" + a.startTicks + " " + reason + " " + a.propId)
    }
    if (a.kind === "reach") continue
    if (a.kind === "grab") {
      if (current.owner) fail("already held")
      props[a.propId] = { ...current, owner }
    } else {
      if (!sameOwner(current.owner, owner)) fail("wrong owner")
      if (a.kind === "release") props[a.propId] = { ...current, owner: null }
      else if (a.kind === "handOver") {
        if (tick >= a.transferTicks) props[a.propId] = { ...current, owner: a.receiver }
      } else if ("to" in a) {
        const u = smooth(t)
        props[a.propId] = {
          owner,
          position: mix(current.position, a.to, u),
          angle: current.angle + (a.angle - current.angle) * u,
        }
      }
    }
  }
  const occupied = new Set<string>()
  for (const { owner } of Object.values(props))
    if (owner) {
      const key = owner.actorId + "/" + owner.hand
      if (occupied.has(key)) throw Error(scene.id + " double grip " + key + " @" + tick)
      occupied.add(key)
    }
  return { actors, props }
}
export type ScenePlan = Omit<Production, "scenes"> & { scene: StoryScene }
function checkScene(plan: ScenePlan) {
  const { scene: s } = plan,
    props = indexById(plan.props, "props")
  const need = (value: unknown, path: string) => {
    if (!value) throw Error(s.id + "/" + path)
  }
  const actor = (id: string) => s.cast.includes(id)
  const grip = (propId: string, name: string) =>
    s.props.includes(propId) && Object.hasOwn(props.get(propId)!.grips, name)
  for (const key of ["actors", "props"] as const) {
    const expected = key === "actors" ? s.cast : s.props
    need(
      Object.keys(s.entry[key]).length === expected.length &&
        expected.every((id) => Object.hasOwn(s.entry[key], id)),
      "entry/" + key,
    )
  }
  for (const [id, { owner }] of Object.entries(s.entry.props))
    if (owner) need(actor(owner.actorId) && grip(id, owner.grip), "entry/" + id)
  const target = (id: string) => actor(id) || s.props.includes(id)
  let end = 0
  indexById(s.shots, s.id + "/shots")
  for (const shot of s.shots) {
    need(shot.startTicks === end && (!shot.follow || target(shot.follow)), "shots/" + shot.id)
    end += shot.durationTicks
  }
  need(end === s.durationTicks, "shot coverage")
  createDialogueTrack(s.dialogue)
  for (const d of s.dialogue)
    need(actor(d.characterId) && d.startTicks + d.durationTicks <= end, "dialogue/" + d.cueId)
  indexById(s.actions, s.id + "/actions")
  const channels = new Map<string, Action>()
  const ticks = new Set([0, end])
  for (const a of s.actions) {
    const path = "actions/" + a.id + " @" + a.startTicks
    need(actor(a.actorId) && a.startTicks + a.durationTicks <= end, path)
    function reserve(key: string) {
      const old = channels.get(key)
      need(
        !old || old.startTicks + old.durationTicks <= a.startTicks,
        path + " conflicts " + old?.id + " on " + key,
      )
      channels.set(key, a)
    }
    if ("propId" in a) {
      need(grip(a.propId, a.grip), path + " unknown grip")
      reserve(a.actorId + "/" + a.hand)
      if (a.kind !== "reach") reserve("prop/" + a.propId)
      if (a.kind === "handOver") {
        need(
          a.receiver.actorId !== a.actorId &&
            actor(a.receiver.actorId) &&
            grip(a.propId, a.receiver.grip) &&
            a.startTicks < a.transferTicks &&
            a.transferTicks < a.startTicks + a.durationTicks,
          path + " transfer",
        )
        reserve(a.receiver.actorId + "/" + a.receiver.hand)
        ticks.add(a.transferTicks)
      }
    } else {
      if (a.kind === "lookAt") need(target(a.targetId), path + " target")
      reserve(
        a.actorId +
          "/" +
          (["walk", "run"].includes(a.kind)
            ? "travel"
            : ["sit", "stand"].includes(a.kind)
              ? "posture"
              : a.kind),
      )
    }
    ticks.add(a.startTicks)
    ticks.add(a.startTicks + a.durationTicks)
  }
  for (const tick of ticks) {
    const state = stateAt(s, tick)
    for (const [id, p] of Object.entries(state.props)) {
      if (!p.owner) continue
      const who = plan.cast.find((c) => c.id === p.owner!.actorId)!
      const pos = armSocket(state.actors[who.id], who.upper, p.owner.hand)
      const [x, y] = gripPoint(p, props.get(id)!.grips[p.owner.grip])
      const distance = Math.hypot(x - pos[0], y - pos[1])
      need(
        distance <= who.upper + who.lower && distance >= Math.abs(who.upper - who.lower),
        "unreachable " + who.id + "/" + id + " @" + tick,
      )
    }
  }
}
export function compileProduction(input: unknown): ScenePlan[] {
  const p = productionSchema.parse(input)
  const { scenes, ...shared } = p
  indexById(scenes, "scenes")
  indexById([...p.cast, ...p.props] as { id: string }[], "objects")
  const sets = indexById(p.sets, "sets"),
    cast = indexById(p.cast, "cast"),
    props = indexById(p.props, "props")
  const exits = new Map<string, Entry>()
  return scenes.map((scene) => {
    const set = sets.get(scene.setId)
    if (!set) throw Error(scene.id + " missing set " + scene.setId)
    const previous = scene.continuityFrom ? exits.get(scene.continuityFrom) : undefined
    if (scene.continuityFrom && !previous) throw Error(scene.id + " missing or cyclic continuity")
    function select<T>(ids: string[], catalog: Map<string, T>) {
      if (new Set(ids).size !== ids.length) throw Error(scene.id + " duplicate member")
      return ids.map((id) => {
        const item = catalog.get(id)
        if (!item) throw Error(scene.id + " unknown " + id)
        return item
      })
    }
    if (previous) {
      for (const [k, ids] of [
        ["actors", scene.cast],
        ["props", scene.props],
      ] as const)
        for (const id of ids)
          if (!Object.hasOwn(scene.entry[k], id) && Object.hasOwn(previous[k], id))
            Object.assign(scene.entry[k], { [id]: previous[k][id] })
    }
    scene.actions.sort((a, b) => a.startTicks - b.startTicks)
    const plan = {
      ...shared,
      sets: [set],
      cast: select(scene.cast, cast),
      props: select(scene.props, props),
      scene,
    }
    checkScene(plan)
    exits.set(scene.id, stateAt(scene, scene.durationTicks))
    return plan
  })
}
