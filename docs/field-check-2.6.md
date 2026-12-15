# Field check 2.6

What only a real PC, real RGB devices, a real phone and real games can show for 2.6:
- ambient lighting with your own devices, a game and a film;
- the phone wheel in Euro Truck Simulator 2, American Truck Simulator and SnowRunner, and its
  delay on your Wi-Fi;
- your own PC on the owner's dashboard.

The tests cover the rest:
- the colour picker, OpenRGB's protocol against a stand-in server, and the GPU's small picture
  on Windows' software renderer;
- the wheel's packets, letting go and the dead zone; the phone's steering arithmetic; the
  phone, the relay and a PC played by the companion example end to end, the wheel steering
  and letting go;
- the dashboard in workerd with Razorpay played by a stand-in, and in Chromium with virtual
  passkeys.

**Before you start:**
- Install the test build `clokrix-windows-<commit>` of the latest green CI run on
  `claude/vyro-2.0`.
- The website and the relay deployed from it ("deploy the licence", "deploy the relay"): the
  phone's Wheel tab comes from the relay.
- For §1: nothing to install first; Clokrix sets OpenRGB up (2.6.1). If OpenRGB is already on
  the PC, remove it in Windows' Apps to try that, or skip §1's step 1. Close the lighting in
  iCUE, Synapse, G HUB, Armoury Crate or SignalRGB; MSI Center's is §1's step 2 (2.6.2).
- For §2: a phone paired from anywhere, on the same Wi-Fi as the PC; Euro Truck Simulator 2,
  American Truck Simulator or SnowRunner (any you have).

About an hour.

## 1. Ambient lighting

On the owner's PC, steps 1 to 3 are not needed: its lights go through MSI Center (2026-12-10:
"go with MSI Center no openRGB needed"). They are for a PC whose lights OpenRGB drives.

1. **Set up OpenRGB** (2.6.1). **Lighting** in the sidebar; turn on "Light my devices with the
   screen's colour": "OpenRGB isn't on this PC" with **Set up OpenRGB**. Press it: Downloading
   (about 23 MB), then one Windows prompt for an administrator and a small progress bar, then
   "Starting OpenRGB…" for up to two minutes while it finds your devices. Note how long each
   took. In Services (`services.msc`), "OpenRGB" is Running, Automatic. Restart the PC: with
   Clokrix open and OpenRGB not opened by hand, the devices come back on their own.
2. **Another lighting program** (2.6.2), with MSI Center on the PC. With its services running,
   the Lighting view says "MSI Center's Mystic Light is running" and names them (note which).
   In Services (`services.msc`) set each to Manual and stop it, or remove Mystic Light in MSI
   Center's Features; restart the PC (Restart, not Shut down). The message is gone, and a
   colour set in OpenRGB itself changes the lights.
3. **Devices.** OpenRGB's devices are listed; those that cannot follow the screen say why. Pick
   your keyboard, mouse and any other device. RGB memory and boards are listed too (OpenRGB's
   service reaches them through PawnIO). A board header for fans or a strip (an MSI board's
   JRAINBOW1 and JRAINBOW2) says "no LEDs set, so its fans or strip stay dark" (2.6.3). Tick the
   board, type your fans' LED count in that header's box and press **Set**: within a moment it
   shows that many LEDs and the fans light in the screen's colour. In OpenRGB, the board's
   **Edit Zone** for that header shows the same count, and it stays after a restart. Change it
   there instead: Clokrix shows the new count within 10 s.
