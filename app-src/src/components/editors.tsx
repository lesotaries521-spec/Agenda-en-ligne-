import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Trash2, Plus, X, MapPin, Video, Copy, Share2, Pencil, Users, Repeat, Bell, Wallet, CloudSun, ListTodo, Phone } from 'lucide-react';
import { BUDGET_CATEGORIES, actions, calendarOf, categoryOf, eventColor, getData, newEvent, newTask, taskProgress, useData } from '../lib/store';
import { DAY, FREQ_LABEL, MIN, PRIORITY_LABEL, REMINDER_OPTIONS, STATUS_LABEL, combine, dayKey, fmtDay, fmtMoney, fmtRange, fmtTime, reminderLabel, startOfDay, toDateInput, toTimeInput, uid } from '../lib/dates';
import { toICS } from '../lib/ics';
import { shareOrDownload } from '../lib/files';
import { useWeather, wmo } from '../lib/weather';
import type { EventItem, EventStatus, Expense, Freq, Goal, GoalPeriod, Habit, Participant, Task, TaskStatus } from '../lib/types';
import { Button, Chip, Segmented, Sheet, Toggle, confirm, cx, inputCls, toast } from './ui';
import { AttachmentsEditor, AttachmentRow, ColorPicker, Field, FormRow, Group, Pill, PriorityDot, PriorityPicker, ProgressBar, SubItemsEditor, pillInput, plainInput } from './shared';

/* ---------- Ouverture des éditeurs depuis n'importe quel écran ---------- */
type EditorState =
  | { type: 'event'; ev: EventItem; isNew: boolean }
  | { type: 'view'; id: string; occStart: number | null }
  | { type: 'task'; task: Task; isNew: boolean }
  | { type: 'goal'; goal: Goal; isNew: boolean }
  | { type: 'habit'; habit: Habit; isNew: boolean }
  | { type: 'expense'; exp: Expense; isNew: boolean }
  | null;
let state: EditorState = null;
const ls = new Set<() => void>();
const set = (s: EditorState) => { state = s; ls.forEach(l => l()); };
const close = () => set(null);

export const editors = {
  newEvent(p: Partial<EventItem> = {}) { set({ type: 'event', ev: newEvent(p), isNew: true }); },
  editEvent(id: string) { const e = getData().events.find(x => x.id === id); if (e) set({ type: 'event', ev: structuredClone(e), isNew: false }); },
  viewEvent(id: string, occStart: number | null = null) { set({ type: 'view', id, occStart }); },
  newTask(p: Partial<Task> = {}) { set({ type: 'task', task: newTask(p), isNew: true }); },
  editTask(id: string) { const t = getData().tasks.find(x => x.id === id); if (t) set({ type: 'task', task: structuredClone(t), isNew: false }); },
  newGoal(p: Partial<Goal> = {}) {
    set({ type: 'goal', isNew: true, goal: { id: uid(), title: '', description: '', period: 'week', start: dayKey(), deadline: null, priority: 'medium', steps: [], progress: null, status: 'active', createdAt: Date.now(), completedAt: null, ...p } });
  },
  editGoal(id: string) { const g = getData().goals.find(x => x.id === id); if (g) set({ type: 'goal', goal: structuredClone(g), isNew: false }); },
  newHabit() { set({ type: 'habit', isNew: true, habit: { id: uid(), name: '', emoji: '✨', color: '#4f5bd5', freq: { type: 'daily' }, log: {}, createdAt: Date.now(), archived: false } }); },
  editHabit(id: string) { const h = getData().habits.find(x => x.id === id); if (h) set({ type: 'habit', habit: structuredClone(h), isNew: false }); },
  newExpense(p: Partial<Expense> = {}) { set({ type: 'expense', isNew: true, exp: { id: uid(), title: '', amount: 0, category: 'Autre', date: dayKey(), kind: 'actual', eventId: null, note: '', createdAt: Date.now(), ...p } }); },
  editExpense(id: string) { const x = getData().expenses.find(y => y.id === id); if (x) set({ type: 'expense', exp: structuredClone(x), isNew: false }); },
};

export function EditorHost() {
  const s = useSyncExternalStore(l => { ls.add(l); return () => ls.delete(l); }, () => state);
  return (
    <>
      <EventEditor s={s?.type === 'event' ? s : null} />
      <EventView s={s?.type === 'view' ? s : null} />
      <TaskEditor s={s?.type === 'task' ? s : null} />
      <GoalEditor s={s?.type === 'goal' ? s : null} />
      <HabitEditor s={s?.type === 'habit' ? s : null} />
      <ExpenseEditor s={s?.type === 'expense' ? s : null} />
    </>
  );
}

const sel = 'max-w-[60%] appearance-none bg-transparent text-right t-body text-label-2 outline-none';
function DateTimeRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 pl-4">
      <div className="row-inner flex min-h-[52px] flex-1 items-center gap-3 py-2 pr-3">
        <span className="w-[52px] shrink-0 t-body">{label}</span>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-2">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Événement / rendez-vous ---------- */
