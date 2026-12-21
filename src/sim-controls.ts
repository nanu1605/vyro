// The browser preview's Windows settings (3.0): a constructed PC that answers like the app does,
// keeps "Changes Clokrix made" with the app's rules (control::log), and can be changed and
// undone. Every value here is constructed. As a laptop (`localStorage['clokrix.sim.form'] =
// 'laptop'`, or `?battery=1`), it has a battery and a lid. As a Mac (`?mac`, 3.2) it is a
// constructed MacBook Pro with macOS's settings.

import type {
  BatteryHealth,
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
  WifiNetwork,
  WindowsGaming,
} from './types';
import type { ChangeList, GameGraphics } from './controls';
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
  }
}

/** The app's log rules (control::log): a change within a minute joins the last one. */
function record(what: string, k: string | null, undo: Setting | null, admin = false): number {
  const log = state.log;
  const last = log.changes.at(-1);
  const t = now();
  if (k && last && last.key === k && last.undone == null && t - last.at <= 60) {
    last.at = t;
    last.what = what;
    return last.id;
  }
  log.next += 1;
  log.changes.push({ id: log.next, at: t, what, key: k, undo, admin, undone: null });
  return log.next;
}

function canUndo(id: number): boolean {
  const all = state.log.changes;
  const i = all.findIndex((c) => c.id === id);
  if (i < 0) return false;
  const c = all[i]!;
  return !!c.undo && c.undone == null && !all.slice(i + 1).some((l) => l.key != null && l.key === c.key && l.undone == null);
}

function describe(s: Setting, name: string | null): string {
  const of = (x: string): string => name ?? x;
  switch (s.kind) {
    case 'volume':
      return `${of(s.device)}: volume ${s.percent}%`;
    case 'startupApp':
      return `${of(s.id.split(':')[1] ?? s.id)} ${s.on ? 'starts' : 'no longer starts'} at sign-in`;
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

export async function simCall<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const st = state;
  const out = (v: unknown): T => structuredClone(v) as T;
  switch (cmd) {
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
