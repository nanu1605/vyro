# Field check 3.6: game clips

What only a real PC with a graphics card and a game can show for 3.6. GitHub's machines have no
graphics card with a video encoder, so **the graphics card's way has never run yet**: there the
tests cover the processor's way, the file (Windows' own reader opens it) and the page.

**Before you start:** the newest CI build from GitHub (Actions → CI → the newest run of
`claude/vyro-3.2` with a green Windows job → its artifact), or 3.6.0 once it is released.

1. **Turn it on:** Gaming → Game clips. It says "Ready. It begins with the next game you play."
2. **Play a game.** Switch to Clokrix for a moment (Alt+Tab): the card says the game is not in
   front. In the log (Settings → General → Diagnostics' report has it), a line beginning `clips:`
   names your card's encoder, such as `clips: 1920x1080 at 60 with NVIDIA H.264 Encoder MFT`. If it
   says `with the processor` instead (with or without `after the graphics card`), the lines before
   say why: send me those lines.
3. **Press Alt+F8 in the game.** Windows' own sound tells you it worked. In Gaming, the clip shows
   with its picture, its length and its size.
4. **Watch it:** the picture is smooth and sharp, the colours are the game's, and the sound is in
   time with the picture (a shot or a jump is the easiest to judge).
5. **The frame rate:** compare the FPS with clips on and off in the same place. It should differ by
   a few at most.
6. **What it must not hold:** press Alt+Tab to your desktop for ten seconds, go back, play a little
   and save. The clip goes from the game to the game: nothing of the desktop is in it.
7. **In a window:** run a game in a window and save. Only the game's window is in the clip.
8. **HDR**, if your display has it: the clip's colours are normal, neither washed out nor dark.
9. **Ambient lighting on at the same time:** the lights go on following the game while it records.
10. **Close the game:** in Task Manager the second Clokrix process is gone.
11. **Copy** a clip and paste it into a chat. **Delete** one: it is in the Recycle Bin.
