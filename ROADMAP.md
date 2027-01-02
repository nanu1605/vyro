# Clokrix — Roadmap & Decision Log

Execution tracker for [`PROJECT_PLAN.md`](PROJECT_PLAN.md) (the build spec, v2). The spec is the
source of truth for *what* to build; this file records *in what order*, what is done, and which
open decisions (spec §12) have been answered.

V2 (phases P12–P27, milestones M7–M13) follows [`V2_PLAN.md`](V2_PLAN.md), the V2 spec; its
"roadmap §…" references are the rules spelled out in that file. V2 is built on the `v2` branch
and merged into `main` (the released line) at each milestone.

Deviation from the spec: the custom kernel driver (spec P6) and its attestation signing (spec
P11, driver part) are replaced by **PawnIO** — see decisions 10–11 and the P6 section.

## Decision log (spec §12)

| # | Decision | Answer | Status |
|---|---|---|---|
| 1 | Product name / codename | **Clokrix** (the owner, 2026-11-11: "Changing the name to Clokrix from Vyro", with its logo; Vyro, the repo's name, until 2.2) | decided |
| 2 | First release cut | **Early release** after P5 (P11), before the low-level sensors; the former P11b (own driver signing) is dropped | decided |
| 3 | Gaming module (P10) in v1? | **Yes**: frame capture with the bundled PresentMon (MIT, Intel-signed) run by the service; companion overlay, no injection | decided |
| 4 | Fan control (v2 write path) | Superseded by 18 | superseded |
| 5 | Ping target host | `1.1.1.1`, user-configurable | default |
| 6 | History tiers / cap | raw ≤ 30 min · 10 s avg ≤ 24 h · 1 min avg ≤ 7 d · ≤ 200 MB | default |
| 7 | Frontend framework | **Svelte 5** + strict TS + Vite | decided |
| 8 | Installer | **WiX (MSI)**; bundles `PawnIO_setup.exe` and runs `-install -silent` when PawnIO is missing or older | default |
| 9 | Extra Super-I/O coverage | Nuvoton NCT6687D first (MSI AM5), then NCT67xx + ITE IT87xx: the NCT679x in 2.1, the ITE IT8620E–IT8698E in 2.3, the second ITE chip of Gigabyte boards in 2.4 | done |
| 10 | Low-level hardware access | **PawnIO** (signed, free, HVCI-compatible) replaces our own KMDF driver | decided |
| 11 | Code signing | **SignPath Foundation** or **Certum Open Source** (no EV certificate). From 2.0 a release signs itself through SignPath once its four settings are in the repository ([`docs/signing.md`](docs/signing.md)); making the repository public and applying are the owner's. Both sign public open-source projects only; the owner asked on 2026-11-16 for the repository to be private ("make the vyro repo private"), after which signing is a paid service | decided |
| 12 | Source availability | **Open source**; license MIT OR Apache-2.0 (LICENSE files added in P11; can still change before the repo goes public) | default |
| 13 | Privilege split (P8) | **LocalSystem service `VyroService`** runs the whole engine (sensors, history, health, alerts) and serves it over `\\.\pipe\vyro-engine`; the app runs unelevated and falls back to an in-process engine without the privileged sensors when the service is missing | decided |
| 14 | GPU visual | Own stylized parameterized **WebGL** model; no third-party photos; offline | decided |
| 15 | 3-D renderer | **Three.js** bundled locally; render on demand only | decided |
| 16 | Devices battery sources | BLE GATT 0x180F + PnP battery devnode property + XInput; from 1.3 also Logitech HID++ (receivers and direct), PlayStation controllers' input reports and the HID Battery Strength value; other makers' dongles by request, once `vyro-inventory` names them | decided |
| 17 | Open on Dashboard | Default on, with an "Open on: Dashboard / Last tab" setting | decided |
| 18 | Fan / pump control | **Yes, the V2 flagship**, safety-gated (V2_PLAN "Hardware-control safety"); read-only by default; per-board allow-list | decided |
| 19 | Remote / web companion | In V2 (P26): served by the desktop app (not the service) over plain HTTP on the LAN, off by default, QR + code pairing, hashed session tokens that expire, sign-out at once. Its "LAN only" is superseded by 34; the companion stays as it is | default |
| 20 | Versions | 0.2 / 0.3 at milestone merges; **1.0** at M13, with M9–M12 in it (the owner, 2026-10-16: no 0.4 or 0.5) | decided |
| 21 | Themes | Several themes + accent colour, accessibility preserved | decided |
| 22 | Performance Score method | Formula v1 ([`docs/performance-score.md`](docs/performance-score.md)): nine observed inputs, fixed weights and breakpoints, versioned, inputs shown | decided (signed off 2026-10-15) |
| 23 | Benchmark positioning | Self-relative (own engine), variance reported | decided |
| 24 | Fan-control launch boards | **MSI B650M GAMING PLUS WIFI (MS-7E24, NCT6687D) only**; each further board after its own validation | decided |
| 25 | Tagline | "Know your machine." unless changed | open |
| 26 | Navigation (new IA) | Adopted incrementally; V1 tabs keep working each release | decided |
| 27 | Fans with no speed reading (My PC) | Turn slowly and say "Speed not reported"; a real 0 RPM stays still (the owner, 2026-10-16) | decided |
| 28 | Installer size budget | **< 60 MB** from 1.1 (was < 20 MB, spec §8): "we have to make good software using good tools" (the owner, 2026-10-16). The window's start bundle budget goes from 125 to 200 kB gzipped | decided |
| 29 | Navigation | A sidebar with grouped views replaces the tab strip (supersedes 26); the views and their ids stay | decided |
| 30 | Widgets and Show desktop | "Behind windows" widgets stay in view through Show desktop (Win+D), as Rainmeter's "On desktop" skins do: a probe window detects it and the widgets go on top while it lasts; Clokrix's windows are never put inside Explorer's (the owner, 2026-10-17) | decided |
| 31 | Moving widgets and clicks | Widgets snap while dragged, in Windows' own move loop (`WM_MOVING`): to the work area's edges, beside another widget 8 px apart, or in line with it; Shift places freely. "Clicks pass through" works only while a widget is locked, so unlocking it on the Widgets page is always the way back (in the plan the owner approved, 2026-10-17) | decided |
| 32 | Accent of any colour | A colour wheel (1.3): fills (gauges, graphs, the 3-D view, the logo, the share card's ring) show the colour as picked; text in the accent takes a shade of the same hue and chroma, lightened or darkened just to 4.5:1 on every surface of the theme. The GPU colour is the main one turned round the hue circle, away from warning hues (the owner, 2026-10-17) From 2.2 the Clokrix logo keeps its own magenta and cyan in every theme and accent, its main strokes white or, on a light theme, near-black (the owner, 2026-11-11) | decided |
| 33 | Connect and Disconnect | Paired Bluetooth devices only (the owner's "all Bluetooth", 2026-10-17): audio through its audio connection as Settings does; any other device's link dropped by the Clokrix service, and Connect asks Windows to reach it. Wired and receiver devices get no actions | decided |
| 34 | Reach from anywhere | A phone app installed from the browser (no app stores) reaches the PC through the Clokrix relay: a Cloudflare Worker, one Durable Object per PC, in the owner's free account, built into releases for everyone, with any other relay allowed in Settings (the owner, 2026-10-17). Readings sealed end to end (HKDF-SHA256 to an auth key and an AES-256-GCM key; a secret per phone that replaces the pairing link's); the relay keeps only hashes and sees metadata. Off by default; the PC opens no port. Supersedes 19's "LAN only" | decided |
| 36 | Control from the phone | A phone paired from anywhere may change the PC only if the owner allows it, on the PC, when pairing or later (1.5; the owner's request, 2026-10-18): a fixed list of requests (`relay::api`), each checked on the PC against that phone's permission; protocol 2 gives each connection a session and counts its messages, so nothing can be replayed; what phones changed is kept and shown in Settings. Turning fan control on, confirming a pump and editing GPU settings stay at the PC. The LAN page stays read-only. Amends 34's "read-only" | decided |
| 35 | 1.3 ships in 1.4.0 | 1.3.0 is not released on its own: its changes (decisions 32 and 33, device names, wireless batteries) ship in 1.4.0, once field check 1.3 passes on the 1.4 test build (the owner, 2026-10-18). One update for installed copies instead of two; the 1.3 branch is neither merged nor released | decided |
| 37 | GPU tuning | Clokrix may change an NVIDIA card's core and memory clock offsets and its power limit (1.6; the owner's request, 2026-10-18, on an NVIDIA desktop card and a laptop GPU): only through the driver's own interface (NVML, loaded from System32), only in the service, off until the owner turns it on and confirms, only on RTX 20 to RTX 50 cards and only what the driver gives a range for. Presets per family scaled to those ranges, the owner's own, one per profile; a stability test and "Find my best"; stock on every exit, after heat, a crash or a driver reset, and when another program keeps changing the values; only tested settings at start; from a phone only Stock and tested presets. AMD Radeon RX 6000 to RX 9000 through ADLX and Intel Arc A- and B-series through the Intel Graphics Control Library from 2.0 (the owner, 2026-10-27), the same way and under the same rules; Intel's warranty waiver is set when tuning is on, as Intel asks. Supersedes "never writes GPU settings" (anti-cheat notes) and the plans' "overclocking out of scope" | decided |
| 38 | The screen on the phone | A phone may see and use the PC's screen only if the owner allows it, on the PC, apart from control (1.7; the owner's request, 2026-10-18, "direct, slow fallback"): one phone at a time, a banner and a tray item with Stop while it lasts, a notification at the start, a record of each session, an end after 10 minutes unused. Direct over WebRTC (str0m in the app, the phone's own browser), its fingerprints inside the sealed offer and answer so the relay cannot step in; the picture as H.264 from Windows' own encoder, input as Windows input in the signed-in session. Where no direct path exists, the slow view: one JPEG at a time through the relay, at most 2 a second, 20 minutes a day; the relay caps what a PC sends its phones at 1 GB a day. Windows' secure screens cannot be seen or used, and Ctrl+Alt+Del cannot be sent | decided |
| 39 | Voice from the phone | The phone's voice reaches the PC two ways (1.7; the owner's report, 2026-10-21: a WhatsApp Web voice note sent through the phone's screen recorded nothing, as it records the PC's microphone and the phone's never reached the PC; the owner's choice, "clips and live mic"). Windows adds a microphone only through a driver Microsoft has signed (an EV certificate and a partner account Clokrix does not have), so Clokrix ships none. A **clip** recorded on the phone is kept on the PC (AAC through Windows' own encoder, or WAV without one; named by Clokrix, never the phone; 5 minutes at most; deleted after 7 days) and put on the clipboard as a file, only when the phone sends one, so Paste in a chat attaches it. The **live microphone** plays into a virtual cable the owner installs (VB-CABLE, VoiceMeeter or Virtual Audio Cable, found by name, never bundled); while it plays, the cable's recording side is Windows' default microphone (an option, on by default) through `IPolicyConfig`, an interface Windows does not document but has kept since Windows 7 (EarTrumpet and SoundSwitch use it). The defaults it replaced are kept in a file first and put back when the microphone stops, the session ends or Clokrix closes, or at the next start after a crash; a role the owner changed meanwhile is left alone. Both need the Screen permission and a session on; the live microphone the direct connection | decided |
| 40 | Notifications on the phone | A phone may get notifications with its app closed (2.0; the owner's choice, 2026-10-27): it turns them on for each PC and chooses what about (alerts as Windows shows them, low batteries, game summaries, the PC going quiet), and only it turns them on; any paired phone may, as they concern only it. Web Push: the browser's subscription goes to the PC sealed; the PC seals each notification for it (RFC 8291) and the relay posts it to the browser's push service (Google's, Apple's, Mozilla's or Microsoft's only) signed with a key the relay makes and keeps (VAPID, RFC 8292), at a limited rate. "Stopped answering" is sealed ahead of time and left with the relay, sent when the PC's connection ends or its pings stop without its "leaving", and it is not back within two minutes | decided |
| 41 | TURN for the screen | Where a phone has no direct path to the PC (most mobile networks; the owner, 2026-10-28: "can we cast without any time constraint?"), its screen session may go through Cloudflare's TURN service instead of the slow view (2.0.1): only where the relay's owner set a TURN key and listed the PC's room (`TURN_ROOMS`, or `*`), as the relay is shared by every installed Clokrix and Cloudflare charges past 1,000 GB a month. The relay gets day-long credentials with the key, which never leaves it, and hands them to a phone of a listed room; the picture stays encrypted end to end, the TURN server passing packets it cannot read. The slow view stays for where there is neither | decided |
| 42 | Clokrix Free and Pro | Free is the Dashboard and Settings' own sections; Pro is everything, $100 once, for life, on one PC, with a 7-day trial from the first start of 2.5 for new and updated installs alike. Sold by Jainav Infotech Private Limited through Razorpay, from a checkout of Clokrix's own on Cloudflare (`licence/`) that binds each key to one PC and signs an activation the app checks offline. The code stays open source (MIT OR Apache-2.0): the lock is in the public code, and a build without the checkout's settings is Pro (2.5; the owner, 2026-11-13: "I will sell this product so there will be 2 packages", "He will pay on the jainan infotech website using razorpay platform. And once he has paid the pro version should be activated for lifetime. Price: 100 USD.", "only 7 days free trial", one PC per purchase; [`docs/pro.md`](docs/pro.md)). The owner, 2026-11-16: "make the vyro repo private and also make the vyro-release private": once they are, the code is no longer public (what was published stays under its licence), and downloads and updates come from the company's website (2.5.2) | decided |
| 43 | Settings sections in a window | A section named in Settings' list opens in a centred window over the page, growing out of its name and shrinking back into it; Ctrl K and the links that name a section open it the same way (2.5; the owner, 2026-11-13: "That section should pop out of the screen also add animations to it", and chose the centred window) | decided |
| 44 | Glass | Every theme turns to iOS-like glass: see-through panes over a more colourful wash, lit along their top edge, with layers that float over content (menus, toasts, the top bar, the phone's bars and sheets) frosting what is under them, and windows solid panes lit the same way (decision 45); cards do not blur, since the soft wash under them would look the same. On Windows 11 (build 22523 and later) the window itself turns see-through, with Windows' Acrylic frosting the desktop behind it; AMOLED's black stays black. Settings → Appearance → Glass effects, on by default, turns it off, as do Windows' Transparency effects and a system's request for less transparency; off is 2.4's look exactly. Desktop widgets, the game overlay, the phone app, the LAN page and the checkout page take it too (2.5; the owner, 2026-11-14: "Add IOS like glass effect in whole clokrix including relay, which will make clokrix to look premium.", and chose the see-through window on Windows 11 and all six themes with a switch) | decided |
| 45 | Settings as tiles | Settings is a search box and six tiles (Appearance; Gaming and overlay; Phone and remote; Startup and units; Updates; Clokrix Pro), each saying its state in a line; a tile opens its group in decision 43's window, grown out of the tile. The search finds any one setting by its name or a word it goes by, and opens its window on it, ringed; Ctrl K too. A setting says what it does in a line, the rest behind "More"; the less used ones are under "Advanced"; Phone and remote is in tabs. Windows (every dialog) are solid panes with glass's sheen and lit edge, frosting nothing: the blur was redone at every frame they grew (2.5; the owner, 2026-11-15: "The settings pop out animation is very laggy." and "The setting page attached in the screenshot has too much on the page which makes the settings page very user-unfriendly. Please share ideas to make it more user-friendly.", and chose tiles that pop out with all four tidy-ups: six groups, shorter text, the advanced parts folded, search). The tiles fill the page's width, 3, 2 or 1 across by the page's own width, and grow a little on a wide screen (the owner, the same day: "the settings page is now good but the cards are in the left aligned which does not look good, make the cards size dynamic so they covers the screen according to the screen size.", and chose "Fill the width") | decided |
| 46 | Ambient lighting through OpenRGB | The owner's RGB devices take the colour glowing most on the screen (2.6; the owner, 2026-11-27: "Whatever is glowing in the screen, the most the RGB of the keyboard or mouse or any other devices which is connected to the computer, should change automatically with the colour which is glowing most on the screen. Clokrix should intelligently figure out which colour is glowing the most or which colour to send to the devices", and chose OpenRGB). Clokrix drives them through OpenRGB, never bundled. From 2.6.1 Clokrix sets OpenRGB up when the owner asks (the owner, 2026-11-27: "install OpenRGB  with the installer", choosing to download it at set-up): OpenRGB's own official installer, downloaded from its release page by the Lighting view's Set up OpenRGB, checked against a pinned SHA-256 and run with one administrator prompt; its service then runs the SDK server on 127.0.0.1 only. Clokrix talks to it with a client of its own written from OpenRGB's protocol document, no GPL code copied: Direct mode only, never save-mode, each device's mode put back when lighting stops. The screen is captured only while lighting is on, made small on the GPU and kept as one colour in memory; a phone screen session on the same monitor takes it over. Another lighting program that takes the lights back is named in the Lighting view, with how to stop it, while it runs; Clokrix never stops or changes it (2.6.2; the owner, 2026-11-28: "lights are not working", with MSI Center's Mystic Light on the PC, and chose "Name it, I close it"). A board's header for fans or a strip gets its LED count from Clokrix only when the owner types it and presses Set in the Lighting view: kept within the zone's bounds and sent as OpenRGB's own resize request, which OpenRGB keeps in its settings (2.6.3; the owner, 2026-11-28: "i uninstalled msi center then too openRGB not able change colors. There is no colors on the CPU.", and chose "Clokrix sets it (Recommended)"). Where OpenRGB's colours don't reach MSI lights, Clokrix lights them through MSI Center's Mystic Light (2.6.4; the owner, 2026-11-29: "openRGB Still can't change the color neither clokrix. Is there any other option to achieve this?", and chose "Through MSI Center (Recommended)"): MSI's own Mystic Light kit, downloaded from MSI only when the owner presses Set up MSI lighting, checked against pinned SHA-256s and kept in the service's data folder, nothing of it shipped. The service runs it, as it needs administrator rights, and drives only the areas ticked: in the single-colour style MSI Center lists for each (Steady or NoAnimation), at most 30 colours a second from 2.6.5, a light MSI Center refuses now and then tried again, and each light with the owner's colour balance, if set (2.6.5; the owner, 2026-12-10: "white look different on those two fans"), each area's style and colour put back when lighting stops, the app is silent for 5 s, or the service stops or restarts after a crash. If MSI's kit does not answer from the service, nothing more is built until the owner's field check shows why. A Royal Kludge RK61, which OpenRGB doesn't know, is lit by Clokrix itself (2.6.5; the owner, 2026-11-29: "my mouse has no RGB but my keyboard does. My keyboard is of royal kludge RK61 wired. I don't know why windows doesn't show it." and "Also this is my case what if user has some another keyboard or RGB mouse? he should be able to see all there devices and the color should be synced across all the devices", choosing "Careful first (Recommended)", "Rainbow effect (Recommended)" and "Name every device (Recommended)"): one HID feature report, its layout read for behaviour from hobby projects, sent only to models field-checked; a colour every 2 s at most and only when it really changed, until the field check showed the keyboard keeps none (the owner's unplug test, "Back to its rainbow", 2026-11-29), then up to 20 a second, which made its keys flicker ("the CPU light is fine but the keyboard lights flicker's"), so a colour only once the screen's visibly changed and at most 3 a second, which still blinked its keys at each ("the transition between the colors should be smooth, currently it look like it is flickering"); its custom mode, tried once on the owner's press, kept its colours once unplugged ("the keys were blur after the check"), so none are sent, and the keyboard takes the screen's colour once it settles on a new one, at most one a second (the owner chose "One change per scene (Recommended)"), in its own Ambilight effect, which fades from one colour to the next by itself (RK's own app: "it stays red and fades smoothly to blue", the owner, 2026-11-30); its rainbow back on when lighting stops, as its own effect cannot be read. The keyboards and mice Windows lists that nothing lights are named in the Lighting view with their USB ids. Clokrix Pro | decided |
| 47 | The phone wheel | A phone the owner allowed ("Steers games", off by default, set on the PC) steers games as an Xbox 360 controller (2.6; the owner, 2026-11-27: "can we use the mobile phones gyro behaviour and drive any driving games like Euro truck simulator 2 or Snowrunner, etc using a phone just like it's a Moza wheel? Also there should be no lag.", and chose ViGEmBus installed on first use). Its packets go only over the direct connection, unordered and never resent; the relay is too slow and never carries them. ViGEmBus's signed installer comes in the MSI and runs only when the owner sets the wheel up on the PC, with one administrator prompt there, never from the phone; Clokrix talks to it with a client of its own, and the controller exists only while a phone steers. Clokrix Pro | decided |
| 48 | The owner's dashboard | The owner sees every key on the website's `/dashboard`, signed in with the key page's passkeys (2.6; the owner, 2026-11-27: "Make an admin panel dashboard where i can see keys which are currently in use and also including the system the key is in use and names of the person who owns that key. I need a full dashboard."). The buyer's name is asked at checkout and goes to Razorpay with the order; the dashboard reads names, emails and phones from Razorpay as it opens and the website never keeps them. A 2.6 app tells the checkout its PC's name, processor, graphics card and Windows and Clokrix versions, which the ledger keeps for that key's PC only. The owner can cancel a key (its PC turns Free at its next weekly check), restore one they cancelled, free one from its PC, name it, and give one to a named person | decided |

Other: the speedometer prototype referenced in spec §3 was not available, so it is rebuilt from
the §4.3 animation spec in Phase 0.

## Milestones

| Milestone | Phases | Output | Driver | Signing |
|---|---|---|:-:|---|
| **M1** Foundation | P0 | Pipeline + animated gauges on simulated data | – | – |
| **M2** No-driver app | P1 → P5 | Inventory, usage, GPU, displays, storage, memory, network, self-monitoring | – | – |
| **M3** Early release | P11 | Signed app + MSI (+ PawnIO prerequisite) + updater (elevated until P8) | PawnIO | SignPath / Certum OSS |
| **M4** Low-level sensors | P6 | CPU temps/power/voltage, Super-I/O fans/temps/voltages, SPD + DIMM temps, RAM timings | PawnIO | – |
| **M5** Insight | P7, P8, P9 | History/health/alerts/explorer, privilege split (service + unelevated app), profiles, analysis, polish | PawnIO (via the service) | – |
| **M6** Gaming | P10 | PresentMon FPS + companion overlay (deferrable) | – | – |
| **M7** Control → 0.2 | P12 | Fan and pump control with failsafe, watchdog and restore | PawnIO (writes) | – |
| **M8** Gaming automation → 0.3 | P13 – P15 | Auto game profiles, Overlay 2.0, session replay | – | – |
| **M9** Intelligence → 1.0 | P16 – P19 | Intelligence engine, Performance Score, compound alerts, hardware changes | – | – |
| **M10** Benchmark & diagnostics → 1.0 | P20, P21 | Benchmark, one-click diagnostics, reports | – | – |
| **M11** Visualization & UX → 1.0 | P22 – P25 | Devices + battery, 3-D / My PC / thermal map, dashboard builder, themes | – | – |
| **M12** Remote → 1.0 | P26 | LAN-only companion, off by default | – | – |
| **M13** V2 polish → 1.0 | P27 | Footprint, accessibility, migration, control-safety validation | – | – |

P7 has no hard dependency on P6 (it operates on whatever sensors are registered) and can be
pulled ahead of P6 if the early release should include history/alerts — decide at M3.

## Cross-cutting conventions

- **Provider = parse + win.** Byte/struct decoders (EDID, SMBIOS, NVMe health log, ATA SMART,
  SPD, Super-I/O dumps) live in platform-neutral modules with fixture tests; a thin
  `#[cfg(windows)]` module fetches the bytes. Most logic is testable on any OS.
- Every provider implements `clokrix_core::Provider`, registers its sensors in the unified
  `Registry`, and fills its slice of `SensorSnapshot`. A failing sensor becomes `null` and is
  logged once — it never aborts the tick.
- Static inventory is read once at startup (WMI only there) and served by commands.
- Rust structs are the single source of truth; TypeScript types are generated with `ts-rs` into
  `src/bindings/` and CI fails on drift.
- Non-Windows builds (and `VYRO_SIM=1`) use `SimProvider` so the UI can be developed anywhere.

## Phase tracker

### P0 — Scaffold, sensor engine, animation, history skeleton (M1)
Built and verified on Linux (unit tests; app run under Xvfb). Pending: first run on a Windows machine
(`pnpm tauri dev`) and a first footprint measurement there.

- [x] Workspace: `crates/clokrix-core` (pure Rust) + `src-tauri` (Tauri 2 shell)
- [x] Unified sensor `Registry` with min/max/avg; `Provider` trait
- [x] `SensorSnapshot` + aux structs, generated TS bindings
- [x] Poller (1 Hz, 5 s when hidden) → registry → history → `sensors` event
- [x] `SimProvider`
- [x] SQLite history: tiered write path, `query_history`, retention + size cap
- [x] Svelte UI: canvas speedometers (usage + MHz), sparklines, stat tiles, eased 60 fps,
      `prefers-reduced-motion`, pause when hidden; dark theme; stacks < 720 px
- [x] CI: Linux (core + frontend) and Windows (Tauri shell build)

### P1 — Static inventory, hardware ID, system info (M2)
Built; verified by unit tests (Linux), Windows type-check + clippy (cross target), a Wine smoke
run, and Windows CI (real-machine sanity tests + inventory dump in the log). Field-checked on a physical PC
(Ryzen 7 9700X / MSI B650M / 2×16 GB DDR5-5600 / RTX 5060 Ti + Radeon iGPU / Windows 11 25H2):
CPU, caches, topology, board/BIOS, DIMMs, GPUs, OS, security and startup apps all correct. Gaps
found there and fixed: DIMM vendor from part number when firmware leaves it blank, AMD chipset
from the board name, NVIDIA GPU BIOS display format.

- [x] CPUID decode: vendor, brand, family/model/stepping, ISA extensions, hybrid, hypervisor,
      leaf 0x16 base/max clock
- [x] `GetLogicalProcessorInformationEx` decoder: cores, threads, packages, P/E map via
      `EfficiencyClass`, aggregated caches (offsets asserted against Windows headers at compile time)
- [x] SMBIOS parser: BIOS, system, baseboard (+ serial, local only, redacted from `Debug`),
      processor socket/clocks, memory arrays and modules (JEDEC vendor names, channel heuristic)
- [x] GPUs via DXGI + display-class registry (driver / vendor driver version, date, BIOS, memory type)
- [x] Chipset from the PCI LPC/eSPI bridge description (Intel; AMD → unknown)
- [x] OS name/edition/version/build/install date (Windows 11 naming fix), boot time, uptime
- [x] UEFI, Secure Boot, TPM (TBS), virtualization + hypervisor, BitLocker (WMI, admin only),
      elevation
- [x] Startup apps: Run keys, Startup folders, non-Microsoft logon/boot scheduled tasks, with
      Explorer's enabled/disabled state. Startup *impact* omitted (no public API — spec §2.10)
- [x] Power history from the System event log (boot, shutdown, unexpected shutdown, sleep, wake
      + wake source, modern standby)
- [x] Process / thread / handle counts
- [x] Collected once on a background thread (`Inventory`), never in the poll loop
- [x] Hardware and System views (tabs), browser-mode sample data

### P2 — Live usage, clocks, GPU, per-process (M2)
Status: **done**, field-verified (2a field-checked on the Ryzen 7 9700X / RTX 5060 Ti + Radeon iGPU PC: all
providers up, poll ≈ 9 ms/tick, NVML matches the card, iGPU temperature and clocks via WDDM).
2b field check under load (Rocket League): RTX 5060 Ti at 60–64 % 3D, 2805 MHz, 51 °C, NVAPI
memory 58 °C and core 1.04 V, hotspot absent as expected on RTX 50; the game tops the process
list with its GPU share. Follow-ups: NVAPI fan RPM via cooler status (tach read unsupported on
RTX 50); ADL kept headless iGPU adapters and now reports why it did not attach; `vyro-live`
records engine log lines. Second gaming run: NVIDIA fan 1358 RPM @ 38 % via cooler status ✓;
ADL loaded but listed no adapters with connected-only enumeration → enumerate all adapters
(headless iGPU) and log every raw record. Third run's records showed the real cause: ADL encodes
the vendor id as decimal 1002 (0x3EA), not 0x1002 — accepted now; iGPU on bus 20 matches D3DKMT.
Fourth run: ADL attached to the iGPU (clocks, edge temperature via ADL). Its power (42–87 W while
idle) and voltage (1.2 V) track the whole APU package, not the GPU, so they are dropped for
integrated adapters. Phase 2 field-verified on NVIDIA (NVML + NVAPI) and AMD iGPU (ADL + WDDM);
Intel IGCL unverified (no hardware). Cost per tick under load: GPU ≈ 4–11 ms (PDH engine counters),
processes ≈ 7 ms (≈ 450 processes) — revisit in P9.

- [x] CPU total + per-logical-processor utilization from PDH `% Processor Utility` (Task
      Manager's counter), falling back to `% Processor Time` and the legacy `Processor` object
- [x] Effective clock = `% Processor Performance` × nominal `Processor Frequency` (Task
      Manager's "Speed"), `CallNtPowerInformation` as the interim fallback; rated base/boost from
      CPUID / SMBIOS
- [x] GPU usage + per-engine (3D / decode / encode / compute / copy) from `GPU Engine` counters,
      aggregated like Task Manager; dedicated VRAM from `GPU Adapter Memory`; tensor/RT → N/A
- [x] NVIDIA via NVML (dynamic load): core/mem clock, temperature, VRAM, power + limit, fan %,
      PCIe gen/width, throttle reasons; matched to DXGI adapters by PCI bus (D3DKMT)
- [x] Vendor-neutral fallback: WDDM adapter / node perf data (temperature, fan RPM, clocks)
- [x] Top processes (union of top 25 by CPU, RAM, GPU) from one `NtQuerySystemInformation` call
- [x] Basic memory totals (used / available / committed / cached); full set in P4
- [x] Dashboard gauges on live data (`VYRO_SIM=1` forces the simulator), per-core and GPU engine
      cards, **Processes** view
- [x] 2b NVIDIA NVAPI (by `nvapi_QueryInterface` id): hotspot + memory-junction temperature
      (per-generation channel map; RTX 50 exposes no hotspot), core voltage, fan RPM
- [x] 2b AMD via ADL PMLog (`ADL2_New_QueryPMLogData_Get`): clocks, edge / hotspot / memory
      temperature, fan, core voltage, board / ASIC power. ADL rather than ADLX: same sensors, plain
      C ABI; ADLX's COM-style vtables would add risk without new data
- [x] 2b Intel IGCL (`ControlLib.dll`, matched by LUID): clocks, GPU / VRAM temperature,
      voltage, power from the energy counter, fan, power / thermal limiters
- [x] Vendor DLLs loaded from System32 only; struct layouts verified against the vendor headers
      compiled for x64 Windows; every call degrades to "unavailable" on failure

### P3 — Displays (M2)
Status: **done** (see field checks below). `display/edid.rs`: EDID 1.3/1.4 + CTA-861 (HDR static
metadata, colorimetry, FreeSync / HDMI Forum VRR / NVIDIA vendor blocks) + DisplayID 1.x/2.x
(Type I/VII timings, Adaptive-Sync) decoder, tested on three real monitor dumps (serials
replaced). `display/win.rs`: `QueryDisplayConfig` paths (connection, rotation, refresh, desktop
rect, primary), advanced color info (24H2 `_2` query first), SDR white level, DXGI `GetDesc1`
(bit depth, color space, luminance), registry EDID, per-monitor DPI, DDC/CI or WMI brightness,
VRR state via NVAPI `Disp_GetVRRInfo` / ADL `FreeSyncState_Get`; hot-plug through a hidden
window (`WM_DISPLAYCHANGE`/`SETTINGCHANGE`/`DEVICECHANGE`, debounced) → `displays-changed`.
Displays tab: arrangement view, per-display signal / HDR / VRR / panel / EDID, serial hidden by
default. `vyro-inventory` now includes `displays` and collector log lines.
Field check 1 (LG UltraGear GSM5BB4, DP on the RTX 5060 Ti, HDR on): 2560×1440 @ 143.97 Hz,
10-bit RGB, BT.2100 PQ, SDR white 240 nits, peak 351 nits, 27.0″, made week 11 2023, DDC/CI
brightness 100 %, collection 366 ms (DDC/CI dominates). NVAPI reported enabled=0 possible=1
inVrrMode=1 with G-SYNC Compatible on and the desktop idle: "display in VRR mode" is now the
enabled state and the old "enabled" bit is reported as *varying now*. EDID kept as a fixture.
Field check 2 (Rocket League running, GPU 63 %): VRR on ✓, HDR on ✓, all values stable. "Varying
now" read false, most likely because the console window had focus when sampled (G-SYNC only
engages for the foreground fullscreen app); `vyro-inventory --delay N` allows switching back
first. Phase 3 **done**: field-verified on a single HDR / G-SYNC Compatible DP monitor;
multi-monitor, laptop panels (WMI brightness) and AMD FreeSync state (ADL) unverified here.

### P4 — Storage & memory runtime (M2)
Status: **built, awaiting field check**. `storage/nvme.rs` (SMART / Health log page 0x02,
Identify Controller) and `storage/ata.rs` (IDENTIFY DEVICE, SMART data + thresholds, attribute
names, vendor units for host writes, SSD wear attributes) decode raw sectors; `storage::build`
merges them with the device descriptor and grades health like CrystalDiskInfo (bad: attribute at
threshold or NVMe critical warning; caution: reallocated / pending / uncorrectable sectors, media
errors, ≤ 10 % life, temperature warning). `storage/win.rs`: `\\.\PhysicalDriveN` property
queries (descriptor, seek penalty, temperature), NVMe log pages via
`StorageDeviceProtocolSpecificProperty`, ATA pass-through (legacy `SMART_RCV_DRIVE_DATA`
fallback), volumes → disks, `\PhysicalDisk(*)` rates / IOPS / active time. Health refreshes
every 5 s; spinning disks only every 5 min and never while spun down (CHECK POWER MODE). USB,
RAID/RST and virtual disks list without SMART and say why. Memory: standby / modified / free
lists, pools, page file (`SystemPageFileInformation`), page / hard faults, compression store
(`MemCompression` working set); "Cached" now matches Task Manager (standby + modified).
Release builds carry a `requireAdministrator` manifest; debug builds (`pnpm tauri dev`) stay
unelevated and show a banner. Storage tab + dashboard Memory card. Drive serials are local-only.
Field check 1 (unelevated; Ryzen 7 9700X, 2× Crucial NVMe + Seagate 2.5" HDD): both NVMe drives
report the full health log without admin (P3 39 °C / 5 % used, E100 38 °C / 1 % used), volumes
map to disks, rates and memory lists match Task Manager's shape; the SATA HDD correctly asks for
admin. The compression process is named "Memory Compression" in the process list, not
"MemCompression": fixed (now 1361 MB).
Field check 2 (elevated): Seagate ST1000LM048 2.5" HDD over ATA pass-through — 5400 RPM,
SATA 6 Gb/s, 31 °C (attr 194), 12,998 power-on hours (low 32 bits of attr 9; Seagate packs
minutes above), 3,747 power cycles, 53.6 TB written (241 in LBAs), all 24 attributes above
threshold → good. Table now shows packed hour attributes (9, 240) as hours.

### P5 — Network, power (partial), self-monitoring (M2)
Status: **built, awaiting field check**. `network/mod.rs`: counter → Mbit/s rates (reset-safe),
utilization (busier direction vs link), Wi-Fi band / channel from centre frequency, PHY →
Wi-Fi generation, auth → security label, RSSI → quality, rolling 60-probe ping window (last /
avg / min / max / jitter / loss). `network/win.rs`: `GetIfTable2` (counters, link, state; filter
shadows dropped; VPNs with a default route kept), `GetAdaptersAddresses` (IPs, gateways, DNS,
DHCP), `GetBestInterface` for the primary adapter, WLAN API (RSSI, channel, SSID / BSSID / signal
/ rates / security; notes when Windows location access hides them), ICMP echo on its own thread
(1 / s, default 1.1.1.1, host names resolved, changeable from the UI and remembered). MAC,
IPv6, SSID and BSSID are local-only. Self-monitoring: app + descendants (WebView2) CPU / RAM /
GPU from the process walk. Power: GPU sum now; CPU and total stay "needs driver". Network tab,
dashboard Power and "Clokrix itself" cards.
Field check 1 (Ryzen desktop, Realtek 2.5GbE at 1 Gbps + Radmin VPN + idle RZ616 Wi-Fi 6E):
primary route found, ping to 1.1.1.1 10.4 ms / 0 % loss / 0.4 ms jitter, VPN listed (has a
default route), disconnected Wi-Fi listed; network poll ≈ 2 ms. Fixes: MTU from the IP layer
(the interface row reported the NIC's 16114-byte jumbo maximum), duplicate DNS entries removed,
APIPA address hidden on a disconnected adapter, global IPv6 DNS / gateways redacted in the
inventory. Wi-Fi link details and throughput under load still to check.

### P11 — Early release (M3)
In progress. Done: WiX MSI (`pnpm tauri build`, uploaded by CI) with the pinned PawnIO 2.2.0
installer (`scripts/fetch-pawnio.ps1`, SHA-256 checked) run silently and elevated when PawnIO
is missing or 1.x (`src-tauri/wix/clokrix.wxs`; a PawnIO failure never fails the install);
Start-menu shortcut carrying the toast app id; fixed upgrade code; "Start with Windows" as an
elevated logon task (a per-user Run entry since P8); uninstall removes that task and the user's toast
registration and keeps settings and history; single instance; license MIT OR Apache-2.0
(decision 12); `THIRD_PARTY_NOTICES.md` and full texts in `THIRD_PARTY_LICENSES.md`, generated
from Cargo.lock and the UI packages and checked in CI; `CONTRIBUTING.md`; spec §8 budget
readout in the "Clokrix itself" card (average CPU, peak memory, startup to first data) and a CI
installer-size check (< 20 MB); updates: a Release workflow (Actions tab or a `vX.Y.Z` tag)
publishes the MSI with `latest.json` and checksums, and only those builds carry the Tauri updater
(daily check, Settings → Updates, dashboard notice, a notification once per version; install runs
the MSI passively); `scripts/set-version.py` keeps the manifests in step. Field-checked on the reference PC: install with PawnIO, test
notification, close to tray, "Start with Windows" (tray at sign-in, no UAC prompt), amd-cpu
poll ≈ 1 ms under full load. Downloads go to a public releases-only repository
(`RELEASES_REPO`), so the source can stay private. Field-checked: releases 0.1.2 and 0.1.3
published; 0.1.2 found 0.1.3 and updated itself, app and service, and reopened. §8 numbers
from the reference PC in the README. Open: code signing (needs the repo public and a SignPath / Certum
account); clean-machine test with Memory Integrity on.

- Signing: SignPath Foundation or Certum Open Source (requires the repo public under an OSI
  license) for vyro.exe and the MSI.
- WiX MSI; bundles the unmodified signed `PawnIO_setup.exe`, run as an elevated custom action
  with `-install -silent` when the uninstall key `PawnIO\DisplayVersion` is missing or older.
- Tauri updater (signed manifest); elevated autostart via a Task Scheduler "highest privileges"
  task; perf pass against spec §8; verify on a clean Win11 24H2+ with Memory Integrity on.
- LICENSE, THIRD_PARTY_NOTICES (PawnIO driver GPL-2.0 with IOCTL exception, PawnIO modules
  LGPL-2.1, with source links), CONTRIBUTING.
- Uninstall removes the per-user toast registration Clokrix writes at start
  (`HKCU\Software\Classes\AppUserModelId\app.vyro.monitor`); history and alert rules
  (`%ProgramData%\Clokrix` since P8) and settings (`%APPDATA%\app.vyro.monitor`) stay.

### P6 — Low-level sensors via PawnIO (M4)
Our own KMDF driver and its attestation signing are dropped. Clokrix talks to the PawnIO driver
(`\\?\GLOBALROOT\Device\PawnIO`) through its IOCTLs and loads the signed modules it needs,
embedded from `crates/clokrix-core/pawnio/` (PawnIO.Modules release, LGPL-2.1). Missing PawnIO →
those sensors stay `null` and the UI says "needs PawnIO". Clokrix only issues reads, except SMBus
page-select writes that SPD reads require, and holds the `Access_ISABUS` / `Access_SMBUS`
coexistence mutexes around bus access.

PawnIO check (2026-09):

| Point | Result |
|---|---|
| License | Driver GPL-2.0 with an exception for programs using only its IOCTLs; modules and PawnIOLib LGPL-2.1. Shipping the signed setup and module binaries with license texts and source links is allowed; Clokrix's own license is unconstrained. |
| Silent install | `PawnIO_setup.exe -install -silent` (`-uninstall -silent`); installed version in the Uninstall registry key. |
| Ryzen 9700X (family 1Ah, model 44h) | `AMDFamily17` accepts families 17h–1Ah: whitelisted MSRs (RAPL, P-state, APERF/MPERF) and SMN reads → Tctl, CCD temps, package/core power, VID, effective clocks. SoC rails via `RyzenSMU` (later). |
| MSI B650M (MS-7E24) | `LpcIO` Super-I/O access at 0x2E/0x4E with chip-ID check and HWM BAR discovery → NCT6687D. `SmbusPIIX4` covers the AMD FCH SMBus → DDR5 SPD / hub temperature; UMC timings via SMN. |
| Defender / HVCI | Signed, not on the vulnerable-driver blocklist, works with Memory Integrity on. |
| Anti-cheat | FACEIT blocks PawnIO (its certificate also signed cheats). Riot Vanguard: Valorant runs with PawnIO 2.2 installed (field test, 2026-09). |

Order: **6a** Rust client (status, module loading, execute, mutexes) → **6b** AMD CPU (Zen 2–5)
→ **6c** NCT6687D fans/temps/voltages, then other NCT67xx / IT87xx → **6d** SPD + DIMM
temperatures (DDR5 hub, DDR4 TSOD) and AMD memory timings → Intel CPU when a test machine is
available.

Status: 6a and 6b done and field-checked on the Ryzen 7 9700X against HWMonitor (Tctl, CCD
temperature and core VID match; the Zen 5 VID uses the SVI3 formula; package and core power match
at the 88 W PPT under Cinebench). 6c reads the NCT6687 read-only (no monitor-enable or fan writes),
field-checked on the MSI B650M GAMING PLUS WIFI: fans, board temperatures and voltages match
HWMonitor. Other boards show +12V/+5V plus raw channels until checked. GPU hotspot on RTX 50 (NVAPI
no longer reports it): read from the GB20x thermal registers through PawnIO's `Nvidia` module
(channel 0, HWMonitor's "NVIDIA I/O" Hot Spot), field-checked on the RTX 5060 Ti. 6d field-checked
on the same PC: DDR5 module temperatures (38.5 / 37.75 °C vs HWMonitor's PMIC 39 / 38 °C) and
timings (40-40-40-77 at 5600 MT/s, the kit's XMP). It reads module temperatures from the SPD5 hub
sensor (read-only: hub registers only, no page or NVM access, skipped while another tool holds the
SMBus mux on another port) and timings from the Zen 4/5 memory controller over SMN, shown in the
Memory card. DDR4 TSOD and DDR4 timings wait for a test machine; DIMM PMIC rails need writes and
stay out.

### P7 — History, health, alerts, sensor explorer (M5)
Built; awaiting a run of the desktop app on Windows (the pieces are unit-tested and previewed in
the browser build).

- [x] **Sensor Explorer** (Sensors tab): every registered sensor by group with value, min, max,
      avg, source; filter, collapsible groups, "Reset min/max"; history-tracked sensors link to
      their history.
- [x] **History** tab: 5 min / 30 min / 1 h / 6 h / 24 h / 7 days from the SQLite store; SVG
      charts (average + min–max band, gaps where the app was closed, hover readout) for usage,
      temperatures, power, clocks, RAM/VRAM, board + DIMM temps, drive temps, fans, core
      voltages, disk and network throughput, ping. Board voltages are now history-tracked.
- [x] **System Health** (`clokrix_core::health`, Health tab): per-subsystem status with fixed,
      hysteresis-damped limits; event log of the last 200 changes; dashboard strip and tab dot
      when something needs attention. CPU limit 90 °C warning / 99 °C problem, since Ryzen
      7000/9000 hold 95 °C under full load by design.
- [x] **Alerts** (`clokrix_core::alerts`, Health tab): sensor-threshold rules (above / below, hold
      time, cooldown, sound) and System Health forwarding; saved to `alerts.json` in the app
      config folder (a bad file is moved aside, defaults used); Windows toast notifications via
      `tauri-plugin-notification`, silent unless the rule asks for sound (the app registers its
      toast id per user at start so a bare `vyro.exe` can notify); in-app toasts; test button. Defaults: CPU > 95 °C and GPU > 90 °C for 30 s, hardware problems; warnings off.
- [x] Health events and fired alerts persist in the history database (`event` table, 7 days,
      ≤ 1000 per kind), so the logs survive restarts.
- [x] Tray icon (left-click shows, menu: Show / Quit). Closing the window hides it to the tray
      so monitoring and alerts continue (setting, on by default, `settings.json`); a one-time
      notification says so.
### P8 — Privilege separation: Windows service + ACL'd named pipe (M5)
Done. Built and tested (Linux, Wine, CI). Field-checked on the reference PC: MSI upgrade from
the elevated build, app unelevated and connected to the service, the full sensor set through it
(PawnIO ready; CPU, board, fans, voltages, DIMMs, drives all live), alert rules carried over,
history kept while the app is closed, reconnect across `sc stop` / `sc start`, "Start with
Windows" into the tray without a prompt.
Footprint with the service: 185 MB (service + app + WebView2), above the §8 120 MB target — P9.

- [x] `clokrix_core::engine`: the engine as one object (`LocalEngine`: registry, poller and
      providers, history, health, alert rules) behind `EngineApi`, moved out of the Tauri shell.
- [x] `clokrix_core::ipc`: protocol v1, length-prefixed JSON. Per client session one commands
      connection (request → reply) and one snapshot stream (server → client), so both ends use
      plain blocking I/O. The server polls at 1 Hz while any client window is visible, at the
      tray rate otherwise, and counts client processes in the app footprint. Unknown methods
      and other protocol versions are refused; requests are capped at 1 MB and connections at
      32.
- [x] Pipe security: protected DACL (SYSTEM, administrators and owner full control; interactive
      users read/write only, without `FILE_CREATE_PIPE_INSTANCE`), `PIPE_REJECT_REMOTE_CLIENTS`,
      first instance claimed with `FILE_FLAG_FIRST_PIPE_INSTANCE`; clients open it with
      identification-level impersonation only and check that the server process is the
      running `VyroService` (`GetNamedPipeServerProcessId` vs the SCM's process id).
- [x] `crates/clokrix-service`: SCM glue (stop / shutdown), `--console` mode, rotating
      `service.log`; data in `%ProgramData%\Clokrix`, created with a protected ACL (users read
      only); a pre-existing folder not owned by SYSTEM / administrators, or a link, is moved
      aside. Retries the pipe for 10 s at start so a restart never races a stale client handle.
- [x] App: `asInvoker`; connects to the service (waits up to 5 s while it starts), reconnects by
      itself, and otherwise runs the engine in-process with a banner explaining what is
      missing. BitLocker status, drive health and PawnIO status come from the service. "Start
      with Windows" is now an `HKCU\…\Run` entry. Alert rules from before the service are
      handed to it once.
- [x] MSI: installs and starts the service (start failures never fail the install), restart
      on failure (5 s, 5 s, 60 s), stops it before upgrades, removes it on uninstall; removes
      the legacy elevated logon task; removes the user's Run entry on uninstall.
- [x] Tests: framing and wire shapes; end-to-end over a Unix socket and, on Windows CI, a named
      pipe (snapshots, every command, visibility, reconnect after a service restart, version
      refusal); the service binary end to end. Checked under Wine with the real SCM: install,
      start, client verification, stop.
- [x] Field check: upgrade from the elevated build, sensors through the service,
      `vyro-remote.exe`.
- [x] Field check: history with the app closed; `sc stop` / `sc start VyroService` while the app
      runs; "Start with Windows" re-enabled after the upgrade.
### P9 — Performance hardening, profiles, intelligent analysis, polish (M5)
In progress.

- [x] P9a Footprint breakdown per executable (service, app, WebView2 helpers) in "Clokrix itself"
      (IPC protocol 2). Hidden to the tray: no snapshots sent to the page, engine at the tray
      rate, WebView2 invisible + low memory target + suspended; resumed before showing.
      `--minimized` starts park the page after 5 s.
- [x] P9a Measured on the reference PC. In the tray: service 32 MB + app 7 MB, WebView2
      suspended (≈ 40 MB). Visible, before → after the 60 fps animation cap and
      `--in-process-gpu` (0.1.4): 131 → 120 MB (WebView2 92 MB ×6 → 80 MB ×5), peak 208 →
      132 MB, average CPU 1.0 → 0.68 %, UI 144 → ≤ 60 fps.
- [x] P9a Accepted as is (owner's call): 120 MB average and a 132 MB peak with the window
      open; unloading left tabs kept as an option if it grows.
- [x] P9b Settings tab: keep running in the tray, start with Windows (moved from Alerts),
      °C/°F everywhere (tiles, cards, Sensors, History, alert limits, health and alert texts,
      Windows notifications; the engine stays in °C), hidden sensors (× in Sensors, listed in
      Settings to bring back, left out of History presets), sensor service status. Saved in the
      app's `settings.json`; field-checked: °F and a hidden sensor survive a restart.
- [x] P9b Empty/error states and accessibility pass: one loading / error / nothing-found block
      with Try again for Hardware, System, Storage, Network and Displays; Sensors and History
      say why a list is empty (filter, all hidden, first reading) and announce errors; the
      dashboard says it is waiting for the first reading or the service. Tabs take Home/End;
      tile warnings and Health statuses are written out, not colour only; heading order and a
      low-contrast disabled-rule text fixed. axe-core: no violations on any tab.
- [x] P9c Profiles (`clokrix_core::profiles`): Desktop (1 s, all alerts, full animation, full
      dashboard), Gaming (2 s, hardware problems only, reduced, compact), Work (2 s, silent
      alerts, reduced, full), Benchmark (0.5 s, silent alerts, no animation, full), Silent (5 s,
      no notifications but alerts logged, no animation, compact). Poll rate goes to the service
      (`SetPollInterval`, clamped 250 ms–10 s, re-sent after reconnects); notifications and
      in-window toasts follow the policy (Test always shows); chosen in Settings or the tray's
      Profile menu. Field-checked: Gaming from the tray switches the dashboard to compact and History to 2 s readings.
- [x] P9d Insights (`clokrix_core::analysis`, pure and tested; `EngineApi::insights`, Health
      tab, refreshed every minute): CPU / GPU running hotter than usual for their load (a
      straight-line fit of temperature on load over the past week vs the last 30 min); heat
      throttling (full load, high temperature, clock ≤ 90 % of the usual full-load clock);
      fans much slower than usual at the current CPU temperature; sustained CPU + GPU power
      steps explained by the component and load that changed. Each links to History.
- [x] Field check: insights after a few days of history; the footprint breakdown visible and
      in the tray. **Reported passed** by the owner (2026-11-13: "those passed too, close them").
### P10 — Gaming capture + companion overlay (M6)
In progress.

- [x] P10a Frame capture (`clokrix_core::gaming`): the app watches for a fullscreen, non-shell app
      in the foreground (two 1 s samples; it stays the target while it runs, also alt-tabbed,
      until another fullscreen app takes over) and hands its process id to the service
      (`SetCaptureTarget`, IPC protocol 3; a client's target ends with its session). The service
      runs the bundled `PresentMon.exe` 2.6.0 (`--process_id --output_stdout --v2_metrics`,
      ETW session `VyroCapture`, ended on stop) and parses its CSV by column name (8-bit or
      UTF-16). Live, every tick: FPS and frame time over the last second, 1 % / 0.1 % lows (FPS
      at the 99th / 99.9th percentile frame time) over 10 s, CPU / GPU busy, latency, displayed
      FPS, what limits the frame rate (GPU or CPU busy ≥ 85 % of the frame, else capped), and
      a frame-time timeline (last 10 s in 100 ms buckets on the capture clock: average and
      worst frame; IPC protocol 4) drawn as a steady, scrolling graph. `game.fps`, `game.frametime`, `game.low1` are history sensors.
      Sessions ≥ 30 s are logged (`games.json`, last 100) with averages, lows from a 0.1 ms
      histogram, max frame time, max CPU / GPU temperature and average load. Gaming tab (live
      figures, frame-time graph, limiter, session log), a Game FPS dashboard tile, a Settings
      switch; PresentMon fetched with a pinned SHA-256 and installed by the MSI.
      `vyro-remote --capture <exe|pid>` checks capture through the service without the app.
- [x] P10a Field-checked: FPS matches the game's own counter.
- [x] P10a Field check: anti-cheat games (FACEIT excepted, as with PawnIO) unaffected.
      **Reported passed** by the owner (2026-11-13: "those passed too, close them").
- [x] P10b Companion overlay (off by default; Settings → Gaming or the tray's "Game overlay"):
      a transparent, always-on-top, click-through window in a chosen corner of the game's
      monitor with FPS, 1 % low and frame time, optionally a frame-time graph and CPU / GPU
      temperature, load and power. Created only while the captured game is in front, shown with
      `SW_SHOWNOACTIVATE` (never takes focus), destroyed afterwards; while it shows, the engine
      polls at the profile's rate instead of the tray rate. Its window may only listen for its
      readings. A desktop window, not injected: it shows over borderless and windowed games,
      not exclusive fullscreen. Re-raised every tick (a fullscreen game activated after the
      overlay appeared sits above it); the Gaming tab says when a game is in exclusive
      fullscreen (present mode "Hardware: Legacy …") and the overlay cannot show.
- [x] P10b Field-checked: overlay shows over Rocket League in borderless mode; in its
      exclusive "Fullscreen" mode it cannot, as expected.
- [x] P10b Field-checked: never steals focus; sessions are logged after quitting.
- [x] P10b Field-checked: frame-time graph smooth and scrolls continuously in the overlay.

**Deferred to v2:** fan/pump control (now P12), injected in-game overlay (research only).

## V2 phase tracker

Built in this order (V2_PLAN.md has each phase's scope and acceptance). Every phase: branch
`v2-<phase>` off `v2`, a footprint budget written here before coding, pure logic with tests plus
a thin Windows layer, CI green, then merge into `v2`. Hardware writes never ship without the
owner's field check on the reference PC.

P16 to P27 are stacked, so one test build holds them all. [`docs/field-check.md`](docs/field-check.md)
orders their field checks into sittings for that build. Results are recorded in each
phase's entry below.

### P12 — Fan & pump control (M7 → 0.2)
All control runs in the service; the app only asks over the pipe. Writes go through PawnIO
`LpcIO` port I/O on the NCT6687 EC (same page/index/data transaction as the reads), only on
allow-listed chip + revision + board + header, each read back and bounded.

- [x] 12a Write path + capability detection (`sio::control`, tested against a simulated EC):
      `write_ec` (same free/page/index/data/free transaction as reads, never forces a busy EC),
      mode bit + request/done handshake + duty command, readback of every write, allow-list
      keyed by chip, revision (0x92), board (MS-7E24) and header, floors (fan ≥ 20 %, pump
      ≥ 60 %, an unknown request = 100 %), BIOS state capture / save / restore (mode register
      written last, also when a duty write failed). `vyro-fans` (CI download): read-only dump by
      default; `--try HEADER PERCENT` supervised 10 s test with restore; `--restore`.
- [x] 12a Field dump (read only) on MS-7E24: chip 0xD5 rev 0x92, EC base 0xA20, allow-listed;
      mode 0xA00 = 0 (all BIOS), request 0xA01 idle, commands 0xA28+ a fixed 0x66, outputs
      0x160+ follow the BIOS curve (CPU 58→65 % in 3 s), RPM as in the monitor path (CPU 1461,
      pump 4444 at 100 %). System Fan 1–3 have nothing connected (0 RPM at 60 %).
- [x] 12a Field-checked: `vyro-fans --try 0 100` (readback 255, CPU fan 1550 → 2010 RPM) and
      `--try 0 30` (readback 77, 1371 → 968 RPM, settled in ~7 s); only header 0 changed; after
      restore mode 0 and the output back on the BIOS curve.
- [x] 12b Controller (`clokrix_core::fan`): speeds decided in the poller tick right after the
      providers (curve on any temperature sensor with hysteresis and ramp limits, or fixed; floors
      per header), written by a worker thread so EC waits never delay a tick. Failsafe core from
      12d built in: CPU / GPU emergency limit or a source without a reading → 100 %; readback
      mismatch or 3 I/O errors → restore and turn off; no tick for 10 s → BIOS until ticks
      resume; `fan-restore.json` saved before the first write and restored at the next start
      after a crash (the MSI already restarts the service). Tray interval capped at 2 s while
      fans are driven. Service only (the app's fallback engine reports it unavailable); IPC
      protocol 5. Cooling tab: per-header BIOS / Fixed / Curve, SVG curve editor (drag,
      double-click to add, right-click or Delete to remove, arrow keys, presets, copy to another
      header, live marker), smoothing and safety limits, apply / discard, confirmation before
      turning on; "Fan control active" chip with Return to BIOS in the header.
- [x] 12b Field check: CPU fan Fixed 40 % holds; a curve follows a stress test; Return to BIOS
      (mode 0 in `vyro-fans`); kill `vyro-service.exe` with control on → BIOS curve back after the
      restart; emergency limit lowered to 50 °C → 100 %; footprint re-measured.
      Fixed 40 % passed (2026-09-30). HWiNFO Sensors shows the same two fan speeds as Clokrix
      (CPU 1,246 RPM, PUMPFAN 4,428 RPM); the owner's other 8 fans are on splitters or a hub
      without a speed wire, or a SATA-powered hub. System Fan 1 at Fixed 100 % made the case fans
      louder (2026-10-01), so the case hub is on SYS_FAN1 with no speed wire: Clokrix drives it but
      cannot see it spin, so a stalled fan there is not detectable. Return to BIOS passed
      (2026-10-13): `vyro-fans` reads mode 0x00 afterwards. Curve passed (2026-10-13): the fans
      followed a stress test and slowed after it. Killing `vyro-service.exe` with control on
      brought the BIOS curve back (2026-10-13; the restarted service restores the saved state),
      and control resumed after the restart. With the CPU limit at 50 °C under load every
      controlled fan went to 100 % (2026-10-13). Footprint (2026-10-13, after 12e): 125 MB
      (WebView2 85 MB ×5, service 33 MB, app 7 MB), average CPU 0.46 %, startup 1.02 s. That
      is close to 0.1.4's 120 MB (WebView2 80 MB ×5) and below the 175 MB of 2026-09-30. But
      the peak since start was 296 MB (0.1.4: 132 MB). In the browser preview the Cooling tab
      adds about 1.7 MB of JS heap and 1,000 DOM nodes, steady over 2 minutes with nothing
      left behind, so it is not the source.
- [x] The peak was the History tab. Its series (about 58 sensors × 600 points) sat in deep
      `$state`, so Svelte wrapped every point in a proxy and rebuilt them on each reload
      (every 5 s at 30 min). In the browser preview, History took the page's JS heap from
      2.4 MB to 53.5 MB (after GC) and all Chromium processes from 147 MB to 295 MB at the
      highest. Every list that is only ever replaced (History series and sensor trees, the
      Sensors, Settings and Alerts trees, alert log, Health insights and events, game
      sessions, the Cooling status, sources, profiles and events) is now `$state.raw`, as the
      snapshot already was. After the fix the History JS heap is 8.6 MB. The highest total in
      a sweep of all 13 tabs, sampled every 250 ms, is 167 MB (295 MB before), and History's
      own highest is 154 MB. Field-confirmed (2026-10-13, build 70be0db): after resetting
      peaks and opening History at 30 min, 24 h and 7 days, the owner reports the peak
      stayed within 125–150 MB.
- [x] Board names match HWiNFO: temperature channel 4 is "VR" (was "CPU Socket"; now
      `temp_vrm`, id `board.temp4` unchanged); voltage channel 13 (0x13A) added as "VTT" (2.046 V).
- [x] False voltage alarm (2026-10-13): on the owner's working PC, Health kept reporting
      "+3.3V Standby at 0.00 V" and "CMOS battery low: 0.00 V" at every start. The chip reads
      0 on those inputs while it isn't sampling them. Earlier field reads of 3.37 V and 3.09 V
      were taken with HWMonitor open, which likely turned their monitoring on. Exactly 0 V is
      now "no reading" (`sio::win`), and Health skips 0 V inputs. Clokrix does not turn the
      monitoring on itself: that is a chip write and would need its own field check.
      Field-confirmed (2026-10-13): Voltages show OK.
- [x] 12c Pump control (built 2026-10-13): the pump header is driven only
      after the owner confirms a pump is on it (`FanConfig.pumps`); a pump on a fan header can be
      marked the same way. Pumps never go below 60 %. Quiet 60 / Standard 80 / Full 100 % and a
      pump curve (40 °C 60 % → 85 °C 100 %). Stall guard: a driven pump that has reported a speed
      and then reads below 300 RPM on 3 ticks in a row ends control (every header back to the
      BIOS). A pump without a speed reading can be driven, with a warning that a stop can't be
      seen.
- [x] 12c Field check (2026-10-13, MS-7E24): confirm Pump Fan, Quiet 60 % → the pump dropped
      from about 4,400 to about 3,300 RPM and held (well above the 300 RPM stall threshold);
      Full 100 % → back up to about 4,400 RPM; Return to BIOS → stayed at about 4,400 RPM (the
      BIOS runs the pump at 100 %).
- [x] 12d Failsafe (built 2026-10-13): emergency override, watchdog, restore on
      stop / shutdown / crash (service restart restores first) came with 12b. Added: the service
      takes power events and hands the fans to the BIOS before the PC sleeps (it waits up to
      1.5 s), then captures the BIOS state afresh after waking before the next write. The chip is
      re-read every few seconds: a driven header that lost Clokrix's setting (mode bit cleared or
      another duty, read twice) is written again; three rewrites within 2 minutes mean another
      program is driving the fans, and control ends. Control-event log moves to 12e.
- [x] 12d Field check (2026-10-13, MS-7E24): sleep and wake with control on (settings back
      after waking), reboot with control on (control resumes), uninstall with control on (BIOS
      curve after removal) all passed. Not run: MSI Center fighting Clokrix (covered by tests).
- [x] 12e (built 2026-10-13):
      - Per-profile fan settings: `FanConfig.profiles` holds the header settings of profiles
        that don't use the shared ones. The app sends the profile in use (`SetFanProfile`) on
        start and on every change. The service keeps it in `fan-profile.json` for boot before
        sign-in. On, off, the limits, pumps and names apply to every profile.
      - Stored in `fan-control.json` with the rest of the configuration (one atomic file)
        instead of a `fan_profiles` table.
      - Fan event log: on and off, Return to BIOS, full speed and back, faults, watchdog,
        crash recovery, rewrites, sleep and wake, profile changes. Kept in the history store's
        `event` table under kind `fan` (7 days, 1,000 entries), not a separate
        `fan_control_events` table, so no migration is needed. Shown in the Cooling tab.
      - Header names ("Case fans") in `FanConfig.labels`.
      - Each snapshot carries `fanControl { active, fullSpeed }`. The header chip and the tray
        follow it: the tooltip reads "fan control on" or "fans at full speed", and the tray
        menu has "Return fans to BIOS". The app's 5 s fan status poll is gone.
      - Control is off by default and needs confirmation (from 12b).
- [x] 12e Field check (2026-10-13, MS-7E24), all passed: name System Fan 1; give Gaming its
      own settings and switch to Gaming from the tray (the fans follow it, and an event is
      logged); tray tooltip and "Return fans to BIOS" while control is on; events kept after a
      restart.
- [x] Field matrix on MS-7E24 (each header 30/50/100 %, curve under load, kill the service,
      forced override, sleep/resume, reboot, uninstall with control on); footprint re-measured.
      Done through the checks above. Headers: CPU at 30 / 40 / 100 %, pump at 60 / 100 %,
      System Fan 1 at 100 % (heard, no speed wire); System Fan 2–3 have nothing connected,
      and 50 % was not run as its own step. The rest passed as listed, and the footprint is
      125 MB with the peak fixed. M7 is complete.
- [x] **0.2.0 released** (2026-10-13): `v2` merged into `main` (117d5eb); Release run
      38372955933 (started from the Actions tab on `main`) tagged `v0.2.0` and published the
      9.7 MB MSI, `latest.json` and checksums here and to `nanu1605/vyro-releases`.

### P13 — Automatic game profiles (M8 → 0.3)
Owner's choices (2026-10-13): games without their own settings get the Gaming profile; the
per-game "refresh Hz" is Clokrix's update rate (the monitor's refresh rate is not touched).
Budget: no new process or thread; one more check per second in the existing game watcher;
footprint within ±2 MB of 0.2.0. While a game runs, the engine keeps its update rate with the
window hidden (the profile's or the game's own; Gaming = 2 s instead of the 5 s tray rate).

- [x] Built (2026-10-13, branch `v2-p13-game-profiles`, 4723a88):
      - `clokrix_core::gaming::auto`: per-game `GameRule` (profile, "Don't switch", whose fan
        settings, overlay on/off, update rate 0.5/1/2/5 s, "Not a game"), `GameAutomation`
        (on by default, default profile Gaming, opt-in GPU-load trigger, rules) kept in the app's
        `settings.json`, and the `Switcher`. The owner's profile is never changed by a game, so
        closing it restores everything. A profile picked in the tray or Settings while a game
        runs becomes the owner's and keeps the game's settings out until it closes ("Keep
        Desktop" does the same without changing the profile).
      - Detection (`foreground.rs`): fullscreen or borderless as before; a saved game also in a
        window; with the opt-in trigger, an app in front using ≥ 60 % of the GPU for 10 s;
        never Clokrix, the shell, browsers and players, or an app marked "Not a game". Frame-rate
        capture follows its own setting, so profiles also switch with capture off.
      - App: `apply_effective` puts the profile's update rate, the fan settings (12e's
        per-profile fans) and the overlay choice in force and moves the tray check mark;
        `profile-state` tells the window (motion and dashboard density follow the profile in
        force). IPC protocol 6: `SetGameContext` (in front, profile, automatic, overlay) for
        the service; sessions now log their profile.
      - UI: Gaming tab strip ("Gaming profile while Game.exe runs… Keep Desktop / Not a
        game"), "Game profiles" card (the game in front, saved and recently played games),
        Settings → Gaming (on/off, default profile, GPU-load trigger), Settings → Profile shows
        the profile in force.
- [x] Field check (2026-10-13, MS-7E24), all passed: a game without settings switches to
      Gaming (tray check mark) and back to Desktop on exit; a saved game with Silent,
      Benchmark's fans and 1 s updates; a tray pick mid-game sticks after exit; a windowed
      saved game is detected and measured; "Not a game" on a fullscreen non-game; footprint
      re-measured.

### P14 — Gaming Overlay 2.0 (M8)
Budget: the same overlay window as P10b (no new process); the modes add at most a few MB to it
and nothing when no game is in front; the graph redraws only when readings arrive (≤ 2 Hz,
far below the 30 fps cap) with no animation between. In the browser preview the overlay
page's renderer is 42–46 MB in every mode (JS heap 2.1–2.3 MB, 68–174 DOM nodes), so the
mode changes about 4 MB; most of it is the WebView's fixed cost. The figure on Windows is
taken in the field check.

- [x] Built (2026-10-13, branch `v2-p14-overlay`, df67965; with 0d77a60, which marks fan control
      off before the BIOS settings go back, a race the Windows CI run found):
      - `clokrix_core::gaming::overlay`: `OverlayMode` (Minimal, Performance, Full, Graph),
        `OverlayMetric` (13 readings: FPS, 1 % and 0.1 % lows, frame time, latency, CPU and
        GPU use, temperature and power, VRAM, what limits the frame rate), each mode's
        defaults, `rows` from the snapshot, and `size` for the window. P13's `GameRule` gains
        a per-game overlay mode.
      - Settings (`src-tauri/src/overlay.rs`): mode, corner plus offsets, size 75–200 %,
        background opacity, own choice of readings, graph, refresh every 0.5/1/2 s, colour,
        compact. A 0.2 `settings.json` keeps its look (`detailed` → Performance, otherwise
        Minimal); out-of-range values are brought back.
      - Window: sized as an upper bound for what it shows; the page pins the plate to the
        window's corner on the screen's corner, so spare room is invisible (the window is
        transparent and click-through). In the browser preview every mode fits its window
        at 100 % and 150 %, normal and compact (20 cases, including Minimal with all 13
        readings wrapping onto a second line). Readings go out at most once per refresh
        interval.
      - UI: `OverlayPlate` (shared by the overlay window and the preview), canvas
        `OverlayGraph`, Settings → Overlay card with a live preview over a stand-in game
        scene, and per-game mode in the Game profiles card.
- [x] Field check (2026-10-13, MS-7E24), all passed: the four modes over a borderless game;
      changes apply live; the game keeps input focus; exclusive fullscreen still reports
      "overlay unavailable"; "Clokrix itself" with the overlay shown and hidden.

### P15 — Game session replay (M8)
Owner's choice (2026-10-13): full detail, every reading of the last 100 sessions, inside the
200 MB history cap. Budget: no new process or thread; one sample per tick while a game is
captured, written with the history store's existing 10 s batch (≤ 0.4 MB per hour played);
a 2 h replay keeps the page's JS heap ≤ 10 MB and its total within 25 MB of the Dashboard;
nothing is loaded until a replay is opened. The history database moves to schema v2 (three
new tables, added in place): going back to 0.2 would turn its history off, since 0.2 refuses
a newer schema.

- [x] Built (2026-10-13, branch `v2-p15-replay`, bd7b43a; 14df117 moves `games.json` aside even
      over an earlier import, which Windows will not rename over):
      - Store (`history::games`, schema v2): `game_session` (summary as JSON), `game_sample`
        (one row per tick; readings as scaled integers, about 44 bytes a sample: 80 KB per
        hour played at 2 s updates, 156 KB at 1 s, 312 KB at 0.5 s) and `game_event`, written
        with the history's 10 s batch. The running session's summary is refreshed with each
        batch; a session left open by a crash is closed at its last sample. The newest 100
        sessions are kept; over the 200 MB cap the oldest data goes first, a replay or history
        (a dropped replay keeps its summary). 0.2's `games.json` is imported once (summaries
        only) and renamed `games.json.imported`.
      - Markers (`gaming::markers`): a frame-rate drop below 60 % of the last 30 s median
        (after 10 s of frames, until back above 80 %); a stutter, a frame ≥ 3× the median and
        ≥ 25 ms; CPU and GPU thermal and power limits and other clock limits (CPU current
        limit, GPU hardware slowdown) when they come on, again only after 30 s off; switching
        away and back, profile changes, the overlay shown or hidden. Frame-rate markers are
        10 s apart at least; at most 200 per kind.
      - IPC protocol 7: session ids, `GameTimeline` (downsampled in the service to ≤ 1500
        samples, keeping each bucket's slowest stretch and worst frame) and `HistoryWindow`
        (`History::query_window`: raw within 30 min, 10 s within a day, 1 min within a week).
      - UI: Replay in the Gaming tab's session list (its code loads on first use): summary,
        frame rate, frame time, use, temperatures and power on one time axis with a shared
        crosshair; a marker lane and list with filters; any moment by clicking a chart or with
        the slider. A moment shows its marker, the game's readings then and a minute either
        side of the PC's sensor history (or that history older than 7 days is gone). Browser
        preview: a 2 h replay keeps the JS heap at 5.1–5.8 MB and the page 10–13 MB above the
        Dashboard; opening and closing it six times does not grow memory; axe clean, no
        overflow at 390 px.
- [x] Field check (2026-10-13, MS-7E24), all passed: two sessions with an alt-tab, a profile
      change, an overlay toggle and heavy load; markers at the right moments and their context
      matches History; sessions and replays kept after a service restart; disk growth
      measured. With P13 and P14 also field-checked, M8 is complete.
- [x] **0.3.0 released** (2026-10-15): `v2` merged into `main` (2cc7be0); Release run
      38685441589 (started from the Actions tab on `main`) tagged `v0.3.0` and published the
      9.9 MB MSI, `latest.json` and checksums here and to `nanu1605/vyro-releases`. Before the
      merge, a sweep of all 13 tabs in the browser preview, sampled every 250 ms with a replay
      and its context open on Gaming, peaked at 154 MB (0.2.0: 167 MB); the "Clokrix itself"
      figures on the reference PC were not re-measured for the README.

### P19 — Hardware change detection (M9 → 0.4; first, P16 cites it)
Owner's choices (2026-10-15): a detected change goes into the list with a dot on the Hardware
tab, no notification; every Windows update counts, monthly builds included. Budget: no new
process or thread and nothing in the 1 Hz tick; the app builds a fingerprint of the PC
(identity and version fields only) after its inventory warm-up and when monitors or drives
change, under 50 ms on top of the warm-up it already does; the engine compares it with the last
one and keeps the list in the history database (under 50 KB); footprint within ±1 MB of 0.3.0.
Serial numbers are never stored: where one tells two identical devices apart, a salted hash of
it is part of the key. The history database moves to schema v3 (two new tables, added in place),
so going back to 0.3 turns its history off; IPC protocol 8.

- [x] Built (2026-10-15, branch `v2-p19-changes`):
      - `clokrix_core::changes`: `fingerprint` (CPU; board and BIOS; each memory module by slot
        with its configured speed and voltage; GPUs with driver and VBIOS; internal drives
        with firmware; Windows edition and build; UEFI, Secure Boot, TPM, virtualization,
        hypervisor; and as hot-plug classes monitors by EDID, USB drives and physical network
        adapters) and `record`, which compares with what is known: added, removed, replaced
        (another device in the same slot, or one out and one in), a field changed with before →
        after, a hot-plug device seen for the first time (with that kind's devices before and
        now), and a monitor or adapter not seen for 30 days. What could not be read is not a
        change: missing fields keep their last value and a kind that came back empty is left
        as it was. Identities use raw numbers, so a change in how sizes are written never reads
        as another part.
      - Store (schema v3): `pc_inventory` (what is known, one row) and `hardware_change` (the
        newest 1000, never pruned by age or the size cap; about 200 bytes a change). Serials
        cross the local pipe but only a salted hash inside the key is kept; a test checks no
        serial or MAC reaches the database.
      - IPC protocol 8 (`RecordInventory`, `HardwareChanges`). The app checks after its
        inventory warm-up, when the set of monitors changes (not on a resolution or HDR
        switch) and when a drive comes or goes, on a short-lived thread; drives are compared
        only when the service reads them, since the app's own engine reads serials and firmware
        another way.
      - UI: "PC changes" card at the top of the Hardware tab (newest five, "Show all", category
        filters, day groups, "New" on entries not seen yet; the same change on several memory
        modules at once is one entry) and a dot on the Hardware tab until new changes are
        shown. Browser preview: axe clean, no overflow at 390 px; the main bundle grows 7.9 kB.
- [x] Field check (MS-7E24, 2026-10-15, test build `vyro-windows-d590d8c`): all five checks
      passed: "Tracking started" on the first start; a GPU driver update (or rollback) with
      before → after; a monitor unplugged and plugged back logs nothing, a different one logs
      "connected for the first time"; an EXPO / RAM setting changed in the BIOS logs a Settings
      change; the list survives a service restart.

### P16 — Intelligence engine (M9)
Owner's choices (2026-10-15): findings get their own Insights tab (Health keeps its limits and
events, with a link); a new finding worth a look puts a dot on that tab, from a check the engine
runs every 10 minutes, with no notification; to spot background interference the engine keeps
the names of the busiest programs of each minute (at most five, names only) in the history
database for 7 days, like the sensor history.

Budget: no new long-lived thread; the only per-tick work is the minute digest (one pass over
the top processes and the throttle flags, well under 0.1 ms). The analysis runs on a
short-lived thread at most every 10 minutes in the background and on demand while Insights is
open (cached 60 s), under 250 ms of one core on the reference PC. The digest table stays under
3 MB over 7 days; footprint within +2 MB of 0.3.0. History schema stays v3 (the new table is
created in place); IPC protocol 9.

Rules that keep a weak correlation from reading as a cause: a cause is "likely" only when a
fixed table says it can produce that effect, it came just before the effect began, the effect
lasted, and it is the only such candidate; timing alone is never high confidence. Several
candidates are each "possible"; anything else in the window is listed apart as "around the
same time, not shown to be the cause".

- [x] Built (2026-10-15, branch `v2-p16-intelligence`):
      - `clokrix_core::intel` replaces P9d's `analysis`. Derived metrics: thermal headroom against
        the Health problem limits, temperature for the load, CPU fan speed for the CPU
        temperature, frames per watt per game session (sessions now log CPU + GPU power), and
        clock steadiness under full load. Baselines: the last half hour against the past week
        at the same load, on the profile in force when there is enough of it (else every
        profile, one step less sure), the same game's earlier sessions, and the time before a
        lasting shift: a change-point search over the week (hourly, 6 h each side) or the last
        day (3 h before, 30 min after) dates when it began, and a shift must hold from that
        date, so a recent one is not dated hours too early.
      - Findings: hotter than usual, a fan slower than usual, slowed by heat (measured from
        the CPU's and GPU's own limit flags where they report them, else inferred from clocks),
        close to the temperature limit, power steps, what set a game's frame rate, background
        load during a game (with frame drops tied to it only at 5 or more drops and 3 times
        the rate of the other minutes) and a game slower than its earlier sessions. Each has
        evidence (value against usual over a window, opening History at that moment), a basis
        and a confidence; under three days of history confidence drops a step.
      - Causes follow the rules above, from P19 changes, profile switches, fan control events
        and busy programs, with chains up to three deep (slowed by heat ← hotter ← fan slower ←
        BIOS update). A likely cause the owner chose (a profile, turning fan control on)
        makes the finding an explanation rather than a warning.
      - The poller builds a minute digest each tick (busiest programs, names only; seconds of
        heat, power and current limiting; profile; game and what bound it), kept 7 days in
        the new `digest` table. The analysis runs on a "vyro-intel" thread every 10 minutes
        and on demand (cached 60 s); `SensorSnapshot::insights` carries the keys of the
        findings worth a look. IPC protocol 9.
      - UI: Insights tab after Health (vital signs, then findings with Measured (solid) and
        Inferred (dashed, italic) badges that say which in words, confidence in words,
        evidence with "Show in History", "Why" chains and a separate "Around the same time
        (not shown to be the cause)" list) and a dot on the tab until new warnings are shown;
        Health keeps a one-line summary with a link. Tests: the five P9d cases and the
        acceptance scenarios (load alone, a dated shift with one able change and a coincident
        monitor, two changes at once, a change after the onset, thin history, fan control and
        the Silent profile as the owner's choice, background load with and without matching
        drops, a game slower after a driver update). Browser preview: axe clean, no overflow
        at 390 px (the tab bar's screen-reader notes no longer widen the page); the main
        bundle grows 9.5 kB.
- [x] Field check (MS-7E24, 2026-10-16, test build `vyro-windows-bab8a30`), all passed:
      quiet at normal desktop use; a CPU stress test gives headroom but
      no "hotter"; Silent or a lower fan curve under load is explained by the profile or fan
      change; a background job during a game names the program; badges, "Show in History"
      and the tab dot work; footprint within budget.
      The test build is the top of the stack (`v2-p27-polish`), which holds P16 to P27; one
      pass of `docs/field-check.md` covered them all.

### P18 — Smart compound alerts (M9)
Started while P16 waits for its field check, on `v2-p18-alerts` stacked on
`v2-p16-intelligence` (it merges after P16). Defaults chosen without the owner, open to change
at the field check: an alert's profile and fan actions last while its conditions hold and end
30 s after they clear; a profile the owner picks meanwhile wins until that alert clears; fans
are only ever raised (5–50 points on top of what Clokrix already drives, never a header left to
the BIOS) and only while fan control is on; two alerts about the same part within a minute
notify once (a hardware problem always notifies); the diagnostic record keeps readings and the
five busiest program names, nothing else.

Budget: no new thread; per tick, the rules' conditions plus a short buffer for each sensor a
rate condition watches (at most 10 minutes of readings); the usual values for "above usual"
come from the 10-minute intelligence pass (one week query per sensor a rule watches). A
diagnostic record adds about 1.5 KB to its fired alert in the existing event log. Footprint
within +1 MB of P16. History schema unchanged; IPC protocol 10.

- [x] Built (2026-10-15, branch `v2-p18-alerts`):
      - Rules (`clokrix_core::alerts`): besides one sensor against a limit and System Health, a
        rule can hold up to five sensor conditions, all of them or any one: above or below a
        limit, rising or falling by an amount within 5–600 s, or an amount above or below the
        sensor's usual reading (a CPU or GPU temperature for the load of the moment, from the
        past week's fit; anything else its weekly median; nothing until about a day of history,
        the last hour left out). Each condition can have a clearing margin (hysteresis); the
        rule must hold for its hold time, then stays quiet for its cooldown; a missing reading
        neither trips nor clears a rule, but never keeps its actions going (they come back with
        the reading while the rule still holds).
      - Actions: a notification (with or without sound, or none: logged only), the rule's name
        in the tray tooltip, a profile, the fans Clokrix drives raised by 5–50 points, and a
        diagnostic record (the rule's readings, key temperatures, loads, power and fan speeds,
        and the five busiest program names) kept with the fired alert. Tray, profile and fans
        last while the conditions hold and end 30 s after they clear; the first active rule's
        profile and the largest boost apply. Two alerts about the same part (CPU, GPU, fans,
        memory, storage) within a minute notify once and the second is logged as a repeat; a
        hardware problem always notifies.
      - Fan boost (service): added to each driven header's curve (ramped like any change) or
        fixed speed, capped at 100 %; safety full speed still wins; nothing with control off,
        and never a header left to the BIOS. The fan log records when an alert raised the
        fans and when they went back; Cooling says so while it lasts.
      - Profile (app): an alert's profile wins over a game's; a profile the owner picks while
        it holds wins until that alert clears. Settings and the Gaming strip say which alert
        put it in force.
      - IPC protocol 10 (`AlertUsual`, `SensorSnapshot::alert_state`, `FanStatus::boost`, rule
        conditions and actions). Rules saved before load unchanged; a single plain limit is
        still saved the old way, so going back to 0.3 only drops rules that use the new kinds
        (`alerts.json` is then moved aside and the defaults used).
      - UI: the rule editor (Health tab) with condition rows, all/any, the usual reading for
        "above usual", and the actions; "Active" on rules that hold; the log shows actions,
        repeats and the diagnostic record. Tests: compound and any-of rules, a missing reading,
        hysteresis on a hovering reading, a fast rise against a slow climb, above usual with
        and without history, actions ending 30 s after clearing, a lost sensor, a rule turned
        off, repeats within a minute, the diagnostic record, validation, old rule files; the
        fan boost on fixed and curve headers, its cap and its gate; the alert profile against
        games and manual picks; the tray tooltip. Browser preview: axe clean, no overflow at
        390 px; the main bundle grows 12.8 kB (the preview's rules and log load separately).
- [x] Field check (MS-7E24, 2026-10-16, test build `vyro-windows-bab8a30`), all passed:
      a CPU-only stress test leaves an "all of" CPU-and-GPU rule quiet
      and a game with a heavy CPU load fires it; "rises 15 °C within 30 s" fires on starting a
      stress test; with fan control on, a fan action raises only the driven fans (Cooling log
      and readings) and they return 30 s after the rule clears, and with control off nothing
      changes; a profile action switches the profile (tray check mark) and back, and picking
      a profile meanwhile keeps it; two CPU rules firing within a minute notify once (the second
      is logged as a repeat); the diagnostic record names the busy program.
      The defaults above stay.

### P17 — Performance Score (M9)
Owner's choices (2026-10-15): formula v1 signed off as drafted; Stability counts WHEA hardware
errors as well as unexpected shutdowns; the score shows at the top of Insights.

Budget: no new thread; the score is worked out by the intelligence pass once a day (and when
Insights asks, kept a minute): the week's 1-minute history of about ten metrics, the minute
digests, the drives (read at most every 10 minutes) and one System-log query; under 300 ms of one
core on the reference PC. One stored result a day, kept a year (under 400 KB). History schema
stays v3 (the `score` table is created in place); IPC protocol 11.

- [x] Formula v1 drafted (2026-10-15) and signed off the same day:
      [`docs/performance-score.md`](docs/performance-score.md).
- [x] Built (2026-10-15, branch `v2-p17-score`, stacked on `v2-p18-alerts`):
      - `clokrix_core::score`: formula v1 as pure code. Each input's sub-score from the document's
        breakpoints (straight lines between them), the worst part counting; the weighted average
        over the inputs with data, none below 60 % of the weight; the band; every input with its
        parts, weight, basis and, when missing, why.
      - Measures (`score::measure`): thermal headroom from the median temperature in loaded
        minutes (the CPU's design limit from its CPUID brand: 100 °C for Intel Core, else
        95 °C; the GPU against Health's 85 °C), clock sag over full-load stretches of 5 minutes
        or more, heat and current limiting from the minute digests (missing where nothing
        reports flags), cooling and the change from usual from the intelligence pass (an
        explanation of the owner's own choice counts as 100), drive health, SSD life and system
        drive free space, RAM in use (p95), ping (p95) and lost replies, and unexpected
        shutdowns (Kernel-Power 41) and WHEA hardware errors (17, 18, 19, 47) from the System
        log over 30 days. The history inputs wait for about a day of history.
      - Store: the `score` table (one result a day, the whole result as JSON, kept a year;
        none kept without a score); `History::minutes` reads the 1-minute tier.
      - IPC protocol 11 (`PerformanceScore`); the app's `get_performance_score`.
      - UI: the Performance Score card at the top of Insights (the score, its band, how many
        inputs it rests on, the formula version, a one-year trend, and every input with its
        sub-score, weight, Measured / Inferred badge and the values behind it, or why it has no
        data). Tests: every breakpoint, the coverage rule, the worked example (98), a healthy
        synthetic week (≥ 90), throttling, a failing drive, crashes and a fatal hardware error
        moving it through Good, Fair and Needs attention, a first day without a score, the
        event-log counts, the daily store. Browser preview: axe clean, no overflow at 390 px;
        the main bundle grows 6.9 kB.
- [x] Field check (MS-7E24, 2026-10-16, test build `vyro-windows-bab8a30`), all passed:
      after a day of use the score appears with all inputs that apply;
      the thermal headroom matches the History of a gaming evening; a heavy stress test with a
      lowered fan curve shows in Throttling or Sustained clocks; the stability counts match the
      System log in Event Viewer (Kernel-Power 41, WHEA-Logger); the daily point appears in the
      trend the next day.
      With P16, P18 and P19 also field-checked, M9 is complete.

### P20 — Benchmark mode (M10 → 0.4)
On `v2-p20-bench`, stacked on `v2-p17-score`. Method v1 is in
[`docs/benchmark.md`](docs/benchmark.md).

Defaults chosen at build (2026-10-15). The owner can change them at the field check:
- **Modes.** Quick (about 3 min) covers CPU single/multi, memory, storage, GPU compute and
  graphics. Full (about 13 min) adds 10 one-minute loops of CPU and GPU load together.
- **Passes.** A warm-up, then 3 measured passes per area. The result is the median and the spread.
- **What runs where.**
  - The load runs in the app, so quitting Clokrix always ends it.
  - The GPU work is Direct3D 11 on the high-performance GPU.
  - Storage uses a 1 GiB uncached temporary file in the Windows temporary folder.
  - The Benchmark profile is in force during a run.
- **Stops.** Stop, closing or quitting the window, Health's problem limits (CPU 99 °C, GPU 92 °C),
  a new Health problem, readings missing for 10 s, or twice the planned time. All load ends
  within a second.
- **Comparison.** The newest earlier completed run of the same method that was not busy. A change counts beyond the
  larger of 3 % and either run's spread, and setup differences are listed.

Budget:
- **Idle.** Nothing: no thread, no polling.
- **During a run.**
  - Threads: a runner thread plus one worker per logical processor (4 for storage, 1 for the GPU),
    all joined at the end.
  - Memory: up to 512 MiB of RAM for the memory area and about 320 MiB of video memory, freed
    after each area.
  - Disk: a 1 GiB temporary file, about 3 GiB written per run.
- **Stored.** One `benchmark_runs` row (about 8 KB) and about 25 `benchmark_metrics` rows per run,
  newest 100 runs kept (under 1 MB).
- **Versions.** History schema stays v3 (the tables are created in place); IPC protocol 12.
- **Bundle.** The main bundle grows under 15 kB.

- [x] Method v1 written (2026-10-15): [`docs/benchmark.md`](docs/benchmark.md).
- [x] Built (2026-10-15, branch `v2-p20-bench`, stacked on `v2-p17-score`):
      - **Workloads (`clokrix_core::bench`):**
        - CPU rounds of four fixed kernels (hash, LZ match search, matrix product, sort), each
          round checked against a reference checksum.
        - Memory: read and copy over two 256 MiB buffers, with known sums, and latency along a
          Sattolo cycle over 256 MiB.
        - Storage: a 1 GiB uncached file, written whole first, then 3 capped passes each of
          sequential write and read (4 threads, 1 MiB blocks) and random 4K reads at QD1.
          Every sector carries its own offset, so data read back is checked. The file is
          deleted on drop, and stale files at the next run.
        - Direct3D 11 on the high-performance adapter: FP32 multiply-add chains, a 128 MiB
          video memory copy, an integer hash checked on the CPU, and an offscreen 2560 × 1440
          scene (400 instanced draws a frame, two frames in flight). GPU work goes out in
          batches of about 20 ms; a reset counts as a GPU driver reset.
      - **Runner.**
        - Settles for 3 s first (marks a busy PC), then runs each area on its own thread while
          watching the readings: peaks, average power and clocks over the measured passes,
          throttled seconds, and fans at full speed.
        - Stops on Health's problem limits (2 readings in a row), a new Health problem, a game
          starting, 10 s without readings, or twice the planned time. A test asserts every
          worker stops within a second.
        - Works out scaling, efficiency (points per W, frames per joule) and stability (wrong
          checksums, read-back errors, WHEA errors during the run, GPU resets).
        - Full adds 10 one-minute loops of CPU and graphics together: stability is the worst
          loop ÷ the best, plus clock sag.
        - EcoQoS is off for the process during a run.
      - **Store.** `benchmark_runs` (the run as JSON, plus mode, status, busy and errors) and
        `benchmark_metrics` (value and spread per metric), newest 100 kept. IPC protocol 12
        (`AddBenchmark`, `BenchmarkRuns`, `BenchmarkRun`, `DeleteBenchmark`).
      - **App.**
        - The run thread lives in the app.
        - Readings come from the snapshot sink; the engine keeps the window's rate while a
          run goes on.
        - The Switcher's benchmark layer puts the Benchmark profile in force: owner's pick >
          benchmark > alert > game > base.
        - A run stops on Stop, on the window closing or hiding to the tray, and on quit
          (waits up to 3 s so the stopped run is kept and the file deleted).
        - Each run records its setup, including the active power plan (`sysinfo::power_plan`).
      - **UI: the Benchmark tab, loaded on first visit.**
        - Quick or Full, start checks, live progress with Stop and the areas finished.
        - The result per area: median, ± spread, change against the baseline, and the readings.
        - The comparison with the newest earlier completed, non-busy run (or any run picked),
          what changed in between (setup differences and P19 hardware changes), and the Setup.
        - The list of runs with two-click delete.
        - Browser preview with past runs and a compressed live run.
      - **Checks.**
        - Rust tests: workloads, store, Switcher layer, IPC wire shapes. The Windows CI job also
          runs every GPU workload on WARP and checks the shader's hashes against the CPU's.
        - Browser preview: axe clean and no overflow at 1440 and 390 px.
        - The main bundle grows 3.1 kB; the tab is a 19 kB chunk.
- [x] Field check (MS-7E24, RTX 5060 Ti, 2026-10-16, test build `vyro-windows-bab8a30`),
      all passed:
      - A Quick run completes in about 3 minutes, then a second scores within noise of the first.
      - The CPU multi-thread peak temperature and power match HWMonitor.
      - The GPU areas name the RTX 5060 Ti (not the iGPU), and Graphics holds it at full load.
      - Stop, closing the window and quitting each end all load within a second (Task Manager)
        and leave no `vyro-bench-*.tmp` in `%TEMP%`.
      - A Full run's Sustained loops read steady.
      - A run after a GPU driver update lists the change.
      The defaults above stay.

### P21 — One-click diagnostics + reports (M10)
On `v2-p21-diag`, stacked on `v2-p20-bench`. Checks v1 are in
[`docs/diagnostics.md`](docs/diagnostics.md).

Defaults chosen at build (2026-10-15). The owner can change them at the field check:
- **Passive.** No load (the Benchmark does that). 13 checks read the week's history and digests,
  the Health log, SMART, the System event log and the readings now; the limits follow
  Performance Score formula v1 where they overlap.
- **Status.** Pass / Attention / Info / Unavailable; every Attention cites its telemetry.
- **Where it shows.** A Diagnostics card in Health, below each part's status.
- **Exports.** HTML, JSON, Markdown and PDF, written to `Documents\Clokrix Reports` and shown in
  Explorer. Serial numbers are never stored, and are added to an export only when asked.

Budget:
- **No new thread.** The checks run on a blocking task of the app's async runtime, and the engine
  works the report out in one request (about a second: the week's minutes are already read for
  the score).
- **Stored.** The newest 50 reports, each about 10 KB of JSON plus 13 finding rows (under 1 MB).
- **Versions.** History schema stays v3 (tables created in place); IPC protocol 13.
- **Bundle.** The card loads on first visit, so the main bundle grows under 3 kB.

- [x] Checks v1 written (2026-10-15): [`docs/diagnostics.md`](docs/diagnostics.md).
- [x] Built (2026-10-15, branch `v2-p21-diag`, stacked on `v2-p20-bench`):
      - **Checks (`clokrix_core::diag::checks`).** Pure, over formula v1's measures plus each
        drive, the Health log, the readings now, PawnIO, fan control and what the app sends
        (how it reaches the engine, the PC summary, the GPU drivers).
        - Thermals, clock stability, power limits (Info), throttling, fans and pump (the owner's
          own choice does not count), memory, storage, network, hardware errors, changes from
          usual (P16 warnings with their evidence), drivers (Info), sensors, service.
        - Each is Pass, Attention, Info or Unavailable (saying why), with citations: value,
          unit, source, sensor and how long ago. Summaries carry no temperatures, so the
          citations follow the chosen unit.
        - The score's measures now also count the power-limit shares, which formula v1 does
          not use.
      - **Store.** `diagnostic_runs` (the report as JSON) and `diagnostic_findings` (one row per
        check), newest 50 kept. IPC protocol 13 (`RunDiagnostics`, `DiagnosticRuns`,
        `DiagnosticRun`, `DeleteDiagnostic`).
      - **Exports from one report.**
        - HTML (self-contained, prints well), JSON, Markdown, and a PDF that Clokrix writes
          itself: A4, standard Helvetica, WinAnsi, wrapped with Helvetica's widths, page
          numbers.
        - Citations format the same in Rust and TypeScript (halves round away from zero, as
          `toFixed` does), in °C or °F.
        - Serial numbers (board, drives) are read only for an export that asks for them, and
          never kept.
        - Saved to `Documents\Clokrix Reports\vyro-diagnostics-<date>-<time>.<ext>`; "Show in
          folder" opens Explorer on it (files in that folder only).
      - **UI.** The Diagnostics card in Health (loaded on first visit).
        - Run diagnostics.
        - Counts and earlier reports.
        - Attention first, open: what to do, and the citations with links into History.
        - Export buttons and "Include serial numbers"; delete a report.
        - Browser preview with a report that has a stopped fan.
      - **Checks.**
        - Rust tests: every problem turns Attention and cites its telemetry, the owner's choice
          and missing data, the formatting, all four exports showing the same values in °C and
          °F, serials only when asked, and the PDF's structure (cross-reference offsets, page
          count). poppler reads the PDF and its text extracts cleanly.
        - Browser preview: axe clean, no overflow at 1440 and 390 px (°F).
        - The main bundle grows 1.5 kB; the card is an 8 kB chunk.
- [x] Field check (MS-7E24, 2026-10-16, test build `vyro-windows-bab8a30`), all passed:
      - A run completes in about a second, and its values match History, Storage and Event Viewer.
      - Unplugging a case fan for a minute turns Fans and pump to Attention after the Health
        event.
      - Each of the four exports opens (the PDF in Edge) and shows the on-screen values.
      - An export without serials contains none; with them it contains the drives' and the
        board's.
      - Running without the service turns Service and Sensors to Attention.
      The defaults above stay. With P20, M10 is complete; with M9, 0.4 could ship from here
      (the owner's call).

### P25 — Themes, open on Dashboard, shareable cards (M11 → 0.5; first, small)
On `v2-p25-themes`, stacked on `v2-p21-diag` (it touches the same Settings and Health files).

Defaults chosen at build (2026-10-15). The owner can change them at the field check:
- **Themes.** Six: Midnight (today's look, the default), AMOLED (pure black, no glow), Cyber
  (violet night, neon), Glass (translucent cards over a colour wash, no blur), Minimal (flat
  graphite) and Daylight (light).
- **Accents.** The theme's own, or Cyan, Blue, Violet, Magenta or Green. No amber or red
  accents, so an accent never reads as a warning. Each accent has a second colour for the GPU,
  and its own shades on Daylight.
- **Warning colours.** OK, warning and problem keep their meaning in every theme; only their
  shade changes, so they keep contrast.
- **Contrast.** Every theme and accent pair is unit-tested to WCAG AA: 4.5:1 for text, muted
  text and the colours used as text, on each surface; and axe-core runs on every tab in every
  theme.
- **Dynamic states.** Idle, Gaming (a game is measured), Warning and Critical (Health). A thin
  rail under the header and the background wash take the state's colour; Critical pulses
  four times, then stays lit (not at all with the motion off). The words are elsewhere already
  (the Health strip, the game tile), so colour is never the only sign.
- **Open on.** Dashboard by default, at launch and when the window is opened from the tray;
  "Last tab" returns to where you were.
- **Share cards.** In Hardware, "Share card": 16:9 (1920 × 1080), square (1080 × 1080) or
  story (1080 × 1920), each Full, Minimal or Transparent. CPU, GPU, RAM, board, storage,
  Windows and the Performance Score, with "Powered by Clokrix". A name you type (default "My
  PC"); no computer name and no serial numbers. Saved as PNG to `Pictures\Clokrix` (Show in
  folder), or copied to the clipboard. The card uses the current theme and accent.

Budget:
- **No new thread or polling.** Themes are CSS variables set once per change; canvases redraw
  only when the theme changes.
- **Animation.** The Critical pulse is a CSS opacity animation on a 2 px rail, four cycles then
  still; no backdrop blur anywhere.
- **Share cards.** Drawn on one canvas only while the card maker is open; the PNG goes to the
  app as raw bytes (no base64).
- **Bundle.** The main bundle grows under 6 kB; the card maker loads on first use.
- **Versions.** Settings gain `theme`, `accent` and `openOn` (old files load with the
  defaults); IPC protocol stays 13.

- [x] Built (2026-10-15, branch `v2-p25-themes`, stacked on `v2-p21-diag`):
      - **Themes (`src/themes.ts`).** Six themes as token sets put on the page root before the
        first paint (the page keeps a copy of the choice; `settings.json` stays the source).
        - Cards use `--card` / `--card-top`, so only Glass is see-through, and dialogs, toasts
          and sticky table heads stay opaque.
        - Canvases (the dials, sparklines) redraw once on a theme change.
        - The app paints the window in the theme's background with a matching title bar
          (`src-tauri/src/look.rs`), so Daylight does not open on a dark frame.
        - Unknown names in `settings.json` fall back to the defaults, keeping the rest of the
          file.
      - **Contrast.** A unit test checks all 36 theme and accent pairs to WCAG AA:
        - text, muted text, both accents, OK, warning and problem on every surface (Glass
          cards over the bare page and both washes);
        - text on the tinted strips and buttons at 7:1;
        - no accent hue near amber or red.

        Getting there darkened Daylight's green and Glass's card top, and lightened Glass's
        problem red. A second test checks that the window colours in `look.rs` match.
      - **States.** `data-state` idle / gaming / warning / critical from Health and the game,
        a 2 px rail under the header, and a wash at the top of the page. Critical pulses
        8 half-cycles (none with the profile's motion off or Windows' reduced motion).
      - **Open on.**
        - Dashboard at launch unless "Last tab" is chosen; the settings file corrects the
          page's copy without moving you once you have picked a tab.
        - The app emits `window-opened` when the tray shows a hidden window, and the page goes
          back to the Dashboard.
      - **Settings.** An Appearance card: theme tiles with swatches, accent dots (the theme's
        own or five more), Open on.
      - **Share cards (`src/card.ts`, `ShareCard.svelte` loaded on first use, in Hardware).**
        - A pure model from named inventory fields only (CPU and GPU short names, RAM, board,
          drives in decimal sizes with NVMe/SSD/HDD, Windows, the score), and a pure layout
          per size; `paint` draws it.
        - Values shrink to 72 % before they are shortened.
        - The PNG goes to the app as raw bytes. `save_share_card` writes only
          `vyro-card-*.png` names, PNG data, under 16 MB, into `Pictures\Clokrix`; "Show in
          folder" uses the reports' Explorer helper.
        - Copy puts the PNG on the clipboard.
      - **Checks.**
        - Rust tests (now run in CI with `cargo test -p vyro`; that also caught a P20 GPU-name
          match, fixed on `v2-p20-bench`): settings fallback and 0.3 files, card file names.
        - Vitest: contrast, states, card model (no serials, given a board and drives that
          have them) and layout inside the picture for every size and style.
        - Browser preview:
          - axe clean on all 15 tabs in all 6 themes at 1440 px, and on Dashboard, Settings,
            Health and History for every accent on Midnight, Cyber, Glass and Daylight;
          - no overflow at 1440 or 390 px;
          - all nine cards download at 1920 × 1080, 1080 × 1080 and 1080 × 1920,
            transparent corners clear;
          - the theme and Open on survive a reload.
        - The main bundle grows 9.8 kB (3.5 kB gzipped), over the 6 kB budget: the theme
          tables and the Appearance card have to be there at first paint. The card maker is an
          11 kB chunk.
- [x] Field check (MS-7E24, 2026-10-16, test build `vyro-windows-bab8a30`), all passed:
      - Each theme looks right in the app, Daylight opens without a dark flash, and the title
        bar follows.
      - The dials change colour with the theme at once.
      - Clokrix opens on the Dashboard from the tray; with "Last tab", where you left it.
      - A Critical Health problem pulses the rail four times, then holds.
      - Glass costs no more GPU than Midnight at idle (Task Manager).
      - A saved card opens in Photos at its size, Show in folder finds it, and Copy pastes into
        Discord / Paint.
      - The defaults above are what you want.

### P22 — Devices & wireless battery (M11)
On `v2-p22-devices`, stacked on `v2-p25-themes` (it adds a tab next to P25's changes).

Defaults chosen at build (2026-10-15). The owner can change them at the field check:
- **Where.** A Devices tab after Displays: input (keyboards, mice, controllers, receivers),
  audio (headsets, headphones, speakers, microphones), then the rest (cameras, printers,
  phones, USB storage, other USB devices). Below them, the sound outputs and inputs, with
  Windows' default and empty jacks.
- **What is listed.** Each physical device once, as Windows groups it (its device
  container). The PC's own parts, monitors (Displays has them), USB hubs and virtual devices
  (Print to PDF) are left out. A paired Bluetooth device that is off shows "Not connected";
  an unplugged USB device disappears.
- **Kind.** The device's own name first (a gaming mouse also has a keyboard function), then
  Windows' category, then what it does (audio endpoints, keyboard/mouse, camera, printer).
  Keyboard-and-mouse devices with no other clue show as "Keyboard / mouse".
- **Battery.** Windows' own Bluetooth battery reading (what Settings shows) first; the
  Bluetooth LE Battery Service (0x180F, Windows' cached value) where Windows has none;
  XInput's four levels for an Xbox controller. "—" where the device reports nothing (2.4 GHz
  receivers need vendor protocols, later). Battery is shown only while connected; under 20 %
  it is amber, under 10 % red, always with the number.
- **Refresh.** On opening the tab, within a second of a device arriving, leaving, connecting
  or disconnecting, and every 60 s while the tab is open (battery).
- **Privacy.** No Bluetooth addresses, device paths or serial numbers leave the collector; ids
  are hashes. Device names stay on this PC: not in reports, cards or history.
- **No low-battery notification yet.** It fits P18's alerts later.

Budget:
- **No service change.** Devices are read by the app (no administrator rights, no driver);
  IPC protocol stays 13.
- **No polling while the tab is closed.** One Windows device-change registration and one
  device-container query, both on Windows' own threads, and one parked thread that waits a
  short quiet moment before telling the window.
- **A read** is three device queries, Core Audio and XInput, under 100 ms, off the UI thread.
  Battery Service reads are cached by Windows; each device is read at most once a minute.
- **Bundle.** The tab loads on first visit; the main bundle grows under 2 kB.

- [x] Built (2026-10-15, branch `v2-p22-devices`, stacked on `v2-p25-themes`):
      - **Collector (`crates/clokrix-core/src/devices/`).**
        - Device containers and present device nodes come from the device query API
          (`DevGetObjects`, with a present-only filter and a fallback without it), plus
          Windows' Bluetooth battery property on each node.
        - The Battery Service is read through `bluetoothapis.dll` and XInput 1.4; both are loaded
          at run time. Battery Service readings are cached for 55 s, with a 3 s budget per read.
        - Core Audio endpoints come with their state, form factor, container and the defaults.
        - `build` is pure and unit-tested: kinds, what is left out, connection, battery
          precedence, XInput matching, audio links, and hashed ids with nothing identifying in
          the output.
      - **Hot-plug.**
        - `CM_Register_Notification` covers every interface class, and a container query covers
          "connected".
        - A parked thread waits for 0.6 s of quiet (at most 3 s), then the app emits
          `devices-changed`. Both start with the tab's first read.
      - **App.**
        - `get_devices` runs off the UI thread; non-Windows builds and `VYRO_SIM` get the
          sample.
        - The inventory example prints the list too, and a Windows-only test reads the CI
          machine.
      - **Tab.**
        - Devices sits after Displays and loads on first visit.
        - It shows the groups, each device's state, and a battery bar and number (amber under
          20 %, red under 10 %), with a low-battery line above.
        - Sound shows playback and recording, the defaults, empty jacks, and which device each
          belongs to.
        - It refreshes on opening, on a change while shown, and every 60 s while shown.
      - **Checked:**
        - core tests (560), frontend tests (100) and app tests under Wine (13) pass;
        - axe is clean on Devices in all six themes at 1440 and 390 px, with no overflow;
        - all 16 tabs are reachable with the arrow keys.
      - **Bundle.** The main bundle grows 0.9 kB (0.2 kB gzipped). The tab is a 7.4 kB chunk
        (3.1 kB gzipped) plus 3 kB of CSS.
      - **Wine.** Wine has no device query API, so CI's Windows runner is the first real read,
        and the field check the second.
- [x] Field check (MS-7E24, 2026-10-16, test build `vyro-windows-bab8a30`), all passed:
      - Every keyboard, mouse, headset and controller in use is listed once, with the right
        kind and connection. Monitors, hubs and the PC's own parts are not listed.
      - Plug a USB device in and out: it appears and goes within a couple of seconds. Turn a
        Bluetooth device off and on: "Not connected" and "Connected" follow.
      - Battery matches Windows Settings › Bluetooth & devices for Bluetooth devices. An Xbox
        controller shows a level; a 2.4 GHz receiver shows "—".
      - Sound lists the outputs and inputs and marks the defaults. An empty front jack says
        "nothing plugged in".
      - With the tab closed, Clokrix's CPU in Task Manager is unchanged; the tab opens at once.
      - The defaults above are what you want.

### P24 — Custom dashboard builder (M11)
On `v2-p24-dashboard`, stacked on `v2-p22-devices` (it replaces the Dashboard markup both
touch).

Depth decided at start (2026-10-15; the owner can change it at the field check):
- **A flow grid, not free placement.** Widgets sit in order on a 12-column grid. Each is 3,
  4, 6, 8 or 12 columns wide and 1 to 4 rows tall. Cards with more to show grow past their
  rows instead of scrolling. Under 900 px the grid has 6 columns, and under 560 px each widget
  takes the full width. Order instead of x/y keeps every layout tidy at any window size, and
  every edit works from the keyboard.
- **Editing.** "Edit layout" on the Dashboard shows each widget's bar:
  - drag to move it, or move it earlier or later;
  - wider, narrower, taller or shorter, or drag its corner;
  - its settings (which reading, which GPU);
  - duplicate and remove.
  A palette adds widgets. "Done" saves; "Cancel" drops the changes.
- **Lock and reset.** A layout can be locked (no editing until it is unlocked). "Reset"
  puts a layout back to the preset it came from.
- **Layouts.** A picker on the Dashboard switches between saved layouts. You can make a new
  one (a copy of the current), rename it, or delete it (not the last). Up to 12 layouts of
  up to 40 widgets each.
- **Presets.** Seven ship as layouts: Default (today's Dashboard, widget for widget),
  Gaming, Work, Streaming, Benchmark, Monitoring and Minimal.
- **Widgets.**
  - Gauge: CPU or a GPU.
  - Reading: any of about 35 live values. CPU usage, clock, temperature and power; GPU usage,
    clock, temperature, hotspot, power, VRAM and fan, for each GPU; memory; system power;
    each fan and pump; download, upload and ping; disk read, write and the hottest drive; the
    game's FPS, 1 % low and frame time.
  - Graph: the last minute of a reading.
  - History: the last hour of a recorded sensor, from the history store.
  - Game: FPS, 1 % low and the frame-time graph.
  - Health: the grade and the top findings.
  - Events: the latest health events.
  - Today's cards: CPU cores, CPU sensors, GPUs, memory, power, board and fans, and Clokrix
    itself.
- **Profiles.** The compact profiles (Battery saver) still hide the detail cards (cores,
  memory, power, board, Clokrix itself) in every layout, and say so.
- **Storage.** `dashboard_layouts` is kept as `dashboard.json` in the app's config folder,
  next to `settings.json` but apart from it, so a damaged layout file can never reset the
  other settings. It is checked on load: sizes clamped, counts capped, ids made unique.

Budget:
- **No new polling.** Widgets draw from the snapshot the Dashboard already gets each tick.
  A History widget reads the store when shown and then once a minute; Events reads once a
  minute while shown.
- **Edits.** Edits stay in memory until "Done": one small file write per save, none while
  dragging.
- **Memory.** The Default layout renders the same components as today. Each Graph widget
  keeps 60 points. Within +1 MB with 40 widgets.
- **Bundle.** The editor (palette, bars, settings) loads on first "Edit layout"; the main
  bundle grows under 8 kB.
- **Versions.** IPC protocol stays 13; the settings file is unchanged.

- [x] Built (2026-10-15, branch `v2-p24-dashboard`, stacked on `v2-p22-devices`):
      - **Model.** `vyro-core/src/dashboard.rs` checks what is stored: widths snap to the grid,
        rows are clamped, counts capped, ids made valid and unique, and kinds from a later
        version kept.
      - **Store.** `src-tauri/src/dashboard.rs` keeps `dashboard.json`: written through a
        temporary file, and a file that does not load is renamed `dashboard.bad.json`.
        `get_dashboard` and `set_dashboard` are its commands.
      - **UI.** `src/dashboard.ts` holds the readings, the Default preset and what to show.
        `dashboard-presets.ts` holds the other six presets; `dashboard-edit.ts` the palette,
        sources and edits. All are unit-tested:
        - every preset resolves on this PC;
        - Default matches the old Dashboard tile for tile;
        - each reading reads the snapshot;
        - move, resize, duplicate, remove, add, reset, new and delete behave.
      - **Components.**
        - `DashboardGrid` is the picker, Lock and the grid.
        - `DashWidget` draws gauges, readings and cards.
        - `DashExtra` (Graph, History, Game, Health, Events) loads with the first one shown.
        - `DashboardEditor` loads on the first "Edit layout". It has the bars, a menu per
          widget, the palette, drag by the bar, the corner (pointer, or arrow keys) and
          spoken results.
        - "Save as new layout" takes the edits; the original stays as it was.
      - **Fixed along the way:** the History widget read the store every tick (it now reads
        once a minute), and dragging a corner started a move (now only the bar moves a
        widget).
      - **Checked:**
        - frontend tests (111), core tests (567) and app tests under Wine (14) pass;
        - axe is clean on the Dashboard and the editor in all six themes, and on all seven
          presets;
        - no overflow at 1440, 800 or 390 px;
        - moving by the menu and by dragging works, and so does resizing by keys and by the
          corner;
        - a new layout survives a reload, and the lock survives a reload.
      - **Bundle: over budget.** The main bundle grows 11.9 kB (5.7 kB gzipped), over the
        8 kB budget: the readings table and the widget renderer have to be there at first
        paint. The editor (13.3 kB), the less-used widgets (7.3 kB) and the other presets
        (1.7 kB) load when needed.
- [x] Field check (MS-7E24, 2026-10-16, test build `vyro-windows-bab8a30`), all passed:
      - The Dashboard looks as before on Default (the tiles are now four to a row).
      - Build a layout: add, move (drag and keyboard), resize (corner and keys), duplicate,
        remove, change a reading. Press Done, restart Clokrix: it is still there.
      - Switch between the presets while a game runs (Gaming shows the frame times).
      - Lock a layout: Edit is off until unlocked. Reset puts a preset back.
      - With 40 widgets on a layout, Clokrix's memory and CPU in Task Manager stay near today's.
      - The depth chosen above (flow grid, layout-level lock) is what you want.

### P23 — 3-D GPU / My PC / thermal map (M11)
On `v2-p23-visual`, stacked on `v2-p24-dashboard` (it adds a tab next to the ones P22 and P24
touch).

Defaults chosen at build (2026-10-15). The owner can change them at the field check:
- **Where.** A "My PC" tab after Hardware with three views: PC (the default), GPU and Thermal
  map. Each can be drawn in 3-D or as a flat 2-D plan; the choice is remembered.
- **Stylized, our own models only.** No exact-board renders and no brand logos. The PC is a
  generic ATX tower with its side off. It holds:
  - the board, the CPU with a tower cooler (or an AIO block and radiator when a pump is
    reported) and the RAM sticks in the populated slots;
  - each discrete GPU in a PCIe slot;
  - M.2 drives on the board and SATA drives in the cage;
  - the case fans Clokrix reads, and a PSU.
  Monitors are listed beside it (they have no temperatures).
- **GPU model.** Built from a bundled table:
  - The reference designs are keyed by PCI device id: NVIDIA Founders Edition (RTX 20 to
    50), AMD reference (RX 6000, 7000 and 9000) and Intel Arc Limited Edition.
  - Partner cards (another subsystem vendor) get a shape from the GPU's tier: fans, length,
    thickness and power connectors.
  - Anything else gets a generic two-fan card.
  - "Does this look like your card?" lets the owner set fans, length, thickness, power
    connectors and colour. That is kept in the settings per card.
  - Integrated graphics are noted on the CPU, not drawn as a card.
- **Live.** Fans spin at their reported RPM (scaled, so it reads as speed, not a blur). Parts
  carry their temperature on a label, and clicking a part or its label shows its details
  with a link to its tab.
- **Thermal map.** Each part is coloured by how close it is to its limits: blue when cool,
  green at normal, amber at the warning limit, red at the problem limit. The limits are the
  ones Health uses. Modes CPU, GPU, Board, Storage and Full colour only those parts (the
  rest grey).
- **Motion.** Fans spin at up to 30 fps with the profile's full motion and up to 10 fps with
  reduced motion; with motion off nothing spins. Without spinning or dragging, a frame is
  drawn only when a reading changes.

Budget:
- **On demand only.** Three.js (0.186.1, MIT) loads with the tab's first visit, in its own
  chunk; the main bundle grows under 2 kB.
- **Nothing when hidden.** One WebGL context, only while the tab shows. Leaving the tab, hiding
  the window or switching to 2-D stops the loop and frees the context (renderer disposed,
  context lost), so there is no GPU work or GPU memory while hidden.
- **Shown.** At most 30 fps, under 5 % of one CPU core while spinning (field check), and the
  WebView's GPU process within +40 MB.
- **Installer.** Grows under 0.3 MB.
- **Versions.** The settings gain `myPc` (2-D or 3-D, and the owner's GPU shapes); old files
  load with the defaults. IPC protocol stays 13.

- [x] Built (2026-10-15, branch `v2-p23-visual`, stacked on `v2-p24-dashboard`):
      - **Models.**
        - `src/gpuspecs.ts` holds the reference designs by device id and the partner names by
          subsystem vendor. A partner card's shape follows its tier, parsed from the model
          number (NVIDIA, AMD with RDNA 4's naming, and Intel Arc). Shapes read back from the
          settings are checked.
        - `src/pcmodel.ts` lays out the tower from the hardware list and the snapshot, reads
          each part's temperature against Health's limits, and holds the heat ramp. Both are
          unit-tested: every part fits the case, an AIO or a tower cooler, RAM by slot name,
          a second GPU below the first, integrated graphics left out, and heat and colours
          rising with the temperature.
      - **3-D (`src/scene3d.ts`, loaded with the tab).**
        - Stylized meshes: fins, fans with blades, the card with its fans, plugs and bracket.
        - Orbit and zoom, and a click picks a part.
        - Frames are drawn only while something spins or moves, or once per reading, at most
          30, 10 or 0 a second by the profile's motion.
        - `dispose` frees everything and loses the context. Each scene gets a fresh canvas,
          because a canvas whose context was freed cannot have another.
      - **Tab (`MyPcPanel`, `PcPlan`).**
        - PC, GPU and Thermal map views; label chips and a readings list; details with a link
          to the part's tab; the displays; "Does this look like your card?".
        - The 2-D plan is used when chosen or when WebGL is missing.
        - The settings gain `myPc` (a damaged section falls back to its defaults without
          touching the rest).
        - Three.js joins `THIRD_PARTY_NOTICES.md`.
      - **Checked:**
        - frontend tests (125), core tests (567) and app tests under Wine (15) pass;
        - axe is clean on PC, Thermal map and GPU in all six themes, and on the 2-D plan;
        - no overflow at 1440, 800 or 390 px;
        - spinning fans draw 10 to 11 frames a second under reduced motion;
        - with the fans still, it draws one frame per reading (4 in 4 s);
        - leaving the tab or hiding the window removes the canvas and loses its context;
        - correcting the card to two fans redraws it.
      - **Fixed along the way:**
        - thermal colours were lost (Three.js wants `rgb()` with commas);
        - switching views reused a freed canvas;
        - the card form overflowed;
        - the plan drew edge-on fans as discs;
        - the label chips crowd narrow views (they hide under 520 px; the list has the same
          readings).
      - **Bundle.** The main bundle grows 0.9 kB. The tab is a 27 kB chunk and Three.js with
        the scene a 566 kB chunk (142 kB gzipped), both loaded on first visit.
- [x] Field check (MS-7E24, 2026-10-16, test build `vyro-windows-bab8a30`), all passed:
      - The PC view shows your cooler type, RAM sticks, GPU, drives and fans, each where
        expected. Labels match the Sensors tab.
      - The GPU looks like your card, or can be corrected and stays corrected after a restart.
      - Fans spin faster under load. The thermal map turns amber or red near the Health limits
        (a stress test or a benchmark).
      - Task Manager: Clokrix's CPU while the tab spins its fans; the WebView's GPU process memory
        before, while and after the tab (it drops back after leaving it).
      - The 3-D toggle off gives the plan. The defaults above are what you want.
      With P25, P22 and P24 also field-checked, M11 is complete.

### P26 — Remote companion (M12 → 0.5)
On `v2-p26-remote`, stacked on `v2-p23-visual` (it adds a Settings card and a header chip next
to the earlier phases' changes).

Defaults chosen at build (2026-10-15). The owner can change them at the field check:
- **Where it runs: the desktop app, not the service.** V2_PLAN put the server in
  `VyroService`; it is in the app instead. Reasons:
  - The code that reads from the network runs as the signed-in user, never as LocalSystem.
  - Windows' own firewall prompt asks the owner the first time.
  - It works with the in-process engine too.
  - The page is the app's own bundled build.

  The cost: the companion answers only while Clokrix runs. Running in the tray counts.
- **Off by default.** Settings → Remote turns it on, after saying what that means:
  - local network only;
  - not encrypted;
  - Windows will ask about the firewall (allow Private networks only).

  It stays on across restarts until turned off. Turning it off closes the port and every
  connection at once. Paired devices are kept until they expire, so turning it back on needs
  no new pairing. "Sign out all devices" removes them all.
- **Transport: plain HTTP on the local network.** It uses IPv4 on port 8976, which can be
  changed. HTTPS was ruled out because a self-signed certificate puts a warning on every
  phone that the owner would have to click through. The page says "Local network · not
  encrypted". It is read-only: nothing on it changes the PC.
- **Who may connect:**
  - Peers in private ranges (10/8, 172.16/12, 192.168/16, 169.254/16) and this PC (127/8).
    Anyone else is dropped before a byte is read.
  - The Host header must be an IP address, `localhost` or this PC's name. A web page cannot
    reach the companion through DNS rebinding.
  - Sign-ins must come from the page itself (same Origin, JSON body). No CORS.
- **Pairing.** "Pair a device" shows a QR code and an 8-character code (`K7QM-4XPA`, 40
  bits).
  - The code is valid for 5 minutes and for one device. Five wrong tries spend it.
  - The QR code opens `http://<PC address>:8976/#pair=<code>`. The code travels in the URL
    fragment, which the browser does not send with the page request; the page posts it once
    and removes it from the address bar.
  - The device names itself. The name is guessed from its browser and can be edited.
- **Sessions:**
  - A paired device gets a random 256-bit token in an HttpOnly, SameSite=Strict cookie.
    Clokrix keeps only the token's SHA-256 hash, in `remote.json` in the app's local data
    folder (not roamed).
  - Sessions end 30 days after pairing (choices: 1, 7, 30 or 90 days). At most 8 devices.
  - Settings lists each device: its name, when it was paired, when it expires, when it was
    last seen and from which address.
  - "Sign out" ends a session at once and closes its live view within a second.
  - A damaged `remote.json` turns the companion off and is kept as `remote.bad.json`.
- **What it shows:**
  - CPU, GPUs, memory, drives, fans, temperatures and power;
  - FPS while a game is measured;
  - network rates and ping;
  - Health and active alerts.

  It is refreshed every second while open, in the app's theme and temperature unit. Never
  sent: processes, serial numbers, IP or MAC addresses, user or device names, Health notes.
- **Remote alerts.** Active alerts and Health problems head the page and its title. Push
  notifications to a phone are not offered: they need HTTPS and an internet push service.
- **Indicators while on:**
  - a "Remote" chip in the app's header, with the number of devices watching;
  - the tray tooltip says so;
  - Settings shows the address and the Windows firewall's state for Clokrix.

Budget:
- **Off.** No socket and no thread.
- **On, nobody watching.** One thread waiting on the port, using under 1 MB.
- **Watching:**
  - One short-lived thread per connection: at most 32 connections, 8 per address (a browser
    opens up to six at once for the page's files) and 6 live views.
  - Each reading is turned into the page's view once (about 3 kB) and shared by all viewers.
  - While anyone watches, the engine keeps its 1 Hz rate with the window hidden, as the
    overlay does.
- **No service change.** IPC protocol stays 13, and the history is unchanged.
- **Bundle.** The companion is its own page (`remote.html`), under 30 kB gzipped beyond what
  it shares with the app. The Settings card loads on first view, and the main bundle grows
  under 3 kB.
- **Installer.** Grows under 0.3 MB. `httparse` is already in the tree; `qrcodegen` is new.

- [x] Built (2026-10-15, branch `v2-p26-remote`, stacked on `v2-p23-visual`):
      - **Core (`crates/clokrix-core/src/remote/`):**
        - `view` builds the page's view from each snapshot. A test checks that process names,
          drive ids, adapter names, Health notes and drive letters never reach it.
        - `auth` handles pairing codes (5 bits per character from an alphabet without
          look-alikes, compared in constant time) and sessions. It keeps only SHA-256 hashes,
          saves "last seen" at most once a minute, and drops expired devices.
        - `http` reads one request per connection through `httparse`:
          - head at most 8 kB and 32 headers;
          - body at most 4 kB, no chunked uploads;
          - 10 s to send the whole request;
          - every answer carries `nosniff`, `no-referrer` and `DENY`, and CR/LF are stripped
            from header values.
        - `net` checks peers and the Host header and orders this PC's addresses (the default
          route first, link-local last). `firewall` reads Windows Defender Firewall's rules
          for the app; it never writes one.
        - `qr` draws the pairing QR code as an SVG path.
        - `server` routes the page, its files and the API. The live view uses server-sent
          events, and signing a device out ends its live view at once. `stop` closes the
          port and every connection.
        - `examples/companion.rs` serves a built page with simulated readings, for working
          on the page; `pnpm dev` proxies `/api` to it.
      - **App (`src-tauri/src/remote.rs`):**
        - `remote.json` lives in the local app data folder. A damaged one turns the
          companion off and is kept as `remote.bad.json`.
        - Start, stop, port and length changes, pairing and sign-out run off the UI thread.
        - The page comes from the bundled build, never Tauri's `index.html` fallback.
        - A phone watching keeps the 1 Hz rate.
        - The tray tooltip says "remote on".
      - **UI:**
        - `remote.html` is its own Vite entry (`src/remote/`). It covers pairing (the code
          from the QR link, the device's name from its browser), live tiles, temperatures,
          fans, drives, alerts, sign-out, and stale and reconnect states.
        - Settings has a Remote card (loaded on first view): confirm before turning on, the
          addresses, the firewall state, the QR code with a countdown, devices with sign-out,
          and options.
        - A header chip shows while the companion is on and opens the card.
        - Health's limits moved to `src/limits.ts`, so the page does not load the 3-D model's
          code.
      - **Checked:**
        - core tests (607), app tests under Wine (17) and
          frontend tests (132) pass. The companion's server tests also pass under Wine;
          Windows' firewall and address read is checked on CI's Windows runner.
        - End to end in Chromium against the example server: a wrong code is refused with
          the tries left; the QR link fills the code and leaves the address bar clean;
          pairing survives a reload; a spent code is refused; signing out answers 401 after.
        - axe is clean on the pairing and live pages in all six themes at 390 and 1440 px,
          and on the Settings card (midnight 1440, daylight 390), with no overflow.
        - In the browser preview of the Settings card: a bad port is refused, a new port
          changes the addresses, the chip opens the card, and turning off removes the chip.
      - **Fixed along the way:**
        - 4 connections per address was too few: a browser opens six at once for a page's
          files, and the page never started. Now 8 per address and 32 in all.
        - A pairing link opened while the page already showed was ignored.
        - A live view whose device was signed out stayed open until its next heartbeat.
      - **Bundle.** The main bundle grows 1.4 kB gzipped (the second entry moved Svelte's
        runtime into a shared chunk). The phone loads 29 kB gzipped in all; the Settings
        card is a 3.6 kB chunk.
- [x] Field check (MS-7E24 and a phone on the same Wi-Fi, 2026-10-16, test build
      `vyro-windows-bab8a30`), all passed:
      - Settings → Remote → Turn on: Windows asks about the firewall; allow Private. The card
        then says the firewall allows Clokrix, and the header chip shows.
      - Pair a device: scan the QR code with the phone and pair. The tiles update every
        second, in Clokrix's theme and unit, and the chip says "1 watching".
      - Type the code by hand from a second device. Five wrong codes spend it.
      - Sign the phone out in Clokrix: its page goes back to pairing within seconds.
      - Close the window to the tray: the phone keeps updating every second. Turn the
        companion off: the phone shows "Can't reach Clokrix". Turn it back on: the phone
        reconnects without pairing again.
      - From a phone on mobile data (not the Wi-Fi), the address does not answer.
      - Task Manager: Clokrix's memory and CPU with the companion off, on, and with a phone
        watching.
      - The defaults above are what you want: port, 30 days, plain HTTP, the app rather than
        the service.
      M12 is complete; with M11, 0.5 could ship from here (the owner's call).

### P27 — V2 polish & validation (M13 → 1.0)
On `v2-p27-polish`, stacked on `v2-p26-remote`. V2_PLAN asks for:
- a footprint audit;
- an accessibility pass;
- crash recovery;
- V1 → V2 migration testing;
- clean-machine testing;
- control-safety validation on every writable controller;
- anti-cheat notes and docs.

The 1.0 gate (V2_PLAN, roadmap §30):
- control is tested on every writable board, and unsupported hardware is blocked;
- failures restore safe cooling;
- migration keeps V1 data;
- the resource budget holds, and V1 features still work.

Defaults chosen at build (2026-10-16). The owner can change them at the field check:
- **What an upgrade keeps.** Upgrading from any released version (0.1.x, 0.2.0, 0.3.0) keeps:
  - settings;
  - alert rules;
  - fan settings and the profile in force;
  - the history: every tier, Health, alert and fan events, and game sessions;
  - the 0.1/0.2 game log.

  Going back to an older version is not supported for the history: an older Clokrix leaves a
  newer history untouched and runs without one.

  This is checked with files written by each release's own code. Each tag was built in a
  scratch checkout, and a small generator (kept in `crates/clokrix-core/tests/fixtures/gen/`) wrote
  its files. The tests open those files with today's code.
- **Damaged files.** Every file Clokrix keeps follows one rule:
  - Writes go to a temporary file that is then renamed, so a crash or power cut never leaves
    half a file.
  - A file that cannot be read is set aside as `<name>.bad.<ext>` (only the newest is kept),
    the log says so, and defaults are used. The file is never silently overwritten.
  - Settings load one setting at a time, so a bad value resets only that setting.
- **A damaged history database** is set aside as `history.bad.sqlite` and a new one is
  started. A database written by a newer Clokrix is left as it is, and history stays off (as now).
- **Fan control after a crash (a fix found in this audit).** At start, a BIOS state left by a
  crash is written back first, as before. Two cases change:
  - **The write-back fails.** The saved state is now kept and used for every later attempt.
    Before, Clokrix's next capture could overwrite it with the settings Clokrix itself had left on
    the chip, so "BIOS control" would have meant Clokrix's stale speeds.
  - **The file cannot be read.** The allow-listed headers that the chip has under software
    control go to full speed, which is always safe. The file is kept as `fan-restore.bad.json`,
    and the Cooling log says to restart the PC, which gives the BIOS its settings back.

  This is a hardware write, so it ships only after the field check.
- **Accessibility.** The target is WCAG 2.1 AA as axe-core checks it, on:
  - every tab in all six themes, at 1440 and 390 px;
  - the main dialogs;
  - the companion page.

  Every control is reachable by keyboard and shows a focus ring. Reduced motion stops CSS
  animation. It runs in CI as its own job.
- **Footprint.**
  - CI gates the installer (< 20 MB, as before) and now also what each page loads at start
    (scripts and styles, gzipped): the app's window under 125 kB (118.2 kB now) and the
    companion under 32 kB (29.4 kB now).
  - CI also installs Clokrix on its Windows runner and reports the service's memory and CPU. This
    is not gated, because a CI virtual machine has few sensors.
  - The real budget is measured on the owner's PC at the field check.
- **Clean machine.** CI's Windows runner has never had Clokrix installed. CI installs the MSI there
  and checks:
  - the files;
  - the service and its restart-on-failure settings;
  - that the service answers on its pipe and writes history.

  It then uninstalls and checks what is removed and what is kept. The owner repeats this on a
  clean PC or virtual machine, and upgrades from 0.3.0.
- **Control safety.** `docs/control-safety.md` lists each rule, the code that enforces it, its
  tests and the field result on MS-7E24, the only writable board (decision 24).
- **Anti-cheat.** `docs/anti-cheat.md` says what Clokrix does that an anti-cheat can see, and what
  it never does. Compatibility with a given game is a field result, not a promise.
- **Version.** It stays 0.3.0 on this branch. 1.0.0 is set when M13 merges into `main`
  (decision 20; set on `v2-prep-1.0.0`, 2026-10-16).

Budget:
- **No runtime cost.** No new thread, timer or setting. The IPC protocol stays 13 and the
  history schema stays 3.
- **Installer.** Unchanged; the app gains no dependency.
- **CI.**
  - One new parallel job (accessibility, about 5 minutes).
  - About 3 more minutes on the Windows job (install, probe, uninstall).
  - New dev dependencies, not shipped: Playwright and axe-core.

- [x] Built (2026-10-16, branch `v2-p27-polish`, stacked on `v2-p26-remote`):
      - **Migration.**
        - Each released tag (0.1.4, 0.2.0, 0.3.0) was built in a scratch checkout. A generator
          (`crates/clokrix-core/tests/fixtures/gen/`) wrote that release's files with its own
          code: `settings.json`, `alerts.json`, `fan-control.json`, `fan-profile.json`,
          `games.json` and `history.sqlite`. It also wrote `expect.json`: what that release
          itself read back.
        - `tests/migration.rs` opens each set with today's code:
          - the History view's series match on every tier (to the last digit of an average);
          - Health, alert and fan events, game sessions and a replay timeline match;
          - the engine starts on the old folder: rules unchanged, the 0.1/0.2 game log moved
            into the history;
          - the fan controller loads the old settings and the profile in force.
        - The app's tests read each release's `settings.json`. Every setting carries over,
          including 0.1's "not detailed" overlay as Minimal mode.
        - No data loss was found.
      - **Crash recovery.**
        - `clokrix_core::files`: atomic writes (flushed to disk, then renamed) and damaged files
          set aside as `<name>.bad.<ext>`. Settings, alert rules, fan settings and profile,
          the BIOS fan state, the game log, layouts and paired devices all use it.
        - Before, `settings.json` was written in place and a damaged one silently reset every
          setting. Now it is read one setting at a time.
        - A history database that is not a database is set aside and a new one started. A
          newer one is still left untouched.
      - **Fan restore fix (hardware write; field check needed).** A crash's saved BIOS state
        that fails to go back is now kept for every later attempt. Before, the next capture
        could replace it with Clokrix's own leftover speeds. An unreadable one sends the
        software-driven allow-listed headers to full speed and says to restart.
        - Found in a review after the build: if the fan chip also did not answer at start (it
          gets three tries within about 150 ms), nothing went to full speed and nothing was
          recorded. The first capture with control on then saved the leftover speeds as the
          BIOS state. Now nothing is captured or driven until the chip answers, then full
          speed comes first. The damaged file stays until then, so a restart meanwhile tries
          again.
      - **CI.**
        - A new Accessibility job (`pnpm a11y`, 362 checks in about 3 minutes):
          - axe-core on all 17 tabs × 6 themes × 1440 and 390 px;
          - the dashboard editor, an alert rule editor, the fan control confirmation, the
            share card, and the remote card's confirmation and pairing;
          - the companion's pairing and live pages in every theme (its API answered by the
            test);
          - the keyboard: every focusable control shows a focus ring and focus never sticks;
          - reduced motion: no CSS animation runs.
        - The size budget (`scripts/bundle_budget.py`).
        - On the Windows runner: install the MSI, check files, service and recovery actions,
          ask the service with `vyro-probe` (readings, history, its CPU and memory), uninstall,
          and check the service and program files are gone and the history kept.
      - **Found and fixed by the sweep.** The System tab's startup-app table scrolled sideways
        at phone width with no keyboard access (WCAG 2.1.1). Scrolling tables (System,
        SMART, game profiles, sessions) now get a tab stop only while they scroll
        (`src/scrollable.ts`).
      - **Found and fixed by the sweep on CI.** In the Sensors tab, a row with no reading or
        a hidden sensor was dimmed with 50 % opacity, which put its numbers below 4.5:1 in
        every theme (WCAG 1.4.3). The sweep only caught it on CI, where a reading happened to
        be missing. Dimmed rows now use the muted colour. The sweep hides a sensor first, so
        a dimmed row is always checked.
      - **Docs.**
        - `docs/control-safety.md`: every safety rule → code → tests → MS-7E24 result.
        - `docs/anti-cheat.md`: what an anti-cheat sees and what Clokrix never does. FACEIT's
          2025 block of PawnIO's old signature was reported fixed in PawnIO 2.1.0; Clokrix ships
          2.2.0.
        - `docs/footprint.md`: every V2 feature's threads and costs, and the 1.0 measurement
          procedure.
        - `docs/field-check.md`: the field checks of P16 to P27, ordered into sittings for the
          one build that holds them all.
        - README: what 0.4 and 0.5 add, for users (Insights, the score, alerts, Benchmark,
          Diagnostics, themes, the dashboard builder, My PC, Devices, cards, and the phone
          companion with its security model). CONTRIBUTING updated.
        - `docs/anti-cheat.md` now records the owner's Valorant run from P6. The Risks entry
          now has the FACEIT certificate fix reported for PawnIO 2.1.0.
      - **Small polish.** The companion server's threads are now `vyro-companion`. They shared
        the name `vyro-remote` with the app's service-connection thread.
      - **Checked.** Core tests (614 + 3 migration), the service test, app tests under Wine
        (20) and frontend tests (132) pass, and `pnpm a11y` is clean. On CI, the Windows
        clean install (install, probe the service, uninstall) passes.
- [x] Field check (MS-7E24; ideally also a clean Windows PC or virtual machine; 2026-10-16,
      test build `vyro-windows-bab8a30`), all passed on MS-7E24; the clean machine was not done:
      - **Upgrade.** Install this build over 0.3.0 (or 0.2.0) as you use it: settings, alert
        rules, fan settings and profile, History (7 days back), Health and alert logs, game
        sessions and replays are all still there.
      - **Clean machine.** On a PC or virtual machine that never had Clokrix:
        - install, run, and accept PawnIO;
        - the app shows readings within 2 s;
        - uninstall: the service and program files go, and `%ProgramData%\Clokrix` stays.
      - **Damaged files.**
        - Quit Clokrix, put `{` in `%APPDATA%\app.vyro.monitor\settings.json`, start: defaults,
          and `settings.bad.json` is beside it.
        - Put `"temperatureUnit": "k"` in a good file: only the unit resets.
      - **Fan restore after a crash** (fan control on; a hardware write):
        - `taskkill /F /IM vyro-service.exe`: the BIOS curve comes back after the restart
          (as in P12).
        - Then the damaged case. In an administrator prompt, pause the automatic restart
          (`sc failure VyroService reset= 0 actions= ""`) and kill the service again. Replace
          `%ProgramData%\Clokrix\fan-restore.json` with `{` and run `sc start VyroService`.
          Expected:
          - the fans Clokrix drove go to full speed;
          - Cooling says to restart the PC;
          - `fan-restore.bad.json` exists.

          Restart the PC: the BIOS curve is back. Put the restart actions back with
          `sc failure VyroService reset= 86400 actions= restart/5000/restart/5000/restart/60000`
          (reinstalling does it too).
      - **Control-safety matrix.** Confirm every MS-7E24 row of `docs/control-safety.md`
        still holds on this build, including the P18 boost row.
      - **Anti-cheat.** Play the games you have with anti-cheat (at least one each of what you
        own: Easy Anti-Cheat, BattlEye, Vanguard, FACEIT) with Clokrix running, the overlay on
        and fan control on. Fill in the table in `docs/anti-cheat.md`.
      - **Footprint.** Follow "Field measurement for 1.0" in `docs/footprint.md`; the results
        go into the README's Performance table.
      - **V1 features still work.** One pass through every V1 tab: sensors, history, Health,
        alerts and a toast, processes, storage SMART, network and ping, displays, system,
        gaming capture and overlay, tray and updates.
      - **Keyboard and screen reader.** Narrator on two tabs; Tab through Settings and Cooling.
      - **Defaults.** Confirm the defaults above, especially the size budgets and the fan
        full-speed rule.
      The clean-machine install and uninstall are covered by CI's Windows runner on every run,
      without a person watching or a real board. Still to write down from the owner's notes:
      the games in `docs/anti-cheat.md` and the 1.0 footprint figures in the README's
      Performance table. M13 is complete, and with it V2.
- [x] **1.0.0 released** (2026-10-16): M9–M13 in one release (decision 20). `v2` merged into
      `main` (6cc4f8c) after CI passed on both; Release run 38899109384 tagged `v1.0.0` and
      published the 11.3 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`, where copies of 0.3.0 find the update. The footprint figures
      and the anti-cheat table are still to be written down from the owner's notes.

## After 1.0

The owner's notes on 1.0.0 (2026-10-16), nine items: a larger installer is fine; a new look
with animation; use the empty space beside the content; the accent does not change; the tab
strip's sideways scroll; a livelier 3-D PC whose fans all turn; a laptop model on laptops; a
smooth overlay graph; desktop widgets. The owner chose the "Pro dashboard" look (sidebar,
layered cards, soft accent glow, live side rail, calm motion), the three fixes first as 1.0.1
and the rest as 1.1.0, and that fans with no reading turn slowly and say so. Built on the
branch `claude/blissful-knuth-begnu5`, merged into `main` at each release.

### 1.0.1 — accent, overlay graph, fans
- [x] Built (2026-10-16):
      - **Accent.** The theme set the accent correctly, but little showed it: the selected tab
        was grey, and My PC rebuilt its 3-D scene on a theme change only, so its lights kept
        the old accent. Now the selected tab (tint and underline), the logo, every checkbox,
        radio and slider (`accent-color`), links, text selection and a faint line along each
        card's top follow it, and My PC takes its colours from the settings and rebuilds on an
        accent change. The other charts are SVG on the theme's variables and already followed.
        New contrast test: text on the selected tab's tint, every theme and accent.
      - **Overlay graph.** Readings arrive every 0.5–2 s with 15 s of 100 ms points; drawn as
        they came, the line jumped. `src/overlay-graph.ts` lines each update up with the last
        (by the points they share, else by the time between them), plays the points back about
        one update late so they slide in at an even pace, and draws a monotone curve that never
        overshoots a reading. The scale eases to a new step. At most 30 frames a second, only
        while the line moves; with the profile's animation off (Benchmark, Silent) it is drawn
        when readings arrive, as before. This replaces P14's "no animation between readings".
      - **Fans.** A fan turned only with an RPM reading, so without PawnIO (or on a GPU that
        reports none) the model stood still. Fans with no reading now turn slowly
        (0.35 turns a second) and their details say "Speed not reported"; a real 0 RPM stays
        still and says "Stopped (0 RPM)" (decision 27).
- [x] **1.0.1 released** (2026-10-16): CI passed on 262c711 (Linux, Windows, accessibility);
      `main` fast-forwarded to it and Release run 38911862292 tagged `v1.0.1` and published the
      11.3 MB MSI, `latest.json` and checksums here and to `nanu1605/vyro-releases`, whose
      `latest.json` now offers 1.0.1 to installed copies (checksums verified).

### 1.1.0 — the new look, a livelier My PC, a laptop model, desktop widgets
Built in order P28 → P31 on the same branch. Budgets (decision 28): installer < 60 MB; the
window's start bundle < 200 kB gzipped (the companion's stays < 32 kB); the views and the 3-D
scene stay loaded on first use. Footprint as 1.0, plus what P29 and P30 measure for themselves.

#### P28 — the frame and the design system
- [x] Built (2026-10-16):
      - **Navigation.** A sidebar (`components/shell/Sidebar.svelte`) with the views in four
        groups (Overview, Performance, This PC, Clokrix), Lucide icons (`@lucide/svelte`, ISC, one
        file per icon) and a highlight that slides to the chosen view; it folds to a rail of
        icons (remembered) and folds by itself below 1100 px. Still the tabs pattern, vertical,
        with the same `tab-<id>` ids, so links, "last tab" and the accessibility sweep keep
        working (decision 29). The view list lives in `src/nav.ts`.
      - **Top bar.** The view's name and what it is for, the fan control, remote and update chips
        (they were in the header and on the Dashboard), the page-state line along its foot, and
        a search button.
      - **Command palette** (Ctrl+K, loaded on first use): views, settings and Health sections,
        theme and accent, every sensor (opens it in History) and "Return fans to BIOS".
      - **The whole width.** The 72rem cap is gone; on a window 1500 px or wider the Dashboard
        has a live rail (vitals with their last minute, the running game, network and ping, the
        top five processes, Health), which folds away (remembered). Card grids that had a fixed
        minimum shrink with the window (`minmax(min(100%, …), 1fr)`).
      - **Settings** has a section list beside the cards (it follows the scroll), Appearance
        first, and on/off settings as switches (`input.switch` with `role="switch"`).
      - **Look and motion.** Layered cards (an accent edge on top, a soft drop whose colour each
        theme sets, a lift on reading tiles and widgets), segmented controls, a common button
        feel, a view that rises in when chosen, widgets that come in one after another, dialogs
        and toasts that spring in, shimmering loading lines. Durations are tokens that the
        profile's animation level shortens ("calmer") or turns off, as does the system's
        reduced-motion setting; nothing loops while the Dashboard is still.
      - **Overlay colour** "App accent" (`overlay::Accent::App`): the app accent's shade for
        dark backgrounds, since the plate is always dark.
      - Accessibility sweep: also the palette (empty and with results) and the folded sidebar;
        386 checks clean. Start bundle 132.8 kB of 200; the companion 31.9 of 32 (its shared
        Svelte runtime is why the toasts use a CSS animation rather than a Svelte transition).

#### P29 — a 3-D PC that looks real, and a laptop
- [x] Built (2026-10-16):
      - **Laptop or tower.** SMBIOS type 3 (chassis type) → `BoardId.formFactor`, with a
        system battery as the fallback when the firmware says nothing; Settings → My PC → Model
        (Automatic, Desktop, Laptop) for firmware that says wrong. Old files and services read
        as unknown; the P19 fingerprint does not include it, so no "hardware changed".
      - **The laptop** (`pcmodel.buildLaptop`): the lid open at 110° with Clokrix on its screen
        (CPU and GPU temperature, use, memory and a minute of CPU use, redrawn each reading), a
        keyboard deck you can see through ("See inside", remembered), the board with the CPU and
        GPU chips, copper heat pipes to two blower fans and their fins at the back vents,
        memory, drives and the battery. The thermal map, labels, inspector and 2-D plan (from
        above) work as for the tower; there is no separate GPU view.
      - **The tower** (`scene3d.ts`): lit by a room reflected in metal and glass (PMREM),
        ACES tone mapping and a soft bloom on the lights; a full case (panels, a front light
        strip, top vents, feet, PCIe brackets, a PSU shroud with a smoked window, tempered glass);
        a circuit-board texture with slots, I/O cover and power plugs; sleeved cables; a tower
        cooler with copper heat pipes and a lit cap, or an AIO with its hoses; curved, pitched
        fan blades in framed fans with light rings that blur into a disc at speed; graphics
        cards with lit cuts, heat pipes and gold contacts. Two front fans and a rear one are
        always there (decision 27). Everything procedural: no image or model files.
      - **Motion.** RGB drifts around the accent; air flows from the intakes across the board to
        the exhausts ("Airflow", speed from the fans, remembered); "Explode" lifts the parts
        apart; the camera flies in on first view and turns slowly after 8 s untouched; hover
        lights a part and names it; double-click flies to it ("Reset view" back). Warm parts
        glow in their heat colour.
      - **Cost.** 60 frames a second with the profile's full animation, 30 with "calmer" (no
        bloom, drift, fly-in or turning), none with animation off (drawn when a reading or the
        view changes). Only on My PC, only while it shows; the WebGL context is freed on leaving.
        Fin stacks and fan blades are single meshes. The lazy `scene3d` chunk is 162.8 kB
        gzipped (was 141.7).

#### P30 — desktop widgets
- [x] Built (2026-10-16):
      - **What they are.** Up to 8 small windows on the desktop, each showing live readings: a
        gauge (one reading on a dial), a reading (one, large), a graph (one with its last
        minute), a stack (up to six with bars) or a clock (time, date and two readings). Any
        reading the Dashboard has. Each has a size (50–200 %), a background strength, a style
        (the app's card, glass, or solid), a layer ("Behind windows", the default, or "On top")
        and a lock.
      - **The Widgets page** (sidebar, under Clokrix; loaded on first use): a gallery of the five
        kinds with live previews over a bit of wallpaper, "Add", then each widget's readings,
        size, background, style, layer and lock, with its preview beside them; "Show on the
        desktop" and "Lock all" / "Unlock all to arrange". In the browser preview the widgets
        live on the page only.
      - **On the desktop** (`src-tauri/src/widgets.rs`): `widgets.json` (sanitized, atomic, as
        `dashboard.json`); one window per widget, `widget-<id>` loading `index.html#widget=<id>`,
        transparent, frameless, no taskbar button, shown without taking focus, behind or above
        other windows by its layer, sharing the main window's WebView2 process (same browser
        arguments). Unlocked, a widget is dragged by its body; its place is saved once it stops
        moving, and the page's older copy never overrides it. A new widget goes down the right
        edge of the first monitor; a saved place off every connected monitor comes back there.
        Right-click: Lock or Unlock, Edit… (opens the Widgets page), Remove. The windows follow
        the theme, accent and animation level, and come back when Clokrix starts in the tray.
      - **Data.** Each snapshot also goes to the widget windows (`widget-sensors`) while any
        widget shows, and they keep the profile's polling rate with the main window in the tray
        (`Engine::set_widgets`, as the overlay does). Tray: "Desktop widgets" shows or hides them
        all. Their own capability (`capabilities/widgets.json`) allows only listening to events
        and dragging their own window.
      - **Known limit (lifted in 1.1.1).** Windows' Show desktop (Win+D) could hide widgets set
        behind windows until a window was switched to; "On top" kept a widget visible.
      - Accessibility sweep: the Widgets page in every theme at both widths, each kind's window
        and the widget menu; 411 checks clean. The page's chunk is 4.5 kB gzipped; the widget
        window shares the start bundle (139.1 kB of 200). Each widget is one more WebView2 view in
        the same browser process: its memory goes into `docs/footprint.md` at the field check.

#### P31 — polish and 1.1.0
- [x] Built (2026-10-16):
      - Version 1.1.0 (`scripts/set-version.py`).
      - Accessibility sweep at 1920 px as well as 1440 and 390, every view in all six themes,
        with the no-sideways-scroll check at each width: 543 checks clean.
      - README: the status, the new frame (sidebar, Ctrl+K, live rail, motion), the accent's
        reach, My PC's tower and laptop, a Desktop widgets section; "header" is now the top bar.
      - `docs/footprint.md`: the 1.1 rows and what to measure; `docs/field-check-1.1.md`: one
        run sheet for P28–P30 (about two hours), with the defaults to confirm.
- [x] Field check (`docs/field-check-1.1.md`), then the owner's go for the release: passed
      (owner, 2026-10-17, test build `vyro-windows-d48c153`) after the two rounds of fixes
      below; the defaults in the run sheet stand as built.
      - **First pass (owner, 2026-10-16, test build `vyro-windows-123a938`): four problems,
        fixed.**
        1. Widgets added on the Widgets page never appeared.
        2. Hardware and Sensors kept waiting for data.
        3. "Quit Clokrix" in the tray did nothing.

        One cause for all three: `set_widgets` was a synchronous command, so it ran on the main
        thread inside WebView2's message callback. Its window work was run at once there
        (`run_on_main_thread` does that on the main thread), and building a WebView2 window
        inside that callback hangs the main thread on Windows. No answer came to any later
        command, and the tray could not quit. Fix: the widget commands are async, and the
        window work is always queued to the event loop from a thread of its own, as the
        overlay's is.

        4. Scrolling was laggy. Causes:
           - a fixed page background (every scrolled frame repainted the whole window; it
             doubled the repaints in a trace);
           - blurs behind the sticky top bar and sidebar;
           - card hover effects that animated borders and shadows as cards slid under the
             pointer;
           - live bars that animated their width, a layout every frame.

           Fix: the background scrolls with the page, there are no backdrop blurs (the bar is
           98 % opaque), hover lifts are transform-only, and the bars scale instead of resizing.
           In the browser preview's trace, repaints while scrolling fell from 77 to 35 on
           Settings and from 161 to 97 on the Dashboard; the rest is the readouts easing once a
           second.
      - **CI now runs the installed app** (`src-tauri/src/smoke.rs`, armed by `VYRO_SMOKE`):
        through the real IPC, the pages' data commands must answer, a widget saved as the
        Widgets page saves it must open and load, and quitting as the tray does must end the
        process. Any hang fails the run.
      - **Second report (owner, 2026-10-16, test build `vyro-windows-227e896`):** after a small
        window was made full screen, the sidebar's highlight sat a line below the chosen view.
        It was measured once, as the sidebar began to unfold. At that moment the column was
        still narrow and "THIS PC" wrapped onto two lines, so every view below it was measured
        12 px low. Nothing measured it again. Fix: group labels never wrap, and the highlight
        is measured again whenever the list changes size. The accessibility sweep now checks
        it after the sidebar's Expand and after widening a narrow window (549 checks). It
        also waits for the views' and the sidebar's animations to end before each axe run.
        In one CI run axe caught a label mid-fade over the moving highlight, below 4.5:1 for a
        few frames in Midnight; every state at rest passes.
- [x] **1.1.0 released** (2026-10-17): CI passed on d48c153 (Linux, Windows with the smoke
      test, accessibility), the commit the owner checked. `main` fast-forwarded to it, and
      Release run 39000976543 tagged `v1.1.0` and published the 11.4 MB MSI, `latest.json`
      and checksums here and to `nanu1605/vyro-releases`. Its `latest.json` now offers 1.1.0
      to installed copies (checksums verified). The 1.0 and 1.1 footprint figures and the
      anti-cheat table are still to be written down from the owner's notes.

### 1.1.1 — widgets stay in view through Show desktop
The owner's pick after 1.1.0 (2026-10-17): remove P30's known limit, where Show desktop (Win+D)
hid widgets set behind windows (decision 30).
- [x] Built (2026-10-17):
      - **How** (`src-tauri/src/pin.rs`, the way Rainmeter keeps "On desktop" skins):
        - Show desktop lifts the window holding the desktop icons (`SHELLDLL_DefView`'s
          parent: Progman on Windows 11 24H2, a WorkerW before) above every window that is not
          always-on-top.
        - Clokrix keeps a hidden, disabled tool window, the probe, just above the icons' window.
          When the icons' window rises above the probe with the desktop in front, Show desktop
          is on.
        - Widgets behind windows then go on top. They go back under windows when an app comes
          forward (Clokrix's own main window counts as one), or when the desktop drops back (Win+D
          again).
        - Clicking the desktop doesn't lift it, so widgets don't jump over open windows.
          Through Start, the taskbar, task switching or a click on a widget, the state holds.
      - **When it runs:** a foreground-window hook, set only while a widget sits behind
        windows, starts a check at once and six more 100 ms apart (the shell lifts the desktop
        a little after). While the desktop shows, it checks every 100 ms. Nothing polls
        otherwise.
      - **Nothing is put inside Explorer's windows.** A cross-process parent shares input
        between the two, so a busy Clokrix could freeze the desktop.
      - **Layers:** `widgets::stacking` turns the layer and the state into always-on-top or
        always-on-bottom. One flag is cleared before the other is set, because tao keeps an
        always-on-bottom window at the bottom of every move.
      - **CI's smoke test** presses Show desktop through Explorer
        (`IShellDispatch4::ToggleDesktop`) and checks that the widget stays visible and on top.
        Then it brings Clokrix's main window forward, as a click on an app in the taskbar would,
        and checks that the widget goes back. Each failure says what the check saw (desktop
        lifted, what is in front). On a runner with no desktop to show, it reports "skipped" in
        the step summary instead of failing.
        - The first runs found two faults. The widget vanished as it went on top (see "Also
          fixed" below). It also stayed on top after Show desktop was pressed again: the check
          still saw the desktop lifted, and Clokrix's main window, which could have ended it,
          counted as a widget. The probe now sits just above the icons' window, not at the
          bottom of the stack.
      - **Also fixed (from 1.1.0):** switching a widget between "Behind windows" and "On top"
        hid it.
        - Cause: widgets were shown with a bare `ShowWindow`, which tao never hears about. tao
          hides a window it believes hidden whenever its flags change, as a layer switch does.
        - Fix: they are shown through tao (`show()`). They are built unfocused, so tao shows
          them with `SW_SHOWNOACTIVATE`.
        - Found by the first CI run of the Show desktop test: the desktop was detected, and the
          widget vanished as it was put on top.
        - The smoke test now also fails if a new widget takes focus.
      - **Words:** the Widgets page and the README describe the new behaviour. Version 1.1.1.
      - **Not covered:** desktop "peek" (hovering the taskbar's corner) only makes windows
        see-through, and widgets stay where they are. With a wallpaper app that moves the icons
        into its own window, the check may see the desktop as lifted when it isn't. Then
        clicking the desktop can bring widgets over windows until an app is clicked. The field
        check covers the owner's setup.
      - **CI** (run 39008538780 on 8ed55e9): every job is green. On the Windows runner's own
        desktop, the smoke test reports "Show desktop: passed": the widget stayed over the shown
        desktop and went back when the main window came forward. It opened without taking
        focus. The installer is 11.41 MB.
- [x] **Folded into 1.2.0** at the owner's request (2026-10-17): no release or field check of
      its own. Its checks are section 1 of [`docs/field-check-1.2.md`](docs/field-check-1.2.md).

### 1.2.0 — widgets, next round
The owner's pick while 1.1.1 waited for its field check (2026-10-17): widgets that are easier
to live with (decision 31). Built on the same branch after 5536a64. 1.1.1 is folded in, so the
two ship together as one release (the owner's choice).
- [x] Built (2026-10-17):
      - **Snapping** (`src-tauri/src/snap.rs`). A widget is dragged by Windows' move loop, which
        asks the window with `WM_MOVING` where each step goes. A window subclass on each widget
        answers with `snap`:
        - Each axis is handled on its own. The nearest pull within 10 px (logical, at the
          window's DPI) wins: the work area's edges (flush), a neighbour's side 8 px away, or
          a neighbour's edge in line.
        - A neighbour counts only when it is near on the other axis, so a widget across the
          screen never pulls. Shift held: no snapping.
        - The other widgets' rectangles are read once as the drag starts. Outside a drag
          nothing runs, and the place saved after the move is the snapped one.
        - `snap` is pure and unit-tested on every platform.
      - **Click-through.** "Clicks pass through" on the Widgets page (`clickThrough` in
        `widgets.json`, off by default and in older files).
        - While the widget is locked, its window ignores the mouse (tao's
          `set_ignore_cursor_events`, the same call the game overlay uses).
        - Unlocking it on the page, or "Unlock all to arrange", gives the mouse back; the
          switch is greyed while it is unlocked.
      - **Three new kinds:**
        - **Network:** the default route's adapter, download and upload with one graph of
          both.
        - **Game FPS:** the game's name, FPS, 1% low and frame time with an FPS graph; "No game
          running" otherwise.
        - **Top processes:** the five busiest programs by CPU, memory or GPU, one row per name
          with its processes added up (`topProcesses`, tested). The snapshot already lists the
          busiest 25 by each measure every reading, so no new data is read.
        - `sanitize` keeps no readings for the first two and one known ranking for the last.
      - **The Widgets page:** the gallery has eight kinds; the network and game widgets say what
        they show instead of a readings picker; top processes has "Busiest by". The intro
        mentions snapping and Shift.
      - **`windows` features** that `pin.rs` and `snap.rs` use are declared in
        `src-tauri/Cargo.toml` rather than borrowed from tao's and wry's.
      - **CI's smoke test**, after Show desktop:
        - **snap:** plays a drag's messages to the widget window. A step 4 px from the work
          area's corner must come back flush; one 40 px away must come back as it was.
        - **click-through:** locks the widget with clicks passing through, and checks that its
          window takes `WS_EX_TRANSPARENT`; then unlocks it and checks that the style goes.
        - Both are printed with Show desktop in the log and the step summary.
      - **Accessibility sweep:** one widget of each new kind (8, the limit), one of them locked
        with clicks passing through: 555 checks clean. The start bundle is 140.7 kB of 200.
      - Version 1.2.0. `docs/field-check-1.1.1.md` now names its exact test build, since later
        runs carry this work.
- [x] **CI** (run 39012201775 on 019d0a7): every job is green. On the Windows runner the smoke
      test reports "Show desktop: passed; snap: passed; click-through: passed". The installer is
      11.41 MB.
- [x] **Field check 1** (the owner's PC, 2026-10-17, test build `vyro-windows-019d0a7…`) found
      six problems, all fixed:
      1. **Widgets added together overlapped.**
         - Cause: a new widget went down the right edge only 40 px below the last, while
           widgets are 104 to 200 px tall.
         - Fix: `widgets::place` now takes the other widgets' places and puts a new one in the
           first free spot, 8 px under the last. A full column continues to the left. Saved
           places are never moved.
      2. **Snapped widgets stuck, alone or side by side.**
         - Cause (confirmed on Windows by CI's mouse drag, run 39022016985): Windows' move loop
           builds each step from the last answered rectangle plus the mouse's movement.
           Snapping what it proposed carried each snap into the next step, so a slow drag
           stayed within reach and was pulled back every time.
         - Fix: each step is worked out from the pointer, where it grabbed the window
           (`snap::follow`), then snapped. A widget comes away as soon as the pointer is out
           of reach.
         - Tested by modelling the move loop: the old way stays stuck, the new way comes free.
      3. **The 3-D view was small and cut off the top and bottom of the case.**
         - Cause: a 4:3 box capped at 70 % of the window's height gave a short, wide canvas.
           The camera only stepped back for narrow views.
         - Fix: the view fills the window below the bar. Home is fitted to the model's box at
           its explode state for any shape (`camfit.ts`, tested at four aspects). The camera
           follows a resize while it is still at home. Explode and "Reset view" frame again.
      4. **The inside of the case looked white.**
         - Cause: not the glass, as first thought. The case's steel was glossy (roughness 0.42)
           and the PSU shroud's window had a clearcoat. Seen from above or square-on, they
           mirrored the lighting room's ceiling light, which is far brighter than white.
           Screenshots at the owner's angles showed the haze.
         - Fix:
           - The case is matte powder-coat. The shroud's window has no clearcoat.
           - The glass is a faint pane in a dark frame, and is gone under the thermal map.
           - Under the map, parts reflect less of the room, so their colours read.
      5. **Only the top fans turned.**
         - Cause: the board's case-fan headers read 0 RPM (empty, or the fans run from a hub)
           and took the front and rear places as stopped fans. The browser preview's own
           "System Fan 1" did the same.
         - Fix: a header takes a place only once it has turned this session (`spunFans`, a
           set that only grows). Otherwise the generic fans turn slowly with "Speed not
           reported".
      6. **Airflow should look like a wind tunnel's smoke lines.**
         - New `airflow.ts` builds a flow field from the parts:
           - jets in at the front fans;
           - pulls out through the rear fan and the radiator (a radiator shares one pull, so
             about two lines in five leave by the rear fan);
           - a tower cooler's fan pushing through its fins;
           - the card, the AIO block, the RAM and the PSU shroud as obstacles that the air
             slides round.
         - Streamlines are traced from rings over each intake (RK2, 3 mm steps). Each point
           carries how much of the CPU's and the GPU's heat the air has taken up.
         - The scene draws them as camera-facing ribbons in one draw call: faint smoke with
           streaks running at the fans' pace, coloured cool to warm by that exposure times the
           live heat.
         - They are built once per layout; a frame only moves a uniform, which is cheaper than
           the 260 dots before. They show in the PC view and under the thermal map, and fade
           out while exploded.
         - A laptop gets parallel lines through each blower.
         - Tested: lines start at the intakes, never enter a part, mostly leave by an exhaust,
           and only warm.
      - **CI's snap check** had played made-up messages to the window, which could not show
        finding 2. It now drags the widget with the mouse:
        1. Put it on top of every window.
        2. Press it with `SendInput`.
        3. Move 2 px at a time to 5 px from the work area's corner: it must snap flush.
        4. Move on 1 px at a time: it must follow the pointer out.
        5. Release: it must stay put.

        The result says how Windows built the first step after the snap: on the last one
        answered, or from the pointer.
- [x] **CI** (run 39021013011 on f987a61): every job is green. On the Windows runner the smoke
      test reports "Show desktop: passed; snap: passed; click-through: passed": the real mouse
      drag snapped flush and came away with the pointer. The installer is 11.43 MB. That run's
      note on the move loop compared the last step, where both ways give the same place; it now
      compares the first step after the snap.
- [x] **CI** (run 39022016985 on b4748f3): every job is green. The smoke test reports "snap:
      passed (Windows built each step on the last one answered)". That confirms finding 2's
      cause, and that the fix comes away from a snap with a real mouse drag. The app is the
      same as f987a61's.
- [x] **The owner's findings on b4748f3** (2026-10-17, their PC at about 2000 px wide, with two
      GPUs: an RTX 5060 Ti and the Ryzen's AMD graphics):
      1. **The clock widget's readings ran past its edge.**
         - Cause: the two readings sat on one line with nowhere to break. With two GPUs the
           labels gain "(GPU 1)", so the line was about 290 px in a 260 px widget.
         - Fix: one reading a row, the name cut with "…" when long and the value on the right.
           The window is 100 px tall plus 20 a reading, in `widgets::size` and `widgetSize`
           alike.
         - The other kinds got the same care:
           - a network rate from 1000 Mbps shows in Gbps;
           - a dial's long number gets smaller, and its label is cut to fit;
           - a large reading stays on one line.
      2. **The Logical processors bars filled only the left half of their card.**
         - Cause: `auto-fill` kept the empty tracks, so 16 bars took the first 16 of about 30.
         - Fix: `balancedColumns` (`packing.ts`) lays them across the card in even rows, at most
           7rem each and centred. 16 threads on a wide card are one row of 16. The CPU sensors'
           per-core power is split the same way: 8 cores read 4 and 4, not 7 and 1.
      3. **Other cards wasted space.**
         - Cause: each Dashboard row was as tall as its tallest card, and every card stretched
           to it. Two GPUs made the GPU card about 860 px, so CPU sensors (180 px of
           readings), Memory and Power were mostly blank.
         - Fix: the grid's rows are a quarter rem. `pack` (`packing.ts`) gives each widget as
           many rows as it is tall, never fewer than its h asks for, and places it in order
           where it sits highest (`skyline`, tested), so the next card moves up into the room a
           short one leaves.
           - Tiles and gauges keep one height: one-line labels, and the sub line's room kept
             even when empty. A row of them stays in line.
           - The editor packs the same way.
         - The GPU card leaves out what a GPU doesn't report and names it once ("Not reported:
           hotspot, memory temp, …"): the AMD graphics' card drops eight empty lines. Two GPUs
           sit side by side on a wide card.
         - On a wide card, the label and value lists run two or three pairs a row.
         - On the owner's layout the page is 320 px shorter, with no blank card.
      - The browser preview now has the processor's graphics as a second GPU, as the owner's
        PC does. The accessibility sweep checks, on the owner's layout at four widths:
        - text stays inside every widget, including the longest names two GPUs give;
        - no two Dashboard widgets overlap;
        - no card has blank space under its content;
        - the thread bars span their card.

        Run against the old code, these checks report every finding above.
- [x] **CI** (run 39034665063 on 0760929): every job is green, the accessibility sweep with its
      new checks included. On the Windows runner the smoke test reports "Show desktop: passed;
      snap: passed (Windows built each step on the last one answered); click-through: passed".
      The installer is 11.43 MB.
- [x] **The owner's finding on 0760929** (2026-10-17): in narrow Dashboard cards the lists' values
      broke a letter or two a line ("69.3 / °C", "runn / ing", "5. / 4 / 6 / %").
      - Cause: the list (`KV.svelte`) is a two-column grid. Its label column got the longest
        label first, at least 7rem, and the value, which may break anywhere, got what was left:
        about 38 px beside "Effective clock" and 15 px beside "Average CPU (< 1.5%)". A card 3
        columns of 12 wide is about 195 px in a window about 920–1000 px wide. The checks above
        ran where cards were wider, and measured space, not words.
      - Fix: on the Dashboard each pair is its own row. The value sits on the right where it fits
        beside its label, else whole on the next line. The browser decides each row, so nothing
        is measured and changing readings follow.
        - Wide cards set pairs side by side, as many as fit at 13rem or more. This replaces
          finding 3's two or three a row, which left values far from their labels.
        - Everywhere else the lists are unchanged: the Hardware page compares pixel for pixel.
        - Clokrix itself's budget limits keep together when a label wraps ("(< 1.5%)").
      - Checks:
        - every card kind 3 columns wide, at 920 and 1100 px;
        - on that layout and the owner's: text stays inside every card, and no word is split
          across lines unless it is wider than its card.

        Run against the old code, these checks report 57 split words.
- [x] **CI** (run 39040225531 on d7bbf18): every job is green, the accessibility sweep with the
      narrow layout included. On the Windows runner the smoke test reports "Show desktop:
      passed; snap: passed (Windows built each step on the last one answered); click-through:
      passed". The installer is 11.42 MB.
- [x] Field check 2 ([`docs/field-check-1.2.md`](docs/field-check-1.2.md)), then the owner's go
      for the release: passed (owner, 2026-10-17, test build `vyro-windows-d7bbf18`).
- [x] **1.2.0 released** (2026-10-17), with 1.1.1 in it: CI passed on 3442c7b (Linux, Windows
      with the smoke test, accessibility), d7bbf18's code with records only. `main`
      fast-forwarded to it, and Release run 39060120405 tagged `v1.2.0` and published the
      11.4 MB MSI, `latest.json` and checksums here and to `nanu1605/vyro-releases`. Its
      `latest.json` now offers 1.2.0 to installed copies (checksums verified).

### 1.3.0 — devices by name, their batteries and connections; an accent of any colour
The owner's requests after 1.2.0 (2026-10-17), with their choices: two releases (this one, then
the phone app in 1.4), Connect and Disconnect for all Bluetooth devices, and an accent that
auto-adjusts for text. Their devices: Bluetooth audio, a Logitech receiver, a game controller,
another maker's dongle, and a USB condenser microphone.
- [x] Built (2026-10-17):
      - **Names** (the owner: "Settings shows the names, Vyro says Unknown device").
        - Cause, shown by a new Windows test on CI's runner before the fix: 45 of 58 present
          devices lost their name. The device query was asked for unlocalized properties, so
          descriptions came back as unresolved indirect strings (type 25), friendly names came
          back empty, and only plain strings were read. Only 3 containers had a name.
        - Fix: localized queries; an unresolved indirect string gives its fallback text. More
          sources: display names, the name a device reports on its bus (a USB product string)
          and the paired Bluetooth entries Settings lists (two queries filtered by protocol and
          pairing, so nothing searches the network).
        - Order: the device's own name, its paired entry, its bus name, then the most specific
          function name (a Bluetooth device's own node before its services); Windows' generic
          function names are skipped. With nothing at all, the kind ("Mouse"), never "Unknown
          device". The chosen name also decides the kind.
        - The test (`names_match_device_manager`) now holds on every present device: the name
          matches what Configuration Manager gives.
      - **Batteries** (decision 16):
        - Logitech HID++ 2.0 through Unifying, Bolt and Lightspeed receivers, or a device
          connected directly. Each device paired to a receiver gets its own row ("Through USB
          Receiver") with its own name, kind and battery: Unified Battery, Battery Status, or
          Battery Voltage on Solaar's curve. One that answered earlier and sleeps now is listed
          as "Asleep or off". Requests carry Clokrix's software id; replies are read from both of
          the receiver's HID++ collections, since its errors come back as short reports.
        - PlayStation controllers: DualSense and DualShock 4 report their battery in their input
          report over USB; over Bluetooth only once something else (Steam) has switched them to
          the full report. Clokrix never switches it: that breaks some games' input.
        - The standard HID Battery Strength value, from a feature report.
        - Windows' own reading is also taken from the container and the paired entry.
        - XInput slots match their controller by vendor and product (XInput 1.4's capabilities
          by number, as SDL reads them), so two different controllers each get their battery.
        - Batteries say whether they are charging; a low battery on its charger is no warning.
        - `vyro-inventory` lists every HID collection by vendor and product: the line that names
          a dongle whose battery is still missing.
      - **Connect and Disconnect** (decision 33): a button on each paired Bluetooth device.
        - Audio (headphones, earbuds, speakers, also while off): the Bluetooth audio driver's
          one-shot reconnect and disconnect, reached from the device's audio endpoint, as
          Settings does; unelevated, in the app.
        - Any other device: Connect asks Windows to reach it (an uncached service lookup through
          the WinRT Bluetooth API pages it); Disconnect drops its link at the radio
          (`IOCTL_BTH_DISCONNECT_DEVICE`), done by the service. IPC protocol 14:
          `BluetoothDisconnect { id }` with the list's hashed id; the service looks the device up
          again, refuses anything but a paired Bluetooth device and takes one action per device
          every 5 s. No address crosses the pipe.
        - The tab says what became of it from the listings that follow: connected,
          disconnected, came back by itself, or didn't connect ("turn it on, or press a button").
      - **Accent of any colour** (decision 32): a Custom choice with a colour wheel in Settings →
        Appearance (hue and saturation on the wheel, brightness on a slider, a hex field, the
        last six colours; the thumb is a keyboard slider). Dragging previews on the page;
        letting go saves.
        - Fills (gauges, sparklines, desktop widgets' dials, the 3-D view, the logo, the share
          card's ring) show the colour as picked (`--accent-cpu-fill`, `--accent-gpu-fill`).
        - Text in the accent takes a shade of the same hue and chroma, lightened or darkened
          (OKLCH) just to 4.5:1 on every surface of the theme; the picker shows that shade when
          it differs, and warns near amber and red.
        - The GPU colour is the main one turned round the hue circle, away from warning hues; a
          grey keeps the theme's own.
        - Saved as `#rrggbb`; an older version reads it as an unknown name and uses the theme's
          own accent. The overlay's "App" colour takes the custom accent's Midnight shade.
      - **Release workflow**: its installer limit said 20 MB; decision 28 and CI allow 60 MB.
      - Version 1.3.0.
- [x] Checks:
      - Rust: name order, indirect strings, HID++ requests and replies, Unified Battery, Battery
        Status and Voltage (the curve), DualSense and DualShock 4 reports, receiver rows,
        Bluetooth addresses, Connect and Disconnect per device, the action throttle, IPC 14 (its
        wire shape, and a round trip: a malformed id and a second action in a row refused), the
        custom accent in the settings.
      - Windows CI: every device name matches Configuration Manager's; the HID collections are
        described and a battery read ends in time; the installed app lists devices and the
        service refuses to disconnect a device that does not exist (smoke test).
      - Front end: OKLCH and HSV round trips; for 24 hues × 4 chromas × 5 lightnesses (and pure
        red and blue, navy, black, white, pale yellow, grey) on all six themes, the accent text
        reaches 4.5:1 on every surface, text on its tints 7:1, and fills keep the colour picked.
        The accessibility sweep adds navy on Midnight and pale yellow on Daylight on four views,
        with the colour wheel open.
      - Budget: the phone companion's start bundle 32 → 34 kB (it shows the PC's accent, now any
        colour, so it carries the colour maths).
- [x] **CI** (run 39070415024 on 294c5f1): every job green. On the Windows runner every device
      name matches Configuration Manager's, the HID collections are read in time, and the smoke
      test lists devices in 92 ms and has the service refuse a device that does not exist in
      16 ms; Show desktop, snap and click-through pass. The accessibility sweep: 647 checks. The
      installer is 11.48 MB.
- [x] **Field check 1.3** ([`docs/field-check-1.3.md`](docs/field-check-1.3.md)) passed: the
      owner, 2026-10-18, on the 1.4 test build `vyro-windows-d185506` (the PC not reported).
      1.3 is not released on its own: it shipped in 1.4.0 (2026-10-18, decision 35).

### 1.4.0 — the phone app, from anywhere
The owner's request after 1.2.0 (2026-10-17): "a Vyro app for the phone, Android and iOS, to
check the PC from anywhere, whatever network it is on". Their choices: an installable web app (no
app stores), through a Clokrix relay on Cloudflare Workers in their free account, end to end
encrypted (decision 34); built on its own branch, `claude/vyro-1.4`, while 1.3 waits for its
field check; the relay built into releases for everyone, any other relay allowed.
- [x] Built (2026-10-17):
      - **Relay** (`relay/`, its own package and lockfile so the app's jobs never install
        Wrangler):
        - A Worker with one SQLite-backed Durable Object per PC, on the WebSocket Hibernation
          API with no timers: between messages it may sleep and costs nothing; `ping` is
          answered without waking it.
        - The PC connects to `/pc/<room>` (128 random bits), a phone to
          `/phone/<room>/<phone>`. Keys go in `Sec-WebSocket-Protocol`; only their SHA-256 hashes
          are kept. The first PC claims its room; a phone gets in only with a key the PC
          registered. A refused socket is accepted and closed at once with 4403, which a browser
          can read (it cannot read an HTTP refusal); through the hibernation API, since a plain
          accept and close left workerd logging "Network connection lost".
        - The PC's text messages are the only ones the relay reads: the phone list, answered
          with `listed`. Signing a phone out, or a key change, closes its sockets at once
          (4403, 4001). Data frames are opaque: 29 bytes to 64 KiB, `[phone][sealed]` from the
          PC, delivered only to that phone, and back to the PC with the phone named.
        - Limits: 8 phones, 2 sockets each; the PC 100 messages a second (bursts of 200), a
          phone 5 (bursts of 20); a breach closes the socket. A room is forgotten 90 days after
          its PC was last seen.
        - It also serves the phone app, with a strict content policy (`default-src 'none'`,
          sockets only to itself, no frames, no referrer).
      - **Sealing**: each phone's secret gives, through HKDF-SHA256, a key the relay checks and an
        AES-256-GCM key it never has. Frames are bound to the room, the phone and the direction.
        The PC (RustCrypto) and the phone (WebCrypto) are checked against the same vectors,
        which were checked once against OpenSSL.
      - **Pairing**: the link `https://<relay>/#p=1.<room>.<phone>.<secret>` (the part after `#`
        never reaches a server) lasts 10 minutes. The phone's first hello carries a secret of its
        own, which replaces the link's, so the link works once; the phone keeps both until the
        PC confirms. The PC shows a link only once the relay has the phone's key (the end-to-end
        test found a phone that scanned at once refused).
      - **PC** (`clokrix_core::remote::relay`): one thread with tungstenite over rustls and the
        Windows certificate store (rustls, ring and the platform verifier were already in the
        app through the updater); keepalive every 30 s, dead after 75 s, reconnects 1 s to 60 s
        with jitter, 5 minutes after the relay refused the PC's key. Views go only to phones
        with the app open. `remote.json` version 2 keeps the room, the PC's key and the phones,
        the secrets sealed with DPAPI; 1.3 reads it and ignores the relay. Phones watching
        count with the local ones for the reading rate, the tray and the header chip.
      - **Phone app** (`phone.html`, `src/phone/`, `pnpm build:phone` into `relay/public`, never
        in the installer): pairing from the QR code (on iPhone, add to the Home Screen first,
        since it keeps its own storage, then scan in the app: the browser's QR reader or jsQR,
        loaded only then; or paste the link); several PCs, with a list that shows each one's
        state; states for a PC asleep, a phone signed out, an expired code, a relay out of
        reach, an older PC; a service worker keeps the app's files for opening offline; a
        manifest and icons drawn from the app icon (`scripts/phone-icons.mjs`). The readings
        are `src/remote/LiveView.svelte`, now shared with the local companion.
      - **Settings → Remote**: From anywhere (a confirmation that says what the relay sees and
        cannot, the state, Pair a phone with a QR code, Copy link and a countdown, Turn off) and
        On this network (the companion as before); one list of devices, each marked "Anywhere"
        or "This network"; Options: the relay's address, Start over on the relay.
      - **Deploy**: `relay.yml`, by hand, on the owner's go, with `CLOUDFLARE_API_TOKEN` and
        `CLOUDFLARE_ACCOUNT_ID`: Run workflow (GitHub offers it only for a file on the default
        branch, so `relay.yml` was put on `main` on 2026-10-18, ahead of 1.4) or a pushed
        `relay-*` tag; builds carry the variable `VYRO_RELAY_URL`.
      - **Records**: decision 34; [`docs/remote.md`](docs/remote.md) (how it works, what the
        relay sees and does not, the trust points, limits, a relay of one's own); README.
- Defaults: off; a pairing link lasts 10 minutes and works once; a phone stays paired while it is
  used at least once in the chosen days (30 by default; the same choice as the companion); 8
  phones.
- Budget: the phone app's start 40 kB gzipped (31.6 kB as built). The relay on the free plan:
  100,000 requests a day for everyone (WebSocket messages count 20 to 1), and one phone
  watching is about 180 an hour.
- Known limits: networks that block `*.workers.dev` or need a proxy; no alert notifications to
  phones yet; the phone app's code comes from the relay (docs/remote.md, "Trust points").
- [x] Checks:
      - Rust: the vectors; addresses and messages; pairing, its link's single use, sliding
        expiry, at most 8, saving and loading with sealed secrets, a 1.3 file; one connection's
        conversation with test phones (rekeying, info, watch, views, sign-out, frames that do
        not open); the client against a stand-in relay that drops it (it reconnects) and that
        confirms the list.
      - Relay, in workerd through Wrangler's test harness: headers; the first PC claims its
        room, another key is refused, a reconnect replaces the old socket; only registered
        phones get in and hear whether the PC is there; frames reach only their phone;
        signing out and key changes close sockets; text, tiny frames and floods close them.
      - Phone app (vitest): the vectors through WebCrypto; links and the stored PCs; the
        connection with a fake relay (pairing and rekeying, a lost answer, an expired code,
        asleep, signed out, an older PC, an unreachable relay, signing out).
      - End to end (`scripts/relay-e2e.mjs`, also in CI): the relay in workerd, the companion
        example as the PC, the phone app in Chromium: pairs and reads live readings, the same
        link refused on a second phone, no frame between phone and relay readable, the PC list,
        signed out from the PC, a PC gone shows as asleep, axe on every screen at 390 and 1440
        px: 22 checks.
      - The accessibility sweep walks the relay's confirmation, a phone's pairing and the
        options in Settings.
- [x] **CI** (run 39077275048 on 089ce4b): every job green. The relay job tests the relay in
      workerd and runs the end to end (22 checks) with the phone app's screens kept; the
      accessibility sweep: 664 checks; the installed app's smoke test passes (Show desktop,
      snap, click-through). The installer is 11.61 MB (1.3: 11.48 MB; rustls, ring and the
      platform verifier were already in it). The build has no relay address until the
      variable is set.
- [x] **The relay deployed** (Relay run 39099314796, 2026-10-18, from this branch at e94322c,
      for the field check), at its workers.dev address. The owner made the Cloudflare account and
      the two secrets; `relay.yml` went onto `main` (4c48e46, the same file) so that GitHub offers
      Run workflow.
- [x] The owner set the repository variable `VYRO_RELAY_URL` to that address (2026-10-18), so
      CI and release builds carry it; CI's Windows job checks `vyro.exe` holds it. (Its first
      run, 39099591703 on 362c8ac, did not see the variable yet and said "none": the check
      caught it.)
- [x] **The field-check build**: CI run 39100838311 on d185506, every job green; its Windows
      job found the relay's address in `vyro.exe`. `vyro-windows-d185506`, installer 11.61 MB,
      installed-app smoke test passed.
- [x] **Field check 1.4** ([`docs/field-check-1.4.md`](docs/field-check-1.4.md)) passed: the
      owner, 2026-10-18, test build `vyro-windows-d185506` (the PC and phones not reported).
- [x] **Field check 1.3** passed on `vyro-windows-d185506` (the owner, 2026-10-18; 1.3 ships in
      1.4.0, decision 35), and the owner's go for 1.4.0 (2026-10-18).
- [x] **1.4.0 released** (2026-10-18), with 1.3 in it: CI passed on 44dae6d (Linux, Windows with
      the smoke test, the relay and phone app, accessibility), d185506's code with records, the
      Release check of the relay address and a test-only change to the accessibility sweep.
      `main` fast-forwarded to it. Relay run 39103627878 deployed the relay from `main` (the same
      address), and Release run 39103740656 tagged `v1.4.0`, found the relay's address in
      `vyro.exe` and published the 11.6 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`. Its `latest.json` now offers 1.4.0 to installed copies
      (checksums verified).
- [x] **The accessibility sweep on My PC** (test-only): on `main` at 4c48e46 it failed once, on
      My PC in Midnight, with Hardware's label muted and the sidebar's highlight still under it;
      a re-run passed. Its log now says what was still moving when the wait ran out, and showed
      why: on CI, My PC can go seconds without drawing a frame, every animation frozen part way
      (on 44dae6d, the highlight 117 ms into its 160 ms slide after 5 s). Each axe run also waits
      for the highlight to sit on the selected view, waits up to 15 s (56e0ac5, was 5 s), and
      counts a contrast finding only if a second look a second later sees it too. CI run
      39107001793 on 2a0e408 logged My PC still frozen after 15 s (the view's fade-in at 133 of
      its 160 ms), and the sweep passed. If it fails there again, a longer wait is unlikely to
      help: look at what My PC's 3-D view does on CI's software GPU, or sweep most themes with
      the flat 2-D plan and the 3-D view once.
- [x] **The relay client test on `main`** (2026-10-18): CI at the release record (7d74ba5, run
      39105491819) failed it, though it had passed on the same commit on the branch. The client
      sent a phone its first view before counting it as watching, so the test could read 0. Fixed
      in 2a0e408: the phone's effects are applied before the answer is sent (a 50 ms pause made
      the old order fail every time and the new one pass). CI green on `main` (run 39107861636).
      It ships in the next release; the count only sets the reading rate, so 1.4.0's users are
      not affected.

### 1.4.1 — Connect and Disconnect that work, low batteries in sight

The owner, after 1.4.0 (2026-10-18): Connect and Disconnect did nothing on headphones, earbuds
and a speaker, and a device that was disconnected still showed Connected. Asked for at the same
time: a low battery on the Dashboard, with a dot on Devices. Built on `claude/vyro-1.4.1` from
`main` (912d6f5, which has the relay client fix above). The rest of that request is planned as
1.5 (control from the phone: actions, processes, shut down and wake), 1.6 (GPU tuning, NVIDIA
first) and 1.7 (the PC's screen on the phone), each with its own field check.

- [x] **Connected, as Settings shows it.** A paired Bluetooth device's connection came only
      from its device container, and a container without the property counted as connected:
      a speaker that was off showed Connected, offered only Disconnect, and pressing it changed
      nothing to see. Now, in order: the paired entry's `System.Devices.Aep.IsConnected` (what
      Settings shows), else its audio (connected while one of its endpoints is active), else
      the container; nothing said is **Paired**, offering both Connect and Disconnect
      (`devices::bt_state`, `DeviceInfo.state`). A controller XInput has a slot for is
      connected. The hot-plug watch also follows the paired entries, so a device turned off or
      disconnected in Windows changes within seconds.
- [x] **Every audio profile.** Connect and Disconnect for an audio device stopped at the first
      profile that took the request; a headset's other one (stereo or hands-free) stayed
      connected. Now each of its profiles is asked once (`devices::audio_connection`).
- [x] **The answer comes from Windows.** After asking, the app reads the device's connection
      every 500 ms until it shows the change (10 s for Disconnect, 15 s for Connect) and
      answers with what it saw (`devices::settle`); the row's message comes from that, not from
      guesses at later reads. Each click has its own message and timers, and only the newest
      list read is shown. Every step is logged (profiles, refusals, the radio's answer, the
      check), without device addresses.
- [x] **Low battery**, by P22's colours: under 20 %, or XInput's "low", is low; under
      10 %, or "empty", critical; never while charging (`devices::low`, `DeviceInfo.low`). The
      app now reads the device list in the background (`src-tauri/src/device_watch.rs`): 20 s
      after launch, after each hot-plug change and every 5 minutes, and the hot-plug watch
      starts at launch instead of with the Devices tab. A strip on the Dashboard ("Low battery:
      MX Master 3S 17%", and N more) opens Devices, which has a dot (amber, red when critical)
      while any battery is low. The preview shows both.
- [x] **CI green** on 72a2571 (run 39154275785): Linux, Windows with the installed-app smoke
      test, the relay and phone app, accessibility. Test build `vyro-windows-72a2571`. Locally:
      fmt, clippy (Linux and windows-gnu), 666 core tests, 206 frontend tests, the builds, the
      budgets and the accessibility sweep (665 checks).
- [x] **Settings → Remote no longer reads in a loop** (found in 1.7's field check,
      2026-10-19; in every version since P26). Reading the remote status announced a change,
      and Settings → Remote reads the status again on each change: while it showed, the two kept
      each other going, and each later change (Pair, a phone joining or watching) started one
      more round. Every read asks Windows for the network adapters, which goes through its DNS
      Client service: the owner saw that service take 23 % of the CPU on opening Clokrix (it opened
      on Settings), 50 % while pairing and 85 % with the phone paired, and all of it stop when
      the window went to the tray. A read now only reads; the installed-app smoke test calls it
      and fails if it announces a change (and if saving a widget is not heard, so silence means
      something).
- [x] **The Devices tab stayed on "Reading devices…"** (found by the owner on 1.7's build
      3095d4f, 2026-10-19, at the start of this check; the dot on Devices showed, so the
      background reader had read the list). The tab kept only its newest read, and with the
      background reader 1.4.1 started reading on every change: a change during a read threw the
      read away, so changes that kept coming kept the list from ever showing. Separately, the
      Bluetooth battery read (and one HID read) waits on the device with no limit, under a lock
      every later list waits for. Which of the two held the owner's tab is not known (no log
      was taken), so both are fixed: the tab reads one at a time and shows every read
      (`devices.ts` → `oneAtATime`, with a test of changes that keep coming); after a change
      only the background reader reads, at most every 5 s, and the tab shows its list
      (`devices-read`); and each battery read runs on its own thread, the list waiting 5 s for
      it and going on with the last answer (`devices/bounded.rs`, tested with a read that
      hangs). The log now says when a list takes over 2 s, when a battery read is late and
      when changes keep coming for a minute.
- [x] **…and it stayed there while a Bluetooth device was connected** (the owner, 2026-10-19:
      with any Bluetooth device connected the tab stuck; disconnecting it in Windows Settings
      let the list show the wired devices). Windows reports a connected Bluetooth device again
      and again (its container and its paired entry) with nothing changed, and each report
      counted as a change that read the whole list again: on 3095d4f each of those reads threw
      the one before away. The watch queries now keep each device's connection and wake the
      reader only when it changes, or when a device arrives or leaves (`devices/watch.rs`,
      tested). Every part of the list (containers, nodes, paired Bluetooth devices, sound
      devices, XInput and both battery reads) is now read on a thread of its own, all at once:
      the list waits up to 4 s for Windows' parts and 5 s for the battery reads, goes on with a
      late part's last answer, and does not wait again for a part already late
      (`devices/bounded.rs`, tested with reads side by side). The log names any part that takes
      over 2 s or does not answer, and, when changes keep coming, where they come from. The
      owner confirmed it on 1.7's build bbc8120 (2026-10-19): the list shows with Bluetooth
      connected.
- [x] Field check 1.4.1 ([`docs/field-check-1.4.1.md`](docs/field-check-1.4.1.md)): done
      2026-10-19 on 1.7's test build bbc8120 (the owner's choice), every step works.
- [x] **1.4.1 released** (2026-10-19), on the owner's go: CI passed on ea18ffc (Linux, Windows
      with the smoke test, the relay and phone app, accessibility), bbc8120's 1.4.1 code with the
      field check's records. `main` fast-forwarded to it, and Release run 39328531150 tagged
      `v1.4.1`, found the relay's address in `vyro.exe` and published the 11.6 MB MSI,
      `latest.json` and checksums here and to `nanu1605/vyro-releases`. Its `latest.json` now
      offers 1.4.1 to installed copies (checksums verified). The relay was not deployed: 1.4.1's
      phone app is 1.4.0's (only a test changed).

### 1.5.0 — control from the phone: what runs, power, wake

The owner, 2026-10-18: "User can check and run anything that vyro supports remotely", shut the
PC or laptop down from the phone and wake it if possible, and see what runs on it (decision 36).
The PC's screen on the phone is 1.7. Built on `claude/vyro-1.5`, from 1.4.1 (its device states
show on the phone).

- [x] **Protocol 2** (`relay/proto.rs`, `session.rs`): `hello` says the phone's protocol; the
      PC's `info` gives a protocol 2 phone a session, whether it may control the PC, and the
      requests it may make. Every later message carries the session and a count that only goes
      up; the PC drops anything else, so the relay cannot replay a request. `req {id, m, p}` →
      `res {id, ok | err}`, a long answer in `part`s of at most 48 KiB. Unknown messages are
      ignored. Requests run on threads of their own in the app; answers go back through the
      connection's queue. A phone on 1.4's app still sees readings; the 1.5 app still shows a
      1.4 PC's readings.
- [x] **What a phone may ask** (`relay::api`): reading (processes, devices, Health, Insights,
      score, alerts, fans, profiles, benchmark and diagnostics results, PC changes, updates,
      power state) for any paired phone; changing (profile, fans to BIOS, alert rules on/off,
      benchmark start/stop, diagnostics, Bluetooth Connect/Disconnect, end a process, updates,
      shut down, restart, sleep, hibernate, lock, sign out, cancel, wake another PC) only for a
      phone allowed to control the PC. Answered in `src-tauri/src/remote_api.rs` with the same
      work the window's commands do.
- [x] **Permission and record**: Settings → Remote asks, when pairing, whether the phone may
      only look (the default) or also change the PC, and the paired list changes it; the phone
      hears at once. What phones changed (the last 50) shows under "Recent from your phones",
      in `phone-actions.json`.
- [x] **End task** (`clokrix_core::actions::process`), in the Processes view too: Windows' own
      processes, Explorer and Clokrix are never ended; the process is named again just before, so a
      reused number is left alone; one that runs as administrator says so.
- [x] **Power** (`actions::power`): shut down and restart wait 30 s (or now), close apps with
      unsaved work only if asked, and are full shutdowns; sleep, hibernate (when Windows allows
      them), lock, sign out, cancel. The PC shows a notification and a banner with Cancel on
      every view while a shutdown waits.
- [x] **Wake** (`actions::wake`): with "Wake from phone" on, phones are told the PC's wired
      address, sealed (never the LAN page); another Clokrix PC on the same network sends the wake
      packet when the phone asks (from More, or "Wake <PC>" on a PC that is asleep). Settings
      shows the readiness Windows can tell: the wired adapter, its "Wake on Magic Packet", Fast
      Startup, and that the BIOS setting cannot be read.
- [x] **The phone app**: tabs Live, Processes, Devices, Health and More (power, wake, profile,
      fans, benchmark, diagnostics, updates); actions show only to a phone allowed to control
      the PC. Start bundle 33.5 kB gzipped (budget 40 kB); each tab is its own chunk.
- [x] **Tests**: protocol 2 (sessions, counts, replays, permission, unknown requests, parts,
      old phones), stored permission (1.4 files read as "only look"), the request table, the
      protected processes, power requests, wake packets and addresses; the phone's link
      (stamps, requests, parts, refusals, a 1.4 PC); the end-to-end test drives the new tabs,
      a phone that may only look, the owner allowing control, Lock and End task.
- [x] **CI green** on a0f48c6 (run 39156961292): Linux, Windows with the installed-app smoke
      test, the relay and phone app (end-to-end test included), accessibility. Test build
      `vyro-windows-a0f48c6`. Locally: fmt, clippy (Linux and windows-gnu), 681 core tests,
      209 frontend tests, 17 relay tests, the builds, the budgets, the phone app's end-to-end
      test (44 checks) and the accessibility sweep (666 checks).
- [x] **The phone waits its turn instead of being cut off** (found by 1.7's end-to-end test on
      CI, 2026-10-19). The relay closes the connection of a phone that sends more than 20
      messages at once, or more than 5 a second after that. Opening More asks the PC 8 things at
      once, and again when the owner changes what the phone may do, so tabs opened in quick
      succession could pass that: the phone lost its connection, what it had asked failed, and it
      reconnected a second later. The phone now sends a little under the relay's limit (16 at
      once, then 4 a second); later messages wait. A test replays its sends through the relay's
      own rule, and the end-to-end test switches tabs quickly and fails if the relay ever cuts
      the phone off.
- [x] **Long answers always fit the relay's frame** (found testing the relay before its
      release, 2026-10-19). An answer over 48 KiB goes in parts, each a JSON string, where every
      quote and backslash takes two bytes: an answer full of Windows paths or short strings
      (a diagnostics report, a device list) could grow a part past the relay's 64 KiB frame, and
      the relay then dropped the PC, again on every try. Parts are now cut by their written
      size. A test sends answers full of paths, quotes and control characters and checks every
      frame fits. The same testing found nothing else to fix in protocol 2 against the relay:
      the 1.7 phone app works with a 1.4.0, 1.5 and 1.6 PC, and a phone holding the 1.4 app
      gets the new one the first time it opens after the relay is deployed.
- [x] **A room outlives its PC by the full 90 days** (the same testing). The relay counted a
      room's 90 days from when its PC last connected, not from when it last left: a PC that
      stayed connected for more than 90 days could find its room forgotten, and every phone
      signed out, soon after it went away. The relay now notes the time whenever its PC leaves
      or is still there at a check. A test runs the relay with rooms that live 3 s and checks
      that a PC connected past the first check keeps its room a whole life after leaving. The
      relay's tests also gained the frame size limit either way, the PC's rate, and a PC that
      leaves and comes back.
- [x] **My PC: the case's fans show from outside** (1.5 field check, 2026-10-21: the case was
      solid where its fans are, so they showed only through the glass). The front is now a
      frame round perforated steel, the top is perforated over the radiator's place, and the
      back has a round grille at the rear fan; from a little way off the metal reads as
      see-through, as a mesh case does. A test checks that every case and radiator fan the
      model can place sits behind one of these openings.
- [x] **CPU use as this PC's Task Manager shows it; readings go out as soon as they are
      read** (1.5 field check, 2026-10-21: Clokrix's numbers differed from Task Manager's, and the
      gauges lagged it). Windows 11 24H2's update of May 2025 moved Task Manager to the
      standard `% Processor Time` on every page; Clokrix read `% Processor Utility`, what Task
      Manager showed before, which counts a processor boosting above its base clock as busier,
      so on a laptop Clokrix read well above Task Manager. Clokrix now reads the counter this
      build's Task Manager shows: processor time from build 26100, utility before it (a test
      covers the choice; the log names the counter). Each snapshot went out only after every
      provider had read, and the CPU was read first, so the sensor chips, the SMBus, the
      drives, the network and the GPU's libraries all came between the CPU's reading and the
      gauge: memory, CPU and processes are now read last, just before it goes out. A provider
      whose read takes over 250 ms is logged (at most every 5 minutes), to find what else
      holds a reading up. Memory, GPU, disk and network already use Task Manager's own sources
      and sums.
- [x] **What's new** (the owner, 2026-10-21): the first time Clokrix starts after an update, the
      window shows what the new version brings, once ("What's new in Clokrix 1.5", "Got it");
      Settings → Updates and the palette (Ctrl+K → What's new) open it again. Started in the
      tray, a notification says so. The notes are `src/whatsnew.ts`, one entry per version,
      newest first, written for the owner, those for the phone marked; a test fails when the
      version being built has none, so no release goes out without its notes. The version last
      shown is kept in `version.json` beside the settings, not in them (the window saves its
      settings whole and would write over it). Clokrix before 1.5 kept no version, so an update
      from it is told from a new install by its saved settings (settings, dashboard, widgets,
      remote, alert rules) or a WebView or log folder made before this start; a new install
      shows nothing and keeps its version. An update over several versions shows each one's
      notes, the newest open. Tests cover the decision (Rust) and which notes show (TS).
- [x] **CI green** on 286753a (run 39653188894), merged into 1.6 (16d0e44, run 39653229359) and
      1.7 (cbbaddb, run 39654835985), every job each. Test build `vyro-windows-cbbaddb`. Locally:
      fmt, clippy (Linux and windows-gnu), 689 core tests, 214 frontend tests, the builds, the
      bundle budget, the case seen from front, top and back in the preview.
- [x] **CI green** with What's new on a750861 (run 39671633762), merged into 1.6 (76c914b, run
      39671904739) and 1.7 (422e8d0, run 39672234874), every job each. Test build
      `vyro-windows-422e8d0`.
- [x] Field check 1.5 ([`docs/field-check-1.5.md`](docs/field-check-1.5.md)); 1.4.1 released
      first; the owner's go. Then the relay is deployed (`relay.yml`), which serves the new
      phone app. 1.5 shipped in 1.7.0 (2026-10-24) before this check finished, by the owner's
      choice; the check goes on, on the release. **Reported passed** by the owner
      (2026-11-13: "close the old field checks, they all passed"), with no notes or files.

### 1.6.0 — GPU tuning: presets, your own settings, a stability test

The owner, 2026-10-18: overclocking with presets "based on the GPU installed" and custom
settings, tested on an NVIDIA desktop card and a laptop GPU (decision 37). Built on
`claude/vyro-1.6`, from 1.5 (a phone may switch presets).

- [x] **Core** (`clokrix_core::gpu_tune`): settings are a core offset, a memory offset (MHz, as the
      driver counts them) and a power limit (% of the card's default). The driver's ranges decide
      what may change: offsets through NVML's per-P-state calls (driver R555 and later), the
      power limit through its constraints; a setting without a range stays stock. Families:
      Turing, Ampere, Ada, Blackwell, desktop and laptop. Suggested presets per family (Quiet:
      75 % power; Efficient: 85 % and a small core offset; Performance: the highest power limit
      and modest offsets), scaled to the ranges; a suggestion that would come out as stock is
      left out. The owner's presets (16), one preset per profile, validated in Rust.
- [x] **Controller** in the service: writes the preset in force and reads it back every 5 s.
      Stock is the driver's own, so nothing is captured first. Guards: 90 °C edge or 105 °C
      hotspot on two readings in a row → stock until a preset is applied again; values that
      change are written again, three times in two minutes → stock and "another program";
      a write the driver does not keep → stock. A marker (`gpu-tuned.json`) is kept while the
      card runs tuned; at start one left behind means stock first, and a Kernel-Power 41,
      Display 4101, nvlddmkm 153 or a LiveKernelEvent 141/117 report since → "Apply at start"
      off and a notice (a crash during a test leaves it as it was). Stock before sleep, on
      service stop and shutdown; the preset again after waking. Only settings that passed the
      stability test are applied at start. NVML now loads only from System32 or NVIDIA's own
      folder, for the readings too. IPC 15.
- [x] **Stability test** (`gpu_tune::stress`, app side `src-tauri/src/gpu_tune.rs`): rounds of
      FP32 load, the integer hash the CPU checks, the scene, a fixed frame whose hash must match
      the test's first, and a pattern over about 70 % of free video memory (up to 4 GB) checked
      on the GPU, which also measures its bandwidth. Any mistake or a driver reset fails the
      settings. The service holds them on trial; the app renews the trial every 10 s, so it
      ends within 30 s if the app stops. 5 minutes; settings that pass are kept as tested.
- [x] **Find my best** (`gpu_tune::search`): at the highest power limit, the core offset rises
      15 MHz a step (45 s tests) until one fails or +300 MHz, keeps 15 MHz below the last pass;
      then the memory offset 100 MHz a step while its bandwidth does not drop more than 1 %,
      keeps 100 MHz below; then the 5-minute test, one step lower each time it fails (twice at
      most). Saved as "Best for this card", tested. Refused while a game or a benchmark runs or
      Health warns; benchmarks wait for it.
- [x] **Window**: GPU tuning view (Performance group): the card and driver, what runs now, the
      presets with Apply, Test and Copy, Custom sliders within the driver's ranges, Find my best
      with progress and Stop, "Apply at start", a preset per profile, the safety rules and the
      log; a confirmation the first time. A "GPU tuned" chip with Stock in the top bar, "Return
      GPU to stock" in the tray, and the tray's tooltip. The preview simulates an RTX 5060 Ti.
- [x] **Phone** (1.5's control permission): More shows what the card runs and, for a phone
      allowed to change the PC, Stock and the tested presets (`gpu.preset`, `gpu.stock`); custom
      values and tests stay at the PC.
- [x] **Tests**: presets per family and their scaling, validation, tested settings, the
      temperature guard, crash verdicts, drift, the search (climb, slower memory, a result that
      fails the long test, nothing passes), the stability test with a stand-in GPU, the
      controller (apply and read back, return to stock, profiles, heat, another program, a
      failed write, a crash at start, apply at start only when tested, another card's presets,
      trials, sleep), crash events from the logs, IPC 15, the tray tooltip, the window's logic.
      On Windows CI, WARP renders the fixed frame the same twice and keeps the memory pattern.
- [x] **What's new in 1.6** (1.5's What's new, merged in 2026-10-21): GPU tuning, the
      stability test and Find my best, back to stock, and presets from the phone.
- [x] **CI green** on eca77e0 (run 39161727115): Linux, Windows with the installed-app smoke
      test (WARP renders the fixed frame and keeps the memory pattern), the relay and phone app
      with the end-to-end test, accessibility. Test build `vyro-windows-eca77e0`. Locally: fmt,
      clippy (Linux and windows-gnu), 729 core tests, 214 frontend tests, the builds, the
      budgets (the view is its own 6.7 kB chunk) and the accessibility sweep (696 checks).
- [x] Field check 1.6 ([`docs/field-check-1.6.md`](docs/field-check-1.6.md)) on the owner's
      NVIDIA desktop card and a laptop, including whether NVML accepts the offsets on GeForce
      under Windows (if not, NVAPI is the next step); 1.4.1 and 1.5 released first; the owner's
      go. 1.6 shipped in 1.7.0 (2026-10-24) before this check began, by the owner's choice; the
      check goes on, on the release. **Reported passed** by the owner
      (2026-11-13: "close the old field checks, they all passed"), with no notes or files: which
      interface set the desktop card's offsets (NVML, or from 2.3 NVAPI) is not recorded, so
      whether NVML takes offsets on GeForce stays open.

### 1.7.0 — the PC's screen on the phone

The owner, 2026-10-18: "see what is running on the PC from the phone, and use the system
from the phone", directly with a slow fallback (decision 38). Built on `claude/vyro-1.7`, from
1.6, after a spike that showed each part working first.

- [x] **Spike**: str0m 0.24.1 with its `rust-crypto` backend (no OpenSSL; its DTLS certificate
      comes from `aws-lc-rs`, a C library that builds on CI's MSVC runner with no extra tools),
      on one UDP socket at the PC's main address with the public one STUN reports. A loopback
      test plays a phone: it connects, receives H.264 and sends input back, also when its offer
      hides its address behind an mDNS name, as browsers do. On Windows CI: Windows' own H.264
      encoder (constrained baseline, low latency, a keyframe when asked, SPS and PPS with every
      keyframe), Desktop Duplication, input as `SendInput`, JPEG through WIC.
- [x] **Permission**: Screen, per phone, apart from control and off until the owner allows it in
      Settings → Remote's paired list; the phone's `info` says so at once. `screen.monitors`,
      `screen.start`, `screen.stop`, `screen.slow` and `screen.input` need it (`relay::api`).
      Taking it back, signing the phone out, or turning the relay off ends its session.
- [x] **The PC's session** (`src-tauri/src/screen.rs`): one phone at a time. The phone's offer
      in, the answer out; the monitor scaled to 1280×720 at most, 30 frames a second, 2.5 Mbit/s,
      and again once a second when still; notes to the phone over the data channel (its size,
      "secure screen", why it ended). Input lands on the monitor shown. A banner with "Stop
      sharing" on every view, "Stop sharing the screen with …" in the tray, a notification at
      the start, the start and end in Settings → Remote's record. It ends after 10 minutes with
      no input and the phone not showing it (the phone says it is there every 30 s while it
      does); "Lock this PC when a phone's session ends" is an option. Nothing captures without a
      session (for the phone; ambient lighting, 2.6, captures while the owner has it on). Media
      Foundation is looked up in System32 when a session starts, so Clokrix still
      starts on a Windows "N" edition without the Media Feature Pack (only the direct view is
      missing there, and the phone uses the slow view).
- [x] **The slow view**: if the phone has no direct path in 15 s, or plays no H.264, it asks for
      one picture at a time through the relay: JPEG at most 960×600, at most 2 a second, only
      when the screen changed; input in batches. 20 minutes a day per PC, counted on the PC
      (`screen.json`). The relay counts what each PC sends its phones in a day (1 GB, far above a
      day of readings) and drops the rest, telling the phones once.
- [x] **Phone** (Screen tab, its own chunk): the PC's screen, tap to click, hold for a right
      click, drag, two fingers to scroll, pinch to zoom here, a pointer dot; a key bar with Ctrl,
      Alt, Shift and Win held until the next key (so held Ctrl and "c" is Ctrl+C), a box to type
      into, a choice of monitor; connecting, live, slow view, secure screen and ended states.
      Hidden for a PC whose Clokrix has no screen; says how to allow it for a phone that may not.
- [x] **Tests**: STUN, input messages and their checks, positions across monitors, the frame
      helpers, the loopback session (also with a hidden address), the Screen permission (kept,
      off by default, separate from control, refused without it), the idle rule, the slow
      view's daily minutes, the notes; on Windows the encoder, capture and JPEG; the phone's
      gestures, typing and batching, and its "allowance used up"; the relay's daily allowance
      in its rules and in the running relay. End to end: the Screen tab asks for the permission,
      the slow view shows the example PC's picture and a tap reaches it as a click, Stop ends
      it; with Google Chrome (CI's runner), a direct session connects on the runner and a tap
      arrives as input. Accessibility: the Screen tab's states, and the banner. CI's
      installed-app test caught a hang at start (the screen status took one lock twice); a test
      now fails within seconds if it hangs.
- [x] **What's new in 1.7** (1.5's What's new, merged in 2026-10-21): the PC's screen on the
      phone and the slow view; the rest of 1.7's notes come with the owner's requests of
      2026-10-21 below.
- [x] **CI green** on e0e76b5 (run 39191304470): Linux, Windows with the installed-app smoke
      test and the screen tests on the runner's desktop (it captured 1024×768, encoded 26
      pictures with 2 keyframes, and made a 3.9 kB JPEG), the relay and phone app with the end
      to end test, accessibility. Test build `vyro-windows-e0e76b5`; its archive grew from
      29.2 MB (1.6) to 36.1 MB, as `vyro.exe` and the installer each carry the WebRTC code, and
      the installer stays inside the 60 MB budget. Locally: fmt, clippy (Linux and windows-gnu),
      747 core tests, 48 app tests, 228 frontend tests, 20 relay tests, the builds, the budgets
      (the Screen tab is its own 6 kB chunk; the phone app's start stays at 33.8 kB), the end to
      end test (56 checks) and the accessibility sweep (703 checks).
- [x] **The slow view stays on** (2026-10-19). After 1.4.1's fix was merged here, the end to end
      test failed twice on CI: just as the slow view started, the phone lost its connection and
      the session ended. The test now says, when that step fails, what the phone showed, how its
      connection closed and what it had sent before, and that found it here: the relay had cut
      the phone off for sending too fast (close 1008, "Too many messages"), as the tabs opened
      before it had asked for a lot at once. 1.5's fix, merged here, has the phone wait its turn.
      It covers the slow view as well: its pictures (2 a second) and a drag's input (up to 3 a
      second) are more than the relay takes (5 a second), so a long drag would have been cut off
      after about a minute.
- [x] **Testing the relay before its release** (2026-10-19). Its tests, a deploy dry run (the
      Worker 14 KiB, the phone app 428 KiB), edge cases against it run locally, the 1.7 phone
      app against a 1.4.0, 1.5, 1.6 and 1.7 PC (each shows what that PC offers; with 1.4.0, live
      readings, view only), and a phone holding the 1.4 app opening it after the relay is
      deployed (the new app the first time, the old files deleted, the new ones opening
      offline). Found and fixed: on 1.5, long answers that grew past the relay's frame and a
      room forgotten too soon (both merged here); here, a phone that connected after the day's
      allowance ran out was never told, and its requests waited for an answer that could not
      come: the relay now tells each phone once a day, the first time something for it is held
      back. Left for the field check: run locally, the relay's closes reach a browser about 2 s
      late (the local server's, not the relay's code); on the real relay, signing a phone out
      on the PC should show on the phone at once.
- [x] **The relay deployed from this branch** (603270c, 2026-10-19, at the owner's go; Actions
      run 39227795520), so phones get the 1.7 app for the field checks. It works with a 1.4.0
      PC (view only) and with 1.5 and 1.6, so the 1.5 and 1.6 field checks need no deploy of
      their own. Deployed again at 7207f8f (2026-10-19, at the owner's go; Actions run
      39243700043), so the phone app has the screen fixes below: "Reconnecting…", asking for a
      whole picture when it stops, and the "Receiving…" line.
- [x] **Field result: the CPU while pairing** (2026-10-19). On the test build of 603270c the
      owner saw Clokrix and Windows' DNS Client stay low while pairing and with a phone paired
      (1.4.1's fix to Settings → Remote, merged here); an earlier 1.7 build had shown 60 %.
- [x] **The screen shows on the phone** (field check, 2026-10-19: on Android the PC's screen
      showed for a second, blurred, then went black; on the iPhone it stayed black). No test had
      ever played the PC's video: the example PC sent none, and the loopback test sent stand-in
      bytes. Played for real (str0m and an H.264 encoder into Google Chrome), the causes showed:
      - Windows' encoder held about four pictures before giving one out (CI printed 26 out for
        30 in): its low-latency setting was made after its formats, where it does not count.
        A still screen was fed one picture a second, so the keyframe the phone waited for came
        out four seconds late, and every change after it lagged as much. The setting now comes
        first (CI: none held back), and the picture goes on at full rate for a second after any
        change or keyframe, so any encoder gives out what it holds and refines a still picture,
        then once a second.
      - Right after connecting, the first pictures out were ones made before the phone was
        there, which build on pictures it never got: it could decode nothing (an iPhone stops
        there). Nothing is sent now until a keyframe, after connecting and after any picture is
        lost; a full queue no longer drops one silently but asks for a keyframe.
      - Every picture out of one call took that moment's time, so two could share one. Each
        now keeps its own picture's time.
      - Text was blurred: the monitor was sent at 1280×720, picking one pixel in three. A 1080p
        monitor now goes as it is (5 Mbit/s); larger ones are scaled by averaging the pixels.
      - A moment's loss of the connection ended the session at once; it now has 10 s to come
        back, and the phone says "Reconnecting…". A phone whose picture stops for 3 s asks for
        a whole one, and it shows what arrives ("Receiving 1920×1080, 30 pictures a second").
      Tests: the producer is no longer Windows-only, so tests drive it with a test screen and an
      encoder that holds four pictures back, as Windows' does: the phone's first picture is a
      keyframe (it was a P picture), and a still screen's keyframe arrives within a second (it
      took 3.3 s). The example PC now sends real H.264 through the same producer (OpenH264, a
      tests-only stand-in for Windows' encoder), and the end-to-end test checks the phone app
      decodes it, that the picture is not blank, and that a still screen keeps arriving. On
      CI's Windows runner, `scripts/screen-check.mjs` plays the app's own capture and Windows'
      encoder in the runner's Chrome: the first picture (a keyframe) 0.4 s after connecting,
      the screen as it was (not blank), a still screen once a second, a keyframe when asked.
- [x] **Still black on both phones**: cause found, HDR (below); fixed in test build c87dd2d and
      confirmed on the owner's PC, the screen shows on both phones (with the relay deployed from
      60eda87, run 39265388166) (field check, 2026-10-19, test build 7207f8f): Android and
      iPhone both showed "Receiving 1920×1080, 30 pictures a second" over a black picture, from
      a 2560×1440 main monitor (a second one at 3840×2160). The phones decode, so the video
      arrives; what it holds, or how the page draws it, is the question. Ruled out so far:
      - the scaling and Windows' encoder: CI's Windows runner now sends a moving 2560×1440 test
        screen through Windows' encoder, scaled to 1920×1080 as the app does, into Chrome: the
        picture decodes, not blank (`scripts/screen-check.mjs --test`); the same on Linux with
        OpenH264;
      - the H.264 itself: CI prints each picture's headers. Windows' encoder gives each picture
        out whole (a delimiter, SPS, PPS, two SEI, then four slices of 17 macroblock rows):
        constrained baseline, level 4.0, one reference picture, POC type 2, cropped to 1080
        lines. Nothing a phone's hardware decoder refuses, and the phones did decode it;
      - capture at 1080p: the runner's desktop is now set to the largest size it offers
        (1920×1080, `scripts/ci-display.ps1`) for the checks; it is captured and plays in Chrome
        (brightness 120, varying 63).
      Not testable on CI: a real GPU's capture (the runner has none) and phones' hardware
      decoding and drawing. So the next test build says where the picture goes black:
      - every 2 s the PC tells the phone what it sent: its screen's size and the size sent, new
        and sent pictures a second, Mbit/s, keyframes, **how bright the picture it took is**,
        and how many whole pictures the phone asked for; the app's log keeps the first few and
        one every half minute, and what Windows hands over for the screen (size, pixel format,
        rotation, video or system memory). A pixel format other than 8-bit BGRA ended the
        session with a reason rather than sending noise (which is how the cause was found);
      - the phone reads how bright the picture it decodes is, and under "Receiving…" (tap it)
        shows both; when the picture is black it says whether the PC's own picture was black
        (the trouble is on the PC) or the PC sent a picture that comes out black on the phone.
      And one likely cause is handled already: Desktop Duplication hands over pictures of
      nothing but zeros on some PCs (reported with NVIDIA on Windows 11), which the conversion
      turns into exactly this black (not the green of broken video). A picture that is all
      zeros on a grid across it, and stays so for a second, is now taken again through GDI, as
      Chrome falls back to it; if GDI sees the screen, the rest of the session goes through GDI and the log and the phone's
      details say "through GDI". CI's runner captures its desktop through GDI too.
      **Found** (field check on aacf437, the same day): the session ended at once with "the
      screen's pixel format (10) cannot be read". Format 10 is 16-bit float: the main monitor
      runs with HDR on, and Desktop Duplication hands over the desktop as Windows composes it,
      in linear scRGB (1.0 is 80 nits, SDR white at the display's SDR white level). Read as
      8-bit, as every build before did, those bytes went out as the black both phones showed.
      Now a compute shader on the duplication's device converts each picture to 8-bit sRGB
      (`screen/hdr.rs`): SDR white, from DisplayConfig's SDR white level (200 nits when Windows
      does not say), becomes 255, and brighter highlights are clipped; the PC's line reads
      "through Desktop Duplication (HDR)". A picture in any other format, or one the shader
      cannot convert, moves the session to GDI rather than ending it. CI converts a known HDR
      picture through the shader on WARP and checks each colour, the byte order and the
      clipping; a real HDR desktop is the field check's.
- [x] **The delay grew on mobile data** (field check, 2026-10-19, c87dd2d; on Wi-Fi a delay of
      milliseconds and 10 % CPU at most): the video went out at a fixed 5 Mbit/s whatever the
      connection carried, so a slower link queued it up and the picture fell behind. Now it
      follows the connection: the phone's browser reports how the video arrives
      (transport-wide congestion control), str0m estimates what the connection carries (Google
      Congestion Control) and paces the packets, and the producer encodes at 85 % of it
      (`screen/producer.rs` → `Adapt`): within a step the bit rate follows every half second
      (Windows' encoder takes a new rate without a keyframe), and below 2 Mbit/s fewer, smaller
      pictures that stay sharp (720p, then 720p at 15 a second below 1 Mbit/s, then 540p at 10
      below 500 kbit/s, never under 300 kbit/s); a smaller step at once, a larger one after 5 s.
      The phone's details add "of the N the connection carries". A test sends the screen
      through an 800 kbit/s link holding half a second of packets: packets wait about 270 ms
      at first and about 20 ms after 12 s, and the pictures keep coming; with the estimate off
      they wait about 490 ms and two pictures arrive in 16 s; on CI's Windows runner it passes
      too. On the same runner Windows' encoder, fed noise, sends less than half as much after
      its rate drops from 2.5 to 0.5 Mbit/s mid-stream, with no keyframe (CI run 39272496314,
      3095d4f). The relay serves the phone app with that line since the owner's go (deployed
      from 2e42a83, run 39298073589). The owner, 2026-10-19, on 3095d4f with that relay, on
      both phones over the direct path: "mobile data works now, lag stays low".
- [x] **The owner's requests of 2026-10-21**, for 1.7 (What's new went into 1.5): "a full UI and
      UX redesign to the mobile app … some animations … user friendly … 'Powered by Jainav
      Infotech Pvt Ltd' at the bottom … no horizontal scrolling", "no option to make the screen
      fullscreen", "when on mobile data … select HD or SD", and "not able to send audio notes from
      my phone … on WhatsApp web … nothing was recorded".
- [x] **The phone app redesigned**: an app bar with the PC's name (it opens the list of PCs and
      their states) and the connection; five tabs at the foot within the thumb's reach (Live,
      Processes, Screen, Health, More; Devices moved into More, which shows a dot for a low
      battery); confirmations in sheets that rise from below; toasts for results; cards that come
      in one after another, views that slide in the direction of travel, a tab marker that
      slides, buttons that give a little when pressed, a shimmer while a list loads; none of it
      with reduced motion. "Powered by Jainav Infotech Pvt Ltd" closes every screen, the
      pairing, home and offline ones too, and the Wi-Fi companion page. Nothing scrolls
      sideways: the end-to-end test checks every tab, sheet and state at 320, 360 and 430 px, in
      both themes. The phone app's start grew from 33.8 to 42.2 kB with the shell (every screen
      still loads when opened); its budget goes from 40 to 44 kB.
- [x] **Full screen**: the Screen tab's toolbar (Full, HD/SD, Keys, Paste, Clip, Mic, Stop).
      Full fills the phone with the PC's screen, turned sideways for a wide one where the
      browser allows it (Android); on iPhone the picture fills the app's window and the bars
      go. Over the picture the controls hide after 3 s; a corner button brings them back, as a
      tap on the picture is a click on the PC. Back or Esc leave it.
- [x] **HD or SD**: SD sends at most 960×540, 15 pictures a second and 1 Mbit/s (about 7 MB a
      minute at most, HD up to 35), the slow view 640×400 at a lower JPEG quality. On mobile
      data (Android says so; iPhone does not) the phone asks before it starts, and remembers
      the answer; a change to mobile data mid-session offers SD, over the picture in full
      screen. The toolbar switches at once: the PC rebuilds its pace for the new ceiling
      (`{t: "quality"}` over the data channel) and takes the screen again at the new size, so
      a still screen changes too (a review found the first cut went on at the old size until
      something on the PC moved, and the slow view likewise; in full screen the offer, a
      dropped connection and errors could not be seen). The phone's details say how much the
      session used.
- [x] **Voice clips** (decision 39): the Clip tool records on the phone (16 kHz mono, up to
      5 minutes direct, 1 minute through the relay) and sends it: over its own data channel, or
      through the relay a piece a request (`screen.clip`). The PC keeps it in `Phone clips` as
      AAC (Media Foundation's own encoder, WAV without one), puts it on the clipboard as a file,
      records it and says so; the phone offers Paste (Ctrl+V on the PC). CI on Windows encodes a
      tone, round-trips the clipboard, and pastes a clip into the runner's Chrome or Edge,
      which must receive it as a file of its name and size (`scripts/clip-check.mjs`).
- [x] **The phone as the PC's microphone** (decision 39): the Mic tool (direct connection
      only) sends 20 ms frames on a data channel that never resends; the PC plays them through a
      80 ms jitter buffer into the cable it finds, makes the cable's recording side the default
      microphone while it plays (Settings → Remote → Screen, on by default) and puts the
      defaults back after; it stops when the phone turns it off (its channel closes) or after
      10 s with no frames, so a stall on mobile data plays silence and a voice note being
      recorded keeps the cable rather than switching to the PC's own microphone and back (a
      review found the first cut gave up after 1.5 s). Settings shows the cable found,
      or how to install VB-CABLE; the phone says what the PC hears it as, and without a cable
      offers a clip instead. The banner says when the phone's microphone is on.
- [x] **The relay's page policy**: it refused the microphone (`microphone=()`), so the phone
      could not record at all; it now allows the page itself, and the audio worklet is a file
      of the app's own (the policy runs no `blob:` or `data:` script). The relay deployed from
      this branch at 3d80a68 (2026-10-23, at the owner's go; Actions run 39946326727, its tests
      first), so phones get the new app, its microphone and the redesign the next time they
      open it.
- [x] **CI green** on 78ab9ea (run 39940388920), every job. On the Windows runner a 1 s tone
      encodes to a 13 kB AAC file, the clipboard holds the file put there, and a clip pasted
      with Ctrl+V (as the phone's Paste key sends it) reaches the runner's browser as a file of
      its own name and size, `audio/x-m4a`: the way a chat takes it. The end-to-end test (119
      checks) sends a clip through the relay and, in CI's Chrome, the phone's microphone and a
      clip over the direct connection. The first run (87206bb) failed two older tests that gave
      a background worker a fixed time (the GPU settings at start, the fan worker's first write
      after saving the BIOS state), on a runner busier with the voice tests; they now wait for
      the worker. Test build `vyro-windows-78ab9ea` (36.4 MB archive). Locally: fmt, clippy
      (Linux and windows-gnu), 772 core and 55 app tests, 252 front-end tests, the builds, the
      budgets (phone 42.2 of 44 kB), 24 relay tests, the accessibility sweep (710 checks).
- [x] **CI green again** on 68d0d6c (run 39952173968), every job, with the microphone ending at
      once when the phone turns it off (the end-to-end test, 120 checks, checks it in CI's
      Chrome) and riding out a stalled link. The run before it (55e93f1) failed the service's
      own test, which took the first reading the app got and expected CPU use in it; CPU use
      needs two samples, and on a busy runner the first reading can come before the second. It
      now waits up to 10 s for a reading with CPU use; the same test was on 1.5 and 1.6, so the
      fix went in on 1.5 (428d5c6) and merged forward (both CI green). The phone app did not
      change, so the relay deployed from 3d80a68 serves it. Test build `vyro-windows-68d0d6c`.
- [x] **CI green** on 688110f (run 39965523307), every job, with HD/SD taking effect on a still
      screen (a producer test makes the SD and HD encoders on one; on the Windows runner a
      capture asked again gives its still screen once more) and, in full screen, the SD offer
      over the picture (the end-to-end test, 124 checks, moves a full-screen session onto
      mobile data and switches). Test build `vyro-windows-688110f`.
- [x] **The relay deployed again** from this branch at a9c603f (2026-10-23, at the owner's go;
      Actions run 39972847059, its tests first), so phones get the SD offer in full screen the
      next time they open the app.
- [x] **The phone app against older PCs, redesigned** (2026-10-23, the companion example of
      each branch on a local relay): with PCs on 1.4.1 (the version released), 1.5, 1.6 and
      1.7 it pairs and reads, shows the tabs each one offers (none on 1.4.1, readings only),
      fits at 320 and 390 px with the footer on every screen and the list of PCs, and shows a
      PC that went away as asleep. One thing was wrong: the phone's What's new told a phone
      whose PC is still on 1.4.1 "What's new in Clokrix 1.7" (the PC's screen, HD/SD, voice),
      which that PC cannot do yet. It now tells only what the open PC's Clokrix has, and the rest
      once the PC is updated (a unit test with older PCs; the end-to-end test shows it once to
      a phone that used an older app, and not again). CI green on 263354e (run 40002227086),
      every job, the end-to-end test at 129 checks. The PC's test build stays
      `vyro-windows-688110f` (the PC app's only change since is this list of notes).
- [x] **The relay deployed again** from this branch at dac433f (2026-10-24, at the owner's go;
      Actions run 40094510901, its tests first), so phones get the What's new that tells only
      what the open PC's Clokrix has the next time they open the app.
- [x] **The default microphone put back after a crash, at sign-in** (2026-10-24, a review of
      the phone's voice on the PC): the restore at the next start read Windows' defaults, and a
      failed read looked like the owner having chosen other microphones, so the restore was
      forgotten and the cable stayed the default. A failed read now keeps it for the next start,
      and the restore at start waits up to a minute for Windows' sound. CI green on ab4e97a
      (run 40095785073), every job; test build `vyro-windows-ab4e97a`.
- [x] **The phone lets its microphone go** (2026-10-24, the same review): it takes a moment to
      start, and Record tapped twice started two recordings, one never stopped (the phone kept
      its microphone, and both fed the clip); a clip sheet closed as it started went on
      recording unseen and at the time limit sent what it heard; Mic tapped twice opened a
      second channel. A second tap now starts nothing more, and a recording that starts after
      Cancel or a close stops at once. The end-to-end test taps Record twice and closes the
      sheet as it starts, on the slow view and direct, and sees every microphone let go, and
      taps Mic twice for one channel. CI green on 3965b62 (run 40097775619), every job, the
      end-to-end test at 134 checks. The PC's test build stays `vyro-windows-ab4e97a`.
- [x] **The relay deployed again** from this branch at 3965b62 (2026-10-24, at the owner's go;
      Actions run 40100373259, its tests first), so phones get the microphone fix the next time
      they open the app.
- Administrator prompts stay unseen in 1.7, by the owner's choice (field check, 2026-10-19:
  the phone shows its secure-screen line, as designed). Seeing and answering them would need
  the service to capture and type on the secure desktop as SYSTEM, behind its own permission;
  an idea for after 1.7, not planned.
- [x] Field check 1.7 ([`docs/field-check-1.7.md`](docs/field-check-1.7.md)): Android Chrome and
      iPhone Safari, on Wi-Fi and mobile data; latency and the PC's CPU; the secure screen, an
      administrator window, two monitors, the slow view, the idle end; 1.4.1 to 1.6 released first;
      the owner's go. Done by the owner on 2026-10-19 (3095d4f, relay from 2e42a83), every check
      working except the slow view, not tried (both phones found a direct path; CI's end-to-end test
      covers it). Steps 8–12 (the owner's requests of 2026-10-21) not done when 1.7.0 shipped; the
      check goes on, on the release. The rest, steps 8–12 and the slow view among it, **reported
      passed** by the owner (2026-11-13: "close the old field checks, they all passed").
- [x] **1.7.0 released** (2026-10-24), with 1.5 and 1.6 in it, on the owner's go given before
      the field checks finished (1.5 in progress, 1.6 not begun, 1.7's steps 8–12 to do), by the
      owner's choice: CI passed on 54b85c0 (run 40100528867; Linux, Windows with the smoke test,
      the relay and phone app, accessibility), test build `vyro-windows-ab4e97a`'s PC code with
      the phone's microphone fix (3965b62) and records. `main` fast-forwarded to it from 1.4.1,
      and Release run 40138330608 tagged `v1.7.0`, found the relay's address in `vyro.exe` and
      published the 13.4 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`, so installed copies are offered 1.7.0, and once it is in, What's
      new shows 1.7 (not 1.6 and 1.5 as first written here: found after the release, see 1.7.1;
      Settings → Updates → What's new lists all three). 1.5.0 and 1.6.0 are not released on
      their own. The relay was not deployed again: since run 40100373259 it serves 3965b62's
      phone app and relay, which are this commit's.

### 1.7.1 — after 1.7.0

Fixes on `claude/vyro-1.7` after 1.7.0's release; 1.7.1 on the owner's go (2026-10-26).

- [x] **What's new after an update from 1.4.1** (2026-10-26, a review after the release): Clokrix
      before 1.5 kept no version, and an update from it showed only the new version's notes, a
      rule made when 1.5 was to be released on its own. 1.5 and 1.6 came out only within 1.7.0,
      so a PC updated from 1.4.1 showed 1.7's notes alone (its screen on the phone, not GPU
      tuning or control from the phone), and a phone that used the app before 1.7 likewise. An
      update from a Clokrix that kept no version now shows every version's notes up to the new
      one: the PC's window opens the newest with the others folded below, and the phone lists
      them (a unit test with 1.7.0 over 1.4.1; the end-to-end test opens the app as a phone
      that used an older app and finds 1.5's notes). The phone's side reaches phones with the
      relay's next deploy, before they have seen 1.7's; the PC's comes with 1.7.1, for PCs
      still on 1.4.1 then.
- [x] **A clip whose connection is lost on the way says so** (2026-10-26, the same review): over
      the direct connection a clip waits while more than 1 MB of it is queued, and once the
      connection is lost what is queued never goes, so a clip sent as it dropped (minutes of
      voice on mobile data) showed "Sending…" for good and kept checking in the background. It
      now stops when the clip's channel closes and says the connection was lost. The end-to-end
      test sends a clip over a channel that never drains and closes it (it went on "Sending…"
      before). The phone app's only: phones get it with the relay's next deploy.
- [x] **CI green** on b972394 (run 40296520623), every job, the end-to-end test at 135 checks
      with both of the above (in CI's Chrome, the clip over the direct connection). Test build
      `vyro-windows-b972394` (still numbered 1.7.0: the version goes up when 1.7.1 is released).
- [x] **The relay deployed** from this branch at 2911c39 (2026-10-26, at the owner's go; Actions
      run 40301180806, its tests first), so phones get both fixes the next time they open the
      app.
- [x] **Version 1.7.1** (the owner, 2026-10-26: "release 1.7.1"): `scripts/set-version.py
      1.7.1`, and What's new in 1.7.1 (the notes of 1.5 and 1.6 now shown after an update from
      1.4, and where to find them all; the clip that says the connection dropped). Its items are
      the PC's only, so the phone app the relay serves (2911c39's, its notes up to 1.7.0) behaves
      as 1.7.1's would and needs no deploy. The end-to-end test reads the version for the
      phone's What's new title (it said 1.7).
- [x] **1.7.1 released** (2026-10-26, on the owner's go): CI passed on 8ed9e04 (run
      40302057374; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility). `main` fast-forwarded to it from 1.7.0's records, and
      Release run 40304397928 tagged `v1.7.1`, found the relay's address in `vyro.exe` and
      published the 13.4 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `8f83f5d8…`, `latest.json` `1c2ab2ad…`). Installed copies
      on 1.4.1 or 1.7.0 are offered it: over 1.4.1 What's new opens 1.7.1 with 1.7, 1.6 and 1.5
      folded below; over 1.7.0, 1.7.1 alone. The relay was not deployed again: since run
      40301180806 it serves 2911c39's phone app and relay, which differ from this commit's only
      in the PC-only notes of 1.7.1.
- Also looked at, nothing to fix: an update from 1.4.1 keeps its data (no change to the
  history's tables since; each file 1.5 to 1.7 added to stays readable without the new fields,
  phones paired before them may only look, and the files new since 1.5 start empty).

### 1.7.2 — after 1.7.1

Fixes on `claude/vyro-1.7` after 1.7.1's release; 1.7.2 on the owner's go (2026-10-26).

- [x] **GPU tuning: a write the driver refuses part way leaves the card at stock** (2026-10-26,
      a review of 1.6's tuning, which reached every PC with 1.7.0): the driver takes the
      settings one at a time (power limit, core offset, memory offset). When it refused one,
      the controller said "The card is at stock" but wrote nothing, so those that went on
      before stayed on, the marker of a tuned card was removed, and the check every 5 s passed
      over the card as at stock: a driver that refuses the memory offset (field check 1.6 asks
      whether NVML takes offsets on GeForce at all) left a raised power limit and core offset
      on with Clokrix showing stock. What the card runs is now taken as not known, so stock is
      written next, and the marker stays until stock is on; a return to stock that fails keeps
      it too, so the next start gives the card stock. Tests: a simulated card that refuses the
      memory offset after the power limit and core offset ends at stock with no marker; a
      failed return to stock keeps the marker (both failed before). CI green on 4a88621 (run
      40311241489), every job. Test build `vyro-windows-4a88621` (numbered 1.7.1).
- [x] **Updates from a phone: refused while the PC is locked, and confirmed first**
      (2026-10-26, a review of 1.7's phone controls): Install on the phone's Updates page
      started the installer at once. Windows asks someone at the PC to allow it, and Clokrix
      closes as it starts, so on a locked PC the prompt waited for someone to unlock it and the
      phone lost the PC until then, with "The PC went to sleep or off." as the only word. The PC
      now refuses it while it is locked ("The PC is locked, and Windows asks someone at it to
      allow the update: install it there."), from what Windows says of the session; the phone
      asks first ("Install Clokrix <version> on <PC>?", saying someone at the PC must allow it and
      that the phone cannot reach the PC until Clokrix has started again), and once it starts says
      so rather than that the PC went to sleep. The phone's part needs a relay deploy; an older
      phone app already gets the PC's refusal. Relay check: the confirmation opens, passes the
      accessibility check, and Install reaches the PC. CI green on 8e93b8a (run 40330207767),
      every job. Test build `vyro-windows-8e93b8a` (numbered 1.7.1).
- [x] **The relay deployed** from this branch at 81131fc (2026-10-26, at the owner's go; Actions
      run 40344879569, its tests first; version f22d0817), so phones ask before an install the
      next time they open the app.
- [x] **Version 1.7.2** (the owner, 2026-10-26: "release 1.7.2"): `scripts/set-version.py
      1.7.2`, and What's new in 1.7.2 (the card back to stock when the driver refuses a
      setting; updates from the phone ask first, and not while the PC is locked). Its items are
      the PC's only, so the phone app the relay serves (81131fc's, its notes up to 1.7.1)
      behaves as 1.7.2's would and needs no deploy.
- [x] **1.7.2 released** (2026-10-26, on the owner's go): CI passed on 3b43668 (run
      40345701196; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility). `main` fast-forwarded to it from 1.7.1's records, and
      Release run 40348950165 tagged `v1.7.2`, found the relay's address in `vyro.exe` and
      published the 13.4 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `3bdbe6e4…`, `latest.json` `c3630e03…`). Installed copies
      on 1.4.1 to 1.7.1 are offered it; What's new opens 1.7.2, with the versions since the
      installed one folded below. The relay was not deployed again: since run 40344879569 it
      serves 81131fc's phone app and relay, which differ from this commit's only in the PC-only
      notes of 1.7.2.
- Also looked at, nothing to fix: the rest of GPU tuning (sleep, the heat guard, another
  program, a trial that ends by itself when the app stops, a crash seen at start, the app
  starting a test only once the card runs its settings); the phones' permission check (one
  place, unknown requests refused, replays refused) and the screen session ending when the
  permission is taken back; the phone's live microphone and the PC's side of a clip through
  the relay.

### 1.7.3 — after 1.7.2

Fixes on `claude/vyro-1.7` after 1.7.2's release; 1.7.3 on the owner's go (2026-10-26).

- [x] **Keys and buttons held from the phone are let go when the session ends** (2026-10-26, a
      review of 1.7's screen input): the phone holds Ctrl, Alt, Shift and Win from a tap on
      the key bar until its next key, and the left button through a drag, and the PC sent
      each down as it came. A session that ended in between (Stop at the PC, the phone gone or
      its network lost, the idle rule, another monitor chosen) left them down on the PC: for
      the person at it, letters became shortcuts (Win and "l" locks the PC) or the mouse dragged
      whatever it moved over, until they pressed the key or button themselves. The PC now notes
      what a session holds down and lets go of it when the session ends, for the direct and the
      slow view alike; input that arrives after the end is not sent. Win and Alt let go alone
      would open Start or a window's menu, so an unassigned key goes first, as after a
      shortcut. Tests: what a session holds through taps, the key bar and a drag, and what its
      end lets go of; the releases as Windows input, Win masked and Ctrl not. Field check 1.7,
      step 6. CI green on 0a138fa (run 40375538723), every job, both tests run on Windows. Test
      build `vyro-windows-0a138fa` (numbered 1.7.2). The PC's alone: no relay deploy.
- [x] **Version 1.7.3** (the owner, 2026-10-26: "release 1.7.3"): `scripts/set-version.py
      1.7.3`, and What's new in 1.7.3 (keys from the phone let go when a session ends). Its
      item is the PC's only, so the phone app the relay serves (81131fc's, its notes up to
      1.7.1) behaves as 1.7.3's would and needs no deploy.
- [x] **1.7.3 released** (2026-10-26, on the owner's go): CI passed on 8ba08b5 (run
      40381391641; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility). `main` fast-forwarded to it from 1.7.2's records, and
      Release run 40383570721 tagged `v1.7.3`, found the relay's address in `vyro.exe` and
      published the 13.4 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `7b28b63f…`, `latest.json` `53c013b7…`). Installed copies
      on 1.4.1 to 1.7.2 are offered it; What's new opens 1.7.3, with the versions since the
      installed one folded below. The relay was not deployed again: since run 40344879569 it
      serves 81131fc's phone app and relay, which differ from this commit's only in the PC-only
      notes of 1.7.2 and 1.7.3.

### 1.7.4 — after 1.7.3

Fixes on `claude/vyro-1.7` after 1.7.3's release; 1.7.4 on the owner's go (2026-10-26).

- [x] **Taps land where the monitor is after its resolution changes** (2026-10-26, a review of
      1.7's capture): where the shared monitor is on the desktop was read once, as the session
      started. Another resolution (set at the PC, or by a game going full screen), or a monitor
      added, removed or resized to its left or above, moves it on the desktop, and the picture
      came back at its new size, but taps went on landing by the old place: on a 1080p monitor
      turned 1440p, a tap at the right edge clicked three quarters of the way across; beside a
      changed monitor, they could land on the other one. The GDI fallback went on copying the
      old part of the desktop. Capture now looks the monitor up again by name every second and
      after the picture is lost, GDI follows it, and the session is told each new place, also
      when the size sent stays the same. Test: a monitor that moves on the desktop during a
      session, its size the same, is followed with no new encoder (fails before). Field check
      1.7, step 2. Clippy clean for Windows here; the PC's alone: no relay deploy.
- [x] **Version 1.7.4** (the owner, 2026-10-26: "release 1.7.4"): `scripts/set-version.py
      1.7.4`, and What's new in 1.7.4 (taps that follow a new resolution). Its item is the PC's
      only, so the phone app the relay serves (81131fc's, its notes up to 1.7.1) behaves as
      1.7.4's would and needs no deploy.
- [x] **1.7.4 released** (2026-10-26, on the owner's go): CI passed on 452587d (run
      40396804786; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility; the fix's own run on 92a4323 was cancelled by this push
      before its Windows job ended, its other jobs green). `main` fast-forwarded to it from
      1.7.3's records, and Release run 40399559249 tagged `v1.7.4`, found the relay's address in
      `vyro.exe` and published the 13.4 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `a1ea0a0b…`, `latest.json` `cb6d5625…`). Installed copies
      on 1.4.1 to 1.7.3 are offered it. The relay was not deployed again: since run 40344879569
      it serves 81131fc's phone app and relay, which differ from this commit's only in the
      PC-only notes of 1.7.2 to 1.7.4.

### 1.7.5 — after 1.7.4

Fixes on `claude/vyro-1.7` after 1.7.4's release; 1.7.5 on the owner's go (2026-10-26), all of
them in the one release.

- [x] **The slow view's minutes left go down in Settings → Remote while it runs** (2026-10-26,
      a review of 1.7's Settings): they were read when Settings showed and when a session
      started or ended, so with Settings open during a slow view they stayed where they were
      (field check 1.7, step 4, expects them to go down). Read again every 15 s while a slow
      view is on and Settings → Remote shows. svelte-check clean, the frontend's tests pass;
      the PC's alone: no relay deploy.
- [x] **Text with a control character in it types** (2026-10-26, a review of 1.7's input): the
      phone leaves control characters out of typed text, but not DEL or U+0080–U+009F, which
      text pasted into its box can hold; the PC refused a message with one, so that piece of
      text (up to 200 characters) typed nothing, and in the slow view the whole batch it came
      in was refused. The PC now leaves them out, newline and tab kept, and types the rest
      (Ctrl+C and the like are still keys, sent as presses). Test: text with C0, DEL and C1
      characters is typed without them (fails before). Clippy clean here; the PC's alone, so
      the phone app the relay serves needs no deploy.
- [x] **Version 1.7.5** (the owner, 2026-10-26: "make all the fixes in a single release"):
      `scripts/set-version.py 1.7.5`, and What's new in 1.7.5 (minutes left that count down,
      text with a hidden character). Both items are the PC's only, so the phone app the relay
      serves (81131fc's, its notes up to 1.7.1) behaves as 1.7.5's would and needs no deploy.
- [x] **1.7.5 released** (2026-10-26, on the owner's go): CI passed on f26ab67 (run
      40406278217; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility; 450a9c3's own run was cancelled by this push, the same
      code under test here). `main` fast-forwarded to it from 1.7.4's records, and Release run
      40408448144 tagged `v1.7.5`, found the relay's address in `vyro.exe` and published the
      13.4 MB MSI, `latest.json` and checksums here and to `nanu1605/vyro-releases`; GitHub's
      own digests of the files published here match the checksums the run printed (MSI
      `39fce7ba…`, `latest.json` `10d95de5…`). Installed copies on 1.4.1 to 1.7.4 are offered
      it. The relay was not deployed again: since run 40344879569 it serves 81131fc's phone app
      and relay, which differ from this commit's only in the PC-only notes of 1.7.2 to 1.7.5.

### 1.7.6 — after 1.7.5

Fixes on `claude/vyro-1.7` after 1.7.5's release, gathered for one release when the owner says
(the owner, 2026-10-26: "make all the fixes in a single release"); 1.7.6 on the owner's go
(2026-10-27), all of them in the one release.

- [x] **The phone's microphone starts once when turned off and on as it starts** (2026-10-26, a
      review of 1.7's microphone): the first frame starts the cable on a thread of its own (a
      second or so); turned off meanwhile, the PC forgot that start, so the phone's next frames
      began a second one beside it. Each made the cable the default microphone or found it
      already was, and the one the PC then dropped could put the old default back while the
      other played: Windows' apps heard the PC's own microphone, not the phone's, and the phone
      lost the line saying where the PC hears it. Now one start at a time: turned off while it
      starts, it stops once started, unless the phone turns it on again first, when that start
      plays. Test: off and on again while it starts is one start (fails before). Clippy clean
      for Windows here, tests included; CI green on 210a6bb with the next fix (run 40415227849,
      every job; the Windows job ran the test), this commit's own run cancelled by that push.
      The PC's alone: no relay deploy. Field check 1.7, step 12.
- [x] **An update ends a screen session as quitting does** (2026-10-26, a review of 1.7's
      update from the phone): on Windows the updater starts the installer and ends the process
      at once, so Clokrix's own exit never ran. A phone's session was left as it was: keys and a
      drag it held stayed down after the update (what 1.7.3 fixed for a session that ends), the
      phone heard only that the connection was lost, and the default microphone came back only
      once Clokrix started again. A benchmark's run under way was not kept, and a GPU stability
      test's trial ended half a minute later. The update now runs what quitting ends first:
      the session (the phone told "Clokrix is installing an update" if the note goes out before
      the process ends), the benchmark and the GPU test; the relay and the engine are left to
      the process's end, so an installer that did not start leaves Clokrix working. Clippy clean
      for Windows here; CI green on 210a6bb (run 40415227849, every job). The PC's alone: no
      relay deploy. Field check 1.7, step 6.
- [x] **Version 1.7.6** (the owner, 2026-10-27: "release 1.7.6"): `scripts/set-version.py
      1.7.6`, and What's new in 1.7.6 (the phone's microphone that stays the one Windows hears,
      updates that end a phone session first). Both items are the PC's only, so the phone app
      the relay serves (81131fc's, its notes up to 1.7.1) behaves as 1.7.6's would and needs no
      deploy.
- [x] **1.7.6 released** (2026-10-27, on the owner's go): CI passed on 77c0770 (run
      40464086874; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility). `main` fast-forwarded to it from 1.7.5's records, and
      Release run 40465864603 tagged `v1.7.6`, found the relay's address in `vyro.exe` and
      published the 13.4 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `d64dd0e3…`, `latest.json` `cf804cdb…`), and `latest.json`
      offers 1.7.6. Installed copies on 1.4.1 to 1.7.5 are offered it. The relay was not
      deployed again: since run 40344879569 it serves 81131fc's phone app and relay, which
      differ from this commit's only in the PC-only notes of 1.7.2 to 1.7.6.

### 1.7.7 — after 1.7.6

Fixes on `claude/vyro-1.7` after 1.7.6's release, gathered for one release when the owner says
(the owner, 2026-10-26: "make all the fixes in a single release").

- [x] **"Lock this PC when a phone's session ends" waits for the phone's next session**
      (2026-10-27, a review of 1.7's screen sessions): the phone ends its session before the
      next one in two places, choosing another monitor and falling back to the slow view when
      no direct path came (after 15 s), and the PC took that Stop as the end and locked at
      once. The next session then found the PC locked: the phone saw only the secure screen,
      and its taps and typing cannot reach the sign-in, so with the setting on the slow view
      and a second monitor could not be used from the phone. After the phone's Stop the lock
      now waits 10 s, and is left out if a session began meanwhile (it locks at its own end);
      the network, the idle rule and the phone gone still lock at once. Test: a session begun
      after the phone stopped one leaves the PC unlocked. Clippy clean for Windows here, tests
      included; CI green on d7c6232 (run 40471310802, every job; the Windows job ran the test).
      The PC's alone: no relay deploy. Field check 1.7, step 6.
- [x] **Every issue the 1.7.6 review left** (2026-10-27, the owner: "fix all the issues small
      and big in 1.7.7"). The PC's:
      - **No microphone after a session's end:** a frame of the phone's microphone the
        connection still delivered after its session ended started the cable again, Windows'
        default microphone for 10 s (and until Clokrix's next start, had it quit meanwhile). The end
        marks the session ended before it turns the microphone off, and a frame checks that
        under the microphone's lock; Clokrix turns off a microphone left playing as it quits too.
        Field check 1.7, step 12.
      - **Notes for the phone:** the session kept one note, so two told within milliseconds
        (the microphone starting as the resolution changed) reached the phone as the second
        alone. It keeps the newest of each kind and sends every one due, the end last. Test: a
        note replaces only one of its kind.
      - **One notice for the phone's use:** "Your screen is shared" showed again when the phone
        chose another monitor or fell back to the slow view. A session the same phone begins
        within 10 s of ending its own goes on from it. Test: a session going on from the last is
        told once. Field check 1.7, step 6.
      - **Slow-view input past a refused one:** input Windows refused, or of a kind this PC does
        not know, stopped its batch, and what came after it (a key let go) never did. Each goes
        on its own, as on a direct session.

      The phone app's (**need the relay deployed, at the owner's go**):
      - **The Screen tab through a dropped relay connection:** the tab showed only while the
        phone's connection to the relay was online, so a relay restart or the phone changing
        networks left the tab, and leaving ends the session, a direct one too, which needs no
        relay. The tab now stays while its session is on. End to end (`scripts/relay-e2e.mjs`,
        where Google Chrome plays H.264): the phone's relay sockets closed mid-session, the
        picture goes on.
      - **The slow view through a dropped request:** one request the connection lost ended the
        slow view. A request now says whether the connection failed it (never sent, or its
        answer lost) or the PC; the slow view asks again for up to 45 s, saying it is
        reconnecting, and input that never left goes once the connection is back. A request
        made while reconnecting said "Update Clokrix on the PC."; that is now said only of a PC
        whose Clokrix gives no session. Test: how a failed request is told. Field check 1.7, step 4.
      - **A clip whose sheet closed:** it went on sending, landed on the PC later, and through
        the relay its pieces and the next clip's spoiled both. Closing the sheet, or its new
        Cancel, stops it. End to end: a sheet closed while its clip goes stops sending it. Field
        check 1.7, step 11.
      - **One failed refresh:** in More, a tile went (taking an open section with it) and in
        Health the alerts and Performance Score did, when one of its answers failed; Processes
        and Devices showed only the error until the next. What the PC said last now stays.
      - **Scanning after another QR code** (from 1.4): the scanner stopped looking at the first
        code it read, so after one that is not a pairing link the right one was never read until
        the view opened again. It goes on looking.

      Checks here: `cargo test -p vyro-core` (screen), clippy clean for Linux and Windows (the
      workspace, tests included), `npm test`, `npm run check`, and the end to end in a local
      Chromium (141 checks; once more without the Screen tab's fix, when the relay-drop check
      failed: no picture after the drop). CI green on 6a4a139 (run 40477715492, every job; the
      Windows job ran the app's tests, the end to end its 141 checks, the direct session in
      Google Chrome among them).
- [x] **Version 1.7.7** (the owner, 2026-10-27: "release 1.7.7"): `scripts/set-version.py
      1.7.7`, and What's new in 1.7.7 (the screen through a dropped connection, another monitor
      without locking, the phone's microphone that ends with its session, a voice clip that
      stops when cancelled, pages that keep what they showed). Three items are the phone app's
      and marked for it; the phone shows them once the relay serves this commit's phone app,
      which the owner's go on a deploy decides.
- [x] **1.7.7 released** (2026-10-27, on the owner's go): CI passed on 8154da4 (run
      40485325029; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility). `main` fast-forwarded to it from 1.7.6's records, and
      Release run 40487711276 tagged `v1.7.7`, found the relay's address in `vyro.exe` and
      published the 14.0 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases` (its `v1.7.7` tag seen over git; this session cannot read that
      repository's releases through the API); GitHub's own digests of the files published here
      match the checksums the run printed (MSI `56076ba5…`, `latest.json` `64f2720b…`), and
      `latest.json` offers 1.7.7 from `nanu1605/vyro-releases`. Installed copies on 1.4.1 to
      1.7.6 are offered it. **The relay is not deployed yet:** since run 40344879569 it serves
      81131fc's phone app, so the phone app's fixes above (the Screen tab through a dropped
      connection, the slow view through a dropped request, a closed clip that stops, one failed
      refresh, scanning) and 1.7.7's phone notes reach phones only with a deploy, at the
      owner's go. The PC's fixes need none.

### 1.7.8 — after 1.7.7

Fixes on `claude/vyro-1.7` after 1.7.7's release, gathered for one release when the owner says
(the owner, 2026-10-26: "make all the fixes in a single release"). The phone app's need the relay
deployed, at the owner's go; 1.7.7's phone app is not deployed yet either.

- [x] **A review of the phone app after 1.7.7** (2026-10-27, the owner: "continue"). The phone
      app's:
      - **Waking a PC through another** (from 1.5): "Wake *PC*" on a sleeping PC's page always
        said no other PC could send the signal. The phone asks the other PC as it says what it
        allows, and the connection told the page so before it counted itself online, so the
        request was refused as not connected. It is online first now. Test: a request made as
        the PC says what it allows goes. A second tap while one wake is under way starts no
        second (two connections of the phone to the same PC get in each other's way: each hello
        starts a new session with it), and the answer shows on that PC's page only. Field check
        1.7, step 8.
      - **Leaving a PC with its screen shown:** going to the list of PCs, opening another,
        scanning a code or signing the phone out of it with the screen shown left the session
        on: the Screen tab's Stop went through the next PC's connection, or none (a phone that
        signs out is forgotten, its session not), and the PC ended it only on noticing the phone
        gone (a minute for the slow view, the lock then at once). The PC's own connection stops
        it first now, waiting 3 s at most, and says nothing of the PC opened next while it does.
        End to end: going to the list of PCs with the screen shown stops its session on the PC.
        Field check 1.7, step 6.
      - **HD that stays HD on mobile data:** in a session in HD, moving onto mobile data set the
        toolbar to the choice made for mobile data (SD) while the PC went on in HD (the slow
        view did switch, unasked), so "Switch to SD" showed under a toolbar that said SD already.
        A session keeps its quality until the phone switches it; between sessions the quality
        follows the connection, as before. End to end: the session says HD until it is
        switched. Field check 1.7, step 10.
      - **Asking again on a slow link:** Processes asked every 3 s, More every 5 s, whether or
        not the last answers had come, so on a slow link requests piled up (and the relay's
        daily allowance with them). A page waits out its last request now. Test: a load under
        way is waited out; one that failed is asked again.

      The PC's (in the installer):
      - **A new relay address ends a screen session:** changing it signs every phone out, but a
        session went on (a direct one needs no relay) where signing out by hand, starting over
        on the relay and turning it off end it. It ends first now, "the relay was changed".
      - **A session ends with its phone's pairing:** a phone that signed itself out was
        forgotten, but its session went on until the phone was noticed gone; so did one whose
        pairing ran out. The session of a phone no longer paired ends as the phones are saved,
        the lock (if ticked) as for a phone gone. The phone app above sends its Stop first, so
        this is for one that does not (1.7.7's, or older).

      Checks here: `npm test`, `npm run check`, clippy clean for Windows (the workspace, tests
      included), and the end to end in a local Chromium (143 checks; once more without the
      phone's two fixes for leaving and mobile data, when both their checks failed). CI green on
      915e293 (run 40508920123, every job; the end to end its 143 checks, both new ones among
      them).
- [x] **The two left after that review** (2026-10-27, the owner: "fix the two small bugs and
      release it with 1.7.8"):
      - **The monitors asked again:** the Screen tab asked the PC for its monitors once, as it
        opened; when that failed (the connection down or dropping just then), the tab offered
        no other monitor until it was opened again. It asks again every 5 s until they come,
        and no more once the tab closes. Test: a failed ask is asked again, an answered one
        not, and none after the tab goes.
      - **Signing out without a misfire:** signing out of a PC waited for its screen session to
        stop (3 s at most) and its sign-out to go before letting go of it; another PC opened
        in that time lost its link to it, and the phone went to its list as the wait ended.
        The phone lets go of the PC at once now (to its list, the PC removed), then stops the
        session and signs out through that PC's own link. End to end: signing out of a PC with
        its screen shown leaves it at once, stops its session on the PC, and the PC forgets the
        phone. Field check 1.7, step 6.
- [x] **Version 1.7.8** (the owner, 2026-10-27: "release it with 1.7.8"): `scripts/set-version.py
      1.7.8`, and What's new in 1.7.8 (waking through another PC, leaving a PC ends its screen
      session, HD that stays HD on mobile data, the phone on a slow connection, a new relay
      address and a phone's pairing that end a session). Four items are the phone app's and
      marked for it; the phone shows them once the relay serves this commit's phone app, which
      the owner's go on a deploy decides.
- [x] **1.7.8 released** (2026-10-27, on the owner's go): the end to end in a local Chromium
      first (146 checks, the three of signing out with the screen shown among them), then CI
      passed on 5b68a6e (run 40525231185; Linux, Windows with the smoke test, the relay and
      phone app with the end-to-end test, accessibility). `main` fast-forwarded to it from
      1.7.7's records, and Release run 40527880716 tagged `v1.7.8`, found the relay's address in
      `vyro.exe` and published the 14.0 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases` (its `v1.7.8` tag seen over git); GitHub's own digests of the
      files published here match the checksums the run printed (MSI `247c605a…`, `latest.json`
      `78ef103c…`), and `latest.json` offers 1.7.8 from `nanu1605/vyro-releases`. Installed
      copies on 1.4.1 to 1.7.7 are offered it. **The relay is not deployed yet:** it still
      serves 81131fc's phone app (run 40344879569), so the phone app's fixes of 1.7.7 and 1.7.8
      and their phone notes reach phones only with a deploy, at the owner's go. The PC's fixes
      need none.
- [x] **The relay deployed** from `main` at 48a4432 (2026-10-27, at the owner's go: "Deploy the
      relay"; Actions run 40549284059, its 24 tests first; version 6d379e98), so phones get the
      phone app's fixes of 1.7.7 and 1.7.8 and their notes the next time they open the app. The
      relay itself is unchanged since 81131fc (`vyro.1`, and the sealed messages' version 2 on
      both sides), so every released app still talks to it. Cloudflare took 18 new or changed
      files; the 16 hashed scripts among them carry the same names as a local build of 48a4432,
      What's new with 1.7.8's notes among them. The live page itself can't be fetched from here.

### 2.0.0 — notifications on the phone, AMD and Intel tuning, signing ready

The owner, 2026-10-27: "Let's build new features and update it as 2.0", choosing notifications on
the phone, AMD and Intel GPU tuning, administrator prompts on the phone and code signing, on a new
branch `claude/vyro-2.0` from 1.7.8's records.

- [x] **Notifications on the phone** (decision 40): More → Notifications on the phone, per PC,
      with four choices and a test; Settings → Remote says which phones get them. The PC seals
      each for the phone's browser (`relay::push`, RFC 8291 checked against the RFC's own
      example, taken from Mozilla's `ece` crate); the relay signs and posts it (`relay/src/keys.ts`,
      a `Keys` Durable Object, migration `v2`; `/push/key`), only to the browsers' push services,
      for phones the PC has, 24 at once, one every 5 s after that, 300 a day. The PC's will
      ("stopped answering", sealed ahead) is sent when its connection ends or its pings stop
      without its `leaving`, after two minutes; when it is back, the phones hear that too. Clokrix
      says `leaving` as it quits (and so as Windows shuts down, restarts or signs out) and as
      Windows suspends (`PowerRegisterSuspendResumeNotification`). Alerts as the phone's list
      has them; a battery that just ran low (or lower); a captured game's summary (5 minutes or
      more). A PC or relay from before 2.0 is left as it was: the PC sends none of this to a
      relay that does not say it takes it. Tests: the session and client against a stand-in
      relay, the relay in workerd with a push service that checks the signature, the phone's
      subscription and service worker, and 13 more end-to-end checks whose push service opens
      each notification with Node's own crypto (159 in all). Commit bd80cb6.
- [x] **AMD and Intel GPU tuning** (decision 37 amended): `gpu_tune::amd` (ADLX:
      `IADLXManualGraphicsTuning2_1`, `IADLXManualVRAMTuning2_1`, `IADLXManualPowerTuning1`; the
      highest clocks as offsets from the card's own; stock is AMD's own reset) and
      `gpu_tune::intel` (`ctlOverclock*V2`; power in watts on the A-series and percent on the
      B-series, both as % of the card's own; no memory; the waiver set before any change; stock
      is Intel's own reset). Families RDNA 2/3/4 and Alchemist/Battlemage with their suggestions,
      "Find my best" in each maker's steps, the turn-on dialog naming Intel's waiver. The
      interfaces' layouts (`gpu_tune::ffi`) are checked on every platform against the makers'
      headers compiled for 64-bit Windows (ADLX SDK 2.0.0.125, IGCL 1.1). A test caught a
      rounding error that would have lost the top percent of an Intel power range. Commit
      14a0f90.
- [x] **Code signing, ready** (decision 11): `release.yml` signs `vyro.exe` and
      `vyro-service.exe` before the MSI is made from them, then the MSI, and makes the updater's
      signature for the signed MSI, once the four SignPath settings are in the repository;
      unsigned as before without them. [`docs/signing.md`](docs/signing.md): make the repository
      public, apply to SignPath Foundation, set up the project. Commit e1567dd.
- Administrator prompts on the phone: not built. Answering Windows' administrator prompts from a
  phone would mean seeing and typing on the secure desktop from SYSTEM; it was left out of 2.0.
  Administrator prompts stay unseen from the phone, as in 1.7.
- [x] **Version 2.0.0**: `scripts/set-version.py 2.0.0`, What's new in 2.0.0 (notifications, the
      PC going quiet, AMD and Intel tuning, which phones get notifications); README, `docs/remote.md`
      and `docs/anti-cheat.md` brought up to date.
- [x] **CI green on 2fbeabd** (run 40561422821; Linux, Windows with the smoke test, the relay and
      phone app with the end to end, accessibility): 159 end-to-end checks, the notifications'
      among them. CI's headless Chromium says notifications are never allowed, so the end to end
      answers that for the browser, as it plays the browser's push service, and reads what the
      service worker asked to show from inside it (2fbeabd).
- [x] **Review of 2.0** (the owner's "continue"), four fixes:
      - A PC that went to sleep while the relay was out of reach said `leaving` on the first
        connection after it woke. A crash in the next ten minutes would then have gone unheard.
        The PC now tells only the connection it has as Windows suspends (`client::leaving_now`).
      - "*PC* is back" counted the time away from when the phones were told, four to six
        minutes late. The relay now gives `back` as the PC's last sign of life: its last `ping`,
        or when its connection ended.
      - A notification choice that the PC did not take (out of reach) stayed ticked on the
        phone. It now shows what the PC has again.
      - The field check's three-minute cable pull would not reliably have been heard. The field
        check, README, What's new and `docs/remote.md` now give the real times: two minutes
        after a connection ends, four to six after the last ping.

      Also: the relay no longer throws when the PC's connection ends while a push service is
      answering. Commit ed13029; CI green on it (run 40571699966, all four jobs, 159 end-to-end
      checks).
- [x] **The relay deployed** from this branch at 5f73267 (2026-10-27, at the owner's go: "deploy
      the relay"; Actions run 40588431507, its 35 tests first; version 32ec62cc), with the
      `Keys` Durable Object (migration `v2`) bound beside the rooms. Phones get 2.0's phone app
      the next time they open it; Notifications shows in More only for a PC that offers
      `push.state`, so a PC on 1.7.8 or older shows the phone as before. The relay still speaks
      `vyro.1` and the sealed messages' version 2, and checks pings only in a room whose PC left
      a will, which no released Clokrix does, so every released app still talks to it. Cloudflare
      took 21 new or changed files; the 19 hashed scripts and styles among them carry the same
      names as a local build of 5f73267. The live relay can't be reached from here.
- [x] Field check 2.0 ([`docs/field-check-2.0.md`](docs/field-check-2.0.md)): notifications on
      Android and iPhone through the real push services, the PC going quiet, and an AMD and an
      Intel card. The relay is deployed from 2.0 (run 40588431507); the PC needs 2.0.0 (released
      below) or a later build. The 2.2 field check (2026-11-11) had a test notification arrive
      on the owner's phone through its push service. The rest **reported passed** by the owner
      (2026-11-13: "close the old field checks, they all passed"), with no notes: the AMD and Intel
      cards' models, drivers and ranges, which its notes ask for, are not recorded.
- [x] **2.0.0 released** (2026-10-28, on the owner's go: "release 2.0.0"; asked first for the
      injected overlay and administrator prompts on the phone too, which were not built, and
      the release went ahead without them). CI passed on bc9cc06 (run 40588862822; Linux,
      Windows with the smoke test, the relay and phone app with the end-to-end test,
      accessibility). `main` fast-forwarded to it from 1.7.8's records, and Release run
      40742956130 tagged `v2.0.0`, found the relay's address in `vyro.exe` and published the
      14.1 MB MSI, `latest.json` and checksums here and to `nanu1605/vyro-releases` (its
      `v2.0.0` tag seen over git); GitHub's own digests of the files published here match the
      checksums the run printed (MSI `57d4b0c2…`, `latest.json` `3c0cfd56…`), and `latest.json`
      offers 2.0.0 from `nanu1605/vyro-releases`. Installed copies on 1.4.1 to 1.7.8 are offered
      it. Unsigned, as before: the SignPath settings are not in the repository yet
      ([`docs/signing.md`](docs/signing.md)). The relay already serves 2.0's phone app and
      notifications (run 40588431507).

### 2.0.1 — after 2.0.0

The owner, 2026-10-28, after 2.0.0: Connect and Disconnect of a device did not work, and a
device showed Connected after it was disconnected; an iPhone at 56 % (as Windows showed it)
showed 60 %; the screen's quality was very low on Wi-Fi; after waking the PC from the phone,
how to enter the PIN; and only 20 minutes of the screen on mobile data, "can we cast without
any time constraint?". On `claude/vyro-2.0`; 2.0.1 and the relay deploy on the owner's go
(2026-10-28: "deploy the relay", "release 2.0.1").

- [x] **Connected as Settings shows it, for a device paired twice.** A device paired over both
      Bluetooth and Bluetooth LE (a phone, many headphones) has a paired entry for each. The
      list took the last of the two and the check after Connect or Disconnect the first, so a
      Disconnect that had worked (the Bluetooth entry not connected) was followed by a list that
      still said Connected (the LE entry, whose link stays up). Every reader now takes them the
      same way (`devices::paired`): the Bluetooth entry decides, else the LE one; its name
      first too.
- [x] **Disconnect on a phone drops the phone.** A phone with a hands-free audio connection was
      disconnected through its audio, as headphones are: that ended its calls' connection only,
      and Windows (Phone Link) kept it connected, so Disconnect seemed to do nothing. A phone
      now has the link's Connect and Disconnect (the Clokrix service drops its link at the radio),
      and an iPhone is a phone by its name, not a headset by its audio.
- [x] **A battery to the percent before one in steps.** A phone's hands-free connection gives
      its battery in steps of 10 or 20 % (an iPhone at 56 % showed 60 %), and Windows' first
      reading on any node came first. Now: Windows' reading from the device's Battery Service
      (an LE node or entry), then Clokrix's own read of the Battery Service (now also made when
      Windows has only a reading in steps), then the paired entry's, the container's and the
      other nodes'. Tests: both orders of the two entries, the iPhone's readings, a phone's
      control (each fails before).
- [x] **The screen through a TURN server** (decision 41). The phone's direct path fails on most
      mobile networks, and where Windows' firewall holds back what the phone sends first (on
      Wi-Fi too); the session then fell back to the slow view (a JPEG at a time, 960×600 at
      most, 20 minutes a day), which is what the owner saw on mobile data, and likely on Wi-Fi.
      The relay can now give a PC's phones Cloudflare's TURN service: with the owner's key (the
      secrets `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`), for the rooms in `TURN_ROOMS`, it gets
      credentials for a day and hands them to a phone that asks as its screen session starts
      (`{"t":"ice"}`, which a phone sends only after the relay said `turn`, since an older relay
      closes a phone's socket on any text). The phone offers the TURN server's address with its
      own; the PC (str0m, full ICE) answers as before and sends to it, so neither its firewall
      nor its router stands in the way. The picture stays encrypted end to end (the
      fingerprints are in the sealed offer and answer), with no time limit; Cloudflare charges
      past 1,000 GB a month. The phone's details say "through the TURN server", and the slow
      view's "Why the slow view?" gives the PC's room for the owner's list.
      [`docs/remote.md`](docs/remote.md) has the setup. Tests: the relay's rules (rooms, the
      service's answer, port 53 left out), the relay as deployed with a stand-in TURN service (a
      listed room's phone gets the servers with the owner's key, reused; another room's phone
      is not offered them and may send no text; a refusal gives none), and the phone asking
      only a relay that offered them.
- [x] **CI green on da58249** (run 40759101920; Linux, Windows with the smoke test, the relay
      and phone app with the end-to-end test, accessibility). Locally: fmt, clippy (Linux and
      windows-gnu), 806 core tests, 269 frontend tests, 41 relay tests (the TURN ones among
      them), the end to end in a local Chromium (159 checks).
- [x] **Version 2.0.1** (the owner, 2026-10-28: "release 2.0.1"): `scripts/set-version.py
      2.0.1`; What's new in 2.0.1 (the screen through a TURN server, for the phone app too;
      Disconnect that shows; a phone's battery to the percent) came with the fixes.
- PIN after waking from the phone: not built. The sign-in screen is Windows' secure desktop,
  which Clokrix can neither see nor type on (as with administrator prompts, left out of 2.0).
  After sleep, Windows can skip it: Settings → Accounts → Sign-in options → "If you've been
  away, when should Windows require you to sign in again?" → Never.
- [x] **The relay deployed** from this branch at 8c53592 (2026-10-28, at the owner's go: "deploy
      the relay"; Actions run 40764531668, its 41 tests first, the TURN ones among them; version
      50569c3f). Phones get 2.0.1's phone app the next time they open it: it asks for TURN
      servers only where the relay says it has them, so until the owner sets the TURN secrets
      every room is offered none and the screen goes as before. Cloudflare took 19 new or changed
      files; the 17 hashed scripts and styles among them carry the same names as a local build
      of 8c53592. The live relay can't be reached from here.
- [x] TURN turned on (the owner's): a TURN key and the three secrets
      ([`docs/remote.md`](docs/remote.md)). The owner, 2026-11-21, after asking whether the
      company's VPS could run one for free: "let's go with TURN for now later we can use VPS.
      Variables set on cloudflare". Cloudflare's TURN service, then; a TURN server of the
      company's own (coturn, the relay making its credentials from a shared secret) is for later.
      Put aside, the owner, 2026-11-21: "let's leave ASUS fan field check and the VPS TURN server
      for now".
- [x] Checked on the phone: on mobile data the screen shows the full picture, and its line ends
      "through the TURN server". The owner, 2026-11-21: "all secrets, checked on mobile data and it
      works. The resolution is 1280x720". All three are secrets, so relay deploys keep them.
      1280×720 is the step for a connection carrying about 1.2 to 2.4 Mbit/s
      (`screen/producer.rs` → `step`: the whole 1080p from 2 Mbit/s sent, 85 % of what the
      connection carries); the phone's line gives that figure ("of the N the connection
      carries"), and the picture goes up a step 5 s after the connection allows it.
- [x] Field check: on mobile data and on Wi-Fi, the details say "through the TURN server" or show
      the picture's size and rate (on Wi-Fi without TURN: if it is still the slow view, Settings →
      Remote's firewall line); Disconnect on the iPhone and on headphones; the iPhone's battery.
      **Reported passed** by the owner (2026-11-13: "close the old field checks, they all passed").
      TURN itself stays the owner's to turn on (the item above).
- [x] **2.0.1 released** (2026-10-28, on the owner's go: "release 2.0.1"). CI passed on 8c53592
      (run 40762318971; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility). `main` fast-forwarded to it from 2.0.0's records, and
      Release run 40764542883 tagged `v2.0.1`, found the relay's address in `vyro.exe` and
      published the 14.1 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases` (its `v2.0.1` tag seen over git); GitHub's own digests of the
      files published here match the checksums the run printed (MSI `f5aa44f4…`, `latest.json`
      `93040494…`), and `latest.json` offers 2.0.1 from `nanu1605/vyro-releases`. Installed
      copies on 1.4.1 to 2.0.0 are offered it. Unsigned, as before
      ([`docs/signing.md`](docs/signing.md)). The relay serves 2.0.1's phone app (run
      40764531668).

### 2.0.2 — after 2.0.1

The owner's "continue" after 2.0.1 (2026-10-28): a review. On `claude/vyro-2.0`; 2.0.2 on the
owner's go (2026-10-29: "release 2.0.2").

- [x] **A low battery told once.** A phone that wanted battery notifications heard again at
      every change of a device's level, a higher one too: a mouse on its charger going from
      critical to low, a reading going back and forth across a line (since 2.0.1 Clokrix's own read
      of a phone's battery comes first, and Windows' in steps of 10 % when that read fails), and
      headphones each time they came out of their case. Now a battery is told when it runs low,
      and again when it runs lower, and not again until it has been charged (to 30 %, or
      XInput's "medium") (`push::LowTold`). The window's low-battery notice is as before. Test:
      a mouse's readings in turn and a controller's levels.
- [x] **The relay's burst test, as slow as a runner is.** "Comes a few at once, then slowly"
      counted exactly 24 notifications let through; on CI (run 40774650771) the 30 took 7.7 s,
      the relay rightly let one more through after 5 s, and the test failed. It now allows one
      more for each 5 s the sending took, and checks that the burst passed and the rest did not.
- [x] **CI green on 5f198d5** (run 40776409009; Linux, Windows with the smoke test, the relay
      and phone app with the end-to-end test, accessibility). Locally: fmt, clippy (Linux and
      windows-gnu), the push tests in the core and the relay.

The owner's bug and two features (2026-10-29), with a screenshot of Settings about 2000 px wide:
five columns of cards, Remote far past the window's foot and the room under the short ones
empty. Planned and agreed: cards moved on every view that has them, by a grip always there; a
tall card (Remote) two columns wide when there are three or more.

- [x] **Typing in Ctrl K no longer lags.** The search itself was cheap; the dialog's backdrop
      blurred the whole window, and the web view blurred it again on every frame of what moves
      under it (Settings' overlay preview, a graph at 30 frames a second that drew even while
      Settings was hidden; the Remote chip's pulse, a box-shadow repainted): why 1.1 took the
      blurs out of the top bar and sidebar. Measured in the preview on a 4× slowed CPU, typing
      "cpu temperature": a key took 240 ms to show (median; 336 at worst), now 24 (80); 95 % of
      frames came within 134 ms, now 17. Also: the backdrop is a plain dim, the dialog keeps
      one height, each result's text is lowercased once, the overlay preview draws only while
      Settings shows, the chip's pulse is a ring that grows (composited), and Processes keeps
      its rows while hidden instead of sorting every reading.
- [x] **Cards without the gaps (masonry).** Every view with cards (Settings, Hardware, System,
      Storage, Network, Displays, Devices, Cooling, GPU tuning, Gaming) packs them the way the
      Dashboard packs its widgets (1.2's `pack`): as many columns as fit the window, each card
      as tall as it is, and the next one up into the room a short one leaves; a later card also
      fills the room a two-wide card leaves under a shorter one (`packing::dense`). Remote and
      Overlay take two columns once there are three or more; Remote's parts then sit side by
      side (a container query: its card's width, not the window's), so it is about half as tall.
      A fan card showing its curve is two wide. In the preview at the screenshot's width,
      Settings is 1,487 px tall.
- [x] **Cards move.** A grip (⋮⋮) in each card's title row: drag it, and the card takes the
      place of the one under the pointer, live, the others gliding aside (none of it with the
      animation off or reduced motion); near the window's top or bottom the page scrolls;
      Escape puts it back. Or focus the grip and use the arrow keys (Home, End), each move said
      to a screen reader. The cards are moved in the page itself, so the order Tab and a screen
      reader follow is the order shown. Pointer events, not HTML5 drag and drop (Tauri's file
      drop handler can take that over on Windows). Each view keeps its own order, by card, in
      this window's storage like the folded sidebar (`vyro.cards`): a drive or GPU added later
      goes after the card it follows, and one unplugged keeps its place for when it comes back.
      Settings' section list follows the order. Settings → Appearance → Cards (and Ctrl K) has
      "Put cards back". The Dashboard keeps its own editor.
- [x] **Checked:** the card order's sums and the packing (unit tests); the accessibility sweep
      now also checks every card view for overlaps in every theme at three widths, and drags
      Settings' cards (by the grip, by its keys, Escape, a reload, put back).
- [x] **CI green on fa6fe62** (run 40840568585, all four jobs). 72f1cbb had failed the bundle
      budget: the card grid's styles were in the theme, which the phone pages load too (each
      0.1 kB over); they are the grid's own now (33.8 and 43.8 kB of 34 and 44).
- [x] **Field check (the owner, on Windows), passed** (2026-10-30: "everything works in 2.0.2"):
      Ctrl K typing on Settings while a phone watches; cards dragged with the mouse, touch and
      the keys; the order kept after a restart; the Settings view at the screenshot's size.

The owner's second report (2026-10-29), with a screenshot of Settings on the big screen: a
sideways scroll bar, Overlay squeezed into a sliver at the window's right edge, its words one
letter a line: "there should be no horizontal scrolling throughout vyro", and "there is lot of
empty spaces in between, when the screen is changes vyro should smartly rearrange the cards to
fill blank spaces". Planned and agreed: the cause fixed and nothing able to scroll sideways
again; columns and order chosen to fill; each card down to the next.

- [x] **No sideways scroll.** `pack` counted a grid's columns from its computed track list,
      which also lists the columns the browser adds for a card still placed past the last one
      after the window narrows; counting them kept the card there, squeezed (Overlay, two wide,
      on the old fourth and fifth columns). Every card view after shrinking (Settings from 2000
      to 1800 px: 249 px sideways; the views 20 to 342 px), and the Dashboard past 900 px (12
      tracks, six of them 0 px wide). The sweeps loaded each width fresh and never resized. Now a
      card view's columns are set by its layout, never more than fit; the Dashboard places by
      its own `--cols`, beside its templates (its editor's corner sizing too); and the frame
      clips whatever would still reach past the window (`overflow-x: clip`: not a scroll box, so
      nothing can scroll it sideways, even from code, and the top bar still sticks). Nothing
      inside a view scrolls sideways either, from 480 px, the narrowest window: System's startup
      apps (fixed columns, the command one line cut short, the source under the name in a
      narrow card; 29 px over even at 1440), Storage's SMART table (wraps), the game sessions
      (the temperatures step out as the table narrows, then the 0.1 % low and what held the
      frame rate back), Game profiles (each game a block, its choices labelled, below 58rem;
      295 px over at 480), Sensors (Min, Avg and Source step out by the table's width, not the
      window's), Processes (a name takes the room the numbers leave and is cut short; PID steps
      out by the table's width: 39 px over at 520), an EDID dump (wraps). Each table now has at
      least 32 px to spare at every width from 480 px. A stable scroll-bar gutter keeps the
      width the cards are fitted to from changing as a view grows past the window.
- [x] **Cards that fill the window** (`card-layout.ts`). For each view, of the column counts its
      cards fill (never a column left empty: Storage's two drives in two wide columns, not two of
      six), the one they cover best, the cards measured in each; their order tightened where that
      closes a gap (each place a card moves from the owner's order costs, so they stay close);
      fewer columns only when they clearly fill better (more show more at once). Then each card
      reaches down to the card below it, or the last line: no gap anywhere, an even gutter, and
      one straight last line. Planned when a view shows, 150 ms after the window stops resizing
      with room for more or fewer columns, when a card comes or goes and when one's data
      arrives; never because a card someone is using grew. At the window size where the owner
      last moved a card, the cards are exactly as left (`vyro.cards.at`); at other sizes Clokrix
      starts from that order. In the preview at 2000 px (the screenshot's width), the share of
      the grid the cards' content covers, before with gaps and now without any: Settings 4
      columns, 89 → 99 % (1,355 → 1,244 px tall); Storage 5 → 2 columns, 35 → 88 %; Network
      5 → 2, 44 → 92 % (Wi-Fi beside Ping over Ethernet); Cooling 5 → 3, 68 → 92 %; Hardware,
      System and Gaming as many columns, the rest room in cards that reach down. At 2560 px
      Settings is 4 columns, 79 → 98 %. A drag starts from the order shown (no card moves as it
      starts), and a drop or an arrow key is saved with the window's size. Displays' cards lost
      a wrapper that kept them from reaching down.
- [x] **Checked:** the layout's sums on the views as the preview measured them (unit tests:
      no column more than fit, no hole, the counts chosen, the same cards the same way). The
      accessibility sweep now resizes every view with cards and the Dashboard from 2560 px to
      480 and back (and folds the sidebar), visits every view at 480 and 540 px, checks that
      nothing scrolls sideways, the frame's clip lifted, nor any area in a view or dialog from
      480 px, that no card leaves room under it, and that cards moved at 1440 px are where they
      were left after 2560 px and a reload.
      On a 4× slowed CPU, the first switch to Settings takes about what it did (its longest task
      250–290 ms), and coming back to it unchanged one task of 69 ms (128 before): a view shown
      again as it was is not planned again.
- [x] **CI green on f578ad9** (run 40868712433, all four jobs). 8888758 (run 40864313839) had
      failed the accessibility sweep only: the game sessions table 15 px over its box at 480 px
      on the runner, whose fonts are a little wider than the preview's here; measuring every
      table's room to spare then found Processes at 520 px too.
- [x] **Field check (the owner, on Windows), passed** (2026-10-30: "everything works in 2.0.2"):
      from full screen to small and back on Settings, Network and Cooling, no sideways bar and
      no gaps; a card moved at one size where it was left when the window is that size again.
- [x] **Version 2.0.2** (the owner, 2026-10-29: "release 2.0.2"): `scripts/set-version.py
      2.0.2`; What's new in 2.0.2: cards that fill the window, cards you can move, no sideways
      scrolling, search that keeps up, fewer battery notifications. All five are this PC's, so
      none is marked for the phone app.
- [x] **2.0.2 released** (2026-10-29, on the owner's go: "release 2.0.2"). CI passed on c83a122
      (run 40876438822; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility). `main` fast-forwarded to it from 2.0.1's records, and
      Release run 40879139776 tagged `v2.0.2`, found the relay's address in `vyro.exe` and
      published the 14.1 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `8634a58e…`, `latest.json` `5f39033a…`), and the
      `latest.json` installed copies read (`nanu1605/vyro-releases`' latest) is that file,
      offering 2.0.2 from there. Installed copies on 1.4.1 to 2.0.1 are offered it. Unsigned, as
      before ([`docs/signing.md`](docs/signing.md)). The relay was not deployed again: it serves
      8c53592's phone app and relay (run 40764531668). Built here, 8c53592's phone app and this
      commit's differ only in 2.0.2's notes (none for the phone), the Dashboard's `--cols` in the
      shared theme and the service worker's file list; the relay only in its burst test.

### 2.0.3 — after 2.0.2

The owner's "continue" after 2.0.2 (2026-10-30): a review. On `claude/vyro-2.0`; 2.0.3 on the
owner's go (2026-10-30: "release 2.0.3").

- [x] **Ctrl K lands on the card.** Ctrl K to a section of Settings (and the top bar's Remote
      chip) scrolled to its card once, 150 ms after Settings opened. On Settings' first showing
      its cards are placed again as Remote's and Updates' data arrive (2.0.2's layout), so a
      moment later the card was elsewhere: in the preview at 1440 × 900, from a fresh start,
      Units' top ended 555 px down the window instead of under the top bar, Hidden sensors' 743,
      Remote's 630, and Updates' once 959: below the window, out of sight (each run a little
      different with the timing). The card is now followed while its view settles (`reveal`,
      three seconds, by where it is laid out rather than where it glides from): scrolled to as
      soon as it shows, and again if it moves or the page grows; scrolling, a click or a key ends
      it. Settings' section list does the same.
- [x] **Ctrl K's Alerts and Diagnostics** opened Health and stayed at its top: neither section
      had the id the palette scrolls to. Each has one now, and lands below the top bar.
- [x] **Checked:** a new step of the accessibility sweep, from a fresh start for each: Ctrl K to
      Units, Updates, Hidden sensors, Remote, Alerts and Diagnostics, and the card's top is under
      the top bar, or the page is at its end with the card on screen. Against 2.0.2's build it
      found 13 problems in three runs (Updates below the window among them, and nothing to
      scroll to for Alerts and Diagnostics); none now. Also at 1280 × 720, 1920 × 1080 and
      2560 × 1440, and on a CPU slowed four times.
- [x] **Updates looked for daily by the clock.** Installed copies waited 24 hours between checks
      in one wait, and since Windows 8 a wait does not count the time the PC sleeps (Microsoft's
      documentation of waitable timers, which Rust's sleep uses there): a PC asleep at night
      looked every few days, not daily as the README says. A check that failed (the network not
      up yet after sign-in) also waited a whole day for the next. The checker now looks at the
      clock every hour, and checks a day after the last check that succeeded
      (`updates::due`; test: due daily by the clock, again after a failure, and after the clock
      went back). And a check's request has 30 s to be answered (the installer's download is not
      limited): one left hanging, as one under way when the PC goes to sleep can be, would have
      held every later check, and "Check now", until Clokrix restarted.
- [x] **Wording:** the README said "Alerts are not sent to phones yet" (they are, since 2.0) and
      nothing of 2.0.2's cards (now a paragraph in Looks, layouts and your PC); Ctrl K described
      Remote as "Phone companion on the LAN" (the phone app reaches the PC from anywhere since
      1.4), and finds the cards' setting under Appearance.
- Reviewed, nothing to change: the card layout's sums on 3,000 random sets of cards (no overlap,
  no gap left, never more columns than fit, the same cards always the same way; the slowest plan
  48 ms); in the preview, cards moved by the mouse, by touch, by the keys and put back, a drop
  where it started (nothing saved), Escape, a fan turned to a curve (two columns wide, the others
  around it), and every view with cards watched at 1280, 1440 and 1920 px for cards moving on
  their own (none: no card's height changed in 15 s); a low battery told once until charged;
  TURN on the relay and the phone; Intel's tuning; the push service worker.
- [x] **Locally:** types, 285 frontend tests, 807 core tests, the accessibility sweep (1,845
      checks), formatting, clippy for Windows, the size budget. The app's own tests, the
      updater's new one among them, run on Windows in CI.
- [x] **CI green on 860ab08** (run 41069297602; Linux, Windows with the smoke test, the relay
      and phone app with the end-to-end test, accessibility: 1,845 checks, the six new ones
      among them). On Windows, 59 tests of the app's own, `checks_are_due_daily_by_the_clock`
      among them. 47c8a9a's run was cancelled by the push of 860ab08.
- [x] **Field check (the owner, on Windows), passed** (2026-10-30: "everything is working"): just
      after Clokrix starts, Ctrl K → Units, and the top bar's Remote chip: the card at the top of
      the window; Ctrl K → Alerts: Health at its alerts.
- [x] Over the next days: Settings → Updates' last check never more than a day old, after nights
      asleep too (no night had passed with the build at the field check). **Reported passed** by
      the owner (2026-11-13: "those passed too, close them").
- [x] **Version 2.0.3** (the owner, 2026-10-30: "release 2.0.3"): `scripts/set-version.py
      2.0.3`; What's new in 2.0.3: Ctrl K lands on the card, updates looked for every day. Both
      are this PC's, so neither is marked for the phone app.
- [x] **2.0.3 released** (2026-10-30, on the owner's go: "release 2.0.3"). CI passed on 4cbd125
      (run 41102630192; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility). `main` fast-forwarded to it from 2.0.2's records, and
      Release run 41105871001 tagged `v2.0.3`, found the relay's address in `vyro.exe` and
      published the 14.1 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `57858631…`, `latest.json` `951386c5…`), and the
      `latest.json` installed copies read (`nanu1605/vyro-releases`' latest) is that file,
      offering 2.0.3 from there. Installed copies on 1.4.1 to 2.0.2 are offered it. Unsigned, as
      before ([`docs/signing.md`](docs/signing.md)). The relay was not deployed again: it serves
      8c53592's phone app and relay (run 40764531668). Built here, 8c53592's phone app and this
      commit's differ only in 2.0.2's and 2.0.3's notes (none for the phone), the Dashboard's
      `--cols` in the shared theme and the service worker's file list; the relay only in its
      burst test.
- [x] Found while releasing, left for after 2.0.3: the top bar's "Clokrix … is available" chip,
      whose title says "Open Settings → Updates", opens Settings without going to Updates. Fixed in
      2.0.4's review (below).

### 2.0.4 — after 2.0.3

The owner's "continue" after 2.0.3 (2026-10-31): a review. On `claude/vyro-2.0`; 2.0.4 on the
owner's go (2026-10-31: "Release 2.0.4 first", asked before 2.1's hardware support began).

- [x] **Links land on what they name.** The top bar's "Clokrix … is available" (titled "Open
      Settings → Updates"), the Dashboard's "Change profile" (under the Gaming and Silent
      profiles, whose Dashboard leaves the detail cards out), Gaming's "Turn it on in Settings"
      (frame rates not measured) and an alert's toast opened their view wherever the window was
      scrolled. They now go to Settings' Updates, Profile and Gaming cards and to Health's alerts,
      as Ctrl K does (`openSection`, followed while the view settles as in 2.0.3). In the preview
      at 1440 × 900 on 2.0.3's build, the chip left Updates 1,714 px down the window, and "Change
      profile" the Profile card above it.
- [x] **A view shows where it was left.** The views share the window's scroll, so each opened as
      far down as the one before it was: with the Dashboard scrolled to 800 px, Settings opened
      800 px down (359 on its first showing, as far as it then reached); with Settings at 1,000,
      Health. A sensor's History, opened from a view scrolled down, could have its chart, which
      comes first, above the window. Now each view keeps its own place, at first its top, and a
      link to a view from another shows it from its top: the Dashboard's Health and Low battery
      strips, its cards' "Gaming →" and "Health →", the live rail, the top bar's fan and GPU
      chips, Health's "Open Insights", My PC's displays, a sensor's History, a desktop widget's
      "Edit…", and the window opened again from the tray. The sidebar and Ctrl K's "Go to" find a
      view as it was left.
- [x] **An update's download that stalls ends.** The installer's download has no overall limit,
      and one that stalled (the network gone, the PC asleep mid-download) never ended: Settings →
      Updates stayed installing, Install and "Check now" held, until Clokrix restarted. Now it ends
      after 60 s without a byte (`STALL_TIMEOUT`: the HTTP client's read timeout, which a slow
      download keeps resetting), and Settings says "could not reach GitHub; check the internet
      connection" rather than the client's own words.
- [x] **Checked:** new steps in the accessibility sweep: Ctrl K to Settings' Gaming and Profile
      cards (where Gaming's link and "Change profile" go); the update chip after Check now, and
      "Change profile" under the Gaming profile, each with Settings left at its top; a view's
      place (the Dashboard scrolled, Settings and Health first shown at their top, each again
      where it was left). Against 2.0.3's build: 5 problems in 15 checks; none now. Gaming's link
      and an alert's toast do not show in the preview (its game never stops, and no alert fires
      in it).
- Reviewed, nothing to change: unwrap and expect outside tests (one, building the app at start);
  the app's waits (none of hours or days but the update checker's; devices every 5 minutes);
  every view's busy flags (each cleared however its call ends, now the install's too); the card
  layout's observers and listeners (all let go with their view); the phone app's tabs (each opens
  at its top, and tapping the open one scrolls up, by design).
- [x] **Locally:** types, 285 frontend tests, the accessibility sweep (1,854 checks), formatting,
      clippy for Windows, the size budget. The app's own tests run on Windows in CI.
- [x] **CI green on 2869093** (run 41187884387; Linux, Windows with the smoke test, the relay
      and phone app with the end-to-end test, accessibility: 1,854 checks, the nine new ones
      among them). On Windows, clippy and the app's own tests with the updater's change.
- [x] **Field check (the owner, on Windows), reported passed** (2026-11-13: "close the old field
      checks, they all passed"): scrolled down on the Dashboard, Settings opens at its top, and each
      view is where it was left on coming back to it; with the Gaming profile, the Dashboard's
      "Change profile" lands on Settings → Profile.

The owner's "continue" (2026-10-31), after asking what was left: the wrong reasons found while
answering, and others like them.

- [x] **A CPU Clokrix does not read says so.** Clokrix reads a CPU's temperature and power on AMD
      Ryzen only, through PawnIO. On any other (an Intel one), with PawnIO installed, as the MSI
      installs it: the Dashboard's CPU sensors and Power cards said "needs PawnIO", and the
      Power card where to get it; Health said "CPU temperature not available (needs PawnIO)";
      Diagnostics' sensor check said "Install or repair PawnIO". Now they say "not read on this
      CPU", and the check is information, with nothing to do (`PawnIoStatus::cpu_unread`, the
      CPU reader's own test; an older service answers without it, as before). Without PawnIO,
      its banner names only the board's sensors there. With PawnIO installed, a CPU reading
      still missing is "not reported" on those cards, as on the tiles, and Health's board notes
      say "Clokrix does not read this board's sensor chip", not "needs PawnIO and a supported
      sensor chip". The README's Install now says which CPUs, boards and memory PawnIO serves.
- [x] **Drives without health data.** Health said "Some drives do not report health (run as
      administrator)", but the service reads drive health with every right it takes. Such a
      drive sits behind a USB adapter or a RAID controller, which Storage names for each. Now
      "(Storage says why)".
- [x] **System power without a value** read "— estimated" on its tile: its own line hid the
      reason. "Estimated" now shows only under a value.
- [x] **GPU tuning's marker, gone when the card is at stock.** CI on Windows failed
      `a_write_refused_part_way_leaves_the_card_at_stock`: it saw the card at stock with the
      marker still there. The worker published "stock", let go of its state, and only then
      removed the marker, and the test looked in between. The marker now goes first, so whoever
      sees stock finds it gone. With a pause put in that gap here, the old order failed the
      test and the new one passed.
- [x] **Checked:** unit tests for Health's notes in each case, Diagnostics' check on a CPU Clokrix
      does not read, and the Dashboard's reasons. The preview's PawnIO and CPU are simulated
      and read, so it shows none of these lines.
- [x] **Locally:** types, 286 frontend tests, 806 core tests and the service's, the
      accessibility sweep (1,854 checks), formatting, clippy (Linux and for Windows), the
      size budget.
- [x] **CI green on b56b4c2** (run 41196231720; Linux, Windows with the smoke test, the relay
      and phone app with the end-to-end test, accessibility: 1,854 checks). On Windows, clippy,
      the core tests (the GPU tuning one among them) and the app's own. f2cc142 (run
      41195149701) had failed: the new Dashboard test's types (`pnpm check`, run here before
      that test was written) and, on Windows, the GPU tuning test above. a7dca8d's run was
      cancelled by f2cc142's push.
- [x] **Field check (the owner, on Windows), reported passed** (2026-11-13: "close the old field
      checks, they all passed"): nothing changes on the reference PC, whose CPU and board are read.
      On an Intel PC, if one is at hand: "not read on this CPU" on the CPU sensors and Power cards
      and in Health, and Diagnostics' sensor check as information.

The owner's next "continue" (2026-10-31): another look, at what labels say and at time.

- [x] **Power's subtitle says what it has.** The system total needs the CPU's power and the
      GPUs'. With the CPU's only (a PC whose graphics report no power), the Power card said "CPU
      + GPU", and with neither "Partial: GPU only". Now "Partial: CPU only", and nothing when
      neither is read.
- [x] **History's time axis past a change of daylight saving time.** Ticks were aligned to the
      clock's offset at the chart's start. On a chart across the change (the 24 h one tonight in
      America, the 7 days one this week in Europe), ticks of two hours or more then read 23:00
      or 01:00 for midnight, 05:00 for 06:00. Each now follows the clock, and one at an hour the
      change skips is left out. Shorter steps stayed round already.
- [x] **"Yesterday" in Hardware's changes** was 24 hours back. In the first hour after a 23-hour
      day (clocks forward) that was the day before yesterday, and yesterday's changes showed
      under a date. Now it is the calendar day before.
- [x] **Checked:** unit tests in New York's time zone across both changes, which fail on the old
      code (a 6-hour tick at 05:00; "Mar 14, 2027" for yesterday) and pass now.
- [x] **Locally:** types, 288 frontend tests, the accessibility sweep (1,854 checks), the size
      budget. No Rust changed.
- [x] **CI green on cb29243** (run 41214319915; Linux, Windows with the smoke test, the relay
      and phone app with the end-to-end test, accessibility: 1,854 checks). Its relay job hung
      37 minutes installing the end-to-end run's browser, before any test; cancelled and run
      again once, it passed.
- [x] **Field check (the owner, on Windows), reported passed** (2026-11-13: "close the old field
      checks, they all passed"): none on the reference PC, unless a change of daylight saving time
      falls in its time zone: then History's ticks across it on round hours, and midnight as the
      day's name.
- [x] **Version 2.0.4** (the owner, 2026-10-31: "Release 2.0.4 first"): `scripts/set-version.py
      2.0.4`; What's new in 2.0.4: links land on their card, each view where you left it, missing
      readings say why, an update that stalls ends, time across a clock change. All are this
      PC's, so none is marked for the phone app.
- [x] **2.0.4 released** (2026-10-31, on the owner's go: "Release 2.0.4 first"). CI passed on
      1e25e68 (run 41245678943; Linux, Windows with the smoke test, the relay and phone app with
      the end-to-end test, accessibility). `main` fast-forwarded to it from 2.0.3's records, and
      Release run 41247029962 tagged `v2.0.4`, found the relay's address in `vyro.exe` and
      published the 14.1 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `cd627df2…`, `latest.json` `5d47ed15…`), and the
      `latest.json` installed copies read (`nanu1605/vyro-releases`' latest) is that file,
      offering 2.0.4 from there. Installed copies on 1.4.1 to 2.0.3 are offered it. Unsigned, as
      before ([`docs/signing.md`](docs/signing.md)). The relay was not deployed again: it serves
      8c53592's phone app and relay (run 40764531668). Of what the phone app is built from, only
      the notes changed since (2.0.3's and 2.0.4's, none for the phone); the relay not at all.

### 2.1.0 — Intel CPUs, ASUS boards, DDR4 on Intel

The owner's "i can test on the hardware" (2026-10-31), answering the list of what was left, whose
hardware support each needed a PC with the part. Built for the owner's test PC, from their answers
that day: a 12th to 14th gen Intel Core, an ASUS board, DDR4 on Intel; and 2.0.4 released first.
On `claude/vyro-2.0`. The decoders' tests use register values made up from the documentation;
the field check below ran it on the Intel PC, without its raw registers kept.

- [x] **PawnIO modules.** `IntelMSR.bin`, `SmbusI801.bin` and `IntelMCHBAR.bin`, unmodified, from
      the PawnIO.Modules 0.2.11 release archive, whose other files match the five already
      vendored byte for byte; pinned in `SHA256SUMS` (the unit test checks all eight) and listed
      in the third-party notices. 0.2.11's `IntelMSR` allows every register read below.
- [x] **Intel CPU sensors** (`intel_cpu`, Intel's SDM and Linux `coretemp`): package and per-core
      temperatures, TjMax (`MSR_TEMPERATURE_TARGET`, never guessed) less each digital readout,
      only when its valid bit is set, and the hottest core when the package's own sensor reads
      nothing valid; package, cores and graphics power from RAPL; the core voltage from
      `PERF_STATUS` bits 47:32; the effective clock from APERF; and heat or power limiting from
      the thermal status flags, which Health ("CPU is thermal throttling"), Insights and game
      sessions' markers already read. On a hybrid CPU the cores are "P-core #n" and "E-core #n",
      numbered across the CPU as Windows numbers them. "Not read on this CPU" (2.0.4) now means a
      CPU that is neither AMD Zen nor Intel family 6. The AMD and Intel readers share
      `cpu_msr` (counter rates, the RAPL unit both encode alike, which CPUs are read).
- [x] **Nuvoton NCT6791D to NCT6799D** (`sio::nct679x`), the chip of most ASUS boards (NCT6798D on
      their 600- and 700-series Intel ones) and many ASRock ones, and the NCT6701D of ASUS's
      X870 and B850 boards, read as a NCT6799D as Linux reads it: banked access, the register
      tables and voltage scales of Linux `nct6775`, and temperatures by source as it reads them
      (each temperature register and fan-control input reports the source its select register
      names; virtual ones are left out). ASUS boards get the names every ASUS mapping in
      LibreHardwareMonitor shares: Motherboard (SYSTIN), CPU Socket (CPUTIN), CPU (PECI),
      Chipset (the PCH source), CPU Fan and Chassis Fan 1, +5V and +12V through their dividers;
      the rest, which differs between boards, keeps the chip's names, as on other makers'
      boards. Read-only: fan control stays the MS-7E24's (decision 24), and an ASUS board's
      Cooling tab says why. One write, in `docs/control-safety.md`: where the firmware locked
      the monitor's I/O ports (register 0x28, bit 4) and the monitor does not answer, that bit is
      cleared, as Linux `nct6775` and LibreHardwareMonitor do; a monitor the firmware left off
      stays off.
- [x] **Memory on Intel** (`ram`): the SMBus through `SmbusI801`; DDR4 modules' own sensors
      (TSE2004av at 0x18 to 0x1F, identified as Linux `jc42` does), looked for where no DDR5 hub
      answers, so on AM4 too; and the running timings of the Alder Lake and Raptor Lake memory
      controller from MCHBAR (memtest86+'s offsets): the data rate, CL, tRCD, tRP and tRAS. The
      Memory card leaves out the timings a controller does not give, rather than showing 0.
- [x] **Wording:** the CPU sensors card's "Package (Tdie)" (AMD's word) is "Package", with
      "Hottest core" where per-core temperatures are read; Health and Diagnostics name AMD Ryzen
      and Intel Core as the CPUs read; the README lists what is read and what is not field-checked.
- [x] **`vyro-live`** dumps Intel's MSRs per processor, a NCT679x's registers with its lock,
      monitor and vendor ID (read only: it never unlocks), the DDR4 sensors' registers and the
      Intel controller's MCHBAR registers.
- [x] **Locally:** types, 288 frontend tests, 826 core tests and the service's, formatting,
      clippy (Linux, and for Windows with the app), the accessibility sweep (1,854 checks), the
      size budget.
- [x] **Found on reading it all again before CI's result** (each fixed and pushed): selecting a
      slot clears `LpcIO`'s list of ports it lets through, so after clearing the lock every read
      of the monitor would have been refused (the ranges are now found again before
      configuration mode ends); a NCT679x reporting its base + 5 would have been rejected (the low
      bits are masked, as Linux does); the NCT6701D (0xD806) was named a NCT6799D; a core whose
      temperature stopped reading kept its last value; bit 0 of the thermal status is PROCHOT,
      the throttle point (TjMax less any offset), not "at TjMax".
- [x] **CI green on cacf0fd** (run 41250245121; Linux, Windows with the smoke test, the relay and
      phone app with the end-to-end test, accessibility). On Windows, clippy and the core tests
      (the eight modules' hashes among them), and a clean install with PawnIO on the runner: the
      service answered and read 34 sensors, and the app's smoke test passed. Test build
      `vyro-windows-cacf0fd`, with `vyro-live.exe`. ead63e5's and 109b57d's runs were cancelled
      by the pushes of those fixes.
- [x] **Field check (the owner, on the Intel PC), passed** (2026-11-11: "Everything worked on
      intel PC"): [`docs/field-check-2.1.md`](docs/field-check-2.1.md). The PC is a friend's, so
      no `vyro-live.json` from it: the decoders stand on the owner's check in the app, with no
      raw registers kept to compare a later report against. The `vyro-live.json` sent first came
      from the reference PC, not elevated: the Intel provider off there ("not an Intel Core
      CPU"), every PawnIO read refused for want of administrator rights, the rest reading.
- [x] **Version 2.1.0** (the owner, 2026-11-11: "release 2.1.0"): `scripts/set-version.py
      2.1.0`; What's new in 2.1.0: Intel CPUs read, ASUS boards' sensors, memory on Intel. All
      are this PC's, so none is marked for the phone app.
- [x] **2.1.0 released** (2026-11-11, on the owner's go: "release 2.1.0"). CI passed on 7de6bf5
      (run 42979892370; Linux, Windows with the smoke test, the relay and phone app with the
      end-to-end test, accessibility). `main` fast-forwarded to it from 2.0.4's records, and
      Release run 42983461336 tagged `v2.1.0`, found the relay's address in `vyro.exe` and
      published the 14.1 MB MSI, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `2c25b49e…`, `latest.json` `9d06ba16…`), and the
      `latest.json` installed copies read (`nanu1605/vyro-releases`' latest) is that file,
      offering 2.1.0 from there. Installed copies on 1.4.1 to 2.0.4 are offered it. Unsigned, as
      before ([`docs/signing.md`](docs/signing.md)). The relay was not deployed again: it serves
      8c53592's phone app and relay (run 40764531668). Of what the phone app is built from, only
      the notes changed since (2.0.3's to 2.1.0's, none for the phone) and two bindings' doc
      comments; the relay not at all.

### 2.2.0 — Vyro is now Clokrix

The owner's "Changing the name to "Clokrix" from "Vyro"" (2026-11-11), with the new logo and app
icon as three SVGs, and "Plan the whole thing before building": planned first and built from the
approved plan. The owner's answers that day: the relay moves to a new address (`clokrix-relay`;
phones pair again once), the logo keeps its magenta and cyan, the publisher is "Clokrix", and a
tighter X at 16 to 32 px. On `claude/vyro-2.0`.

- [x] **The rename.** Folders (`crates/clokrix-core`, `crates/clokrix-service`), packages and names
      everywhere: `clokrix.exe`, `ClokrixService` ("Clokrix Sensor Service"),
      `\\.\pipe\clokrix-engine`, `app.clokrix.monitor`, `%ProgramData%\Clokrix`, the `CLOKRIX_*`
      variables, the pages' `clokrix.*` keys, the field tools (`clokrix-live.exe` and the rest,
      in CI's `clokrix-windows-<sha>`), the MSI `Clokrix_<version>_x64_en-US.msi`, the publisher
      "Clokrix" and "Clokrix contributors". The records (this file, the versioned field checks)
      rename the product and today's code paths, and keep branch, artifact and released file
      names as they were. A compiled Python cache, tracked by mistake since 1.7, is not any more.
- [x] **Kept on purpose**, each with a comment where it is: the MSI's upgrade code (so the Clokrix
      MSI replaces an installed Vyro as an upgrade) and the updater's signing key; the relay's
      socket protocol `vyro.1`, the sealing's salt `vyro-relay-1` and tag `vyro1`
      (`vectors.json`), and the DPAPI entropy `vyro relay keys` (the stored relay keys must still
      open); the companion's port 8976; the legacy logon task "Vyro"; the fixture generators
      (they build only against 0.1.4 to 0.3.0).
- [x] **Carried over from an installed Vyro** (`clokrix_core::rename`), once Vyro is gone (no
      longer in Windows' installed programs, which the upgrade updates before Clokrix first
      starts; Vyro's service can linger a while, marked for deletion). The installed service
      renames `%ProgramData%\Vyro` (history, alert rules, fan settings) when it passes the same
      ownership check as before (an untrusted one is never adopted), or uses it in place for a
      run while it is in use; a console run leaves it alone. The app, before Tauri opens the
      window, moves `%APPDATA%` and `%LOCALAPPDATA%\app.vyro.monitor` (settings, layouts,
      widgets, paired devices, WebView2's data with the page's own, logs; entry by entry if the
      folder is in use), rewrites the "Vyro" Run entry for `clokrix.exe` and removes Vyro's
      notification registration; then it moves `Pictures\Vyro` and `Documents\Vyro Reports`.
      The page's `vyro.*` keys move to `clokrix.*`; the companion still reads the old cookie and
      hands over the new one. Notifications carry the app's icon (`IconUri`). The MSI's
      components have new GUIDs; its uninstall also removes Vyro's Run entry and registration.
- [x] **The logo.** `assets/brand`: the owner's three SVGs without the editor's data (they render
      pixel for pixel the same) and the tighter X for 16 to 32 px. `scripts/icons.mjs`, which
      replaces `phone-icons.mjs`, makes the ICO (its 32 px picture first: Tauri's window and
      tray icon), the PNGs, the phone app's icons, the notification icon, and the installer's
      banner and dialog pictures. The app draws the logo from its own shapes (`brand.ts`; the
      same pixels as the file): the sidebar (with its pixel scatter, the X alone when folded),
      the phone app's bar and the companion page (without), and share cards. Its main strokes
      follow the theme, white or Daylight's #15151F; magenta and cyan never change (decision 32).
- [x] **Budgets** (`scripts/bundle_budget.py`): the companion page 34 to 35 kB and the phone app
      44 to 45 kB, for the logo drawn in the page, 0.8 kB of each (2.1.0: 33.8 and 43.8 kB; now
      34.8 and 44.7, and 34.0 and 43.9 with the logo left out). Moving old keys stays in the
      desktop app: the phone app has a new address, and the companion keeps only the look, which
      the PC sends again.
- [x] **The relay** is a new Worker, `clokrix-relay`
      ([`docs/remote.md`](docs/remote.md#the-relays-new-address-22)): builds read
      `CLOKRIX_RELAY_URL`, and the Release workflow stops if only `VYRO_RELAY_URL` is set. The old
      `vyro-relay` keeps serving PCs still on Vyro until the owner deletes it.
- [x] **CI checks the upgrade:** the released Vyro 2.1.0 MSI (pinned SHA-256), run once and left
      as a user leaves it, then this build's MSI over it, as the updater installs it: one
      program, Clokrix by Clokrix; Vyro's service and folder gone; the history, both app folders
      (with WebView2's data), "Start with Windows" and the notification registration carried
      over; the app's smoke test passing; and the uninstall removing both names' entries.
- [x] **Version 2.2.0**: `scripts/set-version.py 2.2.0`; What's new: "Vyro is now Clokrix" and
      "Pair your phones again", not for the phone app (a phone pairing anew hears no news).
- [x] **Locally:** types, 295 frontend tests, 834 core tests and the service's, the relay's 41,
      formatting, clippy (Linux, and for Windows with the app), the accessibility sweep (1,854
      checks), the size budget.
- [x] **Found by CI's accessibility sweep** (fixed and pushed): the folded sidebar's X had the
      class `mark`, as the sidebar's highlight has, and comes before it, so the sweep took the X
      for the highlight. Every view then waited the full 15 s for a highlight "N px off the
      selected view" (the X's distance from it), and on GPU tuning the stability test ended in
      that wait, taking its Stop button away: run 43004709347 failed there after 36 minutes, as
      the sweep here had (put down at first to this machine's slowness). The X's class is
      `logo-mark` now, and the sweep looks for the highlight in the tab list only; the highlight
      itself always followed the selected view.
- [x] **Found by CI's upgrade check** (each fixed and pushed): after the upgrade,
      `Program Files\Vyro` still held "Uninstall Vyro.lnk" (run 42999635448). Tauri's template
      keeps its shortcuts' key paths in HKCU, which Windows Installer does not look at while it
      removes Vyro, so the MSI now deletes Vyro's shortcuts by name (that one, the Start menu's
      and the desktop's; each folder only once empty) and `HKCU\Software\Vyro` (011a7b3). Then
      the notification registration's icon was a verbatim path (`\\?\C:\…`, as Tauri gives the
      app's folder), which Windows does not take for an icon; it is written plain now (1abaf5a,
      after run 43002142410).
- [x] **CI green on 9ee4e2b** (run 43010036125; Linux, Windows with the smoke test, the relay and
      phone app with the end-to-end test, accessibility: 1,854 checks in 503 s). On Windows, a
      clean install (the service answered and read 31 sensors, the app's smoke test passed, and
      the uninstall left nothing of Clokrix's but its data), then the upgrade from Vyro 2.1.0:
      one program, Clokrix by Clokrix; Vyro's service, folder and shortcuts gone; the history,
      both app folders (with WebView2's data), "Start with Windows" and notifications (with the
      icon) carried over; the app's smoke test passing; and the uninstall after it removing both
      names' Run entries and registrations, keeping the data. The MSI is 13.95 MB. Test build
      `clokrix-windows-9ee4e2b`.
- [x] **Relay deployed** (2026-11-11, on the owner's go: "deploy the relay"). Relay run
      43015537665 from `claude/vyro-2.0` (2990da0) checked and tested the relay, then deployed
      `clokrix-relay` at its workers.dev address (version `531fbe97`): the Worker with its rooms
      and its push key (a new one, made the first time a phone asks), and the phone app's 39
      files. Not opened from here: this session's network does not reach workers.dev.
      `vyro-relay` was left as it was, for PCs still on Vyro.
- [x] **`CLOKRIX_RELAY_URL` set** (the owner's) to that address: Release run 43019341840 built
      with it and found it in `clokrix.exe`.
- [x] **Field check (the owner, on Windows), passed** (2026-11-11: "Everything is working, here
      is the field check"): [`docs/field-check-2.2.md`](docs/field-check-2.2.md). Vyro 2.1.0
      updated itself to 2.2.0 and opened again as Clokrix, with its icons and one Clokrix in
      Apps; everything Vyro kept was there, with history from before the update and the share
      cards and reports in the renamed folders; after a restart, the Clokrix Sensor Service and
      the sensors as before; the logo in the themes, on notifications and on share cards; the
      phones paired again at `clokrix-relay`, and a test notification arrived.
- [x] **2.2.0 released** (2026-11-11, on the owner's go: "release 2.2.0"). CI passed on 30b9fb8
      (run 43015948992; Linux, Windows with the smoke test, the clean install and the upgrade from
      Vyro 2.1.0, the relay and phone app with the end-to-end test, accessibility). `main`
      fast-forwarded to it from 2.1.0's records, and Release run 43019341840 tagged `v2.2.0`,
      found the relay's new address in `clokrix.exe` and published the 13.96 MB
      `Clokrix_2.2.0_x64_en-US.msi`, `latest.json` and checksums here and to
      `nanu1605/vyro-releases` (not renamed); GitHub's own digests of the files published here
      match the checksums the run printed (MSI `2a0678ed…`, `latest.json` `5c2eb894…`), the MSI
      downloaded from `nanu1605/vyro-releases` has the same SHA-256, and the `latest.json`
      installed copies read (`nanu1605/vyro-releases`' latest) is that file, offering 2.2.0 from
      there. Installed copies on 1.4.1 to 2.1.0 are offered it. Unsigned, as before
      ([`docs/signing.md`](docs/signing.md)). The relay serves this release's phone app and relay:
      only these records changed after 2990da0, from which it was deployed.
- [x] **`vyro-relay` deleted** (2026-11-12, the owner, in Cloudflare: "deleted vyro-relay";
      [`docs/remote.md`](docs/remote.md#the-relays-new-address-22), step 3). PCs still on Vyro
      lost their built-in relay with it: once updated to Clokrix (the updater offers it), their
      phones pair again at `clokrix-relay`.
- [x] **`VYRO_RELAY_URL` deleted** (2026-11-12, the owner: "deleted VYRO_RELAY_URL"), the
      repository variable with the old relay's address. Builds read only `CLOKRIX_RELAY_URL`;
      the Release workflow's guard against the old variable set alone is idle now. The first CI
      run after it (43182540437, on 6f4c126) still built `clokrix-relay`'s address into
      `clokrix.exe`.

### 2.3.0 — Gigabyte boards, more memory timings, ASUS fan control, NVAPI

The owner's "complete all the new features and remaining build. I will do the field check once
everything build" (2026-11-11), answering what was left to build. Built from that list on
`claude/vyro-2.0`. The decoders' tests use register values made up from the documentation
(each fixture says "constructed"): none of this has run on such hardware yet.

- [x] **Gigabyte boards: the ITE IT8620E to IT8698E** (`sio::ite`), found at 0x2E after the
      Nuvoton chips: ITE's key and exit, the environment controller (logical device 4) through
      its address and data ports, the voltages (12 mV a count; +3.3V standby, the battery and
      AVCC3 halved inside), the six temperatures (4 to 6 where register 0x77 makes them
      temperatures) and the 16-bit fans the firmware enabled, as Linux `it87` and
      LibreHardwareMonitor read them. On the chips with register banks, a bank another program
      left selected is switched to bank 0 for the read and put back. Gigabyte boards get what
      every Gigabyte mapping in LibreHardwareMonitor shares (System, Chipset, CPU, PCIe x16, VRM
      MOS; CPU Fan and System Fan 1 to 3; Vcore, +3.3V, +12V and +5V through their dividers),
      with X570's and B550's own arrangement; the rest keeps the chip's names. Not read: the
      second ITE chip of many Gigabyte boards (an IT8792E or IT87952E at 0x4E), which sits
      behind the board's embedded controller. Read-only: no ITE control is built.
- [x] **Memory timings on AM4** (`ram::decode_ddr4`): Zen to Zen 3 with DDR4, the CPU's model
      saying it (their controller has no type field, as Linux `amd64_edac` decides it), in the
      ZenStates-Core field layout: the data rate in thirds of the reference clock (DDR4-3466 and
      3733 shown as sold), 2T and gear-down, and tRFC, tRFC2 or tRFC4 by the refresh mode in
      use. The Memory card shows DDR4's tRFC without a tRFCsb.
- [x] **Memory timings on more Intel CPUs** (`ram::decode_intel` by `ImcLayout`), with memtest86+'s
      readers: Comet Lake-S (10th gen desktop; Skylake's controller), Rocket Lake (11th gen;
      Ice Lake's) and Meteor and Arrow Lake (Core Ultra 100 and 200S), beside Alder and Raptor
      Lake: the data rate and CL-tRCD-tRP-tRAS. `IntelMCHBAR` maps each one's register window.
- [x] **ASUS fan control: the write path and the first step of a board's check**
      (`sio::control679x`): each PWM output's mode, duty and output registers (Linux
      `nct6775`'s), taking an output by clearing its mode bits and keeping its tolerance,
      every write read back, the BIOS state saved first with each output's mode, and only what
      Clokrix took put back (outputs 6 and 7 report their curve's duty in their duty register).
      Decision 24 stands: no ASUS board is on the allow-list, so the app drives none.
      `clokrix-fans` dumps a NCT679x and `--try` sets one output of an ASUS board for 10 s, then
      puts the BIOS state back: the first step of adding a board in
      [`docs/control-safety.md`](docs/control-safety.md), which lists the new rules and tests.
- [x] **NVAPI's offsets** (`gpu_tune::nvidia::Nvapi`): for a clock NVML gives no offset range,
      and for one NVML refuses to set where NVAPI allows the same range, the P-state 2.0 calls
      MSI Afterburner uses (`NvAPI_GPU_GetPstates20`'s structure from NVIDIA's MIT SDK, checked
      field by field; `SetPstates20` by its id). The power limit stays NVML's; the service's
      log names the interface each clock uses.
- [x] **Extras from the rename:** the social preview (`assets/brand/clokrix-social.png`, 1280 ×
      640, uploaded by hand: Settings → General → Social preview) and the README's note that the
      name and logo are not covered by the code's licences. The relay's own domain stays open: it
      needs a domain of the owner's. The owner uploaded the picture (2026-11-12: "uploaded the
      social preview"): the repository page's `og:image` is an uploaded one now, not the card
      GitHub draws (the picture itself is out of this session's network).
- [x] **`clokrix-live`** dumps an ITE chip's registers and names the memory controller layout
      it read.
- [x] **Found on reading it again before pushing:** Zen 2's Van Gogh and Mendocino run LPDDR5,
      so they are not read as DDR4; a bank register that reads all ones (nothing answering) is
      left alone; the NCT6687's restore refuses a NCT679x's saved state and the other way round.
- [x] **Locally:** types, 295 frontend tests, 866 core tests and the service's, formatting,
      clippy (Linux, and for Windows with the app).
- [x] **CI green on df3c0a2** (run 43034751154; Linux, Windows with the smoke test, the relay and
      phone app with the end-to-end test, accessibility: 1,854 checks in 596 s). The relay and
      accessibility jobs failed twice in their browser install, before any test ran: GitHub's
      runners could not reach Ubuntu's package mirror. Re-run after it came back, both passed.
      On Windows, a clean install (the service answered and read 29 sensors, the app's
      smoke test passed), then the upgrade from Vyro 2.1.0. The MSI is 13.98 MB. Test build
      `clokrix-windows-df3c0a2`; 92ff816's run was cancelled by the push of df3c0a2.
- [x] **Field check (the owner), reported done** (2026-11-13: "2.3 field check done"):
      [`docs/field-check-2.3.md`](docs/field-check-2.3.md): the owner's PC as before, NVAPI's or
      NVML's offsets on its card, the ASUS board's tries on the Intel PC, and a Gigabyte board,
      AM4 or the newer Intel CPUs where one is at hand. No difference was reported, and no files
      came with it (`clokrix-live.json`, `clokrix-fans.json`, the `--try` files), so which of its
      sections had a PC at hand is not recorded, and no raw registers are kept to compare a later
      report against. Nor was the interface `service.log` names for the card's offsets (`gpu
      tuning: … offsets through NVML` or `NVAPI`), so 1.6's question, whether NVML takes offsets
      on GeForce, stays open.
- [ ] **The ASUS board on the allow-list**, from its tries, then the control field check on it
      (decision 24). It needs the board's `clokrix-fans.json`, its `clokrix-fans-try-N.json`
      files and the header each output moved: none came with the field check. The owner,
      2026-11-21: "Let's do the ASUS fan control field check", then "i don't have an asus PC with
      me rn", then "let's leave ASUS fan field check and the VPS TURN server for now". Put aside,
      then; when the ASUS PC is at hand, CI builds a fresh `clokrix-fans` (run by hand), and
      [`docs/field-check-2.3.md`](docs/field-check-2.3.md) §2 has the steps.
- [x] **Version 2.3.0** (the owner, 2026-11-12: "release 2.3.0"; no field check was reported
      before it, so the two items above stay open): `scripts/set-version.py 2.3.0`; What's new in
      2.3.0: Gigabyte boards' sensors, more memory timings, GPU tuning on more GeForce cards. All
      are this PC's, so none is marked for the phone app. The phone app the relay serves
      (2990da0's) behaves as 2.3.0's would: nothing it uses changed since but these notes.
- [x] **2.3.0 released** (2026-11-12, on the owner's go: "release 2.3.0"). CI passed on e3ddfe5
      (run 43187799352; Linux, Windows with the smoke test, the clean install (31 sensors) and the
      upgrade from Vyro 2.1.0, the relay and phone app with the end-to-end test, accessibility:
      1,854 checks in 555 s). `main` fast-forwarded to it from 2.2.0's records, and Release run
      43190704153 tagged `v2.3.0`, found the relay's address in `clokrix.exe` and published the
      13.98 MB `Clokrix_2.3.0_x64_en-US.msi`, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `5b6007f7…`, `latest.json` `17c34dc2…`), the MSI downloaded
      from `nanu1605/vyro-releases` has the same SHA-256, and the `latest.json` installed copies
      read (`nanu1605/vyro-releases`' latest) is that file, offering 2.3.0 from there. Installed
      copies on 1.4.1 to 2.2.0 are offered it. Unsigned, as before
      ([`docs/signing.md`](docs/signing.md)). The relay was not deployed: it serves 2990da0's
      phone app (Relay run 43015537665), which behaves as this release's would.

### 2.4.0 — Gigabyte's second chip, Gigabyte fan control, Tiger Lake's memory timings

The owner's "start building all three" (2026-11-12), after asking what was left to build and
being given these three: the second ITE chip of Gigabyte boards, fan control on Gigabyte boards,
and memory timings on Intel 11th gen laptops (Tiger Lake). Built on `claude/vyro-2.0`. The tests
use register values made up from the documentation (each fixture says "constructed"): none of
this has run on such hardware yet. Tiger Lake's timings came second: the first session could not
reach Intel's datasheets and dumped the controller instead; the owner's "go with recommended step
for 3" (2026-11-12) had a session on an environment that reaches Intel's hosts build the decoder.

- [x] **The second ITE chip of Gigabyte boards** (`sio::win::detect_second`, `sio::ite`): the
      IT8790E, the IT8792E (whose ID the IT8791E and IT8795E share) and the IT87952E at 0x4E,
      looked for when the first chip is an ITE one. As Linux `it87` and LibreHardwareMonitor
      reach it: its ID read without the key first, since these chips stay in configuration mode
      for the board's embedded controller; the key (ending 0xAA on 0x4E) only when nothing
      answers; configuration mode never left; the logical device selected before selected again.
      It has its own PawnIO handle, since `LpcIO` lets through the ports of the chip its slot last
      found. Three fans, three temperatures and nine voltage inputs at 11 mV a count
      (LibreHardwareMonitor's, matching Gigabyte's software; Linux uses 10.9), 12 mV on the
      IT8790E. Named as every Gigabyte mapping of LibreHardwareMonitor names them: System Fan 5 /
      Pump, System Fan 6 / Pump and System Fan 4, External 2 and System 2; on the boards it maps,
      by their whole name, the PCIe temperature and the voltages it names (the X570 and B550
      AORUS family, Z390 AORUS PRO, Z690 and Z790 AORUS, X870 and X870E AORUS). Its other
      voltages are not shown (its standby rail and battery repeat the first chip's), and its
      unnamed channels say "(second chip)". Its sensors are keyed from 32 (`fan.32`), clear of the
      first chip's, and come after them; none feeds the board's own readings. A failure of the
      second chip leaves the first chip's readings as they are. `clokrix-live` dumps it
      (`sioRaw.second`).
- [x] **Fan control on Gigabyte boards: the write path and the first step of a board's check**
      (`sio::control_ite`): each PWM output's control register (bit 7 the chip's automatic mode,
      which Gigabyte's Smart Fan curves run on; the low bits the temperature it follows) and duty
      register, and for outputs 1–3 their bit in the fan main control register, Linux `it87`'s.
      Taking an output keeps the temperature it follows (LibreHardwareMonitor writes 0x7F on the
      IT8689E instead: the tries will show if that matters); giving it back writes the duty only
      while the output is manual (on the curve its duty register is read-only), then the control
      register, then the main-control bit. Every write is read back, in bank 0 with the bank found
      put back. A chip whose fan control register has every fan off with active-low polarity is
      not written, as Linux refuses it. Five outputs on the IT8620E, IT8686E and IT8688E (where
      Linux and LibreHardwareMonitor differ, the fewer), six on the others. Only the first chip:
      the second chip's fans are the embedded controller's, which LibreHardwareMonitor stops
      through a memory window on AMD's LPC bridge; that is not built. Decision 24 stands: no
      Gigabyte board is on the allow-list. `clokrix-fans` dumps an ITE chip and `--try` sets one
      output of a Gigabyte board for 10 s, then puts the BIOS state back; `--restore` now checks
      the saved state is this chip's before writing.
- [x] **Found on reading it again:** the NCT679x and NCT6687 restores refuse an ITE chip's saved
      state (it carries the fan main control register) and the ITE restore a Nuvoton one.
- [x] **Locally:** types, 295 frontend tests, 883 core tests and the service's, formatting,
      clippy (Linux, and for Windows with the app).
- [x] **CI green on 142b674** (run 43248875686; Linux, Windows with the smoke test, the relay and
      phone app with the end-to-end test, accessibility: 1,854 checks in 654 s). On Windows, a
      clean install (the service answered and read 31 sensors, the app's smoke test passed), then
      the upgrade from Vyro 2.1.0. The MSI is 14 MB. Test build `clokrix-windows-142b674`, with
      `clokrix-live.exe` and `clokrix-fans.exe`.
- [x] **Tiger Lake's memory timings** (`ram::decode_intel`, `ImcLayout::TigerLake` and
      `TigerLakeH`): the data rate and CL-tRCD-tRP-tRAS, from Intel's 11th Generation Intel Core
      Processors datasheets, revision 003: volume 2a (document 631122) for UP3, UP4 and H35
      (model 0x8C) and volume 2b (643524) for H (0x8D); volume 1 (631121, table 15-1) gives the
      CPUIDs, 806C1h/806C2h and 806D1h. The two volumes have the same fields in blocks at
      different places: channel 0 at 0x4000, channel 1 at 0x4400 and the shared registers at
      0x5000 on UP3/UP4, at 0xE000, 0xE800 and 0xD800 on H; the second controller 0x10000 above
      the first on both. The channel read is the first with a DIMM size in MAD_DIMM_CH0/CH1
      (bits 6:0 and 22:16); MAD_INTER_CHANNEL's DDR_TYPE (bits 2:0) must say DDR4 or LPDDR4.
      TC_PRE gives tRP (bits 6:0), tRAS (40:33) and tRCD (47:41), TC_ODT tCL (22:16), all in tCK.
      The data rate is SA_PERF_STATUS's QCLK_RATIO (bits 9:2) × BCLK_FREQ, × 4/3 on the
      133.34 MHz reference (bit 10 clear), × 2 in gear 1 or × 4 in gear 2 (SC_GS_CFG bit 31;
      MC_BIOS_REQ has the DDR bus at QCLK in gear 1 and twice it in gear 2). **Not read:**
      LPDDR5 (its timings count WCK cycles, and the datasheets give no ratio to the data rate),
      and gear 2 with NO_GEAR2_PARAM_DIVIDE set (SC_GS_CFG bit 30: the timings in DCLKs, with no
      conversion given); both show "not read", as does a controller with no DIMM mapped or its
      clock's ratio at 0. The other timings stay unread, as on Intel's other controllers.
      `clokrix-live` writes the decoded registers and, beside them in `ramRaw.imc.dump`, 404 raw
      ones: in both controllers the first 64 registers of channel 0's, channel 1's and the
      broadcast block and eight shared ones, and the memory clock's four. It replaces 2.4's first
      dump, which had read UP3's places on H as well.
- [x] **Locally, with the decoder:** 887 core tests and the service's, formatting, clippy (Linux,
      and for Windows with the app).
- [x] **CI green on cae8d25** (run 43263578495; Linux, Windows with the smoke test, the relay and
      phone app with the end-to-end test, accessibility: 1,854 checks in 550 s). On Windows, a
      clean install (the service answered and read 31 sensors, the app's smoke test passed), then
      the upgrade from Vyro 2.1.0. The MSI is 14 MB. Test build `clokrix-windows-cae8d25`, with
      `clokrix-live.exe` and `clokrix-fans.exe`.
- [x] **CI green on ce44498** (run 43267664669), the records commit above.
- [x] **Field check (the owner), reported done** (2026-11-12: "field check completed"):
      [`docs/field-check-2.4.md`](docs/field-check-2.4.md). No difference was reported, and no
      files came with it (`clokrix-live.json`, `clokrix-fans.json`, the `--try` files, a CPU-Z
      screenshot), so which of its sections had a PC at hand is not recorded, and no raw registers
      are kept to compare a later report against.
- [ ] **A Gigabyte board on the allow-list**, from its tries, then the control field check on it
      (decision 24). It needs the board's `clokrix-fans.json`, its `clokrix-fans-try-N.json` files
      and the header each output moved: none came with the field check.
- [x] **Version 2.4.0** (the owner, 2026-11-12: "release 2.4.0"): `scripts/set-version.py
      2.4.0`; What's new in 2.4.0: Gigabyte's second sensor chip, memory timings on 11th gen
      laptops. Fan control on Gigabyte boards is not in it, as no board can use it yet. All are
      this PC's, so none is marked for the phone app. The phone app the relay serves (2990da0's)
      behaves as 2.4.0's would: nothing it uses changed since but these notes.
- [x] **2.4.0 released** (2026-11-12, on the owner's go: "release 2.4.0"). CI passed on 26623cc
      (run 43287868850 on the push, and run 43291547793 on the owner's pull request of this
      branch into `main`, [nanu1605/vyro#1](https://github.com/nanu1605/vyro/pull/1); Linux,
      Windows with the smoke test, the clean install and the upgrade from Vyro 2.1.0, the relay
      and phone app with the end-to-end test, accessibility: 1,854 checks in 658 s). `main`
      fast-forwarded to it from 2.3.0's records, which GitHub counts as that pull request merged,
      and Release run 43298162406 tagged `v2.4.0`, found the relay's address in `clokrix.exe` and
      published the 14.13 MB `Clokrix_2.4.0_x64_en-US.msi`, `latest.json` and checksums here and
      to `nanu1605/vyro-releases`; GitHub's own digests of the files published here match the
      checksums the run printed (MSI `3a64a3b7…`, `latest.json` `ecbbb2ee…`), the MSI downloaded
      from `nanu1605/vyro-releases` has the same SHA-256, and the `latest.json` installed copies
      read (`nanu1605/vyro-releases`' latest) is that file, offering 2.4.0 from there. Installed
      copies on 1.4.1 to 2.3.0 are offered it. Unsigned, as before
      ([`docs/signing.md`](docs/signing.md)). The relay was not deployed: it serves 2990da0's
      phone app (Relay run 43015537665), which behaves as this release's would.

### 2.5.0 — Settings as tiles in a window, shorter lists, Clokrix Free and Pro, glass

The owner's four requests (2026-11-13), planned before building as asked ("i have some new
features, plan them before implementing"):

> 1. in settings when i click any of the sections (attached screenshot) like appeareance,
>    gaming ,general, and more. That section should pop out of the screen also add animations to
>    it.
> 2. I will sell this product so there will be 2 packages :
>    1. Free Version: Only dashboard will be available rest features will locked.
>    2. pro version: All the features will be available.
> 3. In settings>remote the "recents from your phone" shows lot of lines, show only latest 3 and
>    rest give "show more" option.
> 4. In health>recent events: show only latest 5 and rest give "show more" option. Also give
>    categories to sort the recent events, like memory, cpu, gpu, etc.

Their answers to the plan's questions: the code stays open source; "He will pay on the jainan
infotech website using razorpay platform. And once he has paid the pro version should be
activated for lifetime. Price: 100 USD."; a checkout of Clokrix's own on Cloudflare; one PC per
purchase; "only 7 days free trial"; a centred window for Settings' sections (decisions 42, 43).
On `claude/vyro-2.0`.

- [x] **Settings' sections in their own window** (`SettingsDialog.svelte`): a name in Settings'
      list opens its section in a centred window over the dimmed page, growing out of the name
      (scale and fade, `--dur-3`) and shrinking back into it on Escape, its × or a click beside
      it; under reduced motion a fade, with animation off nothing. The section's own card moves
      into the window, so nothing runs twice, and its place in the page keeps its size. Ctrl K,
      the update and Remote chips, the Dashboard's "Change profile" and Gaming's "Turn it on"
      open sections the same way. Found while checking it:
  - **Focus:** the focus goes back to the section's name, also when Remote's card going back
    into the page moves the list's names a moment later.
  - **Switching sections:** opening another section from inside a window (Enter a key) no longer
    closes the new window too.
  - **Backdrops:** a dialog's dimmed backdrop no longer fades in under reduced motion or with
    animation off (every dialog, not only this one).
- [x] **Recent from your phones** (Settings → Remote): the latest 3, then "Show all N actions"
      (all 50 kept) and "Show fewer".
- [x] **Health's recent events:** the latest 5, then "Show all N events"; chips for each part of
      the PC with events (CPU, GPU, Memory, Storage, Board thermals, Fans, Voltages) with their
      counts, which show that part's events only. `src/listing.ts`, tested.
- [x] **Clokrix Free and Pro** ([`docs/pro.md`](docs/pro.md)):
  - **The checkout** (`licence/`, a Cloudflare Worker with one SQLite Durable Object, deployed by
    hand with `licence.yml`):
    - pays $100 through Razorpay's checkout, making the order only when Pay is pressed;
    - checks Razorpay's signature and the payment ($100 in US dollars, captured, for an order it
      made), and gives one key per order, from the page or Razorpay's webhook, whichever comes
      first; a refund turns the key off;
    - gives the app the key of the purchase it opened, once;
    - binds each key to one PC (a salted hash of Windows' installation id), moves it at most once
      in 30 days, frees it, and signs an Ed25519 activation the app checks offline;
    - limits each address to 40 requests a minute.
    Its tests run it in workerd with Razorpay played by a local server; CI runs them.
  - **In the app** (`clokrix_core::edition`, `src-tauri/src/edition.rs`):
    - the 7-day trial from the first start of 2.5, then Free unless an activation for this PC
      checks out;
    - Buy Pro opens the checkout and collects the key by itself;
    - a key entered by hand, Move Pro here, Free this PC;
    - a look at the activation at most weekly, when online.
  - **Free:** locked views show what Pro adds (`ProLocked.svelte`), with a lock in the sidebar,
    and so do Settings' Remote, Gaming, Overlay and Profile. Fans go back to the BIOS and the GPU
    to stock (control off, settings kept); widgets, the overlay, game watching, the phone link
    and alert notifications stop; the tray greys out Profile, Game overlay and Desktop widgets.
  - **The trial:** a top-bar chip with the days left; its end said once in a dialog.
  - **Builds:** a build without `CLOKRIX_LICENCE_URL` and `CLOKRIX_LICENCE_PUBKEY` is Pro. The
    Release workflow refuses to publish without them and checks `clokrix.exe` carries them;
    `scripts/licence-keygen.mjs` makes the key pair.
- [x] **Locally:**
  - types, 300 frontend tests and the core's (the edition's 12 among them, one an activation
    signed by WebCrypto exactly as the checkout signs, checked with `ring`);
  - the checkout's 15 tests;
  - clippy for Windows with the app, and for Linux;
  - the accessibility sweep's new parts: each section's window in two themes, the lists, Free,
    the trial and its end;
  - the app's client against the checkout running in workerd (Razorpay played by a stand-in),
    end to end: the key collected once, the activation checked for this PC only, refused on a
    second PC, moved, moving back refused, freed, and a mistyped key said plainly.
- [x] **Found on checking the app's calls against the checkout's answers:**
  - a mistyped key read "The checkout answered 400: key", and now says it is not a key;
  - "too many requests" ended the wait for a purchase, and now the wait goes on;
  - a PC whose Windows id cannot be read got a new id at each start, and now keeps one.

  CI's checkout job first failed before any test ran: Vite took the repository root's
  TypeScript settings, which need the app's packages. The tests have their own now
  (`licence/test/tsconfig.json`); reproduced here with that package moved aside.
- [x] **CI green on ed2fa8d** (run 43569598002; the window and the lists: Linux, Windows with the
      smoke test, the relay and phone app, accessibility).
- [x] **CI green on 61b9628** (run 43572858454; Linux, the checkout's tests, Windows with the
      smoke test, the relay and phone app, accessibility: 1,998 checks in 596 s). The variables
      `CLOKRIX_LICENCE_URL` and `CLOKRIX_LICENCE_PUBKEY` are not set yet, so this test build is
      Pro throughout, as any build without the checkout is.
- [x] **The owner's set-up** ([`docs/pro.md`](docs/pro.md) → Setting it up), done
      (2026-11-16):
  - Razorpay (international payments, keys, webhook);
  - the website's pages and Buy button: the website on the company's subdomain, which Razorpay
    checked before giving the Live keys (the 2.5 block of the website, below);
  - the key pair, the secrets and the variables, and the checkout deployed (Licence run
    43807147856; the owner: "Pro is set up");
  - a purchase in Razorpay's Test mode end to end (the field check below, §3);
  - live on the Live keys (Licence run 43836707581; the owner: "no test mode label, it's live").
- [x] **Field check (the owner), reported done and passed** (2026-11-16: "all the field checks
      done and passed"): [`docs/field-check-2.5.md`](docs/field-check-2.5.md), the window's
      animation; a test-mode purchase turning Pro on by itself; the key refused on a second PC,
      then moved; Free this PC; the trial's end; the glass (§4). No files came with it, as with
      2.3's and 2.4's, so these stay open, each needing what only its PC gives:
  - **the ASUS and the Gigabyte board on the allow-list** (2.3's and 2.4's items): each needs
    the board's `clokrix-fans.json`, its `clokrix-fans-try-N.json` files and the header each
    output moved, as an entry names its product, chip, revision and each header (decision 24);
  - **1.6's question**, whether NVML takes offsets on GeForce: the `gpu tuning: … offsets
    through NVML` or `NVAPI` line in `service.log`. Half answered: the owner sent their PC's
    `service.log` (2026-11-21; 22 starts, 2.2.0 on 2026-11-11 to 2.5.2 today). On its GeForce
    RTX 5060 Ti (Blackwell), drivers 621.14 and 621.24, NVML gives both ranges at every start:
    core −1000 to +1000 MHz, memory −2000 to +6000 MHz, power 84 to 111 %; "offsets through
    NVML, NVAPI's at hand". Nothing was applied in that time (no "GPU tuning turned on" and no
    "applied" line), so whether NVML then takes an offset it gives a range for is still open:
    applying a preset shows it (a `NVML refused the … offset (…); NVAPI sets it` line if not).

The owner's fifth request (2026-11-14), planned and agreed (decision 44):

> Add IOS like glass effect in whole clokrix including relay, which will make clokrix to look
> premium.

Their answers: the window itself see-through on Windows 11 ("Yes, on Windows 11"), and all six
themes with a switch ("All six, with a switch").

- [x] **The glass** (`src/themes.ts`, `styles/theme.css`, `styles/app.css`): each theme's glass
      colours (its wash, cards, sidebar, floating layers and the window's own colour over
      Acrylic) and the light along a pane's edge, all under `:root[data-glass='on']`, so off is
      2.4's look.
  - **Frosted:** every dialog (the Settings window among them), toasts, the layout editor's bar
    and menus, History's tooltip, and the top bar. Not Ctrl K's own pane, which is nearly solid
    (below).
  - **Not frosted:** cards, the sidebar (nothing passes under it), My PC's tooltip (over the 3-D
    view, which moves), the game overlay (over the game) and desktop widgets (Windows' blur
    would fill the window's square corners); those take the lit edge only.
  - **Text stays readable:** `themes.test.ts` checks every text colour on every glass surface
    (cards over each colour of the wash, the page itself, floating layers over the haze a blur
    makes, and the see-through window's base over Acrylic modelled over a black and a white
    wallpaper). On a brighter wash, glass takes a lighter muted grey and problem red (Midnight,
    Cyber, Glass; darker on Daylight); custom accents are worked out against those surfaces too.
- [x] **The see-through window** (`src-tauri/src/look.rs`): from Windows build 22523 the main
      window is built see-through and gets Windows' own Acrylic (`set_effects`), with the
      page's base at 62–72 % of the theme's colour; older builds keep 2.4's opaque window, so
      Windows 10 never has a transparent one. Glass effects off, Windows' Transparency effects
      off (read at start and whenever the window gets focus) or AMOLED paint it opaque again.
      The window is now built in `setup` instead of from `tauri.conf.json`, to choose that.
- [x] **Settings → Appearance → Glass effects:** on by default (a 2.4 settings file loads with
      it on); off and saying why while Windows' Transparency effects are off. Free has it too.
- [x] **The phone app and the LAN page:** the wash stays still behind the cards (a fixed layer;
      phones smooth text in greyscale anyway), the bars, sheets and toasts frosted and lit, the
      live view's tools lit. They follow the PC's choice (`glass` in the info message; absent
      from an older PC, read as on) and the phone's own Reduce Transparency.
- [x] **The checkout page** (`licence/src/page.ts`): the wash and a frosted pane, light or dark.
- [x] **Measured** in the browser preview on a 4× slowed CPU, glass on against off (two runs
      each):
  - **Scrolling** Settings and the Dashboard with the frosted top bar: frame times the same
    (median 16.7 ms; 95 % within 16.8 ms on Settings, within 16.8–33.3 ms on the Dashboard in
    both), and paints within 4 % (Settings 63–71 against 64–68, Dashboard 100–106 against
    102–107). So the top bar keeps its blur.
  - **Typing in Ctrl K:** with its pane frosted, a key took 37 ms to show (median; 51 at worst)
    against 28 (40), and 95 % of frames 33 ms against 17, because each key redid the blur. Its
    pane is nearly solid now (94 % of the panel colour, lit edge): 22–28 ms (35–37) against
    28–31 (32–68), frames the same.
  - **Settings' overlay preview** holds still while another section's window is over it, as
    its graph would make the window's blur redo itself 30 times a second.
- [x] **Size:** the companion page 36.2 kB and the phone app 46.0 kB gzipped, over their 35 and
      45 kB budgets by the glass's colours, the maths for custom accents on them and the styles;
      the budgets are 37 and 47 kB now (`scripts/bundle_budget.py`).
- [x] **Locally:**
  - types; 302 frontend tests (the glass's contrast among them); the core's 902; clippy for
    Windows with the app; the checkout's 15 tests;
  - the accessibility sweep, 2,051 checks in 715 s, with glass on everywhere, plus the
    see-through window over the lightest and darkest Acrylic in every theme, glass off as 2.4
    had it with nothing blurred, off under reduced transparency and with Windows' switch off,
    and the Appearance switch. Its only findings were the favicon this machine's Chromium asks
    for, as before;
  - the phone's end-to-end test, 40 of 43 checks, axe on every phone screen among them. The
    other 3 are the screen's slow view: this machine's Chromium plays H.264, so the phone took
    the live picture instead, which the test does not expect; CI's Chromium does not.
- [x] **CI green on fbe0b13** (run 43679873309; Linux, the checkout's tests, the relay and phone
      app with the end-to-end test (the slow view passing there), Windows with the app's own
      tests and the installed app's smoke test, the main window now built in code,
      accessibility).

The owner's sixth message (2026-11-15), with a screenshot of Settings about 2000 px wide:

> some bugs:
>
> 1. The settings pop out animation is very laggy.
> 2. The setting page attached in the screenshot has too much on the page which makes the
>    settings page very user-unfriendly. Please share ideas to make it more user-friendly.

The ideas put to them, and their answers: tiles that pop out ("Tiles + pop-out"), with all four
tidy-ups: the 11 sections in 6 groups, shorter text, the advanced parts folded with Remote in
tabs, and a search for any setting (decision 45).

- [x] **Why the window lagged**, measured in the preview's release build on a 4× slowed CPU:
  - the section was taken out of the page's card grid and built again in the window, so the
    grid placed its 11 cards again and they glided, as it opened and again as it closed (up to
    103 layouts and 444 paints for one opening and closing);
  - Remote's card came a moment after its window opened and loaded its state again, so the
    window grew while it was growing;
  - with glass, the window frosted the page under it, redone at every frame;
  - with a custom accent (the owner's is one), Appearance drew its colour wheel a pixel at a
    time in script, and worked each theme's accent shades out again.

  With glass, frames came a median 33–67 ms apart while a window grew, up to 16 of them slower
  than 34 ms, with pauses up to 150 ms as it closed; Appearance with the owner's accent paused
  up to 217 ms.
- [x] **Settings as tiles** (`SettingsPanel.svelte`, `SettingsTile.svelte`,
      `src/settings-map.ts`): a search box and six tiles, each with its state in a line
      ("Midnight · glass on", "Gaming profile · overlay off", "Version 2.4.0 · up to date"; on
      Free, a lock on the Pro ones). A tile opens its group in the window, grown out of the
      tile, with each section a part under its heading. The section list, the card grid and
      dragging Settings' cards are gone; "Put cards back", for the other views, is under
      Appearance → Advanced.
- [x] **Smooth** (`SettingsDialog.svelte`):
  - only the window's transform and opacity move, from the tile's middle (a modal window is
    centred, so the window itself is not measured);
  - what it shows is there in its first frame: Remote's card is loaded and its state kept while
    Settings shows (`remote-status.svelte.ts`);
  - every window is a solid pane with glass's sheen and lit edge, frosting nothing, as Ctrl K's
    already was;
  - the colour wheel is drawn by CSS, and a custom accent's shades are worked out once.

  After, with glass on and off: a median 16.7 ms while each window grows and shrinks, at most
  one frame slower than 34 ms, 5–8 layouts and 41–46 paints; Appearance with the owner's accent
  the same. The first frame comes 50–170 ms after the click on the slowed CPU (Gaming and
  overlay's, the largest window, the slowest), about a quarter of that at full speed.
- [x] **Search:** every setting (40) is in an index with the words it goes by ("fahrenheit"
      finds the temperature unit). Typing lists the matches; the arrow keys and Enter, or a
      click, open one, and its window opens on it: unfolded, its tab shown, scrolled to and
      ringed a moment. Ctrl K finds the groups and every setting the same way, and the links
      that name a section ("Change profile", the update chip, Gaming's "Turn it on") land on it.
- [x] **Shorter text:** a setting says what it does in a line; the rest is behind "More" beside
      it.
- [x] **Folded:** Overlay's refresh, size, background, distances, graph, compact, colour and
      readings, and Appearance's "Open on" and "Cards", are under "Advanced". Overlay's mode and
      the temperature unit are segmented controls. Phone and remote is in tabs: Phones, This
      network, Screen and Wake (while reach from anywhere is on), Activity (once phones did
      something) and Options; its checkboxes are switches, as everywhere else.
- [x] **Locally:**
  - types and 314 frontend tests, `settings-map.test.ts` among them (the groups, every old
    section's place, the index, the search, the tiles' lines);
  - the bundle budget;
  - the accessibility sweep, its Settings parts rewritten: each tile's window in two themes,
    with "More", "Advanced" and Remote's tabs; the search finding each of the 40 settings and
    opening its window on it; Ctrl K to groups and settings; the links; Free's locked tiles.
    Moving cards is checked on System's cards now. The whole sweep: 2,162 checks in 864 s,
    clean but for the favicon this checkout lacks.
- [x] **Found by CI on 689fc68:** the fan watchdog's test failed once on Windows (run
      43714508733): when sensor readings stopped, the controller put the BIOS settings back
      before it noted why, and the test read the reason in between. The reason now comes first,
      as when control is turned off for a fault, so whoever sees the BIOS settings back also
      sees why. Reproduced here by pausing the controller there: the old order fails, the new
      one passes.
- [x] **CI green on 79a1c7c** (run 43715811613; Linux, the checkout's tests, the relay and phone
      app, Windows with the app's own tests and the installed app's smoke test, and the
      accessibility sweep with Settings' tiles, windows, tabs and search).

The owner's seventh message (2026-11-15), with a screenshot of Settings on a 2560 px wide screen:

> the settings page is now good but the cards are in the left aligned which does not look good,
> make the cards size dynamic so they covers the screen according to the screen size.

Asked how much of the page the tiles should fill, they chose "Fill the width" over "Fill the
whole page". The page stopped at 72 rem (1,152 px), so on their screen the tiles filled its left
half; the columns went by the window's width, sidebar included.

- [x] **Tiles fill the width** (`SettingsPanel.svelte`, `SettingsTile.svelte`): the page has no
      cap and is a size container, so its columns go by its own width: 3 across from 68 rem, 2
      from 44 rem, else 1 (six tiles: never a half-empty row), a column never under about
      22 rem, which the longest state line needs. A tile's height, padding, icon and text grow
      with the page's width between today's sizes and a cap. The search field and its results
      are one tile wide.

  | Window | Columns | Tile | Icon |
  |---|---:|---|---:|
  | 2560 × 1440 | 3 | 732 × 120 px (789 with the sidebar a rail) | 52 px |
  | 1600 × 900 | 3 | 420 × 93 px (476 × 99) | 42 px |
  | 1100 × 760 (default; the sidebar is a rail) | 2 | 482 × 84 px | 42 px |
  | 700 × 760 | 1 | 592 × 84 px | 42 px |
  | 480 × 520 | 1 | 385 × 84 px | 42 px |

  At every size the last tile ends at the page's gutter, no state line is cut short, the window
  does not scroll sideways, and the search field is exactly one tile wide.
- [x] **Locally:** types, 314 frontend tests, the bundle budget, and the whole accessibility
      sweep (2,162 checks in 859 s, clean but for the favicon this checkout lacks).
- [x] **CI green on ed2b052** (run 43721055150; every job, the accessibility sweep and the
      Windows build and install among them).

The owner, 2026-11-15: "release 2.5.0". The Release workflow publishes only with Pro's checkout
built in (`CLOKRIX_LICENCE_URL` and `CLOKRIX_LICENCE_PUBKEY`), whose set-up was not done, and
the Licence workflow that deploys it was not on `main` yet. Asked how to go ahead, they chose
"Set up Pro, then release"; asked about the relay, which serves 2.4.0's phone app, "Deploy the
relay too".

- [x] **Version 2.5.0:** `scripts/set-version.py 2.5.0`. What's new in 2.5.0 as it was (glass,
      Clokrix Pro with its trial, Settings as tiles, the shorter recent lists), but for where
      the phones' recent actions are now: Settings → Phone and remote → Activity. CI green on
      9f98111 (run 43742450335; every job). `main` fast-forwarded to it from 2.4.0's records,
      which put the Licence workflow in the Actions tab.
- [x] **Pro set up (the owner):** [`docs/pro.md`](docs/pro.md) → Setting it up. The owner,
      2026-11-16: "Pro is set up". Licence run 43807147856 deployed the checkout from `main`
      (9f98111): all six secrets set, the signing key the private half of the public key builds
      carry, its 15 tests passed. Whether the Razorpay keys it was deployed with are the Live ones
      cannot be seen from here; the owner was asked to check, and to deploy again if not.
- [x] **2.5.0 released** (2026-11-16). Release run 43807501098 on `main` (9f98111) tagged
      `v2.5.0`, found the relay's address and Pro's checkout (its address and public key) in
      `clokrix.exe`, and published the 14.19 MB `Clokrix_2.5.0_x64_en-US.msi`, `latest.json` and
      checksums here and to `nanu1605/vyro-releases`. GitHub's own digests of the files published
      here match the checksums the run printed (MSI `de6fe13b…`, `latest.json` `ba57102d…`); the
      MSI and `latest.json` downloaded from `nanu1605/vyro-releases` have the same SHA-256, and
      the `latest.json` installed copies read (`nanu1605/vyro-releases`' latest) offers 2.5.0 from
      there. Unsigned, as before (SignPath is still the owner's).
- [x] **Relay deployed** from `main` (9f98111) after the release (the owner: "Deploy the relay
      too"): Relay run 43808970791 built the phone app, passed the relay's checks and tests, and
      deployed it, so phones reaching the PC from anywhere get glass.
- [x] **The seller's name** on the checkout, in Razorpay's window and in `docs/pro.md`: Jainav
      Infotech Private Limited (the owner, 2026-11-16, of the deployed checkout page: "In this the
      company name is wrong, The company name is: Jainav Infotech Private Limited"). It had been
      "Jainan Infotech", after the owner's message quoted in decision 42. The phone app's footer
      already said "Powered by Jainav Infotech Pvt Ltd", as asked for in 1.7.
- [x] **The checkout deployed with it:** the owner ran Licence on `main` (e3e694a), run
      43817806452, with the website below.

### 2.5: the website Razorpay checks, and test keys at go-live

The owner, 2026-11-16: "razor pay needs a website link to provide live keys. Once they have
verified then only they will share the live keys." So the checkout stays on Razorpay's Test keys
for now, under 2.5.0's Buy Pro. Asked how to go ahead, they chose "Company domain on Cloudflare"
(as "Subdomain of company site"), "Cancel test keys at go-live", "Keep 7 days" for the trial (no
app change, no release), "14 days, on request" for refunds and "Email, phone and address" for
the Contact page. The domain and contact details were not given: they are repository variables
the owner sets, never in the code.

- [x] **The website, served by the checkout** (`licence/src/site.ts`): `/` (Clokrix, Free and
      Pro, $100 once, the trial, Download and Buy Pro), `/terms`, `/privacy`, `/refunds` (in full
      within 14 days, on request), `/delivery` and `/contact` (the vars `CONTACT_EMAIL`,
      `CONTACT_PHONE`, `CONTACT_ADDRESS`), each naming the seller, with a footer of all of them
      on every page, the payment page's too; `/buy` is the payment page alone. The policies are a
      plain starting point written from what Clokrix does, for the owner to check.
- [x] **One address:** with the var `SITE`, the pages asked for on another host (the workers.dev
      one 2.5.0's Buy Pro opens) go there, `?c=` kept (302, so a later move is not remembered by
      browsers); the app's requests and the webhook work on either. Compared by host: Cloudflare
      sends http to https.
- [x] **Test keys at go-live:** each licence is marked `test` when bought while the key id is not
      `rzp_live_`, and those from before the mark count as test (the column's default). While the
      checkout runs on `rzp_live_` keys, `/activate` and `/check` answer them `revoked`, which
      2.5.0 already reads ("This key's payment was refunded…"); back on Test keys they work again.
- [x] **The Pay button in the dark** had white on light blue (2.6:1); its text is dark there now.
- [x] **`licence.yml`** (the owner's go: this plan, approved): with `CLOKRIX_SITE_HOST` set, it
      deploys with `--domain` and the vars `SITE` and `CONTACT_*` from `CLOKRIX_CONTACT_EMAIL`,
      `_PHONE` and `_ADDRESS` (wrangler splits each at its first colon only), stops if a contact
      variable is missing or the host is not a bare host name, and lists the website's pages in
      its summary. `docs/pro.md` has the steps.
- [x] **Checked:** the checkout's 22 tests (7 new: the pages, the contact details escaped, the
      move to `SITE` with the API left alone, test keys refused under Live keys and working again
      under Test, and a key from before the mark); and the pages served as deployed, at 1280 and
      390 wide, light and dark: axe-core finds nothing on any of the seven, nothing scrolls
      sideways.
- [x] **Deployed** (the owner): the four variables set and Licence run on `main` (e3e694a), run
      43817806452. Its tests passed, and wrangler put the checkout on the company's subdomain as a
      custom domain, with `SITE` and the three contact vars, beside its workers.dev address.
- [x] **Razorpay checked the website** and gave the Live keys (the owner, 2026-11-16: "got the
      live keys").
- [x] **Live** (2026-11-16): a webhook in Razorpay's Live mode (webhooks are kept per mode) and
      the three Razorpay secrets switched to the Live ones (the owner); then Licence run again on
      `main` (e3e694a) on the owner's "deploy the checkout": run 43836707581 passed its tests and
      deployed to both addresses with the contact address corrected. The key id is a secret, so
      the owner checked the payment window: "no test mode label, it's live". Keys bought under
      Test keys are refused from now on.

### 2.5.1: the app on Clokrix's website

The owner, 2026-11-16: "release 2.5.1". Nothing in the app had changed since 2.5.0 (the website,
the Live keys and the seller's name are all the checkout's, deployed), so they were asked what
2.5.1 should carry, and chose "Point app at website (Recommended)": `CLOKRIX_LICENCE_URL` set to
the website, so that Buy Pro opens it directly, the app's requests go there, and the workers.dev
address (with the owner's Cloudflare name in it) is no longer in the app or shown first.

- [x] **Version 2.5.1:** `scripts/set-version.py 2.5.1`; What's new in 2.5.1: Clokrix Pro on
      Clokrix's website (not for the phone app, which has no Buy Pro). The host is not written in
      the code: it comes from the variable at build time.
- [x] **A build stops on an address without its scheme** (`src-tauri/build.rs`): the app drops
      such an address (`edition.rs`), which would have left a release Pro for everyone, and the
      Release workflow's check (the address is in `clokrix.exe`) would not have noticed.
- [x] **`docs/pro.md`:** the variable is the website from 2.5.1, starting `https://`; 2.5.0 keeps
      the workers.dev address, which stays.
- [x] **The variable** (the owner: "variable changed"): `CLOKRIX_LICENCE_URL` set to the
      website's `https://` address.
- [x] **CI green on 08c9f0a** (run 43838868041; Linux, the checkout's tests, Windows with the
      smoke test, the relay and phone app, accessibility). Its second attempt was started after the
      variable changed, so that its test build carries the website for the check below.
- [x] **Checked before the release** (the owner: "both checks passed"), with that test build: Buy
      Pro opens the website, and a made-up key (`CLKX-00000-00000-00000-00000`) under Settings →
      Clokrix Pro → Already have a key? is answered "That is not a Clokrix Pro key", which only
      the checkout says: the app's requests reach it through the domain's Cloudflare protection.
- [x] **2.5.1 released** (2026-11-16, on the owner's go: "release 2.5.1"). `main` fast-forwarded
      to 08c9f0a, and Release run 43846253655 tagged `v2.5.1`, found the relay's address and Pro's
      checkout in `clokrix.exe` ("Pro checkout built in:" the website's address) and published the
      14.19 MB `Clokrix_2.5.1_x64_en-US.msi`, `latest.json` and checksums here and to
      `nanu1605/vyro-releases`. GitHub's digests of the files published here match the checksums
      the run printed (MSI `acb62c06…`, `latest.json` `229d4dab…`); the files downloaded from
      `nanu1605/vyro-releases` have the same SHA-256, and its latest `latest.json`, which
      installed copies read, offers 2.5.1 from there. Unsigned, as before.

### 2.5.2: ₹10,000 in India, and the relay on the company's domain

The owner, 2026-11-16: "move the relay to the company domain too. Also for India keep the pro for
10,000 rupees (INR) and for rest of the countries keep it as 100$." Asked, they chose
"clokrix-remote (Recommended)" for the relay's host, "Location, with a switch (Recommended)" for
how a buyer in India is told apart, and "₹10,000 including GST (Recommended)" for taxes.

- [x] **Two prices** (`licence/src/rules.ts`): ₹10,000 (1,000,000 paise) and $100. The payment
      page shows rupees to a buyer whose connection Cloudflare places in India (`CF-IPCountry`,
      else `request.cf.country`) and dollars to the rest, with a link to pay the other instead
      (`/buy?cur=inr|usd`, the app's code kept), for travellers, VPNs and cards that pay one
      currency only. The order is made in the currency the page shows; a payment gives a key at
      either price in its own currency, and at nothing else. Rupees say "including all taxes".
- [x] **The website** names the visitor's price on the home page and both in its terms ("₹10,000
      in India, including all taxes, and $100 elsewhere"); a refund is of "the full price you
      paid".
- [x] **The app** (`edition::price_for`, `home_country`) names ₹10,000 on a PC whose Windows is
      set to India (the registry's `Control Panel\International\Geo`), $100 elsewhere; 2.5.0 and
      2.5.1 keep saying $100, and the page shows the price that applies.
- [x] **The relay on the company's domain** (`relay.yml`, the owner's go for it: "move the relay
      to the company domain too"): with `CLOKRIX_RELAY_HOST` set, it deploys with `--domain`,
      beside its workers.dev address, which stays. It is the same Worker and the same rooms on
      both, so no phone pairs again: phones paired before keep the old address, and PCs on
      2.5.2 (with `CLOKRIX_RELAY_URL` the new address) and the phones paired with them use the
      new one. `docs/remote.md` has the steps.
- [x] **Version 2.5.2:** `scripts/set-version.py 2.5.2`; What's new in 2.5.2: Clokrix Pro in
      rupees in India, and the phone app at Clokrix's own address (for the phone app too).
- [x] **Checked:** the checkout's 27 tests (5 new: rupees in India and dollars elsewhere with the
      other a click away, the buyer's choice winning, orders in the page's currency, payments in
      rupees, the website's prices); the edition's tests with the price by country; the pages
      served as deployed for a buyer in India and elsewhere, at 1280 and 390 wide, light and
      dark: axe-core finds nothing, nothing scrolls sideways.
- [x] **CI green on 3a74d78** (run 43871099342), and `main` fast-forwarded to it.
- [x] **The checkout deployed** on the owner's go above: Licence run 43873921333 on `main`
      (3a74d78) passed its tests and deployed, so the website and the payment page charge
      ₹10,000 in India and $100 elsewhere from now, whatever the app's version.
- [x] **The variables** (the owner): `CLOKRIX_RELAY_HOST` and `CLOKRIX_RELAY_URL`. The Relay run
      43873926536 on `main` (3a74d78) passed its tests and deployed on the workers.dev address
      alone, as `CLOKRIX_RELAY_HOST` was not set yet. The owner, then: "variables set".
- [x] **The relay on the company's domain:** Relay run 43925501320 on `main` (3a74d78) passed its
      tests and deployed; wrangler lists the workers.dev address and `CLOKRIX_RELAY_HOST` "(custom
      domain)", the same Worker on both.
- [x] **CI's test build** with the new relay address built in: CI run 43925983084 on faa3e35
      (records only), whose Windows job says "Relay built in:" the new address; the run of
      e50f16b started again for it was cancelled as the same build. Its first attempt failed one
      test, `a_slow_connection_gets_less_and_stays_current` (the simulated 800 kbit/s link's queue
      stayed at 464 ms against 250), which passed on the same code before and on the Windows job
      run again; here it passes alone, in the whole suite and on a busy CPU (about 20 ms). Left
      to its own investigation, not 2.5.2's.

The owner, 2026-11-16, later: "some new features: 1. make the vyro repo private and also make the
vyro-release private. 2. If vyro-release become private how can we distribute updates? 3. even if
the client is on 2.0.0 version for example and latest update is 3.0.0 and in between there are
multiple updates then too the cloktrix should update directly from 2.0.0 to 3.0.0, skipping
between updates. 4. When i click buy pro in the app and after i redirected to browser, if i close
the browser tab and before paying and then again go to clokrix app the "Buy pro" button is not
clickable, even if i restart the clokrix app". Taken into 2.5.2, whose test build was not yet
checked:

- [x] **Buy Pro opens the purchase waited for again** (4): a purchase opened in the browser is
      waited for 30 minutes, kept across restarts, and Buy Pro was greyed out all that time. Now
      it stays pressable: pressed again, it opens the same purchase (`Stored::purchase_code`),
      whose page shows the key if it was paid meanwhile, so nothing is bought twice; the wait
      starts again. The note under it says so ("Closed the page? Buy Pro opens it again.").
- [x] **Downloads and updates from the company's website** (2): the Release workflow puts each
      release in the R2 bucket `clokrix-downloads` (`vX.Y.Z/` the MSI and checksums, then
      `latest.json`), asks the website for them as a copy would, and only then publishes on
      GitHub. The checkout's Worker serves them on every address it answers on, before its
      purchase rate limit (`licence/src/downloads.ts`): `/updates/latest.json`, which 2.5.2 and
      later read; `/download`, the newest installer, for the website's Download button (the
      releases repository's latest until the first release is in the bucket); and
      `/download/<tag>/<file>`, whole or in part. The Licence deploy makes the bucket when it is
      missing; R2 must be on in the Cloudflare account. `RELEASES_REPO` still gets each release,
      for copies before 2.5.2.
- [x] **Straight to the newest** (3): already so, and kept so. `latest.json` names only the newest
      release; each MSI is the whole of Clokrix under one upgrade code, so it replaces any older
      one; What's new shows every skipped version's notes (`whats_new::decide`, since 1.7.0); and
      CI installs Vyro 2.1.0 and upgrades it to the build under test, skipping every version
      between. Said in What's new in 2.5.2, README and CONTRIBUTING.
- [x] **Making the repositories private** (1) is the owner's, in GitHub's settings, in the order
      CONTRIBUTING.md → Releasing gives: 2.5.2 released from the website; installed copies given
      time to reach it (a copy still older once `RELEASES_REPO` is private cannot update itself,
      and needs the website's installer); then the releases repository; then this one. CI reads
      Vyro 2.1.0 from the releases repository with `RELEASES_TOKEN`, so it keeps working. A
      private repository changes decisions 11 and 42 (free signing is for public open-source
      projects; "the lock is in the public code") and spends Actions minutes.
- [x] **Checked:** the checkout's 31 tests (4 new: the Download button before the first release,
      the manifest, the installer whole, in part and already had, the checksums, nothing else
      from the bucket and nothing but reading, and update checks not counted against purchases);
      the edition's test of Buy Pro again; `wrangler deploy --dry-run` lists the bucket's binding.
      CI green on c900db8 (run 43936807472), whose Windows job fetched Vyro 2.1.0 the new way and
      upgraded it; its test build is `clokrix-windows-c900db8…`.
- [x] **The checkout deployed** with the downloads. R2 was already on in the account (the owner,
      2026-11-17, a screenshot of R2 Object Storage with the company's own buckets), and the
      owner: "deploy the checkout". `main` fast-forwarded to 395a7c4 and Licence run on it, run
      44030897361: the 31 tests passed, the deploy made the bucket `clokrix-downloads` (the token
      may edit R2) and bound it as `DOWNLOADS`, on the workers.dev address and the website alike.
      Until 2.5.2 is in the bucket, the website's Download button leads to the releases
      repository and `/updates/latest.json` answers "No release yet." (no copy reads it before
      2.5.2). This session's network does not reach the website, so the owner opens both.
- [x] **Checked on the release** (the owner gave the go before reporting them): Buy Pro's price,
      Buy Pro again after closing the page, a phone paired anew through the new address, and a
      phone paired before still working. The owner, 2026-11-21: "all four checks done and
      passed".
- [x] **2.5.2 released** (2026-11-17, on the owner's go: "release 2.5.2"). `main` fast-forwarded
      to eeb3e18 (CI green, run 44031177747), and Release run 44034384651 tagged `v2.5.2`, found
      the relay's address (the company's domain) and Pro's checkout (the website) in
      `clokrix.exe`, and put the 14.88 MB `Clokrix_2.5.2_x64_en-US.msi`, its checksums and then
      `latest.json` in the bucket. Before publishing anywhere else it read the website's
      `/updates/latest.json` (2.5.2) and downloaded `/download`, whose SHA-256 matched the MSI's.
      Then it published the same files here and to `nanu1605/vyro-releases`. GitHub's digests
      here match the run's checksums (MSI `6a37e782…`, `latest.json` `909b3c5a…`); the files
      downloaded from `nanu1605/vyro-releases` have the same SHA-256, and its latest
      `latest.json`, which copies before 2.5.2 read, offers 2.5.2 with the installer on the
      website. The MSI unpacked: `clokrix.exe` reads its updates from the website's
      `/updates/latest.json`. Unsigned, as before.
- [x] **The accessibility sweep measures card grids as drawn.** CI on the release's record
      (dc73742, run 44036215535) failed once on code that had passed an hour before: "Dashboard
      (narrow) · daylight 920px: "Power" and "Simulated · Discrete" overlap". The Dashboard and
      the views place their cards from a ResizeObserver, which runs in each frame before it is
      drawn; a reading that wraps one of Power's rows (here "CPU package" has 11 px to spare, and
      CI's browser sets text a little differently) makes it a line taller, and a check in the
      task right after that saw it on the GPU card under it, before the frame placed it. Made to
      happen here: the same message, 19 px, Power's span 68 where it needs 76; two frames later
      nothing. The sweep's three grid checks now measure once the next frame's observers have run
      (`scripts/a11y.mjs`, `__a11yDrawn`), and still fail an overlap that stays drawn (Power's
      span cut short: 131 px). No change to the app: nothing was drawn overlapping. The whole
      sweep run here with it: 2162 checks, none on a grid; its only three findings were this
      machine's Chromium asking the preview for `/favicon.ico` on its first pages, which CI's
      headless browser does not.
- [x] **Both repositories private** (2026-11-20, the owner: "I have made both the repositories
      private."), three days after 2.5.2 rather than the couple of weeks suggested. What it
      changes:
      - A copy still before 2.5.2 can no longer update itself: it reads the releases
        repository's `latest.json`, which now needs a sign-in. The website's Download installs
        over it and keeps its settings.
      - `/download` led to the releases repository until the first release was in the bucket;
        it now says "No release yet.", as `/updates/latest.json` does (`licence/src/downloads.ts`;
        no difference while 2.5.2 is there; it goes out with the next Licence deploy). The
        checkout's 31 tests pass.
      - Unchanged: CI fetches Vyro 2.1.0 with `RELEASES_TOKEN`, as it already did; Release
        checks the website, not GitHub, and publishes with tokens, so it still publishes here
        and to the releases repository, now a private copy; 2.5.2 and later read the website.
      - Signing: SignPath Foundation is for public projects (decision 11); `docs/signing.md` and
        `docs/pro.md` say so.
      - Actions minutes are now billed. CI run 44045894811 (1325fe9 on `main`) took 19 minutes
        on Windows and 15, 5, 3 and 1 on Linux: about $0.33 at GitHub's prices ($0.010 a
        Windows minute, $0.006 a Linux one), against $12 a month included on GitHub Free ($18 on
        Pro), so about 36 runs. CI runs on every push, a change runs it twice (the branch, then
        `main`), and half the commits since October changed only the records. Running it less is
        a workflow change, so it waits for the owner's go.
- [x] **CI runs once per change** (the owner: "Go", 2026-11-20, to running it less). `ci.yml`
      runs on a push to any branch but `main`, unless the push changes only `ROADMAP.md`,
      `README.md`, `CONTRIBUTING.md`, `CLAUDE.md`, the two plans or `docs/` (no test or build
      reads them); on pull requests; and by hand. Not on `main`, which is fast-forwarded only to
      commits that passed on their branch (Release builds and checks what it publishes itself),
      nor on tags. About a quarter of the runs before. CI green on a861d0a (run 44722388063), the
      first on the private repository: its Windows job fetched Vyro 2.1.0 from the private
      releases repository with `RELEASES_TOKEN` and upgraded it.
      The change itself: CI green on d1ac735 (run 44754626583, which the workflow's change ran);
      `main` fast-forwarded to it, and no run started there.
- [x] **The checkout deployed again** (the owner, 2026-11-21: "deploy the checkout"), for the
      Download button above: Licence run 44875575461 on `main` at 38bbb7d. The 31 tests passed,
      and the Worker went out still bound to `clokrix-downloads` as `DOWNLOADS`, on the website
      and its workers.dev address. With 2.5.2 in the bucket, nothing a visitor sees changed.

### 2.5.3: two fixes from the owner's service.log

The owner sent their PC's `service.log` (2026-11-21) for 1.6's NVML question (2.5's open items
above). Two faults were in it besides, and the owner said "fix both". Both go out in 2.5.3.

- [x] **The Snipping Tool is not a game** (`gaming/foreground.rs`). Windows 11's Snipping Tool
      draws its screenshot overlay over the whole monitor, so each screenshot made it the game
      followed: 24 times in the log ("gaming: capturing SnippingTool.exe"). Each time the Gaming
      profile came into force (games get it by default) and stayed while the tool kept running.
      Windows 10's overlay (`ScreenClippingHost.exe`) was already left out; `SnippingTool.exe`
      now is too. A game the owner saves by name still counts. Test: its overlay is not a game.
- [x] **The drives are read on a thread of their own** (`storage/win.rs`,
      `storage/background.rs`). Every 5 s the storage provider read the volumes and each drive
      in the poller's tick, and the snapshot (every reading in it) waited for it: about 390 ms
      on the owner's PC (327 to 1,312 ms over 1,403 lines; two NVMe drives and a spinning disk),
      so every fifth update came that much late. The scan now runs on its own thread, one at a
      time; the tick takes in the last finished one and reads only the disks' rates itself. The
      first scan is still read at start, so the drives are there in the first snapshot; without
      the thread, the scan is read in the tick as before. A scan over 250 ms is still logged
      ("storage: drive scan: a pass took N ms", at most once in 5 minutes), now as time spent on
      that thread. Tests: a slow scan does not hold up the caller, one runs at a time, and a
      panic fails only its own scan.
- [x] **CI green on e4cbd38** (run 44880488361; Linux, Windows with the smoke test, the clean
      install and the upgrade from Vyro 2.1.0, the relay and phone app with the end-to-end test,
      the checkout, accessibility). Locally: fmt, clippy (Linux and windows-gnu), 903 core
      tests. The clean install read 27 sensors; the old code read 27 on a861d0a (run
      44722388063) and 29 on d1ac735 (run 44754626583), what is read at that moment varying
      between runners. `main` fast-forwarded to it.
- [x] **Version 2.5.3** (the owner, 2026-11-21: "release 2.5.3"): `scripts/set-version.py
      2.5.3`; What's new in 2.5.3: screenshots are not games, readings on time. Both are this
      PC's, so neither is marked for the phone app.
- [x] **2.5.3 released** (2026-11-21, on the owner's go: "release 2.5.3"). CI green on e713c62
      (run 44891019426), `main` fast-forwarded to it, and Release run 44892866230 tagged
      `v2.5.3`, found the relay's address and Pro's checkout in `clokrix.exe`, and put the
      14.92 MB `Clokrix_2.5.3_x64_en-US.msi`, its checksums and then `latest.json` in the bucket.
      It then read the website's `/updates/latest.json` (2.5.3) and downloaded `/download`, whose
      SHA-256 matched the MSI's, and published the same files here and to the private copy in
      `nanu1605/vyro-releases`. GitHub's digests here: MSI `98d63c3d…`, `latest.json`
      `17510e44…`, `SHA256SUMS.txt` `25f6b59b…`. Unsigned, as before. Installed copies of
      2.5.2 update to it from the website at their next check.

### 2.5.4: the AMD CPU's and the network's reads on threads of their own

The same `service.log` (2.5.3 above) had two more providers holding up every snapshot, as the
drive scan did. The owner, 2026-11-24, told so: "fix the AMD CPU and network ones too".

- [x] **One helper for work off the poller's thread** (`background.rs`, moved from
      `storage/background.rs`): `Background` as before, for work done every few seconds and
      used when it comes in (the drive scan; now also the network's addresses and Wi-Fi), and
      `Sampler`, for a reading wanted at every tick. The tick starts its reading and waits up to
      50 ms for it, so a quick one is as fresh as when it was read in the tick; one that takes
      longer is used at the next tick, and the tick goes on with the last readings. When a late
      reading and the tick's own both come in, the newer one is used: power, clocks and network
      rates then come from the whole span since the reading used before. A reading over 250 ms
      is still logged, at most once in 5 minutes, as time on its thread.
- [x] **The AMD CPU read on a thread of its own** (`amd/win.rs`). The log had 80 lines
      "provider amd-cpu: a poll took N ms", about 340 ms on average and up to 1,217 ms; as only
      one line in 5 minutes is written, slow polls came more often than that. The temperatures,
      the package energy and the pinned reads (each logical processor's APERF, each core's energy
      and VID) now run on that thread; the tick works the readings out. After 5 ticks in a row
      without a reading, the CPU's readings are unavailable (and the provider says so) until one
      comes. The log line is now "amd-cpu: reading: a pass took N ms".
- [x] **The network read on threads of its own** (`network/win.rs`). The log had 12 lines, about
      1,050 ms on average and up to 2,782 ms. The counters, read every tick, go as the CPU's;
      after 5 late ticks the adapters stay listed without rates. The addresses, the primary
      route and Wi-Fi, read every 3 s, go as the drive scan. Without a thread, each is read in
      the tick as before. Log lines: "network: counters: …" and "network: addresses and Wi-Fi:
      …".
- Not changed: the Intel CPU provider reads the same way as the AMD one, but no log has it
  slow (the owner's PC is AMD); the GPU's one slow poll in the log (717 ms) was a single one.
- [x] **Tests:** a quick reading comes in its own tick; a slow one is used at a later tick, one
      at a time, the late count starting again after it; waiting is only for a piece that was
      started. Locally: fmt, clippy (Linux and windows-gnu), 906 core tests; the new timing
      tests 50 times in a row, and 30 more with every core busy, without a failure.
- [x] **Two timing tests made sure** (`devices/bounded.rs`). CI run 45400732593 on 3b3904e
      failed three tests on Windows, none in code this change touches (no test starts the live
      providers): two of the device list's bounded reads and the screen's slow connection (the
      same test that failed once in 2.5.2's test build). The runner was starved: two reads of a
      300 ms nap side by side took 808 ms. A read that answers at once is now given 10 s, not
      the 100 ms meant for one that hangs (the wait ends as it answers); and side by side is now
      shown by each read waiting for the other to have started, not by the clock. Each passed
      30 times in a row with every core busy here.
- [x] **CI green on 8155ab1** (run 45403112731; Linux, Windows with the smoke test, the clean
      install and the upgrade from Vyro 2.1.0, the relay and phone app with the end-to-end test,
      the checkout, accessibility), the screen's slow connection among them. `main`
      fast-forwarded to it. It goes out in 2.5.4.
- [x] **Version 2.5.4** (the owner, 2026-11-25: "release 2.5.4"): `scripts/set-version.py
      2.5.4`; What's new in 2.5.4: more readings on time. It is this PC's, so it is not marked
      for the phone app.
- [x] **The screen's slow connection made sure** (`screen/tests.rs`). CI run 45612209721 on
      c6d44c7 failed `a_slow_connection_gets_less_and_stays_current` on Windows a third time: the
      phone got no picture (44 in run 45400732593; a queue of 464 ms in 2.5.2's test build). The
      test's stand-ins for the phone and its network are threads that must run on time, and on a
      busy runner they waited behind the other tests' threads, passing the PC's packets on late
      or losing them. On Linux, the test at the lowest priority behind 8 busy loops on 4 cores
      failed 12 times in 16; with only the stand-ins raised (the PC's threads left at the
      lowest), it passed 20 times in 20. On Windows they now run at a higher priority for the
      test. Nothing in the app changed.
- [x] **CI goes on when its storage is full** (`ci.yml`). Runs 45612209721 and 45618759200 had
      their uploads refused: "Artifact storage quota has been hit". On c941a34 every test passed,
      the screen's slow connection on Windows among them, but the Windows job stopped at its
      first upload, before the MSI, the clean install and the upgrade from Vyro 2.1.0. The owner,
      2026-11-26: "go with option 1, change the CI". The three uploads (the phone app screens,
      the H.264 for reading, the test build) are for reading, not checks: a refused one no longer
      stops the run, and each is kept 3 days instead of 14. A field check's test build is to be
      downloaded within those 3 days. The Release workflow's uploads (for signing only) are as
      they were.
- [x] **CI green on 43a5495** (run 45768087623; Linux, Windows with the smoke test, the clean
      install and the upgrade from Vyro 2.1.0, the relay and phone app with the end-to-end test,
      the checkout, accessibility), the screen's slow connection on Windows among them. Its
      uploads were still refused, and the run went on past them, as meant. `main` fast-forwarded
      to it.
- [x] **2.5.4 released** (2026-11-26, on the owner's go: "release 2.5.4"). Release run
      45771566581 tagged `v2.5.4` on 43a5495, found the relay's address and Pro's checkout in
      `clokrix.exe`, and put the 14.99 MB `Clokrix_2.5.4_x64_en-US.msi`, its checksums and then
      `latest.json` in the bucket. It then read the website's `/updates/latest.json` (2.5.4) and
      downloaded `/download`, whose SHA-256 matched the MSI's, and published the same files here
      and to the private copy in `nanu1605/vyro-releases`. GitHub's digests here: MSI
      `7251df5c…`, `latest.json` `326f7ed0…`, `SHA256SUMS.txt` `1adc8cc3…`. Unsigned, as before.
      Installed copies of 2.5.2 and later update to it from the website at their next check.
- [x] **CI's old files deleted** (2026-11-26). The owner: "for sometime i have made vyro repo
      public until the quota is reset. Also you can delete the old artifacts if the storage is
      full". All 171 of this repo's Actions artifacts (2.14 GB: 51 test builds, 63 sets of phone
      app screens, 57 H.264 files, 12 to 24 November, all from before 2.5.4) were deleted, so
      none are left to count when the repo is private again. With the repo public, the tree and
      its history were searched for keys and tokens (none), and the workflows read: fork pull
      requests run CI with read-only contents and no secrets, and the deploy and release
      workflows start only by hand or on a tag.
- [ ] **The repository private again**, later (the owner, 2026-12-24: "Make it private", then "Keep
      it public for now. I will make it private later."). It is the owner's to change, in GitHub's
      settings: a session's access to GitHub cannot.
  - What was added since the search above was searched the same way (none).
  - Nothing needs it public: downloads and updates come from Clokrix's website, no page of it
    links here, and no workflow uses what GitHub Free keeps for public repositories (protected
    environments, attestations, branch rules).
  - Once private, its runs count against the month's allowance: $12 on GitHub Free, at $0.006 a
    Linux minute, $0.010 a Windows one and $0.062 a Mac one.
  - Its Linux and Windows machines are smaller too. In November's private days the Linux jobs took
    up to 1.5 times as long as in the public ones, and the Windows job 1.15 times.
  - At those speeds a full CI run is $1.31, or $0.45 without the Mac, and a release $0.72.
    December's runs to the 23rd, $46 at the speeds they ran, would come to about $51.

### 2.5.5: the Intel CPU's reads on a thread of their own

The owner, 2026-11-26: "continue". The two items still open (the ASUS and Gigabyte boards) need
the boards; this one needs none. 2.5.4 left the Intel CPU as it was because no log had it slow
(the owner's PC is AMD), but it reads the same way the AMD CPU did: one pinned sweep over every
logical processor in the poller's tick.

- [x] **The Intel CPU read on a thread of its own** (`intel_cpu/win.rs`), as the AMD CPU's in
      2.5.4. The package's thermal status, the energy counters and the pinned reads (each
      logical processor's APERF, each core's thermal status and voltage) run on that thread;
      the tick works the readings out, as before. After 5 ticks in a row without a reading, the
      CPU's readings are unavailable (and the provider says so) until one comes. A slow reading
      is logged as "intel-cpu: reading: a pass took N ms".
- [x] **Checked locally:** fmt, clippy for Windows (windows-gnu). No test starts the live
      providers, and CI's Windows runner has no PawnIO, so it has run on no Intel PC yet.
- [x] **CI green on 7aa0a2e** (run 45777494653; Linux, Windows with the smoke test, the clean
      install and the upgrade from Vyro 2.1.0, the relay and phone app with the end-to-end test,
      the checkout, accessibility). Its uploads were taken again, the old files deleted: the
      test build, the phone app screens and the H.264, kept to 2026-11-29. It goes out in 2.5.5.
- [x] **Version 2.5.5** (the owner, 2026-11-27: "release 2.5.5"): `scripts/set-version.py
      2.5.5`; What's new in 2.5.5: Intel processors read on the side too. It is this PC's, so it
      is not marked for the phone app. The key page's changes since 2.5.4 are the checkout's,
      deployed already; the app does not change for them.
- [x] **CI green on 7206942** (run 45985873026; Linux, Windows with the smoke test, the clean
      install and the upgrade from Vyro 2.1.0, the relay and phone app with the end-to-end test,
      the checkout, accessibility). `main` fast-forwarded to it.
- [x] **2.5.5 released** (2026-11-27, on the owner's go: "release 2.5.5"). Release run
      45987955390 tagged `v2.5.5` on 7206942, found the relay's address and Pro's checkout in
      `clokrix.exe`, and put the 15.01 MB `Clokrix_2.5.5_x64_en-US.msi`, its checksums and then
      `latest.json` in the bucket. It then read the website's `/updates/latest.json` (2.5.5) and
      downloaded `/download`, whose SHA-256 matched the MSI's, and published the same files here
      and to the private copy in `nanu1605/vyro-releases`. GitHub's digests here: MSI
      `8f9e5e81…`, `latest.json` `112a9eec…`, `SHA256SUMS.txt` `ec122db5…`. Unsigned, as before.
      Installed copies of 2.5.2 and later update to it from the website at their next check.

### After 2.5.4: the key page

The owner, 2026-11-26: "give me a pro key which i can use it for mysef". A key exists only once
the checkout makes it, and it made one only for a paid order. Offered buying one or a page that
gives keys, the owner: "build the key page".

- [x] **The key page** (`licence/`, `/give`): for the passphrase in the new GitHub secret
      `KEY_PAGE_PASSPHRASE` (at least 20 characters), a new key, recorded as given: its payment
      is `given:` and a random id, and it is never test, so it works on Live keys. Unset or
      short, the page is closed. After 20 wrong passphrases in an hour it takes none, the right
      one too, until the oldest is an hour old. Nothing links to it; it is kept from search
      engines and caches. The key shows in the browser only, never in a log (the repository's
      Actions logs are public while it is).
- [x] **The deploy** (`licence.yml`, part of the go above): it checks the passphrase's length,
      sets it on the Worker (or "closed" when the secret is unset, which closes the page), and
      says in its summary whether the page is open.
- [x] **Tests:** closed without a passphrase or with one of 19 characters; the form; a wrong or
      empty passphrase gives no key; the right one, with spaces round it too, gives a new key
      each time, recorded as given; the key turns Pro on, on Live keys too, and moves as a
      bought one; after 20 wrong ones the right one is refused. Locally: `pnpm check` and the 35
      licence tests; the page in light and dark at phone width. `docs/pro.md` → Keys given, not
      sold.
- [x] **CI green on 62ebb58** (run 45784985654; every job, the checkout's tests among them).
- [x] **Deployed** (2026-11-26, on the owner's go: "deploy the licence"). `main` fast-forwarded
      to 2f3e74f (the Intel CPU's thread came with it, unreleased), then Licence run 45789213374
      from `main`: the passphrase set and long enough, the 35 tests, the deploy, its secrets.
      This session cannot reach the website, so the page was not opened from here.

### After 2.5.4: the key page for the owner's device only

The owner, 2026-11-26: "there is no safety, anyone can generate the key. Use some safety and
privacy so only i can generate the key in whole jainav infotech". A key took the passphrase,
which anyone could be told, or read from GitHub's secrets through a workflow with write access.

- [x] **A passkey, not a passphrase** (`licence/src/webauthn.ts`, `/give`). The passphrase now
      only sets up one device's passkey, while none is set up; after that, a key takes a sign-in
      with that passkey, which the device gives only once it has checked the owner (fingerprint,
      face or PIN: Windows Hello). Checked on the checkout with WebCrypto, no library: the
      browser's word of the ceremony (its kind, this page's origin, not in a frame, a challenge
      the checkout made in the last 5 minutes and not used before), the authenticator's data
      (this website, the user present and verified), the signature (ES256, EdDSA or RS256), and
      a counter that must go up where the authenticator keeps one. A passkey belongs to the
      passphrase it was set up
      under: a new passphrase and a deploy start the setup again. Challenges carry their time and
      a MAC instead of being kept, and are marked used only once a ceremony is complete, so asking
      for many keeps no one out. No wait after a failed sign-in either (a signature cannot be
      guessed, and a wait would let anyone keep the owner out); 20 wrong setup passphrases in an
      hour still close setup.
- [x] **Privacy:** the page names no keys until one is given ("Set up", then "Sign in"); the
      passkey's name is the same for everyone and its user id random; the checkout keeps only
      its public key. Nothing about the owner reaches any service.
- [x] **Tests** (37 licence tests): setup only with the passphrase, for one device, on this
      page's origin; then sign-in only; the old passphrase form gives nothing; a key per sign-in,
      on Live keys too, recorded as given; refused: a sign-in sent again (also from a device
      without a counter, by its challenge alone), another device's signature, the user not
      verified, another origin, another website, the wrong ceremony, an unknown challenge, a
      counter that did not go up, a challenge over 5 minutes old or another ceremony's; a new
      passphrase starts again and the old device gives nothing; an EdDSA passkey. Checks broken
      on purpose one at a time (the owner verified, the signature, the challenge's MAC, its age,
      its use once) each failed a test. In Chromium with a virtual authenticator:
      the wrong passphrase said so, setup, sign-in, the key shown; another browser's device got
      none.
- [x] **CI green on e340dc0** (run 45791934724; every job, the checkout's tests among them).
- [x] **Deployed** (2026-11-26, on the owner's go: "deploy the licence"). `main` fast-forwarded
      to 2553046, then Licence run 45798461175 from `main`: the passphrase set and long enough,
      the 37 tests (the key page's 6 among them), the deploy, its secrets. The page now asks to
      be set up on the owner's PC; this session cannot reach the website to open it.

### After 2.5.4: a backup device for the key page

The owner, 2026-11-26, asked what a factory reset does: a passkey kept only on the PC goes with
it, and with it the key page until a new passphrase and a deploy. Offered a backup device, the
owner: "A backup device for the key page".

- [x] **Add another device** (`/give/add/start`, `/give/add/finish`): after a sign-in with a
      device set up, which gives the challenge the new passkey answers (its own kind, `add`), a
      second passkey is kept under the same setup: a phone, a password manager that syncs, or
      a security key. Up to 5 (`MAX_DEVICES`); an added device adds too. The browser is told
      the devices already set up, so it offers another. The setup passphrase still sets up the
      first device only, and a new passphrase still drops every device. The sign-in's and the
      new passkey's checks are the ones setup and sign-in use, now shared.
- [x] **Tests** (38 licence tests): not added without a sign-in, with the passphrase, with
      another device's signature, or with a challenge for setup or sign-in or one too old; added
      after a sign-in, not twice from one ceremony; both devices sign in; up to 5, the sixth
      refused; an add challenge does not sign in. Checks broken on purpose one at a time (the
      sign-in before adding, the challenge's kind, the limit) each failed a test. In Chromium,
      with virtual authenticators: set up on a "PC", a backup added (2 devices), the PC's passkey
      removed as a reset would, and the backup alone signed in and got a key.
- [x] **CI green on d5789d0** (run 45802853294; every job, the checkout's tests among them).
- [x] **Deployed** (2026-11-26, on the owner's go: "deploy the licence"). `main` fast-forwarded
      to 7cf5a63, then Licence run 45834371360 from `main`: the passphrase set and long enough,
      the 38 tests (the key page's 7 among them), the deploy, its secrets. The owner's PC stays
      set up; this session cannot reach the website to open it.
- [x] **The owner adds a backup device:** done with a code, below (2026-11-27).

### After 2.5.4: adding a device, in two clicks

The owner, 2026-11-26, after the deploy: "cannot add, it says: Cancelled, or this device has no
passkey for this page." That is the browser's NotAllowedError, which says only that a ceremony
was refused, closed or timed out, at either step: this PC's sign-in or the other device's
passkey. The page ran both from one click, the second right after the first's Windows window
closed, and its words named only the first.

- [x] **Two clicks** (`licence/src/page.ts`): Add another device signs in on this device; then
      the page says what to pick in the browser's window (a phone, with Bluetooth on in both;
      a password manager; a security key; not this PC's Windows Hello) and offers **Set up the
      other device**, so that window opens on a click of its own, with the page in front. The
      sign-in's challenge serves for 5 minutes and is used only once the other device is set
      up, so the second click can be tried again. No change to the checkout's routes.
- [x] **Words by step:** a step that does not finish says which (this device's sign-in, or the
      other device), with the browser's own reason; a challenge too old, a device that did not
      check the person, or a kind of passkey not taken each say so.
- [x] **Tests** (38 licence tests; the sign-in page carries the second step, hidden, and still
      names no keys). In Chromium, with virtual authenticators: sign in, then the PC picked
      again (refused: "That device is already set up here: pick another."), then a security
      key on the same sign-in (2 devices), the PC's passkey removed, the backup alone signed
      in; a device without a passkey got the first step's words.
- [x] **CI green on 46d0c91** (run 45868799390; every job, the checkout's tests among them).
- [x] **Deployed** (2026-11-26, on the owner's go: "deploy the licence"). `main` fast-forwarded
      to 819b792, then Licence run 45876550365 from `main`: the passphrase set, the 38 tests,
      the deploy, its secrets; no key in the log.
- [x] **Tried by the owner:** the sign-in now worked, and the other device's step did not. The
      owner, 2026-11-27: "It throws an error: The other device was not set up: cancelled, timed
      out, or it could not be reached. [...] (The browser said: The operation either timed out
      or was not allowed.)" The browser's window on the PC reaches a phone only over Bluetooth,
      which many desktop PCs lack.

### After 2.5.4: adding a device with a code

- [x] **A code for the other device itself** (`/give/add/code`; `newCode`, `normalCode`; the
      ledger's `codes`): after a sign-in, Add another device also shows a code, 10 characters
      in two fives (50 bits). On the other device (a phone, or another PC), the page's **Set up
      this device with a code** takes it and runs the ceremony there, so that device keeps its
      own passkey: no Bluetooth and no window between the two. The code is a short name for
      that sign-in's `add` challenge, kept only as long as the challenge is good (5 minutes) and
      taken once; the passkey made with it is checked as any other's, under the same limit of
      5 devices. Typed as people type it (any case, spaces, O for 0). The PC's own button stays,
      for a password manager or a security key.
- [x] **Tests** (39 licence tests): the code given only after a sign-in; not a code, or one not
      shown, refused; on the phone, the same ceremony; once only; the PC's button and the code
      share one challenge, so one device a sign-in; up to 5, and a code shown before then gives
      nothing once 5 are set up. Checks broken on purpose one at a time (the code taken once,
      the limit at the code, the code's form, the code looked up) each failed a test. The
      code's own age is not tested (the tests cannot move the checkout's clock); the challenge
      it names is checked for its age there and again at finish, as the tests for an old
      challenge show. In Chromium, a "PC" and a "phone" with a device each: the PC showed the
      code; the phone refused a wrong one, took the right one typed in lower case with a space,
      set itself up (2 devices) and then signed in alone; a third device got nothing from the
      same code.
- [x] **CI green on af9d6b0** (run 45977610382; every job, the checkout's tests among them).
- [x] **Deployed** (2026-11-27, on the owner's go: "deploy the licence"). `main` fast-forwarded
      to b4ce730, then Licence run 45980744656 from `main`: the passphrase set, the 39 tests,
      the deploy, its secrets; no key in the log.
- [x] **The owner added the phone with a code** (2026-11-27): on the PC, `/give` and Add
      another device; on the phone, `/give`, Set up this device with a code. The owner: "it
      worked, phone is set up". Two devices now give keys: the PC and the phone.

### After 2.5.5: removing a device from the key page

The owner, 2026-11-27: "build the remove device option". Before it, cutting off a lost phone
meant a new passphrase and a deploy, which cut off every device, the PC too.

- [x] **Devices set up here** (`/give/devices`, `/give/remove`): a sign-in lists the devices,
      each with when it was set up and last signed in, and a **Remove** button. The sign-in
      gives a pass for removing: a challenge of its own kind, named for the passkey that signed
      in, good for 5 minutes and only while that passkey is set up. Any device removes another,
      or itself; never the last one that signs in here, which would leave setup open to the
      passphrase. Removed, a passkey is no longer offered at sign-in, and the browser is told
      (`signalUnknownCredential`, where it has it) so it stops offering it.
- [x] **Device names** (`deviceName`): the system and browser a passkey was set up from, in
      fixed words only ("Windows, Edge"); one made from the browser's window on another device
      is "A phone, by its QR code" or "A security key". The two set up before have no name until
      each signs in on itself. The ledger's passkeys gain `name` and `used`.
- [x] **Tests** (41 licence tests): names from ten browsers, and nothing but the fixed words;
      the list only after a sign-in; names kept once given, not taken from a sign-in through
      the browser's window; no removing without the pass (none, another device's, a sign-in's
      challenge, one too old, one made under another passphrase); a removed device's sign-in
      refused; one pass removes more than one; never the last; a device removing itself, its
      pass then good for nothing. Checks broken on purpose one at a time (the pass's device, the
      last-device guard, names kept, the pass's kind made and checked, the list's sign-in, the
      window's device named): each fails a test.
- [x] **In a browser** (Chromium, a virtual passkey per device, as Windows Edge and an Android
      phone): one device listed without Remove; the phone added with a code; each lists both,
      named; a stale pass said, the list closed for a new sign-in; the PC removes the phone,
      which then cannot sign in; set up again, the phone removes itself; the PC still signs in;
      no page errors.
- [x] **CI green on 819a508** (run 45994867110; every job, the checkout's tests among them).
- [x] **Deployed** (2026-11-27, on the owner's go: "deploy the licence"). `main` fast-forwarded
      to 819a508, then Licence run 45997664386 from `main`: the passphrase set, the 41 tests,
      the deploy (version 4064438c), its secrets; no key in the log.
- [x] **The owner listed the devices** (2026-11-27): Devices set up here, on the key page. The
      owner: "it worked, both devices show up".

### 2.6.0 — ambient lighting, the phone wheel, the owner's dashboard

The owner's three requests (2026-11-27), planned before building:

> Here is the next version of clokrix. The features are: 1. Whatever is glowing in the screen,
> the most the RGB of the keyboard or mouse or any other devices which is connected to the
> computer, should change automatically with the colour which is glowing most on the screen.
> Clokrix should intelligently figure out which colour is glowing the most or which colour to
> send to the devices 2. can we use the mobile phones gyro behaviour and drive any driving games
> like Euro truck simulator 2 or Snowrunner, etc using a phone just like it's a Moza wheel? Also
> there should be no lag. 3. Make an admin panel dashboard where i can see keys which are
> currently in use and also including the system the key is in use and names of the person who
> owns that key. I need a full dashboard.

Their answers to the plan's questions: names asked at checkout and read live from Razorpay,
never stored; the app sends the PC's name, hardware and versions; lighting through OpenRGB; the
virtual controller's driver shipped in the MSI and installed on first use (decisions 46 to 48).
On `claude/vyro-2.0`.

- [x] **The owner's dashboard** (`licence/src/dashboard.ts`, `/dashboard`; decision 48), signed
      in with the key page's passkeys, a pass good for 5 minutes at a time and 30 at most:
  - tiles for keys in use now (on a PC and checked in within 8 days), bought and money taken
    per currency, given, quiet, not turned on, cancelled and refunded, and test keys; keys sold
    each month as a chart;
  - a table, searchable and filtered, as cards on a phone: each key's owner (name, email, phone
    from Razorpay's lists; or the name it was given to), source and price, PC (name, processor,
    graphics, Windows, Clokrix; "not updated yet" for 2.5), turned on, last checked in, moves;
  - Cancel (its PC turns Free at its next weekly check; a 2.5 app hears `revoked`), Restore
    (owner-cancelled only; a refund after a cancel keeps it off), Free from its PC, Name, Give a
    key to a named person, and Export CSV (formula-like cells prefixed);
  - the checkout asks the buyer's name before Pay; `/activate` and `/check` take what the app
    says of its PC, kept only for the PC holding the key. The privacy page and `docs/pro.md`
    say what is now kept and sent.
  - 45 licence tests; every check broken on purpose fails one. In Chromium with virtual
    passkeys and a stand-in Razorpay: sign-in, tiles, the chart's tooltip, search, filters,
    each action, CSV, a stale pass signing out; light, dark and phone width.
- [x] **What the app tells the checkout** (`edition::About`): the PC's name, processor, main
      graphics card, Windows and Clokrix versions, each cleaned and at most 100 characters,
      when Pro turns on and at each check; within a day when they change. A key its seller
      cancelled says so ("This key was cancelled by its seller"). Settings → Clokrix Pro and
      CONTRIBUTING say what is sent.
- [x] **Ambient lighting** (Pro, the Lighting view; decision 46):
  - the colour (`lighting/colour.rs`): each picture, 64×36 in linear light, weighed in OKLab by
    chroma times lightness into 24 hues; the busiest hue and its neighbours win, made vivid, as
    bright as the scene; a colourless screen shows white, Clokrix blue or nothing; a hue stays
    until another clearly beats it; Fast, Smooth or Auto (fast with a game in front); the
    brightness never swings back and forth more than 3 times a second (WCAG 2.3.1);
  - the picture (`screen/reduce.rs`): made small on the GPU, 8-bit or HDR, about 36 KB read
    back; GDI's fallback halftones; a phone screen session on the same monitor takes the
    capture over, and lighting follows its pictures;
  - the lights (`lighting/openrgb.rs`): OpenRGB's SDK protocol, versions 0 to 5, Direct mode,
    never save-mode; each device's mode noted first and put back when lighting stops, a device
    is unpicked, Pro ends, Clokrix closes, or after a crash; memory-bus devices 5 colours a
    second at most;
  - fixed on the way: a PC turning Free now ends a direct screen session too.
- [x] **The phone wheel** (Pro; decision 47; [`docs/remote.md`](docs/remote.md)):
  - "Steers games" per phone on the PC; `wheel.start` and `wheel.stop`; the phone's Wheel tab;
  - steering from gravity against Centre, smoothed by the gyro (its sign learnt), the same on
    iPhone and Android, upright or leaning back; pedals by thumb height; twelve buttons; the
    round trip shown; the game's rumble as vibration on Android;
  - 12-byte packets on an unordered, never-resent channel of the direct link; the PC writes
    the controller on each; 0.4 s without one lets go (pedals and buttons at once, the steering
    eased to centre over 0.2 s); a game's dead zone made up for; pedals on the triggers or the
    right stick;
  - ViGEmBus 1.22.0 (signed, BSD-3, pinned SHA-256) fetched by CI and the release, carried in
    the MSI, run only from Settings → Remote → Wheel → "Set up the virtual controller";
  - a banner with Stop on every view while a phone steers; the relay's page policy allows the
    motion sensors and the screen wake lock.
- [x] **Locally:** types; 320 frontend tests; 946 core tests; the relay's 41 and its end to end
      (174 checks; the wheel's: told at once, the direct connection, the round trip, half right
      gives half the stick, the throttle full at the top, axe on each screen, no screen past the
      side at 320 to 430 px, the PC letting go when the link goes, Stop); the licence's 45;
      clippy for Windows (core and app) and Linux; the notices.
- [x] **CI green on bf311a6** (run 46039164080; every job: the MSI built with ViGEmBus's
      installer, the end to end with the wheel, the accessibility sweep with Lighting's lock).
- [x] **The licence deployed** (2026-11-27, on the owner's go: "deploy the licence"): `main`
      fast-forwarded to 09c95d6, then Licence run 46042026159 from `main`: the 45 tests, the
      deploy (version 2866e806), its secrets; no key in the log. The dashboard and the
      checkout's name field are live.
- [x] **The relay deployed** (2026-11-27, on the owner's go: "deploy the relay"): Relay run
      46044582773 from `main` (be60543) built the phone app, passed the relay's checks and 41
      tests, and deployed (version acbfd8b3) on both its addresses. Phones get the Wheel tab
      once their PC runs 2.6; with a 2.5 PC nothing changes for them.
- [x] **Field check, the lights** ([`docs/field-check-2.6.md`](docs/field-check-2.6.md)) with a film
      or a game: the owner marked it "Works" (2027-01-02, "The owner's tests" at the end).
- [ ] **Field check, the wheel**, which the owner will do later: in Euro Truck Simulator 2, American
      Truck Simulator and SnowRunner, its delay on Wi-Fi, letting go when Wi-Fi drops.
- [x] **2.6.0 released** (2026-11-27, on the owner's go: "release 2.6.0"). Release run
      46049665485 tagged `v2.6.0` on 798376b (bf311a6's code; ROADMAP only after it), fetched
      PawnIO, PresentMon and ViGEmBus against their pinned hashes, found the relay's address and
      Pro's checkout in `clokrix.exe`, and put the 19.13 MB (19,128,320 bytes)
      `Clokrix_2.6.0_x64_en-US.msi`, its checksums and then `latest.json` in the bucket. It then
      read the website's `/updates/latest.json` (2.6.0) and downloaded `/download`, whose SHA-256
      matched the MSI's, and published the same files here and to the private copy in
      `nanu1605/vyro-releases`. GitHub's digests here: MSI `98d8fed5…`, `latest.json`
      `fb5cc818…`, `SHA256SUMS.txt` `79f87e1a…`. Unsigned, as before. Installed copies of 2.5.2
      and later update to it from the website at their next check. Released before the field
      check, on the owner's go: lighting and the wheel are off until the owner turns them on.
- [ ] **Field check** results, from [`docs/field-check-2.6.md`](docs/field-check-2.6.md); the
      games' bindings then go in [`docs/remote.md`](docs/remote.md#the-phone-wheel-26).

### 2.6.1 — Clokrix sets up OpenRGB

The owner (2026-11-27), after 2.6.0's release:

> install OpenRGB  with the installer

They chose "Download at set-up" over carrying OpenRGB in Clokrix's MSI: the MSI and every
update stay about 19 MB, and Clokrix redistributes nothing of OpenRGB's (GPL-2.0), so there is
no source to republish (decision 46). On `claude/vyro-2.0`.

- [x] **The release pinned** (`lighting/setup.rs`): OpenRGB 1.1 (2026-10-16, SDK protocol 6,
      the newest stable on openrgb.org's release page), its Windows installer
      `OpenRGB_1.1_Windows_64_8e16de2.msi` from its Codeberg release, 23,345,664 bytes, SHA-256
      `a4ce48a5…`. Read with msitools: two features, the application and "Register OpenRGB as a
      system service" (on by default); the service "OpenRGB" runs as LocalSystem, starts
      automatically and at install; started as a service, OpenRGB 1.1 runs its SDK server with
      no autoconnect, its settings in `Program Files\OpenRGB\service_config` (administrators
      only), on 127.0.0.1:6742 unless those settings say otherwise. A protocol-5 client, as
      Clokrix's, is answered in protocol 5.
- [x] **Set up OpenRGB** in the Lighting view, while lighting is on and OpenRGB is not on the
      PC: the installer downloaded (`edition::https::fetch`: up to 5 redirects, never from
      HTTPS to HTTP, its size capped), checked, written to the app's folder and held open for
      reading only while it is checked again and installed, so nothing can change it in
      between; then `msiexec /i … /passive /norestart` with both features, after one
      administrator prompt (`elevated::run`, shared with the wheel's ViGEmBus). The view says
      Downloading, Installing, then Starting while the service finds its devices (up to 2
      minutes), then lists them.
- [x] **An OpenRGB installed some other way** without its service is started by the app, once
      while lighting is on and it does not answer, with its server on 127.0.0.1 only
      (`--server --server-host 127.0.0.1 --startminimized`); never a second copy of one already
      open. Otherwise the view keeps 2.6's steps for starting OpenRGB's server by hand.
- [x] **Locally:** core tests for the download (redirects, a downgrade refused, the size cap,
      bytes chunked and not), the pin, msiexec's options and exit codes, and what the view says
      as OpenRGB is found; the front end's types and tests; the accessibility sweep now with
      the Lighting view, and Set up OpenRGB through its states in the browser preview; clippy
      for Windows (core and app) and Linux.
- [x] **CI's check of the real thing** (run 46062971222 on 5ab82bf, every job green; the
      workflow change on the owner's go, 2026-11-27: "Edit the workflows"). On the Windows
      runner the `openrgb_setup` example downloaded the pinned installer (23,345,664 bytes,
      SHA-256 as pinned, 3.1 s), installed it with the app's msiexec options while holding it
      open read-only (exit 0), and found `Program Files\OpenRGB\OpenRGB.exe` and the "OpenRGB"
      service running, automatic, LocalSystem; Clokrix's client was answered at once on
      127.0.0.1:6742 in protocol 5 (no devices on a virtual machine), and nothing listened on
      port 6742 anywhere else. The release now checks the pin still downloads
      (`scripts/check-openrgb.ps1`).
- [x] **2.6.1 released** (2026-11-27, on the owner's go: "release 2.6.1"). `main`
      fast-forwarded to 828a5f0 (5ab82bf's code, green on CI; ROADMAP and a doc after it), then
      Release run 46066239880 from `main` tagged `v2.6.1` on 828a5f0. It fetched PawnIO,
      PresentMon and ViGEmBus against their pinned hashes, checked that OpenRGB's pinned
      installer still downloads as pinned, found the relay's address and Pro's checkout in
      `clokrix.exe`, and put the 19.11 MB (19,107,840 bytes) `Clokrix_2.6.1_x64_en-US.msi`, its
      checksums and then `latest.json` in the bucket. It then read the website's
      `/updates/latest.json` (2.6.1) and downloaded `/download`, whose SHA-256 matched the
      MSI's, and published the same files here and to the private copy in
      `nanu1605/vyro-releases`. GitHub's digests here: MSI `9f570a5e…`, `latest.json`
      `26ee667d…`, `SHA256SUMS.txt` `0400c494…`. Unsigned, as before; no secret in the log.
      Installed copies of 2.5.2 and later update to it from the website at their next check.
      No deploy was needed: the website and the relay are unchanged.
- [x] **Field check**: [`docs/field-check-2.6.md`](docs/field-check-2.6.md) §1 now starts with
      Set up OpenRGB. Not needed: the owner lights their PC through MSI Center (2026-12-10:
      "go with MSI Center no openRGB needed").

### 2.6.2 — lights that don't change

The owner (2026-11-28), after 2.6.1:

> lights are not working

Their answers: in Clokrix's Lighting view the devices are listed and ticked and a colour shows,
but the real lights stay the same; in OpenRGB itself the devices are listed, but a colour set
there does not change them either; the lights are a keyboard or mouse, and the board's own,
fans and strips; MSI Center / Mystic Light is on the PC. So the fault is not in Clokrix's client:
MSI's lighting services keep the controllers and write over OpenRGB. Two outside sources (no
official MSI page) name the services that conflict with OpenRGB: Lian Li's L-Connect 3 ×
OpenRGB beta notes (`LightKeeperService`, `MSI Center Service`, `MSI_Case_Service`,
`Mystic_Light_Service`: set them to Manual) and py_rgb's README (stop `Mystic_Light_Service`,
`MSI_Case_Service` and `LightKeeperService`: they hold the controller). The owner chose "Name it,
I close it" over a button that stops the other program's service (decision 46). On
`claude/vyro-2.0`.

- [x] **The other program named** (`lighting/others.rs`): while lighting is on, every 10 s, the
      app reads the names of the services running (`transport::running_services`, listing only)
      and of the processes (`live::names`), and the Lighting view names each lighting program it
      recognises with the services found on this PC: "MSI Center's Mystic Light is running and
      takes your lights back from OpenRGB", then set those services to Manual and stop them, or
      remove Mystic Light in MSI Center's Features, and restart the PC. A program is recognised
      only with a source for its names: MSI's, for now (services whose name or Services' name
      holds `mystic_light`, `mystic light`, `lightkeeper`, `ledkeeper`, `msi_case_service` or
      `msi center service`; `LEDKeeper2.exe`, `LEDKeeper.exe`, `LightKeeperService.exe`). The
      view's note also names MSI Center and SignalRGB among those that fight OpenRGB.
- [x] **Headers with no LEDs set**: OpenRGB lists a board's header for fans or a strip (MSI's
      JRAINBOW) as a zone whose size the owner sets in OpenRGB's Resize; until then it has no
      LEDs, and no colour reaches it. Clokrix now reads each zone's sizes and the device's row
      says which header has none and to Resize it. (OpenRGB 1.1 calls it Edit Zone, and from
      2.6.3 the count is set in Clokrix.)
- [x] **The log says what failed**: OpenRGB not answering is logged once with its error until it
      changes (it was at debug, so never logged), each device put in Direct with its LEDs and
      any header with none, and the other lighting programs as they come and go.
- [x] **Locally:** core tests (MSI's names in any case and generation, its process only when no
      service of it runs, MSI Afterburner, RTSS, `MSI.CentralServer.exe` and Nahimic left
      alone; a board's empty header under every protocol 0 to 5); clippy for Windows (core and
      app) and Linux; the front end's types and tests; the accessibility sweep with
      `?others=msi` in the browser preview.
- [x] **CI** (run 46109961626 on f0049fb, every job green): the `openrgb_setup` example now also
      prints what the Lighting view would name from the runner's real lists, and fails if either
      cannot be read. On the Windows runner: "none (of 109 services and 142 processes running)",
      after OpenRGB 1.1 installed as before (exit 0, its service running, answered at once on
      127.0.0.1:6742 in protocol 5, port 6742 on 127.0.0.1 only).
- [x] **Released within 2.6.5** (2026-12-10): the owner ran this build from CI and found the
      next fault, so 2.6.2 was not released on its own (the updater offers only a higher
      version), nor were 2.6.3 and 2.6.4.
- [x] **Field check**: [`docs/field-check-2.6.md`](docs/field-check-2.6.md) §1, step 2. Not
      needed: it stops MSI Center's lighting so that OpenRGB's colours stay, and the owner goes
      with MSI Center (2026-12-10: "go with MSI Center no openRGB needed").

### 2.6.3 — the fans' headers

The owner (2026-11-28), after 2.6.2's advice:

> i uninstalled msi center then too openRGB not able change colors. There is no colors on the CPU.

Their screenshots show OpenRGB 1.1 and the Lighting view of a 2.6.2 build. No other lighting
program is named, and three devices are listed:
- **Razer DeathAdder V2 X HyperSpeed**, twice, as a keyboard (110 LEDs, and 1). Razer's spec
  sheet lists this mouse's RGB lighting as "None", so nothing shows on it whatever is sent.
- **MSI B650M GAMING PLUS WIFI (MS-7E24)**: 2 LEDs, and JRAINBOW1 and JRAINBOW2 with no LEDs
  set.

OpenRGB 1.1's source (read for behaviour; none of it copied) has this board in its 185-byte MSI
controller's table, with per-LED Direct:
- 2 JRGB headers: the 2 LEDs, 12 V 4-pin.
- JRAINBOW1 and JRAINBOW2: the 5 V 3-pin ARGB headers, printed on the board as JARGB_V2_1 and
  JARGB_V2_2, of up to 200 and 240 LEDs. Both start at 0 LEDs, and in Direct a header at 0 LEDs
  is sent black. So once MSI Center stopped driving them, the case's lights went dark: "no
  colors on the CPU".
- A zone's size is set with OpenRGB 1.1's Edit Zone (2.6.2 said Resize).
- OpenRGB's SDK resize request (1000: the zone, then its count) is checked against no bounds.
  The server keeps the size in its Configuration.json. On this board OpenRGB sends the count
  without the save flag.
- A size set in OpenRGB tells no client of protocol 5, so Clokrix went on sending the old count
  until lighting was turned off and on.

The owner chose "Clokrix sets it (Recommended)" (decision 46). Version 2.6.3, because the owner
runs a 2.6.2 build and the updater offers only a higher version. On `claude/vyro-2.0`.

- [x] **Set in Clokrix**: each device row lists its headers for fans or strips (zones whose
      size is the owner's to set) with their LEDs; at 0, "no LEDs set, so its fans or strip stay
      dark". A number box and Set send the count, within the zone's bounds
      (`Controller::zone_size`), as OpenRGB's resize request. The device is read again at once,
      its colour goes out over the new count, and the log says what OpenRGB has.
- [x] **Sizes set in OpenRGB seen**: while lighting is on, OpenRGB's devices are read again
      every 10 s; a changed LED count is logged and takes the colour at once.
- [x] **Trying colours in OpenRGB**: the view says to turn lighting off first, as Clokrix sends
      its colour to the devices ticked.
- [x] **Locally:** core tests (962: the resize packet as OpenRGB reads it, a count kept within
      the header's bounds, a zone of fixed size refused, and against the stand-in server the
      resize then the device read again with its new count); clippy for Windows (core and app)
      and Linux; the front end's types and tests; the accessibility sweep, whose Lighting pass
      now types 36 in "LEDs on JRAINBOW1", presses Set and sees "36 LEDs". Its only problems
      were Chromium asking the preview for `/favicon.ico` (404) on the first page: the full
      Chromium used locally asks, CI's headless shell does not.
- [x] **CI** (run 46122713913 on 3acf67f, every job green): the Windows job's clippy, core and
      app tests, install checks and OpenRGB set-up as before. Its runner has no RGB devices, so
      a real header is set only in the field check.
- [x] **Released within 2.6.5** (2026-12-10): 2.6.3 was not released on its own.
- [x] **Field check**: [`docs/field-check-2.6.md`](docs/field-check-2.6.md) §1, step 3. Not
      needed: the owner's fans light through MSI Center (2026-12-10: "go with MSI Center no
      openRGB needed").

### 2.6.4 — through MSI Center

The owner (2026-11-29), after 2.6.3's advice:

> openRGB Still can't change the color neither clokrix. Is there any other option to achieve
> this?

Their answers:
- Could MSI Center's Mystic Light change the case fans before it was removed: "Yes, it changed
  them".
- The fans while the PC starts, before Windows: "Dark all the time".
- The case's LED button: "Button changes them".
- How Clokrix should drive them: "Through MSI Center (Recommended)" (decision 46).

What that means, and what was found:
- **The fans' wiring:** they run on the case's own hub, which the button drives. Its 3-pin cable
  reaches the board's JARGB_V2 header, and in its sync mode the hub follows the board. Mystic
  Light could set them, so the board's side works with MSI's own software.
- **OpenRGB:** OpenRGB 1.1 finds the board's controller, but its colours don't reach the fans.
  Its tracker has the same unresolved symptom on sibling MSI boards: #4968, PRO Z890-S WIFI
  "detected, but cannot change color"; #3578; #4175.
- **Windows' Dynamic Lighting:** MSI's page lists only some graphics cards; motherboards are
  planned. It is no way today.
- **MSI's Mystic Light SDK** (`MysticLight_SDK_x64.dll`), a separate download from MSI. It sets
  styles and colours through MSI Center, and needs MSI Center with Mystic Light running and
  administrator rights. Read for behaviour, no code copied, from meskill's mystic-light-sdk
  README and RGB.NET.Devices.Msi, which use the same DLL.
- **The risk:** nobody documents the kit called from a service. Developers also report its
  device list timing out (-2) on some Mystic Light 3 boards. So every answer of MSI's kit is
  logged, and the view says when it does not answer.

The owner's steps meanwhile, in chat:
1. Reinstall MSI Center with Mystic Light.
2. Hold the case's LED button until the fans blink, to hand them back to the board.
3. Set a colour in Mystic Light.
4. Keep Clokrix's lighting off until 2.6.4.

Version 2.6.4: the owner may run 2.6.3's CI build. On `claude/vyro-2.0`.

- [x] **MSI's kit pinned** (2026-11-29, once the owner allowed MSI's download servers in this
      session's network): `https://download.msi.com/uti_exe/Mystic_light_SDK.zip`, sent on by
      MSI to another of its download servers.
      - **The kit:** MSI's Mystic Light SDK 1.0.0.8 of January 2022, 1,030,509 bytes, SHA-256
        `799f06c8…dc7307`. It holds MSI's reference documentation (a PDF), a 32-bit and a 64-bit
        DLL, and samples in C++ and C#.
      - **Its DLL:** `MysticLight_SDK_x64.dll`, 411,960 bytes, SHA-256 `ad1bd5a4…06d166`. Its
        version block says MysticLight_SDK 1.0.0.8, Micro-Star Int'l Co., Ltd., and it carries
        a code signature (GlobalSign EV, timestamped 2022-01-04). It uses only Windows' own DLLs,
        so nothing else is taken.
      - **Its terms:** the kit has no licence or terms of use; the documentation's pages say
        "Confidential", yet MSI publishes the kit on its open download server. Clokrix ships
        nothing of MSI's and copies none of its text: each PC downloads the kit from MSI.
      - **The calls checked** against MSI's reference documentation and its C++ sample: the
        signatures, both device-info lists as BSTR arrays (the LED counts too), and the codes.
        MSI's sample puts a light back in a style "No animation"; Clokrix drives only areas with
        "Steady", as both wrappers do, and the service log now lists each area's styles, so the
        field check shows what an area offers if it has no "Steady".
      - Clokrix's own unzip took the DLL out of MSI's real kit, byte for byte as Python's did,
        and both pins matched. The test now holds both pins in.
- [x] **The service runs MSI's kit** (`lighting::mystic`):
      - Set up MSI lighting downloads the kit, checks both pins and keeps only the DLL, in the
        data folder.
      - The DLL is checked again before it loads, by its full path, on a thread of its own.
      - Each area's style and colour are noted (`mystic-saved.json`), then it is set to Steady
        and takes the colour, at most 10 a second.
      - They are put back on release, after 5 s without the app, at the service's stop, or at
        its next start after a crash.
      - The pipe's protocol is 16: `MysticStatus`, `SetUpMystic`, `MysticColour` and
        `MysticRelease`.
- [x] **The app and the view:**
      - Every 2 s the app asks the service about MSI Center.
      - Where there are MSI lights (MSI Center runs, or OpenRGB lists an MSI device), the view
        offers Set up MSI lighting, with what it downloads.
      - While MSI Center answers, its areas are listed under Devices "through MSI Center", and
        those ticked follow the screen.
      - OpenRGB's MSI motherboard is then neither listed nor driven, so the two don't fight,
        and MSI Center is no longer named as a program taking the lights.
      - Lighting runs without OpenRGB.
- [x] **Locally:** core tests (976), among them:
      - the kit's pins, an unpinned kit never downloaded, and only the DLL taken out of a zip;
      - set-up end to end with a stand-in kit;
      - areas noted, put in Steady and sent at most 10 a second, then put back, a crash's
        notes too;
      - the worker through its channel.

      Also clippy for Windows (core, app and service) and Linux, the front end's types and
      tests, and the accessibility sweep. Its new MSI Center pass sets up MSI lighting in the
      preview, sees "MSI Center answers" and ticks JRAINBOW1. Its only problems were the
      preview's `/favicon.ico` 404s in the local Chromium, as in 2.6.3.
- [x] **CI** (run 46235508602 on 6a0b12f, every job green): Windows clippy, core, service and
      app tests, the installer's clean install with the service's probe (protocol 16), the
      upgrade, and OpenRGB's set-up as before. Its runner has no MSI Center, so MSI's kit is
      tried only in the field check. With the kit pinned: run 46238339222 on 2409e91, every job
      green; its test build is `clokrix-windows-2409e91…`.

#### The first try on the owner's PC

The owner (2026-11-29), on build 2409e91, with a screenshot of the Lighting view:

> not able to tick the devices, also mention clearly the steps in clokrix so user can easily
> proceed without any hindrance

What the screenshot showed:
- **MSI's kit works from the service:** MSI Center answered with 4 lights, JRGB1, JRGB2,
  JARGB_V2_1 and JARGB_V2_2. That was the riskiest unknown.
- **None could be ticked:** each said "it takes no single colour, so it cannot follow the
  screen". Clokrix took only a style named exactly "Steady", and none of the 4 lists one; even
  JRGB1, a 12 V header that always has a fixed colour, was greyed out.
- **The cause:** MSI's own C++ sample, in the pinned kit, puts a light back in "white color and
  no animation style" (`No animation`). meskill's wrapper sets `NoAnimation` and refuses any
  name a light doesn't list. Read for behaviour, no code copied. So boards name the one-colour
  style differently.

- [x] **MSI's single-colour style by any of its names** (`mystic::single`, `SINGLE`):
      - "Steady", then "NoAnimation", then "Static", ignoring case, spaces, `_` and `-` (so "No
        animation" too). The name MSI's kit listed is sent back as it is.
      - Each area carries its single style, its styles (for the view) and a problem.
      - The service log names each area's single style on answering, and lists its styles.
- [x] **One refusing light, put back, and the others go on** (`Driver::colour`):
      - A light whose style or colour MSI Center refuses is put back at once and left alone
        until lighting is released or the kit restarts. Its row says so.
      - The others keep following the screen.
      - Only "did not answer" and "not started" still mean the kit itself is down.
- [x] **Each light says why it can't follow:** `LightDevice.note`, from `mystic::why_not`. With
      no single-colour style, it names what MSI Center offers ("it offers: …"), so a screenshot
      shows the next step. A ticked one that can no longer follow can still be unticked.
- [x] **The steps in Clokrix**, in the Lighting view: "Light your MSI lights through MSI
      Center", numbered, each done (✓), next (marked) or still to do:
      1. MSI Center with Mystic Light, with **Open MSI's page**: one fixed address, MSI's MSI
         Center page, opened by the app (`open_msi_center_page`).
      2. Fans on the case's own hub: hold its LED button until they blink (a tip).
      3. Set up MSI lighting (about 1 MB).
      4. MSI Center answers, with its lights named.
      5. Tick the lights your fans are on, naming the JARGB and JRAINBOW headers for 3-pin fans
         and a case's hub.

      When the lights follow, the steps fold into one line, "Your MSI lights follow the
      screen", with the steps under "Steps". With lighting off: "Turn this on to set up your
      lights and pick them". Devices are grouped "Through MSI Center" and "Through OpenRGB".
- [x] **Locally:**
      - core tests (979), among them `picks_msi_s_single_colour_style_by_any_of_its_names`,
        `one_refusing_area_is_put_back_and_the_others_go_on`,
        `says_why_a_light_cannot_follow_the_screen`, and the worker leaving a refused light
        alone until released;
      - clippy for Windows (core, app and service) and Linux;
      - the front end's types and tests.

      In the preview (`?mystic`: the owner's 4 headers with constructed styles, and JCORSAIR1
      with none; `?mystic=refuse`), screenshots at 1280 in midnight and at 390 in daylight:
      - each step's state, all 4 headers tickable, and JCORSAIR1 saying what it offers;
      - a refused JARGB_V2_2 flagged, while JARGB_V2_1 still follows.

      The sweep's MSI pass now checks the steps, ticks JARGB_V2_1, finds JCORSAIR1 greyed out
      with what it offers, and sees the steps end in "follow the screen". The whole sweep (2377
      checks, on a fresh build) found only the preview's `/favicon.ico` 404s in the local
      Chromium, as before.
- [x] **CI** for the second try: run 46244108159 on 5d3a85f, every job green; its test build is
      `clokrix-windows-5d3a85f…`.
- [x] **Released within 2.6.5** (2026-12-10): 2.6.4 was not released on its own.
- [x] **Field check**: [`docs/field-check-2.6.md`](docs/field-check-2.6.md) §1, step 4. The
      fans follow the screen through MSI Center ("it works, fans follow the screen now",
      2026-11-29; all four lights alike from 2.6.5's ninth try), and go back when lighting is off
      (the owner, 2026-12-10, on 2.6.5: "fans go back when lighting is off").

#### The second try on the owner's PC

The owner (2026-11-29), on build 5d3a85f:

> it works, fans follow the screen now, but the keyboard doesn't follow the screen.

- [x] **The fans follow the screen through MSI Center.** Field check §1 step 4 up to its tick;
      that turning lighting off brings Mystic Light's effect back is not reported yet.
- [x] **The keyboard.** What is known, from the owner's earlier screenshots (OpenRGB 1.1 and
      the Lighting view on 2409e91):
      - OpenRGB lists two "Razer DeathAdder V2 X HyperSpeed" devices of type Keyboard, 110 LEDs
        and 1 LED, both ticked; Clokrix sent its colour to them ("now on 2 devices").
      - That mouse is not in OpenRGB 1.1's Razer list. The two come from its HID LampArray
        detector, which finds devices through Windows' Dynamic Lighting standard (usage page
        0x59) and names them by the USB product string, so here by the mouse's receiver. A
        110-lamp keyboard behind it is most likely a Razer HyperSpeed keyboard paired to the same
        receiver. Read for behaviour, no code copied.
      - Clokrix puts each in Direct, which OpenRGB turns into "autonomous mode off" for a
        LampArray before the colours, so the keyboard should take them.
      - Razer's support says Windows' Dynamic Lighting takes over a Razer device's lighting;
        Microsoft's says a higher-priority background app (Razer Synapse) does too. Either
        would undo Clokrix's colour.

      Asked of the owner: the keyboard's make and model, and whether it changes in OpenRGB
      itself with Clokrix's lighting off, after turning off "Use Dynamic Lighting on my devices"
      and closing Synapse. Nothing is built until that is known.

      **The answer** (below, 2.6.5): a Royal Kludge RK61, wired, which OpenRGB 1.1 doesn't know
      at all. The guess of a Razer keyboard was wrong: the two Razer entries are what the mouse's
      receiver reports through LampArray, and nothing lights there.

### 2.6.5 — the owner's keyboard, and every device named

The owner (2026-11-29), with a photo of the keyboard and its label (Model RK61, FCC ID
2A4MQ-RK61):

> my mouse has no RGB but my keyboard does. My keyboard is of royal kludge RK61 wired. I don't
> know why windows doesn't show it.
> Also this is my case what if user has some another keyboard or RGB mouse? he should be able to
> see all there devices and the color should be synced across all the devices

What was found:
- **OpenRGB 1.1 knows no Royal Kludge keyboard** (its source has none outside QMK firmware).
  Windows' Dynamic Lighting lists only keyboards built for it (HID LampArray); the RK61 isn't.
- **Its lighting, as two hobby projects describe it** (read for behaviour only, no code copied):
  rkcu (no licence stated) and Rangoli (GPL-3.0) watched RK's own software. One HID feature
  report, id 0x0A, 65 bytes with the id, sets the whole keyboard: effect, speed, brightness, a
  colour, a rainbow switch and the sleep time. Rangoli lists the RK61 RGB wired as 258A:004A,
  and 14 other ids for other RK61 versions. No read-back exists, and neither says whether the
  keyboard keeps each report in its memory.
- **The chip maker's id is shared:** 258A is Sino Wealth's, on many makers' keyboards. OpenRGB's
  tracker records keyboards on the same ids taking other reports, and one bricked by the wrong
  ones. So only models field-checked are driven.
- **Disagreements:** Rangoli sends red, green, blue; rkcu green first. Rangoli finds the
  collection by number on Windows (`&Col05`); Clokrix finds the collection that declares report
  0x0A instead.

The owner's choices (decision 46): "Careful first (Recommended)"; when lighting is off, "Rainbow
effect (Recommended)", as the keyboard's own effect can't be read; and for other people's
devices, "Name every device (Recommended)". Version 2.6.5, as the owner runs a 2.6.4 build;
2.6.4 ships inside it.

- [x] **The RK61, lit by Clokrix** (`lighting::royal`, in the app, no administrator):
      - Only 258A:004A, and only on the collection whose feature reports include 0x0A and are
        long enough, padded to their length (`hid_win::set_feature`). A driven model without
        one is logged with its collections.
      - Every key in one colour (effect 0x11), full brightness, speed 3, sleep "never"; its
        rainbow (0x01, the rainbow switch on) to put back. Nothing else is ever sent.
      - Careful first: a colour every 2 s at most, and only when red, green or blue moved 24
        (of 255) from the last sent; both constructed.
      - Its rainbow back on when it is unticked, lighting stops, Pro ends or Clokrix closes,
        and at the next start after a crash (`lighting.json`'s `royal`).
      - Listed under Devices, "By Clokrix itself", with its pace.
- [x] **Every keyboard and mouse named:** the Devices tab's list now carries each device's
      vendor and product ids (`DeviceInfo.ids`, from its hardware ids). While OpenRGB answers,
      the connected keyboards and mice whose ids no route lights (OpenRGB's devices by the ids
      in their location, the RK61, a receiver's by the receiver's) are listed under "Not lit by
      Clokrix yet" with their USB IDs (`lighting::unlit`).
- [x] **Locally:**
      - core tests (987), among them `sets_every_key_to_one_colour_or_back_to_its_rainbow`,
        `drives_only_the_models_field_checked`,
        `writes_only_to_the_collection_that_declares_the_lighting_report`,
        `a_colour_every_two_seconds_at_most_and_only_when_it_really_changed`,
        `names_the_keyboards_and_mice_nothing_lights` and
        `a_usb_device_carries_its_vendor_and_product_ids`;
      - clippy for Windows (core, app and service) and Linux;
      - the front end's types and tests (320). The sample device list was regenerated from the
        core, so it carries the ids.

      In the preview (`?royal`: the RK61 and a constructed mouse nothing lights; `?royal=other`:
      an RK61 on another id, constructed), screenshots at 1280 in midnight and at 390 in
      daylight: the RK61 under "By Clokrix itself" with its pace, ticked; the mouse under "Not
      lit by Clokrix yet" with its USB ID. The sweep's new pass ticks the RK61 and finds the
      group and the USB ID. The whole sweep (2413 checks) found only the preview's
      `/favicon.ico` 404s in the local Chromium, as before; it ran before What's new's 2.6.5
      text was added, which CI's sweep covers.
- [x] **CI**: run 46262247357 on 1c010c2, every job green (the sweep with What's new's 2.6.5
      text, the clean install and the upgrade); its test build is `clokrix-windows-1c010c2…`.
      CI's runner has no RK61, so the keyboard itself is the field check's.
- [x] **2.6.5 released** (2026-12-10, on the owner's go: "release 2.6.5"), with 2.6.2, 2.6.3
      and 2.6.4 in it. `main` fast-forwarded to be5dd46 (40b1bba's code, green on CI in run
      48489600526; ROADMAP after it), then Release run 48494874460 from `main` tagged `v2.6.5`
      on be5dd46. It fetched PawnIO, PresentMon and ViGEmBus against their pinned hashes,
      checked that OpenRGB's pinned installer still downloads as pinned, found the relay's
      address and Pro's checkout in `clokrix.exe`, and put the 19.84 MB (19,836,928 bytes)
      `Clokrix_2.6.5_x64_en-US.msi`, its checksums and then `latest.json` in the bucket. It then
      read the website's `/updates/latest.json` (2.6.5) and downloaded `/download`, whose
      SHA-256 matched the MSI's, and published the same files here and to the private copy in
      `nanu1605/vyro-releases`. GitHub's digests here: MSI `6d73b0ef…`, `latest.json`
      `0098cae7…`, `SHA256SUMS.txt` `5f1e3363…`. Unsigned, as before; no secret in the log.
      Installed copies of 2.5.2 and later update to it from the website at their next check.
      No deploy was needed: the website, the checkout and the relay are unchanged since 2.6.1.
- [x] **Field check**: [`docs/field-check-2.6.md`](docs/field-check-2.6.md) §1 steps 4 to 6
      and §4: the RK61's red, its fades, typing, and its rainbow; MSI Center's pace; every
      dropdown. The RK61's colours match the case ("colors match now", 2026-12-09), it fades
      smoothly and comes back in its rainbow ("it came back in rainbow, fades are smooth now",
      2026-11-30); MSI Center takes 2 or 3 colours a second (service.log, the ninth try). The
      owner (2026-12-10), on the released 2.6.5:

      > typing works fine, fans go back when lighting is off, drop down works.

#### The second try on the owner's PC

The owner (2026-11-29), on build 1c010c2:

> 1. keyboard works now, follows the screen, but you have mentioned Keyboard name what if i use
>    another company keyboard will it work?
> 2. The light change on the keyboard and CPU is not at all smooth.
> 3. Bug:
>    1. The dropdown in the monitor select does not work, can't select second monitor

Asked of the owner, and their answers: the unplug test (field check §1 step 5), "Back to its
rainbow"; the dropdown, "Won't open, or shuts at once"; other dropdowns, "No, they fail too".

What was found:
- **Another maker's keyboard** (answered in the chat, nothing built): it is lit through OpenRGB
  where OpenRGB knows it (most big makers' RGB keyboards, and those built for Windows' Dynamic
  Lighting), through MSI Center for what Mystic Light drives, or by Clokrix itself for the
  models field-checked (the RK61 only). Any other is named under "Not lit by Clokrix yet" with
  its USB ID, which says what is needed to add it.
- **Not smooth:** the RK61 took a colour every 2 s at most (careful first), so it jumped. MSI
  Center's lights took 10 a second, gated twice on the same 100 ms (the app, then the service),
  so a colour arriving a little early was dropped and the steps came at random. The unplug test
  shows the RK61 keeps no colour, so the careful pace has done its job.
- **Dropdowns:** WebView2 draws a `<select>`'s list in a window of its own, and on the owner's PC
  every one closed as it opened. The preview's Chromium keeps them open, so the cause wasn't
  reproduced. The reports found name the symptom (a WebView2 134 regression, a known WebView2
  bug where the list loses its focus) but no fix, and the pages saying more weren't reachable.
  Neither the app's `--in-process-gpu` nor its see-through window (2.5) was changed: a list
  Clokrix draws itself doesn't depend on either.

- [x] **Smooth lights:**
      - The RK61: a colour at most every 50 ms (20 a second), whenever it changed
        (`royal::PACE`); the keyboard kept open while it takes them (`hid_win::Feature`); one
        that refuses asked again 5 s later; a colour taking 20 ms or more logged once a run.
      - MSI Center: up to 30 a second from the app (`mystic::GAP`, 33 ms), and the service's
        own floor 15 ms (`mystic::FLOOR`), so nothing is dropped. The worker takes only the
        newest colour, so a slower MSI Center sets the pace; how many colours a second it keeps
        up with is measured (`Driver::pace`, `MysticStatus.pace`), logged once, and said under
        "Your MSI lights follow the screen".
- [x] **Clokrix's own dropdown** (`Dropdown.svelte`, `dropdown.ts`), in place of every
      `<select>` (28, in 13 views):
      - a button (role combobox) named by its `<label>`, as the `<select>` was; its list in the
        page's top layer (`popover`), moved out of the label and kept inside a Settings window,
        which shuts out the rest of the page;
      - the keys of ARIA's select-only combobox: arrows, Home, End, Page Up and Down, Enter,
        Space, Tab, Escape, and letters to find an option; groups and options that can't be
        picked, as before;
      - "Copy to" and "Add a reading" pick an action and stay empty; each view sets its size
        through `--dd-*` variables.
- [x] **Locally:**
      - core tests (988), among them `up_to_twenty_colours_a_second_each_one_new` and
        `tells_how_many_colours_a_second_msi_center_keeps_up_with`;
      - clippy for Windows (core, app and service) and Linux;
      - the front end's types and tests (323, with `dropdown.test.ts`: keys, letters and
        placement).

      In the preview, the Monitor dropdown is named "Monitor", opens, takes Monitor 2 by click
      and by the keys, and closes on Escape and on a click elsewhere; in Settings' Gaming window
      its list opens inside the window, Escape closes only the list, and a click picks. Axe
      finds nothing with a list open. An alert's Sensor list (62 options in 9 groups) scrolls,
      and End then Enter picks the last. The sweep's new passes open the Monitor list and pick
      with the keys, pick in a Settings window, and find MSI Center's pace; the whole sweep
      (2461 checks) found only the preview's `/favicon.ico` 404s in the local Chromium, as
      before. Three small fixes after it were checked in the preview, and CI's sweep covers
      them: a press on the label's words closes an open list, the list's width is rounded up so
      its widest option doesn't wrap, and an option too long for the window wraps.
- [x] **CI**: run 46273093940 on ab126c9, every job green (the sweep with the new passes and
      the three fixes, the clean install and the upgrade); its test build is
      `clokrix-windows-ab126c9…`. CI's runner has no RK61 or MSI board, and its WebView2 isn't
      the owner's, so the fades and the dropdowns on the PC are the field check's.
- [x] **The dropdowns on the owner's PC**: the owner (2026-12-10), on 2.6.5: "drop down
      works".
- [x] **OpenRGB not needed on the owner's PC**: the owner (2026-12-10), after their field
      check:

      > go with MSI Center no openRGB needed

      So §1's steps 1 to 3 (Set up OpenRGB, another lighting program named, a header's LEDs) are
      closed as not needed, and the OpenRGB rows in
      [`docs/control-safety.md`](docs/control-safety.md) say they were not checked in the field.
      Clokrix is unchanged: OpenRGB stays the way to lights MSI Center doesn't drive, set up
      only when the owner presses Set up OpenRGB, and the Lighting view already offers it only
      in a note while MSI Center answers.
- [x] **The MSI fans fade smoothly**, at MSI Center's 2 or 3 colours a second: the owner
      (2026-12-10), on the released 2.6.5:

      > fans fade smoothly

      With this, §1's steps 4 and 5 (MSI Center and the RK61) and §4 are done on the owner's
      PC: all passed but step 4.8, the colour balance, which the owner left as it is.

#### The third try on the owner's PC

The owner (2026-11-29), on build ab126c9:

> the CPU light is fine but the keyboard lights flicker's

What was found: the fans and the keyboard take the same colours, eased in OKLab over 0.4 s, so
the flicker is the keyboard's. Each report seems to start its lighting afresh, and it took one
every 50 ms whenever any of red, green or blue moved a level: through every step of a fade's
long tail, and with every small shift of a film's colour. Per-key colours are no way round it:
rkcu's tests send them as 7 reports of 65 bytes, with no word of whether the keyboard keeps
them (read for behaviour only, no code copied).

- [x] **No flicker:** a keyboard takes a colour only once the screen's has moved 6 in OKLab
      (times 100, `colour::apart`; constructed, a step anyone sees) from the last it took, and
      at most every 350 ms, so no second holds more than 3, WCAG 2.3.1's flash limit
      (`royal::STEP`, `royal::A_SECOND`, `royal::PACE`). A fade from red to blue now takes a few
      colours, not one every 50 ms, and a still picture none. The fans keep up to 30 a second.
- [x] **Locally:** core tests (988), among them
      `takes_a_colour_only_as_the_screen_s_visibly_changes_up_to_three_a_second`; clippy for
      Windows (core, app and service) and Linux; the front end's types and tests (323). In the
      preview, the RK61's row says "up to 3 a second so its lights don't flicker", and the More
      text says why.
- [x] **CI**: run 46287602976 on 3878e7b, every job green; its test build is
      `clokrix-windows-3878e7b…`. Whether the keys still flicker, and typing, are the field
      check's (§1 step 5).

#### The fourth try on the owner's PC

The owner (2026-11-29), on build 3878e7b:

> the transition between the colors should be smooth, currently it look like it is flickering

So each report blinks the keys, and the one report known to be safe can't fade them. Looked
for, read for behaviour only, no code copied: kludgeknight (GPL-3.0) and rkcu's tests set
per-key colours in the keyboard's custom mode, 7 reports of 65 bytes; neither streams them,
says whether they blink, or says whether the keyboard keeps them in its memory, and the custom
mode's number is 14 in kludgeknight's notes and rkcu's unused list but 0 in kludgeknight's mode
list. No project found sends colours live. Asked of the owner: "Test custom mode (Recommended)",
over "Jump, no fade" and "Keep it as now".

The owner (2026-11-30), with a 6-second video of the keys following the screen at up to 3
colours a second:

> this is how color changes on the keyboard

Measured frame by frame (30 a second): between colours the keys hold steady; each new colour
shows as one frame in which the red drops, and in that frame, caught row by row as the phone's
camera reads it, the top row is still the old pink, the middle row green and the bottom row
blue or dark. So each report sends the keyboard through other colours for a moment before the
new one: not a fade the app can smooth, but the keyboard's own way of taking the report.

- [x] **The fade test** (`royal::Test`, `Royal::run_test`, `royal_test`), under the RK61's row:
      on the owner's press only, its custom mode (0x0E) and every key red, then 20 steps to
      blue 100 ms apart, 7 reports each (148 reports at most); then, once it has been unplugged
      and plugged back (blue is held for it 10 minutes at most), "Check" sends the custom mode's
      report alone, and what the keys show is what the keyboard kept. The view says each step,
      the colours sent and the slowest. The screen's colour waits while the test holds the
      keyboard; afterwards it follows the screen again, or its rainbow is back.
- [x] **Locally**, on Rust 1.100 (CI's): core tests (995), among them
      `colours_every_key_in_its_custom_mode_in_seven_reports`,
      `the_fade_test_sends_a_bounded_fade_then_only_the_check`,
      `a_fade_left_unchecked_lets_the_keyboard_go_after_ten_minutes` and
      `the_fade_test_ends_when_a_report_does_not_reach_the_keyboard`; clippy for Windows (core,
      app and service) and Linux; the front end's types and tests (323). In the preview at
      1280 and 390 px, the test box under the RK61 says each step, Check waits for a fade, and
      nothing scrolls sideways.
- [x] **CI**: run 46302428723 on 95c6115, every job green; its test build is
      `clokrix-windows-95c6115…`. The first run, 46298873015 on 38271ca, stopped only at Rust
      1.100's new clippy lint `chunks_exact_to_as_chunks`, now met with `as_chunks`.
- [x] **The owner's answer** (field check §1 step 5.7). The owner (2026-11-30), after Check:

      > the keys were blur after the check

      Read as "blue": unplugged and plugged back in, the keyboard still had the fade's last
      colour in its custom mode, so it keeps per-key colours in its memory. Sending them up to 3
      times a second (7 reports each) could wear that memory, so the screen's colour does not go
      through custom mode. The lighting report, which it keeps none of, stays the only way in,
      and each still blinks the keys; how often comes back to the owner.
- [x] **The owner's choice**: "One change per scene (Recommended)", over "Keep small steps" and
      "Don't follow the screen".

#### The fifth try: one change per scene

Each colour blinks the keys, so the keyboard takes as few as the screen needs.

- [x] **The pace** (`royal::Pace`): the screen's colour, not eased (`Target::colour`: easing
      would only delay a light that jumps), once it has settled on one at least 6 from the last
      the keyboard took (within 4 of where it stopped for 400 ms; OKLab times 100, constructed),
      at most one a second; a screen whose colour never settles gives it one after 2 s away. A
      fade on the screen is one change, under half a second after it ends.
- [x] **The fade test out**: its code, command, view box and sweep pass are gone; no per-key or
      custom-mode report is sent. Left in the keyboard: every key blue in its custom mode, which
      RK's own software can set again.
- [x] **Locally**: core tests (989), among them
      `takes_one_colour_each_time_the_screen_s_settles_on_a_new_one` (a cut, a 1-second fade, a
      cut right after, a screen that never settles) and
      `a_jumping_light_gets_the_screen_s_colour_at_once_not_eased`; clippy for Windows (core, app
      and service) and Linux; the front end's types and tests (323); the accessibility sweep,
      2461 checks, whose only 3 problems were the full Chrome build asking for a favicon the
      preview has none of (the headless build CI runs asks for none).
- [x] **CI**: run 46307919979 on 04b31f2, every job green, the sweep among them; its test
      build is `clokrix-windows-04b31f2…`.
- [x] **The owner, on the new build**: a film for a few minutes, one blink per scene; typing
      unchanged (field check §1 step 5). The blink was gone with the sixth try's Ambilight;
      typing, the owner on 2.6.5 (2026-12-10): "typing works fine".

#### The sixth try: the keyboard's own screen mode

The owner (2026-11-30), on build 04b31f2:

> the transition should be smooth, the previous color should slow down and the next color
> should start like it hsppens in the rainbow colors on the keyboard

The keyboard's rainbow is smooth because the keyboard animates it itself. The lighting report
blinks at each colour, and custom mode is kept in its memory, so neither can fade with the
screen. Looked for, read for behaviour only, no code copied:

- keylume (MIT; the RK84, its notes from RK's own Windows app): mode 15 is "Ambilight", and RK's
  app has a "real-time only" music and Ambilight stream (`SendMusicData`, starting `06 00`),
  which it did not work out further. Its mode numbers agree with the RK61's (14 custom, 17
  steady).
- openrgb-rk-r87pro (GPL-2.0; another RK board, 258A:019F): live per-key frames in feature
  report 0x06, sent again about once a second, or the keyboard goes back to its own effect.
- Nothing published gives the Ambilight stream's bytes, or says whether the RK61 has it.

The owner chose "I try RK's Ambilight (Recommended)", over "Claude reads RK's app" and "Keep
one change per scene".

- [x] **The owner, in RK's own software**: whether it offers Ambilight (or a music mode) for the
      RK61, and whether that fades smoothly; if it does, 30 seconds of its USB traffic
      (Wireshark with USBPcap). The owner (2026-11-30), with a screenshot of its "Light Effect
      Mode" list for the RK61:

      > there is no ambilight mode in RK software, i tried the music mode it's not smooth

      The list shows 22 effects, in keylume's order: Customize 14th, Ambilight 15th, Steady
      17th, then Music 22nd, so Clokrix's numbers (14 custom, 17 steady) agree with RK's own.
      RK's own live mode, Music, is not smooth either. Asked: whether Ambilight, listed 15th,
      follows the screen. The owner:

      > ambilight doesn't follow the screen, but the transition is smooth

      So Ambilight is an effect the keyboard plays itself, fading as it goes. Asked next, in RK's
      software: with Color Mixing off and one colour picked, whether Ambilight shows that colour
      (steady, breathing or cycling), and whether picking another fades to it or blinks; and
      whether Steady blinks when its colour is changed there. If Ambilight fades to a colour it
      is given, Clokrix can give it the screen's colour and let the keyboard fade. The owner:

      > it stays red and fades smoothly to blue
- [x] **Ambilight** (`royal::AMBILIGHT`, 0x0F, `Look::Colour`): the screen's colour goes in the
      same lighting report as before, its effect Ambilight instead of Steady (0x11), so the
      keyboard fades to each colour itself. The pace stays one change per scene, at most one a
      second, until the owner says how it looks and the unplug test shows Ambilight, like
      Steady, keeps nothing.
- [x] **Locally**: core tests (989); clippy for Windows (core, app and service) and Linux; the
      front end's types and tests (323); the accessibility sweep, 2461 checks clean (in the
      headless build CI uses).
- [x] **CI**: run 46381973252 on 3b1b843, every job green; its test build is
      `clokrix-windows-3b1b843…`.
- [x] **The owner, on the new build**: first the unplug test (field check §1 step 5.4) in
      Ambilight; then a film: the keys fade like the rainbow, no blink. The owner (2026-11-30):

      > it came back in rainbow, fades are smooth now

      So it keeps none of Ambilight's colours, as it kept none of Steady's, and the keyboard
      fades as the owner asked. The pace stays as it is unless the owner finds it slow.

#### The seventh try: the RK61's colours

The owner (2026-11-30), on build 3b1b843:

> the color on the keyboard and CPU case are different

The colour went red, green, blue, as Rangoli sends it (written for the RK71). RK's own app takes
the order per model from its settings (`RGBIndex`, in keylume's notes; the RK84's is red, green,
blue), and rkcu, written for the RK61, sends green first. So with red and green swapped, a red
or orange screen lit the keys green or yellow while the fans were red; blue looked the same.

- [x] **Green first for the RK61** (`royal::Order`, `Model`, `royal::order`): each model in
      `MODELS` carries its order, and the RK61's is green, red, blue. Test:
      `sends_the_rk61_its_colour_green_first`.
- [x] **Locally**: core tests (990); clippy for Windows (core, app and service) and Linux. The
      front end is unchanged.
- [x] **CI**: run 46394316633 on 28cc7e9, every job green; its test build is
      `clokrix-windows-28cc7e9…`.
- [x] **The owner, on the new build**: a red, a green and a blue picture full screen: the keys
      and the fans the same colour each time (field check §1 step 5.1). The owner (2026-12-09),
      on build 6d9fff0, which carries this too:

      > colors match now
- [x] No stream to record: Ambilight doesn't follow the screen, and Music isn't smooth.

#### The eighth try: the case's colour froze

The owner (2026-12-09), on build 28cc7e9:

> the CPU color sometime froze on any random color

The CPU is the case, whose fans Clokrix lights through MSI Center. No log came with it, so the
cause is read from the code, not seen. Two ways the service's worker could leave the fans on the
last colour sent:

- **One "did not answer" stopped everything for 30 s.** A single colour MSI Center did not
  answer (`TIMEOUT`) made the worker say MSI Center was not answering and wait 30 s before
  asking again, without putting the lights back: their put-back ran only while MSI Center
  answered. So the fans stayed on that colour for half a minute, then went to their Mystic Light
  effect, then followed again. 2.6.5 asks MSI Center for up to 30 colours a second, three times
  as many as before, which may make a moment's stall more likely.
- **A colour MSI Center missed was never sent again** while the screen stayed the same, as only
  a changed colour was sent.

Also found: an area whose style failed to change was counted as in it, so a second try would
only have sent colours.

- [x] **A stall is tried again** (`mystic::PATIENCE`, 5 s, constructed): "did not answer" and
      "not started" end the round, and the next colour, at most a second later, tries again.
      Only after 5 s of it does the worker say MSI Center isn't answering, putting the lights
      back first as far as MSI Center answers (`Driver::put_back` stops asking at the first
      "did not answer" and keeps the rest noted). A light that "reported an error" is likewise
      tried again for 5 s before it is put back; codes that say it can never take the colour
      still put it back at once (`mystic::lasting`). The service log says "Tried again", and
      "answers again, after N ms".
- [x] **The same colour again each second** (`mystic::REFRESH`): the app repeats its colour
      once a second, and the service now sends it on, once a second, even unchanged.
- [x] **Held only once in its style**: `Driver::drive` counts an area as held only after its
      style is set, so a try after a failure sets the style again.
- [x] Tests: `a_light_that_stalls_is_tried_again_and_put_back_only_after_a_while`,
      `a_stall_in_msi_center_is_tried_again_then_the_lights_go_back`, and the repeat in
      `drives_each_area_in_the_style_msi_lists_for_it_and_not_too_often`.
- [x] **Locally**: core tests (992); clippy for Windows (core, app and service) and Linux; the
      front end's types and tests (323); the notices check.
- [x] **CI**: run 48423784269 on 6d9fff0, every job green; its test build is
      `clokrix-windows-6d9fff0…`.
- [x] **The owner, on the new build**: a film for 15 minutes or more; the fans never stay on one
      colour (field check §1 step 4.7). Done with the ninth try's fix: "all fans follow now, same
      colour" (the owner, 2026-12-10). If they still do: for how long, whether the Lighting
      view's colour changes meanwhile, and service.log's "mystic light" lines from then. The
      owner (2026-12-09), in the same message as "colors match now":

      > no freeze so far

      Left open until a longer run: the freeze came only sometimes. The service log the owner
      sent next (the ninth try) has no stall in it at all: the freeze was MSI's kit refusing a
      colour, which this try did not change.

#### The ninth try: the case's lights differ from each other

The owner (2026-12-09), on build 6d9fff0, with a photo inside the case:

> all the case lights are different in color

In the photo the radiator's two fans and the pump's cap are blue, the side fans white, and the
fans at the bottom a pale green-white. Not yet known: what the screen showed, which of MSI
Center's 4 lights are ticked, and which fans are on which header or on the case's own hub. A
plain colour full screen, with the case's photo, says which fans follow; MSI Center's own
Mystic Light, set to one colour for everything, says whether MSI Center reaches every fan at
all.

- [x] **Asked of the owner**: lighting on, a plain red picture full screen, and a photo of the
      case; a screenshot of the Lighting view's Devices; then, lighting off, MSI Center's
      Mystic Light set to red for everything, and whether every fan goes red. The owner
      (2026-12-09), with a screenshot of Devices: all 4 of MSI Center's lights ticked (JRGB1,
      JRGB2, JARGB_V2_1, JARGB_V2_2), none with a note, and the RK61 ticked:

      > 1. none of the CPU fan
      >
      > 3. in MSI Center all fans turn red too

      So MSI Center reaches every fan, but Clokrix's red reached none of them, on the build whose
      red, green and blue had matched the keyboard earlier the same day. Clokrix's colours stop
      reaching the fans after a while, with MSI Center still answering. Two ways that fit, which
      the service log tells apart: the worker stuck in a call to MSI's kit that never returns
      (nothing logged after it, and lighting off and on would not help), or MSI Center putting
      the lights back in its own effect, which Clokrix doesn't notice, as it sets a light's style
      only when it first takes it (lighting off and on would help).
- [x] **Asked of the owner**: whether lighting off and on in Clokrix brings the fans back to
      the screen's colour, and service.log's "mystic light" lines. The owner (2026-12-09), with
      the whole service.log:

      > after turning lighting off and on, fans follow again

**What the log shows** (2026-11-29 to 2026-12-09):

- **MSI's kit refuses a colour now and then**, on a light that has taken colours for minutes:
  "refused what Clokrix asked" (`INVALID_ARGUMENT`, -101) 37 times and code -20 once, never a
  stall ("did not answer" only while MSI Center was starting). On build 6d9fff0, JRGB1 was
  refused 12 s after the lights were taken, JARGB_V2_2 10 s later, JRGB2 13 s after that. The
  other lights took the same colour in the same rounds, so it is not the colour itself.
- **Each refusal put the light back for good**: since 2.6.4, a light that refuses is put back
  and left alone until lighting is released. JRGB1 and JRGB2 went back to "Direct Lighting
  Control", in which they keep their last colour (the freeze on a random colour); JARGB_V2_1
  and JARGB_V2_2 went back to "CPUTemp", MSI's colour by CPU temperature. So the lights
  differed from each other, none took the red picture once all had been refused, and lighting
  off and on, which forgets the refusals, brought them back.
- **MSI Center takes 2 or 3 colours a second** on this PC (27 of 29 times; once 1, once 5):
  each call takes about a tenth of a second, and there are 4 lights. That is the pace the
  owner's field check asked for, and the limit on how smooth the fans can be through MSI's kit.

- [x] **A light that has taken colours is tried again** (`Driver::proven`): whatever MSI's kit
      answers, it is tried again with each colour for 5 s, its style set again first in case
      MSI Center changed it, before it is put back; then it is tried again 30 s later
      (`mystic::forget_due`, `RETRY`). A light that never took a colour and is refused for good
      is still put back at once, until lighting is released. Tests:
      `a_light_that_stalls_is_tried_again_and_put_back_only_after_a_while` (now with MSI's
      "refused what Clokrix asked"), `a_refused_light_that_had_taken_colours_is_tried_again_later`.
- [x] **Locally**: core tests (993); clippy for Windows (core, app and service) and Linux; the
      front end's types and tests (323); the notices check.
- [x] **CI**: run 48433436944 on 9edfa67, every job green; its test build is
      `clokrix-windows-9edfa67…`.
- [x] **The owner, on the new build**: a film for 15 minutes or more; every fan follows, all
      alike, and none stays on one colour (field check §1 step 4.7). The owner (2026-12-10), on
      build 9edfa67:

      > all fans follow now, same colour, but when the PC is idle two of the fans show different
      > colors.

#### The tenth try: two fans differ when the PC is idle

While the PC is idle the screen is usually the desktop, with no colour in it, so Clokrix sends
white (the default for "When the screen has no colour"), dimmed to the scene's brightness. Two
ways that fit, which a white picture and the service log tell apart:

- **White looks different on different fans.** The board's JRGB headers drive 12 V RGB fans,
  its JARGB headers 5 V addressable ones; a dim white or grey can show a tint on one kind and
  not the other, while a colour looks the same on both. Then a plain white picture full screen
  shows the same two fans differing, without the PC being idle, and the Lighting view names a
  grey.
- **MSI Center refuses those two again**, and they go back to their own effect (CPUTemp on
  JARGB_V2_1 and JARGB_V2_2) for 30 s at a time. Then service.log says "refused" and "back in
  CPUTemp" at those times.

- [x] **Asked of the owner**: a plain white picture full screen, the PC in use: do the same two
      fans differ? While the PC is idle and they differ, the colour the Lighting view says it
      sends, and which two fans (on the radiator, the side or the bottom); then service.log. The
      owner (2026-12-10):

      > white look different on those two fans

      So it is how those fans mix white, not a refusal. Offered: a colour balance for each light,
      or "When the screen has no colour" set to Clokrix blue or Off (which leaves white and pale
      scenes in films differing). The owner chose "Colour balance per light (Recommended)".
- [x] **A colour balance for each light** (`colour::Balance`, `LightingSettings::balance`,
      `balanced`): each light's red, green and blue, 0 to 100% (even by default; an even one is
      not kept). The app scales the colour by it per light before sending, for OpenRGB's devices,
      MSI Center's lights and the RK61 alike (the RK61's pace weighs the balanced colour, so a
      change to its balance shows). Test: `each_light_takes_the_colour_with_its_own_balance`.
- [x] **MSI Center's lights each take their own colour**: the service's `MysticColour` request
      now carries a colour for each light (`mystic::AreaColour`, `Driver::colours`), where it
      carried one for all. Protocol 16 is unchanged: no release has had it, and the app and service
      install together.
- [x] **The view**: under Devices, each ticked light that follows has a "Colour balance" to open,
      with Red, Green and Blue sliders in steps of 5%, its values in its summary while uneven,
      a note on using a white picture, and **Even again**. The preview keeps it as the app does;
      the sweep opens JARGB_V2_1's, sets its blue to 70% and checks it is kept, with axe and the
      sideways-scroll check.
- [x] **Locally**: core tests (995); clippy for Windows (core, app and service) and Linux; the
      front end's types and tests (323); the notices check; the accessibility sweep, 2485 checks
      clean.
- [x] **CI**: run 48489600526 on 40b1bba, every job green; its test build is
      `clokrix-windows-40b1bba…`.
- [x] **The owner, on the new build**: a white picture full screen, then the odd fans' light's
      balance lowered until they match (field check §1 step 4.8); then a film. The owner
      (2026-12-10):

      > it is JARGB_V2_1 but it manages multiple fans so leave different white color

      The two fans share JARGB_V2_1 with fans whose white already matches, and MSI's kit sets a
      whole header, not one fan, so a balance for the header would put those others off. The
      owner leaves the white as it is. The balance stays: it serves a light whose fans are all
      alike, and does nothing until set. For idle, "When the screen has no colour" set to
      Clokrix blue or Off shows no white at all.

### 2.6.6 — the phone wheel on the owner's PC

The owner (2026-12-10), on the released 2.6.5:

> the steering wheel does not work in clokrix

Their answers:
- Where it stops: "Starts, game ignores it".
- The game: "ETS2/ATS, game first".
- `joy.cpl` while the phone steers: "Listed, and it moves".
- The phone's round trip: "Yes, with a number".

So Clokrix's side works: the virtual controller is plugged in and Windows sees it follow the
phone. The game doesn't. The controller is plugged in only while a phone steers, which here
was after Euro Truck Simulator 2 had started. Forum reports (anecdotal, none from SCS) more often
name Steam Input, and picking the "XInput Gamepad" entry in Options → Controls.

- [ ] **Asked of the owner**: close the game, start steering, then start the game and pick the
      gamepad in Options → Controls; if it still doesn't move, Steam's Properties → Controller →
      Disable Steam Input. If the order is what matters, the controller stays plugged in while
      Clokrix runs, so a game sees it whenever it starts.

**Keep the controller plugged in** (on "continue", 2026-12-15): the controller was plugged in
only while a phone steered, so a game started first, as the owner's was, could miss it. Rather
than wait on the test above, the PC can now keep it plugged in. Off by default: a game that
reads only the first controller may read this one instead of a real one.

- [x] **The rules** (`clokrix_core::wheel::slot`): one controller, taken by each session and
      given back as it ends; kept plugged in between sessions while the option is on (with Pro
      and the driver set up), else unplugged. A session the same phone replaced gives back
      nothing, so it can't let go of or unplug the new one's controller. Turned off, it is
      unplugged at once, or when the phone steering stops; a controller that refused a report is
      unplugged, not kept; Clokrix quitting unplugs it.
- [x] **The app** (`wheel.rs`): `WheelOptions.keep_plugged` (settings from before load with it
      off). The controller is plugged in at start, when the option is turned on, when the driver
      is set up and when Pro comes back, on a thread of its own; Pro ending unplugs it. Each
      session lets go of everything as it ends. The game's rumble comes from the controller's
      own thread and goes only to the phone steering. The status says whether one is plugged in.
- [x] **Settings → Remote → Wheel**: "Keep the controller plugged in while Clokrix runs", with
      its More (games that look only as they start; the first-controller catch) and "Plugged in
      now: a game started from now on sees it". Settings' search finds it. The wheel's More says
      to start steering first, or keep it plugged in.
- [x] **Version 2.6.6**: What's new has this, and the sideways wheel for phones (shown by the
      phone app once the PC is 2.6.6). README, docs/remote.md and the field check (§2 step 6,
      "Started first") say it.
- [x] **Tests**: `slot.rs` (6: a session's own controller unplugged after it, the kept one
      before and after, off now or at the session's end, a replaced session, a failed plug,
      quitting); the options from before 2.6.6.
- [x] **Locally**: the core's tests (1002); clippy for Windows (core, app, service) and Linux
      (core, service); the front end's types and tests (324); the Wheel tab in the preview at
      1280 and 390 px, the switch on and off, no sideways scroll; the accessibility sweep (2488
      checks; its only finds were the full Chromium here asking for /favicon.ico, which CI's
      headless shell doesn't).
- [x] **CI**: run 49479203410 on 4c1d2c8, every job green, among them the Windows app's and the
      accessibility sweep.
- [x] **2.6.6 released** (2026-12-15, on the owner's go: "Release 2.6.6"). `main` fast-forwarded
      to 4c1d2c8 (green on CI in run 49479203410; ROADMAP after it), then Release run
      49481959865 from `main` tagged `v2.6.6` on 4c1d2c8. It fetched PawnIO, PresentMon and
      ViGEmBus against their pinned hashes, checked that OpenRGB's pinned installer still
      downloads as pinned, built the relay and Pro's checkout in, and put the 19.85 MB
      (19,845,120 bytes) `Clokrix_2.6.6_x64_en-US.msi`, its checksums and then `latest.json` in
      the bucket. It then checked that the website's `/download` gives the 2.6.6 installer and
      `/updates/latest.json` offers 2.6.6, and published the same files here and to the private
      copy in `nanu1605/vyro-releases`. GitHub's digests here: MSI `1bbb4f6b…`, `latest.json`
      `63cb055e…`, `SHA256SUMS.txt` `241bef8a…`. Unsigned, as before (the signing steps
      skipped); no secret in the log. Installed copies of 2.5.2 and later update to it from the
      website at their next check. No deploy was needed: the website, the checkout and the
      relay are unchanged by it.
- [ ] **The owner, on 2.6.6**: turn it on, start Euro Truck Simulator 2, then start steering:
      the game sees the controller in Options → Controls.

The owner's screenshot of the phone (2026-12-10):

> this is what i can see on the phone, make the steering horizontal so it is easy to use like a
> controller.

What it shows, and why:
- **An iPhone, the page upright**: the wheel at the top, the pedals as tall columns. An iPhone's
  browser lets no page go full screen (only a video) or turn itself (Screen Orientation's lock
  isn't there), and 2.6.0 relied on both, as Android does them.
- **The top line, Centre and Stop under the clock and the battery**: the app, run from the Home
  Screen, is drawn under the status bar, and the wheel kept no room for it.
- **The top line ends "through a relay server"**: the session went through the TURN server, not
  straight across the Wi-Fi, so its delay is more than it need be.

- [x] **Sideways on an upright page** (`Wheel.svelte`): while steering, a page taller than wide
      draws the wheel a quarter turn clockwise, in a frame of its own (a browser draws the
      full-screen element itself untransformed). The phone held sideways, its top to the left,
      reads it upright: the brake on the left, the throttle on the right, the bar along the top.
      A page that turns itself (Android in full screen, an iPhone with rotation lock off) is
      drawn as before. Each edge keeps clear of the clock, the notch and the home bar (the safe
      areas, turned with the page), and the wheel takes the height the buttons leave.
- [x] **Level is straight on** (`Steering::levelled`): a session's centre is the phone held level
      and sideways, either way round, taken once it is within about 27° of sideways; until then
      the wheel stays straight and the page says "Turn the phone sideways to steer" ("…, its top
      to the left, …" on a page drawn turned, which reads upright only that way). Centre still
      makes the way the phone is held straight on. On a turned page the pedals read the finger
      along the page's up, the screen's right (`pedalAt`).
- [x] **Tests**: `wheel.test.ts` (level and sideways either way round, with Android's and the
      iPhone's gravity and leaning back; the pedals on a turned page); the relay's end to end at
      390 × 844: the wheel drawn sideways with the pedals at its ends, "Turn the phone sideways,
      its top to the left, to steer", half right from level is half the stick (16384), the
      throttle at the page's top full (252), axe while steering.
- [x] **Locally**: the front end's types and tests (324); the end to end's wheel part, which
      passed whole (sideways, steering, the throttle, letting go when the link goes, Stop). Its
      screen part (the slow view's pictures) does not run in this container, so a local copy
      skipped it; CI runs it whole. Screenshots of the steering page upright (drawn sideways)
      and in landscape (as before) checked.
- [x] **CI**: run 48517209085 on ffd85b0, every job green, among them the relay's end to end
      whole (the turned page, the hint, steering from level, the throttle at the page's top).
- [x] **The relay deployed** (2026-12-10, on the owner's go: "deploy the relay"): `main`
      fast-forwarded to b0e700a, then Relay run 48524743547 from `main` built the phone app,
      passed the relay's checks and 41 tests, and deployed (version 308297de); no key in the
      log. Phones get the sideways wheel the next time they open the app. The PC's Clokrix is
      unchanged.
- [ ] **The owner, on the iPhone**: start steering, turn the phone sideways (its top to the
      left): the wheel reads upright, nothing under the clock, level is straight on.

### Tax invoices (GST), from the checkout

The owner, 2026-12-11:

> Urgent:
> GST: 23AAHCJ6800H1ZS, SAC code: 998313, invoice format and export treatment make them ASAP.
> When the purchase is made the mail should be sent to the buyer with the attach invoice.

The checkout (`licence/`) changes; the app does not. docs/pro.md → Tax invoices has it all.

- [x] **The rules** (`gst.ts`): GST at 18%, taken out of the price, never added. CGST 9% + SGST
      9% in Madhya Pradesh (the GSTIN's state), IGST 18% elsewhere in India, by the buyer's
      state or their GSTIN's. Abroad in dollars, an export of services: no IGST under a Letter
      of Undertaking for that financial year (`GST_LUT`), else IGST 18%, refundable. Abroad in
      rupees, not an export, so IGST 18%. CGST and SGST always equal; every split adds up to
      what was paid. A GSTIN is checked, its check character too.
- [x] **The checkout asks who the invoice is for**: the email, the country (the connection's
      first), and in India the state (a business: its GSTIN, legal name and address), only in
      rupees; elsewhere, the address. Checked again by `/order` before Razorpay makes an order.
- [x] **The invoice** (`pdf.ts`): one A4 PDF, written without a library, in the viewer's
      Helvetica. Numbered CLX/26-27/00001 through each financial year, TEST/… for Test keys
      ("Test payment: not a tax invoice"). Seller and buyer, SAC 998313, place of supply, reverse
      charge, taxable value, each tax, total, the amount and tax in words, and an export's
      endorsement, ARN and country of destination. Kept in the ledger as issued.
- [x] **The email** (`mail.ts`), through Resend's API, seconds after the payment, from the
      ledger's alarm: the PDF attached, and the key. A copy to the seller, replies to them. A
      failed send is tried 5 more times over about 16 hours, each named so Resend never sends
      one twice. The page with the key says where the invoice went.
- [x] **The dashboard**: each sold key's invoice number and whether it was emailed; Invoice (the
      PDF) and Email invoice; Export CSV with each invoice's GST figures, for the returns.
- [x] **The website**: terms (GST included in India, no tax added elsewhere, the invoice
      emailed), delivery, privacy (invoices kept as the law asks, unpaid orders' billing details
      deleted after 7 days, Resend named), and the GSTIN on the contact page.
- [x] **Tests**: `gst.test.ts` (16: GSTINs, every treatment and its rounding, financial years,
      Indian grouping and words, the billing checks, the PDF's structure and words, the email);
      the checkout's suite (71 in all), in workerd with stand-ins for Razorpay and Resend: each
      treatment's PDF as emailed, a business, a Letter of Undertaking, one invoice for a payment
      both the page and the webhook bring, numbers in order, Test keys, no GSTIN, no mail key,
      a failed send shown and sent again from the dashboard, billing details forgotten.
- [x] **Locally**: the checkout's types and tests; the form in Chromium at 1280 and 390 px, in
      both themes, with axe (nothing found) and no sideways scroll; its rules (India, a GSTIN,
      the dollar page) clicked through; sample invoices rendered and read.
- [x] **CI**: run 48793022953 on 1a6e01c, every job green, among them the checkout's (its 71
      tests).
- [x] **The owner: Resend**: an account, the website's host verified there, and its key as the
      Worker's secret `MAIL_API_KEY` (docs/pro.md → Setting it up, step 7). The owner,
      2026-12-15: "continue, MAIL_API_KEY set in cloudflare. accountant approved SAC 998313".
      Whether Resend's domain check passed is not seen from here: the dashboard's rows say
      "Emailed" once a send goes, "Email failed" if Resend refuses it.
- [x] **A Letter of Undertaking**: none (the owner, 2026-12-14: "continue, No Letter of
      Undertaking ARN."). `GST_LUT` stays unset, so every export pays IGST 18% out of the $100,
      as each export invoice says ("… on payment of integrated tax").
- [x] **The checkout deployed** (2026-12-14, on the owner's go: "Deploy the checkout"): `main`
      fast-forwarded to 1a6e01c, then Licence run 49391485040 from `main` passed the checkout's
      checks and 71 tests, and deployed (version d1cc7754), the GSTIN among its settings; no key
      in the log. Sales from now on get their invoice. Whether Resend's key was set first is not
      seen from here: until it is, invoices wait on the dashboard, unsent.
- [x] **The SAC**: the owner's accountant approved SAC 998313 (the owner, 2026-12-15, as above).
- [x] **The owner's accountant**: the treatments (exports with IGST paid, rupees from abroad
      not an export) and GST for a month's tables, below. The owner, 2026-12-20: "Confirmed".
- Not done: e-invoices (IRN), not needed below ₹5 crore of turnover a year. (Invoices for keys
  sold before: Make invoice, below.)

**Credit notes on refunds** (on "continue", 2026-12-14): a refund left the sale's GST declared,
with nothing to show it was given back.

- [x] **The rules** (`gst.ts`, `creditTax`, `makeCredit`): a credit note against the invoice,
      CRN/26-27/00001 in its own series (TCRN under Test keys), the refund's tax split as the
      invoice's was, at its rates; CGST and SGST stay equal, and it adds up to what was refunded.
- [x] **Made on a refund** (`Ledger.credit`, from `refund.processed`): one for each Razorpay
      refund, a part refund too, never more in all than the invoice's total; none for a sale
      without an invoice. The key goes off, as before.
- [x] **The PDF and the email**: the same page headed "Credit note", naming the invoice and its
      date, the refund and the payment, "Total credited"; the email says what was refunded,
      that the key is off, and carries no key. Emailed and retried as invoices are.
- [x] **The dashboard**: each key's credit notes; Credit note (its PDF) and Email credit note;
      the CSV's credited figures. The refunds page says a credit note is emailed.
- [x] **Tests**: `gst.test.ts` (18: the split at every treatment, the numbers, the PDF's words,
      the email); the checkout's suite (75): a part refund then the rest, the same refund twice,
      nothing past the total, the key off, no credit note without an invoice, Test keys' series,
      the dashboard's PDF and resend. The rate limit's test failed once here: its 41 requests
      crossed the turn of a clock minute, which the limit counts by, so they were counted in
      two. It now starts them well inside one minute.
- [x] **Locally**: the checkout's types and tests; a credit note rendered and read.
- [x] **CI**: run 49394730852 on c108e40, every job green, among them the checkout's (its 75
      tests).
- [x] **The checkout deployed** (2026-12-14, on the owner's go: "Deploy the checkout"): `main`
      fast-forwarded to c108e40, then Licence run 49398500190 from `main` passed the checkout's
      checks and 75 tests, and deployed (version fee8a78e); no key in the log. Refunds from now
      on get their credit note.

**Invoices for keys sold before invoices** (on "continue", 2026-12-14): those sales had none.

- [x] **Make invoice** on the dashboard, for a key sold (or bought under Test keys) without one,
      not refunded, its price known: a form for the buyer (name and email filled in from
      Razorpay; country, state, a business's GSTIN and name, address), checked as the checkout
      checks it, but in what the sale was paid (dollars from India too). `Ledger.invoiceLater`
      makes the next invoice, dated today, "Paid on" the sale's date (`Invoice.paid`), and it is
      emailed with the key as any other.
- [x] **Tests**: `gst.test.ts` (20: the two dates on the PDF and in the email, India in dollars);
      the dashboard's test makes one for a key from before (a GSTIN refused, an address asked
      abroad, then IGST in dollars, emailed with the key and "Paid on"; again: refused).
- [x] **Locally**: the checkout's types and tests (77); the form in Chromium at 1280 and 390 px,
      both themes, axe (nothing found), no sideways scroll, India's fields shown only for India.
- [x] **CI**: run 49399806107 on 56d5eb0, every job green, among them the checkout's.
- [x] **The checkout deployed** (2026-12-14, on the owner's go: "Deploy the checkout"): `main`
      fast-forwarded to 56d5eb0, then Licence run 49404155905 from `main` passed the checkout's
      checks and 77 tests, and deployed (version 89ba82f8); no key in the log. Make invoice is
      on the dashboard.

**GST for a month, for the accountant** (on "continue", 2026-12-15): the invoices were made, but
each month's returns still had to be added up from the CSV. Razorpay gives no rupee figure for a
dollar payment (its own SDK's payment has none), so the owner was asked how dollar sales should
show, and chose "Keep dollars (Recommended)".

- [x] **The figures** (`returns.ts`): a month's invoices and credit notes, by India's date,
      grouped as GSTR-1 asks (4A B2B, 5 B2C Large, 6A exports, 7 B2C Others by place of supply,
      9B CDNR and CDNUR, 12 SAC summary, 13 documents) and GSTR-3B (3.1(a), 3.1(b), 3.2). A
      credit note counts in its own month, against its invoice's table: B2C (Others) nets, the
      others are listed. Each figure in its document's currency; Test keys' documents left out.
- [x] **The dashboard**: GST for a month (the toolbar): the months there are, the month's
      invoices, credit notes and GSTR-3B lines on the page, and one CSV with every table under
      its heading (a byte-order mark first, for spreadsheets). `POST /dashboard/gst`.
- [x] **Found on the way**: the keys CSV's dates were UTC, so a sale before 5:30 in the morning
      took the day before (on the 1st, the month before); now India's, as the invoices are. The
      keys table grew past a 1280-pixel window once a sale had a credit note (its line did not
      wrap); now it wraps.
- [x] **Tests**: `returns.test.ts` (7: the month in India, every table with constructed sales
      and refunds, netting, totals that add up, the CSV's headings, figures and formula-proof
      names, an empty month); the dashboard's test asks for a month, a month not as the page
      sends it (refused before the pass is spent), and an empty month (84 in all).
- [x] **Locally**: the checkout's types and tests; the card in Chromium with sales made through
      the checkout and a refund (1280 and 390 px, both themes): axe on it found nothing, nothing
      scrolls sideways, the CSV saved with its tables.
- [x] **CI**: run 49492656317 on 2ddb4ac, every job green, among them the checkout's (its 84
      tests).
- [x] **The checkout deployed** (2026-12-15, on the owner's go: "Deploy the checkout"): `main`
      fast-forwarded to 2ddb4ac, then Licence run 49510649810 from `main` passed the checkout's
      checks and 84 tests, and deployed (version 2f4ac603); no key in the log. GST for a month
      is on the dashboard, and the keys CSV dates as the invoices do.
- [x] **The owner's accountant**: whether the tables are as they want them. The owner,
      2026-12-20: "Yes."

**Mail that waited for Resend's key** (on the owner's word that it is set, 2026-12-15): the
ledger's alarm did nothing without the key and was not set again, so an invoice made before the
key waited for the next sale to wake it, and one older than MAIL_DAYS (3) was never tried by
itself.

- [x] **Sent once the key is there** (`Ledger.mailWaiting`): each start of the ledger (a secret
      set, or a deploy, starts it again) with the key sets the alarm at once if an invoice or a
      credit note is due. A document never tried gets its first try whatever its age; MAIL_DAYS
      still ends the retries after a failure.
- [x] **Tests**: the checkout's test of an invoice made without the key now ages it 5 days, sets
      the key, and sees it emailed at the next start with no sale to wake it; run on the code
      before, it waited in vain (84 in all).
- [x] **CI**: run 49514443562 on acc22c1, every job green, among them the checkout's (its 84
      tests).
- [x] **The checkout deployed**, on the owner's go: the deploy itself starts the ledger again,
      which sends whatever waited. Tried 2026-12-15 on the owner's go ("Deploy the checkout"):
      `main` fast-forwarded to acc22c1, then Licence run 49613857832 passed the checkout's
      checks and 84 tests, and its deploy step failed: Cloudflare's API answered Wrangler's
      request for the Worker's deployments with "An unknown error has occurred [code: 10013]",
      before any upload, so the live checkout stayed version 2f4ac603. Its one re-run (attempt
      2) failed the same way. The same token read the R2 bucket in that step, and the deploy of
      09:43 that day went through; the owner had set `MAIL_API_KEY` in Cloudflare's dashboard
      between the two. Others report 10013 as Cloudflare's own, sometimes for a day; no known
      fix. No key in either log. An hour later, on the owner's word ("Retry in an hour"),
      Licence run 49627241549 from `main` (acc22c1) passed the checks and 84 tests, and
      deployed (version 44061146); no key in the log. So 10013 was Cloudflare's, and passed.

**The dashboard, read aloud** (on "continue", 2026-12-15): axe on the whole signed-in dashboard,
run while checking GST for a month, found two things from 2.6.0's dashboard.

- [x] **The chart's bars**: each month's bar is focusable and named ("December 2026: 1 sold"),
      but sat in an SVG marked as one image, whose parts are not read, and a bar had no role a
      name is allowed on. The chart is now a named group, and each bar an image with its name;
      focus still shows its tooltip.
- [x] **The buttons' column** had an empty header; it is now "Actions", read by screen readers
      and not shown.
- [x] **Locally**: the checkout's types and tests (84); the signed-in dashboard in Chromium, with
      sales and a refund made through the checkout, the GST card open: axe found nothing on the
      whole page at 1280 and 390 px in both themes, and nothing scrolls sideways.
- [x] **CI**: run 49630713040 on 16edb20, every job green, among them the checkout's.
- [x] **The checkout deployed** (2026-12-15, on the owner's go: "Deploy the checkout"): `main`
      fast-forwarded to 16edb20, then Licence run 49650810045 from `main` passed the checkout's
      checks and 84 tests, and deployed (version 3ab037fd); no key in the log.

### The website's policy pages

The owner sent a review of the website's terms, privacy, refunds and delivery pages
(2026-12-16). The checkout (`licence/`) changes; the app does not. Drafted for the owner to read
side by side; nothing is live until they say so.

- [x] **The pages** (`site.ts`): company details (name, CIN, registered office, email, phone,
      hours) and a Grievance Officer section on the terms, refunds and privacy pages, the CIN,
      hours and officer on Contact; "Law and disputes" with the consumer routes; refunds after
      14 days; privacy: who handles the data, where, for how long, and the buyer's rights. The
      CIN and hours are vars in `wrangler.jsonc`; the officer is the var `GRIEVANCE_OFFICER`,
      from the repository variable `CLOKRIX_GRIEVANCE_OFFICER`.
- [x] **Dated, with earlier versions kept** (`earlier.ts`): each policy page has its own date and
      lists its earlier versions, each served at `/terms/v1` and so on, word for word as served
      since Pro went on sale (rebuilt from the history, with when each applied). The pages
      changed on 2026-12-15 without a new date; their versions say what they showed.
- [x] **Locally**: the checkout's types and tests (88, 4 new, with the choices below); the pages
      in Chromium with the
      company's details: axe found nothing at 1280 and 390 px in both themes, and nothing
      scrolls sideways.
- [x] **The owner's choices** (2026-12-16): the officer's name "Repository variable
      (Recommended)", the activation "Promise an offline unlock (Recommended)", payment disputes
      "Pause, then decide (Recommended)"; the open-source, trial, drivers and business-key lines
      skipped, so none is added. The terms now say what activation needs, that Pro keeps working
      while the service cannot be reached, and that an update keeping Pro working without it
      comes first, at least 90 days before any closure; a disputed payment pauses the key, and
      only money returned turns it off for good (by hand, with the dashboard's Cancel and
      Restore).
- [x] **The deploy** (`licence.yml`, on the owner's choice): passes `CLOKRIX_GRIEVANCE_OFFICER` on
      as the Worker's `GRIEVANCE_OFFICER`, and with the website's host set refuses to deploy
      without it. Its check run locally with and without each variable.
- [x] **The owner set** the repository variable `CLOKRIX_GRIEVANCE_OFFICER` and checked the
      contact variables (2026-12-16: "Variable added", "checked all as expected"), and left three
      points to Claude ("You decide all three"): the emails' keeping and where the data is kept
      stay as drafted; a refund now drops the key's PC details (`Ledger.revoke`), and the ledger
      drops those of keys refunded before at its next start, so the privacy page says a refund
      deletes them. A key the owner turns off keeps them, to be turned back on there. The
      refund test checks both; run on the ledger before, it fails.
- [x] **CI**: run 49779428695 on 14e6178, every job green, among them the checkout's (88 tests).
      Then run 49785355268 on d3fa05f, with the refund's PC details (below): every job green.
- [x] **The checkout deployed** (2026-12-16, on the owner's go: "Deploy the checkout"): `main`
      fast-forwarded to d3fa05f, then Licence run 49816994672 from `main` passed every check (the
      new one for the officer among them) and 88 tests, and deployed (version 579a7a56) at 7:45 pm
      IST, the day the changed pages are dated. The log shows the CIN and hours, and the officer
      and contact details as hidden; no key in it. So the earlier versions dated "until the
      version of 16 December 2026" ran until then.
- [x] **The owner**: a complaint by email gets its ticket number by hand, in the acknowledgement.
      Now from the dashboard's register (below).

**The CIN, phone and website on invoices** (the owner, 2026-12-16: "add the CIN, phone and
website to invoices").

- [x] **New invoices and credit notes** (`gst.ts`, `pdf.ts`): the seller block adds "CIN:",
      "Phone:" and "Website:" (the CIN var, CONTACT_PHONE, and SITE's host). Each document keeps
      the seller as it was when issued, so those issued before show as they did. A credit note
      against one of those takes the three from the seller at the refund.
- [x] **Tests**: the PDF names the three; an invoice without them shows none; a credit note
      against it takes the seller's now, and a newer invoice's stay on its credit notes; the
      emailed invoice carries the CIN and phone (89 in all). A constructed invoice, rendered:
      the seller block grows by three lines, the rest of the page unchanged.
- [x] **CI**: run 49867001520 on e4b51a6, every job green, among them the checkout's (89 tests).
- [x] **The checkout deployed** (2026-12-16, on the owner's go: "Deploy the checkout"): `main`
      fast-forwarded to e4b51a6, then Licence run 49871530012 from `main` passed every check and
      89 tests, and deployed (version 10a037a7); no key in the log. Invoices and credit notes
      made from then on carry the CIN, phone and website.

**The complaints register** (offered on "continue"; the owner, 2026-12-16: "Build the
register"). The terms promise a ticket number with each acknowledgement and a copy of the
complaint as recorded; until now both were by hand.

- [x] **The register** (`complaints.ts`, the ledger's `complaints` table): each complaint gets a
      ticket, `GRV/26-27/00001`, by its financial year. Its acknowledgement, emailed through
      Resend with a copy to the seller, gives the number, when it will be resolved by, and the
      complaint as recorded; one sent by hand is marked so. Due: acknowledged within 48 hours,
      resolved within a month (the same day of the next month in India, or that month's last).
      Resolved with how, in the owner's words, or opened again. Deleted three years after it is
      resolved.
- [x] **The dashboard**: a Complaints button (counting the open ones) and card: the form, then
      the register, each with its state (to acknowledge, acknowledged, overdue, resolved), its
      due dates in IST, the complaint as recorded, and its actions.
- [x] **The privacy page** (dated 17 December 2026): complaints among what is kept, and for how
      long; Resend sends acknowledgements too. Its version of 16 December is kept as
      `/privacy/v4`, the company's details in it filled in when shown, as set.
- [x] **Locally**: the checkout's types and tests (96: the module's 6, and the register end to
      end: numbers, the acknowledgement and its copy, again, by hand, resolve, reopen, without
      Resend's key, deleted after three years); the card in Chromium with constructed complaints
      and the server stubbed, recording one through the form: axe found nothing at 1280 and 390
      px in both themes, and nothing scrolls sideways; the same for the privacy page and its v4.
- [x] **CI**: run 49875425190 on a6653a4, every job green, among them the checkout's (96 tests).
- [x] **The owner** approved the privacy page's new lines, and **the checkout deployed**
      (2026-12-17, on the owner's go: "Approve and deploy"): `main` fast-forwarded to a6653a4,
      then Licence run 49879464074 from `main` passed every check and 96 tests, and deployed
      (version d41e87d6) at 12:34 am IST, the day the privacy page is dated; no key in the log.
- [x] **Kept open across refreshes** (on "continue"): the dashboard refreshes itself every 4
      minutes, and each time drew the register again, closing a complaint's text the owner had
      opened and losing focus from its buttons. Now the open ones stay open, and focus goes back
      to the same control of the same complaint, or to its first button when that control went
      with its action. Checked in Chromium: opened, focused, redrawn; marked acknowledged.
- [x] **docs/pro.md**: setup lists `CLOKRIX_GRIEVANCE_OFFICER` (the deploy needs it with the
      host), and the CIN and hours in `wrangler.jsonc`; The website says what the policy pages
      show, and how to change one: its date the day it is deployed, the version it replaces
      added to `earlier.ts`.
- [x] **CI**: run 49880916410 on 8dd8ef9, every job green, among them the checkout's (96 tests).
- [x] **The checkout deployed** (2026-12-17, on the owner's go: "Deploy the checkout"): `main`
      fast-forwarded to 8dd8ef9, then Licence run 49888228500 from `main` passed every check and
      96 tests, and deployed (version d8925dbe); no key in the log.

### Keys given, each with a bill

The owner, 2026-12-17:

> Given keys get a bill too. My CA's answer: they can use a different series, but there must be
> a bill, priced ₹0, saying the key was given free.

and: "A way to remove cancelled given keys from the list would help too." Their four given keys
are discarded (three cancelled; the one on their own PC cancelled once its new key is in, so Pro
never switches off). The checkout (`licence/`) changes; the app does not.

- [x] **Give a key asks for everything a purchase does** (`/dashboard/give`, `billFrom`): name,
      email, country, the state in India, the address abroad or with a GSTIN, a business's name
      with its GSTIN. The form sends nothing until those that apply are filled in; the details
      are checked (`check: true`) before the passkey's prompt, so a mistake costs no sign-in. No
      key without the seller's GSTIN. `/give` gives keys no more (410): it keeps its devices.
- [x] **The bill** (`gst.ts`, `pdf.ts`, `mail.ts`): `GIV/26-27/00001`, by financial year, kept
      with the invoices (`free`): SAC 998313, ₹0, its tax lines at ₹0, titled "Bill: free of
      charge", with "Clokrix Pro given free of charge: nothing was charged, and nothing is due"
      under the title and at the foot; no Razorpay lines. Made with the key, in one transaction,
      and emailed with it to them, a copy to the seller, retried as an invoice is.
- [x] **GST for a month** (`returns.ts`): GIV bills in 13 alone, as their own series, in no
      figure; the CSV and the card count them.
- [x] **Remove** (`/dashboard/remove`, `Ledger.removeGiven`): a given key the owner cancelled,
      deleted from the list; its bill kept. Sold keys never.
- [x] **The privacy page**: a given key's bill among what is kept, with the accounts; Resend
      sends bills too; a key turned off by the seller keeps its PC's details until removed. Its
      version of 17 December, 12:34 am is kept as `/privacy/v5`.
- [x] **Locally**: the checkout's types and tests (100: the bill's number, ₹0, PDF and email; 13
      alone; giving end to end with every refusal, the email and its PDF, GST unchanged but 13,
      Remove only once cancelled and never a sold key, its bill kept; the key page's sign-in
      checks through `/give/devices`). In Chromium, the form, stubbed: refused until filled (in
      India, with a GSTIN, abroad), the check before the sign-in, the bill on the row, Remove;
      axe found nothing at 1280 and 390 px in both themes. A constructed bill, rendered.
- [x] **CI**: run 49892624624 on 410d4d7, every job green, among them the checkout's (100 tests).
- [x] **The owner** approved the privacy page's lines, and **the checkout deployed** (2026-12-17,
      on the owner's go: "Approve and deploy"): `main` fast-forwarded to 410d4d7, then Licence run
      49986640762 from `main` passed every check and 100 tests, and deployed (version 40ff2c9b)
      at 11:19 am IST; no key in the log.
- [x] **The owner**: new keys given from the dashboard; the old one on their PC cancelled and
      removed once its new key is in; the three cancelled ones removed. The first given key's
      bill (`GIV/26-27/00001`) arrived by email, as the owner's screenshot of 2026-12-17 shows.
      The owner, 2026-12-20: the key on their PC swapped, "done"; the three removed, "Done".

### The bill's email, centred and moving; a key given says so

The owner, 2026-12-17, with screenshots of the first given key's email and of the dashboard:

> The generated bill is fine, but make it center-aligned and add clokrix animation in it, I have
> attached the screenshot of the email which I have received.
> Also, after the key is generated, there is no pop-up that the key is generated. It just shows
> the key and nothing else.

The dashboard said it, in a line at the foot of the page, under the whole list: out of sight. The
checkout (`licence/`) changes; the app does not.

- [x] **The moving logo** (`scripts/mail-logo.mjs`, `licence/src/mail-logo.gif`): the logo for dark
      backgrounds (`assets/brand/clokrix-logo.svg`), drawn by Chromium frame by frame and put
      together by ffmpeg, 640 × 200, shown at 320 × 100: the logo at rest for 2.6 s (the first
      frame, all that Outlook on Windows shows), then a glitch (the magenta and cyan strokes split,
      the letters jolt, the pixels flicker), a spring back and a ripple from the X to the last
      letter, 1.6 s; it loops (124 KB). The Worker serves it at `/mail/clokrix-1.gif`, on any
      address, kept a year by whoever fetches it (a new picture takes a new name), bundled as
      bytes (`wrangler.jsonc`, `rules`).
- [x] **Every email centred** (`mail.ts`, `letter`): the words on a white card, 560 px at most,
      under the logo when the website's address is set (SITE), in tables and inline styles as
      email apps read them; the key in its box on one line on a phone; the seller's lines under a
      rule.
      The invoice, the bill of a key given, the credit note and the complaint's acknowledgement
      alike, the complaint as recorded kept to the left. Their words and the PDFs are unchanged.
      The same picture for everyone, with nothing in its address to tell who opened which email.
- [x] **A key given says so** (`dashboard.ts`): a window of its own, "Key given", with the key and
      **Copy the key**, the bill's number and where it went, and that the list has the key too;
      Escape or **Close** goes back to the form. The form's own line with the key is gone.
- [x] **Every message in sight**: what was done, or went wrong, at the foot of the window, not of
      the page; done fades after 6 seconds or more (longer for more words), an error stays until
      the next action.
- [x] **The list after a key is given**, read again from the checkout. In the owner's screenshot
      the list showed no keys, and every count 0, with the new key in the form; on the same code
      here, the new key joins the list and the counts (in Chromium against the checkout itself,
      after a key removed too). The owner to say what **Refresh** shows.
- [x] **Locally**: the checkout's types and tests (102: the logo served, a GIF of 640 × 200 that
      loops, kept a year; the emails centred, the logo with SITE and none without, the words the
      same). In Chromium against the checkout itself, with a passkey of its own: a key given
      opens the window, focus on Copy, the key copied, Escape back to the form's button, the list
      and counts up by one each time; a message at the foot of the window wherever the page is
      scrolled, fading; axe found nothing at 1280 and 390 px in both themes, nor sideways
      scrolling. The four emails rendered at 1280 and 390 px.
- [x] **CI**: run 49993167747 on c3a458f, every job green, among them the checkout's (102 tests).
- [x] **The checkout deployed** (2026-12-17, on the owner's go: "Deploy the checkout"): `main`
      fast-forwarded to c3a458f, then Licence run 49996421312 from `main` passed every check and
      102 tests, and deployed (version 244b3dcf) at 12:28 pm IST; no key in the log.
- [x] **The owner**, after giving a key on the deployed checkout (2026-12-17): "it worked".

## 3.0 — the new look, everything in Clokrix, a website; then 3.1 for Mac

The owner (2026-12-20), with seven screenshots (the sidebar, Settings' tiles, Gaming and
overlay's window, the Gaming tab, Benchmark, Insights, and Phone and remote's tabs):

> Let's fully redesign the clokrix UI and launch Clokrix 3.0. Here are some features which I think
> we should implement:
>
> 1. A dedicated website for clokrix at clokrix.jainavinfotech.in
> 2. A very cool glass effect which iPhone uses should be there in the whole software, this effect
>    should be by default, and there should be no option to turn this off.
> 3. Minimum themes should be there, but the accent color should have a circle so that any color
>    can be used as an accent.
> 4. The smooth and stretchy glass-like structure should be there, just like it is on iPhone when
>    we switch the sections from the left side. I have attached a screenshot of what section I am
>    talking about.
> 5. We have to launch clokrix For the MacBook as well, without any GPU tuning software, as
>    MacBook doesn't support it. The MacBook one's price will be different from the Windows one.
> 6. User should be able to select the background transparency. you decide the default
>    transparency, so user should be able to see what is running in the background?
> 7. Also, can we change the accent color automatically using the background color? For example,
>    if a YouTube video is running and the clokrix is open just above it the clokrix should change
>    the accent automatically by syncing it with the video.
> 8. In the settings, when any of the six is clicked the content is opened by the zoomed-in, which
>    is okay, but the content inside doesn't look user-friendly. I have attached a screenshot as
>    an example.
> 9. In the gaming tab, all the sessions are shown which makes the tab too scrollable. And it is
>    not user-friendly. I have attached the screenshot for the same.
> 10. In the benchmark section to check the history, if I click on the previous run builds, there
>     should be a pop-up animation, and all the data regarding that should appear in a separate
>     pop-up window. This screenshot: how it currently looks.
> 11. In the Insights section the performance score is shown, but there is no suggestion on how
>     to increase the performance score of your computer.
> 12. In the Insights tab and health tab, the data provided is okay, but how the data is provided
>     doesn't look too good, and it is not looking user-friendly.
> 13. In the Settings Phones and Remote section, the horizontal selection section should also be
>     glass stretchy like an iPhone so it looks user-friendly.
>
> I have these suggestions for now, and you can also share what else we can provide in the
> clokrix 3.0

Their answers (2026-12-20): Windows first, the Mac next ("Windows first, Mac next
(Recommended)"); "I have a MacBook, but the developer account is not needed."; the Mac a
separate purchase ("Separate Mac purchase (Recommended)"), its price before 3.1; "Frosted, Clear
as a choice (Recommended)". On the extras: "These are fine. What else should be there? You
suggest more. clokrix should be able to do everything, so a user should not go into the Settings
app, Everything should be available in clokrix .,Battery health,Windows accent colour,Tour of the
new look,Weekly report".

The approved plan, in six phases on `claude/vyro-3.0`: the liquid glass look (1), the views (2),
everything in Clokrix with battery health (3), the weekly report and the tour (4), the website
(5), then the Mac as 3.1 (6).

### Phase 1: the liquid glass look

- [x] **Glass always on** (point 2): 2.5's Glass effects switch is gone; a settings file that
      turned it off reads like any other. Only Windows' own Transparency effects off, or the
      system asking for less transparency, makes the surfaces solid. The window is see-through on
      Windows 11 22H2 and later (build 22523); on Windows 10 the glass is inside the window.
- [x] **Themes: Dark, Light and Auto** (point 3): Auto follows Windows' app mode as it changes
      (the page and the title bar). 2.x's themes read as the nearest: Daylight as Light, the
      others as Dark (`themes.ts`, `look.rs`, both tested).
- [x] **The colour circle always shown** (point 3), with the ready-made accents under it, and the
      accent following "Your pick", "Windows" (its accent colour, read again when the window gets
      focus) or "The window behind" (1e).
- [x] **Background transparency** (point 6): a slider from 0 to 80%, 50% by default, and the glass
      behind the window Frosted (Windows' Acrylic, the default) or Clear (the apps behind sharp).
      Clear's cards, bars and windows are each made just opaque enough for AA contrast over pure
      black and pure white (85% on Dark, 90% on Light); text on the bare page sits on a plate of
      the same tint wherever the page is too thin to carry it (Clear past 15% on Dark and 5% on
      Light, Frosted past 70% and 60%). `themes.test.ts` checks every colour text takes on every
      surface, both kinds at 0, 50 and 80%.
- [x] **The accent following the window behind** (point 7): the window right under Clokrix's
      covering a quarter of it or more (else the one covering most) is captured with Windows
      Graphics Capture, which leaves Clokrix out (Desktop Duplication would take Clokrix too, and
      the accent would chase its own colour); the part Clokrix covers is made small and goes
      through the lights' own picker, at full brightness. Twice a second while Clokrix's window
      shows; back to the picked accent after 10 s with nothing glowing behind; off by default.
      `clokrix_core::accent` (tested), `screen::behind` (Windows), `src-tauri/src/accent.rs`.
- [x] **The stretchy lens** (points 4 and 13): `lens.ts` puts each end of the chosen item's lens on
      a spring of its own, the one in front quicker, so the lens stretches the way it travels (at
      most 2.4 times its length), thins across as it does, pulls in and settles with a little
      overshoot (tested). `lens-action.ts` puts it under the chosen item of the sidebar, Phone and
      remote's tabs, and every segmented control; it can be dragged, and lands on the nearest
      item. One transform a frame while it moves, nothing while it rests; no stretch with the
      profile's calmer animation, none at all with animation off.
- [x] **Refraction** (point 2): along the rim of the lens and of floating layers (toasts, the
      Dashboard's editing bar), what is behind bends, from a displacement map made once per size
      (`glass.ts`); Chromium (WebView2) draws it, Safari's engine shows the blur alone.
- [x] **Views cross-fade**, the view alone captured, so the sidebar's lens keeps moving.
- [x] **The preview**: `?behind=bright|dark|video` puts a constructed picture behind the page,
      blurred under Frosted and sharp under Clear.
- [x] Fixed on the way: the sidebar's group names were squeezed to nothing whenever the list of
      views was taller than the window (they now never shrink; the list scrolls).
- [x] **CI**: run 50665263426 on 125ac32, every job green, the Windows build and its clean
      install among them.

### Phase 2: the views

- [x] **Settings windows** (point 8): each setting is one row, its name and line on the left and
      its switch or choice on the right, in rounded groups like a phone's settings. "More" opens
      an (i) bubble over the rows instead of pushing them down. Windows with several parts show
      one at a time, picked with a lens: Gaming and overlay (Profile · Games · Overlay) and
      Startup and units (Startup · Units · Hidden sensors · Sensor service). A setting found by
      search, or opened from elsewhere, opens on its own part. Profiles and themes are cards to
      pick. Plain buttons are glass pills everywhere, none left in the browser's grey.
- [x] **Gaming** (point 9): **Your games**, one card per game with its time played, sessions, the
      average FPS of its last 5 with a sparkline, and its profile. A card opens the game's own
      window: what it adds up to, its profile, fans, overlay and update rate (from the old Game
      profiles table, now gone), **Not a game**, **Reset**, and its sessions 20 at a time.
      **Recent sessions** shows the last 5; **All sessions (N)** opens a window with a game
      filter, newest, longest or highest FPS first, 25 a page, each with Replay. `games.ts`
      `byGame`, `pickSessions` and `pageOf` (tested).
- [x] **Benchmark** (point 10): a run in "Runs on this PC" opens a window that grows from its row,
      with the run's full results (the same cards as the latest run, the comparison, the setup,
      the hardware changed between them) and **Delete this run**. The grow-from-the-click window
      is now one for every use (`glass/Sheet.svelte`); Settings' windows are made with it too.
- [x] **How to raise your score** (point 11): `score::tips` finds, for each part of an input under
      100, the reading now, the reading formula v1 gives full marks at (from the same
      breakpoints), and the points the whole score would gain with that part there and the rest
      as it is. An input takes the worst of its parts, so a part gains only up to the next-worst;
      the gain is the input's rise times its weight over the weights with data (tested, among them
      the owner's screenshot: about +5 for free space on C:, +5 for clock sag, +1 for network
      loss). The page ranks them by points and words each from the readings only, with a button
      to the view that helps (Storage, Cooling, Network, Processes, Health). "The score uses the
      past week, so it rises over days after a fix."
- [x] **Insights** (point 12): the score in a ring with its band in words and its trend, the tips
      under it, and what it is made of folded away.
- [x] **Health** (point 12): a summary at the top (the verdict with its icon, and the counts of
      OK, watch and problem parts, each with an icon), part cards with a status word and icon,
      and below them one of Recent events, Diagnostics or Alerts at a time, picked with a lens.
      Ctrl K, a toast or a link to Diagnostics or Alerts opens that part first.
- [x] **Every other view** looked over in the new glass, over the preview's video picture: the
      segmented controls carry the lens (phase 1), the buttons the glass pill.
- [x] **The preview** has 36 more game sessions, constructed and summary only, so the lists page.
- [x] **Locally**: core tests (1,012), clippy for Windows and Linux, the front end's types and
      tests (341). The accessibility sweep, now also opening a game's window, all sessions and a
      past run (each closed by Escape, the focus back where it was), Health's parts and the parts
      of Settings' windows: 1,898 checks clean. Fixed on the way: the recent sessions table
      scrolled sideways in a narrow window (its cells now wrap).
- [x] **CI**: run 50671125085 on 3abbc0f: every job green but the accessibility sweep, which
      found Updates' (i) not open after its click, in both themes (2 of 1,898 checks), never seen
      here in Chromium or its headless shell; the sweep now says what it saw when that happens.

### Phase 3: everything in Clokrix, so Windows Settings isn't needed; battery health

- [x] **One way to change Windows** (`clokrix_core::control`): every change is a `Setting`,
      checked before anything is written, written with a documented call, Windows' own command or
      the value Windows Settings writes, then read back; a value Windows did not keep is reported,
      never called done. `docs/control-safety.md` names the call for each, and the tests.
- [x] **Changes Clokrix made** (System): each change with what it was before and an Undo on the
      latest of each setting; a slider dragged is one change; what cannot be undone (emptying the
      Recycle Bin, clearing temporary files, flushing DNS) is on record too. Kept in
      `windows-changes.json`.
- [x] **Administrator rights through the service only**, for GPU scheduling, DNS, every user's
      startup entries and Windows' own temporary files, and nothing else; a restore point before
      the first such change each day, when System Protection is on. None of it on the phone.
- [x] **Power** (System): Windows 11's power mode (the one call Windows Settings uses that is not
      documented, read back, with Windows Settings offered where it is missing), the power plan,
      screen-off and sleep times, and the lid and power button, plugged in and on battery.
- [x] **Startup apps** (System): each one on or off the way Task Manager does it.
- [x] **Gaming**: Game Mode, hardware-accelerated GPU scheduling (where a card supports it, with
      the restart note), the graphics defaults (windowed games, variable refresh rate), and per
      game in its window: its graphics card and its own two overrides. Windows keeps these by the
      game's full path, which Clokrix finds while the game runs or from Windows' own list, and
      remembers.
- [x] **Displays**: resolution and refresh rate (the old mode back after 15 s unless kept), HDR,
      brightness (DDC/CI, or a laptop's screen) and the main display.
- [x] **Storage**: the Recycle Bin (asks first), temporary files a week old or more (yours, and
      Windows' through the service; files in use left, links never followed), and the biggest
      folders on a drive, a scan that can be stopped.
- [x] **Network**: Wi-Fi and Bluetooth on and off, Wi-Fi networks in range (a saved one joined
      from here, a new one from Windows' list, where its password goes), each adapter's DNS
      (Automatic, Cloudflare, Google or your own), and Flush DNS.
- [x] **Sound** (Devices): each speaker's and microphone's volume and mute.
- [x] **Health → Restarts and updates**: why the PC restarted, from the event log, in plain words
      (a stop code's name and what usually causes it; power lost; who asked for it), what woke it,
      Windows Update waiting for a restart, and how old the graphics driver is, with its maker's
      driver page.
- [x] **Battery health** (Devices, on a PC with a battery: the tab already says "Peripherals and
      batteries", so it is a card there rather than a view of its own): what it still holds of its
      first capacity, charge cycles, the rate, the time left, and its capacity week by week (kept by
      the service in the history database).
- [x] **Only in Windows Settings**, one button each to that exact page: display scale, Night
      light, the default sound device, Do not disturb and Airplane mode. The app opens no other.
- [x] **The preview** answers like the app, with a constructed PC (as a laptop with `?battery=1`),
      and keeps its changes and Undo by the app's rules.
- [x] Not done, left for later: the startup impact measured by Clokrix (CPU and disk in the first
      2 minutes after signing in).
- [x] **Locally**: core tests (1,074, among them the change log, the graphics strings, the
      clean-up on real folders with links, restarts, battery and the words for each change), clippy
      for Windows (core, service and app) and Linux, the front end's types and tests (343). On
      Windows, CI's `control::win::tests` read every setting and change none. The accessibility
      sweep, now also as a laptop, with a change and its Undo, a display mode gone back, and the
      Recycle Bin asking first: 1,970 checks clean.
- [x] **CI**: run 50677396730 on beb4c32. The core job's front-end size budget failed: the views
      loaded at start had grown to 204.2 kB gzipped, over 200 kB; the new cards and the game
      windows now load when first shown (193.4 kB with phase 4). The accessibility sweep's report
      said why Updates' (i) failed: its bubble was open but the button still said closed, because
      `toggle` comes a task later and the busy window had not run it yet. The button now follows
      `beforetoggle`, which comes at once, and the check waits for it.

### Phase 4: the weekly report and the tour

- [x] **The weekly report** (`clokrix_core::report`, tested): the Performance Score then and now,
      time in games and the games played most with their frame rates against the week before,
      the hottest moment (and the game running then), and what was worth a look. Made by the
      service from the history it keeps; the last 8 kept.
- [x] **Every Monday at 10:00**, local time, or at the first open after (the app looks every 15
      minutes; the slot from the local clock, tested): one Windows notification, temperatures in
      your unit, and one phone push of a new kind, **Weekly report**, on for phones that chose
      before 3.0 too, and a choice in the phone's Notifications. A Pro feature, like the alerts'
      notifications.
- [x] **Insights → Weekly reports**: the newest open, the others a click away. **Settings →
      Startup and units → Weekly report** turns it off.
- [x] **The tour** of the new look: three cards of glass after updating from a version before
      3.0, before What's new; Skip ends it; What's new's **Take the tour** opens it again.
- [x] **What's new in 3.0**, five notes, the weekly report's also on the phone.
- [x] **Locally**: core tests (1,081), clippy for Windows (core, service and app) and Linux, the
      front end's types and tests (343), the start bundle 193.4 kB of 200. The accessibility sweep,
      now through the tour's three cards first, What's new's way back to it, and Escape closing an
      (i) before its window: 2,029 checks clean.
- [x] **CI**: run 50681599811 on cba75e7: the core, checkout and relay jobs green; the Windows
      build and the accessibility sweep stopped by the next push, then green with phase 5 in run
      50683902530.

### Phase 5: the website

- [x] **A new home page** (`licence/src/home.ts`), in the app's glass, light or dark as the
      visitor's system is: the moving logo, what Clokrix is, Download and Buy Pro; six cards with
      screenshots of what it does; Free and Pro with the visitor's price and both prices; and
      questions with their answers (Windows versions, no subscription, moving Pro, refunds, that
      it changes Windows settings only when you do, what it sends: Privacy's words, and the Mac).
- [x] **Features** (`/features`): everything it does, by area, each with a screenshot.
- [x] **What's new** (`/whats-new`): the app's own notes, newest first. `scripts/site-notes.mjs`
      copies them from `src/whatsnew.ts` into `licence/src/notes.ts`; a test fails when the two
      differ.
- [x] **Screenshots** (`scripts/site-shots.mjs`): the app's preview, its constructed example PC,
      in Dark over the preview's constructed picture behind the window, as WebP (about 300 kB for
      six), bundled with the Worker and served under an address made of their bytes' hash, kept a
      year.
- [x] **One bar at the top of every page** (Features, What's new, Download, Buy Pro). The policy
      pages keep their words, so no new versions. The strict policy stays: no script, font or
      picture from elsewhere; pictures from the site itself now named in it (`'self'`).
- [x] Left for 3.1, with the Mac: a download page of its own. `/download` still gives the newest
      installer.
- [x] **Locally**: the checkout's types and tests (105, among them every page leading to every
      other, the screenshots served and refused under another hash, the notes matching, no script
      or address from elsewhere on the new pages). In Chromium against the Worker itself: axe found
      nothing at 1280 and 390 px in both themes, nor sideways scrolling (fixed on the way:
      Features scrolled sideways on a phone).
- [x] **CI**: run 50682663518 on cd870a2: the checkout's tests failed, because the notes test
      imported the app's `src/whatsnew.ts`, and the checkout could not load the app's TypeScript
      settings it names. The test now reads that file as text. Run 50683902530 on 873bbc1: every
      job green, the Windows build and the accessibility sweep among them.
- [x] **Deploy**: with the 3.0 release (the owner, 2026-12-20: "Deploy with release 3.0
      (Recommended)"), so the site never shows what the download does not have yet: the release
      first, then the checkout deployed from `main`. Done: see Release 3.0 below.

### Release 3.0

The owner (2026-12-20): "release 3.0".
- [x] **Version 3.0.0** (`scripts/set-version.py --check`). The README's status and its 3.0
      parts: the themes, the accent and the glass, how to raise the score, the weekly report, and
      Windows settings from Clokrix. [`docs/field-check-3.0.md`](docs/field-check-3.0.md), and
      the docs table naming it and 2.6's.
- [x] **CI**: run 50687493556 on fb59b86, every job green, the Windows build and the
      accessibility sweep among them.
- [x] **3.0.0 released** (2026-12-20). `main` fast-forwarded from c0f18be to fb59b86, then
      Release run 50689558380 from `main` tagged `v3.0.0` on fb59b86. It fetched PawnIO,
      PresentMon and ViGEmBus against their pinned hashes, checked that OpenRGB's pinned
      installer still downloads as pinned, built the relay and Pro's checkout in, and put the
      20.39 MB (20,385,792 bytes) `Clokrix_3.0.0_x64_en-US.msi`, its checksums and then
      `latest.json` in the bucket. It then checked that the website's `/download` gives the 3.0.0
      installer and `/updates/latest.json` offers 3.0.0, and published the same files here and
      to the copy in `nanu1605/vyro-releases`. GitHub's digests here: MSI `5d17130c…`,
      `latest.json` `aee7749b…`, `SHA256SUMS.txt` `5048a71a…`. Unsigned, as before (the signing
      steps skipped). Installed copies of 2.5.2 and later update to it from the website at their
      next check; the tour shows at the first open after.
- [x] **The relay deployed** (the owner: "deploy the relay"), for the phone app it serves: the
      weekly report's choice in Notifications, and the PC's Dark, Light or Auto. Relay run
      50689560318 from `main` (fb59b86), alongside the release: its types and tests (41), then
      the deploy, Cloudflare's version `d5c92af4`. The relay's own code is unchanged since 2.6.6,
      and a 2.6.6 PC ignores the new choice, so phones keep working with PCs not yet updated.
- [x] **The website deployed** from `main` after the release: Licence run 50691367983 on
      fb59b86, the checkout's types and tests (105), then the deploy, Cloudflare's version
      `6be4291a`. No key in the log. The new home page, Features and What's new are served from
      it; this session cannot reach the website's host, so the pages were not opened here after
      the deploy (the release's own checks above reached it).
- [x] **The owner's field check** ([`docs/field-check-3.0.md`](docs/field-check-3.0.md)), and the
      new website opened on a PC and a phone: its main steps marked "Works" (2027-01-02, "The
      owner's tests" at the end).

## 3.1 — Clokrix for Mac

The owner (2026-12-20, point 5): "We have to launch clokrix For the MacBook as well, without any
GPU tuning software, as MacBook doesn't support it. The MacBook one's price will be different
from the Windows one." And: "I have a MacBook, but the developer account is not needed." The
price (2026-12-21): "15000", then "$180 elsewhere": Clokrix Pro for Mac is ₹15,000 in India, all
taxes included, and $180 elsewhere, paid once; Windows Pro stays ₹10,000 and $100. Branch
`claude/vyro-3.1`, from the 3.0 release.

**What it runs on:** Apple silicon (M1 and later), macOS 14 Sonoma or later. **What it can't
have:** GPU tuning, fan control (fan speeds are read), game frame rates and the overlay, the
phone wheel, the lighting, and Windows settings.

### Step 4 first: CI on a Mac

- [x] **A macOS job in CI** (`Mac app (Apple silicon)`, `macos-latest`: GitHub refused `macos-14`
      as no longer supported): clippy for the Mac crate, the core and the app; the Mac crate's
      tests, among them its readings on that Mac; the core's and the app's tests; then the app and
      its `.dmg` built, kept 3 days as `clokrix-mac-<commit>`. It runs only when a push changes
      Rust code, `crates/`, `src-tauri/` or `ci.yml` (the owner, on the cost: a macOS minute counts
      as 10 of the account's Actions minutes: "Only on Rust changes (Recommended)"); by hand it
      always runs. A Linux job (`What changed`) decides.
- [x] **The Mac's settings** (`src-tauri/tauri.macos.conf.json`, merged over the app's own on a
      Mac): a `.app` and a `.dmg`, macOS 14 at least, no sensor service built, no PawnIO notice.
- [x] **The Mac's icon** (`src-tauri/icons/icon.icns`), 16 to 1024 px, made by
      `scripts/icons.mjs` with the rest: the tile 824 of 1024 across with a soft shadow below, as
      macOS draws app icons. The other icons came out byte for byte the same.
- [x] **The Mac's notices** (`scripts/third_party.py`): `THIRD_PARTY_NOTICES-mac.md` and
      `THIRD_PARTY_LICENSES-mac.md` from the crates built for Apple silicon (388, the objc2
      bindings among them; the same five MPL crates as Windows', all Tauri's own), which the Mac
      app carries under the usual names; Windows' files came out the same. No PawnIO there:
      its modules are built in on Windows only. CI's Mac job checks what the app carries.
- [x] **Signed ad hoc by default** (`signingIdentity: "-"`): a bundle without a signature can be
      called damaged by macOS on Apple silicon once downloaded; signed ad hoc it is allowed with
      Open Anyway. CI checks the signature.
- [x] **A Mac job in the release** (`release.yml`, the job `mac`, after Windows' from the same
      commit): the `.dmg` and the update (`Clokrix_<version>_aarch64.app.tar.gz`, signed for the
      updater with the same key as Windows'), checked to carry the relay and Pro's checkout,
      under the same 60 MB budget. Windows' `latest.json` gains `darwin-aarch64`; the files go to
      the website's folder for the release (the manifest last, then the website is asked for
      both as a Mac would) and to the GitHub releases, with `SHA256SUMS-mac.txt`. Windows' own
      checksums leave out the manifest, which the Mac's job changes. Signed with the owner's
      certificate when `MACOS_CERTIFICATE`, `MACOS_CERTIFICATE_PASSWORD` and
      `MACOS_SIGNING_IDENTITY` are set (`docs/signing.md` has the steps), else ad hoc, and its
      summary says which. The shell and Python steps were checked here; the job itself runs only
      in a release.
- [x] **Updates on a Mac** (`updates.rs`): the update replaces the app where it is and returns,
      where Windows' installer ends Clokrix, so on a Mac Clokrix then starts again as the new one.

### Step 1: the core reads a Mac

- [x] **`crates/clokrix-mac`**, the Mac's readings. Its decoders build everywhere and are tested
      on Linux too (14 tests): the SMC's value types (`flt `, `sp78`, `fpe2`, `ioft`...) and its
      temperature keys by name (`Tp`, `Te`, `Tf` for the CPU, `Tg` for the GPU); clock tables in
      hertz (M1 to M3) or kilohertz (M4); load and clock from each state's time; watts from
      energy counters; each core's load from its ticks; memory as Activity Monitor counts it;
      the battery (charge, cycles, full charge against new, watts, time left); the GPU's name,
      cores and how busy it is. Its calls into macOS (`sys`, built only on a Mac, type-checked
      here for Apple silicon): IORegistry entries and properties, the SMC's user client (read
      only), IOReport subscriptions, mach's ticks and page counts, sysctl, libproc, `getifaddrs`
      and `getfsstat`. CI's Mac job also runs a test that reads that Mac and prints it.
- [x] **The core's Mac providers** (`clokrix_core::mac`), in the names the Windows ones use:
      each core's load from its ticks and each cluster's clock from IOReport (efficiency cores
      numbered first), the CPU's and GPU's power from IOReport's energy, their temperatures the
      hottest of the SMC's sensors for each, the GPU's load and memory in use, fans read only,
      the whole Mac's power (`PSTR`); memory as Activity Monitor counts it, with swap; the 25
      busiest processes (CPU in percent of the whole Mac) and Clokrix's own; each interface's
      rates across its 32-bit counters wrapping; the volumes Finder shows, every 10 s. Tested on
      Linux with constructed readings (6 tests), among them a Mac without SMC or IOReport, as
      GitHub's virtual ones may be. The sources gain `Smc` and `IoReport`.
- [x] **My PC and System on a Mac**: the chip, its performance and efficiency cores, memory, the
      model (`hw.model`) and the GPU with its cores; macOS's version and build, and when it
      started. **Pro's id for a Mac** is its hardware's own (`IOPlatformUUID`), hashed as
      Windows' is before anything is sent.
- [x] **Battery health on a Mac**: 3.0's Battery card and its weekly capacity, from the
      `AppleSmartBattery` entry, in mAh as macOS gives them (a new `mah` flag, so the card says
      mAh, not Wh); the card's test on Linux. One `control::battery::batteries()` for both.
- [x] **The GPU benchmark through Metal** (`clokrix-mac`'s `gpubench.rs` and `sys/metal.rs`, the
      core's `bench/mac.rs`): Windows' four workloads at the same sizes, their shaders written
      again in Metal's language (FP32 multiply-add chains, a 256 MB copy, the integer hash the
      CPU checks, the 2560×1440 scene), two command buffers in flight, batches of about 20 ms.
      The scene's sphere, camera and grid moved from `bench/win/gpu.rs` into `bench/gpu.rs`, so
      both draw the same; a core test checks the Mac's sizes against Windows' and the scene it
      is given (on Linux too). On a Mac with a Metal GPU, a core test runs every workload as
      Windows' does on WARP; without one, the benchmark offers no GPU. Benchmark and the Mac
      page now say the GPU is tested. On GitHub's Mac (CI run 50772536053), Metal found "Apple
      Paravirtual device": FP32 2,462 GFLOPS, copy 46 GB/s, the hash checked and frames drawn.

### Step 2: the app on the Mac

- [x] **It compiles on a Mac** (CI's first Mac builds): see-through windows take Tauri's private
      macOS API, turned on for the Mac only (`src-tauri/Cargo.toml`: tauri-build checks only the
      main dependency against the config, so no `macOSPrivateApi` there); three `mut`s and an
      import that only Windows used.
- [x] **The page knows it is on a Mac** (`src/platform.ts`, from the WebView's user agent, or
      `?mac` in the preview): no Gaming, Cooling, GPU tuning or Lighting views; My Mac and This
      Mac; Settings without Gaming and overlay or the sensor service ("Menu bar, start at
      login"), and Remote without Screen and Wheel; their search entries left out too (tested).
- [x] **The preview as a Mac** (`?mac`): a constructed MacBook Pro with an M2 Pro, its readings
      as the Mac's providers give them (the GPU built in, one fan, the startup disk, en0, no
      board sensors, memory sticks or game), and macOS 15.2 for System.
- [x] **Windows' cards left out on a Mac** (`CardGrid`, one list): its settings (power,
      displays, clean-up, network), security, power history, startup entries, sound and
      peripherals; Health's Restarts and updates; Uptime without counts a Mac does not give. A
      Mac without a battery says in Devices what shows there. The Battery card names Low Power
      Mode for a Mac; Benchmark says its GPU test is Windows' only for now. Fixed on the way, for
      Windows' laptops too: the 3-D laptop's screen said "VYRO"; it says CLOKRIX.
- [x] **What GitHub's Mac showed** (CI's test reading it): "Apple M1 (Virtual)", 3 cores,
      memory as Activity Monitor counts it, 529 processes (291 readable), its interfaces, the
      startup volume and the platform's UUID; no SMC and no IOReport, as a virtual Mac has none,
      and a GPU entry without a name. The providers show load and memory there and leave the
      rest out (tested so on Linux).
- [x] **The first Mac build** (CI run 50741790502 on d46ac1e, its Mac job green end to end):
      clippy for the Mac crate, the core and the app on Apple silicon; the Mac's readings; the
      core's tests (1,088) and the app's; then `Clokrix.app` and `Clokrix_3.0.0_aarch64.dmg`,
      kept 3 days as `clokrix-mac-<commit>` (6.4 MB). Not signed yet; the app has no vibrancy,
      menu bar entry or login item of its own yet (next).
- [x] **The benchmark on a fast Mac**: a measured pass shorter than a reading's tick (CI's
      shortened run on GitHub's Mac) had no reading for its power, so "CPU points per watt"
      was missing. A pass that ends between readings now counts the next one, and the last
      after the work ends; the test as it was.
- [x] **Pro's tests on a Mac** (CI run 50744612153 on 679d4e1: three edition tests failed on
      GitHub's Mac): they verified a Windows activation, which a Mac now refuses. They take this
      computer's: a constructed Mac activation, signed with WebCrypto as the checkout signs one,
      beside the Windows one, and each is checked refused on the other computer.
- [x] **The window's glass on a Mac** (`src-tauri/src/look.rs`): Frosted is macOS's own vibrancy
      (the window background's material, kept on while Clokrix is behind another app); Clear
      none; the slider as on Windows. Every Mac on macOS 14 has it, so no build check.
- [x] **macOS's accent colour** (`clokrix-mac`'s `sys/appearance.rs`: `NSColor`'s
      `controlAccentColor` in sRGB) where Windows' is read, named "macOS" and "macOS accent" in
      Settings.
- [x] **Start at login** (`autostart.rs`): a launch agent in `~/Library/LaunchAgents`
      (`app.clokrix.monitor.plist`) starting the app hidden, as Windows' Run entry does (tested
      on Linux); "Start at login" and "Opens in the menu bar when you log in." in Settings. A
      launch agent needs no signed app, as `SMAppService` would.
- [x] **The menu bar** (`tray.rs`): a template picture (`icons/menu-bar.png`, from the small
      icon's X and its offset copies, drawn by `scripts/icons.mjs`), which macOS tints; a click
      opens the menu, as a Mac's menu bar works; no profiles (a Mac's Settings has none),
      overlay, fans, GPU or screen items.
- [x] **The weekly report on a Mac's clock** (`report.rs`): off Windows it read UTC, so Monday
      morning would have come at the wrong hour; a Mac reads its local time (`localtime_r`,
      printed by CI's reading of its Mac).
- [x] **The tour and What's new on a Mac**: the tour's glass card names macOS's accent, and its
      second card says what Clokrix reads on a Mac and that it lives in the menu bar, in place of
      what moved and Windows' settings; What's new lists the versions from 3.1, a Mac's first
      (`notesFor`, tested).
- [x] **The sweep as a Mac** (`scripts/a11y.mjs`, `?mac`): each of a Mac's views in both themes
      at 1920, 1440 and 390 px, none of Windows' only, Settings' five windows (Remote without
      Screen and Wheel, Startup without the sensor service), and the search finding each of a
      Mac's settings by its Mac name and none a Mac leaves out: clean here. Fixed on the way:
      the search's index lost "Start with Windows" once its name depended on the computer.
- [x] **The accent from the window behind, on a Mac** (`clokrix-mac`'s `behind.rs` and
      `sys/behind.rs`): ScreenCaptureKit's picture of the part of the display under Clokrix's
      window, Clokrix's own windows left out, made small by macOS (128 px across, the window's
      shape kept), into the same colour picker as Windows' (`accent::Follower`), twice a second
      while the window shows. It needs Screen Recording, which macOS asks for when the choice is
      made; without it, Appearance says so and opens Privacy & Security, and reads it again when
      the window comes back. Which display, which part and how small are tested on Linux, the
      picture reaching the picker in the core; CI's Mac takes no picture of a window that is not
      there, within the wait.
- [x] **macOS's Reduce transparency** (Accessibility → Display) turns the glass solid, as
      Windows' Transparency effects do, and Appearance names it.
- [x] **The glass in Safari's engine**: it has no SVG filters behind an element, so a Mac's
      glass is blur without the rim's bending (since 3.0, `glass.ts`); the floating layers'
      blur also carries WebKit's prefix, which Safari's engine before 18 (macOS 14 not yet
      updated) needs.

### Step 3: Pro for Mac

- [x] **The second product** (`licence/src/rules.ts`, `PRODUCTS`): Clokrix Pro for Mac at
      ₹15,000 (GST included) or $180. `/buy?p=mac` is its page ("Clokrix Pro for Mac", "On one
      Mac", the other currency a click away keeping the product); its order is made at its price,
      noted `clokrix-pro-mac`.
- [x] **Keys carry their product**: the ledger keeps it (`product`, every key before it
      Windows'), from the price paid, or the owner's choice for a key given. `/activate` takes
      the app's `platform` (`mac`; none is Windows) and refuses the other product's key with
      `other-product` and what the key is for, leaving it where it is. A Mac's activation is
      signed with `platform: "mac"`; Windows' are signed as before, so every key sold works as
      it did. Tests (3 new, 108 in all): the page and its orders in both currencies, a Mac key
      on a Mac only and a Windows key on Windows only, the rupee price.
- [x] **Invoices, credit notes, bills and their emails name the product**: "Clokrix Pro for Mac:
      lifetime licence for one Mac", "Your Clokrix Pro for Mac invoice", reinstalling macOS and
      another Mac in the key's note; Windows' say exactly as before, no product written (tested).
- [x] **The dashboard**: a Mac tag on a Mac's key, how many are for Mac among the tiles, a
      Product column in the CSV, and Give a key's "For" (Windows or Mac); a given Mac key's bill
      names it and it turns Pro on on a Mac only (tested).
- [x] **The app buys and turns on its own product**: a Mac's app opens `/buy?...&p=mac`, says
      `platform: "mac"` when it activates, and takes only an activation signed for a Mac;
      Windows' app takes only one without a platform, as every activation so far is (tested on
      Linux with a constructed key pair; CI's Mac job runs the same test the other way round). A
      key for the other computer says which it is for, and that the other is a purchase of its
      own. What the checkout is told of a Mac: its name (`kern.hostname`, without `.local`), chip,
      graphics, and its macOS and Clokrix versions.
- [x] **The website's Mac page** (`/mac`, `licence/src/home.ts`): what Clokrix does on a Mac and
      what it can't, Pro for Mac's price where the visitor is, and how to open it the first time
      (Privacy & Security → Open Anyway, as it is not notarised); `Download for Mac` and `Buy Pro
      for Mac`. Each page's bar has Mac, and the home page's question about a Mac answers yes.
      In words only: pictures of macOS's own messages are for the owner's field check to take.
- [x] **`/download/mac`** (`downloads.ts`): the newest disk image, the `.dmg` in the folder of
      the release whose Mac update the manifest names; "No Mac release yet." before one.
      `/download` stays Windows'. Tested (111 checkout tests).
- [x] **The legal pages for the Mac** (`licence/src/site.ts`), dated 21 December 2026, the day
      to move to if 3.1 deploys later:
      - the terms: a key for Windows or for Mac, each on its own kind of computer; both prices;
        what Clokrix for Mac needs, and its page for what it does and cannot; "computer" where a
        Mac is meant too; fan and GPU changes on a Windows PC;
      - privacy: each purchase's product; a Mac's id, a hash of its hardware UUID; what a Mac
        sends (its name on the network, chip, graphics, macOS and Clokrix versions, and that it
        is a Mac), as `edition::About` and `machine_guid` do; the accent's look behind the window,
        kept nowhere, and Screen Recording on a Mac;
      - delivery: the Mac's download beside Windows'.
      The refunds page stays as it is. The current versions are kept word for word
      (`earlier.ts`): terms v4 from 16 December, 7:45 pm IST; privacy v6 from 17 December,
      11:19 am IST; delivery v2 from 15 December, 2:30 am IST. Each was rendered by the test
      Worker before the change, checked against the code each deploy ran, and compared with the
      served page byte for byte. Checkout tests: 112. A side-by-side of old and new for the owner
      to approve before the deploy. Nothing here is deployed before 3.1.

- [x] **The Mac's price in the app**: the Mac read no region and named Windows' `$100`. It reads
      macOS's region (`NSLocale`'s `regionCode`) and names Pro for Mac's ₹15,000 or $180
      (`edition::price_of`, tested); the checkout's refusals, the app's notes and Settings → Clokrix
      Pro, the Pro lock and the trial's end say "Mac" and macOS there, and leave out fan control,
      GPU tuning and the overlay; the preview as a Mac shows $180.
- [x] **"This Mac"**: the views a Mac shows say Mac where they said PC (Remote, Benchmark, My
      Mac, Hardware, Insights, the score, alerts), from `platform.ts`'s `computer`; Windows'
      words are unchanged. The sweep as a Mac: 512 checks, clean.

### Step 5: records

- [x] **CI** on 8733b50 (run 50765008442), every job green. The Mac job checked what the app
      carries (the Mac's notices, no PawnIO's), verified its signature (`Signature=adhoc`), and
      took a real picture under a window on GitHub's Mac with Screen Recording allowed (128×96,
      in 494 ms).
- [x] **Notes for 3.1.0** (`src/whatsnew.ts`, copied to the website's `licence/src/notes.ts`):
      Clokrix for Mac, and at home on a Mac. A Mac's What's new starts there.
- [x] **Version 3.1.0** (`scripts/set-version.py`), for Windows and the Mac alike.
- [x] **README** (the status, and a section on the Mac: what it has and can't have, the menu
      bar, the first open, updates, Pro for Mac), **`docs/pro.md`** (Pro for Mac: the price and
      its GST, the product on keys and activations, the other product refused, the dashboard),
      **`docs/signing.md`** (the certificate's steps), and **`docs/field-check-3.1.md`** for the
      owner's MacBook (install and first open, the readings against macOS's own, the glass, the
      accent and Screen Recording, the menu bar and login, the Benchmark, Pro for Mac once the
      checkout is deployed, and updates after the release). A checkout test now checks Pro for
      Mac's GST split (₹12,711.86 and ₹2,288.14).
- [x] **The owner** (2026-12-21), on the side-by-side of the legal pages: "Approved". Asked next
      whether to deploy the website and checkout from 3.1 and then release it: "Deploy, then
      release 3.1 (Recommended)"; and how to sign the Mac app in this release: "Ad hoc for now
      (Recommended)". The relay is unchanged since 3.0, so it is not deployed.

### Deploy and release (2026-12-21)

- [x] **The checkout and website from 3.1**: `main` fast-forwarded to 08426c1 (CI green on every
      job, run 50772536053); Licence run 50784316287 from `main`: every step passed, 112 checkout
      tests, version 49c557d7-83e2-4490-a601-04d3cf57d818 at 10:52 UTC (4:22 pm IST), no key in
      the log. The relay is not deployed (unchanged since 3.0).
- [x] **Release, first run** (50784533751, on 08426c1): stopped in Windows' "Installer, update
      manifest and checksums". 3.1's change to leave the manifest out of the checksums used
      `Get-ChildItem release -File -Exclude latest.json`, and `-Exclude` matches nothing without a
      wildcard in the path, so no checksums were written. Nothing was published: no tag, no
      release, the website as it was. Fixed in fa9f9f9 (`Where-Object Name -ne 'latest.json'`;
      in PowerShell 7.4 here, the old line listed no files and the new one the MSI and not the
      manifest). CI green on every job (run 50788262906; the Mac job skipped itself, no Rust
      changed since 08426c1, where it passed).
- [x] **Release, second run** (50792046130, on fa9f9f9, `main` fast-forwarded to it): Windows'
      job published **3.1.0**: the tag `v3.1.0` on fa9f9f9; the release with
      `Clokrix_3.1.0_x64_en-US.msi` (20,389,888 bytes, SHA-256
      3ab97069d855a4ddbe17d1da2c56051d01a307dc5e079bcb41fa01566be86089), `latest.json` and
      `SHA256SUMS.txt`; the public releases repository; and the website, where the job found
      `/download` giving this MSI and `/updates/latest.json` offering 3.1.0.
- [x] **The Mac's downloads** (published with 3.1.1, below): the same run's Mac job built the app,
      its disk image and its update, signed ad hoc (`Signature=adhoc`; the app carries the relay's
      address and Pro's checkout): `Clokrix_3.1.0_aarch64.dmg` (SHA-256
      b7807d9b4e86c0101f804d76809622dc959992c95176f38012c3fea796959da4) and
      `Clokrix_3.1.0_aarch64.app.tar.gz` (SHA-256
      257c24112548cee2501baa3cf91526e05c2fd6c856e6572dfd495467b6fbb6b3). It stopped at its first
      upload to the website: `pnpm --dir licence exec` runs wrangler in `licence/`, where the
      relative path to the disk image does not exist (Windows' job gives full paths). Nothing of the
      Mac's was uploaded, so the website's manifest stayed Windows' alone and `/download/mac` still
      answered "No Mac release yet."; no Mac has an update to miss, 3.1 being the first. Running the
      job again would run the same workflow and fail the same way. Fixed in 6b06262 (each file's
      full path; checked here with `pnpm --dir`: the old path is missing from `licence/`, the full
      one found). The Mac's downloads needed a new release run, and the plan has the owner asked
      before a 3.1.1.
- [x] **The owner** (2026-12-21), asked whether to release 3.1.1 for the Mac's downloads:
      "Release 3.1.1 (Recommended)".
- [x] **3.1.1** (0508f3b): the version, and What's new's "Clokrix for Mac, ready to download"
      (copied to the website's notes). Local checks: 346 page tests, 112 checkout tests, no type
      errors, the lockfile, the notices. CI green on every job, the Mac's included (run
      50800003680). `main` fast-forwarded to 0508f3b; Release run 50803440799, both jobs green:
      - Windows': the tag `v3.1.1` on 0508f3b; `Clokrix_3.1.1_x64_en-US.msi` (20,389,888 bytes,
        SHA-256 5c1457af50bb452159c5929201fdb91fbb160235eb7e13855c3af284b6b23621); the job found
        the website's `/download` giving it and `/updates/latest.json` offering 3.1.1.
      - The Mac's: signed ad hoc (`Identifier=app.clokrix.monitor`, `Signature=adhoc`), carrying
        the relay's address and Pro's checkout; `Clokrix_3.1.1_aarch64.dmg` (6,393,040 bytes,
        SHA-256 e2e68f60d581d838cba7f6103f70c686dcdaf5b702f9d5afdfaafa0b683d98d9) and
        `Clokrix_3.1.1_aarch64.app.tar.gz` (6,500,458 bytes, SHA-256
        04751f807045fd9c06d7d2d8241bfb892205f3c3077fbdd90dd55d2ae3369307). The job found the
        website's `/download/mac` giving this disk image (the same digest) and
        `/updates/latest.json` offering 3.1.1 to Macs, and still to Windows.
      - The release has six files: the MSI, the disk image, the Mac's update, `latest.json`
        (`windows-x86_64`, `windows-x86_64-msi` and `darwin-aarch64`, each on the website),
        `SHA256SUMS.txt` and `SHA256SUMS-mac.txt`. The public releases repository's steps passed
        (this session cannot read that repository). No key in either job's log.
      - 3.1.0 stays Windows' only (its release has the MSI, its manifest and checksums); Windows
        PCs on it are offered 3.1.1.
- [x] **The website's notes** for 3.1.1: the owner, asked "Deploy the website so its What's new
      page shows 3.1.1?": "Deploy the website". Licence run 50819478060 from `main` (0508f3b;
      since 08426c1 only `licence/src/notes.ts` changed there): every step passed, 112 checkout
      tests, version 617fbc1d-7413-4040-be22-2c9e8b763da9 at 14:14 UTC (7:44 pm IST), no key in
      the log (the passphrase only as `***`). The relay is not deployed (unchanged since 3.0).
- [ ] **The owner, on the MacBook:** the field check (`docs/field-check-3.1.md`) from the
      website's Mac page; pictures of macOS's two first-open messages for that page; the
      certificate (`docs/signing.md`) whenever they want macOS to keep Screen Recording across
      updates.

### 3.1.2 — a Mac's own drives, network and displays

The owner (2026-12-21), after 3.1.1: "add macOS settings to Clokrix". Looking at how Windows'
settings reach the views, a 3.1 bug showed: every build that is not Windows answered with the
browser preview's made-up lists (`display::sample()`, `network::sample()`,
`storage::sample()`, `devices::sample()`). On a real Mac, then:
- Storage showed a "C: Windows" NVMe drive and a Seagate hard disk.
- Network showed a Realtek Ethernet adapter and a MediaTek Wi-Fi card.
- Displays showed two monitors on a "Simulated GPU".
- The same lists also reached:
  - Health's drive checks and the score's drive inputs;
  - the hardware-changes baseline;
  - the phone's device list and its wake-up address;
  - the storage benchmark's drive name.

Asked how to ship the fix and the settings, the owner answered:
- the fix: "3.1.2 first (Recommended)";
- settings only an administrator changes: "macOS password prompt (Recommended)";
- the ones that ask macOS's System Events or Finder: "Include them (Recommended)".

The settings follow as 3.2.

- [x] **Displays** (`clokrix-mac` `displays.rs`, `sys/displays.rs`):
  - CoreGraphics gives each active display's id, built-in or not, main or not, place, mode
    (points, pixels and refresh rate), modes, rotation, size and EDID vendor and product.
  - AppKit gives the names macOS shows (`NSScreen.localizedName`), read on the main thread.
  - The panel's resolution is the mode macOS marks native, else the largest unscaled one.
  - The scale is pixels over points; the manufacturer comes from the EDID letters.
- [x] **Drives** (`disks.rs`, `sys/disks.rs`): one per volume Finder shows, with the ids the
      live readings already use (`disk<N>`). Each volume and its physical disk are described by
      `diskutil info -plist` (macOS's own command, read with the `plist` crate Tauri already
      brings): model, connection, SSD, removable, SMART status. Verified is good, Failing is bad,
      and anything else is unknown, with the reason.
- [x] **Network adapters** (`netinfo.rs`, `sys/netinfo.rs`):
  - The hardware ports System Settings lists (`networksetup -listallhardwareports`).
  - Each port's state, addresses, MAC, MTU and speed from `getifaddrs`.
  - The router from `route -n get default`, DNS from `scutil --dns`.
  - Wi-Fi's channel, band, standard, signal, rate and security from CoreWLAN
    (`objc2-core-wlan`, Zlib, Apache or MIT; in the Mac's notices).
  - The network's name needs Location access, so it is left out and the card says so.
  - Wi-Fi and Ethernet are always listed; Thunderbolt ports and the bridge only while connected.
- [x] **No made-up devices:** a Mac lists no peripherals (the phone and the notices see none),
      and offers no wake-up address. Health's drive checks, the score and the benchmark's
      drive name read the real drives.
- [x] **The hardware-changes baseline** made from the samples (both made-up adapters present) is
      replaced once on a Mac, without listing changes or later "missing" notes
      (`changes::forget_samples`, tested both ways).
- [x] **Tests:**
  - Linux runs the parsers on answers in each command's own layout and the conversions on
    constructed displays, volumes and ports (all labelled constructed).
  - CI's Mac job prints GitHub's Mac's displays, startup volume and disk, ports, addresses, route,
    DNS and Wi-Fi.
  - On a Mac, a core test checks the lists hold the startup volume and nothing from the preview.
- [x] **Buy Pro on a Mac** (found while wiring 3.2's System Settings pages): `open_in_browser`
      only logged the address on any build but Windows', so on a Mac Buy Pro opened no checkout.
      It now runs macOS's own `/usr/bin/open`, for an HTTPS page or a System Settings page only
      (`edition::openable`, tested).
- [x] **CI on da518c2** (run 50838107975, both fixes above): every job green, the Mac job on its
      first try. GitHub's Mac now gives the startup volume its disk: `disk0`, "Apple Inc. VirtIO
      Block Media", internal, SSD, SMART Not Supported.
- [x] **Records:**
  - 3.1.2's note, also copied to the website's notes.
  - The version, 3.1.2; README's status.
  - `docs/field-check-3.1.md`: Storage, Network and Displays against Disk Utility and System
    Settings.
- [x] **3.1.2 released** (2026-12-21), the owner asked "Release 3.1.2 now?": "Release 3.1.2
      (Recommended)".
  - `main` was fast-forwarded from 0508f3b to da518c2 (CI green on every job, run 50838107975).
  - Release run 50843185957: both jobs green. The tag `v3.1.2` is on da518c2, published at
    16:25 UTC.
  - The release has six files:

    | File | Bytes | SHA-256 |
    |---|---|---|
    | `Clokrix_3.1.2_x64_en-US.msi` | 20,389,888 | 5984c7954f56c21216ee81f9615e2363e6f907a3dbf23c4a807d0f16ea108fbc |
    | `Clokrix_3.1.2_aarch64.dmg` | 6,400,111 | 9510613440d704a9d076b55078d3065828f7e461a937b13b213b32cb8c9d15e8 |
    | `Clokrix_3.1.2_aarch64.app.tar.gz` | 6,507,110 | 4c6161747a9240d817d773c638691127e286d3c78c7fffeca2edd21d8e12ffd6 |

    plus `latest.json`, `SHA256SUMS.txt` and `SHA256SUMS-mac.txt`.
  - The Windows job found the website's `/download` giving this MSI and `/updates/latest.json`
    offering 3.1.2.
  - The Mac job signed the app ad hoc (`app.clokrix.monitor`) and found `/download/mac` giving this
    disk image, with updates offering 3.1.2 to Macs.
  - No key in either job's log.
- [x] **The website's notes** for 3.1.2: deployed with 3.2's website (below).
- [x] **CI on d3dbbb6** (run 50828962446): every job green.
  - The Mac job was first cancelled before any step ran: GitHub gave it no runner ("not acquired
    by Runner of type hosted even after multiple attempts", with a notice of macOS capacity). Its
    one re-run (job 156886250794) passed: clippy for Apple silicon, the core's Mac test that the
    lists are the Mac's own, the app's build.
  - What GitHub's Mac showed:
    - one display, 1024 × 768 at 60 Hz with 12 modes, no EDID vendor;
    - the startup volume "Macintosh HD" (APFS, SMART Not Supported), on `disk0s2`;
    - ports Ethernet (`en0`) and a second Ethernet adapter;
    - the router 192.168.64.1, also its DNS; no Wi-Fi.
  - Its disk was missing ("its disk: None"): a whole disk counted only when `diskutil` called it
    Physical. Now any but Virtual (an APFS container's) counts, tested with Unknown, and the live
    test prints what `diskutil` says of `disk0`.

## 3.2 — macOS settings in Clokrix

The owner (2026-12-21): "add macOS settings to Clokrix". Asked how, the owner answered:
- what only an administrator changes: "macOS password prompt (Recommended)";
- what asks System Events or Finder: "Include them (Recommended)";
- the bug found on the way, to go first: "3.1.2 first (Recommended)" (above).

Branch `claude/vyro-3.2`, from 3.1.2. As on Windows, each change is checked, read as it was,
written, read back and kept in "Changes Clokrix made" with its Undo. Nothing changes from the phone.
How each is made is in `docs/control-safety.md` ("A Mac's settings from Clokrix").

- [x] **What macOS's own commands say** (`clokrix-mac` `prefs.rs`, tested on Linux with answers in
      each command's layout):
  - `pmset -g custom`;
  - `networksetup -listnetworkserviceorder` and `-getdnsservers`;
  - launch agents' lists and `launchctl print-disabled`;
  - System Events' login items;
  - `last`, without its missing year;
  - `softwareupdate --list`, `defaults` for the appearance, and `system_profiler` for Bluetooth.
- [x] **The password window** (`admin.rs`):
  - fixed tools by full path, every argument single-quoted;
  - the line handed to a constant script as `argv`, never spliced into it;
  - cancelling it is "Not changed".
  - System Events' and Finder's scripts take their values the same way.
- [x] **Apple's calls** (`sys/`, macOS only, clippy for Apple silicon):
  - CoreAudio: each device's volume (the main element, else channels 1 and 2), mute and default;
  - CoreGraphics: a mode by its "looks like" size (Retina first), the main display with the
    arrangement kept, both permanent;
  - CoreWLAN: Wi-Fi on or off;
  - `launchctl enable` and `disable` for your agents.
- [x] **The core** (`control`):
  - `Setting` gains `MacEnergy`, `Appearance`, `LoginItem`, `LaunchAgent` and `DefaultSound`, each
    checked: values in range, an app's full path, a label, a sound id, a network service's name.
  - A Mac reuses `DisplayMode` (a built-in screen's modes may have no rate), `MainDisplay`,
    `Volume`, `Mute`, `Dns` and `Radio`.
  - `asks_password()`: energy and a Mac's DNS.
  - `ControlError::NotAllowed` with System Settings' Automation page.
  - `control::mac` reads, applies and lists each card's state.
  - `restarts::from_boots`: a boot after a shutdown was asked for (a restart within five minutes),
    one without was unexpected.
- [x] **The app** (`controls.rs`):
  - a Mac's writes go to `control::mac`;
  - `mac_energy`, `mac_startup`, `mac_appearance`, `mac_cleanup`, `mac_empty_trash` and
    `mac_updates`;
  - `MAC_SETTINGS_PAGES`, the only System Settings pages it opens;
  - `~` in Clean up is your home folder;
  - `Info.plist` gains `NSAppleEventsUsageDescription`, the words macOS shows before Clokrix first
    controls System Events or Finder.
- [x] **The page:**
  - System: Battery (Energy on a desktop Mac), Open at Login, macOS appearance, and Changes
    Clokrix made.
  - Displays: Display settings, in "looks like" sizes.
  - Devices: Volume with "Make default".
  - Network: Wi-Fi, Bluetooth's page, DNS and Flush DNS.
  - Storage: Clean up, with the Trash, your temporary files, and the biggest folders in your home
    folder or Applications.
  - Health: Restarts and updates.
  - Login items and the Trash's count are asked for only on a click, then remembered on that Mac.
  - The Mac cards read again after any change, an Undo too.
  - Words name macOS and System Settings on a Mac.
- [x] **The preview's MacBook** (`?mac`) answers every card, and the sweep gains
      `sweepMacControls` at 1440 and 390 px in both themes:
  - Low Power Mode changed and undone;
  - the login items only after "Show them", Light chosen;
  - "looks like" sizes, AirPods made the default;
  - Bluetooth's page and Wi-Fi's DNS;
  - the Trash counted and asking before it is emptied, the home folder's biggest folders;
  - the updates offered.
  - Run here with the Mac's other parts: 600 checks clean, after two fixes: the volume row wrapped
    at phone width, and the preview words a Mac's change as the app does. The whole sweep here,
    Windows' views too: 2,629 checks clean (848 s).
- [x] **On GitHub's Mac:**
  - `control::mac::this_mac` reads every card in shape.
  - The live test prints energy, network services and their DNS, agents, appearance, Wi-Fi,
    Bluetooth, boots and sound.
  - It sets a volume to what it is and the display to its own mode.
  - Nothing there asks System Events, Finder or the password window.
- [x] **Left to System Settings**, each with a button to its page:
  - brightness, Night Shift and True Tone (no public way on Apple silicon);
  - Bluetooth on or off (no public way);
  - choosing a Wi-Fi network (its names need Location access).
  - Settings' search does not list the views' cards, on Windows either.
- [x] **Records:** 3.2.0's notes; the website's Mac page (what it has, what stays System
      Settings'); README; `docs/control-safety.md`; `docs/field-check-3.2.md`; version 3.2.0.
- [x] **Pushed** to `claude/vyro-3.2`: the owner, asked whether to push it so CI checks it: "Push
      it (Recommended)".
- [x] **CI on 862db9c** (run 50843163605): every job green.
  - The Mac job was first cancelled before any step ran: GitHub gave it no runner. Its one re-run
    (job 156947078237) passed: clippy for Apple silicon, the Mac crate's 41 tests, the core's 1,113
    and the app's 68, the app's build and its disk image.
  - What GitHub's Mac answered for the settings:
    - energy: power adapter only (display and sleep Never, Power Nap on), as it has no battery;
    - one network service, Ethernet, its DNS automatic; no Wi-Fi; Bluetooth off;
    - Light; six launch agents, one of them the user's own;
    - nine boots from `last`, the newest within 7 seconds of the kernel's own time;
    - two outputs and two inputs, each with a volume and mute.
  - Two harmless writes were kept: the default output's volume set to itself, and the display set to
    its own mode.
- [x] **Permission to control System Events and Finder**, found reading that build's signing:
  - The Mac app is signed with the hardened runtime (Tauri's default; 3.1.2's signature has it, with
    no entitlements). For an app like that to control another, Apple documents the entitlement
    `com.apple.security.automation.apple-events`. One developer reports `osascript` working without
    it, with macOS logging it as missing. So `src-tauri/Entitlements.plist` gives it, and a test
    keeps it.
  - Signed ad hoc, each version has a signature of its own, so macOS asks again after an update.
    Clokrix had kept "allowed" for good, so opening System after an update would have raised macOS's
    question with no click. Now it is kept for one version (`src/mac-permission.ts`).
  - Only the MacBook can show macOS asking (`docs/field-check-3.2.md`, System, step 3).
- [x] **CI with the entitlement** (run 50897818777, a56689b): every job green. The Mac job
      (157110399511) built and signed the app with it.
- [x] **The owner's four bugs** (2026-12-21, with three screenshots of 3.1.2 on Windows):
  - "all the horizontal selection profiles, the selected profile is not highlighted properly as
    shown in the screenshots."
    - A Settings window grows open from half its size, and the highlight (the lens) was measured
      then: 32 px on a 64 px button, and never measured again. It is now measured in the row's own
      layout (`lens-action.ts`), whatever the window's scale.
    - Where the row is tabs, the chosen one's words were as grey as the others': bright now.
  - "The horizontal scroll should not be there in clokrix"
    - The strip down the right edge in the third screenshot was room kept for a scroll bar, which
      the page's glass did not cover. The page is now the whole window wide, and a thin scroll bar
      lies over its margin, only where there is more to see.
    - What scrolls down could also move sideways (`overflow-y: auto` allows both), and a real PC's
      long names made tables and cards wider than the window. Names wrap now, and nothing moves
      sideways: tables, lists, windows, menus and the phone's tabs.
  - "Settings page, the search setting option should be center aligned." The field and what it
    finds are in the middle, one tile wide.
  - "The website should be fully animated, so the gamers should be attracted from the website."
    (below).
  - **Why the sweep had passed:** its preview turns the animation down, headless browsers hide
    scroll bars, and its names are short. It now checks each highlight against what is chosen,
    opens Settings' windows with the animation on, puts a long name after every name in every view
    at four widths, and runs once with scroll bars. On the code before, those checks find 53
    problems; on this, none.
- [x] **The website, moving** (`licence/src/look.ts`, `motion.ts`, `home.ts`):
  - The look is the logo's: near-black, white, magenta and cyan. Headings come in split and lock.
    The display font is Chakra Petch (SIL Open Font License, `licence/src/fonts/OFL.txt`), served
    from the website itself.
  - Home: a night road behind the Dashboard's speedometers, which start as a car's do; "Hold to put
    it under load" drives them, the frames and the road. Then two lanes at the same average, one
    stuttering, with their 1% lows counted as Clokrix counts them (60 and 58, 60 and 11); the app's
    screenshots in a window that turns; fans, keys, a phone wheel and an overlay to play with.
  - Features, Mac and What's new have the road and come in as you go. The policy pages, the
    checkout and its thank-you page wear the same look, with their words as they were.
  - Pause motion on every moving page; still from the start where the system asks for less motion,
    and all of it readable without a script. Every reading is said to be a made-up PC's.
  - One script of its own under the page's nonce, no library, nothing sent and nothing kept in the
    browser, so the Privacy page stays true; a test holds it to that.
  - Checked here: axe on 12 pages at two widths, moving and still, clean; 1 to 2 ms of script a
    frame, none when paused. The sweep, in seven parts: 3,339 checks clean.
- [x] **Release 3.2 and deploy**: the owner, asked "Release 3.2 and deploy the new website once CI
      passes?": "Release 3.2 and deploy".
- [x] **Downloads that pick up where they stopped**, from CI on 3d9cdb4 (run 50905742399): every job
      green but Windows' (157137358980), whose last check downloads OpenRGB's installer as the app
      does.
  - Codeberg's connection went quiet partway, and `edition::https::fetch` gave up all that had
    come of the 23 MB. "Set up OpenRGB" would fail the same way on a PC with such a line, and MSI's
    lighting kit too.
  - Now it asks for the rest from the last byte that came, up to four times, waiting 1, 2, 4 and
    8 seconds; a server that is busy (HTTP 429, 503 and the like) is asked again too. One that
    gives no parts starts over.
  - The whole is still checked against the size and SHA-256 Clokrix knows before anything runs.
  - Three new tests, against a stand-in server that cuts the download off.
- [x] **CI with these** (run 50910520522, b1af77c): every job green; Windows downloaded OpenRGB's
      installer and set it up.
  - The Mac job was first cancelled before any step ran: GitHub gave it no runner ("not acquired
    by Runner of type hosted even after multiple attempts", with a notice of macOS capacity). Its
    one re-run (job 157168724782) passed.
- [x] **3.2.0 released** (2026-12-21):
  - `main` was fast-forwarded from da518c2 to b1af77c.
  - Release run 50917180685: both jobs green. The tag `v3.2.0` is on b1af77c, published at
    22:50 UTC.
  - The release has six files, each checked here against its size and the release's own checksums:

    | File | Bytes | SHA-256 |
    |---|---|---|
    | `Clokrix_3.2.0_x64_en-US.msi` | 20,459,520 | 60773a997805b6b03b06c55faf2a8939d60dc16716d74e028c17a86baae13fe0 |
    | `Clokrix_3.2.0_aarch64.dmg` | 6,496,804 | 8c977af92b3b17721154a5c71d8420304e05bce0e1c0c4d2cc22f60f6bbb9b88 |
    | `Clokrix_3.2.0_aarch64.app.tar.gz` | 6,599,184 | d70bd15f5ee24e6d59ed8ee5b4fe70ac3d96000a9d9563b7d43e17170b9d54b7 |

    plus `latest.json`, `SHA256SUMS.txt` and `SHA256SUMS-mac.txt`.
  - The jobs found the website's `/download` and `/download/mac` giving these, and
    `/updates/latest.json` offering 3.2.0 to Windows and to Macs.
  - The Mac app is signed ad hoc with the hardened runtime, and its signature carries the Apple
    events entitlement; `Info.plist` has the words macOS shows when it asks.
  - No key in either job's log.
- [x] **The website deployed** (2026-12-21), on the same go: Licence run 50920368162 from `main`
      (b1af77c).
  - Every step passed: 114 tests, then version 275ca4ff-7f6d-4b1c-abc7-8a5a1a9f9bb2 at 23:01 UTC
    (22 December, 4:31 am IST). No key in the log (the passphrase only as `***`).
  - It has the moving website, the Mac page with macOS settings, and the notes for 3.1.2 and 3.2.
  - Not opened live from here: this session's network does not allow the website's address. The
    owner looks at it.
  - The relay is not deployed (unchanged since 3.0).
- [ ] **The owner, on the MacBook:** `docs/field-check-3.2.md`.

### 3.2.1 — the dials' scale, and a maximised window taken for a game

The owner, 2026-12-22, with a screenshot of 3.1.2 on Windows: "Sometimes this kind of bug is there.
There is nothing on this speedometer for CPU and GPU both. Also, the alignment is automatically
selected by default like this. Sometimes, not always. If I restart the software, it works perfectly
fine." Two causes, and starting Clokrix again hides both. Branch `claude/vyro-3.2`.

- [x] **The dials without their scale.** The track, ticks and numbers were drawn once, on a hidden
      canvas each frame copied. When the graphics process restarts (a driver reset, memory running
      out: the screenshot has it at 96 %), every canvas comes back empty, and that one was drawn
      again only when the window changed size.
  - Seen here by ending the preview's graphics process: the same arc and needle, and no scale.
  - The face is now an SVG, which the browser keeps (`src/gauge.ts`, `GaugePanel.svelte`).
  - The same would have emptied the picture to share and the model in My PC, and left the graphs
    blank until their next reading. All are drawn again when graphics are back (`src/canvas.ts`).
- [x] **The layout.** The screenshot's "Game FPS" tile names `claude.exe`: Clokrix took it for a
      game.
  - A game was any window covering its monitor. On a PC whose taskbar hides itself, every maximised
    window does. The Gaming profile then hid five cards, and stayed until that app closed.
  - A maximised window with its frame no longer counts as fullscreen
    (`crates/clokrix-core/src/gaming/foreground.rs`). A borderless game's has no frame. A game
    played maximised in a window is still found once saved, or by the GPU load trigger.
  - Work, chat and streaming apps join the browsers and players that never count, unless saved as
    a game.
  - The hole at the right came with a real game too: "Game FPS" is a ninth tile, and the last row
    was a column short all the way down. The narrowest in such a row now grow into the room
    (`filled` in `src/packing.ts`); a layout without a game is as it was.
- [x] **Why the sweep had passed:** it turns the preview's Gaming profile off to see every card, and
      never restarted the graphics. It now checks the Dashboard with the game's tile and the hidden
      cards, and ends the graphics process with the Dashboard and My PC open. On the code before,
      those find 8 problems; on this, none.
- [x] **Checked here:** 1,115 core tests, 354 page tests, 114 website tests, clippy for Linux and
      Windows, and the whole sweep in seven parts: 3,344 checks clean.
  - The screen's quality-switch test gave each step 2 seconds, and ran out while the sweep had the
    machine. It has 10 now; what it guards against would not come however long it waited.
- [x] **CI** (run 50988017857, 8175214): every job green. The Mac job was first cancelled before any
      step ran (no runner, GitHub's macOS capacity again); its one re-run (job 157421767238) passed.
- [x] **Released 3.2.1** (2026-12-22, 07:17 UTC for Windows; 07:42 for the Mac), on the owner's go:
      "Release 3.2.1 and deploy (Recommended)". Tag v3.2.1 on 8175214, Release run 50996457250.
  - The Mac job was first cancelled before any step ran (no runner); its one re-run (job
    157455685284) passed.
  - Checked: the six files' sizes and SHA-256 against their own lists, the manifest offering 3.2.1
    to Windows and the Mac, the Mac's signature and entitlement, no key in either log.
- [x] **The website deployed** with 3.2.1's notes (Licence run 51003084478, green, no key in its
      log). The relay is not deployed (unchanged since 3.0).
- [x] **The owner, on the PC:** `docs/field-check-3.2.md`, section 7, steps 5 to 7: "Works"
      (2027-01-02).

## 3.3 — bloatware, tuning a game, hidden slowdowns; then a monthly plan

The owner, 2026-12-22:

> New features:
>
> 1. Clokrix should say how many bloatware's are currently running on Windows, and if user want to
>    clean those bloatware's, they should be able to select which one they want to remove or stop if
>    it is a service.
> 2. If any game is running low on FPS, Clokrix should be able to suggest the tuning, the game
>    settings which they should apply, and so the game should run very smoothly and increase the
>    FPS. Also, there should be a button which is pressed if the user wants to tune. Automatically,
>    the game should be tuned by the press of a button.
> 3. What else can we add in the features list?
> 4. Also, I was thinking of moving Clokrix to a subscription model where the monthly user has to
>    pay Rs 199 in India and for lifetime they have to pay 10,000 rupees, and if it's international
>    then they have to pay $20 a month and 100$ lifetime.

Their answers the same day:
- **The price abroad:** "$5.99 a month (Recommended)", rather than $20, which five months of would
  have cost as much as the lifetime key.
- **The Mac:** "₹299 and $8.99 (Recommended)" a month. Lifetime prices stay as they are.
- **What else:** all four offered: "Hidden slowdown check", "Game library with Tune and play", "Game
  clips" and "Sensor screen".
- **3.2.1:** "Release 3.2.1 and deploy (Recommended)".

The order: 3.3 has the bloatware, the tuning and the slowdown check. The monthly plan comes next,
in the checkout and the app. Then the game library and the sensor screen, then game clips.

### 3.3.0 — on the PC (branch `claude/vyro-3.2`)

- [x] **Bloatware** (`crates/clokrix-core/src/bloat/`, `src-tauri/src/bloat.rs`,
      `BloatPanel.svelte`), a view of its own under This PC, Windows only.
  - A fixed list of extras, each with what it is and what goes with it. It counts the ones running
    now, with their memory; Health says the number too.
  - Stop: startup entries and services off (`Setting::Service`, new, for the listed services only),
    then the processes closed. Each setting has its Undo.
  - Remove: a Store app at once, a desktop program through its own uninstaller. Both ask first.
  - Windows Security, Update, the Store, Edge's web view and drivers are never offered (a test).
- [x] **Tuning a game** (`crates/clokrix-core/src/gaming/tune/`, `src-tauri/src/tune.rs`,
      `GameTune.svelte`), at the top of a game's window.
  - A goal in FPS for each game, 60 at first. Its last three sessions of 3 minutes or more say
    whether it runs low or unevenly, and what holds it back.
  - The button: the game's own costliest settings (Unreal Engine, Counter-Strike 2, GTA V, Red Dead
    Redemption 2), the fast graphics card and windowed optimisations, Game Mode, and Best
    performance while it runs.
  - Before and after once it is played again, and one Undo for all of it.
  - A game's file is written only while it is closed, only with values its menu writes. With
    anti-cheat beside the game that part is off until ticked, and four games are never touched.
  - What to change in the game's menu, most frame rate first, for every game.
  - A notification after a session that ran under its goal, at most once a day for each game.
- [x] **Hidden slowdowns** (`src/slowdowns.ts`, `SlowdownsCard.svelte`): memory below its rated
      speed, a display below its fastest rate, one stick alone, an old graphics driver, a power mode
      that saves.
- [x] **Checked here** (2026-12-22): 1,201 Rust tests, clippy for Linux and Windows, 368 page tests,
      the bundle budget, and every part of the accessibility sweep with new checks for the Bloatware
      view, a game's tuning and the slowdowns. What Windows itself does with each change is for the
      field check.
- [x] **CI** (run 51006027545, ee4055f): Linux, Windows, the accessibility sweep and the Mac. The
      Mac's job first waited 15 minutes without being given a machine, and passed when run again.
- [x] **The owner, on the PC:** `docs/field-check-3.3.md`, stopping an extra and tuning a game, each
      with its Undo: "Works" (2027-01-02), and one thing to put right (3.6.3).
- [x] **Released within 3.5.0.**

### 3.4.0 — the game library, and a monthly plan ready to be turned on (branch `claude/vyro-3.2`)

- [x] **The game library** (`crates/clokrix-core/src/gaming/library/`, `src-tauri/src/library.rs`,
      `YourGames.svelte`), Windows only: the games installed from Steam, Epic Games, GOG and Ubisoft
      Connect beside the ones Clokrix has seen played, with Steam's own covers.
  - Play starts one through its store. Tune and play tunes it first, and leaves the game's own
    settings alone unless it was seen to run under its goal, or unevenly.
  - Only the stores' records on the PC are read. Nothing is asked of a store.
- [x] **A bug in 3.3.0's tuning**, found on the way: tuning a game again while its own settings
      still waited for it to close forgot them (`Tuned::again`, with a test).

**The monthly plan**: ₹199 a month in India and $5.99 elsewhere for Windows; ₹299 and $8.99 for a
Mac. Lifetime stays ₹10,000 and $100, ₹15,000 and $180. Everyone who has a lifetime key keeps it.
[`docs/pro.md`](docs/pro.md) (The monthly plan) says how it works.

- [x] **The checkout** (`licence/`): both ways beside each other, Razorpay's subscriptions, a tax
      invoice for each month, cancelling at `/cancel` and from the app, refunds that end the plan,
      and the dashboard's months and next charge. Offered only with `MONTHLY` set to `on`, which it
      is not yet.
- [x] **The app** (`crates/clokrix-core/src/edition/`, `src-tauri/src/edition.rs`, `BuyPro.svelte`,
      `ProCard.svelte`): Monthly beside For life while the checkout offers it (`/plans`), when the
      next charge is, Cancel the monthly plan, and a lifetime key bought here that ends the plan it
      replaces. So the app can be released before the plan is turned on.
- [x] **The website's words:** the home page, the Mac's page, the terms, privacy and refunds pages
      rewritten for a plan, with the versions they replace kept.
- [x] **Checked here** (2026-12-22): 1,216 Rust tests, 125 checkout tests with Razorpay played by a
      stand-in, 374 page tests, clippy for Linux and Windows, and the accessibility sweep with new
      checks for the library, the two ways to pay and a plan cancelled. No real subscription has
      been made yet, and no game has been started from Clokrix on a real PC.
- [x] **The first CI run** (51015791700, 377565e) passed on Windows and the accessibility sweep, and
      failed on the size budget: what the window loads at start was 201.6 kB, over its 200. The
      library card and the trial's end dialog now load when they are first shown: 197.7 kB.
- [x] **CI** (run 51020493707, 7c1bddb): Linux, Windows, the accessibility sweep and the Mac. This is
      the commit a release of 3.4 is made from.
- [x] **The owner, on the PC:** `docs/field-check-3.4.md`, the list and Play: "Works" (2027-01-02).
- [x] **Released within 3.5.0.**
- [x] **The owner, in Razorpay's dashboard** (`docs/pro.md`, Setting it up, step 8), 2026-12-22:
      "Subscription is on."; the webhook's ten `subscription.` events ticked beside
      `payment.captured`, `order.paid` and `refund.processed`; and on foreign cards in dollars: "They
      have no problem with dollars. They have already accepted international payments for my
      account."
- [x] **The owner's read** (2026-12-22). Of the three rules (the first month refunded, the starting
      price kept, 5 days after a missed payment) and the privacy page's Game clips paragraph: "Both
      are fine". Then: "Refunds will only be given under 3 days, not 14."
- [x] **Refunds within 3 days**, for a lifetime key and a plan's first month: `REFUND_DAYS`, on the
      payment page, the home page, the terms, the refunds page and the invoice's email. A purchase
      from before 23 December 2026 keeps its 14 days (`refundDays`), as the terms say; the 2.5.1
      note no longer names a number. CI run 51122274151 (7123e3d): every job green.
- [x] **14 days in the EU and the UK**, on the same pages, on the payment page in dollars and in
      the email to a buyer there: asked "Deploy the website and start the monthly plan, with the EU
      and UK refund line?", the owner answered "Deploy with EU line" (2026-12-22).
- [x] **The plan is on** (23 December 2026, 12:02 am IST), on the owner's go: "Deploy with EU line".
      CI run 51128935131 (e2d1dd5) passed on every job, `main` was moved to it, and Licence run
      51136926708 deployed it: 126 tests, `MONTHLY` "on" among the checkout's settings, no key in
      the log. The website now also has the words of 3.3 to 3.6. The live pages cannot be opened
      from here, so they were not looked at.
- [x] **The owner's first month** (2026-12-23): "Test month payment worked, and I also cancelled
      the monthly payment." Their screenshot of 3.6.0 shows "Pro · until the month ends". Then,
      asked whether its refund worked: "refund processed". On 24 December: "credit note and mail
      arrived". The PC going back to Free was not reported.
- [x] A note on the monthly plan in the next version's What's new: 3.6.1's.

### 3.5.0 — the sensor screen (branch `claude/vyro-3.2`)

- [x] **A display filled with readings** (`crates/clokrix-core/src/sensor_screen.rs`,
      `src-tauri/src/sensor_screen.rs`, `SensorScreen.svelte`, `SensorFace.svelte`), chosen on
      Widgets with a preview in that display's own shape.
  - Up to 8 readings on dials, the time and date, and the frame rate while a game is measured. They
    share a strip, an upright or an ordinary display so that the dials come out largest.
  - Its window fills the display chosen. Unplugged, it closes and never lands on the main display;
    plugged in again, also under another name, it comes back.
  - It starts with Clokrix, keeps going from the tray, and moves by a pixel or two each minute so
    nothing burns in. Esc or a double click turns it off.
- [x] **Checked here** (2026-12-22): the core and page tests, clippy for Linux and Windows, and new
      sweep checks of the window at 1920 × 480, 480 × 1280 and 800 × 480 and of its card.
- [x] **CI** (run 51025110687, 217a58b): Linux, Windows, the accessibility sweep and the Mac. The
      Mac job was first cancelled before any step ran, having found no machine; its one re-run
      passed. This is the commit a release of 3.5 is made from.
- [x] **The owner, on the PC with a second display:** `docs/field-check-3.5.md`: "Works"
      (2027-01-02).
- [x] **Released 3.5.0** (2026-12-22, 11:25 UTC for Windows; the Mac's files followed in the same
      run), on the owner's go: "Release 3.5.0". Tag v3.5.0 on 217a58b, Release run 51042696998, both
      jobs passed the first time. It holds 3.3.0 and 3.4.0, which were not released by themselves,
      with the monthly plan hidden until the checkout offers it.
  - Checked: the six files' sizes and SHA-256 against their own lists, the manifest offering 3.5.0
    to Windows and the Mac, the Mac's signature and entitlement, no key in either log.
  - The website is not deployed: its policy pages on this branch already speak of the monthly plan.

### 3.6.0 — game clips (branch `claude/vyro-3.2`)

- [x] **The last moments of a game, saved as a video** (`crates/clokrix-core/src/clips/`,
      `src-tauri/src/clips.rs`, `ClipsCard.svelte`), Windows only and off until the owner turns it
      on: 15 seconds to 2 minutes, 720p to 1440p, 30 or 60 FPS, with the sound the PC plays, on a
      key (Alt+F8 at first) or the button in Gaming.
  - Clokrix's own program, started a second time for the game, records it: Windows lets a program
    duplicate a display once, which ambient lighting and the phone's view already may; and a
    driver's encoder that fails cannot take the app with it.
  - On the graphics card all the way: Desktop Duplication, the card's video processor and its own
    H.264 encoder through Media Foundation. A card that brings no encoder still makes the picture
    small and the processor encodes it, at 720p and 30; with no such card, the processor does it
    all (20 to 30 ms a picture for that part, measured, so slower than 30 beside a game).
  - Only the game's window, only while it is in front. The clips' clock stands still while it is
    not, so a clip has no hole.
  - The MP4 file is written by Clokrix (`clips/mp4.rs`), with no new library.
- [x] **Saved clips** in Gaming: watched, copied for a chat, shown in their folder, deleted to the
      Recycle Bin.
- [x] **Tried on GitHub's Windows** (run 51043685095, de9d6b2, every job green on Windows and the
      Mac): the recorder started as the app starts it, on a real window in front; Alt+F8 pressed, a
      clip saved of that window alone, Windows' own reader opening it, the recording at rest once
      the window went, and the recorder ending with the app. With the processor: no card there.
- [x] **CI** with the card making the picture small for the processor (run 51048842251, e0545ba):
      Linux, Windows, the accessibility sweep and the Mac. The Mac job was first cancelled before
      any step ran, having found no machine; its one re-run passed. This is the commit a release of
      3.6 is made from, once the field check has shown the graphics card's way.
- [x] **The owner, on the PC with a game** (2026-12-22), asked "Did game clips record on your
      graphics card?": "Clips work". The single steps of `docs/field-check-3.6.md` (HDR, a game in a
      window, ambient lighting at the same time) were not reported one by one. On 2027-01-02, a clip
      of a game in a window, left for the desktop and come back to, was marked "Works".
- [x] **Released 3.6.0** (2026-12-22, 16:37 UTC for Windows, 17:06 for the Mac), on the owner's go:
      "Release 3.6.0". Tag v3.6.0 on e0545ba, Release run 51109431186. Windows passed the first
      time. The Mac job was first cancelled before any step ran, having found no machine; its one
      re-run passed.
  - Checked: the six files' sizes and SHA-256 against their own lists, the manifest offering 3.6.0
    to Windows and the Mac, the Mac's signature and entitlement, no key in either log.
  - The website followed on 23 December, with the monthly plan (3.4.0, above).

### 3.6.1 — how long Pro has left (branch `claude/vyro-3.2`)

The owner, 2026-12-23, after cancelling a month: "Once the monthly payment is cancelled by the user,
at the top, The user should see how much time is remaining for their pro version. Like it should
count days backward."

- [x] **A countdown in the top bar**, on every view, once a monthly plan is cancelled: "Pro · 12
      days left", in hours on the last day (`countdown`, `src/edition.svelte.ts`). It leads to
      Settings → Clokrix Pro, whose tile and card say the same. A plan cancelled on the website
      shows it once Clokrix has asked the checkout, within a day.
- [x] **The trial's chip counts the same way.** Both now go down while the window stays open; the
      trial's changed only when Clokrix had news of the edition.
- [x] **Checked here:** 386 page tests, and the sweep's parts for Free and Pro (with the browser's
      clock moved on), the top bar, Settings and narrow windows.
- [x] **CI** (run 51171341274, 92a0054): Linux, Windows, the accessibility sweep and the Mac. GitHub
      had no Mac free for the Mac job ("capacity constraints"), nor for its one re-run; tried once
      more an hour later, on the owner's go, it passed.
- [x] **Released 3.6.1** (2026-12-22, 23:25 UTC for Windows, 23:39 for the Mac), on the owner's go:
      "Retry, then release". Tag v3.6.1 on 92a0054, Release run 51194751643, both jobs passed the
      first time.
  - Checked: the six files' sizes and SHA-256 against their own lists, the manifest offering 3.6.1
    to Windows and the Mac, the Mac's signature and entitlement, no key in either log.
  - The website's What's new shows 3.6.1 since the deploy of 24 December (below).
- [x] **The owner, on the PC** (2026-12-23), asked whether the days left show at the top after
      updating to 3.6.1: "Countdown shows".

### The website: withdrawing from a purchase (branch `claude/vyro-3.2`)

The owner, 2026-12-24, asked whether to build a button for it: "Yes". The website only: the app is
as it was in 3.6.1.

- [x] **The page** (`/withdraw`, `licence/src/withdraw.ts`, `page.ts`), at the foot of every page,
      on Refunds and in each invoice's email: the purchase, a name and an email. What was sent is
      kept with the time, shown back and emailed at once, with what happens next.
  - The purchase is found by its key, payment id or invoice number. An invoice's number can be
    guessed from another's, so it counts only with the email that invoice went to; any other pair
    gets the same answer.
  - A key or payment id with an email that is not the buyer's is taken too, but the refund waits
    until the buyer is asked: a key can be shared.
  - The 3 days end with the third day after buying, in India's time.
  - A monthly plan stops being charged from then on.
  - Limits a day keep the form from emailing strangers without end.
- [x] **On the dashboard:** Withdrawals, with what to refund and by when. A refund made in Razorpay
      settles its own.
- [x] **The refunds, terms and privacy pages** say so, with the versions they replace kept. New on
      Refunds: a refund is made within 14 days of asking.
- [x] **Found on the way:** on the payment, cancel and other narrow pages an error was in the same
      grey as the words around it; the dashboard's "overdue" was hard to read on a phone.
- [x] **Checked here:** 143 website tests (17 new); the page, its emails and the dashboard's list in
      a browser at desktop and phone width, with axe, in both of the dashboard's themes.
- [x] **The first CI run** (51415896583, 4e35249): Linux, Windows, the relay and all 143 website
      tests passed; the accessibility sweep found the app's own bug below.
- [x] **CI** (run 51421650380, 7e5a4d3): every job green, the sweep's 3,748 checks clean. The Mac
      job skipped itself, no Rust changed.
- [x] **The website deployed** (24 December 2026, 4:13 pm IST), on the owner's go: "Yes". `main` was
      moved to 489a418 (7e5a4d3's code), and Licence run 51567892141 deployed it: 143 tests,
      `MONTHLY` "on", version 46e08749-7597-45e3-ae22-f03d87a06dd9, no key in the log. What's new
      has 3.6.1's note. The live pages cannot be opened from here, so they were not looked at. The
      relay is not deployed (unchanged since 3.0).
- [x] **The owner, on the website** (2026-12-24), asked whether the page said that the refunded
      test month was refunded, and whether its email arrived: "Yes, credit note and mail arrived".

### 3.6.2 — the sensor screen's date, and a line in Settings (branch `claude/vyro-3.2`)

- [x] **The sensor screen's date keeps to its place.** It was as wide as its words, whatever room it
      had: "Wednesday, December 23" ran over the dial beside it on an upright display in CI's fonts,
      as did many days in Spanish and Portuguese. Each line now shrinks to its place
      (`SensorFace.svelte`).
  - The sweep found it only because it ran on a Wednesday. It now looks on the longest day there is
    in English, and in Portuguese: 12 problems in the code as released, none in this.
- [x] **Settings says where updates come from.** Its Updates card still named GitHub; they come from
      Clokrix's website since 2.5.2.
- [x] **CI green on dd044f4** (run 51594578441), with both changes above. The Mac job skipped
      itself (no Rust changed).
- [x] **Rust 1.101** (out since the last run) objects to a closure around a plain sum: 21 places in
      the core and the Mac's code, rewritten by clippy's own fix, none changing what it does. Clippy
      passes for Linux, Windows and the Mac.
- [x] **CI** (run 51637366583, 7e08e8e): every job, the Mac's among them. On a55e63f, the same app
      without the website's backup, GitHub had no Mac free for that job.
- [x] **Released 3.6.2** (2026-12-24, 18:39 UTC for Windows, 19:15 for the Mac), on the owner's go:
      "Release, then backup". Tag v3.6.2 on 7e08e8e, Release run 51642620048. GitHub had no Mac free
      for the Mac's job at first; its one re-run passed.
  - Checked: the six files' sizes and SHA-256 against their own lists, the manifest offering 3.6.2
    to Windows and the Mac, the Mac's signature and entitlement, no key in either log, and the
    website giving both.

### The website: a backup of the records (branch `claude/blissful-knuth-begnu5`, 2026-12-24)

The owner: "Release, then backup", to a backup button on the dashboard, a monthly reminder and a way
to restore from the file. How it works, and what to do after a loss: `docs/pro.md`, Backup.

- [x] **Save a backup** (`licence/src/backup.ts`): every order, key, invoice, credit note, plan,
      month, complaint and withdrawal in one file, with a SHA-256 of them. The devices that sign in
      are left out.
- [x] **Check or restore one:** what a file holds and what of it is missing; restoring asks for a
      sign-in, adds what is missing and changes nothing else. The numbers of invoices sent since are
      skipped, counted from Razorpay's payments. A refund made since turns its key off.
- [x] **The reminder:** on the dashboard and by email to the seller, 30 days after the last one,
      while something is new.
- [x] **A PC keeps Pro when its key is not known here.** The app turns Pro off at that word, so
      records lost would have turned off every key within a week. The checkout now answers that it
      cannot say, which every version of the app takes as no change. A given key the owner removed
      is remembered, and its PC still turns Free.
- [x] **A monthly key whose month looks over is asked about at Razorpay,** in case its word of the
      last charge never came.
- [x] **The Privacy page** says backups are kept: the newest two. The version before is kept.
- [x] **The Mac's download stays on offer** while a release's Mac build is still to come: the last
      version that has one (`licence/src/downloads.ts`). On 3.6.2's day GitHub had no Mac free, and
      the website said "No Mac release yet." until it did.
- [x] **Checked here:** 155 tests of the website, one of them losing every record and restoring the
      file, row for row; 14 faults put into the code on purpose, each caught; the card in a browser
      from due to restored, on a wide window and a phone's, light and dark.
- [x] **CI** (run 51648383463, 95823dc): every job; the Mac's skipped itself, with no Rust changed
      since 7e08e8e, where it passed.
- [x] **The website is deployed** (2026-12-25, 12:51 am IST), on the owner's go: "Update the
      website". `main` fast-forwarded to 95823dc; Licence run 51651813979: 155 tests, `MONTHLY` "on"
      among the checkout's settings, no key in the log. Its What's new shows 3.6.2. The live pages
      cannot be opened from here, so they were not looked at.
- [x] **The owner: the first backup saved** (told on 2026-12-31: "Backup saved").
- [x] **The owner: that file checked on the same card** (2026-12-31: "The file is whole"). Saving
      and checking both work on the live website.

### The owner's tests (2027-01-02, on 3.6.2)

The open field checks, put together into 13 short tests for the PC and 11 for the MacBook. The owner
marked 12 of the PC's "Works", and wrote: "in changes the activity showed twice. Also MacBook test
and steering test will be done later."

- [x] **On the PC:** an extra stopped and its Undo, the game library, tuning and its Undo, the two
      Dashboard bugs of 3.2.1, a clip of the game alone, Windows settings and their Undo, the sensor
      screen, the lights, the glass and the accent, after a restart, the weekly report, the website.
  - The weekly report's mark came two days before the Monday its steps name.
- [ ] **The phone wheel** in a game (2.6.6), later.
- [ ] **The MacBook's** 11 tests (3.1 and 3.2), later.

### 3.6.3 — one line for one change (branch `claude/blissful-knuth-begnu5`)

- [x] **Stopping an extra with several services is one change** (`control::log`, `bloat.rs`).
      Windows telemetry is two Windows services, and each was listed as "Windows telemetry service:
      off" with an Undo of its own; MSI Center would have been four such lines, HP's five. They are
      one line, whose Undo writes all of them back, the last one first. If one of them fails, the
      others are still written back and the line keeps its Undo.
  - Lists from before are tidied when Clokrix starts: services turned off within a minute of each
    other under the same words, all undone or none.
- [x] **The dots between a line's parts have their spaces** ("12:06 pm · as administrator"), there
      and in two other places.
- [x] **Checked here:** five tests of the list, one of the page's own preview from Stop to Undo, and
      the card looked at in the browser.
- [x] **CI** (run 53263633330, d9b2ba1): every job, the Mac's among them. The sweep also passes
      here: 3,748 checks. This is the commit a release of 3.6.3 is made from.
- [x] **Released 3.6.3** (2027-01-02, 07:44 UTC for Windows, 07:53 for the Mac), on the owner's go:
      "Release and update site". Tag v3.6.3 on d9b2ba1, Release run 53266681849, both jobs at the
      first try.
  - Checked: the installers and the Mac's update file against their SHA-256 lists, each update's
    signature against the public key inside the app, the manifest offering 3.6.3 to Windows and the
    Mac, the Mac's signature and entitlement, and no private key in either log. The jobs themselves
    read both downloads back from the website.
- [x] **The website is updated** for its What's new (07:46 UTC, Licence run 53267897988, d9b2ba1):
      155 tests, the monthly plan still on. Its pages can't be opened from here, so nobody has
      looked at them since.
- [ ] **On the owner's PC**: stop and undo Windows telemetry once more. One line, one Undo, and both
      services back.

## Risks

- Spec §8 RAM target (< 120 MB) is tight — WebView2 alone is typically 60–100 MB. Measure on
  Windows as soon as P0 runs there.
- Hardware acceptance criteria require real machines from the §9 test matrix; CI can only prove
  compilation and unit tests.
- Anti-cheat: FACEIT refused to run with PawnIO loaded over its old signing certificate;
  PawnIO's author reports that fixed in 2.1.0 (Clokrix ships 2.2.0), and FACEIT has not been seen
  confirming it. Valorant (Vanguard) runs with it. PawnIO has its own entry in Installed apps,
  so anyone whose game refuses it can remove it; Clokrix then runs without the low-level sensors
  and says so. [`docs/anti-cheat.md`](docs/anti-cheat.md) has the details and the P27 field
  table.
- PawnIO has a single upstream maintainer; module ABI or signing changes need a Clokrix update.
- AMD and Intel tuning (2.0) have run on no real card: the layouts are checked against the
  makers' headers, but whether ADLX and Intel's library work from the LocalSystem service, and
  how each driver answers, only a card shows. Until then, a card whose interface does not start
  shows tuning as not available, with the reason.
- Notifications (2.0) go through the browsers' push services, which may delay or drop them (an
  Android phone saving battery, iOS with the app not on the Home Screen); "stopped answering"
  depends on the relay noticing within a few minutes.
- SignPath / Certum OSS require a public repo with an OSI license and a verifiable build.
- Clokrix Pro (2.5) is sold from open-source code: anyone may build it without the lock (not
  under the Clokrix name and logo). SignPath Foundation and Certum Open Source sign
  open-source projects; whether a paid edition fits their terms is to be checked before
  applying. Every 2.5 install turns Free after 7 days, so the checkout must be live and
  tried before 2.5.0 is released.
- Fan control (P12): some boards' fans are owned by the embedded controller and cannot be
  driven safely, pump headers are easy to mislabel, and another tool (MSI Center, FanControl)
  writing the same EC fights Clokrix. Mitigations: allow-list, owner-confirmed pump header,
  readback on every write, restore on any fault, and the EC's free/busy page handshake.
