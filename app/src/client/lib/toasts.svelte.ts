export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'change' | 'error' | 'success';
  action?: { label: string; run: () => void };
}

let next = 1;
export const toasts = $state<Toast[]>([]);

export function toast(text: string, kind: Toast['kind'] = 'info', opts: { ms?: number; action?: Toast['action'] } = {}) {
  const id = next++;
  toasts.push({ id, text, kind, action: opts.action });
  if (toasts.length > 4) toasts.splice(0, toasts.length - 4);
  setTimeout(() => dismiss(id), opts.ms ?? (kind === 'error' ? 7000 : 4500));
}

export function dismiss(id: number) {
  const i = toasts.findIndex((t) => t.id === id);
  if (i >= 0) toasts.splice(i, 1);
}
