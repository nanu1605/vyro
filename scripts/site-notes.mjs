// The website's What's new (3.0): src/whatsnew.ts's notes, copied into licence/src/notes.ts so
// the Worker builds on its own. licence/test/site.test.ts fails when the two differ; run this
// after changing the app's notes:
//   node --experimental-strip-types scripts/site-notes.mjs
import { writeFileSync } from 'node:fs';

const { NOTES } = await import('../src/whatsnew.ts');
const plain = NOTES.map((r) => ({ version: r.version, items: r.items.map((i) => ({ title: i.title, text: i.text })) }));
const out = `// Generated from src/whatsnew.ts by scripts/site-notes.mjs: do not edit; run it again instead.

export interface SiteRelease {
  version: string;
  items: Array<{ title: string; text: string }>;
}

export const NOTES: SiteRelease[] = ${JSON.stringify(plain, null, 2)};
`;
writeFileSync(new URL('../licence/src/notes.ts', import.meta.url), out);
console.log(`${plain.length} versions`);
