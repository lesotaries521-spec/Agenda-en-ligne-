import { actions, getData, taskDueTime, upcomingReminders, type ReminderItem } from './store';
import { fmtTime, relDay } from './dates';

/**
 * Rappels : vérifiés toutes les 20 s tant que l'app est ouverte (et à chaque ouverture).
 * Notification système si autorisée, sinon bannière dans l'app.
 */
type Listener = (r: ReminderItem) => void;
const listeners = new Set<Listener>();
export const onReminder = (fn: Listener) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export async function askPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  const p = await Notification.requestPermission();
  return p === 'granted';
}

async function show(r: ReminderItem) {
  const body = r.kind === 'event' ? `${relDay(r.when)} à ${fmtTime(r.when)}${r.detail ? ` · ${r.detail}` : ''}` : `À terminer ${relDay(r.when).toLowerCase()}${fmtTime(r.when) !== '23:59' ? ` à ${fmtTime(r.when)}` : ''}`;
  if (getData().settings.notifications && 'Notification' in window && Notification.permission === 'granted') {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification(r.title, { body, tag: r.key, icon: 'icon-512.png' });
      else new Notification(r.title, { body, tag: r.key });
    } catch { /* indisponible */ }
  }
  listeners.forEach(l => l(r));
  try { navigator.vibrate?.([30, 60, 30]); } catch { /* indisponible */ }
}

function check() {
  const now = Date.now();
  const d = getData();
  // rappels des 6 dernières heures pas encore signalés (app fermée entre-temps)
  for (const r of upcomingReminders(now - 6 * 3600_000, now)) {
    if (d.notified[r.key]) continue;
    actions.markNotified(r.key);
    show(r);
  }
  // tâches passées en retard (une seule alerte par échéance)
  for (const t of d.tasks) {
    const due = taskDueTime(t);
    if (t.status === 'done' || due === null || due > now || now - due > 6 * 3600_000) continue;
    const key = `late:${t.id}:${due}`;
    if (d.notified[key]) continue;
    actions.markNotified(key);
    show({ key, at: now, title: `En retard : ${t.title}`, when: due, kind: 'task', refId: t.id, detail: 'Tâche en retard' });
  }
}

let started = false;
export function startReminders() {
  if (started) return;
  started = true;
  setTimeout(check, 1500);
  setInterval(check, 20_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
