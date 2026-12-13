import { useMemo, useState } from 'react';
import { Plus, ArrowUpDown } from 'lucide-react';
import { actions, isLate, newTask, taskDueTime, useData } from '../lib/store';
import { PRIORITY_LABEL, PRIORITY_RANK, addDays, dayKey, startOfDay } from '../lib/dates';
import type { Priority, Task } from '../lib/types';
import { editors } from '../components/editors';
import { TaskRow } from '../components/agenda';
import { Group } from '../components/shared';
import { Card, Chip, Empty, IconButton, Page, Segmented, cx, toast } from '../components/ui';

type Filter = 'today' | 'upcoming' | 'late' | 'all' | 'done';
type Sort = 'auto' | 'due' | 'priority' | 'created';

/** Tri « auto » : en retard d'abord, puis urgence, puis échéance la plus proche. */
function score(t: Task) {
  const due = taskDueTime(t);
  return [Number(!isLate(t)), PRIORITY_RANK[t.priority], due ?? Number.MAX_SAFE_INTEGER, t.createdAt];
}
function cmp(a: number[], b: number[]) { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; }

export default function TasksPage() {
  const d = useData();
  const [filter, setFilter] = useState<Filter>('today');
  const [sort, setSort] = useState<Sort>('auto');
  const [cat, setCat] = useState<string | null>(null);
  const [prio, setPrio] = useState<Priority | null>(null);
  const [quick, setQuick] = useState('');
  const todayK = dayKey();
  const weekEnd = dayKey(addDays(startOfDay(), 7));

  const counts = {
    today: d.tasks.filter(t => t.status !== 'done' && (t.due === todayK || isLate(t))).length,
    upcoming: d.tasks.filter(t => t.status !== 'done' && t.due && t.due > todayK).length,
    late: d.tasks.filter(t => isLate(t)).length,
    all: d.tasks.filter(t => t.status !== 'done').length,
    done: d.tasks.filter(t => t.status === 'done').length,
  };

  const list = useMemo(() => {
    let l = d.tasks.filter(t => {
      if (filter === 'done') return t.status === 'done';
      if (t.status === 'done') return false;
      if (filter === 'today') return t.due === todayK || isLate(t);
      if (filter === 'upcoming') return !!t.due && t.due > todayK;
      if (filter === 'late') return isLate(t);
      return true;
    });
    if (cat) l = l.filter(t => t.categoryId === cat);
    if (prio) l = l.filter(t => t.priority === prio);
    if (filter === 'done') return l.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
    if (sort === 'auto') return l.sort((a, b) => cmp(score(a), score(b)));
    if (sort === 'due') return l.sort((a, b) => (taskDueTime(a) ?? Infinity) - (taskDueTime(b) ?? Infinity));
    if (sort === 'priority') return l.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || (taskDueTime(a) ?? Infinity) - (taskDueTime(b) ?? Infinity));
    return l.sort((a, b) => b.createdAt - a.createdAt);
  }, [d.tasks, filter, sort, cat, prio, todayK]);

  const groups = useMemo(() => {
    if (filter !== 'all' && filter !== 'upcoming') return [['', list]] as [string, Task[]][];
    const g: Record<string, Task[]> = { 'En retard': [], "Aujourd'hui": [], Demain: [], '7 prochains jours': [], 'Plus tard': [], 'Sans échéance': [] };
    const tomorrow = dayKey(addDays(startOfDay(), 1));
    for (const t of list) {
      if (isLate(t)) g['En retard'].push(t);
      else if (!t.due) g['Sans échéance'].push(t);
      else if (t.due === todayK) g["Aujourd'hui"].push(t);
      else if (t.due === tomorrow) g.Demain.push(t);
      else if (t.due <= weekEnd) g['7 prochains jours'].push(t);
      else g['Plus tard'].push(t);
    }
    return Object.entries(g).filter(([, v]) => v.length);
  }, [list, filter, todayK, weekEnd]);

  function addQuick() {
    const title = quick.trim();
    if (!title) return;
    // « !! » = urgent, « ! » = élevée ; « demain » = échéance demain
    let p: Priority = 'medium', due: string | null = filter === 'today' ? todayK : null, txt = title;
    if (/!!/.test(txt)) { p = 'urgent'; txt = txt.replace(/!!/g, ''); } else if (/!/.test(txt)) { p = 'high'; txt = txt.replace(/!/g, ''); }
    if (/\bdemain\b/i.test(txt)) { due = dayKey(addDays(startOfDay(), 1)); txt = txt.replace(/\bdemain\b/i, ''); }
    else if (/\baujourd'?hui\b/i.test(txt)) { due = todayK; txt = txt.replace(/\baujourd'?hui\b/i, ''); }
    actions.saveTask(newTask({ title: txt.replace(/\s+/g, ' ').trim() || title, priority: p, due, categoryId: cat }));
    setQuick('');
    toast('Tâche ajoutée');
  }

  const doneRate = d.tasks.length ? Math.round((counts.done / d.tasks.length) * 100) : 0;

  return (
    <Page wide title="Mes tâches" subtitle={`${counts.all} à faire · ${counts.done} terminée${counts.done > 1 ? 's' : ''} (${doneRate} %)`}
      trailing={<IconButton label="Nouvelle tâche" className="bg-accent text-white" onClick={() => editors.newTask({ due: filter === 'today' ? todayK : null, categoryId: cat })}><Plus size={20} /></IconButton>}>
      <div className="mx-auto max-w-3xl">
        <div className="no-scrollbar -mx-5 mb-3 flex gap-2 overflow-x-auto px-5">
          {([['today', "Aujourd'hui"], ['upcoming', 'À venir'], ['late', 'En retard'], ['all', 'Toutes'], ['done', 'Terminées']] as [Filter, string][]).map(([k, l]) => (
            <Chip key={k} active={filter === k} onClick={() => setFilter(k)}>{l}<span className={cx('ml-1.5 tabular', filter === k ? 'opacity-70' : k === 'late' && counts.late ? 'font-bold text-red' : 'text-label-2')}>{counts[k]}</span></Chip>
          ))}
        </div>

        <div className="mb-4 flex items-center gap-2 rounded-[14px] bg-surface pl-4">
          <Plus size={20} className="shrink-0 text-accent" />
          <input value={quick} onChange={e => setQuick(e.target.value)} onKeyDown={e => e.key === 'Enter' && addQuick()} placeholder="Ajout rapide… (! élevée, !! urgente, « demain »)"
            className="min-w-0 flex-1 bg-transparent py-3.5 t-body outline-none placeholder:text-label-3" />
          {quick && <button onClick={addQuick} className="px-4 t-headline text-accent">OK</button>}
        </div>

        <details className="group mb-4">
          <summary className="flex cursor-pointer list-none items-center gap-2 px-1 t-sub font-semibold text-accent"><ArrowUpDown size={15} /> Trier et filtrer{(cat || prio || sort !== 'auto') && <span className="h-2 w-2 rounded-full bg-accent" />}</summary>
          <div className="mt-3 space-y-3 rounded-[14px] bg-surface p-3">
            <Segmented value={sort} onChange={setSort} options={[{ value: 'auto', label: 'Intelligent' }, { value: 'due', label: 'Échéance' }, { value: 'priority', label: 'Priorité' }, { value: 'created', label: 'Récentes' }]} />
            <div className="flex flex-wrap gap-2">
              {(['urgent', 'high', 'medium', 'low'] as Priority[]).map(p => <Chip key={p} active={prio === p} onClick={() => setPrio(prio === p ? null : p)}>{PRIORITY_LABEL[p]}</Chip>)}
            </div>
            <div className="flex flex-wrap gap-2">
              {d.categories.map(c => <Chip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: c.color }} />{c.name}</Chip>)}
            </div>
            {sort === 'auto' && <p className="t-foot text-label-2">Tri intelligent : tâches en retard, puis urgentes, puis échéance la plus proche.</p>}
          </div>
        </details>

        {list.length ? (
          <div className="space-y-5">
            {groups.map(([title, l]) => (
              <section key={title}>
                {title && <h3 className={cx('mb-1.5 px-1 t-foot font-semibold uppercase tracking-wide', title === 'En retard' ? 'text-red' : 'text-label-2')}>{title} · {l.length}</h3>}
                <Group>{l.map(t => <TaskRow key={t.id} t={t} />)}</Group>
              </section>
            ))}
            {filter === 'done' && list.length > 0 && (
              <button onClick={() => { list.forEach(t => actions.deleteTask(t.id)); toast('Tâches terminées supprimées'); }} className="mx-auto block t-sub text-red">Supprimer les tâches terminées</button>
            )}
          </div>
        ) : (
          <Card><Empty icon={<span className="text-[36px]">{filter === 'late' ? '👏' : filter === 'done' ? '📋' : '✨'}</span>}
            title={filter === 'late' ? 'Aucun retard' : filter === 'done' ? 'Rien de terminé pour l’instant' : filter === 'today' ? 'Rien pour aujourd’hui' : 'Aucune tâche'}
            text={filter === 'today' ? 'Utilise l’ajout rapide ci-dessus.' : undefined} /></Card>
        )}
      </div>
    </Page>
  );
}

