import { registerStage } from "./stage"
import { registerArtwork } from "../../appearance/blocks/artwork"
import { createCharacterCore } from "../../character/character-graph"
import { registerMotion } from "../../behavior/blocks/motion"
import { registerMesh } from "../../rig/blocks/mesh"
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
