import { describe, expect, it } from 'vitest';
import { canSave, clipLength, clipSize, encoderWords, HEIGHTS, KEYS, keyLabel, LENGTHS, nowWords, RATES, span, type ClipsNow, type ClipsView } from './clips';
import { simClips } from './sim-clips';
import type { Clip } from './types';

const view = (now: ClipsNow, on = true): ClipsView => ({
  settings: { on, secs: 30, height: 1080, fps: 60, sound: true, key: 'Alt+F8' },
  now,
  keyTaken: false,
  memory: 64,
});
const game = 'Hades II';
const recording = { state: 'recording', game, width: 1920, height: 1080, fps: 60 } as const;

describe('game clips', () => {
  it('says what a press saves', () => {
    expect([15, 30, 60, 120].map(span)).toEqual(['15 seconds', '30 seconds', 'minute', '2 minutes']);
    expect(keyLabel('Ctrl+Shift+F9')).toBe('Ctrl + Shift + F9');
    expect(keyLabel('ScrollLock')).toBe('Scroll Lock');
  });

  it('offers a choice for every default', () => {
    const s = view({ state: 'idle' }).settings;
    expect(LENGTHS.some((o) => o.value === s.secs)).toBe(true);
    expect(HEIGHTS.some((o) => o.value === s.height)).toBe(true);
    expect(RATES.some((o) => o.value === s.fps)).toBe(true);
    expect(KEYS.some((o) => o.value === s.key)).toBe(true);
    expect(KEYS.at(-1)).toEqual({ value: '', label: 'No key' });
  });

  it('says how it goes, and warns when the processor does it', () => {
    expect(nowWords(view({ state: 'idle' }, false))).toBeNull();
    expect(nowWords(view({ state: 'idle' }))?.text).toContain('next game');
    const card = nowWords(view({ ...recording, encoder: 'NVIDIA H.264 Encoder MFT' }));
    expect(card).toEqual({ text: 'Recording Hades II: 1920 × 1080 at 60 FPS, encoded by your NVIDIA graphics card.', warn: false });
    expect(nowWords(view({ ...recording, encoder: null }))?.warn).toBe(true);
    expect(nowWords(view({ state: 'failed', game, why: 'no display' }))?.text).toBe('Hades II cannot be recorded: no display.');
    expect(encoderWords('AMDh264Encoder')).toBe('your AMD graphics card');
    expect(encoderWords('Intel® Quick Sync Video H.264 Encoder MFT')).toBe('your Intel graphics card');
    expect(encoderWords('Something else')).toBe('your graphics card');
  });

  it('saves only while there is something to save', () => {
    expect(canSave(view({ ...recording, encoder: null }))).toBe(true);
    expect(canSave(view({ state: 'away', game }))).toBe(true);
    expect(canSave(view({ state: 'starting', game }))).toBe(false);
    expect(canSave(view({ state: 'idle' }))).toBe(false);
    expect(canSave(view({ state: 'away', game }, false))).toBe(false);
  });

  it('writes lengths and sizes', () => {
    expect([null, 9.6, 61.2, 121.7].map(clipLength)).toEqual([null, '0:10', '1:01', '2:02']);
    expect(clipSize(100)).toBe('1 MB');
    expect(clipSize(58 * 1_048_576)).toBe('58 MB');
    expect(clipSize(1.5 * 1024 * 1_048_576)).toBe('1.5 GB');
  });

  it('the preview keeps, saves and deletes', () => {
    const before = (simClips('saved_clips', {}) as Clip[]).length;
    expect((simClips('get_clips', {}) as ClipsView).settings.on).toBe(false);
    simClips('save_clip', {});
    const clips = simClips('saved_clips', {}) as Clip[];
    expect(clips.length).toBe(before + 1);
    expect(clips[0]!.game).toBe('Cyberpunk 2077');
    expect(simClips('clip_picture', { file: clips[0]!.file })).toMatch(/^data:image/);
    simClips('clip_action', { file: clips[0]!.file, action: 'delete' });
    expect((simClips('saved_clips', {}) as Clip[]).length).toBe(before);
  });
});
