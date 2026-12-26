import type { PartPrefab } from "../../rig/part-prefab"
import type { PartControlInput, PartMotion } from "../../character-schema"

type Curve = readonly (readonly [tick: number, value: number])[]
type MotionAxis = {
  property: PartControlInput["property"]
  amplitude: number
  kind: PartMotion["kind"]
  actions: Record<string, Curve>
}

// One channel per axis. Opposing gestures must compete on the same scheduler channel.
export function addGestures(part: PartPrefab, axis: MotionAxis) {
  if (!Number.isFinite(axis.amplitude) || !axis.amplitude || !Object.keys(axis.actions).length)
    throw Error("INVALID_GESTURE_AXIS " + part.id)
  const controlId = part.defineControl({
    id: part.id + "_" + axis.property,
    property: axis.property,
    min: -1,
    max: 1,
    factor: axis.amplitude,
    defaultValue: 0,
  })
  for (const [name, curve] of Object.entries(axis.actions)) {
    if (curve.length < 2 || curve[0][0] !== 0) throw Error("INVALID_CURVE " + part.id + "." + name)
    part.defineAction(name, {
      id: part.id + "_" + name,
      kind: axis.kind,
      durationTicks: curve[curve.length - 1][0],
      tracks: [{ controlId, keys: curve.map(([tick, value]) => ({ tick, value, easing: "easeInOut" })) }],
    })
  }
}

const oscillate: Curve = [
  [0, 0],
  [1, 1],
  [3, -1],
  [4, 0],
]
const dip: Curve = [
  [0, 0],
  [4, 1],
  [10, 0],
]
function glance(direction: number): Curve {
  return [
    [0, 0],
    [2, direction],
    [7, direction],
    [10, 0],
  ]
}

export function addGaze(pupil: PartPrefab, horizontal: number, vertical: number) {
  addGestures(pupil, {
    property: "x",
    amplitude: horizontal,
    kind: "expression",
    actions: {
      lookLeft: glance(-1),
      lookRight: glance(1),
    },
  })
  addGestures(pupil, {
    property: "y",
    amplitude: vertical,
    kind: "expression",
    actions: {
      lookUp: glance(-1),
      lookDown: glance(1),
    },
  })
}

export function addHeadGestures(head: PartPrefab, dipDistance: number, angle: number) {
  addGestures(head, { property: "y", amplitude: dipDistance, kind: "motion", actions: { nod: dip } })
  addGestures(head, {
    property: "rotation",
    amplitude: angle,
    kind: "motion",
    actions: {
      tilt: oscillate,
      tiltLeft: glance(-1),
      tiltRight: glance(1),
    },
  })
}

export function addArmGestures(arm: PartPrefab, elbow: PartPrefab, hand: PartPrefab, side: "left" | "right") {
  const sign = side === "left" ? 1 : -1
  addGestures(arm, {
    property: "rotation",
    amplitude: sign * 3.12,
    kind: "motion",
    actions: {
      raise: [
        [0, 0],
        [3, 0.5],
        [7, 0.5],
        [10, 0],
      ],
      sway: oscillate.map(([tick, value]) => [tick, value / 2] as const),
      reachAcross: [
        [0, 0],
        [2, -0.32],
        [4, 0.32],
        [6, 1],
        [7, 1],
        [10, 0],
      ],
    },
  })
  addGestures(elbow, {
    property: "rotation",
    amplitude: sign * 1.35,
    kind: "motion",
    actions: {
      fold: [
        [0, 0],
        [4, 0],
        [6, 1],
        [7, 1],
        [10, 0],
      ],
      bend: [
        [0, 0],
        [3, 0.85],
        [4, 1],
        [5, 0.7],
        [6, 1],
        [7, 0.85],
        [10, 0],
      ],
    },
  })
  addGestures(hand, {
    property: "rotation",
    amplitude: sign * 0.33,
    kind: "motion",
    actions: { wave: oscillate },
  })
}

export function addScaleBlink(eye: PartPrefab) {
  addGestures(eye, { property: "scaleY", amplitude: -0.95, kind: "expression", actions: { blink: [[0, 0], [4, 1], [10, 0]] } })
}
