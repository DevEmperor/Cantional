export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'change' | 'error' | 'success';
  action?: { label: string; run: () => void };
  /** Stays until closed (ms: 0), and is not pushed out by newer messages. */
  sticky?: boolean;
}

let next = 1;
export const toasts = $state<Toast[]>([]);

/** Shows a message; `ms: 0` keeps it until it is closed or its action is used. */
export function toast(text: string, kind: Toast['kind'] = 'info', opts: { ms?: number; action?: Toast['action'] } = {}) {
  const id = next++;
  const ms = opts.ms ?? (kind === 'error' ? 7000 : 4500);
  toasts.push({ id, text, kind, action: opts.action, sticky: ms === 0 });
  // At most four: the oldest passing ones make room first.
  while (toasts.length > 4) {
    const i = toasts.findIndex((x) => !x.sticky);
    toasts.splice(i < 0 ? 0 : i, 1);
  }
  if (ms > 0) setTimeout(() => dismiss(id), ms);
}

export function dismiss(id: number) {
  const i = toasts.findIndex((t) => t.id === id);
  if (i >= 0) toasts.splice(i, 1);
}
