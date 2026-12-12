import { DurableObject } from 'cloudflare:workers';
import {
  isAnnotationColor,
  LIMITS,
  NOTE_COLORS,
  canWrite,
  merge3,
  mergeItems,
  mergeSet,
  type Annotation,
  summarizeSet,
  summarizeSong,
  type Author,
  type ChangeSummary,
  type ClientMessage,
  type Entity,
  type EntityKind,
  type Lead,
  type Role,
  type ServerMessage,
  type SetData,
  type SongData,
} from '@cantional/sync';
import type { Env } from './env.ts';

interface Attachment {
  userId: string;
  name: string;
  role: Role;
  personal: boolean;
  /** This connection (one device), so leading ends with the device that leads. */
  conn?: string;
}

/** The lead as kept here: with the connection that leads, which the others never see. */
type StoredLead = Lead & { conn: string };

type Row = {
  kind: EntityKind;
  id: string;
  rev: number;
  data: string | null;
  deleted: number;
  by_id: string | null;
  by_name: string | null;
  at: number;
  seq: number;
};

const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const TRASH_MS = 30 * 24 * 3600 * 1000;
const KIND_LIMITS: Record<EntityKind, { bytes: number; count: number }> = {
  song: { bytes: LIMITS.songBytes, count: LIMITS.songsPerRoom },
  set: { bytes: LIMITS.setBytes, count: LIMITS.setsPerRoom },
  pref: { bytes: LIMITS.prefBytes, count: LIMITS.prefsPerRoom },
  profile: { bytes: LIMITS.profileBytes, count: LIMITS.profilesPerRoom },
  note: { bytes: LIMITS.noteBytes, count: LIMITS.notesPerRoom },
};

class ProtocolError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

/**
 * One room = one library (a team's or a person's). Holds songs, sets and personal data in
 * SQLite, keeps a sequence number per change and pushes every change to all connected devices.
 */
