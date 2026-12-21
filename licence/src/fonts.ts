// The website's display font (3.2): Chakra Petch, whose cut corners are the logo's, by the Chakra
// Petch Project Authors under the SIL Open Font License 1.1 (fonts/OFL.txt). The Latin files of
// @fontsource/chakra-petch 5.3.1, bundled as bytes and served from here: nothing comes from a font
// service. Each address carries a short hash of its bytes, as the screenshots' do (shots.ts).

import display from './fonts/chakra-petch-latin-700-italic.woff2';
import figures from './fonts/chakra-petch-latin-600-normal.woff2';
import { hash } from './shots';

const FONTS = { display, figures } as const;
export type FontName = keyof typeof FONTS;

/** Where a font is served. */
export function fontUrl(name: FontName): string {
  return `/fonts/${name}-${hash(FONTS[name])}.woff2`;
}

/** The font an address names, if it is one (its hash as now). */
export function fontAt(path: string): ArrayBuffer | null {
  const m = /^\/fonts\/([a-z]+)-[0-9a-f]{8}\.woff2$/.exec(path);
  if (!m || !Object.hasOwn(FONTS, m[1]!)) return null;
  const name = m[1] as FontName;
  return path === fontUrl(name) ? FONTS[name] : null;
}
