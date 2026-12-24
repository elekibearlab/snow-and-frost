const iceStops = [
  [0.0, 0.007, 0.023, 0.08],
  [0.35, 0.035, 0.2, 0.49],
  [0.72, 0.32, 0.7, 0.93],
  [1.0, 0.96, 0.99, 1.0],
] as const;

export const paletteShader = `
fn palette(value: f32) -> vec3f {
  let amount = clamp(value, 0.0, 1.0);
  ${iceStops
    .slice(1)
    .map(([end, r, g, b], index) => {
      const [start, sr, sg, sb] = iceStops[index];
      return `if (amount <= ${end}) {
      return mix(vec3f(${sr}, ${sg}, ${sb}), vec3f(${r}, ${g}, ${b}), (amount - ${start}) / (${end} - ${start}));
    }`;
    })
    .join('\n')}
  return vec3f(${iceStops.at(-1)!.slice(1).join(', ')});
}
`;

export const crystalPalettes = [
  {
    id: 'glacier',
    name: { ja: '氷河', en: 'Glacier' },
    stops: [
      [0.42, 0.81, 0.97],
      [0.16, 0.43, 0.88],
      [0.4, 0.72, 1.0],
      [0.96, 0.99, 1.0],
    ],
    glow: [0.06, 0.43, 0.92],
  },
  {
    id: 'aurora',
    name: { ja: 'オーロラ', en: 'Aurora' },
    stops: [
      [0.42, 0.97, 0.85],
      [0.13, 0.58, 0.67],
      [0.44, 0.79, 0.99],
      [0.92, 1.0, 0.98],
    ],
    glow: [0.03, 0.62, 0.55],
  },
  {
    id: 'violet',
    name: { ja: 'すみれ', en: 'Violet' },
    stops: [
      [0.59, 0.81, 1.0],
      [0.41, 0.3, 0.8],
      [0.77, 0.57, 0.98],
      [1.0, 0.96, 1.0],
    ],
    glow: [0.42, 0.16, 0.94],
  },
] as const;

const crystalPaletteShader = `
struct CrystalColors { tip: vec3f, young: vec3f, mature: vec3f, core: vec3f, glow: vec3f }
fn crystalColors(index: u32) -> CrystalColors {
  switch index {
    ${crystalPalettes
      .map(
        ({ stops, glow }, index) =>
          `${index === 0 ? 'default' : `case ${index}u`}: { return CrystalColors(${[...stops, glow]
            .map((rgb) => `vec3f(${rgb.join(', ')})`)
            .join(', ')}); }`,
      )
      .join('\n')}
  }
}
`;

export { crystalPaletteShader };
