import { describe, expect, it } from 'vitest';
import { diffLines, merge3, mergeItems, mergeRecord, summarizeSong } from '../src/index.ts';

const base = ['{title: T}', '', '{start_of_verse}', 'line one', 'line two', '{end_of_verse}', '', '{start_of_chorus}', 'chorus', '{end_of_chorus}', ''].join('\n');

describe('diffLines', () => {
  it('finds replaced, inserted and deleted lines', () => {
    expect(diffLines(['a', 'b', 'c'], ['a', 'x', 'c'])).toEqual([{ s: 1, e: 2, lines: ['x'] }]);
    expect(diffLines(['a', 'c'], ['a', 'b', 'c'])).toEqual([{ s: 1, e: 1, lines: ['b'] }]);
    expect(diffLines(['a', 'b', 'c'], ['a', 'c'])).toEqual([{ s: 1, e: 2, lines: [] }]);
  });
});

describe('merge3', () => {
  it('combines edits to different lines', () => {
    const ours = base.replace('line one', '[G]line one');
    const theirs = base.replace('chorus\n', '[C]chorus\n');
    const merged = merge3(base, ours, theirs);
    expect(merged).toContain('[G]line one');
    expect(merged).toContain('[C]chorus');
  });

  it('lets the later edit win on the same line', () => {
    const ours = base.replace('line two', 'line 2 (server)');
    const theirs = base.replace('line two', 'line 2 (client)');
    expect(merge3(base, ours, theirs)).toContain('line 2 (client)');
    expect(merge3(base, ours, theirs)).not.toContain('(server)');
  });

  it('keeps lines both inserted at the same place', () => {
    const ours = base.replace('line two\n', 'line two\nfrom server\n');
    const theirs = base.replace('line two\n', 'line two\nfrom client\n');
    const merged = merge3(base, ours, theirs);
    expect(merged).toContain('from server\nfrom client');
  });

  it('handles identical and trivial cases', () => {
    expect(merge3(base, base, base)).toBe(base);
    expect(merge3(base, 'x', base)).toBe('x');
    expect(merge3(base, base, 'y')).toBe('y');
    const same = base.replace('chorus\n', 'refrain\n');
    expect(merge3(base, same, same)).toBe(same);
  });

  it('merges a deletion with an edit elsewhere', () => {
    const ours = base.replace('line one\n', '');
    const theirs = base.replace('chorus\n', 'refrain\n');
    const merged = merge3(base, ours, theirs);
    expect(merged).not.toContain('line one');
    expect(merged).toContain('refrain');
  });
});

describe('mergeRecord', () => {
  it('takes changed fields from the incoming record', () => {
    const b = { title: 'Sunday', date: '2026-12-06', items: [1] };
    const ours = { ...b, date: '2026-12-13' };
    const theirs = { ...b, title: 'Advent' };
    expect(mergeRecord(b, ours, theirs)).toEqual({ title: 'Advent', date: '2026-12-13', items: [1] });
  });
});

describe('summaries', () => {
  it('names changed sections and key changes', () => {
    const before = { text: '{title: T}\n{key: G}\n{start_of_verse}\na\n{end_of_verse}\n{start_of_chorus}\nb\n{end_of_chorus}\n' };
    const after = { text: '{title: T}\n{key: A}\n{start_of_verse}\na\n{end_of_verse}\n{start_of_chorus}\n[D]b\n{end_of_chorus}\n' };
    expect(summarizeSong(before, after)).toEqual({ title: 'T', sections: ['C'], key: { from: 'G', to: 'A' } });
  });
});

describe('mergeItems (annotation layers)', () => {
  const a = { id: 'a', v: 1 };
  const b = { id: 'b', v: 1 };
  const c = { id: 'c', v: 1 };

  it('keeps what both sides added', () => {
    expect(mergeItems([a], [a, b], [a, c]).map((x) => x.id)).toEqual(['a', 'c', 'b']);
  });

  it('keeps removals from both sides', () => {
    expect(mergeItems([a, b, c], [a, c], [a, b])).toEqual([a]);
  });

  it('takes changes from the incoming side, even for an item removed meanwhile', () => {
    const moved = { id: 'b', v: 2 };
    expect(mergeItems([a, b], [a, b], [a, moved])).toEqual([a, moved]);
    expect(mergeItems([a, b], [a], [a, moved])).toEqual([a, moved]);
  });

  it('lets the incoming side win without a base', () => {
    expect(mergeItems(null, [a, b], [c])).toEqual([c]);
  });
});
