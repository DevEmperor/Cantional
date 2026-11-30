import { describe, expect, it } from 'vitest';
import { TapTempo, accentPattern, meterText, parseMeter } from '../src/client/lib/metronome.ts';

describe('time signatures', () => {
  it('reads simple and compound meters with their usual accents', () => {
    expect(accentPattern(parseMeter('4/4'))).toEqual([2, 0, 0, 0]);
    expect(accentPattern(parseMeter('6/8'))).toEqual([2, 0, 0, 1, 0, 0]);
    expect(accentPattern(parseMeter('7/8'))).toEqual([2, 0, 1, 0, 1, 0, 0]);
    expect(accentPattern(parseMeter('12/8'))).toHaveLength(12);
  });

  it('keeps a chosen grouping and writes it only when it is not the usual one', () => {
    const m = parseMeter('7/8:3+2+2');
    expect(m.groups).toEqual([3, 2, 2]);
    expect(meterText(m)).toBe('7/8:3+2+2');
    expect(meterText(parseMeter('7/8:2+2+3'))).toBe('7/8');
  });

  it('falls back to 4/4 for anything unknown and ignores groupings that do not add up', () => {
    expect(parseMeter(undefined)).toEqual({ n: 4, d: 4, groups: [4] });
    expect(parseMeter('Walzer')).toEqual({ n: 4, d: 4, groups: [4] });
    expect(parseMeter('5/4:2+2').groups).toEqual([3, 2]);
  });
});

describe('tap tempo', () => {
  it('averages the taps and starts over after a pause', () => {
    const tap = new TapTempo();
    expect(tap.tap(0)).toBeNull();
    expect(tap.tap(500)).toBe(120);
    expect(tap.tap(1000)).toBe(120);
    expect(tap.tap(5000)).toBeNull();
  });
});
