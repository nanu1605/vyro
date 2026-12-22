# Field check 3.4: the game library

What only a real Windows PC with games on it can show for 3.4. The tests cover the rest: each
store's records in constructed files laid out as the store writes them, telling a game's program
from what came with it, and the page in both themes at desktop and phone width.

**Before you start:** the newest CI build from GitHub (Actions → CI → the newest run of
`claude/vyro-3.2` with a green Windows job → its artifact), or 3.4.0 once it is released.

## 1. The list

1. **Open Gaming → Your games.** Every game installed from Steam, Epic Games, GOG or Ubisoft Connect
   is there, with its store's name. Tell me of one that is missing, or of something listed that is
   no game.
2. **Covers:** Steam's games show their covers. The others show their letters.
3. **A game you have played with Clokrix open** has its own name now, with its frame rates and
   sessions as before, and is listed once.

## 2. Play

1. **Play** on one game from each store you use: its store opens and starts it.
2. While it runs, its card says Playing.

## 3. Tune and play

1. **On a game you have not played with Clokrix:** press Tune and play. The line above the list says
   how many changes it made, and the game starts. Its own graphics settings are as you left them.
2. **On a game marked Low FPS:** the same, and its own costliest settings are lower (for the games
   Clokrix knows: Unreal Engine games, Counter-Strike 2, GTA V, Red Dead Redemption 2).
3. **Open its card → Undo tuning**, with the game closed: everything is back.
