import type { createRigSampler } from "../../../rig/blocks/rig-graph"
import { blendRotation } from "../constraints/rotation"
import { createPoseBones } from "./bone"
import { solveAimConstraint } from "../constraints/aim-constraint"
import { solveTwoBoneIK } from "../ik/two-bone-ik"
import { transform, project, inverse } from "../../../core/math/math"
import type { FilmNode } from "../../../core/drawing/drawing-types"
import type { CharacterDefinition, InstanceData } from "../../character-schema"
import type { Schedule } from "../../behavior/behavior-schema"
import { isActiveAt } from "../../../core/time-span"

function sampleContact(contact: Schedule["contacts"][number], tick: number) {
  const { target, endTarget, fadeInTicks, fadeOutTicks } = contact
  const elapsed = tick - contact.startTicks
  const last = contact.durationTicks - 1
  const progress = Math.min(
    1,
    fadeInTicks ? elapsed / fadeInTicks : 1,
    fadeOutTicks ? (last - elapsed) / fadeOutTicks : 1,
  )
  const weight = contact.weight * progress * progress * (3 - 2 * progress)
  const destination: [number, number] = endTarget
    ? [
        target[0] + ((endTarget[0] - target[0]) * elapsed) / last,
        target[1] + ((endTarget[1] - target[1]) * elapsed) / last,
      ]
    : target
  return { ...contact, target: destination, weight }
}

// Solve ancestors first even when the author lists the wrist before the elbow.
export function compileConstraints(d: CharacterDefinition, contacts: Schedule["contacts"]) {
  if (!contacts.length) return []
  const chains = new Map(d.chains.map((chain) => [chain.id, chain]))
  const parents = new Map(d.bones.map((bone) => [bone.id, bone.parentId]))
  return contacts
    .map((contact) => {
      const chain = chains.get(contact.chainId)!
      let depth = 0
      for (let parent = parents.get(chain.upper); parent; parent = parents.get(parent)) depth++
      return { chain, contact, depth }
    })
    .sort((a, b) => a.depth - b.depth)
}

export function solveSkeletonPose(
  d: CharacterDefinition,
  instance: InstanceData,
  values: Map<string, number>,
  constraints: ReturnType<typeof compileConstraints>,
  tick: number,
  ticksPerSecond: number,
  evaluate: ReturnType<typeof createRigSampler>,
  prepare?: (bones: ReadonlyMap<string, FilmNode>) => void,
) {
  const { bones, closure } = createPoseBones(d, values, tick, prepare)
  let pose: ReturnType<typeof evaluate> | undefined
  function sample() {
    return (pose ??= evaluate({ tick, ticksPerSecond }, instance, bones))
  }
  function world(id: string) {
    return sample().matrices.get(id)!
  }
  const active = constraints
    .filter(({ contact }) => isActiveAt(contact, tick))
    .map(({ chain, contact }) => ({ chain, ...sampleContact(contact, tick) }))
  for (const c of active) {
    if (!c.weight) continue
    const chain = c.chain
    const upper = bones.get(chain.upper)!
    const target = project(inverse(upper.parentId ? world(upper.parentId) : transform(instance)), c.target)
    if (!("lower" in chain)) {
      const angle = solveAimConstraint(upper, target, chain.tipAngle, c.id, tick)
      upper.rotation = blendRotation(upper.rotation, angle, c.weight)
      pose = undefined
      continue
    }
    const lower = bones.get(chain.lower)!
    if (upper.scaleX !== 1 || upper.scaleY !== 1 || lower.scaleX !== 1 || lower.scaleY !== 1)
      throw Error("CHAIN_TRANSFORM " + chain.id)
    const solution = solveTwoBoneIK(
      [target[0] - upper.x, target[1] - upper.y],
      [lower.x, lower.y],
      chain.length,
      c.bend ?? chain.bend,
      chain.tipAngle,
    )
    upper.rotation = blendRotation(upper.rotation, solution.upper, c.weight)
    lower.rotation = blendRotation(lower.rotation, solution.lower, c.weight)
    pose = undefined
  }
  for (const c of active) {
    const chain = c.chain
    if (c.weight !== 1 || !("lower" in chain)) continue
    const [x, y] = project(world(chain.lower), [
      chain.length * Math.cos(chain.tipAngle),
      chain.length * Math.sin(chain.tipAngle),
    ])
    const error = Math.hypot(x - c.target[0], y - c.target[1])
    if (error > 1e-5) throw Error("CONTACT_UNREACHABLE " + c.id + " @" + tick + " error=" + error)
  }
  for (const b of d.bones) {
    const { rotation, opacity } = bones.get(b.id)!
    if (opacity < 0 || opacity > 1 || (b.limits && (rotation < b.limits[0] || rotation > b.limits[1])))
      throw Error("JOINT_LIMIT " + b.id + " @" + tick)
  }
  return {
    bones,
    closure,
    ...sample(),
  }
}
