import { t } from '../../shared/i18n';
import { Section, Toggle } from '../../ui';
import type { WinterScene } from '../scene/winterScene';
import { FrostParameters } from '../../ui/FrostParameters';

type ControlPanelProps = {
  instance: WinterScene;
  change: (action: (scene: WinterScene) => void) => void;
};
export function ControlPanel({ instance, change }: ControlPanelProps) {
  return (
    <>
      <Section title={t({ ja: '数値', en: 'Parameters' })}>
        <FrostParameters instance={instance} change={change} />{' '}
      </Section>
      <Section title={t({ ja: '表示', en: 'Display' })}>
        {(['landscape', 'snow', 'frost'] as const).map((key, index) => (
          <Toggle
            key={key}
            label={t(
              [
                { ja: '夜の景色', en: 'Night landscape' },
                { ja: '舞う結晶', en: 'Falling crystals' },
                { ja: '窓枠と育つ霜', en: 'Frame and growing frost' },
              ][index],
            )}
            checked={instance.layers[key]}
            onChange={(enabled) =>
              change((value) => {
                value.layers[key] = enabled;
              })
            }
          />
        ))}{' '}
      </Section>
    </>
  );
}
