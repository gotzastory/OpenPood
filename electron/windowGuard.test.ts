import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isAppMediaAllowed, isAppNavigationAllowed, type AppWindowKind } from './windowGuard';

const appPage = pathToFileURL('/Program Files/OpenPood/dist/index.html');

describe('app navigation', () => {
  it('allows only the app file URL in production', () => {
    expect(isAppNavigationAllowed(appPage.href, appPage, undefined)).toBe(true);
    expect(isAppNavigationAllowed(`${appPage.href}#/settings`, appPage, undefined)).toBe(true);
    expect(isAppNavigationAllowed(`${appPage.href}?next=https://evil.test`, appPage, undefined)).toBe(false);
    expect(isAppNavigationAllowed(pathToFileURL('/tmp/other.html').href, appPage, undefined)).toBe(false);
    expect(isAppNavigationAllowed('https://example.com', appPage, undefined)).toBe(false);
    expect(isAppNavigationAllowed('javascript:alert(1)', appPage, undefined)).toBe(false);
    expect(isAppNavigationAllowed('not a url', appPage, undefined)).toBe(false);
  });

  it('allows the dev server origin and rejects other origins', () => {
    const dev = 'http://localhost:5173/';
    expect(isAppNavigationAllowed('http://localhost:5173/src/main.tsx', appPage, dev)).toBe(true);
    expect(isAppNavigationAllowed('http://localhost:5173#/settings', appPage, dev)).toBe(true);
    expect(isAppNavigationAllowed('http://127.0.0.1:5173/', appPage, dev)).toBe(false);
    expect(isAppNavigationAllowed('http://localhost:5174/', appPage, dev)).toBe(false);
    expect(isAppNavigationAllowed('https://example.com', appPage, dev)).toBe(false);
    expect(isAppNavigationAllowed('http://user:pass@localhost:5173/', appPage, dev)).toBe(false);
  });
});

describe('renderer media permission policy', () => {
  const app = `${appPage.href}#/settings`;
  const allow = (
    permission: string,
    details: Parameters<typeof isAppMediaAllowed>[1],
    kind: AppWindowKind,
    url = app,
    dev?: string,
  ) => isAppMediaAllowed(permission, details, kind, url, appPage, dev);

  it('T1: allows audio-only media for the dashboard on the app page', () => {
    expect(allow('media', { mediaTypes: ['audio'] }, 'dashboard')).toBe(true);
    expect(allow('media', { mediaTypes: ['audio'] }, 'dashboard', `${appPage.href}#/onboarding`)).toBe(true);
    expect(allow('media', { mediaType: 'audio' }, 'dashboard')).toBe(true);
    expect(allow('media', { mediaType: 'unknown' }, 'dashboard')).toBe(true);
    expect(allow('media', { mediaTypes: ['audio'] }, 'dashboard', 'http://localhost:5173/#/settings', 'http://localhost:5173/')).toBe(true);
  });

  it('T2: still allows audio for the widget', () => {
    expect(allow('media', { mediaTypes: ['audio'] }, 'widget', appPage.href)).toBe(true);
    expect(allow('media', { mediaType: 'audio' }, 'widget', appPage.href)).toBe(true);
  });

  it('T3: denies video and audio+video for every window', () => {
    for (const kind of ['widget', 'dashboard'] as const) {
      expect(allow('media', { mediaTypes: ['video'] }, kind)).toBe(false);
      expect(allow('media', { mediaTypes: ['audio', 'video'] }, kind)).toBe(false);
      expect(allow('media', { mediaTypes: [] }, kind)).toBe(false);
      expect(allow('media', { mediaType: 'video' }, kind)).toBe(false);
    }
  });

  it('T4: denies an unknown or missing webContents', () => {
    expect(allow('media', { mediaTypes: ['audio'] }, null)).toBe(false);
    expect(allow('media', { mediaType: 'audio' }, null)).toBe(false);
  });

  it('T5: denies a URL that is not the app page', () => {
    expect(allow('media', { mediaTypes: ['audio'] }, 'dashboard', 'https://example.com/')).toBe(false);
    expect(allow('media', { mediaTypes: ['audio'] }, 'widget', pathToFileURL('/tmp/other.html').href)).toBe(false);
    expect(allow('media', { mediaTypes: ['audio'] }, 'dashboard', '')).toBe(false);
    expect(allow('media', { mediaTypes: ['audio'] }, 'dashboard', 'http://127.0.0.1:5173/', 'http://localhost:5173/')).toBe(false);
  });

  it('T6: denies every other permission', () => {
    for (const permission of ['notifications', 'geolocation', 'display-capture', 'clipboard-read', 'openExternal']) {
      expect(allow(permission, { mediaTypes: ['audio'] }, 'dashboard')).toBe(false);
      expect(allow(permission, { mediaTypes: ['audio'] }, 'widget')).toBe(false);
    }
  });
});
