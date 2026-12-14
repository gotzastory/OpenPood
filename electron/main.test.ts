import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventEmitter } from 'node:events';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { RUNTIME } from '../src/lib/runtimeConfig';

type TestWindow = EventEmitter & {
  options?: {
    frame?: boolean;
    minWidth?: number;
    minHeight?: number;
    resizable?: boolean;
    webPreferences?: { preload?: string; sandbox?: boolean; contextIsolation?: boolean; nodeIntegration?: boolean };
  };
  webContents: EventEmitter & {
    send: ReturnType<typeof vi.fn>;
    setWindowOpenHandler: ReturnType<typeof vi.fn>;
    getURL: ReturnType<typeof vi.fn>;
    undo: ReturnType<typeof vi.fn>;
    redo: ReturnType<typeof vi.fn>;
    cut: ReturnType<typeof vi.fn>;
    copy: ReturnType<typeof vi.fn>;
    paste: ReturnType<typeof vi.fn>;
    selectAll: ReturnType<typeof vi.fn>;
  };
  destroy: () => void;
  loadURL: ReturnType<typeof vi.fn>;
  isMinimized: ReturnType<typeof vi.fn>;
  isMaximized: ReturnType<typeof vi.fn>;
  minimize: ReturnType<typeof vi.fn>;
  maximize: ReturnType<typeof vi.fn>;
  unmaximize: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  restore: ReturnType<typeof vi.fn>;
  show: ReturnType<typeof vi.fn>;
  reload: ReturnType<typeof vi.fn>;
};
const mocks = vi.hoisted(() => ({
  windows: [] as TestWindow[], handlers: new Map<string, (...args: any[]) => any>(),
  listeners: new Map<string, (...args: any[]) => any>(), appEvents: new Map<string, (...args: any[]) => any>(),
  shortcuts: new Map<string, () => void>(),
  permissionRequest: undefined as ((webContents: object, permission: string, callback: (granted: boolean) => void, details: object) => void) | undefined,
  permissionCheck: undefined as ((webContents: object | null, permission: string, origin: string, details: object) => boolean) | undefined,
  settings: { apiKey: 'test-key', model: 'test-model', hotkey: 'Control+Space', rawDictateHotkey: '', translateHotkey: 'Control+Alt+T',
    launchAtStartup: false, onboardingCompleted: true, stripFillersEnabled: false, thaiMaiYamokEnabled: true, allowQuestionMark: true,
    aiPolishEnabled: false, polishCustomRules: '', apiBaseUrl: 'https://provider.test', saveHistory: true },
  foreground: vi.fn(), transcribe: vi.fn(), paste: vi.fn(), addHistory: vi.fn(), setSettings: vi.fn(),
}));

