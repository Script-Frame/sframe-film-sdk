import type { CharacterPose } from "../character/behavior/animation/character-pose"
import { getVariantKey } from "../character/appearance/skin/slot"
import { isActiveAt } from "../core/time-span"

export function inspectCharacter(pose: CharacterPose, objectId: string) {
  const { actor, slots, tick, writers, schedule } = pose
  actor.check()
  const d = actor.definition
  const part = d.parts.find((part) => actor.qualify(part.id) === objectId && part.selectable)
  if (!part && objectId !== actor.instance.id) throw Error("UNKNOWN_PART " + objectId)
  const scope = actor.subtree(objectId)
  const bones = new Set<string>(),
    sources = new Set<string>()
  for (const s of actor.shapes) {
    if (!scope.has(s.node.objectId!) || slots.get(s.variant.slotId) !== s.variant || s.node.visible === false)
      continue
    sources.add(s.variant.slotId)
    let bone: string | undefined = s.boneId
    while (bone && !bones.has(bone)) {
      bones.add(bone)
      bone = d.bones.find((b) => b.id === bone)!.parentId
    }
  }
  for (const v of d.variants)
    if (!part || v.shapes.some((s) => scope.has(actor.qualify(s.partId)))) sources.add(v.slotId)
  const controlIds = d.controls.filter((c) => c.targets.some((t) => bones.has(t.boneId))).map((c) => c.id)
  const actionIds = new Set(controlIds.flatMap((id) => writers.get(id) ?? []))
  for (const c of schedule.contacts)
    if (isActiveAt(c, tick) && bones.has(d.chains.find((k) => k.id === c.chainId)!.upper)) actionIds.add(c.id)
  return {
    characterId: d.id,
    instanceId: actor.instance.id,
    revision: d.revision,
    objectId,
    partId: part?.id,
    sortingOrder: pose.orders.get(objectId),
    localTick: tick,
    ticksPerSecond: schedule.ticksPerSecond,
    controlIds,
    availableActions: actor.object(objectId).actions,
    availableChains: d.chains.filter(chain => !part ||
      (scope.has(actor.qualify(chain.upper)) && (!("lower" in chain) || scope.has(actor.qualify(chain.lower))))).map(chain => chain.id),
    actionIds: [...actionIds],
    slots: [...sources].map((slot) => ({ slot, variant: getVariantKey(slots.get(slot)!) })),
  }
}
