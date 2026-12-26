import type { CharacterDefinition, PartMotion } from "../../character-schema"

export function channel(id: string, boneId: string, property: "x" | "y" | "rotation" | "scaleY", factor: number): CharacterDefinition["controls"][number] {
  return { id, min: -1, max: 1, defaultValue: 0, targets: [{ boneId, property, factor }] }
}

export function movement(id: string, kind: PartMotion["kind"], channels: Record<string, number[]>): PartMotion {
  const durationTicks = 1000
  return {
    id, kind, durationTicks,
    tracks: Object.entries(channels).map(([controlId, values]) => ({
      controlId,
      keys: values.map((value, i) => ({
        tick: Math.round(durationTicks * i / (values.length - 1)), easing: "easeInOut", value,
      })),
    })),
  }
}

// Periodic tracks are sampled in source time, so a seek needs no simulation history.
export function wave(phase = 0, samples = 16) {
  const cycle = Array.from({ length: samples }, (_, i) => Math.sin(phase + 2 * Math.PI * i / samples))
  return [...cycle, cycle[0]]
}
