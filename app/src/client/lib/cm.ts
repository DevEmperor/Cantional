// CodeMirror setup for Canti text. Only loaded by the editor.
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { EditorState, Prec, RangeSetBuilder, type Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, drawSelection, keymap, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { commentEnd } from '@cantional/canti';

const chord = Decoration.mark({ class: 'cm-chord' });
const directive = Decoration.mark({ class: 'cm-directive' });
const dname = Decoration.mark({ class: 'cm-dname' });
const remark = Decoration.mark({ class: 'cm-remark' });
const sectionLine = Decoration.line({ class: 'cm-section' });

/**
 * The lines of comments written over several lines (see commentEnd): the first line of each, and the lines
 * after it, which are the comment's text and not lyrics (brackets in a Bible verse are no chords).
 */
function commentBlocks(view: EditorView): { first: Set<number>; more: Set<number> } {
  const lines = view.state.doc.toString().split('\n');
  const first = new Set<number>();
  const more = new Set<number>();
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trimStart().startsWith('{')) continue;
    const end = commentEnd(lines, i);
    if (end < 0) continue;
    first.add(i + 1);
    for (let j = i + 1; j <= end; j++) more.add(j + 1);
    i = end;
  }
  return { first, more };
}

function build(view: EditorView): DecorationSet {
  const b = new RangeSetBuilder<Decoration>();
  const comments = commentBlocks(view);
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = view.state.doc.lineAt(pos);
      const text = line.text;
      const trimmed = text.trimStart();
      const lead = text.length - trimmed.length;
      if (comments.more.has(line.number)) {
        if (trimmed) b.add(line.from + lead, line.to, directive);
      } else if (trimmed.startsWith('#')) {
        b.add(line.from + lead, line.to, remark);
      } else if (trimmed.startsWith('{')) {
        if (/^\{\s*(start|end)_of_|^\{\s*(so|eo)[cvbtg]\b/.test(trimmed)) b.add(line.from, line.from, sectionLine);
        const m = /^\{\s*([\w!+-]+)/.exec(trimmed);
        // A comment that goes on in the next lines has its "}" there: its text runs to the end of this line.
        const end = comments.first.has(line.number) ? text.length - 1 : text.lastIndexOf('}');
        if (m) {
          const nameStart = line.from + lead + trimmed.indexOf(m[1]);
          b.add(line.from + lead, nameStart, directive);
          b.add(nameStart, nameStart + m[1].length, dname);
          if (end > lead) b.add(nameStart + m[1].length, line.from + end + 1, directive);
        }
      } else {
        const re = /\[[^\]\n]*\]/g;
        let mm: RegExpExecArray | null;
        while ((mm = re.exec(text))) b.add(line.from + mm.index, line.from + mm.index + mm[0].length, chord);
      }
      pos = line.to + 1;
    }
  }
  return b.finish();
}

const highlighter = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = build(view);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged) this.decorations = build(u.view);
    }
  },
  { decorations: (v) => v.decorations },
);

// Typing the "}" of a section start adds its end below, as code editors close a tag; the cursor lands on
// the empty line between, ready for the lyrics. Not when the section is already closed further down.
const SHORT: Record<string, string> = { c: 'chorus', v: 'verse', b: 'bridge', t: 'tab', g: 'grid' };
const LETTER: Record<string, string> = Object.fromEntries(Object.entries(SHORT).map(([k, v]) => [v, k]));

