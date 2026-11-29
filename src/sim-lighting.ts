// Browser preview of the Lighting view (2.6): OpenRGB with three devices (constructed), and the
// colour following a screen that cycles slowly through a few scenes. `?openrgb=missing` (2.6.1):
// OpenRGB is not on the PC until Set up OpenRGB, which downloads, installs and starts it.
// `?others=msi` (2.6.2): MSI Center's Mystic Light runs, and a board's fan header has no LEDs set,
// until its count is set (2.6.3). `?mystic` (2.6.4): MSI Center's Mystic Light runs and the
// service can drive through it once MSI's kit is set up; its areas then replace OpenRGB's board.
// The owner's four headers, with constructed style lists, and JCORSAIR1 (constructed) with no
// single-colour style. `?mystic=refuse`: JARGB_V2_2 refuses its colour once ticked.
// `?royal` (2.6.5): the owner's Royal Kludge RK61, lit by Clokrix itself, and a constructed mouse
// nothing lights. `?royal=other`: an RK61 Clokrix doesn't drive yet (constructed id), named
// among the devices nothing lights. Its fade test (2.6.5) runs as the app's does, its times
// shortened for the check (constructed).

import type { LightDevice, LightingSettings, LightingStatus, LightLink, MysticArea, MysticState, OtherLighting, Rgb8, RoyalTestAsk, RoyalTestStatus, SetupStep, UnlitDevice, ZoneSize } from './types';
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
  { id: 'a1b2c3d4e5f60718', name: 'Constructed RGB Keyboard', kind: 'Keyboard', leds: 104, direct: true, slow: false, zones: [], through: null, note: null },
  { id: 'b2c3d4e5f6071829', name: 'Constructed Gaming Mouse', kind: 'Mouse', leds: 3, direct: true, slow: false, zones: [], through: null, note: null },
  { id: 'c3d4e5f607182930', name: 'Constructed DDR5 Module', kind: 'Memory', leds: 8, direct: true, slow: true, zones: [], through: null, note: null },
  { id: 'd4e5f60718293041', name: 'Constructed Light Strip', kind: 'LED strip', leds: 30, direct: false, slow: false, zones: [], through: null, note: null },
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
  note: null,
};
// The single-colour style among an area's styles, as the service picks it (`mystic::single`).
const SINGLE = ['steady', 'noanimation', 'static'];
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const single = (styles: string[]) => SINGLE.map((w) => styles.find((s) => plain(s) === w)).find((s) => s !== undefined) ?? null;
const area = (index: number, name: string, styles: string[]): MysticArea => ({ kind: 'MSI_MB', index, name, single: single(styles), styles, problem: null });
// MSI Center's areas as MSI's kit lists them: the owner's header names, styles constructed.
const AREAS: MysticArea[] = [
  area(0, 'JRGB1', ['Off', 'NoAnimation', 'Breathing']),
  area(1, 'JRGB2', ['Off', 'NoAnimation', 'Breathing']),
  area(2, 'JARGB_V2_1', ['NoAnimation', 'Rainbow', 'Meteor']),
  area(3, 'JARGB_V2_2', ['No animation', 'Rainbow', 'Meteor']),
  area(4, 'JCORSAIR1', ['Rainbow', 'Meteor']),
];
const refusing = query?.get('mystic') === 'refuse';
let refused = false;
// Why an area cannot follow the screen, as the service words it (`mystic::why_not`).
function why(a: MysticArea): string | null {
  if (a.problem) return `MSI Center refused its colour (${a.problem.replace(/\.$/, '')}); turn lighting off and on to try again`;
  if (a.single) return null;
  return a.styles.length === 0
    ? 'MSI Center lists no styles for it, so it cannot follow the screen'
    : `MSI Center offers no single-colour style for it, so it cannot follow the screen (it offers: ${a.styles.join(', ')})`;
}
let mystic: MysticState = mysticOn ? 'notSetUp' : 'noService';
// The Royal Kludge keyboard as `royal::info` lists it, and the devices nothing lights.
const royal = query?.get('royal') ?? null;
const RK61: Omit<LightDevice, 'picked'> = {
  id: 'royal-258a-004a',
  name: 'Royal Kludge RK61',
  kind: 'Keyboard',
  leds: 0,
  direct: true,
  slow: false,
  zones: [],
  through: 'its USB cable',
  note:
    "a colour as the screen's changes, up to 3 a second so its lights don't flicker, kept by it only " +
    'until it is unplugged',
};
const UNLIT: UnlitDevice[] = [
  ...(royal === 'other' ? [{ name: 'RK61', kind: 'Keyboard', ids: '258A:0060' }] : []),
  { name: 'Constructed Office Mouse', kind: 'Mouse', ids: '1A2C:0042' },
];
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

