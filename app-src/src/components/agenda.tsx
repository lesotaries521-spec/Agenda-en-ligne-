import { MapPin, Video, Repeat, Paperclip, Clock } from 'lucide-react';
import { actions, categoryOf, eventColor, isLate, taskProgress, useData } from '../lib/store';
import { DAY, addDays, dayKey, fmtRange, fmtTime, relDay, startOfDay, STATUS_LABEL, type Occurrence } from '../lib/dates';
import type { Holiday } from '../lib/holidays';
import type { Task } from '../lib/types';
import { editors } from './editors';
import { CheckCircle, Pill, PriorityDot } from './shared';
import { cx } from './ui';

/** Répartit les occurrences sur chaque jour qu'elles couvrent. */
export function spreadByDay(occs: Occurrence[]) {
  const m = new Map<string, Occurrence[]>();
  for (const o of occs) {
    let t = startOfDay(o.start);
    const last = o.ev.allDay ? startOfDay(o.end) : startOfDay(Math.max(o.start, o.end - 1));
    let guard = 0;
    while (t <= last && guard++ < 62) { const k = dayKey(t); m.set(k, [...(m.get(k) ?? []), o]); t = addDays(t, 1); }
  }
  for (const [, l] of m) l.sort((a, b) => Number(b.ev.allDay) - Number(a.ev.allDay) || a.start - b.start);
  return m;
}

export function EventRow({ o, showDay, dim }: { o: Occurrence; showDay?: boolean; dim?: boolean }) {
  const d = useData();
  const e = o.ev;
  const color = eventColor(e, d);
  const hasFiles = d.attachments.some(a => a.ownerType === 'event' && a.ownerId === e.id);
  const past = o.end < Date.now();
  return (
    <button onClick={() => editors.viewEvent(e.id, o.start)} className={cx('flex w-full items-stretch gap-3 pl-4 text-left transition-colors active:bg-fill', (dim || past) && 'opacity-60')}>
      <span className="my-2.5 w-[4px] shrink-0 rounded-full" style={{ background: color }} />
      <span className="row-inner flex min-h-[56px] min-w-0 flex-1 items-center gap-3 py-2 pr-4">
        <span className="min-w-0 flex-1">
          <span className={cx('flex items-center gap-1.5 t-body', e.status === 'cancelled' && 'line-through')}>
            <span className="truncate">{e.title || 'Sans titre'}</span>
            {e.recurrence.freq !== 'none' && <Repeat size={13} className="shrink-0 text-label-3" />}
            {hasFiles && <Paperclip size={13} className="shrink-0 text-label-3" />}
          </span>
          <span className="flex items-center gap-2 truncate t-foot text-label-2">
            <span className="shrink-0">{showDay ? `${relDay(o.start)} · ` : ''}{fmtRange(o)}</span>
            {e.location && <span className="flex min-w-0 items-center gap-0.5 truncate"><MapPin size={11} className="shrink-0" />{e.location}</span>}
            {e.visio && <Video size={12} className="shrink-0" />}
          </span>
        </span>
        {e.kind === 'appointment' && <Pill color="#14a3b8">RDV</Pill>}
        {e.status !== 'planned' && <Pill color={e.status === 'cancelled' ? '#e5484d' : e.status === 'postponed' ? '#ee8100' : e.status === 'done' ? '#8e8e93' : '#24a35a'}>{STATUS_LABEL[e.status]}</Pill>}
      </span>
    </button>
  );
}

export function TaskRow({ t, showDue = true }: { t: Task; showDue?: boolean }) {
  const d = useData();
  const cat = categoryOf(t.categoryId, d);
  const late = isLate(t);
  const done = t.status === 'done';
  const prog = taskProgress(t);
  const sub = t.subtasks.length ? `${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}` : null;
  const dueTxt = t.due ? `${relDay(new Date(`${t.due}T00:00`).getTime())}${t.dueTime ? ` ${fmtTime(new Date(`${t.due}T${t.dueTime}`).getTime())}` : ''}` : null;
  return (
    <div className="flex items-center gap-3 pl-4">
      <CheckCircle done={done} onClick={() => actions.toggleTask(t.id)} color={cat?.color} />
      <button onClick={() => editors.editTask(t.id)} className="row-inner flex min-h-[56px] min-w-0 flex-1 items-center gap-2 py-2 pr-4 text-left">
        <span className="min-w-0 flex-1">
          <span className={cx('block truncate t-body', done && 'text-label-2 line-through')}>{t.title}</span>
          <span className="flex items-center gap-2 truncate t-foot text-label-2">
            {showDue && dueTxt && <span className={cx(late && 'font-semibold text-red')}>{late ? 'En retard · ' : ''}{dueTxt}</span>}
            {!showDue && t.dueTime && <span className={cx(late && 'text-red')}><Clock size={11} className="mr-0.5 inline" />{t.dueTime}</span>}
            {cat && <span className="truncate" style={{ color: cat.color }}>{cat.name}</span>}
            {sub && <span>☑︎ {sub}</span>}
            {t.status === 'doing' && !sub && <span className="text-accent">En cours</span>}
          </span>
          {sub && !done && prog > 0 && <span className="mt-1 block h-1 w-24 overflow-hidden rounded-full bg-fill"><span className="block h-full rounded-full bg-accent" style={{ width: `${prog}%` }} /></span>}
        </span>
        {t.priority !== 'medium' && t.priority !== 'low' && <PriorityDot p={t.priority} />}
      </button>
    </div>
  );
}

export function HolidayRow({ h }: { h: Holiday }) {
  const school = h.type === 'school';
  const multi = h.start !== h.end;
  return (
    <div className="flex items-center gap-3 pl-4">
      <span className="text-[18px]">{school ? '🎒' : '🇨🇭'}</span>
      <div className="row-inner flex min-h-[48px] flex-1 items-center py-2 pr-4">
        <div className="min-w-0">
          <p className="truncate t-body">{h.name}</p>
          <p className="t-foot text-label-2">{school ? 'Vacances scolaires' : 'Jour férié'}{multi ? ` · jusqu'au ${relDay(new Date(`${h.end}T00:00`).getTime()).toLowerCase()}` : ''}</p>
        </div>
      </div>
    </div>
  );
}

export const daysBetween = (a: number, b: number) => Math.round((startOfDay(b) - startOfDay(a)) / DAY);
