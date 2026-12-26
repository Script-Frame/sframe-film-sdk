import type { ObjectDescriptor } from "sframe-sdk/contract"

export type Rect = { x: number; y: number; width: number; height: number }
export type Id = string
export type Tick = number
export type XY = readonly [number, number]
export type FilmAsset = { id: Id; kind: "image" | "font"; path: string }
export type Transform2D = {
  x?: number
  y?: number
  rotation?: number
  scaleX?: number
  scaleY?: number
  pivot?: XY
  opacity?: number
  visible?: boolean
  zIndex?: number
  sortingOrder?: number
  parallax?: number
  mask?: Rect
  blend?: "multiply" | "screen" | "normal"
}
export type FilmNode = Transform2D & { id: Id; parentId?: Id; objectId?: Id } & (
    | { kind: "group"; rigJoint?: boolean; sortingGroup?: boolean; clipRect?: Rect }
    | { kind: "model"; modelId: string }
    | { kind: "triangle"; points: readonly [XY, XY, XY]; fill: string }
    | { kind: "rect"; width: number; height: number; fill: string }
    | { kind: "circle"; radius: number; fill: string }
    | { kind: "text"; text: string; fontId: Id; fontSize: number; fill: string }
    | { kind: "sprite"; assetId: Id }
    | { kind: "camera"; zoom: number }
  )
export type NumericField = "x" | "y" | "scaleX" | "scaleY" | "rotation" | "opacity" | "zoom"
export type Easing = "step" | "linear" | "easeInOut" | { bezier: readonly [number, number, number, number] }
export type FilmKey = { tick: Tick; value: number; easing?: Easing }
export type FilmTrack = { target: Id; property: NumericField; keys: readonly FilmKey[] }
export type Matrix2D = readonly [number, number, number, number, number, number]
export type EditBinding =
  { property: string; scope: "placement"; param: string } | { property: string; scope: "source"; nodeId: Id }
export type FilmObject = ObjectDescriptor & { bindings: readonly EditBinding[] }
