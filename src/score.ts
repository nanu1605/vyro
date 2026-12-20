// The Performance Score (P17) in words: input names, bands and the parts behind each sub-score.
// The engine works in °C; differences convert to °F without the offset.

import type { DriveInfo, PerformanceScore, ScoreBand, ScoreInputId, ScorePart, ScorePoint, ScoreTip, TempUnit } from './types';
import type { Tab } from './nav';
import { cToF, tempSymbol } from './units';

export const INPUTS: Record<ScoreInputId, { label: string; hint: string }> = {
  thermals: { label: 'Thermals', hint: 'Degrees left below the CPU’s and GPU’s limits under load' },
  sustainedClocks: { label: 'Sustained clocks', hint: 'How much the clock sags over long full load' },
  throttling: { label: 'Throttling', hint: 'Time under load the hardware reported limiting for heat or current' },
  cooling: { label: 'Cooling', hint: 'Temperature for the load and fan speed against their usual' },
  storage: { label: 'Storage health', hint: 'Drive health, SSD life left, free space on the system drive' },
  memory: { label: 'Memory pressure', hint: 'How full the RAM gets' },
  network: { label: 'Network quality', hint: 'Ping and lost replies to the ping target' },
  stability: { label: 'Stability', hint: 'Unexpected shutdowns and hardware errors in 30 days' },
  deviation: { label: 'Change from usual', hint: 'Insights warnings now' },
};

export const BANDS: Record<ScoreBand, { label: string; tone: 'ok' | 'warn' | 'fail' }> = {
  excellent: { label: 'Excellent', tone: 'ok' },
  good: { label: 'Good', tone: 'ok' },
  fair: { label: 'Fair', tone: 'warn' },
  needsAttention: { label: 'Needs attention', tone: 'fail' },
};

/** "17 °C", "31 °F" (a difference), "61%", "18 ms", "2". */
export function fmtPart(p: ScorePart, unit: TempUnit): string {
  if (p.unit === '°C') {
    const v = unit === 'f' ? (p.difference ? p.value * 1.8 : cToF(p.value)) : p.value;
    return `${Math.round(v)} ${tempSymbol(unit)}`;
  }
  if (p.unit === 'health') return ['good', 'caution', 'bad'][Math.round(p.value)] ?? '—';
  const digits = p.unit === '%' && Math.abs(p.value) < 10 ? 1 : 0;
  const n = Number(p.value.toFixed(digits)).toLocaleString('en-US');
  if (p.unit === '%') return `${n}%`;
  return p.unit ? `${n} ${p.unit}` : n;
}

/** "Based on 7 of 9 inputs (85% of the weight)". */
export function coverageText(s: PerformanceScore): string {
  const have = s.inputs.filter((i) => i.score != null).length;
  const pct = Math.round(s.coverage * 100);
  return have === s.inputs.length ? `Based on all ${have} inputs` : `Based on ${have} of ${s.inputs.length} inputs (${pct}% of the weight)`;
}

/** What the stored scores say about the trend: the change over about 30 days, if known. */
export function trendText(history: ScorePoint[], now: number): string | null {
  const same = history.filter((p) => p.formula === history.at(-1)?.formula);
  const last = same.at(-1);
  if (!last || same.length < 2) return null;
  const month = same.filter((p) => p.ts <= now - 25 * 86_400).at(-1) ?? same[0]!;
  if (month === last) return null;
  const days = Math.max(1, Math.round((last.ts - month.ts) / 86_400));
  const d = last.score - month.score;
  return d === 0 ? `Unchanged over ${days} days` : `${d > 0 ? 'Up' : 'Down'} ${Math.abs(d)} over ${days} days`;
}

