// Windows settings from Clokrix (3.0; the owner, 2026-12-20: "clokrix should be able to do
// everything, so a user should not go into the Settings app"), and a Mac's (3.2; the owner,
// 2026-12-21: "add macOS settings to Clokrix"). Each change goes through the app
// (src-tauri/src/controls.rs): read as it was, written, read back, kept in "Changes Clokrix made"
// with its Undo. In the browser preview, a constructed PC or Mac answers (sim-controls.ts).

import { invoke } from '@tauri-apps/api/core';
import { inTauri } from './ipc';
import { isMac } from './platform';
import type {
  BatteryHealth,
  CapacityPoint,
  Change,
  Cleanup,
  ControlError,
  DisplayControls,
  DnsAdapter,
  FolderSize,
  GpuChoice,
  MacAppearance,
  MacCleanup,
  MacEnergySource,
  MacStartup,
  MacUpdate,
  PowerMode,
  PowerSettings,
  RadioState,
  Restart,
  Setting,
  SoundDevice,
  Tally,
  WifiNetwork,
  WindowsGaming,
} from './types';

export interface Applied {
  /** What Windows holds now. */
  now: Setting;
  change: number;
}

export interface ChangeList {
  changes: Change[];
  /** The ones that can be undone now: the latest of each setting. */
  undoable: number[];
}

export interface GameGraphics {
  /** `null` until the game has been found (while it runs). */
  path: string | null;
  gpu: GpuChoice;
  windowed: boolean | null;
  vrr: boolean | null;
}

export async function call<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!inTauri) return (await import('./sim-controls')).simCall<T>(cmd, args);
  return invoke<T>(cmd, args);
}

/** Changes a setting; `name` is what the page calls the thing changed (a speaker, a game). */
export const applySetting = (setting: Setting, name?: string): Promise<Applied> => call('apply_setting', { setting, name: name ?? null });
export const undoChange = (id: number): Promise<Setting> => call('undo_change', { id });
export const changesMade = (): Promise<ChangeList> => call('changes_made');
export const openWindowsSettings = (page: string): Promise<void> => call('open_windows_settings', { page });

export const powerSettings = (): Promise<PowerSettings> => call('power_state');
export const windowsGaming = (): Promise<WindowsGaming> => call('windows_gaming');
export const gameGraphics = (exe: string): Promise<GameGraphics> => call('game_graphics', { exe });
export const displayControls = (): Promise<DisplayControls[]> => call('display_controls');
export const soundDevices = (): Promise<SoundDevice[]> => call('sound_devices');
export const radioStates = (): Promise<RadioState[]> => call('radio_states');
export const wifiNetworks = (): Promise<WifiNetwork[]> => call('wifi_networks');
export const connectWifi = (profile: string): Promise<void> => call('connect_wifi', { profile });
export const dnsAdapters = (): Promise<DnsAdapter[]> => call('dns_adapters');
export const flushDns = (): Promise<void> => call('flush_dns');
export const batteryInfo = (): Promise<BatteryHealth[]> => call('battery_info');
export const batteryHistory = (): Promise<CapacityPoint[]> => call('battery_history');
export const restarts = (): Promise<Restart[]> => call('restarts');
export const updateRestart = (): Promise<boolean> => call('update_restart');
export const cleanupState = (): Promise<Cleanup> => call('cleanup_state');
export const emptyRecycleBin = (): Promise<Tally> => call('empty_recycle_bin');
export const clearTempFiles = (windows: boolean): Promise<Tally> => call('clear_temp_files', { windows });
export const biggestFolders = (path: string): Promise<FolderSize[]> => call('biggest_folders', { path });
export const stopFolderScan = (): Promise<void> => call('stop_folder_scan');

// A Mac's own (3.2).
export const macEnergy = (): Promise<MacEnergySource[]> => call('mac_energy');
/** With `items`, the login items too: macOS asks before Clokrix first reads them. */
export const macStartup = (items: boolean): Promise<MacStartup> => call('mac_startup', { items });
export const macAppearance = (): Promise<MacAppearance> => call('mac_appearance');
/** With `trash`, the Trash's count too: macOS asks before Clokrix first asks Finder. */
export const macCleanup = (trash: boolean): Promise<MacCleanup> => call('mac_cleanup', { trash });
export const macEmptyTrash = (): Promise<void> => call('mac_empty_trash');
export const macUpdates = (): Promise<MacUpdate[]> => call('mac_updates');

