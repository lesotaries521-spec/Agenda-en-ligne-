import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { actions, eventColor, occurrencesBetween, taskDueTime, useData } from '../lib/store';
import { DAY, HOUR, MIN, addDays, addMonths, dayKey, endOfDay, fmtDay, fmtMonthYear, fmtTime, isoWeek, keyToTime, startOfDay, startOfMonth, startOfWeek, type Occurrence } from '../lib/dates';
import { useHolidays, type Holiday } from '../lib/holidays';
import { justDragged, startDrag } from '../lib/drag';
import type { View } from '../lib/types';
import { editors } from '../components/editors';
import { EventRow, HolidayRow, TaskRow, spreadByDay } from '../components/agenda';
import { Group } from '../components/shared';
import { Chip, Empty, IconButton, Segmented, cx, toast } from '../components/ui';

let memo: { view: View | null; cursor: number } = { view: null, cursor: Date.now() };
const SCHOOL = '#e5b93a';

export default function CalendarPage({ initialView, initialDay }: { initialView?: View; initialDay?: string }) {
  const d = useData();
  const s = d.settings;
  const [view, setView] = useState<View>(initialView ?? memo.view ?? s.defaultView);
  const [cursor, setCursor] = useState(initialDay ? keyToTime(initialDay) : memo.cursor);
  useEffect(() => { memo = { view, cursor }; }, [view, cursor]);
  const { map: holMap } = useHolidays(s.canton);
  const hol = (k: string): Holiday[] => (holMap.get(k) ?? []).filter(h => (h.type === 'public' ? s.showHolidays : s.showSchoolHolidays));

  const step = (n: number) => {
    if (view === 'day') setCursor(c => addDays(c, n));
    else if (view === 'week') setCursor(c => addDays(c, 7 * n));
    else if (view === 'month' || view === 'list') setCursor(c => addMonths(c, n));
    else setCursor(c => addMonths(c, 12 * n));
  };
  const ws = startOfWeek(cursor, s.weekStart);
  const title =
    view === 'day' ? fmtDay(cursor, { weekday: 'long', day: 'numeric', month: 'long' })
    : view === 'week' ? `${fmtDay(ws, { day: 'numeric', month: 'short' })} – ${fmtDay(addDays(ws, 6), { day: 'numeric', month: 'short' })}`
    : view === 'year' ? String(new Date(cursor).getFullYear())
    : fmtMonthYear(cursor);
  const eyebrow = view === 'week' || view === 'day' ? `${view === 'day' ? new Date(cursor).getFullYear() + ' · ' : ''}Semaine ${isoWeek(cursor)}` : view === 'list' ? 'Liste' : 'Mon calendrier';

  // balayage horizontal pour changer de période
  const sw = useRef<{ x: number; y: number } | null>(null);
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { sw.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; },
    onTouchEnd: (e: React.TouchEvent) => {
      if (!sw.current || document.body.classList.contains('dragging')) return;
      const dx = e.changedTouches[0].clientX - sw.current.x, dy = e.changedTouches[0].clientY - sw.current.y;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) step(dx < 0 ? 1 : -1);
      sw.current = null;
    },
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pt-[calc(env(safe-area-inset-top)+10px)] pb-[calc(env(safe-area-inset-bottom)+110px)] sm:px-5 lg:pb-12">
      <div className="flex items-center justify-between gap-2 px-2 pt-1">
        <div className="min-w-0">
          <p className="t-foot font-semibold uppercase tracking-wide text-label-2">{eyebrow}</p>
          <h1 className="truncate text-[26px] leading-9 font-bold tracking-tight sm:text-[34px] sm:leading-[41px]">{title}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <IconButton label="Précédent" onClick={() => step(-1)}><ChevronLeft size={20} /></IconButton>
          <button onClick={() => setCursor(Date.now())} className="press h-9 rounded-full bg-fill px-3 t-sub font-semibold"><span className="sm:hidden">Auj.</span><span className="hidden sm:inline">Aujourd'hui</span></button>
          <IconButton label="Suivant" onClick={() => step(1)}><ChevronRight size={20} /></IconButton>
          <IconButton label="Nouvel événement" className="hidden bg-accent text-white sm:grid" onClick={() => editors.newEvent(newAt(cursor))}><Plus size={20} /></IconButton>
        </div>
      </div>

      <Segmented className="mx-1 mt-3" value={view} onChange={setView}
        options={[{ value: 'day', label: 'Jour' }, { value: 'week', label: 'Semaine' }, { value: 'month', label: 'Mois' }, { value: 'year', label: 'Année' }, { value: 'list', label: 'Liste' }]} />

      <div className="no-scrollbar -mx-3 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-5 sm:px-6">
        {d.calendars.map(c => (
          <Chip key={c.id} active={c.visible} onClick={() => actions.saveCalendar({ ...c, visible: !c.visible })}>
            <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full" style={{ background: c.color }} />{c.name}
          </Chip>
        ))}
        <Chip active={s.showHolidays} onClick={() => actions.setSettings({ showHolidays: !s.showHolidays })}>🇨🇭 Fériés</Chip>
        <Chip active={s.showSchoolHolidays} onClick={() => actions.setSettings({ showSchoolHolidays: !s.showSchoolHolidays })}>🎒 Vacances</Chip>
        <Chip active={s.showWeekNumbers} onClick={() => actions.setSettings({ showWeekNumbers: !s.showWeekNumbers })}>N° de semaine</Chip>
      </div>

      <div className="mt-3" {...swipe}>
        {view === 'month' && <MonthView cursor={cursor} setCursor={setCursor} hol={hol} />}
        {(view === 'week' || view === 'day') && <TimeGrid days={view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(ws, i)) : [startOfDay(cursor)]} hol={hol} onPickDay={t => { setCursor(t); setView('day'); }} />}
        {view === 'year' && <YearView cursor={cursor} hol={hol} onPick={(t, v) => { setCursor(t); setView(v); }} />}
        {view === 'list' && <ListView from={startOfDay(view === 'list' && sameMonth(cursor, Date.now()) ? Date.now() : startOfMonth(cursor))} hol={hol} />}
      </div>
      {view === 'day' && <DayExtras day={cursor} hol={hol(dayKey(cursor))} />}
      {(view === 'month' || view === 'week') && <p className="mt-3 px-2 text-center t-foot text-label-3">Astuce : appui long sur un événement puis glisse-le pour le déplacer.</p>}
    </div>
  );
}

