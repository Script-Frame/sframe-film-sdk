import type { MountContext, ObjectDescriptor, ObjectIndex, Region, Size } from "sframe-sdk/contract"
import type { Rect } from "../renderer/compositing"
export type Id = string
export type Tick = number
export type XY = readonly [number, number]
export type Params = Readonly<Record<string, unknown>>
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
export type Shot = {
  transition?: { version: 1; kind: "wipe"; durationTicks: Tick }
  id: Id
  startTicks: Tick
  durationTicks: Tick
  nodes: readonly FilmNode[]
  tracks: readonly FilmTrack[]
}
export type ParamBinding = { param: string; target: Id; property: NumericField | "fill" | "text" }
export type FilmDefinition = {
  schemaVersion: 1
  seed: number
  assets: readonly FilmAsset[]
  shots: readonly Shot[]
  objects?: readonly FilmObject[]
  bindings?: readonly ParamBinding[]
}
export type FilmLimits = {
  viewport: Size
  durationTicks: Tick
  ticksPerSecond: number
  paramTypes: Readonly<Record<string, "number" | "string" | "color">>
}
export type FilmIssue = { code: string; path: string; message: string; shotId?: Id; nodeId?: Id }
export type FilmProgram = { readonly definition: FilmDefinition; readonly limits: FilmLimits }
export type Matrix2D = readonly [number, number, number, number, number, number]
export type DrawItem = {
  readonly view?: Matrix2D
  readonly shotId?: string
  readonly clips?: readonly { world: Matrix2D; rect: Rect }[]
  readonly mask?: Rect
  readonly node: Readonly<FilmNode>
  readonly world: Matrix2D
  readonly alpha: number
  readonly drawOrder: number
}
export type RigJoint = { point: XY; parent?: XY }
export type RigLayer = { view: Matrix2D; joints: readonly RigJoint[]; mask?: Rect }
export type SceneSnapshot = {
  readonly rigLayers?: readonly RigLayer[]
  readonly shotId: Id
  readonly timeTicks: Tick
  readonly shotTicks: Tick
  readonly view: Matrix2D
  readonly items: readonly DrawItem[]
}
export type EditBinding =
  { property: string; scope: "placement"; param: string } | { property: string; scope: "source"; nodeId: Id }
export type FilmObject = ObjectDescriptor & { bindings: readonly EditBinding[] }
export type FilmRegion = Omit<Region<unknown>, "state">
export interface FilmInstance {
  renderAt(timeTicks: Tick, params: Params, signal: AbortSignal): Promise<void>
  inspectRegion(query: FilmRegion): readonly { id: string; renderer: string }[]
  dispose(): Promise<void>
}
export type PoseSampler = (tick: Tick, shotId: Id, nodes: Map<Id, FilmNode>, params: Params) => void
export interface MountFilmOptions {
  samplePose?: PoseSampler
  root: HTMLElement
  context: MountContext
  film: FilmDefinition
  renderer: FilmRenderer
  paramTypes?: FilmLimits["paramTypes"]
}
export interface FilmRenderer {
  init(
    surface: HTMLCanvasElement | OffscreenCanvas,
    viewport: Size,
    signal: AbortSignal,
    assets: { images: ReadonlyMap<string, ImageBitmap> },
  ): Promise<void>
  render(snapshot: SceneSnapshot, signal: AbortSignal): Promise<void>
  readonly rendererId: string
  drawSkinThumbnail?(ctx: CanvasRenderingContext2D, frame: SceneSnapshot, ids: ReadonlySet<string>): void
  createObjectIndex(snapshot: SceneSnapshot): ObjectIndex
  dispose(): Promise<void>
}
