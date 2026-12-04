import de from './i18n/de.ts';
import en from './i18n/en.ts';
import { settings } from './settings.svelte.ts';

const DICTS: Record<string, Record<string, string>> = { de, en };

export const i18n = {
  get locale(): 'de' | 'en' {
    return settings.locale;
  },
};

/** Translate a key; {name} placeholders are filled from params. */
export function t(key: string, params?: Record<string, string | number | undefined>): string {
  const dict = DICTS[settings.locale] ?? de;
  let s = dict[key] ?? en[key] ?? key;
  if (params) s = s.replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? ''));
  return s;
}

/** Singular/plural: uses "<key>.one" for 1 and "<key>.other" otherwise. */
export function tn(key: string, n: number, params: Record<string, string | number> = {}): string {
  return t(`${key}.${n === 1 ? 'one' : 'other'}`, { n, ...params });
}

export function formatDate(iso: string | undefined, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }): string {
  if (!iso) return '';
  const d = new Date(iso + (iso.length === 10 ? 'T12:00:00' : ''));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(settings.locale === 'de' ? 'de-DE' : 'en-GB', opts);
}

/** A point in time as its day only ("13. Dez. 2026"). */
export function formatDay(ts: number): string {
  return new Date(ts).toLocaleDateString(settings.locale === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium' });
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleString(settings.locale === 'de' ? 'de-DE' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });
}
