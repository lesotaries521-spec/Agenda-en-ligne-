import { useMemo, useState } from 'react';
import { Plus, Search, Phone, MapPin, Video, Mail } from 'lucide-react';
import { occurrencesBetween, useData, categoryOf, eventColor } from '../lib/store';
import { DAY, addDays, fmtDay, fmtRange, keyToTime, relDay, startOfDay, type Occurrence } from '../lib/dates';
import type { EventKind } from '../lib/types';
import { editors } from '../components/editors';
import { EventRow } from '../components/agenda';
import { Group, Pill } from '../components/shared';
import { Card, Chip, Empty, IconButton, Page, Segmented, cx, inputCls } from '../components/ui';

type Scope = 'upcoming' | 'past' | 'all';

export default function EventsPage({ kind }: { kind: EventKind }) {
  const d = useData();
  const [scope, setScope] = useState<Scope>('upcoming');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const appt = kind === 'appointment';
  const now = Date.now();

  const list = useMemo(() => {
    const from = scope === 'upcoming' ? startOfDay(now) : addDays(startOfDay(now), -365 * 2);
    const to = scope === 'past' ? now : addDays(startOfDay(now), 365);
    let occ = occurrencesBetween(from, to, d, true).filter(o => o.ev.kind === kind);
    if (scope === 'upcoming') occ = occ.filter(o => o.end >= now);
    if (scope === 'past') occ = occ.filter(o => o.end < now).reverse();
    if (cat) occ = occ.filter(o => o.ev.categoryId === cat);
    if (q.trim()) {
      const n = q.trim().toLowerCase();
      occ = occ.filter(o => [o.ev.title, o.ev.description, o.ev.location, o.ev.notes, o.ev.contact, ...o.ev.participants.map(p => p.name + ' ' + p.email)].join(' ').toLowerCase().includes(n));
    }
    // une série répétée n'affiche que ses 3 prochaines occurrences
    const seen = new Map<string, number>();
    return occ.filter(o => { const c = (seen.get(o.ev.id) ?? 0) + 1; seen.set(o.ev.id, c); return c <= 3; }).slice(0, 300);
  }, [d, kind, scope, q, cat]); // eslint-disable-line

  const groups = useMemo(() => {
    const m = new Map<string, Occurrence[]>();
    for (const o of list) {
      const t = new Date(o.start);
      const k = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`;
      m.set(k, [...(m.get(k) ?? []), o]);
    }
    return [...m.entries()];
  }, [list]);

  const next = appt && scope === 'upcoming' ? list.find(o => o.ev.status !== 'cancelled') : null;
  const usedCats = d.categories.filter(c => d.events.some(e => e.kind === kind && e.categoryId === c.id));

  return (
    <Page wide title={appt ? 'Mes rendez-vous' : 'Mes événements'} subtitle={appt ? 'Médecin, coiffeur, entretiens, réunions…' : 'Tout ce qui est prévu dans ton agenda'}
      trailing={<IconButton label="Ajouter" className="bg-accent text-white" onClick={() => editors.newEvent({ kind })}><Plus size={20} /></IconButton>}>
      <div className="mx-auto max-w-3xl">
        {next && <NextAppointment o={next} />}
        <div className="relative mb-3">
          <Search size={17} className="absolute top-1/2 left-3.5 -translate-y-1/2 text-label-2" />
          <input className={cx(inputCls, '!bg-surface pl-10')} placeholder="Rechercher un titre, un lieu, une personne…" value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <Segmented value={scope} onChange={setScope} options={[{ value: 'upcoming', label: 'À venir' }, { value: 'past', label: 'Passés' }, { value: 'all', label: 'Tous' }]} />
        {usedCats.length > 0 && (
          <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
            <Chip active={!cat} onClick={() => setCat(null)}>Toutes</Chip>
            {usedCats.map(c => <Chip key={c.id} active={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}><span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: c.color }} />{c.name}</Chip>)}
          </div>
        )}
        <div className="mt-5 space-y-6">
          {groups.length ? groups.map(([k, occ]) => (
            <section key={k}>
              <h3 className="mb-1.5 px-1 t-foot font-semibold uppercase tracking-wide text-label-2">{fmtDay(keyToTime(`${k}-01`), { month: 'long', year: 'numeric' })}</h3>
              <Group>{occ.map(o => <EventRow key={o.key} o={o} showDay />)}</Group>
            </section>
          )) : (
            <Card><Empty icon={<span className="text-[36px]">{appt ? '🩺' : '🗓️'}</span>} title={q || cat ? 'Aucun résultat' : appt ? 'Aucun rendez-vous' : 'Aucun événement'}
              text={q || cat ? 'Essaie un autre mot-clé ou filtre.' : scope === 'past' ? 'Rien dans l’historique pour l’instant.' : 'Ajoute ton premier avec le bouton +.'}
              action={!q && !cat && scope !== 'past' ? <button onClick={() => editors.newEvent({ kind })} className="t-sub font-semibold text-accent">{appt ? 'Ajouter un rendez-vous' : 'Ajouter un événement'}</button> : undefined} /></Card>
          )}
        </div>
      </div>
    </Page>
  );
}

function NextAppointment({ o }: { o: Occurrence }) {
  const d = useData();
  const e = o.ev;
  const c = eventColor(e, d);
  const days = Math.round((startOfDay(o.start) - startOfDay()) / DAY);
  const cat = categoryOf(e.categoryId, d);
  const phone = e.contact.match(/\+?\d[\d .]{7,}\d/)?.[0];
  const mail = e.contact.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0];
  return (
    <button onClick={() => editors.viewEvent(e.id, o.start)} className="press mb-5 block w-full overflow-hidden rounded-[20px] p-4 text-left text-white" style={{ background: `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 70%, #000))` }}>
      <p className="t-foot font-semibold uppercase tracking-wide opacity-80">Prochain rendez-vous · {days === 0 ? "aujourd'hui" : days === 1 ? 'demain' : `dans ${days} jours`}</p>
      <p className="mt-1 t-title">{e.title}</p>
      <p className="t-sub opacity-90">{relDay(o.start)} · {fmtRange(o)}</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {cat && <Pill className="bg-white/20 text-white">{cat.name}</Pill>}
        {e.location && <Pill className="bg-white/20 text-white"><MapPin size={11} />{e.location}</Pill>}
        {e.visio && <Pill className="bg-white/20 text-white"><Video size={11} />Visio</Pill>}
        {phone && <a onClick={ev => ev.stopPropagation()} href={`tel:${phone.replace(/[ .]/g, '')}`}><Pill className="bg-white/20 text-white"><Phone size={11} />{phone}</Pill></a>}
        {mail && <a onClick={ev => ev.stopPropagation()} href={`mailto:${mail}`}><Pill className="bg-white/20 text-white"><Mail size={11} />{mail}</Pill></a>}
      </div>
    </button>
  );
}

