import { parse, searchText, songInfo } from '@cantional/canti';
import {
  canWrite,
  type Author,
  type ChangeSummary,
  type ClientMessage,
  type Entity,
  type EntityKind,
  type Lead,
  type Role,
  type RoomInfo,
  type ServerMessage,
  type SetData,
  type SongData,
} from '@cantional/sync';
import { api } from './api.ts';
import * as idb from './idb.ts';
import { newestCopy, relinkSet } from './linked.ts';
import { serverVersion } from './update.svelte.ts';
import { uid } from './util.ts';

export const LOCAL_ROOM = 'local';
/** Choice "All" in the song and set lists: every library at once (never a real room). */
export const ALL_ROOMS = '*';
// 2: tempo values such as "84 BPM" are understood (recompute stored song details).
// 3: first line and search use the words as sung ("Kö - [A]nig" → König).
// 4: the name of a song's version ({version: …}).
const META_VERSION = 4;

export interface User {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  locale: string;
  admin?: boolean;
  /** New address waiting for confirmation. */
  pendingEmail?: string | null;
}

export interface SongMeta {
  v: number;
  title: string;
  /** Name of this version of the song ({version: Akustisch}); versions share the title. */
  version?: string;
  key?: string;
  artist: string;
  firstLine: string;
  search: string;
  ccli?: string;
  tempo?: number;
  time?: string;
}

export interface LocalEntity<T = any> {
  room: string;
  kind: EntityKind;
  id: string;
  data: T | null;
  deleted: boolean;
  rev: number;
  by: Author | null;
  at: number;
  /** Last state confirmed by the server (base for merges). */
  serverData: T | null;
  serverRev: number;
  /** Local change not yet confirmed by the server. */
  pending: null | 'put' | 'delete' | 'restore';
  meta?: SongMeta;
}

export type RoomStatus = 'local' | 'offline' | 'connecting' | 'syncing' | 'synced';

export interface RoomState extends RoomInfo {
  seq: number;
  status: RoomStatus;
}

export interface ChangeEvent {
  type: 'change' | 'merged' | 'error' | 'synced';
  room: string;
  kind?: EntityKind;
  id?: string;
  summary?: ChangeSummary;
  by?: Author | null;
  code?: string;
  count?: number;
}

const key = (room: string, kind: string, id: string) => `${room}|${kind}|${id}`;

export function computeMeta(text: string): SongMeta {
  const song = parse(text);
  const info = songInfo(song);
  return {
    v: META_VERSION,
    title: info.title,
    version: info.version,
    key: info.key,
    artist: [...info.artists, ...info.authors].join(', '),
    firstLine: info.firstLine,
    search: searchText(song),
    ccli: info.ccli,
    tempo: info.tempo,
    time: info.time,
  };
}

class Connection {
  ws: WebSocket | null = null;
  synced = false;
  full = false;
  received = new Set<string>();
  changedWhileAway = 0;
  opByKey = new Map<string, string>();
  keyByOp = new Map<string, string>();
  dirty = new Set<string>();
  requests = new Map<string, (msg: ServerMessage) => void>();
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private ping: ReturnType<typeof setInterval> | undefined;
  private lastPong = 0;
  private closedByUs = false;

  constructor(
    private store: Store,
    public roomId: string,
  ) {}

  connect() {
    if (this.ws || this.closedByUs) return;
    this.store.setStatus(this.roomId, 'connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(location.origin.replace(/^http/, 'ws') + `/api/rooms/${this.roomId}/socket`);
    } catch {
      this.schedule();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      this.store.setStatus(this.roomId, 'syncing');
      this.send({ t: 'hello', since: this.store.roomSeq(this.roomId) });
      this.lastPong = Date.now();
      clearInterval(this.ping);
      this.ping = setInterval(() => {
        if (!this.ws || this.ws.readyState !== 1) return;
        if (Date.now() - this.lastPong > 50_000) {
          this.ws.close();
          return;
        }
        this.ws.send('ping');
      }, 20_000);
    };
    ws.onmessage = (ev) => {
      if (ev.data === 'pong') {
        this.lastPong = Date.now();
        return;
      }
      this.lastPong = Date.now();
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      this.store.handle(this, msg);
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      this.reset();
      this.store.forgetLead(this.roomId);
      if (ev.code === 4003 || ev.code === 4004) {
        void this.store.refreshSession();
        return;
      }
      if (!this.closedByUs) {
        this.store.setStatus(this.roomId, 'offline');
        this.schedule();
      }
    };
  }

