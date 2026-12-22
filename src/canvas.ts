// Canvases and the graphics process. When it restarts (a driver reset, the PC waking, memory
// running out), every canvas on the page loses what was drawn and comes back empty; the browser
// says so with `contextrestored`, and nothing else redraws it.

/** Draws `canvas` again once it is back after the graphics process restarted. Returns a stop. */
export function onRestored(canvas: EventTarget, draw: () => void): () => void {
  canvas.addEventListener('contextrestored', draw);
  return () => canvas.removeEventListener('contextrestored', draw);
}
