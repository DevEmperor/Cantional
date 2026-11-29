// CodeMirror setup for Cantio text. Only loaded by the editor.
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { EditorState, RangeSetBuilder, type Extension } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, drawSelection, keymap, type DecorationSet, type ViewUpdate } from '@codemirror/view';

const chord = Decoration.mark({ class: 'cm-chord' });
const directive = Decoration.mark({ class: 'cm-directive' });
const dname = Decoration.mark({ class: 'cm-dname' });
const remark = Decoration.mark({ class: 'cm-remark' });
const sectionLine = Decoration.line({ class: 'cm-section' });

function build(view: EditorView): DecorationSet {
  const b = new RangeSetBuilder<Decoration>();
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = view.state.doc.lineAt(pos);
      const text = line.text;
      const trimmed = text.trimStart();
      const lead = text.length - trimmed.length;
      if (trimmed.startsWith('#')) {
        b.add(line.from + lead, line.to, remark);
      } else if (trimmed.startsWith('{')) {
        if (/^\{\s*(start|end)_of_|^\{\s*(so|eo)[cvbtg]\b/.test(trimmed)) b.add(line.from, line.from, sectionLine);
        const m = /^\{\s*([\w!-]+)/.exec(trimmed);
        const end = text.lastIndexOf('}');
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
  '.cm-dname': { color: '#2f6fe4', fontWeight: '600' },
  '.cm-remark': { color: 'var(--muted)', fontStyle: 'italic' },
  '.cm-section': { backgroundColor: 'var(--surface-2)' },
});

export function createEditor(parent: HTMLElement, doc: string, onChange: (text: string) => void, extra: Extension[] = []): EditorView {
  return new EditorView({
    parent,
    state: EditorState.create({
      doc,
      extensions: [
        history(),
        drawSelection(),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        EditorView.lineWrapping,
        highlighter,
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
