import type { PointerEvent as RPointerEvent } from 'react';

/**
 * Glisser-déposer au doigt et à la souris.
 * Doigt : appui long (350 ms) puis glisser — un glissement rapide fait défiler la page normalement.
 * Souris : le glisser démarre après 5 px.
 */
let lastDrop = 0;
export const justDragged = () => Date.now() - lastDrop < 450;

export function startDrag(e: RPointerEvent, h: { activate: (x: number, y: number) => void; move: (x: number, y: number) => void; drop: (x: number, y: number) => void; cancel: () => void }) {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  const touch = e.pointerType !== 'mouse';
  const id = e.pointerId, sx = e.clientX, sy = e.clientY;
  let active = false;
  let lx = sx, ly = sy;
  const activate = () => { active = true; try { navigator.vibrate?.(12); } catch { /* */ } h.activate(lx, ly); h.move(lx, ly); };
  const timer = touch ? window.setTimeout(activate, 350) : 0;
  const prevent = (ev: TouchEvent) => { if (active) ev.preventDefault(); };
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    lx = ev.clientX; ly = ev.clientY;
    if (!active) {
      const dist = Math.hypot(lx - sx, ly - sy);
      if (touch) { if (dist > 10) cleanup(); return; }
      if (dist > 5) activate(); else return;
    }
    h.move(lx, ly);
  };
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return;
    if (active) { lastDrop = Date.now(); h.drop(ev.clientX, ev.clientY); }
    cleanup();
  };
  const cancel = () => { if (active) h.cancel(); cleanup(); };
  function cleanup() {
    clearTimeout(timer);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    document.removeEventListener('touchmove', prevent);
    document.body.classList.remove('dragging');
  }
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  document.addEventListener('touchmove', prevent, { passive: false });
}
