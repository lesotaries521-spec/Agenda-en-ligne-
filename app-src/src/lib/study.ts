import { getData, update } from './store';
import { computedHolidays } from './holidays';
import { DAY, MIN, addDays, combine, dayKey, keyToTime, startOfDay, uid } from './dates';
import type { Chapter, EventItem, Exam, StudyKind, StudyPlanOptions } from './types';

/* ---------- Planning de révisions ---------- */
export const STUDY_LABEL: Record<StudyKind, string> = { learn: 'Apprendre', review: 'Réviser', final: 'Révision générale', exam: 'Examen' };
export const STUDY_EMOJI: Record<StudyKind, string> = { learn: '📖', review: '🔁', final: '🎯', exam: '🎓' };

export const studyEvents = (examId: string, d = getData()) => d.events.filter(e => e.study?.examId === examId);
export const examEvent = (examId: string, d = getData()) => d.events.find(e => e.study?.examId === examId && e.study.kind === 'exam') ?? null;
export const daysUntil = (date: string) => Math.round((keyToTime(date) - startOfDay()) / DAY);

export function examProgress(exam: Exam, d = getData()) {
  const sessions = studyEvents(exam.id, d).filter(e => e.study!.kind !== 'exam' && e.status !== 'cancelled');
  const done = sessions.filter(e => e.status === 'done').length;
  const mastered = exam.chapters.filter(c => c.mastered).length;
  const next = sessions.filter(e => e.status !== 'done' && e.end >= Date.now()).sort((a, b) => a.start - b.start)[0] ?? null;
  const late = sessions.filter(e => e.status !== 'done' && e.end < Date.now()).length;
  const pct = sessions.length ? Math.round((done / sessions.length) * 100) : exam.chapters.length ? Math.round((mastered / exam.chapters.length) * 100) : 0;
  return { sessions, done, total: sessions.length, mastered, next, late, pct };
}

/** Répartit les séances entre aujourd'hui et la veille de l'examen (apprentissage puis rappels espacés J+1, J+4, J+10). */
export function buildPlan(exam: Exam, o: StudyPlanOptions) {
  const examDay = keyToTime(exam.date);
  const start = Math.max(startOfDay(), keyToTime(o.from));
  const days: number[] = [];
  const ys = [new Date(start).getFullYear(), new Date(examDay).getFullYear()];
  const hol = new Set(o.skipHolidays ? [...new Set(ys)].flatMap(y => computedHolidays(y, getData().settings.canton)).map(h => h.start) : []);
  for (let t = start; t < examDay; t = addDays(t, 1)) if (o.days.includes(new Date(t).getDay()) && !hol.has(dayKey(t))) days.push(t);
  const cap = new Map<number, number>(days.map(t => [t, 0]));
  const finalDay = o.finalReview && days.length > 2 ? days[days.length - 1] : null;
  const work = finalDay ? days.slice(0, -1) : days;
  const out: { day: number; slot: number; kind: StudyKind; ch: Chapter | null; n: number }[] = [];
  let dropped = 0;

  const place = (fromIdx: number, kind: StudyKind, ch: Chapter | null, n: number) => {
    for (let i = Math.max(0, fromIdx); i < work.length; i++) {
      const used = cap.get(work[i])!;
      if (used < o.perDay) { cap.set(work[i], used + 1); out.push({ day: work[i], slot: used, kind, ch, n }); return i; }
    }
    dropped++; return -1;
  };

  // 1) apprentissage : chaque chapitre reçoit 1 à 3 séances selon sa difficulté (1 rappel s'il est déjà maîtrisé)
  const learn: { ch: Chapter; n: number }[] = [];
  exam.chapters.forEach(ch => { const k = ch.mastered ? 0 : ch.difficulty; for (let n = 1; n <= k; n++) learn.push({ ch, n }); });
  const span = Math.max(1, Math.floor(work.length * (o.reviews ? 0.65 : 0.95)));
  const lastLearn = new Map<string, number>();
  learn.forEach((x, i) => {
    const ideal = Math.floor((i * span) / Math.max(1, learn.length));
    const idx = place(Math.max(ideal, (lastLearn.get(x.ch.id) ?? -1) + (x.n > 1 ? 1 : 0)), 'learn', x.ch, x.n);
    if (idx >= 0) lastLearn.set(x.ch.id, idx);
  });
  // 2) rappels espacés
  if (o.reviews) {
    exam.chapters.forEach(ch => {
      const base = lastLearn.get(ch.id) ?? Math.floor(work.length / 2);
      const gaps = ch.mastered ? [Math.max(1, work.length - 3 - base)] : [1, 4, 10];
      gaps.forEach((g, i) => { if (base + g < work.length) place(base + g, 'review', ch, i + 1); });
    });
  }
  // 3) veille de l'examen : révision générale / examen blanc
  if (finalDay) for (let s = 0; s < o.perDay; s++) out.push({ day: finalDay, slot: s, kind: 'final', ch: null, n: s + 1 });

  const color = exam.color;
  const events: EventItem[] = out.sort((a, b) => a.day - b.day || a.slot - b.slot).map(x => {
    const st = combine(dayKey(x.day), o.time) + x.slot * (o.sessionMin + 10) * MIN;
    const title = x.kind === 'final' ? `${STUDY_EMOJI.final} ${exam.subject} · révision générale` : `${STUDY_EMOJI[x.kind]} ${exam.subject} · ${x.ch!.title}`;
    return {
      id: uid(), kind: 'event', title, description: x.ch?.pages ? `Pages ${x.ch.pages}` : '', start: st, end: st + o.sessionMin * MIN, allDay: false,
      location: '', categoryId: 'etudes', calendarId: getData().calendars[0]?.id ?? 'perso', color, priority: x.kind === 'final' ? 'high' : 'medium',
      participants: [], contact: '', notes: x.kind === 'learn' && x.n > 1 ? `Séance ${x.n} sur ce chapitre` : x.kind === 'review' ? `Rappel n° ${x.n}` : '',
      visio: '', recurrence: { freq: 'none', interval: 1, until: null }, reminders: [10], status: 'planned', outdoor: false, budget: null,
      study: { examId: exam.id, chapterId: x.ch?.id ?? null, kind: x.kind }, createdAt: Date.now(), updatedAt: Date.now(),
    } satisfies EventItem;
  });
  return { events, dropped, days: days.length };
}

