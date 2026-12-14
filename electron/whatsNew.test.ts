import { describe, expect, it, vi } from 'vitest';
vi.mock('./storage', () => ({ STORE_DIRECTORY: '' }));
vi.mock('electron-store', () => ({ default: class {} }));
import { classifyLaunch, WhatsNewState, type WhatsNewKey, type WhatsNewStore } from './whatsNew';

function fakeStore(initial: Partial<Record<WhatsNewKey, string>> = {}): {
  store: WhatsNewStore;
  data: Map<WhatsNewKey, string>;
} {
  const data = new Map<WhatsNewKey, string>(
    Object.entries(initial) as Array<[WhatsNewKey, string]>,
  );
  return {
    data,
    store: {
      get: (key) => data.get(key),
      set: (key, value) => { data.set(key, value); },
      delete: (key) => { data.delete(key); },
    },
  };
}

describe('classifyLaunch (AC-W2-1)', () => {
  it.each([
    [undefined, '0.2.4', false, 'fresh'],
    [undefined, '0.2.4', true, 'upgraded'],
    ['0.2.4', '0.2.4', true, 'same'],
    ['0.2.3', '0.2.4', true, 'upgraded'],
    ['0.3.0', '0.2.4', true, 'downgraded'],
    ['garbage', '0.2.4', true, 'upgraded'],
    ['0.2.3', '0.2.4', false, 'fresh'],
  ] as const)('(%s, %s, %s) -> %s', (lastSeen, current, onboardingCompleted, expected) => {
    expect(classifyLaunch(lastSeen, current, onboardingCompleted)).toBe(expected);
  });
});

describe('WhatsNewState (AC-W2-2)', () => {
  it('stamps lastSeenVersion on fresh install without pending modal', () => {
    const { store, data } = fakeStore();
    const state = new WhatsNewState(store, '1.1.3', false);
    expect(state.get()).toBeNull();
    expect(data.get('lastSeenVersion')).toBe('1.1.3');
  });

  it('returns pending version on upgrade and supports idempotent ack', () => {
    const { store, data } = fakeStore({ lastSeenVersion: '1.1.2' });
    const state = new WhatsNewState(store, '1.1.3', true);
    expect(state.get()).toEqual({ version: '1.1.3' });

    state.ack('1.1.2');
    expect(state.get()).toEqual({ version: '1.1.3' });

    state.ack('1.1.3');
    expect(state.get()).toBeNull();
    expect(data.get('lastSeenVersion')).toBe('1.1.3');

    state.ack('1.1.3');
    expect(state.get()).toBeNull();
  });

  it('consumes openAfterUpdateVersion once when matching and clears mismatches', () => {
    const { store, data } = fakeStore({ lastSeenVersion: '1.1.3' });
    const state = new WhatsNewState(store, '1.1.3', true);
    expect(state.takeOpenAfterUpdate()).toBe(false);

    state.markOpenAfterUpdate('1.1.3');
    expect(state.takeOpenAfterUpdate()).toBe(true);
    expect(state.takeOpenAfterUpdate()).toBe(false);
    expect(data.has('openAfterUpdateVersion')).toBe(false);

    state.markOpenAfterUpdate('1.1.2');
    expect(state.takeOpenAfterUpdate()).toBe(false);
    expect(data.has('openAfterUpdateVersion')).toBe(false);
  });
});
