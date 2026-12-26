import type { compileTerrain } from "../../../physics/terrain"
import { solveTwoBoneIK } from "../../rig/ik/two-bone-ik"
import { identity, inverse, multiply, project, transform } from "../../../core/math/math"
import type { CharacterDefinition } from "../../character-schema"
import type { FilmNode, XY } from "../../../core/drawing/drawing-types"

type Plant = { at: number; lift: number; point: XY; clearance: number }
type Limb = { id: string; upper: number; lower: number; bend: 1 | -1; plants: readonly Plant[] }

function checkContact(id: string, tick: number, point: XY, target: XY) {
  const error = Math.hypot(point[0] - target[0], point[1] - target[1])
  if (!Number.isFinite(error) || error > 1e-5)
    throw Error("STRIDE_UNREACHABLE " + id + " @" + tick + " error=" + error)
}
// Times are absolute ticks. A plant pins the foot until lift, then follows a smooth arc.
function compileFootPath(limb: Limb, scale: number, origin: XY) {
  const { id, upper, lower, bend } = limb
  if (
    !id ||
    !limb.plants.length ||
    ![...origin, scale, upper, lower].every(Number.isFinite) ||
    Math.min(scale, upper, lower) <= 0 ||
    (bend !== 1 && bend !== -1)
  )
    throw Error("INVALID_LIMB " + id)
  const plants = limb.plants.map(({ at, lift, point, clearance }, i) => {
    if (
      ![at, lift].every(Number.isSafeInteger) ||
      at < 0 ||
      at > lift ||
      (i === 0 ? at !== 0 : at <= limb.plants[i - 1].lift) ||
      ![...point, clearance].every(Number.isFinite) ||
      clearance < 0
    )
      throw Error("INVALID_PLANT " + id)
    return {
      at,
      lift,
      x: origin[0] + scale * point[0],
      y: origin[1] + scale * point[1],
      height: scale * clearance,
    }
  })
  return (tick: number) => {
    if (!Number.isSafeInteger(tick) || tick < 0) throw RangeError("Invalid stride tick")
    let i = 0
    while (i + 1 < plants.length && tick >= plants[i + 1].at) i++
    const a = plants[i],
      b = plants[i + 1]
    const t = b && tick > a.lift ? (tick - a.lift) / (b.at - a.lift) : 0
    const s = t * t * (3 - 2 * t)
    const x = b ? a.x + (b.x - a.x) * s : a.x,
      y = b ? a.y + (b.y - a.y) * s - 16 * a.height * t * t * (1 - t) * (1 - t) : a.y
    return { target: [x, y] as XY, planted: t === 0 }
  }
}
export function compileStride(limb: Limb, scale = 1, origin: XY = [0, 0]) {
  const path = compileFootPath(limb, scale, origin)
  const { id, upper, lower, bend } = limb
  return (tick: number, hip: XY) => {
    const {
      target: [x, y],
      planted,
    } = path(tick)
    const l1 = upper * scale,
      l2 = lower * scale
    const { upper: angle, lower: turn } = solveTwoBoneIK([x - hip[0], y - hip[1]], [l1, 0], l2, bend)
    const knee: XY = [hip[0] + l1 * Math.cos(angle), hip[1] + l1 * Math.sin(angle)]
    const foot: XY = [knee[0] + l2 * Math.cos(angle + turn), knee[1] + l2 * Math.sin(angle + turn)]
    checkContact(id, tick, foot, [x, y])
    return { planted, knee, foot, upper: angle, lower: turn, ankle: -angle - turn }
  }
}

type Leg = {
  hip: string
  knee: string
  foot: string
  bend: 1 | -1
  plants: readonly Plant[]
  footAngle?: number
}

// Foot targets live in the placement's design space. Ancestors may move or turn.
export function compileGait(
  definition: CharacterDefinition,
  legs: readonly Leg[],
  ground?: ReturnType<typeof compileTerrain>,
) {
  if (!legs.length) throw Error("EMPTY_GAIT")
  const bones = new Map(definition.bones.map((b) => [b.id, b]))
  const driven = new Set<string>()
  for (const leg of legs)
    for (const id of [leg.hip, leg.knee, leg.foot]) {
      if (driven.has(id) || !bones.has(id)) throw Error("INVALID_GAIT_JOINT " + id)
      driven.add(id)
    }
  const solvers = legs.map(({ hip, knee, foot, bend, plants, footAngle = 0 }) => {
    const h = bones.get(hip)!,
      k = bones.get(knee)!,
      f = bones.get(foot)!
    if (k.parentId !== hip || f.parentId !== knee || !Number.isFinite(footAngle))
      throw Error("INVALID_GAIT_CHAIN " + hip)
    const ancestors: string[] = []
    for (let id = h.parentId; id; id = bones.get(id)!.parentId) {
      if (driven.has(id) || ancestors.includes(id) || !bones.has(id))
        throw Error("DEPENDENT_GAIT_CHAIN " + hip)
      ancestors.unshift(id)
    }
    const path = compileFootPath(
      { id: hip, upper: Math.hypot(k.x, k.y), lower: Math.hypot(f.x, f.y), bend, plants },
      1,
      [0, 0],
    )
    return (tick: number, nodes: ReadonlyMap<string, FilmNode>) => {
      function joint(id: string) {
        const node = nodes.get(id)
        if (!node || node.kind !== "group" || node.parentId !== bones.get(id)!.parentId)
          throw Error("MISSING_GAIT_JOINT " + id)
        return node
      }
      const parent = ancestors.reduce((m, id) => multiply(m, transform(joint(id))), identity)
      const upper = joint(hip),
        lower = joint(knee),
        ankle = joint(foot)
      if ([upper, lower].some((n) => (n.scaleX ?? 1) !== 1 || (n.scaleY ?? 1) !== 1))
        throw Error("CHAIN_TRANSFORM " + hip)
      const { target: step, planted } = path(tick)
      const surface = ground?.sample(step[0])
      const target: XY = surface ? [step[0], step[1] + surface.y] : step
      const slope = surface ? footAngle + surface.angle : footAngle
      const local = inverse(parent)
      const [x, y] = project(local, target)
      const offset: XY = [lower.x ?? 0, lower.y ?? 0],
        tip: XY = [ankle.x ?? 0, ankle.y ?? 0]
      const solved = solveTwoBoneIK(
        [x - (upper.x ?? 0), y - (upper.y ?? 0)],
        offset,
        Math.hypot(...tip),
        bend,
        Math.atan2(tip[1], tip[0]),
      )
      const legFrame = multiply(
        multiply(parent, transform({ ...upper, rotation: solved.upper })),
        transform({ ...lower, rotation: solved.lower }),
      )
      const point = project(legFrame, tip)
      checkContact(hip, tick, point, target)
      const [a, b, c, d] = inverse(legFrame),
        u = Math.cos(slope),
        v = Math.sin(slope)
      const rotation = Math.atan2(b * u + d * v, a * u + c * v)
      return {
        result: { foot, point, planted },
        apply() {
          upper.rotation = solved.upper
          lower.rotation = solved.lower
          ankle.rotation = rotation
        },
      }
    }
  })
  return (tick: number, nodes: ReadonlyMap<string, FilmNode>) => {
    const solutions = solvers.map((solve) => solve(tick, nodes))
    for (const solution of solutions) solution.apply()
    return solutions.map((solution) => solution.result)
  }
}
