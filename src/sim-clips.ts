// Game clips in the browser preview (3.6): constructed clips with drawn pictures, and a recorder
// that follows the preview's game. `?clips=idle`, `away`, `cpu`, `failed`, `key` and `none` show
// the card's other states.

import type { ClipDeed, ClipSaid, ClipsNow, ClipsView } from './clips';
import type { Clip, ClipSettings } from './types';

const how = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('clips');
const views = new Set<(v: ClipsView) => void>();
const saids = new Set<(s: ClipSaid) => void>();
const GAME = 'Cyberpunk 2077';
const DAY = 86_400;

let settings: ClipSettings = { on: how !== null && how !== 'none', secs: 30, height: 1080, fps: 60, sound: true, key: 'Alt+F8' };

function constructed(game: string, ago: number, secs: number, mb: number): Clip {
  const at = Math.floor(Date.now() / 1000) - ago;
  const d = new Date(at * 1000);
  const two = (n: number): string => String(n).padStart(2, '0');
  const stamp = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}`;
  return { file: `${game} ${stamp}.mp4`, game, at, secs, bytes: mb * 1_048_576 };
}
let clips: Clip[] =
  how === 'none'
    ? []
    : [
        constructed('Hades II', 3 * DAY + 900, 31.4, 58),
        constructed('Counter-Strike 2', 5 * DAY, 30.2, 57),
        constructed('Counter-Strike 2', 5 * DAY + 1500, 31.9, 60),
        constructed('Rocket League', 9 * DAY, 61.1, 118),
        constructed("Baldur's Gate 3", 12 * DAY, 121.7, 236),
        constructed('Elden Ring', 20 * DAY, 30.8, 59),
        constructed('Trackmania', 31 * DAY, 15.6, 30),
      ];

function now(): ClipsNow {
  if (!settings.on || how === 'idle') return { state: 'idle' };
  if (how === 'away') return { state: 'away', game: GAME };
  if (how === 'failed') return { state: 'failed', game: GAME, why: 'the display is turned on its side' };
  const cpu = how === 'cpu';
  const height = cpu ? 720 : settings.height;
  return { state: 'recording', game: GAME, width: (height * 16) / 9, height, fps: cpu ? 30 : settings.fps, encoder: cpu ? null : 'NVIDIA H.264 Encoder MFT' };
}

function view(): ClipsView {
  // As `Settings::memory` works it out.
  const rate = (((settings.height * 16) / 9) * settings.height * (settings.fps > 30 ? 60 : 40) * 13) / 100 / 8;
  const memory = Math.floor((rate + (settings.sound ? 192_000 : 0)) / 1e6) * (settings.secs + 2);
  return structuredClone({ settings, now: now(), keyTaken: how === 'key', memory });
}

/** A constructed scene in place of the clip's own picture. */
function picture(c: Clip): string {
  let h = 0;
  for (const ch of c.file) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="hsl(${h} 75% 52%)"/><stop offset="1" stop-color="hsl(${(h + 50) % 360} 65% 20%)"/></linearGradient></defs><path fill="url(#a)" d="M0 0h160v90H0z"/><circle cx="${30 + (h % 100)}" cy="30" r="13" fill="hsl(${(h + 30) % 360} 95% 80%)"/><path fill="hsl(${(h + 50) % 360} 50% 16%)" d="M0 62l26-22 20 15 30-29 26 24 22-14 36 27v27H0z"/><path fill="hsl(${(h + 60) % 360} 55% 9%)" d="M0 75l40-12 34 9 38-13 48 14v17H0z"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function simClips(cmd: string, args: Record<string, unknown>): unknown {
  switch (cmd) {
    case 'get_clips':
      return view();
    case 'set_clips': {
      settings = structuredClone(args.settings as ClipSettings);
      const v = view();
      for (const cb of views) cb(v);
      return v;
    }
    case 'save_clip': {
      const c = constructed(GAME, 0, settings.secs + 1.2, Math.round(settings.secs * 1.9));
      clips = [c, ...clips.filter((x) => x.file !== c.file)];
      for (const cb of saids) cb({ file: c.file, why: null });
      return null;
    }
    case 'saved_clips':
      return clips;
    case 'clip_picture': {
      const c = clips.find((x) => x.file === args.file);
      return c ? picture(c) : null;
    }
    case 'clip_action':
      if ((args.action as ClipDeed) === 'delete') clips = clips.filter((c) => c.file !== args.file);
      return null;
    default:
      return null;
  }
}

export function onSimClips(cb: (v: ClipsView) => void): () => void {
  views.add(cb);
  return () => views.delete(cb);
}
export function onSimClipSaved(cb: (s: ClipSaid) => void): () => void {
  saids.add(cb);
  return () => saids.delete(cb);
}
