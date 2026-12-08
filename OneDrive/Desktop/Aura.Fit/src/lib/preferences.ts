import type { UserPreferences } from '@/types/workout';

const PREFERENCES_KEY = 'aura_fit_preferences_v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  unitSystem: 'metric',
  preferredCameraId: null,
  mirrorCamera: true,
  showSkeletonOverlay: true,
  audioCuesEnabled: false,
  minConfidenceThreshold: 0.55,
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / private browsing errors
  }
}
