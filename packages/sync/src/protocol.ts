/**
 * Messages between a device and a room (a shared library) over one WebSocket.
 * Every entity has a revision; every change in a room gets the next sequence number,
 * so a device that reconnects asks for everything after the last number it saw.
 */

export type EntityKind = 'song' | 'set' | 'pref' | 'profile' | 'note';

export type Role = 'owner' | 'admin' | 'planner' | 'editor' | 'musician' | 'viewer';

export const ROLES: readonly Role[] = ['owner', 'admin', 'planner', 'editor', 'musician', 'viewer'];

export interface SongData {
  /** Canti source text. */
  text: string;
  /** The file as it was imported, so the original version can be restored. */
  origin?: { text: string; source: string; file?: string; at: number };
  /** Links to recordings or sheet sources. */
  links?: string[];
}

export interface SetItem {
  id: string;
  /** 'text': a page of its own between the songs (spoken words, a reading, a prayer). */
  type: 'song' | 'note' | 'heading' | 'text';
  songId?: string;
  /** Library (room) the song lives in. */
  roomId?: string;
  key?: string;
  flow?: string;
  notes?: string;
  title?: string;
  minutes?: number;
  /** Text page: the text, with light formatting (bold, italics, headings, lists, quotes, directions). */
  body?: string;
  /** Text page: who speaks. */
  who?: string;
  /** Text page: music under the words ("piano plays the intro quietly"). */
  music?: string;
}

export interface SetData {
  title: string;
  date?: string;
  time?: string;
  place?: string;
  notes?: string;
  items: SetItem[];
}

/** Personal layer for one song (lives in the personal room). */
export interface PrefData {
  semitones?: number;
  key?: string;
  capo?: number;
  notation?: string;
  simplify?: boolean;
  flow?: string;
  /** "" = original, "en" = translation only, ",en" = original plus translation. */
  language?: string;
  fontScale?: number;
  /** Chart content: full (default), lyrics only, chords only. */
  mode?: 'lyrics' | 'chords';
  /** Own metronome tempo and time signature, e.g. "7/8:2+2+3" (otherwise from the song). */
  bpm?: number;
  meter?: string;
}

export const NOTE_COLORS = ['yellow', 'red', 'blue', 'green'] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

export const ANNOTATION_COLORS = ['ink', 'red', 'blue', 'green', 'yellow', 'orange', 'purple'] as const;
/** One of the named colours, or an own colour "#rrggbb". */
export type AnnotationColor = (typeof ANNOTATION_COLORS)[number] | `#${string}`;

export function isAnnotationColor(c: unknown): c is AnnotationColor {
  return (ANNOTATION_COLORS as readonly unknown[]).includes(c) || (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c));
}

/**
 * Drawings and text on a chart are anchored to a word or chord: `anchor` is its key
 * ("<section>~<occurrence>~<line>~<word>", "T" for the title) and all positions are
 * offsets from its top-left corner in em, so they follow the text through any style,
 * size or column layout.
 *
 * Since 0.33 the strokes of one note (a handwritten word, an arrow with text) share a `group`: all of
 * them hang on the same anchor, so the note moves as one piece and nothing inside it shifts when the
 * words around it move apart. Items without a group (older ones) are a note of their own each. Older
 * versions ignore the field and still show the note, from the same anchor.
 */
export interface InkAnnotation {
  id: string;
  type: 'ink';
  tool: 'pen' | 'marker';
  color: AnnotationColor;
  /** Line width in em. */
  width: number;
  anchor: string;
  /** x, y, x, y … in em. */
  points: number[];
  /** The note the stroke belongs to (see above). */
  group?: string;
  /**
   * A highlighter stroke laid over words of one line (0.33): the first and the last word's anchor. It
   * is shown over exactly these words, also when the line wraps between them; `anchor` and `points`
   * keep the stroke as drawn, for older versions and for when the words are gone.
   */
  span?: [string, string];
}

export interface TextAnnotation {
  id: string;
  type: 'text';
  color: AnnotationColor;
  group?: string;
  anchor: string;
  x: number;
  y: number;
  text: string;
  /** Font size in em (default 0.8). */
  size?: number;
}

export type Annotation = InkAnnotation | TextAnnotation;

/**
 * Notes on a song. In the personal library only its owner sees them; in a team library
 * the whole team does. The song itself may live in another library (same id).
 *
 * Since 0.5 a song has one annotation layer per library (`items`, entity id "a_<songId>").
 * Single text notes pinned to a section or line (0.3) are still shown.
 */
