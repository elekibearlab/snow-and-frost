import { useEffect, useRef, useState } from 'react';
import { crystalPresets } from './data/Presets';
import { crystal3Presets } from './data/Presets3';
import { Crystal3View } from './render/Crystal3View';
import { Simulation, type Screen } from './render/Simulation';
import { t } from './shared/i18n';
import {
  Button,
  ButtonGrid,
  ButtonRow,
  Section,
  Stats,
  LanguageSwitch,
  Slider,
  Toggle,
  Workspace,
} from './ui';
import styles from './App.module.css';
import './styles.css';
declare global {
  interface Window {
    snow: Simulation;
    captureFrame: (steps?: number) => Promise<void>;
    ready: boolean;
  }
}
const search = new URLSearchParams(location.search);
const capture = search.get('capture') === '1';
const manual = search.get('manual') === '1' || capture;
const screens = [
  {
    id: 'crystal',
    name: { ja: '雪の結晶 2D', en: 'Snow crystal 2D' },
    description: { ja: '水蒸気から育つ六角形', en: 'Hexagonal lattice growth' },
  },
  {
    id: 'crystal3',
    name: { ja: '雪の結晶 3D', en: 'Snow crystal 3D' },
    description: { ja: '板と柱の厚み', en: 'Plates and columns' },
  },
  {
    id: 'frost',
    name: { ja: '窓の霜', en: 'Frost' },
    description: { ja: '熱と枝分かれ', en: 'Heat and branching' },
  },
  {
    id: 'winter',
    name: { ja: '冬の絵', en: 'Winter night' },
    description: { ja: '夜の窓に重ねる', en: 'A layered winter window' },
  },
] as const;
function readScreen(): Screen {
  return screens.find((screen) => `#${screen.id}` === location.hash)?.id ?? 'crystal';
}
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
function Scene({ screen }: { screen: Screen }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    simulation = useRef<Simulation | null>(null);
  const [, refresh] = useState(0),
    [error, setError] = useState(''),
    [preset, setPreset] = useState(
      search.get('preset') ?? (screen === 'crystal3' ? 'plate' : 'fern'),
    );
  useEffect(() => {
    let disposed = false,
      animation = 0,
      timer = 0;
    const instance = new Simulation(canvas.current!, screen);
    simulation.current = instance;
    window.ready = false;
    const resize = () => {
      const element = canvas.current!;
      element.width = Math.max(1, Math.round(element.clientWidth * devicePixelRatio));
      element.height = Math.max(1, Math.round(element.clientHeight * devicePixelRatio));
      instance.draw();
    };
    const observer = new ResizeObserver(resize);
    let lastTime = 0,
      frameCount = 0,
      sampleTime = 0;
    const animate = async (time: number) => {
      if (disposed) {
        return;
      }
      if (!manual) {
        if (instance.playing) {
          instance.advance();
        }
        instance.draw();
        await instance.device.queue.onSubmittedWorkDone();
        frameCount++;
        if (time - sampleTime >= 500) {
          instance.fps = (frameCount * 1000) / (time - sampleTime);
          frameCount = 0;
          sampleTime = time;
        }
      }
      lastTime = time;
      if (!disposed) {
        animation = requestAnimationFrame(animate);
      }
    };
    instance
      .loadSprites()
      .then(() => {
        if (disposed) {
          instance.dispose();
          return;
        }
        instance.setPreset(preset);
        if (search.get('mode') === 'window' && screen === 'frost') {
          instance.setMode('window');
        }
        window.snow = instance;
        window.captureFrame = async (steps) => {
          instance.advance(steps);
          if (screen === 'crystal3') {
            await (instance.renderer as Crystal3View).update(instance.crystal3!, true);
          }
          instance.draw();
          await instance.device.queue.onSubmittedWorkDone();
        };
        observer.observe(canvas.current!);
        resize();
        window.ready = true;
        refresh((value) => value + 1);
        timer = window.setInterval(async () => {
          if (disposed) {
            return;
          }
          if (screen === 'crystal3') {
            instance.metrics.count = (instance.renderer as Crystal3View).count;
            refresh((value) => value + 1);
            return;
          }
          const field = screen === 'crystal' ? instance.crystal : instance.frost!;
          await instance.metrics.update(field.buffer);
          if (disposed) {
            return;
          }
          instance.crystal.radius = screen === 'crystal' ? instance.metrics.radius : 0;
          refresh((value) => value + 1);
        }, 500);
        sampleTime = performance.now();
        lastTime = sampleTime;
        animation = requestAnimationFrame(animate);
      })
      .catch((reason) => {
        if (!disposed) {
          setError(String(reason));
        }
      });
    const key = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).matches('input,select,textarea,button')) {
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        instance.playing = !instance.playing;
      } else if (event.code === 'ArrowRight') {
        event.preventDefault();
        instance.playing = false;
        instance.advance(1);
        instance.draw();
      } else if (event.code === 'KeyR') {
        instance.reset();
      }
      refresh((value) => value + 1);
    };
    window.addEventListener('keydown', key);
    return () => {
      disposed = true;
      window.ready = false;
      cancelAnimationFrame(animation);
      clearInterval(timer);
      observer.disconnect();
      window.removeEventListener('keydown', key);
      if (instance.renderer) {
        void instance.device.queue.onSubmittedWorkDone().finally(() => instance.dispose());
      }
      void lastTime;
    };
    // Simulation fields evolve outside React, while the panel samples their statistics.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);
  const instance = simulation.current;
  const change = (action: (value: Simulation) => void) => {
    if (instance?.renderer) {
      action(instance);
      instance.draw();
      refresh((value) => value + 1);
    }
  };
  const presetIndex = Math.max(
    0,
    crystalPresets.findIndex((item) => item.id === preset),
  );
  const caption =
    screen === 'crystal3' ? (
      <>
        <h2>
          {t((crystal3Presets.find((item) => item.id === preset) ?? crystal3Presets[0]).name)}
        </h2>
        <p>
          {t(
            (crystal3Presets.find((item) => item.id === preset) ?? crystal3Presets[0]).description,
          )}
        </p>
      </>
    ) : screen === 'crystal' ? (
      <>
        <h2>{t(crystalPresets[presetIndex].name)}</h2>
        <p>{t(descriptions[presetIndex])}</p>
      </>
    ) : screen === 'frost' ? (
      <>
        <h2>
          {t(
            instance?.mode === 'window'
              ? { ja: '窓の霜', en: 'Window frost' }
              : { ja: '1 粒', en: 'Single seed' },
          )}
        </h2>
        <p>
          {t(
            instance?.mode === 'window'
              ? {
                  ja: '冷たい縁から、細い枝が広がる',
                  en: 'Fine branches grow inward from the cold edges',
                }
              : {
                  ja: '熱が逃げやすい六方向に、枝が伸びる',
                  en: 'Six arms grow where heat can escape',
                },
          )}
        </p>
      </>
    ) : (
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
  const panel = instance?.renderer ? (
    <>
      <Section title={t({ ja: '再生', en: 'Playback' })}>
        <ButtonRow>
          <Button
            active={instance.playing}
            onClick={() =>
              change((value) => {
                value.playing = !value.playing;
              })
            }
          >
            {instance.playing
              ? t({ ja: '■ 停止', en: '■ Stop' })
              : t({ ja: '▶ 再生', en: '▶ Play' })}
          </Button>
          <Button
            onClick={() =>
              change((value) => {
                value.playing = false;
                value.advance(1);
              })
            }
          >
            {t({ ja: '1コマ', en: 'Step' })}
          </Button>
          <Button onClick={() => change((value) => value.reset())}>
            {t({ ja: 'リセット', en: 'Reset' })}
          </Button>
        </ButtonRow>
        <Slider
          label={t({ ja: '速さ', en: 'Speed' })}
          value={instance.speed}
          min={1}
          max={120}
          onChange={(speed) =>
            change((value) => {
              value.speed = speed;
            })
          }
        />
        <Stats
          steps={
            screen === 'crystal3'
              ? instance.crystal3!.steps
              : screen === 'crystal'
                ? instance.crystal.steps
                : instance.frost!.steps
          }
          countLabel={{ ja: '氷のマス数', en: 'Ice cells' }}
          count={instance.metrics.count}
          fps={instance.fps}
        />
      </Section>
      <Section title={t({ ja: '形', en: 'Shape' })}>
        <ButtonGrid>
          {screen === 'crystal' || screen === 'crystal3'
            ? (screen === 'crystal3' ? crystal3Presets : crystalPresets).map((item) => (
                <Button
                  key={item.id}
                  active={preset === item.id}
                  onClick={() => {
                    setPreset(item.id);
                    change((value) => value.setPreset(item.id));
                  }}
                >
                  {t(item.name)}
                </Button>
              ))
            : (['single', 'window'] as const)
                .filter((mode) => screen !== 'winter' || mode === 'window')
                .map((mode) => (
                  <Button
                    key={mode}
                    active={instance.mode === mode}
                    onClick={() => change((value) => value.setMode(mode))}
                  >
                    {t(
                      mode === 'single'
                        ? { ja: '1 粒', en: 'Single seed' }
                        : { ja: '窓', en: 'Window' },
                    )}
                  </Button>
                ))}
        </ButtonGrid>
      </Section>
      <Section title={t({ ja: '数値', en: 'Parameters' })}>
        {screen === 'crystal3' ? (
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
        ) : screen === 'crystal' ? (
          (['rho', 'beta', 'alpha', 'theta', 'kappa', 'mu', 'gamma', 'sigma'] as const).map(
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
          )
        ) : (
          (['delta', 'symmetry', 'latentHeat', 'noise'] as const).map((key, index) => (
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
              max={
                key === 'symmetry' ? 6 : key === 'latentHeat' ? 2.3 : key === 'delta' ? 0.08 : 0.3
              }
              step={key === 'symmetry' ? 2 : 0.005}
              format={(value) => String(Number(value.toFixed(3)))}
              onChange={(number) =>
                change((value) => {
                  value.parameters[key] = number;
                })
              }
            />
          ))
        )}
      </Section>
      <Section title={t({ ja: '表示', en: 'Display' })}>
        {screen === 'crystal3' ? (
          <Toggle
            label={t({ ja: '自動で回す', en: 'Auto rotate' })}
            checked={(instance.renderer as Crystal3View).controls.autoRotate}
            onChange={(enabled) =>
              change((value) => {
                (value.renderer as Crystal3View).controls.autoRotate = enabled;
              })
            }
          />
        ) : screen === 'crystal' ? (
          <>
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
        ) : screen === 'frost' ? (
          <Toggle
            label={t({ ja: '温度 T', en: 'Temperature T' })}
            checked={instance.temperatureView}
            onChange={(enabled) =>
              change((value) => {
                value.temperatureView = enabled;
              })
            }
          />
        ) : (
          (['landscape', 'snow', 'frost'] as const).map((key, index) => (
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
          ))
        )}
      </Section>
      <p className={styles.hint}>
        {t({
          ja: 'Space 再生／停止 · → 1コマ · R リセット · M 画面切替',
          en: 'Space Play / stop · → Step · R Reset · M Switch screen',
        })}
      </p>
    </>
  ) : null;
  const scene = (
    <>
      <canvas ref={canvas} className={styles.canvas} />
      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
    </>
  );
  return capture ? (
    <div className={styles.capture}>{scene}</div>
  ) : (
    <Workspace caption={caption} panel={panel}>
      {scene}
    </Workspace>
  );
}
export function App() {
  const [screen, setScreen] = useState(readScreen);
  useEffect(() => {
    const update = () => setScreen(readScreen());
    const key = (event: KeyboardEvent) => {
      if (
        event.code === 'KeyM' &&
        !(event.target as HTMLElement).matches('input,select,textarea')
      ) {
        location.hash =
          screens[(screens.findIndex((item) => item.id === readScreen()) + 1) % screens.length].id;
      }
    };
    window.addEventListener('hashchange', update);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('hashchange', update);
      window.removeEventListener('keydown', key);
    };
  }, []);
  return (
    <div className={styles.app}>
      {!capture && (
        <header className={styles.header}>
          <h1 className={styles.title}>Snow & Frost</h1>
          <nav className={styles.menu}>
            {screens.map((item) => (
              <button
                key={item.id}
                className={`${styles.tab} ${screen === item.id ? styles.current : ''}`}
                onClick={() => {
                  location.hash = item.id;
                }}
              >
                <span className={styles.tabName}>{t(item.name)}</span>
                <span className={styles.tabDescription}>{t(item.description)}</span>
              </button>
            ))}
          </nav>
          <LanguageSwitch className={styles.langs} />
        </header>
      )}
      <main className={styles.main}>
        <Scene key={screen} screen={screen} />
      </main>
    </div>
  );
}
