import type { XY } from "../../../core/drawing/drawing-types"

interface Pixels {
  width: number
  height: number
  data: Uint8Array | Uint8ClampedArray
}

// One isolated, front-facing T pose. Pixel coordinates are relative to the source image.
export function detectSilhouette(image: Pixels, threshold = 128) {
  const { width, height, data } = image
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    data.length !== width * height * 4 ||
    !Number.isInteger(threshold) ||
    threshold < 1 ||
    threshold > 255
  )
    throw Error("INVALID_RGBA_IMAGE")
  const rows = Array.from({ length: height }, (_, y) => {
    const spans: [number, number][] = []
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < threshold) continue
      const last = spans.at(-1)
      if (last && last[1] === x) last[1]++
      else spans.push([x, x + 1])
    }
    return { y, spans, width: spans.length ? spans.at(-1)![1] - spans[0][0] : 0 }
  }).filter((r) => r.width)
  if (rows.length < 12 || rows.at(-1)!.y - rows[0].y + 1 !== rows.length) throw Error("EXPECTED_SINGLE_SILHOUETTE")
  const span = rows.reduce((best, r) => (r.width > best.width ? r : best))
  const arms = rows.filter((r) => r.spans.length === 1 && r.width >= span.width * 0.9)
  const shoulder = arms[Math.floor(arms.length / 2)]
  const legs = rows.slice(Math.floor(rows.length * 0.4)).filter((r) => r.spans.length === 2)
  if (
    !shoulder ||
    !legs.length ||
    legs.length < rows.length * 0.18 ||
    shoulder.y >= legs[0].y ||
    arms[0].y <= rows[0].y ||
    arms.at(-1)!.y - arms[0].y + 1 !== arms.length ||
    legs.at(-1)!.y - legs[0].y + 1 !== legs.length
  )
    throw Error("EXPECTED_T_POSE")
  const middle = (s: XY) => (s[0] + s[1]) / 2
  const trunk = rows[Math.floor((arms.at(-1)!.y + legs[0].y) / 2) - rows[0].y]
  if (trunk.spans.length !== 1 || trunk.width >= shoulder.width * 0.65) throw Error("EXPECTED_SEPARATE_ARMS")
  const hip = legs[0],
    ankle = legs.at(-1)!,
    knee = legs[Math.floor(legs.length / 2)]
  const head = rows[Math.floor((arms[0].y - rows[0].y) / 2)]
  if (head.spans.length !== 1) throw Error("EXPECTED_SINGLE_HEAD")
  const joints: Record<string, XY> = {
    pelvis: [middle(trunk.spans[0]), hip.y],
    chest: [middle(trunk.spans[0]), shoulder.y],
    neck: [middle(head.spans[0]), (head.y + shoulder.y) / 2],
    head: [middle(head.spans[0]), rows[0].y],
  }
  for (const [i, side] of (["right", "left"] as const).entries()) {
    const start = trunk.spans[0][i],
      end = shoulder.spans[0][i]
    if ((end - start) * (i ? 1 : -1) <= 0) throw Error("EXPECTED_SEPARATE_ARMS")
    joints[side + "Arm"] = [start, shoulder.y]
    joints[side + "Elbow"] = [(start + end) / 2, shoulder.y]
    joints[side + "Hand"] = [end, shoulder.y]
    joints[side + "Leg"] = [middle(hip.spans[i]), hip.y]
    joints[side + "Knee"] = [middle(knee.spans[i]), knee.y]
    joints[side + "Foot"] = [middle(ankle.spans[i]), ankle.y + 1]
  }
  return joints
}
