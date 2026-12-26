import { createCanvasRenderer } from "sframe-film-sdk/canvas"
import { mountFilm } from "sframe-film-sdk/clip"
import { createTemplateLoader } from "sframe-film-sdk/template-loader"
import { skinFromTemplate, skinSources } from "sframe-film-sdk/skin-template"
import { bindCharacterPose, sampleCharacter } from "sframe-character-sdk/character-pose"
import { createCharacter } from "sframe-character-sdk/character"
import { drawSkeleton } from "sframe-film-sdk/draw-skeleton"

// Both halves use one pose. Only the illustrated actor registers selectable geometry.
export function rigStudy({ createLayers, skin, patches = [], placement, behavior, palette, habitat }) {
  return {
    type: "comp",
    async mount(root, context) {
      const load = createTemplateLoader(root, context)
      const [template, ...variants] = await Promise.all([skin, ...patches].map(path => load(path)))
      const base = skinFromTemplate(template)
      const wardrobe = variants.map(item => skinFromTemplate(item))
      const character = createCharacter(createLayers({ base, patches: wardrobe }, behavior))
      const { model } = character
      const { x, y, scale } = placement
      const { durationTicks, ticksPerSecond } = context
      const performance = character.perform(
        { id: model.definition.id, x, y, scaleX: scale, scaleY: scale },
        { durationTicks, ticksPerSecond },
      )
      const { actor } = performance
      try {
        const controls = model.createSkinControls(actor.instance.id)
        root.dataset.filmSources = JSON.stringify(skinSources(actor, template, variants))
        root.dataset.filmSkins = JSON.stringify(controls.catalog)
        const first = sampleCharacter(performance, 0)
        const film = {
          schemaVersion: 1, seed: 1, assets: model.assets, objects: actor.objects,
          shots: [{ id: "study", startTicks: 0, durationTicks, tracks: [], nodes: [...scenery(palette, habitat), ...first.nodes] }],
        }
        const state = { actor, pose: first }
        state.instance = await mountFilm({
          root, context, film, renderer: createCanvasRenderer(),
          samplePose(tick, shot, nodes, params) {
            state.pose = sampleCharacter(performance, tick, controls.resolve(params.filmSkins))
            bindCharacterPose(state.pose, nodes)
          },
        })
        state.ctx = root.querySelector("canvas[data-film-surface]").getContext("2d")
        return state
      } catch (error) {
        actor.dispose()
        throw error
      }
    },
    async renderFrame({ state, timeTicks, params, signal }) {
      await state.instance.renderAt(timeTicks, params, signal)
      const { pose, ctx } = state
      ctx.save()
      try {
        ctx.translate(-320, 0)
        drawSkeleton(ctx, pose)
      } finally {
        ctx.restore()
      }
    },
    inspectRegion({ state, ...query }) {
      return state.instance.inspectRegion(query)
    },
    async dispose({ state }) {
      try { await state.instance.dispose() } finally { state.actor.dispose() }
    },
  }
}

function scenery([sky, light, ridge, ground, leaf], habitat) {
  const nodes = []
  function shape(kind, x, y, fill, props) {
    nodes.push({ id: "set" + nodes.length, kind, sortingOrder: -100, x, y, fill, ...props })
  }
  const bar = (x, y, width, height, color) => shape("rect", x, y, color, { width, height })
  const oval = (x, y, radius, height, color, rotation = 0) =>
    shape("circle", x, y, color, { radius, scaleY: height / radius, rotation })
  bar(0, 0, 640, 360, sky)
  oval(558, 84, 74, 74, light + "40")
  oval(558, 84, 55, 55, light)
  for (let i = 0; i < 4; ++i) {
    const x = 345 + i * 88, y = 50 + (i % 3) * 30
    if (habitat === "sea") {
      for (let j = 0; j < 3; j++) {
        oval(x + j * 9, y + j * 18, j + 4, j + 4, "#ffffff70")
        oval(x + j * 9, y + j * 18, j + 3, j + 3, sky)
      }
    } else {
      oval(x, y, 34, 5, "#ffffff88")
      oval(x - 7, y - 4, 14, 9, "#ffffff88")
    }
  }
  oval(360, 298, 201, 91, ridge)
  oval(635, 300, 174, 104, ridge)
  oval(495, 354, 260, 101, ground)
  for (const edge of [324, 636]) {
    const sign = edge < 480 ? 1 : -1
    for (let i = 0; i < 7; i++) {
      const x = edge + sign * i * 10, y = 295 + i * 9
      oval(x, y, 11, 57 - i * 3, i % 2 ? leaf : ridge, sign * (0.24 + i * 0.16))
      oval(x, y, 1, 45 - i * 3, "#ffffff50", sign * (0.24 + i * 0.16))
      oval(x + sign * 9, y - 14, 4, 4, light)
    }
  }
  oval(480, 293, 94, 9, "#12233d38")
  bar(0, 0, 320, 360, "#102338")
  for (let x = 0; x < 320; x += 20) bar(x, 0, 0.7, 360, "#244058")
  for (let y = 0; y < 360; y += 20) bar(0, y, 320, 0.7, "#244058")
  for (const x of [14, 306]) for (const y of [14, 346]) {
    bar(x === 14 ? x : x - 13, y, 14, 1, "#7aafbc")
    bar(x, y === 14 ? y : y - 13, 1, 14, "#7aafbc")
  }
  return nodes
}
