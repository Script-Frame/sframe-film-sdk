import { createIndex } from "../inspection/picking"

// A GLB is self-contained. Reject external URI resolution outside the host asset pipeline.
export async function loadModel(THREE, GLTFLoader, context, path) {
  const bytes = await context.assets.bytes(path, context.signal)
  context.signal.throwIfAborted()
  const manager = new THREE.LoadingManager()
  manager.setURLModifier((uri) => {
    if (!/^(blob:|data:)/.test(uri)) throw Error("Expected embedded glTF resources")
    return uri
  })
  const result = await new GLTFLoader(manager).parseAsync(new Uint8Array(bytes).buffer, "")
  if (context.signal.aborted) {
    releaseScene(result.scene)
    context.signal.throwIfAborted()
  }
  return result
}

function releaseScene(scene) {
  const resources = new Set()
  scene.traverse((node) => {
    if (node.geometry) resources.add(node.geometry)
    if (node.skeleton) resources.add(node.skeleton)
    for (const material of [node.material].flat().filter(Boolean)) {
      resources.add(material)
      for (const v of Object.values(material)) if (v?.isTexture) resources.add(v)
    }
  })
  for (const r of resources) r.dispose()
  scene.clear()
}

function projectedBounds(THREE, root, camera, size) {
  const box = new THREE.Box3().setFromObject(root, true)
  if (box.isEmpty()) return
  const points = []
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).project(camera)
        points.push([((p.x + 1) * size.width) / 2, ((1 - p.y) * size.height) / 2])
      }
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  const l = Math.max(0, Math.min(...xs)),
    t = Math.max(0, Math.min(...ys))
  const r = Math.min(size.width, Math.max(...xs)),
    b = Math.min(size.height, Math.max(...ys))
  if (l < r && t < b)
    return [
      [l, t],
      [r, t],
      [r, b],
      [l, b],
    ]
}

/** @returns {import('./types').FilmRenderer} */
export function createThreeRenderer(THREE, { setup, ticksPerSecond }) {
  if (!Number.isSafeInteger(ticksPerSecond) || ticksPerSecond <= 0) throw Error("Invalid 3D clock")
  let renderer, scene, camera, models, viewport, surface, drawn, onFrame
  let lost = false
  const mixers = [],
    groups = new Map()
  function lose() {
    lost = true
  }
  return {
    rendererId: "three",
    async init(canvas, size, signal) {
      signal.throwIfAborted()
      surface = canvas
      viewport = size
      surface.addEventListener("webglcontextlost", lose)
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      })
      renderer.setSize(size.width, size.height, false)
      scene = new THREE.Scene()
      const config = await setup({ scene, viewport, signal })
      camera = config.camera
      models = config.models
      onFrame = config.onFrame
      if (!camera?.isCamera || !(models instanceof Map)) throw Error("Expected a camera and model map")
      const roots = new Set()
      for (const [id, { root, animations = [] }] of models) {
        if (!root?.isObject3D || roots.has(root)) throw Error("Expected unique 3D model roots")
        roots.add(root)
        const group = new THREE.Group()
        group.add(root)
        scene.add(group)
        groups.set(id, group)
        if (animations.length) {
          const mixer = new THREE.AnimationMixer(root)
          for (const clip of animations) mixer.clipAction(clip).play()
          mixers.push(mixer)
        }
      }
    },
    async render(frame, signal) {
      signal.throwIfAborted()
      if (lost || renderer.getContext().isContextLost()) throw Error("WebGL context lost")
      for (const group of groups.values()) group.visible = false
      for (const { node, world, alpha, mask, clips } of frame.items) {
        if (
          node.kind !== "model" ||
          clips ||
          mask ||
          node.blend ||
          node.parallax !== undefined ||
          alpha !== 1
        )
          throw Error("Expected opaque model nodes without 2D compositing")
        const group = groups.get(node.modelId)
        if (!group || group.visible) throw Error("Missing or duplicate 3D model " + node.modelId)
        group.visible = true
        const [a, b, c, d, x, y] = world
        group.matrixAutoUpdate = false
        group.matrix.set(a, c, 0, x, b, d, 0, y, 0, 0, 1, 0, 0, 0, 0, 1)
        group.matrixWorldNeedsUpdate = true
      }
      const seconds = frame.timeTicks / ticksPerSecond
      for (const mixer of mixers) mixer.setTime(seconds)
      onFrame?.({ frame, seconds, scene, camera, models })
      camera.updateProjectionMatrix()
      renderer.render(scene, camera)
      drawn = frame
    },
    createObjectIndex(frame) {
      if (frame !== drawn || lost) throw Error("3D frame unavailable")
      const hits = [],
        owners = new Map()
      for (const { node } of frame.items) {
        const root = groups.get(node.modelId)
        const outline = projectedBounds(THREE, root, camera, viewport)
        if (!node.objectId || !outline) continue
        const hit = {
          objectId: node.objectId,
          nodeId: node.id,
          shotId: frame.shotId,
          outline,
          evidence: "bounds",
        }
        hits.push(hit)
        root.traverseVisible((child) => owners.set(child, hit))
      }
      const bounds = createIndex(hits)
      const ray = new THREE.Raycaster()
      return {
        listGeometry() {
          if (lost || drawn !== frame) throw Error("3D frame unavailable")
          return bounds.listGeometry()
        },
        query(shape) {
          if (lost || drawn !== frame) throw Error("3D frame unavailable")
          if (shape.type === "polygon") return bounds.query(shape)
          const [x, y] = shape.point
          ray.setFromCamera({ x: (2 * x) / viewport.width - 1, y: 1 - (2 * y) / viewport.height }, camera)
          const first = ray.intersectObjects(scene.children, true).find(({ object, point }) => {
            for (let n = object; n; n = n.parent) if (!n.visible) return false
            const z = point.clone().project(camera).z
            return z >= -1 && z <= 1
          })
          const hit = first && owners.get(first.object)
          return hit ? [hit] : []
        },
        dispose() {
          owners.clear()
          bounds.dispose()
        },
      }
    },
    async dispose() {
      surface?.removeEventListener("webglcontextlost", lose)
      for (const mixer of mixers) {
        mixer.stopAllAction()
        mixer.uncacheRoot(mixer.getRoot())
      }
      mixers.length = 0
      groups.clear()
      if (scene) releaseScene(scene)
      renderer?.dispose()
      drawn = scene = renderer = surface = models = camera = onFrame = undefined
    },
  }
}
