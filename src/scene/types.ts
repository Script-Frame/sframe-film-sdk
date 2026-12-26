import type { MountContext, ObjectIndex, Region, Size } from "sframe-sdk/contract"
import type { FilmAsset, FilmNode, FilmObject, FilmTrack, Id, Matrix2D, NumericField, Rect, Tick, XY } from "sframe-character-sdk/drawing-types"
export type Params = Readonly<Record<string, unknown>>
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
