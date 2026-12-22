export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json }
export type Params = Readonly<Record<string, Json>>
export type Ref = { readonly typeId: string; readonly version: string }
export type Source = { pack: Ref; file: string; key: string }
export type Port = {
  type: string
  version: number
  unit?: string
  min?: number
  max?: number | "many"
}
export type Parameter = {
  type: "boolean" | "number" | "string" | "array" | "object"
  unit?: string
  min?: number
  max?: number
  defaultValue?: Json
  choices?: readonly Json[]
}
export type Placement = Ref & {
  instanceId: string
  overrides?: Params
}
export type Binding = { from: string; to: string }
export interface LegoBlock extends Ref {
  kind: string
  extends?: Ref
  parameters?: Readonly<Record<string, Parameter>>
  requires?: Readonly<Record<string, Port>>
  provides?: Readonly<Record<string, Port>>
  children?: readonly Placement[]
  bindings?: readonly Binding[]
  source?: Source
}
export type Instance = Placement & { parentId: string | null }
export type Endpoint = { instanceId: string; port: string }
export type Edge = { id: string; from: Endpoint; to: Endpoint }
export type Graph = {
  format: "sframe-lego"
  schemaVersion: 1
  revision: number
  definitions: readonly LegoBlock[]
  instances: readonly Instance[]
  edges: readonly Edge[]
}
export type Issue = {
  code: string
  message: string
  instanceId?: string
  port?: string
  relatedIds: readonly string[]
  source?: Source
}
export type Result<T> = { ok: true; value: T } | { ok: false; issues: readonly Issue[] }
export type Report = { ok: boolean; issues: readonly Issue[]; affectedIds: readonly string[] }
export type Inspection = {
  instance: Instance
  definition: LegoBlock
  resolved: Params
  connections: readonly Edge[]
  dependents: readonly string[]
  children: readonly string[]
}

export type SampleTime = { tick: number; ticksPerSecond: number }
export type InputValues = Readonly<Record<string, readonly Json[]>>
export interface Processor {
  measure?(before: Params, after: Params): { position: number; rotation: number }
  insertBefore?(context: { inserted: Params; child: Params; policy: TransformPolicy }): Result<Params>
  validate(definition: LegoBlock, params: Params): readonly Issue[]
  compile(definition: LegoBlock, params: Params): Result<CompiledBlock>
}
export interface CompiledBlock {
  keyTicks?: readonly number[]
  sample(time: SampleTime, inputs: InputValues): Result<Params>
  dispose(): void
}
export type Frame = {
  revision: number
  tick: number
  outputs: ReadonlyMap<string, Params>
}
export interface CompiledGraph {
  readonly keyTicks: readonly number[]
  plan(targets: readonly string[]): Result<CompiledGraph["sample"]>
  readonly revision: number
  sample(time: SampleTime, inputs: ReadonlyMap<string, InputValues>): Result<Frame>
  dispose(): void
}
export interface LegoCore {
  register(kind: string, processor: Processor): Result<void>
  define(definition: LegoBlock): Result<Ref>
  extend(base: Ref, child: Omit<LegoBlock, "extends">): Result<Ref>
  create(graph: Graph): Result<Workspace>
  validate(graph: Graph): Report
  compile(graph: Graph): Result<CompiledGraph>
  serialize(graph: Graph): Result<string>
  deserialize(json: string): Result<Graph>
}

export type Preserve = "local" | "restWorld" | "animation"
export type Retarget = {
  ticksPerSecond: number
  startTick: number
  endTick: number
  stepTicks: number
  maxPositionErrorPx: number
  maxRotationErrorRad: number
}
export type TransformPolicy =
  { preserve: Exclude<Preserve, "animation"> } | { preserve: "animation"; retarget: Retarget }
export type Insert = {
  edgeId: string
  block: Instance
  input: string
  output: string
  nextEdgeId: string
}
export type Change = { revision: number; affectedIds: readonly string[] }
export interface Workspace {
  snapshot(): Graph
  inspect(instanceId: string): Result<Inspection>
  beginEdit(expectedRevision: number): Result<EditTransaction>
  undo(expectedRevision: number): Result<Change>
  redo(expectedRevision: number): Result<Change>
}
export interface EditTransaction {
  add(block: Instance): Result<string>
  insert(spec: Insert, policy: TransformPolicy): Result<string>
  connect(edge: Edge): Result<void>
  disconnect(edgeId: string): Result<void>
  replace(instanceId: string, next: Ref, portMap: Readonly<Record<string, string>>): Result<void>
  move(instanceId: string, parentId: string | null, policy: TransformPolicy): Result<void>
  remove(instanceId: string, mode: "reject" | "subtree"): Result<void>
  clone(instanceId: string, parentId: string | null, newId: string): Result<ReadonlyMap<string, string>>
  override(instanceId: string, values: Params): Result<void>
  reset(instanceId: string, keys: readonly string[]): Result<void>
  inspect(instanceId: string): Result<Inspection>
  validate(): Report
  commit(): Result<Change>
  cancel(): void
}
