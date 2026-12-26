import { registerBlock } from "sframe-character-sdk/register-block"
import type { LegoCore, Json } from "sframe-character-sdk/lego-contract"
import { inverse, multiply, transform } from "sframe-character-sdk/math"
import type { Matrix2D } from "sframe-character-sdk/drawing-types"
import { artwork } from "sframe-character-sdk/artwork"
import { fail } from "sframe-character-sdk/result"
const camera = { type: "scene.camera", version: 1 }
const environment = { type: "scene.environment", version: 1 }
const prop = { type: "scene.prop", version: 1 }
const position = { x: { type: "number" }, y: { type: "number" } } as const
export function registerStage(core: LegoCore) {
  registerBlock(
    core,
    {
      typeId: "camera",
      kind: "scene.camera",
      parameters: { ...position, zoom: { type: "number" } },
      provides: { camera },
    },
    (p) => {
      const zoom = Number(p.zoom)
      if (zoom <= 0) return fail("INVALID_ZOOM")
      const view = inverse(transform({ x: Number(p.x), y: Number(p.y), scaleX: 1 / zoom, scaleY: 1 / zoom }))
      return { evaluate: () => ({ camera: view }) }
    },
  )
  registerBlock(
    core,
    {
      typeId: "environment",
      kind: "scene.environment",
      parameters: { background: { type: "string" } },
      provides: { environment },
    },
    (p) => ({ evaluate: () => ({ environment: p.background }) }),
  )
  registerBlock(
    core,
    {
      typeId: "prop",
      kind: "scene.prop",
      parameters: { ...position, asset: { type: "string" } },
      requires: { mount: { type: "rig.matrix", version: 1, min: 0 } },
      provides: { prop },
    },
    (p) => {
      const local = transform({ x: Number(p.x), y: Number(p.y) })
      return {
        evaluate(_, inputs) {
          return {
            prop: { asset: p.asset, world: inputs.mount ? multiply(inputs.mount[0] as Matrix2D, local) : local },
          }
        },
      }
    },
  )
  registerBlock(
    core,
    {
      typeId: "stage",
      kind: "scene.stage",
      requires: {
        camera,
        environment,
        props: { ...prop, min: 0, max: "many" },
        actors: { ...artwork, min: 0, max: "many" },
      },
      provides: { frame: { type: "scene.frame", version: 1 } },
    },
    () => ({
      evaluate(_, inputs) {
        function project(item: Json) {
          if (!item || typeof item !== "object" || !("world" in item)) return fail("INVALID_DRAWABLE")
          return { ...item, screen: multiply(inputs.camera[0] as Matrix2D, item.world as Matrix2D) }
        }
        return {
          frame: {
            background: inputs.environment[0],
            drawables: [...(inputs.props ?? []), ...(inputs.actors ?? [])].map(project),
          },
        }
      },
    }),
  )
}
