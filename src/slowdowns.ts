// Hidden slowdowns (3.3; the owner chose "Hidden slowdown check", 2026-12-22): what quietly costs
// every game speed on this PC, and how to put each right. Memory under its rated speed, a display
// under its fastest rate, one memory stick alone, an old graphics driver, and a power mode that
// saves energy. Worked out here from what the app already reads; Windows only.

import { fmt } from './format';
import type { DisplayControls, GpuId, HardwareId, PowerSettings, Setting } from './types';

export interface Slowdown {
  id: string;
  title: string;
  /** What it costs. */
  detail: string;
  /** What to do, in order. */
  fix: string[];
  /** One press puts it right. */
  set?: { label: string; setting: Setting };
  /** A view of Clokrix's to go to. */
  go?: { label: string; view: 'displays' };
  /** The maker's own page. */
  link?: { label: string; href: string };
}

/** Where each maker offers its graphics drivers. */
const DRIVERS: Record<string, { name: string; href: string }> = {
  nvidia: { name: 'NVIDIA', href: 'https://www.nvidia.com/en-us/drivers/' },
  amd: { name: 'AMD', href: 'https://www.amd.com/en/support/download/drivers.html' },
  intel: { name: 'Intel', href: 'https://www.intel.com/content/www/us/en/download-center/home.html' },
};
export const driverPage = (g: GpuId): { name: string; href: string } | null => DRIVERS[(g.vendor ?? '').toLowerCase().split(' ')[0] ?? ''] ?? null;

/** Months since a driver date ("2026-09-14" or "9/14/2026"). */
export function driverAge(date: string | null, now = Date.now()): number | null {
  if (!date) return null;
  const t = Date.parse(date);
  if (Number.isNaN(t)) return null;
  return Math.max(0, Math.floor((now - t) / (30.44 * 86_400_000)));
}
/** A graphics driver this many months old is worth replacing. */
export const OLD_DRIVER = 6;

/** Speeds a part number shortens to two figures: 26 is 2666 MT/s, not 2600. */
const ODD: Record<string, number> = { '21': 2133, '26': 2666, '29': 2933, '37': 3733, '42': 4266 };
const short = (two: string): number => ODD[two] ?? Number(two) * 100;

/** The speed a memory stick is sold as, MT/s, from its part number, where its maker writes it
 * there; `null` for any other. */
export function ratedSpeed(part: string | null): number | null {
  const p = (part ?? '').trim().toUpperCase();
  let m: RegExpMatchArray | null;
  // Corsair: CMK16GX5M1B5600C40, CMW32GX4M2D3600C18.
  if ((m = p.match(/^CM[A-Z]+\d+GX[45]M\d[A-Z](\d{4})C\d{2}/))) return Number(m[1]);
  // G.Skill: F5-6000J3038F16G, F4-3600C16-16GTZR.
  if ((m = p.match(/^F[45]-(\d{4})[A-Z]/))) return Number(m[1]);
  // Kingston FURY and HyperX: KF556C40BB-16, KF432C16BB/8, HX432C16FB3/8.
  if ((m = p.match(/^(?:KF|HX)[45](\d{2})C\d{2}/))) return short(m[1]!);
  // Crucial: CT16G48C40U5, CP16G56C46U5, BL16G36C16U4B; and CT8G4DFRA32A.
  if ((m = p.match(/^(?:CT|CP|BL)\d+G(\d{2})C\d{2}/))) return short(m[1]!);
  if ((m = p.match(/^CT\d+G4[A-Z]+(\d{2})2?A/))) return short(m[1]!);
  // ADATA XPG: AX5U6000C4016G, AX4U360018...
  if ((m = p.match(/^AX[45]U(\d{4})/))) return Number(m[1]);
  return null;
}

