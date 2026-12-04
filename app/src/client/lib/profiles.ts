import { BUILTIN_PROFILES, darkProfile, lightProfile, printProfile, sanitizeProfile, type StyleProfile } from '@cantional/render';
import { settings } from './settings.svelte.ts';
import { store } from './store.svelte.ts';
import { accentColor, isDark } from './theme.svelte.ts';

/** Built-in profiles plus the user's own (synced in the personal library). */
export function allProfiles(): StyleProfile[] {
  const own = store.list<StyleProfile>(store.prefRoom, 'profile').map((e) => sanitizeProfile({ ...e.data, id: e.id }));
  return [...BUILTIN_PROFILES, ...own];
}

/** Light or dark chart in the interface's accent colour. */
function autoProfile(): StyleProfile {
  const p = isDark() ? darkProfile() : lightProfile();
  const accent = accentColor();
  p.chord.color = accent;
  p.sections.chorus.accent = accent;
  return p;
}

/** The profile chosen on this device; "auto" follows light/dark mode and the accent colour. */
export function currentProfile(): StyleProfile {
  const id = settings.profileId;
  if (id === 'auto') return autoProfile();
  return allProfiles().find((p) => p.id === id) ?? autoProfile();
}

/**
 * The profile for paper and PDF: the one chosen for printing (the built-in "Print" unless changed),
 * without its page padding, because on paper the margin of the sheet is the padding.
 */
export function paperProfile(): StyleProfile {
  const p = allProfiles().find((x) => x.id === settings.printProfileId) ?? printProfile();
  return { ...p, page: { ...p.page, padding: 0 } };
}
