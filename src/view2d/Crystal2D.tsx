import { t } from '../shared/i18n';
import { SimulationWorkspace } from '../ui/SimulationWorkspace';
import { CrystalScene } from './scene/crystalScene';
import { ControlPanel } from './components/ControlPanel';
import { sceneQuery } from '../shared/scene';
import { crystalPresets } from '../data/presets';
const descriptions = [
  {
    ja: '細い主軸から、羊歯のような横枝が育つ',
    en: 'Fine side branches grow from six slender arms',
  },
  { ja: '六つの広い枝が星のように広がる', en: 'Six broad arms spread into a star' },
  { ja: '枝よりも面が広がり、六角形の板になる', en: 'Facets expand into a hexagonal plate' },
  { ja: '板の六つの角から枝が伸びる', en: 'Branches emerge from the corners of a plate' },
  { ja: '細い六本の枝が遠くまで伸びる', en: 'Six narrow arms reach out from the center' },
];

function createScene(canvas: HTMLCanvasElement, device: GPUDevice) {
  return new CrystalScene(canvas, device, sceneQuery.get('preset') ?? 'fern');
}

export function Crystal2D() {
  return (
    <SimulationWorkspace
      createScene={createScene}
      panel={(instance, change) => <ControlPanel instance={instance} change={change} />}
      caption={(instance) => {
        const preset = instance?.preset ?? crystalPresets[0];
        return (
          <>
            <h2>{t(preset.name)}</h2>
            <p>{t(descriptions[crystalPresets.indexOf(preset)])}</p>
          </>
        );
      }}
    />
  );
}