/** SVG path of the daily scores over `width` × `height` (0–100 on the y axis). */
export function trendPath(history: ScorePoint[], width: number, height: number): string {
  if (history.length < 2) return '';
  const t0 = history[0]!.ts;
  const span = Math.max(1, history.at(-1)!.ts - t0);
  return history
    .map((p, i) => {
      const x = ((p.ts - t0) / span) * width;
      const y = height - (p.score / 100) * height;
      return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(' ');
}

// --- How to raise the score (3.0): the core works out each suggestion's numbers (score/tips.rs);
// these say them. Every word comes from the reading, the reading for full marks, and the points.

/** "+5", or "+<1" for less than half a point. */
export function tipPoints(points: number): string {
  return points >= 0.5 ? `+${Math.round(points)}` : '+<1';
}

/** The system drive's volume the score reads (its largest, as score/measure.rs takes it), and
 * the GB to free on it to reach `targetPct` free; `null` when it is not known or already there. */
export function freeToReach(drives: readonly DriveInfo[], targetPct: number): { letter: string; gb: number } | null {
  const sys = drives.find((d) => d.system);
  const vol = sys?.volumes
    .filter((v) => v.totalMB != null && v.freeMB != null && v.totalMB > 0)
    .sort((a, b) => b.totalMB! - a.totalMB!)[0];
  if (!vol) return null;
  const need = (targetPct / 100) * vol.totalMB! - vol.freeMB!;
  return need > 0 ? { letter: vol.letter || 'the system drive', gb: Math.ceil(need / 1024) } : null;
}

export interface TipWords {
  title: string;
  text: string;
  /** A view that helps, with the button's words. */
  go?: { label: string; view: Tab };
}

/** A suggestion in words. `free` is what `freeToReach` found for the system drive, if known. */
export function tipWords(t: ScoreTip, unit: TempUnit, free: { letter: string; gb: number } | null = null): TipWords {
  const now = fmtPart({ label: t.label, value: t.value, unit: t.unit, difference: t.difference, score: t.score, kind: t.kind }, unit);
  const full = t.target == null ? null : fmtPart({ label: t.label, value: t.target, unit: t.unit, difference: t.difference, score: 100, kind: t.kind }, unit);
  const device = t.label.split(' ')[0] ?? 'It';
  const fullAt = (what: string) => (full == null ? '' : ` ${what.replace('{full}', full)}`);
  switch (t.kind) {
    case 'headroom':
      return {
        title: `Keep the ${device} cooler under load`,
        text: `It runs ${now} below its limit under load;${fullAt('{full} or more scores full marks.')} Clean the dust from the cooler and the case's fans, check the case breathes, or raise its fan curve.`,
        go: { label: 'Open Cooling', view: 'cooling' },
      };
    case 'sag':
      return {
        title: `Keep the ${device}'s clock up under long load`,
        text: `Its clock drops ${now} over long full load;${fullAt('{full} or less scores full marks.')} When Throttling shows no heat or current limit meanwhile, the drop is its power limit: Windows' "Best performance" power mode, and a laptop plugged in, keep it higher. When it runs hot, better cooling helps too.`,
        go: { label: 'Open Cooling', view: 'cooling' },
      };
    case 'throttle':
      return {
        title: 'Stop the heat and current limits',
        text: `The CPU or GPU was held back for heat or current ${now} of the time under load;${fullAt('{full} scores full marks.')} Better cooling, or a higher fan curve, lets it run free.`,
        go: { label: 'Open Cooling', view: 'cooling' },
      };
    case 'hotter':
      return {
        title: 'Find why the CPU runs hotter than usual',
        text: `It runs ${now} hotter than usual for the same load;${fullAt('{full} or less scores full marks.')} Dust in the cooler, a fan that stopped, or dried thermal paste are the usual causes.`,
        go: { label: 'Open Cooling', view: 'cooling' },
      };
    case 'fan':
      return {
        title: 'Check the CPU fan',
        text: `It spins at ${now} of its usual speed at the same temperature;${fullAt('{full} or more scores full marks.')} A fan clogged with dust or starting to fail slows down.`,
        go: { label: 'Open Cooling', view: 'cooling' },
      };
    case 'driveHealth':
      return {
        title: 'Back up the drive that reports a health warning',
        text: 'A drive reports a health warning: copy what matters on it elsewhere now. Storage shows which drive and why.',
        go: { label: 'Open Storage', view: 'storage' },
      };
    case 'ssdLife':
      return {
        title: 'Plan to replace a worn SSD',
        text: `An SSD has ${now} of its rated life left;${fullAt('{full} or more scores full marks.')} Keep backups of it, and plan a new drive.`,
        go: { label: 'Open Storage', view: 'storage' },
      };
    case 'freeSpace':
      return {
        title: free ? `Free ${free.gb} GB on ${free.letter}` : 'Free space on the system drive',
        text: `The system drive has ${now} free;${fullAt('{full} or more scores full marks.')}${free ? ` Freeing about ${free.gb} GB gets it there.` : ''} Empty the Recycle Bin, clear temporary files, and move or remove large files you no longer need.`,
        go: { label: 'Open Storage', view: 'storage' },
      };
    case 'memory':
      return {
        title: 'Leave the RAM more room',
        text: `RAM in use reaches ${now};${fullAt('{full} or less scores full marks.')} Close programs you are not using (Processes shows the biggest), or add RAM.`,
        go: { label: 'Open Processes', view: 'processes' },
      };
    case 'ping':
      return {
        title: 'Steady the connection',
        text: `Ping reaches ${now};${fullAt('{full} or less scores full marks.')} A network cable instead of Wi-Fi, or the PC nearer the router, helps most.`,
        go: { label: 'Open Network', view: 'network' },
      };
    case 'loss':
      return {
        title: 'Stop the lost replies',
        text: `${now} of the pings got no reply;${fullAt('{full} scores full marks.')} A network cable, or a stronger Wi-Fi signal, stops them.`,
        go: { label: 'Open Network', view: 'network' },
      };
    case 'shutdowns':
      return {
        title: 'Find why the PC shut down unexpectedly',
        text: `${now} unexpected ${t.value === 1 ? 'shutdown' : 'shutdowns'} in 30 days. Health's events say when; overheating, a power supply or a crash can cause them.`,
        go: { label: 'Open Health', view: 'health' },
      };
    case 'hardwareErrors':
      return {
        title: 'Look at the hardware errors',
        text: `Windows logged ${now} hardware ${t.value === 1 ? 'error' : 'errors'} in 30 days. Health shows them; an unstable overclock or memory setting often causes them.`,
        go: { label: 'Open Health', view: 'health' },
      };
    case 'warnings':
      return {
        title: 'Look at what Insights found',
        text: `Insights has ${now} ${t.value === 1 ? 'warning' : 'warnings'} now; each is below, with what it is about.`,
      };
    default:
      return { title: t.label, text: `${t.label}: ${now}.` };
  }
}
