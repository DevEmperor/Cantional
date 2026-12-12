import { describe, expect, it } from 'vitest';
import { annotationHtml, boxGap, centreOf, distToPolyline, inLasso, isDarkColor, noteOf, pointInPolygon, simplify, smoothPath, unionBox } from '../src/client/lib/annotations.svelte.ts';

describe('notes of several strokes', () => {
  it('belong together by their group; older items are a note of their own', () => {
    expect(noteOf({ id: 'a', type: 'ink', tool: 'pen', color: 'red', width: 0.1, anchor: 'T', points: [0, 0], group: 'g' })).toBe('g');
    expect(noteOf({ id: 'a', type: 'text', color: 'red', anchor: 'T', x: 0, y: 0, text: 'x' })).toBe('a');
  });

  it('measure the room around and between strokes', () => {
    const a = { x: 0, y: 0, w: 10, h: 10 };
    const b = { x: 13, y: 14, w: 5, h: 5 };
    expect(unionBox([a, b])).toEqual({ x: 0, y: 0, w: 18, h: 19 });
    expect(centreOf(unionBox([a, b]))).toEqual({ x: 9, y: 9.5 });
    expect(boxGap(a, b)).toBe(5);
    expect(boxGap(a, { x: 5, y: 5, w: 10, h: 10 })).toBe(0);
  });
});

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

describe('lasso', () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];

  it('knows inside from outside', () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: 5, y: -1 }, square)).toBe(false);
  });

  it('catches items by their centre or by most of a stroke', () => {
    expect(inLasso(square, { x: 2, y: 2, w: 4, h: 4 })).toBe(true);
    expect(inLasso(square, { x: 20, y: 2, w: 4, h: 4 })).toBe(false);
    // A long stroke whose centre lies outside, but most points inside.
    const pts = [{ x: 1, y: 5 }, { x: 3, y: 5 }, { x: 5, y: 5 }, { x: 30, y: 5 }];
    expect(inLasso(square, { x: 1, y: 5, w: 29, h: 0 }, pts)).toBe(true);
    // A tap is no lasso.
    expect(inLasso([{ x: 0, y: 0 }], { x: 0, y: 0, w: 1, h: 1 })).toBe(false);
  });
});

describe('annotations for print', () => {
  it('draws strokes in units of the chart font size', () => {
    const html = annotationHtml({ id: 'a', type: 'ink', tool: 'pen', color: 'red', width: 0.2, anchor: 'V1~1~0~0', points: [0, 0, 2, 1] });
    expect(html).toContain('viewBox="-10 -10 220 120"');
    expect(html).toContain('left:calc(var(--ct-size) * -0.1);top:calc(var(--ct-size) * -0.1);width:calc(var(--ct-size) * 2.2);height:calc(var(--ct-size) * 1.2)');
    expect(html).toContain('d="M0 0L200 100"');
    expect(html).toContain('stroke-width="20"');
    expect(html).toContain('style="stroke:#e53935"');
    expect(html).not.toContain('opacity');
  });

  it('keeps the highlighter transparent and follows the text colour for ink', () => {
    const html = annotationHtml({ id: 'b', type: 'ink', tool: 'marker', color: 'ink', width: 0.95, anchor: 'T', points: [0, 0.5, 4, 0.5] }, 0.36);
    expect(html).toContain('opacity="0.36"');
    expect(html).toContain('stroke:var(--ct-fg)');
  });

  it('escapes texts and skips broken items', () => {
    const html = annotationHtml({ id: 'c', type: 'text', color: 'blue', anchor: 'C~1~0~2', x: 0.5, y: -1.2, text: '<b>leise</b>' });
    expect(html).toBe(
      '<span class="ct-ann-text" style="left:calc(var(--ct-size) * 0.5);top:calc(var(--ct-size) * -1.2);font-size:calc(var(--ct-size) * 0.8);color:#1e6fd9">&lt;b&gt;leise&lt;/b&gt;</span>',
    );
    expect(annotationHtml({ id: 'd', type: 'ink', tool: 'pen', color: 'red', width: 0.1, anchor: 'T', points: [] })).toBe('');
    expect(annotationHtml({ id: 'e', type: 'text', color: 'red', anchor: 'T', x: Number.NaN, y: 0, text: 'x' })).toBe('');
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
