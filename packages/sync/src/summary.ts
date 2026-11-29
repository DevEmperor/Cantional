import { parse, serializeSection, songInfo, type Song } from '@cantional/cantio';
import type { ChangeSummary, SetData, SongData } from './protocol.ts';

function sectionMap(song: Song): Map<string, string> {
  const m = new Map<string, string>();
  for (const s of song.sections) {
    if (s.ref !== undefined) continue;
    m.set(s.lang ? `${s.id}-${s.lang}` : s.id, serializeSection(s).join('\n'));
  }
  return m;
}

/** Describe what changed between two versions of a song. */
export function summarizeSong(before: SongData | null, after: SongData | null): ChangeSummary {
  if (!after) return { deleted: true };
  const b = parse(after.text);
  const title = songInfo(b).title;
  if (!before) return { created: true, title };
  const a = parse(before.text);
  const ma = sectionMap(a);
  const mb = sectionMap(b);
  const sections: string[] = [];
  for (const [id, text] of mb) if (ma.get(id) !== text) sections.push(id);
  for (const id of ma.keys()) if (!mb.has(id)) sections.push(id);
  const fa = a.flows.map((f) => `${f.name}:${f.raw}`).join('|');
  const fb = b.flows.map((f) => `${f.name}:${f.raw}`).join('|');
  const ia = songInfo(a);
  const ib = songInfo(b);
  const summary: ChangeSummary = { title };
  if (sections.length) summary.sections = sections;
  if (fa !== fb) summary.flow = true;
  if (ia.key !== ib.key) summary.key = { from: ia.key, to: ib.key };
  const metaA = JSON.stringify({ ...ia, key: undefined, firstLine: undefined });
  const metaB = JSON.stringify({ ...ib, key: undefined, firstLine: undefined });
  if (metaA !== metaB) summary.meta = true;
  return summary;
}

export function summarizeSet(before: SetData | null, after: SetData | null): ChangeSummary {
  if (!after) return { deleted: true };
  if (!before) return { created: true, title: after.title };
  const fields: string[] = [];
  for (const k of ['title', 'date', 'time', 'place', 'notes', 'items'] as const) {
    if (JSON.stringify(before[k]) !== JSON.stringify(after[k])) fields.push(k);
  }
  return { fields, title: after.title };
}
