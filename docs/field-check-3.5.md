# Field check 3.5: the sensor screen

What only a real PC with a second display can show for 3.5. The tests cover the rest: which display
is the one chosen, how the readings share its shape, and the page in both themes.

**Before you start:** the newest CI build from GitHub (Actions → CI → the newest run of
`claude/vyro-3.2` with a green Windows job → its artifact), or 3.5.0 once it is released, and a
second display of any size.

1. **Choose it:** Widgets → Sensor screen. Your displays are listed with their sizes. Choose the
   second one: the preview takes its shape.
2. **Show it on that display:** the readings fill that display, edge to edge, with no taskbar over
   them. Your mouse and keyboard stay where you were working.
3. **Displays with different scales** (Windows Settings → Display → Scale, such as 150% on one and
   100% on the other): it still fills the display exactly.
4. **Play a game:** its frame rate joins the time.
5. **From the tray:** close Clokrix's window. The readings go on changing.
6. **Unplug the display:** the readings go, and nothing appears over your main display. Plug it in
   again: they are back within a few seconds.
7. **Restart the PC** with "Start with Windows" on: they come back by themselves.
8. **Esc or a double click** on it turns it off.
