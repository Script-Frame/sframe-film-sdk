import type { SkinInput } from "../appearance-schema"

export type Artwork = SkinInput["assets"][string]
type Shape = Extract<Artwork, unknown[]>[number]

export function assertVectorAsset(shape: Shape, key: string): asserts shape is Extract<Shape, { kind: "circle" | "rect" | "triangle" }> {
  if (shape.kind !== "circle" && shape.kind !== "rect" && shape.kind !== "triangle")
    throw Error("INVALID_VECTOR " + key + " " + shape.kind)
}