/** The computer's own system and its settings app, in the page's words. */
export const OS = isMac ? 'macOS' : 'Windows';
export const SETTINGS_APP = isMac ? 'System Settings' : 'Windows Settings';

/** System Settings' pages a Mac's cards open (the app opens only these). */
export const MAC_PAGE = {
  battery: 'x-apple.systempreferences:com.apple.preference.battery',
  lockScreen: 'x-apple.systempreferences:com.apple.Lock-Screen-Settings.extension',
  displays: 'x-apple.systempreferences:com.apple.preference.displays',
  sound: 'x-apple.systempreferences:com.apple.preference.sound',
  bluetooth: 'x-apple.systempreferences:com.apple.preferences.Bluetooth',
  wifi: 'x-apple.systempreferences:com.apple.wifi-settings-extension',
  network: 'x-apple.systempreferences:com.apple.preference.network',
  loginItems: 'x-apple.systempreferences:com.apple.LoginItems-Settings.extension',
  appearance: 'x-apple.systempreferences:com.apple.Appearance-Settings.extension',
  softwareUpdate: 'x-apple.systempreferences:com.apple.preferences.softwareupdate',
  automation: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation',
  fullDisk: 'x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles',
  storage: 'x-apple.systempreferences:com.apple.settings.Storage',
} as const;

/** A refusal as the page says it. */
export function errorWords(e: unknown): string {
  const c = e as Partial<ControlError> | string | null;
  if (typeof c === 'string') return c;
  if (!c || typeof c !== 'object' || !('kind' in c)) return String(e);
  switch (c.kind) {
    case 'refused':
      return `Not changed: ${c.detail}.`;
    case 'notKept':
      return `${OS} did not keep the change.`;
    case 'notHere':
      return isMac ? `This Mac has no ${c.detail}.` : `This PC has no ${c.detail}.`;
    case 'onlyInSettings':
      return `Only ${SETTINGS_APP} changes this here.`;
    case 'notAllowed':
      return 'macOS needs your permission first: allow Clokrix in System Settings → Privacy & Security → Automation.';
    default:
      return `${OS} refused it: ${c.detail}.`;
  }
}

/** The settings page a refusal points to (Windows Settings', or System Settings'), if any. */
export function settingsPageOf(e: unknown): string | null {
  const c = e as Partial<ControlError> | null;
  return c && typeof c === 'object' && (c.kind === 'onlyInSettings' || c.kind === 'notAllowed') ? (c.detail ?? null) : null;
}

export const MODE_LABEL: Record<PowerMode, string> = {
  efficiency: 'Best power efficiency',
  balanced: 'Balanced',
  performance: 'Best performance',
};

export const GPU_LABEL: Record<GpuChoice, string> = {
  auto: 'Let Windows decide',
  saving: 'Power saving',
  performance: 'High performance',
};

/** "1.2 GB". */
export function bytes(b: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let v = b;
  let u = 0;
  while (v >= 1000 && u < units.length - 1) {
    v /= 1000;
    u++;
  }
  return u === 0 ? `${b} B` : `${v.toFixed(1)} ${units[u]}`;
}

/** Minutes as the power menus say them: "Never", "15 minutes", "2 hours". */
export function minutesWords(m: number): string {
  if (m === 0) return 'Never';
  if (m % 60 === 0) return m === 60 ? '1 hour' : `${m / 60} hours`;
  return m === 1 ? '1 minute' : `${m} minutes`;
}

/** The times Windows Settings offers (control::power::MINUTES), with Never first. */
export const MINUTE_CHOICES = [0, 1, 2, 3, 5, 10, 15, 20, 25, 30, 45, 60, 120, 180, 300];

/** The weekly reports kept (3.0), newest first. */
export async function weeklyReports(): Promise<import('./types').WeeklyReport[]> {
  if (!inTauri) return (await import('./sim-controls')).simReports();
  return invoke('weekly_reports');
}
