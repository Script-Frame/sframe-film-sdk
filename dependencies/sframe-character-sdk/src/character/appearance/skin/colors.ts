import { validValue } from "../../../core/drawing/drawing-schema"

export function resolveColor(palette: Readonly<Record<string, string>>, name: string) {
  if (!Object.hasOwn(palette, name)) throw Error("UNKNOWN_COLOR " + name)
  const color = palette[name]
  if (!validValue("fill", color)) throw Error("INVALID_COLOR " + name)
  return color
}
