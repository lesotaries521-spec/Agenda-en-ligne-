import { useEffect, useState } from 'react';
import { addDays, dayKey, keyToTime } from './dates';

export interface Holiday { start: string; end: string; name: string; type: 'public' | 'school' }

export const CANTONS: [string, string][] = [
  ['AG', 'Argovie'], ['AI', 'Appenzell Rh.-Int.'], ['AR', 'Appenzell Rh.-Ext.'], ['BE', 'Berne'], ['BL', 'Bâle-Campagne'], ['BS', 'Bâle-Ville'],
  ['FR', 'Fribourg'], ['GE', 'Genève'], ['GL', 'Glaris'], ['GR', 'Grisons'], ['JU', 'Jura'], ['LU', 'Lucerne'], ['NE', 'Neuchâtel'],
  ['NW', 'Nidwald'], ['OW', 'Obwald'], ['SG', 'Saint-Gall'], ['SH', 'Schaffhouse'], ['SO', 'Soleure'], ['SZ', 'Schwytz'], ['TG', 'Thurgovie'],
  ['TI', 'Tessin'], ['UR', 'Uri'], ['VD', 'Vaud'], ['VS', 'Valais'], ['ZG', 'Zoug'], ['ZH', 'Zurich'],
];

/** Dimanche de Pâques (algorithme de Meeus). */
function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, month - 1, day).getTime();
}

/** Jours fériés calculés localement (utilisés hors ligne). Vaud : liste officielle cantonale. */
export function computedHolidays(year: number, canton: string): Holiday[] {
  const E = easter(year);
  const k = (t: number) => dayKey(t);
  const fixed = (m: number, d: number) => k(new Date(year, m - 1, d).getTime());
  const list: [string, string][] = [
    [fixed(1, 1), 'Nouvel An'],
    [k(addDays(E, 39)), 'Ascension'],
    [fixed(8, 1), 'Fête nationale'],
    [fixed(12, 25), 'Noël'],
  ];
  const common: Record<string, [string, string][]> = {
    VD: [[fixed(1, 2), 'Saint-Berchtold'], [k(addDays(E, -2)), 'Vendredi saint'], [k(addDays(E, 1)), 'Lundi de Pâques'], [k(addDays(E, 50)), 'Lundi de Pentecôte']],
  };
  list.push(...(common[canton] ?? [[k(addDays(E, -2)), 'Vendredi saint'], [k(addDays(E, 1)), 'Lundi de Pâques'], [k(addDays(E, 50)), 'Lundi de Pentecôte']]));
  if (canton === 'VD') {
    // Lundi du Jeûne fédéral : lundi qui suit le 3e dimanche de septembre
    const sep1 = new Date(year, 8, 1);
    const firstSun = 1 + ((7 - sep1.getDay()) % 7);
    list.push([fixed(9, firstSun + 14 + 1), 'Lundi du Jeûne fédéral']);
  }
  return list.map(([d, name]) => ({ start: d, end: d, name, type: 'public' as const }));
}

/* ---------- Données en ligne : OpenHolidays (jours fériés + vacances scolaires) ---------- */
interface OHItem { startDate: string; endDate: string; name: { language: string; text: string }[] }
const CACHE_KEY = 'agenda-holidays-v1';

async function fetchOH(kind: 'PublicHolidays' | 'SchoolHolidays', canton: string, from: string, to: string): Promise<Holiday[]> {
  const url = `https://openholidaysapi.org/${kind}?countryIsoCode=CH&languageIsoCode=FR&validFrom=${from}&validTo=${to}&subdivisionCode=CH-${canton}`;
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error('indisponible');
  const data = (await res.json()) as OHItem[];
  return data.map(x => ({
    start: x.startDate, end: x.endDate,
    name: x.name.find(n => n.language === 'FR')?.text ?? x.name[0]?.text ?? (kind === 'SchoolHolidays' ? 'Vacances scolaires' : 'Jour férié'),
    type: kind === 'SchoolHolidays' ? 'school' : 'public',
  }));
}

let memo: { key: string; list: Holiday[] } | null = null;

export async function loadHolidays(canton: string): Promise<Holiday[]> {
  const y = new Date().getFullYear();
  const key = `${canton}-${y}`;
  if (memo?.key === key) return memo.list;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) {
      const c = JSON.parse(raw) as { key: string; at: number; list: Holiday[] };
      if (c.key === key && Date.now() - c.at < 14 * 86400_000) { memo = { key, list: c.list }; return c.list; }
    }
  } catch { /* cache illisible */ }
  const from = `${y - 1}-01-01`, to = `${y + 1}-12-31`;
  let pub: Holiday[] = [];
  let school: Holiday[] = [];
  try { pub = await fetchOH('PublicHolidays', canton, from, to); } catch { /* hors ligne */ }
  try { school = await fetchOH('SchoolHolidays', canton, from, to); } catch { /* hors ligne */ }
  if (!pub.length) pub = [y - 1, y, y + 1].flatMap(yy => computedHolidays(yy, canton));
  const list = [...pub, ...school];
  memo = { key, list };
  if (school.length) { try { localStorage.setItem(CACHE_KEY, JSON.stringify({ key, at: Date.now(), list })); } catch { /* plein */ } }
  return list;
}

/** Index jour → fériés / vacances. */
export function useHolidays(canton: string) {
  const [map, setMap] = useState<Map<string, Holiday[]>>(() => index([new Date().getFullYear() - 1, new Date().getFullYear(), new Date().getFullYear() + 1].flatMap(y => computedHolidays(y, canton))));
  const [hasSchool, setHasSchool] = useState(false);
  useEffect(() => {
    let on = true;
    loadHolidays(canton).then(list => { if (on) { setMap(index(list)); setHasSchool(list.some(h => h.type === 'school')); } });
    return () => { on = false; };
  }, [canton]);
  return { map, hasSchool };
}

function index(list: Holiday[]) {
  const m = new Map<string, Holiday[]>();
  for (const h of list) {
    let t = keyToTime(h.start);
    const end = keyToTime(h.end);
    let guard = 0;
    while (t <= end && guard++ < 120) { const k = dayKey(t); m.set(k, [...(m.get(k) ?? []), h]); t = addDays(t, 1); }
  }
  return m;
}
