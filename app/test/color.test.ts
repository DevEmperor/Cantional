import { isAnnotationColor } from '@cantional/sync';
import { describe, expect, it } from 'vitest';
import { contrast, hexToHsv, hsvToHex, mix, normalizeHex, withContrast } from '../src/client/lib/color.ts';

describe('colours', () => {
  it('reads hex codes in short and long form', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(normalizeHex(' c62828 ')).toBe('#c62828');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('red')).toBeNull();
  });

  it('converts between hex and hue, saturation, value without drifting', () => {
    for (const hex of ['#c62828', '#1f5fbf', '#2e9e4f', '#f6c000', '#808080', '#000000', '#ffffff']) {
      const { h, s, v } = hexToHsv(hex);
      expect(hsvToHex(h, s, v)).toBe(hex);
    }
    expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 });
    expect(hsvToHex(120, 1, 1)).toBe('#00ff00');
  });

  it('mixes and keeps own accents readable', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0);
    // A pale yellow becomes dark enough for white text, and stays unchanged where it already is.
    const yellow = withContrast('#ffee55', '#ffffff', '#000000', 4.5);
    expect(contrast(yellow, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(withContrast('#c62828', '#ffffff', '#000000', 4.5)).toBe('#c62828');
  });

  it('accepts named and own annotation colours only', () => {
    expect(isAnnotationColor('red')).toBe(true);
    expect(isAnnotationColor('#1A2b3c')).toBe(true);
    expect(isAnnotationColor('#123')).toBe(false);
    expect(isAnnotationColor('url(x)')).toBe(false);
    expect(isAnnotationColor(undefined)).toBe(false);
  });
});
