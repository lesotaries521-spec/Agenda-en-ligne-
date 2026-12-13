import { useEffect, useState, useSyncExternalStore } from 'react';
import { actions, getData } from './store';
import { MIN } from './dates';

/**
 * Chronomètre, minuteur et Pomodoro : l'état est gardé avec des horodatages,
 * il survit aux changements de page et au rechargement de l'app.
 */
export type PomoPhase = 'work' | 'short' | 'long';
export interface Clocks {
  sw: { running: boolean; startedAt: number | null; acc: number; laps: number[] };
  cd: { running: boolean; endsAt: number | null; remaining: number; total: number; label: string };
  pomo: { phase: PomoPhase; running: boolean; endsAt: number | null; remaining: number; done: number; label: string; taskId: string | null; phaseStart: number | null };
}
const KEY = 'agenda-clocks-v1';
const def = (): Clocks => ({
  sw: { running: false, startedAt: null, acc: 0, laps: [] },
  cd: { running: false, endsAt: null, remaining: 5 * MIN, total: 5 * MIN, label: '' },
  pomo: { phase: 'work', running: false, endsAt: null, remaining: getData().settings.pomodoro.work * MIN, done: 0, label: '', taskId: null, phaseStart: null },
});
function load(): Clocks { try { const c = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (c?.sw && c?.cd && c?.pomo) return c; } catch { /* */ } return def(); }

let c = load();
const ls = new Set<() => void>();
function set(fn: (x: Clocks) => Clocks) { c = fn(c); try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* */ } ls.forEach(l => l()); }
export const useClocks = () => useSyncExternalStore(l => { ls.add(l); return () => ls.delete(l); }, () => c);

export function useNow(ms = 1000, on = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!on) return; const i = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(i); }, [ms, on]);
  return now;
}

export const swElapsed = (x = c, now = Date.now()) => x.sw.acc + (x.sw.running && x.sw.startedAt ? now - x.sw.startedAt : 0);
export const cdLeft = (x = c, now = Date.now()) => (x.cd.running && x.cd.endsAt ? Math.max(0, x.cd.endsAt - now) : x.cd.remaining);
export const pomoLeft = (x = c, now = Date.now()) => (x.pomo.running && x.pomo.endsAt ? Math.max(0, x.pomo.endsAt - now) : x.pomo.remaining);
const phaseLen = (p: PomoPhase) => { const s = getData().settings.pomodoro; return (p === 'work' ? s.work : p === 'short' ? s.short : s.long) * MIN; };
export const PHASE_LABEL: Record<PomoPhase, string> = { work: 'Concentration', short: 'Pause courte', long: 'Pause longue' };

export const clocks = {
  swToggle() { set(x => ({ ...x, sw: x.sw.running ? { ...x.sw, running: false, acc: swElapsed(x), startedAt: null } : { ...x.sw, running: true, startedAt: Date.now() } })); },
  swLap() { set(x => ({ ...x, sw: { ...x.sw, laps: [swElapsed(x), ...x.sw.laps].slice(0, 50) } })); },
  swReset() { set(x => ({ ...x, sw: { running: false, startedAt: null, acc: 0, laps: [] } })); },
  swSave(label: string, categoryId: string | null) {
    const ms = swElapsed();
    if (ms < 1000) return false;
    actions.addTimeEntry({ label: label || 'Chronomètre', categoryId, taskId: null, start: Date.now() - ms, end: Date.now(), source: 'manuel' });
    clocks.swReset();
    return true;
  },

  cdSet(ms: number) { set(x => ({ ...x, cd: { ...x.cd, running: false, endsAt: null, remaining: ms, total: ms } })); },
  cdLabel(label: string) { set(x => ({ ...x, cd: { ...x.cd, label } })); },
  cdToggle() {
    set(x => {
      if (x.cd.running) return { ...x, cd: { ...x.cd, running: false, endsAt: null, remaining: cdLeft(x) } };
      const rem = x.cd.remaining > 0 ? x.cd.remaining : x.cd.total;
      return { ...x, cd: { ...x.cd, running: true, endsAt: Date.now() + rem, remaining: rem } };
    });
  },
  cdReset() { set(x => ({ ...x, cd: { ...x.cd, running: false, endsAt: null, remaining: x.cd.total } })); },

  pomoToggle() {
    set(x => {
      const p = x.pomo;
      if (p.running) return { ...x, pomo: { ...p, running: false, endsAt: null, remaining: pomoLeft(x) } };
      return { ...x, pomo: { ...p, running: true, endsAt: Date.now() + p.remaining, phaseStart: p.phaseStart ?? Date.now() } };
    });
  },
  pomoSkip() { finishPhase(false); },
  pomoReset() { set(x => ({ ...x, pomo: { ...x.pomo, phase: 'work', running: false, endsAt: null, remaining: phaseLen('work'), done: 0, phaseStart: null } })); },
  pomoTarget(label: string, taskId: string | null) { set(x => ({ ...x, pomo: { ...x.pomo, label, taskId } })); },
  /** Réaligne la durée quand les réglages changent (si pas en cours). */
  pomoSync() { set(x => (x.pomo.running || x.pomo.phaseStart ? x : { ...x, pomo: { ...x.pomo, remaining: phaseLen(x.pomo.phase) } })); },
};

function finishPhase(natural: boolean) {
  const p = c.pomo;
  const every = getData().settings.pomodoro.every;
  if (p.phase === 'work' && p.phaseStart) {
    const worked = natural ? phaseLen('work') : Math.max(0, phaseLen('work') - pomoLeft());
    if (worked >= MIN) actions.addTimeEntry({ label: p.label || 'Pomodoro', categoryId: null, taskId: p.taskId, start: Date.now() - worked, end: Date.now(), source: 'pomodoro' });
  }
  const done = p.phase === 'work' ? p.done + 1 : p.done;
  const next: PomoPhase = p.phase === 'work' ? (done % every === 0 ? 'long' : 'short') : 'work';
  // enchaîne automatiquement si la phase s'est terminée seule
  set(x => ({ ...x, pomo: { ...x.pomo, phase: next, done, running: natural, endsAt: natural ? Date.now() + phaseLen(next) : null, remaining: phaseLen(next), phaseStart: natural ? Date.now() : null } }));
  return next;
}

/* ---------- Alerte sonore + notification ---------- */
type Alarm = (title: string, body: string) => void;
let alarmHandler: Alarm | null = null;
export const onAlarm = (fn: Alarm) => { alarmHandler = fn; };

export function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.25, 0.5].forEach(t => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.2);
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.22);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1200);
  } catch { /* audio indisponible */ }
  try { navigator.vibrate?.([200, 100, 200]); } catch { /* */ }
}

let ticking = false;
export function startClockTicker() {
  if (ticking) return;
  ticking = true;
  setInterval(() => {
    const now = Date.now();
    if (c.cd.running && c.cd.endsAt && now >= c.cd.endsAt) {
      const label = c.cd.label;
      set(x => ({ ...x, cd: { ...x.cd, running: false, endsAt: null, remaining: 0 } }));
      alarmHandler?.('Minuteur terminé', label || 'Le temps est écoulé.');
    }
    if (c.pomo.running && c.pomo.endsAt && now >= c.pomo.endsAt) {
      const was = c.pomo.phase;
      const next = finishPhase(true);
      alarmHandler?.(was === 'work' ? 'Pomodoro terminé 🎉' : 'Fin de la pause', was === 'work' ? `Place à la ${PHASE_LABEL[next].toLowerCase()}.` : 'On se remet au travail.');
    }
  }, 500);
}
