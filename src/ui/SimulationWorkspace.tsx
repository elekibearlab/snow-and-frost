import type { ReactNode } from 'react';
import { capture, type Scene } from '../shared/scene';
import { t } from '../shared/i18n';
import { useScene } from '../shared/useScene';
import { useKeyboardShortcuts } from '../shared/useKeyboardShortcuts';
import { Button, ButtonRow, Section, Slider, Stats, Workspace } from '.';
import styles from './SimulationWorkspace.module.css';

type SimulationWorkspaceProps<T extends Scene> = {
  createScene: (canvas: HTMLCanvasElement, device: GPUDevice) => T;
  caption: (scene?: T) => ReactNode;
  panel: (scene: T, change: (action: (scene: T) => void) => void) => ReactNode;
};

export function SimulationWorkspace<T extends Scene>({
  createScene,
  caption,
  panel,
}: SimulationWorkspaceProps<T>) {
  const { canvas, scene, error, change } = useScene(createScene);
  const toggle = () =>
    change((value) => {
      value.playing = !value.playing;
    });
  const step = () =>
    change((value) => {
      value.playing = false;
      value.advance(1);
    });
  const reset = () => change((value) => value.reset());
  useKeyboardShortcuts({ Space: toggle, ArrowRight: step, KeyR: reset });
  const view = (
    <>
      <canvas ref={canvas} className={styles.canvas} />
      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
    </>
  );
  if (capture) {
    return <div className={styles.capture}>{view}</div>;
  }
  return (
    <Workspace
      caption={caption(scene)}
      panel={
        scene && (
          <>
            <Section title={t({ ja: '再生', en: 'Playback' })}>
              <ButtonRow>
                <Button active={scene.playing} onClick={toggle}>
                  {scene.playing
                    ? t({ ja: '■ 停止', en: '■ Stop' })
                    : t({ ja: '▶ 再生', en: '▶ Play' })}
                </Button>
                <Button onClick={step}>{t({ ja: '1コマ', en: 'Step' })}</Button>
                <Button onClick={reset}>{t({ ja: 'リセット', en: 'Reset' })}</Button>
              </ButtonRow>
              <Slider
                label={t({ ja: '速さ', en: 'Speed' })}
                value={scene.speed}
                min={1}
                max={120}
                onChange={(speed) =>
                  change((value) => {
                    value.speed = speed;
                  })
                }
              />
              <Stats
                steps={scene.steps}
                countLabel={{ ja: '氷のマス数', en: 'Ice cells' }}
                count={scene.metrics.count}
                fps={scene.fps}
              />
            </Section>
            {panel(scene, change)}
            <p className={styles.hint}>
              {t({
                ja: 'Space 再生・停止 · → 1コマ · R リセット · M 画面切替',
                en: 'Space Play / stop · → Step · R Reset · M Switch screen',
              })}
            </p>
          </>
        )
      }
    >
      {view}
    </Workspace>
  );
}
