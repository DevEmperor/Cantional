import type { Room } from './room.ts';

declare global {
  /** Version from app/package.json, set at build time (vite.config.ts). */
  const __APP_VERSION__: string;
}

export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface EmailBinding {
  send(message: {
    to: string;
    from: string | { email: string; name: string };
    subject: string;
    text: string;
    html?: string;
  }): Promise<unknown>;
}

export interface Env {
  DB: D1Database;
  ROOMS: DurableObjectNamespace<Room>;
  ASSETS: Fetcher;
  AUTH_LIMIT?: RateLimit;
  API_LIMIT?: RateLimit;
  EMAIL?: EmailBinding;
  DO_JURISDICTION?: string;
  EMAIL_FROM?: string;
  /** Address for questions, mentioned in account e-mails. */
  SUPPORT_EMAIL?: string;
  APP_NAME?: string;
  APP_URL?: string;
  /** Comma-separated e-mail addresses of operators who may use /admin (set as a secret). */
  ADMIN_EMAILS?: string;
}
