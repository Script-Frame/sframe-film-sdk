// Coordinates relative to a limb socket. Positive Z points towards the viewer.
export function jointView(yaw: number, pitch = 0, focalLength?: number) {
  if (!Number.isFinite(yaw)) throw RangeError("INVALID_PROFILE_YAW")
  if (
    !Number.isFinite(pitch) ||
    Math.abs(pitch) > Math.PI / 2 ||
    (focalLength !== undefined && (!Number.isFinite(focalLength) || focalLength <= 0))
  )
    throw RangeError("INVALID_JOINT_VIEW")
  const forward = Math.cos(yaw),
    front = Math.sin(yaw)
  const up = Math.cos(pitch),
    tilt = Math.sin(pitch)
  const inverseFocal = focalLength === undefined ? 0 : 1 / focalLength
  function point(x: number, y: number, z = 0) {
    const depth = front * x + forward * z
    const rotatedZ = tilt * y + up * depth
    const divisor = 1 - rotatedZ * inverseFocal
    if (!(divisor > 1e-6)) throw RangeError("JOINT_BEHIND_CAMERA")
    return {
      x: (forward * x - front * z) / divisor,
      y: (up * y - tilt * depth) / divisor,
      z: rotatedZ,
      scale: 1 / divisor,
    }
  }
  // Invert the projected sagittal plane at local Z = 0.
  function unproject(x: number, y: number) {
    const a = forward + x * up * front * inverseFocal,
      b = x * tilt * inverseFocal
    const c = -tilt * front + y * up * front * inverseFocal,
      d = up + y * tilt * inverseFocal
    const determinant = a * d - b * c
    if (Math.abs(determinant) < 1e-6) throw Error("EDGE_ON_CONTACT")
    return { x: (d * x - b * y) / determinant, y: (a * y - c * x) / determinant }
  }
  function axis(angle: number) {
    const { x, y } = point(Math.cos(angle), Math.sin(angle))
    return { angle: Math.atan2(y, x), length: Math.hypot(x, y) }
  }
  return { forward, front, point, unproject, axis }
}
