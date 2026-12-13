import { useSyncExternalStore } from 'react';
import type { AppData, Attachment, CalendarDef, Category, EventItem, Expense, Goal, Habit, Settings, Task, TimeEntry } from './types';
import { DAY, HOUR, addDays, dayKey, endOfDay, occurrences, startOfDay, uid, type Occurrence } from './dates';
import { clearFiles, deleteFile } from './files';

const KEY = 'agenda-v1';

export const ACCENTS = [
  { name: 'Indigo', v: '#4f5bd5' }, { name: 'Bleu', v: '#2f7ff0' }, { name: 'Vert', v: '#1f9d6b' },
  { name: 'Corail', v: '#ee5130' }, { name: 'Framboise', v: '#d6457a' }, { name: 'Graphite', v: '#55555e' },
];
export const COLORS = ['#4f5bd5', '#2f7ff0', '#14a3b8', '#1f9d6b', '#86b833', '#e5b93a', '#ee8100', '#ee5130', '#d6457a', '#9b59d0', '#8e8e93'];
export const BUDGET_CATEGORIES = ['Alimentation', 'Transport', 'Loisirs', 'Logement', 'Santé', 'Shopping', 'Études', 'Cadeaux', 'Autre'];

function empty(): AppData {
  const perso: CalendarDef = { id: 'perso', name: 'Personnel', color: '#4f5bd5', kind: 'perso', visible: true };
  const pro: CalendarDef = { id: 'pro', name: 'Professionnel', color: '#1f9d6b', kind: 'pro', visible: true };
  return {
    version: 1,
    settings: {
      name: '', theme: 'system', accent: '#4f5bd5', weekStart: 1, timeFormat: '24', dateFormat: 'dmy', canton: 'VD',
      showWeekNumbers: true, showHolidays: true, showSchoolHolidays: true, defaultView: 'month', notifications: false, defaultReminder: 15,
      weather: { name: 'Lausanne', lat: 46.516, lon: 6.633 }, pomodoro: { work: 25, short: 5, long: 15, every: 4 }, budgetMonthly: null,
    },
    calendars: [perso, pro],
    categories: [
      { id: 'travail', name: 'Travail', color: '#1f9d6b' }, { id: 'etudes', name: 'Études', color: '#2f7ff0' },
      { id: 'sport', name: 'Sport', color: '#ee5130' }, { id: 'sante', name: 'Santé', color: '#d6457a' },
      { id: 'famille', name: 'Famille & amis', color: '#e5b93a' }, { id: 'loisirs', name: 'Loisirs', color: '#9b59d0' },
      { id: 'admin', name: 'Administratif', color: '#8e8e93' },
    ],
    events: [], tasks: [], goals: [],
    habits: [
      { id: uid(), name: 'Faire du sport', emoji: '🏃', color: '#ee5130', freq: { type: 'weekly', times: 3 }, log: {}, createdAt: Date.now(), archived: false },
      { id: uid(), name: 'Lire', emoji: '📚', color: '#4f5bd5', freq: { type: 'daily' }, log: {}, createdAt: Date.now(), archived: false },
      { id: uid(), name: "Boire 1,5 l d'eau", emoji: '💧', color: '#14a3b8', freq: { type: 'daily' }, log: {}, createdAt: Date.now(), archived: false },
    ],
    time: [], expenses: [], attachments: [], exams: [], notified: {},
  };
}

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as AppData;
      if (d?.version === 1) {
        const e = empty();
        return { ...e, ...d, settings: { ...e.settings, ...d.settings, weather: { ...e.settings.weather, ...d.settings?.weather }, pomodoro: { ...e.settings.pomodoro, ...d.settings?.pomodoro } } };
      }
    }
  } catch { /* données illisibles */ }
  return empty();
}

let data = load();
const listeners = new Set<() => void>();
let onError: ((m: string) => void) | null = null;
export const onStoreError = (fn: (m: string) => void) => { onError = fn; };
let saveTimer: number | undefined;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); }
    catch { onError?.("Impossible d'enregistrer : stockage plein."); }
  }, 60);
}
window.addEventListener('pagehide', () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* plein */ } });
persist();

export const getData = () => data;
export const useData = () => useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, getData);
export function update(fn: (d: AppData) => void) {
  const draft = structuredClone(data);
  fn(draft);
  data = draft;
  persist();
  listeners.forEach(l => l());
}

/* ---------- Sélecteurs ---------- */
export const categoryOf = (id: string | null, d = data) => d.categories.find(c => c.id === id) ?? null;
export const calendarOf = (id: string, d = data) => d.calendars.find(c => c.id === id) ?? d.calendars[0];
export const eventColor = (e: EventItem, d = data) => e.color ?? categoryOf(e.categoryId, d)?.color ?? calendarOf(e.calendarId, d)?.color ?? '#4f5bd5';

