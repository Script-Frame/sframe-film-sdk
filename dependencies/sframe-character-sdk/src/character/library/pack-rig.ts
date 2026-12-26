import type { Transform2D } from "../../core/drawing/drawing-types"
import type { SampleTime } from "../../lego/core/lego-contract"
import { unwrap } from "../../lego/core/result"
import { buildRigGraph, createRigCore, createRigSampler } from "../../rig/blocks/rig-graph"
import { CharacterRig } from "../character-rig"

type Joint = Pick<Transform2D, "x" | "y" | "rotation" | "scaleX" | "scaleY">
export type JointPose = Readonly<Record<string, Joint>>

// Pack IDs allow hyphens and leading digits. Keep the skeleton root local to this instance.
export function bindPackRig(rig: CharacterRig, name: string) {
  if (!(rig instanceof CharacterRig)) throw Error("Expected an SDK CharacterRig")
  const { definition } = rig.createSkeleton({ id: "actorRoot", name, revision: 1 })
  const program = unwrap(createRigCore().compile(buildRigGraph(definition)))
  const evaluate = createRigSampler(definition, program)
  const rest = new Map(definition.bones.map(bone => [bone.id, bone]))
  let disposed = false
  return {
    definition,
    sample(time: SampleTime, placement: Joint, pose: JointPose = {}) {
      if (disposed) throw Error("Disposed actor rig")
      const bones = new Map<string, Transform2D>(rest)
      for (const [id, joint] of Object.entries(pose)) {
        const bone = rest.get(id)
        if (!bone || id === definition.rootId) throw Error("Unknown actor joint " + id)
        if (!Object.values(joint).every(Number.isFinite) || joint.scaleX === 0 || joint.scaleY === 0)
          throw Error("Invalid actor joint " + id)
        bones.set(id, { ...bone, ...joint })
      }
      return evaluate(time, placement, bones)
    },
    dispose() {
      if (!disposed) program.dispose()
      disposed = true
    },
  }
}
