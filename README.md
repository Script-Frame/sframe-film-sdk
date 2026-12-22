# SFrame Film SDK 0.2.0-dev.0

Browser ESM for editable 2D films. Keep the SFrame Clip API 1 host script in the document head.
Place the following import map before the animation module.

```html
<script type="importmap">
{
  "imports": {
    "sframe-film": "https://cdn.jsdelivr.net/gh/2noScript/sframe-film@v0.2.0-dev.0/dist/sframe-film.min.js"
  },
  "integrity": {
    "https://cdn.jsdelivr.net/gh/2noScript/sframe-film@v0.2.0-dev.0/dist/sframe-film.min.js": "sha256-roHnAvo4ydZDJ0e5Nnx1RBQdS0hShCHfyEX76eHQKxE="
  }
}
</script>
```

In animation.js import the functions used by your Comp.

```js
import { mountFilm, createCanvasRenderer, createCharacter, sampleCharacter } from "sframe-film"
```

Serve the Comp directory over HTTP or HTTPS with media byte ranges enabled. Keep artwork, audio
and shot code with the Comp. First load needs CDN access. Pin the version and integrity together.

Use compileFabric(clock, fabric) for particle simulations sampled by tick.
Use compileRigFabric(config, boundary) for rig cloth with timed pins and colliders.

## Development

Run `bun install`, `bun run typecheck` and `bun run build` with Bun 1.2.18.
The browser build rejects duplicate export names. Publish a new version for any changed artifact.
The bundle includes Zod. See [Zod license](ZOD-LICENSE.txt).