function EventEditor({ s }: { s: { ev: EventItem; isNew: boolean } | null }) {
  const d = useData();
  const [e, setE] = useState<EventItem | null>(null);
  const [customRem, setCustomRem] = useState('');
  useEffect(() => { setE(s ? structuredClone(s.ev) : null); }, [s]);
  if (!s || !e) return <Sheet open={false} onClose={close} title="">{null}</Sheet>;
  const up = (p: Partial<EventItem>) => setE({ ...e, ...p });
  const sd = toDateInput(e.start), st = toTimeInput(e.start), ed = toDateInput(e.end), et = toTimeInput(e.end);

  function setStart(date: string, time: string) {
    const ns = e!.allDay ? combine(date, '00:00') : combine(date, time);
    up({ start: ns, end: ns + Math.max(e!.allDay ? 0 : 15 * MIN, e!.end - e!.start) });
  }
  function save() {
    if (!e!.title.trim()) return toast('Ajoute un titre', 'error');
    if (e!.end < e!.start) return toast('La fin doit être après le début', 'error');
    actions.saveEvent({ ...e!, title: e!.title.trim(), participants: e!.participants.filter(p => p.name || p.email || p.phone) });
    toast(s!.isNew ? (e!.kind === 'appointment' ? 'Rendez-vous ajouté' : 'Événement ajouté') : 'Modifications enregistrées');
    close();
  }
  async function cancel() {
    if (s!.isNew) getData().attachments.filter(a => a.ownerId === e!.id).forEach(a => actions.deleteAttachment(a.id));
    close();
  }
  async function remove() {
    if (await confirm({ title: `Supprimer « ${e!.title || 'cet événement'} » ?`, message: e!.recurrence.freq !== 'none' ? 'Toutes les répétitions seront supprimées.' : 'Action irréversible.', confirmLabel: 'Supprimer', destructive: true })) {
      actions.deleteEvent(e!.id); toast('Supprimé'); close();
    }
  }
  const toggleRem = (m: number) => up({ reminders: e.reminders.includes(m) ? e.reminders.filter(x => x !== m) : [...e.reminders, m].sort((a, b) => a - b) });
  const setP = (i: number, p: Partial<Participant>) => up({ participants: e.participants.map((x, j) => (j === i ? { ...x, ...p } : x)) });

  return (
    <Sheet open onClose={cancel} title={s.isNew ? (e.kind === 'appointment' ? 'Nouveau rendez-vous' : 'Nouvel événement') : 'Modifier'} action={save} actionLabel={s.isNew ? 'Ajouter' : 'OK'} full>
      <div className="space-y-5 pb-6">
        <Segmented value={e.kind} onChange={k => up({ kind: k })} options={[{ value: 'event', label: 'Événement' }, { value: 'appointment', label: 'Rendez-vous' }]} />
        <input className={cx(inputCls, '!bg-surface t-headline')} placeholder="Titre" value={e.title} onChange={x => up({ title: x.target.value })} autoFocus={s.isNew} />

        <Group>
          <FormRow label="Journée entière"><Toggle checked={e.allDay} onChange={v => up(v ? { allDay: true, start: startOfDay(e.start), end: startOfDay(e.end) } : { allDay: false, start: combine(sd, '09:00'), end: combine(ed < sd ? sd : ed, '10:00') })} label="Journée entière" /></FormRow>
          <DateTimeRow label="Début">
            <input type="date" className={cx(pillInput, 'w-full min-w-0')} value={sd} onChange={x => x.target.value && setStart(x.target.value, st)} />
            {!e.allDay && <input type="time" className={cx(pillInput, 'w-[106px]')} value={st} onChange={x => x.target.value && setStart(sd, x.target.value)} />}
          </DateTimeRow>
          <DateTimeRow label="Fin">
            <input type="date" className={cx(pillInput, 'w-full min-w-0')} value={ed} onChange={x => x.target.value && up({ end: e.allDay ? combine(x.target.value, '00:00') : combine(x.target.value, et) })} />
            {!e.allDay && <input type="time" className={cx(pillInput, 'w-[106px]')} value={et} onChange={x => x.target.value && up({ end: combine(ed, x.target.value) })} />}
          </DateTimeRow>
        </Group>

        <Group>
          <FormRow label={<span className="flex items-center gap-2"><Repeat size={17} className="text-label-2" />Répétition</span>}>
            <select className={sel} value={e.recurrence.freq} onChange={x => up({ recurrence: { ...e.recurrence, freq: x.target.value as Freq } })}>
              {Object.entries(FREQ_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </FormRow>
          {e.recurrence.freq !== 'none' && (
            <>
              <FormRow label="Tous les">
                <input type="number" min={1} max={99} className={cx(pillInput, 'w-16 text-center')} value={e.recurrence.interval} onChange={x => up({ recurrence: { ...e.recurrence, interval: Math.max(1, +x.target.value || 1) } })} />
                <span className="t-body text-label-2">{{ daily: 'jour(s)', weekly: 'semaine(s)', monthly: 'mois', yearly: 'an(s)' }[e.recurrence.freq as 'daily']}</span>
              </FormRow>
              <FormRow label="Jusqu'au">
                <input type="date" className={pillInput} value={e.recurrence.until ? toDateInput(e.recurrence.until) : ''} onChange={x => up({ recurrence: { ...e.recurrence, until: x.target.value ? combine(x.target.value, '00:00') : null } })} />
                {e.recurrence.until && <button type="button" onClick={() => up({ recurrence: { ...e.recurrence, until: null } })} className="text-label-3"><X size={16} /></button>}
              </FormRow>
            </>
          )}
        </Group>

        <Field label="Rappels">
          <div className="flex flex-wrap gap-2">
            {REMINDER_OPTIONS.map(o => <Chip key={o.v} active={e.reminders.includes(o.v)} onClick={() => toggleRem(o.v)}>{o.label}</Chip>)}
            {e.reminders.filter(m => !REMINDER_OPTIONS.some(o => o.v === m)).map(m => <Chip key={m} active onClick={() => toggleRem(m)}>{reminderLabel(m)} ✕</Chip>)}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <input type="number" min={1} placeholder="Délai personnalisé (min)" className={cx(inputCls, '!py-2')} value={customRem} onChange={x => setCustomRem(x.target.value)} />
            <Button size="sm" variant="tinted" type="button" disabled={!(+customRem > 0)} onClick={() => { toggleRem(Math.round(+customRem)); setCustomRem(''); }}>Ajouter</Button>
          </div>
        </Field>

        <Group>
          <FormRow label={<MapPin size={18} className="text-label-2" />}><input className={plainInput} placeholder="Lieu ou adresse" value={e.location} onChange={x => up({ location: x.target.value })} /></FormRow>
          <FormRow label={<Video size={18} className="text-label-2" />}><input className={plainInput} placeholder="Lien de visioconférence" inputMode="url" value={e.visio} onChange={x => up({ visio: x.target.value })} /></FormRow>
          <FormRow label="Agenda">
            <select className={sel} value={e.calendarId} onChange={x => up({ calendarId: x.target.value })}>
              {d.calendars.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </FormRow>
          <FormRow label="Catégorie">
            <select className={sel} value={e.categoryId ?? ''} onChange={x => up({ categoryId: x.target.value || null })}>
              <option value="">Aucune</option>
              {d.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </FormRow>
          <FormRow label="Statut">
            <select className={sel} value={e.status} onChange={x => up({ status: x.target.value as EventStatus })}>
              {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </FormRow>
          <FormRow label={<span className="flex items-center gap-2"><CloudSun size={17} className="text-label-2" />Activité extérieure</span>}><Toggle checked={e.outdoor} onChange={v => up({ outdoor: v })} label="Activité extérieure" /></FormRow>
        </Group>

        <Field label="Priorité"><PriorityPicker value={e.priority} onChange={p => up({ priority: p })} /></Field>
        <Field label="Couleur" hint="A = couleur de la catégorie ou de l'agenda"><ColorPicker value={e.color} onChange={c => up({ color: c })} allowAuto /></Field>

        <Field label="Participants">
          <div className="space-y-2">
            {e.participants.map((p, i) => (
              <div key={i} className="rounded-[14px] bg-surface p-3">
                <div className="mb-2 flex items-center gap-2">
                  <input className={cx(inputCls, '!py-2')} placeholder="Nom" value={p.name} onChange={x => setP(i, { name: x.target.value })} />
                  <button type="button" onClick={() => up({ participants: e.participants.filter((_, j) => j !== i) })} className="p-1 text-label-3" aria-label="Retirer"><X size={18} /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input className={cx(inputCls, '!py-2')} placeholder="E-mail" inputMode="email" value={p.email} onChange={x => setP(i, { email: x.target.value })} />
                  <input className={cx(inputCls, '!py-2')} placeholder="Téléphone" inputMode="tel" value={p.phone} onChange={x => setP(i, { phone: x.target.value })} />
                </div>
              </div>
            ))}
            <Button type="button" variant="tinted" size="md" className="w-full" onClick={() => up({ participants: [...e.participants, { name: '', email: '', phone: '' }] })}><Plus size={17} /> Ajouter un participant</Button>
          </div>
        </Field>

        <Field label="Coordonnées de contact"><input className={cx(inputCls, '!bg-surface')} placeholder="Ex. cabinet, téléphone, adresse e-mail" value={e.contact} onChange={x => up({ contact: x.target.value })} /></Field>
        <Field label="Description"><textarea className={cx(inputCls, '!bg-surface min-h-24 resize-none')} value={e.description} onChange={x => up({ description: x.target.value })} /></Field>
        <Field label="Notes"><textarea className={cx(inputCls, '!bg-surface min-h-20 resize-none')} value={e.notes} onChange={x => up({ notes: x.target.value })} /></Field>
        <Field label="Budget prévu (CHF)"><input type="number" min={0} step="0.05" className={cx(inputCls, '!bg-surface')} placeholder="Facultatif" value={e.budget ?? ''} onChange={x => up({ budget: x.target.value ? +x.target.value : null })} /></Field>
        <Field label="Documents et pièces jointes"><AttachmentsEditor ownerType="event" ownerId={e.id} /></Field>

        {!s.isNew && <Button type="button" variant="destructive" className="w-full" onClick={remove}><Trash2 size={17} /> Supprimer</Button>}
      </div>
    </Sheet>
  );
}

function EventView({ s }: { s: { id: string; occStart: number | null } | null }) {
  const d = useData();
  const e = s ? d.events.find(x => x.id === s.id) : null;
  const { w } = useWeather(d.settings.weather.lat, d.settings.weather.lon);
  if (!s || !e) return <Sheet open={false} onClose={close} title="">{null}</Sheet>;
  const start = s.occStart ?? e.start;
  const occ = { start, end: start + (e.end - e.start), allDay: e.allDay };
  const color = eventColor(e, d);
  const cat = categoryOf(e.categoryId, d), cal = calendarOf(e.calendarId, d);
  const tasks = d.tasks.filter(t => t.eventId === e.id);
  const spent = d.expenses.filter(x => x.eventId === e.id && x.kind === 'actual').reduce((a, x) => a + x.amount, 0);
  const files = d.attachments.filter(a => a.ownerType === 'event' && a.ownerId === e.id);
  const fc = e.outdoor && w ? w.days.find(x => x.date === dayKey(start)) : null;

  async function remove() {
    if (await confirm({ title: `Supprimer « ${e!.title} » ?`, message: e!.recurrence.freq !== 'none' ? 'Toutes les répétitions seront supprimées.' : 'Action irréversible.', confirmLabel: 'Supprimer', destructive: true })) {
      actions.deleteEvent(e!.id); toast('Supprimé'); close();
    }
  }
  function share() { shareOrDownload(`${e!.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'evenement'}.ics`, toICS([e!]), 'text/calendar'); }

  return (
    <Sheet open onClose={close} cancelLabel="Fermer" title={e.kind === 'appointment' ? 'Rendez-vous' : 'Événement'} action={() => editors.editEvent(e.id)} actionLabel="Modifier">
      <div className="space-y-4 pb-6">
        <div className="flex gap-3">
          <span className="mt-1 w-1.5 shrink-0 self-stretch rounded-full" style={{ background: color }} />
          <div className="min-w-0">
            <h2 className={cx('t-title', e.status === 'cancelled' && 'line-through opacity-60')}>{e.title}</h2>
            <p className="t-sub text-label-2">{fmtDay(occ.start)}</p>
            <p className="t-sub text-label-2">{fmtRange(occ)}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Pill color={color}>{STATUS_LABEL[e.status]}</Pill>
              <Pill color={cal.color}>{cal.name}</Pill>
              {cat && <Pill color={cat.color}>{cat.name}</Pill>}
              <Pill className="bg-fill text-label-2"><PriorityDot p={e.priority} /> {PRIORITY_LABEL[e.priority]}</Pill>
            </div>
          </div>
        </div>

        <Segmented value={e.status} onChange={st => actions.setEventStatus(e.id, st)} options={(['planned', 'confirmed', 'postponed', 'done', 'cancelled'] as EventStatus[]).map(k => ({ value: k, label: k === 'done' ? 'Fait' : STATUS_LABEL[k] }))} />

        <Group>
          {e.recurrence.freq !== 'none' && <Info icon={<Repeat size={17} />} text={`${FREQ_LABEL[e.recurrence.freq]}${e.recurrence.interval > 1 ? ` (tous les ${e.recurrence.interval})` : ''}${e.recurrence.until ? ` jusqu'au ${fmtDay(e.recurrence.until, { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}`} />}
          {e.reminders.length > 0 && <Info icon={<Bell size={17} />} text={e.reminders.map(reminderLabel).join(' · ')} />}
          {e.location && <a href={`https://maps.apple.com/?q=${encodeURIComponent(e.location)}`} target="_blank" rel="noopener"><Info icon={<MapPin size={17} />} text={e.location} link /></a>}
          {e.visio && <a href={/^https?:/.test(e.visio) ? e.visio : `https://${e.visio}`} target="_blank" rel="noopener"><Info icon={<Video size={17} />} text="Rejoindre la visioconférence" link /></a>}
          {e.contact && <Info icon={<Phone size={17} />} text={e.contact} />}
          {fc && <Info icon={<CloudSun size={17} />} text={`${wmo(fc.code)[1]} ${wmo(fc.code)[0]} · ${Math.round(fc.min)}° / ${Math.round(fc.max)}° · pluie ${fc.rainProb}%`} />}
          {e.outdoor && !fc && <Info icon={<CloudSun size={17} />} text="Prévisions disponibles 10 jours avant" />}
          {(e.budget !== null || spent > 0) && <Info icon={<Wallet size={17} />} text={`Dépensé ${fmtMoney(spent)}${e.budget !== null ? ` sur ${fmtMoney(e.budget)}` : ''}`} />}
        </Group>

        {e.participants.length > 0 && (
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2"><Users size={14} /> Participants</p>
            <Group>{e.participants.map((p, i) => (
              <div key={i} className="pl-4"><div className="row-inner flex min-h-[50px] items-center gap-2 py-2 pr-4">
                <div className="min-w-0 flex-1"><p className="truncate t-body">{p.name || p.email}</p><p className="truncate t-foot text-label-2">{[p.email, p.phone].filter(Boolean).join(' · ')}</p></div>
                {p.email && <a href={`mailto:${p.email}?subject=${encodeURIComponent(e.title)}&body=${encodeURIComponent(`${fmtDay(occ.start)} · ${fmtRange(occ)}${e.location ? `\n${e.location}` : ''}${e.visio ? `\n${e.visio}` : ''}`)}`} className="t-sub text-accent">Inviter</a>}
              </div></div>
            ))}</Group>
          </div>
        )}

        {(e.description || e.notes) && (
          <div className="space-y-2 rounded-[14px] bg-surface p-4">
            {e.description && <p className="whitespace-pre-wrap t-body">{e.description}</p>}
            {e.notes && <p className="whitespace-pre-wrap t-sub text-label-2">{e.notes}</p>}
          </div>
        )}

        {tasks.length > 0 && (
          <div>
            <p className="mb-1.5 flex items-center gap-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2"><ListTodo size={14} /> Tâches liées</p>
            <Group>{tasks.map(t => (
              <button key={t.id} onClick={() => editors.editTask(t.id)} className="w-full pl-4 text-left"><div className="row-inner min-h-[48px] py-2 pr-4">
                <p className={cx('t-body', t.status === 'done' && 'text-label-2 line-through')}>{t.title}</p><ProgressBar value={taskProgress(t)} className="mt-1.5" />
              </div></button>
            ))}</Group>
          </div>
        )}

        {files.length > 0 && <Group>{files.map(a => <AttachmentRow key={a.id} a={a} />)}</Group>}

        <div className="grid grid-cols-3 gap-2">
          <Button variant="gray" size="md" onClick={() => { const c = actions.duplicateEvent(e.id); if (c) { toast('Dupliqué'); editors.editEvent(c.id); } }}><Copy size={16} /> Dupliquer</Button>
          <Button variant="gray" size="md" onClick={share}><Share2 size={16} /> Partager</Button>
          <Button variant="destructive" size="md" onClick={remove}><Trash2 size={16} /></Button>
        </div>
        <Button variant="tinted" size="md" className="w-full" onClick={() => editors.newTask({ eventId: e.id, due: dayKey(start), title: '' })}><Plus size={16} /> Ajouter une tâche liée</Button>
        <button onClick={() => editors.editEvent(e.id)} className="mx-auto flex items-center gap-1.5 t-sub text-accent"><Pencil size={15} /> Modifier ou déplacer</button>
      </div>
    </Sheet>
  );
}

function Info({ icon, text, link }: { icon: ReactNode; text: string; link?: boolean }) {
  return (
    <div className="flex items-center gap-3 pl-4">
      <span className="text-label-2">{icon}</span>
      <div className="row-inner flex min-h-[46px] flex-1 items-center py-2 pr-4"><span className={cx('t-body', link && 'text-accent')}>{text}</span></div>
    </div>
  );
}

/* ---------- Tâche ---------- */
function TaskEditor({ s }: { s: { task: Task; isNew: boolean } | null }) {
  const d = useData();
  const [t, setT] = useState<Task | null>(null);
  useEffect(() => { setT(s ? structuredClone(s.task) : null); }, [s]);
  if (!s || !t) return <Sheet open={false} onClose={close} title="">{null}</Sheet>;
  const up = (p: Partial<Task>) => setT({ ...t, ...p });
  const upcoming = d.events.filter(e => e.end >= Date.now() - 30 * DAY).sort((a, b) => a.start - b.start).slice(0, 60);

  function save() {
    if (!t!.title.trim()) return toast('Ajoute un titre', 'error');
    const done = t!.status === 'done';
    actions.saveTask({ ...t!, title: t!.title.trim(), completedAt: done ? t!.completedAt ?? Date.now() : null });
    toast(s!.isNew ? 'Tâche ajoutée' : 'Tâche enregistrée'); close();
  }
  async function cancel() { if (s!.isNew) getData().attachments.filter(a => a.ownerId === t!.id).forEach(a => actions.deleteAttachment(a.id)); close(); }
  async function remove() { if (await confirm({ title: 'Supprimer cette tâche ?', confirmLabel: 'Supprimer', destructive: true })) { actions.deleteTask(t!.id); toast('Tâche supprimée'); close(); } }

  return (
    <Sheet open onClose={cancel} title={s.isNew ? 'Nouvelle tâche' : 'Modifier la tâche'} action={save} actionLabel={s.isNew ? 'Ajouter' : 'OK'} full>
      <div className="space-y-5 pb-6">
        <input className={cx(inputCls, '!bg-surface t-headline')} placeholder="Que faut-il faire ?" value={t.title} onChange={x => up({ title: x.target.value })} autoFocus={s.isNew} />
        <Segmented value={t.status} onChange={st => up({ status: st as TaskStatus })} options={[{ value: 'todo', label: 'À faire' }, { value: 'doing', label: 'En cours' }, { value: 'done', label: 'Terminé' }]} />
        <Group>
          <DateTimeRow label="Pour le">
            <input type="date" className={cx(pillInput, 'w-full min-w-0')} value={t.due ?? ''} onChange={x => up({ due: x.target.value || null, dueTime: x.target.value ? t.dueTime : null })} />
            {t.due && <input type="time" className={cx(pillInput, 'w-[106px]')} value={t.dueTime ?? ''} onChange={x => up({ dueTime: x.target.value || null })} />}
          </DateTimeRow>
          <FormRow label={<span className="flex items-center gap-2"><Bell size={17} className="text-label-2" />Rappel</span>}>
            <select className={sel} value={t.reminder ?? ''} disabled={!t.due} onChange={x => up({ reminder: x.target.value === '' ? null : +x.target.value })}>
              <option value="">Aucun</option>
              {REMINDER_OPTIONS.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}
              <option value={2880}>2 jours avant</option>
            </select>
          </FormRow>
          <FormRow label="Catégorie">
            <select className={sel} value={t.categoryId ?? ''} onChange={x => up({ categoryId: x.target.value || null })}>
              <option value="">Aucune</option>
              {d.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </FormRow>
          <FormRow label="Attribuée à">
            <input className={plainInput} placeholder="Moi" value={t.assignee ?? ''} onChange={x => up({ assignee: x.target.value || undefined })} />
          </FormRow>
          <FormRow label="Temps estimé">
            <input type="number" min={0} step={5} className={cx(pillInput, 'w-20 text-center')} placeholder="—" value={t.estimateMin ?? ''} onChange={x => up({ estimateMin: x.target.value ? +x.target.value : null })} />
            <span className="t-body text-label-2">min</span>
          </FormRow>
          <FormRow label="Événement lié">
            <select className={sel} value={t.eventId ?? ''} onChange={x => up({ eventId: x.target.value || null })}>
              <option value="">Aucun</option>
              {upcoming.map(e => <option key={e.id} value={e.id}>{e.title} · {fmtDay(e.start, { day: 'numeric', month: 'short' })}</option>)}
            </select>
          </FormRow>
        </Group>
        <Field label="Priorité"><PriorityPicker value={t.priority} onChange={p => up({ priority: p })} /></Field>
        <Field label={`Sous-tâches${t.subtasks.length ? ` · ${t.subtasks.filter(x => x.done).length}/${t.subtasks.length}` : ''}`}>
          <SubItemsEditor items={t.subtasks} onChange={x => up({ subtasks: x })} placeholder="Ajouter une étape" />
        </Field>
        <Field label="Description"><textarea className={cx(inputCls, '!bg-surface min-h-24 resize-none')} value={t.description} onChange={x => up({ description: x.target.value })} /></Field>
        <Field label="Pièces jointes"><AttachmentsEditor ownerType="task" ownerId={t.id} /></Field>
        {!s.isNew && <p className="px-1 t-foot text-label-2">Créée le {fmtDay(t.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })} à {fmtTime(t.createdAt)}</p>}
        {!s.isNew && <Button type="button" variant="destructive" className="w-full" onClick={remove}><Trash2 size={17} /> Supprimer la tâche</Button>}
      </div>
    </Sheet>
  );
}

/* ---------- Objectif ---------- */
function GoalEditor({ s }: { s: { goal: Goal; isNew: boolean } | null }) {
  const [g, setG] = useState<Goal | null>(null);
  useEffect(() => { setG(s ? structuredClone(s.goal) : null); }, [s]);
  if (!s || !g) return <Sheet open={false} onClose={close} title="">{null}</Sheet>;
  const up = (p: Partial<Goal>) => setG({ ...g, ...p });
  function save() {
    if (!g!.title.trim()) return toast('Ajoute un titre', 'error');
    actions.saveGoal({ ...g!, title: g!.title.trim(), completedAt: g!.status === 'done' ? g!.completedAt ?? Date.now() : null });
    toast(s!.isNew ? 'Objectif ajouté' : 'Objectif enregistré'); close();
  }
  async function remove() { if (await confirm({ title: 'Supprimer cet objectif ?', confirmLabel: 'Supprimer', destructive: true })) { actions.deleteGoal(g!.id); close(); } }
  return (
    <Sheet open onClose={close} title={s.isNew ? 'Nouvel objectif' : "Modifier l'objectif"} action={save} actionLabel={s.isNew ? 'Ajouter' : 'OK'} full>
      <div className="space-y-5 pb-6">
        <input className={cx(inputCls, '!bg-surface t-headline')} placeholder="Ex. Réviser 3 chapitres" value={g.title} onChange={x => up({ title: x.target.value })} autoFocus={s.isNew} />
        <Segmented value={g.period} onChange={p => up({ period: p as GoalPeriod })} options={[{ value: 'day', label: 'Jour' }, { value: 'week', label: 'Semaine' }, { value: 'month', label: 'Mois' }, { value: 'year', label: 'Année' }]} />
        <Group>
          <FormRow label="Début"><input type="date" className={pillInput} value={g.start} onChange={x => up({ start: x.target.value || g.start })} /></FormRow>
          <FormRow label="Date limite"><input type="date" className={pillInput} value={g.deadline ?? ''} onChange={x => up({ deadline: x.target.value || null })} /></FormRow>
          <FormRow label="Statut">
            <select className={sel} value={g.status} onChange={x => up({ status: x.target.value as Goal['status'] })}>
              <option value="active">En cours</option><option value="done">Atteint</option><option value="abandoned">Abandonné</option>
            </select>
          </FormRow>
        </Group>
        <Field label="Priorité"><PriorityPicker value={g.priority} onChange={p => up({ priority: p })} /></Field>
        <Field label="Étapes à accomplir"><SubItemsEditor items={g.steps} onChange={x => up({ steps: x })} placeholder="Ajouter une étape" /></Field>
        {!g.steps.length && (
          <Field label={`Progression manuelle · ${g.progress ?? 0} %`}>
            <input type="range" min={0} max={100} step={5} value={g.progress ?? 0} onChange={x => up({ progress: +x.target.value })} className="w-full accent-[var(--accent)]" />
          </Field>
        )}
        <Field label="Description"><textarea className={cx(inputCls, '!bg-surface min-h-24 resize-none')} value={g.description} onChange={x => up({ description: x.target.value })} /></Field>
        {!s.isNew && <Button type="button" variant="destructive" className="w-full" onClick={remove}><Trash2 size={17} /> Supprimer l'objectif</Button>}
      </div>
    </Sheet>
  );
}

/* ---------- Habitude ---------- */
const WD = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const HABIT_IDEAS: [string, string, string][] = [
  ['🏃', 'Faire du sport', '#ee5130'], ['📚', 'Lire', '#4f5bd5'], ['💧', "Boire 1,5 l d'eau", '#14a3b8'], ['🧘', 'Méditer', '#9b59d0'],
  ['😴', 'Dormir 8 heures', '#55555e'], ['🎓', 'Étudier', '#2f7ff0'], ['💻', 'Avancer sur un projet', '#1f9d6b'], ['☀️', 'Temps pour moi', '#e5b93a'],
];
const EMOJIS = ['✨', '🏃', '📚', '💧', '🧘', '😴', '🎓', '💻', '🌿', '🥗', '🎸', '✍️', '🧹', '💊', '🚶', '☀️'];
function HabitEditor({ s }: { s: { habit: Habit; isNew: boolean } | null }) {
  const [h, setH] = useState<Habit | null>(null);
  useEffect(() => { setH(s ? structuredClone(s.habit) : null); }, [s]);
  if (!s || !h) return <Sheet open={false} onClose={close} title="">{null}</Sheet>;
  const up = (p: Partial<Habit>) => setH({ ...h, ...p });
  function save() { if (!h!.name.trim()) return toast('Donne un nom', 'error'); actions.saveHabit({ ...h!, name: h!.name.trim() }); toast('Habitude enregistrée'); close(); }
  async function remove() { if (await confirm({ title: 'Supprimer cette habitude ?', message: 'Son historique sera effacé.', confirmLabel: 'Supprimer', destructive: true })) { actions.deleteHabit(h!.id); close(); } }
  return (
    <Sheet open onClose={close} title={s.isNew ? 'Nouvelle habitude' : "Modifier l'habitude"} action={save} actionLabel={s.isNew ? 'Ajouter' : 'OK'}>
      <div className="space-y-5 pb-6">
        <input className={cx(inputCls, '!bg-surface t-headline')} placeholder="Ex. Méditer 10 minutes" value={h.name} onChange={x => up({ name: x.target.value })} autoFocus={s.isNew} />
        {s.isNew && !h.name && (
          <div className="flex flex-wrap gap-2">
            {HABIT_IDEAS.map(([e, n, c]) => <Chip key={n} onClick={() => up({ name: n, emoji: e, color: c })}>{e} {n}</Chip>)}
          </div>
        )}
        <Field label="Icône"><div className="flex flex-wrap gap-2">{EMOJIS.map(e => <button type="button" key={e} onClick={() => up({ emoji: e })} className={cx('grid h-10 w-10 place-items-center rounded-full bg-surface text-[20px]', h.emoji === e && 'ring-2 ring-accent')}>{e}</button>)}</div></Field>
        <Field label="Couleur"><ColorPicker value={h.color} onChange={c => up({ color: c ?? h.color })} /></Field>
        <Field label="Fréquence">
          <Segmented value={h.freq.type} onChange={v => up({ freq: v === 'daily' ? { type: 'daily' } : v === 'weekly' ? { type: 'weekly', times: 3 } : { type: 'days', days: [1, 3, 5] } })}
            options={[{ value: 'daily', label: 'Chaque jour' }, { value: 'weekly', label: 'X / semaine' }, { value: 'days', label: 'Jours précis' }]} />
          {h.freq.type === 'weekly' && (
            <div className="mt-3 flex items-center justify-center gap-4">
              <button type="button" onClick={() => up({ freq: { type: 'weekly', times: Math.max(1, (h.freq as { times: number }).times - 1) } })} className="press h-10 w-10 rounded-full bg-surface t-title">−</button>
              <span className="t-title tabular">{h.freq.times} fois</span>
              <button type="button" onClick={() => up({ freq: { type: 'weekly', times: Math.min(7, (h.freq as { times: number }).times + 1) } })} className="press h-10 w-10 rounded-full bg-surface t-title">+</button>
            </div>
          )}
          {h.freq.type === 'days' && (
            <div className="mt-3 flex justify-between">
              {[1, 2, 3, 4, 5, 6, 0].map(i => {
                const on = (h.freq as { days: number[] }).days.includes(i);
                return <button type="button" key={i} onClick={() => { const days = (h.freq as { days: number[] }).days; up({ freq: { type: 'days', days: on ? days.filter(x => x !== i) : [...days, i] } }); }}
                  className={cx('grid h-10 w-10 place-items-center rounded-full t-headline', on ? 'bg-accent text-white' : 'bg-surface text-label-2')}>{WD[i]}</button>;
              })}
            </div>
          )}
        </Field>
        {!s.isNew && <Button type="button" variant="destructive" className="w-full" onClick={remove}><Trash2 size={17} /> Supprimer l'habitude</Button>}
      </div>
    </Sheet>
  );
}

/* ---------- Dépense ---------- */
function ExpenseEditor({ s }: { s: { exp: Expense; isNew: boolean } | null }) {
  const d = useData();
  const [x, setX] = useState<Expense | null>(null);
  useEffect(() => { setX(s ? structuredClone(s.exp) : null); }, [s]);
  if (!s || !x) return <Sheet open={false} onClose={close} title="">{null}</Sheet>;
  const up = (p: Partial<Expense>) => setX({ ...x, ...p });
  const evs = d.events.filter(e => Math.abs(e.start - Date.now()) < 120 * DAY).sort((a, b) => a.start - b.start);
  function save() {
    if (!x!.title.trim()) return toast('Ajoute un libellé', 'error');
    if (!(x!.amount > 0)) return toast('Indique un montant', 'error');
    actions.saveExpense({ ...x!, title: x!.title.trim() }); toast('Dépense enregistrée'); close();
  }
  async function remove() { if (await confirm({ title: 'Supprimer cette dépense ?', confirmLabel: 'Supprimer', destructive: true })) { actions.deleteExpense(x!.id); close(); } }
  return (
    <Sheet open onClose={close} title={s.isNew ? 'Nouvelle dépense' : 'Modifier la dépense'} action={save} actionLabel={s.isNew ? 'Ajouter' : 'OK'}>
      <div className="space-y-5 pb-6">
        <Segmented value={x.kind} onChange={k => up({ kind: k })} options={[{ value: 'actual', label: 'Dépense réelle' }, { value: 'planned', label: 'Dépense prévue' }]} />
        <div className="rounded-[14px] bg-surface p-4 text-center">
          <input type="number" inputMode="decimal" min={0} step="0.05" placeholder="0.00" value={x.amount || ''} onChange={e => up({ amount: +e.target.value || 0 })} autoFocus={s.isNew}
            className="w-full bg-transparent text-center text-[40px] font-semibold tabular outline-none placeholder:text-label-3" />
          <p className="t-sub text-label-2">CHF</p>
        </div>
        <input className={cx(inputCls, '!bg-surface')} placeholder="Libellé (ex. Courses, billet de train)" value={x.title} onChange={e => up({ title: e.target.value })} />
        <Field label="Catégorie"><div className="flex flex-wrap gap-2">{BUDGET_CATEGORIES.map(c => <Chip key={c} active={x.category === c} onClick={() => up({ category: c })}>{c}</Chip>)}</div></Field>
        <Group>
          <FormRow label="Date"><input type="date" className={pillInput} value={x.date} onChange={e => up({ date: e.target.value || x.date })} /></FormRow>
          <FormRow label="Événement lié">
            <select className={sel} value={x.eventId ?? ''} onChange={e => up({ eventId: e.target.value || null })}>
              <option value="">Aucun</option>
              {evs.map(e => <option key={e.id} value={e.id}>{e.title} · {fmtDay(e.start, { day: 'numeric', month: 'short' })}</option>)}
            </select>
          </FormRow>
        </Group>
        <textarea className={cx(inputCls, '!bg-surface min-h-20 resize-none')} placeholder="Note" value={x.note} onChange={e => up({ note: e.target.value })} />
        {!s.isNew && <Button type="button" variant="destructive" className="w-full" onClick={remove}><Trash2 size={17} /> Supprimer</Button>}
      </div>
    </Sheet>
  );
}
