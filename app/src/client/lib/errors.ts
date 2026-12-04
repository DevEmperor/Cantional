import { ApiError } from './api.ts';
import { t } from './i18n.svelte.ts';

/**
 * What to tell the user when a request failed: the translated text for the server's error code.
 * The server's own message is English and written for logs, so it is never shown.
 */
export function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    const key = 'error.' + e.code;
    const text = t(key);
    if (text !== key) return text;
  }
  return t('error.unknown');
}
