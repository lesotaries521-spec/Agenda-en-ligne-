import { useState } from 'react';
import { RefreshCw, MapPin, Search, Umbrella } from 'lucide-react';
import { actions, occurrencesBetween, useData } from '../lib/store';
import { addDays, dayKey, fmtDay, fmtTime, keyToTime, relDay, startOfDay } from '../lib/dates';
import { searchPlaces, useWeather, wmo } from '../lib/weather';
import { editors } from '../components/editors';
import { Group } from '../components/shared';
import { Card, Empty, IconButton, Page, Section, Sheet, cx, inputCls, toast } from '../components/ui';

export default function WeatherPage() {
  const d = useData();
  const loc = d.settings.weather;
  const { w, error, refresh } = useWeather(loc.lat, loc.lon);
  const [pick, setPick] = useState(false);
  const outdoor = occurrencesBetween(startOfDay(), addDays(startOfDay(), 10), d).filter(o => o.ev.outdoor && o.ev.status !== 'cancelled');
  const lo = w ? Math.min(...w.days.map(x => x.min)) : 0, hi = w ? Math.max(...w.days.map(x => x.max)) : 1;

  return (
    <Page wide title="Météo" subtitle={<button onClick={() => setPick(true)} className="flex items-center gap-1 text-accent"><MapPin size={14} />{loc.name} · changer</button>}
      trailing={<IconButton label="Actualiser" onClick={() => { refresh(); toast('Météo actualisée'); }}><RefreshCw size={17} /></IconButton>}>
      <div className="mx-auto max-w-3xl">
        {error && !w && <Card><Empty icon={<span className="text-[34px]">📡</span>} title="Météo indisponible" text="Vérifie ta connexion internet puis actualise." /></Card>}
        {!w && !error && <Card className="h-48 animate-pulse" ><span /></Card>}
        {w && (
          <>
            <div className="mb-6 rounded-[22px] p-5 text-white" style={{ background: w.current.code <= 2 ? 'linear-gradient(160deg,#3b8de8,#69b7f5)' : w.current.code >= 61 ? 'linear-gradient(160deg,#4a5a74,#7d8ca5)' : 'linear-gradient(160deg,#6b84a8,#9cb2cf)' }}>
              <p className="t-headline">{loc.name}</p>
              <div className="mt-1 flex items-end justify-between">
                <p className="text-[72px] leading-none font-extralight tabular">{Math.round(w.current.temp)}°</p>
                <p className="text-[56px] leading-none">{wmo(w.current.code)[1]}</p>
              </div>
              <p className="mt-2 t-headline">{wmo(w.current.code)[0]}</p>
              <p className="t-sub opacity-90">Max {Math.round(w.days[0].max)}° · Min {Math.round(w.days[0].min)}° · Vent {Math.round(w.current.wind)} km/h · Pluie {w.days[0].rainProb}%</p>
            </div>

            {outdoor.length > 0 && (
              <Section title="Activités en extérieur">
                <Group>
                  {outdoor.map(o => {
                    const f = w.days.find(x => x.date === dayKey(o.start));
                    const wet = f && (f.rainProb >= 50 || f.code >= 61);
                    return (
                      <button key={o.key} onClick={() => editors.viewEvent(o.ev.id, o.start)} className="flex w-full items-center gap-3 pl-4 text-left">
                        <span className="text-[24px]">{f ? wmo(f.code)[1] : '❔'}</span>
                        <span className="row-inner flex min-h-[56px] min-w-0 flex-1 items-center gap-2 py-2 pr-4">
                          <span className="min-w-0 flex-1"><span className="block truncate t-body">{o.ev.title}</span><span className="block t-foot text-label-2">{relDay(o.start)}{o.ev.allDay ? '' : ` à ${fmtTime(o.start)}`}{f ? ` · ${Math.round(f.min)}°/${Math.round(f.max)}° · pluie ${f.rainProb}%` : ''}</span></span>
                          {wet && <span className="flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 t-cap font-semibold text-[#2f7ff0]" style={{ background: 'color-mix(in srgb,#2f7ff0 14%,transparent)' }}><Umbrella size={12} />Plan B ?</span>}
                        </span>
                      </button>
                    );
                  })}
                </Group>
              </Section>
            )}

            <Section title="Prévisions sur 10 jours">
              <Group>
                {w.days.map(x => {
                  const t = keyToTime(x.date);
                  const left = ((x.min - lo) / (hi - lo || 1)) * 100, width = ((x.max - x.min) / (hi - lo || 1)) * 100;
                  return (
                    <div key={x.date} className="pl-4"><div className="row-inner flex h-[54px] items-center gap-3 pr-4">
                      <span className="w-[84px] shrink-0 t-body">{x.date === dayKey() ? "Auj." : fmtDay(t, { weekday: 'short', day: 'numeric' })}</span>
                      <span className="w-8 text-center text-[22px]">{wmo(x.code)[1]}</span>
                      <span className={cx('w-9 shrink-0 t-foot font-semibold tabular', x.rainProb >= 40 ? 'text-[#2f7ff0]' : 'text-transparent')}>{x.rainProb}%</span>
                      <span className="w-8 text-right t-body text-label-2 tabular">{Math.round(x.min)}°</span>
                      <span className="relative h-1.5 flex-1 rounded-full bg-fill"><span className="absolute h-full rounded-full" style={{ left: `${left}%`, width: `${Math.max(6, width)}%`, background: 'linear-gradient(90deg,#5ac8fa,#ffcc00,#ff9500)' }} /></span>
                      <span className="w-8 t-body tabular">{Math.round(x.max)}°</span>
                    </div></div>
                  );
                })}
              </Group>
            </Section>
            <p className="text-center t-foot text-label-3">Données Open-Meteo · mises à jour toutes les 20 min · {fmtTime(w.at)}</p>
            <p className="mt-1 text-center t-foot text-label-3">Coche « Activité extérieure » dans un événement pour voir sa météo.</p>
          </>
        )}
      </div>
      <PlacePicker open={pick} onClose={() => setPick(false)} />
    </Page>
  );
}

