import { useEffect, useState, type ReactNode } from 'react';
import {
  LayoutDashboard, CalendarDays, CalendarClock, Stethoscope, ListChecks, Target, Repeat2, Bell, Timer, Wallet, CloudSun,
  BarChart3, FolderOpen, Share2, Settings as Cog, GraduationCap, Plus, Menu as MenuIcon, Search, X, CalendarPlus, SquareCheckBig, Flag, Receipt, Hourglass,
} from 'lucide-react';
import { go } from '../lib/router';
import { getData, useData } from '../lib/store';
import { dayKey, fmtClock, fmtDay, fmtTime, relDay } from '../lib/dates';
import { onReminder } from '../lib/notify';
import { useClocks, useNow, swElapsed, cdLeft, pomoLeft, PHASE_LABEL, onAlarm, beep } from '../lib/timers';
import { editors } from './editors';
import { cx } from './ui';

export const NAV: { path: string; label: string; icon: typeof CalendarDays; color: string }[] = [
  { path: '', label: 'Tableau de bord', icon: LayoutDashboard, color: '#4f5bd5' },
  { path: 'calendrier', label: 'Mon calendrier', icon: CalendarDays, color: '#ee5130' },
  { path: 'evenements', label: 'Mes événements', icon: CalendarClock, color: '#2f7ff0' },
  { path: 'rendez-vous', label: 'Mes rendez-vous', icon: Stethoscope, color: '#14a3b8' },
  { path: 'taches', label: 'Mes tâches', icon: ListChecks, color: '#1f9d6b' },
  { path: 'revisions', label: 'Mes révisions', icon: GraduationCap, color: '#9b59d0' },
  { path: 'objectifs', label: 'Mes objectifs', icon: Target, color: '#d6457a' },
  { path: 'habitudes', label: 'Mes habitudes', icon: Repeat2, color: '#8e5cd9' },
  { path: 'rappels', label: 'Mes rappels', icon: Bell, color: '#e5484d' },
  { path: 'temps', label: 'Gestion du temps', icon: Timer, color: '#ee8100' },
  { path: 'budget', label: 'Budget et dépenses', icon: Wallet, color: '#24a35a' },
  { path: 'meteo', label: 'Météo', icon: CloudSun, color: '#2f9fe0' },
  { path: 'stats', label: 'Statistiques et rapports', icon: BarChart3, color: '#5856d6' },
  { path: 'documents', label: 'Documents', icon: FolderOpen, color: '#a2845e' },
  { path: 'partage', label: 'Partage et collaboration', icon: Share2, color: '#30b0c7' },
  { path: 'reglages', label: 'Paramètres', icon: Cog, color: '#8e8e93' },
];

export function quickAdd(kind: 'event' | 'appointment' | 'task' | 'goal' | 'expense' | 'timer') {
  if (kind === 'event' || kind === 'appointment') editors.newEvent({ kind });
  else if (kind === 'task') editors.newTask({ due: dayKey() });
  else if (kind === 'goal') editors.newGoal();
  else if (kind === 'expense') editors.newExpense();
  else go('/temps');
}

