import { useMemo, useState } from 'react';
import { Plus, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { BUDGET_CATEGORIES, actions, occurrencesBetween, useData } from '../lib/store';
import { addMonths, fmtDay, fmtMoney, fmtMonthYear, keyToTime, startOfMonth } from '../lib/dates';
import { editors } from '../components/editors';
import { Donut, Group, ProgressBar } from '../components/shared';
import { Card, Empty, IconButton, Page, Section, Segmented, Sheet, cx, inputCls } from '../components/ui';

const CAT_COLOR: Record<string, string> = { Alimentation: '#ee8100', Transport: '#2f7ff0', Loisirs: '#9b59d0', Logement: '#55555e', Santé: '#d6457a', Shopping: '#ee5130', Études: '#4f5bd5', Cadeaux: '#e5b93a', Autre: '#8e8e93' };
export const budgetColor = (c: string) => CAT_COLOR[c] ?? '#8e8e93';

export default function BudgetPage() {
  const d = useData();
  const [month, setMonth] = useState(startOfMonth(Date.now()));
  const [kind, setKind] = useState<'actual' | 'planned'>('actual');
  const [editBudget, setEditBudget] = useState(false);
  const key = fmtKey(month);
  const list = d.expenses.filter(x => x.date.startsWith(key));
  const actual = list.filter(x => x.kind === 'actual');
  const planned = list.filter(x => x.kind === 'planned');
  const sum = (l: typeof list) => l.reduce((a, x) => a + x.amount, 0);
  const spent = sum(actual), plannedSum = sum(planned);
  const budget = d.settings.budgetMonthly;
  const shown = (kind === 'actual' ? actual : planned).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const byCat = BUDGET_CATEGORIES.map(c => ({ c, v: sum(actual.filter(x => x.category === c)) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
  const evBudgets = useMemo(() => occurrencesBetween(month, addMonths(month, 1) - 1, d, true).filter(o => o.ev.budget !== null)
    .map(o => ({ o, spent: d.expenses.filter(x => x.eventId === o.ev.id && x.kind === 'actual').reduce((a, x) => a + x.amount, 0) })), [d, month]);
  const groups = new Map<string, typeof shown>();
  shown.forEach(x => groups.set(x.date, [...(groups.get(x.date) ?? []), x]));

  return (
    <Page wide title="Budget et dépenses" subtitle="Suivi en francs suisses (CHF)"
      trailing={<IconButton label="Nouvelle dépense" className="bg-accent text-white" onClick={() => editors.newExpense({ kind })}><Plus size={20} /></IconButton>}>
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex items-center justify-between">
          <IconButton label="Mois précédent" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={20} /></IconButton>
          <p className="t-headline">{fmtMonthYear(month)}</p>
          <IconButton label="Mois suivant" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={20} /></IconButton>
        </div>

        <Card className="mb-6 p-4">
          <div className="flex items-center gap-5">
            <Donut parts={byCat.map(x => ({ value: x.v, color: budgetColor(x.c) }))} size={128}>
              <div><p className="t-cap text-label-2">Dépensé</p><p className="t-headline tabular">{Math.round(spent)}</p><p className="t-cap text-label-2">CHF</p></div>
            </Donut>
            <div className="min-w-0 flex-1 space-y-1.5">
              {byCat.length ? byCat.slice(0, 6).map(x => (
                <div key={x.c} className="flex items-center gap-2 t-sub"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: budgetColor(x.c) }} /><span className="min-w-0 flex-1 truncate">{x.c}</span><span className="text-label-2 tabular">{fmtMoney(x.v)}</span></div>
              )) : <p className="t-sub text-label-2">Aucune dépense réelle ce mois-ci.</p>}
            </div>
          </div>
          <div className="mt-4 border-t border-separator pt-3">
            <div className="flex items-center justify-between">
              <p className="t-sub">Budget mensuel</p>
              <button onClick={() => setEditBudget(true)} className="flex items-center gap-1 t-sub font-semibold text-accent">{budget ? fmtMoney(budget) : 'Définir'}<Pencil size={13} /></button>
            </div>
            {budget ? (<>
              <ProgressBar className="mt-2" value={(spent / budget) * 100} color={spent > budget ? 'var(--red)' : spent > budget * 0.8 ? '#ee8100' : 'var(--green)'} />
              <p className={cx('mt-1 t-foot', spent > budget ? 'font-semibold text-red' : 'text-label-2')}>{spent > budget ? `Dépassé de ${fmtMoney(spent - budget)}` : `${fmtMoney(budget - spent)} restants`}{plannedSum ? ` · ${fmtMoney(plannedSum)} prévus` : ''}</p>
            </>) : <p className="mt-1 t-foot text-label-2">{plannedSum ? `${fmtMoney(plannedSum)} de dépenses prévues` : 'Fixe un budget pour suivre ton reste à dépenser.'}</p>}
          </div>
        </Card>

        {evBudgets.length > 0 && (
          <Section title="Budgets d'événements">
            <Group>
              {evBudgets.map(({ o, spent: s }) => (
                <button key={o.key} onClick={() => editors.viewEvent(o.ev.id, o.start)} className="w-full pl-4 text-left"><div className="row-inner py-3 pr-4">
                  <div className="flex justify-between gap-2"><span className="truncate t-body">{o.ev.title}</span><span className={cx('shrink-0 t-foot font-semibold tabular', s > o.ev.budget! ? 'text-red' : 'text-label-2')}>{fmtMoney(s)} / {fmtMoney(o.ev.budget!)}</span></div>
                  <ProgressBar value={(s / (o.ev.budget || 1)) * 100} color={s > o.ev.budget! ? 'var(--red)' : 'var(--green)'} className="mt-2" />
                  <p className="mt-1 t-foot text-label-2">{fmtDay(o.start, { day: 'numeric', month: 'long' })}</p>
                </div></button>
              ))}
            </Group>
          </Section>
        )}

        <Segmented className="mb-4" value={kind} onChange={setKind} options={[{ value: 'actual', label: `Réelles · ${fmtMoney(spent)}` }, { value: 'planned', label: `Prévues · ${fmtMoney(plannedSum)}` }]} />
        {shown.length ? (
          <div className="space-y-5">
            {[...groups.entries()].map(([k, l]) => (
              <section key={k}>
                <h3 className="mb-1.5 flex justify-between px-1 t-foot font-semibold uppercase tracking-wide text-label-2"><span>{fmtDay(keyToTime(k))}</span><span className="tabular">{fmtMoney(sum(l))}</span></h3>
                <Group>
                  {l.map(x => (
                    <button key={x.id} onClick={() => editors.editExpense(x.id)} className="flex w-full items-center gap-3 pl-4 text-left">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full t-foot font-bold text-white" style={{ background: budgetColor(x.category) }}>{x.category.slice(0, 1)}</span>
                      <span className="row-inner flex min-h-[54px] min-w-0 flex-1 items-center gap-2 py-2 pr-4">
                        <span className="min-w-0 flex-1"><span className="block truncate t-body">{x.title}</span><span className="block truncate t-foot text-label-2">{x.category}{x.eventId ? ` · ${d.events.find(e => e.id === x.eventId)?.title ?? ''}` : ''}{x.note ? ` · ${x.note}` : ''}</span></span>
                        <span className="shrink-0 t-body font-semibold tabular">{fmtMoney(x.amount)}</span>
                      </span>
                    </button>
                  ))}
                </Group>
              </section>
            ))}
          </div>
        ) : <Card><Empty icon={<span className="text-[34px]">{kind === 'actual' ? '🧾' : '📝'}</span>} title={kind === 'actual' ? 'Aucune dépense' : 'Aucune dépense prévue'} action={<button onClick={() => editors.newExpense({ kind, date: fmtKey(month) === fmtKey(Date.now()) ? undefined : `${key}-01` })} className="t-sub font-semibold text-accent">Ajouter</button>} /></Card>}
      </div>
      <BudgetSheet open={editBudget} onClose={() => setEditBudget(false)} />
    </Page>
  );
}

const fmtKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

function BudgetSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const d = useData();
  const [v, setV] = useState(String(d.settings.budgetMonthly ?? ''));
  return (
    <Sheet open={open} onClose={onClose} title="Budget mensuel" action={() => { actions.setSettings({ budgetMonthly: +v > 0 ? +v : null }); onClose(); }}>
      <div className="pb-4">
        <input type="number" inputMode="decimal" min={0} className={cx(inputCls, '!bg-surface text-center text-[32px] font-semibold')} placeholder="0" value={v} onChange={e => setV(e.target.value)} autoFocus />
        <p className="mt-2 text-center t-foot text-label-2">CHF par mois · laisse vide pour aucun budget</p>
      </div>
    </Sheet>
  );
}
