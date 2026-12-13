import { Plus } from 'lucide-react';
import { actions, habitDueOn, habitRate, habitStreak, useData } from '../lib/store';
import { addDays, dayKey, startOfDay, startOfWeek } from '../lib/dates';
import type { Habit } from '../lib/types';
import { editors } from '../components/editors';
import { Card, Empty, IconButton, Page, cx } from '../components/ui';

const WD = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

export default function HabitsPage() {
  const d = useData();
  const list = d.habits.filter(h => !h.archived);
  const todayDue = list.filter(h => habitDueOn(h, Date.now()));
  const doneToday = todayDue.filter(h => h.log[dayKey()]).length;
  const pct = todayDue.length ? Math.round((doneToday / todayDue.length) * 100) : 0;

  return (
    <Page wide title="Mes habitudes" subtitle={todayDue.length ? `${doneToday} sur ${todayDue.length} aujourd'hui` : 'Construis tes routines jour après jour'}
      trailing={<IconButton label="Nouvelle habitude" className="bg-accent text-white" onClick={() => editors.newHabit()}><Plus size={20} /></IconButton>}>
      <div className="mx-auto max-w-3xl">
        {todayDue.length > 0 && (
          <Card className="mb-6 flex items-center gap-4 p-4">
            <Ring pct={pct} />
            <div>
              <p className="t-headline">{pct === 100 ? 'Journée parfaite 🎉' : pct >= 50 ? 'Bien parti !' : 'C’est parti pour aujourd’hui'}</p>
              <p className="t-sub text-label-2">Touche une habitude pour la cocher. Les 7 cases montrent ta semaine.</p>
            </div>
          </Card>
        )}
        {list.length ? <div className="space-y-3">{list.map(h => <HabitCard key={h.id} h={h} />)}</div>
          : <Card><Empty icon={<span className="text-[36px]">🌱</span>} title="Aucune habitude" text="Méditer, lire, boire de l’eau, faire du sport…" action={<button onClick={() => editors.newHabit()} className="t-sub font-semibold text-accent">Créer une habitude</button>} /></Card>}
      </div>
    </Page>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 26, c = 2 * Math.PI * r;
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="-rotate-90"><circle cx="32" cy="32" r={r} fill="none" stroke="var(--fill)" strokeWidth="7" /><circle cx="32" cy="32" r={r} fill="none" stroke="var(--accent)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(pct / 100) * c} ${c}`} className="transition-all duration-700" /></svg>
      <span className="absolute inset-0 grid place-items-center t-sub font-bold tabular">{pct}%</span>
    </div>
  );
}

function HabitCard({ h }: { h: Habit }) {
  const d = useData();
  const ws = startOfWeek(Date.now(), d.settings.weekStart);
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const streak = habitStreak(h);
  const rate = habitRate(h, 30);
  const today = startOfDay();
  const weekDone = week.filter(t => h.log[dayKey(t)]).length;
  const freqTxt = h.freq.type === 'daily' ? 'Chaque jour' : h.freq.type === 'weekly' ? `${h.freq.times} fois par semaine · ${weekDone}/${h.freq.times}` : h.freq.days.map(i => ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'][i]).join(', ');
  // 12 dernières semaines (petite carte de chaleur)
  const heat = Array.from({ length: 84 }, (_, i) => addDays(today, i - 83));
  return (
    <div className="rounded-[18px] bg-surface p-4 anim-in">
      <button onClick={() => editors.editHabit(h.id)} className="flex w-full items-center gap-3 text-left">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-[21px]" style={{ background: `color-mix(in srgb, ${h.color} 15%, transparent)` }}>{h.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate t-headline">{h.name}</span>
          <span className="block truncate t-foot text-label-2">{freqTxt}</span>
        </span>
        <span className="text-right">
          <span className="block t-headline tabular">🔥 {streak}</span>
          <span className="block t-cap text-label-2">{rate} % sur 30 j</span>
        </span>
      </button>
      <div className="mt-3 grid grid-cols-7 gap-1.5">
        {week.map(t => {
          const k = dayKey(t), on = !!h.log[k], due = habitDueOn(h, t), future = t > today;
          return (
            <button key={k} disabled={future} onClick={() => { actions.toggleHabit(h.id, k); try { navigator.vibrate?.(8); } catch { /* */ } }}
              className={cx('press flex flex-col items-center gap-1 rounded-[10px] py-1.5', future && 'opacity-35')} aria-label={`${k} ${on ? 'fait' : 'pas fait'}`}>
              <span className={cx('t-cap font-semibold', k === dayKey() ? 'text-accent' : 'text-label-2')}>{WD[new Date(t).getDay()]}</span>
              <span className={cx('grid h-8 w-8 place-items-center rounded-full text-[14px] font-bold text-white transition-all', on && 'anim-pop', !on && (due ? 'border-2 border-fill-2' : 'border border-dashed border-fill-2'))}
                style={on ? { background: h.color } : undefined}>{on ? '✓' : ''}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 grid grid-flow-col grid-rows-7 gap-[3px]" aria-label="12 dernières semaines">
        {heat.map(t => <span key={t} className="aspect-square rounded-[2px]" style={{ background: h.log[dayKey(t)] ? h.color : 'var(--fill)' }} />)}
      </div>
    </div>
  );
}
