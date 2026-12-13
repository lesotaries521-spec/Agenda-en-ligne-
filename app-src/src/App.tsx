import { useEffect } from 'react';
import { useRoute } from './lib/router';
import { onStoreError, useData } from './lib/store';
import { setFormats } from './lib/dates';
import { startReminders } from './lib/notify';
import { startClockTicker } from './lib/timers';
import type { View } from './lib/types';
import { Layout } from './components/Layout';
import { EditorHost } from './components/editors';
import { ConfirmHost, ToastHost, toast } from './components/ui';
import Dashboard from './pages/Dashboard';
import CalendarPage from './pages/Calendar';
import EventsPage from './pages/Events';
import TasksPage from './pages/Tasks';
import RevisionsPage from './pages/Revisions';
import GoalsPage from './pages/Goals';
import HabitsPage from './pages/Habits';
import RemindersPage from './pages/Reminders';
import TimePage from './pages/Time';
import BudgetPage from './pages/Budget';
import WeatherPage from './pages/Weather';
import StatsPage from './pages/Stats';
import DocumentsPage from './pages/Documents';
import SharingPage from './pages/Sharing';
import SettingsPage from './pages/Settings';
import SearchPage from './pages/Search';
import MenuPage from './pages/Menu';

onStoreError(m => toast(m, 'error'));

export default function App() {
  const route = useRoute();
  const d = useData();
  const s = d.settings;

  // thème, couleur principale, formats
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = s.theme === 'dark' || (s.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', dark);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#f2f2f4');
    };
    apply();
    root.style.setProperty('--accent', s.accent);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [s.theme, s.accent]);
  setFormats({ timeFormat: s.timeFormat, dateFormat: s.dateFormat, weekStart: s.weekStart });
  useEffect(() => { startReminders(); startClockTicker(); }, []);

  const [section = '', sub] = route.path;
  let page;
  switch (section) {
    case '': page = <Dashboard />; break;
    case 'calendrier': page = <CalendarPage key={route.query.toString()} initialView={(route.query.get('v') as View) || undefined} initialDay={route.query.get('d') || undefined} />; break;
    case 'evenements': page = <EventsPage key="ev" kind="event" />; break;
    case 'rendez-vous': page = <EventsPage key="rdv" kind="appointment" />; break;
    case 'taches': page = <TasksPage />; break;
    case 'revisions': page = <RevisionsPage key={sub ?? 'list'} examId={sub} />; break;
    case 'objectifs': page = <GoalsPage />; break;
    case 'habitudes': page = <HabitsPage />; break;
    case 'rappels': page = <RemindersPage />; break;
    case 'temps': page = <TimePage />; break;
    case 'budget': page = <BudgetPage />; break;
    case 'meteo': page = <WeatherPage />; break;
    case 'stats': page = <StatsPage />; break;
    case 'documents': page = <DocumentsPage />; break;
    case 'partage': page = <SharingPage />; break;
    case 'reglages': page = <SettingsPage />; break;
    case 'recherche': page = <SearchPage initial={route.query.get('q') ?? ''} />; break;
    case 'menu': page = <MenuPage />; break;
    default: page = <Dashboard />;
  }

  return (
    <>
      <Layout section={section}>{page}</Layout>
      <EditorHost />
      <ConfirmHost />
      <ToastHost />
    </>
  );
}
