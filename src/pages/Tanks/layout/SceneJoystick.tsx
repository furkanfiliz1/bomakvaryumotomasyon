import { useRef, useState } from 'react';
import { joystickVector } from '../../../utils/walkNavigation';

export function SceneJoystick({ move, disabled }: { move: (x: number, y: number) => void; disabled: boolean }) {
  const pointer = useRef<number>();
  const [position, setPosition] = useState({ x: 0, y: 0 });
  function release() {
    pointer.current = undefined;
    setPosition({ x: 0, y: 0 });
    move(0, 0);
  }
  return (
    <div
      className="aq-joystick"
      aria-label="Yürüyüş kumandası"
      role="group"
      style={{ opacity: disabled ? 0.5 : 1 }}
      onPointerDown={(e) => {
        if (disabled || pointer.current !== undefined) return;
        e.preventDefault();
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const r = e.currentTarget.getBoundingClientRect();
        const next = joystickVector(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, r.width * 0.36);
        setPosition(next);
        move(next.x, next.y);
      }}
      onPointerMove={(e) => {
        if (disabled || pointer.current !== e.pointerId) return;
        const r = e.currentTarget.getBoundingClientRect();
        const next = joystickVector(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, r.width * 0.36);
        setPosition(next);
        move(next.x, next.y);
      }}
      onPointerUp={(e) => {
        if (pointer.current === e.pointerId) release();
      }}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <span
        className="aq-joystick-thumb"
        style={{ transform: 'translate(' + position.x * 65 + '%, ' + position.y * 65 + '%)' }}
      />
    </div>
  );
}
