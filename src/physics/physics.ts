import { fixedSteps } from "../core/math/steps"
import type { Entity, Component, Physics } from "../scene/world/schema"
type Body = Extract<Component, { kind: "body" }>
type Shape = Body["shape"]
type Contact = { x: number; y: number; depth: number }
function circleContact(x: number, y: number, r: number): Contact | undefined {
  const distance = Math.hypot(x, y)
  if (distance >= r) return
  return distance ? { x: x / distance, y: y / distance, depth: r - distance } : { x: 1, y: 0, depth: r }
}
function boxCircle(box: Extract<Shape, { type: "box" }>, r: number, x: number, y: number) {
  const w = box.width / 2,
    h = box.height / 2
  const dx = x - Math.min(w, Math.max(-w, x)),
    dy = y - Math.min(h, Math.max(-h, y))
  if (dx || dy) return circleContact(dx, dy, r)
  const left = w - Math.abs(x),
    top = h - Math.abs(y)
  return left < top
    ? { x: x < 0 ? -1 : 1, y: 0, depth: r + left }
    : { x: 0, y: y < 0 ? -1 : 1, depth: r + top }
}
function contact(a: Shape, b: Shape, x: number, y: number): Contact | undefined {
  if (a.type === "circle") {
    if (b.type === "circle") return circleContact(x, y, a.radius + b.radius)
    const c = boxCircle(b, a.radius, -x, -y)
    return c && { x: -c.x, y: -c.y, depth: c.depth }
  }
  if (b.type === "circle") return boxCircle(a, b.radius, x, y)
  const dx = (a.width + b.width) / 2 - Math.abs(x),
    dy = (a.height + b.height) / 2 - Math.abs(y)
  if (dx <= 0 || dy <= 0) return
  return dx < dy ? { x: x < 0 ? -1 : 1, y: 0, depth: dx } : { x: 0, y: y < 0 ? -1 : 1, depth: dy }
}
export function createPhysics(
  bodies: { entity: Entity; body: Body }[],
  options: Physics,
  ticksPerSecond: number,
  durationTicks: number,
) {
  const initial = new Float64Array(bodies.length * 4)
  const masses = bodies.map(({ entity, body }, index) => {
    const { x, y, rotation, scaleX, scaleY } = entity.transform
    if (
      entity.parentId ||
      rotation ||
      scaleX !== 1 ||
      scaleY !== 1 ||
      (!body.mass && body.velocity.some(Boolean))
    )
      throw Error("Invalid body transform " + entity.id)
    initial.set([x, y, ...body.velocity], index * 4)
    return body.mass ? 1 / body.mass : 0
  })
  return fixedSteps(initial, { ...options, ticksPerSecond, durationTicks }, (s, dt) => {
    for (let i = 0; i < bodies.length; i++)
      if (masses[i]) {
        const p = i * 4
        s[p + 2] += options.gravity[0] * dt
        s[p + 3] += options.gravity[1] * dt
        s[p] += s[p + 2] * dt
        s[p + 1] += s[p + 3] * dt
      }
    for (let pass = 0; pass < options.iterations; pass++)
      for (let i = 0; i < bodies.length; i++)
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i].body,
            b = bodies[j].body,
            u = masses[i],
            v = masses[j],
            sum = u + v
          if (!sum) continue
          const p = i * 4,
            q = j * 4
          const hit = contact(a.shape, b.shape, s[q] - s[p], s[q + 1] - s[p + 1])
          if (!hit) continue
          const { x, y, depth } = hit
          s[p] -= (x * depth * u) / sum
          s[p + 1] -= (y * depth * u) / sum
          s[q] += (x * depth * v) / sum
          s[q + 1] += (y * depth * v) / sum
          const dx = s[q + 2] - s[p + 2],
            dy = s[q + 3] - s[p + 3],
            speed = dx * x + dy * y
          if (speed >= 0) continue
          const force = (-(1 + Math.min(a.restitution, b.restitution)) * speed) / sum
          const limit = force * Math.sqrt(a.friction * b.friction)
          const tangent = Math.max(-limit, Math.min(limit, (dx * y - dy * x) / sum))
          const fx = force * x - tangent * y,
            fy = force * y + tangent * x
          s[p + 2] -= u * fx
          s[p + 3] -= u * fy
          s[q + 2] += v * fx
          s[q + 3] += v * fy
        }
  })
}
