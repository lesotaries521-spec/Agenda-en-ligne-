import { useState } from 'react';
import { Bell, BellOff, BellRing, Info } from 'lucide-react';
import { actions, upcomingReminders, useData, type ReminderItem } from '../lib/store';
import { DAY, dayKey, fmtDay, fmtTime, keyToTime, relDay } from '../lib/dates';
import { askPermission } from '../lib/notify';
import { editors } from '../components/editors';
import { Group } from '../components/shared';
import { Button, Card, Empty, Page, Segmented, Toggle, toast } from '../components/ui';

export default function RemindersPage() {
  const d = useData();
  const [range, setRange] = useState<'7' | '30'>('7');
  const now = Date.now();
  const list = upcomingReminders(now, now + Number(range) * DAY, d);
  const past = upcomingReminders(now - DAY, now, d).reverse();
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const groups = new Map<string, ReminderItem[]>();
  list.forEach(r => { const k = dayKey(r.at); groups.set(k, [...(groups.get(k) ?? []), r]); });

  async function enable(v: boolean) {
    if (!v) { actions.setSettings({ notifications: false }); return; }
    const ok = await askPermission();
    actions.setSettings({ notifications: ok });
    toast(ok ? 'Notifications activées' : 'Autorisation refusée par le navigateur', ok ? 'ok' : 'error');
  }
  async function test() {
    if (perm !== 'granted') return toast('Active d’abord les notifications', 'error');
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) await reg.showNotification('Agenda', { body: 'Les notifications fonctionnent ✅', icon: 'icon-512.png' });
      else new Notification('Agenda', { body: 'Les notifications fonctionnent ✅' });
    } catch { toast('Notification impossible sur cet appareil', 'error'); }
  }

  return (
    <Page wide title="Mes rappels" subtitle="Rappels des événements, rendez-vous et tâches">
      <div className="mx-auto max-w-3xl">
        <Card className="mb-6 p-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-red text-white">{d.settings.notifications && perm === 'granted' ? <BellRing size={20} /> : <BellOff size={20} />}</span>
            <div className="min-w-0 flex-1">
              <p className="t-headline">Notifications</p>
              <p className="t-foot text-label-2">{perm === 'unsupported' ? 'Non prises en charge par ce navigateur' : perm === 'denied' ? 'Bloquées dans les réglages du navigateur' : d.settings.notifications ? 'Activées' : 'Désactivées : rappels affichés dans l’app'}</p>
            </div>
            <Toggle checked={d.settings.notifications && perm === 'granted'} onChange={enable} label="Notifications" />
          </div>
          {d.settings.notifications && perm === 'granted' && <Button variant="tinted" size="sm" className="mt-3" onClick={test}>Envoyer une notification test</Button>}
          <div className="mt-3 flex gap-2 rounded-[12px] bg-fill p-3 t-foot text-label-2">
            <Info size={16} className="mt-0.5 shrink-0" />
            <p>Les rappels se déclenchent tant que l’Agenda est ouvert ou en arrière-plan récent. Sur iPhone, ajoute l’app à l’écran d’accueil (Partager → Sur l’écran d’accueil) pour autoriser les notifications. Des rappels garantis app fermée (push ou e-mail) demandent un serveur : voir Paramètres → Intégrations.</p>
          </div>
        </Card>

        <div className="mb-3 flex items-center justify-between">
          <h2 className="px-1 t-title">À venir</h2>
          <Segmented className="w-44" value={range} onChange={setRange} options={[{ value: '7', label: '7 jours' }, { value: '30', label: '30 jours' }]} />
        </div>
        {list.length ? (
          <div className="space-y-5">
            {[...groups.entries()].map(([k, l]) => (
              <section key={k}>
                <h3 className="mb-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">{fmtDay(keyToTime(k))}</h3>
                <Group>{l.map(r => <ReminderRow key={r.key} r={r} />)}</Group>
              </section>
            ))}
          </div>
        ) : <Card><Empty icon={<Bell size={34} />} title="Aucun rappel prévu" text="Ajoute un rappel en créant un événement ou une tâche avec échéance." /></Card>}

        {past.length > 0 && (
          <section className="mt-8">
            <h3 className="mb-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">Dernières 24 heures</h3>
            <Group>{past.map(r => <ReminderRow key={r.key} r={r} past />)}</Group>
          </section>
        )}
      </div>
    </Page>
  );
}

function ReminderRow({ r, past }: { r: ReminderItem; past?: boolean }) {
  const mins = Math.round((r.when - r.at) / 60000);
  return (
    <button onClick={() => (r.kind === 'event' ? editors.viewEvent(r.refId, r.when) : editors.editTask(r.refId))} className="flex w-full items-center gap-3 pl-4 text-left">
      <span className="w-12 shrink-0 t-sub font-semibold tabular">{fmtTime(r.at)}</span>
      <span className="row-inner flex min-h-[56px] min-w-0 flex-1 items-center py-2 pr-4">
        <span className="min-w-0">
          <span className={past ? 'block truncate t-body text-label-2' : 'block truncate t-body'}>{r.kind === 'task' ? '☑︎ ' : ''}{r.title}</span>
          <span className="block truncate t-foot text-label-2">{mins === 0 ? 'À l’heure' : mins < 60 ? `${mins} min avant` : mins < 1440 ? `${Math.round(mins / 60)} h avant` : `${Math.round(mins / 1440)} j avant`} · {r.kind === 'event' ? `${relDay(r.when)} à ${fmtTime(r.when)}` : `échéance ${relDay(r.when).toLowerCase()}`}</span>
        </span>
      </span>
    </button>
  );
}
