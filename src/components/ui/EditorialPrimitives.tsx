import type { User } from 'firebase/auth';
import { Compass, LogOut, MapPin, Play, ShieldCheck, SlidersHorizontal, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  REAL_EDITORIAL_PHOTOS,
  getRealDestinationPhotoUrl,
  isWikimediaImageUrl,
  toMediaProxyUrl,
} from '../../data/realPlacePhotos';
import { playPrinterSequencePreview } from '../../services/printerSoundService';
import {
  UserAudioSettings,
  loadUserSettings,
  saveUserSettings,
  subscribeUserSettings,
} from '../../services/userSettingsService';
import { Destination, IndiaRegion } from '../../types/travel';

export const EDITORIAL_PHOTOS = REAL_EDITORIAL_PHOTOS;

export const REGION_FEATURE_PHOTO: Record<IndiaRegion, string> = {
  'North India': EDITORIAL_PHOTOS.jaipur,
  'South India': EDITORIAL_PHOTOS.alappuzha,
  'East India': EDITORIAL_PHOTOS.darjeeling,
  'West India': EDITORIAL_PHOTOS.panaji,
  'Central India': EDITORIAL_PHOTOS.pachmarhi,
  'Northeast India': EDITORIAL_PHOTOS.meghalayaHills,
  'Union Territories': EDITORIAL_PHOTOS.ladakhValley,
};

const RESOLVED_CUSTOM_PHOTO_CACHE = new Map<string, string>();

/**
 * Verified real-world place photograph component.
 * Routes Wikimedia Commons URLs through the cached server-side proxy to avoid
 * client-side rate limits, automatically falling back to the direct Wikimedia
 * URL if the proxy is ever unavailable, and resetting state whenever `src` changes.
 */
