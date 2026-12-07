// Time signatures ({time: 6/8}, {time: 7/8:2+2+3}): how many beats a bar has and how they are grouped.
// The metronome accents the groups, the chart groups the beat dots of a chord ([Em:6] → Em • •  • • •) by them.

export interface Meter {
  /** Beats per bar and the note value of a beat (4 = quarter, 8 = eighth). */
  n: number;
  d: number;
  /** How the beats are grouped, e.g. [2, 2, 3] for 7/8. */
  groups: number[];
}

/** Ways to group the beats of a bar; the first one is the usual one. */
export function groupingsFor(n: number, d: number): number[][] {
  if (n === 5) return [[3, 2], [2, 3]];
  if (n === 7) return d === 8 ? [[2, 2, 3], [3, 2, 2], [2, 3, 2]] : [[4, 3], [3, 4]];
  if (d === 8 && n % 3 === 0 && n > 3) return [Array(n / 3).fill(3)];
  return [[n]];
}

/** "7/8", "7/8:3+2+2" or a song's {time} such as "6/8". Unknown values give 4/4. */
export function parseMeter(text: string | undefined): Meter {
  const m = /^\s*(\d{1,2})\s*\/\s*(\d{1,2})(?:\s*:\s*([\d+\s]+))?\s*$/.exec(text ?? '');
  let n = m ? Number(m[1]) : 4;
  let d = m ? Number(m[2]) : 4;
  if (!(n >= 1 && n <= 16) || ![2, 4, 8, 16].includes(d)) [n, d] = [4, 4];
  let groups = m?.[3]?.split('+').map((x) => Number(x.trim())).filter((x) => x > 0) ?? [];
  if (groups.reduce((a, b) => a + b, 0) !== n) groups = groupingsFor(n, d)[0];
  return { n, d, groups };
}

export function meterText(m: Meter): string {
  const base = `${m.n}/${m.d}`;
  const usual = groupingsFor(m.n, m.d)[0];
  return m.groups.join('+') === usual.join('+') ? base : `${base}:${m.groups.join('+')}`;
}

/** Strength of each beat: 2 = first beat of the bar, 1 = start of a group, 0 = other. */
export function accentPattern(m: Meter): number[] {
  const out: number[] = [];
  m.groups.forEach((g, gi) => {
    for (let i = 0; i < g; i++) out.push(i === 0 ? (gi === 0 ? 2 : 1) : 0);
  });
  return out;
}
