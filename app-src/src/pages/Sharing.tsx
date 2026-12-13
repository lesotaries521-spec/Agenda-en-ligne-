import { useRef, useState } from 'react';
import { Plus, Share2, Upload, Eye, EyeOff, Trash2, Users, Lock, CalendarCheck, Check, X, Mail } from 'lucide-react';
import { actions, occurrencesBetween, useData } from '../lib/store';
import { DAY, HOUR, MIN, addDays, fmtDay, fmtRange, fmtTime, startOfDay, uid } from '../lib/dates';
import { fromICS, toICS } from '../lib/ics';
import { shareOrDownload } from '../lib/files';
import type { CalendarDef, EventItem } from '../lib/types';
import { ColorPicker, Field, Group } from '../components/shared';
import { Button, Card, Page, Section, Segmented, Sheet, confirm, cx, inputCls, toast } from '../components/ui';

export default function SharingPage() {
  const d = useData();
  const [edit, setEdit] = useState<CalendarDef | null>(null);
  const [pending, setPending] = useState<{ list: EventItem[]; calendarId: string; decided: Record<string, 'ok' | 'no'> } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState(d.calendars[0]?.id ?? 'perso');

  function share(c: CalendarDef | null) {
    const evs = c ? d.events.filter(e => e.calendarId === c.id) : d.events;
    if (!evs.length) return toast('Cet agenda est vide', 'error');
    shareOrDownload(`${(c?.name ?? 'Agenda').replace(/[^\p{L}\p{N} _-]/gu, '') || 'agenda'}.ics`, toICS(evs, c?.name ?? 'Agenda'), 'text/calendar');
  }
  async function readFile(f?: File) {
    if (!f) return;
    try {
      const list = fromICS(await f.text(), target);
      if (!list.length) return toast('Aucun événement trouvé dans ce fichier', 'error');
      setPending({ list, calendarId: target, decided: {} });
    } catch { toast('Fichier .ics illisible', 'error'); }
  }
  function finishImport() {
    if (!pending) return;
    const ok = pending.list.filter(e => pending.decided[e.id] !== 'no');
    actions.importEvents(ok);
    toast(`${ok.length} événement${ok.length > 1 ? 's' : ''} ajouté${ok.length > 1 ? 's' : ''}`);
    setPending(null);
  }

  return (
    <Page wide title="Partage et collaboration" subtitle="Agendas personnels et professionnels, invitations, disponibilités">
      <div className="mx-auto max-w-3xl">
        <Section title="Mes agendas" action={<button onClick={() => setEdit({ id: uid(), name: '', color: '#e5b93a', kind: 'autre', visible: true })} className="flex items-center gap-1 t-sub font-semibold text-accent"><Plus size={17} /> Nouveau</button>}>
          <Group>
            {d.calendars.map(c => {
              const n = d.events.filter(e => e.calendarId === c.id).length;
              return (
                <div key={c.id} className="flex items-center gap-3 pl-4">
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: c.color }} />
                  <div className="row-inner flex min-h-[58px] min-w-0 flex-1 items-center gap-1 py-2 pr-2">
                    <button onClick={() => setEdit(structuredClone(c))} className="min-w-0 flex-1 text-left">
                      <p className="truncate t-body">{c.name}</p>
                      <p className="t-foot text-label-2">{c.kind === 'perso' ? 'Personnel' : c.kind === 'pro' ? 'Professionnel' : 'Autre'} · {n} événement{n > 1 ? 's' : ''}</p>
                    </button>
                    <button aria-label={c.visible ? 'Masquer' : 'Afficher'} onClick={() => actions.saveCalendar({ ...c, visible: !c.visible })} className="p-2.5 text-label-2">{c.visible ? <Eye size={19} /> : <EyeOff size={19} />}</button>
                    <button aria-label="Partager" onClick={() => share(c)} className="p-2.5 text-accent"><Share2 size={19} /></button>
                  </div>
                </div>
              );
            })}
          </Group>
          <p className="mt-2 px-4 t-foot text-label-2">« Partager » crée un fichier .ics que la personne importe dans Google Agenda, Outlook ou Apple Calendrier.</p>
        </Section>

        <Section title="Importer une invitation ou un agenda" footer="Fichier .ics reçu par e-mail ou exporté de Google Agenda / Outlook / Apple Calendrier. Tu pourras accepter ou refuser chaque événement.">
          <Card className="space-y-3 p-4">
            <Field label="Ajouter dans l’agenda">
              <Segmented value={target} onChange={setTarget} options={d.calendars.slice(0, 4).map(c => ({ value: c.id, label: c.name }))} />
            </Field>
            <Button size="md" variant="tinted" className="w-full" onClick={() => fileRef.current?.click()}><Upload size={17} /> Choisir un fichier .ics</Button>
            <input ref={fileRef} type="file" accept=".ics,text/calendar" hidden onChange={e => { readFile(e.target.files?.[0]); e.target.value = ''; }} />
          </Card>
        </Section>

        <Availability />

        <Section title="Inviter des participants">
          <Card className="flex gap-3 p-4">
            <Mail size={20} className="mt-0.5 shrink-0 text-accent" />
            <p className="t-sub text-label-2">Ouvre un événement, ajoute des participants avec leur e-mail, puis touche « Inviter » à côté de leur nom : un e-mail prêt à envoyer s’ouvre avec la date, l’heure et le lieu. « Partager » sur l’événement envoie aussi le fichier .ics à ajouter à leur agenda.</p>
          </Card>
        </Section>

        <Section title="Collaboration en temps réel">
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-fill text-label-2"><Lock size={19} /></span>
              <div><p className="t-headline">Bientôt disponible</p><p className="t-foot text-label-2">Tu as choisi de l’ajouter plus tard</p></div>
            </div>
            <ul className="mt-3 space-y-1.5 t-sub text-label-2">
              <li className="flex gap-2"><Users size={16} className="mt-0.5 shrink-0" />Agendas partagés modifiés à plusieurs, invitations entre comptes, droits d’accès (lecture / modification) et tâches attribuées visibles par l’autre personne.</li>
              <li className="flex gap-2"><CalendarCheck size={16} className="mt-0.5 shrink-0" />Pour l’activer : un compte en ligne et une base de données (par ex. Supabase, offre gratuite). Je peux le mettre en place quand tu veux.</li>
            </ul>
          </Card>
        </Section>
      </div>

      <CalendarEditor c={edit} onClose={() => setEdit(null)} />

      <Sheet open={!!pending} onClose={() => setPending(null)} title="Invitations reçues" action={finishImport} actionLabel="Ajouter">
        {pending && (
          <div className="space-y-3 pb-4">
            <p className="px-1 t-sub text-label-2">{pending.list.length} événement{pending.list.length > 1 ? 's' : ''} dans le fichier. Refuse ceux que tu ne veux pas ajouter.</p>
            <Group>
              {pending.list.slice(0, 200).map(e => {
                const st = pending.decided[e.id];
                return (
                  <div key={e.id} className="pl-4"><div className="row-inner flex min-h-[58px] items-center gap-2 py-2 pr-3">
                    <div className="min-w-0 flex-1"><p className={cx('truncate t-body', st === 'no' && 'text-label-3 line-through')}>{e.title}</p><p className="truncate t-foot text-label-2">{fmtDay(e.start, { day: 'numeric', month: 'short', year: 'numeric' })} · {fmtRange(e)}</p></div>
                    <button aria-label="Accepter" onClick={() => setPending({ ...pending, decided: { ...pending.decided, [e.id]: 'ok' } })} className={cx('grid h-8 w-8 place-items-center rounded-full', st !== 'no' ? 'bg-green text-white' : 'bg-fill text-label-2')}><Check size={16} /></button>
                    <button aria-label="Refuser" onClick={() => setPending({ ...pending, decided: { ...pending.decided, [e.id]: 'no' } })} className={cx('grid h-8 w-8 place-items-center rounded-full', st === 'no' ? 'bg-red text-white' : 'bg-fill text-label-2')}><X size={16} /></button>
                  </div></div>
                );
              })}
            </Group>
          </div>
        )}
      </Sheet>
    </Page>
  );
}

