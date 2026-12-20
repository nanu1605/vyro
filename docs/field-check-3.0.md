# Field check 3.0

What only a real PC, a real video and real Windows settings can show for 3.0:
- the glass over what is really behind the window, and the accent following a video;
- the stretchy selection under a real mouse, at a real refresh rate;
- the score's tips on your own PC, and each Windows setting changed and undone;
- the weekly report and the tour after a real update.

The tests cover the rest:
- the springs of the selection, the theme moves and the contrast at every transparency, the
  accent picker on constructed pictures, the score tips' points from the breakpoints;
- every Windows setting's refused values, read-back failures and undo record, and the
  service's allow-list; on Windows, CI reads every setting and changes none;
- every view, window and theme swept by axe in Chromium, with no sideways scrolling.

**Before you start:**
- 3.0 installed: an installed 2.6.6 updates to it from the website at its next check, or
  install `Clokrix_3.0.0_x64_en-US.msi` from the release.
- A YouTube video playing in a browser window, Clokrix's window over part of it.
- For §6, Windows Settings open beside Clokrix, to see each change land there too.

About an hour.

## 1. The tour

1. The first open after the update shows three glass cards before What's new: what moved and
   what's new. **Skip** ends it, and it does not show again at the next open.
2. What's new → **Take the tour** opens it again.

## 2. The glass and the transparency

1. **Settings → Appearance → Glass**: **Background transparency** is 50 %. The video shows
   through as moving colour; every text stays easy to read. Note how it looks to you.
2. Drag it to 0 % and to 80 %: the window follows as you drag. At 80 % the text is still
   readable over the video's brightest and darkest scenes.
3. **Clear**: no blur, the video sharp behind; the text keeps its own tint and stays readable.
   Back to **Frosted**.
4. Windows Settings → Personalisation → Colours → Transparency effects off: Clokrix's surfaces
   turn solid. Turn it back on.

## 3. The accent

1. **Accent**: the colour circle is always there. Pick a colour on it: it eases in across the
   sidebar, the buttons and the gauges.
2. **Windows accent colour**: Clokrix takes Windows' accent. Change it in Windows Settings →
   Personalisation → Colours, come back to Clokrix: it follows.
3. **Follow what's behind the window**, over the video: within a second or two the accent takes
   the colour glowing most in the video, and follows it without flashing. Pause on a grey or
   black scene: the accent keeps its colour about 10 s, then goes back to the one you picked.
   Minimise Clokrix for a minute: in Task Manager, its CPU is no higher than with the choice
   off.

## 4. The stretchy selection

1. The sidebar: click from the top item to the bottom one. The selection stretches over both,
   pulls in and settles with a small overshoot. Drag it with the mouse: it snaps to the
   nearest item.
2. **Settings → Phone and remote**: its tabs along the top do the same, sideways.
3. Windows Settings → Accessibility → Visual effects → Animation effects off: the selection
   moves without stretching. Turn it back on.

## 5. The views

1. **Settings**: each of the six tiles opens its window; those with parts show them along the
   top, one part at a time, a row per setting with its (i) for more.
2. **Gaming**: a card per game; one opens that game's window (profile, fans, overlay, graphics
   card, its sessions). Recent sessions shows 5; **All sessions** opens the rest, 25 a page.
3. **Benchmark → Runs on this PC**: a past run opens in its own window, growing from its row.
4. **Insights → How to raise your score**: compare the tips with your screenshot of
   2026-12-20 (free space on C: worth about +5, sustained clocks about +5, network about +1).
   Note what yours say.
5. **Health**: the summary strip, a card per part, and the timeline of events with its
   filters.

## 6. Windows settings, and their Undo

For each, change it in Clokrix, see it in Windows Settings, then **System → Changes Clokrix
made → Undo**, and see it go back there too. Note any that says "not kept".
1. **System**: Windows' power mode; the screen-off time plugged in; one startup app off (Task
   Manager → Startup apps shows it disabled), then on again.
2. **Gaming**: Game Mode. In a game's window, its graphics card (Windows Settings → System →
   Display → Graphics shows the same choice).
3. **Displays**: a lower refresh rate: "Keep these settings?" counts down 15 s; do nothing, and
   the old one comes back. Brightness, if your monitor allows DDC/CI.
4. **Network**: DNS to Cloudflare. It goes through the Clokrix Sensor Service, with no Windows
   prompt. `ipconfig /all` shows 1.1.1.1. Undo it. Flush DNS.
5. **Devices**: the speakers' volume and mute.
6. **Health → Restarts and updates**: the last restarts Windows did not plan, in plain words;
   Windows Update's restart, if one is waiting.
7. If System Protection is on (`SystemPropertiesProtection.exe`), **System Restore** lists a
   restore point "Before Clokrix changes Windows settings" from just before the DNS change.

## 7. The weekly report

1. **Insights → Weekly reports** shows the newest. On Monday at 10:00 (or at the first open
   after): one Windows notification and, with Pro and a phone that chose **Weekly report** in
   its Notifications, one push.
2. **Settings → Startup and units → Weekly report** off: none the next Monday.

## 8. The website

After the release and the website's deploy: the home page, Features and What's new open, in
light and dark (as the PC or phone is), on a PC and on a phone; Download gives 3.0.0.

## 9. Speed

With Clokrix on the Dashboard for 5 minutes, its CPU in the status bar stays near 2.6.6's.
Note both.
