import { useEffect, useMemo, useState } from 'react';
import { Plus, GraduationCap, CalendarPlus, Pencil, Timer, ExternalLink, Trash2, X, Sparkles } from 'lucide-react';
import { useData } from '../lib/store';
import { DAY, addDays, dayKey, fmtDay, fmtTime, keyToTime, relDay, startOfDay } from '../lib/dates';
import { STUDY_EMOJI, STUDY_LABEL, buildPlan, daysUntil, examProgress, newExam, study } from '../lib/study';
import { clocks } from '../lib/timers';
import { go } from '../lib/router';
import type { Chapter, EventItem, Exam, StudyPlanOptions } from '../lib/types';
import { editors } from '../components/editors';
import { CheckCircle, ColorPicker, Field, FormRow, Group, ProgressBar, pillInput } from '../components/shared';
import { Button, Card, Empty, IconButton, Page, Section, Segmented, Sheet, Toggle, confirm, cx, inputCls, toast } from '../components/ui';
import { uid } from '../lib/dates';

const FLASHLY = 'https://lesotaries521-spec.github.io/flashcards/';

/* ---------- Liste des examens ---------- */
export default function RevisionsPage({ examId }: { examId?: string }) {
  const d = useData();
  const [edit, setEdit] = useState<Exam | null>(null);
  if (examId) {
    const ex = d.exams.find(x => x.id === examId);
    if (ex) return <ExamDetail exam={ex} />;
  }
  const upcoming = d.exams.filter(x => daysUntil(x.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  const past = d.exams.filter(x => daysUntil(x.date) < 0).sort((a, b) => b.date.localeCompare(a.date));
  const todaySessions = d.events.filter(e => e.study && e.study.kind !== 'exam' && dayKey(e.start) === dayKey()).sort((a, b) => a.start - b.start);

  return (
    <Page wide title="Mes révisions" subtitle="Examens, chapitres et planning de révision automatique"
      trailing={<IconButton label="Nouvel examen" className="bg-accent text-white" onClick={() => setEdit(newExam())}><Plus size={20} /></IconButton>}>
      <div className="mx-auto max-w-3xl">
        {todaySessions.length > 0 && (
          <Section title="À réviser aujourd'hui">
            <Group>{todaySessions.map(e => <SessionRow key={e.id} e={e} />)}</Group>
          </Section>
        )}
        {upcoming.length ? (
          <div className="grid gap-3 sm:grid-cols-2">{upcoming.map(x => <ExamCard key={x.id} exam={x} />)}</div>
        ) : (
          <Card>
            <Empty icon={<GraduationCap size={38} />} title="Aucun examen prévu" text="Ajoute un examen avec ses chapitres : l’Agenda répartit tes séances de révision jusqu’au jour J."
              action={<div className="flex flex-col items-center gap-3">
                <Button size="md" onClick={() => setEdit(newExam())}><Plus size={18} /> Ajouter un examen</Button>
                <button onClick={() => setEdit(criminoTemplate())} className="flex items-center gap-1.5 t-sub font-semibold text-accent"><Sparkles size={15} /> Modèle : criminologie (chapitres 1 à 3)</button>
              </div>} />
          </Card>
        )}
        {past.length > 0 && (
          <section className="mt-8 opacity-75">
            <h3 className="mb-2 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">Examens passés</h3>
            <div className="grid gap-3 sm:grid-cols-2">{past.map(x => <ExamCard key={x.id} exam={x} />)}</div>
          </section>
        )}
      </div>
      <ExamEditor exam={edit} onClose={() => setEdit(null)} />
    </Page>
  );
}

function criminoTemplate(): Exam {
  const ch = (title: string, pages: string, difficulty: 1 | 2 | 3): Chapter => ({ id: uid(), title, pages, difficulty, mastered: false });
  return newExam({
    subject: 'Criminologie', color: '#9b59d0', link: FLASHLY,
    chapters: [ch('Chap. 1 – Conceptions et méthodes', '1-33', 2), ch('Chap. 2 – Indicateurs de la criminalité', '34-87', 3), ch('Chap. 3 – Le crime selon les sociétés', '88-141', 3)],
    notes: 'Examen : 100 affirmations vrai/faux.',
  });
}

function ExamCard({ exam }: { exam: Exam }) {
  const d = useData();
  const p = examProgress(exam, d);
  const left = daysUntil(exam.date);
  return (
    <a href={`#/revisions/${exam.id}`} className="press block overflow-hidden rounded-[20px] bg-surface anim-in">
      <div className="h-1.5" style={{ background: exam.color }} />
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate t-headline">{exam.subject || 'Examen'}</p>
            <p className="t-foot text-label-2">{fmtDay(keyToTime(exam.date), { weekday: 'long', day: 'numeric', month: 'long' })}{exam.time ? ` · ${exam.time}` : ''}</p>
          </div>
          <span className="shrink-0 rounded-full px-2.5 py-1 t-sub font-bold tabular" style={{ background: `color-mix(in srgb, ${exam.color} 15%, transparent)`, color: exam.color }}>
            {left < 0 ? 'Passé' : left === 0 ? 'Jour J' : `J-${left}`}
          </span>
        </div>
        <ProgressBar value={p.pct} color={exam.color} className="mt-3" />
        <div className="mt-2 flex flex-wrap gap-x-3 t-foot text-label-2">
          <span>{p.total ? `${p.done}/${p.total} séances` : 'Pas encore de planning'}</span>
          <span>{p.mastered}/{exam.chapters.length} chapitres maîtrisés</span>
          {p.late > 0 && <span className="font-semibold text-red">{p.late} en retard</span>}
        </div>
        {p.next && <p className="mt-2 truncate t-sub">Prochaine : <b>{relDay(p.next.start)} {fmtTime(p.next.start)}</b> · {p.next.title.split(' · ')[1]}</p>}
      </div>
    </a>
  );
}

function SessionRow({ e, showDay, short }: { e: EventItem; showDay?: boolean; short?: boolean }) {
  const done = e.status === 'done';
  const late = !done && e.end < Date.now();
  const kind = e.study!.kind;
  return (
    <div className="flex items-center gap-3 pl-4">
      <CheckCircle done={done} color={e.color ?? undefined} onClick={() => { study.toggleSession(e.id); if (!done) toast('Séance terminée 💪'); }} />
      <button onClick={() => editors.viewEvent(e.id)} className="row-inner flex min-h-[56px] min-w-0 flex-1 items-center gap-2 py-2 pr-4 text-left">
        <span className="min-w-0 flex-1">
          <span className={cx('block truncate t-body', done && 'text-label-2 line-through')}>{short ? (e.title.split(' · ')[1] ?? e.title) : e.title.replace(/^\S+\s/, '')}</span>
          <span className={cx('block truncate t-foot', late ? 'font-semibold text-red' : 'text-label-2')}>
            {STUDY_EMOJI[kind]} {STUDY_LABEL[kind]} · {showDay ? `${relDay(e.start)} ` : ''}{fmtTime(e.start)}–{fmtTime(e.end)}{e.description ? ` · ${e.description}` : ''}{late ? ' · en retard' : ''}
          </span>
        </span>
      </button>
    </div>
  );
}

/* ---------- Détail d'un examen ---------- */
function ExamDetail({ exam }: { exam: Exam }) {
  const d = useData();
  const [edit, setEdit] = useState<Exam | null>(null);
  const [plan, setPlan] = useState(false);
  const p = examProgress(exam, d);
  const left = daysUntil(exam.date);
  const sessions = p.sessions.slice().sort((a, b) => a.start - b.start);
  const late = sessions.filter(e => e.status !== 'done' && e.end < Date.now() && dayKey(e.start) !== dayKey());
  const today = sessions.filter(e => dayKey(e.start) === dayKey());
  const next = sessions.filter(e => e.start >= startOfDay() + DAY);
  const groups = new Map<string, EventItem[]>();
  next.forEach(e => groups.set(dayKey(e.start), [...(groups.get(dayKey(e.start)) ?? []), e]));
  const perChapter = (id: string) => { const l = sessions.filter(e => e.study!.chapterId === id); return `${l.filter(e => e.status === 'done').length}/${l.length}`; };

  function pomodoro() {
    const target = p.next ?? today.find(e => e.status !== 'done');
    clocks.pomoTarget(target ? target.title.replace(/^\S+\s/, '') : `Révision ${exam.subject}`, null);
    go('/temps');
  }

  return (
    <Page wide backLabel="Révisions" eyebrow={fmtDay(keyToTime(exam.date), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + (exam.time ? ` · ${exam.time}` : '')} title={exam.subject || 'Examen'}
      trailing={<IconButton label="Modifier" onClick={() => setEdit(structuredClone(exam))}><Pencil size={17} /></IconButton>}>
      <div className="mx-auto max-w-3xl">
        <div className="mb-5 grid grid-cols-3 gap-3">
          <Big label={left < 0 ? 'Examen passé' : 'Jours restants'} value={left < 0 ? '—' : left === 0 ? 'Jour J' : String(left)} color={exam.color} />
          <Big label="Séances faites" value={p.total ? `${p.done}/${p.total}` : '0'} />
          <Big label="Chapitres maîtrisés" value={`${p.mastered}/${exam.chapters.length}`} />
        </div>
        <ProgressBar value={p.pct} color={exam.color} className="mb-5 !h-2" />

        <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Button size="md" className="col-span-2" onClick={() => exam.chapters.length ? setPlan(true) : toast('Ajoute d’abord des chapitres', 'error')}><CalendarPlus size={18} /> {p.total ? 'Refaire le planning' : 'Planifier mes révisions'}</Button>
          <Button size="md" variant="tinted" onClick={pomodoro}><Timer size={17} /> Pomodoro</Button>
          {exam.link ? <Button size="md" variant="gray" onClick={() => window.open(exam.link, '_blank', 'noopener')}><ExternalLink size={16} /> Flashcards</Button>
            : <Button size="md" variant="gray" onClick={() => setEdit(structuredClone(exam))}><Pencil size={16} /> Modifier</Button>}
        </div>

        {late.length > 0 && (
          <Section title="En retard" footer="Coche-les si tu les as faites, ou refais le planning pour les redistribuer.">
            <Group>{late.map(e => <SessionRow key={e.id} e={e} showDay short />)}</Group>
          </Section>
        )}
        <Section title="Aujourd'hui">
          {today.length ? <Group>{today.map(e => <SessionRow key={e.id} e={e} short />)}</Group>
            : <Card><Empty icon={<span className="text-[30px]">☕</span>} title={p.total ? 'Pas de révision prévue aujourd’hui' : 'Aucun planning'} text={p.total ? undefined : 'Touche « Planifier mes révisions ».'} /></Card>}
        </Section>

        <Section title="Chapitres" action={<button onClick={() => setEdit(structuredClone(exam))} className="t-sub text-accent">Modifier</button>}>
          {exam.chapters.length ? (
            <Group>
              {exam.chapters.map(c => (
                <div key={c.id} className="flex items-center gap-3 pl-4">
                  <CheckCircle done={c.mastered} color={exam.color} onClick={() => study.toggleChapter(exam.id, c.id)} label={c.mastered ? 'Marquer non maîtrisé' : 'Marquer maîtrisé'} />
                  <div className="row-inner flex min-h-[54px] min-w-0 flex-1 items-center gap-2 py-2 pr-4">
                    <div className="min-w-0 flex-1">
                      <p className={cx('truncate t-body', c.mastered && 'text-label-2')}>{c.title}</p>
                      <p className="t-foot text-label-2">{c.pages ? `p. ${c.pages} · ` : ''}{'●'.repeat(c.difficulty)}{'○'.repeat(3 - c.difficulty)} · séances {perChapter(c.id)}</p>
                    </div>
                    {c.mastered && <span className="t-foot font-semibold text-green">Maîtrisé</span>}
                  </div>
                </div>
              ))}
            </Group>
          ) : <Card><Empty icon={<span className="text-[30px]">📚</span>} title="Aucun chapitre" action={<button onClick={() => setEdit(structuredClone(exam))} className="t-sub font-semibold text-accent">Ajouter des chapitres</button>} /></Card>}
        </Section>

        {groups.size > 0 && (
          <Section title="Prochaines séances">
            <div className="space-y-4">
              {[...groups.entries()].slice(0, 21).map(([k, l]) => (
                <div key={k}>
                  <h4 className="mb-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">{fmtDay(keyToTime(k))}</h4>
                  <Group>{l.map(e => <SessionRow key={e.id} e={e} short />)}</Group>
                </div>
              ))}
            </div>
          </Section>
        )}
        {exam.notes && <Card className="p-4"><p className="whitespace-pre-wrap t-sub text-label-2">{exam.notes}</p></Card>}
      </div>
      <ExamEditor exam={edit} onClose={() => setEdit(null)} />
      <PlanSheet exam={exam} open={plan} onClose={() => setPlan(false)} />
    </Page>
  );
}

function Big({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-[16px] bg-surface p-3 text-center">
      <p className="text-[26px] leading-8 font-bold tabular" style={color ? { color } : undefined}>{value}</p>
      <p className="t-cap text-label-2">{label}</p>
    </div>
  );
}

/* ---------- Éditeur d'examen ---------- */
function ExamEditor({ exam, onClose }: { exam: Exam | null; onClose: () => void }) {
  const d = useData();
  const [x, setX] = useState<Exam | null>(null);
  const [ch, setCh] = useState('');
  useEffect(() => { setX(exam ? structuredClone(exam) : null); setCh(''); }, [exam]);
  if (!x) return null;
  const isNew = !d.exams.some(e => e.id === x.id);
  const up = (p: Partial<Exam>) => setX({ ...x, ...p });
  const setC = (id: string, p: Partial<Chapter>) => up({ chapters: x.chapters.map(c => (c.id === id ? { ...c, ...p } : c)) });
  const addCh = () => { if (ch.trim()) { up({ chapters: [...x.chapters, { id: uid(), title: ch.trim(), pages: '', difficulty: 2, mastered: false }] }); setCh(''); } };
  function save() {
    if (!x!.subject.trim()) return toast('Indique la matière', 'error');
    const final = ch.trim() ? { ...x!, chapters: [...x!.chapters, { id: uid(), title: ch.trim(), pages: '', difficulty: 2 as const, mastered: false }] } : x!;
    study.saveExam({ ...final, subject: final.subject.trim(), chapters: final.chapters.filter(c => c.title.trim()) });
    toast(isNew ? 'Examen ajouté au calendrier' : 'Examen enregistré');
    onClose();
    if (isNew) go(`/revisions/${final.id}`);
  }
  async function remove() {
    if (await confirm({ title: `Supprimer l’examen « ${x!.subject} » ?`, message: 'Toutes ses séances de révision seront aussi supprimées du calendrier.', confirmLabel: 'Supprimer', destructive: true })) {
      study.deleteExam(x!.id); onClose(); go('/revisions'); toast('Examen supprimé');
    }
  }
  return (
    <Sheet open onClose={onClose} title={isNew ? 'Nouvel examen' : 'Modifier l’examen'} action={save} actionLabel={isNew ? 'Ajouter' : 'OK'} full>
      <div className="space-y-5 pb-6">
        {isNew && !x.subject && <button onClick={() => setX({ ...criminoTemplate(), id: x.id })} className="flex items-center gap-1.5 px-1 t-sub font-semibold text-accent"><Sparkles size={15} /> Remplir avec le modèle criminologie</button>}
        <input className={cx(inputCls, '!bg-surface t-headline')} placeholder="Matière (ex. Criminologie)" value={x.subject} onChange={e => up({ subject: e.target.value })} autoFocus={isNew} />
        <Group>
          <FormRow label="Date de l’examen"><input type="date" className={pillInput} value={x.date} onChange={e => e.target.value && up({ date: e.target.value })} /></FormRow>
          <FormRow label="Heure (facultatif)">
            <input type="time" className={pillInput} value={x.time ?? ''} onChange={e => up({ time: e.target.value || null })} />
            {x.time && <button onClick={() => up({ time: null })} className="text-label-3" aria-label="Retirer l’heure"><X size={16} /></button>}
          </FormRow>
          <FormRow label="Lieu"><input className="min-w-0 flex-1 bg-transparent text-right t-body text-label-2 outline-none placeholder:text-label-3" placeholder="Salle, bâtiment…" value={x.location} onChange={e => up({ location: e.target.value })} /></FormRow>
        </Group>
        <Field label="Couleur"><ColorPicker value={x.color} onChange={c => up({ color: c ?? x.color })} /></Field>
        <Field label={`Chapitres · ${x.chapters.length}`} hint="Difficulté ●●● = plus de séances prévues. Pages : facultatif.">
          <div className="space-y-2">
            {x.chapters.map((c, i) => (
              <div key={c.id} className="rounded-[14px] bg-surface p-3">
                <div className="flex items-center gap-2">
                  <span className="w-5 t-foot font-bold text-label-2 tabular">{i + 1}</span>
                  <input className="min-w-0 flex-1 bg-transparent t-body outline-none" value={c.title} onChange={e => setC(c.id, { title: e.target.value })} />
                  <button onClick={() => up({ chapters: x.chapters.filter(y => y.id !== c.id) })} aria-label="Retirer" className="p-1 text-label-3"><Trash2 size={16} /></button>
                </div>
                <div className="mt-2 flex items-center gap-2 pl-7">
                  <input className={cx(pillInput, 'w-24 !py-1 t-sub')} placeholder="Pages" value={c.pages} onChange={e => setC(c.id, { pages: e.target.value })} />
                  <Segmented className="flex-1" value={String(c.difficulty) as '1' | '2' | '3'} onChange={v => setC(c.id, { difficulty: Number(v) as 1 | 2 | 3 })} options={[{ value: '1', label: 'Facile' }, { value: '2', label: 'Moyen' }, { value: '3', label: 'Difficile' }]} />
                </div>
              </div>
            ))}
            <div className="flex items-center gap-2 rounded-[14px] bg-surface pl-4">
              <Plus size={19} className="text-accent" />
              <input className="min-w-0 flex-1 bg-transparent py-3 t-body outline-none placeholder:text-label-3" placeholder="Ajouter un chapitre" value={ch} onChange={e => setCh(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCh(); } }} />
              {ch && <button onClick={addCh} className="px-4 t-headline text-accent">OK</button>}
            </div>
          </div>
        </Field>
        <Field label="Lien vers tes flashcards (facultatif)">
          <input className={cx(inputCls, '!bg-surface')} inputMode="url" placeholder={FLASHLY} value={x.link} onChange={e => up({ link: e.target.value })} />
          {!x.link && <button onClick={() => up({ link: FLASHLY })} className="mt-1.5 px-1 t-foot font-semibold text-accent">Utiliser mon appli Flashly</button>}
        </Field>
        <Field label="Notes"><textarea className={cx(inputCls, '!bg-surface min-h-20 resize-none')} placeholder="Format de l’examen, matériel autorisé…" value={x.notes} onChange={e => up({ notes: e.target.value })} /></Field>
        {!isNew && <Button variant="destructive" className="w-full" onClick={remove}><Trash2 size={17} /> Supprimer l’examen</Button>}
      </div>
    </Sheet>
  );
}

/* ---------- Création du planning ---------- */
const WD: [number, string][] = [[1, 'L'], [2, 'M'], [3, 'M'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']];
function PlanSheet({ exam, open, onClose }: { exam: Exam; open: boolean; onClose: () => void }) {
  const [o, setO] = useState<StudyPlanOptions>({ from: dayKey(), days: [1, 2, 3, 4, 5, 6], time: '18:00', sessionMin: 45, perDay: 2, reviews: true, finalReview: true, skipHolidays: true });
  const up = (p: Partial<StudyPlanOptions>) => setO({ ...o, ...p });
  const res = useMemo(() => buildPlan(exam, o), [exam, o]);
  const existing = examProgress(exam).sessions.filter(e => e.status !== 'done' && e.start >= startOfDay()).length;
  const lastDay = dayKey(addDays(keyToTime(exam.date), -1));

  async function create() {
    if (!res.events.length) return toast('Aucune séance possible : vérifie les jours et la date', 'error');
    if (existing && !(await confirm({ title: 'Remplacer le planning actuel ?', message: `${existing} séance${existing > 1 ? 's' : ''} à venir ser${existing > 1 ? 'ont' : 'a'} remplacée${existing > 1 ? 's' : ''}. Les séances déjà faites sont gardées.`, confirmLabel: 'Remplacer' }))) return;
    study.applyPlan(exam.id, res.events);
    toast(`${res.events.length} séances ajoutées au calendrier`);
    onClose();
  }
  return (
    <Sheet open={open} onClose={onClose} title="Planning de révision" action={create} actionLabel="Créer" full>
      <div className="space-y-5 pb-6">
        <Group>
          <FormRow label="Commencer le"><input type="date" className={pillInput} min={dayKey()} max={lastDay} value={o.from} onChange={e => e.target.value && up({ from: e.target.value })} /></FormRow>
          <FormRow label="Heure de début"><input type="time" className={pillInput} value={o.time} onChange={e => e.target.value && up({ time: e.target.value })} /></FormRow>
          <FormRow label="Séances par jour">
            <button onClick={() => up({ perDay: Math.max(1, o.perDay - 1) })} className="press grid h-8 w-8 place-items-center rounded-full bg-fill t-headline">−</button>
            <span className="w-6 text-center t-headline tabular">{o.perDay}</span>
            <button onClick={() => up({ perDay: Math.min(6, o.perDay + 1) })} className="press grid h-8 w-8 place-items-center rounded-full bg-fill t-headline">+</button>
          </FormRow>
          <FormRow label="Rappels espacés (J+1, J+4, J+10)"><Toggle checked={o.reviews} onChange={v => up({ reviews: v })} label="Rappels espacés" /></FormRow>
          <FormRow label="Révision générale la veille"><Toggle checked={o.finalReview} onChange={v => up({ finalReview: v })} label="Révision générale la veille" /></FormRow>
          <FormRow label="Éviter les jours fériés"><Toggle checked={o.skipHolidays} onChange={v => up({ skipHolidays: v })} label="Éviter les jours fériés" /></FormRow>
        </Group>
        <Field label="Durée d’une séance">
          <Segmented value={String(o.sessionMin) as '30'} onChange={v => up({ sessionMin: Number(v) })} options={[{ value: '30', label: '30 min' }, { value: '45', label: '45 min' }, { value: '60', label: '1 h' }, { value: '90', label: '1 h 30' }]} />
        </Field>
        <Field label="Jours de révision">
          <div className="flex justify-between">
            {WD.map(([i, l]) => {
              const on = o.days.includes(i);
              return <button key={i} onClick={() => up({ days: on ? o.days.filter(x => x !== i) : [...o.days, i] })} className={cx('grid h-10 w-10 place-items-center rounded-full t-headline', on ? 'bg-accent text-white' : 'bg-surface text-label-2')}>{l}</button>;
            })}
          </div>
        </Field>
        <Card className="p-4">
          <p className="t-headline">{res.events.length} séance{res.events.length > 1 ? 's' : ''} sur {res.days} jour{res.days > 1 ? 's' : ''} disponible{res.days > 1 ? 's' : ''}</p>
          <p className="t-foot text-label-2">Jusqu’au {fmtDay(keyToTime(lastDay), { weekday: 'long', day: 'numeric', month: 'long' })}, veille de l’examen. Les séances s’ajoutent au calendrier avec un rappel 10 min avant.</p>
          {res.dropped > 0 && <p className="mt-2 t-foot font-semibold text-red">⚠️ {res.dropped} séance{res.dropped > 1 ? 's' : ''} ne rentre{res.dropped > 1 ? 'nt' : ''} pas : ajoute des jours ou des séances par jour.</p>}
          {res.events.length > 0 && (
            <div className="mt-3 space-y-1 border-t border-separator pt-3">
              {res.events.slice(0, 8).map(e => (
                <p key={e.id} className="truncate t-foot"><span className="text-label-2 tabular">{fmtDay(e.start, { weekday: 'short', day: 'numeric', month: 'short' })} {fmtTime(e.start)}</span> · {STUDY_LABEL[e.study!.kind]} {e.title.split(' · ')[1]?.replace('révision générale', '') ?? ''}</p>
              ))}
              {res.events.length > 8 && <p className="t-foot text-label-2">… et {res.events.length - 8} autres</p>}
            </div>
          )}
        </Card>
        {existing > 0 && <p className="px-1 t-foot text-label-2">Les {existing} séances à venir déjà prévues seront remplacées. Les séances faites sont conservées.</p>}
      </div>
    </Sheet>
  );
}
