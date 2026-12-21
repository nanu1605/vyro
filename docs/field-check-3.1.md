# Field check 3.1: Clokrix for Mac

What only a real Mac can show for 3.1:
- the readings of a real Apple silicon chip, its fans and its battery;
- macOS's own glass, accent, menu bar, login items and Screen Recording prompt;
- the Benchmark's GPU part on a real Metal GPU;
- Pro for Mac with a real key.

The tests cover the rest:
- every decoder on recorded SMC, IOReport and IOKit answers, the providers on constructed
  readings, the picture under the window reaching the colour picker;
- Pro's keys for each product, refused on the other computer;
- the page as a Mac in both themes at three widths (axe, no sideways scrolling).

On GitHub's Mac (a virtual M1, with no SMC and no IOReport), CI's live test reads the load,
memory, processes, interfaces and volumes. It also reads the local time and macOS's accent,
takes a picture under a window, and runs every GPU workload.

**Before you start:**
- The disk image: on GitHub, Actions → CI → the newest run of `claude/vyro-3.1` with a green Mac
  job → Artifacts → `clokrix-mac-<commit>` (kept 3 days). After the release, the website's Mac
  page gives it.
- A video playing in Safari or another browser, Clokrix's window over part of it.
- Activity Monitor, System Information and System Settings at hand, to compare.

About an hour. For each step, note what you see, especially anything that differs.

## 1. Install and first open

1. Open the disk image and drag Clokrix to Applications. Open it from Applications.
2. macOS says it could not check it for malicious software: close that message. System Settings
   → Privacy & Security → under Security, **Open Anyway** next to the line about Clokrix,
   confirm. Clokrix opens. (A screenshot of each of macOS's two messages would help the website's
   Mac page.)
3. The Clokrix mark (an X) shows in the menu bar, black or white to suit it. A click opens its
   menu: Show Clokrix, Desktop widgets, Quit Clokrix.
4. The sidebar has no Gaming, Cooling, GPU tuning or Lighting, and says My Mac.

## 2. Readings against macOS's own

1. **CPU:** the Dashboard's load against Activity Monitor → CPU (% User + % System). Each core's
   load in Hardware. Clocks and power should move with load; the chip's temperature should be
   plausible (about 35 to 60 °C idle, higher under load).
2. **Memory:** used and pressure against Activity Monitor → Memory.
3. **Processes:** the top ones against Activity Monitor, by CPU.
4. **My Mac / System:** the chip, its cores, memory and macOS version against System Information
   and About This Mac.
5. **Storage:** the startup disk's size and free space against Finder or Disk Utility. From
   3.1.2 its card names the Mac's own drive (Disk Utility → the drive's name, its connection and
   SMART status); an external drive plugged in gets a card of its own.
6. **Network:** Wi-Fi's traffic while the video plays. From 3.1.2 the list is the Mac's own:
   Wi-Fi (and Ethernet where it has one) as System Settings → Network names them, with the
   address, router and DNS servers System Settings → Network → Details shows. The network's
   name is left out (it needs Location access).
7. **Displays** (3.1.2): the built-in screen and any monitor with the names System Settings →
   Displays gives them, their resolution, refresh rate and where they sit in the arrangement.
8. **Fans** (a MacBook Pro or a desktop Mac): their speeds, plausibly low when cool. A MacBook Air
   has none, and shows none.
9. **Battery** (a MacBook): charge, cycles, and Devices → battery health against System
   Settings → Battery → Battery Health (Maximum Capacity).

## 3. The glass

1. **Settings → Appearance → Glass**: Frosted shows the video blurred through the window; drag the
   transparency from 0 % to 80 %: the text stays readable.
2. **Clear**: the video sharp behind; back to Frosted.
3. System Settings → Accessibility → Display → **Reduce transparency** on: Clokrix turns solid,
   and Appearance says why. Turn it off again.

## 4. The accent

1. Accent from **macOS**: change System Settings → Appearance → Accent colour, come back to
   Clokrix: it follows.
2. **The window behind**: macOS asks for Screen Recording. First choose not to: Appearance says
   Screen Recording is needed, and **Open Privacy & Security** opens the right page. Allow
   Clokrix there; macOS offers to reopen it.
3. With the video behind the window, the accent follows its colours within a second or two;
   with nothing colourful behind, it goes back to the colour picked after about 10 s.

## 5. The menu bar and login

1. Close the window: Clokrix keeps running in the menu bar; Show Clokrix brings it back.
2. **Settings → Startup and units → Start at login** on. Log out and in: Clokrix starts in the
   menu bar, its window hidden. Turn it off, log out and in: it does not start.

## 6. The Benchmark

1. **Benchmark → Quick**: the processor, graphics, memory and storage areas each get a score.
   The graphics area names the chip's GPU, with its GFLOPS, bandwidth and frame rate.
2. Quitting Clokrix during a run stops it.

## 7. Pro for Mac (once the checkout from 3.1 is deployed)

1. In the dashboard, **Give a key** with For: **Mac**, to yourself.
2. On the Mac, Settings → Clokrix Pro → Already have a key? → that key: Pro turns on.
3. A Windows key there is refused, saying it is for a PC; the Mac key on your PC is refused,
   saying it is for a Mac.
4. **Free this Mac**: Pro off; the key can be entered again.
5. **Buy Pro** (3.1.2): the checkout opens in your browser at the Mac's price. Close it without
   paying: nothing is charged, and Buy Pro opens it again.

## 8. After the release

1. The website's Mac page gives the disk image; it installs and opens as in §1.
2. When the next version is out, Settings → Updates installs it and Clokrix starts again as it.
   Signed with your certificate (`docs/signing.md`), Screen Recording stays allowed; signed ad
   hoc, macOS asks again.