/** Créneaux libres à partager (ex. pour fixer un rendez-vous). */
function Availability() {
  const d = useData();
  const [days, setDays] = useState<'3' | '7' | '14'>('7');
  const [from, setFrom] = useState(9), [to, setTo] = useState(18);
  const [min, setMin] = useState<'30' | '60' | '120'>('60');
  const slots: { day: number; s: number; e: number }[] = [];
  const now = Date.now();
  for (let i = 0; i < Number(days); i++) {
    const day = addDays(startOfDay(), i);
    if ([0, 6].includes(new Date(day).getDay())) continue;
    const busy = occurrencesBetween(day, day + DAY - 1, d).filter(o => o.ev.status !== 'cancelled' && !o.ev.allDay).map(o => [o.start, o.end]).sort((a, b) => a[0] - b[0]);
    let cur = Math.max(day + from * HOUR, i === 0 ? Math.ceil(now / (30 * MIN)) * 30 * MIN : 0);
    const end = day + to * HOUR;
    for (const [s, e] of [...busy, [end, end]]) {
      const st = Math.min(s, end);
      if (st - cur >= Number(min) * MIN) slots.push({ day, s: cur, e: st });
      cur = Math.max(cur, e);
      if (cur >= end) break;
    }
  }
  const text = `Mes disponibilités :\n${[...new Set(slots.map(x => x.day))].map(day => `• ${fmtDay(day)} : ${slots.filter(x => x.day === day).map(x => `${fmtTime(x.s)}–${fmtTime(x.e)}`).join(', ')}`).join('\n')}`;
  async function share() {
    try { if (navigator.share) { await navigator.share({ text }); return; } } catch (e) { if ((e as Error).name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Disponibilités copiées'); } catch { toast('Copie impossible', 'error'); }
  }
  return (
    <Section title="Mes disponibilités" footer="Créneaux libres en semaine selon ton calendrier. Partage-les pour fixer un rendez-vous ou une réunion.">
      <Card className="p-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <Segmented value={days} onChange={setDays} options={[{ value: '3', label: '3 jours' }, { value: '7', label: '7 jours' }, { value: '14', label: '14 jours' }]} />
          <Segmented value={min} onChange={setMin} options={[{ value: '30', label: '≥ 30 min' }, { value: '60', label: '≥ 1 h' }, { value: '120', label: '≥ 2 h' }]} />
        </div>
        <div className="mt-3 flex items-center gap-2 t-sub text-label-2">
          De <select className="rounded-[8px] bg-fill px-2 py-1" value={from} onChange={e => setFrom(+e.target.value)}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h} h</option>)}</select>
          à <select className="rounded-[8px] bg-fill px-2 py-1" value={to} onChange={e => setTo(+e.target.value)}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h + 1}>{h + 1} h</option>)}</select>
        </div>
        <div className="mt-3 max-h-56 space-y-1 overflow-y-auto">
          {slots.length ? [...new Set(slots.map(x => x.day))].map(day => (
            <p key={day} className="t-sub"><b>{fmtDay(day, { weekday: 'short', day: 'numeric', month: 'short' })}</b> <span className="text-label-2">{slots.filter(x => x.day === day).map(x => `${fmtTime(x.s)}–${fmtTime(x.e)}`).join(' · ')}</span></p>
          )) : <p className="t-sub text-label-2">Aucun créneau libre avec ces critères.</p>}
        </div>
        <Button size="md" variant="tinted" className="mt-3 w-full" disabled={!slots.length} onClick={share}><Share2 size={17} /> Partager mes disponibilités</Button>
      </Card>
    </Section>
  );
}