export class Room extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    ctx.blockConcurrencyWhile(async () => {
      this.sql.exec(`
        CREATE TABLE IF NOT EXISTS entities (
          kind TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, data TEXT, deleted INTEGER NOT NULL DEFAULT 0,
          by_id TEXT, by_name TEXT, at INTEGER NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY (kind, id));
        CREATE INDEX IF NOT EXISTS entities_seq ON entities(seq);
        CREATE TABLE IF NOT EXISTS history (
          kind TEXT NOT NULL, id TEXT NOT NULL, rev INTEGER NOT NULL, data TEXT, by_id TEXT, by_name TEXT, at INTEGER NOT NULL,
          PRIMARY KEY (kind, id, rev));
        CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      `);
    });
    // Keep-alive pings are answered without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // ---------- HTTP entry (WebSocket upgrade from the Worker) ----------

  override async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
    const att: Attachment = {
      userId: request.headers.get('X-User-Id') ?? '',
      name: decodeURIComponent(request.headers.get('X-User-Name') ?? ''),
      role: (request.headers.get('X-Role') ?? 'viewer') as Role,
      personal: request.headers.get('X-Personal') === '1',
      conn: crypto.randomUUID(),
    };
    if (!att.userId) return new Response('Missing user', { status: 400 });
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [att.userId]);
    server.serializeAttachment(att);
    return new Response(null, { status: 101, webSocket: client });
  }

  // ---------- RPC from the Worker ----------

  async exportAll(): Promise<Entity[]> {
    return this.sql.exec<Row>('SELECT * FROM entities WHERE deleted = 0 ORDER BY kind, id').toArray().map(toEntity);
  }

  async kick(userId: string): Promise<void> {
    for (const ws of this.ctx.getWebSockets(userId)) ws.close(4003, 'removed');
  }

  async setRole(userId: string, role: Role): Promise<void> {
    for (const ws of this.ctx.getWebSockets(userId)) {
      const att = ws.deserializeAttachment() as Attachment;
      ws.serializeAttachment({ ...att, role });
      this.send(ws, { t: 'welcome', seq: this.seq(), full: false, me: { id: att.userId, name: att.name, role }, v: __APP_VERSION__ });
    }
  }

  async destroy(): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) ws.close(4004, 'deleted');
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  // ---------- WebSocket events ----------

  override async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== 'string' || message.length > LIMITS.songBytes * 3) {
      this.send(ws, { t: 'error', code: 'too-large', message: 'Message too large' });
      return;
    }
    let msg: ClientMessage;
    try {
      msg = JSON.parse(message);
    } catch {
      this.send(ws, { t: 'error', code: 'bad-message', message: 'Invalid JSON' });
      return;
    }
    const att = ws.deserializeAttachment() as Attachment;
    try {
      switch (msg.t) {
        case 'hello':
          return this.hello(ws, att, Number(msg.since) || 0);
        case 'put':
          return this.put(ws, att, msg);
        case 'delete':
        case 'restore':
          return this.setDeleted(ws, att, msg, msg.t === 'delete');
        case 'history':
          return this.history(ws, msg);
        case 'revision':
          return this.revision(ws, msg);
        case 'lead':
          return this.lead(ws, att, msg);
        default:
          this.send(ws, { t: 'error', code: 'unknown-message', message: 'Unknown message' });
      }
    } catch (e) {
      const op = 'op' in msg ? msg.op : undefined;
      if (e instanceof ProtocolError) this.send(ws, { t: 'error', op, code: e.code, message: e.message });
      else {
        console.error(e);
        this.send(ws, { t: 'error', op, code: 'internal', message: 'Internal error' });
      }
    }
  }

  override async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    // The leading device went away (app closed, connection lost): nobody leads any more. Read before the
    // socket is closed here, while its attachment is still there.
    let conn: string | undefined;
    try {
      conn = (ws.deserializeAttachment() as Attachment | null)?.conn;
    } catch {
      conn = undefined;
    }
    if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) ws.close(code, reason);
    else ws.close();
    const lead = this.storedLead();
    if (lead && conn && lead.conn === conn) this.endLead(ws);
  }

  override async webSocketError(ws: WebSocket): Promise<void> {
    ws.close(1011, 'error');
  }

  override async alarm(): Promise<void> {
    // Empty the trash: entries deleted more than 30 days ago.
    const cutoff = Date.now() - TRASH_MS;
    const purged = this.sql.exec<{ seq: number }>('SELECT MAX(seq) AS seq FROM entities WHERE deleted = 1 AND at < ?', cutoff).one().seq;
    if (purged) {
      this.sql.exec('DELETE FROM history WHERE (kind, id) IN (SELECT kind, id FROM entities WHERE deleted = 1 AND at < ?)', cutoff);
      this.sql.exec('DELETE FROM entities WHERE deleted = 1 AND at < ?', cutoff);
      this.setKv('purged', String(Math.max(purged, Number(this.getKv('purged') ?? 0))));
    }
    const next = this.sql.exec<{ at: number | null }>('SELECT MIN(at) AS at FROM entities WHERE deleted = 1').one().at;
    if (next) await this.ctx.storage.setAlarm(next + TRASH_MS + 60_000);
  }

  // ---------- Protocol ----------

  private hello(ws: WebSocket, att: Attachment, since: number) {
    const seq = this.seq();
    const purged = Number(this.getKv('purged') ?? 0);
    // A device that is ahead of us (room was reset) or missed purged deletions reloads everything.
    const full = since <= 0 || since > seq || since < purged;
    // With the version: after a deploy every socket reconnects to the new code, so every open device
    // learns within seconds that there is a new version.
    this.send(ws, { t: 'welcome', seq, full, me: { id: att.userId, name: att.name, role: att.role }, v: __APP_VERSION__ });
    const rows = full
      ? this.sql.exec<Row>('SELECT * FROM entities WHERE deleted = 0 ORDER BY seq').toArray()
      : this.sql.exec<Row>('SELECT * FROM entities WHERE seq > ? ORDER BY seq', since).toArray();
    let batch: Entity[] = [];
    let size = 0;
    for (const r of rows) {
      const e = toEntity(r);
      const s = (r.data?.length ?? 0) + 200;
      if (batch.length && size + s > LIMITS.batchBytes) {
        this.send(ws, { t: 'batch', entities: batch });
        batch = [];
        size = 0;
      }
      batch.push(e);
      size += s;
    }
    if (batch.length) this.send(ws, { t: 'batch', entities: batch });
    this.send(ws, { t: 'synced', seq });
    // Someone leads right now: a device that comes (back) follows at once.
    const lead = this.storedLead();
    if (lead && lead.conn !== att.conn) {
      const leading = this.ctx.getWebSockets().some((s) => (s.deserializeAttachment() as Attachment | null)?.conn === lead.conn);
      if (leading) this.send(ws, { t: 'lead', lead: publicLead(lead) });
      else this.endLead();
    }
  }

  // ---------- Leading ("Band folgt mir") ----------

  /**
   * A device that may change the sets plays one for the others to follow: every entry it goes to reaches
   * the other devices in this library at once. Kept only while that device is connected, never in history.
   */
  private lead(ws: WebSocket, att: Attachment, msg: Extract<ClientMessage, { t: 'lead' }>) {
    if (!canWrite(att.role, 'set', att.personal)) throw new ProtocolError('forbidden', 'No permission to lead');
    // Entries of a set have shorter ids than songs and sets ("s1" in older sets).
    if (!ID_RE.test(msg.set) || (msg.item !== null && !/^[A-Za-z0-9_-]{1,64}$/.test(msg.item))) throw new ProtocolError('invalid', 'Invalid id');
    const current = this.storedLead();
    if (msg.item === null) {
      // Ends only its own leading, not someone else's that came after.
      if (current && current.conn === att.conn) this.endLead(ws);
      return;
    }
    const now = Date.now();
    const same = current && current.conn === att.conn && current.set === msg.set;
    const lead: StoredLead = { set: msg.set, item: msg.item, by: { id: att.userId, name: att.name }, since: same ? current.since : now, at: now, conn: att.conn ?? '' };
    this.setKv('lead', JSON.stringify(lead));
    this.broadcast({ t: 'lead', lead: publicLead(lead) }, ws);
  }

  private storedLead(): StoredLead | null {
    const v = this.getKv('lead');
    if (!v) return null;
    try {
      return JSON.parse(v) as StoredLead;
    } catch {
      return null;
    }
  }

  private endLead(except?: WebSocket) {
    this.setKv('lead', '');
    this.broadcast({ t: 'lead', lead: null }, except);
  }

  private checkWrite(att: Attachment, kind: EntityKind, id: string) {
    if (!(kind in KIND_LIMITS)) throw new ProtocolError('invalid', 'Unknown kind');
    if ((kind === 'pref' || kind === 'profile') && !att.personal) throw new ProtocolError('forbidden', 'Personal data belongs in the personal library');
    if (!canWrite(att.role, kind, att.personal)) throw new ProtocolError('forbidden', 'No permission to change this');
    if (!ID_RE.test(id)) throw new ProtocolError('invalid', 'Invalid id');
  }

  private put(ws: WebSocket, att: Attachment, msg: Extract<ClientMessage, { t: 'put' }>) {
    this.checkWrite(att, msg.kind, msg.id);
    const res = this.write(att, msg.kind, msg.id, msg.data, msg.base, msg.baseData);
    this.send(ws, { t: 'ack', op: msg.op, entity: res.entity, merged: res.merged });
    if (res.summary) this.broadcast({ t: 'change', entity: res.entity, summary: res.summary }, ws);
  }

  /**
   * Store a new version (merging with changes made since `base`).
   * Returns no summary when nothing changed.
   */
  private write(
    att: Attachment,
    kind: EntityKind,
    id: string,
    data: unknown,
    base?: number,
    baseData?: unknown,
  ): { entity: Entity; merged: boolean; summary?: ChangeSummary } {
    validateData(kind, data);
    const incoming = data as Record<string, unknown>;
    const encoded = JSON.stringify(incoming);
    if (encoded.length > KIND_LIMITS[kind].bytes) throw new ProtocolError('too-large', 'Too large');

    const cur = this.getRow(kind, id);
    if (!cur || cur.deleted) {
      const n = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM entities WHERE kind = ? AND deleted = 0', kind).one().n;
      if (!cur && n >= KIND_LIMITS[kind].count) throw new ProtocolError('limit', 'Library limit reached');
    }
    const curData = cur && cur.data ? (JSON.parse(cur.data) as Record<string, unknown>) : null;

    let final: Record<string, unknown> = incoming;
    let merged = false;
    if (cur && !cur.deleted && curData && base !== undefined && base !== cur.rev) {
      if (kind === 'song') {
        const b = (baseData as SongData | undefined)?.text;
        const text = typeof b === 'string' ? merge3(b, String(curData.text ?? ''), String(incoming.text ?? '')) : String(incoming.text ?? '');
        final = { ...curData, ...incoming, text };
        merged = text !== incoming.text;
      } else if (kind === 'set') {
        // Entry by entry, and the text of text pages line by line (see mergeSet).
        final = mergeSet(baseData as SetData | undefined, curData as unknown as SetData, incoming as unknown as SetData) as unknown as Record<string, unknown>;
        merged = JSON.stringify(final) !== encoded;
      } else if (kind === 'note' && Array.isArray(incoming.items) && Array.isArray(curData.items)) {
        // Annotation layer: strokes and texts of two people drawing at once both stay.
        const baseItems = (baseData as { items?: unknown } | undefined)?.items;
        const items = mergeItems(
          Array.isArray(baseItems) ? (baseItems as Annotation[]) : null,
          curData.items as Annotation[],
          incoming.items as Annotation[],
        );
        final = { ...curData, ...incoming, items };
        merged = JSON.stringify(final) !== encoded;
      }
    }

    const finalJson = JSON.stringify(final);
    if (cur && !cur.deleted && cur.data === finalJson) return { entity: toEntity(cur), merged: false };

    const at = Date.now();
    const rev = (cur?.rev ?? 0) + 1;
    const seq = this.nextSeq();
    this.sql.exec(
      `INSERT INTO entities (kind, id, rev, data, deleted, by_id, by_name, at, seq) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?)
       ON CONFLICT(kind, id) DO UPDATE SET rev = excluded.rev, data = excluded.data, deleted = 0, by_id = excluded.by_id,
       by_name = excluded.by_name, at = excluded.at, seq = excluded.seq`,
      kind,
      id,
      rev,
      finalJson,
      att.userId,
      att.name,
      at,
      seq,
    );
    if (kind === 'song' || kind === 'set') this.recordHistory(kind, id, rev, finalJson, att, at);

    const entity: Entity = { kind, id, rev, data: final, deleted: false, by: { id: att.userId, name: att.name }, at, seq };
    let summary: ChangeSummary = {};
    try {
      if (kind === 'song') summary = summarizeSong(cur?.deleted ? null : (curData as SongData | null), final as unknown as SongData);
      else if (kind === 'set') summary = summarizeSet(cur?.deleted ? null : (curData as SetData | null), final as unknown as SetData);
    } catch (e) {
      console.error('summary failed', e);
    }
    if (merged) summary.merged = true;
    if (cur?.deleted) summary.restored = true;
    return { entity, merged, summary };
  }

  private setDeleted(ws: WebSocket, att: Attachment, msg: { op: string; kind: EntityKind; id: string }, deleted: boolean) {
    this.checkWrite(att, msg.kind, msg.id);
    const res = this.markDeleted(att, msg.kind, msg.id, deleted);
    this.send(ws, { t: 'ack', op: msg.op, entity: res.entity, merged: false });
    if (res.summary) this.broadcast({ t: 'change', entity: res.entity, summary: res.summary }, ws);
  }

  private markDeleted(att: Attachment, kind: EntityKind, id: string, deleted: boolean): { entity: Entity; summary?: ChangeSummary } {
    const cur = this.getRow(kind, id);
    if (!cur) throw new ProtocolError('not-found', 'Not found');
    if (!!cur.deleted === deleted) return { entity: toEntity(cur) };
    const at = Date.now();
    const seq = this.nextSeq();
    this.sql.exec(
      'UPDATE entities SET deleted = ?, rev = ?, by_id = ?, by_name = ?, at = ?, seq = ? WHERE kind = ? AND id = ?',
      deleted ? 1 : 0,
      cur.rev + 1,
      att.userId,
      att.name,
      at,
      seq,
      kind,
      id,
    );
    const row = this.getRow(kind, id)!;
    const data = row.data ? JSON.parse(row.data) : null;
    if (deleted) void this.ensureAlarm(at);
    return { entity: toEntity(row), summary: deleted ? { deleted: true, title: titleOf(kind, data) } : { restored: true, title: titleOf(kind, data) } };
  }

  // ---------- RPC for the operator (admin area) ----------

  async adminOverview(): Promise<{ counts: Record<string, number>; deleted: number; seq: number; connections: number; bytes: number }> {
    const counts: Record<string, number> = {};
    for (const r of this.sql.exec<{ kind: string; n: number }>('SELECT kind, COUNT(*) AS n FROM entities WHERE deleted = 0 GROUP BY kind').toArray()) counts[r.kind] = r.n;
    const deleted = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM entities WHERE deleted = 1').one().n;
    const bytes = this.sql.exec<{ b: number | null }>('SELECT SUM(LENGTH(data)) AS b FROM entities').one().b ?? 0;
    return { counts, deleted, seq: this.seq(), connections: this.ctx.getWebSockets().length, bytes };
  }

  async adminList(): Promise<Array<{ kind: EntityKind; id: string; rev: number; deleted: boolean; at: number; by: string | null; title?: string; size: number }>> {
    return this.sql
      .exec<Row>('SELECT * FROM entities ORDER BY kind, at DESC')
      .toArray()
      .map((r) => {
        const data = r.data ? JSON.parse(r.data) : null;
        return { kind: r.kind, id: r.id, rev: r.rev, deleted: !!r.deleted, at: r.at, by: r.by_name, title: titleOf(r.kind, data) ?? (r.kind === 'profile' ? data?.name : undefined), size: r.data?.length ?? 0 };
      });
  }

  async adminGet(kind: EntityKind, id: string): Promise<Entity | null> {
    const r = this.getRow(kind, id);
    return r ? toEntity(r) : null;
  }

  async adminPut(kind: EntityKind, id: string, data: unknown, author: { id: string; name: string }): Promise<Entity> {
    if (!(kind in KIND_LIMITS) || !ID_RE.test(id)) throw new Error('invalid');
    const res = this.write({ userId: author.id, name: author.name, role: 'owner', personal: false }, kind, id, data);
    if (res.summary) this.broadcast({ t: 'change', entity: res.entity, summary: res.summary });
    return res.entity;
  }

  async adminSetDeleted(kind: EntityKind, id: string, deleted: boolean, author: { id: string; name: string }): Promise<Entity> {
    const res = this.markDeleted({ userId: author.id, name: author.name, role: 'owner', personal: false }, kind, id, deleted);
    if (res.summary) this.broadcast({ t: 'change', entity: res.entity, summary: res.summary });
    return res.entity;
  }

  private history(ws: WebSocket, msg: { op: string; kind: EntityKind; id: string }) {
    const rows = this.sql
      .exec<{ rev: number; by_id: string | null; by_name: string | null; at: number }>(
        'SELECT rev, by_id, by_name, at FROM history WHERE kind = ? AND id = ? ORDER BY rev DESC',
        msg.kind,
        msg.id,
      )
      .toArray();
    this.send(ws, {
      t: 'history',
      op: msg.op,
      revisions: rows.map((r) => ({ rev: r.rev, at: r.at, by: r.by_id ? { id: r.by_id, name: r.by_name ?? '' } : null })),
    });
  }

  private revision(ws: WebSocket, msg: { op: string; kind: EntityKind; id: string; rev: number }) {
    const row = this.sql
      .exec<{ data: string | null }>('SELECT data FROM history WHERE kind = ? AND id = ? AND rev = ?', msg.kind, msg.id, Number(msg.rev))
      .toArray()[0];
    if (!row) throw new ProtocolError('not-found', 'Revision not found');
    this.send(ws, { t: 'revision', op: msg.op, rev: Number(msg.rev), data: row.data ? JSON.parse(row.data) : null });
  }

  // ---------- Storage helpers ----------

  private recordHistory(kind: EntityKind, id: string, rev: number, data: string, att: Attachment, at: number) {
    const last = this.sql
      .exec<{ rev: number; by_id: string | null; at: number }>(
        'SELECT rev, by_id, at FROM history WHERE kind = ? AND id = ? ORDER BY rev DESC LIMIT 1',
        kind,
        id,
      )
      .toArray()[0];
    if (last && last.by_id === att.userId && at - last.at < LIMITS.historyCoalesceMs) {
      this.sql.exec('UPDATE history SET rev = ?, data = ?, at = ? WHERE kind = ? AND id = ? AND rev = ?', rev, data, at, kind, id, last.rev);
    } else {
      this.sql.exec('INSERT INTO history (kind, id, rev, data, by_id, by_name, at) VALUES (?, ?, ?, ?, ?, ?, ?)', kind, id, rev, data, att.userId, att.name, at);
    }
    this.sql.exec(
      'DELETE FROM history WHERE kind = ? AND id = ? AND rev NOT IN (SELECT rev FROM history WHERE kind = ? AND id = ? ORDER BY rev DESC LIMIT ?)',
      kind,
      id,
      kind,
      id,
      LIMITS.historyPerEntity,
    );
  }

  private async ensureAlarm(at: number) {
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(at + TRASH_MS + 60_000);
  }

  private getRow(kind: EntityKind, id: string): Row | undefined {
    return this.sql.exec<Row>('SELECT * FROM entities WHERE kind = ? AND id = ?', kind, id).toArray()[0];
  }

  private getKv(k: string): string | undefined {
    return this.sql.exec<{ v: string }>('SELECT v FROM kv WHERE k = ?', k).toArray()[0]?.v;
  }

  private setKv(k: string, v: string) {
    this.sql.exec('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, v);
  }

  private seq(): number {
    return Number(this.getKv('seq') ?? 0);
  }

  private nextSeq(): number {
    const n = this.seq() + 1;
    this.setKv('seq', String(n));
    return n;
  }

  private send(ws: WebSocket, msg: ServerMessage) {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // Socket already closed.
    }
  }

  private broadcast(msg: ServerMessage, except?: WebSocket) {
    const text = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === except) continue;
      try {
        ws.send(text);
      } catch {
        // ignore
      }
    }
  }
}

