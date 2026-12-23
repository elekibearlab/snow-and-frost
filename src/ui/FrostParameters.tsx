import { t } from '../shared/i18n';
import { Slider } from './Slider';
import type { FrostSimulation } from '../shared/frost/frostSimulation';

type FrostParametersProps<T extends FrostSimulation> = {
  instance: T;
  change: (action: (scene: T) => void) => void;
};

export function FrostParameters<T extends FrostSimulation>({
  instance,
  change,
}: FrostParametersProps<T>) {
  return (['delta', 'symmetry', 'latentHeat', 'noise'] as const).map((key, index) => (
    <Slider
      key={key}
      label={t(
        [
          { ja: '向きの伸びやすさ δ', en: 'Growth anisotropy δ' },
          { ja: '対称の数 j', en: 'Symmetry j' },
          { ja: '凍るときに出る熱 K', en: 'Latent heat K' },
          { ja: '揺らぎ', en: 'Noise' },
        ][index],
      )}
      value={instance.parameters[key]}
      min={key === 'symmetry' ? 4 : key === 'latentHeat' ? 1 : 0}
      max={key === 'symmetry' ? 6 : key === 'latentHeat' ? 2.3 : key === 'delta' ? 0.08 : 0.3}
      step={key === 'symmetry' ? 2 : 0.005}
      format={(value) => String(Number(value.toFixed(3)))}
      onChange={(number) =>
        change((value) => {
          value.parameters[key] = number;
        })
      }
    />
  ));
}
