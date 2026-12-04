import { LIMITS } from '@cantional/sync';
import type { Env } from './env.ts';

interface Mail {
  subject: string;
  text: string;
  html: string;
}

/** "Cantional <noreply@cantional.app>" → { name, email } */
function parseFrom(from: string): string | { email: string; name: string } {
  const m = /^\s*(.+?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1], email: m[2] } : from;
}

/**
 * Account e-mails only (address confirmation, password reset). A hard monthly cap keeps
 * sending inside the free allowance; above it, nothing is sent until the month changes.
 */
export async function sendMail(env: Env, to: string, mail: Mail): Promise<boolean> {
  const month = new Date().toISOString().slice(0, 7);
  const row = await env.DB.prepare(
    'INSERT INTO email_quota (month, count) VALUES (?, 1) ON CONFLICT(month) DO UPDATE SET count = count + 1 RETURNING count',
  )
    .bind(month)
    .first<{ count: number }>();
  if ((row?.count ?? 0) > LIMITS.emailsPerMonth) {
    console.warn(`E-mail quota for ${month} reached, not sending "${mail.subject}"`);
    return false;
  }
  if (!env.EMAIL || !env.EMAIL_FROM) {
    // No sender configured (development): print instead of sending.
    console.log(`[mail] to=${to} subject="${mail.subject}"\n${mail.text}`);
    return true;
  }
  try {
    await env.EMAIL.send({
      to,
      from: parseFrom(env.EMAIL_FROM),
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
    return true;
  } catch (e) {
    console.error('E-mail failed', e);
    return false;
  }
}

type Locale = 'de' | 'en';
export type MailKind = 'verify' | 'reset' | 'email';

const COPY: Record<MailKind, Record<Locale, { subject: string; intro: string; button: string; outro: string }>> = {
  verify: {
    de: {
      subject: 'Bitte bestätige deine E-Mail-Adresse',
      intro: 'willkommen bei {app}! Bitte bestätige deine E-Mail-Adresse, damit deine Lieder synchronisiert werden und du Teams nutzen kannst.',
      button: 'E-Mail-Adresse bestätigen',
      outro: 'Der Link ist 48 Stunden gültig. Wenn du kein Konto angelegt hast, kannst du diese Nachricht ignorieren.',
    },
    en: {
      subject: 'Please confirm your e-mail address',
      intro: 'welcome to {app}! Please confirm your e-mail address so your songs sync and you can use teams.',
      button: 'Confirm e-mail address',
      outro: 'The link is valid for 48 hours. If you did not create an account, you can ignore this message.',
    },
  },
  email: {
    de: {
      subject: 'Neue E-Mail-Adresse bestätigen',
      intro: 'du möchtest für {app} diese neue E-Mail-Adresse verwenden. Bitte bestätige sie. Bis dahin bleibt deine bisherige Adresse gültig.',
      button: 'Neue Adresse bestätigen',
      outro: 'Der Link ist 48 Stunden gültig. Wenn du das nicht warst, ignoriere diese Nachricht.',
    },
    en: {
      subject: 'Confirm your new e-mail address',
      intro: 'you want to use this new e-mail address for {app}. Please confirm it. Until then your previous address stays active.',
      button: 'Confirm new address',
      outro: 'The link is valid for 48 hours. If this was not you, ignore this message.',
    },
  },
  reset: {
    de: {
      subject: 'Neues Passwort festlegen',
      intro: 'über den folgenden Link kannst du ein neues Passwort für {app} festlegen.',
      button: 'Neues Passwort festlegen',
      outro: 'Der Link ist eine Stunde gültig. Wenn du das nicht angefordert hast, ignoriere diese Nachricht. Dein Passwort bleibt dann unverändert.',
    },
    en: {
      subject: 'Set a new password',
      intro: 'use the following link to set a new password for {app}.',
      button: 'Set new password',
      outro: 'The link is valid for one hour. If you did not ask for this, ignore this message. Your password then stays the same.',
    },
  },
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function accountMail(kind: MailKind, locale: string, name: string, link: string, app: string, support?: string): Mail {
  const l: Locale = locale === 'en' ? 'en' : 'de';
  const c = COPY[kind][l];
  const greeting = l === 'de' ? `Hallo ${name},` : `Hi ${name},`;
  const intro = c.intro.replace('{app}', app);
  // The sender takes no replies; questions go to the support address.
  const help = support ? (l === 'de' ? `Fragen? Schreib an ${support}.` : `Questions? Write to ${support}.`) : '';
  const text = `${greeting}\n\n${intro}\n\n${link}\n\n${c.outro}${help ? `\n${help}` : ''}\n\n– ${app}`;
  const html = `<!doctype html><html lang="${l}"><body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#18181b">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:1px solid #e3e3e7;border-radius:12px" cellpadding="0" cellspacing="0">
<tr><td style="padding:28px 32px 8px;font-family:Georgia,'Times New Roman',serif;font-size:22px;color:#c62828">${esc(app)}</td></tr>
<tr><td style="padding:8px 32px;font-size:16px;line-height:1.55">${esc(greeting)}<br><br>${esc(intro)}</td></tr>
<tr><td style="padding:16px 32px 8px"><a href="${esc(link)}" style="display:inline-block;background:#c62828;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">${esc(c.button)}</a></td></tr>
<tr><td style="padding:8px 32px 28px;font-size:13px;line-height:1.5;color:#5f5f68">${esc(c.outro)}${help ? `<br>${esc(help)}` : ''}<br><br><span style="word-break:break-all">${esc(link)}</span></td></tr>
</table></td></tr></table></body></html>`;
  return { subject: `${app}: ${c.subject}`, text, html };
}
