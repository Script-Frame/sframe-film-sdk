import type { CharacterPose } from "../character/behavior/animation/character-pose"

// Draw in scene coordinates. The caller owns the viewport and camera transform.
export function drawSkeleton(ctx: CanvasRenderingContext2D, pose: CharacterPose) {
  pose.actor.check()
  ctx.save()
  try {
    ctx.lineWidth = 1.5
    ctx.strokeStyle = "#27c7c0"
    ctx.fillStyle = "#ffbf53"
    ctx.beginPath()
    for (const { id, parentId } of pose.actor.definition.bones) {
      if (!parentId || parentId === pose.actor.definition.rootId) continue
      const parent = pose.matrices.get(parentId)!
      const child = pose.matrices.get(id)!
      ctx.moveTo(parent[4], parent[5])
      ctx.lineTo(child[4], child[5])
    }
    for (const anchor of pose.actor.definition.anchors) {
      const joint = pose.matrices.get(anchor.boneId)!
      const [x, y] = pose.anchors.get(anchor.id)!
      ctx.moveTo(joint[4], joint[5])
      ctx.lineTo(x, y)
    }
    ctx.stroke()
    for (const [id, matrix] of pose.matrices) {
      if (id === pose.actor.definition.rootId) continue
      ctx.beginPath()
      ctx.arc(matrix[4], matrix[5], 2.5, 0, Math.PI * 2)
      ctx.fill()
    }
  } finally {
    ctx.restore()
  }
}
