import type { createPackActor } from "../../library/pack-actor"

type PreparedCue = ReturnType<ReturnType<typeof createPackActor>["prepare"]>
export type SpeechLevels = { start: number; hz: number; levels: string }
export type BlinkRhythm = { times: readonly number[]; period: number }

// Frontal presenter controls. The actor supplies its blink rhythm and artwork measurements.
export const presenterChannels = [
  "move_x", "move_y", "step_lift", "brow_lift", "mouth_round", "blink", "wink", "look", "tilt", "head_y", "nod",
  "speech", "arm", "shoulder", "bend", "wrist", "wave", "wave_hz", "spread", "fan", "point", "lens",
] as const

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))
function speech(t: number, sound?: SpeechLevels) {
  if (!sound) return 0
  const sample = (t - sound.start) * sound.hz
  const i = Math.floor(sample)
  const value = (k: number) => k >= 0 && k < sound.levels.length ? parseInt(sound.levels[k], 16) / 15 : 0
  return value(i) + (value(i + 1) - value(i)) * ease(sample - i)
}

// All channels are sampled from local seconds, including follow-through.
export function samplePresenter(t: number, cue: PreparedCue, rhythm: BlinkRhythm, sound?: SpeechLevels) {
  if (!(rhythm.period > 0) || !Number.isFinite(rhythm.period) ||
      !rhythm.times.every(at => at >= 0 && at < rhythm.period)) throw Error("Invalid blink rhythm")
  if (sound && (!Number.isFinite(sound.start) || !Number.isFinite(sound.hz) || sound.hz <= 0))
    throw Error("Invalid speech clock")
  const u = t - cue.start
  const duration = cue.end - cue.start
  const clock = t - (cue.performanceStart ?? cue.start)
  const phase = u / duration
  const present = ease(u / .45) * ease((duration - u) / .46)
  const beat = Math.sin(2 * Math.PI * phase)
  const intensity = Math.max(0, Math.min(1.25, cue.intensity ?? 1))
  const settle = ease((duration - u) / .61)
  const reach = (delay: number) => {
    const x = u - delay
    const anticipate = ease(x / .18) - ease((x - .18) / .23)
    const extend = ease((x - .16) / .51) + .065 * (ease((x - .44) / .25) - ease((x - .69) / .24))
    return intensity * (extend - .12 * anticipate) * settle
  }
  const focus = (delay: number) => ease((u - delay) / .28) * ease((duration - u - .23) / .52)
  const controls = cue.gestures
  // Keep a relaxed arm for quiet reactions. Let the wrist follow the forearm
  // through the whole arc, including the resting pose between cues.
  const envelope = ease((u - .06) / .78) * ease((duration - u) / .67)
  const arm = (cue.continuous ? envelope : 1) * controls.arm
  const look = controls.look * focus(.14)
  const head = controls.look * focus(.32)
  const lift = reach(.18)
  const gesture = reach(.06)
  const accent = Math.sin(u * 7.1) * Math.exp(-((u - 1.35) ** 2)) * focus(.12)
  const elbow = -2.98 + arm * (2.5 + controls.bend * lift + .045 * beat)
  const sway = Math.sin(clock * 2.4)
  const wristAccent = controls.wave * Math.sin(u * 2*Math.PI*controls.wave_hz) * lift + .035 * sway
  const pulse = 1 - ease(Math.abs(u - duration*.45) / Math.min(.16,duration*.2))
  const natural = Math.min(...rhythm.times.map(at => Math.abs(clock % rhythm.period - at)))
  const open = controls.blink || controls.wink ? 1-controls.blink*pulse : ease(natural / .105)
  const jaw = controls.speech * speech(t, sound) * present
  return {
    entry: cue.continuous ? 1 : ease(u / .36) * ease((duration - u) / .42),
    jaw, beat,
    mouthRound: controls.mouth_round * jaw,
    browLift: controls.brow_lift * present,
    grip: cue.continuous ? envelope : 1,
    gaze: -.06 - .82 * look,
    headX: -13 * head + 3 * sway,
    headY: jaw * 3 + (2 + controls.nod*17) * accent + controls.head_y * focus(.32),
    tilt: .034 * sway + controls.tilt * focus(.32) + (.02 + controls.nod*.11) * accent,
    breath: Math.sin(clock * 3.3) * 4,
    brow: look * 10 + 3 * beat + 4 * jaw,
    open, rightOpen: open * (1-controls.wink*pulse),
    shoulder: controls.shoulder * gesture + .032 * sway,
    elbow,
    wrist: elbow + arm * (controls.wrist * reach(.25) + wristAccent),
    hair: .018 * Math.sin((clock - .13) * 3) + .027 * (focus(.32) - focus(.45)),
    scarf: .046 * Math.sin((clock - .22) * 3.3) + .18 * present * (reach(.18) - reach(.37)),
  }
}
