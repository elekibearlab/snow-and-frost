import { t } from '../shared/i18n';
import { SimulationWorkspace } from '../ui/SimulationWorkspace';
import { WinterScene } from './scene/winterScene';
import { ControlPanel } from './components/ControlPanel';

function createScene(canvas: HTMLCanvasElement, device: GPUDevice) {
  return new WinterScene(canvas, device);
}

export function Winter() {
  return (
    <SimulationWorkspace
      createScene={createScene}
      panel={(instance, change) => <ControlPanel instance={instance} change={change} />}
      caption={() => {
        return (
          <>
            <h2>{t({ ja: '冬の夜の窓', en: 'A winter window' })}</h2>
            <p>
              {t({
                ja: '夜の景色・舞う結晶・縁から育つ霜',
                en: 'Night scenery, falling crystals and growing frost',
              })}
            </p>
          </>
        );
      }}
    />
  );
}