vi.mock('electron', async () => {
  const { EventEmitter } = await import('node:events');
  class BrowserWindow extends EventEmitter {
    static getAllWindows() { return mocks.windows; }
    webContents = Object.assign(new EventEmitter(), {
      send: vi.fn(),
      setWindowOpenHandler: vi.fn(),
      getURL: vi.fn(() => 'file:///app/index.html#/'),
      isDestroyed: () => this.destroyed,
      undo: vi.fn(),
      redo: vi.fn(),
      cut: vi.fn(),
      copy: vi.fn(),
      paste: vi.fn(),
      selectAll: vi.fn(),
    });
    private destroyed = false;
    options?: TestWindow['options'];
    constructor(options?: TestWindow['options']) { super(); this.options = options; mocks.windows.push(this as unknown as TestWindow); }
    setAlwaysOnTop() {} setVisibleOnAllWorkspaces() {} setIgnoreMouseEvents() {} setPosition() {} focus() {}
    loadURL = vi.fn(() => Promise.resolve());
    isMinimized = vi.fn(() => false);
    isMaximized = vi.fn(() => false);
    minimize = vi.fn();
    maximize = vi.fn();
    unmaximize = vi.fn();
    close = vi.fn(() => { this.destroy(); });
    restore = vi.fn(); show = vi.fn();
    reload = vi.fn();
    loadFile() { return Promise.resolve(); }
    isDestroyed() { return this.destroyed; }
    destroy() { this.destroyed = true; this.emit('closed'); }
  }
  class Tray extends EventEmitter { setToolTip() {} setContextMenu() {} }
  class Notification { static isSupported() { return false; } }
  return {
    BrowserWindow, Tray, Notification,
    app: {
      setAppUserModelId: vi.fn(), whenReady: () => Promise.resolve(), isPackaged: false,
      getVersion: () => 'test-version', quit: vi.fn(), getAppMetrics: () => [],
      on: (event: string, callback: (...args: any[]) => any) => mocks.appEvents.set(event, callback),
    },
    ipcMain: {
      handle: (event: string, callback: (...args: any[]) => any) => mocks.handlers.set(event, callback),
      on: (event: string, callback: (...args: any[]) => any) => mocks.listeners.set(event, callback),
    },
    globalShortcut: {
      unregisterAll: () => mocks.shortcuts.clear(),
      register: (key: string, callback: () => void) => { if (mocks.shortcuts.has(key)) return false; mocks.shortcuts.set(key, callback); return true; },
      unregister: (key: string) => mocks.shortcuts.delete(key), isRegistered: (key: string) => mocks.shortcuts.has(key),
    },
    dialog: { showErrorBox: vi.fn() }, Menu: { buildFromTemplate: vi.fn() },
    nativeImage: { createFromPath: () => ({ isEmpty: () => false, resize: () => ({}) }) },
    screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }), getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }), on: vi.fn() },
    session: { defaultSession: {
      setPermissionRequestHandler: (handler: typeof mocks.permissionRequest) => { mocks.permissionRequest = handler; },
      setPermissionCheckHandler: (handler: typeof mocks.permissionCheck) => { mocks.permissionCheck = handler; },
    } },
  };
});
vi.mock('electron-updater', () => ({ default: { autoUpdater: { on: vi.fn(), setFeedURL: vi.fn() } } }));
vi.mock('./config', () => ({
  getSettings: () => mocks.settings,
  getRendererSettings: () => ({ ...mocks.settings, apiKey: '', hasApiKey: true }),
  setSettings: mocks.setSettings.mockImplementation((partial: Partial<typeof mocks.settings>) => ({ ...mocks.settings, ...partial })),
}));
vi.mock('./transcribe', () => ({ transcribeAudio: mocks.transcribe, normalizeThaiSpacing: (text: string) => text, TranscriptionError: class extends Error {} }));
vi.mock('./winHost', () => ({ getForegroundWindow: mocks.foreground, warmWinHost: vi.fn(), disposeWinHost: vi.fn() }));
vi.mock('./pasteText', () => ({ pasteAtCursor: mocks.paste }));
vi.mock('./history', () => ({ addHistoryEntry: mocks.addHistory, listHistory: () => [], clearHistory: vi.fn(), deleteHistoryEntry: vi.fn(), historyStats: () => ({}), flushHistory: vi.fn().mockResolvedValue(undefined), warmHistory: vi.fn() }));
vi.mock('./appProfiles', () => ({ listAppProfiles: () => [], setAppProfiles: vi.fn(), upsertAppProfile: vi.fn(), deleteAppProfile: vi.fn() }));
vi.mock('./dictionary', () => ({ dictionaryPrompt: () => '', applyCorrections: (text: string) => text,
  listDictionaryWords: () => [], setDictionaryWords: vi.fn(), listCorrections: () => [], setCorrections: vi.fn() }));
vi.mock('./whatsNew', () => ({
  createWhatsNewState: () => ({
    get: () => null,
    ack: vi.fn(),
    markOpenAfterUpdate: vi.fn(),
    takeOpenAfterUpdate: () => false,
  }),
}));

const payload = (overrides: Record<string, unknown> = {}) => ({
  requestId: 'req-1',
  buffer: new ArrayBuffer(10),
  mimeType: 'audio/webm',
  durationMs: 1000,
  ...overrides,
});
function state(value: string, win = mocks.windows[0]) { mocks.listeners.get('recording:state')?.({ sender: win.webContents }, value); }
function startHotkey() { mocks.shortcuts.get('Control+Space')?.(); }
function run(overrides: Record<string, unknown> = {}) {
  return mocks.handlers.get('transcription:run')!({ sender: mocks.windows[0].webContents }, payload(overrides));
}