function examAsEvent(exam: Exam, prev: EventItem | null): EventItem {
  const allDay = !exam.time;
  const start = allDay ? keyToTime(exam.date) : combine(exam.date, exam.time!);
  return {
    ...(prev ?? {
      id: uid(), kind: 'event', description: '', categoryId: 'etudes', calendarId: getData().calendars[0]?.id ?? 'perso', priority: 'urgent',
      participants: [], contact: '', notes: '', visio: '', recurrence: { freq: 'none', interval: 1, until: null }, reminders: [1440, 60],
      status: 'confirmed', outdoor: false, budget: null, createdAt: Date.now(),
    }),
    title: `${STUDY_EMOJI.exam} Examen : ${exam.subject}`, start, end: allDay ? start : start + 2 * 60 * MIN, allDay, location: exam.location, color: exam.color,
    study: { examId: exam.id, chapterId: null, kind: 'exam' }, updatedAt: Date.now(),
  };
}

export const study = {
  saveExam(exam: Exam) {
    update(d => {
      const i = d.exams.findIndex(x => x.id === exam.id);
      if (i >= 0) d.exams[i] = exam; else d.exams.push(exam);
      const j = d.events.findIndex(e => e.study?.examId === exam.id && e.study.kind === 'exam');
      const ev = examAsEvent(exam, j >= 0 ? d.events[j] : null);
      if (j >= 0) d.events[j] = ev; else d.events.push(ev);
      // garde les titres des séances à jour si un chapitre est renommé
      d.events.forEach(e => {
        if (e.study?.examId !== exam.id || !e.study.chapterId) return;
        const ch = exam.chapters.find(c => c.id === e.study!.chapterId);
        if (ch) { e.title = `${STUDY_EMOJI[e.study.kind]} ${exam.subject} · ${ch.title}`; e.color = exam.color; }
      });
    });
  },
  deleteExam(id: string) { update(d => { d.exams = d.exams.filter(x => x.id !== id); d.events = d.events.filter(e => e.study?.examId !== id); }); },
  /** Remplace les séances futures non faites par le nouveau planning. */
  applyPlan(examId: string, events: EventItem[]) {
    const today = startOfDay();
    update(d => {
      d.events = d.events.filter(e => !(e.study?.examId === examId && e.study.kind !== 'exam' && e.status !== 'done' && e.start >= today));
      d.events.push(...events);
    });
  },
  clearPlan(examId: string) { update(d => { d.events = d.events.filter(e => !(e.study?.examId === examId && e.study.kind !== 'exam' && e.status !== 'done')); }); },
  toggleChapter(examId: string, chapterId: string) {
    update(d => { const ch = d.exams.find(x => x.id === examId)?.chapters.find(c => c.id === chapterId); if (ch) ch.mastered = !ch.mastered; });
  },
  toggleSession(eventId: string) {
    update(d => { const e = d.events.find(x => x.id === eventId); if (e) e.status = e.status === 'done' ? 'planned' : 'done'; });
  },
};

export function newExam(p: Partial<Exam> = {}): Exam {
  return { id: uid(), subject: '', date: dayKey(addDays(startOfDay(), 21)), time: null, location: '', color: '#2f7ff0', chapters: [], link: '', notes: '', createdAt: Date.now(), ...p };
}