/** Memory running under the speed it is sold as: its rated and its set speed. */
export function slowMemory(hw: HardwareId): { rated: number; now: number } | null {
  // A laptop's memory has no profile to turn on.
  if (hw.board.formFactor === 'laptop') return null;
  let worst: { rated: number; now: number } | null = null;
  for (const d of hw.memory.dimms) {
    const now = d.configuredSpeedMts;
    if (!now || /SODIMM/i.test(d.formFactor ?? '')) continue;
    const rated = Math.max(ratedSpeed(d.partNumber) ?? 0, d.speedMts ?? 0);
    // Some boards report the clock, half the transfer rate.
    if (now >= rated * 0.97 || Math.abs(now * 2 - rated) <= rated * 0.03) continue;
    if (!worst || rated / now > worst.rated / worst.now) worst = { rated, now };
  }
  return worst;
}

/** Each display that could refresh faster at the size it shows now. */
export function slowDisplays(list: DisplayControls[]): Array<{ display: DisplayControls; best: number }> {
  return list.flatMap((d) => {
    const best = Math.max(d.mode.hz, ...d.modes.filter((m) => m.width === d.mode.width && m.height === d.mode.height).map((m) => m.hz));
    return best > d.mode.hz + 5 ? [{ display: d, best }] : [];
  });
}

export interface Found {
  hardware: HardwareId | null;
  displays: DisplayControls[] | null;
  power: PowerSettings | null;
}

/** What slows games on this PC, the most telling first. */
export function slowdowns(f: Found, now = Date.now()): Slowdown[] {
  const out: Slowdown[] = [];
  const hw = f.hardware;
  const slow = hw && slowMemory(hw);
  if (hw && slow) {
    const profile = /AMD/i.test(hw.cpu.vendor ?? hw.cpu.brand ?? '') ? 'EXPO' : 'XMP';
    out.push({
      id: 'memory-speed',
      title: `Memory runs at ${fmt(slow.now)} MT/s, but it is made for ${fmt(slow.rated)}`,
      detail: 'Games limited by the processor lose the most. New PCs often come this way: the faster speed has to be turned on once.',
      fix: [
        'Restart the PC and press Delete or F2 as it starts, to open its BIOS.',
        `Turn on ${profile}${profile === 'EXPO' ? ' (some boards call it DOCP or XMP)' : ''}, then save and exit.`,
        ...(hw.memory.dimms.length > 2 ? ['With four sticks some boards cannot reach it. If the PC does not start well, choose the next speed down.'] : []),
      ],
    });
  }
  for (const { display, best } of slowDisplays(f.displays ?? [])) {
    out.push({
      id: `refresh:${display.display}`,
      title: `${display.main || (f.displays ?? []).length === 1 ? 'Your display' : 'A second display'} runs at ${display.mode.hz} Hz, but it can do ${best}`,
      detail: `However many frames a game makes, you see at most ${display.mode.hz} a second.`,
      fix: [`Open Displays, choose ${best} Hz and keep it.`],
      go: { label: 'Open Displays', view: 'displays' },
    });
  }
  if (hw && hw.memory.dimms.length === 1 && hw.board.formFactor !== 'laptop' && !/SODIMM|SOLDER/i.test(hw.memory.dimms[0]!.formFactor ?? '')) {
    out.push({
      id: 'one-stick',
      title: 'One memory stick works alone',
      detail: 'With two, the processor reads from both at once. It helps most in games limited by the processor, and with graphics built into it.',
      fix: ['Add a second stick, the same as the first, in the slot your board’s manual pairs with it.'],
    });
  }
  for (const g of hw?.gpus ?? []) {
    const months = driverAge(g.driverDate, now);
    const page = driverPage(g);
    if (months == null || months < OLD_DRIVER || !page) continue;
    out.push({
      id: `driver:${g.name}`,
      title: `The ${g.name}'s driver is ${months} months old`,
      detail: 'Makers tune their drivers for new games, so a new one often adds speed and fixes crashes.',
      fix: [`Download the latest from ${page.name} and install it.`],
      link: { label: `${page.name}'s drivers`, href: page.href },
    });
  }
  if (f.power?.mode === 'efficiency') {
    out.push({
      id: 'power-mode',
      title: 'Windows is set to save power',
      detail: 'Best power efficiency holds the processor back, in games too.',
      fix: ['Set the power mode to Balanced. On a laptop, plug it in to play.'],
      set: { label: 'Set to Balanced', setting: { kind: 'powerMode', mode: 'balanced' } },
    });
  }
  return out;
}
