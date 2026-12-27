import type { Point } from '../../../types/layout';
import type { CameraState, SceneRuntimeProps } from './Scene';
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
  enterFly: () => boolean;
  restore: (camera: CameraState) => boolean;
  goToTank: (id: string, slot: string) => boolean;
  moveAnalog: (x: number, y: number) => void;
  setSpeed: (factor: number) => void;
  setQuality: (quality: 'low' | 'balanced' | 'high') => void;
  setWalls: (visible: boolean) => void;
  setFilter: (keys: string[], enabled: boolean) => void;
  setSelected: (key?: string) => void;
  lockMouse: () => boolean;
  unlockMouse: () => void;
  jump: (point: Point) => boolean;
  goToRack: (rackId: string) => boolean;
  moveKey: (key: string, pressed: boolean) => void;
  block: (enabled: boolean) => void;
  pause: (enabled: boolean) => void;
  dispose: () => void;
};
