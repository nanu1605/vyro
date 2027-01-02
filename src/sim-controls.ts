// The browser preview's Windows settings (3.0): a constructed PC that answers like the app does,
// keeps "Changes Clokrix made" with the app's rules (control::log), and can be changed and
// undone. Every value here is constructed. As a laptop (`localStorage['clokrix.sim.form'] =
// 'laptop'`, or `?battery=1`), it has a battery and a lid. As a Mac (`?mac`, 3.2) it is a
// constructed MacBook Pro with macOS's settings.

import type {
  InstalledGame,
  BatteryHealth,
  Bloat,
  BloatItem,
  CapacityPoint,
  Change,
  Cleanup,
  DisplayControls,
  DnsAdapter,
  FolderSize,
  PowerSettings,
  RadioState,
  Restart,
  MacAgent,
  MacAppearance,
  MacEnergySource,
  MacLoginItem,
  MacUpdate,
  Setting,
  SoundDevice,
  TuneStep,
  TuneStepId,
  TuneTip,
  WifiNetwork,
  WindowsGaming,
} from './types';
import type { ChangeList, GameGraphics } from './controls';
import type { BloatDone } from './bloat';
import { SAMPLE_SESSIONS } from './sim-game';
import type { TunedView, TuneView } from './tuning';
import { isMac } from './platform';

function laptop(): boolean {
  // The preview's Mac (3.1) is a MacBook Pro.
  if (isMac) return true;
  try {
    return localStorage.getItem('clokrix.sim.form') === 'laptop' || new URLSearchParams(location.search).has('battery');
  } catch {
    return false;
  }
}

const now = (): number => Math.floor(Date.now() / 1000);
const BALANCED = '381b4222-f694-41f0-9685-ff5bb260df2e';

