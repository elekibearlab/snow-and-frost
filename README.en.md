English | [日本語](README.md)

# Snow & Frost

Watch snow crystals grow from water vapor and frost spread across a cold window. \
The demo uses the Gravner–Griffeath lattice models for snow and the Kobayashi phase-field model for frost. \
Four views show the shapes of the ice and the vapor and temperature fields that drive their growth.

**Try it in your browser**

[lab.elekibear.com/demos/snow-and-frost/](https://lab.elekibear.com/demos/snow-and-frost/)

|                                                              |                                                                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------- |
| ![2D snow crystal](docs/images/ui-ja.png)                    | ![3D snow crystal](docs/images/crystal3d-dendrite-oblique.png)      |
| **2D** · Six branches growing from water vapor               | **3D** · A dendrite growing on stacked hexagonal lattices           |
| ![Window frost](docs/images/frost-window.png)                | ![Winter night](docs/images/winter.png)                             |
| **Window frost** · Fine branches growing from the cold edges | **Winter night** · Crystals falling in front of a moonlit landscape |

## What you can do

- **Snow crystal 2D**. Grow five shapes including dendrites, stars, and plates. Inspect ice thickness, vapor density, and the individual hexagonal cells.
- **Snow crystal 3D**. Grow plates, dendrites, columns, and capped prisms. Drag to orbit and scroll to zoom.
- **Frost**. Switch between a single seed and a window where frost starts at the edges and scratches. Inspect ice fraction and temperature.
- **Winter night**. Toggle the landscape, the falling crystals grown by the model, and the frost.
- Use Space to play or pause, → to step, R to reset, and M to switch views.

## Tech stack

- React 19, TypeScript, and Vite
- WebGPU / WGSL for simulation and Three.js for rendering the 3D ice
- Vitest and Prettier

## Run locally

You need Node.js 24 or newer and a browser with WebGPU support.

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5199/`. Use JA / EN in the header or add `?lang=en` to switch languages. \
The hashes `#crystal`, `#crystal3`, `#frost`, and `#winter` open the corresponding views.

## Folder structure

```text
src/
  core/        CPU equations and corresponding WGSL
  data/        Crystal presets and sources
  view2d/      Snow crystal 2D
  view3d/      Snow crystal 3D
  viewFrost/   Window frost
  viewWinter/  Winter night
  ui/          Shared controls
  shared/      WebGPU, language, palette, and keyboard shortcuts
tests/         Simulation model tests
scripts/       CPU/GPU comparisons and screen capture
```

## Where to start reading

1. [core/crystal.ts](src/core/crystal.ts) follows diffusion → freezing → attachment → melting. [core/crystal.wgsl](src/core/crystal.wgsl) follows the same steps on the GPU.
2. [core/crystal3.ts](src/core/crystal3.ts) adds vertical diffusion and attachment rules based on the number of neighbors in and out of the plane.
3. [core/frost.ts](src/core/frost.ts) updates the ice fraction and temperature together. Crystal orientation affects the rate of growth in each direction.
4. [data/presets.ts](src/data/presets.ts) and [data/presets3d.ts](src/data/presets3d.ts) list the parameters and sources for each shape.

During freezing in 2D, cells next to ice split their water vapor `d` between the boundary layer `b` and ice `c`. The fraction that becomes ice is `κ`.

```text
b ← b + (1 − κ)d
c ← c + κd
d ← 0
```

During attachment, a cell with one or two ice neighbors joins the crystal once `b ≥ β`. Vapor then diffuses around the attached cells, so the tips and recesses receive different supplies.

## References

- Gravner & Griffeath, _Modeling snow crystal growth II_, Physica D 237 (2008). [Author manuscript](https://www.math.ucdavis.edu/~gravner/papers/h2l.pdf)
- Gravner & Griffeath, _Modeling snow-crystal growth: A three-dimensional mesoscopic approach_, Physical Review E 79 (2009). [Author manuscript](https://www.math.ucdavis.edu/static/research/infovault/gravner/Phy_Rev_E-79-2009.pdf)
- Kobayashi, _Modeling and numerical simulations of dendritic crystal growth_, Physica D 63 (1993). [DOI](<https://doi.org/10.1016/0167-2789(93)90120-P>)

## Documentation

- [Code guide](docs/code_guide.md)
- [Equations and preset values](docs/spec.md)
- [Validation and capture](docs/validation.md)

## License

[MIT License](LICENSE)
