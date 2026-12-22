import { describe, expect, it } from 'vitest';
import { driverAge, ratedSpeed, slowDisplays, slowdowns, slowMemory } from './slowdowns';
import { sampleHardware, sampleLaptop } from './sample';
import type { DisplayControls, HardwareId } from './types';

/** Constructed from the preview's PC. */
function pc(dimms: Array<{ part?: string; speed?: number; now: number }>, p: Partial<HardwareId> = {}): HardwareId {
  const d = sampleHardware.memory.dimms[0]!;
  return {
    ...sampleHardware,
    ...p,
    memory: { ...sampleHardware.memory, dimms: dimms.map((x) => ({ ...d, partNumber: x.part ?? null, speedMts: x.speed ?? null, configuredSpeedMts: x.now })) },
  };
}
const display = (hz: number, all: number[], main = true): DisplayControls => ({
  display: '\\\\.\\DISPLAY1',
  main,
  mode: { width: 2560, height: 1440, hz },
  modes: [...all.map((h) => ({ width: 2560, height: 1440, hz: h })), { width: 1920, height: 1080, hz: 360 }],
  hdr: null,
  brightness: null,
});

describe('the speed a memory stick is sold as', () => {
  it('is read from the part number as each maker writes it', () => {
    for (const [part, speed] of [
      ['CMK16GX5M1B5600C40', 5600],
      ['CMW32GX4M2D3600C18', 3600],
      ['F5-6000J3038F16G', 6000],
      ['F4-3600C16-16GTZR', 3600],
      ['KF556C40BB-16', 5600],
      ['KF426C16BB/8', 2666],
      ['HX432C16FB3/8', 3200],
      ['CT16G48C40U5', 4800],
      ['BL16G36C16U4B.M8FB1', 3600],
      ['CT8G4DFRA32A.C8FE', 3200],
      ['AX5U6000C4016G-B', 6000],
    ] as const)
      expect(ratedSpeed(part), part).toBe(speed);
  });
  it('is nothing for a part number that does not say', () => {
    for (const p of [null, '', 'HMCG78AGBUA081N', 'M425R1GB4BB0-CWMOD', '9905790-013.A00G']) expect(ratedSpeed(p)).toBeNull();
  });
});

describe('hidden slowdowns', () => {
  it('finds memory under its rated speed, by its part number or by what Windows says', () => {
    expect(slowMemory(pc([{ part: 'F5-6000J3038F16G', now: 4800 }]))).toEqual({ rated: 6000, now: 4800 });
    expect(slowMemory(pc([{ speed: 3200, now: 2133 }]))).toEqual({ rated: 3200, now: 2133 });
    expect(slowMemory(pc([{ part: 'F5-6000J3038F16G', now: 6000 }]))).toBeNull();
    // Half the rate is the clock.
    expect(slowMemory(pc([{ part: 'F5-6000J3038F16G', now: 3000 }]))).toBeNull();
    expect(slowMemory({ ...pc([{ speed: 5600, now: 4800 }]), board: sampleLaptop.board })).toBeNull();
  });

  it('names the setting by the processor’s maker', () => {
    const amd = pc([{ part: 'F5-6000J3038F16G', now: 4800 }, { part: 'F5-6000J3038F16G', now: 4800 }], { cpu: { ...sampleHardware.cpu, vendor: 'AuthenticAMD' }, gpus: [] });
    const [s] = slowdowns({ hardware: amd, displays: null, power: null });
    expect(s!.title).toBe('Memory runs at 4,800 MT/s, but it is made for 6,000');
    expect(s!.fix[1]).toContain('EXPO');
  });

  it('finds a display under its fastest rate at the size it shows', () => {
    expect(slowDisplays([display(60, [60, 144])]).map((d) => d.best)).toEqual([144]);
    expect(slowDisplays([display(144, [60, 144])])).toEqual([]);
    // 59.94 against 60 is no difference, and another size's rate does not count.
    expect(slowDisplays([display(59, [59, 60])])).toEqual([]);
  });

  it('finds an old driver, one stick alone and a power mode that saves', () => {
    const now = Date.parse('2026-12-22');
    expect(driverAge('9-19-2024', now)).toBe(27);
    expect(driverAge('not a date', now)).toBeNull();
    const list = slowdowns({ hardware: pc([{ now: 5600 }]), displays: [display(144, [144])], power: { mode: 'efficiency' } as never }, now);
    expect(list.map((s) => s.id.split(':')[0])).toEqual(['one-stick', 'driver', 'power-mode']);
    expect(list[1]!.link!.href).toContain('nvidia.com');
    expect(list[2]!.set!.setting).toEqual({ kind: 'powerMode', mode: 'balanced' });
  });

  it('finds nothing where all is right, or nothing was read', () => {
    const fine = pc([{ part: 'F5-6000J3038F16G', now: 6000 }, { part: 'F5-6000J3038F16G', now: 6000 }], { gpus: [{ ...sampleHardware.gpus[0]!, driverDate: '2026-11-20' }] });
    expect(slowdowns({ hardware: fine, displays: [display(144, [144])], power: { mode: 'balanced' } as never }, Date.parse('2026-12-22'))).toEqual([]);
    expect(slowdowns({ hardware: null, displays: null, power: null })).toEqual([]);
  });
});
