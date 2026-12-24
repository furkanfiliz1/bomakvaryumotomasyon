import type { Plan, Room } from '../../../types/layout';
import type { Tank, TankStock } from '../../../types/tank';
export interface SceneProps {
  plan: Plan;
  room: Room;
  live: Tank[];
  stocks: TankStock[];
  select: (id: string, slot: string) => void;
  pause: boolean;
}
import { useEffect, useRef, useState } from 'react';
import { mountScene } from './aquariumScene';
export default function Scene(props: SceneProps) {
  const { plan, room, live, stocks } = props;
  const root = useRef<HTMLCanvasElement>(null);
  const current = useRef(props);
  current.current = props;
  const [still, setStill] = useState(false),
    [failed, setFailed] = useState(false);
  const instance = useRef<ReturnType<typeof mountScene>>();
  useEffect(() => {
    try {
      setFailed(false);
      const scene = mountScene(root.current!, () => current.current);
      instance.current = scene;
      return () => scene.dispose();
    } catch (e) {
      console.error(e);
      setFailed(true);
    }
  }, [plan, room]);
  useEffect(() => {
    instance.current?.refresh(live, stocks);
  }, [live, stocks, plan, room]);
  useEffect(() => {
    instance.current?.pause(still || props.pause);
  }, [still, props.pause, room, plan]);
  return (
    <>
      <div className="aq-scene">
        <canvas ref={root} aria-label="3 boyutlu oda, akvaryuma veya bölmeye dokun" />
        {failed ? (
          <div role="alert" className="aq-zoom" style={{ color: 'white' }}>
            3D başlatılamadı. Önden görünümde işlemlere devam edebilirsin.
          </div>
        ) : (
          <div className="aq-zoom">
            <button onClick={() => instance.current?.reset()}>Odayı sığdır</button>
            <button onClick={() => setStill(!still)}>{still ? 'Yüzdür' : 'Hareketi durdur'}</button>
          </div>
        )}
      </div>
      <small>Sürükleyerek dön, tekerlekle yakınlaş. İşlem için bir bölmeye dokun. Balıklar temsili gösterilir.</small>
    </>
  );
}
