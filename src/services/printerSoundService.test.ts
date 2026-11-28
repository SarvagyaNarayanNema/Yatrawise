import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type ThermalAudioContextLike,
  createThermalPrinterAudioEngine,
} from './printerSoundService';
import {
  DEFAULT_USER_SETTINGS,
  type StorageLike,
  USER_SETTINGS_STORAGE_KEY,
  clampPrinterVolume,
  loadUserSettings,
  saveUserSettings,
} from './userSettingsService';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

function createMockAudioContext() {
  const events: string[] = [];
  let oscillatorsCreated = 0;
  let bufferSourcesCreated = 0;
  let filtersCreated = 0;
  let gainsCreated = 0;

  const makeParam = () => ({
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });

  const ctx: ThermalAudioContextLike = {
    currentTime: 1.0,
    sampleRate: 44100,
    state: 'running',
    destination: {} as AudioNode,
    async resume() {
      events.push('resume');
    },
    createOscillator() {
      oscillatorsCreated += 1;
      return {
        type: 'sine',
        frequency: makeParam(),
        connect() {
          return this;
        },
        start() {
          events.push('osc:start');
        },
        stop() {
          events.push('osc:stop');
        },
      } as unknown as OscillatorNode;
    },
    createGain() {
      gainsCreated += 1;
      return {
        gain: makeParam(),
        connect() {
          return this;
        },
      } as unknown as GainNode;
    },
    createBiquadFilter() {
      filtersCreated += 1;
      return {
        type: 'bandpass',
        frequency: makeParam(),
        Q: makeParam(),
        connect() {
          return this;
        },
      } as unknown as BiquadFilterNode;
    },
    createBuffer(_channels: number, length: number) {
      const data = new Float32Array(length);
      return {
        length,
        getChannelData() {
          return data;
        },
      } as unknown as AudioBuffer;
    },
    createBufferSource() {
      bufferSourcesCreated += 1;
      return {
        buffer: null,
        connect() {
          return this;
        },
        start() {
          events.push('noise:start');
        },
      } as unknown as AudioBufferSourceNode;
    },
  };

  return {
    ctx,
    getStats: () => ({
      events,
      oscillatorsCreated,
      bufferSourcesCreated,
      filtersCreated,
      gainsCreated,
    }),
  };
}

test('user settings default to thermal printer sound muted and clamp volume safely', () => {
  const storage = createMemoryStorage();
  const initial = loadUserSettings(storage);

  assert.equal(initial.thermalPrinterSoundEnabled, false);
  assert.equal(initial.thermalPrinterVolume, DEFAULT_USER_SETTINGS.thermalPrinterVolume);

  // Persist user opt-in and out-of-range volume -> safely clamped
  const saved = saveUserSettings(
    { thermalPrinterSoundEnabled: true, thermalPrinterVolume: 2.5 },
    storage
  );
  assert.equal(saved.thermalPrinterSoundEnabled, true);
  assert.equal(saved.thermalPrinterVolume, 1);

  const reloaded = loadUserSettings(storage);
  assert.equal(reloaded.thermalPrinterSoundEnabled, true);
  assert.equal(reloaded.thermalPrinterVolume, 1);

  // Corrupt JSON falls back safely to muted defaults
  storage.setItem(USER_SETTINGS_STORAGE_KEY, '{invalid-json');
  const recovered = loadUserSettings(storage);
  assert.equal(recovered.thermalPrinterSoundEnabled, false);
  assert.equal(clampPrinterVolume(0.01), 0.1);
});

test('thermal printer audio engine strictly makes zero Web Audio calls while muted', () => {
  let contextRequested = false;
  const engine = createThermalPrinterAudioEngine(() => {
    contextRequested = true;
    return createMockAudioContext().ctx;
  });

  assert.equal(engine.playActivate(false, 0.5), false);
  assert.equal(engine.playPaperFeedStep(false, 0.5, 0), false);
  assert.equal(engine.playPaperTear(false, 0.5), false);
  assert.equal(contextRequested, false, 'AudioContext must never be instantiated while muted');
});

test('thermal printer audio engine synthesizes layered activation, feeding, and tearing sequences when enabled', () => {
  const mock = createMockAudioContext();
  const engine = createThermalPrinterAudioEngine(() => mock.ctx);

  // 1. Activation: tactile click noise + relay oscillator + stepper hum oscillator
  assert.equal(engine.playActivate(true, 0.45), true);
  const afterActivate = mock.getStats();
  assert.equal(afterActivate.oscillatorsCreated, 2);
  assert.equal(afterActivate.bufferSourcesCreated, 1);
  assert.ok(afterActivate.events.includes('osc:start'));
  assert.ok(afterActivate.events.includes('noise:start'));

  // 2. Paper feeding step: stepper micro-pulse + paper friction noise
  assert.equal(engine.playPaperFeedStep(true, 0.45, 2), true);
  const afterFeed = mock.getStats();
  assert.equal(afterFeed.oscillatorsCreated, 3);
  assert.equal(afterFeed.bufferSourcesCreated, 2);

  // 3. Paper tearing: metallic cutter catch + fibrous rip + tension release snap
  assert.equal(engine.playPaperTear(true, 0.45), true);
  const afterTear = mock.getStats();
  assert.equal(afterTear.oscillatorsCreated, 4);
  assert.equal(afterTear.bufferSourcesCreated, 4);
  assert.ok(afterTear.filtersCreated >= 5);
});
