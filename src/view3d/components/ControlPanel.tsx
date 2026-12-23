import { t } from '../../shared/i18n';
import { Button, ButtonGrid, Section, Slider, Toggle } from '../../ui';
import type { Crystal3Scene } from '../scene/crystal3Scene';
import { crystal3Presets } from '../../data/presets3d';

type ControlPanelProps = {
  instance: Crystal3Scene;
  change: (action: (scene: Crystal3Scene) => void) => void;
};
export function ControlPanel({ instance, change }: ControlPanelProps) {
  return (
    <>
      <Section title={t({ ja: '形', en: 'Shape' })}>
        <ButtonGrid>
          {crystal3Presets.map((item) => (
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
        <>
          <Slider
            label={t({ ja: '水蒸気の濃さ ρ', en: 'Vapor density ρ' })}
            value={instance.crystal3!.parameters.rho}
            min={0.01}
            max={0.2}
            step={0.005}
            onChange={(number) =>
              change((value) => {
                value.crystal3!.parameters.rho = number;
              })
            }
          />
          {['01', '10', '11', '20', '21', '30', '31'].map((configuration, index) => (
            <Slider
              key={configuration}
              label={t({
                ja: `付着に必要な量 β${configuration}`,
                en: `Attachment threshold β${configuration}`,
              })}
              value={instance.crystal3!.parameters.beta[index]}
              min={0.1}
              max={6}
              step={0.01}
              onChange={(number) =>
                change((value) => {
                  value.crystal3!.parameters.beta[index] = number;
                })
              }
            />
          ))}
        </>
      </Section>
      <Section title={t({ ja: '表示', en: 'Display' })}>
        <Toggle
          label={t({ ja: '自動で回す', en: 'Auto rotate' })}
          checked={instance.renderer.controls.autoRotate}
          onChange={(enabled) =>
            change((value) => {
              value.renderer.controls.autoRotate = enabled;
            })
          }
        />
      </Section>
    </>
  );
}