export function PlacePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ name: string; lat: number; lon: number; detail: string }[]>([]);
  const [busy, setBusy] = useState(false);
  async function search() {
    if (q.trim().length < 2) return;
    setBusy(true);
    try { setRes(await searchPlaces(q.trim())); } catch { toast('Recherche impossible hors ligne', 'error'); }
    setBusy(false);
  }
  function locate() {
    if (!navigator.geolocation) return toast('Localisation indisponible', 'error');
    navigator.geolocation.getCurrentPosition(p => { actions.setSettings({ weather: { name: 'Ma position', lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3) } }); onClose(); },
      () => toast('Localisation refusée', 'error'), { timeout: 10000 });
  }
  return (
    <Sheet open={open} onClose={onClose} title="Choisir une ville">
      <div className="space-y-3 pb-4">
        <div className="flex gap-2">
          <input className={cx(inputCls, '!bg-surface')} placeholder="Ex. Lausanne, Yverdon, Montreux…" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && search()} autoFocus />
          <IconButton label="Rechercher" className="h-[48px] w-[48px] bg-accent text-white" onClick={search}><Search size={19} /></IconButton>
        </div>
        <button onClick={locate} className="flex items-center gap-2 px-1 t-sub font-semibold text-accent"><MapPin size={16} /> Utiliser ma position</button>
        {busy && <p className="px-1 t-sub text-label-2">Recherche…</p>}
        {res.length > 0 && (
          <Group>
            {res.map((r, i) => (
              <button key={i} onClick={() => { actions.setSettings({ weather: { name: r.name, lat: r.lat, lon: r.lon } }); onClose(); toast(`Météo : ${r.name}`); }} className="w-full pl-4 text-left">
                <div className="row-inner py-2.5 pr-4"><p className="t-body">{r.name}</p><p className="t-foot text-label-2">{r.detail}</p></div>
              </button>
            ))}
          </Group>
        )}
      </div>
    </Sheet>
  );
}
