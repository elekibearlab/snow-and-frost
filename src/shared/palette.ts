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
