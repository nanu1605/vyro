# Field check 3.2: macOS settings in Clokrix

What only a real Mac can show for 3.2:
- macOS's password window, and each change it lets through;
- macOS's messages before Clokrix controls System Events and Finder;
- each change seen in System Settings, and each Undo putting it back.

The tests cover the rest: the parsers on answers in each command's own layout, the quoting, the
checks, and the page as a Mac in both themes at desktop and phone width. On GitHub's Mac, CI reads
every card. Nothing there asks for the password or a permission: no one is at that Mac to answer.

**Before you start:** the newest CI build's disk image from GitHub (Actions → CI → the newest run of
`claude/vyro-3.2` with a green Mac job → its artifact), or 3.2.0 from the website's Mac page once it
is released. Keep System Settings open beside Clokrix to compare.

## 1. System

1. **Battery** (Energy on a desktop Mac):
   - Turn Low Power Mode on for battery. macOS's password window opens, saying Clokrix needs an
     administrator's password. Give it: System Settings → Battery shows Low Power Mode "Only on
     Battery".
   - Change "Turn the display off after" on battery to 5 minutes. macOS doesn't ask again for a
     few minutes. System Settings → Lock Screen shows 5 minutes.
   - Change one again and press Cancel in the password window: the card says "Not changed: you
     cancelled macOS's password window." and nothing moves.
2. **Changes Clokrix made:** both changes are listed, "as administrator". Undo each: macOS asks for
   the password, and System Settings shows the old values.
3. **Open at Login:**
   - Press "Show them". macOS asks whether Clokrix may control System Events: allow it. (If it never
     asks and the card says macOS did not let Clokrix, send me that: it is the one thing no test can
     show.) The list matches System Settings → General → Login Items → Open at Login.
   - Turn one app off: it leaves System Settings' list. Undo puts it back.
   - Under "Allowed in the background", turn an agent off. After logging out and in, it doesn't
     run. Turn it back on.
   - Quit and reopen Clokrix: the apps are listed without pressing "Show them". After an update,
     "Show them" is back, and macOS asks again.
4. **macOS appearance:** Dark, then Light. All of macOS changes. If Auto was on, the card says so
   first.

## 2. Displays

1. **Display settings:** the sizes read "Looks like 1512 × 982" as System Settings → Displays
   names them. Pick another and Apply: the screen changes, and "Keep this display mode?" counts
   down. Let it run out: the old mode comes back.
2. With a monitor plugged in: "Make this the main display". The menu bar moves to it, and System
   Settings → Displays → Arrange shows the same. Make the built-in one main again.

## 3. Devices

1. **Volume:** each output and input is listed with its volume, as System Settings → Sound shows
   them. Move a slider: macOS's own volume moves. Mute, then unmute.
2. With AirPods or headphones connected: "Make default". Sound plays there, and System Settings →
   Sound → Output shows it chosen. Undo puts the speakers back.

## 4. Network

1. **Wi-Fi:** turn it off, then on. The menu bar's Wi-Fi icon follows.
2. **Bluetooth:** "Change in System Settings…" opens Bluetooth's page.
3. **DNS:** set Wi-Fi to Cloudflare. The password window opens. System Settings → Network → Wi-Fi
   → Details → DNS shows 1.1.1.1 and 1.0.0.1. Set it back to Automatic.
4. **Flush DNS:** the password window, then "macOS forgot the names it had looked up."

## 5. Storage

1. **Trash:** put a file in the Trash, then press "Count it". macOS asks whether Clokrix may
   control Finder: allow it. The count matches Finder's. Press "Empty…", then "Empty it": the
   Trash is empty.
2. **Your temporary files:** Clear: it says how much was freed.
3. **Biggest folders:** "Look through your home folder". macOS may ask once each before Clokrix
   looks in Desktop, Documents and Downloads. The sizes match Finder → Get Info roughly.

## 6. Health

1. **Restarts and updates:** restart the Mac, then open this part again: "Restarted" at that time.
2. "Look for updates": after a while, the same list System Settings → General → Software Update
   gives.

## 7. On the PC

The same version on Windows, for what you reported in 3.1.2:

1. Settings → Gaming and overlay: "Profile" is highlighted, whole, and its word is bright. Choose
   Games, then Overlay: the highlight slides to each. The same in Appearance, under "The accent
   follows" and "Behind the window".
2. No strip down the window's right edge, in any view. In a long view (System) the scroll bar is
   thin and at the very edge.
3. Every view, at your usual size and in a narrow window: nothing moves sideways, with the wheel
   tilted or two fingers on a touchpad either. Long names wrap.
4. Settings: the search field is in the middle, over the tiles.

5. (3.2.1) Bring Claude, maximised, to the front for a few seconds, then go back to Clokrix. The
   Dashboard has no "Game FPS" tile, every card is there, and the Gaming tab names no game.
6. (3.2.1) The dials: with the Dashboard open, press Win + Ctrl + Shift + B. Windows restarts the
   graphics driver: the screen goes black for a moment and beeps. Both dials still have their
   scale, 0 to 100, and My PC still shows its model.
7. (3.2.1) Start a game, full screen or borderless, then look at the Dashboard: "Game FPS" is
   there, and the cards reach the live panel with no empty strip beside them.

## 8. What to send back

For each step: done as written, or what happened instead (a screenshot of the card helps). Also
send the words of macOS's two permission messages and of its password window. The website's Mac
page can then show them.
