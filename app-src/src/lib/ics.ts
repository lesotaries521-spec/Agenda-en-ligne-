import type { EventItem, Freq } from './types';
import { uid } from './dates';

/* ---------- Export iCalendar (.ics) : compatible Apple Calendrier, Google Agenda, Outlook ---------- */
const pad = (n: number) => String(n).padStart(2, '0');
const icsLocal = (t: number) => { const d = new Date(t); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`; };
const icsDate = (t: number) => { const d = new Date(t); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
const icsUtc = (t: number) => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
function fold(line: string) {
  const out: string[] = [];
  let s = line;
  while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); }
  out.push(s);
  return out.join('\r\n');
}

export function toICS(events: EventItem[], name = 'Agenda') {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Agenda//FR', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`];
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.id}@agenda`, `DTSTAMP:${icsUtc(Date.now())}`);
    if (e.allDay) { lines.push(`DTSTART;VALUE=DATE:${icsDate(e.start)}`, `DTEND;VALUE=DATE:${icsDate(e.end + 86400_000)}`); }
    else { lines.push(`DTSTART:${icsLocal(e.start)}`, `DTEND:${icsLocal(e.end)}`); }
    lines.push(`SUMMARY:${esc(e.title)}`);
    const desc = [e.description, e.visio && `Visio : ${e.visio}`, e.notes].filter(Boolean).join('\n\n');
    if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
    if (e.location) lines.push(`LOCATION:${esc(e.location)}`);
    if (e.visio) lines.push(`URL:${esc(e.visio)}`);
    if (e.status === 'cancelled') lines.push('STATUS:CANCELLED'); else if (e.status === 'confirmed') lines.push('STATUS:CONFIRMED');
    if (e.recurrence.freq !== 'none') {
      const f = { daily: 'DAILY', weekly: 'WEEKLY', monthly: 'MONTHLY', yearly: 'YEARLY' }[e.recurrence.freq as Exclude<Freq, 'none'>];
      lines.push(`RRULE:FREQ=${f};INTERVAL=${e.recurrence.interval || 1}${e.recurrence.until ? `;UNTIL=${icsDate(e.recurrence.until)}T235959` : ''}`);
    }
    for (const p of e.participants) if (p.email) lines.push(`ATTENDEE;CN=${esc(p.name || p.email)}:mailto:${p.email}`);
    for (const r of e.reminders) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${r}M`, 'END:VALARM');
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n');
}

/* ---------- Import .ics (exporté depuis Google Agenda, Outlook, Apple…) ---------- */
function parseDate(v: string, params: string): { t: number; allDay: boolean } {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return { t: NaN, allDay: false };
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h || params.includes('VALUE=DATE')) return { t: new Date(+y, +mo - 1, +d).getTime(), allDay: true };
  if (z) return { t: Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0)), allDay: false };
  return { t: new Date(+y, +mo - 1, +d, +h, +mi, +(s ?? 0)).getTime(), allDay: false };
}
const unesc = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\');

export function fromICS(text: string, calendarId: string): EventItem[] {
  const raw = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const out: EventItem[] = [];
  let cur: Record<string, { v: string; p: string }> | null = null;
  let inAlarm = false;
  const alarms: number[] = [];
  for (const line of raw) {
    if (line === 'BEGIN:VEVENT') { cur = {}; alarms.length = 0; continue; }
    if (line === 'BEGIN:VALARM') { inAlarm = true; continue; }
    if (line === 'END:VALARM') { inAlarm = false; continue; }
    if (line === 'END:VEVENT' && cur) {
      const s = cur.DTSTART ? parseDate(cur.DTSTART.v, cur.DTSTART.p) : null;
      if (s && Number.isFinite(s.t)) {
        let e = cur.DTEND ? parseDate(cur.DTEND.v, cur.DTEND.p).t : s.t + (s.allDay ? 0 : 3600_000);
        if (s.allDay && cur.DTEND) e -= 86400_000;
        if (!Number.isFinite(e) || e < s.t) e = s.t;
        const rr = cur.RRULE?.v ?? '';
        const freq = (rr.match(/FREQ=(\w+)/)?.[1] ?? '').toLowerCase();
        const until = rr.match(/UNTIL=(\d{8})/)?.[1];
        out.push({
          id: uid(), kind: 'event', title: unesc(cur.SUMMARY?.v ?? 'Sans titre'), description: unesc(cur.DESCRIPTION?.v ?? ''),
          start: s.t, end: e, allDay: s.allDay, location: unesc(cur.LOCATION?.v ?? ''), categoryId: null, calendarId, color: null,
          priority: 'medium', participants: [], contact: '', notes: '', visio: cur.URL?.v ?? '',
          recurrence: { freq: (['daily', 'weekly', 'monthly', 'yearly'].includes(freq) ? freq : 'none') as Freq, interval: +(rr.match(/INTERVAL=(\d+)/)?.[1] ?? 1), until: until ? parseDate(until, 'VALUE=DATE').t : null },
          reminders: [...alarms], status: cur.STATUS?.v === 'CANCELLED' ? 'cancelled' : 'planned', outdoor: false, budget: null,
          createdAt: Date.now(), updatedAt: Date.now(),
        });
      }
      cur = null; continue;
    }
    if (!cur) continue;
    const i = line.indexOf(':');
    if (i < 0) continue;
    const head = line.slice(0, i), v = line.slice(i + 1);
    const [name, ...params] = head.split(';');
    if (inAlarm) {
      if (name === 'TRIGGER') { const m = v.match(/-P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/); if (m) alarms.push((+(m[1] ?? 0)) * 1440 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0))); }
      continue;
    }
    cur[name] = { v, p: params.join(';') };
  }
  return out;
}

/* ---------- Export CSV (ouvrable dans Excel) ---------- */
export function toCSV(rows: (string | number | null)[][]) {
  const cell = (x: string | number | null) => { const s = x === null ? '' : String(x); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return '\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n');
}