export function VerifiedPlaceImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  priority = false,
  onFatalError,
}: {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
  onFatalError?: () => void;
}) {
  const isWiki = isWikimediaImageUrl(src);
  const [stage, setStage] = useState<'proxy' | 'direct' | 'failed'>(isWiki ? 'proxy' : 'direct');

  useEffect(() => {
    setStage(isWikimediaImageUrl(src) ? 'proxy' : 'direct');
  }, [src]);

  if (!src || stage === 'failed') {
    return null;
  }

  const effectiveSrc = stage === 'proxy' ? toMediaProxyUrl(src) : src;

  return (
    <img
      src={effectiveSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      decoding="async"
      loading={priority ? 'eager' : 'lazy'}
      onError={() => {
        if (stage === 'proxy') {
          setStage('direct');
        } else {
          setStage('failed');
          onFatalError?.();
        }
      }}
      className={className}
    />
  );
}

/**
 * Resilient destination visual frame.
 * - Renders verified real-world Wikimedia Commons photography for all 108 destinations.
 * - Automatically resolves real Wikipedia/Wikimedia photography via `/api/media/resolve`
 *   for any dynamically added custom destinations.
 */
export function DestinationPhoto({
  destination,
  className = 'aspect-[16/10] w-full',
  imgClassName = 'w-full h-full object-cover',
  priority = false,
}: {
  destination: Destination;
  className?: string;
  imgClassName?: string;
  priority?: boolean;
}) {
  const initialUrl =
    destination.heroImage ||
    getRealDestinationPhotoUrl(destination.id) ||
    RESOLVED_CUSTOM_PHOTO_CACHE.get(destination.id) ||
    '';

  const [resolvedUrl, setResolvedUrl] = useState<string>(initialUrl);
  const [errored, setErrored] = useState(false);
  const [resolving, setResolving] = useState(!initialUrl);

  useEffect(() => {
    const nextUrl =
      destination.heroImage ||
      getRealDestinationPhotoUrl(destination.id) ||
      RESOLVED_CUSTOM_PHOTO_CACHE.get(destination.id) ||
      '';
    setResolvedUrl(nextUrl);
    setErrored(false);

    if (nextUrl) {
      setResolving(false);
      return;
    }

    setResolving(true);
    const controller = new AbortController();
    const params = new URLSearchParams({
      q: destination.name,
      state: destination.state,
    });
    fetch(`/api/media/resolve?${params.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { url?: string } | null) => {
        if (data?.url && isWikimediaImageUrl(data.url)) {
          RESOLVED_CUSTOM_PHOTO_CACHE.set(destination.id, data.url);
          setResolvedUrl(data.url);
        }
      })
      .catch(() => {
        // Fallback to regional photograph below
      })
      .finally(() => {
        setResolving(false);
      });

    return () => controller.abort();
  }, [destination.id, destination.heroImage, destination.name, destination.state]);

  const regionalFallbackUrl =
    REGION_FEATURE_PHOTO[destination.region] ?? EDITORIAL_PHOTOS.heroUdaipur;

  if (resolving && !resolvedUrl) {
    return (
      <div
        className={`relative overflow-hidden bg-[#EFECE5] animate-pulse ${className}`}
        aria-label={`Loading photograph of ${destination.name}`}
      />
    );
  }

  const displayUrl = !errored && resolvedUrl ? resolvedUrl : regionalFallbackUrl;

  return (
    <div className={`relative overflow-hidden bg-[#EFECE5] ${className}`}>
      <VerifiedPlaceImage
        src={displayUrl}
        alt={destination.heroCaption || `${destination.name}, ${destination.state}`}
        priority={priority}
        onFatalError={() => {
          if (!errored) setErrored(true);
        }}
        className={imgClassName}
      />
    </div>
  );
}

/**
 * Unboxed metadata row with subtle typographic separators (strict Zero-Pill discipline).
 */
export function MetaLine({
  items,
  className = 'text-xs text-[#5A635E]',
}: {
  items: (string | number | null | undefined | false)[];
  className?: string;
}) {
  const valid = items.filter((item): item is string | number => item !== null && item !== undefined && item !== false && item !== '');
  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 ${className}`}>
      {valid.map((item, idx) => (
        <span key={`${idx}-${String(item)}`} className="inline-flex items-center gap-2">
          {idx > 0 && (
            <span aria-hidden="true" className="opacity-45">
              ·
            </span>
          )}
          <span>{item}</span>
        </span>
      ))}
    </div>
  );
}

/**
 * Clean hairline data-completeness indicator without bordered badge clutter.
 */
export function CompletenessMeter({
  destination,
  compact = false,
}: {
  destination: Destination;
  compact?: boolean;
}) {
  const label =
    destination.dataLevel === 3
      ? 'Deeply researched'
      : destination.dataLevel === 2
        ? 'Partially enriched'
        : 'Catalogued';

  const barColor =
    destination.dataLevel === 3
      ? 'bg-[#183B35]'
      : destination.dataLevel === 2
        ? 'bg-[#B97B40]'
        : 'bg-[#858C86]';

  const textColor =
    destination.dataLevel === 3
      ? 'text-[#183B35]'
      : destination.dataLevel === 2
        ? 'text-[#8C531E]'
        : 'text-[#5A635E]';

  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className={`font-medium ${textColor}`}>{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-[#5A635E]">
          {destination.completeness.percentage}% profile
        </span>
      </div>
      <div className="w-full h-1 bg-[#183B35]/10 overflow-hidden rounded-full">
        <div
          className={`h-full transition-all duration-300 ease-settle ${barColor}`}
          style={{ width: `${destination.completeness.percentage}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Branded Yatra Wise Sign-In & Traveller Profile modal.
 */
export function AuthProfileModal({
  open,
  onClose,
  user,
  authLoading,
  savedTripsCount,
  onSignIn,
  onSignOut,
  onOpenTrips,
}: {
  open: boolean;
  onClose: () => void;
  user: User | null;
  authLoading: boolean;
  savedTripsCount: number;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenTrips: () => void;
}) {
  const [audioSettings, setAudioSettings] = useState<UserAudioSettings>(() => loadUserSettings());
  const previewCancelRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setAudioSettings(loadUserSettings());
    const unsub = subscribeUserSettings((next) => setAudioSettings(next));
    return () => {
      unsub();
      previewCancelRef.current?.();
    };
  }, [open]);

  if (!open) return null;

  const handleTogglePrinterSound = () => {
    const updated = saveUserSettings({
      thermalPrinterSoundEnabled: !audioSettings.thermalPrinterSoundEnabled,
    });
    setAudioSettings(updated);
  };

  const handleVolumeChange = (nextVolume: number) => {
    const updated = saveUserSettings({ thermalPrinterVolume: nextVolume });
    setAudioSettings(updated);
  };

  const handlePreviewSound = () => {
    previewCancelRef.current?.();
    if (!audioSettings.thermalPrinterSoundEnabled) {
      const updated = saveUserSettings({ thermalPrinterSoundEnabled: true });
      setAudioSettings(updated);
    }
    previewCancelRef.current = playPrinterSequencePreview(audioSettings.thermalPrinterVolume);
  };

  const volumePct = Math.round(audioSettings.thermalPrinterVolume * 100);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#112B26]/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E2DFD6] rounded-xl max-w-md w-full p-6 sm:p-7 shadow-xl space-y-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/yatra-wise-app-icon_754260be.png"
              alt="Yatra Wise"
              className="w-10 h-10 rounded-lg shrink-0"
            />
            <div>
              <p className="text-xs text-[#5A635E]">Yatra Wise Account &amp; Settings</p>
              <h2 id="auth-modal-title" className="font-serif text-2xl text-[#183B35] leading-tight">
                {user ? 'Profile & Settings' : 'Account & User Settings'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="p-1.5 text-[#5A635E] hover:text-[#183B35] rounded-md transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {user ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3.5 p-4 bg-[#F7F6F2] rounded-lg">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Traveller'}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-[#183B35]/15"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-[#183B35] text-white flex items-center justify-center font-serif text-lg">
                  {(user.displayName || 'Y')[0]}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#183B35] truncate">
                  {user.displayName || 'Yatra Wise Traveller'}
                </p>
                <p className="text-xs text-[#5A635E] truncate">{user.email}</p>
                <p className="text-xs text-[#183B35] mt-0.5 font-mono tabular-nums">
                  {savedTripsCount} saved trip{savedTripsCount === 1 ? '' : 's'} synced
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onOpenTrips();
                  onClose();
                }}
                className="flex-1 py-2.5 px-4 bg-[#183B35] text-[#F7F6F2] text-sm font-medium rounded-lg hover:bg-[#112B26] transition-colors cursor-pointer"
              >
                Open My Trips
              </button>
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  onClose();
                }}
                className="py-2.5 px-4 border border-[#E2DFD6] text-[#222A27] text-sm font-medium rounded-lg hover:bg-[#F7F6F2] inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <p className="text-sm text-[#5A635E] leading-relaxed">
              Save itineraries, split group expenses across travellers, and sync your trip plans securely across devices. Emergency 112 and all 108 destinations remain available without signing in.
            </p>

            <div className="space-y-2.5 text-xs text-[#222A27] border-y border-[#E2DFD6] py-4">
              <p className="flex items-center gap-2.5">
                <Compass className="w-4 h-4 text-[#183B35] shrink-0" />
                Sync saved itineraries and Plan B edits to Cloud Firestore
              </p>
              <p className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-[#183B35] shrink-0" />
                Reopen destination routes and custom expenses anytime
              </p>
              <p className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#183B35] shrink-0" />
                Protected by Google authentication · zero third-party ad tracking
              </p>
            </div>

            <button
              type="button"
              disabled={authLoading}
              onClick={() => {
                onSignIn();
                onClose();
              }}
              className="w-full py-3 px-4 bg-[#183B35] text-[#F7F6F2] text-sm font-medium rounded-lg hover:bg-[#112B26] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {authLoading ? 'Connecting to Google…' : 'Continue with Google'}
            </button>
          </div>
        )}

        {/* User Settings: Thermal Ledger Mechanical Audio Preferences */}
        <section
          aria-label="User Audio Settings"
          data-testid="user-audio-settings-section"
          className="pt-5 border-t border-[#E2DFD6] space-y-3.5"
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#5A635E]">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#183B35]" aria-hidden="true" />
            <span>User Settings · Thermal Ledger Audio</span>
          </div>

          <div className="rounded-xl bg-[#F7F6F2] border border-[#E2DFD6] p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-[#183B35] flex items-center gap-1.5">
                  {audioSettings.thermalPrinterSoundEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#183B35]" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[#858C86]" aria-hidden="true" />
                  )}
                  Thermal printer sound effects
                </p>
                <p className="text-xs text-[#5A635E] leading-relaxed">
                  Subtle Web Audio mechanical clicks, paper feed, and tearing acoustics. Muted by
                  default.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={audioSettings.thermalPrinterSoundEnabled}
                aria-label="Enable thermal printer sound effects"
                data-testid="settings-printer-sound-switch"
                onClick={handleTogglePrinterSound}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 cursor-pointer ${
                  audioSettings.thermalPrinterSoundEnabled
                    ? 'bg-[#183B35] border-[#183B35]'
                    : 'bg-[#DFDCD2] border-[#C9C4B6]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform duration-150 ${
                    audioSettings.thermalPrinterSoundEnabled ? 'translate-x-5.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            <div className="pt-2.5 border-t border-[#E2DFD6] space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="settings-printer-volume"
                  className={
                    audioSettings.thermalPrinterSoundEnabled
                      ? 'font-medium text-[#222A27]'
                      : 'text-[#858C86]'
                  }
                >
                  Mechanical sound volume
                </label>
                <span
                  data-testid="settings-printer-volume-readout"
                  className="font-mono text-[11px] tabular-nums text-[#5A635E]"
                >
                  {audioSettings.thermalPrinterSoundEnabled ? `${volumePct}%` : 'Muted'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <input
                  id="settings-printer-volume"
                  data-testid="settings-printer-volume-slider"
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  disabled={!audioSettings.thermalPrinterSoundEnabled}
                  value={volumePct}
                  onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
                  className="flex-1 accent-[#183B35] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                />
                <button
                  type="button"
                  data-testid="settings-printer-sound-preview-btn"
                  onClick={handlePreviewSound}
                  className="px-2.5 py-1.5 text-[11px] font-medium text-[#183B35] bg-white border border-[#E2DFD6] hover:border-[#183B35]/45 rounded-lg inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Play className="w-3 h-3" aria-hidden="true" />
                  Test
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
