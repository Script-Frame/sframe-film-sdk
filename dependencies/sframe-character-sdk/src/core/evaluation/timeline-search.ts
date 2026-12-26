export function indexAtTick<T>(items: readonly T[], tick: number, start: (item: T) => number) {
  let low = 0,
    high = items.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (start(items[mid]) <= tick) low = mid + 1
    else high = mid
  }
  return Math.max(0, low - 1)
}