  private reset() {
    this.ws = null;
    this.synced = false;
    this.opByKey.clear();
    this.keyByOp.clear();
    this.dirty.clear();
    clearInterval(this.ping);
  }

  private schedule() {
    const delays = [1000, 2000, 4000, 8000, 15000];
    // A little jitter so many devices do not reconnect at the same moment.
    const d = delays[Math.min(this.retry, delays.length - 1)] * (0.8 + Math.random() * 0.4);
    this.retry++;
    if (this.retry === 3) void this.store.refreshSession();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.connect(), navigator.onLine === false ? Math.max(d, 10000) : d);
  }

  /** Try again now (network came back, app became visible). */
  wake() {
    if (this.ws || this.closedByUs) return;
    this.retry = 0;
    clearTimeout(this.timer);
    this.connect();
  }

  close() {
    this.closedByUs = true;
    clearTimeout(this.timer);
    const ws = this.ws;
    this.reset();
    ws?.close(1000);
  }

  send(msg: ClientMessage): boolean {
    if (this.ws?.readyState === 1) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }
}

class Store {
  /** Bumped on every data change; views read it to recompute. */
  version = $state(0);
  ready = $state(false);
  user = $state<User | null>(null);
  rooms = $state<RoomState[]>([]);
  activeRoom = $state<string>(LOCAL_ROOM);
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  /** Whether the browser promised not to evict our data (null = unknown/unsupported). */
  persisted = $state<boolean | null>(null);
  /** Who plays a set for the others to follow ("Band folgt mir"), per library; live only, never stored. */
  leads = $state<Record<string, Lead | null>>({});
  /**
   * The set this device leads ("Band folgt mir") and the entry it plays there. Kept here, not in the song
   * view, so the leading goes on while the leader edits a song or looks elsewhere in the app; sent again
   * when the connection comes back. Live only, never stored.
   */
  leading = $state<{ room: string; set: string; item: string } | null>(null);

  private entities = new Map<string, LocalEntity>();
  private conns = new Map<string, Connection>();
  private listeners = new Set<(e: ChangeEvent) => void>();
  private saveQueue = new Map<string, LocalEntity>();
  private removeQueue = new Set<string>();
  private seqQueue = new Set<string>();
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private linkTimer: ReturnType<typeof setTimeout> | undefined;
  private seqs = new Map<string, number>();

  // ---------- Startup and session ----------

