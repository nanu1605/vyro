import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('which computer the page runs on (3.1)', () => {
  it('is Windows unless told otherwise', async () => {
    vi.resetModules();
    const p = await import('./platform');
    expect([p.platform, p.isMac, p.computer]).toEqual(['windows', false, 'PC']);
    const nav = await import('./nav');
    expect(nav.VIEWS.map((v) => v.id)).toContain('gpu');
  });

  it('is a Mac by the WebView\u2019s user agent or ?mac, without the Windows-only views', async () => {
    vi.stubGlobal('location', { search: '?mac' });
    vi.resetModules();
    const nav = await import('./nav');
    const ids = nav.VIEWS.map((v) => v.id);
    for (const id of nav.WINDOWS_ONLY) expect(ids).not.toContain(id);
    expect(ids).toContain('benchmark');
    expect(nav.view('mypc').label).toBe('My Mac');
    expect(nav.GROUPS.find((g) => g.id === 'pc')?.label).toBe('This Mac');
    expect(nav.isTab('gaming')).toBe(false);
    vi.stubGlobal('location', { search: '' });
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15' });
    vi.resetModules();
    expect((await import('./platform')).isMac).toBe(true);
  });
});
