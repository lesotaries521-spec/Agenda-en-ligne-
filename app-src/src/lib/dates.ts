import type { EventItem, Settings } from './types';

export const MIN = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function dayKey(t: number | Date = Date.now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function keyToDate(k: string) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
export const keyToTime = (k: string) => keyToDate(k).getTime();

export function startOfDay(t: number | Date = Date.now()) { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); }
export function endOfDay(t: number | Date = Date.now()) { const d = new Date(t); d.setHours(23, 59, 59, 999); return d.getTime(); }
export function addDays(t: number, n: number) { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); }
export function addMonths(t: number, n: number) { const d = new Date(t); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); d.setDate(Math.min(day, daysInMonth(d.getFullYear(), d.getMonth()))); return d.getTime(); }
export const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
export function startOfWeek(t: number, weekStart: 0 | 1 = 1) { const d = new Date(startOfDay(t)); const diff = (d.getDay() - weekStart + 7) % 7; return addDays(d.getTime(), -diff); }
export function startOfMonth(t: number) { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); }
export const sameDay = (a: number, b: number) => dayKey(a) === dayKey(b);

/** Numéro de semaine ISO 8601. */
export function isoWeek(t: number) {
  const d = new Date(startOfDay(t));
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const w1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - w1.getTime()) / DAY - 3 + ((w1.getDay() + 6) % 7)) / 7);
}

/* ---------- Formats (selon les réglages) ---------- */
let fmt: Pick<Settings, 'timeFormat' | 'dateFormat' | 'weekStart'> = { timeFormat: '24', dateFormat: 'dmy', weekStart: 1 };
export const setFormats = (s: typeof fmt) => { fmt = s; };
export const weekStartSetting = () => fmt.weekStart;

export function fmtTime(t: number) {
  const d = new Date(t);
  if (fmt.timeFormat === '12') return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export function fmtDateShort(t: number) {
  const d = new Date(t);
  const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0'), y = d.getFullYear();
  if (fmt.dateFormat === 'ymd') return `${y}-${mm}-${dd}`;
  return fmt.dateFormat === 'dmy-slash' ? `${dd}/${mm}/${y}` : `${dd}.${mm}.${y}`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const fmtDay = (t: number, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) => cap(new Date(t).toLocaleDateString('fr-FR', o));
export const fmtMonthYear = (t: number) => cap(new Date(t).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
export const weekdayShort = (t: number) => cap(new Date(t).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''));

export function relDay(t: number) {
  const diff = Math.round((startOfDay(t) - startOfDay()) / DAY);
  if (diff === 0) return "Aujourd'hui";
  if (diff === 1) return 'Demain';
  if (diff === -1) return 'Hier';
  if (diff > 1 && diff < 7) return fmtDay(t, { weekday: 'long' });
  return fmtDay(t, { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
export function fmtRange(e: { start: number; end: number; allDay?: boolean; ev?: { allDay: boolean } }) {
  if (e.allDay ?? e.ev?.allDay) return sameDay(e.start, e.end) ? 'Toute la journée' : `${fmtDay(e.start, { day: 'numeric', month: 'short' })} → ${fmtDay(e.end, { day: 'numeric', month: 'short' })}`;
  return sameDay(e.start, e.end) ? `${fmtTime(e.start)} – ${fmtTime(e.end)}` : `${fmtDay(e.start, { day: 'numeric', month: 'short' })} ${fmtTime(e.start)} → ${fmtDay(e.end, { day: 'numeric', month: 'short' })} ${fmtTime(e.end)}`;
}
export function fmtDuration(ms: number) {
  const m = Math.round(ms / MIN);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} h`;
}
export function fmtClock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
export const fmtMoney = (n: number) => `${n.toLocaleString('fr-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} CHF`;

/** Valeur pour <input type="datetime-local"> / date / time. */
export const toDateInput = (t: number) => dayKey(t);
export const toTimeInput = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
export function combine(date: string, time: string) {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = (time || '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, h, mi).getTime();
}

/* ---------- Occurrences des événements répétés ---------- */
export interface Occurrence { ev: EventItem; start: number; end: number; key: string }

export function occurrences(ev: EventItem, from: number, to: number, limit = 500): Occurrence[] {
  const dur = ev.end - ev.start;
  const out: Occurrence[] = [];
  const r = ev.recurrence;
  if (!r || r.freq === 'none') {
    if (ev.end >= from && ev.start <= to) out.push({ ev, start: ev.start, end: ev.end, key: `${ev.id}@${ev.start}` });
    return out;
  }
  const step = Math.max(1, r.interval || 1);
  let s = ev.start;
  let i = 0;
  // avance rapide pour les répétitions quotidiennes / hebdomadaires
  if (s + dur < from && (r.freq === 'daily' || r.freq === 'weekly')) {
    const period = (r.freq === 'daily' ? 1 : 7) * step;
    const skip = Math.floor((startOfDay(from) - startOfDay(s)) / DAY / period) - 1;
    if (skip > 0) { s = addDays(s, skip * period); i = skip; }
  }
  while (i < 5000 && out.length < limit) {
    if (r.until && s > endOfDay(r.until)) break;
    if (s > to) break;
    if (s + dur >= from) out.push({ ev, start: s, end: s + dur, key: `${ev.id}@${s}` });
    i++;
    const k = i;
    if (r.freq === 'daily') s = addDays(ev.start, k * step);
    else if (r.freq === 'weekly') s = addDays(ev.start, k * 7 * step);
    else if (r.freq === 'monthly') s = addMonths(ev.start, k * step);
    else s = addMonths(ev.start, k * 12 * step);
  }
  return out;
}

export const FREQ_LABEL: Record<string, string> = { none: 'Jamais', daily: 'Chaque jour', weekly: 'Chaque semaine', monthly: 'Chaque mois', yearly: 'Chaque année' };
export const PRIORITY_LABEL: Record<string, string> = { low: 'Faible', medium: 'Moyenne', high: 'Élevée', urgent: 'Urgente' };
export const PRIORITY_COLOR: Record<string, string> = { low: '#8e8e93', medium: '#2f7ff0', high: '#ee8100', urgent: '#e5484d' };
export const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
export const STATUS_LABEL: Record<string, string> = { planned: 'Prévu', confirmed: 'Confirmé', postponed: 'Reporté', cancelled: 'Annulé', done: 'Terminé' };
export const REMINDER_OPTIONS = [
  { v: 0, label: "À l'heure" }, { v: 5, label: '5 min avant' }, { v: 15, label: '15 min avant' }, { v: 30, label: '30 min avant' },
  { v: 60, label: '1 h avant' }, { v: 1440, label: '1 jour avant' },
];
export function reminderLabel(m: number) {
  const o = REMINDER_OPTIONS.find(x => x.v === m);
  if (o) return o.label;
  if (m % 1440 === 0) return `${m / 1440} jours avant`;
  if (m % 60 === 0) return `${m / 60} h avant`;
  return `${m} min avant`;
}
