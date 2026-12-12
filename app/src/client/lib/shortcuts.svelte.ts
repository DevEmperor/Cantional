/**
 * Keyboard shortcuts: when a single key may act, and the list shown in the overview ("?", also in the
 * guide under Keyboard). The views handle their own keys; this keeps the rules and the names in one place.
 */

export const shortcuts = $state({ open: false });

/** Ctrl on Windows and Linux is ⌘ on a Mac. */
export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** True while the person types into a field: then every key belongs to the field. */
export function typing(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null;
  return !!el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
}

/** True while a window (sheet, menu) is open: its own keys come first, Esc closes it. */
export function dialogOpen(): boolean {
  return !!document.querySelector('dialog[open]');
}

/** A key on its own, so Ctrl+F (find), ⌘R (reload) and the like stay with the browser. Shift may be part of the key (?, +). */
export function plain(e: KeyboardEvent): boolean {
  return !e.ctrlKey && !e.metaKey && !e.altKey;
}

/** Ctrl, or ⌘ on a Mac, without Alt. */
export function withMod(e: KeyboardEvent): boolean {
  return (IS_MAC ? e.metaKey : e.ctrlKey) && !e.altKey;
}

/**
 * The overview. A row is one or more alternatives; an alternative is one key or a combination. Names in
 * lower case are looked up as `key.<name>` (Space, Ctrl …), everything else is shown as it is.
 */
export interface ShortcutRow {
  keys: string[][];
  what: string;
}
export const SHORTCUT_GROUPS: Array<{ title: string; rows: ShortcutRow[] }> = [
  {
    title: 'keys.group.song',
    rows: [
      { keys: [['→'], ['↓'], ['space'], ['pgdn']], what: 'keys.next' },
      { keys: [['←'], ['↑'], ['pgup']], what: 'keys.prev' },
      { keys: [['shift', '→'], ['shift', '←']], what: 'keys.songs' },
      { keys: [['home'], ['end']], what: 'keys.firstLast' },
      { keys: [['F']], what: 'keys.fullscreen' },
      { keys: [['T']], what: 'keys.key' },
      { keys: [['D']], what: 'keys.display' },
      { keys: [['+'], ['−'], ['0']], what: 'keys.size' },
      { keys: [['N']], what: 'keys.notes' },
      { keys: [['M']], what: 'keys.metronome' },
      { keys: [['L']], what: 'keys.setList' },
      { keys: [['E']], what: 'keys.edit' },
      { keys: [['ctrl', 'P']], what: 'keys.print' },
      { keys: [['esc']], what: 'keys.bars' },
    ],
  },
  {
    title: 'keys.group.notes',
    rows: [
      { keys: [['ctrl', 'Z']], what: 'keys.undo' },
      { keys: [['ctrl', 'shift', 'Z'], ['ctrl', 'Y']], what: 'keys.redo' },
      { keys: [['ctrl', 'A']], what: 'keys.selectAll' },
      { keys: [['del'], ['backspace']], what: 'keys.deleteSelection' },
      { keys: [['esc']], what: 'keys.deselect' },
      { keys: [['ctrl', 'G']], what: 'keys.merge' },
      { keys: [['ctrl', 'shift', 'G']], what: 'keys.split' },
    ],
  },
  {
    title: 'keys.group.editor',
    rows: [
      { keys: [['ctrl', 'S']], what: 'keys.save' },
      { keys: [['ctrl', 'enter']], what: 'keys.done' },
    ],
  },
  {
    title: 'keys.group.lists',
    rows: [
      { keys: [['/']], what: 'keys.search' },
      { keys: [['ctrl', 'P']], what: 'keys.printSet' },
    ],
  },
  {
    title: 'keys.group.everywhere',
    rows: [{ keys: [['?']], what: 'keys.overview' }],
  },
];
