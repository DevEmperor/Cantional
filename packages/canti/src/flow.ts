import { parseFlowItems, resolveFlowToken } from './parse.ts';
import type { Flow, Section, Song } from './types.ts';

export interface FlowStep {
  section: Section;
  /** How often the section is played in a row at this point. */
  repeat: number;
  /** 1 for the first time the section appears in this order, 2 for the second … */
  occurrence: number;
  /** True for `{chorus}` recalls. */
  recall: boolean;
}

/** Sections of the original language that can be addressed by id (no recalls, no translations). */
export function baseSections(song: Song): Section[] {
  return song.sections.filter((s) => s.ref === undefined && !s.lang);
}

export function translationsOf(song: Song, id: string): Section[] {
  return song.sections.filter((s) => s.lang && s.id === id);
}

export function languages(song: Song): string[] {
  return [...new Set(song.sections.filter((s) => s.lang).map((s) => s.lang!))];
}

/**
 * The order in which sections are shown.
 * - `null`/`undefined`: source order (recalls point to the recalled chorus).
 * - a Flow or flow text such as "I V1 C V2 C B*2 C".
 */
export function expandFlow(song: Song, flow?: Flow | string | null): FlowStep[] {
  const byId = new Map(baseSections(song).map((s) => [s.id, s]));
  const seen = new Map<string, number>();
  const steps: FlowStep[] = [];
  const add = (section: Section, repeat: number, recall: boolean) => {
    const occurrence = (seen.get(section.id) ?? 0) + 1;
    seen.set(section.id, occurrence);
    steps.push({ section, repeat, occurrence, recall });
  };
  if (flow === null || flow === undefined) {
    for (const s of song.sections) {
      if (s.lang) continue;
      if (s.ref !== undefined) {
        const target = byId.get(s.ref);
        if (target) add(target, 1, true);
      } else {
        add(s, 1, false);
      }
    }
    return steps;
  }
  const items = typeof flow === 'string' ? parseFlowItems(flow) : flow.items;
  for (const item of items) {
    const id = item.id ?? resolveFlowToken(item.token, song.sections);
    const s = id ? byId.get(id) : undefined;
    if (s) add(s, item.repeat, false);
  }
  return steps;
}