export function Layout({ section, children }: { section: string; children: ReactNode }) {
  const d = useData();
  const [add, setAdd] = useState(false);
  const tabActive = (p: string) => (p === 'menu' ? !['', 'calendrier', 'taches'].includes(section) : section === p);

  return (
    <div className="min-h-dvh lg:flex">
      {/* Barre latérale (ordinateur / tablette) */}
      <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-r border-separator bg-surface/60 lg:flex">
        <div className="px-5 pt-6 pb-3">
          <p className="t-title">Agenda</p>
          <p className="t-foot text-label-2">{d.settings.name ? `Bonjour ${d.settings.name}` : fmtDay(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
        <div className="px-3 pb-2">
          <button onClick={() => go('/recherche')} className={cx('flex w-full items-center gap-2 rounded-[10px] bg-fill px-3 py-2 t-sub text-label-2', section === 'recherche' && 'ring-2 ring-accent/40')}><Search size={16} /> Rechercher</button>
        </div>
        <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-3">
          {NAV.map(n => (
            <a key={n.path} href={`#/${n.path}`} className={cx('mb-0.5 flex items-center gap-3 rounded-[10px] px-2.5 py-[7px] t-sub transition-colors', section === n.path ? 'bg-accent-soft font-semibold text-accent' : 'hover:bg-fill')}>
              <span className="grid h-7 w-7 place-items-center rounded-[7px] text-white" style={{ background: n.color }}><n.icon size={16} strokeWidth={2.2} /></span>
              {n.label}
            </a>
          ))}
        </nav>
        <div className="relative px-3 pb-5">
          <button onClick={() => setAdd(a => !a)} className="press flex h-11 w-full items-center justify-center gap-2 rounded-[12px] bg-accent t-headline text-white"><Plus size={19} strokeWidth={2.6} /> Nouveau</button>
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <ClockPill />
        {children}
      </main>

      {/* Barre d'onglets (téléphone) */}
      <nav className="material fixed inset-x-0 bottom-0 z-40 border-t border-separator pb-[env(safe-area-inset-bottom)] lg:hidden">
        <div className="mx-auto grid h-[54px] max-w-lg grid-cols-5 items-center">
          <Tab href="#/" label="Accueil" active={tabActive('')}><LayoutDashboard size={24} /></Tab>
          <Tab href="#/calendrier" label="Calendrier" active={tabActive('calendrier')}><CalendarDays size={24} /></Tab>
          <button onClick={() => setAdd(true)} aria-label="Ajouter" className="press mx-auto grid h-11 w-11 place-items-center rounded-full bg-accent text-white shadow-[0_6px_16px_color-mix(in_srgb,var(--accent)_40%,transparent)]"><Plus size={26} strokeWidth={2.6} /></button>
          <Tab href="#/taches" label="Tâches" active={tabActive('taches')}><ListChecks size={24} /></Tab>
          <Tab href="#/menu" label="Menu" active={tabActive('menu')}><MenuIcon size={24} /></Tab>
        </div>
      </nav>

      <QuickAdd open={add} onClose={() => setAdd(false)} />
      <ReminderBanner />
    </div>
  );
}

function Tab({ href, label, active, children }: { href: string; label: string; active: boolean; children: ReactNode }) {
  return (
    <a href={href} className={cx('flex flex-col items-center gap-0.5 text-[10px] font-medium', active ? 'text-accent' : 'text-label-2')} aria-current={active ? 'page' : undefined}>
      {children}{label}
    </a>
  );
}

function QuickAdd({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  const items: { k: Parameters<typeof quickAdd>[0]; label: string; icon: ReactNode; color: string }[] = [
    { k: 'event', label: 'Événement', icon: <CalendarPlus size={22} />, color: '#2f7ff0' },
    { k: 'appointment', label: 'Rendez-vous', icon: <Stethoscope size={22} />, color: '#14a3b8' },
    { k: 'task', label: 'Tâche', icon: <SquareCheckBig size={22} />, color: '#1f9d6b' },
    { k: 'goal', label: 'Objectif', icon: <Flag size={22} />, color: '#d6457a' },
    { k: 'expense', label: 'Dépense', icon: <Receipt size={22} />, color: '#24a35a' },
    { k: 'timer', label: 'Minuteur', icon: <Hourglass size={22} />, color: '#ee8100' },
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-2 pb-[calc(env(safe-area-inset-bottom)+8px)] anim-fade lg:items-center" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-sm anim-sheet">
        <div className="material grid grid-cols-3 gap-1 rounded-[18px] p-3">
          {items.map(i => (
            <button key={i.k} onClick={() => { onClose(); quickAdd(i.k); }} className="press flex flex-col items-center gap-2 rounded-[12px] py-3.5 active:bg-fill">
              <span className="grid h-12 w-12 place-items-center rounded-full text-white" style={{ background: i.color }}>{i.icon}</span>
              <span className="t-foot font-semibold">{i.label}</span>
            </button>
          ))}
        </div>
        <button onClick={onClose} className="mt-2 h-14 w-full rounded-[14px] bg-surface text-[20px] font-semibold text-accent active:bg-fill">Annuler</button>
      </div>
    </div>
  );
}

/** Pastille quand un chrono / minuteur / pomodoro tourne. */
function ClockPill() {
  const c = useClocks();
  const d = useData();
  const tracking = d.time.find(x => x.end === null);
  const any = c.sw.running || c.cd.running || c.pomo.running || !!tracking;
  const now = useNow(1000, any);
  if (!any) return null;
  let text = '';
  if (c.pomo.running) text = `🍅 ${PHASE_LABEL[c.pomo.phase]} · ${fmtClock(pomoLeft(c, now) / 1000)}`;
  else if (c.cd.running) text = `⏳ ${fmtClock(cdLeft(c, now) / 1000)}`;
  else if (tracking) text = `⏺ ${tracking.label} · ${fmtClock((now - tracking.start) / 1000)}`;
  else text = `⏱ ${fmtClock(swElapsed(c, now) / 1000)}`;
  return (
    <a href="#/temps" className="material fixed top-[calc(env(safe-area-inset-top)+8px)] left-1/2 z-30 -translate-x-1/2 rounded-full px-3.5 py-1.5 t-foot font-semibold tabular shadow-[0_6px_20px_rgba(0,0,0,.12)] lg:left-auto lg:right-6 lg:translate-x-0">{text}</a>
  );
}

/** Bannière in-app pour les rappels et alarmes (en plus des notifications système). */
function ReminderBanner() {
  const [list, setList] = useState<{ id: number; title: string; body: string; ref?: { kind: 'event' | 'task'; id: string } }[]>([]);
  useEffect(() => {
    const push = (x: Omit<(typeof list)[number], 'id'>) => setList(l => [...l.slice(-2), { ...x, id: Math.random() }]);
    const off = onReminder(r => push({ title: r.title, body: `${r.kind === 'event' ? '' : 'Tâche · '}${relDay(r.when)} à ${fmtTime(r.when)}`, ref: { kind: r.kind, id: r.refId } }));
    onAlarm((title, body) => {
      beep();
      push({ title, body });
      if (getData().settings.notifications && 'Notification' in window && Notification.permission === 'granted') {
        navigator.serviceWorker?.getRegistration().then(reg => { if (reg) return reg.showNotification(title, { body, icon: 'icon-512.png' }); new Notification(title, { body }); }).catch(() => {});
      }
    });
    return off;
  }, []);
  if (!list.length) return null;
  return (
    <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-[65] flex flex-col items-center gap-2 px-3">
      {list.map(r => (
        <div key={r.id} className="material flex w-full max-w-md items-start gap-3 rounded-[18px] p-3.5 shadow-[0_10px_40px_rgba(0,0,0,.18)] anim-in">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] bg-red text-white"><Bell size={19} /></span>
          <button className="min-w-0 flex-1 text-left" onClick={() => { if (r.ref) r.ref.kind === 'event' ? editors.viewEvent(r.ref.id) : editors.editTask(r.ref.id); setList(l => l.filter(x => x.id !== r.id)); }}>
            <p className="t-headline">{r.title}</p>
            <p className="t-sub text-label-2">{r.body}</p>
          </button>
          <button aria-label="Fermer" onClick={() => setList(l => l.filter(x => x.id !== r.id))} className="p-1 text-label-2"><X size={18} /></button>
        </div>
      ))}
    </div>
  );
}