/** The lead as the others get it: without the connection. */
function publicLead({ conn: _, ...lead }: StoredLead): Lead {
  return lead;
}

function toEntity(r: Row): Entity {
  return {
    kind: r.kind,
    id: r.id,
    rev: r.rev,
    data: r.data ? JSON.parse(r.data) : null,
    deleted: !!r.deleted,
    by: r.by_id ? ({ id: r.by_id, name: r.by_name ?? '' } as Author) : null,
    at: r.at,
    seq: r.seq,
  };
}

function titleOf(kind: EntityKind, data: Record<string, unknown> | null): string | undefined {
  if (!data) return undefined;
  if (kind === 'set') return typeof data.title === 'string' ? data.title : undefined;
  if (kind === 'note') return typeof data.text === 'string' ? data.text.slice(0, 80) : Array.isArray(data.items) ? `${data.items.length} × ${data.songId}` : undefined;
  if (kind === 'song' && typeof data.text === 'string') return /\{\s*(?:title|t)\s*:\s*([^}]*)\}/i.exec(data.text)?.[1]?.trim();
  return undefined;
}

function validateData(kind: EntityKind, data: unknown) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new ProtocolError('invalid', 'Data must be an object');
  const d = data as Record<string, unknown>;
  if (kind === 'song' && typeof d.text !== 'string') throw new ProtocolError('invalid', 'Song needs text');
  if (kind === 'set' && (typeof d.title !== 'string' || !Array.isArray(d.items))) throw new ProtocolError('invalid', 'Set needs title and items');
  if (kind === 'note') {
    if (typeof d.songId !== 'string') throw new ProtocolError('invalid', 'Note needs songId');
    if (d.items !== undefined) validateAnnotations(d.items);
    else if (typeof d.text !== 'string') throw new ProtocolError('invalid', 'Note needs text or items');
    if (d.section !== undefined && typeof d.section !== 'string') throw new ProtocolError('invalid', 'Invalid section');
    if (d.line !== undefined && (!Number.isInteger(d.line) || (d.line as number) < 0)) throw new ProtocolError('invalid', 'Invalid line');
    if (d.color !== undefined && !(NOTE_COLORS as readonly unknown[]).includes(d.color)) throw new ProtocolError('invalid', 'Invalid colour');
  }
}

