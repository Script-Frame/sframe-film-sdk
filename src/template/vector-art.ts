import type { CharacterDefinition } from "sframe-character-sdk/character-schema"
import { required, numeric } from "./attributes"
export type Shape = {
  source: { file: string; key: string }
  node: CharacterDefinition["variants"][number]["shapes"][number]["node"]
  variant: string | null
}

export function palette(css: string) {
  const colors = new Map<string, string>()
  const rule = /\s*\.([\w-]+)\s*\{\s*fill\s*:\s*(#[\da-f]{6}(?:[\da-f]{2})?)\s*;?\s*\}\s*/iy
  const source = css.replace(/\/\*[\s\S]*?\*\//g, "").trim()
  while (rule.lastIndex < source.length) {
    const match = rule.exec(source)
    if (!match) throw Error("Expected .class { fill: #RRGGBB; }")
    colors.set(match[1], match[2])
  }
  return colors
}

export function geometry(el: Element, colors: Map<string, string>, id: string, parentId?: string): Shape["node"] {
  const fill = el.hasAttribute("class") ? colors.get(required(el, "class")) : required(el, "fill")
  if (!fill || !/^#[\da-f]{6}([\da-f]{2})?$/i.test(fill)) throw Error("Invalid fill on " + id)
  const common = {
    id,
    parentId,
    fill,
    rotation: numeric(el, "data-rotation", 0),
    zIndex: numeric(el, "data-z", 0),
  }
  const size = (name: string) => {
    const value = numeric(el, name)
    if (value <= 0) throw Error("Invalid size on " + id)
    return value
  }
  if (el.localName === "rect")
    return {
      ...common,
      kind: "rect",
      x: numeric(el, "x", 0),
      y: numeric(el, "y", 0),
      width: size("width"),
      height: size("height"),
    }
  if (el.localName !== "circle" && el.localName !== "ellipse")
    throw Error("Unsupported shape " + el.localName)
  const radius = size(el.localName === "circle" ? "r" : "rx")
  return {
    ...common,
    kind: "circle",
    x: numeric(el, "cx", 0),
    y: numeric(el, "cy", 0),
    radius,
    scaleY: el.localName === "circle" ? 1 : size("ry") / radius,
  }
}
