import { describe, expect, it } from 'vitest';
import type { SetData } from '@cantional/sync';
import { newestCopy, relinkSet } from '../src/client/lib/linked.ts';

describe('one song in several libraries', () => {
  it('takes the newest version from the server', () => {
    const a = { room: 'me', at: 100, pending: null };
    const b = { room: 'team', at: 300, pending: null };
    const c = { room: 'other', at: 200, pending: null };
    expect(newestCopy([a, b, c])).toBe(b);
  });

  it('prefers a change made here over anything from the server', () => {
    const local = { room: 'me', at: 50, pending: 'put' as const };
    const server = { room: 'team', at: 900, pending: null };
    expect(newestCopy([server, local])).toBe(local);
  });

  it('does not treat a restore from the trash as a new version', () => {
    const restored = { room: 'me', at: 999, pending: 'restore' as const };
    const server = { room: 'team', at: 300, pending: null };
    expect(newestCopy([server, restored])).toBe(restored);
    expect(newestCopy([{ ...restored, at: 10 }, server])).toBe(server);
  });
});

describe('team sets pointing to other libraries', () => {
  const set: SetData = {
    title: 'Sonntag',
    items: [
      { id: '1', type: 'song', songId: 's1', roomId: 'personal' },
      { id: '2', type: 'song', songId: 's2', roomId: 'team' },
      { id: '3', type: 'heading', title: 'Abendmahl' },
      { id: '4', type: 'song', songId: 's1', roomId: 'personal' },
      { id: '5', type: 'song', songId: 's9', roomId: 'someone-elses' },
    ],
  };

  it('moves items to the team and lists the songs to copy once', () => {
    const fix = relinkSet(set, 'team', (room) => room === 'personal');
    expect(fix?.copy).toEqual([{ from: 'personal', songId: 's1' }]);
    expect(fix?.set.items.map((i) => i.roomId)).toEqual(['team', 'team', undefined, 'team', 'someone-elses']);
    expect(fix?.set.title).toBe('Sonntag');
  });

  it('leaves sets alone that only use their own songs', () => {
    expect(relinkSet({ title: 'x', items: [set.items[1], set.items[2]] }, 'team', () => true)).toBeNull();
  });
});
