import { useRef, useState } from 'react';
import { Download, Upload, Trash2, Plus, Bell, Palette, Calendar, Clock, Globe, Tags, CloudSun, Timer, Wallet, Database, Plug, User, Info, ChevronRight } from 'lucide-react';
import { ACCENTS, actions, exportJson, importJson, useData } from '../lib/store';
import { CANTONS } from '../lib/holidays';
import { REMINDER_OPTIONS, dayKey, fmtDateShort, fmtTime, uid } from '../lib/dates';
import { toICS, fromICS } from '../lib/ics';
import { shareOrDownload } from '../lib/files';
import { askPermission } from '../lib/notify';
import { clocks } from '../lib/timers';
import type { Category, Settings, View } from '../lib/types';
import { ColorPicker, Field, FormRow, Group } from '../components/shared';
import { Button, Card, Page, Section, Segmented, Sheet, Toggle, confirm, cx, inputCls, toast } from '../components/ui';
import { PlacePicker } from './Weather';

const sel = 'max-w-[58%] appearance-none bg-transparent text-right t-body text-label-2 outline-none';
const Ico = ({ bg, children }: { bg: string; children: React.ReactNode }) => <span className="grid h-[29px] w-[29px] shrink-0 place-items-center rounded-[7px] text-white" style={{ background: bg }}>{children}</span>;

