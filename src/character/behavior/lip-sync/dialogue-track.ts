import { isValidTick, isUnitInterval } from "../../../core/validation/value-checks"
export type Dialogue = {
  characterId: string
  cueId: string
  startTicks: number
  durationTicks: number
  visemes: readonly { startTicks: number; endTicks: number; shape: string; weight: number }[]
}

export function createDialogueTrack(lines: readonly Dialogue[]) {
  const cues = new Set<string>()
  const byCharacter = new Map<string, Dialogue[]>()
  for (const line of [...lines].sort((a, b) => a.startTicks - b.startTicks)) {
    const list = byCharacter.get(line.characterId) ?? []
    const prev = list.at(-1)
    if (
      !line.characterId ||
      !line.cueId ||
      cues.has(line.cueId) ||
      !isValidTick(line.startTicks) ||
      !isValidTick(line.durationTicks) ||
      !line.durationTicks ||
      (prev && prev.startTicks + prev.durationTicks > line.startTicks)
    )
      throw Error("Invalid dialogue cue " + line.cueId)
    let end = 0
    for (const v of line.visemes) {
      if (
        !v.shape ||
        !isUnitInterval(v.weight) ||
        !isValidTick(v.startTicks) ||
        !isValidTick(v.endTicks) ||
        v.startTicks < end ||
        v.endTicks <= v.startTicks ||
        v.endTicks > line.durationTicks
      )
        throw Error("Invalid viseme in " + line.cueId)
      end = v.endTicks
    }
    list.push(line)
    byCharacter.set(line.characterId, list)
    cues.add(line.cueId)
  }
  return (characterId: string, timeTicks: number) => {
    if (!isValidTick(timeTicks)) throw Error("Invalid dialogue tick")
    const cue = byCharacter
      .get(characterId)
      ?.find((c) => timeTicks >= c.startTicks && timeTicks < c.startTicks + c.durationTicks)
    if (!cue) return null
    const localTicks = timeTicks - cue.startTicks
    const v = cue.visemes.find((v) => localTicks >= v.startTicks && localTicks < v.endTicks)
    return { cueId: cue.cueId, localTicks, shape: v?.shape ?? "rest", weight: v?.weight ?? 0 }
  }
}
