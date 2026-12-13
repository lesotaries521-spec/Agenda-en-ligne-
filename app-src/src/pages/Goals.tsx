import { useState } from 'react';
import { Plus, Calendar } from 'lucide-react';
import { actions, goalProgress, useData } from '../lib/store';
import { DAY, PRIORITY_COLOR, PRIORITY_LABEL, PRIORITY_RANK, keyToTime, relDay, startOfDay } from '../lib/dates';
import type { Goal, GoalPeriod } from '../lib/types';
import { editors } from '../components/editors';
import { CheckCircle, Pill, ProgressBar } from '../components/shared';
import { Card, Empty, IconButton, Page, Segmented, cx } from '../components/ui';

const PERIOD: Record<GoalPeriod, string> = { day: 'Jour', week: 'Semaine', month: 'Mois', year: 'Année' };

export default function GoalsPage() {
  const d = useData();
  const [p, setP] = useState<GoalPeriod | 'all'>('all');
  const list = d.goals.filter(g => p === 'all' || g.period === p);
  const active = list.filter(g => g.status === 'active').sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (a.deadline ?? '9').localeCompare(b.deadline ?? '9'));
  const done = list.filter(g => g.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  const dropped = list.filter(g => g.status === 'abandoned');
  const avg = active.length ? Math.round(active.reduce((s, g) => s + goalProgress(g), 0) / active.length) : 0;

  return (
    <Page wide title="Mes objectifs" subtitle={active.length ? `${active.length} en cours · progression moyenne ${avg} %` : 'Fixe-toi des objectifs et découpe-les en étapes'}
      trailing={<IconButton label="Nouvel objectif" className="bg-accent text-white" onClick={() => editors.newGoal({ period: p === 'all' ? 'week' : p })}><Plus size={20} /></IconButton>}>
      <div className="mx-auto max-w-3xl">
        <Segmented className="mb-5" value={p} onChange={setP} options={[{ value: 'all', label: 'Tous' }, { value: 'day', label: 'Jour' }, { value: 'week', label: 'Semaine' }, { value: 'month', label: 'Mois' }, { value: 'year', label: 'Année' }]} />
        {active.length ? <div className="grid gap-3 sm:grid-cols-2">{active.map(g => <GoalCard key={g.id} g={g} />)}</div>
          : <Card><Empty icon={<span className="text-[36px]">🎯</span>} title="Aucun objectif en cours" text="Exemple : « Réviser les 3 chapitres de criminologie » avec une étape par chapitre." action={<button onClick={() => editors.newGoal()} className="t-sub font-semibold text-accent">Créer un objectif</button>} /></Card>}
        {done.length > 0 && (
          <section className="mt-8">
            <h3 className="mb-2 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">Atteints 🏆 · {done.length}</h3>
            <div className="grid gap-3 sm:grid-cols-2">{done.map(g => <GoalCard key={g.id} g={g} />)}</div>
          </section>
        )}
        {dropped.length > 0 && (
          <section className="mt-8 opacity-70">
            <h3 className="mb-2 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">Abandonnés · {dropped.length}</h3>
            <div className="grid gap-3 sm:grid-cols-2">{dropped.map(g => <GoalCard key={g.id} g={g} />)}</div>
          </section>
        )}
      </div>
    </Page>
  );
}

function GoalCard({ g }: { g: Goal }) {
  const prog = goalProgress(g);
  const left = g.deadline ? Math.round((keyToTime(g.deadline) - startOfDay()) / DAY) : null;
  const done = g.status === 'done';
  return (
    <div className="rounded-[18px] bg-surface p-4 anim-in">
      <button onClick={() => editors.editGoal(g.id)} className="block w-full text-left">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap gap-1.5">
              <Pill className="bg-fill text-label-2">{PERIOD[g.period]}</Pill>
              {g.priority !== 'medium' && <Pill color={PRIORITY_COLOR[g.priority]}>{PRIORITY_LABEL[g.priority]}</Pill>}
            </div>
            <p className={cx('t-headline', done && 'text-label-2')}>{g.title}</p>
            {g.description && <p className="mt-0.5 line-clamp-2 t-foot text-label-2">{g.description}</p>}
          </div>
          <span className={cx('shrink-0 text-[24px] font-bold tabular tracking-tight', done ? 'text-green' : 'text-accent')}>{prog}<span className="text-[14px]">%</span></span>
        </div>
        <ProgressBar value={prog} className="mt-3" color={done ? 'var(--green)' : undefined} />
        {g.deadline && (
          <p className={cx('mt-2 flex items-center gap-1 t-foot', left !== null && left < 0 && !done ? 'font-semibold text-red' : 'text-label-2')}>
            <Calendar size={12} /> {done ? 'Échéance' : left! < 0 ? 'Dépassé' : left === 0 ? "Aujourd'hui" : `${left} j restants`} · {relDay(keyToTime(g.deadline))}
          </p>
        )}
      </button>
      {g.steps.length > 0 && (
        <div className="mt-3 space-y-0.5 border-t border-separator pt-2">
          {g.steps.map(s => (
            <div key={s.id} className="flex items-center gap-2.5 py-1">
              <CheckCircle done={s.done} onClick={() => actions.toggleGoalStep(g.id, s.id)} color={done ? 'var(--green)' : undefined} />
              <span className={cx('t-sub', s.done && 'text-label-2 line-through')}>{s.title}</span>
            </div>
          ))}
        </div>
      )}
      {!g.steps.length && g.status === 'active' && (
        <div className="mt-3 flex gap-2">
          {[25, 50, 75, 100].map(v => (
            <button key={v} onClick={() => actions.saveGoal({ ...g, progress: v, status: v === 100 ? 'done' : 'active', completedAt: v === 100 ? Date.now() : null })}
              className={cx('press h-8 flex-1 rounded-full t-foot font-semibold', (g.progress ?? 0) >= v ? 'bg-accent text-white' : 'bg-fill text-label-2')}>{v} %</button>
          ))}
        </div>
      )}
    </div>
  );
}
