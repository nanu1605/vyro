// Game clips (3.6; the owner, 2026-12-22, chose "Game clips"): the last moments of a game, kept in
// memory while it is played and saved as a video on a key (`clokrix_core::clips`,
// src-tauri/src/clips.rs). The words and choices of the Gaming tab's card.

import { call } from './controls';
import { fmtDateTime } from './format';
import type { Clip, ClipSettings } from './types';

export type ClipsNow =
  | { state: 'idle' }
  | { state: 'starting' | 'away'; game: string }
  | { state: 'recording'; game: string; width: number; height: number; fps: number; encoder: string | null }
  | { state: 'failed'; game: string; why: string };

export interface ClipsView {
  settings: ClipSettings;
  now: ClipsNow;
  /** Another program has the key. */
  keyTaken: boolean;
  /** What the last seconds take in memory while a game is played, in MB. */
  memory: number;
}

export interface ClipSaid {
  file: string | null;
  /** Why it was not saved. */
  why: string | null;
}

export type ClipDeed = 'play' | 'show' | 'copy' | 'delete';

export const getClips = (): Promise<ClipsView> => call('get_clips');
export const setClips = (settings: ClipSettings): Promise<ClipsView> => call('set_clips', { settings });
export const saveClip = (): Promise<void> => call('save_clip');
export const savedClips = (): Promise<Clip[]> => call('saved_clips');
export const clipAction = (file: string, action: ClipDeed): Promise<void> => call('clip_action', { file, action });
export const openClipsFolder = (): Promise<void> => call('open_clips_folder');

const pictures = new Map<string, Promise<string | null>>();
/** A picture from a clip, asked for once. */
export function clipPicture(c: Clip): Promise<string | null> {
  const key = `${c.file}|${c.at}`;
  let p = pictures.get(key);
  if (!p) {
    p = call<string | null>('clip_picture', { file: c.file }).catch(() => null);
    pictures.set(key, p);
  }
  return p;
}

/** The same choices as the app's (`LENGTHS`, `HEIGHTS`, `RATES` and `KEYS`). */
export const LENGTHS = [
  { value: 15, label: 'Last 15 seconds' },
  { value: 30, label: 'Last 30 seconds' },
  { value: 60, label: 'Last minute' },
  { value: 120, label: 'Last 2 minutes' },
];
export const HEIGHTS = [
  { value: 720, label: '720p' },
  { value: 1080, label: '1080p' },
  { value: 1440, label: '1440p' },
];
export const RATES = [
  { value: 30, label: '30 FPS' },
  { value: 60, label: '60 FPS' },
];
export const KEYS = [
  ...['Alt+F8', 'Alt+F7', 'Ctrl+Shift+F8', 'Ctrl+Shift+F9', 'F8', 'F9', 'Pause', 'ScrollLock'].map((value) => ({ value, label: keyLabel(value) })),
  { value: '', label: 'No key' },
];

export function keyLabel(key: string): string {
  return key.replaceAll('+', ' + ').replace('ScrollLock', 'Scroll Lock');
}

/** "30 seconds", "minute": what a key press or the button saves. */
export function span(secs: number): string {
  return secs === 60 ? 'minute' : secs % 60 === 0 ? `${secs / 60} minutes` : `${secs} seconds`;
}

/** Whose encoder it is, from the name it gives itself ("NVIDIA H.264 Encoder MFT"). */
export function encoderWords(name: string): string {
  const who = ['NVIDIA', 'AMD', 'Intel'].find((w) => name.toLowerCase().includes(w.toLowerCase()));
  return who ? `your ${who} graphics card` : 'your graphics card';
}

/** How it goes, in a line; `null` while there is nothing to say. */
export function nowWords(v: ClipsView): { text: string; warn: boolean } | null {
  const n = v.now;
  if (!v.settings.on) return null;
  switch (n.state) {
    case 'idle':
      return { text: 'Ready. It begins with the next game you play.', warn: false };
    case 'starting':
      return { text: `Starting with ${n.game}…`, warn: false };
    case 'recording': {
      const how = `${n.width} × ${n.height} at ${n.fps} FPS`;
      return n.encoder
        ? { text: `Recording ${n.game}: ${how}, encoded by ${encoderWords(n.encoder)}.`, warn: false }
        : { text: `Recording ${n.game}: ${how}, encoded by the processor. Your graphics card has no video encoder that Clokrix can use, so this takes some speed from the game.`, warn: true };
    }
    case 'away':
      return { text: `${n.game} is not in front, so nothing is being recorded. You can still save what there is.`, warn: false };
    case 'failed':
      return { text: `${n.game} cannot be recorded: ${n.why}.`, warn: true };
  }
}

/** Whether there is something the button could save. */
export const canSave = (v: ClipsView): boolean => v.settings.on && (v.now.state === 'recording' || v.now.state === 'away');

export function clipLength(secs: number | null): string | null {
  if (secs === null) return null;
  const s = Math.round(secs);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function clipSize(bytes: number): string {
  const mb = bytes / 1_048_576;
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.max(1, Math.round(mb))} MB`;
}

/** "Dec 22, 2026, 06:30 PM · 41 MB". */
export const clipLine = (c: Clip): string => `${fmtDateTime(c.at)} · ${clipSize(c.bytes)}`;