/** The ways the section opened by `before` (the line up to the "}") can be closed; the first is inserted. */
function sectionEnds(before: string): string[] | null {
  const long = /^\s*\{\s*start_of_([a-z]+)(-[\w-]+)?(?:[\s:][^{}]*)?$/i.exec(before);
  const short = long ? null : /^\s*\{\s*so([cvbtg])(-[\w-]+)?(?:[\s:][^{}]*)?$/i.exec(before);
  if (!long && !short) return null;
  const type = long ? long[1].toLowerCase() : SHORT[short![1].toLowerCase()];
  const sel = (long ?? short)![2] ?? '';
  const ends = [`{end_of_${type}${sel}}`];
  if (LETTER[type]) ends.push(`{eo${LETTER[type]}${sel}}`);
  // A short start is closed the short way.
  return short ? ends.reverse() : ends;
}

/** Whether the section opened on line `lineNo` is closed further down, before the next one starts. */
function closedBelow(view: EditorView, lineNo: number, ends: string[]): boolean {
  const doc = view.state.doc;
  for (let n = lineNo + 1; n <= doc.lines; n++) {
    const t = doc.line(n).text.replace(/\s+/g, '').toLowerCase();
    if (ends.includes(t)) return true;
    if (/^\{(start_of_|so[cvbtg](\W|$))/.test(t)) break;
  }
  return false;
}

/** Ends the section start `before` (its line up to the "}") on `line` and adds its end below, the cursor between. */
function closeSection(view: EditorView, line: { from: number; to: number }, before: string, ends: string[]) {
  view.dispatch({
    changes: { from: line.from, to: line.to, insert: `${before}}\n\n${ends[0]}` },
    selection: { anchor: line.from + before.length + 2 },
    scrollIntoView: true,
    userEvent: 'input.type',
  });
}

const autoCloseSection = EditorView.inputHandler.of((view, from, to, text) => {
  if (text !== '}' || from !== to) return false;
  const line = view.state.doc.lineAt(from);
  // Nothing after the cursor, or only the "}" that typing "{" put there (see autoPairs).
  const rest = line.text.slice(from - line.from);
  if (rest.trim() && rest.trim() !== '}') return false;
  const before = line.text.slice(0, from - line.from);
  const ends = sectionEnds(before);
  if (!ends || closedBelow(view, line.number, ends)) return false;
  closeSection(view, line, before, ends);
  return true;
});

// Enter at the end of a section start does the same, also when its "}" came by itself with the "{" (as an
// HTML editor closes a tag): `{start_of_verse: Strophe 1}` and Enter give the empty line and the end below.
const enterClosesSection = Prec.high(
  keymap.of([
    {
      key: 'Enter',
      run: (view) => {
        const { state } = view;
        const sel = state.selection.main;
        if (state.selection.ranges.length > 1 || !sel.empty) return false;
        const line = state.doc.lineAt(sel.head);
        const rest = line.text.slice(sel.head - line.from).trim();
        if (rest && rest !== '}') return false;
        // The start without its "}" (and without spaces after it).
        const before = line.text.slice(0, sel.head - line.from).replace(/\s+$/, '').replace(/\}$/, '');
        const ends = sectionEnds(before);
        if (!ends || closedBelow(view, line.number, ends)) return false;
        closeSection(view, line, before, ends);
        return true;
      },
    },
  ]),
);

// Brackets close themselves, as in code editors: "[" gives "[]" with the cursor between, ready for the
// chord (also right before a word, where chords go), "{" gives "{}" for a directive. Selected text gets the
// brackets around it. Typing the closing bracket where that same bracket follows steps over it, and
// Backspace between an empty pair takes both.
const PAIRS: Record<string, string> = { '[': ']', '{': '}' };
const CLOSERS = new Set(Object.values(PAIRS));

const autoPairs = EditorView.inputHandler.of((view, from, to, text) => {
  if (view.state.selection.ranges.length > 1) return false;
  const doc = view.state.doc;
  const close = PAIRS[text];
  if (close) {
    const inner = doc.sliceString(from, to);
    view.dispatch({
      changes: { from, to, insert: text + inner + close },
      selection: inner ? { anchor: from + 1, head: from + 1 + inner.length } : { anchor: from + 1 },
      userEvent: 'input.type',
    });
    return true;
  }
  if (CLOSERS.has(text) && from === to && doc.sliceString(from, from + 1) === text) {
    view.dispatch({ selection: { anchor: from + 1 }, userEvent: 'select' });
    return true;
  }
  return false;
});

const pairBackspace = Prec.high(
  keymap.of([
    {
      key: 'Backspace',
      run: (view) => {
        const { state } = view;
        const sel = state.selection.main;
        if (state.selection.ranges.length > 1 || !sel.empty) return false;
        const before = state.doc.sliceString(sel.from - 1, sel.from);
        if (!PAIRS[before] || state.doc.sliceString(sel.from, sel.from + 1) !== PAIRS[before]) return false;
        view.dispatch({ changes: { from: sel.from - 1, to: sel.from + 1 }, userEvent: 'delete.backward' });
        return true;
      },
    },
  ]),
);

const theme = EditorView.theme({
  '&': { height: '100%', fontSize: '15px', backgroundColor: 'var(--surface)', color: 'var(--text)' },
  '.cm-scroller': { fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace', lineHeight: '1.55' },
  '.cm-content': { padding: '12px 0', caretColor: 'var(--accent)' },
  '.cm-line': { padding: '0 14px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': { backgroundColor: 'rgba(217, 58, 58, 0.22) !important' },
  '.cm-chord': { color: 'var(--accent)', fontWeight: '700' },
  '.cm-directive': { color: 'var(--muted)' },
  '.cm-dname': { color: 'var(--code-name)', fontWeight: '600' },
  '.cm-remark': { color: 'var(--muted)', fontStyle: 'italic' },
  // See-through: the selection is drawn below the text, and a solid line background hid it on these lines.
  '.cm-section': { backgroundColor: 'var(--code-section)' },
});

export function createEditor(parent: HTMLElement, doc: string, onChange: (text: string) => void, extra: Extension[] = []): EditorView {
  return new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        history(),
        drawSelection(),
        pairBackspace,
        enterClosesSection,
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.lineWrapping,
        highlighter,
        // The section end first: its "}" also steps over the one "{" put there.
        autoCloseSection,
        autoPairs,
        theme,
        EditorView.contentAttributes.of({ spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChange(u.state.doc.toString());
        }),
        ...extra,
      ],
    }),
  });
}

/** Replace the document with `text` as one minimal change, so the cursor stays where it was. */
export function replaceDoc(view: EditorView, text: string) {
  const cur = view.state.doc.toString();
  if (cur === text) return;
  let start = 0;
  while (start < cur.length && start < text.length && cur[start] === text[start]) start++;
  let endA = cur.length;
  let endB = text.length;
  while (endA > start && endB > start && cur[endA - 1] === text[endB - 1]) {
    endA--;
    endB--;
  }
  view.dispatch({ changes: { from: start, to: endA, insert: text.slice(start, endB) } });
}

/** Insert text at the cursor (replacing the selection) and focus the editor. */
export function insertAtCursor(view: EditorView, text: string) {
  const sel = view.state.selection.main;
  view.dispatch({ changes: { from: sel.from, to: sel.to, insert: text }, selection: { anchor: sel.from + text.length } });
  view.focus();
}

export type { EditorView };
