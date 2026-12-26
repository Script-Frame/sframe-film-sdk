import type { PartMotion } from "../../character-schema"
import { channel, movement, wave } from "../../behavior/animation/animal-motion"
export const legs = ["backFar", "frontFar", "backNear", "frontNear"]
export function createQuadrupedMotion(tail: string[]) {
  const controls = [
    channel("twitch", "earLeft", "rotation", 0.95),
    channel("listen", "earRight", "rotation", -0.58),
    channel("lean", "head", "rotation", 0.44),
    channel("glance", "eyes", "x", 5),
    channel("blink", "eyes", "scaleY", -0.95),
    channel("breath", "body", "y", 2),
    channel("travel", "body", "x", -90),
    ...tail.map((id) => channel(id, id, "rotation", 0.18)),
    ...legs.flatMap((id) => [channel(id, id, "x", 32), channel(id + "Lift", id, "y", -9)]),
  ]
  const capabilities = [
    movement("hear", "expression", {
      twitch: [0, -0.74, 0.28, -0.56, 0],
      listen: [0, 0, 0.7, 0.25, 0],
      glance: [0, 0, -0.9, -0.9, 0],
      lean: [0, 0, 0.4, 0.6, 0],
    }),
    movement("close", "expression", { blink: [0, 1, 0] }),
    movement("breathe", "secondary", { breath: [0, -1, 0] }),
    movement(
      "sway",
      "secondary",
      Object.fromEntries(
        tail.map((id, i) => [
          id,
          wave(-i * 0.5, 12),
        ]),
      ),
    ),
    walking(),
    movement("wait", "motion", { travel: [1, 1] }),
  ]
  return { controls, capabilities }
}

// Each diagonal pair swings while the other pair holds its ground in scene space.
function walking(): PartMotion {
  const steps = 6,
    travel = 90,
    distance = travel / steps
  const tracks: PartMotion["tracks"] = [
    {
      controlId: "travel",
      keys: [
        { tick: 0, value: 0 },
        { tick: steps * 2, value: 1 },
      ],
    },
  ]
  for (const [i, id] of legs.entries()) {
    const x: PartMotion["tracks"][number]["keys"] = [],
      lift: PartMotion["tracks"][number]["keys"] = []
    let planted = 0
    const phase = i === 0 || i === 3 ? 0 : 1
    for (let step = 0; step < steps; step++) {
      const swing = step % 2 === phase
      const next = swing ? (step >= steps - 2 ? steps : step + 1.5) * distance : planted
      for (const half of [0, 1]) {
        const tick = 2 * step + half
        x.push({
          tick,
          value: ((step + half / 2) * distance - (planted + ((next - planted) * half) / 2)) / 32,
        })
        lift.push({ tick, value: swing ? half : 0, easing: "easeInOut" })
      }
      planted = next
    }
    x.push({ tick: steps * 2, value: 0 })
    lift.push({ tick: steps * 2, value: 0 })
    tracks.push({ controlId: id, keys: x }, { controlId: id + "Lift", keys: lift })
  }
  return { id: "stride", kind: "motion", durationTicks: steps * 2, tracks }
}
