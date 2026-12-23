import { t } from '../shared/i18n';
import { SimulationWorkspace } from '../ui/SimulationWorkspace';
import { Crystal3Scene } from './scene/crystal3Scene';
import { ControlPanel } from './components/ControlPanel';
import { sceneQuery } from '../shared/scene';
import { crystal3Presets } from '../data/presets3d';

function createScene(canvas: HTMLCanvasElement, device: GPUDevice) {
  return new Crystal3Scene(canvas, device, sceneQuery.get('preset') ?? 'plate');
}

export function Crystal3D() {
  return (
    <SimulationWorkspace
      createScene={createScene}
      panel={(instance, change) => <ControlPanel instance={instance} change={change} />}
      caption={(instance) => {
        const preset = instance?.preset ?? crystal3Presets[0];
        return (
          <>
            <h2>{t(preset.name)}</h2>
            <p>{t(preset.description)}</p>
          </>
        );
      }}
    />
  );
}
