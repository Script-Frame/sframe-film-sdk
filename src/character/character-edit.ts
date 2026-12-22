import { compilePerformance } from "./behavior/animation/performance"
import type { CharacterPerformance } from "./behavior/animation/performance"
import { sampleCharacter } from "./behavior/animation/character-pose"
import { inspectCharacter } from "../inspection/character-inspection"
import { contactSchema, scheduleSchema } from "./behavior/behavior-schema"
import type { ContactInput, Schedule } from "./behavior/behavior-schema"
import { isActiveAt } from "../core/time-span"

export function planCharacterEdit(
  p: CharacterPerformance,
  selection: ReturnType<typeof inspectCharacter>,
  changes: readonly (
    Schedule["actions"][number] | Schedule["changes"][number] | Schedule["layers"][number] | ContactInput
  )[],
) {
  const current = inspectCharacter(sampleCharacter(p, selection.localTick), selection.objectId)
  if (
    selection.revision !== current.revision ||
    selection.characterId !== current.characterId ||
    selection.instanceId !== current.instanceId
  )
    throw Error("STALE_SELECTION")
  if (!changes.length) throw Error("Empty edit")
  const scope = p.actor.subtree(current.objectId)
  const data = scheduleSchema.parse(p.schedule)
  const touched = new Set<string>()
  for (const change of changes) {
    if (touched.has(change.id)) throw Error("DUPLICATE_EDIT " + change.id)
    touched.add(change.id)
    if ("chainId" in change) {
      const contact = contactSchema.parse(change)
      if (!current.availableChains.includes(contact.chainId)) throw Error("UNRELATED_CHAIN")
      const index = data.contacts.findIndex(item => item.id === contact.id)
      if (index < 0) data.contacts.push(contact)
      else {
        const previous = data.contacts[index]
        if (previous.chainId !== contact.chainId || !isActiveAt(previous, selection.localTick))
          throw Error("UNRELATED_CONTACT")
        data.contacts[index] = contact
      }
    } else if ("sortingOrder" in change) {
      if (!scope.has(change.objectId)) throw Error("UNRELATED_LAYER")
      const index = data.layers.findIndex((layer) => layer.id === change.id)
      if (index < 0) data.layers.push(change)
      else {
        const previous = data.layers[index]
        if (previous.objectId !== change.objectId || !isActiveAt(previous, selection.localTick))
          throw Error("UNRELATED_LAYER")
        data.layers[index] = change
      }
    } else if ("slot" in change) {
      if (!current.slots.some((s) => s.slot === change.slot)) throw Error("UNRELATED_SLOT")
      const index = data.changes.findIndex((c) => c.id === change.id)
      if (index < 0) data.changes.push(change)
      else {
        if (data.changes[index].slot !== change.slot || !isActiveAt(data.changes[index], selection.localTick))
          throw Error("UNRELATED_CHANGE")
        data.changes[index] = change
      }
    } else {
      const index = data.actions.findIndex((a) => a.id === change.id)
      if (change.objectId !== undefined && !scope.has(change.objectId)) throw Error("UNRELATED_ACTION")
      if (index < 0) {
        if (!change.objectId) throw Error("UNRELATED_ACTION")
        data.actions.push(change)
      } else {
        const previous = data.actions[index]
        if (
          !current.actionIds.includes(change.id) ||
          previous.objectId !== change.objectId ||
          previous.capabilityId !== change.capabilityId
        )
          throw Error("UNRELATED_ACTION")
        data.actions[index] = change
      }
    }
  }
  const after = compilePerformance(p.actor, data, p.drive)
  return { before: p, after }
}
