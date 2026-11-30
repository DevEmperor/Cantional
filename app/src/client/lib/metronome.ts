/**
 * Click track on the Web Audio clock. Beats are scheduled a little ahead of time, so they
 * stay exact even when the page is busy; the visible beat follows via timers.
 */
export class MetronomeEngine {
  /** Clicks per minute (one click per beat of the time signature, e.g. per eighth in 7/8). */
  bpm = 100;
  /** Strength of every beat in the bar: 2 = first beat, 1 = start of a group, 0 = other. */
  pattern: number[] = [2, 0, 0, 0];
  sound = true;
  /** Called on every beat (0 = first beat of the bar). */
  onBeat: (beat: number) => void = () => {};
  /** Called when the click stops by itself (after counting in). */
  onEnd: () => void = () => {};

  private ctx: AudioContext | null = null;
  private timer = 0;
  private next = 0;
  private count = 0;
  private limit = 0;
  private pending: number[] = [];

  get running(): boolean {
    return this.timer !== 0;
  }

  /** Start clicking; with `limit`, stop after that many beats (count-in). Call from a tap: browsers only allow sound then. */
  async start(limit = 0): Promise<void> {
    this.stop();
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this.limit = limit;
    this.count = 0;
    this.next = this.ctx.currentTime + 0.06;
    this.timer = window.setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = 0;
    for (const p of this.pending) clearTimeout(p);
    this.pending = [];
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.timer) return;
    while (this.next < ctx.currentTime + 0.12) {
      if (this.limit && this.count >= this.limit) {
        // Counted in: end once the last beat has sounded.
        clearInterval(this.timer);
        this.timer = 0;
        this.pending.push(window.setTimeout(() => this.onEnd(), Math.max(0, (this.next - ctx.currentTime) * 1000)));
        return;
      }
      const beat = this.count % Math.max(1, this.pattern.length);
      if (this.sound) this.click(this.next, this.pattern[beat] ?? 0);
      const at = this.next;
      this.pending.push(
        window.setTimeout(() => {
          this.pending.shift();
          this.onBeat(beat);
        }, Math.max(0, (at - ctx.currentTime) * 1000)),
      );
      this.count++;
      this.next += 60 / Math.min(300, Math.max(20, this.bpm));
    }
  }

  private click(at: number, strength: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = strength === 2 ? 1760 : strength === 1 ? 1420 : 1180;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(strength === 2 ? 0.9 : strength === 1 ? 0.7 : 0.5, at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.05);
  }
}

/** Tempo from taps: average of the last intervals; a pause of 2 s starts over. */
export class TapTempo {
  private taps: number[] = [];

  tap(now = performance.now()): number | null {
    const last = this.taps[this.taps.length - 1];
    if (last !== undefined && now - last > 2000) this.taps = [];
    this.taps.push(now);
    if (this.taps.length > 6) this.taps.shift();
    if (this.taps.length < 2) return null;
    const span = this.taps[this.taps.length - 1] - this.taps[0];
    return Math.round((60000 * (this.taps.length - 1)) / span);
  }
}

/** Time signatures offered in the metronome. */
export const METERS = ['2/4', '3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '12/8'] as const;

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
