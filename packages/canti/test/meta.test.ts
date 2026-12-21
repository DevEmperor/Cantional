import { describe, expect, it } from 'vitest';
import { importText, metaFromLine, parse, parseTempo, songInfo } from '../src/index.ts';

describe('tempo values', () => {
  it('reads the number however it is written', () => {
    expect(parseTempo('84')).toBe(84);
    expect(parseTempo('84 BPM')).toBe(84);
    expect(parseTempo('72,5')).toBe(72.5);
    expect(parseTempo('♩ = 120')).toBe(120);
    expect(parseTempo('60-64')).toBe(60);
    expect(parseTempo('schnell')).toBeUndefined();
    expect(parseTempo('5')).toBeUndefined();
  });

  it('gives the song tempo for {tempo: 84 BPM}', () => {
    expect(songInfo(parse('{title: T}\n{tempo: 84 BPM}\n{time: 6/8}')).tempo).toBe(84);
  });
});

describe('song details in plain text', () => {
  it('recognises single and combined lines', () => {
    expect(metaFromLine('Tempo: 84')).toEqual(['{tempo: 84}']);
    expect(metaFromLine('84 BPM')).toEqual(['{tempo: 84}']);
    expect(metaFromLine('Takt: 3/4')).toEqual(['{time: 3/4}']);
    expect(metaFromLine('Key - G | Tempo - 64 | Time - 3/4')).toEqual(['{key: G}', '{tempo: 64}', '{time: 3/4}']);
  });

  it('takes a bare key or time only beside other details', () => {
    expect(metaFromLine('Dm | 4/4')).toEqual(['{key: Dm}', '{time: 4/4}']);
    expect(metaFromLine('Tonart A · 6/8')).toEqual(['{key: A}', '{time: 6/8}']);
    expect(metaFromLine('F | 76 BPM in 4/4')).toEqual(['{key: F}', '{tempo: 76}', '{time: 4/4}']);
    expect(metaFromLine('3/4')).toBeNull();
    expect(metaFromLine('Capo: 2')).toEqual(['{capo: 2}']);
  });

  it('leaves lyrics alone', () => {
    expect(metaFromLine('Time to praise the Lord')).toBeNull();
    expect(metaFromLine('Key of David')).toBeNull();
    expect(metaFromLine('Großer Gott, wir loben dich')).toBeNull();
  });

  it('takes the details from the head of an imported text file', () => {
    const text = [
      'Amazing Grace',
      'Key: G | Tempo: 84 | Time: 3/4',
      '',
      'Verse 1',
      'G        G7      C       G',
      'Amazing grace, how sweet the sound',
      'Tempo: 90',
    ].join('\n');
    const info = songInfo(importText(text).song);
    expect(info.title).toBe('Amazing Grace');
    expect(info.key).toBe('G');
    expect(info.tempo).toBe(84);
    expect(info.time).toBe('3/4');
    // Further down it is part of the song, not a detail.
    expect(importText(text).text).toContain('Tempo: 90');
  });
});
