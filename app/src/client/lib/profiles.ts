import { BUILTIN_PROFILES, darkProfile, lightProfile, sanitizeProfile, type StyleProfile } from '@cantional/render';
import { effectiveTheme, settings } from './settings.svelte.ts';
import { store } from './store.svelte.ts';

/** Built-in profiles plus the user's own (synced in the personal library). */
export function allProfiles(): StyleProfile[] {
  const own = store.list<StyleProfile>(store.prefRoom, 'profile').map((e) => sanitizeProfile({ ...e.data, id: e.id }));
  return [...BUILTIN_PROFILES, ...own];
}

/** The profile chosen on this device; "auto" follows light/dark mode. */
export function currentProfile(): StyleProfile {
  const id = settings.profileId;
  if (id === 'auto') return effectiveTheme() === 'dark' ? darkProfile() : lightProfile();
  return allProfiles().find((p) => p.id === id) ?? (effectiveTheme() === 'dark' ? darkProfile() : lightProfile());
}