4. **Through MSI Center** (2.6.4), where OpenRGB's colours don't reach the fans. Turn lighting on:
   the Lighting view shows "Light your MSI lights through MSI Center" in numbered steps. Follow
   them:
   1. **MSI Center with Mystic Light:** a tick once MSI Center runs; if not, **Open MSI's page**
      opens MSI's MSI Center page in the browser. Install it with Mystic Light in its Features.
   2. **Fans on the case's own hub:** hold its LED button until they blink. In Mystic Light, a
      colour you pick lights them.
   3. **Set up MSI lighting:** press it; "Downloading MSI's lighting kit… (about 1 MB)", then a
      tick.
   4. **MSI Center answers:** a tick, with its lights named (note them).
   5. **Tick the lights your fans are on:** under Devices, "Through MSI Center", tick the headers
      it names (JARGB_V2_1 and JARGB_V2_2 on the owner's board). The fans follow the screen
      within a moment, and the steps fold into "Your MSI lights follow the screen". Mystic Light
      shows them in one colour.
   6. **Smooth** (2.6.5's second try): under "Your MSI lights follow the screen", note how many
      colours a second it says MSI Center takes (up to 30). A film with slow colour changes: the
      fans fade with it, without visible steps.
   7. **No freeze, every fan alike** (2.6.5's eighth and ninth tries): a film for 15 minutes or
      more. Every fan follows the screen, all in the same colour, and none stays on one colour
      or goes back to its Mystic Light effect while lighting is on. If one does, note for how
      long, whether the colour in the Lighting view still changes meanwhile, and what step 4
      says; service.log's "mystic light" lines from then say whether MSI Center refused or
      stalled ("Tried again", "takes colours again", "answers again after", "refused").
   8. **Colour balance** (2.6.5's tenth try): open a white picture full screen. Under Devices,
      open the Colour balance of the light the odd fans are on and lower the colour they show too
      much of, in steps of 5%, until they look like the others; each change shows within a
      second. Then a film: colours still match. Note the light and its balance; **Even again**
      puts it back.
   - Turn lighting off: within a few seconds the fans go back to your Mystic Light effect.
   - If a header can't be ticked, its row says what MSI Center offers for it: a screenshot of
     Devices is enough. If it says "MSI Center isn't answering", or a row says MSI Center
     refused its colour, note the words; `C:\ProgramData\Clokrix\service.log`'s "mystic light"
     lines say more.
5. **A Royal Kludge RK61** (2.6.5), wired, which OpenRGB doesn't list. Turn lighting on: under
   Devices, "By Clokrix itself", **Royal Kludge RK61** says "settles on a new one, which the
   keyboard fades to itself". If it is under "Not lit by Clokrix yet" instead, a screenshot of
   its USB ID is enough. Tick it:
   1. **Red is red:** open step 7's red picture full screen: within a moment the keys go red, as
      the fans do; then green and blue the same. The RK61 takes green first (2.6.5's seventh
      try; red first, its keys and the case differed, the owner, 2026-11-30). If they still
      differ, note which colour each shows.
   2. **Smooth** (2.6.5's sixth try: its Ambilight effect, which fades by itself; the owner,
      2026-11-30: "it stays red and fades smoothly to blue"): a film for a few minutes: the keys
      fade to each new scene's colour a moment after it starts, like the rainbow, with no
      blink; never more than one new colour a second. A still picture: the keys hold their
      colour. Note how long a fade takes, and whether the keys ever breathe or cycle on their
      own.
   3. **Typing:** type for a minute while the keys follow a film: no key is missed or late.
   4. **It keeps no colour** (reported on the owner's RK61 in its Steady effect, 2026-11-29, so
      the pace went from one colour every 2 seconds to up to 20 a second, then 3, then one per
      scene; in Ambilight too, 2026-11-30: "it came back in rainbow"): with the keys in the
      screen's colour, end
      Clokrix in Task Manager (Details, `clokrix.exe`, End task), then unplug the keyboard and
      plug it back: back in its rainbow. Start Clokrix again: with lighting on and the RK61
      ticked, it follows the screen again.
   5. **Back to its rainbow:** untick it: its rainbow within a moment. Tick it again, then turn
      lighting off: its rainbow again; and again after quitting Clokrix from the tray.
   6. **Sleep:** Clokrix sets the keyboard's own sleep to "never". Note whether its lights still
      go dark when it is idle, as before.
   - The app log (`%LOCALAPPDATA%\app.clokrix.monitor\logs`): its lines with `royal-258a-004a`
     say when the colour did not reach the keyboard, and why, and whether a colour took long to
     reach it ("a colour took … ms").
6. **Every keyboard and mouse.** Under Devices, "Not lit by Clokrix yet" lists the keyboards and
   mice Windows sees that nothing lights, each with its USB ID. Your mouse with no lights is not
   among them (OpenRGB lists its receiver). Note any device there that has lights.
7. **A still picture.** Open a mostly dark picture with one bright red sign (a search for
   "neon sign" will do), full screen: the devices go red within a moment. A grey document or the
   desktop with no colour: white (or Clokrix blue or off, as "When the screen has no colour"
   says).
8. **A film** (Speed: Smooth or Auto): the devices follow the scenes without flicker or
   flashing, even in a film's fast cuts or explosions.
9. **A game** (Speed: Auto): the devices follow quickly. Write down:
   - Clokrix's CPU use in Task Manager (Details, `clokrix.exe`), lighting on and then off;
   - the game's frame rate and its present mode (Clokrix's overlay, or PresentMon), lighting on
     and then off. They should be the same.
10. **HDR**, if your monitor has it: Windows' HDR on, the same picture and film: the colours are
   the same as without HDR, not washed out.
11. **A phone screen session** while lighting is on (the phone's Screen tab): the screen shows
   on the phone as before, and the devices keep following the screen. Stop it: lighting goes on.
12. **Off.** Turn lighting off: every device goes back to the effect it had before. Turn it on
   again and quit Clokrix from the tray: back to their effects again.
13. **Memory devices** (RGB RAM sticks), if you have them: their colour changes a little more
    slowly; the Dashboard's readings stay smooth.

## 2. The phone wheel

1. **Set up.** Settings → Remote → Wheel → **Set up the virtual controller**. One Windows
   prompt for an administrator; then "The virtual controller (ViGEmBus) is set up". Note
   whether Memory Integrity is on (Windows Security → Device security → Core isolation): it
   should install either way. If it asks for a restart, restart and look again.
2. **Allow the phone.** Settings → Remote → Phones: "No wheel" next to your phone turns into
   "Steers games". The phone's Wheel tab now offers **Start steering**.
3. **Start.** Tap Start steering, then hold the phone sideways like a steering wheel, its screen
   towards you. An Android phone goes full screen and sideways; on an iPhone the wheel is drawn
   sideways for the phone held with its top to the left (2.6.6), its bar and pedals clear of the
   clock and the home bar. Until the phone is sideways it says "Turn the phone sideways…
   to steer"; then level is straight on. The PC shows "… is steering games" with Stop, and a
   notification.
4. **Windows sees a controller.** Press Win+R, type `joy.cpl`: "Controller (XBOX 360 For
   Windows)" is listed. Its Properties: turning the phone moves the cross left and right; the
   right edge (throttle) and left edge (brake) move the Z axis; the buttons light up.
5. **The delay.** The phone's top line says "Round trip … ms". Write it down, on the same
   Wi-Fi as the PC; then with the PC on a cable and the phone on Wi-Fi, if you can.
6. **Euro Truck Simulator 2** (and American Truck Simulator): Options → Controls → choose the
   controller. Steering on the left stick, throttle on the right trigger, brake on the left
   trigger. In the game's controller settings, set the stick's dead zone to its least, or set
   Clokrix's "Make up for a game's dead zone" to match. Drive a few minutes:
   - Does the truck steer smoothly, with no jumps? Does a small turn of the phone steer a little?
   - "Full lock at" on the phone (before Start): try 60°, 90° and 120°; which feels right?
   - The pedals: press each harder by sliding your thumb up.
   - **Started first** (2.6.6): close the game and Stop steering. Settings → Remote → Wheel →
     Keep the controller plugged in: on. It says "Plugged in now", and `joy.cpl` lists the
     controller with no phone steering. Start the game, then Start steering on the phone: does
     the game see it in Options → Controls, and steer? Turn the setting off: `joy.cpl` lists
     nothing.
7. **SnowRunner:** the same, with its own controller settings. If the game reads the triggers as
   one, set Settings → Remote → Wheel → The pedals to "On the right stick".
8. **Letting go.** Driving with the throttle held, turn off the phone's Wi-Fi: within half a
   second the truck stops accelerating and the wheel goes back to the middle. Wi-Fi back on: the
   phone says the session ended; start again.
9. **Rumble** (Android): in a game that rumbles a controller, the phone vibrates.
10. **Stop.** Stop on the PC's banner: the phone says it ended. Start again, then Stop on the
    phone: the PC's banner goes.
11. **Not allowed.** Settings → Remote → Phones: "Steers games" back to "No wheel" while
    steering: the session ends at once, and the phone's Wheel tab says it may not steer.

## 3. The owner's dashboard

1. Sign in at the website's `/dashboard` with your passkey. Every key is listed; the tiles add
   up.
2. **Your PC on it.** On the PC with Clokrix 2.6 and a Pro key, Settings → Clokrix Pro shows Pro.
   On the dashboard, that key's PC shows the PC's name, processor, graphics card, Windows and
   Clokrix 2.6.0 (within a day of the update; at once for a key entered now).
3. **A name.** Buy a test key in Razorpay's Test mode: the checkout asks for a name before Pay.
   The dashboard shows that name, its email and phone.
4. **Cancel and restore** a test key on a second PC (or a virtual machine): Cancel, then on that
   PC set `checked` back a week (as in the 2.5 field check, §3 step 4) and restart Clokrix: it
   says "This key was cancelled by its seller" and the PC is Free. Restore it, do the same: Pro
   again.
5. **On the phone:** the dashboard on your phone's browser: the keys are cards, nothing runs
   past the side.

## 4. Dropdowns (2.6.5)

The owner, 2026-11-29: "The dropdown in the monitor select does not work, can't select second
monitor", and every other dropdown failed the same way. Clokrix now draws its own lists.

1. **Lighting**, How it follows the screen, **Monitor**: click it. The list opens under it and
   stays open. Pick Monitor 2: it says Monitor 2, and the lights follow what is on the second
   monitor within a moment ("The screen is read through …" stays).
2. **In a Settings window:** Settings, Gaming, "Games without their own settings": the list
   opens inside the window, and a click picks.
3. **With the keys:** Tab to a dropdown. Down opens it, the arrows move, Enter picks, Escape
   closes without picking, and a letter jumps to the option starting with it.
4. **A few more:** Cooling's "Fan settings for", the Dashboard's Layout, an alert's Sensor (a
   long list, in groups: it scrolls), and My PC's Model. Each opens, picks, and closes when you
   click elsewhere.

## Report

"Everything is working", or what differs. For §1, how long Set up OpenRGB took, the MSI
services named, how many colours a second MSI Center takes (step 4), whether the RK61's red was
red, its fades smooth and its typing unchanged (step 5), the CPU use and frame rates written
down; for §2, the round trips, which "Full lock at" felt right in each game, and anything a game
refused; for §3, a screenshot of anything that looks wrong (blur the buyers' details first); for
§4, any dropdown that did not open or pick.
