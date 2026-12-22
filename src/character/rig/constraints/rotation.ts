export function blendRotation(from: number, to: number, weight: number) {
  if (weight === 1) return to
  const delta = to - from
  return from + weight * Math.atan2(Math.sin(delta), Math.cos(delta))
}
