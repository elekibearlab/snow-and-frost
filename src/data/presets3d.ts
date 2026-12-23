import type { Crystal3Parameters } from '../core/crystal3';
const repeated = (value: number) => Array<number>(7).fill(value);
export const crystal3Presets: {
  id: string;
  name: { ja: string; en: string };
  description: { ja: string; en: string };
  parameters: Crystal3Parameters;
  steps: number;
  source: string;
}[] = [
  {
    id: 'plate',
    name: { ja: '六角形の板', en: 'Hexagonal plate' },
    description: { ja: '平面に広がる薄い板', en: 'A thin plate spreads in the basal plane' },
    parameters: {
      rho: 0.05,
      drift: 0,
      beta: [2.5, 2, 2, 2, 1, 1, 1],
      kappa: repeated(0.1),
      mu: repeated(0.001),
    },
    steps: 20000,
    source: 'Fig.9 / Sec.VII; rho=.05, other values Fig.4',
  },
  {
    id: 'dendrite',
    name: { ja: '六方向の樹枝', en: 'Dendrite' },
    description: {
      ja: '六方向の枝に、厚みのある筋が育つ',
      en: 'Six branches develop raised ridges',
    },
    parameters: {
      rho: 0.1,
      drift: 0,
      beta: [1.6, 1.5, 1.4, 1.5, 1, 1, 1],
      kappa: repeated(0.1),
      mu: repeated(0.008),
    },
    steps: 20000,
    source: 'Fig.14 / Sec.VIII',
  },
  {
    id: 'column',
    name: { ja: '中空の角柱', en: 'Hollow column' },
    description: { ja: '上下に伸び、端がくぼんだ柱', en: 'Vertical growth hollows out the ends' },
    parameters: {
      rho: 0.1,
      drift: 0,
      beta: [1, 2, 0.5, 2, 0.5, 0.5, 1],
      kappa: repeated(0.1),
      mu: repeated(0.01),
    },
    steps: 20000,
    source: 'Fig.30 / Sec.XI',
  },
  {
    id: 'prism',
    name: { ja: '面がくぼむ角柱', en: 'Hollow prism facets' },
    description: {
      ja: '高さと横幅が近い、くぼんだ角柱',
      en: 'A compact prism with recessed facets',
    },
    parameters: {
      rho: 0.1,
      drift: 0,
      beta: [1.5, 1.6, 1, 1.6, 1, 1, 1],
      kappa: repeated(0.1),
      mu: repeated(0.015),
    },
    steps: 20000,
    source: 'Fig.31 / Sec.XI',
  },
];
