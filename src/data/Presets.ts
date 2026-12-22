import type { CrystalParameters } from '../core/Crystal';
export const crystalPresets: {
  id: string;
  name: { ja: string; en: string };
  parameters: CrystalParameters;
  steps: number;
  source: string;
}[] = [
  {
    id: 'fern',
    name: { ja: '羊歯の樹枝', en: 'Fern dendrite' },
    parameters: {
      rho: 0.5,
      beta: 1.4,
      alpha: 0.1,
      theta: 0.005,
      kappa: 0.001,
      mu: 0.04,
      gamma: 0.001,
      sigma: 0,
    },
    steps: 18000,
    source: 'Fig. 12, mu = .04 (parameter sweep)',
  },
  {
    id: 'stellar',
    name: { ja: '広い枝の星', en: 'Stellar dendrite' },
    parameters: {
      rho: 0.64,
      beta: 1.6,
      alpha: 0.21,
      theta: 0.0205,
      kappa: 0.07,
      mu: 0.015,
      gamma: 0.00005,
      sigma: 0,
    },
    steps: 12000,
    source: 'Fig. 2 bottom right',
  },
  {
    id: 'plate',
    name: { ja: '六角形の板', en: 'Hexagonal plate' },
    parameters: {
      rho: 0.8,
      beta: 2.9,
      alpha: 0.006,
      theta: 0.004,
      kappa: 0.05,
      mu: 0.015,
      gamma: 0.0001,
      sigma: 0,
    },
    steps: 12000,
    source: 'Fig. 2 top right, without vapor drift',
  },
  {
    id: 'sectored',
    name: { ja: '板の角から枝', en: 'Sectored plate' },
    parameters: {
      rho: 0.4,
      beta: 1.3,
      alpha: 0.08,
      theta: 0.025,
      kappa: 0.003,
      mu: 0.07,
      gamma: 0.00005,
      sigma: 0,
    },
    steps: 30000,
    source: 'Fig. 9, rho = .4 (parameter sweep)',
  },
  {
    id: 'needles',
    name: { ja: '細い六本の枝', en: 'Slender star' },
    parameters: {
      rho: 0.65,
      beta: 1.75,
      alpha: 0.2,
      theta: 0.026,
      kappa: 0.15,
      mu: 0.015,
      gamma: 0.00001,
      sigma: 0,
    },
    steps: 12000,
    source: 'Fig. 13 left: appendix alpha/theta used; gamma from body text',
  },
];
