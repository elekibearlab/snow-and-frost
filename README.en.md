English | [日本語](README.md)

# Snow & Frost

A simulation of snow crystals growing from water vapor, and of frost spreading over a cold window.\
Snow crystals use the Gravner–Griffeath lattice model; window frost uses Kobayashi's phase-field method.\
No shape is drawn: six-fold branches appear from a few values in each cell and one step's rules, repeated.\
Switch between Snow Crystal 2D, 3D, Window Frost and Winter Scene from the menu at the top.

- **Try it in your browser**
  - [lab.elekibear.com/en/demos/snow-and-frost/](https://lab.elekibear.com/en/demos/snow-and-frost/)

|                                                             |                                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Snow crystal 2D](docs/images/ui-ja.png)                   | ![Snow crystal 3D](docs/images/crystal3d-dendrite-oblique.png)      |
| **Snow crystal 2D** — six branches growing from vapor       | **Snow crystal 3D** — branches on stacked hexagonal cells           |
| ![Window frost](docs/images/frost-window.png)               | ![Winter scene](docs/images/winter.png)                             |
| **Window frost** — thin branches from the cold window frame | **Winter scene** — snowy view, falling crystals and frost in layers |

## Features

- **Snow crystal 2D**
  - Presets: fern dendrite, stellar dendrite, hexagonal plate, sectored plate, slender star
  - Views: vapor density, enlarged cells
  - Colors: glacier, aurora, violet
- **Snow crystal 3D**
  - Presets: hexagonal plate, dendrite, hollow column, hollow prism facets
  - Drag to rotate, scroll to zoom
- **Window frost**
  - One crystal in the middle, or frost growing from the frame and scratches
  - Views: ice, temperature
- **Winter scene**
  - Show or hide each of the three layers: landscape, falling crystals, window frost
- **Controls**
  - Play, pause, step one frame, reset (Space / → / R)
  - Switch screens (M)

## Tech stack

- React 19
- TypeScript
- Vite
- WebGPU (WGSL)
- Three.js
- Vitest
- Prettier

## Getting started

**Requirements**

- [Node.js](https://nodejs.org/) 24 or later
- A browser with WebGPU (Chrome, Edge and others)

Run these commands in the repository folder.

```bash
npm install
npm run dev
```

Open the URL shown (`http://127.0.0.1:5199/`) in your browser.

Press "JA | EN" at the top right, or add `?lang=en` to the URL, to switch to English.\
Add `#crystal`, `#crystal3`, `#frost` or `#winter` to the end of the URL to open that screen directly.

## Folders

```
src/
  core/        Snow crystal and frost logic (CPU versions and the same math in WGSL). Start reading here
  data/        Crystal presets and their sources
  view2d/      The snow crystal 2D screen
  view3d/      The snow crystal 3D screen
  viewFrost/   The window frost screen
  viewWinter/  The winter scene screen
  ui/          Shared screen parts
  shared/      Shared WebGPU code, frost display, language, colors and keyboard
tests/         Tests
scripts/       CPU/GPU comparison and capture
```

## Where to read

The math is in `src/core/`. Each model has a TypeScript CPU version and a WGSL (GPU) version with the same formulas in the same order.\
Neither depends on the screens, so reading the CPU version first shows how it all works.

### Snow crystal (Gravner–Griffeath)

1. **[`src/core/crystal.ts`](src/core/crystal.ts)** — diffuse → freeze → attach → melt. `step` calls these four in order
2. **[`src/core/crystal.wgsl`](src/core/crystal.wgsl)** — the same four stages as four GPU passes
3. **[`src/core/crystal3.ts`](src/core/crystal3.ts)** — the 3D version: stacked hexagonal layers, with diffusion between them
4. **[`src/data/presets.ts`](src/data/presets.ts)** — the coefficients for each shape (from the papers) and their sources

The cells are hexagons, and each holds four values:
whether it is attached to the crystal, vapor `d`, a thin water layer `b` and ice `c`.\
In cells next to the crystal, arriving vapor splits into the water layer and ice (freezing), and once the layer is thick enough the cell joins the crystal (attachment).

```ts
// 3. Attachment: join the crystal with 4+ attached neighbors, with 1–2 and a layer of β,
//    or with 3 and a layer of 1, or of α while the vapor around is below θ
const attaches =
  attachedNeighbors >= 4 ||
  (attachedNeighbors <= 2 && layer >= beta) ||
  (attachedNeighbors === 3 && (layer >= 1 || (layer >= alpha && nearbyVapor < theta)));
```

A corner, with only 1–2 attached neighbors, sticks out, so more vapor reaches it and it gets to β sooner.\
The further a corner grows, the more it sticks out, and branches grow from the corners of the hexagon.\
Changing the coefficients gives dendrites, stars, plates and other shapes.

### Window frost (phase field)

1. **[`src/core/frost.ts`](src/core/frost.ts)** — `createFrost` places the ice seeds and the starting temperature; `stepFrost` advances one step
2. **[`src/core/frost.wgsl`](src/core/frost.wgsl)** — the same formulas as two GPU passes (`flux` → `evolve`)
3. **[`src/shared/frost/frostDisplay.wgsl`](src/shared/frost/frostDisplay.wgsl)** — turns the ice fraction and temperature into color

The cells are squares holding the ice fraction `p` (0 water, 1 ice) and the temperature `T`.\
In one step, water freezes → the freezing releases heat → the heat spreads.

```ts
// Colder cells freeze more easily (larger driving). p(1 − p) is nonzero only at the interface
const reaction = value * (1 - value) * (value - 0.5 + driving) + /* noise */;
nextPhase[index] = Math.min(1, Math.max(0, value + change));
// Heat spreads, and the newly frozen ice releases latent heat
nextTemperature[index] =
  temperature[index] + timestep * laplacian + parameters.latentHeat * (nextPhase[index] - value);
```

Freezing releases heat, and warmer surroundings freeze less easily.\
A tip that sticks out loses its heat to the surroundings more easily, so it advances faster and the front branches.\
`frostFlux` is the term that makes growth easier along the six crystal directions.\
For the window, the starting temperature is colder towards the frame, and ice seeds are placed on the frame and on scratches.

## References

- Janko Gravner, David Griffeath, "Modeling snow crystal growth II: A mesoscopic lattice map with plausible dynamics", _Physica D_ 237 (2008) ([author's manuscript](https://www.math.ucdavis.edu/~gravner/papers/h2l.pdf))
- Janko Gravner, David Griffeath, "Modeling snow-crystal growth: A three-dimensional mesoscopic approach", _Physical Review E_ 79 (2009) ([author's manuscript](https://www.math.ucdavis.edu/static/research/infovault/gravner/Phy_Rev_E-79-2009.pdf))
- Ryo Kobayashi, "Modeling and numerical simulations of dendritic crystal growth", _Physica D_ 63 (1993) ([DOI](<https://doi.org/10.1016/0167-2789(93)90120-P>))

## Documents

- [Code guide](docs/code_guide.md) (Japanese) — rules for changing the code
- [Specification](docs/spec.md) (Japanese) — formulas and preset values
- [Validation and capture](docs/validation.md) (Japanese) — CPU/GPU comparison and capture steps

## License

See [LICENSE](LICENSE).
