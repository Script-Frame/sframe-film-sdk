export function isUnitInterval(v: number) {
  return Number.isFinite(v) && v >= 0 && v <= 1
}
export function isValidTick(v: number) {
  return Number.isSafeInteger(v) && v >= 0
}
