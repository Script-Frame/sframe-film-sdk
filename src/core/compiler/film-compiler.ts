import type { FilmDefinition, FilmLimits, FilmProgram } from "../../scene/types"
import { freeze } from "sframe-character-sdk/immutable"
import { parseFilm } from "../validation/validation"
export function compileFilm(definition: FilmDefinition, limits: FilmLimits): FilmProgram {
  const { issues, definition: parsed } = parseFilm(definition, limits)
  if (issues.length || !parsed)
    throw Object.assign(Error(issues.map((i) => i.path + ": " + i.message).join("\n")), { issues })
  return freeze({
    definition: parsed,
    limits: { ...limits, viewport: { ...limits.viewport }, paramTypes: { ...limits.paramTypes } },
  })
}
