import { registerStage } from "./stage"
import { registerArtwork } from "sframe-character-sdk/artwork"
import { createCharacterCore } from "sframe-character-sdk/character-graph"
import { registerMotion } from "sframe-character-sdk/motion"
import { registerMesh } from "sframe-character-sdk/mesh"
import { registerFabric } from "../../physics/blocks/fabric-blocks"

export function createFilmCore() {
  const core = createCharacterCore()
  registerMotion(core)
  registerArtwork(core)
  registerStage(core)
  registerMesh(core)
  registerFabric(core)
  return core
}
