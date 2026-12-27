import type { Point } from '../../../types/layout';
import type { SceneRuntimeProps } from './Scene';
export function mountScene(
  canvas: HTMLCanvasElement,
  props: () => SceneRuntimeProps,
): {
  refresh: (
    live: SceneRuntimeProps['live'],
    stocks: SceneRuntimeProps['stocks'],
    indicators?: SceneRuntimeProps['indicators'],
  ) => void;
  reset: () => void;
  enterWalk: () => boolean;
  jump: (point: Point) => boolean;
  goToRack: (rackId: string) => boolean;
  moveKey: (key: string, pressed: boolean) => void;
  block: (enabled: boolean) => void;
  pause: (enabled: boolean) => void;
  dispose: () => void;
};
