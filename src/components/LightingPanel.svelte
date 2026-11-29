<script lang="ts">
  // Ambient lighting (2.6; the owner: "Whatever is glowing in the screen ... the RGB of the
  // keyboard or mouse or any other devices ... should change automatically with the colour which
  // is glowing most on the screen"). The colour glowing most on the screen, on the devices picked,
  // through OpenRGB, and since 2.6.4 through MSI Center's Mystic Light (Clokrix's service runs MSI's
  // kit). The colour and OpenRGB's and MSI Center's states come live while the view is open.
  import { untrack } from 'svelte';
  import Card from './Card.svelte';
  import CardGrid, { type CardItem } from './CardGrid.svelte';
  import Dropdown from './Dropdown.svelte';
  import LoadState from './LoadState.svelte';
  import More from './More.svelte';
  import {
    getLighting,
    onLightingStatus,
    openMsiCenterPage,
    royalTest,
    setLighting,
    setLightZone,
    setUpMystic,
    setUpOpenRgb,
    watchLighting,
    type LightingView,
  } from '../ipc';
  import type { LightDevice, LightingSettings, LightingStatus, LightSpeed, LightZone, NoColour, Rgb8, RoyalTestAsk, RoyalTestStatus } from '../types';

  interface Props {
    active: boolean;
  }
  let { active }: Props = $props();

  let lv = $state.raw<LightingView | null>(null);
  let status = $state.raw<LightingStatus | null>(null);
  let error = $state<string | null>(null);
  let busy = $state(false);
  // Set up OpenRGB (2.6.1): pressed, and what came of it.
  let settingUp = $state(false);
  let setupNote = $state<string | null>(null);
  // A header's LED count (2.6.3): what is typed in each box (by device and zone), the one being
  // sent, and what came of the last Set, under its device.
  let drafts = $state<Record<string, string>>({});
  let sizing = $state<string | null>(null);
  let zoneNote = $state<{ device: string; text: string } | null>(null);
  // Set up MSI lighting (2.6.4): pressed, and what came of it when it was refused.
  let settingMystic = $state(false);
  let mysticNote = $state<string | null>(null);

  const CARDS: CardItem[] = [
    { id: 'light-main', title: 'Ambient lighting', w: 2 },
    { id: 'light-devices', title: 'Devices' },
    { id: 'light-look', title: 'How it follows the screen' },
  ];

  const SPEEDS: Array<{ id: LightSpeed; label: string; text: string }> = [
    { id: 'auto', label: 'Auto', text: 'Fast while a game is in front, smooth otherwise.' },
    { id: 'fast', label: 'Fast', text: 'About a tenth of a second: games.' },
    { id: 'smooth', label: 'Smooth', text: 'About half a second: films and videos.' },
  ];
  const NO_COLOUR: Array<{ id: NoColour; label: string }> = [
    { id: 'white', label: 'White' },
    { id: 'accent', label: 'Clokrix blue' },
    { id: 'off', label: 'Off' },
  ];

  async function load(): Promise<void> {
    try {
      lv = await getLighting();
      status = lv.status;
      error = null;
    } catch (e) {
      error = String(e);
    }
  }

  async function change(patch: Partial<LightingSettings>): Promise<void> {
    if (!lv) return;
    busy = true;
    try {
      lv = await setLighting({ ...lv.settings, ...patch });
      status = lv.status;
      error = null;
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }

  async function setUp(): Promise<void> {
    settingUp = true;
    setupNote = null;
    try {
      setupNote = await setUpOpenRgb();
      error = null;
    } catch (e) {
      setupNote = String(e);
    } finally {
      settingUp = false;
      status = await watchLighting().catch(() => status);
    }
  }

  async function setUpMsi(): Promise<void> {
    settingMystic = true;
    mysticNote = null;
    try {
      await setUpMystic();
    } catch (e) {
      mysticNote = String(e);
    } finally {
      settingMystic = false;
      status = await watchLighting().catch(() => status);
    }
  }

  async function openMsi(): Promise<void> {
    mysticNote = null;
    try {
      await openMsiCenterPage();
    } catch (e) {
      mysticNote = String(e);
    }
  }

  // 2.6.5: the Royal Kludge fade test (the owner's choice, "Test custom mode"), run by the
  // lighting thread; what it says as it goes.
  let testNote = $state<string | null>(null);
  async function runTest(ask: RoyalTestAsk): Promise<void> {
    testNote = null;
    try {
      await royalTest(ask);
      status = await watchLighting().catch(() => status);
    } catch (e) {
      testNote = String(e);
    }
  }
  function testWords(t: RoyalTestStatus, following: boolean): string {
    const sent = `${t.colours} colour${t.colours === 1 ? '' : 's'}${t.slowestMs === null ? '' : `, each reached the keyboard within ${t.slowestMs} ms`}`;
    switch (t.step) {
      case 'fading':
        return 'Fading red to blue: watch the keys…';
      case 'faded':
        return `Faded: ${sent}. Now unplug the keyboard, plug it back in and press Check.`;
      case 'checking':
        return t.checked ? 'Checking: the keys show what the keyboard kept. In 15 seconds it goes back as it was.' : 'Waiting for the keyboard: plug it back in.';
      case 'done':
        return t.failed
          ? `The test stopped: ${t.failed}`
          : `Checked. The keyboard ${following ? 'follows the screen' : 'has its rainbow'} again: tell us what its keys showed.`;
      default:
        return '';
    }
  }

  // The owner's Set: the count typed for header `z` of device `d`, sent to OpenRGB.
  async function setZone(d: LightDevice, z: LightZone): Promise<void> {
    const key = `${d.id}/${z.name}`;
    const typed = (drafts[key] ?? '').trim();
    const leds = Number(typed);
    if (typed === '' || !Number.isInteger(leds) || leds < z.min || leds > z.max) {
      zoneNote = { device: d.id, text: `Type a whole number from ${z.min} to ${z.max} for ${z.name}.` };
      return;
    }
    sizing = key;
    try {
      await setLightZone({ device: d.id, zone: z.name, leds });
      delete drafts[key];
      zoneNote = { device: d.id, text: `${z.name}: ${leds} LED${leds === 1 ? '' : 's'} sent to OpenRGB, which keeps it.` };
      status = await watchLighting().catch(() => status);
    } catch (e) {
      zoneNote = { device: d.id, text: String(e) };
    } finally {
      sizing = null;
    }
  }

  function pick(id: string, on: boolean): void {
    if (!lv) return;
    const devices = lv.settings.devices.filter((d) => d !== id);
    if (on) devices.push(id);
    void change({ devices });
  }

  // Read on opening; while open, the colour and OpenRGB's state come every quarter second, asked
  // for again every 2 s.
  $effect(() => {
    if (!active) return;
    untrack(() => void load());
    const ask = () => void watchLighting().then((s) => (status = s)).catch(() => {});
    ask();
    const timer = setInterval(ask, 2000);
    let stop: (() => void) | undefined;
    let disposed = false;
    void onLightingStatus((s) => (status = s)).then((fn) => {
      if (disposed) fn();
      else stop = fn;
    });
    return () => {
      disposed = true;
      clearInterval(timer);
      stop?.();
    };
  });

  // "A", "A and B", "A, B and C".
  const list = (items: string[]) => (items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
  const hex = (c: Rgb8) => '#' + [c.r, c.g, c.b].map((v) => v.toString(16).padStart(2, '0')).join('');
  const settings = $derived(lv?.settings);
  const speed = $derived(SPEEDS.find((s) => s.id === settings?.speed));
  const picked = $derived(status?.devices.filter((d) => d.picked && d.direct).length ?? 0);
  // MSI Center (2.6.4): it answers; its lights listed and picked.
  const answering = $derived(status?.mystic.state === 'answering');
  const msiLights = $derived(status?.devices.filter((d) => d.through === 'MSI Center') ?? []);
  // 2.6.5: a Royal Kludge keyboard, lit by Clokrix itself over its cable (`lighting::royal`).
  const OWN_CABLE = 'its USB cable';
  const sources = $derived(
    [
      status?.link === 'connected' ? 'OpenRGB' : null,
      answering ? 'MSI Center' : null,
      status?.devices.some((d) => d.through === OWN_CABLE) ? 'Clokrix itself' : null,
    ].filter((x): x is string => x !== null),
  );
  // The steps to light through MSI Center (2.6.4; the owner: "mention clearly the steps in
  // clokrix so user can easily proceed without any hindrance"), each done, now, or to come.
  type StepState = 'done' | 'now' | 'todo';
  const STATE_WORDS: Record<StepState, string> = { done: 'Done', now: 'Next', todo: 'Still to do' };
  const msiTicked = $derived(msiLights.filter((d) => d.picked && d.direct));
  const msiRefused = $derived(msiLights.filter((d) => d.picked && !d.direct));
  const msiTickable = $derived(msiLights.filter((d) => d.direct));
  // Headers for 3-pin (5 V addressable) fans and strips, which a case's hub uses.
  const msiArgb = $derived(msiTickable.filter((d) => /ARGB|RAINBOW/i.test(d.name)).map((d) => d.name));
  const msiSteps = $derived.by(() => {
    const m = status?.mystic.state ?? 'noService';
    const center: StepState = status?.msiCenter || m === 'starting' || m === 'answering' ? 'done' : 'now';
    const setUp: StepState = m === 'notSetUp' || m === 'settingUp' ? (center === 'done' ? 'now' : 'todo') : 'done';
    const answers: StepState = m === 'answering' ? 'done' : setUp === 'done' ? 'now' : 'todo';
    const tick: StepState = m !== 'answering' ? 'todo' : msiTicked.length > 0 && msiRefused.length === 0 ? 'done' : 'now';
    return { center, setUp, answers, tick };
  });
</script>

{#if !lv || !settings}
  <LoadState what="lighting" {error} loading={!error} retry={() => void load()} />
{:else}
  {@const monitors = lv.monitors}
  <CardGrid view="lighting" items={CARDS} min="20rem">
    {#snippet card(id)}
      {#if id === 'light-main'}
        <Card title="Ambient lighting" id="light-main" subtitle="The colour glowing most on the screen, on your RGB devices">
          <label class="check">
            <input
              type="checkbox"
              class="switch"
              role="switch"
              checked={settings.on}
              disabled={busy}
              onchange={(e) => void change({ on: e.currentTarget.checked })}
            />
            <span>Light my devices with the screen's colour</span>
          </label>
          {#if !settings.on}
            <p class="note">Turn this on to set up your lights and pick them.</p>
          {/if}
          {#if settings.on && status}
            <div class="now">
              <span class="swatch" style:background={status.colour ? hex(status.colour) : 'transparent'} aria-hidden="true"></span>
              <div>
                {#if status.link === 'missing' && status.offer && !answering}
                  <p><b>OpenRGB isn't on this PC.</b> Clokrix drives your lights through it.</p>
                  <p class="note">
                    Set up OpenRGB {status.offer} (free, open source): Clokrix downloads it from OpenRGB's release page, checks
                    it is the release it knows, and installs it after one Windows prompt for an administrator. It then runs in
                    the background, starting with Windows. Remove it any time from Windows' Apps.
                  </p>
                  <button type="button" class="primary" disabled={settingUp} onclick={() => void setUp()}>Set up OpenRGB</button>
                {:else if status.link === 'settingUp'}
                  <p role="status"><b>{status.setup === 'installing' ? 'Installing OpenRGB…' : 'Downloading OpenRGB…'}</b></p>
                  <p class="note">
                    {status.setup === 'installing' ? 'Answer the Windows prompt for an administrator.' : 'About 23 MB.'}
                  </p>
                {:else if status.link === 'starting'}
                  <p role="status"><b>Starting OpenRGB…</b></p>
                  <p class="note">It looks for every device first, which can take a minute.</p>
                {:else if (status.link === 'missing' || status.link === 'notRunning') && !answering}
                  <p><b>OpenRGB is not answering.</b></p>
                  <p class="note">
                    Install OpenRGB (free, from <code>openrgb.org</code>) and open it. In its <b>SDK Server</b> tab, choose
                    <b>Start Server</b>, and in its settings start it with Windows, minimised. Clokrix looks for it every 5
                    seconds.
                  </p>
                {:else if status.colour}
                  <p><b>{hex(status.colour)}</b> now{picked === 0 ? ', on no device yet: pick them below' : ` on ${picked} device${picked === 1 ? '' : 's'}`}.</p>
                  {#if status.held}<p class="note">Holding its colour: {status.held}.</p>{/if}
                  {#if status.capture}<p class="note">The screen is read through {status.capture}.</p>{/if}
                {:else}
                  <p class="note">Starting…</p>
                {/if}
                {#if answering && status.link === 'missing' && status.offer}
                  <p class="note">OpenRGB isn't on this PC: Clokrix needs it only for lights MSI Center doesn't drive.</p>
                  <button type="button" disabled={settingUp} onclick={() => void setUp()}>Set up OpenRGB</button>
                {/if}
                {#if setupNote}<p class="note" role="status">{setupNote}</p>{/if}
              </div>
            </div>
            <!-- 2.6.4: MSI Center's Mystic Light, through Clokrix's service, where there are MSI lights:
                 numbered steps, each done, next or still to do. -->
            {@const m = status.mystic}
            {#if m.state !== 'noService' && (m.state !== 'notSetUp' || status.msiCenter || status.msiDevice)}
              {#snippet msiList()}
                <ol class="steps">
                  <li class={msiSteps.center}>
                    <span class="mark" aria-hidden="true">{msiSteps.center === 'done' ? '✓' : '1'}</span>
                    <div>
                      <p><b>MSI Center with Mystic Light</b><span class="sr-only">: {STATE_WORDS[msiSteps.center]}</span></p>
                      {#if msiSteps.center === 'done'}
                        <p class="note">MSI Center is running.</p>
                      {:else}
                        <p class="note">Install MSI Center from MSI's site, add <b>Mystic Light</b> in its Features, and open it once.</p>
                        <button type="button" class="primary" onclick={() => void openMsi()}>Open MSI's page</button>
                      {/if}
                    </div>
                  </li>
                  <li class="tip">
                    <span class="mark" aria-hidden="true">2</span>
                    <div>
                      <p><b>Fans on the case's own hub?</b><span class="sr-only">: a tip</span></p>
                      <p class="note">
                        Hold the case's LED button until the fans blink, so they follow the board. A colour you pick in Mystic
                        Light should then light them: if it does, Clokrix can too.
                      </p>
                    </div>
                  </li>
                  <li class={msiSteps.setUp}>
                    <span class="mark" aria-hidden="true">{msiSteps.setUp === 'done' ? '✓' : '3'}</span>
                    <div>
                      <p><b>Set up MSI lighting</b><span class="sr-only">: {STATE_WORDS[msiSteps.setUp]}</span></p>
                      {#if m.state === 'notSetUp'}
                        <p class="note">
                          Clokrix downloads MSI's own lighting kit (about 1 MB) once, from MSI, and checks it is the one it knows.
                          Its service then uses it, with no Windows prompt.
                        </p>
                        {#if m.note}<p class="note" role="status">{m.note}</p>{/if}
                        <button
                          type="button"
                          class={msiSteps.setUp === 'now' ? 'primary' : ''}
                          disabled={settingMystic}
                          onclick={() => void setUpMsi()}>Set up MSI lighting</button
                        >
                      {:else if m.state === 'settingUp'}
                        <p class="note" role="status">Downloading MSI's lighting kit… (about 1 MB)</p>
                      {:else}
                        <p class="note">MSI's lighting kit is set up.</p>
                      {/if}
                    </div>
                  </li>
                  <li class={msiSteps.answers}>
                    <span class="mark" aria-hidden="true">{msiSteps.answers === 'done' ? '✓' : '4'}</span>
                    <div>
                      <p><b>MSI Center answers</b><span class="sr-only">: {STATE_WORDS[msiSteps.answers]}</span></p>
                      {#if m.state === 'answering'}
                        <p class="note">With {msiLights.length} light{msiLights.length === 1 ? '' : 's'}: {list(msiLights.map((d) => d.name))}.</p>
                      {:else if m.state === 'starting'}
                        <p class="note" role="status">Asking MSI Center…</p>
                      {:else if m.state === 'notAnswering'}
                        <p class="note" role="status"><b>MSI Center isn't answering.</b> {m.note ?? ''}</p>
                        <p class="note">
                          Open MSI Center and check that Mystic Light is installed in its Features and changes your lights.
                          Clokrix asks again every 30 seconds.
                        </p>
                      {:else}
                        <p class="note">Once it is set up, Clokrix asks MSI Center for its lights.</p>
                      {/if}
                    </div>
                  </li>
                  <li class={msiSteps.tick}>
                    <span class="mark" aria-hidden="true">{msiSteps.tick === 'done' ? '✓' : '5'}</span>
                    <div>
                      <p><b>Tick the lights your fans are on</b>, under Devices<span class="sr-only">: {STATE_WORDS[msiSteps.tick]}</span></p>
                      {#if m.state !== 'answering'}
                        <p class="note">MSI Center's lights are listed under Devices once it answers.</p>
                      {:else if msiTickable.length === 0 && msiRefused.length === 0}
                        <p class="note">None of MSI Center's lights takes a single colour: under Devices, each says what MSI Center offers.</p>
                      {:else}
                        <p class="note">
                          {#if msiArgb.length > 0}Fans and strips with 3-pin plugs, and a case's hub, are on {list(msiArgb)}.{/if}
                          {#if msiTickable.some((d) => /^JRGB/i.test(d.name))}4-pin 12 V ones are on JRGB headers.{/if}
                          Not sure? Tick them all: a header with nothing on it does no harm.
                        </p>
                        {#if msiRefused.length > 0}
                          <p class="note" role="status">
                            MSI Center refused a colour for {list(msiRefused.map((d) => d.name))}: Devices says why. The others go on.
                          </p>
                        {/if}
                      {/if}
                    </div>
                  </li>
                </ol>
              {/snippet}
              <div class="mystic">
                {#if msiSteps.tick === 'done'}
                  <p role="status">
                    <b>Your MSI lights follow the screen</b> through MSI Center: {list(msiTicked.map((d) => d.name))}. Mystic Light
                    shows them in one colour meanwhile; they go back to your own effect when this is off.
                  </p>
                  <!-- 2.6.5: how fast MSI Center takes the colours, as the service measures it. -->
                  {#if m.pace != null}
                    <p class="note">
                      {#if m.pace >= 20}
                        MSI Center takes up to {m.pace} colours a second, so they fade with the screen.
                      {:else}
                        MSI Center takes only {m.pace} colour{m.pace === 1 ? '' : 's'} a second, so they change in steps: that is as fast
                        as it goes on this PC.
                      {/if}
                    </p>
                  {/if}
                  <details>
                    <summary>Steps</summary>
                    {@render msiList()}
                  </details>
                {:else}
                  <p><b>Light your MSI lights through MSI Center</b>, the way MSI's own software does:</p>
                  {@render msiList()}
                {/if}
                {#if mysticNote}<p class="note" role="status">{mysticNote}</p>{/if}
              </div>
            {/if}
            <!-- 2.6.2: another lighting program writes over OpenRGB's colours. Named, never touched. -->
            {#each status.others as o (o.name)}
              <div class="other" role="status">
                <p><b>{o.name} is running</b> and takes your lights back from OpenRGB, so they don't change.</p>
                <p class="note">
                  {#if o.services.length > 0}
                    In Windows' Services (Win+R, then <code>services.msc</code>), set {list(o.services)} to Manual and stop
                    {o.services.length === 1 ? 'it' : 'them'}, or {o.remedy}.
                  {:else}
                    Quit {list(o.processes)}, or {o.remedy}.
                  {/if}
                  Then restart the PC. Clokrix never stops another program itself.
                </p>
              </div>
            {/each}
          {/if}
          <div class="row">
            <p class="note">
              Each picture of the screen is made small on the graphics card and kept only as one colour: nothing of it is
              saved or leaves this PC. Close the lighting in iCUE, Synapse, G HUB, Armoury Crate, SignalRGB, or MSI Center
              unless Clokrix lights through it, or they fight OpenRGB for the devices. Turn this off before trying colours in OpenRGB itself: while it is on,
              Clokrix sends its colour to the devices ticked here.
            </p>
            <More about="ambient lighting">
              The colour is the one glowing most: vivid colours count, grey, white and black do not, so a red sign in a dark
              game lights red. It follows the screen's brightness, and never flashes more than 3 times a second whatever the
              screen does. Devices go into OpenRGB's Direct mode while lighting is on, and back to their own mode when it goes
              off, when Clokrix closes, or at its next start after a crash; nothing is saved to a device. A header's LED
              count you set here goes to OpenRGB, which keeps it in its own settings, as its Edit Zone does. Through MSI
              Center, the lights ticked are set to their single-colour style (Steady or No animation, as MSI Center names it)
              and take the screen's colour up to 30 times a second; they go back to their own style and colour when lighting
              goes off, when Clokrix closes, or 5 seconds after Clokrix stops asking. A light MSI Center refuses is put back and
              left alone until lighting is turned off and on. A Royal Kludge RK61 (wired), which OpenRGB doesn't know, is lit by
              Clokrix itself over its cable: one colour on every key. Each colour seems to start its lighting afresh, so it
              takes one only as the screen's visibly changes, up to 3 times a second, and doesn't flicker. It keeps none of
              them once unplugged, so its memory isn't worn. Its own effect can't be read, so it goes back to its rainbow when lighting goes off, when it is unticked, or when Clokrix closes.
            </More>
          </div>
        </Card>
      {:else if id === 'light-devices'}
        <Card title="Devices" id="light-devices" subtitle={sources.length > 0 ? `From ${list(sources)}` : null}>
          {#if !settings.on}
            <p class="note">Turn ambient lighting on to see your devices.</p>
          {:else if !status || (status.devices.length === 0 && status.unlit.length === 0)}
            <p class="note">{status?.link === 'connected' ? 'OpenRGB has no devices.' : status?.link === 'missing' ? 'Once OpenRGB is set up, its devices are listed here.' : 'Waiting for OpenRGB.'}</p>
          {:else}
            <!-- 2.6.4: grouped by what drives them, MSI Center's first; 2.6.5: then those Clokrix
                 lights itself, and the keyboards and mice nothing lights yet. -->
            {@const groups = [
              { title: 'Through MSI Center', items: status.devices.filter((d) => d.through === 'MSI Center') },
              { title: 'Through OpenRGB', items: status.devices.filter((d) => d.through === null) },
              { title: 'By Clokrix itself', items: status.devices.filter((d) => d.through === OWN_CABLE) },
            ].filter((g) => g.items.length > 0)}
            {@const headed = groups.length + (status.unlit.length > 0 ? 1 : 0) > 1}
            {#each groups as g (g.title)}
            {#if headed}<h3 class="group">{g.title}</h3>{/if}
            <ul class="devices">
              {#each g.items as d (d.id)}
                <li>
                  <label class="check">
                    <!-- One ticked that can no longer follow can still be unticked. -->
                    <input
                      type="checkbox"
                      checked={d.picked}
                      disabled={busy || (!d.direct && !d.picked)}
                      onchange={(e) => pick(d.id, e.currentTarget.checked)}
                    />
                    <span>
                      {d.name}
                      <small class:dark={!d.direct && d.picked}>
                        {#if d.through}
                          {d.kind} · through {d.through}{d.note ? `: ${d.note}` : ''}
                        {:else}
                          {d.kind} · {d.leds} LED{d.leds === 1 ? '' : 's'}{d.slow ? ' · on the memory bus: 5 colours a second at most' : ''}{d.direct
                            ? ''
                            : ' · no Direct mode in OpenRGB, so it cannot follow the screen'}
                        {/if}
                      </small>
                    </span>
                  </label>
                  <!-- 2.6.5: the fade test, for a smooth fade through the keyboard's custom mode. -->
                  {#if d.through === OWN_CABLE}
                    {@const t = status.royalTest}
                    {@const running = t.step === 'fading' || t.step === 'checking'}
                    <section class="rtest" aria-labelledby="rtest-{d.id}">
                      <h4 id="rtest-{d.id}">Test smooth fades</h4>
                      <p class="note">
                        This keyboard blinks each time it takes a colour, so it can't fade as other lights do. Its own custom
                        mode might take colours without blinking. This test checks that, and that the keyboard doesn't keep
                        them in its memory, before Clokrix uses it.
                      </p>
                      <ol>
                        <li>
                          Press <b>Fade red to blue</b> and watch the keys: red for a second, then a 2-second fade to blue.
                          <button type="button" class:primary={t.colours === 0} disabled={busy || running} onclick={() => runTest('fade')}>Fade red to blue</button>
                        </li>
                        <li>
                          Unplug the keyboard and plug it back in, then press <b>Check</b>. Clokrix turns on its custom mode
                          without sending a colour, for 15 seconds.
                          <button type="button" class:primary={t.step === 'faded'} disabled={busy || running || t.colours === 0} onclick={() => runTest('check')}>Check</button>
                        </li>
                        <li>
                          Tell us whether the fade was smooth or blinked, whether it started red or green, and what the keys
                          showed after Check. Blue means the keyboard kept the colours.
                        </li>
                      </ol>
                      <p class="note" role="status">{testNote ?? testWords(t, d.picked && d.direct)}</p>
                    </section>
                  {/if}
                  <!-- 2.6.3: a header for fans or a strip has no LEDs until its count is set. -->
                  {#if d.zones.length > 0}
                    <div class="zones">
                      {#each d.zones as z (z.name)}
                        {@const key = `${d.id}/${z.name}`}
                        <form
                          class="zone"
                          novalidate
                          onsubmit={(e) => {
                            e.preventDefault();
                            void setZone(d, z);
                          }}
                        >
                          <span class="zname">
                            {z.name}
                            <small class:dark={z.leds === 0}>
                              {z.leds === 0 ? 'no LEDs set, so its fans or strip stay dark' : `${z.leds} LED${z.leds === 1 ? '' : 's'}`}
                            </small>
                          </span>
                          <input
                            type="number"
                            inputmode="numeric"
                            min={z.min}
                            max={z.max}
                            step="1"
                            placeholder={z.leds === 0 ? 'LEDs' : String(z.leds)}
                            aria-label="LEDs on {z.name}"
                            value={drafts[key] ?? ''}
                            oninput={(e) => (drafts[key] = e.currentTarget.value)}
                          />
                          <button type="submit" aria-label="Set {z.name}'s LEDs" disabled={busy || sizing === key}>Set</button>
                        </form>
                      {/each}
                      {#if zoneNote?.device === d.id}<p class="note" role="status">{zoneNote.text}</p>{/if}
                      <p class="note">
                        Add up your fans' LEDs: each fan's box says how many, so 3 fans of 12 make 36. More than you have does no
                        harm; fewer leaves the rest dark.
                      </p>
                    </div>
                  {/if}
                </li>
              {/each}
            </ul>
            {/each}
            {#if status.unlit.length > 0}
              {#if headed}<h3 class="group">Not lit by Clokrix yet</h3>{/if}
              <ul class="devices unlit">
                {#each status.unlit as u, i (`${u.name}/${i}`)}
                  <li>
                    <span>
                      {u.name}
                      <small>{u.kind}{u.ids ? ` · USB ID ${u.ids}` : ''}</small>
                    </span>
                  </li>
                {/each}
              </ul>
              <p class="note">
                Windows lists {status.unlit.length === 1 ? 'this one' : 'these'}, but nothing Clokrix uses can light {status.unlit.length === 1
                  ? 'it'
                  : 'them'} yet: not OpenRGB, MSI Center or Clokrix itself. {status.unlit.length === 1 ? 'If it has' : 'If one has'} lights,
                a screenshot of this list says what is needed to add it.
              </p>
            {/if}
          {/if}
        </Card>
      {:else if id === 'light-look'}
        <Card title="How it follows the screen" id="light-look">
          <div class="field">
            <span class="label" id="light-speed">Speed</span>
            <div class="segmented" role="group" aria-labelledby="light-speed">
              {#each SPEEDS as s (s.id)}
                <button type="button" aria-pressed={settings.speed === s.id} disabled={busy} onclick={() => void change({ speed: s.id })}>{s.label}</button>
              {/each}
            </div>
            {#if speed}<p class="note">{speed.text}</p>{/if}
          </div>
          <label class="slider">
            <span>Brightness</span>
            <input
              type="range"
              min="10"
              max="100"
              step="5"
              value={settings.brightness}
              disabled={busy}
              onchange={(e) => void change({ brightness: Number(e.currentTarget.value) })}
            />
            <output>{settings.brightness}%</output>
          </label>
          <div class="field">
            <span class="label" id="light-none">When the screen has no colour</span>
            <div class="segmented" role="group" aria-labelledby="light-none">
              {#each NO_COLOUR as n (n.id)}
                <button type="button" aria-pressed={settings.noColour === n.id} disabled={busy} onclick={() => void change({ noColour: n.id })}>{n.label}</button>
              {/each}
            </div>
            <p class="note">A document, the desktop, a black screen.</p>
          </div>
          {#if monitors > 1}
            <label class="field inline">
              <span class="label">Monitor</span>
              <Dropdown
                value={settings.monitor}
                disabled={busy}
                options={Array.from({ length: monitors }, (_, i) => ({ value: i, label: i === 0 ? 'The main monitor' : `Monitor ${i + 1}` }))}
                onchange={(monitor) => void change({ monitor })}
              />
            </label>
          {/if}
        </Card>
      {/if}
    {/snippet}
  </CardGrid>
  {#if error}<p class="err" role="alert">{error}</p>{/if}
{/if}

<style>
  .check {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    margin: 0.4rem 0 0.6rem;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .check input {
    margin-top: 0.15rem;
  }
  .check small {
    display: block;
    color: var(--muted);
    font-size: 0.75rem;
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
  }
  .note {
    margin: 0.2rem 0;
    color: var(--muted);
    font-size: 0.78rem;
  }
  .now {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    margin: 0.6rem 0;
  }
  .now p {
    margin: 0.1rem 0;
  }
  .swatch {
    flex: none;
    width: 3rem;
    height: 3rem;
    border: 1px solid var(--line);
    border-radius: 12px;
    transition: background-color 120ms linear;
  }
  .other {
    margin: 0.6rem 0;
    padding: 0.5rem 0.7rem;
    border-left: 3px solid var(--warn);
    border-radius: 6px;
    background: color-mix(in srgb, var(--warn) 9%, transparent);
  }
  .other p {
    margin: 0.1rem 0;
  }
  .mystic {
    margin: 0.6rem 0;
    padding: 0.5rem 0.7rem;
    border-left: 3px solid var(--accent);
    border-radius: 6px;
    background: color-mix(in srgb, var(--accent) 8%, transparent);
  }
  .mystic p {
    margin: 0.1rem 0;
  }
  .mystic button {
    margin-top: 0.4rem;
  }
  .mystic details summary {
    margin-top: 0.3rem;
    color: var(--muted);
    font-size: 0.78rem;
    cursor: pointer;
  }
  /* The numbered steps (2.6.4): done in green with a tick, the next one marked in the accent,
     those still to come dimmed. */
  .steps {
    margin: 0.5rem 0 0.2rem;
    padding: 0;
    list-style: none;
  }
  .steps li {
    display: flex;
    gap: 0.6rem;
    padding: 0.35rem 0.4rem;
    border-radius: 6px;
  }
  .steps li > div {
    flex: 1;
    min-width: 0;
  }
  .steps .mark {
    display: grid;
    place-items: center;
    flex: none;
    width: 1.4rem;
    height: 1.4rem;
    border: 1px solid var(--line);
    border-radius: 50%;
    font-size: 0.75rem;
    font-weight: 600;
  }
  .steps li.done .mark {
    border-color: var(--ok);
    color: var(--ok);
  }
  .steps li.now {
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .steps li.now .mark {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--bg);
  }
  .steps li.todo > div {
    opacity: 0.75;
  }
  .steps li.tip .mark {
    border-style: dashed;
    color: var(--muted);
  }
  .group {
    margin: 0.6rem 0 0.1rem;
    color: var(--muted);
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .check small.dark {
    color: var(--warn);
  }
  .devices {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* 2.6.5: the keyboards and mice nothing lights, as the rows above without their box. */
  .unlit li {
    margin: 0.4rem 0 0.6rem;
    font-size: 0.85rem;
  }
  .unlit small {
    display: block;
    color: var(--muted);
    font-size: 0.75rem;
  }
  .zones {
    margin: -0.3rem 0 0.7rem 1.6rem;
  }
  /* 2.6.5: the fade test, under the keyboard's row. */
  .rtest {
    margin: -0.2rem 0 0.8rem 1.6rem;
    font-size: 0.85rem;
  }
  .rtest h4 {
    margin: 0 0 0.2rem;
    font-size: 0.85rem;
  }
  .rtest ol {
    margin: 0.4rem 0;
    padding-left: 1.2rem;
  }
  .rtest li {
    margin: 0.3rem 0;
  }
  .rtest button {
    display: block;
    margin-top: 0.3rem;
  }
  .zone {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.5rem;
    margin: 0.3rem 0;
    font-size: 0.82rem;
  }
  .zname {
    flex: 1 1 10rem;
    min-width: 0;
  }
  .zname small {
    display: block;
    color: var(--muted);
    font-size: 0.75rem;
  }
  .zname small.dark {
    color: var(--warn);
  }
  .zone input {
    width: 5.5rem;
    padding: 0.25rem 0.45rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: var(--bg);
    color: var(--text);
    font: inherit;
  }
  .field {
    margin: 0.5rem 0 0.8rem;
  }
  .field .label {
    display: block;
    margin-bottom: 0.3rem;
    font-size: 0.85rem;
  }
  .field.inline {
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }
  .field.inline .label {
    margin: 0;
  }
  .slider {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.6rem;
    margin: 0.4rem 0 0.8rem;
    font-size: 0.85rem;
  }
  button.primary {
    margin-top: 0.4rem;
    border-color: color-mix(in srgb, var(--accent) 55%, var(--line));
    background: color-mix(in srgb, var(--accent) 16%, var(--bg));
  }
  .err {
    color: var(--bad, #d14343);
  }
</style>