export interface NoteData {
  songId: string;
  /** Section id ("v1", "c") the note belongs to; missing = the whole song. */
  section?: string;
  /** Line of that section (0-based, as written) the note follows; missing = above the section. */
  line?: number;
  text?: string;
  color?: NoteColor;
  items?: Annotation[];
}

/** Entity id of the annotation layer of a song. */
export const layerId = (songId: string) => `a_${songId}`;

export interface Author {
  id: string;
  name: string;
}

export interface Entity<T = unknown> {
  kind: EntityKind;
  id: string;
  rev: number;
  data: T | null;
  deleted: boolean;
  by: Author | null;
  at: number;
  seq: number;
}

/** What changed, so devices can say "Anna changed the chorus". */
export interface ChangeSummary {
  created?: boolean;
  deleted?: boolean;
  restored?: boolean;
  /** Song: ids of changed sections. */
  sections?: string[];
  flow?: boolean;
  key?: { from?: string; to?: string };
  meta?: boolean;
  /** Set: changed fields / items. */
  fields?: string[];
  title?: string;
  merged?: boolean;
}

export type ClientMessage =
  | { t: 'hello'; since: number }
  | { t: 'put'; op: string; kind: EntityKind; id: string; base: number; baseData?: unknown; data: unknown }
  | { t: 'delete'; op: string; kind: EntityKind; id: string }
  | { t: 'restore'; op: string; kind: EntityKind; id: string }
  | { t: 'history'; op: string; kind: EntityKind; id: string }
  | { t: 'revision'; op: string; kind: EntityKind; id: string; rev: number }
  /** "Band folgt mir": the entry of set `set` this device plays now; `item: null` ends leading. Not stored. */
  | { t: 'lead'; set: string; item: string | null };

/**
 * Someone plays set `set` for the others to follow: they are at entry `item` (an item id, as the number in
 * a play link differs between devices). `since`: when this leading began, `at`: the last change.
 */
export interface Lead {
  set: string;
  item: string;
  by: Author;
  since: number;
  at: number;
}

export interface RoomInfo {
  id: string;
  name: string;
  personal: boolean;
  role: Role;
}

export type ServerMessage =
  /** `v`: the version the server runs; a device with an older one offers to reload. */
  | { t: 'welcome'; seq: number; full: boolean; me: Author & { role: Role }; v?: string }
  | { t: 'batch'; entities: Entity[] }
  | { t: 'synced'; seq: number }
  | { t: 'ack'; op: string; entity: Entity; merged: boolean }
  | { t: 'change'; entity: Entity; summary: ChangeSummary }
  | { t: 'history'; op: string; revisions: Array<{ rev: number; by: Author | null; at: number }> }
  | { t: 'revision'; op: string; rev: number; data: unknown }
  /** Who leads in this library now (null: nobody); sent to everyone but the leading device. */
  | { t: 'lead'; lead: Lead | null }
  | { t: 'error'; op?: string; code: string; message: string };

/** Who may change what. */
export function canWrite(role: Role, kind: EntityKind, personal: boolean): boolean {
  if (personal) return role === 'owner';
  // Notes for the whole team: whoever may change the songs.
  if (kind === 'song' || kind === 'note') return role === 'owner' || role === 'admin' || role === 'planner' || role === 'editor';
  if (kind === 'set') return role === 'owner' || role === 'admin' || role === 'planner';
  // Personal layer and style profiles are only stored in personal rooms.
  return false;
}

export function canManageMembers(role: Role): boolean {
  return role === 'owner' || role === 'admin';
}

/** Hard limits that keep a free service free (see KONZEPT 9.4). */
export const LIMITS = {
  songsPerRoom: 5000,
  setsPerRoom: 2000,
  songBytes: 64 * 1024,
  // Room for an evening with many text pages (spoken words between the songs).
  setBytes: 128 * 1024,
  prefBytes: 4 * 1024,
  profileBytes: 16 * 1024,
  profilesPerRoom: 50,
  prefsPerRoom: 10000,
  noteBytes: 128 * 1024,
  annotationsPerLayer: 3000,
  notesPerRoom: 20000,
  membersPerOrg: 100,
  orgsPerUser: 20,
  historyPerEntity: 50,
  /** Edits by the same person within this time count as one history entry. */
  historyCoalesceMs: 10 * 60 * 1000,
  emailsPerMonth: 2500,
  batchBytes: 256 * 1024,
} as const;
