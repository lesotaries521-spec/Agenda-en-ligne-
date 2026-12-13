import { useMemo, useState } from 'react';
import { Play, Pause, RotateCcw, Flag, SkipForward, Square, Plus, Trash2 } from 'lucide-react';
import { actions, categoryOf, timeSpentOnTask, useData } from '../lib/store';
import { DAY, MIN, addDays, combine, dayKey, fmtClock, fmtDuration, fmtTime, relDay, startOfDay, startOfWeek, toDateInput } from '../lib/dates';
import { clocks, cdLeft, pomoLeft, swElapsed, useClocks, useNow, PHASE_LABEL } from '../lib/timers';
import { Bars, Donut, Field, Group, ProgressBar } from '../components/shared';
import { Button, Card, Chip, Empty, Page, Section, Segmented, Sheet, confirm, cx, inputCls, toast } from '../components/ui';

type Tab = 'pomo' | 'track' | 'sw' | 'cd';
let lastTab: Tab = 'pomo';

export default function TimePage() {
  const [tab, setTab] = useState<Tab>(lastTab);
  const pick = (t: Tab) => { lastTab = t; setTab(t); };
  return (
    <Page wide title="Gestion du temps" subtitle="Pomodoro, suivi du temps, chronomètre et minuteur">
      <div className="mx-auto max-w-3xl">
        <Segmented className="mb-5" value={tab} onChange={pick} options={[{ value: 'pomo', label: 'Pomodoro' }, { value: 'track', label: 'Suivi' }, { value: 'sw', label: 'Chrono' }, { value: 'cd', label: 'Minuteur' }]} />
        {tab === 'pomo' && <Pomodoro />}
        {tab === 'track' && <Tracking />}
        {tab === 'sw' && <Stopwatch />}
        {tab === 'cd' && <Countdown />}
        <TimeStats />
      </div>
    </Page>
  );
}