function CalendarEditor({ c, onClose }: { c: CalendarDef | null; onClose: () => void }) {
  const d = useData();
  const [x, setX] = useState<CalendarDef | null>(null);
  if (c && (!x || x.id !== c.id)) setX(c);
  if (!c || !x) return null;
  const isNew = !d.calendars.some(y => y.id === x.id);
  return (
    <Sheet open onClose={() => { setX(null); onClose(); }} title={isNew ? 'Nouvel agenda' : 'Modifier l’agenda'} action={() => { if (!x.name.trim()) return toast('Donne un nom', 'error'); actions.saveCalendar({ ...x, name: x.name.trim() }); setX(null); onClose(); }} actionLabel="OK">
      <div className="space-y-5 pb-4">
        <input className={cx(inputCls, '!bg-surface t-headline')} placeholder="Nom (ex. Études, Famille…)" value={x.name} onChange={e => setX({ ...x, name: e.target.value })} autoFocus={isNew} />
        <Field label="Type"><Segmented value={x.kind} onChange={k => setX({ ...x, kind: k })} options={[{ value: 'perso', label: 'Personnel' }, { value: 'pro', label: 'Professionnel' }, { value: 'autre', label: 'Autre' }]} /></Field>
        <Field label="Couleur"><ColorPicker value={x.color} onChange={col => setX({ ...x, color: col ?? x.color })} /></Field>
        {!isNew && d.calendars.length > 1 && (
          <Button variant="destructive" className="w-full" onClick={async () => {
            if (await confirm({ title: `Supprimer l’agenda « ${x.name} » ?`, message: 'Ses événements sont déplacés dans un autre agenda.', confirmLabel: 'Supprimer', destructive: true })) { actions.deleteCalendar(x.id); setX(null); onClose(); }
          }}><Trash2 size={17} /> Supprimer</Button>
        )}
      </div>
    </Sheet>
  );
}
