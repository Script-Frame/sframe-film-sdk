import { CharacterRig } from "../../character-rig"
import { transform } from "../../../core/math/math"
import { bindSurface, bindTextureMesh } from "../deformation/surface"
import { detectSilhouette } from "./silhouette"
import type { XY } from "../../../core/drawing/drawing-types"
import type { CharacterPose } from "../../behavior/animation/character-pose"

export function rigHumanImage(
  image: Parameters<typeof detectSilhouette>[0],
  options: {
    spacing: number
    blendRadius: number
    corrections?: Readonly<Record<string, XY>>
    threshold?: number
  },
) {
  const { spacing, blendRadius, threshold } = options
  const joints = detectSilhouette(image, threshold)
  for (const [key, point] of Object.entries(options.corrections ?? {})) {
    if (!Object.hasOwn(joints, key) || point.length !== 2 || !point.every(Number.isFinite))
      throw Error("INVALID_LANDMARK " + key)
    joints[key] = point
  }
  const rig = new CharacterRig()
  const rest = new Map(Object.entries(joints).map(([id, [x, y]]) => [id, transform({ x, y })]))
  const segments: [string, string][] = []
  function link(id: string, parent?: string) {
    const [x, y] = joints[id]
    const [px, py] = parent ? joints[parent] : [0, 0]
    const container = parent ? rig.getPart(parent) : rig
    container.addPart({ id, name: id, joint: { x: x - px, y: y - py } })
    if (parent) segments.push([parent, id])
  }
  link("pelvis")
  link("chest", "pelvis")
  link("neck", "chest")
  link("head", "neck")
  for (const side of ["left", "right"]) {
    link(side + "Arm", "chest")
    link(side + "Elbow", side + "Arm")
    link(side + "Hand", side + "Elbow")
    link(side + "Leg", "pelvis")
    link(side + "Knee", side + "Leg")
    link(side + "Foot", side + "Knee")
  }
  const { width, height } = image
  if (!Number.isSafeInteger(spacing) || spacing < 1) throw Error("INVALID_MESH_SPACING")
  const columns = Math.ceil(width / spacing),
    rows = Math.ceil(height / spacing)
  const points: XY[] = [],
    faces: [number, number, number][] = []
  for (let row = 0; row <= rows; row++)
    for (let col = 0; col <= columns; col++) {
      const i = points.length
      points.push([Math.min(col * spacing, width), Math.min(row * spacing, height)])
      if (row && col) {
        let visible = false
        for (let y = (row - 1) * spacing; y < points[i][1] && !visible; y++)
          for (let x = (col - 1) * spacing; x < points[i][0]; x++)
            if (image.data[(y * width + x) * 4 + 3]) {
              visible = true
              break
            }
        if (visible) faces.push([i - columns - 2, i - columns - 1, i], [i - columns - 2, i, i - 1])
      }
    }
  const deform = bindSurface(rest, points, segments, blendRadius)
  const paint = bindTextureMesh(points, faces)
  return { rig, joints, sample: (pose: CharacterPose) => deform(pose.matrices), paint }
}
