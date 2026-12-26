import { jointView } from "../../rig/projection/joint-view"
import type { FilmNode } from "../../../core/drawing/drawing-types"
import type { HumanProportions } from "../../appearance/morphology/human-proportions"

// Local sagittal X points forward. Positive yaw turns the profile towards the camera.
export function sampleProfileView(
  yaw: number,
  shape: Required<HumanProportions>,
  pitch?: number,
  focalLength?: number,
) {
  const projection = jointView(yaw, pitch, focalLength)
  const shoulder = 30 * shape.torsoWidth
  const hip = 16 * shape.torsoWidth
  function offset(isArm: boolean, sign: number) {
    return -sign * projection.front * (isArm ? shoulder : hip)
  }
  return { ...projection, offset }
}

type View = ReturnType<typeof sampleProfileView>

export function createTurnArt(
  nodes: ReadonlyMap<string, FilmNode>,
  body: View,
  head: View,
  cloth: View,
  headSize: number,
) {
  const { front, forward } = head
  const breadth = front ** 2
  const facing = forward < 0 ? -1 : 1
  const art = new Map<string, FilmNode[]>()
  for (const node of nodes.values()) {
    if (!node.objectId) continue
    const part = node.objectId.slice(node.objectId.lastIndexOf(".") + 1)
    const group = art.get(part)
    if (group) group.push(node)
    else art.set(part, [node])
  }
  // Scale only the drawing. Scaling the joint would distort the next bone.
  function draw(id: string, width: number, height = 1, order?: number) {
    for (const shape of art.get(id) ?? []) {
      shape.x = (shape.x ?? 0) * width
      shape.y = (shape.y ?? 0) * height
      shape.scaleX = (shape.scaleX ?? 1) * width
      shape.scaleY = (shape.scaleY ?? 1) * height
      if (order !== undefined) shape.sortingOrder = order
    }
  }
  function part(id: string) {
    const node = nodes.get(id)
    if (!node) throw Error("MISSING_TURN_PART " + id)
    return node
  }
  const visible = (value: number) => Math.min(1, Math.max(0, value))
  function applyView() {
    const eye = part("eye")
    const other = part("otherEye")
    other.scaleY = eye.scaleY
    for (const sign of [1, -1]) {
      const eyeId = sign === 1 ? "eye" : "otherEye"
      const browId = sign === 1 ? "brow" : "otherBrow"
      const x = (17 * forward - sign * 11 * front) * headSize
      const visibility = visible((front + sign * forward * 0.65) * 4)
      const width = 0.65 + 0.35 * visibility
      Object.assign(part(eyeId), { x, opacity: visibility })
      draw(eyeId, sign * width)
      if (nodes.has(browId)) {
        Object.assign(part(browId), { x, opacity: visibility, rotation: sign * (part("brow").rotation ?? 0) })
      }
    }
    if (nodes.has("mouth"))
      Object.assign(part("mouth"), {
        x: 19 * forward * headSize,
        opacity: visible(1 + front * 2),
      })
    Object.assign(part("nose"), { x: 28 * forward * headSize, opacity: visible(1 + front * 3) })
    // Keep an opaque base beneath each overlay. Fading both exposes the background.
    const frontal = visible((front - 0.43) / 0.42)
    part("frontHead").opacity = frontal
    part("rearHead").opacity = visible((-front - 0.27) / 0.4)
    for (const node of art.get("hair") ?? []) node.opacity = (node.opacity ?? 1) * (1 - frontal)
    part("head").x = (part("head").x ?? 0) * forward
    draw("head", facing * (1 + 0.09 * breadth))
    draw("hair", facing)
    const width = 1 + 0.22 * body.front ** 2
    part("frontBody").opacity = visible((body.front - 0.4) / 0.42)
    part("rearBody").opacity = visible((-body.front - 0.24) / 0.4)
    draw("frontBody", width)
    draw("body", body.forward < 0 ? -width : width)
    draw("rearBody", width)
    for (const id of ["tail", "ribbon", "skirt"]) {
      if (!nodes.has(id)) continue
      const node = part(id)
      node.x = (node.x ?? 0) * (id === "tail" ? head.forward : body.forward)
      const drag = node.rotation ?? 0
      if (id === "skirt") {
        node.rotation = drag * cloth.forward - 0.72 * (1 - cloth.forward)
        draw(id, 1, 1, body.front < -0.5 ? 12 : undefined)
      } else {
        // The local negative X axis sweeps through down instead of flipping sides.
        const down = 0.62 * cloth.front ** 2
        node.rotation = Math.atan2(-down, cloth.forward) + drag * cloth.forward
        draw(id, Math.hypot(cloth.forward, down), 1, cloth.front < -0.5 ? 26 : undefined)
      }
    }
  }
  return { draw, applyView }
}
