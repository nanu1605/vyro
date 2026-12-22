<script lang="ts">
  // The sensor screen's window (3.5), `index.html#sensor-screen`: it fills the display the owner
  // chose (src-tauri/src/sensor_screen.rs). Esc or a double click turns it off.
  import { onMount } from 'svelte';
  import SensorFace from './components/SensorFace.svelte';
  import { closeSensorScreen, getSensorScreen, onSensorScreen, onWidgetSensors } from './ipc';
  import { loadPrefs, prefs, profileSpec } from './prefs.svelte';
  import type { SensorScreenView } from './sensor-screen';
  import { applyLook } from './themes';
  import type { SensorSnapshot } from './types';

  let v = $state.raw<SensorScreenView | null>(null);
  let snap = $state.raw<SensorSnapshot | null>(null);

  onMount(() => {
    void loadPrefs().catch(() => {});
    const stops: Array<() => void> = [];
    let disposed = false;
    const keep = (p: Promise<() => void>) => void p.then((fn) => (disposed ? fn() : stops.push(fn))).catch(() => {});
    void getSensorScreen()
      .then((x) => (v = x))
      .catch(() => {});
    keep(onSensorScreen((x) => (v = x)));
    keep(onWidgetSensors((s) => (snap = s)));
    return () => {
      disposed = true;
      stops.forEach((f) => f());
    };
  });

  $effect(() => applyLook({ theme: prefs.theme, accent: prefs.accent, openOn: prefs.openOn, accentFrom: prefs.accentFrom, glassKind: prefs.glassKind, backgroundTransparency: prefs.backgroundTransparency }));
  $effect(() => {
    document.documentElement.dataset.motion = profileSpec().motion;
  });
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && void closeSensorScreen()} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<main ondblclick={() => void closeSensorScreen()}>
  {#if v}<SensorFace screen={v.screen} {snap} />{/if}
</main>

<style>
  main {
    position: fixed;
    inset: 0;
    overflow: hidden;
    background: var(--bg);
    cursor: default;
    user-select: none;
  }
</style>
