import { t } from '../../shared/i18n';
import { Button, ButtonGrid, Section, Select, Slider, Toggle } from '../../ui';
import type { CrystalScene } from '../scene/crystalScene';
import { crystalPresets } from '../../data/presets';
import { crystalPalettes } from '../../shared/palette';
const crystalLabels = [
  { ja: '水蒸気の濃さ ρ', en: 'Vapor density ρ' },
  { ja: 'くっつく厚さ β', en: 'Attachment thickness β' },
  { ja: 'くぼみでくっつく厚さ α', en: 'Concave attachment α' },
  { ja: '周りの水蒸気のしきい値 θ', en: 'Neighbor vapor threshold θ' },
  { ja: '氷になる割合 κ', en: 'Freezing fraction κ' },
  { ja: '水の層が溶ける割合 μ', en: 'Boundary melting μ' },
  { ja: '氷が溶ける割合 γ', en: 'Ice melting γ' },
  { ja: '揺らぎ σ', en: 'Noise σ' },
];

type ControlPanelProps = {
  instance: CrystalScene;
  change: (action: (scene: CrystalScene) => void) => void;
};
export function ControlPanel({ instance, change }: ControlPanelProps) {
  return (
    <>
      <Section title={t({ ja: '形', en: 'Shape' })}>
        <ButtonGrid>
          {crystalPresets.map((item) => (
            <Button
              key={item.id}
              active={instance.preset.id === item.id}
              onClick={() => change((value) => value.setPreset(item.id))}
            >
              {t(item.name)}
            </Button>
          ))}
        </ButtonGrid>
      </Section>
      <Section title={t({ ja: '数値', en: 'Parameters' })}>
        {(['rho', 'beta', 'alpha', 'theta', 'kappa', 'mu', 'gamma', 'sigma'] as const).map(
          (key, index) => (
            <Slider
              key={key}
              label={t(crystalLabels[index])}
              value={instance.crystal.parameters[key]}
              min={0}
              max={key === 'beta' ? 4 : key === 'gamma' ? 0.003 : key === 'sigma' ? 0.01 : 1}
              step={key === 'gamma' || key === 'sigma' ? 0.00001 : 0.001}
              format={(value) => String(Number(value.toFixed(5)))}
              onChange={(number) =>
                change((value) => {
                  value.crystal.parameters[key] = number;
                })
              }
            />
          ),
        )}{' '}
      </Section>
      <Section title={t({ ja: '表示', en: 'Display' })}>
        <>
          <Select
            label={t({ ja: '配色', en: 'Palette' })}
            value={instance.palette}
            onChange={(id) =>
              change((value) => {
                value.palette = id;
              })
            }
          >
            {crystalPalettes.map(({ id, name }) => (
              <option key={id} value={id}>
                {t(name)}
              </option>
            ))}
          </Select>
          <Toggle
            label={t({ ja: '水蒸気 d', en: 'Water vapor d' })}
            checked={instance.vaporView}
            onChange={(enabled) =>
              change((value) => {
                value.vaporView = enabled;
              })
            }
          />
          <Toggle
            label={t({ ja: '格子を拡大', en: 'Magnify lattice' })}
            checked={instance.enlarged}
            onChange={(enabled) =>
              change((value) => {
                value.enlarged = enabled;
              })
            }
          />
        </>
      </Section>
    </>
  );
}
