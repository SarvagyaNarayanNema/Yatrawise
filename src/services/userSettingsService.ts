export interface UserAudioSettings {
  /** Subtle mechanical thermal printer sounds — strictly muted by default */
  thermalPrinterSoundEnabled: boolean;
  /** Subtle master volume multiplier between 0.1 and 1.0 (default 0.45) */
  thermalPrinterVolume: number;
}

export const USER_SETTINGS_STORAGE_KEY = 'yatra_wise_user_settings_v1';
const SETTINGS_EVENT_NAME = 'yw-user-settings-changed';

export const DEFAULT_USER_SETTINGS: Readonly<UserAudioSettings> = Object.freeze({
  thermalPrinterSoundEnabled: false,
  thermalPrinterVolume: 0.45,
});

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function clampPrinterVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_USER_SETTINGS.thermalPrinterVolume;
  return Math.round(Math.min(1, Math.max(0.1, value)) * 100) / 100;
}

export function normalizeUserSettings(raw: unknown): UserAudioSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_USER_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    thermalPrinterSoundEnabled:
      typeof obj.thermalPrinterSoundEnabled === 'boolean'
        ? obj.thermalPrinterSoundEnabled
        : DEFAULT_USER_SETTINGS.thermalPrinterSoundEnabled,
    thermalPrinterVolume:
      typeof obj.thermalPrinterVolume === 'number'
        ? clampPrinterVolume(obj.thermalPrinterVolume)
        : DEFAULT_USER_SETTINGS.thermalPrinterVolume,
  };
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadUserSettings(storage?: StorageLike | null): UserAudioSettings {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return { ...DEFAULT_USER_SETTINGS };
  try {
    const serialized = target.getItem(USER_SETTINGS_STORAGE_KEY);
    if (!serialized) return { ...DEFAULT_USER_SETTINGS };
    return normalizeUserSettings(JSON.parse(serialized));
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function saveUserSettings(
  next: Partial<UserAudioSettings>,
  storage?: StorageLike | null
): UserAudioSettings {
  const current = loadUserSettings(storage);
  const merged = normalizeUserSettings({ ...current, ...next });
  const target = storage === undefined ? getDefaultStorage() : storage;

  if (target) {
    try {
      target.setItem(USER_SETTINGS_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // Ignore storage quota or private-mode restrictions
    }
  }

  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent<UserAudioSettings>(SETTINGS_EVENT_NAME, { detail: merged }));
  }

  return merged;
}

export function subscribeUserSettings(
  listener: (settings: UserAudioSettings) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleCustom = (event: Event) => {
    const custom = event as CustomEvent<UserAudioSettings>;
    listener(normalizeUserSettings(custom.detail));
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === USER_SETTINGS_STORAGE_KEY) {
      listener(loadUserSettings());
    }
  };

  window.addEventListener(SETTINGS_EVENT_NAME, handleCustom);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(SETTINGS_EVENT_NAME, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}
