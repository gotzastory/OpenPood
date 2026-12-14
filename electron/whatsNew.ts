import Store from 'electron-store';
import { STORE_DIRECTORY } from './storage';

export type Launch = 'fresh' | 'same' | 'upgraded' | 'downgraded';

export type WhatsNewKey = 'lastSeenVersion' | 'openAfterUpdateVersion';

export type WhatsNewStore = {
  get(key: WhatsNewKey): string | undefined;
  set(key: WhatsNewKey, value: string): void;
  delete(key: WhatsNewKey): void;
};

type WhatsNewPersisted = Partial<Record<WhatsNewKey, string>>;

function parseSemver(raw: string): [number, number, number] | null {
  const cleaned = raw.trim().replace(/^v/i, '');
  const parts = cleaned.split('.');
  if (parts.length !== 3) return null;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : Number.NaN));
  if (nums.some((n) => !Number.isSafeInteger(n) || n < 0)) return null;
  return [nums[0], nums[1], nums[2]];
}

export function classifyLaunch(
  lastSeen: string | undefined,
  current: string,
  onboardingCompleted: boolean,
): Launch {
  if (!onboardingCompleted) return 'fresh';
  if (lastSeen === undefined || lastSeen === '') return 'upgraded';
  if (lastSeen === current) return 'same';
  const prev = parseSemver(lastSeen);
  const curr = parseSemver(current);
  if (!prev || !curr) return 'upgraded';
  for (let i = 0; i < 3; i += 1) {
    if (curr[i] > prev[i]) return 'upgraded';
    if (curr[i] < prev[i]) return 'downgraded';
  }
  return 'same';
}

export class WhatsNewState {
  private readonly store: WhatsNewStore;
  private readonly current: string;
  private pendingVersion: string | null = null;

  constructor(store: WhatsNewStore, current: string, onboardingCompleted: boolean) {
    this.store = store;
    this.current = current;
    const launch = classifyLaunch(store.get('lastSeenVersion'), current, onboardingCompleted);
    if (launch === 'fresh' || launch === 'downgraded') {
      store.set('lastSeenVersion', current);
    } else if (launch === 'upgraded') {
      this.pendingVersion = current;
    }
  }

  get(): { version: string } | null {
    return this.pendingVersion ? { version: this.pendingVersion } : null;
  }

  ack(version: string): void {
    if (this.pendingVersion !== version) return;
    this.pendingVersion = null;
    this.store.set('lastSeenVersion', version);
  }

  markOpenAfterUpdate(version: string): void {
    this.store.set('openAfterUpdateVersion', version);
  }

  takeOpenAfterUpdate(): boolean {
    const marker = this.store.get('openAfterUpdateVersion');
    if (marker === undefined) return false;
    this.store.delete('openAfterUpdateVersion');
    return marker === this.current;
  }
}

export function createWhatsNewState(current: string, onboardingCompleted: boolean): WhatsNewState {
  const store = new Store<WhatsNewPersisted>({ name: 'whats-new', cwd: STORE_DIRECTORY });
  return new WhatsNewState(store, current, onboardingCompleted);
}
