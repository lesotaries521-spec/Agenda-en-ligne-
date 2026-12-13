import { useMemo, type ReactNode } from 'react';
import { Bell, ChevronRight, Plus, Search, GraduationCap } from 'lucide-react';
import { actions, goalProgress, habitDueOn, habitStreak, isLate, occurrencesBetween, taskDueTime, upcomingReminders, useData } from '../lib/store';
import { PRIORITY_RANK, addDays, dayKey, endOfDay, fmtDay, fmtDuration, fmtMoney, fmtTime, keyToTime, relDay, startOfDay, startOfWeek } from '../lib/dates';
import { useHolidays } from '../lib/holidays';
import { useWeather, wmo } from '../lib/weather';
import { useNow } from '../lib/timers';
import { daysUntil, examProgress, study } from '../lib/study';
import { go } from '../lib/router';
import { editors } from '../components/editors';
import { EventRow, HolidayRow, TaskRow, spreadByDay } from '../components/agenda';
import { CheckCircle, Group, ProgressBar } from '../components/shared';
import { Card, Empty, IconButton, Page, Section, cx } from '../components/ui';
import { quickAdd } from '../components/Layout';

function greeting(h: number) {
  return h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
}

export default function Dashboard() {
  const d = useData();
  const s = d.settings;
  const now = useNow(15_000);
  const today = startOfDay(now);
  const { w } = useWeather(s.weather.lat, s.weather.lon);
  const { map: holMap } = useHolidays(s.canton);
  const todayHol = (holMap.get(dayKey(now)) ?? []).filter(h => (h.type === 'public' ? s.showHolidays : s.showSchoolHolidays));

  const todayOcc = useMemo(() => spreadByDay(occurrencesBetween(today, endOfDay(today), d)).get(dayKey(today)) ?? [], [d, today]);
  const soon = useMemo(() => occurrencesBetween(endOfDay(today) + 1, endOfDay(addDays(today, 30)), d).filter(o => o.ev.status !== 'cancelled'), [d, today]);
  const nextAppts = soon.filter(o => o.ev.kind === 'appointment').slice(0, 3);
  const important = soon.filter(o => (o.ev.priority === 'high' || o.ev.priority === 'urgent') && o.ev.kind !== 'appointment' && o.ev.study?.kind !== 'final').slice(0, 3);
  const open = d.tasks.filter(t => t.status !== 'done');
  const late = open.filter(t => isLate(t, now));
  const todayTasks = open.filter(t => isLate(t, now) || t.due === dayKey(today))
    .sort((a, b) => Number(isLate(b, now)) - Number(isLate(a, now)) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (taskDueTime(a) ?? 0) - (taskDueTime(b) ?? 0));
  const doneToday = d.tasks.filter(t => t.completedAt && t.completedAt >= today).length;
  const rem = upcomingReminders(today, endOfDay(today), d);
  const order = ['day', 'week', 'month', 'year'];
  const goals = d.goals.filter(g => g.status === 'active').sort((a, b) => order.indexOf(a.period) - order.indexOf(b.period) || PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]).slice(0, 4);
  const habits = d.habits.filter(h => !h.archived && habitDueOn(h, now));
  const habitsDone = habits.filter(h => h.log[dayKey(today)]).length;
  const nextExam = d.exams.filter(x => daysUntil(x.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  const examP = nextExam ? examProgress(nextExam, d) : null;
  const studyToday = d.events.filter(e => e.study && e.study.kind !== 'exam' && dayKey(e.start) === dayKey(today)).sort((a, b) => a.start - b.start);

  const ws = startOfWeek(now, s.weekStart);
  const week = useMemo(() => {
    const by = spreadByDay(occurrencesBetween(ws, endOfDay(addDays(ws, 6)), d));
    return Array.from({ length: 7 }, (_, i) => { const t = addDays(ws, i); return { t, n: (by.get(dayKey(t)) ?? []).length, tasks: d.tasks.filter(x => x.due === dayKey(t) && x.status !== 'done').length }; });
  }, [d, ws]);
  const tracked = d.time.filter(x => x.start >= ws).reduce((a, x) => a + ((x.end ?? now) - x.start), 0);
  const weekDone = d.tasks.filter(t => t.completedAt && t.completedAt >= ws).length;
  const weekDue = d.tasks.filter(t => t.due && t.due >= dayKey(ws) && t.due <= dayKey(addDays(ws, 6)));
  const rate = weekDue.length ? Math.round((weekDue.filter(t => t.status === 'done').length / weekDue.length) * 100) : null;
  const monthKey = dayKey(now).slice(0, 7);
  const spent = d.expenses.filter(x => x.kind === 'actual' && x.date.startsWith(monthKey)).reduce((a, x) => a + x.amount, 0);

  const nextToday = todayOcc.find(o => o.start > now && !o.ev.allDay);
  const summary = [
    todayOcc.length ? `${todayOcc.length} événement${todayOcc.length > 1 ? 's' : ''}` : 'aucun événement',
    `${todayTasks.length} tâche${todayTasks.length > 1 ? 's' : ''} à faire`,
    studyToday.length ? `${studyToday.length} séance${studyToday.length > 1 ? 's' : ''} de révision` : '',
  ].filter(Boolean).join(', ');

  return (
    <Page wide eyebrow={`${fmtDay(now, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${fmtTime(now)}`} title={`${greeting(new Date(now).getHours())}${s.name ? ` ${s.name}` : ''}`}
      subtitle={`Aujourd’hui : ${summary}.${nextToday ? ` Prochain : ${nextToday.ev.title} à ${fmtTime(nextToday.start)}.` : ''}`}
      trailing={<><IconButton label="Rechercher" onClick={() => go('/recherche')}><Search size={18} /></IconButton><IconButton label="Rappels" onClick={() => go('/rappels')}><Bell size={18} /></IconButton></>}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 anim-in">
            <Tile label="Événements aujourd'hui" value={todayOcc.length} onClick={() => go('/calendrier')} />
            <Tile label="Tâches restantes" value={todayTasks.length} hint={`${doneToday} terminée${doneToday > 1 ? 's' : ''} aujourd'hui`} onClick={() => go('/taches')} />
            <Tile label="En retard" value={late.length} danger={late.length > 0} hint={late.length ? 'À rattraper' : 'Rien en retard 👏'} onClick={() => go('/taches')} />
            <Tile label="Habitudes" value={`${habitsDone}/${habits.length}`} hint="cochées aujourd'hui" onClick={() => go('/habitudes')} />
            {nextExam && examP ? <Tile label={nextExam.subject} value={daysUntil(nextExam.date) === 0 ? 'Jour J' : `J-${daysUntil(nextExam.date)}`} hint={`Révisions ${examP.pct} %`} onClick={() => go(`/revisions/${nextExam.id}`)} />
              : <Tile label="Révisions" value="—" hint="Ajouter un examen" onClick={() => go('/revisions')} />}
            {w ? <Tile label={s.weather.name} value={`${Math.round(w.current.temp)}° ${wmo(w.current.code)[1]}`} hint={wmo(w.current.code)[0]} onClick={() => go('/meteo')} />
              : <Tile label="Météo" value="—" hint="Chargement…" onClick={() => go('/meteo')} />}
          </div>

          <Section title="Aujourd'hui" action={<button onClick={() => quickAdd('event')} className="flex items-center gap-1 t-sub font-semibold text-accent"><Plus size={17} /> Ajouter</button>}>
            {todayHol.length > 0 && <Group className="mb-3">{todayHol.map((h, i) => <HolidayRow key={i} h={h} />)}</Group>}
            {todayOcc.length ? <Group>{todayOcc.map(o => <EventRow key={o.key} o={o} />)}</Group>
              : <Card><Empty icon={<span className="text-[34px]">☀️</span>} title="Journée libre" text="Aucun événement prévu aujourd'hui." /></Card>}
          </Section>

          <Section title="Tâches du jour" action={<a href="#/taches" className="t-sub text-accent">Tout voir</a>}>
            {todayTasks.length ? <Group>{todayTasks.slice(0, 6).map(t => <TaskRow key={t.id} t={t} />)}</Group>
              : <Card><Empty icon={<span className="text-[34px]">✅</span>} title={doneToday ? 'Tout est fait, bravo !' : 'Aucune tâche pour aujourd’hui'} action={<button onClick={() => quickAdd('task')} className="t-sub font-semibold text-accent">Ajouter une tâche</button>} /></Card>}
            {todayTasks.length > 6 && <a href="#/taches" className="mt-2 block px-4 t-foot text-accent">+ {todayTasks.length - 6} autres tâches</a>}
          </Section>

          {(nextExam || studyToday.length > 0) && (
            <Section title="Révisions" action={<a href="#/revisions" className="t-sub text-accent">Tout voir</a>}>
              {nextExam && examP && (
                <a href={`#/revisions/${nextExam.id}`} className="press mb-3 flex items-center gap-3 rounded-[18px] bg-surface p-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-white" style={{ background: nextExam.color }}><GraduationCap size={22} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate t-headline">{nextExam.subject}</span>
                    <span className="block t-foot text-label-2">{relDay(keyToTime(nextExam.date))} · {examP.done}/{examP.total} séances faites</span>
                    <ProgressBar value={examP.pct} color={nextExam.color} className="mt-1.5" />
                  </span>
                  <span className="t-title tabular" style={{ color: nextExam.color }}>{daysUntil(nextExam.date) === 0 ? 'J' : `J-${daysUntil(nextExam.date)}`}</span>
                </a>
              )}
              {studyToday.length > 0 && (
                <Group>
                  {studyToday.map(e => (
                    <div key={e.id} className="flex items-center gap-3 pl-4">
                      <CheckCircle done={e.status === 'done'} color={e.color ?? undefined} onClick={() => study.toggleSession(e.id)} />
                      <button onClick={() => editors.viewEvent(e.id)} className="row-inner min-h-[52px] min-w-0 flex-1 py-2 pr-4 text-left">
                        <span className={cx('block truncate t-body', e.status === 'done' && 'text-label-2 line-through')}>{e.title.replace(/^\S+\s/, '')}</span>
                        <span className="block t-foot text-label-2">{fmtTime(e.start)}–{fmtTime(e.end)}</span>
                      </button>
                    </div>
                  ))}
                </Group>
              )}
            </Section>
          )}

          <Section title="Ma semaine">
            <Card className="p-3">
              <div className="grid grid-cols-7 gap-1">
                {week.map(x => {
                  const isToday = dayKey(x.t) === dayKey(today);
                  return (
                    <a key={x.t} href={`#/calendrier?v=day&d=${dayKey(x.t)}`} className={cx('press flex flex-col items-center gap-1 rounded-[12px] py-2', isToday && 'bg-accent-soft')}>
                      <span className={cx('t-cap font-semibold uppercase', isToday ? 'text-accent' : 'text-label-2')}>{new Date(x.t).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '').slice(0, 3)}</span>
                      <span className={cx('t-headline tabular', isToday && 'text-accent')}>{new Date(x.t).getDate()}</span>
                      <span className="flex h-2 gap-[3px]">{Array.from({ length: Math.min(3, x.n) }, (_, i) => <span key={i} className="h-[5px] w-[5px] rounded-full bg-accent" />)}{x.tasks > 0 && <span className="h-[5px] w-[5px] rounded-full bg-green" />}</span>
                    </a>
                  );
                })}
              </div>
            </Card>
          </Section>

          {(nextAppts.length > 0 || important.length > 0) && (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-x-5 xl:grid-cols-2">
              {nextAppts.length > 0 && <Section title="Prochains rendez-vous"><Group>{nextAppts.map(o => <EventRow key={o.key} o={o} showDay />)}</Group></Section>}
              {important.length > 0 && <Section title="À ne pas manquer"><Group>{important.map(o => <EventRow key={o.key} o={o} showDay />)}</Group></Section>}
            </div>
          )}
        </div>

        <div>
          <Section title="Rappels du jour" action={<a href="#/rappels" className="t-sub text-accent">Tout voir</a>}>
            {rem.length ? (
              <Group>
                {rem.map(r => (
                  <button key={r.key} onClick={() => (r.kind === 'event' ? editors.viewEvent(r.refId, r.when) : editors.editTask(r.refId))} className={cx('flex w-full items-center gap-3 pl-4 text-left', r.at < now && 'opacity-55')}>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-red" style={{ background: 'color-mix(in srgb, var(--red) 13%, transparent)' }}><Bell size={16} /></span>
                    <span className="row-inner flex min-h-[54px] min-w-0 flex-1 items-center py-2 pr-4"><span className="min-w-0"><span className="block truncate t-body">{r.title}</span><span className="block t-foot text-label-2">{fmtTime(r.at)} · {r.kind === 'event' ? `début ${fmtTime(r.when)}` : 'échéance de tâche'}</span></span></span>
                  </button>
                ))}
              </Group>
            ) : <Card className="p-4"><p className="t-sub text-label-2">Aucun rappel aujourd’hui.</p></Card>}
          </Section>

          <Section title="Habitudes" action={<a href="#/habitudes" className="t-sub text-accent">Tout voir</a>}>
            {habits.length ? (
              <Card className="p-2">
                {habits.map(h => {
                  const on = !!h.log[dayKey(today)];
                  return (
                    <button key={h.id} onClick={() => actions.toggleHabit(h.id, dayKey(today))} className="press flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left active:bg-fill">
                      <span className={cx('grid h-10 w-10 place-items-center rounded-full text-[19px] transition-all', on && 'anim-pop text-white')} style={{ background: on ? h.color : `color-mix(in srgb, ${h.color} 14%, transparent)` }}>{on ? '✓' : h.emoji}</span>
                      <span className="min-w-0 flex-1"><span className={cx('block truncate t-body', on && 'text-label-2')}>{h.name}</span><span className="block t-foot text-label-2">🔥 {habitStreak(h)} {h.freq.type === 'weekly' ? 'sem.' : 'j'} de suite</span></span>
                    </button>
                  );
                })}
              </Card>
            ) : <Card><Empty icon={<span className="text-[30px]">🌱</span>} title="Aucune habitude" action={<button onClick={() => editors.newHabit()} className="t-sub font-semibold text-accent">Créer une habitude</button>} /></Card>}
          </Section>

          <Section title="Objectifs" action={<a href="#/objectifs" className="t-sub text-accent">Tout voir</a>}>
            {goals.length ? (
              <Group>
                {goals.map(g => (
                  <button key={g.id} onClick={() => editors.editGoal(g.id)} className="w-full pl-4 text-left">
                    <div className="row-inner py-3 pr-4">
                      <div className="flex items-center justify-between gap-2"><span className="truncate t-body">{g.title}</span><span className="t-foot font-semibold text-label-2 tabular">{goalProgress(g)} %</span></div>
                      <ProgressBar value={goalProgress(g)} className="mt-2" />
                      <p className="mt-1 t-foot text-label-2">{{ day: 'Objectif du jour', week: 'Cette semaine', month: 'Ce mois', year: 'Cette année' }[g.period]}{g.deadline ? ` · échéance ${relDay(keyToTime(g.deadline)).toLowerCase()}` : ''}</p>
                    </div>
                  </button>
                ))}
              </Group>
            ) : <Card><Empty icon={<span className="text-[30px]">🎯</span>} title="Aucun objectif" action={<button onClick={() => editors.newGoal({ period: 'day' })} className="t-sub font-semibold text-accent">Fixer un objectif</button>} /></Card>}
          </Section>

          <Section title="Productivité">
            <Group>
              <Line label="Tâches terminées cette semaine" value={String(weekDone)} href="#/stats" />
              <Line label="Taux de réalisation (semaine)" value={rate === null ? '—' : `${rate} %`} href="#/stats" />
              <Line label="Temps suivi cette semaine" value={fmtDuration(tracked)} href="#/temps" />
              <Line label="Dépensé ce mois" value={fmtMoney(spent)} href="#/budget" />
              {s.budgetMonthly ? <div className="px-4 py-3"><ProgressBar value={(spent / s.budgetMonthly) * 100} color={spent > s.budgetMonthly ? 'var(--red)' : 'var(--green)'} /><p className="mt-1 t-foot text-label-2">{fmtMoney(Math.max(0, s.budgetMonthly - spent))} restants sur {fmtMoney(s.budgetMonthly)}</p></div> : null}
            </Group>
          </Section>
        </div>
      </div>
    </Page>
  );
}

function Line({ label, value, href }: { label: string; value: string; href: string }) {
  return <a href={href} className="flex items-center pl-4"><span className="row-inner flex min-h-[50px] flex-1 items-center justify-between gap-2 pr-3"><span className="t-body">{label}</span><span className="flex shrink-0 items-center gap-1 t-body text-label-2 tabular">{value}<ChevronRight size={17} className="text-label-3" /></span></span></a>;
}

function Tile({ label, value, hint, onClick, danger }: { label: string; value: ReactNode; hint?: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick} className="press rounded-[18px] bg-surface p-3.5 text-left">
      <p className="truncate t-foot text-label-2">{label}</p>
      <p className={cx('mt-0.5 truncate text-[26px] leading-8 font-semibold tracking-tight tabular', danger && 'text-red')}>{value}</p>
      {hint && <p className="truncate t-cap text-label-2">{hint}</p>}
    </button>
  );
}
