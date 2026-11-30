import { describe, expect, it } from 'vitest';
import { distToPolyline, isDarkColor, simplify, smoothPath } from '../src/client/lib/annotations.svelte.ts';

describe('stroke geometry', () => {
  it('drops points on straight parts and keeps corners', () => {
    const line = Array.from({ length: 20 }, (_, i) => ({ x: i, y: 0 }));
    expect(simplify(line, 0.5)).toEqual([{ x: 0, y: 0 }, { x: 19, y: 0 }]);
    const corner = [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 10, y: 10 }];
    expect(simplify(corner, 0.5)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]);
  });

  it('measures the distance to a stroke', () => {
    const pts = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
    expect(distToPolyline({ x: 5, y: 3 }, pts)).toBe(3);
    expect(distToPolyline({ x: 13, y: 4 }, pts)).toBe(5);
  });

  it('draws single points and curves', () => {
    expect(smoothPath([{ x: 1, y: 2 }])).toBe('M1 2l0.01 0');
    expect(smoothPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }])).toBe('M0 0Q10 0 10 5L10 10');
  });
});

describe('page colour', () => {
  it('tells dark from light backgrounds', () => {
    expect(isDarkColor('#111113')).toBe(true);
    expect(isDarkColor('#ffffff')).toBe(false);
    expect(isDarkColor('#fdf6e3')).toBe(false);
    expect(isDarkColor('transparent')).toBe(false);
  });
});
