import type { CharacterPerformance } from "./performance"
import type { FilmNode } from "../../../core/drawing/drawing-types"
import type { InstanceData } from "../../character-schema"
import { solveSkeletonPose } from "../../rig/skeleton/pose-solver"

export function sampleCharacter(p: CharacterPerformance, tick: number, overrides?: InstanceData["slots"]) {
  const { actor, schedule } = p
  actor.check()
  if (!Number.isSafeInteger(tick) || tick < 0 || tick >= schedule.durationTicks)
    throw RangeError("Invalid local tick " + tick)
  const { values, writers } = p.actions(tick)
  const slots = p.slots(tick, overrides)
  const orders = p.layers(tick)
  const shapes = actor.shapes.map(({ variant, node }) => ({
    ...node,
    sortingOrder: orders.get(node.objectId),
    visible: slots.get(variant.slotId) === variant && node.visible !== false,
  }))
  const drive = p.drive
  const { bones, anchors, matrices, closure } = solveSkeletonPose(
    actor.definition,
    actor.instance,
    values,
    p.constraints,
    tick,
    schedule.ticksPerSecond,
    p.rig,
    drive
      ? (bones) => {
          const parts = new Map(bones)
          for (const shape of shapes) parts.set(shape.id.slice(actor.instance.id.length + 1), shape)
          drive(tick, parts)
          for (const [index, shape] of shapes.entries()) {
            const original = actor.shapes[index].node
            if (
              shape.id !== original.id ||
              shape.kind !== original.kind ||
              shape.parentId !== original.parentId ||
              shape.objectId !== original.objectId
            )
              throw Error("INVALID_DRIVEN_SHAPE " + original.id + " @" + tick)
          }
        }
      : undefined,
  )
  const nodes: FilmNode[] = [{ ...actor.root, zIndex: orders.get(actor.instance.id) }]
  for (const bone of bones.values())
    nodes.push({
      ...bone,
      rigJoint: bone.id !== actor.definition.rootId,
      id: actor.qualify(bone.id),
      parentId: bone.parentId ? actor.qualify(bone.parentId) : actor.instance.id,
    })
  for (const shape of shapes) nodes.push(shape)
  // Keep the lid above the window. Only render nodes are reparented, never object IDs or joints.
  for (const { id, aperture } of actor.definition.bones) {
    if (!aperture) continue
    const { lidId, width, height, upperShare } = aperture
    const amount = closure.get(id) ?? 0
    const parentId = actor.qualify(id)
    const lid = actor.qualify(lidId)
    const windowId = parentId + ".aperture"
    for (const node of nodes) {
      if (node.parentId === parentId && node.id !== lid) node.parentId = windowId
    }
    nodes.push({
      id: windowId,
      kind: "group",
      parentId,
      visible: amount < 1,
      clipRect:
        amount < 1
          ? { x: -width / 2, y: height * (amount * upperShare - 0.5), width, height: height * (1 - amount) }
          : undefined,
    })
  }
  return { actor, schedule, tick, orders, slots, anchors, matrices, values, writers, nodes }
}
export type CharacterPose = ReturnType<typeof sampleCharacter>
export function bindCharacterPose(pose: CharacterPose, nodes: Map<string, FilmNode>) {
  for (const node of pose.nodes) {
    if (!nodes.has(node.id)) throw Error("Missing character node " + node.id)
    nodes.set(node.id, node)
  }
}
