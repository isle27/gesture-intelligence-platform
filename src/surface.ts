import { useLayoutEffect, useRef, type RefObject } from 'react';
import type { Interaction, PointerFrame } from './commands';
export type SurfaceProps = { target: RefObject<Interaction | null> };
export function useInteraction(target: SurfaceProps['target'], handler: Interaction) {
  const latest = useRef(handler);
  latest.current = handler;
  useLayoutEffect(() => {
    const bridge: Interaction = { run: action => latest.current.run?.(action) ?? false, pointer: frame => latest.current.pointer?.(frame) };
    target.current = bridge;
    return () => {
      latest.current.pointer?.();
      if (target.current === bridge) target.current = null;
    };
  }, [target]);
}
export function placePointer(dot: HTMLDivElement | null, frame?: PointerFrame) {
  if (!dot) return;
  dot.hidden = !frame;
  if (!frame) return;
  dot.style.left = `${frame.x * 100}%`;
  dot.style.top = `${frame.y * 100}%`;
  dot.classList.toggle('pressed', frame.pinched);
}
