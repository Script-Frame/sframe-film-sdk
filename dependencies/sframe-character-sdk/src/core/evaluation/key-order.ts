import type { FilmKey } from "../drawing/drawing-types"

export function checkKeys(keys: readonly FilmKey[], duration: number) {
  if (keys.some((k, i) => k.tick > duration || (i > 0 && keys[i - 1].tick >= k.tick)))
    throw Error("Invalid key order or time")
}
