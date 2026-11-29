// Browser preview of the Lighting view (2.6): OpenRGB with three devices (constructed), and the
// colour following a screen that cycles slowly through a few scenes. `?openrgb=missing` (2.6.1):
// OpenRGB is not on the PC until Set up OpenRGB, which downloads, installs and starts it.
// `?others=msi` (2.6.2): MSI Center's Mystic Light runs, and a board's fan header has no LEDs set,
// until its count is set (2.6.3). `?mystic` (2.6.4): MSI Center's Mystic Light runs and the
// service can drive through it once MSI's kit is set up; its areas then replace OpenRGB's board.

import type { LightDevice, LightingSettings, LightingStatus, LightLink, MysticArea, MysticState, OtherLighting, Rgb8, SetupStep, ZoneSize } from './types';
import type { LightingView } from './ipc';

let settings: LightingSettings = {
  on: false,
  monitor: 0,
  devices: ['a1b2c3d4e5f60718'],
  speed: 'auto',
  brightness: 100,
  noColour: 'white',
};

const DEVICES: Array<Omit<LightDevice, 'picked'>> = [
  { id: 'a1b2c3d4e5f60718', name: 'Constructed RGB Keyboard', kind: 'Keyboard', leds: 104, direct: true, slow: false, zones: [], through: null },
  { id: 'b2c3d4e5f6071829', name: 'Constructed Gaming Mouse', kind: 'Mouse', leds: 3, direct: true, slow: false, zones: [], through: null },
  { id: 'c3d4e5f607182930', name: 'Constructed DDR5 Module', kind: 'Memory', leds: 8, direct: true, slow: true, zones: [], through: null },
  { id: 'd4e5f60718293041', name: 'Constructed Light Strip', kind: 'LED strip', leds: 30, direct: false, slow: false, zones: [], through: null },
];

const query = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
const mysticOn = query?.has('mystic') ?? false;
const msi = query?.get('others') === 'msi' || mysticOn;
const BOARD: Omit<LightDevice, 'picked'> = {
  id: 'e5f6071829304152',
  name: 'Constructed Motherboard',
  kind: 'Motherboard',
  leds: 6,
  direct: true,
  slow: false,
  zones: [{ name: 'JRAINBOW1', leds: 0, min: 0, max: 240 }],
  through: null,
};
// MSI Center's areas as MSI's kit lists them (constructed).
const AREAS: MysticArea[] = [
  { kind: 'MSI_MB', index: 0, name: 'JRGB1', steady: true },
  { kind: 'MSI_MB', index: 1, name: 'JRAINBOW1', steady: true },
  { kind: 'MSI_MB', index: 2, name: 'JRAINBOW2', steady: true },
  { kind: 'MSI_MB', index: 3, name: 'JCORSAIR1', steady: false },
];
let mystic: MysticState = mysticOn ? 'notSetUp' : 'noService';
const MSI: OtherLighting = {
  name: "MSI Center's Mystic Light",
  services: ['LightKeeperService', 'Mystic_Light_Service'],
  processes: [],
  remedy: "remove Mystic Light in MSI Center's Features",
};

const SCENES: Rgb8[] = [
  { r: 255, g: 40, b: 20 },
  { r: 20, g: 120, b: 255 },
  { r: 40, g: 220, b: 90 },
  { r: 255, g: 170, b: 20 },
];

type Phase = 'missing' | SetupStep | 'starting' | 'connected';
let phase: Phase = query?.get('openrgb') === 'missing' ? 'missing' : 'connected';

function status(): LightingStatus {
  const scene = SCENES[Math.floor(Date.now() / 3000) % SCENES.length]!;
  const connected = settings.on && phase === 'connected';
  const answering = settings.on && mystic === 'answering';
  const areas: LightDevice[] = answering
    ? AREAS.map((a) => {
        const id = `mystic:${a.kind}:${a.index}`;
        return { id, name: a.name, kind: 'Motherboard', leds: 0, direct: a.steady, slow: false, zones: [], through: 'MSI Center', picked: settings.devices.includes(id) };
      })
    : [];
  let link: LightLink = 'off';
  if (settings.on) {
    link = phase === 'downloading' || phase === 'installing' ? 'settingUp' : phase;
  }
  return {
    link,
    devices: [
      ...(connected
        ? [...DEVICES, ...(msi && !answering ? [BOARD] : [])].map((d) => ({ ...d, zones: d.zones.map((z) => ({ ...z })), picked: settings.devices.includes(d.id) }))
        : []),
      ...areas,
    ],
    colour: settings.on ? scene : null,
    capture: settings.on ? 'Desktop Duplication' : null,
    held: null,
    setup: phase === 'downloading' || phase === 'installing' ? phase : null,
    offer: '1.1',
    others: settings.on && msi && !mysticOn ? [MSI] : [],
    mystic: { state: settings.on ? mystic : 'noService', areas: answering ? AREAS.map((a) => ({ ...a })) : [], note: null },
    msiCenter: settings.on && msi,
    msiDevice: connected && msi,
  };
}

export async function simSetUpMystic(): Promise<void> {
  if (mystic !== 'notSetUp') return;
  mystic = 'settingUp';
  setTimeout(() => (mystic = 'starting'), 1000);
  setTimeout(() => (mystic = 'answering'), 2000);
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function simSetUpOpenRgb(): Promise<string> {
  if (phase !== 'missing') return 'OpenRGB is on this PC already.';
  phase = 'downloading';
  await pause(1200);
  phase = 'installing';
  await pause(1200);
  phase = 'starting';
  setTimeout(() => (phase = 'connected'), 1500);
  return 'OpenRGB 1.1 is set up: Clokrix finds your devices in a moment.';
}

const view = (): LightingView => ({ settings: { ...settings }, status: status(), monitors: 2 });

export function simLighting(): LightingView {
  return view();
}

export function simSetLighting(next: LightingSettings): LightingView {
  settings = { ...next, brightness: Math.min(100, Math.max(10, next.brightness)) };
  return view();
}

export function simSetLightZone(size: ZoneSize): void {
  if (!settings.on) throw new Error('Turn ambient lighting on first.');
  const d = [...DEVICES, BOARD].find((x) => x.id === size.device);
  const z = d?.zones.find((x) => x.name === size.zone);
  if (!d || !z) return;
  d.leds += Math.min(z.max, Math.max(z.min, size.leds)) - z.leds;
  z.leds = Math.min(z.max, Math.max(z.min, size.leds));
}

export function simWatchLighting(): LightingStatus {
  return status();
}

export function simOnLighting(cb: (s: LightingStatus) => void): () => void {
  const t = setInterval(() => cb(status()), 500);
  return () => clearInterval(t);
}
