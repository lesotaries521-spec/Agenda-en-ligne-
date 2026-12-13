import { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { categoryOf, habitRate, isLate, occurrencesBetween, useData } from '../lib/store';
import { DAY, MIN, addDays, addMonths, dayKey, fmtDateShort, fmtDay, fmtDuration, fmtMoney, fmtTime, startOfDay, startOfMonth, startOfWeek, STATUS_LABEL, PRIORITY_LABEL } from '../lib/dates';
import { toCSV } from '../lib/ics';
import { shareOrDownload } from '../lib/files';
import { Bars, Donut, Group, ProgressBar } from '../components/shared';
import { Button, Card, Page, Section, Segmented, cx, toast } from '../components/ui';
import { budgetColor } from './Budget';

type Period = 'week' | 'month' | 'year';

export default function StatsPage() {
  const d = useData();
  const [p, setP] = useState<Period>('week');
  const now = Date.now();
  const from = p === 'week' ? startOfWeek(now, d.settings.weekStart) : p === 'month' ? startOfMonth(now) : new Date(new Date(now).getFullYear(), 0, 1).getTime();
  const to = p === 'week' ? addDays(from, 7) - 1 : p === 'month' ? addMonths(from, 1) - 1 : new Date(new Date(now).getFullYear() + 1, 0, 1).getTime() - 1;
  const label = p === 'week' ? 'cette semaine' : p === 'month' ? 'ce mois-ci' : 'cette année';

  const st = useMemo(() => {
    const occ = occurrencesBetween(from, to, d, true);
    const evs = occ.filter(o => o.ev.kind === 'event'), appts = occ.filter(o => o.ev.kind === 'appointment');
    const scheduled = occ.filter(o => !o.ev.allDay && o.ev.status !== 'cancelled').reduce((a, o) => a + (o.end - o.start), 0);
    const tasksDue = d.tasks.filter(t => t.due && t.due >= dayKey(from) && t.due <= dayKey(to));
    const doneIn = d.tasks.filter(t => t.completedAt && t.completedAt >= from && t.completedAt <= to);
    const time = d.time.filter(x => x.end && x.start >= from && x.start <= to);
    const tracked = time.reduce((a, x) => a + (x.end! - x.start), 0);
    const exp = d.expenses.filter(x => x.kind === 'actual' && x.date >= dayKey(from) && x.date <= dayKey(to));
    const spent = exp.reduce((a, x) => a + x.amount, 0);
    const byCatEv = new Map<string, number>();
    occ.forEach(o => byCatEv.set(o.ev.categoryId ?? '', (byCatEv.get(o.ev.categoryId ?? '') ?? 0) + 1));
    const byCatTime = new Map<string, number>();
    time.forEach(x => byCatTime.set(x.categoryId ?? '', (byCatTime.get(x.categoryId ?? '') ?? 0) + (x.end! - x.start)));
    const byExp = new Map<string, number>();
    exp.forEach(x => byExp.set(x.category, (byExp.get(x.category) ?? 0) + x.amount));
    // série : tâches terminées par jour (semaine/mois) ou par mois (année)
    const series = p === 'year'
      ? Array.from({ length: 12 }, (_, i) => { const a = new Date(new Date(from).getFullYear(), i, 1).getTime(), b = addMonths(a, 1); return { label: new Date(a).toLocaleDateString('fr-FR', { month: 'narrow' }), value: doneIn.filter(t => t.completedAt! >= a && t.completedAt! < b).length, highlight: new Date(now).getMonth() === i }; })
      : Array.from({ length: Math.round((to + 1 - from) / DAY) }, (_, i) => { const a = addDays(from, i); return { label: p === 'week' ? new Date(a).toLocaleDateString('fr-FR', { weekday: 'short' }).slice(0, 2) : String(new Date(a).getDate()), value: doneIn.filter(t => t.completedAt! >= a && t.completedAt! < a + DAY).length, highlight: dayKey(a) === dayKey() }; });
    const habits = d.habits.filter(h => !h.archived);
    const habitAvg = habits.length ? Math.round(habits.reduce((a, h) => a + habitRate(h, p === 'week' ? 7 : p === 'month' ? 30 : 365), 0) / habits.length) : 0;
    const realized = occ.filter(o => o.ev.status !== 'cancelled' && (o.ev.status === 'done' || o.end < now)).length;
    const goalsIn = d.goals.filter(g => (g.completedAt && g.completedAt >= from && g.completedAt <= to) || (g.status !== 'done' && g.deadline && g.deadline >= dayKey(from) && g.deadline <= dayKey(to)));
    const goalRate = goalsIn.length ? Math.round((goalsIn.filter(g => g.status === 'done').length / goalsIn.length) * 100) : null;
    const habitSeries = p === 'year'
      ? Array.from({ length: 12 }, (_, i) => { const a = new Date(new Date(from).getFullYear(), i, 1).getTime(), b = addMonths(a, 1); let n = 0; d.habits.forEach(h => Object.keys(h.log).forEach(k => { const t = new Date(`${k}T00:00`).getTime(); if (t >= a && t < b) n++; })); return { label: new Date(a).toLocaleDateString('fr-FR', { month: 'narrow' }), value: n, highlight: new Date(now).getMonth() === i }; })
      : Array.from({ length: Math.round((to + 1 - from) / DAY) }, (_, i) => { const k = dayKey(addDays(from, i)); return { label: p === 'week' ? new Date(addDays(from, i)).toLocaleDateString('fr-FR', { weekday: 'short' }).slice(0, 2) : String(i + 1), value: d.habits.filter(h => h.log[k]).length, highlight: k === dayKey() }; });
    return { realized, goalRate, habitSeries, occ, evs, appts, scheduled, tasksDue, doneIn, tracked, spent, byCatEv, byCatTime, byExp, series, habitAvg, goalsDone: d.goals.filter(g => g.completedAt && g.completedAt >= from && g.completedAt <= to).length, late: d.tasks.filter(t => isLate(t)).length };
  }, [d, from, to, p, now]);

  const rate = st.tasksDue.length ? Math.round((st.tasksDue.filter(t => t.status === 'done').length / st.tasksDue.length) * 100) : 0;

  function exportCSV(kind: 'events' | 'tasks' | 'time' | 'expenses') {
    let rows: (string | number | null)[][] = [];
    if (kind === 'events') rows = [['Type', 'Titre', 'Début', 'Fin', 'Journée entière', 'Lieu', 'Catégorie', 'Statut', 'Priorité', 'Participants', 'Description'],
      ...st.occ.map(o => [o.ev.kind === 'appointment' ? 'Rendez-vous' : 'Événement', o.ev.title, `${fmtDateShort(o.start)} ${fmtTime(o.start)}`, `${fmtDateShort(o.end)} ${fmtTime(o.end)}`, o.ev.allDay ? 'oui' : 'non', o.ev.location, categoryOf(o.ev.categoryId, d)?.name ?? '', STATUS_LABEL[o.ev.status], PRIORITY_LABEL[o.ev.priority], o.ev.participants.map(x => x.name || x.email).join(', '), o.ev.description])];
    if (kind === 'tasks') rows = [['Titre', 'Échéance', 'Priorité', 'Catégorie', 'Statut', 'Sous-tâches', 'Estimé (min)', 'Créée le', 'Terminée le'],
      ...d.tasks.map(t => [t.title, t.due ? `${t.due}${t.dueTime ? ' ' + t.dueTime : ''}` : '', PRIORITY_LABEL[t.priority], categoryOf(t.categoryId, d)?.name ?? '', t.status === 'done' ? 'Terminée' : isLate(t) ? 'En retard' : t.status === 'doing' ? 'En cours' : 'À faire', `${t.subtasks.filter(s => s.done).length}/${t.subtasks.length}`, t.estimateMin, fmtDateShort(t.createdAt), t.completedAt ? fmtDateShort(t.completedAt) : ''])];
    if (kind === 'time') rows = [['Activité', 'Catégorie', 'Source', 'Début', 'Fin', 'Durée (min)'],
      ...d.time.filter(x => x.end && x.start >= from && x.start <= to).map(x => [x.label, categoryOf(x.categoryId, d)?.name ?? '', x.source, `${fmtDateShort(x.start)} ${fmtTime(x.start)}`, `${fmtDateShort(x.end!)} ${fmtTime(x.end!)}`, Math.round((x.end! - x.start) / MIN)])];
    if (kind === 'expenses') rows = [['Date', 'Libellé', 'Catégorie', 'Type', 'Montant (CHF)', 'Note'],
      ...d.expenses.filter(x => x.date >= dayKey(from) && x.date <= dayKey(to)).map(x => [x.date, x.title, x.category, x.kind === 'actual' ? 'Réelle' : 'Prévue', x.amount.toFixed(2), x.note])];
    const names = { events: 'evenements', tasks: 'taches', time: 'temps', expenses: 'depenses' };
    shareOrDownload(`agenda-${names[kind]}-${dayKey()}.csv`, toCSV(rows), 'text/csv');
    toast('Fichier CSV prêt (ouvre-le avec Excel ou Numbers)');
  }

  return (
    <Page wide title="Statistiques et rapports" subtitle={`Ton activité ${label}`}>
      <div className="mx-auto max-w-4xl">
        <Segmented className="mb-5 print:hidden" value={p} onChange={setP} options={[{ value: 'week', label: 'Semaine' }, { value: 'month', label: 'Mois' }, { value: 'year', label: 'Année' }]} />
        <p className="mb-4 hidden t-sub text-label-2 print:block">Rapport du {fmtDay(from, { day: 'numeric', month: 'long', year: 'numeric' })} au {fmtDay(to, { day: 'numeric', month: 'long', year: 'numeric' })}</p>

        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Kpi label="Événements réalisés" value={st.realized} hint={`sur ${st.evs.length + st.appts.length} prévus`} />
          <Kpi label="Rendez-vous" value={st.appts.length} />
          <Kpi label="Temps planifié" value={fmtDuration(st.scheduled)} />
          <Kpi label="Temps suivi" value={fmtDuration(st.tracked)} />
          <Kpi label="Tâches terminées" value={st.doneIn.length} />
          <Kpi label="Taux de réalisation" value={`${rate} %`} hint={`${st.tasksDue.length} échéance${st.tasksDue.length > 1 ? 's' : ''}`} />
          <Kpi label="Habitudes" value={`${st.habitAvg} %`} hint="régularité" />
          <Kpi label="Objectifs atteints" value={st.goalRate === null ? '—' : `${st.goalRate} %`} hint={`${st.goalsDone} atteint${st.goalsDone > 1 ? 's' : ''}`} />
          <Kpi label="En retard" value={st.late} hint="tâches à rattraper" />
          <Kpi label="Dépenses" value={fmtMoney(st.spent)} />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-5 lg:grid-cols-2">
          <Section title="Tâches terminées">
            <Card className="p-4"><Bars data={st.series} height={150} color="var(--green)" />{st.late > 0 && <p className="mt-2 t-foot text-red">{st.late} tâche{st.late > 1 ? 's' : ''} en retard actuellement</p>}</Card>
          </Section>
          <Section title="Évolution des habitudes" footer="Nombre d’habitudes cochées">
            <Card className="p-4"><Bars data={st.habitSeries} height={150} color="#9b59d0" /></Card>
          </Section>
          <Section title="Événements par catégorie">
            <Breakdown entries={[...st.byCatEv.entries()].map(([id, v]) => ({ name: categoryOf(id || null, d)?.name ?? 'Sans catégorie', color: categoryOf(id || null, d)?.color ?? '#8e8e93', v, txt: String(v) }))} />
          </Section>
          <Section title="Temps par catégorie">
            <Breakdown entries={[...st.byCatTime.entries()].map(([id, v]) => ({ name: categoryOf(id || null, d)?.name ?? 'Sans catégorie', color: categoryOf(id || null, d)?.color ?? '#8e8e93', v, txt: fmtDuration(v) }))} />
          </Section>
          <Section title="Dépenses par catégorie">
            <Breakdown entries={[...st.byExp.entries()].map(([c, v]) => ({ name: c, color: budgetColor(c), v, txt: fmtMoney(v) }))} />
          </Section>
        </div>

        <Section title="Exporter" className="print:hidden" footer="CSV compatible Excel, Numbers et Google Sheets. Le PDF utilise l’impression du navigateur : choisis « Enregistrer en PDF ».">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Button variant="gray" size="md" onClick={() => exportCSV('events')}><FileSpreadsheet size={17} /> Événements</Button>
            <Button variant="gray" size="md" onClick={() => exportCSV('tasks')}><FileSpreadsheet size={17} /> Tâches</Button>
            <Button variant="gray" size="md" onClick={() => exportCSV('time')}><FileSpreadsheet size={17} /> Temps</Button>
            <Button variant="gray" size="md" onClick={() => exportCSV('expenses')}><FileSpreadsheet size={17} /> Dépenses</Button>
            <Button variant="tinted" size="md" className="col-span-2 sm:col-span-2" onClick={() => window.print()}><FileText size={17} /> Rapport PDF</Button>
          </div>
        </Section>
        <p className="mt-2 hidden text-center t-foot text-label-2 print:block">Généré par Agenda le {fmtDay(Date.now(), { day: 'numeric', month: 'long', year: 'numeric' })} à {fmtTime(Date.now())}</p>
        <span className="hidden">{startOfDay()}</span>
      </div>
    </Page>
  );
}

function Kpi({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-[16px] bg-surface p-3.5 print:border print:border-separator">
      <p className="truncate t-foot text-label-2">{label}</p>
      <p className="mt-0.5 truncate text-[22px] leading-7 font-semibold tracking-tight tabular">{value}</p>
      {hint && <p className="t-cap text-label-2">{hint}</p>}
    </div>
  );
}

function Breakdown({ entries }: { entries: { name: string; color: string; v: number; txt: string }[] }) {
  const sorted = entries.sort((a, b) => b.v - a.v);
  const total = sorted.reduce((a, x) => a + x.v, 0);
  if (!total) return <Card className="p-4"><p className="t-sub text-label-2">Pas encore de données sur cette période.</p></Card>;
  return (
    <Card className="flex items-center gap-4 p-4">
      <Donut parts={sorted.map(x => ({ value: x.v, color: x.color }))} size={110} />
      <Group className="min-w-0 flex-1 !bg-transparent">
        {sorted.slice(0, 6).map(x => (
          <div key={x.name} className="py-1">
            <div className="flex items-center gap-2 t-sub"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: x.color }} /><span className="min-w-0 flex-1 truncate">{x.name}</span><span className={cx('text-label-2 tabular')}>{x.txt}</span></div>
            <ProgressBar value={(x.v / total) * 100} color={x.color} className="mt-1 !h-1" />
          </div>
        ))}
      </Group>
    </Card>
  );
}
