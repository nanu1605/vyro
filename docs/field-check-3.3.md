# Field check 3.3: bloatware, tuning a game, hidden slowdowns

What only a real Windows PC can show for 3.3. The tests cover the rest: the list itself and what
it must never offer, matching it against a PC, the games' settings files in their own layout, the
page in both themes at desktop and phone width. In CI, Windows is read and never changed.

**Before you start:** the newest CI build from GitHub (Actions → CI → the newest run of
`claude/vyro-3.2` with a green Windows job → its artifact), or 3.3.0 once it is released.

## 1. Bloatware

1. **The count:** open Bloatware. Compare what is under "Running now" with Task Manager: each one's
   processes are there. Tell me of an extra on your PC that is missing, or one you would not call
   bloatware.
2. **Stop a service:** choose Windows telemetry, press Stop, then "Stop them". In Services
   (`services.msc`), "Connected User Experiences and Telemetry" is stopped and Disabled.
3. **Undo it:** System → Changes Clokrix made → Undo on that line. The service is Automatic and runs
   again.
4. **Stop an app** that starts with Windows (Phone Link, Teams): it closes, and Task Manager →
   Startup apps shows it Disabled. After a restart it does not come back.
5. **Remove an app** you do not want (Solitaire, News): it leaves the Start menu. The Microsoft
   Store can install it again.
6. **Remove one with its own uninstaller** (McAfee, if the PC has it): its uninstaller opens. After
   finishing there, coming back to Clokrix shows it gone.
7. **Health** says how many run, with a button to Bloatware.

## 2. Tuning a game

1. **Play a game for 5 minutes or more** with Clokrix open, then open it in Gaming → Your games.
   "Runs at … FPS" matches the overlay's average. Set your goal.
2. **With a goal over what it reaches:** the card says "Low FPS", and after the next session a
   Windows notification says so, once a day at most.
3. **Press Tune this game** with the game closed. Start it and look at its graphics menu: each
   setting listed under the button now shows the lower value, and nothing else changed.
   - Unreal Engine games, Counter-Strike 2, GTA V and Red Dead Redemption 2 have this part. For any
     other game the button changes Windows' side only, and the list says what to change in its menu.
   - A game with anti-cheat has that part unticked, with why.
4. **Press it while the game runs:** it says to close the game once. After closing it, the game's
   menu shows the lower settings.
5. **Best performance while you play:** with the game running, Windows Settings → System → Power
   shows Best performance. After closing it, your own mode is back.
6. **Play again for 5 minutes:** the game's window shows before → after, in FPS.
7. **Undo tuning**, with the game closed: its menu shows the old settings.

## 3. Hidden slowdowns

1. **Gaming → Hidden slowdowns:** compare each with the PC. Memory's set speed is in Task Manager →
   Performance → Memory; the rated one is printed on the stick or its box.
2. **If it says "None found":** set the display to 60 Hz in Windows Settings and open Gaming again.
   It is listed, and Open Displays puts it right.