export default function SettingsPage() {
  const d = useData();
  const s = d.settings;
  const set = (p: Partial<Settings>) => actions.setSettings(p);
  const [cat, setCat] = useState<Category | null>(null);
  const [place, setPlace] = useState(false);
  const jsonRef = useRef<HTMLInputElement>(null);
  const icsRef = useRef<HTMLInputElement>(null);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';

  async function notif(v: boolean) {
    if (!v) return set({ notifications: false });
    const ok = await askPermission();
    set({ notifications: ok });
    toast(ok ? 'Notifications activées' : 'Autorisation refusée par le navigateur', ok ? 'ok' : 'error');
  }
  async function importJ(f?: File) {
    if (!f) return;
    if (!(await confirm({ title: 'Remplacer toutes les données ?', message: 'Les données actuelles seront remplacées par celles du fichier.', confirmLabel: 'Importer', destructive: true }))) return;
    try { importJson(await f.text()); toast('Données importées'); } catch { toast('Fichier non reconnu', 'error'); }
  }
  async function importI(f?: File) {
    if (!f) return;
    try { const l = fromICS(await f.text(), d.calendars[0].id); actions.importEvents(l); toast(`${l.length} événement${l.length > 1 ? 's' : ''} importé${l.length > 1 ? 's' : ''}`); }
    catch { toast('Fichier .ics illisible', 'error'); }
  }
  async function reset() {
    if (await confirm({ title: 'Tout effacer ?', message: 'Événements, tâches, objectifs, habitudes, révisions, documents et réglages seront supprimés de cet appareil. Pense à exporter une sauvegarde avant.', confirmLabel: 'Tout effacer', destructive: true })) {
      await actions.resetAll(); toast('Agenda réinitialisé');
    }
  }

  return (
    <Page title="Paramètres">
      <Section title="Profil">
        <Group>
          <FormRow label={<span className="flex items-center gap-3"><Ico bg="#4f5bd5"><User size={16} /></Ico>Prénom</span>}>
            <input className="min-w-0 flex-1 bg-transparent text-right t-body text-label-2 outline-none placeholder:text-label-3" placeholder="Ton prénom" value={s.name} onChange={e => set({ name: e.target.value })} />
          </FormRow>
        </Group>
      </Section>

      <Section title="Apparence">
        <Group>
          <div className="px-4 py-3"><p className="mb-2 flex items-center gap-3 t-body"><Ico bg="#9b59d0"><Palette size={16} /></Ico>Thème</p>
            <Segmented value={s.theme} onChange={v => set({ theme: v })} options={[{ value: 'system', label: 'Automatique' }, { value: 'light', label: 'Clair' }, { value: 'dark', label: 'Sombre' }]} />
          </div>
          <div className="px-4 py-3"><p className="mb-2 t-body">Couleur principale</p>
            <div className="flex flex-wrap gap-3">{ACCENTS.map(a => (
              <button key={a.v} onClick={() => set({ accent: a.v })} aria-label={a.name} className={cx('h-9 w-9 rounded-full', s.accent === a.v && 'ring-2 ring-label ring-offset-2 ring-offset-surface')} style={{ background: a.v }} />
            ))}</div>
          </div>
        </Group>
      </Section>

      <Section title="Calendrier">
        <Group>
          <FormRow label={<span className="flex items-center gap-3"><Ico bg="#ee5130"><Calendar size={16} /></Ico>Semaine commence le</span>}>
            <select className={sel} value={s.weekStart} onChange={e => set({ weekStart: Number(e.target.value) as 0 | 1 })}><option value={1}>Lundi</option><option value={0}>Dimanche</option></select>
          </FormRow>
          <FormRow label="Vue par défaut">
            <select className={sel} value={s.defaultView} onChange={e => set({ defaultView: e.target.value as View })}>
              <option value="day">Jour</option><option value="week">Semaine</option><option value="month">Mois</option><option value="year">Année</option><option value="list">Liste</option>
            </select>
          </FormRow>
          <FormRow label="Canton (fériés, vacances)">
            <select className={sel} value={s.canton} onChange={e => set({ canton: e.target.value })}>{CANTONS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          </FormRow>
          <FormRow label="Numéros de semaine"><Toggle checked={s.showWeekNumbers} onChange={v => set({ showWeekNumbers: v })} label="Numéros de semaine" /></FormRow>
          <FormRow label="Jours fériés"><Toggle checked={s.showHolidays} onChange={v => set({ showHolidays: v })} label="Jours fériés" /></FormRow>
          <FormRow label="Vacances scolaires"><Toggle checked={s.showSchoolHolidays} onChange={v => set({ showSchoolHolidays: v })} label="Vacances scolaires" /></FormRow>
        </Group>
      </Section>

      <Section title="Langue, heure et formats">
        <Group>
          <FormRow label={<span className="flex items-center gap-3"><Ico bg="#2f7ff0"><Globe size={16} /></Ico>Langue</span>}><span className="t-body text-label-2">Français</span></FormRow>
          <FormRow label="Fuseau horaire"><span className="truncate t-body text-label-2">{tz}</span></FormRow>
          <FormRow label={<span className="flex items-center gap-3"><Ico bg="#14a3b8"><Clock size={16} /></Ico>Format de l’heure</span>}>
            <select className={sel} value={s.timeFormat} onChange={e => set({ timeFormat: e.target.value as '24' | '12' })}><option value="24">24 h</option><option value="12">12 h</option></select>
          </FormRow>
          <FormRow label="Format de la date">
            <select className={sel} value={s.dateFormat} onChange={e => set({ dateFormat: e.target.value as Settings['dateFormat'] })}>
              <option value="dmy">31.12.2026</option><option value="dmy-slash">31/12/2026</option><option value="ymd">2026-12-31</option>
            </select>
          </FormRow>
        </Group>
        <p className="mt-2 px-4 t-foot text-label-2">Aperçu : {fmtDateShort(Date.now())} à {fmtTime(Date.now())}. L’heure suit le fuseau de ton appareil (changement d’heure été/hiver automatique). L’app est en français uniquement.</p>
      </Section>

      <Section title="Notifications">
        <Group>
          <FormRow label={<span className="flex items-center gap-3"><Ico bg="#e5484d"><Bell size={16} /></Ico>Notifications</span>}><Toggle checked={s.notifications && perm === 'granted'} onChange={notif} label="Notifications" /></FormRow>
          <FormRow label="Rappel par défaut">
            <select className={sel} value={s.defaultReminder} onChange={e => set({ defaultReminder: Number(e.target.value) })}>
              <option value={-1}>Aucun</option>
              {REMINDER_OPTIONS.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}
            </select>
          </FormRow>
        </Group>
        <p className="mt-2 px-4 t-foot text-label-2">{perm === 'denied' ? 'Bloquées par le navigateur : autorise-les dans ses réglages. ' : ''}Les rappels d’événements, de tâches proches et de tâches en retard s’affichent dans l’app et en notification (app ouverte ou récemment utilisée).</p>
      </Section>

      <Section title="Catégories" action={<button onClick={() => setCat({ id: uid(), name: '', color: '#2f7ff0' })} className="flex items-center gap-1 t-sub font-semibold text-accent"><Plus size={16} /> Ajouter</button>}>
        <Group>
          {d.categories.map(c => (
            <button key={c.id} onClick={() => setCat(structuredClone(c))} className="flex w-full items-center gap-3 pl-4 text-left">
              <span className="h-3.5 w-3.5 rounded-full" style={{ background: c.color }} />
              <span className="row-inner flex h-[48px] flex-1 items-center justify-between pr-3"><span className="t-body">{c.name}</span><ChevronRight size={17} className="text-label-3" /></span>
            </button>
          ))}
          {!d.categories.length && <p className="flex items-center gap-2 p-4 t-sub text-label-2"><Tags size={16} /> Aucune catégorie</p>}
        </Group>
      </Section>

      <Section title="Météo, temps et budget">
        <Group>
          <button onClick={() => setPlace(true)} className="flex w-full items-center gap-3 pl-4 text-left"><Ico bg="#2f9fe0"><CloudSun size={16} /></Ico><span className="row-inner flex h-[50px] flex-1 items-center justify-between pr-3"><span className="t-body">Ville météo</span><span className="flex items-center gap-1 t-body text-label-2">{s.weather.name}<ChevronRight size={17} className="text-label-3" /></span></span></button>
          {(['work', 'short', 'long'] as const).map(k => (
            <FormRow key={k} label={k === 'work' ? <span className="flex items-center gap-3"><Ico bg="#ee8100"><Timer size={16} /></Ico>Pomodoro</span> : k === 'short' ? 'Pause courte' : 'Pause longue'}>
              <input type="number" min={1} max={120} className="w-16 rounded-[8px] bg-fill px-2 py-1 text-center t-body outline-none" value={s.pomodoro[k]}
                onChange={e => { set({ pomodoro: { ...s.pomodoro, [k]: Math.max(1, Math.min(120, +e.target.value || 1)) } }); setTimeout(clocks.pomoSync, 0); }} />
              <span className="t-body text-label-2">min</span>
            </FormRow>
          ))}
          <FormRow label="Pause longue toutes les">
            <input type="number" min={2} max={8} className="w-16 rounded-[8px] bg-fill px-2 py-1 text-center t-body outline-none" value={s.pomodoro.every} onChange={e => set({ pomodoro: { ...s.pomodoro, every: Math.max(2, Math.min(8, +e.target.value || 4)) } })} />
            <span className="t-body text-label-2">séances</span>
          </FormRow>
          <FormRow label={<span className="flex items-center gap-3"><Ico bg="#24a35a"><Wallet size={16} /></Ico>Budget mensuel</span>}>
            <input type="number" min={0} placeholder="—" className="w-24 rounded-[8px] bg-fill px-2 py-1 text-right t-body outline-none" value={s.budgetMonthly ?? ''} onChange={e => set({ budgetMonthly: +e.target.value > 0 ? +e.target.value : null })} />
            <span className="t-body text-label-2">CHF</span>
          </FormRow>
        </Group>
      </Section>

      <Section title="Données" footer="Tout est enregistré automatiquement sur cet appareil et conservé après actualisation. Exporte une sauvegarde de temps en temps ou pour passer à un autre appareil.">
        <Group>
          <button onClick={() => shareOrDownload(`agenda-sauvegarde-${dayKey()}.json`, exportJson(), 'application/json')} className="flex w-full items-center gap-3 pl-4 text-left"><Ico bg="#55555e"><Download size={16} /></Ico><span className="row-inner flex h-[50px] flex-1 items-center pr-3 t-body">Exporter une sauvegarde (.json)</span></button>
          <button onClick={() => jsonRef.current?.click()} className="flex w-full items-center gap-3 pl-4 text-left"><Ico bg="#55555e"><Upload size={16} /></Ico><span className="row-inner flex h-[50px] flex-1 items-center pr-3 t-body">Restaurer une sauvegarde</span></button>
          <button onClick={() => d.events.length ? shareOrDownload('agenda.ics', toICS(d.events), 'text/calendar') : toast('Aucun événement', 'error')} className="flex w-full items-center gap-3 pl-4 text-left"><Ico bg="#4f5bd5"><Database size={16} /></Ico><span className="row-inner flex h-[50px] flex-1 items-center pr-3 t-body">Exporter le calendrier (.ics)</span></button>
          <button onClick={() => icsRef.current?.click()} className="flex w-full items-center gap-3 pl-4 text-left"><Ico bg="#4f5bd5"><Upload size={16} /></Ico><span className="row-inner flex h-[50px] flex-1 items-center pr-3 t-body">Importer un calendrier (.ics)</span></button>
        </Group>
        <input ref={jsonRef} type="file" accept=".json,application/json" hidden onChange={e => { importJ(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={icsRef} type="file" accept=".ics,text/calendar" hidden onChange={e => { importI(e.target.files?.[0]); e.target.value = ''; }} />
      </Section>

      <Section title="Intégrations">
        <Card className="space-y-3 p-4">
          <Integration name="Google Agenda / Outlook / Apple" state="Disponible par fichier" text="Exporte ton agenda en .ics et importe-le dans Google Agenda (Paramètres → Importer), Outlook ou Apple Calendrier. Dans l’autre sens, exporte leur .ics puis importe-le ici." />
          <Integration name="Synchronisation automatique Google / Outlook" state="À activer" text="Nécessite une connexion OAuth Google ou Microsoft et un petit serveur (par ex. Supabase) pour garder les clés en sécurité." />
          <Integration name="Notifications push et e-mail app fermée" state="À activer" text="Nécessite un serveur d’envoi (Web Push + service d’e-mail). Les rappels dans l’app fonctionnent déjà." />
          <Integration name="Comptes et agendas partagés" state="Plus tard" text="Inscription, connexion sécurisée et droits d’accès avec une base de données en ligne (Supabase)." />
          <Integration name="Météo (Open-Meteo) et fériés (OpenHolidays)" state="Actif" text="Services gratuits, sans compte ni clé." />
        </Card>
      </Section>

      <Section title="Zone sensible">
        <Button variant="destructive" className="w-full" onClick={reset}><Trash2 size={17} /> Tout effacer</Button>
      </Section>
      <p className="flex items-center justify-center gap-1.5 t-foot text-label-3"><Info size={13} /> Agenda · données stockées uniquement sur cet appareil</p>

      <CategorySheet c={cat} onClose={() => setCat(null)} />
      <PlacePicker open={place} onClose={() => setPlace(false)} />
    </Page>
  );
}

function Integration({ name, state, text }: { name: string; state: string; text: string }) {
  const color = state === 'Actif' ? 'var(--green)' : state.startsWith('Disponible') ? 'var(--accent)' : '#ee8100';
  return (
    <div className="flex gap-3">
      <Plug size={18} className="mt-0.5 shrink-0 text-label-2" />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 t-sub font-semibold">{name}<span className="rounded-full px-2 py-0.5 text-[11px]" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>{state}</span></p>
        <p className="t-foot text-label-2">{text}</p>
      </div>
    </div>
  );
}

function CategorySheet({ c, onClose }: { c: Category | null; onClose: () => void }) {
  const d = useData();
  const [x, setX] = useState<Category | null>(null);
  if (c && (!x || x.id !== c.id)) setX(c);
  if (!c || !x) return null;
  const isNew = !d.categories.some(y => y.id === x.id);
  const close = () => { setX(null); onClose(); };
  return (
    <Sheet open onClose={close} title={isNew ? 'Nouvelle catégorie' : 'Catégorie'} action={() => { if (!x.name.trim()) return toast('Donne un nom', 'error'); actions.saveCategory({ ...x, name: x.name.trim() }); close(); }}>
      <div className="space-y-5 pb-4">
        <input className={cx(inputCls, '!bg-surface')} placeholder="Nom" value={x.name} onChange={e => setX({ ...x, name: e.target.value })} autoFocus={isNew} />
        <Field label="Couleur"><ColorPicker value={x.color} onChange={col => setX({ ...x, color: col ?? x.color })} /></Field>
        {!isNew && <Button variant="destructive" className="w-full" onClick={async () => { if (await confirm({ title: `Supprimer « ${x.name} » ?`, message: 'Les éléments de cette catégorie seront conservés, sans catégorie.', confirmLabel: 'Supprimer', destructive: true })) { actions.deleteCategory(x.id); close(); } }}><Trash2 size={17} /> Supprimer</Button>}
      </div>
    </Sheet>
  );
}
