import { ChevronRight, Search } from 'lucide-react';
import { useData, isLate, upcomingReminders } from '../lib/store';
import { DAY, dayKey } from '../lib/dates';
import { NAV } from '../components/Layout';
import { Page } from '../components/ui';

/** Menu complet sur téléphone (les 16 rubriques). */
export default function MenuPage() {
  const d = useData();
  const now = Date.now();
  const badge: Record<string, number> = {
    taches: d.tasks.filter(t => isLate(t)).length,
    rappels: upcomingReminders(now, now + DAY, d).length,
    revisions: d.events.filter(e => e.study && e.study.kind !== 'exam' && e.status !== 'done' && dayKey(e.start) === dayKey()).length,
  };
  return (
    <Page title="Menu" subtitle={d.settings.name ? `Bonjour ${d.settings.name}` : undefined}>
      <a href="#/recherche" className="mb-6 flex items-center gap-2 rounded-[12px] bg-fill px-3.5 py-2.5 t-body text-label-2"><Search size={18} /> Rechercher</a>
      <div className="list overflow-hidden rounded-[18px] bg-surface">
        {NAV.map(n => (
          <a key={n.path} href={`#/${n.path}`} className="flex items-center gap-3 pl-4 active:bg-fill">
            <span className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[8px] text-white" style={{ background: n.color }}><n.icon size={17} strokeWidth={2.2} /></span>
            <span className="row-inner flex h-[50px] flex-1 items-center justify-between pr-3">
              <span className="t-body">{n.label}</span>
              <span className="flex items-center gap-1.5">
                {badge[n.path] ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-red px-1.5 text-[12px] font-bold text-white">{badge[n.path]}</span> : null}
                <ChevronRight size={18} className="text-label-3" />
              </span>
            </span>
          </a>
        ))}
      </div>
      <p className="mt-6 text-center t-foot text-label-3">Astuce : ajoute l’Agenda à ton écran d’accueil (Partager → Sur l’écran d’accueil) pour l’ouvrir comme une app.</p>
    </Page>
  );
}
