import { useEffect, useState } from 'react';

/** Météo : Open-Meteo (gratuit, sans clé). */
export interface DayForecast { date: string; code: number; max: number; min: number; rain: number; rainProb: number }
export interface Weather { current: { temp: number; code: number; rain: number; wind: number; time: string }; days: DayForecast[]; at: number }

export const WMO: Record<number, [string, string]> = {
  0: ['Ciel dégagé', '☀️'], 1: ['Plutôt dégagé', '🌤️'], 2: ['Partiellement nuageux', '⛅'], 3: ['Couvert', '☁️'],
  45: ['Brouillard', '🌫️'], 48: ['Brouillard givrant', '🌫️'],
  51: ['Bruine légère', '🌦️'], 53: ['Bruine', '🌦️'], 55: ['Bruine dense', '🌧️'], 56: ['Bruine verglaçante', '🌧️'], 57: ['Bruine verglaçante', '🌧️'],
  61: ['Pluie faible', '🌦️'], 63: ['Pluie', '🌧️'], 65: ['Forte pluie', '🌧️'], 66: ['Pluie verglaçante', '🌧️'], 67: ['Pluie verglaçante', '🌧️'],
  71: ['Neige faible', '🌨️'], 73: ['Neige', '🌨️'], 75: ['Forte neige', '❄️'], 77: ['Grains de neige', '🌨️'],
  80: ['Averses', '🌦️'], 81: ['Averses', '🌧️'], 82: ['Fortes averses', '⛈️'], 85: ['Averses de neige', '🌨️'], 86: ['Averses de neige', '❄️'],
  95: ['Orage', '⛈️'], 96: ['Orage avec grêle', '⛈️'], 99: ['Orage avec grêle', '⛈️'],
};
export const wmo = (c: number) => WMO[c] ?? ['—', '🌡️'];

const KEY = 'agenda-weather-v1';
let memo: { k: string; w: Weather } | null = null;

export async function fetchWeather(lat: number, lon: number, force = false): Promise<Weather> {
  const k = `${lat.toFixed(3)},${lon.toFixed(3)}`;
  if (!force && memo?.k === k && Date.now() - memo.w.at < 20 * 60_000) return memo.w;
  if (!force) {
    try { const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { k: string; w: Weather } | null; if (c?.k === k && Date.now() - c.w.at < 20 * 60_000) { memo = c; return c.w; } } catch { /* ignore */ }
  }
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,precipitation,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&timezone=auto&forecast_days=10`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Météo indisponible');
  const j = await res.json();
  const w: Weather = {
    current: { temp: j.current.temperature_2m, code: j.current.weather_code, rain: j.current.precipitation, wind: j.current.wind_speed_10m, time: j.current.time },
    days: (j.daily.time as string[]).map((d, i) => ({
      date: d, code: j.daily.weather_code[i], max: j.daily.temperature_2m_max[i], min: j.daily.temperature_2m_min[i],
      rain: j.daily.precipitation_sum[i] ?? 0, rainProb: j.daily.precipitation_probability_max?.[i] ?? 0,
    })),
    at: Date.now(),
  };
  memo = { k, w };
  try { localStorage.setItem(KEY, JSON.stringify(memo)); } catch { /* plein */ }
  return w;
}

export async function searchPlaces(q: string) {
  const res = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=8&language=fr&format=json`);
  if (!res.ok) throw new Error('Recherche indisponible');
  const j = await res.json();
  return ((j.results ?? []) as { name: string; latitude: number; longitude: number; admin1?: string; country?: string }[])
    .map(r => ({ name: r.name, lat: r.latitude, lon: r.longitude, detail: [r.admin1, r.country].filter(Boolean).join(', ') }));
}

export function useWeather(lat: number, lon: number) {
  const [w, setW] = useState<Weather | null>(memo?.w ?? null);
  const [error, setError] = useState(false);
  const [n, setN] = useState(0);
  useEffect(() => {
    let on = true;
    setError(false);
    fetchWeather(lat, lon, n > 0).then(x => on && setW(x)).catch(() => on && setError(true));
    return () => { on = false; };
  }, [lat, lon, n]);
  return { w, error, refresh: () => setN(x => x + 1) };
}