// The fade test, as `royal::Test` runs it: 21 colours over 3 seconds, then the check.
const NO_TEST: RoyalTestStatus = {
  step: null,
  colours: 0,
  slowestMs: null,
  checked: false,
  failed: null,
};
let test: RoyalTestStatus = { ...NO_TEST };

export async function simRoyalTest(ask: RoyalTestAsk): Promise<void> {
  if (!settings.on) throw new Error('Turn ambient lighting on first.');
  if (test.step === 'fading' || test.step === 'checking') return;
  if (ask === 'fade') {
    test = { ...NO_TEST, step: 'fading' };
    setTimeout(() => (test = { ...test, step: 'faded', colours: 21, slowestMs: 12 }), 3000);
  } else if (test.colours > 0) {
    test = { ...test, step: 'checking', checked: true, failed: null };
    setTimeout(() => (test = { ...test, step: 'done' }), 3000);
  }
}

type Phase = 'missing' | SetupStep | 'starting' | 'connected';
let phase: Phase = query?.get('openrgb') === 'missing' ? 'missing' : 'connected';

function status(): LightingStatus {
  if (!settings.on) test = { ...NO_TEST };
  const scene = SCENES[Math.floor(Date.now() / 3000) % SCENES.length]!;
  const connected = settings.on && phase === 'connected';
  const answering = settings.on && mystic === 'answering';
  const id = (a: MysticArea) => `mystic:${a.kind}:${a.index}`;
  // A refusal lasts until lighting is released: off, or no MSI light ticked.
  if (!settings.on || !AREAS.some((a) => settings.devices.includes(id(a)))) refused = false;
  if (refusing && answering && settings.devices.includes('mystic:MSI_MB:3')) refused = true;
  const now = AREAS.map((a) => ({ ...a, problem: refused && a.index === 3 ? 'That light does not take this.' : null }));
  const areas: LightDevice[] = answering
    ? now.map((a) => {
        const note = why(a);
        return { id: id(a), name: a.name, kind: 'Motherboard', leds: 0, direct: note === null, slow: false, zones: [], through: 'MSI Center', note, picked: settings.devices.includes(id(a)) };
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
      ...(settings.on && royal === '' ? [{ ...RK61, picked: settings.devices.includes(RK61.id) }] : []),
    ],
    colour: settings.on ? scene : null,
    capture: settings.on ? 'Desktop Duplication' : null,
    held: null,
    setup: phase === 'downloading' || phase === 'installing' ? phase : null,
    offer: '1.1',
    others: settings.on && msi && !mysticOn ? [MSI] : [],
    mystic: {
      state: settings.on ? mystic : 'noService',
      areas: answering ? now : [],
      note: null,
      // As fast as Clokrix sends, while a light takes the colour (`mystic::pace_of`).
      pace: answering && settings.devices.some((d) => d.startsWith('mystic:')) ? 30 : null,
    },
    msiCenter: settings.on && msi,
    msiDevice: connected && msi,
    unlit: connected && royal !== null ? UNLIT : [],
    royalTest: { ...test },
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
