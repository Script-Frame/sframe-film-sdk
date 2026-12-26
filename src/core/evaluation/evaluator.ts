import { indexAtTick } from "sframe-character-sdk/timeline-search"
import { DrawGroup } from "../../renderer/draw-order"
import { intersect } from "../../renderer/compositing"
import { identity, inverse, multiply, transform } from "sframe-character-sdk/math"
import { validValue } from "sframe-character-sdk/drawing-schema"
import type { DrawItem, FilmProgram, Params, PoseSampler, RigJoint, RigLayer, SceneSnapshot, Shot } from "../../scene/types"
import type { FilmNode, Matrix2D, XY } from "sframe-character-sdk/drawing-types"
import { sampleTrack } from "sframe-character-sdk/track-sampler"

export function shotAt(program: FilmProgram, timeTicks: number): Shot {
  if (!Number.isSafeInteger(timeTicks) || timeTicks < 0 || timeTicks >= program.limits.durationTicks)
    throw RangeError("Invalid film tick")
  const shots = program.definition.shots
  return shots[indexAtTick(shots, timeTicks, (s) => s.startTicks)]
}

export function evaluate(
  program: FilmProgram,
  timeTicks: number,
  params: Params,
  samplePose?: PoseSampler,
): SceneSnapshot {
  const shot = shotAt(program, timeTicks)
  const incoming = evaluateShot(program, shot, timeTicks, params, samplePose)
  if (!shot.transition || incoming.shotTicks >= shot.transition.durationTicks) return incoming
  const previous = program.definition.shots[program.definition.shots.indexOf(shot) - 1]
  const outgoing = evaluateShot(program, previous, timeTicks, params, samplePose)
  const { width, height } = program.limits.viewport
  const edge = (width * incoming.shotTicks) / shot.transition.durationTicks
  const items: DrawItem[] = []
  const rigLayers: RigLayer[] = []
  for (const frame of [outgoing, incoming]) {
    const area =
      frame === incoming
        ? { x: 0, y: 0, width: edge, height }
        : { x: edge, y: 0, width: width - edge, height }
    if (area.width) for (const layer of frame.rigLayers ?? []) rigLayers.push({ ...layer, mask: area })
    for (const item of frame.items) {
      const mask = item.mask ? intersect(area, item.mask) : area
      if (mask.width && mask.height)
        items.push({ ...item, mask, view: frame.view, shotId: frame.shotId, drawOrder: items.length })
    }
  }
  return { ...incoming, items, rigLayers }
}

function evaluateShot(
  program: FilmProgram,
  shot: Shot,
  timeTicks: number,
  params: Params,
  samplePose?: PoseSampler,
): SceneSnapshot {
  const shotTicks = timeTicks - shot.startTicks
  const nodes = new Map(shot.nodes.map((n) => [n.id, { ...n }]))
  const overrides = (params.filmShotSkins as Record<string, Record<string, string>> | undefined)?.[shot.id]
  if (overrides && typeof overrides !== "object") throw Error("Invalid shot skin map")
  samplePose?.(timeTicks, shot.id, nodes, overrides
    ? { ...params, filmSkins: { ...(params.filmSkins as Record<string, string>), ...overrides } }
    : params)
  for (const binding of program.definition.bindings ?? []) {
    const node = nodes.get(binding.target)
    if (!node) continue
    const value = params[binding.param]
    if (!validValue(binding.property, value)) throw Error("Invalid film param: " + binding.param)
    Object.assign(node, { [binding.property]: value })
  }
  for (const track of shot.tracks) {
    const value = sampleTrack(track, shotTicks)
    if (!validValue(track.property, value)) throw Error("Invalid animated " + track.property)
    Object.assign(nodes.get(track.target)!, { [track.property]: value })
  }
  const children = new Map<string | undefined, FilmNode[]>()
  for (const node of nodes.values()) {
    const siblings = children.get(node.parentId) ?? []
    siblings.push(node)
    children.set(node.parentId, siblings)
  }
  const items: DrawItem[] = []
  const joints: RigJoint[] = []
  let view = identity
  const sceneGroup = new DrawGroup()
  function visit(
    parent: string | undefined,
    matrix: Matrix2D,
    opacity: number,
    scope: DrawGroup,
    inheritedOrder: number,
    clips?: DrawItem["clips"],
    parentJoint?: XY,
  ) {
    const group = children.get(parent)
    if (!group) return
    group.sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
    for (const node of group) {
      const alpha = opacity * (node.opacity ?? 1)
      if (node.visible === false || !alpha) continue
      const world = multiply(matrix, transform(node))
      let joint = parentJoint
      if (node.kind === "group" && node.rigJoint) {
        joint = [world[4], world[5]]
        joints.push({ point: joint, parent: parentJoint })
      }
      const order = node.sortingOrder ?? inheritedOrder
      let childScope = scope
      if (node.kind === "group" && node.sortingGroup) {
        childScope = new DrawGroup()
        scope.add(childScope, order)
      } else if (node.kind === "camera") {
        view = multiply([node.zoom, 0, 0, node.zoom, 0, 0], inverse(world))
      } else if (node.kind !== "group") scope.add({ node, world, alpha, clips, mask: node.mask }, order)
      const childClips =
        node.kind === "group" && node.clipRect ? [...(clips ?? []), { world, rect: node.clipRect }] : clips
      visit(node.id, world, alpha, childScope, childScope === scope ? order : 0, childClips, joint)
    }
  }
  visit(undefined, identity, 1, sceneGroup, 0)
  sceneGroup.emit(items)
  return { shotId: shot.id, timeTicks, shotTicks, items, view, rigLayers: joints.length ? [{ view, joints }] : [] }
}