  async init() {
    try {
      const [records, rooms, session] = await Promise.all([
        idb.getAll<LocalEntity>('entities'),
        idb.getAll<{ id: string; seq: number }>('rooms'),
        idb.get<{ k: string; user: User | null; rooms: RoomInfo[] }>('kv', 'session'),
      ]);
      for (const r of records) {
        if (r.kind === 'song' && r.data && (!r.meta || r.meta.v !== META_VERSION)) r.meta = computeMeta((r.data as SongData).text);
        this.entities.set(key(r.room, r.kind, r.id), r);
      }
      for (const r of rooms) this.seqs.set(r.id, r.seq);
      if (session) this.applySession(session.user, session.rooms, false);
      else this.applySession(null, [], false);
    } catch (e) {
      console.warn('Local storage unavailable', e);
      this.applySession(null, [], false);
    }
    this.ready = true;
    this.version++;
    addEventListener('online', () => {
      this.online = true;
      for (const c of this.conns.values()) c.wake();
    });
    addEventListener('offline', () => (this.online = false));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') for (const c of this.conns.values()) c.wake();
      // iOS may end a hidden web app without warning: write pending changes now.
      else void this.persist();
    });
    addEventListener('pagehide', () => void this.persist());
    void this.ensurePersistentStorage();
    await this.refreshSession();
  }

  /**
   * Ask the browser to keep our data (all songs are stored on the device). Chrome and Edge
   * decide silently, Firefox shows a prompt, Safari keeps data of home-screen apps.
   */
  async ensurePersistentStorage(ask = true): Promise<boolean | null> {
    const s = navigator.storage;
    if (!s?.persisted) return (this.persisted = null);
    try {
      let ok = await s.persisted();
      if (!ok && ask && s.persist) ok = await s.persist();
      this.persisted = ok;
    } catch {
      this.persisted = null;
    }
    return this.persisted;
  }

  /** Songs and sets that are stored on this device, over all libraries. */
  offlineCounts(): { songs: number; sets: number } {
    let songs = 0;
    let sets = 0;
    for (const e of this.entities.values()) {
      if (e.deleted || !e.data) continue;
      if (e.kind === 'song') songs++;
      else if (e.kind === 'set') sets++;
    }
    return { songs, sets };
  }

  async refreshSession() {
    try {
      const me = await api<{ user: User | null; rooms: RoomInfo[] }>('auth/me');
      this.applySession(me.user, me.rooms);
    } catch {
      // Offline: keep the cached session.
    }
  }

  applySession(user: User | null, rooms: RoomInfo[], persist = true) {
    const prevUser = this.user;
    this.user = user;
    const list: RoomState[] = [];
    const hasLocal = [...this.entities.values()].some((e) => e.room === LOCAL_ROOM && !e.deleted && (e.kind === 'song' || e.kind === 'set'));
    if (!user || hasLocal) list.push({ id: LOCAL_ROOM, name: '', personal: true, role: 'owner', seq: 0, status: 'local' });
    for (const r of user ? rooms : []) {
      const old = this.rooms.find((x) => x.id === r.id);
      list.push({ ...r, seq: this.seqs.get(r.id) ?? 0, status: old?.status ?? 'offline' });
    }
    this.rooms = list;
    if (persist) void idb.putMany('kv', [{ k: 'session', user, rooms: user ? rooms : [] }]);

    // Rooms we no longer belong to: close and forget their data.
    for (const [id, c] of this.conns) {
      if (!list.some((r) => r.id === id)) {
        c.close();
        this.conns.delete(id);
        if (prevUser) void this.forgetRoom(id);
      }
    }
    for (const r of list) {
      if (r.id === LOCAL_ROOM || this.conns.has(r.id)) continue;
      // Accounts sync only after the e-mail address is confirmed.
      if (user && !user.emailVerified) continue;
      const c = new Connection(this, r.id);
      this.conns.set(r.id, c);
      c.connect();
    }
    if (this.activeRoom !== ALL_ROOMS && !list.some((r) => r.id === this.activeRoom)) this.activeRoom = list.find((r) => r.personal && r.id !== LOCAL_ROOM)?.id ?? list[0]?.id ?? LOCAL_ROOM;
    this.version++;
  }

  private async forgetRoom(id: string) {
    for (const k of [...this.entities.keys()]) if (k.startsWith(id + '|')) this.entities.delete(k);
    this.seqs.delete(id);
    await idb.deleteRoom(id);
    this.version++;
  }

  async login(email: string, password: string) {
    const r = await api<{ user: User; rooms: RoomInfo[] }>('auth/login', { body: { email, password } });
    this.applySession(r.user, r.rooms);
  }

  async register(name: string, email: string, password: string, locale: string) {
    const r = await api<{ user: User; rooms: RoomInfo[] }>('auth/register', { body: { name, email, password, locale } });
    this.applySession(r.user, r.rooms);
  }

  async logout() {
    try {
      await api('auth/logout', { method: 'POST' });
    } catch {
      // Offline: forget locally anyway.
    }
    for (const r of this.rooms) if (r.id !== LOCAL_ROOM) await this.forgetRoom(r.id);
    for (const c of this.conns.values()) c.close();
    this.conns.clear();
    this.applySession(null, []);
  }

  setRooms(rooms: RoomInfo[]) {
    this.applySession(this.user, rooms);
  }

  // ---------- Rooms ----------

  room(id: string): RoomState | undefined {
    return this.rooms.find((r) => r.id === id);
  }

  /** Where personal data (capo, notation, profiles) is stored. */
  get prefRoom(): string {
    return this.user ? `u_${this.user.id}` : LOCAL_ROOM;
  }

  roomSeq(id: string): number {
    return this.seqs.get(id) ?? 0;
  }

  setStatus(id: string, status: RoomStatus) {
    const r = this.rooms.find((x) => x.id === id);
    if (r && r.status !== status) r.status = status;
  }

  canWrite(roomId: string, kind: EntityKind): boolean {
    if (roomId === LOCAL_ROOM) return true;
    const r = this.room(roomId);
    return !!r && canWrite(r.role, kind, r.personal);
  }

  pendingCount(roomId?: string): number {
    let n = 0;
    for (const e of this.entities.values()) if (e.pending && (!roomId || e.room === roomId)) n++;
    return n;
  }

  // ---------- Reading ----------

  get<T = any>(room: string, kind: EntityKind, id: string): LocalEntity<T> | undefined {
    return this.entities.get(key(room, kind, id)) as LocalEntity<T> | undefined;
  }

  list<T = any>(room: string, kind: EntityKind, opts: { deleted?: boolean } = {}): LocalEntity<T>[] {
    const out: LocalEntity<T>[] = [];
    for (const e of this.entities.values()) {
      if (e.room === room && e.kind === kind && !!e.deleted === !!opts.deleted && e.data) out.push(e as LocalEntity<T>);
    }
    return out;
  }

  /** Whether a library holds this song (the same song, linked), not merely in its trash. */
  hasSong(room: string, id: string): boolean {
    const e = this.get<SongData>(room, 'song', id);
    return !!e?.data && !e.deleted;
  }

  /**
   * Find a song in any room (set items may point to another library), first in `room`. A copy that is
   * not deleted comes first: a song moved to another library is still found by the sets that use it.
   */
  findSong(id: string, room?: string): LocalEntity<SongData> | undefined {
    const live = (e?: LocalEntity<SongData>) => !!e?.data && !e.deleted;
    const own = room ? this.get<SongData>(room, 'song', id) : undefined;
    if (live(own)) return own;
    let any = own;
    for (const r of this.rooms) {
      const e = this.get<SongData>(r.id, 'song', id);
      if (live(e)) return e;
      any ??= e;
    }
    return any;
  }

  on(fn: (e: ChangeEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(e: ChangeEvent) {
    for (const fn of this.listeners) fn(e);
  }

  // ---------- Writing ----------

  /**
   * Drafts: changes kept on this device (and in its storage) but not sent yet, so others get one
   * change with one notice when the editor is done instead of one per pause in typing.
   */
  private held = new Set<string>();

  /** With `hold`, the change stays on this device until `release` (the editor's "Done"). */
  put<T>(room: string, kind: EntityKind, id: string, data: T, opts: { hold?: boolean } = {}) {
    const k = key(room, kind, id);
    if (opts.hold && room !== LOCAL_ROOM) this.held.add(k);
    let e = this.entities.get(k) as LocalEntity<T> | undefined;
    const me = this.user ? { id: this.user.id, name: this.user.name } : null;
    if (!e) {
      e = { room, kind, id, data, deleted: false, rev: 0, by: me, at: Date.now(), serverData: null, serverRev: 0, pending: null };
      this.entities.set(k, e);
    }
    e.data = data;
    e.deleted = false;
    e.at = Date.now();
    e.by = me;
    if (kind === 'song') e.meta = computeMeta((data as unknown as SongData).text);
    if (room === LOCAL_ROOM) {
      e.rev++;
      e.serverData = data;
      e.serverRev = e.rev;
    } else {
      e.pending = 'put';
    }
    this.queueSave(e);
    this.version++;
    this.flushOne(e);
    if ((kind === 'song' || kind === 'set') && !this.held.has(k)) this.scheduleLink();
  }

  isHeld(room: string, kind: EntityKind, id: string): boolean {
    return this.held.has(key(room, kind, id));
  }

  /** Send a draft kept with `hold`: now it reaches everyone, with one notice. */
  release(room: string, kind: EntityKind, id: string) {
    const k = key(room, kind, id);
    if (!this.held.delete(k)) return;
    this.version++;
    const e = this.entities.get(k);
    if (!e) return;
    this.flushOne(e);
    if (kind === 'song' || kind === 'set') this.scheduleLink();
  }

  // ---------- One song in many libraries ----------

  private scheduleLink() {
    if (this.linkTimer) return;
    this.linkTimer = setTimeout(() => this.linkSongs(), 250);
  }

  /**
   * Copies of a song with the same id (personal library, teams) are one song: the newest
   * version goes to every other copy this person may change. Copies in the trash and
   * duplicates (new id) stay apart. Runs after every change; once all copies are equal,
   * nothing more is written.
   */
  private linkSongs() {
    this.linkTimer = undefined;
    // Team sets must not point to songs the team cannot open: they get a linked copy.
    for (const s of [...this.entities.values()]) {
      if (s.kind !== 'set' || s.deleted || !s.data || s.room === LOCAL_ROOM) continue;
      const r = this.room(s.room);
      if (!r || r.personal || !this.canWrite(s.room, 'set') || !this.canWrite(s.room, 'song')) continue;
      const fix = relinkSet(s.data as SetData, s.room, (roomId, songId) => {
        const src = this.get<SongData>(roomId, 'song', songId);
        return !!src?.data && !src.deleted;
      });
      if (!fix) continue;
      for (const c of fix.copy) {
        const there = this.get<SongData>(s.room, 'song', c.songId);
        if (!there?.data || there.deleted) this.put(s.room, 'song', c.songId, { ...this.get<SongData>(c.from, 'song', c.songId)!.data! });
      }
      this.put(s.room, 'set', s.id, fix.set);
    }
    const groups = new Map<string, LocalEntity<SongData>[]>();
    for (const e of this.entities.values()) {
      if (e.kind !== 'song' || e.deleted || !e.data) continue;
      const g = groups.get(e.id);
      if (g) g.push(e as LocalEntity<SongData>);
      else groups.set(e.id, [e as LocalEntity<SongData>]);
    }
    for (const copies of groups.values()) {
      // A draft goes to the other libraries together with its own, when the editor is done.
      if (copies.length < 2 || copies.some((c) => this.held.has(key(c.room, c.kind, c.id)))) continue;
      const newest = newestCopy(copies);
      for (const c of copies) {
        if (c === newest || c.data!.text === newest.data!.text || !this.canWrite(c.room, 'song')) continue;
        this.put(c.room, 'song', c.id, { ...c.data!, text: newest.data!.text });
      }
    }
  }

  /** Libraries other than `room` that hold the same song (same id, not in the trash). */
  linkedRooms(songId: string, room: string): string[] {
    return this.rooms.filter((r) => r.id !== room && !!this.get<SongData>(r.id, 'song', songId)?.data && !this.get(r.id, 'song', songId)!.deleted).map((r) => r.id);
  }

  remove(room: string, kind: EntityKind, id: string) {
    const e = this.get(room, kind, id);
    if (!e) return;
    if (room === LOCAL_ROOM || (e.serverRev === 0 && e.pending)) {
      // Never reached the server: drop it.
      e.deleted = true;
      e.pending = null;
      if (room !== LOCAL_ROOM) {
        this.entities.delete(key(room, kind, id));
        this.removeQueue.add(key(room, kind, id));
        this.scheduleSave();
        this.version++;
        return;
      }
    } else {
      e.deleted = true;
      e.pending = 'delete';
    }
    e.at = Date.now();
    this.queueSave(e);
    this.version++;
    this.flushOne(e);
  }

  restore(room: string, kind: EntityKind, id: string) {
    const e = this.get(room, kind, id);
    if (!e) return;
    e.deleted = false;
    if (room !== LOCAL_ROOM) e.pending = 'restore';
    this.queueSave(e);
    this.version++;
    this.flushOne(e);
  }

  /** Permanently remove local-only items (trash of the device library). */
  purgeLocal(kind: EntityKind, id: string) {
    const k = key(LOCAL_ROOM, kind, id);
    this.entities.delete(k);
    this.removeQueue.add(k);
    this.scheduleSave();
    this.version++;
  }

  private flushOne(e: LocalEntity) {
    if (!e.pending || e.room === LOCAL_ROOM) return;
    const c = this.conns.get(e.room);
    if (!c || !c.synced) return;
    const k = key(e.room, e.kind, e.id);
    if (this.held.has(k)) return;
    if (c.opByKey.has(k)) {
      c.dirty.add(k);
      return;
    }
    const op = uid(12);
    let msg: ClientMessage;
    if (e.pending === 'put') {
      msg = { t: 'put', op, kind: e.kind, id: e.id, base: e.serverRev, baseData: e.serverData ?? undefined, data: e.data };
    } else {
      msg = { t: e.pending, op, kind: e.kind, id: e.id };
    }
    if (c.send(msg)) {
      c.opByKey.set(k, op);
      c.keyByOp.set(op, k);
    }
  }

  private flushRoom(room: string) {
    for (const e of this.entities.values()) if (e.room === room && e.pending) this.flushOne(e);
  }

  /**
   * Lead the others in `room`: this device now plays entry `item` of set `set` (null: stop leading).
   * False when there is no connection to send it.
   */
  sendLead(room: string, set: string, item: string | null): boolean {
    const c = this.conns.get(room);
    return !!c?.synced && c.send({ t: 'lead', set, item });
  }

  /**
   * Lead set `set` from entry `item` on, or go on to that entry while leading it. A device leads one set at a
   * time: leading another ends the first. False when there is no connection to send it.
   */
  lead(room: string, set: string, item: string): boolean {
    const l = this.leading;
    if (l && (l.room !== room || l.set !== set)) this.stopLeading();
    if (!this.sendLead(room, set, item)) return false;
    this.leading = { room, set, item };
    return true;
  }

  /** Stop leading, wherever this device leads. */
  stopLeading() {
    const l = this.leading;
    if (l) this.sendLead(l.room, l.set, null);
    this.leading = null;
  }

  /** The connection to a library is gone: what we knew about someone leading there no longer holds. */
  forgetLead(room: string) {
    if (this.leads[room]) this.leads[room] = null;
  }

  /** Ask the room for something (history, old revision). */
  request(room: string, msg: Extract<ClientMessage, { t: 'history' | 'revision' }>): Promise<ServerMessage> {
    const c = this.conns.get(room);
    return new Promise((resolve, reject) => {
      if (!c || !c.synced) return reject(new Error('offline'));
      c.requests.set(msg.op, resolve);
      if (!c.send(msg)) reject(new Error('offline'));
      setTimeout(() => {
        if (c.requests.delete(msg.op)) reject(new Error('timeout'));
      }, 15000);
    });
  }

  // ---------- Server messages ----------

  handle(c: Connection, msg: ServerMessage) {
    const room = c.roomId;
    switch (msg.t) {
      case 'welcome': {
        serverVersion(msg.v);
        const r = this.room(room);
        if (r && r.role !== msg.me.role) r.role = msg.me.role as Role;
        c.full = msg.full;
        c.received = new Set();
        c.changedWhileAway = 0;
        break;
      }
      case 'batch':
        for (const e of msg.entities) {
          const local = this.get(room, e.kind, e.id);
          if (!c.full && local && JSON.stringify(local.serverData) !== JSON.stringify(e.data)) c.changedWhileAway++;
          this.applyServer(room, e);
          if (c.full) c.received.add(key(room, e.kind, e.id));
        }
        this.version++;
        if (msg.entities.some((e) => e.kind === 'song' || e.kind === 'set')) this.scheduleLink();
        break;
      case 'synced': {
        if (c.full) {
          for (const [k, e] of this.entities) {
            if (e.room !== room || c.received.has(k)) continue;
            if (e.pending && e.serverRev === 0) continue;
            this.entities.delete(k);
            this.removeQueue.add(k);
          }
          this.scheduleSave();
        }
        this.setSeq(room, msg.seq);
        c.synced = true;
        this.setStatus(room, 'synced');
        this.flushRoom(room);
        // Leading here when the connection went: the server ended it then, so it begins again.
        if (this.leading?.room === room) this.sendLead(room, this.leading.set, this.leading.item);
        this.version++;
        if (c.changedWhileAway) this.emit({ type: 'synced', room, count: c.changedWhileAway });
        // Copies that drifted apart while away (or before 0.7) become one song again.
        this.scheduleLink();
        break;
      }
      case 'ack': {
        const k = c.keyByOp.get(msg.op);
        if (!k) break;
        c.keyByOp.delete(msg.op);
        c.opByKey.delete(k);
        const e = this.entities.get(k);
        if (!e) break;
        e.serverData = msg.entity.data;
        e.serverRev = msg.entity.rev;
        if (c.dirty.has(k)) {
          c.dirty.delete(k);
          this.flushOne(e);
        } else {
          e.pending = null;
          e.data = msg.entity.data;
          e.deleted = msg.entity.deleted;
          e.rev = msg.entity.rev;
          e.by = msg.entity.by;
          e.at = msg.entity.at;
          if (e.kind === 'song' && e.data) e.meta = computeMeta((e.data as SongData).text);
        }
        this.setSeq(room, Math.max(this.roomSeq(room), msg.entity.seq));
        this.queueSave(e);
        this.version++;
        if (msg.merged) this.emit({ type: 'merged', room, kind: e.kind, id: e.id });
        // A merged result is a new version that the other copies take as well.
        if (msg.merged && e.kind === 'song') this.scheduleLink();
        break;
      }
      case 'lead':
        this.leads[room] = msg.lead;
        // Someone else began to lead in this library (it has one leader at a time): this device no longer leads.
        if (msg.lead && this.leading?.room === room && msg.lead.by.id !== this.user?.id) this.leading = null;
        break;
      case 'change':
        this.applyServer(room, msg.entity);
        this.setSeq(room, Math.max(this.roomSeq(room), msg.entity.seq));
        this.version++;
        this.emit({ type: 'change', room, kind: msg.entity.kind, id: msg.entity.id, summary: msg.summary, by: msg.entity.by });
        if (msg.entity.kind === 'song' || msg.entity.kind === 'set') this.scheduleLink();
        break;
      case 'error': {
        if (msg.op) {
          const k = c.keyByOp.get(msg.op);
          if (k) {
            c.keyByOp.delete(msg.op);
            c.opByKey.delete(k);
            c.dirty.delete(k);
            const e = this.entities.get(k);
            if (e) {
              // The server refused the change: go back to what it has.
              if (e.serverRev === 0) {
                this.entities.delete(k);
                this.removeQueue.add(k);
                this.scheduleSave();
              } else {
                e.pending = null;
                e.data = e.serverData;
                e.deleted = false;
                if (e.kind === 'song' && e.data) e.meta = computeMeta((e.data as SongData).text);
                this.queueSave(e);
              }
              this.version++;
              this.emit({ type: 'error', room, kind: e.kind, id: e.id, code: msg.code });
              break;
            }
          }
          const req = c.requests.get(msg.op);
          if (req) {
            c.requests.delete(msg.op);
            req(msg);
            break;
          }
        }
        this.emit({ type: 'error', room, code: msg.code });
        break;
      }
      case 'history':
      case 'revision': {
        const req = c.requests.get(msg.op);
        if (req) {
          c.requests.delete(msg.op);
          req(msg);
        }
        break;
      }
    }
  }

  private applyServer(room: string, e: Entity) {
    const k = key(room, e.kind, e.id);
    let local = this.entities.get(k);
    if (!local) {
      local = { room, kind: e.kind, id: e.id, data: e.data, deleted: e.deleted, rev: e.rev, by: e.by, at: e.at, serverData: e.data, serverRev: e.rev, pending: null };
      this.entities.set(k, local);
    } else {
      local.serverData = e.data;
      local.serverRev = e.rev;
      if (!local.pending) {
        local.data = e.data;
        local.deleted = e.deleted;
        local.rev = e.rev;
        local.by = e.by;
        local.at = e.at;
      }
    }
    if (local.kind === 'song' && local.data && !local.pending) local.meta = computeMeta((local.data as SongData).text);
    this.queueSave(local);
  }

  private setSeq(room: string, seq: number) {
    this.seqs.set(room, seq);
    const r = this.room(room);
    if (r) r.seq = seq;
    // Stored together with the entities (see persist), never ahead of them.
    this.seqQueue.add(room);
    this.scheduleSave();
  }

  // ---------- Persistence ----------

  /**
   * Store a changed entity as a new object. Views compare by identity, so an entity that
   * was changed in place would not be re-rendered.
   */
  private queueSave(e: LocalEntity) {
    const k = key(e.room, e.kind, e.id);
    if (this.entities.has(k)) {
      const copy = { ...e };
      this.entities.set(k, copy);
      e = copy;
    }
    this.saveQueue.set(k, e);
    this.removeQueue.delete(k);
    this.scheduleSave();
  }

  private scheduleSave() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => void this.persist(), 300);
  }

  async persist() {
    clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    const values = [...this.saveQueue.values()].map((e) => ({ ...e }));
    const removed = [...this.removeQueue].map((k) => {
      const [room, kind, ...rest] = k.split('|');
      return [room, kind, rest.join('|')] as IDBValidKey;
    });
    const rooms = [...this.seqQueue].map((id) => ({ id, seq: this.seqs.get(id) ?? 0 }));
    this.saveQueue.clear();
    this.removeQueue.clear();
    this.seqQueue.clear();
    try {
      await idb.commit(values, removed, rooms);
    } catch (err) {
      console.warn('Could not save locally', err);
    }
  }

  /** Move everything stored only on this device into the personal library. */
  async moveLocalToAccount(): Promise<number> {
    if (!this.user) return 0;
    const target = this.prefRoom;
    let n = 0;
    for (const e of [...this.entities.values()]) {
      if (e.room !== LOCAL_ROOM || e.deleted || !e.data) continue;
      this.put(target, e.kind, e.id, e.data);
      this.entities.delete(key(LOCAL_ROOM, e.kind, e.id));
      this.removeQueue.add(key(LOCAL_ROOM, e.kind, e.id));
      n++;
    }
    this.scheduleSave();
    this.applySession(this.user, this.rooms.filter((r) => r.id !== LOCAL_ROOM));
    return n;
  }
}

export const store = new Store();

// Closing or leaving the page ends "Band folgt mir" (the server also ends it when the leading device's
// connection goes, which it may only notice later). Elsewhere in the app the leading goes on.
if (typeof addEventListener !== 'undefined') addEventListener('pagehide', () => store.stopLeading());
