import type { Room } from './room.ts';

export interface RateLimit {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface EmailBinding {
  send(message: {
    to: string;
    from: string | { email: string; name: string };
    replyTo?: string;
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
  EMAIL_REPLY_TO?: string;
  APP_NAME?: string;
  APP_URL?: string;
  /** Comma-separated e-mail addresses of operators who may use /admin (set as a secret). */
  ADMIN_EMAILS?: string;
}
