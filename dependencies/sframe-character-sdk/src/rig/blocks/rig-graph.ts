import { anglePort, ik, ikProcessor, constraint, constraintProcessor } from "./angle-blocks"
import { createLegoCore } from "../../lego/core/lego-core"
import type {
  Graph,
  CompiledGraph,
  LegoCore,
  LegoBlock,
  Processor,
  InputValues,
  Json,
  SampleTime,
  Instance,
  Edge,
} from "../../lego/core/lego-contract"
import { unwrap, attempt, fail } from "../../lego/core/result"
import { identity, transform, multiply, inverse } from "../../core/math/math"
import type { Matrix2D, Transform2D, XY } from "../../core/drawing/drawing-types"
import type { CharacterDefinition } from "../../character/character-schema"
import { anchorTransform } from "../../character/rig/skeleton/armature"

function matrix(input: Json): Matrix2D {
  if (!Array.isArray(input) || input.length !== 6 || !input.every(Number.isFinite))
    throw Error("INVALID_TRANSFORM")
  return input as unknown as Matrix2D
}
const port = { type: "rig.matrix", version: 1 }
const joint: LegoBlock = {
  kind: "rig.joint",
  typeId: "joint",
  version: "1.0.0",
  parameters: {
    offset: { type: "array", defaultValue: identity },
    rest: { type: "array", defaultValue: identity },
  },
  requires: { parent: { ...port, min: 0 }, local: { ...port, min: 0 }, rotation: { ...anglePort, min: 0 } },
  provides: { world: port },
}
const bone: LegoBlock = {
  ...joint,
  typeId: "bone",
  kind: "rig.bone",
  requires: { parent: port, local: { ...port, min: 0 } },
}
const socket: LegoBlock = { ...joint, typeId: "socket", kind: "rig.socket", requires: { parent: port } }
const processor: Processor = {
  validate(_d, params) {
    const rest = attempt(() => {
      inverse(matrix(params.offset))
      inverse(matrix(params.rest))
    })
    return rest.ok
      ? []
      : [{ code: "INVALID_TRANSFORM", message: "Expected an invertible 2D matrix", relatedIds: [] }]
  },
  compile(_d, params) {
    const rest = matrix(params.rest),
      offset = matrix(params.offset)
    const adjusted = offset.some((v, i) => v !== identity[i])
    return {
      ok: true,
      value: {
        sample(_time, inputs) {
          const parent = inputs.parent ? matrix(inputs.parent[0]) : identity
          const source = inputs.local ? matrix(inputs.local[0]) : rest
          const local = adjusted ? multiply(offset, source) : source
          if (!inputs.rotation) return { ok: true, value: { world: multiply(parent, local) } }
          return attempt(() => {
            const rotation = inputs.rotation[0]
            if (typeof rotation !== "number" || !Number.isFinite(rotation)) return fail("INVALID_ANGLE")
            return { world: multiply(parent, multiply(local, transform({ rotation }))) }
          })
        },
        dispose() {},
      },
    }
  },
  measure(before, after) {
    const a = matrix(before.world),
      b = matrix(after.world)
    const delta = Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])
    return {
      position: Math.hypot(a[4] - b[4], a[5] - b[5]),
      rotation: Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))),
    }
  },
  insertBefore({ inserted, child }) {
    return attempt(() => {
      return {
        offset: multiply(
          inverse(multiply(matrix(inserted.offset), matrix(inserted.rest))),
          matrix(child.offset),
        ),
      }
    })
  },
}

const blocks: [LegoBlock, Processor][] = [
  [joint, processor],
  [bone, processor],
  [socket, processor],
  [ik, ikProcessor],
  [constraint, constraintProcessor],
]
export function registerRigBlocks(core: LegoCore) {
  for (const [d, handler] of blocks) {
    unwrap(core.register(d.kind, handler))
    unwrap(core.define(d))
  }
}
export function createRigCore(): LegoCore {
  const core = createLegoCore()
  registerRigBlocks(core)
  return core
}

export function buildRigGraph(definition: Pick<CharacterDefinition, "bones" | "anchors">): Graph {
  const instances: Instance[] = [],
    edges: Edge[] = []
  function add(id: string, parent: string | null, type: LegoBlock, rest: Matrix2D) {
    instances.push({
      instanceId: id,
      parentId: parent,
      typeId: type.typeId,
      version: type.version,
      overrides: { rest },
    })
    if (parent)
      edges.push({
        id: "link_" + id,
        from: { instanceId: parent, port: "world" },
        to: { instanceId: id, port: "parent" },
      })
  }
  for (const b of definition.bones)
    add("bone_" + b.id, b.parentId ? "bone_" + b.parentId : null, joint, transform(b))
  for (const a of definition.anchors) add("socket_" + a.id, "bone_" + a.boneId, socket, anchorTransform(a))
  return {
    format: "sframe-lego",
    schemaVersion: 1,
    revision: 0,
    definitions: blocks.map(([d]) => d),
    instances,
    edges,
  }
}

export function createRigSampler(d: CharacterDefinition, program: CompiledGraph) {
  const sample = unwrap(
    program.plan([...d.bones.map((b) => "bone_" + b.id), ...d.anchors.map((a) => "socket_" + a.id)]),
  )
  return (time: SampleTime, root: Transform2D, bones: ReadonlyMap<string, Transform2D>) => {
    const inputs = new Map<string, InputValues>()
    for (const [id, b] of bones) {
      const local = [transform(b)]
      inputs.set("bone_" + id, id === d.rootId ? { local, parent: [transform(root)] } : { local })
    }
    const { outputs } = unwrap(sample(time, inputs))
    const matrices = new Map<string, Matrix2D>(),
      anchors = new Map<string, XY>()
    for (const b of d.bones) matrices.set(b.id, outputs.get("bone_" + b.id)!.world as Matrix2D)
    for (const a of d.anchors) {
      const m = outputs.get("socket_" + a.id)!.world as Matrix2D
      anchors.set(a.id, [m[4], m[5]])
    }
    return { matrices, anchors }
  }
}