export function visibleEvents(d = data) {
  const vis = new Set(d.calendars.filter(c => c.visible).map(c => c.id));
  return d.events.filter(e => vis.has(e.calendarId) || !d.calendars.some(c => c.id === e.calendarId));
}
export function occurrencesBetween(from: number, to: number, d = data, includeHidden = false): Occurrence[] {
  const list = includeHidden ? d.events : visibleEvents(d);
  return list.flatMap(e => occurrences(e, from, to)).sort((a, b) => a.start - b.start || Number(b.ev.allDay) - Number(a.ev.allDay));
}
export function occurrencesOn(day: number, d = data) { return occurrencesBetween(startOfDay(day), endOfDay(day), d); }

/** Une tâche est en retard si son échéance est passée et qu'elle n'est pas terminée. */
export function taskDueTime(t: Task) {
  if (!t.due) return null;
  const [y, m, dd] = t.due.split('-').map(Number);
  if (t.dueTime) { const [h, mi] = t.dueTime.split(':').map(Number); return new Date(y, m - 1, dd, h, mi).getTime(); }
  return new Date(y, m - 1, dd, 23, 59, 59).getTime();
}
export const isLate = (t: Task, now = Date.now()) => t.status !== 'done' && taskDueTime(t) !== null && taskDueTime(t)! < now;
export const taskStatus = (t: Task) => (isLate(t) ? 'late' : t.status);
export const taskProgress = (t: Task) => (t.status === 'done' ? 100 : t.subtasks.length ? Math.round((t.subtasks.filter(s => s.done).length / t.subtasks.length) * 100) : t.status === 'doing' ? 50 : 0);
export const goalProgress = (g: Goal) => (g.status === 'done' ? 100 : g.steps.length ? Math.round((g.steps.filter(s => s.done).length / g.steps.length) * 100) : g.progress ?? 0);
export const timeSpentOnTask = (taskId: string, d = data) => d.time.filter(x => x.taskId === taskId).reduce((s, x) => s + ((x.end ?? Date.now()) - x.start), 0);

/* ---------- Habitudes ---------- */
export function habitDueOn(h: Habit, t: number) {
  if (h.freq.type === 'days') return h.freq.days.includes(new Date(t).getDay());
  return true;
}
export function habitStreak(h: Habit) {
  let n = 0;
  let t = startOfDay();
  if (h.freq.type === 'weekly') {
    // série de semaines où l'objectif hebdomadaire est atteint
    const ws = (x: number) => { const d = new Date(startOfDay(x)); return addDays(d.getTime(), -((d.getDay() + 6) % 7)); };
    let w = ws(t);
    const count = (s: number) => Array.from({ length: 7 }, (_, i) => h.log[dayKey(addDays(s, i))]).filter(Boolean).length;
    if (count(w) < h.freq.times) w = addDays(w, -7);
    while (count(w) >= h.freq.times && n < 520) { n++; w = addDays(w, -7); }
    return n;
  }
  if (!h.log[dayKey(t)]) t = addDays(t, -1);
  let guard = 0;
  while (guard++ < 2000) {
    if (!habitDueOn(h, t)) { t = addDays(t, -1); continue; }
    if (!h.log[dayKey(t)]) break;
    n++; t = addDays(t, -1);
  }
  return n;
}
export function habitRate(h: Habit, days = 30) {
  let due = 0, done = 0;
  for (let i = 0; i < days; i++) {
    const t = addDays(startOfDay(), -i);
    if (t < startOfDay(h.createdAt)) break;
    if (h.freq.type === 'weekly') { due += h.freq.times / 7; done += h.log[dayKey(t)] ? 1 : 0; continue; }
    if (!habitDueOn(h, t)) continue;
    due++; if (h.log[dayKey(t)]) done++;
  }
  return due ? Math.min(100, Math.round((done / due) * 100)) : 0;
}

/* ---------- Rappels ---------- */
export interface ReminderItem { key: string; at: number; title: string; when: number; kind: 'event' | 'task'; refId: string; detail: string }
export function upcomingReminders(from: number, to: number, d = data): ReminderItem[] {
  const out: ReminderItem[] = [];
  for (const o of occurrencesBetween(from - DAY * 2, to + DAY * 2, d)) {
    if (o.ev.status === 'cancelled') continue;
    for (const m of o.ev.reminders) {
      const at = o.start - m * 60_000;
      if (at >= from && at <= to) out.push({ key: `e:${o.key}:${m}`, at, title: o.ev.title, when: o.start, kind: 'event', refId: o.ev.id, detail: o.ev.location });
    }
  }
  for (const t of d.tasks) {
    const due = taskDueTime(t);
    if (t.status === 'done' || due === null || t.reminder === null) continue;
    const at = due - t.reminder * 60_000;
    if (at >= from && at <= to) out.push({ key: `t:${t.id}:${t.reminder}:${due}`, at, title: t.title, when: due, kind: 'task', refId: t.id, detail: 'Échéance de tâche' });
  }
  return out.sort((a, b) => a.at - b.at);
}

