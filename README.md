# SFrame Film SDK 0.2.0-dev.1

Browser ESM for editable 2D films. Keep the SFrame Clip API 1 host script in the document head.
Place the following import map before the animation module.

```html
<script type="importmap">
{
  "imports": {
    "sframe-film-sdk": "https://cdn.jsdelivr.net/gh/2noScript/sframe-film-sdk@v0.2.0-dev.1/dist/sframe-film-sdk.min.js"
  },
  "integrity": {
    "https://cdn.jsdelivr.net/gh/2noScript/sframe-film-sdk@v0.2.0-dev.1/dist/sframe-film-sdk.min.js": "sha256-roHnAvo4ydZDJ0e5Nnx1RBQdS0hShCHfyEX76eHQKxE="
  }
}
</script>
```

In animation.js import the functions used by your Comp.

```js
import { mountFilm, createCanvasRenderer, createCharacter, sampleCharacter } from "sframe-film-sdk"
```

Serve the Comp directory over HTTP or HTTPS with media byte ranges enabled. Keep artwork, audio
and shot code with the Comp. First load needs CDN access. Pin the version and integrity together.

Use compileFabric(clock, fabric) for particle simulations sampled by tick.
Use compileRigFabric(config, boundary) for rig cloth with timed pins and colliders.

## Development

Run `bun install`, `bun run typecheck` and `bun run build` with Bun 1.2.18.
The browser build rejects duplicate export names. Publish a new version for any changed artifact.

## Copyright

[SFrame Film SDK](LICENSE) © 2026 2noScript.

<details>
<summary>Third-party dependency notice · Zod only</summary>

MIT License

Copyright (c) 2025 Colin McDonnell

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

</details>
