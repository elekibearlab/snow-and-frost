import { t } from '../shared/i18n';
import { SimulationWorkspace } from '../ui/SimulationWorkspace';
import { FrostScene } from './scene/frostScene';
import { ControlPanel } from './components/ControlPanel';
import { sceneQuery } from '../shared/scene';

function createScene(canvas: HTMLCanvasElement, device: GPUDevice) {
  return new FrostScene(canvas, device, sceneQuery.get('mode') === 'window' ? 'window' : 'single');
}

export function Frost() {
  return (
    <SimulationWorkspace
      createScene={createScene}
      panel={(instance, change) => <ControlPanel instance={instance} change={change} />}
      caption={(instance) => {
        const windowMode = (instance?.mode ?? sceneQuery.get('mode')) === 'window';
        return (
          <>
            <h2>
              {t(
                windowMode
                  ? { ja: '窓の霜', en: 'Window frost' }
                  : { ja: '1 粒', en: 'Single seed' },
              )}
            </h2>
            <p>
              {t(
                windowMode
                  ? {
                      ja: '冷たい縁から、細い枝が広がる',
                      en: 'Fine branches grow inward from the cold edges',
                    }
                  : {
                      ja: '熱が逃げやすい方向に、枝が伸びる',
                      en: 'Six arms grow where heat can escape',
                    },
              )}
            </p>
          </>
        );
      }}
    />
  );
}