/** Titre court pour les petites cases (téléphone). */
function pillLabel(e: Occurrence['ev']) {
  if (e.study) return e.study.kind === 'exam' ? 'Examen' : e.study.kind === 'final' ? 'Révision' : (e.title.split(' · ')[1] ?? e.title).replace(/\s*[–-].*$/, '').replace(/^Chap(itre|\.)\s*/i, 'Ch.');
  return (e.title || 'Sans titre').replace(/^\p{Extended_Pictographic}\s*/u, '');
}
const sameMonth = (a: number, b: number) => new Date(a).getMonth() === new Date(b).getMonth() && new Date(a).getFullYear() === new Date(b).getFullYear();
function newAt(day: number, minutes?: number) {
  const base = startOfDay(day);
  let start: number;
  if (minutes !== undefined) start = base + minutes * MIN;
  else if (dayKey(day) === dayKey()) start = Math.ceil(Date.now() / HOUR) * HOUR;
  else start = base + 9 * HOUR;
  return { start, end: start + HOUR };
}

/* ====================== Mois ====================== */
function MonthView({ cursor, setCursor, hol }: { cursor: number; setCursor: (t: number) => void; hol: (k: string) => Holiday[] }) {
  const d = useData();
  const s = d.settings;
  const first = startOfMonth(cursor);
  const gridStart = startOfWeek(first, s.weekStart);
  const month = new Date(cursor).getMonth();
  const weeks = Math.ceil((Math.round((addMonths(first, 1) - gridStart) / DAY)) / 7);
  const days = Array.from({ length: weeks * 7 }, (_, i) => addDays(gridStart, i));
  const byDay = useMemo(() => spreadByDay(occurrencesBetween(gridStart, endOfDay(days[days.length - 1]), d)), [d, gridStart, days.length]); // eslint-disable-line
  const tasksByDay = useMemo(() => {
    const m = new Map<string, number>();
    d.tasks.forEach(t => { if (t.due && t.status !== 'done') m.set(t.due, (m.get(t.due) ?? 0) + 1); });
    return m;
  }, [d.tasks]);
  const selKey = dayKey(cursor);
  const today = dayKey();
  const [drag, setDrag] = useState<{ o: Occurrence; x: number; y: number; over: string | null } | null>(null);
  const wd = Array.from({ length: 7 }, (_, i) => new Date(addDays(gridStart, i)).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', ''));

  function beginDrag(e: React.PointerEvent, o: Occurrence) {
    startDrag(e, {
      activate: (x, y) => { document.body.classList.add('dragging'); setDrag({ o, x, y, over: dayKey(o.start) }); },
      move: (x, y) => { const el = document.elementFromPoint(x, y)?.closest('[data-day]') as HTMLElement | null; setDrag(g => (g ? { ...g, x, y, over: el?.dataset.day ?? g.over } : g)); },
      drop: (x, y) => {
        const el = document.elementFromPoint(x, y)?.closest('[data-day]') as HTMLElement | null;
        setDrag(null);
        if (!el?.dataset.day) return;
        const delta = Math.round((keyToTime(el.dataset.day) - startOfDay(o.start)) / DAY);
        if (!delta) return;
        actions.moveEvent(o.ev.id, addDays(o.start, delta) - o.start);
        setCursor(keyToTime(el.dataset.day));
        toast(o.ev.recurrence.freq !== 'none' ? 'Série déplacée' : `Déplacé au ${fmtDay(keyToTime(el.dataset.day), { weekday: 'long', day: 'numeric', month: 'long' }).toLowerCase()}`);
      },
      cancel: () => setDrag(null),
    });
  }

  const selOcc = byDay.get(selKey) ?? [];
  const selTasks = d.tasks.filter(t => t.due === selKey).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (taskDueTime(a) ?? 0) - (taskDueTime(b) ?? 0));
  const selHol = hol(selKey);

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-5">
      <div className="overflow-hidden rounded-[18px] bg-surface">
        <div className={cx('grid border-b border-separator', s.showWeekNumbers ? 'grid-cols-[20px_repeat(7,minmax(0,1fr))] lg:grid-cols-[28px_repeat(7,minmax(0,1fr))]' : 'grid-cols-7')}>
          {s.showWeekNumbers && <span />}
          {wd.map((w, i) => <span key={i} className="py-2 text-center t-cap font-semibold uppercase text-label-2">{w}</span>)}
        </div>
        {Array.from({ length: weeks }, (_, w) => (
          <div key={w} className={cx('grid border-b border-separator last:border-b-0', s.showWeekNumbers ? 'grid-cols-[20px_repeat(7,minmax(0,1fr))] lg:grid-cols-[28px_repeat(7,minmax(0,1fr))]' : 'grid-cols-7')}>
            {s.showWeekNumbers && <span className="pt-2 text-center text-[10px] font-semibold text-label-3 tabular">{isoWeek(days[w * 7])}</span>}
            {days.slice(w * 7, w * 7 + 7).map(t => {
              const k = dayKey(t);
              const occ = byDay.get(k) ?? [];
              const h = hol(k);
              const pub = h.find(x => x.type === 'public');
              const school = h.some(x => x.type === 'school');
              const out = new Date(t).getMonth() !== month;
              const wk = [0, 6].includes(new Date(t).getDay());
              const sel = k === selKey;
              const nTasks = tasksByDay.get(k) ?? 0;
              return (
                <div key={k} data-day={k} role="button" tabIndex={0} aria-label={fmtDay(t)}
                  onClick={() => !justDragged() && setCursor(t)} onDoubleClick={() => editors.newEvent(newAt(t))}
                  onKeyDown={e => e.key === 'Enter' && setCursor(t)}
                  className={cx('relative min-h-[68px] min-w-0 cursor-pointer overflow-hidden border-l border-separator px-[3px] pt-1 pb-1 first:border-l-0 sm:min-h-[92px] lg:min-h-[108px] lg:px-1.5',
                    wk && 'bg-fill/40', drag?.over === k && 'bg-accent-soft ring-2 ring-inset ring-accent', out && 'opacity-45')}
                  style={school && !(drag?.over === k) ? { background: `color-mix(in srgb, ${SCHOOL} ${wk ? 16 : 10}%, transparent)` } : undefined}>
                  {school && <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: SCHOOL }} />}
                  <div className="flex items-center justify-center lg:justify-between">
                    <span className={cx('grid h-[26px] min-w-[26px] place-items-center rounded-full px-1 t-sub tabular',
                      k === today ? 'bg-red font-bold text-white' : sel ? 'bg-label font-semibold text-surface' : pub ? 'font-bold text-red' : '')}>{new Date(t).getDate()}</span>
                    {nTasks > 0 && <span className="hidden text-[10px] font-semibold text-label-2 lg:inline">☑︎ {nTasks}</span>}
                  </div>
                  {pub && <p className="hidden truncate text-[10px] leading-3 font-semibold text-red sm:block">{pub.name}</p>}
                  <div className="mt-0.5 space-y-[2px]">
                    {occ.slice(0, 3).map((o, i) => {
                      const c = eventColor(o.ev, d);
                      return (
                        <div key={o.key + k} onPointerDown={e => beginDrag(e, o)} onContextMenu={e => e.preventDefault()}
                          onClick={e => { e.stopPropagation(); if (!justDragged()) editors.viewEvent(o.ev.id, o.start); }}
                          className={cx('select-none truncate rounded-[4px] px-1 text-[10px] leading-[15px] font-semibold [-webkit-touch-callout:none] lg:text-[11px] lg:leading-[17px]', i === 2 && 'hidden sm:block', o.ev.status === 'cancelled' && 'line-through opacity-60', drag?.o.key === o.key && 'opacity-30')}
                          style={o.ev.allDay || o.ev.end - o.ev.start >= DAY ? { background: c, color: '#fff' } : { background: `color-mix(in srgb, ${c} 16%, transparent)`, color: c }}>
                          {!o.ev.allDay && dayKey(o.start) === k && <span className="hidden font-medium opacity-80 lg:inline">{fmtTime(o.start)} </span>}<span className="sm:hidden">{pillLabel(o.ev)}</span><span className="hidden sm:inline">{o.ev.title || 'Sans titre'}</span>
                        </div>
                      );
                    })}
                    {occ.length > 2 && <p className="px-1 text-[10px] font-semibold text-label-2 sm:hidden">+{occ.length - 2}</p>}
                    {occ.length > 3 && <p className="hidden px-1 text-[10px] font-semibold text-label-2 sm:block">+{occ.length - 3} autres</p>}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {drag && (
        <div className="pointer-events-none fixed z-[80] -translate-x-1/2 -translate-y-[130%] rounded-[8px] px-2.5 py-1.5 t-foot font-semibold text-white shadow-[0_8px_24px_rgba(0,0,0,.25)]" style={{ left: drag.x, top: drag.y, background: eventColor(drag.o.ev, d) }}>
          {drag.o.ev.title || 'Sans titre'}{drag.over && <span className="ml-1 opacity-80">→ {fmtDay(keyToTime(drag.over), { day: 'numeric', month: 'short' })}</span>}
        </div>
      )}

      <div className="mt-5 lg:mt-0">
        <div className="mb-2 flex items-end justify-between px-1">
          <h2 className="t-title">{fmtDay(cursor)}</h2>
          <button onClick={() => editors.newEvent(newAt(cursor))} className="flex items-center gap-1 t-sub font-semibold text-accent"><Plus size={17} /> Ajouter</button>
        </div>
        {!selOcc.length && !selTasks.length && !selHol.length ? (
          <div className="rounded-[18px] bg-surface"><Empty icon={<span className="text-[34px]">🗓️</span>} title="Rien de prévu" text="Touche « Ajouter » ou double-clique sur un jour." /></div>
        ) : (
          <div className="space-y-3">
            {selHol.length > 0 && <Group>{selHol.map((h, i) => <HolidayRow key={i} h={h} />)}</Group>}
            {selOcc.length > 0 && <Group>{selOcc.map(o => <EventRow key={o.key} o={o} />)}</Group>}
            {selTasks.length > 0 && <Group>{selTasks.map(t => <TaskRow key={t.id} t={t} showDue={false} />)}</Group>}
          </div>
        )}
      </div>
    </div>
  );
}

/* ====================== Semaine / Jour ====================== */
const H = 48; // px par heure
interface Placed { o: Occurrence; s: number; e: number; col: number; cols: number }
function layoutDay(list: Occurrence[], day: number): Placed[] {
  const d0 = startOfDay(day), d1 = d0 + DAY;
  const items = list.filter(o => !o.ev.allDay).map(o => ({ o, s: Math.max(o.start, d0), e: Math.min(Math.max(o.end, o.start + 15 * MIN), d1) })).sort((a, b) => a.s - b.s || b.e - a.e);
  const out: Placed[] = [];
  let cluster: Placed[] = [], colsEnd: number[] = [], clusterEnd = -1;
  const flush = () => { const n = colsEnd.length; cluster.forEach(p => { p.cols = n; }); out.push(...cluster); cluster = []; colsEnd = []; };
  for (const it of items) {
    if (it.s >= clusterEnd && cluster.length) flush();
    let col = colsEnd.findIndex(e => e <= it.s);
    if (col < 0) { col = colsEnd.length; colsEnd.push(it.e); } else colsEnd[col] = it.e;
    cluster.push({ ...it, col, cols: 1 });
    clusterEnd = Math.max(clusterEnd, it.e);
  }
  flush();
  return out;
}

function TimeGrid({ days, hol, onPickDay }: { days: number[]; hol: (k: string) => Holiday[]; onPickDay: (t: number) => void }) {
  const d = useData();
  const from = days[0], to = endOfDay(days[days.length - 1]);
  const byDay = useMemo(() => spreadByDay(occurrencesBetween(from, to, d)), [d, from, to]);
  const scroller = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(i); }, []);
  useEffect(() => {
    const el = scroller.current; if (!el) return;
    const h = days.some(t => dayKey(t) === dayKey()) ? Math.max(0, new Date().getHours() - 1.5) : 7.5;
    el.scrollTop = h * H;
  }, [from]); // eslint-disable-line
  const [drag, setDrag] = useState<{ o: Occurrence; mode: 'move' | 'resize'; day: string; startMin: number; endMin: number; grab: number } | null>(null);
  const multi = days.length > 1;

  function colAt(x: number, y: number) {
    const el = document.elementFromPoint(x, y)?.closest('[data-col]') as HTMLElement | null;
    return el ? { key: el.dataset.col!, rect: el.getBoundingClientRect() } : null;
  }
  function begin(e: React.PointerEvent, o: Occurrence, mode: 'move' | 'resize') {
    e.stopPropagation();
    const dur = (o.end - o.start) / MIN;
    const sMin = (o.start - startOfDay(o.start)) / MIN;
    const target = (e.currentTarget as HTMLElement).closest('[data-col]') as HTMLElement | null;
    const rect = target?.getBoundingClientRect();
    const grab = rect && mode === 'move' ? ((e.clientY - rect.top) / H) * 60 - sMin : 0;
    let cur = { day: dayKey(o.start), startMin: sMin, endMin: sMin + dur };
    startDrag(e, {
      activate: () => { document.body.classList.add('dragging'); setDrag({ o, mode, grab, ...cur }); },
      move: (x, y) => {
        const c = colAt(x, y); if (!c) return;
        const m = Math.round((((y - c.rect.top) / H) * 60 - grab) / 15) * 15;
        if (mode === 'move') { const st = Math.max(0, Math.min(24 * 60 - 15, m)); cur = { day: c.key, startMin: st, endMin: st + dur }; }
        else { const en = Math.max(cur.startMin + 15, Math.min(24 * 60, Math.round((((y - c.rect.top) / H) * 60) / 15) * 15)); cur = { ...cur, endMin: en }; }
        setDrag(g => (g ? { ...g, ...cur } : g));
      },
      drop: () => {
        setDrag(null);
        const ns = keyToTime(cur.day) + cur.startMin * MIN;
        if (mode === 'move') {
          const delta = ns - o.start;
          if (!delta) return;
          actions.moveEvent(o.ev.id, delta);
          toast(o.ev.recurrence.freq !== 'none' ? 'Série déplacée' : `Déplacé à ${fmtTime(ns)}`);
        } else {
          const ne = keyToTime(cur.day) + cur.endMin * MIN;
          const ev = d.events.find(x => x.id === o.ev.id); if (!ev) return;
          actions.saveEvent({ ...ev, end: ev.start + (ne - o.start) });
          toast(`Se termine à ${fmtTime(ne)}`);
        }
      },
      cancel: () => setDrag(null),
    });
  }
  function clickGrid(e: React.MouseEvent, day: number) {
    if (justDragged()) return;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const m = Math.floor((((e.clientY - rect.top) / H) * 60) / 30) * 30;
    editors.newEvent(newAt(day, Math.max(0, Math.min(23 * 60 + 30, m))));
  }

  const allDayRows = days.map(t => (byDay.get(dayKey(t)) ?? []).filter(o => o.ev.allDay));
  const hasAllDay = allDayRows.some(r => r.length) || days.some(t => hol(dayKey(t)).length);
  const gutter = 'w-[42px] shrink-0';

  return (
    <div className="overflow-hidden rounded-[18px] bg-surface">
      {/* en-têtes des jours */}
      <div className="flex border-b border-separator">
        <div className={gutter} />
        {days.map(t => {
          const k = dayKey(t), today = k === dayKey();
          const pub = hol(k).find(h => h.type === 'public');
          return (
            <button key={k} onClick={() => multi && onPickDay(t)} className="min-w-0 flex-1 py-2 text-center">
              <p className={cx('t-cap font-semibold uppercase', pub ? 'text-red' : 'text-label-2')}>{new Date(t).toLocaleDateString('fr-FR', { weekday: multi ? 'short' : 'long' }).replace('.', '')}</p>
              <p className={cx('mx-auto mt-0.5 grid h-8 w-8 place-items-center rounded-full t-headline tabular', today ? 'bg-red text-white' : pub && 'text-red')}>{new Date(t).getDate()}</p>
            </button>
          );
        })}
      </div>
      {/* journée entière + fériés */}
      {hasAllDay && (
        <div className="flex border-b border-separator py-1">
          <div className={cx(gutter, 'pt-1 pr-1 text-right text-[10px] text-label-2')}>jour</div>
          {days.map((t, i) => {
            const k = dayKey(t);
            return (
              <div key={k} className="min-w-0 flex-1 space-y-[2px] px-[2px]">
                {hol(k).map((h, j) => (
                  <div key={j} className="truncate rounded-[4px] px-1 text-[10px] leading-[16px] font-semibold" style={h.type === 'school' ? { background: `color-mix(in srgb, ${SCHOOL} 22%, transparent)`, color: '#9a7400' } : { background: 'color-mix(in srgb, var(--red) 14%, transparent)', color: 'var(--red)' }}>{h.type === 'school' ? '🎒 ' : ''}{h.name}</div>
                ))}
                {allDayRows[i].map(o => (
                  <button key={o.key} onClick={() => editors.viewEvent(o.ev.id, o.start)} className="block w-full truncate rounded-[4px] px-1 text-left text-[10px] leading-[16px] font-semibold text-white" style={{ background: eventColor(o.ev, d) }}>{o.ev.title}</button>
                ))}
              </div>
            );
          })}
        </div>
      )}
      {/* grille horaire */}
      <div ref={scroller} className="relative max-h-[62dvh] overflow-y-auto lg:max-h-[68vh]">
        <div className="flex" style={{ height: 24 * H }}>
          <div className={cx(gutter, 'relative')}>
            {Array.from({ length: 23 }, (_, i) => <span key={i} className="absolute right-1.5 -translate-y-1/2 text-[10px] text-label-2 tabular" style={{ top: (i + 1) * H }}>{fmtTime(startOfDay() + (i + 1) * HOUR).replace(':00', multi ? '' : ':00')}</span>)}
          </div>
          {days.map(t => {
            const k = dayKey(t);
            const placed = layoutDay(byDay.get(k) ?? [], t);
            const wk = [0, 6].includes(new Date(t).getDay());
            const school = hol(k).some(h => h.type === 'school');
            return (
              <div key={k} data-col={k} onClick={e => clickGrid(e, t)} className={cx('relative min-w-0 flex-1 border-l border-separator', wk && 'bg-fill/40')}
                style={school ? { background: `color-mix(in srgb, ${SCHOOL} 7%, transparent)` } : undefined}>
                {Array.from({ length: 24 }, (_, i) => <div key={i} className="border-b border-separator/70" style={{ height: H }} />)}
                {k === dayKey(now) && (
                  <div className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: ((now - startOfDay(now)) / HOUR) * H }}>
                    <span className="-ml-1 h-2 w-2 rounded-full bg-red" /><span className="h-[1.5px] flex-1 bg-red" />
                  </div>
                )}
                {placed.map(p => {
                  const c = eventColor(p.o.ev, d);
                  const top = ((p.s - startOfDay(t)) / HOUR) * H, h = Math.max(18, ((p.e - p.s) / HOUR) * H - 2);
                  const dragging = drag?.o.key === p.o.key;
                  return (
                    <div key={p.o.key} onPointerDown={e => begin(e, p.o, 'move')} onContextMenu={e => e.preventDefault()}
                      onClick={e => { e.stopPropagation(); if (!justDragged()) editors.viewEvent(p.o.ev.id, p.o.start); }}
                      className={cx('absolute z-10 cursor-pointer select-none overflow-hidden rounded-[6px] border-l-[3px] px-1 py-0.5 [-webkit-touch-callout:none]', dragging && 'opacity-30', p.o.ev.status === 'cancelled' && 'line-through opacity-60')}
                      style={{ top, height: h, left: `calc(${(p.col / p.cols) * 100}% + 1px)`, width: `calc(${100 / p.cols}% - 3px)`, background: `color-mix(in srgb, ${c} 18%, var(--surface))`, borderColor: c, color: c }}>
                      <p className="truncate text-[11px] leading-[14px] font-semibold">{p.o.ev.title || 'Sans titre'}</p>
                      {h > 30 && <p className="truncate text-[10px] leading-[13px] opacity-80">{fmtTime(p.o.start)}{p.o.ev.location && multi ? '' : p.o.ev.location ? ` · ${p.o.ev.location}` : ''}</p>}
                      {dayKey(p.o.end - 1) === k && <span onPointerDown={e => begin(e, p.o, 'resize')} className="absolute inset-x-0 bottom-0 h-2.5 cursor-ns-resize" aria-label="Changer la durée" />}
                    </div>
                  );
                })}
                {drag && drag.day === k && (
                  <div className="pointer-events-none absolute inset-x-[2px] z-30 rounded-[6px] border-2 border-dashed px-1 py-0.5 text-[11px] font-semibold"
                    style={{ top: (drag.startMin / 60) * H, height: ((drag.endMin - drag.startMin) / 60) * H - 2, borderColor: eventColor(drag.o.ev, d), background: `color-mix(in srgb, ${eventColor(drag.o.ev, d)} 25%, var(--surface))` }}>
                    {fmtTime(keyToTime(drag.day) + drag.startMin * MIN)} – {fmtTime(keyToTime(drag.day) + drag.endMin * MIN)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function DayExtras({ day, hol }: { day: number; hol: Holiday[] }) {
  const d = useData();
  const k = dayKey(day);
  const tasks = d.tasks.filter(t => t.due === k);
  if (!tasks.length && !hol.length) return null;
  return (
    <div className="mt-5 space-y-3">
      {hol.length > 0 && <Group>{hol.map((h, i) => <HolidayRow key={i} h={h} />)}</Group>}
      {tasks.length > 0 && (<><h2 className="px-1 t-title">Tâches du jour</h2><Group>{tasks.map(t => <TaskRow key={t.id} t={t} showDue={false} />)}</Group></>)}
    </div>
  );
}

/* ====================== Année ====================== */
function YearView({ cursor, hol, onPick }: { cursor: number; hol: (k: string) => Holiday[]; onPick: (t: number, v: View) => void }) {
  const d = useData();
  const y = new Date(cursor).getFullYear();
  const s = d.settings;
  const busy = useMemo(() => {
    const set = new Set<string>();
    spreadByDay(occurrencesBetween(new Date(y, 0, 1).getTime(), new Date(y, 11, 31, 23, 59).getTime(), d)).forEach((_, k) => set.add(k));
    return set;
  }, [d, y]);
  const today = dayKey();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 12 }, (_, m) => {
        const first = new Date(y, m, 1).getTime();
        const gs = startOfWeek(first, s.weekStart);
        const n = Math.ceil(Math.round((new Date(y, m + 1, 1).getTime() - gs) / DAY) / 7) * 7;
        return (
          <div key={m} className="rounded-[16px] bg-surface p-2.5">
            <button onClick={() => onPick(first, 'month')} className={cx('mb-1 px-1 t-headline', new Date().getMonth() === m && new Date().getFullYear() === y && 'text-red')}>{new Date(first).toLocaleDateString('fr-FR', { month: 'long' }).replace(/^./, c => c.toUpperCase())}</button>
            <div className="grid grid-cols-7 gap-y-[1px]">
              {Array.from({ length: n }, (_, i) => {
                const t = addDays(gs, i);
                const k = dayKey(t);
                if (new Date(t).getMonth() !== m) return <span key={i} />;
                const h = hol(k);
                const pub = h.some(x => x.type === 'public'), school = h.some(x => x.type === 'school');
                return (
                  <button key={i} onClick={() => onPick(t, 'month')} className="relative grid h-[22px] place-items-center" style={school ? { background: `color-mix(in srgb, ${SCHOOL} 18%, transparent)` } : undefined}>
                    <span className={cx('grid h-[19px] w-[19px] place-items-center rounded-full text-[10px] tabular', k === today ? 'bg-red font-bold text-white' : pub ? 'font-bold text-red' : busy.has(k) ? 'font-bold' : 'text-label-2')}>{new Date(t).getDate()}</span>
                    {busy.has(k) && k !== today && <span className="absolute bottom-0 h-[3px] w-[3px] rounded-full bg-accent" />}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="col-span-full flex flex-wrap gap-4 px-2 pt-1 t-foot text-label-2">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" /> Jour avec événement</span>
        <span className="flex items-center gap-1.5"><span className="font-bold text-red">12</span> Jour férié</span>
        <span className="flex items-center gap-1.5"><span className="h-3 w-4 rounded-[3px]" style={{ background: `color-mix(in srgb, ${SCHOOL} 30%, transparent)` }} /> Vacances scolaires</span>
      </div>
    </div>
  );
}

/* ====================== Liste ====================== */
function ListView({ from, hol }: { from: number; hol: (k: string) => Holiday[] }) {
  const d = useData();
  const [days, setDays] = useState(45);
  useEffect(() => setDays(45), [from]);
  const to = endOfDay(addDays(from, days - 1));
  const occ = useMemo(() => occurrencesBetween(from, to, d), [d, from, to]);
  const groups = useMemo(() => {
    const m = new Map<string, { occ: Occurrence[]; hol: Holiday[]; tasks: typeof d.tasks }>();
    const g = (k: string) => { if (!m.has(k)) m.set(k, { occ: [], hol: [], tasks: [] }); return m.get(k)!; };
    for (const o of occ) g(dayKey(Math.max(o.start, from))).occ.push(o);
    for (let t = from; t <= to; t = addDays(t, 1)) {
      const k = dayKey(t);
      const h = hol(k).filter(x => x.type === 'public' || x.start === k || t === from);
      if (h.length) g(k).hol.push(...h);
    }
    for (const t of d.tasks) if (t.due && t.status !== 'done') { const tt = keyToTime(t.due); if (tt >= from && tt <= to) g(t.due).tasks.push(t); }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [occ, d.tasks, from, to]); // eslint-disable-line
  if (!groups.length) return <div className="rounded-[18px] bg-surface"><Empty icon={<span className="text-[34px]">📭</span>} title="Aucun événement" text={`Rien de prévu sur les ${days} prochains jours.`} /></div>;
  return (
    <div className="space-y-5">
      {groups.map(([k, g]) => (
        <section key={k}>
          <h3 className={cx('sticky top-0 z-10 mb-1.5 bg-bg/90 px-1 py-1 t-foot font-semibold uppercase tracking-wide backdrop-blur', k === dayKey() ? 'text-red' : 'text-label-2')}>
            {fmtDay(keyToTime(k), { weekday: 'long', day: 'numeric', month: 'long' })}{k === dayKey() ? ' · Aujourd’hui' : ''}
          </h3>
          <Group>
            {g.hol.map((h, i) => <HolidayRow key={'h' + i} h={h} />)}
            {g.occ.map(o => <EventRow key={o.key} o={o} />)}
            {g.tasks.map(t => <TaskRow key={t.id} t={t} showDue={false} />)}
          </Group>
        </section>
      ))}
      <button onClick={() => setDays(x => x + 45)} className="mx-auto block t-sub font-semibold text-accent">Afficher plus</button>
    </div>
  );
}
