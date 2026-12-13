import Store from 'electron-store';
import { STORE_DIRECTORY } from './storage';
import {
  defaultAppProfiles,
  deleteProfileFromList,
  migrateAppProfiles,
  sanitizeAppProfiles,
  upsertProfileInList,
  type AppProfile,
} from './activeWindow';

const profileStore = new Store<{ profiles?: unknown }>({
  cwd: STORE_DIRECTORY,
  name: 'app-profiles',
});

export function listAppProfiles(): AppProfile[] {
  if (!profileStore.has('profiles')) {
    const defaults = defaultAppProfiles();
    profileStore.set('profiles', defaults);
    return defaults;
  }
  const { profiles, migrated } = migrateAppProfiles(profileStore.get('profiles'));
  if (migrated) {
    profileStore.set('profiles', profiles);
  }
  return profiles;
}

export function setAppProfiles(input: unknown): AppProfile[] {
  const profiles = sanitizeAppProfiles(input);
  profileStore.set('profiles', profiles);
  return profiles;
}

export function upsertAppProfile(input: unknown): AppProfile[] {
  const next = upsertProfileInList(listAppProfiles(), input);
  profileStore.set('profiles', next);
  return next;
}

export function deleteAppProfile(processName: unknown): AppProfile[] {
  const next = deleteProfileFromList(listAppProfiles(), processName);
  profileStore.set('profiles', next);
  return next;
}
