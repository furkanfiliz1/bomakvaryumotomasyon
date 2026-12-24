import type { SceneProps } from './Scene';
export function mountScene(
  canvas: HTMLCanvasElement,
  props: () => SceneProps,
): {
  refresh: (live: SceneProps['live'], stocks: SceneProps['stocks']) => void;
  reset: () => void;
  pause: (enabled: boolean) => void;
  dispose: () => void;
};
