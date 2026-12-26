import { compileFilm } from "./film-compiler"
import type { FilmDefinition, FilmLimits, ParamBinding, Shot } from "../../scene/types"
import type { Easing, FilmAsset, FilmKey, FilmNode, FilmObject, FilmTrack, NumericField, XY } from "sframe-character-sdk/drawing-types"

type Span = { startTicks: number; durationTicks: number }

class ShotBuilder {
  constructor(
    private nodes: FilmNode[],
    private tracks: FilmTrack[],
  ) {}
  addNode(node: FilmNode) {
    this.nodes.push(node)
    return this
  }
  addCamera(camera: Extract<FilmNode, { kind: "camera" }>) {
    return this.addNode(camera)
  }
  keyframes(target: string, property: NumericField, keys: readonly FilmKey[]) {
    const track = this.tracks.find((t) => t.target === target && t.property === property)
    if (!keys.length) throw Error("Expected keyframes")
    if (!track) this.tracks.push({ target, property, keys })
    else {
      const last = track.keys[track.keys.length - 1]
      const shared = last.tick === keys[0].tick
      if (last.tick > keys[0].tick || (shared && last.value !== keys[0].value))
        throw Error("Conflicting keys for " + target + " at " + keys[0].tick)
      track.keys = [...track.keys.slice(0, shared ? -1 : track.keys.length), ...keys]
    }
    return this
  }
  private tween(
    target: string,
    field: NumericField,
    from: number,
    to: number,
    span: Span,
    easing: Easing = "linear",
  ) {
    return this.keyframes(target, field, [
      { tick: span.startTicks, value: from, easing },
      { tick: span.startTicks + span.durationTicks, value: to },
    ])
  }
  moveTo(target: string, from: XY, to: XY, span: Span, easing?: Easing) {
    return this.tween(target, "x", from[0], to[0], span, easing).tween(
      target,
      "y",
      from[1],
      to[1],
      span,
      easing,
    )
  }
  private camera(id: string) {
    if (!this.nodes.some((n) => n.id === id && n.kind === "camera")) throw Error("Unknown camera " + id)
    return id
  }
  panTo(id: string, from: XY, to: XY, span: Span, easing?: Easing) {
    return this.moveTo(this.camera(id), from, to, span, easing)
  }
  zoomTo(id: string, from: number, to: number, span: Span, easing?: Easing) {
    return this.tween(this.camera(id), "zoom", from, to, span, easing)
  }
}

export interface FilmBuilder {
  addAsset(asset: FilmAsset): this
  addObject(object: FilmObject): this
  bind(binding: ParamBinding): this
  addShot(id: string, span: Span & Pick<Shot, "transition">): ShotBuilder
  build(limits: FilmLimits): FilmDefinition
}
export function createFilm({ seed }: { seed: number }): FilmBuilder {
  const shots: Shot[] = [],
    assets: FilmAsset[] = [],
    objects: FilmObject[] = [],
    bindings: ParamBinding[] = []
  return {
    addAsset(asset: FilmAsset) {
      assets.push(asset)
      return this
    },
    addObject(object: FilmObject) {
      objects.push(object)
      return this
    },
    bind(binding: ParamBinding) {
      bindings.push(binding)
      return this
    },
    addShot(id: string, span: Span & Pick<Shot, "transition">) {
      const nodes: FilmNode[] = [],
        tracks: FilmTrack[] = []
      shots.push({ id, ...span, nodes, tracks })
      return new ShotBuilder(nodes, tracks)
    },
    build(limits: FilmLimits) {
      const { durationTicks, ticksPerSecond, viewport, paramTypes } = limits
      return compileFilm(
        { schemaVersion: 1, seed, shots, objects, assets, bindings },
        { durationTicks, ticksPerSecond, viewport, paramTypes },
      ).definition
    },
  }
}
