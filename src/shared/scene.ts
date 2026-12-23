export const sceneQuery = new URLSearchParams(location.search);
export const capture = sceneQuery.get('capture') === '1';
export const manual = sceneQuery.get('manual') === '1' || capture;

export interface Scene {
  readonly canvas: HTMLCanvasElement;
  readonly device: GPUDevice;
  readonly screen: string;
  readonly steps: number;
  readonly metrics: { count: number };
  playing: boolean;
  speed: number;
  fps: number;
  init?: () => Promise<void>;
  advance(steps?: number): void;
  draw(): void;
  refreshSurface?: () => Promise<void>;
  sampleStats?: () => Promise<void>;
  reset(): void;
  dispose(): void;
}