const finite = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

function validateAnnotations(items: unknown) {
  if (!Array.isArray(items) || items.length > LIMITS.annotationsPerLayer) throw new ProtocolError('invalid', 'Invalid annotations');
  for (const raw of items) {
    const a = raw as Record<string, unknown>;
    const ok =
      a &&
      typeof a === 'object' &&
      typeof a.id === 'string' &&
      a.id.length <= 40 &&
      typeof a.anchor === 'string' &&
      a.anchor.length <= 160 &&
      (a.group === undefined || (typeof a.group === 'string' && a.group.length <= 40)) &&
      (a.span === undefined ||
        (Array.isArray(a.span) && a.span.length === 2 && a.span.every((k) => typeof k === 'string' && k.length <= 160))) &&
      isAnnotationColor(a.color) &&
      ((a.type === 'ink' &&
        (a.tool === 'pen' || a.tool === 'marker') &&
        finite(a.width) &&
        Array.isArray(a.points) &&
        a.points.length % 2 === 0 &&
        a.points.length <= 8000 &&
        a.points.every(finite)) ||
        (a.type === 'text' && typeof a.text === 'string' && a.text.length <= 2000 && finite(a.x) && finite(a.y) && (a.size === undefined || finite(a.size))));
    if (!ok) throw new ProtocolError('invalid', 'Invalid annotation');
  }
}