function BigClock({ ms, total, color = 'var(--accent)', label }: { ms: number; total?: number; color?: string; label?: string }) {
  const r = 118, c = 2 * Math.PI * r;
  const pct = total ? Math.max(0, Math.min(1, ms / total)) : 1;
  return (
    <div className="relative mx-auto h-[260px] w-[260px]">
      <svg viewBox="0 0 260 260" className="-rotate-90">
        <circle cx="130" cy="130" r={r} fill="none" stroke="var(--fill)" strokeWidth="10" />
        {total ? <circle cx="130" cy="130" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${pct * c} ${c}`} style={{ transition: 'stroke-dasharray .5s linear' }} /> : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {label && <p className="t-sub font-semibold" style={{ color }}>{label}</p>}
        <p className="text-[54px] leading-none font-light tracking-tight tabular">{fmtClock(ms / 1000)}</p>
      </div>
    </div>
  );
}

function Pomodoro() {
  const d = useData();
  const c = useClocks();
  const now = useNow(500, c.pomo.running);
  const p = d.settings.pomodoro;
  const left = pomoLeft(c, now);
  const total = (c.pomo.phase === 'work' ? p.work : c.pomo.phase === 'short' ? p.short : p.long) * MIN;
  const color = c.pomo.phase === 'work' ? '#ee5130' : '#1f9d6b';
  const open = d.tasks.filter(t => t.status !== 'done').slice(0, 30);
  const todayPomos = d.time.filter(x => x.source === 'pomodoro' && x.start >= startOfDay()).length;
  return (
    <Card className="p-5">
      <BigClock ms={left} total={total} color={color} label={PHASE_LABEL[c.pomo.phase]} />
      <div className="mt-2 flex justify-center gap-1.5">{Array.from({ length: p.every }, (_, i) => <span key={i} className={cx('h-2.5 w-2.5 rounded-full', i < c.pomo.done % p.every ? 'bg-red' : 'bg-fill-2')} />)}</div>
      <p className="mt-1 text-center t-foot text-label-2">{todayPomos} pomodoro{todayPomos > 1 ? 's' : ''} aujourd'hui · {p.work}/{p.short}/{p.long} min</p>
      <div className="mt-5 flex items-center justify-center gap-4">
        <button onClick={clocks.pomoReset} aria-label="Réinitialiser" className="press grid h-14 w-14 place-items-center rounded-full bg-fill"><RotateCcw size={22} /></button>
        <button onClick={clocks.pomoToggle} aria-label={c.pomo.running ? 'Pause' : 'Démarrer'} className="press grid h-[72px] w-[72px] place-items-center rounded-full text-white" style={{ background: color }}>{c.pomo.running ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" className="ml-1" />}</button>
        <button onClick={clocks.pomoSkip} aria-label="Passer" className="press grid h-14 w-14 place-items-center rounded-full bg-fill"><SkipForward size={22} /></button>
      </div>
      <div className="mt-5">
        <Field label="Je travaille sur">
          <select className={inputCls} value={c.pomo.taskId ?? ''} onChange={e => { const t = d.tasks.find(x => x.id === e.target.value); clocks.pomoTarget(t?.title ?? '', t?.id ?? null); }}>
            <option value="">— Aucune tâche —</option>
            {open.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </Field>
      </div>
      <p className="mt-3 text-center t-foot text-label-2">Chaque pomodoro terminé est ajouté au suivi du temps. Durées réglables dans Paramètres.</p>
    </Card>
  );
}

function Tracking() {
  const d = useData();
  const running = d.time.find(x => x.end === null && x.source === 'suivi');
  const now = useNow(1000, !!running);
  const [label, setLabel] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [task, setTask] = useState<string>('');
  const [manual, setManual] = useState(false);
  const today = d.time.filter(x => x.start >= startOfDay() && x.end !== null).sort((a, b) => b.start - a.start);
  const recentLabels = [...new Set(d.time.slice(-40).reverse().map(x => x.label))].slice(0, 6);

  function start() {
    const t = d.tasks.find(x => x.id === task);
    actions.startTimer({ label: label.trim() || t?.title || 'Activité', categoryId: cat ?? t?.categoryId ?? null, taskId: t?.id ?? null });
    setLabel('');
  }
  return (
    <>
      <Card className="p-5">
        {running ? (
          <div className="text-center">
            <p className="t-sub font-semibold text-accent">{running.label}{running.categoryId ? ` · ${categoryOf(running.categoryId, d)?.name}` : ''}</p>
            <p className="my-3 text-[54px] leading-none font-light tabular">{fmtClock((now - running.start) / 1000)}</p>
            <p className="mb-4 t-foot text-label-2">Démarré à {fmtTime(running.start)}</p>
            <Button variant="destructive" className="mx-auto w-48" onClick={() => { actions.stopTimer(); toast('Temps enregistré'); }}><Square size={17} fill="currentColor" /> Arrêter</Button>
          </div>
        ) : (
          <div className="space-y-3">
            <input className={inputCls} placeholder="Sur quoi travailles-tu ?" value={label} onChange={e => setLabel(e.target.value)} onKeyDown={e => e.key === 'Enter' && start()} />
            {recentLabels.length > 0 && <div className="no-scrollbar flex gap-2 overflow-x-auto">{recentLabels.map(l => <Chip key={l} onClick={() => setLabel(l)}>{l}</Chip>)}</div>}
            <div className="grid grid-cols-2 gap-2">
              <select className={inputCls} value={cat ?? ''} onChange={e => setCat(e.target.value || null)}>
                <option value="">Catégorie</option>
                {d.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select className={inputCls} value={task} onChange={e => setTask(e.target.value)}>
                <option value="">Tâche liée</option>
                {d.tasks.filter(t => t.status !== 'done').map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </div>
            <Button className="w-full" onClick={start}><Play size={18} fill="currentColor" /> Démarrer le suivi</Button>
            <button onClick={() => setManual(true)} className="mx-auto flex items-center gap-1 t-sub text-accent"><Plus size={16} /> Ajouter une durée manuellement</button>
          </div>
        )}
      </Card>
      {today.length > 0 && (
        <Section title="Aujourd'hui" className="mt-6">
          <Group>
            {today.map(x => (
              <div key={x.id} className="flex items-center gap-3 pl-4">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: categoryOf(x.categoryId, d)?.color ?? 'var(--label-3)' }} />
                <div className="row-inner flex min-h-[52px] flex-1 items-center gap-2 py-2 pr-2">
                  <div className="min-w-0 flex-1"><p className="truncate t-body">{x.source === 'pomodoro' ? '🍅 ' : ''}{x.label}</p><p className="t-foot text-label-2">{fmtTime(x.start)} – {fmtTime(x.end!)}</p></div>
                  <span className="t-sub font-semibold tabular">{fmtDuration(x.end! - x.start)}</span>
                  <button aria-label="Supprimer" onClick={async () => { if (await confirm({ title: 'Supprimer cette entrée ?', confirmLabel: 'Supprimer', destructive: true })) actions.deleteTimeEntry(x.id); }} className="p-2 text-label-3"><Trash2 size={16} /></button>
                </div>
              </div>
            ))}
          </Group>
        </Section>
      )}
      <ManualEntry open={manual} onClose={() => setManual(false)} />
    </>
  );
}

function ManualEntry({ open, onClose }: { open: boolean; onClose: () => void }) {
  const d = useData();
  const [label, setLabel] = useState('');
  const [date, setDate] = useState(toDateInput(Date.now()));
  const [from, setFrom] = useState('09:00');
  const [to, setTo] = useState('10:00');
  const [cat, setCat] = useState('');
  const [task, setTask] = useState('');
  function save() {
    const s = combine(date, from), e = combine(date, to);
    if (e <= s) return toast('L’heure de fin doit être après le début', 'error');
    const t = d.tasks.find(x => x.id === task);
    actions.addTimeEntry({ label: label.trim() || t?.title || 'Activité', categoryId: cat || t?.categoryId || null, taskId: t?.id ?? null, start: s, end: e, source: 'manuel' });
    toast('Durée ajoutée'); onClose(); setLabel('');
  }
  return (
    <Sheet open={open} onClose={onClose} title="Ajouter du temps" action={save} actionLabel="Ajouter">
      <div className="space-y-4 pb-4">
        <input className={cx(inputCls, '!bg-surface')} placeholder="Activité" value={label} onChange={e => setLabel(e.target.value)} />
        <div className="grid grid-cols-3 gap-2">
          <input type="date" className={cx(inputCls, '!bg-surface !px-2')} value={date} onChange={e => setDate(e.target.value || date)} />
          <input type="time" className={cx(inputCls, '!bg-surface !px-2')} value={from} onChange={e => setFrom(e.target.value)} />
          <input type="time" className={cx(inputCls, '!bg-surface !px-2')} value={to} onChange={e => setTo(e.target.value)} />
        </div>
        <select className={cx(inputCls, '!bg-surface')} value={cat} onChange={e => setCat(e.target.value)}><option value="">Catégorie</option>{d.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select className={cx(inputCls, '!bg-surface')} value={task} onChange={e => setTask(e.target.value)}><option value="">Tâche liée</option>{d.tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select>
      </div>
    </Sheet>
  );
}

function Stopwatch() {
  const d = useData();
  const c = useClocks();
  const now = useNow(100, c.sw.running);
  const el = swElapsed(c, now);
  const [save, setSave] = useState(false);
  const [label, setLabel] = useState('');
  const [cat, setCat] = useState('');
  return (
    <Card className="p-5">
      <div className="py-6 text-center">
        <p className="text-[60px] leading-none font-light tracking-tight tabular">{fmtClock(el / 1000)}<span className="text-[28px] text-label-2">,{Math.floor((el % 1000) / 100)}</span></p>
      </div>
      <div className="flex items-center justify-center gap-4">
        <button onClick={c.sw.running ? clocks.swLap : clocks.swReset} aria-label={c.sw.running ? 'Tour' : 'Réinitialiser'} className="press grid h-14 w-14 place-items-center rounded-full bg-fill">{c.sw.running ? <Flag size={21} /> : <RotateCcw size={21} />}</button>
        <button onClick={clocks.swToggle} aria-label={c.sw.running ? 'Pause' : 'Démarrer'} className={cx('press grid h-[72px] w-[72px] place-items-center rounded-full text-white', c.sw.running ? 'bg-red' : 'bg-green')}>{c.sw.running ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" className="ml-1" />}</button>
        <button disabled={el < 1000 || c.sw.running} onClick={() => setSave(true)} className="press h-14 rounded-full bg-fill px-4 t-sub font-semibold disabled:opacity-40">Enregistrer</button>
      </div>
      {c.sw.laps.length > 0 && (
        <div className="mt-5 list overflow-hidden rounded-[14px] bg-bg">
          {c.sw.laps.map((l, i) => {
            const prev = c.sw.laps[i + 1] ?? 0;
            return <div key={i} className="pl-4"><div className="row-inner flex h-11 items-center justify-between pr-4 t-sub tabular"><span className="text-label-2">Tour {c.sw.laps.length - i}</span><span>{fmtClock((l - prev) / 1000)}</span><span className="text-label-2">{fmtClock(l / 1000)}</span></div></div>;
          })}
        </div>
      )}
      <Sheet open={save} onClose={() => setSave(false)} title="Enregistrer le temps" action={() => { if (clocks.swSave(label, cat || null)) { toast('Ajouté au suivi du temps'); setSave(false); setLabel(''); } }} actionLabel="OK">
        <div className="space-y-3 pb-4">
          <p className="text-center text-[34px] font-light tabular">{fmtDuration(el)}</p>
          <input className={cx(inputCls, '!bg-surface')} placeholder="Activité" value={label} onChange={e => setLabel(e.target.value)} />
          <select className={cx(inputCls, '!bg-surface')} value={cat} onChange={e => setCat(e.target.value)}><option value="">Catégorie</option>{d.categories.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        </div>
      </Sheet>
    </Card>
  );
}

function Countdown() {
  const c = useClocks();
  const now = useNow(250, c.cd.running);
  const left = cdLeft(c, now);
  const tot = Math.round(c.cd.total / 1000);
  const [h, setH] = useState(Math.floor(tot / 3600)), [m, setM] = useState(Math.floor((tot % 3600) / 60)), [s, setS] = useState(tot % 60);
  const idle = !c.cd.running && c.cd.remaining === c.cd.total;
  const presets = [1, 3, 5, 10, 15, 20, 30, 45, 60];
  return (
    <Card className="p-5">
      {idle ? (
        <div className="py-4">
          <div className="flex items-center justify-center gap-2">
            {([['h', h, setH, 23], ['min', m, setM, 59], ['s', s, setS, 59]] as const).map(([u, v, set, max]) => (
              <label key={u} className="flex flex-col items-center">
                <input type="number" min={0} max={max} value={v} onChange={e => { const n = Math.max(0, Math.min(max, +e.target.value || 0)); set(n); clocks.cdSet(((u === 'h' ? n : h) * 3600 + (u === 'min' ? n : m) * 60 + (u === 's' ? n : s)) * 1000); }}
                  className="w-20 rounded-[14px] bg-fill py-3 text-center text-[36px] font-light tabular outline-none" />
                <span className="mt-1 t-foot text-label-2">{u}</span>
              </label>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {presets.map(p => <Chip key={p} active={c.cd.total === p * MIN} onClick={() => { setH(Math.floor(p / 60)); setM(p % 60); setS(0); clocks.cdSet(p * MIN); }}>{p} min</Chip>)}
          </div>
          <input className={cx(inputCls, 'mt-4')} placeholder="Nom du minuteur (facultatif)" value={c.cd.label} onChange={e => clocks.cdLabel(e.target.value)} />
        </div>
      ) : <BigClock ms={left} total={c.cd.total} color="#ee8100" label={c.cd.label || (left === 0 ? 'Terminé !' : 'Minuteur')} />}
      <div className="mt-4 flex items-center justify-center gap-4">
        <button onClick={clocks.cdReset} aria-label="Réinitialiser" className="press grid h-14 w-14 place-items-center rounded-full bg-fill"><RotateCcw size={22} /></button>
        <button disabled={c.cd.total <= 0} onClick={clocks.cdToggle} aria-label={c.cd.running ? 'Pause' : 'Démarrer'} className="press grid h-[72px] w-[72px] place-items-center rounded-full bg-[#ee8100] text-white disabled:opacity-40">{c.cd.running ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" className="ml-1" />}</button>
        <span className="w-14" />
      </div>
      <p className="mt-3 text-center t-foot text-label-2">Une alarme sonne à la fin, même si tu changes de page.</p>
    </Card>
  );
}

function TimeStats() {
  const d = useData();
  const ws = startOfWeek(Date.now(), d.settings.weekStart);
  const entries = d.time.filter(x => x.end !== null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const perDay = days.map(t => ({ label: new Date(t).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '').slice(0, 2), value: Math.round(entries.filter(x => x.start >= t && x.start < t + DAY).reduce((a, x) => a + (x.end! - x.start), 0) / MIN), highlight: dayKey(t) === dayKey() }));
  const week = entries.filter(x => x.start >= ws);
  const total = week.reduce((a, x) => a + (x.end! - x.start), 0);
  const byCat = useMemo(() => {
    const m = new Map<string, number>();
    week.forEach(x => m.set(x.categoryId ?? '', (m.get(x.categoryId ?? '') ?? 0) + (x.end! - x.start)));
    return [...m.entries()].map(([id, ms]) => ({ id, ms, cat: categoryOf(id || null, d) })).sort((a, b) => b.ms - a.ms);
  }, [week, d]);
  const estimated = d.tasks.filter(t => t.estimateMin).map(t => ({ t, real: timeSpentOnTask(t.id, d) / MIN })).filter(x => x.real > 0 || x.t.status !== 'done').slice(0, 8);

  return (
    <>
      <Section title="Cette semaine" className="mt-8">
        <Card className="p-4">
          <p className="t-foot text-label-2">Temps suivi</p>
          <p className="mb-3 text-[28px] leading-8 font-semibold tabular">{fmtDuration(total)}</p>
          <Bars data={perDay} height={130} format={v => (v >= 60 ? `${Math.floor(v / 60)}h${v % 60 ? String(v % 60).padStart(2, '0') : ''}` : `${v}′`)} />
        </Card>
        {byCat.length > 0 && (
          <Card className="mt-3 flex items-center gap-5 p-4">
            <Donut parts={byCat.map(x => ({ value: x.ms, color: x.cat?.color ?? '#8e8e93' }))} size={120}><span className="t-foot font-semibold">{fmtDuration(total)}</span></Donut>
            <div className="min-w-0 flex-1 space-y-1.5">
              {byCat.slice(0, 6).map(x => (
                <div key={x.id} className="flex items-center gap-2 t-sub"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: x.cat?.color ?? '#8e8e93' }} /><span className="min-w-0 flex-1 truncate">{x.cat?.name ?? 'Sans catégorie'}</span><span className="text-label-2 tabular">{fmtDuration(x.ms)}</span></div>
              ))}
            </div>
          </Card>
        )}
      </Section>
      <Section title="Temps estimé vs réel" footer="Ajoute un « temps estimé » dans une tâche, puis lie-la au Pomodoro ou au suivi.">
        {estimated.length ? (
          <Group>
            {estimated.map(({ t, real }) => {
              const over = real > (t.estimateMin ?? 0);
              return (
                <div key={t.id} className="pl-4"><div className="row-inner py-3 pr-4">
                  <div className="flex items-center justify-between gap-2"><span className="truncate t-body">{t.title}</span><span className={cx('shrink-0 t-foot font-semibold tabular', over ? 'text-red' : 'text-label-2')}>{fmtDuration(real * MIN)} / {fmtDuration((t.estimateMin ?? 0) * MIN)}</span></div>
                  <ProgressBar value={(real / (t.estimateMin || 1)) * 100} color={over ? 'var(--red)' : 'var(--green)'} className="mt-2" />
                </div></div>
              );
            })}
          </Group>
        ) : <Card><Empty icon={<span className="text-[30px]">⏱️</span>} title="Pas encore de données" /></Card>}
      </Section>
      {entries.length > 0 && <p className="text-center t-foot text-label-3">Dernière entrée : {relDay(entries[entries.length - 1].start)} à {fmtTime(entries[entries.length - 1].start)}</p>}
    </>
  );
}
