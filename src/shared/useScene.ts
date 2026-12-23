import { useEffect, useRef, useState } from 'react';
import { requestDevice } from './gpu/device';
import { manual, type Scene } from './scene';

declare global {
  interface Window {
    snow: Scene;
    captureFrame: (steps?: number) => Promise<void>;
    ready: boolean;
  }
}

export function useScene<T extends Scene>(
  createScene: (canvas: HTMLCanvasElement, device: GPUDevice) => T,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<T>();
  const [error, setError] = useState('');
  const [, setVersion] = useState(0);
  const refresh = () => setVersion((version) => version + 1);

  useEffect(() => {
    const element = canvas.current!;
    let disposed = false;
    let animation = 0;
    let timer = 0;
    let instance: T | undefined;
    let device: GPUDevice | undefined;
    window.ready = false;
    const observer = new ResizeObserver(resize);
    function resize() {
      const width = Math.max(1, Math.round(element.clientWidth * devicePixelRatio));
      const height = Math.max(1, Math.round(element.clientHeight * devicePixelRatio));
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
        instance?.draw();
      }
    }
    function dispose() {
      instance?.dispose();
      device?.destroy();
    }
    const handleError = (reason: unknown) => {
      if (!disposed) {
        setError(String(reason));
      }
    };
    let initialized = false;
    async function start() {
      try {
        device = await requestDevice();
        if (disposed) {
          dispose();
          return;
        }
        instance = createScene(element, device);
        await instance.init?.();
        if (disposed) {
          dispose();
          return;
        }
        const current = instance;
        window.snow = current;
        window.captureFrame = async (steps) => {
          current.advance(steps);
          await current.refreshSurface?.();
          current.draw();
          await current.device.queue.onSubmittedWorkDone();
        };
        initialized = true;
        resize();
        current.draw();
        observer.observe(element);
        setScene(current);
        window.ready = true;
        timer = window.setInterval(() => {
          void (async () => {
            await current.sampleStats?.();
            if (!disposed) {
              refresh();
            }
          })().catch(handleError);
        }, 500);
        if (manual) {
          return;
        }
        let sampleTime = performance.now();
        let frames = 0;
        const animate = async (time: number) => {
          if (disposed) {
            return;
          }
          if (current.playing) {
            current.advance();
          }
          current.draw();
          await current.device.queue.onSubmittedWorkDone();
          frames++;
          if (time - sampleTime >= 500) {
            current.fps = (frames * 1000) / (time - sampleTime);
            frames = 0;
            sampleTime = time;
          }
          if (!disposed) {
            animation = requestAnimationFrame(tick);
          }
        };
        const tick = (time: number) => {
          void animate(time).catch(handleError);
        };
        animation = requestAnimationFrame(tick);
      } catch (reason) {
        dispose();
        handleError(reason);
      }
    }
    void start();
    return () => {
      disposed = true;
      window.ready = false;
      cancelAnimationFrame(animation);
      window.clearInterval(timer);
      observer.disconnect();
      if (initialized && device) {
        void device.queue.onSubmittedWorkDone().finally(dispose);
      }
    };
  }, [createScene]);

  function change(action: (value: T) => void) {
    if (scene) {
      action(scene);
      scene.draw();
      refresh();
    }
  }

  return { canvas, scene, error, change };
}
