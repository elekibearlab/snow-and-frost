# Snow & Frost

Grow snow crystals and window frost from two local simulation models.
Built with Vite, React and TypeScript. Frost requires WebGL2 and floating-point render targets.

[日本語](README.md)

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5199/?lang=en`. Requires Node.js 24 or later.

- `#crystal`: 2D Gravner–Griffeath hexagonal lattice, five presets, vapor and magnified lattice views.
- `#frost`: Kobayashi phase field, single seed or window grains, temperature view.
- `#winter`: procedural night landscape, pre-grown simulated snowflakes, growing window frost.
- `?lang=ja|en`: interface language (Japanese by default). `?capture=1`: full-screen artwork.

Reset after changing parameters to compare growth from the initial seed. Selecting window mode restores its noise and anisotropy defaults.
Winter layers can be toggled independently. Start over resets the frost and snow animation.

![Crystal comparison](docs/images/crystal-contact-sheet.png)

![Winter night](docs/images/winter.png)

## Validation and capture

```bash
npm run typecheck
npm test
npm run format:check
npm run headless
npm run build
```

The Node-only headless command grows all crystal presets, writes PNGs to `docs/images/`, and regenerates `public/crystals.json` for winter's snowflake textures.

With the development server running:

```bash
npm run verify:gpu
npm run shots
npm run capture -- --screen crystal --seconds 10 --steps 24
npm run capture -- --screen frost --seconds 10 --steps 20
npm run capture -- --screen frost --mode window --seconds 10 --steps 90
npm run capture -- --screen winter --seconds 10 --steps 90
node scripts/review.mjs
```

Capture writes 1920×1080, 30fps MP4 files to `docs/videos/`. Each frame advances a fixed number of steps; wall-clock time does not affect the simulation.
Options: `--out path.mp4`, `--mode single|window`, `--warmup 1000`.
Set `CHROME_PATH` if Chrome/Edge/Chromium is not detected, `FFMPEG_PATH` if ffmpeg is not in PATH, and `ORIGIN` to change the server address. `SOFTWARE_GL=1` selects software rendering.
`?manual=1` disables automatic animation for scripted checks.

See [numerical specification](docs/spec.md), [validation and artifacts](docs/validation.md), and [code guide](docs/code_guide.md).