beforeEach(async () => {
  vi.resetModules(); vi.clearAllMocks();
  mocks.windows.length = 0; mocks.handlers.clear(); mocks.listeners.clear(); mocks.appEvents.clear(); mocks.shortcuts.clear();
  mocks.settings.saveHistory = true;
  mocks.foreground.mockResolvedValue({ hwnd: '123', processName: 'test' });
  mocks.transcribe.mockResolvedValue('transcript'); mocks.paste.mockResolvedValue({ pasted: true }); mocks.addHistory.mockResolvedValue({});
  await import('./main');
  await Promise.resolve();
  state('idle');
});
afterEach(() => { mocks.appEvents.get('will-quit')?.(); vi.useRealTimers(); });

describe('main dictation integration', () => {
  it('sandboxes both windows and allows only audio media for the widget and dashboard on the app page', async () => {
    expect(mocks.windows[0].options?.webPreferences).toMatchObject({ sandbox: true, contextIsolation: true, nodeIntegration: false });
    expect(mocks.windows[0].options?.webPreferences?.preload).toMatch(/preload\.cjs$/);
    const appUrl = `${pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist/index.html')).href}#/settings`;
    const audio = { mediaTypes: ['audio'], requestingUrl: appUrl };
    const grant = vi.fn();
    mocks.permissionRequest!(mocks.windows[0].webContents, 'media', grant, audio);
    expect(grant).toHaveBeenCalledWith(true);
    grant.mockClear();
    mocks.permissionRequest!(mocks.windows[0].webContents, 'media', grant, { mediaTypes: ['audio', 'video'], requestingUrl: appUrl });
    expect(grant).toHaveBeenCalledWith(false);
    grant.mockClear();
    mocks.permissionRequest!(mocks.windows[0].webContents, 'geolocation', grant, { requestingUrl: appUrl });
    expect(grant).toHaveBeenCalledWith(false);
    expect(mocks.permissionCheck!(null, 'media', '', { mediaType: 'audio', requestingUrl: appUrl })).toBe(false);
    expect(mocks.permissionCheck!(mocks.windows[0].webContents, 'media', '', { mediaType: 'audio', requestingUrl: appUrl })).toBe(true);
    expect(mocks.permissionCheck!(mocks.windows[0].webContents, 'media', '', { mediaType: 'video', requestingUrl: appUrl })).toBe(false);
    mocks.appEvents.get('second-instance')?.();
    await Promise.resolve();
    expect(mocks.windows[1].options?.webPreferences?.sandbox).toBe(true);
    grant.mockClear();
    mocks.permissionRequest!(mocks.windows[1].webContents, 'media', grant, audio);
    expect(grant).toHaveBeenCalledWith(true);
    grant.mockClear();
    mocks.permissionRequest!(mocks.windows[1].webContents, 'media', grant, { mediaTypes: ['audio'], requestingUrl: 'https://example.com/' });
    expect(grant).toHaveBeenCalledWith(false);
    grant.mockClear();
    mocks.permissionRequest!({}, 'media', grant, audio);
    expect(grant).toHaveBeenCalledWith(false);
    const navigation = { preventDefault: vi.fn() };
    mocks.windows[0].webContents.emit('will-navigate', navigation, 'https://example.com/phish');
    expect(navigation.preventDefault).toHaveBeenCalledOnce();
  });
  it('skips history when saving is turned off and still pastes', async () => {
    mocks.settings.saveHistory = false;
    startHotkey(); state('processing');
    expect(await run()).toMatchObject({ ok: true, pasted: true });
    expect(mocks.addHistory).not.toHaveBeenCalled();
    expect(mocks.paste).toHaveBeenCalledOnce();
  });
  it('loads the dashboard when tray navigation leaves onboarding and restores the window', async () => {
    mocks.appEvents.get('second-instance')?.();
    await Promise.resolve();
    const main = mocks.windows[1];
    main.webContents.getURL.mockReturnValue('file:///app/index.html#/onboarding');
    main.isMinimized.mockReturnValue(true);
    await mocks.handlers.get('app:open-main-window')!({ sender: main.webContents }, '/settings');
    expect(main.loadURL).toHaveBeenLastCalledWith(expect.stringContaining('#/settings'));
    expect(main.reload).toHaveBeenCalledOnce();
    expect(main.restore).toHaveBeenCalledOnce();
    expect(main.show).toHaveBeenCalled();
    expect(main.webContents.send).not.toHaveBeenCalledWith('nav:goto', '/settings');
  });
  it('keeps dashboard navigation in place without reloading its renderer', async () => {
    mocks.appEvents.get('second-instance')?.();
    await Promise.resolve();
    const main = mocks.windows[1];
    main.loadURL.mockClear();
    await mocks.handlers.get('app:open-main-window')!({ sender: main.webContents }, '/history');
    expect(main.loadURL).not.toHaveBeenCalled();
    expect(main.webContents.send).toHaveBeenCalledWith('nav:goto', '/history');
  });
  it('locks rapid starts and retains the original target when stopping', async () => {
    startHotkey(); startHotkey();
    expect(mocks.foreground).toHaveBeenCalledOnce();
    expect(mocks.windows[0].webContents.send).toHaveBeenCalledTimes(1);
    state('starting'); startHotkey();
    expect(mocks.foreground).toHaveBeenCalledOnce();
    state('recording'); startHotkey();
    expect(mocks.foreground).toHaveBeenCalledOnce();
    state('processing');
    await run();
    expect(mocks.paste).toHaveBeenCalledWith('transcript', { hwnd: '123', processName: 'test' }, expect.any(AbortSignal));
    expect(mocks.addHistory.mock.invocationCallOrder[0]).toBeLessThan(mocks.paste.mock.invocationCallOrder[0]);
  });
  it('does not retarget from a hotkey while processing', () => {
    state('processing'); startHotkey();
    expect(mocks.foreground).not.toHaveBeenCalled();
    expect(mocks.shortcuts.has('Escape')).toBe(true);
    state('idle');
    expect(mocks.shortcuts.has('Escape')).toBe(false);
  });
  it('passes unknown foreground through without a paste target', async () => {
    mocks.foreground.mockRejectedValue(new Error('host unavailable'));
    startHotkey(); state('processing');
    await run();
    expect(mocks.foreground).toHaveBeenCalledTimes(2);
    expect(mocks.paste).toHaveBeenCalledWith('transcript', null, expect.any(AbortSignal));
  });
  it('waits for a slow foreground host instead of dropping the HWND', async () => {
    mocks.foreground.mockImplementation(() => new Promise((resolve) => {
      setTimeout(() => resolve({ hwnd: '456', processName: 'notepad' }), 350);
    }));
    startHotkey(); state('processing');
    await run();
    expect(mocks.paste).toHaveBeenCalledWith('transcript', { hwnd: '456', processName: 'notepad' }, expect.any(AbortSignal));
  });
  it('retries after a cold host fails and uses the HWND from the restarted lookup', async () => {
    mocks.foreground
      .mockRejectedValueOnce(new Error('win host did not become ready'))
      .mockResolvedValueOnce({ hwnd: '789', processName: 'chrome' });
    startHotkey(); state('processing');
    await run();
    expect(mocks.foreground).toHaveBeenCalledTimes(2);
    expect(mocks.paste).toHaveBeenCalledWith('transcript', { hwnd: '789', processName: 'chrome' }, expect.any(AbortSignal));
  });
  it('cancels an active request and prevents late history/paste', async () => {
    mocks.transcribe.mockImplementation((_audio, _mime, _settings, _bias, signal: AbortSignal) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
    startHotkey(); state('processing');
    const result = run({ requestId: 'req-active' });
    await vi.waitFor(() => expect(mocks.transcribe).toHaveBeenCalledOnce());
    await mocks.handlers.get('transcription:cancel')!({ sender: mocks.windows[0].webContents }, 'req-active');
    expect(await result).toMatchObject({ ok: false, error: 'ยกเลิกการทำงานแล้ว' });
    expect(mocks.paste).not.toHaveBeenCalled(); expect(mocks.addHistory).not.toHaveBeenCalled();
  });
  it('aborts immediately when cancel arrives before transcription:run with the same requestId', async () => {
    startHotkey(); state('processing');
    await mocks.handlers.get('transcription:cancel')!({ sender: mocks.windows[0].webContents }, 'req-early');
    expect(await run({ requestId: 'req-early' })).toMatchObject({ ok: false, error: 'ยกเลิกการทำงานแล้ว' });
    expect(mocks.transcribe).not.toHaveBeenCalled();
    expect(mocks.addHistory).not.toHaveBeenCalled();
    expect(mocks.paste).not.toHaveBeenCalled();

    expect(await run({ requestId: 'req-next', mimeType: 'audio/wav' })).toMatchObject({ ok: true, pasted: true });
    expect(mocks.transcribe).toHaveBeenCalledWith(expect.any(Buffer), 'audio/wav', expect.anything(), '', expect.any(AbortSignal));
  });
  it('aborts on renderer crash and creates a replacement with fresh trusted identity', async () => {
    vi.useFakeTimers();
    const original = mocks.windows[0];
    original.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    expect(mocks.shortcuts.has('Escape')).toBe(false);
    await vi.advanceTimersByTimeAsync(RUNTIME.widgetRecoveryDelayMs);
    expect(mocks.windows).toHaveLength(2);
    await expect(mocks.handlers.get('transcription:run')!({ sender: original.webContents }, payload())).rejects.toThrow('unauthorized');
    state('idle', mocks.windows[1]);
    startHotkey();
    expect(mocks.windows[1].webContents.send).toHaveBeenCalled();
  });
  it('limits repeated renderer failures instead of restarting forever', async () => {
    vi.useFakeTimers();
    for (let attempt = 0; attempt <= RUNTIME.widgetRecoveryAttempts; attempt++) {
      mocks.windows.at(-1)!.webContents.emit('render-process-gone', {}, { reason: 'crashed' });
      await vi.advanceTimersByTimeAsync(RUNTIME.widgetRecoveryDelayMs);
    }
    expect(mocks.windows).toHaveLength(RUNTIME.widgetRecoveryAttempts + 1);
    startHotkey(); expect(mocks.foreground).not.toHaveBeenCalled();
  });
  it('aborts provider work when the widget crashes and never pastes afterwards', async () => {
    mocks.transcribe.mockImplementation((_audio, _mime, _settings, _bias, signal: AbortSignal) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
    startHotkey(); state('processing');
    const result = run();
    await vi.waitFor(() => expect(mocks.transcribe).toHaveBeenCalledOnce());
    mocks.windows[0].webContents.emit('render-process-gone', {}, { reason: 'crashed' });
    expect(await result).toMatchObject({ ok: false });
    expect(mocks.paste).not.toHaveBeenCalled();
  });
  it('blocks a second transcription while a first request is active', async () => {
    mocks.transcribe.mockImplementation((_audio, _mime, _settings, _bias, signal: AbortSignal) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
    const first = run();
    await vi.waitFor(() => expect(mocks.transcribe).toHaveBeenCalledOnce());
    expect(await run()).toMatchObject({ ok: false });
    await mocks.handlers.get('transcription:cancel')!({ sender: mocks.windows[0].webContents });
    await first;
    expect(mocks.transcribe).toHaveBeenCalledOnce();
  });
  it('rejects invalid duration/audio/requestId before making a provider request', async () => {
    for (const invalid of [
      { ...payload(), durationMs: Number.NaN },
      { ...payload(), durationMs: -1 },
      { ...payload(), mimeType: 'text/html' },
      { ...payload(), requestId: '' },
      { ...payload(), requestId: 'x'.repeat(65) },
    ]) {
      expect(await mocks.handlers.get('transcription:run')!({ sender: mocks.windows[0].webContents }, invalid)).toMatchObject({ ok: false });
    }
    expect(mocks.transcribe).not.toHaveBeenCalled();
  });
  it('still delivers text when history persistence fails', async () => {
    mocks.addHistory.mockRejectedValue(new Error('disk full'));
    startHotkey(); state('processing');
    expect(await run()).toMatchObject({ ok: true, pasted: true });
    expect(mocks.paste).toHaveBeenCalledOnce();
  });
  it('restores previous hotkeys and Escape when a saved accelerator conflicts', async () => {
    mocks.appEvents.get('second-instance')?.();
    await Promise.resolve();
    state('recording');
    expect(() => mocks.handlers.get('settings:set')!({ sender: mocks.windows[1].webContents }, { hotkey: 'Control+Alt+T' })).toThrow('ซ้ำกับโหมดอื่น');
    expect(mocks.setSettings).toHaveBeenLastCalledWith({ hotkey: 'Control+Space', rawDictateHotkey: '', translateHotkey: 'Control+Alt+T' });
    expect(mocks.shortcuts.has('Control+Space')).toBe(true);
    expect(mocks.shortcuts.has('Escape')).toBe(true);
  });
  it('rejects duplicate rawDictateHotkey and rolls back all hotkeys (AC-21)', async () => {
    mocks.appEvents.get('second-instance')?.();
    await Promise.resolve();
    expect(() => mocks.handlers.get('settings:set')!({ sender: mocks.windows[1].webContents }, { rawDictateHotkey: 'Control+Space' })).toThrow('ซ้ำกับโหมดอื่น');
    expect(mocks.setSettings).toHaveBeenLastCalledWith({ hotkey: 'Control+Space', rawDictateHotkey: '', translateHotkey: 'Control+Alt+T' });
  });
  it('creates a frameless resizable main window and exposes guarded window control IPC', async () => {
    mocks.appEvents.get('second-instance')?.();
    await Promise.resolve();
    const widget = mocks.windows[0];
    const main = mocks.windows[1];
    expect(main.options).toMatchObject({ frame: false, minWidth: 760, minHeight: 520, resizable: true });

    for (const channel of ['window:minimize', 'window:toggle-maximize', 'window:close', 'window:is-maximized']) {
      expect(() => mocks.handlers.get(channel)!({ sender: widget.webContents })).toThrow('unauthorized renderer');
    }

    mocks.handlers.get('window:minimize')!({ sender: main.webContents });
    expect(main.minimize).toHaveBeenCalledOnce();

    expect(mocks.handlers.get('window:is-maximized')!({ sender: main.webContents })).toBe(false);
    mocks.handlers.get('window:toggle-maximize')!({ sender: main.webContents });
    expect(main.maximize).toHaveBeenCalledOnce();

    main.isMaximized.mockReturnValue(true);
    expect(mocks.handlers.get('window:is-maximized')!({ sender: main.webContents })).toBe(true);
    mocks.handlers.get('window:toggle-maximize')!({ sender: main.webContents });
    expect(main.unmaximize).toHaveBeenCalledOnce();

    main.emit('maximize');
    expect(main.webContents.send).toHaveBeenCalledWith('window:maximized-changed', true);
    main.emit('unmaximize');
    expect(main.webContents.send).toHaveBeenCalledWith('window:maximized-changed', false);

    mocks.handlers.get('window:close')!({ sender: main.webContents });
    expect(main.close).toHaveBeenCalledOnce();
  });
  it('routes window:edit actions directly to main webContents and guards against widget', async () => {
    mocks.appEvents.get('second-instance')?.();
    await Promise.resolve();
    const widget = mocks.windows[0];
    const main = mocks.windows[1];

    expect(() => mocks.handlers.get('window:edit')!({ sender: widget.webContents }, 'copy')).toThrow('unauthorized renderer');

    for (const action of ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'] as const) {
      mocks.handlers.get('window:edit')!({ sender: main.webContents }, action);
      expect(main.webContents[action]).toHaveBeenCalledOnce();
    }
    expect(() => mocks.handlers.get('window:edit')!({ sender: main.webContents }, 'invalid')).not.toThrow();
  });

  it('guards whats-new:* IPC against widget renderer (AC-W2-3)', async () => {
    mocks.appEvents.get('second-instance')?.();
    await Promise.resolve();
    const widget = mocks.windows[0];
    const main = mocks.windows[1];

    expect(() => mocks.handlers.get('whats-new:get')!({ sender: widget.webContents })).toThrow('unauthorized renderer');
    expect(() => mocks.handlers.get('whats-new:ack')!({ sender: widget.webContents }, '1.1.3')).toThrow('unauthorized renderer');
    expect(() => mocks.handlers.get('whats-new:get')!({ sender: main.webContents })).not.toThrow();
    expect(() => mocks.handlers.get('whats-new:ack')!({ sender: main.webContents }, '')).toThrow('เลขเวอร์ชันไม่ถูกต้อง');
    expect(() => mocks.handlers.get('whats-new:ack')!({ sender: main.webContents }, '1.1.3')).not.toThrow();
  });
});
