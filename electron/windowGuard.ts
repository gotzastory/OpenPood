export function isAppNavigationAllowed(target: string, appPage: URL, devServerUrl: string | undefined): boolean {
  let url: URL;
  try { url = new URL(target); }
  catch { return false; }
  if (url.username || url.password) return false;
  if (devServerUrl) {
    let devServer: URL;
    try { devServer = new URL(devServerUrl); }
    catch { return false; }
    return url.origin === devServer.origin;
  }
  return url.protocol === 'file:'
    && url.host === appPage.host
    && url.search === ''
    && decodeURIComponent(url.pathname) === decodeURIComponent(appPage.pathname);
}

/** Which of our windows made the request; null for any other webContents. */
export type AppWindowKind = 'widget' | 'dashboard' | null;

/**
 * The subset of Electron's permission details this policy reads.
 * Request handler: `mediaTypes` (MediaAccessPermissionRequest).
 * Check handler: `mediaType` ('video' | 'audio' | 'unknown').
 */
export interface MediaPermissionDetails {
  mediaTypes?: readonly string[];
  mediaType?: string;
}

/**
 * Deny-by-default permission policy for both app windows. Only microphone
 * ("media", audio only) is ever allowed, only for the widget or the dashboard
 * (Settings / Onboarding), and only while that window shows our own app page.
 * Camera, audio+video, screen capture and every other permission are denied.
 */
export function isAppMediaAllowed(
  permission: string,
  details: MediaPermissionDetails | null | undefined,
  windowKind: AppWindowKind,
  url: string,
  appPage: URL,
  devServerUrl: string | undefined,
): boolean {
  if (permission !== 'media') return false;
  if (windowKind !== 'widget' && windowKind !== 'dashboard') return false;
  if (!isAppNavigationAllowed(url, appPage, devServerUrl)) return false;
  if (details?.mediaTypes !== undefined) {
    // Permission request: must ask for audio and must not ask for video.
    return details.mediaTypes.includes('audio') && !details.mediaTypes.includes('video');
  }
  // Permission check: audio, or a check that does not name a type.
  const type = details?.mediaType ?? 'unknown';
  return type === 'audio' || type === 'unknown';
}
