import { useEffect, useRef, useState } from 'react';
import { crystalPresets } from './data/Presets';
import { Simulation, type Screen } from './render/Simulation';
import { t } from './shared/i18n';
import { Button, LanguageSwitch, Select, Slider, Toggle } from './ui';
import './styles.css';

declare global {
  interface Window {
    snow: Simulation;
    captureFrame: (steps?: number) => void;
    ready: boolean;
  }
}
const search = new URLSearchParams(location.search);
const capture = search.get('capture') === '1';
const manual = search.get('manual') === '1' || capture;
const screens = [
  { id: 'crystal', name: { ja: '雪の結晶', en: 'Snow crystal' } },
  { id: 'frost', name: { ja: '窓の霜', en: 'Frost' } },
  { id: 'winter', name: { ja: '冬の絵', en: 'Winter night' } },
] as const;
function readScreen(): Screen {
  return screens.find((screen) => `#${screen.id}` === location.hash)?.id ?? 'crystal';
}

function Scene({ screen }: { screen: Screen }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const simulation = useRef<Simulation | null>(null);
  const [revision, refresh] = useState(0);
  const [error, setError] = useState('');
  const [preset, setPreset] = useState(search.get('preset') ?? 'fern');
  useEffect(() => {
    let disposed = false;
    let animation = 0;
    const instance = new Simulation(canvas.current!, screen);
    simulation.current = instance;
    const selected = crystalPresets.find((item) => item.id === preset) ?? crystalPresets[0];

    instance.speed =
      screen === 'crystal' ? 24 : screen === 'winter' || instance.mode === 'window' ? 60 : 20;
    window.snow = instance;
    window.captureFrame = (steps) => {
      instance.advance(steps);
      instance.draw();
    };
    const resize = () => {
      const element = canvas.current!;
      element.width = Math.round(element.clientWidth * devicePixelRatio);
      element.height = Math.round(element.clientHeight * devicePixelRatio);
      instance.draw();
    };
    const observer = new ResizeObserver(resize);

    let lastTime = 0;
    const animate = async (time: number) => {
      if (disposed) {
        return;
      }
      if (!manual && time - lastTime >= 0) {
        if (instance.playing) {
          instance.advance();
        }
        instance.draw();
        instance.fps = 1000 / Math.max(1, time - lastTime);
        lastTime = time;
        await instance.device.queue.onSubmittedWorkDone();
      }
      if (!disposed) {
        animation = requestAnimationFrame(animate);
      }
    };
    instance
      .loadSprites()
      .then(() => {
        if (disposed) {
          return;
        }
        instance.setPreset(selected.id);
        if (search.get('mode') === 'window' && screen === 'frost') {
          instance.setMode('window');
        }
        observer.observe(canvas.current!);
        resize();
        window.ready = true;
        refresh((value) => value + 1);
        if (!disposed) {
          animation = requestAnimationFrame(animate);
        }
      })
      .catch((reason) => setError(String(reason)));
    return () => {
      disposed = true;
      window.ready = false;
      cancelAnimationFrame(animation);
      observer.disconnect();
      instance.dispose();
    };
    // A screen owns the simulation; sliders mutate it without replacing its evolving fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);
  const instance = simulation.current;
  const change = (action: (value: Simulation) => void) => {
    if (instance) {
      action(instance);
      instance.draw();
      refresh(revision + 1);
    }
  };
  return (
    <main className={capture ? 'workspace capture' : 'workspace'}>
      <div className="stage">
        <canvas ref={canvas} />
        {error && <div role="alert">{error}</div>}
        {!capture && (
          <div className="caption">
            <span>
              {screen === 'crystal'
                ? 'GRAVNER–GRIFFEATH'
                : screen === 'frost'
                  ? 'KOBAYASHI · PHASE FIELD'
                  : 'A WINTER NIGHT'}
            </span>
            <small>
              {t({
                ja: 'マスのルールから育つ、冬のかたち',
                en: 'Winter forms, grown from local rules',
              })}
            </small>
          </div>
        )}
      </div>
      {!capture && instance && (
        <aside>
          <h2>{t(screens.find((item) => item.id === screen)!.name)}</h2>
          <div className="buttons">
            <Button
              active={instance.playing}
              onClick={() =>
                change((value) => {
                  value.playing = !value.playing;
                })
              }
            >
              {instance.playing
                ? t({ ja: '一時停止', en: 'Pause' })
                : t({ ja: '再生', en: 'Play' })}
            </Button>
            <Button onClick={() => change((value) => value.reset())}>
              {t({
                ja: screen === 'winter' ? '最初から' : 'リセット',
                en: screen === 'winter' ? 'Start over' : 'Reset',
              })}
            </Button>
          </div>
          <Slider
            label={t({ ja: '速さ / ステップ毎フレーム', en: 'Speed / steps per frame' })}
            value={instance.speed}
            min={1}
            max={120}
            onChange={(speed) =>
              change((value) => {
                value.speed = speed;
              })
            }
          />
          {screen === 'crystal' ? (
            <>
              <Select
                label={t({ ja: 'プリセット', en: 'Preset' })}
                value={preset}
                onChange={(id) => {
                  setPreset(id);
                  change((value) => {
                    value.setPreset(id);
                  });
                }}
              >
                {crystalPresets.map((item) => (
                  <option key={item.id} value={item.id}>
                    {t(item.name)}
                  </option>
                ))}
              </Select>
              <Select
                label={t({ ja: '表示', en: 'Display' })}
                value={instance.vaporView ? 'vapor' : 'ice'}
                onChange={(display) =>
                  change((value) => {
                    value.vaporView = display === 'vapor';
                  })
                }
              >
                <option value="ice">
                  {t({ ja: '結晶 · 氷の量 c', en: 'Crystal · ice mass c' })}
                </option>
                <option value="vapor">{t({ ja: '水蒸気 d', en: 'Water vapor d' })}</option>
              </Select>
              <Toggle
                label={t({
                  ja: '格子を拡大（氷 / ふち / 水蒸気）',
                  en: 'Magnify lattice (ice / boundary / vapor)',
                })}
                checked={instance.enlarged}
                onChange={(enlarged) =>
                  change((value) => {
                    value.enlarged = enlarged;
                  })
                }
              />
              {(['rho', 'beta', 'alpha', 'theta', 'kappa', 'mu', 'gamma', 'sigma'] as const).map(
                (key, index) => (
                  <Slider
                    key={key}
                    label={
                      [
                        'ρ · 水蒸気',
                        'β · 付着',
                        'α · 薄い板',
                        'θ · 蒸気の条件',
                        'κ · 直接凍結',
                        'μ · 水の融解',
                        'γ · 氷の融解',
                        'σ · 揺らぎ',
                      ][index].split(' · ')[0]
                    }
                    value={instance.crystal.parameters[key]}
                    min={0}
                    max={key === 'beta' ? 4 : key === 'gamma' ? 0.003 : key === 'sigma' ? 0.01 : 1}
                    step={key === 'gamma' || key === 'sigma' ? 0.00001 : 0.001}
                    format={(number) => String(Number(number.toFixed(5)))}
                    onChange={(number) =>
                      change((value) => {
                        value.crystal.parameters[key] = number;
                      })
                    }
                  />
                ),
              )}
            </>
          ) : (
            <>
              {screen === 'frost' && (
                <>
                  <Select
                    label={t({ ja: 'モード', en: 'Mode' })}
                    value={instance.mode}
                    onChange={(mode) =>
                      change((value) => value.setMode(mode as 'single' | 'window'))
                    }
                  >
                    <option value="single">{t({ ja: '1 粒', en: 'Single seed' })}</option>
                    <option value="window">{t({ ja: '窓', en: 'Window' })}</option>
                  </Select>
                  <Toggle
                    label={t({ ja: '温度 T を表示', en: 'Show temperature T' })}
                    checked={instance.temperatureView}
                    onChange={(enabled) =>
                      change((value) => {
                        value.temperatureView = enabled;
                      })
                    }
                  />
                </>
              )}
              {screen === 'winter' &&
                (['landscape', 'snow', 'frost'] as const).map((key, index) => (
                  <Toggle
                    key={key}
                    label={t(
                      [
                        { ja: '夜の景色', en: 'Night landscape' },
                        { ja: '舞う結晶', en: 'Falling crystals' },
                        { ja: '窓枠と育つ霜', en: 'Window frame & growing frost' },
                      ][index],
                    )}
                    checked={instance.layers[key]}
                    onChange={(enabled) =>
                      change((value) => {
                        value.layers[key] = enabled;
                      })
                    }
                  />
                ))}
              {(['delta', 'symmetry', 'latentHeat', 'noise'] as const).map((key, index) => (
                <Slider
                  key={key}
                  label={['δ', 'j', 'K', t({ ja: '揺らぎ', en: 'Noise' })][index]}
                  value={instance.parameters[key]}
                  min={key === 'symmetry' ? 4 : key === 'latentHeat' ? 1 : 0}
                  max={
                    key === 'symmetry'
                      ? 6
                      : key === 'latentHeat'
                        ? 2.3
                        : key === 'delta'
                          ? 0.08
                          : 0.3
                  }
                  step={key === 'symmetry' ? 2 : 0.005}
                  format={(number) => String(Number(number.toFixed(3)))}
                  onChange={(number) =>
                    change((value) => {
                      value.parameters[key] = number;
                    })
                  }
                />
              ))}
            </>
          )}
          <p className="hint">
            {t({
              ja: '数値は成長中にも変更できます。最初から比較するときはリセット。',
              en: 'Parameters can change during growth. Reset to compare from the same seed.',
            })}
          </p>
        </aside>
      )}
    </main>
  );
}

export function App() {
  const [screen, setScreen] = useState(readScreen);
  useEffect(() => {
    const update = () => setScreen(readScreen());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return (
    <>
      {!capture && (
        <header>
          <a href="#crystal" className="brand">
            <span>❄</span> SNOW <i>&</i> FROST
          </a>
          <nav>
            {screens.map((item) => (
              <a
                key={item.id}
                className={screen === item.id ? 'selected' : ''}
                href={`#${item.id}`}
              >
                {t(item.name)}
              </a>
            ))}
          </nav>
          <LanguageSwitch />
        </header>
      )}
      <Scene key={screen} screen={screen} />
    </>
  );
}