/* ---------- Actions ---------- */
export function newEvent(p: Partial<EventItem> = {}): EventItem {
  const start = p.start ?? (Math.ceil(Date.now() / HOUR) * HOUR);
  return {
    id: uid(), kind: 'event', title: '', description: '', start, end: p.end ?? start + HOUR, allDay: false, location: '', categoryId: null,
    calendarId: data.calendars[0]?.id ?? 'perso', color: null, priority: 'medium', participants: [], contact: '', notes: '', visio: '',
    recurrence: { freq: 'none', interval: 1, until: null }, reminders: data.settings.defaultReminder >= 0 ? [data.settings.defaultReminder] : [], status: 'planned', outdoor: false, budget: null,
    createdAt: Date.now(), updatedAt: Date.now(), ...p,
  };
}
export function newTask(p: Partial<Task> = {}): Task {
  return { id: uid(), title: '', description: '', createdAt: Date.now(), due: null, dueTime: null, priority: 'medium', categoryId: null, status: 'todo', subtasks: [], eventId: null, reminder: null, estimateMin: null, completedAt: null, ...p };
}

export const actions = {
  setSettings(p: Partial<Settings>) { update(d => { d.settings = { ...d.settings, ...p }; }); },

  saveEvent(e: EventItem) { update(d => { e.updatedAt = Date.now(); const i = d.events.findIndex(x => x.id === e.id); if (i >= 0) d.events[i] = e; else d.events.push(e); }); },
  deleteEvent(id: string) {
    const files = data.attachments.filter(a => a.ownerType === 'event' && a.ownerId === id);
    files.forEach(a => { if (a.kind === 'file') deleteFile(a.id).catch(() => {}); });
    update(d => {
      d.events = d.events.filter(e => e.id !== id);
      d.attachments = d.attachments.filter(a => !(a.ownerType === 'event' && a.ownerId === id));
      d.tasks.forEach(t => { if (t.eventId === id) t.eventId = null; });
      d.expenses.forEach(x => { if (x.eventId === id) x.eventId = null; });
    });
  },
  duplicateEvent(id: string): EventItem | null {
    const e = data.events.find(x => x.id === id);
    if (!e) return null;
    const copy = { ...structuredClone(e), id: uid(), title: `${e.title} (copie)`, createdAt: Date.now(), updatedAt: Date.now() };
    update(d => { d.events.push(copy); });
    return copy;
  },
  /** Déplace un événement (toute la série s'il est répété) du décalage donné. */
  moveEvent(id: string, delta: number) {
    update(d => { const e = d.events.find(x => x.id === id); if (e) { e.start += delta; e.end += delta; e.updatedAt = Date.now(); } });
  },
  setEventStatus(id: string, status: EventItem['status']) { update(d => { const e = d.events.find(x => x.id === id); if (e) e.status = status; }); },

  saveTask(t: Task) { update(d => { const i = d.tasks.findIndex(x => x.id === t.id); if (i >= 0) d.tasks[i] = t; else d.tasks.push(t); }); },
  toggleTask(id: string) {
    update(d => { const t = d.tasks.find(x => x.id === id); if (!t) return; const done = t.status !== 'done'; t.status = done ? 'done' : 'todo'; t.completedAt = done ? Date.now() : null; if (done) t.subtasks.forEach(s => { s.done = true; }); });
  },
  toggleSubtask(taskId: string, subId: string) {
    update(d => {
      const t = d.tasks.find(x => x.id === taskId); if (!t) return;
      const s = t.subtasks.find(x => x.id === subId); if (s) s.done = !s.done;
      if (t.subtasks.length && t.subtasks.every(x => x.done)) { t.status = 'done'; t.completedAt = Date.now(); }
      else if (t.status === 'done') { t.status = 'doing'; t.completedAt = null; }
      else if (t.subtasks.some(x => x.done) && t.status === 'todo') t.status = 'doing';
    });
  },
  deleteTask(id: string) {
    data.attachments.filter(a => a.ownerType === 'task' && a.ownerId === id && a.kind === 'file').forEach(a => deleteFile(a.id).catch(() => {}));
    update(d => {
      d.tasks = d.tasks.filter(t => t.id !== id);
      d.attachments = d.attachments.filter(a => !(a.ownerType === 'task' && a.ownerId === id));
      d.time.forEach(x => { if (x.taskId === id) x.taskId = null; });
    });
  },

  saveGoal(g: Goal) { update(d => { const i = d.goals.findIndex(x => x.id === g.id); if (i >= 0) d.goals[i] = g; else d.goals.push(g); }); },
  toggleGoalStep(goalId: string, stepId: string) {
    update(d => {
      const g = d.goals.find(x => x.id === goalId); if (!g) return;
      const s = g.steps.find(x => x.id === stepId); if (s) s.done = !s.done;
      if (g.steps.length && g.steps.every(x => x.done)) { g.status = 'done'; g.completedAt = Date.now(); }
      else if (g.status === 'done') { g.status = 'active'; g.completedAt = null; }
    });
  },
  deleteGoal(id: string) { update(d => { d.goals = d.goals.filter(g => g.id !== id); }); },

  saveHabit(h: Habit) { update(d => { const i = d.habits.findIndex(x => x.id === h.id); if (i >= 0) d.habits[i] = h; else d.habits.push(h); }); },
  toggleHabit(id: string, day: string) { update(d => { const h = d.habits.find(x => x.id === id); if (!h) return; if (h.log[day]) delete h.log[day]; else h.log[day] = true; }); },
  deleteHabit(id: string) { update(d => { d.habits = d.habits.filter(h => h.id !== id); }); },

  startTimer(p: Partial<TimeEntry>) {
    update(d => {
      d.time.forEach(x => { if (x.end === null && x.source === 'suivi') x.end = Date.now(); });
      d.time.push({ id: uid(), label: p.label || 'Activité', categoryId: p.categoryId ?? null, taskId: p.taskId ?? null, start: Date.now(), end: null, source: 'suivi' });
    });
  },
  stopTimer() { update(d => { d.time.forEach(x => { if (x.end === null) x.end = Date.now(); }); }); },
  addTimeEntry(e: Omit<TimeEntry, 'id'>) { update(d => { d.time.push({ ...e, id: uid() }); }); },
  deleteTimeEntry(id: string) { update(d => { d.time = d.time.filter(x => x.id !== id); }); },

  saveExpense(x: Expense) { update(d => { const i = d.expenses.findIndex(y => y.id === x.id); if (i >= 0) d.expenses[i] = x; else d.expenses.push(x); }); },
  deleteExpense(id: string) { update(d => { d.expenses = d.expenses.filter(x => x.id !== id); }); },

  addAttachment(a: Attachment) { update(d => { d.attachments.push(a); }); },
  deleteAttachment(id: string) {
    const a = data.attachments.find(x => x.id === id);
    if (a?.kind === 'file') deleteFile(id).catch(() => {});
    update(d => { d.attachments = d.attachments.filter(x => x.id !== id); });
  },

  saveCalendar(c: CalendarDef) { update(d => { const i = d.calendars.findIndex(x => x.id === c.id); if (i >= 0) d.calendars[i] = c; else d.calendars.push(c); }); },
  deleteCalendar(id: string) {
    update(d => {
      if (d.calendars.length <= 1) return;
      const fallback = d.calendars.find(c => c.id !== id)!.id;
      d.calendars = d.calendars.filter(c => c.id !== id);
      d.events.forEach(e => { if (e.calendarId === id) e.calendarId = fallback; });
    });
  },
  saveCategory(c: Category) { update(d => { const i = d.categories.findIndex(x => x.id === c.id); if (i >= 0) d.categories[i] = c; else d.categories.push(c); }); },
  deleteCategory(id: string) {
    update(d => {
      d.categories = d.categories.filter(c => c.id !== id);
      d.events.forEach(e => { if (e.categoryId === id) e.categoryId = null; });
      d.tasks.forEach(t => { if (t.categoryId === id) t.categoryId = null; });
      d.time.forEach(t => { if (t.categoryId === id) t.categoryId = null; });
    });
  },
  importEvents(list: EventItem[]) { update(d => { d.events.push(...list); }); },
  markNotified(key: string) { update(d => { d.notified[key] = Date.now(); const cut = Date.now() - 30 * DAY; for (const k in d.notified) if (d.notified[k] < cut) delete d.notified[k]; }); },

  async resetAll() { await clearFiles().catch(() => {}); update(d => { Object.assign(d, empty()); }); },
};

export function exportJson() { return JSON.stringify(data, null, 2); }
export function importJson(text: string) {
  const d = JSON.parse(text) as AppData;
  if (d?.version !== 1 || !Array.isArray(d.events)) throw new Error('Fichier non reconnu');
  const e = empty();
  update(x => { Object.assign(x, { ...e, ...d, settings: { ...e.settings, ...d.settings } }); });
}
