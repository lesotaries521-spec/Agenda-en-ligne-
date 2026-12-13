export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type EventKind = 'event' | 'appointment';
export type EventStatus = 'planned' | 'confirmed' | 'postponed' | 'cancelled' | 'done';
export type Freq = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
export type TaskStatus = 'todo' | 'doing' | 'done';
export type GoalPeriod = 'day' | 'week' | 'month' | 'year';
export type View = 'day' | 'week' | 'month' | 'year' | 'list';

export interface CalendarDef { id: string; name: string; color: string; kind: 'perso' | 'pro' | 'autre'; visible: boolean }
export interface Category { id: string; name: string; color: string }
export interface Participant { name: string; email: string; phone: string }

export interface Recurrence { freq: Freq; interval: number; until: number | null }

export interface EventItem {
  id: string;
  kind: EventKind;
  title: string;
  description: string;
  start: number; // ms (heure locale)
  end: number;
  allDay: boolean;
  location: string;
  categoryId: string | null;
  calendarId: string;
  color: string | null; // null = couleur de la catégorie / du calendrier
  priority: Priority;
  participants: Participant[];
  contact: string;
  notes: string;
  visio: string;
  recurrence: Recurrence;
  reminders: number[]; // minutes avant
  status: EventStatus;
  outdoor: boolean;
  budget: number | null;
  /** Séance de révision liée à un examen (planning de révisions). */
  study?: { examId: string; chapterId: string | null; kind: StudyKind };
  createdAt: number;
  updatedAt: number;
}

export type StudyKind = 'learn' | 'review' | 'final' | 'exam';
export interface Chapter { id: string; title: string; pages: string; difficulty: 1 | 2 | 3; mastered: boolean }
export interface Exam {
  id: string;
  subject: string;
  date: string; // AAAA-MM-JJ
  time: string | null;
  location: string;
  color: string;
  chapters: Chapter[];
  link: string; // ex. app de flashcards
  notes: string;
  createdAt: number;
}
export interface StudyPlanOptions { from: string; days: number[]; time: string; sessionMin: number; perDay: number; reviews: boolean; finalReview: boolean; skipHolidays: boolean }

export interface SubItem { id: string; title: string; done: boolean }

export interface Task {
  id: string;
  title: string;
  description: string;
  createdAt: number;
  due: string | null; // AAAA-MM-JJ
  dueTime: string | null; // HH:mm
  priority: Priority;
  categoryId: string | null;
  status: TaskStatus;
  subtasks: SubItem[];
  eventId: string | null;
  assignee?: string; // personne à qui la tâche est attribuée
  reminder: number | null; // minutes avant l'échéance
  estimateMin: number | null;
  completedAt: number | null;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  period: GoalPeriod;
  start: string; // AAAA-MM-JJ
  deadline: string | null;
  priority: Priority;
  steps: SubItem[];
  progress: number | null; // % manuel si aucune étape
  status: 'active' | 'done' | 'abandoned';
  createdAt: number;
  completedAt: number | null;
}

export type HabitFreq = { type: 'daily' } | { type: 'weekly'; times: number } | { type: 'days'; days: number[] };
export interface Habit { id: string; name: string; emoji: string; color: string; freq: HabitFreq; log: Record<string, boolean>; createdAt: number; archived: boolean }

export interface TimeEntry { id: string; label: string; categoryId: string | null; taskId: string | null; start: number; end: number | null; source: 'suivi' | 'pomodoro' | 'manuel' }

export interface Expense { id: string; title: string; amount: number; category: string; date: string; kind: 'planned' | 'actual'; eventId: string | null; note: string; createdAt: number }

export interface Attachment {
  id: string;
  kind: 'file' | 'link' | 'note';
  name: string;
  mime: string;
  size: number;
  url: string;
  text: string;
  ownerType: 'event' | 'task' | 'none';
  ownerId: string | null;
  createdAt: number;
}

export interface Settings {
  name: string;
  theme: 'system' | 'light' | 'dark';
  accent: string;
  weekStart: 0 | 1;
  timeFormat: '24' | '12';
  dateFormat: 'dmy' | 'dmy-slash' | 'ymd';
  canton: string;
  showWeekNumbers: boolean;
  showHolidays: boolean;
  showSchoolHolidays: boolean;
  defaultView: View;
  notifications: boolean;
  defaultReminder: number;
  weather: { name: string; lat: number; lon: number };
  pomodoro: { work: number; short: number; long: number; every: number };
  budgetMonthly: number | null;
}

export interface AppData {
  version: 1;
  settings: Settings;
  calendars: CalendarDef[];
  categories: Category[];
  events: EventItem[];
  tasks: Task[];
  goals: Goal[];
  habits: Habit[];
  time: TimeEntry[];
  expenses: Expense[];
  attachments: Attachment[];
  exams: Exam[];
  notified: Record<string, number>; // rappels déjà envoyés
}
