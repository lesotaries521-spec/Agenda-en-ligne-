import { useMemo, useState } from 'react';
import { Search as SearchIcon, X } from 'lucide-react';
import { categoryOf, goalProgress, isLate, useData } from '../lib/store';
import { PRIORITY_LABEL, addDays, dayKey, fmtDay, keyToTime, relDay, startOfDay } from '../lib/dates';
import type { Priority } from '../lib/types';
import { editors } from '../components/editors';
import { TaskRow } from '../components/agenda';
import { Group, PriorityDot, ProgressBar } from '../components/shared';
import { Card, Chip, Empty, Page, Segmented, cx, inputCls } from '../components/ui';

type Type = 'all' | 'event' | 'appointment' | 'task' | 'goal' | 'person' | 'exam';
type Period = 'all' | 'past' | 'week' | 'month' | 'future';
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export default function SearchPage({ initial = '' }: { initial?: string }) {
  const d = useData();
  const [q, setQ] = useState(initial);
  const [type, setType] = useState<Type>('all');
  const [period, setPeriod] = useState<Period>('all');
  const [prio, setPrio] = useState<Priority | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [status, setStatus] = useState<'all' | 'open' | 'done'>('all');
  const n = norm(q.trim());
  // date tapée : « 24.12 », « 24/12/2026 » ou « 2026-12-24 »
  const dateQ = useMemo(() => {
    let m = q.trim().match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?$/);
    if (m) { const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : new Date().getFullYear(); return dayKey(new Date(y, +m[2] - 1, +m[1])); }
    m = q.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? q.trim() : null;
  }, [q]);

  const inPeriod = (t: number | null) => {
    if (period === 'all') return true;
    if (t === null) return false;
    const today = startOfDay();
    if (period === 'past') return t < today;
    if (period === 'future') return t >= today;
    if (period === 'week') return t >= today && t < addDays(today, 7);
    return t >= today && t < addDays(today, 31);
  };
  const okCat = (id: string | null) => !cat || id === cat;
  const okPrio = (p: Priority) => !prio || p === prio;

  const events = d.events.filter(e => {
    if (type !== 'all' && type !== e.kind && type !== 'person') return false;
    if (!okCat(e.categoryId) || !okPrio(e.priority) || !inPeriod(e.start)) return false;
    if (status === 'open' && (e.status === 'done' || e.status === 'cancelled')) return false;
    if (status === 'done' && e.status !== 'done') return false;
    if (dateQ) return dayKey(e.start) === dateQ;
    const people = e.participants.map(p => `${p.name} ${p.email} ${p.phone}`).join(' ') + ' ' + e.contact;
    if (type === 'person') return !!n && norm(people).includes(n);
    return !n || norm(`${e.title} ${e.description} ${e.location} ${e.notes} ${people} ${categoryOf(e.categoryId, d)?.name ?? ''}`).includes(n);
  }).sort((a, b) => b.start - a.start).slice(0, 60);

  const tasks = (type === 'all' || type === 'task' || type === 'person') ? d.tasks.filter(t => {
    if (!okCat(t.categoryId) || !okPrio(t.priority) || !inPeriod(t.due ? keyToTime(t.due) : null)) return false;
    if (status === 'open' && t.status === 'done') return false;
    if (status === 'done' && t.status !== 'done') return false;
    if (dateQ) return t.due === dateQ;
    if (type === 'person') return !!n && norm(t.assignee ?? '').includes(n);
    return !n || norm(`${t.title} ${t.description} ${t.assignee ?? ''} ${t.subtasks.map(s => s.title).join(' ')} ${categoryOf(t.categoryId, d)?.name ?? ''}`).includes(n);
  }).slice(0, 60) : [];

  const goals = (type === 'all' || type === 'goal') && !dateQ ? d.goals.filter(g => okPrio(g.priority) && inPeriod(g.deadline ? keyToTime(g.deadline) : null)
    && (status === 'all' || (status === 'done') === (g.status === 'done')) && (!n || norm(`${g.title} ${g.description} ${g.steps.map(s => s.title).join(' ')}`).includes(n))).slice(0, 30) : [];
  const exams = (type === 'all' || type === 'exam') && !cat && !prio ? d.exams.filter(x => inPeriod(keyToTime(x.date)) && (dateQ ? x.date === dateQ : !n || norm(`${x.subject} ${x.chapters.map(c => c.title).join(' ')} ${x.notes}`).includes(n))) : [];

  const filtersOn = type !== 'all' || period !== 'all' || prio || cat || status !== 'all';
  const empty = !n && !dateQ && !filtersOn;
  const total = events.length + tasks.length + goals.length + exams.length;

  return (
    <Page wide title="Rechercher" subtitle="Événements, rendez-vous, tâches, personnes, catégories, dates, objectifs">
      <div className="mx-auto max-w-3xl">
        <div className="relative mb-3">
          <SearchIcon size={18} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-label-2" />
          <input autoFocus className={cx(inputCls, '!bg-surface pl-10 pr-10')} placeholder="Mot-clé, personne ou date (ex. 24.12)" value={q} onChange={e => setQ(e.target.value)} />
          {q && <button aria-label="Effacer" onClick={() => setQ('')} className="absolute top-1/2 right-3 -translate-y-1/2 text-label-3"><X size={18} /></button>}
        </div>
        <div className="no-scrollbar -mx-5 mb-3 flex gap-2 overflow-x-auto px-5">
          {([['all', 'Tout'], ['event', 'Événements'], ['appointment', 'Rendez-vous'], ['task', 'Tâches'], ['person', 'Personnes'], ['goal', 'Objectifs'], ['exam', 'Examens']] as [Type, string][]).map(([k, l]) => <Chip key={k} active={type === k} onClick={() => setType(k)}>{l}</Chip>)}
        </div>
        <details className="mb-4">
          <summary className="cursor-pointer list-none px-1 t-sub font-semibold text-accent">Filtres {filtersOn ? '•' : ''}</summary>
          <div className="mt-3 space-y-3 rounded-[14px] bg-surface p-3">
            <Segmented value={period} onChange={setPeriod} options={[{ value: 'all', label: 'Toujours' }, { value: 'past', label: 'Passé' }, { value: 'week', label: '7 j' }, { value: 'month', label: '31 j' }, { value: 'future', label: 'À venir' }]} />
            <Segmented value={status} onChange={setStatus} options={[{ value: 'all', label: 'Tous statuts' }, { value: 'open', label: 'En cours' }, { value: 'done', label: 'Terminés' }]} />
            <div className="flex flex-wrap gap-2">{(['urgent', 'high', 'medium', 'low'] as Priority[]).map(p => <Chip key={p} active={prio === p} onClick={() => setPrio(prio === p ? null : p)}>{PRIORITY_LABEL[p]}</Chip>)}</div>
            <div className="flex flex-wrap gap-2">{d.categories.map(c => <Chip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: c.color }} />{c.name}</Chip>)}</div>
          </div>
        </details>

        {empty ? <Card><Empty icon={<SearchIcon size={34} />} title="Que cherches-tu ?" text="Tape un mot, le nom d’une personne, une catégorie ou une date. Les filtres affinent par période, priorité, statut et catégorie." /></Card>
          : !total ? <Card><Empty icon={<span className="text-[34px]">🔍</span>} title="Aucun résultat" text="Essaie un autre mot ou retire des filtres." /></Card>
          : (
            <div className="space-y-6">
              {dateQ && <p className="px-1 t-sub font-semibold">{fmtDay(keyToTime(dateQ), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>}
              {events.length > 0 && (
                <section><h3 className="mb-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">Événements et rendez-vous · {events.length}</h3>
                  <Group>{events.map(e => (
                    <button key={e.id} onClick={() => editors.viewEvent(e.id)} className="flex w-full items-center gap-3 pl-4 text-left">
                      <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: e.color ?? categoryOf(e.categoryId, d)?.color ?? 'var(--accent)' }} />
                      <span className="row-inner flex min-h-[54px] min-w-0 flex-1 items-center gap-2 py-2 pr-4">
                        <span className="min-w-0 flex-1"><span className="block truncate t-body">{e.title}</span><span className="block truncate t-foot text-label-2">{relDay(e.start)} · {e.kind === 'appointment' ? 'Rendez-vous' : 'Événement'}{e.location ? ` · ${e.location}` : ''}{e.participants.length ? ` · ${e.participants.map(p => p.name || p.email).join(', ')}` : ''}</span></span>
                        <PriorityDot p={e.priority} />
                      </span>
                    </button>
                  ))}</Group>
                </section>
              )}
              {tasks.length > 0 && <section><h3 className="mb-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">Tâches · {tasks.length}{tasks.some(isLate) ? ` (${tasks.filter(isLate).length} en retard)` : ''}</h3><Group>{tasks.map(t => <TaskRow key={t.id} t={t} />)}</Group></section>}
              {goals.length > 0 && (
                <section><h3 className="mb-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">Objectifs · {goals.length}</h3>
                  <Group>{goals.map(g => (
                    <button key={g.id} onClick={() => editors.editGoal(g.id)} className="w-full pl-4 text-left"><div className="row-inner py-3 pr-4">
                      <div className="flex justify-between gap-2"><span className="truncate t-body">{g.title}</span><span className="t-foot text-label-2 tabular">{goalProgress(g)} %</span></div>
                      <ProgressBar value={goalProgress(g)} className="mt-2" />
                    </div></button>
                  ))}</Group>
                </section>
              )}
              {exams.length > 0 && (
                <section><h3 className="mb-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">Examens · {exams.length}</h3>
                  <Group>{exams.map(x => (
                    <a key={x.id} href={`#/revisions/${x.id}`} className="flex items-center gap-3 pl-4"><span className="text-[20px]">🎓</span><span className="row-inner flex min-h-[52px] flex-1 items-center py-2 pr-4"><span><span className="block t-body">{x.subject}</span><span className="block t-foot text-label-2">{relDay(keyToTime(x.date))}</span></span></span></a>
                  ))}</Group>
                </section>
              )}
            </div>
          )}
      </div>
    </Page>
  );
}
