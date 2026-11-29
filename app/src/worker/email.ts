import { LIMITS } from '@cantional/sync';
import type { Env } from './env.ts';

/**
 * Account e-mails only (address confirmation, password reset). A hard monthly cap keeps
 * sending inside the free allowance; above it, nothing is sent until the month changes.
 */
export async function sendMail(env: Env, to: string, subject: string, text: string): Promise<boolean> {
  const month = new Date().toISOString().slice(0, 7);
  const row = await env.DB.prepare(
    'INSERT INTO email_quota (month, count) VALUES (?, 1) ON CONFLICT(month) DO UPDATE SET count = count + 1 RETURNING count',
  )
    .bind(month)
    .first<{ count: number }>();
  if ((row?.count ?? 0) > LIMITS.emailsPerMonth) {
    console.warn(`E-mail quota for ${month} reached, not sending "${subject}"`);
    return false;
  }
  if (!env.EMAIL || !env.EMAIL_FROM) {
    // Development: print instead of sending.
    console.log(`[mail] to=${to} subject="${subject}"\n${text}`);
    return true;
  }
  try {
    await env.EMAIL.send({ to, from: env.EMAIL_FROM, subject, text });
    return true;
  } catch (e) {
    console.error('E-mail failed', e);
    return false;
  }
}

type Locale = 'de' | 'en';

const TEXTS = {
  verify: {
    de: (name: string, link: string, app: string) => ({
      subject: `${app}: E-Mail-Adresse bestätigen`,
      text: `Hallo ${name},\n\nbitte bestätige deine E-Mail-Adresse für ${app}:\n${link}\n\nDer Link ist 48 Stunden gültig. Wenn du dich nicht registriert hast, kannst du diese Nachricht ignorieren.`,
    }),
    en: (name: string, link: string, app: string) => ({
      subject: `${app}: confirm your e-mail address`,
      text: `Hi ${name},\n\nplease confirm your e-mail address for ${app}:\n${link}\n\nThe link is valid for 48 hours. If you did not sign up, you can ignore this message.`,
    }),
  },
  reset: {
    de: (name: string, link: string, app: string) => ({
      subject: `${app}: Passwort zurücksetzen`,
      text: `Hallo ${name},\n\nüber diesen Link kannst du ein neues Passwort für ${app} festlegen:\n${link}\n\nDer Link ist eine Stunde gültig. Wenn du das nicht angefordert hast, ignoriere diese Nachricht; dein Passwort bleibt unverändert.`,
    }),
    en: (name: string, link: string, app: string) => ({
      subject: `${app}: reset your password`,
      text: `Hi ${name},\n\nuse this link to set a new password for ${app}:\n${link}\n\nThe link is valid for one hour. If you did not ask for this, ignore this message; your password stays the same.`,
    }),
  },
};

export function accountMail(kind: 'verify' | 'reset', locale: string, name: string, link: string, app: string) {
  const l: Locale = locale === 'en' ? 'en' : 'de';
  return TEXTS[kind][l](name, link, app);
}
