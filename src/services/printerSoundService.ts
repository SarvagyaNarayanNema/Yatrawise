import { DEFAULT_USER_SETTINGS, clampPrinterVolume } from './userSettingsService';

/**
 * Subtle, realistic mechanical thermal printer sound effects synthesized via Web Audio API.
 * - Strictly opt-in (muted by default; never autoplays or initializes AudioContext while muted).
 * - Multi-layered acoustic models:
 *   1. Activation: tactile switch transient + solenoid printhead relay clunk + subtle stepper hum.
 *   2. Paper Feeding: stepper micro-stepping pulse with slight organic pitch variance + paper friction shush.
 *   3. Paper Tearing: metallic serrated cutter bar catch + ascending fibrous paper rip + tension snap.
 */

export interface ThermalAudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: AudioContextState;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  createBiquadFilter(): BiquadFilterNode;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
}

export interface ThermalPrinterAudioEngine {
  playActivate(enabled: boolean, volume?: number): boolean;
  playPaperFeedStep(enabled: boolean, volume?: number, stepIndex?: number): boolean;
  playPaperTear(enabled: boolean, volume?: number): boolean;
  playSequencePreview(volume?: number): () => void;
}

let sharedAudioCtx: ThermalAudioContextLike | null = null;

function getBrowserAudioContext(): ThermalAudioContextLike | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function createNoiseBuffer(
  ctx: ThermalAudioContextLike,
  durationSec: number,
  shaper: (progress: number, index: number, total: number) => number
): AudioBuffer {
  const sampleCount = Math.max(64, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  // Subtle pink-ish smoothing factor for warmer mechanical paper acoustics
  let prev = 0;
  for (let i = 0; i < sampleCount; i += 1) {
    const progress = i / sampleCount;
    const white = Math.random() * 2 - 1;
    const warm = prev * 0.35 + white * 0.65;
    prev = warm;
    channel[i] = warm * shaper(progress, i, sampleCount);
  }
  return buffer;
}

export function createThermalPrinterAudioEngine(
  resolveContext: () => ThermalAudioContextLike | null = getBrowserAudioContext
): ThermalPrinterAudioEngine {
  /**
   * Stage 2: Activation — Tactile switch click + printhead relay latch + gentle stepper warm-up.
   */
  const playActivate = (
    enabled: boolean,
    volume: number = DEFAULT_USER_SETTINGS.thermalPrinterVolume
  ): boolean => {
    if (!enabled) return false;
    const ctx = resolveContext();
    if (!ctx) return false;

    const v = clampPrinterVolume(volume);
    try {
      const now = ctx.currentTime;

      // Layer A: Crisp tactile switch click transient (14ms)
      const clickNoise = ctx.createBufferSource();
      clickNoise.buffer = createNoiseBuffer(ctx, 0.016, (p) => Math.exp(-p * 9));
      const clickFilter = ctx.createBiquadFilter();
      clickFilter.type = 'highpass';
      clickFilter.frequency.setValueAtTime(2100, now);
      const clickGain = ctx.createGain();
      clickGain.gain.setValueAtTime(0.065 * v, now);
      clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015);

      clickNoise.connect(clickFilter);
      clickFilter.connect(clickGain);
      clickGain.connect(ctx.destination);
      clickNoise.start(now);

      // Layer B: Solenoid printhead relay clunk (42ms)
      const relayOsc = ctx.createOscillator();
      const relayGain = ctx.createGain();
      relayOsc.type = 'sine';
      relayOsc.frequency.setValueAtTime(150, now + 0.014);
      relayOsc.frequency.exponentialRampToValueAtTime(68, now + 0.056);
      relayGain.gain.setValueAtTime(0.0001, now + 0.012);
      relayGain.gain.exponentialRampToValueAtTime(0.075 * v, now + 0.018);
      relayGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);

      relayOsc.connect(relayGain);
      relayGain.connect(ctx.destination);
      relayOsc.start(now + 0.012);
      relayOsc.stop(now + 0.062);

      // Layer C: Gentle stepper motor startup hum (145ms)
      const humOsc = ctx.createOscillator();
      const humFilter = ctx.createBiquadFilter();
      const humGain = ctx.createGain();
      humOsc.type = 'triangle';
      humOsc.frequency.setValueAtTime(178, now + 0.045);
      humOsc.frequency.exponentialRampToValueAtTime(246, now + 0.115);
      humOsc.frequency.exponentialRampToValueAtTime(164, now + 0.19);

      humFilter.type = 'lowpass';
      humFilter.frequency.setValueAtTime(640, now + 0.045);

      humGain.gain.setValueAtTime(0.0001, now + 0.045);
      humGain.gain.exponentialRampToValueAtTime(0.048 * v, now + 0.075);
      humGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.195);

      humOsc.connect(humFilter);
      humFilter.connect(humGain);
      humGain.connect(ctx.destination);
      humOsc.start(now + 0.045);
      humOsc.stop(now + 0.2);

      return true;
    } catch {
      return false;
    }
  };

  /**
   * Stage 3 & 4: Paper Feeding — Stepper micro-pulse + thermal paper gliding across platen roller.
   */
  const playPaperFeedStep = (
    enabled: boolean,
    volume: number = DEFAULT_USER_SETTINGS.thermalPrinterVolume,
    stepIndex: number = 0
  ): boolean => {
    if (!enabled) return false;
    const ctx = resolveContext();
    if (!ctx) return false;

    const v = clampPrinterVolume(volume);
    try {
      const now = ctx.currentTime;
      // Subtle organic pitch offset per line step so feeding feels realistically mechanical
      const pitchJitter = ((stepIndex % 4) - 1.5) * 11;

      // Layer A: Stepper motor micro-stepping impulse (26ms)
      const stepOsc = ctx.createOscillator();
      const stepFilter = ctx.createBiquadFilter();
      const stepGain = ctx.createGain();
      stepOsc.type = 'triangle';
      stepOsc.frequency.setValueAtTime(305 + pitchJitter, now);
      stepOsc.frequency.exponentialRampToValueAtTime(215 + pitchJitter * 0.5, now + 0.025);

      stepFilter.type = 'bandpass';
      stepFilter.frequency.setValueAtTime(520, now);
      stepFilter.Q.setValueAtTime(1.8, now);

      stepGain.gain.setValueAtTime(0.0001, now);
      stepGain.gain.exponentialRampToValueAtTime(0.042 * v, now + 0.004);
      stepGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.027);

      stepOsc.connect(stepFilter);
      stepFilter.connect(stepGain);
      stepGain.connect(ctx.destination);
      stepOsc.start(now);
      stepOsc.stop(now + 0.03);

      // Layer B: Coated 80mm thermal paper roller friction shush (56ms)
      const paperNoise = ctx.createBufferSource();
      paperNoise.buffer = createNoiseBuffer(
        ctx,
        0.058,
        (p) => Math.sin(p * Math.PI) * (0.75 + 0.25 * Math.sin(p * Math.PI * 6))
      );

      const paperFilter = ctx.createBiquadFilter();
      paperFilter.type = 'bandpass';
      paperFilter.frequency.setValueAtTime(1850 + pitchJitter * 6, now);
      paperFilter.Q.setValueAtTime(1.65, now);

      const paperGain = ctx.createGain();
      paperGain.gain.setValueAtTime(0.0001, now);
      paperGain.gain.linearRampToValueAtTime(0.046 * v, now + 0.012);
      paperGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.058);

      paperNoise.connect(paperFilter);
      paperFilter.connect(paperGain);
      paperGain.connect(ctx.destination);
      paperNoise.start(now);

      return true;
    } catch {
      return false;
    }
  };

  /**
   * Stage 5: Paper Tearing — Metallic serrated blade catch + fibrous ascending rip + tension release.
   */
  const playPaperTear = (
    enabled: boolean,
    volume: number = DEFAULT_USER_SETTINGS.thermalPrinterVolume
  ): boolean => {
    if (!enabled) return false;
    const ctx = resolveContext();
    if (!ctx) return false;

    const v = clampPrinterVolume(volume);
    try {
      const now = ctx.currentTime;

      // Layer A: Metallic serrated tear-bar catch (20ms crisp high transient)
      const bladeNoise = ctx.createBufferSource();
      bladeNoise.buffer = createNoiseBuffer(ctx, 0.022, (p) => Math.exp(-p * 6));
      const bladeFilter = ctx.createBiquadFilter();
      bladeFilter.type = 'bandpass';
      bladeFilter.frequency.setValueAtTime(3900, now);
      bladeFilter.Q.setValueAtTime(3.2, now);
      const bladeGain = ctx.createGain();
      bladeGain.gain.setValueAtTime(0.068 * v, now);
      bladeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

      bladeNoise.connect(bladeFilter);
      bladeFilter.connect(bladeGain);
      bladeGain.connect(ctx.destination);
      bladeNoise.start(now);

      // Layer B: Fibrous ascending receipt rip across serrated teeth (245ms)
      const ripDuration = 0.245;
      const ripNoise = ctx.createBufferSource();
      ripNoise.buffer = createNoiseBuffer(ctx, ripDuration, (p) => {
        // Organic serrated tooth flutter across the rip envelope
        const macroEnv = Math.pow(Math.sin(p * Math.PI), 0.7) * (1 - p * 0.28);
        const toothFlutter = 0.72 + 0.28 * Math.sin(p * Math.PI * 22);
        return macroEnv * toothFlutter;
      });

      const ripFilter = ctx.createBiquadFilter();
      ripFilter.type = 'bandpass';
      ripFilter.frequency.setValueAtTime(1850, now + 0.015);
      ripFilter.frequency.exponentialRampToValueAtTime(4550, now + 0.015 + ripDuration);
      ripFilter.Q.setValueAtTime(1.35, now + 0.015);

      const ripGain = ctx.createGain();
      ripGain.gain.setValueAtTime(0.0001, now + 0.015);
      ripGain.gain.linearRampToValueAtTime(0.095 * v, now + 0.055);
      ripGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.015 + ripDuration);

      ripNoise.connect(ripFilter);
      ripFilter.connect(ripGain);
      ripGain.connect(ctx.destination);
      ripNoise.start(now + 0.015);

      // Layer C: Soft paper tension release snap at end of tear (65ms)
      const snapOsc = ctx.createOscillator();
      const snapGain = ctx.createGain();
      snapOsc.type = 'sine';
      snapOsc.frequency.setValueAtTime(240, now + 0.205);
      snapOsc.frequency.exponentialRampToValueAtTime(95, now + 0.265);

      snapGain.gain.setValueAtTime(0.0001, now + 0.205);
      snapGain.gain.exponentialRampToValueAtTime(0.04 * v, now + 0.214);
      snapGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.268);

      snapOsc.connect(snapGain);
      snapGain.connect(ctx.destination);
      snapOsc.start(now + 0.205);
      snapOsc.stop(now + 0.27);

      return true;
    } catch {
      return false;
    }
  };

  /**
   * Short, tasteful 650ms preview sequence for the User Settings audio test button:
   * Activation -> 3 micro paper-feed steps -> Clean paper tear.
   */
  const playSequencePreview = (
    volume: number = DEFAULT_USER_SETTINGS.thermalPrinterVolume
  ): (() => void) => {
    const timers: number[] = [];
    playActivate(true, volume);

    if (typeof window !== 'undefined') {
      timers.push(window.setTimeout(() => playPaperFeedStep(true, volume, 0), 190));
      timers.push(window.setTimeout(() => playPaperFeedStep(true, volume, 1), 290));
      timers.push(window.setTimeout(() => playPaperFeedStep(true, volume, 2), 390));
      timers.push(window.setTimeout(() => playPaperTear(true, volume), 510));
    }

    return () => {
      if (typeof window !== 'undefined') {
        timers.forEach((id) => window.clearTimeout(id));
      }
    };
  };

  return {
    playActivate,
    playPaperFeedStep,
    playPaperTear,
    playSequencePreview,
  };
}

const defaultEngine = createThermalPrinterAudioEngine();

export function playPrinterActivateSound(
  enabled: boolean,
  volume: number = DEFAULT_USER_SETTINGS.thermalPrinterVolume
): boolean {
  return defaultEngine.playActivate(enabled, volume);
}

export function playPaperFeedTickSound(
  enabled: boolean,
  volume: number = DEFAULT_USER_SETTINGS.thermalPrinterVolume,
  stepIndex: number = 0
): boolean {
  return defaultEngine.playPaperFeedStep(enabled, volume, stepIndex);
}

export function playPaperTearSound(
  enabled: boolean,
  volume: number = DEFAULT_USER_SETTINGS.thermalPrinterVolume
): boolean {
  return defaultEngine.playPaperTear(enabled, volume);
}

export function playPrinterSequencePreview(
  volume: number = DEFAULT_USER_SETTINGS.thermalPrinterVolume
): () => void {
  return defaultEngine.playSequencePreview(volume);
}