const state = {
  power: {
    mode: 'balanced',
    modes: true,
    plans: [
      { guid: BALANCED, name: 'Balanced', active: true },
      { guid: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', name: 'High performance', active: false },
      { guid: 'a1841308-3541-4fab-bc81-f71556f20b4a', name: 'Power saver', active: false },
    ],
    screen: { ac: 10, dc: 5 },
    sleep: { ac: 30, dc: 15 },
    lid: { ac: 'sleep', dc: 'sleep' },
    button: { ac: 'sleep', dc: 'sleep' },
    battery: false,
  } as PowerSettings,
  gaming: { gameMode: true, scheduling: { on: true, active: true }, windowed: true, vrr: false } as WindowsGaming,
  graphics: new Map<string, GameGraphics>([
    ['cyberpunk2077.exe', { path: 'C:\\Games\\Cyberpunk 2077\\bin\\x64\\Cyberpunk2077.exe', gpu: 'performance', windowed: null, vrr: null }],
    ['cs2.exe', { path: 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Counter-Strike Global Offensive\\game\\bin\\win64\\cs2.exe', gpu: 'auto', windowed: null, vrr: null }],
  ]),
  displays: [
    {
      display: '\\\\.\\DISPLAY1',
      main: true,
      mode: { width: 2560, height: 1440, hz: 144 },
      modes: [
        { width: 2560, height: 1440, hz: 144 },
        { width: 2560, height: 1440, hz: 120 },
        { width: 2560, height: 1440, hz: 60 },
        { width: 1920, height: 1080, hz: 144 },
        { width: 1920, height: 1080, hz: 60 },
      ],
      hdr: false,
      brightness: 70,
    },
    {
      display: '\\\\.\\DISPLAY2',
      main: false,
      mode: { width: 3840, height: 2160, hz: 60 },
      modes: [
        { width: 3840, height: 2160, hz: 144 },
        { width: 3840, height: 2160, hz: 60 },
        { width: 2560, height: 1440, hz: 60 },
      ],
      hdr: true,
      brightness: null,
    },
  ] as DisplayControls[],
  sound: [
    { id: 'spk', name: 'Speakers (Realtek(R) Audio)', output: true, default: false, volume: 35, muted: false, fixed: false },
    { id: 'nova', name: 'Headphones (Arctis Nova 7)', output: true, default: true, volume: 62, muted: false, fixed: false },
    { id: 'mic', name: 'Microphone (Arctis Nova 7)', output: false, default: true, volume: 80, muted: false, fixed: false },
  ] as SoundDevice[],
  radios: [
    { radio: 'wifi', on: true, held: false },
    { radio: 'bluetooth', on: true, held: false },
  ] as RadioState[],
  wifi: [
    { ssid: 'Home 5G', profile: 'Home 5G', signal: 84, secure: true, connected: true },
    { ssid: 'Home 2.4', profile: 'Home 2.4', signal: 71, secure: true, connected: false },
    { ssid: 'Neighbour', profile: null, signal: 40, secure: true, connected: false },
    { ssid: 'Cafe Guest', profile: null, signal: 22, secure: false, connected: false },
  ] as WifiNetwork[],
  dns: [
    { adapter: '6d1f2c4a-0b7e-4c1d-9a3e-2f5b8c9d0e1f', name: 'Ethernet', dns: { kind: 'automatic' } },
    { adapter: '9e8d7c6b-5a4f-4e3d-8c2b-1a0f9e8d7c6b', name: 'Wi-Fi', dns: { kind: 'cloudflare' } },
  ] as DnsAdapter[],
  startup: new Map<string, boolean>([
    ['hkcu-run:Discord', false],
    ['hkcu-run:OneDrive', true],
    ['hklm-run:SecurityHealth', true],
    ['hkcu-run:Steam', true],
  ]),
  cleanup: {
    recycle: { bytes: 1_240_000_000, files: 84, skipped: 0 },
    temp: { bytes: 3_420_000_000, files: 2_310, skipped: 0 },
    windowsTemp: { bytes: 610_000_000, files: 412, skipped: 0 },
  } as Cleanup,
  log: { next: 0, changes: [] as Change[] },
};

/** The preview's MacBook Pro (3.2): macOS's own settings, every value constructed. */
const mac = {
  energy: [
    { on: 'dc', lowPower: false, powerMode: null, displaySleep: 2, sleep: 1, wakeForNetwork: false },
    { on: 'ac', lowPower: false, powerMode: null, displaySleep: 10, sleep: 0, wakeForNetwork: true },
  ] as MacEnergySource[],
  look: { look: 'auto', dark: true } as MacAppearance,
  items: [
    { path: '/Applications/Rectangle.app', name: 'Rectangle', hidden: false },
    { path: '/Applications/Discord.app', name: 'Discord', hidden: true },
  ] as MacLoginItem[],
  agents: [
    { label: 'com.google.GoogleUpdater.wake', program: '/Library/Application Support/Google/GoogleUpdater/Current/GoogleUpdater.app', forAll: true, on: true },
    { label: 'com.spotify.webhelper', program: '/Applications/Spotify.app/Contents/MacOS/SpotifyWebHelper', forAll: false, on: false },
  ] as MacAgent[],
  trash: 37,
  temp: { bytes: 820_000_000, files: 640, skipped: 0 },
  updates: [{ title: 'macOS Sequoia', version: '15.3', sizeMb: 3_190, recommended: true, restart: true }] as MacUpdate[],
};

if (isMac) {
  state.displays = [
    {
      display: 'cg1',
      main: true,
      mode: { width: 1512, height: 982, hz: 120 },
      modes: [
        { width: 1800, height: 1169, hz: 120 },
        { width: 1512, height: 982, hz: 120 },
        { width: 1352, height: 878, hz: 120 },
        { width: 1147, height: 745, hz: 120 },
      ],
      hdr: null,
      brightness: null,
    },
  ];
  state.sound = [
    { id: 'out:BuiltInSpeakerDevice', name: 'MacBook Pro Speakers', output: true, default: true, volume: 44, muted: false, fixed: false },
    { id: 'out:AirPodsPro', name: 'AirPods Pro', output: true, default: false, volume: 60, muted: false, fixed: false },
    { id: 'in:BuiltInMicrophoneDevice', name: 'MacBook Pro Microphone', output: false, default: true, volume: 75, muted: false, fixed: false },
  ];
  state.wifi = [];
  state.dns = [{ adapter: 'Wi-Fi', name: 'Wi-Fi', dns: { kind: 'automatic' } }];
}

function battery(): BatteryHealth {
  // A MacBook's, in mAh as macOS gives them (3.1).
  if (isMac) {
    return {
      name: 'Built-in battery',
      maker: null,
      chemistry: null,
      designed: 6_075,
      full: 5_520,
      now: 3_890,
      relative: false,
      mah: true,
      health: 90.9,
      cycles: 212,
      rate: -15_500,
      plugged: false,
      charging: false,
      minutes: 214,
    };
  }
  return {
    name: 'Constructed battery',
    maker: 'Preview',
    chemistry: 'LION',
    designed: 57_000,
    full: 48_450,
    now: 31_200,
    relative: false,
    mah: false,
    health: 85,
    cycles: 412,
    rate: -11_800,
    plugged: false,
    charging: false,
    minutes: 159,
  };
}

function history(): CapacityPoint[] {
  const t = now();
  return Array.from({ length: 26 }, (_, i) => ({
    ts: t - (25 - i) * 7 * 86_400,
    designed: 57_000,
    full: Math.round(52_400 - i * 150 - (i % 3) * 40),
    cycles: 260 + i * 6,
  }));
}

function restarts(): Restart[] {
  const t = now();
  if (isMac) {
    const asked = (restart: boolean) => ({ kind: 'asked' as const, by: '', reason: '', restart });
    return [
      { at: t - 2 * 86_400, why: asked(true) },
      { at: t - 11 * 86_400, why: { kind: 'unexpected' } },
      { at: t - 15 * 86_400, why: asked(false) },
    ];
  }
  return [
    { at: t - 3 * 86_400, why: { kind: 'asked', by: 'Windows Update', reason: 'Operating System: Service pack (Planned)', restart: true } },
    {
      at: t - 9 * 86_400,
      why: {
        kind: 'stopCode',
        code: 0x124,
        name: 'WHEA_UNCORRECTABLE_ERROR',
        words: 'The hardware reported an error it could not correct. Often CPU or memory instability from an overclock or undervolt, or heat; set them back to stock.',
      },
    },
    { at: t - 20 * 86_400, why: { kind: 'powerLost' } },
  ];
}

function folders(path: string): FolderSize[] {
  if (isMac) {
    const base = path === '~' ? '/Users/you' : path.replace(/\/$/, '');
    const list: Array<[string, number, number]> = [
      ['Library', 38_400_000_000, 412_207],
      ['Movies', 21_900_000_000, 118],
      ['Downloads', 9_300_000_000, 1_204],
      ['Documents', 4_100_000_000, 8_812],
      ['Pictures', 2_600_000_000, 14_020],
    ];
    return list.map(([name, bytes, files]) => ({ path: `${base}/${name}`, name, bytes, files }));
  }
  const base = path.replace(/\\$/, '');
  const list: Array<[string, number, number]> = [
    ['Program Files (x86)', 214_000_000_000, 402_118],
    ['Users', 96_400_000_000, 288_204],
    ['Windows', 31_800_000_000, 241_997],
    ['Program Files', 27_100_000_000, 120_431],
    ['ProgramData', 6_200_000_000, 40_117],
  ];
  return list.map(([name, bytes, files]) => ({ path: `${base}\\${name}`, name, bytes, files }));
}

/** The setting's key, as `Setting::key` makes it. */
function key(s: Setting): string {
  switch (s.kind) {
    case 'powerTimeout':
      return `powerTimeout:${s.what}:${s.on}`;
    case 'powerButton':
      return `powerButton:${s.button}:${s.on}`;
    case 'gameGraphics':
      return `gameGraphics:${s.exe.toLowerCase()}`;
    case 'displayMode':
    case 'hdr':
    case 'brightness':
      return `${s.kind}:${s.display}`;
    case 'dns':
      return `dns:${s.adapter}`;
    case 'startupApp':
      return `startup:${s.id}`;
    case 'volume':
    case 'mute':
      return `${s.kind}:${s.device}`;
    case 'radio':
      return `radio:${s.radio}`;
    case 'macEnergy':
      return `macEnergy:${s.what}:${s.on}`;
    case 'loginItem':
      return `loginItem:${s.path}`;
    case 'launchAgent':
      return `launchAgent:${s.label}`;
    case 'defaultSound':
      return `defaultSound:${s.device.split(':')[0]}`;
    case 'service':
      return `service:${s.name.toLowerCase()}`;
    default:
      return s.kind;
  }
}

const ENERGY_FIELD = { lowPower: 'lowPower', powerMode: 'powerMode', displaySleep: 'displaySleep', sleep: 'sleep', wakeForNetwork: 'wakeForNetwork' } as const;

/** What the preview holds now for the setting `s` names. */
function read(s: Setting): Setting {
  const st = state;
  switch (s.kind) {
    case 'powerMode':
      return { ...s, mode: st.power.mode ?? 'balanced' };
    case 'powerPlan':
      return { ...s, plan: st.power.plans.find((p) => p.active)?.guid ?? BALANCED };
    case 'powerTimeout': {
      const t = s.what === 'screen' ? st.power.screen : st.power.sleep;
      return { ...s, minutes: (s.on === 'ac' ? t.ac : t.dc) ?? 0 };
    }
    case 'powerButton': {
      const a = s.button === 'lid' ? st.power.lid : st.power.button;
      return { ...s, action: (s.on === 'ac' ? a?.ac : a?.dc) ?? 'sleep' };
    }
    case 'gameMode':
      return { ...s, on: st.gaming.gameMode };
    case 'gpuScheduling':
      return { ...s, on: st.gaming.scheduling?.on ?? false };
    case 'graphicsDefaults':
      return { ...s, windowed: st.gaming.windowed, vrr: st.gaming.vrr };
    case 'gameGraphics': {
      const g = [...st.graphics.values()].find((v) => v.path?.toLowerCase() === s.exe.toLowerCase());
      return { ...s, gpu: g?.gpu ?? 'auto', windowed: g?.windowed ?? null, vrr: g?.vrr ?? null };
    }
    case 'displayMode': {
      const d = st.displays.find((x) => x.display === s.display)!;
      return { ...s, ...d.mode };
    }
    case 'hdr':
      return { ...s, on: !!st.displays.find((x) => x.display === s.display)?.hdr };
    case 'brightness':
      return { ...s, percent: st.displays.find((x) => x.display === s.display)?.brightness ?? 0 };
    case 'mainDisplay':
      return { ...s, display: st.displays.find((x) => x.main)!.display };
    case 'dns':
      return { ...s, dns: st.dns.find((a) => a.adapter === s.adapter)!.dns };
    case 'startupApp':
      return { ...s, on: st.startup.get(s.id) ?? true };
    case 'volume':
      return { ...s, percent: st.sound.find((d) => d.id === s.device)!.volume };
    case 'mute':
      return { ...s, on: st.sound.find((d) => d.id === s.device)!.muted };
    case 'radio':
      return { ...s, on: !!st.radios.find((r) => r.radio === s.radio)?.on };
    case 'macEnergy': {
      const src = mac.energy.find((e) => e.on === s.on)!;
      const v = src[ENERGY_FIELD[s.what]];
      return { ...s, value: typeof v === 'boolean' ? Number(v) : (v ?? 0) };
    }
    case 'appearance':
      return { ...s, dark: mac.look.dark };
    case 'loginItem':
      return { ...s, on: mac.items.some((i) => i.path === s.path) };
    case 'launchAgent':
      return { ...s, on: !!mac.agents.find((a) => a.label === s.label)?.on };
    case 'defaultSound': {
      const output = !s.device.startsWith('in:');
      return { ...s, device: st.sound.find((d) => d.output === output && d.default)!.id };
    }
    case 'service': {
      const v = extras.flatMap((i) => i.services).find((x) => x.name === s.name);
      return { ...s, start: v?.start ?? 'disabled', running: v?.running ?? false };
    }
  }
}

function write(s: Setting): void {
  const st = state;
  switch (s.kind) {
    case 'powerMode':
      st.power.mode = s.mode;
      break;
    case 'powerPlan':
      st.power.plans = st.power.plans.map((p) => ({ ...p, active: p.guid === s.plan }));
      break;
    case 'powerTimeout': {
      const t = s.what === 'screen' ? st.power.screen : st.power.sleep;
      if (s.on === 'ac') t.ac = s.minutes;
      else t.dc = s.minutes;
      break;
    }
    case 'powerButton': {
      const a = s.button === 'lid' ? st.power.lid : st.power.button;
      if (a) {
        if (s.on === 'ac') a.ac = s.action;
        else a.dc = s.action;
      }
      break;
    }
    case 'gameMode':
      st.gaming.gameMode = s.on;
      break;
    case 'gpuScheduling':
      if (st.gaming.scheduling) st.gaming.scheduling.on = s.on;
      break;
    case 'graphicsDefaults':
      st.gaming.windowed = s.windowed;
      st.gaming.vrr = s.vrr;
      break;
    case 'gameGraphics': {
      const name = s.exe.split('\\').pop()!.toLowerCase();
      st.graphics.set(name, { path: s.exe, gpu: s.gpu, windowed: s.windowed, vrr: s.vrr });
      break;
    }
    case 'displayMode':
      st.displays = st.displays.map((d) => (d.display === s.display ? { ...d, mode: { width: s.width, height: s.height, hz: s.hz } } : d));
      break;
    case 'hdr':
      st.displays = st.displays.map((d) => (d.display === s.display ? { ...d, hdr: s.on } : d));
      break;
    case 'brightness':
      st.displays = st.displays.map((d) => (d.display === s.display ? { ...d, brightness: s.percent } : d));
      break;
    case 'mainDisplay':
      st.displays = st.displays.map((d) => ({ ...d, main: d.display === s.display }));
      break;
    case 'dns':
      st.dns = st.dns.map((a) => (a.adapter === s.adapter ? { ...a, dns: s.dns } : a));
      break;
    case 'startupApp':
      st.startup.set(s.id, s.on);
      break;
    case 'volume':
      st.sound = st.sound.map((d) => (d.id === s.device ? { ...d, volume: s.percent } : d));
      break;
    case 'mute':
      st.sound = st.sound.map((d) => (d.id === s.device ? { ...d, muted: s.on } : d));
      break;
    case 'radio':
      st.radios = st.radios.map((r) => (r.radio === s.radio ? { ...r, on: s.on } : r));
      break;
    case 'macEnergy':
      mac.energy = mac.energy.map((e) => {
        if (e.on !== s.on) return e;
        const field = ENERGY_FIELD[s.what];
        return { ...e, [field]: field === 'lowPower' || field === 'wakeForNetwork' ? s.value === 1 : s.value };
      });
      break;
    case 'appearance':
      mac.look = { look: s.dark ? 'dark' : 'light', dark: s.dark };
      break;
    case 'loginItem':
      if (!s.on) mac.items = mac.items.filter((i) => i.path !== s.path);
      else if (!mac.items.some((i) => i.path === s.path)) mac.items = [...mac.items, { path: s.path, name: s.path.split('/').pop()!.replace(/\.app$/, ''), hidden: false }];
      break;
    case 'launchAgent':
      mac.agents = mac.agents.map((a) => (a.label === s.label ? { ...a, on: s.on } : a));
      break;
    case 'defaultSound': {
      const output = !s.device.startsWith('in:');
      st.sound = st.sound.map((d) => (d.output === output ? { ...d, default: d.id === s.device } : d));
      break;
    }
    case 'service':
      for (const i of extras) i.services = i.services.map((v) => (v.name === s.name ? { ...v, start: s.start, running: s.running } : v));
      break;
  }
}

/** The preview's tuning (3.3), by the app's rules (`clokrix_core::gaming::tune`) where the page
 * shows them; each game's settings are constructed. Cyberpunk is played for 144 FPS and runs
 * under it; Hades II has been tuned. */
const goals = new Map<string, number>([['cyberpunk2077.exe', 144], ['cs2.exe', 240]]);
const tuned = new Map<string, TunedView>([
  ['hades2.exe', { at: now() - 1_450_000, before: { avg: 82.4, low1: 51, sessions: 3 }, after: null, did: ['Give the game Windows\u2019 fastest graphics settings: High performance graphics card', 'Turn on Game Mode: Windows puts the game first and holds back updates while it runs'], waiting: false }],
]);
const PLAN: TuneStep[] = [
  { id: 'file', what: 'Lower the game\u2019s costliest graphics settings', detail: 'Shadows: Epic → Medium · Reflections: High → Medium · Effects: Epic → Medium', on: true, caution: null },
  { id: 'graphics', what: 'Give the game Windows\u2019 fastest graphics settings', detail: 'High performance graphics card', on: true, caution: null },
  { id: 'boost', what: 'Best performance while you play', detail: 'Windows\u2019 power mode goes up when the game starts, and back when it closes', on: true, caution: null },
];
const TIPS: TuneTip[] = [
  { what: 'DLSS to Quality', why: 'The graphics card draws a smaller picture and sharpens it to full size.', gain: 'big' },
  { what: 'Ray tracing off', why: 'It is the costliest setting a game has.', gain: 'big' },
  { what: 'Shadows to Medium', why: 'Shadows are drawn again for every light.', gain: 'medium' },
  { what: 'Volumetric fog and clouds to Medium', why: 'They cover the whole screen, so each step down frees a lot.', gain: 'medium' },
  { what: 'Motion blur, film grain and depth of field off', why: 'Small savings, and a clearer picture.', gain: 'small' },
];

function tuning(exe: string): TuneView {
  const key = exe.toLowerCase();
  const goal = goals.get(key) ?? 60;
  const done = tuned.get(key) ?? null;
  const all = SAMPLE_SESSIONS.filter((s) => s.app.toLowerCase() === key && s.avgFps != null).slice(0, 3);
  const secs = all.reduce((n, s) => n + s.secs, 0);
  const mean = (f: (s: (typeof all)[number]) => number): number => all.reduce((n, s) => n + f(s) * s.secs, 0) / secs;
  const fps = secs ? { avg: mean((s) => s.avgFps!), low1: mean((s) => s.low1Fps ?? s.avgFps!), sessions: all.length } : null;
  const verdict = !fps ? 'unknown' : fps.avg < goal * 0.95 ? 'low' : fps.low1 < fps.avg * 0.5 ? 'uneven' : 'good';
  const steps = PLAN.filter((s) => (s.id === 'file' ? key === 'cyberpunk2077.exe' : true)).filter((s) => !done?.did.some((d) => d.startsWith(s.what)));
  return {
    look: { verdict, goal, fps, limit: all[0]?.bound ?? 'unknown' },
    tips: TIPS,
    steps: key === 'hades2.exe' ? [] : steps,
    tuned: done && { ...done, after: key === 'hades2.exe' ? fps : null },
    found: key !== 'cs2.exe',
    errors: [],
  };
}

function tuneExtra(exe: string, steps: TuneStepId[]): TuneView {
  const v = tuning(exe);
  const did = v.steps.filter((s) => steps.includes(s.id)).map((s) => `${s.what}: ${s.detail}`);
  const old = tuned.get(exe.toLowerCase());
  if (did.length) tuned.set(exe.toLowerCase(), { at: now(), before: old?.before ?? v.look.fps, after: null, did: [...(old?.did ?? []), ...did], waiting: steps.includes('file') });
  return tuning(exe);
}

/** The preview's extras (3.3), as `clokrix_core::bloat` lists them; what each runs is
 * constructed. */
const extra = (id: string, name: string, what: string, without: string, p: Partial<BloatItem> = {}): BloatItem => ({
  id,
  name,
  group: 'windows',
  care: 'fine',
  what,
  without,
  running: false,
  processes: 0,
  ramMB: 0,
  services: [],
  atSignIn: 0,
  canStop: false,
  store: true,
  uninstaller: false,
  ...p,
});
let extras: BloatItem[] = [
  extra('widgets', 'Widgets', 'The board of news, weather and stocks behind the taskbar\u2019s Widgets button.', 'The Widgets board stays empty or its button goes.', { processes: 6, ramMB: 284 }),
  extra('mcafee', 'McAfee', 'Antivirus, often a trial that came with the PC.', 'Windows Security takes over by itself.', { group: 'trials', care: 'check', processes: 5, ramMB: 231, atSignIn: 1, uninstaller: true, store: false }),
  extra('phone-link', 'Phone Link', 'Shows your phone\u2019s messages, calls and photos on the PC.', 'The PC no longer shows your phone.', { care: 'check', processes: 2, ramMB: 126, atSignIn: 1 }),
  extra('teams', 'Microsoft Teams (personal)', 'Chat and calls, put on new PCs by Windows.', 'Teams goes. Keep it if you use it for work or school.', { processes: 1, ramMB: 97, atSignIn: 1 }),
  extra('telemetry', 'Windows telemetry', 'Sends Microsoft how this PC is used (Connected User Experiences and Telemetry).', 'Feedback Hub and some tailored tips stop.', {
    store: false,
    services: [
      { name: 'DiagTrack', start: 'automatic', running: true },
      { name: 'dmwappushservice', start: 'manual', running: false },
    ],
  }),
  extra('weather', 'MSN Weather', 'Weather forecasts from MSN.', 'The Weather app goes.'),
  extra('candy-crush', 'Candy Crush and other promoted games', 'Games Windows installs from adverts.', 'The games go, with progress kept only on this PC.', { group: 'preloaded' }),
  extra('linkedin', 'LinkedIn', 'LinkedIn\u2019s app, put on new PCs by Windows.', 'LinkedIn in a browser still works.', { group: 'preloaded' }),
];

function bloat(): Bloat {
  const items = isMac
    ? []
    : extras
        .map((i) => {
          const running = i.processes > 0 || i.services.some((s) => s.running);
          return { ...i, running, canStop: running || i.atSignIn > 0 || i.services.some((s) => s.start === 'automatic') };
        })
        .filter((i) => i.store || i.uninstaller || i.services.some((s) => s.running || s.start !== 'disabled'))
        .sort((a, b) => Number(b.running) - Number(a.running) || b.ramMB - a.ramMB || a.name.localeCompare(b.name));
  return { items, running: items.filter((i) => i.running).length, ramMB: items.reduce((s, i) => s + i.ramMB, 0) };
}

function stopExtra(id: string): BloatDone[] {
  const i = extras.find((x) => x.id === id);
  if (!i) return [];
  const did: string[] = [];
  const made: number[] = [];
  if (i.atSignIn) {
    record(`${i.name} no longer starts at sign-in`, `startup:${id}`, { kind: 'startupApp', id: `hkcu-run:${id}`, on: true });
    did.push('no longer starts at sign-in');
  }
  for (const v of i.services.filter((s) => s.running || s.start !== 'disabled')) {
    const s: Setting = { kind: 'service', name: v.name, start: 'disabled', running: false };
    made.push(record(describe(s, i.name), key(s), read(s), true));
    write(s);
    did.push(`${v.name} service off`);
  }
  join(made);
  if (i.processes) did.push('closed');
  Object.assign(i, { processes: 0, ramMB: 0, atSignIn: 0 });
  return [{ id, name: i.name, did, opened: false, errors: [] }];
}

function removeExtra(id: string): BloatDone[] {
  const i = extras.find((x) => x.id === id);
  if (!i) return [];
  if (i.uninstaller) {
    record(`Opened ${i.name}'s uninstaller`, null, null);
    return [{ id, name: i.name, did: [], opened: true, errors: [] }];
  }
  extras = extras.filter((x) => x.id !== id);
  record(`Removed ${i.name}`, null, null);
  return [{ id, name: i.name, did: ['removed'], opened: false, errors: [] }];
}

/** The app's log rules (control::log): a change within a minute joins the last one. */
function record(what: string, k: string | null, undo: Setting | null, admin = false): number {
  const log = state.log;
  const last = log.changes.at(-1);
  const t = now();
  if (k && last && last.key === k && !last.also.length && last.undone == null && t - last.at <= 60) {
    last.at = t;
    last.what = what;
    return last.id;
  }
  log.next += 1;
  log.changes.push({ id: log.next, at: t, what, key: k, undo, admin, undone: null, also: [] });
  return log.next;
}

/** The app's Log::join: those of one click that read the same are one change. */
function join(ids: number[]): void {
  const first = state.log.changes.find((c) => c.id === ids[0]);
  if (!first) return;
  for (const c of state.log.changes.filter((c) => ids.includes(c.id) && c !== first && c.what === first.what)) {
    first.also.push({ key: c.key, undo: c.undo });
    state.log.changes = state.log.changes.filter((x) => x !== c);
  }
}

function canUndo(id: number): boolean {
  const all = state.log.changes;
  const i = all.findIndex((c) => c.id === id);
  if (i < 0) return false;
  const c = all[i]!;
  const keys = (x: Change): Array<string | null> => [x.key, ...x.also.map((p) => p.key)];
  const has = !!c.undo || c.also.some((p) => p.undo);
  return has && c.undone == null && !all.slice(i + 1).some((l) => l.undone == null && keys(l).some((k) => k != null && keys(c).includes(k)));
}

function describe(s: Setting, name: string | null): string {
  const of = (x: string): string => name ?? x;
  switch (s.kind) {
    case 'volume':
      return `${of(s.device)}: volume ${s.percent}%`;
    case 'startupApp':
      return `${of(s.id.split(':')[1] ?? s.id)} ${s.on ? 'starts' : 'no longer starts'} at sign-in`;
    case 'service':
      return `${of(s.name)} service: ${{ automatic: 'starts with Windows', delayed: 'starts soon after Windows', manual: 'starts when asked for', disabled: 'off' }[s.start]}`;
    case 'powerMode':
      return `Power mode: ${{ efficiency: 'Best power efficiency', balanced: 'Balanced', performance: 'Best performance' }[s.mode]}`;
    // A Mac's, in control::words' own words (3.2).
    case 'macEnergy': {
      const on = (v: number) => (v === 1 ? 'on' : 'off');
      const minutes = (m: number) => (m === 0 ? 'never' : m % 60 === 0 ? `${m / 60} h` : `${m} min`);
      const says = {
        lowPower: `Low Power Mode ${on(s.value)}`,
        powerMode: `Energy mode: ${['Automatic', 'Low Power', 'High Power'][s.value] ?? 'Automatic'}`,
        displaySleep: `Turn the display off after: ${minutes(s.value)}`,
        sleep: `Sleep after: ${minutes(s.value)}`,
        wakeForNetwork: `Wake for network access ${on(s.value)}`,
      }[s.what];
      return `${says} (${s.on === 'ac' ? 'on the power adapter' : 'on battery'})`;
    }
    case 'appearance':
      return `macOS appearance: ${s.dark ? 'Dark' : 'Light'}`;
    case 'loginItem':
      return `${of(s.path.split('/').pop()!.replace(/\.app$/, ''))} ${s.on ? 'opens' : 'no longer opens'} at login`;
    case 'launchAgent':
      return `${of(s.label)} ${s.on ? 'runs' : 'no longer runs'} in the background`;
    case 'defaultSound':
      return `${s.device.startsWith('in:') ? 'Default microphone' : 'Default speaker'}: ${of(s.device)}`;
    default:
      return `${name ? `${name}: ` : ''}${s.kind} changed`;
  }
}

/** The preview's constructed library: four stores, some played with Clokrix and most not. */
const LIBRARY: InstalledGame[] = (
  [
    ['steam', '1091500', 'Cyberpunk 2077', 'cyberpunk2077.exe', 77, 1],
    ['steam', '730', 'Counter-Strike 2', 'cs2.exe', 38, 9],
    ['steam', '1145350', 'Hades II', 'hades2.exe', 12, 16],
    ['steam', '1086940', "Baldur's Gate 3", 'bg3_dx11.exe', 146, 30],
    ['steam', '413150', 'Stardew Valley', 'stardew valley.exe', 0.7, 44],
    ['steam', '1245620', 'Elden Ring', 'eldenring.exe', 49, 61],
    ['steam', '892970', 'Valheim', 'valheim.exe', 1.8, 90],
    ['steam', '620', 'Portal 2', 'portal2.exe', 14, 210],
    ['epic', 'alan', 'Alan Wake 2', 'alanwake2.exe', 91, null],
    ['epic', 'rocket', 'Rocket League', 'rocketleague.exe', 24, null],
    ['gog', '1207664643', 'The Witcher 3: Wild Hunt', 'witcher3.exe', null, null],
    ['gog', '1423049311', 'Disco Elysium', 'disco.exe', null, null],
    ['ubisoft', '5595', 'Trackmania', 'trackmania.exe', null, null],
    ['ubisoft', '720', 'An Older Game', null, null, null],
  ] as const
).map(([store, id, name, exe, gb, days]) => ({
  id: `${store}:${id}`,
  store,
  name,
  exe,
  size: gb === null ? null : Math.round(gb * 1e9),
  played: days === null ? null : now() - days * 86_400,
}));

/** A constructed cover in place of Steam's picture. */
function cover(id: string): string | null {
  const g = LIBRARY.find((x) => x.id === id && x.store === 'steam');
  if (!g) return null;
  const h = (Number(id.split(':')[1]) * 47) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 90"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="hsl(${h} 70% 45%)"/><stop offset="1" stop-color="hsl(${h + 60} 60% 12%)"/></linearGradient></defs><path fill="url(#a)" d="M0 0h60v90H0z"/><circle cx="${15 + (h % 30)}" cy="24" r="11" fill="hsl(${h + 30} 90% 78%)"/><path fill="hsl(${h + 60} 50% 9%)" d="M0 66l16-20 12 13 14-22 18 26v27H0z"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export async function simCall<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const st = state;
  const out = (v: unknown): T => structuredClone(v) as T;
  switch (cmd) {
    case 'game_tuning':
      return out(tuning(String(args.exe)));
    case 'set_game_goal':
      goals.set(String(args.exe).toLowerCase(), Number(args.goal));
      return out(tuning(String(args.exe)));
    case 'tune_game':
      return out(tuneExtra(String(args.exe), args.steps as TuneStepId[]));
    case 'untune_game':
      tuned.delete(String(args.exe).toLowerCase());
      return out(tuning(String(args.exe)));
    case 'get_clips':
    case 'set_clips':
    case 'save_clip':
    case 'saved_clips':
    case 'clip_picture':
    case 'clip_action':
    case 'open_clips_folder':
      return out((await import('./sim-clips')).simClips(cmd, args));
    case 'installed_games':
      return out(isMac ? [] : LIBRARY.map((g) => ({ ...g, tuned: g.exe !== null && tuned.has(g.exe) })));
    case 'game_cover':
      return out(cover(String(args.id)));
    case 'play_game': {
      const g = LIBRARY.find((x) => x.id === args.id);
      if (!g) throw { kind: 'notHere', detail: 'such game installed' };
      const before = g.exe ? (tuned.get(g.exe)?.did.length ?? 0) : 0;
      if (args.tune && g.exe) {
        // Its own settings only once it ran under its goal (`tune::at_play`).
        const v = tuning(g.exe);
        const slow = v.look.verdict === 'low' || v.look.verdict === 'uneven';
        tuneExtra(g.exe, v.steps.filter((s) => s.on && (s.id !== 'file' || slow)).map((s) => s.id));
      }
      return out({ name: g.name, did: g.exe ? (tuned.get(g.exe)?.did.slice(before) ?? []) : [], errors: [] });
    }
    case 'low_games':
      return out([...new Set(SAMPLE_SESSIONS.map((s) => s.app.toLowerCase()))].filter((g) => tuning(g).look.verdict === 'low'));
    case 'bloatware':
      return out(bloat());
    case 'stop_bloatware':
      return out((args.ids as string[]).flatMap((id) => stopExtra(id)));
    case 'remove_bloatware':
      return out((args.ids as string[]).flatMap((id) => removeExtra(id)));
    case 'power_state': {
      const lap = laptop();
      return out({ ...st.power, battery: lap, lid: lap ? st.power.lid : null, screen: { ac: st.power.screen.ac, dc: lap ? st.power.screen.dc : null }, sleep: { ac: st.power.sleep.ac, dc: lap ? st.power.sleep.dc : null }, button: { ac: st.power.button.ac, dc: lap ? st.power.button.dc : null } });
    }
    case 'windows_gaming':
      return out(st.gaming);
    case 'game_graphics': {
      const exe = String(args.exe).toLowerCase();
      return out(st.graphics.get(exe) ?? { path: null, gpu: 'auto', windowed: null, vrr: null });
    }
    case 'display_controls':
      return out(st.displays);
    case 'sound_devices':
      return out(st.sound);
    case 'radio_states':
      return out(st.radios);
    case 'wifi_networks':
      return out(st.radios.find((r) => r.radio === 'wifi')?.on ? st.wifi : []);
    case 'connect_wifi':
      st.wifi = st.wifi.map((n) => ({ ...n, connected: n.profile === args.profile }));
      return out(null);
    case 'dns_adapters':
      return out(st.dns);
    case 'flush_dns':
      record('Flushed the DNS cache', null, null);
      return out(null);
    case 'battery_info':
      return out(laptop() ? [battery()] : []);
    case 'battery_history':
      return out(laptop() ? history() : []);
    case 'restarts':
      return out(restarts());
    case 'update_restart':
      return out(true);
    case 'cleanup_state':
      return out(st.cleanup);
    case 'empty_recycle_bin': {
      const had = st.cleanup.recycle!;
      st.cleanup.recycle = { bytes: 0, files: 0, skipped: 0 };
      record(`Emptied the Recycle Bin: ${(had.bytes / 1e9).toFixed(1)} GB`, null, null);
      return out(had);
    }
    case 'clear_temp_files': {
      const windows = !!args.windows;
      const had = windows ? st.cleanup.windowsTemp! : isMac ? mac.temp : st.cleanup.temp;
      const left = { bytes: 0, files: 0, skipped: 3 };
      if (windows) st.cleanup.windowsTemp = left;
      else if (isMac) mac.temp = left;
      else st.cleanup.temp = left;
      record(`Cleared ${windows ? "Windows' temporary files" : 'your temporary files'}: ${(had.bytes / 1e9).toFixed(1)} GB`, null, null, windows);
      return out({ ...had, skipped: 3 });
    }
    case 'biggest_folders':
      await new Promise((r) => setTimeout(r, 600));
      return out(folders(String(args.path)));
    case 'stop_folder_scan':
      return out(null);
    case 'changes_made': {
      const changes = [...st.log.changes].reverse();
      return out({ changes, undoable: changes.map((c) => c.id).filter(canUndo) } satisfies ChangeList);
    }
    case 'apply_setting': {
      const s = args.setting as Setting;
      const before = read(s);
      write(s);
      const now2 = read(s);
      const same = JSON.stringify(before) === JSON.stringify(now2);
      const change = record(describe(now2, (args.name as string | null) ?? null), key(s), same ? null : before, s.kind === 'gpuScheduling' || s.kind === 'dns' || s.kind === 'macEnergy');
      return out({ now: now2, change });
    }
    case 'undo_change': {
      const id = Number(args.id);
      const c = st.log.changes.find((x) => x.id === id);
      if (!c || !canUndo(id) || !c.undo) throw { kind: 'refused', detail: 'this change cannot be undone now' };
      for (const p of c.also) if (p.undo) write(p.undo);
      write(c.undo);
      c.undone = now();
      return out(read(c.undo));
    }
    case 'open_windows_settings':
      return out(null);
    case 'mac_energy':
      return out(mac.energy);
    case 'mac_startup':
      return out({ items: args.items ? mac.items : [], itemsError: null, agents: mac.agents });
    case 'mac_appearance':
      return out(mac.look);
    case 'mac_cleanup':
      return out({ trashItems: args.trash ? mac.trash : null, trashError: null, temp: mac.temp });
    case 'mac_empty_trash':
      mac.trash = 0;
      record('Emptied the Trash', null, null);
      return out(null);
    case 'mac_updates':
      await new Promise((r) => setTimeout(r, 600));
      return out(mac.updates);
    default:
      throw new Error(`no preview for ${cmd}`);
  }
}

/** Three weeks of constructed reports, newest first. */
export function simReports(): import('./types').WeeklyReport[] {
  const t = now();
  const week = 7 * 86_400;
  return [0, 1, 2].map((i) => ({
    ts: t - 2 * 86_400 - i * week,
    from: t - 2 * 86_400 - (i + 1) * week,
    score: [86, 80, 82][i]!,
    scoreBefore: [80, 82, 81][i]!,
    playSecs: [12_600, 9_000, 14_400][i]!,
    games: [
      { app: 'Cyberpunk2077.exe', sessions: 3, secs: 7_200, fps: 112.9, fpsBefore: 118.4 },
      { app: 'cs2.exe', sessions: 2, secs: 5_400, fps: 310, fpsBefore: 298.5 },
    ].slice(0, i === 1 ? 1 : 2),
    hottest: { part: 'CPU', tempC: [88, 84, 91][i]!, at: t - 3 * 86_400 - i * week, game: 'cs2.exe' },
    worth: i === 0 ? ['Cyberpunk2077.exe runs slower than usual'] : [],
  }));
}
