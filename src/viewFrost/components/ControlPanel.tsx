import { t } from '../../shared/i18n';
import { Button, ButtonGrid, Section, Toggle } from '../../ui';
import type { FrostScene } from '../scene/frostScene';
import { FrostParameters } from '../../ui/FrostParameters';

type ControlPanelProps = {
  instance: FrostScene;
  change: (action: (scene: FrostScene) => void) => void;
};
export function ControlPanel({ instance, change }: ControlPanelProps) {
  return (
    <>
      <Section title={t({ ja: '形', en: 'Shape' })}>
        <ButtonGrid>
          {(['single', 'window'] as const).map((mode) => (
            <Button
              key={mode}
              active={instance.mode === mode}
              onClick={() => change((value) => value.setMode(mode))}
            >
              {t(
                mode === 'single' ? { ja: '1 粒', en: 'Single seed' } : { ja: '窓', en: 'Window' },
              )}
            </Button>
          ))}
        </ButtonGrid>
      </Section>
      <Section title={t({ ja: '数値', en: 'Parameters' })}>
        <FrostParameters instance={instance} change={change} />{' '}
      </Section>
      <Section title={t({ ja: '表示', en: 'Display' })}>
        <Toggle
          label={t({ ja: '温度 T', en: 'Temperature T' })}
          checked={instance.temperatureView}
          onChange={(enabled) =>
            change((value) => {
              value.temperatureView = enabled;
            })
          }
        />
      </Section>
    </>
  );
}
