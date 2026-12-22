// The sensor screen in the browser preview (3.5): a constructed main display and a case's strip,
// kept while the page is open. `?displays=1` has the main display only.

import type { SensorScreenView } from './sensor-screen';
import type { SensorDisplayNow, SensorScreen } from './types';

const MAIN: SensorDisplayNow = { name: '\\\\.\\DISPLAY1', width: 2560, height: 1440, main: true };
const STRIP: SensorDisplayNow = { name: '\\\\.\\DISPLAY3', width: 1920, height: 480, main: false };
const alone = typeof location !== 'undefined' && new URLSearchParams(location.search).get('displays') === '1';
const listeners = new Set<(v: SensorScreenView) => void>();

let screen: SensorScreen = {
  on: false,
  display: null,
  readings: ['cpu.usage', 'cpu.temp', 'gpu.0.usage', 'gpu.0.temp', 'mem.load'],
  clock: true,
  game: true,
  brightness: 100,
  onTop: true,
};

export function simSensorScreen(): SensorScreenView {
  const displays = alone ? [MAIN] : [MAIN, STRIP];
  return structuredClone({ screen, displays, connected: displays.some((d) => d.name === screen.display?.name) });
}

export function simSetSensorScreen(next: SensorScreen): SensorScreenView {
  screen = structuredClone({ ...next, on: next.on && next.display !== null });
  const v = simSensorScreen();
  for (const cb of listeners) cb(v);
  return v;
}

export function simCloseSensorScreen(): void {
  simSetSensorScreen({ ...screen, on: false });
}

export function onSimSensorScreen(cb: (v: SensorScreenView) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
