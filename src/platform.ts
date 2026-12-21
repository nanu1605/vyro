// Which computer Clokrix runs on (3.1): Windows or a Mac. A Mac's WebView names the Mac in its
// user agent; the preview takes `?mac` to be one. Read once, at start.

export type Platform = 'windows' | 'mac';

function detect(): Platform {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('mac')) return 'mac';
  if (typeof navigator !== 'undefined' && /Macintosh|Mac OS X/.test(navigator.userAgent)) return 'mac';
  return 'windows';
}

export const platform: Platform = detect();
export const isMac = platform === 'mac';
/** What the computer is called in the page's words: "PC", or "Mac". */
export const computer = isMac ? 'Mac' : 'PC';
