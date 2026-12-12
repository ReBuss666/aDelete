import type { Track } from './playlist.js';

export type { Track };

export interface AudioBands {
  bass: number;
  mid: number;
  high: number;
  pulse: number;
}

export interface AudioState {
  tracks: readonly Track[];
  currentIndex: number;
  /** Намерение «играет» (включая разгон ленты и удержание реверса из PLAYING). */
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  loaded: boolean;
  muted: boolean;
  /** Пользователь уже взаимодействовал со страницей и AudioContext разблокирован. */
  unlocked: boolean;
  scrubbing: boolean;
}

export type SfxKind = 'insert' | 'drop' | 'tick';

type AudioListener = (state: AudioState) => void;
type MuffleMode = 'clean' | 'room' | 'deep';
type ScrubMode = 'idle' | 'reverse' | 'forward';

interface MufflePreset {
  freq: number;
  q: number;
  boostDb: number;
  gain: number;
}

interface RewindSynth {
  osc: OscillatorNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

interface ScrubState {
  wasPlaying: boolean;
  mode: ScrubMode;
  /** Виртуальная позиция медиа в точке привязки (для реверса). */
  pos: number;
  anchor: number;
  /** Скорость изменения позиции, сек/сек (отрицательная при реверсе). */
  posRate: number;
  speed: number;
  revSource: AudioBufferSourceNode | null;
  revGain: GainNode | null;
  synth: RewindSynth | null;
}

const MUFFLE_PRESETS: Record<MuffleMode, MufflePreset> = {
  clean: { freq: 20000, q: 0.707, boostDb: 0, gain: 1 },
  room: { freq: 500, q: 1.05, boostDb: 3.5, gain: 0.8 },
  deep: { freq: 380, q: 1.2, boostDb: 4.5, gain: 0.64 },
};

const TAPE_STOP_MS = 260;
const SPIN_UP_MS = 280;
const MIN_RATE = 0.07;
const MAX_FORWARD_RATE = 2.6;
const REVERSE_SAMPLE_RATE = 22050;
const SCRUB_DEADZONE = 0.1;
const SYNTH_REWIND_FACTOR = 2.6;
const MUTE_STORAGE_KEY = 'audioMuted';

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Плавный переход AudioParam от текущего (в т.ч. промежуточного) значения. */
function rampParam(param: AudioParam, target: number, now: number, durationSec: number, exponential: boolean): void {
  if (typeof param.cancelAndHoldAtTime === 'function') {
    param.cancelAndHoldAtTime(now);
  } else {
    const current = param.value;
    param.cancelScheduledValues(now);
    param.setValueAtTime(current, now);
  }

  if (durationSec < 0.012) {
    param.setValueAtTime(target, now);
    return;
  }
  const end = now + durationSec;
  if (exponential && target > 0 && param.value > 0) {
    param.exponentialRampToValueAtTime(target, end);
  } else {
    param.linearRampToValueAtTime(target, end);
  }
}

function getAudioContextCtor(): typeof AudioContext | undefined {
  return window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
}

function getOfflineContextCtor(): typeof OfflineAudioContext | undefined {
  return window.OfflineAudioContext ??
    (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
}

function readStoredMute(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Глобальный аудио-движок сайта.
 *
 * Граф:
 *   <audio> → tapeGain ─┐
 *   reverse buffer ─────┼→ lowpass → peaking(120Hz) → muffleGain → analyser → muteGain → out
 *   tape hiss/synth ────┘                                     sfx ───────────────┘
 *
 * Анализатор стоит до mute — визуал продолжает «слышать» музыку даже при выключенном звуке.
 */
export class AudioController {
  private readonly audio: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private tapeGain: GainNode | null = null;
  private busIn: GainNode | null = null;
  private lowpass: BiquadFilterNode | null = null;
  private peaking: BiquadFilterNode | null = null;
  private muffleGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private muteGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private hissGain: GainNode | null = null;
  private hissSource: AudioBufferSourceNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;

  private tracks: readonly Track[] = [];
  private currentIndex = -1;
  private loaded = false;
  private wantsPlay = false;
  private engaged = false;
  private unlocked = false;
  private muted: boolean;
  private tabMuffled = true;
  private modalFocus = false;
  private currentRate = 1;
  private tapeToken = 0;
  private expectedPauses = 0;
  private reversePrepTimer = 0;
  private removeUnlockListeners: (() => void) | null = null;

  private scrub: ScrubState | null = null;
  private readonly reverseCache = new Map<string, AudioBuffer>();
  private readonly reverseJobs = new Map<string, Promise<AudioBuffer | null>>();
  private readonly reverseCacheLimit: number;

  private bassAvg = 0;
  private midAvg = 0;
  private highAvg = 0;
  private spectrumScratch = new Float32Array(0);
  private readonly listeners = new Set<AudioListener>();

  constructor() {
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';
    this.setPreservesPitch(false);
    this.muted = readStoredMute();

    const deviceMemory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    this.reverseCacheLimit = deviceMemory <= 4 || coarse ? 1 : 2;

    this.audio.addEventListener('play', () => {
      if (!this.engaged && !this.scrub) {
        // Внешний запуск (media keys / системный плеер)
        this.engaged = true;
        this.wantsPlay = true;
      }
      this.emit();
    });

    this.audio.addEventListener('playing', () => {
      this.scheduleReversePrep();
    });

    this.audio.addEventListener('pause', () => {
      if (this.expectedPauses > 0) {
        this.expectedPauses--;
      } else if (!this.scrub && this.engaged) {
        // Внешняя пауза (наушники, системный плеер)
        this.engaged = false;
        this.wantsPlay = false;
      }
      this.emit();
    });

    this.audio.addEventListener('timeupdate', () => this.emit());
    this.audio.addEventListener('loadedmetadata', () => this.emit());
    this.audio.addEventListener('durationchange', () => this.emit());

    this.audio.addEventListener('ended', () => {
      if (this.tracks.length > 1) {
        this.next();
      } else {
        this.engaged = false;
        this.wantsPlay = false;
        this.emit();
      }
    });

    this.audio.addEventListener('error', () => {
      this.engaged = false;
      this.emit();
    });

    this.installUnlockListeners();
    this.installMediaSession();
  }

  // ───────────────────────────── состояние ─────────────────────────────

  public getState(): AudioState {
    return {
      tracks: this.tracks,
      currentIndex: this.currentIndex,
      isPlaying: this.isPlaying,
      currentTime: this.getPosition(),
      duration: this.getDuration(),
      loaded: this.loaded,
      muted: this.muted,
      unlocked: this.unlocked,
      scrubbing: this.scrub !== null,
    };
  }

  public get isPlaying(): boolean {
    return this.wantsPlay && this.engaged;
  }

  public subscribe(listener: AudioListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getCurrentTrack(): Track | null {
    return this.tracks[this.currentIndex] ?? null;
  }

  public getDuration(): number {
    const d = this.audio.duration;
    return Number.isFinite(d) && d > 0 ? d : 0;
  }

  /** Позиция с учётом виртуального реверса (во время перемотки назад). */
  public getPosition(): number {
    const s = this.scrub;
    if (s && s.mode === 'reverse') return this.virtualPos(s);
    return this.audio.currentTime || 0;
  }

  /** Линейная скорость ленты для визуала: 0 — стоп, 1 — норма, <0 — реверс, >1 — протяжка. */
  public getTapeSpeed(): number {
    const s = this.scrub;
    if (s) {
      if (s.mode === 'reverse') return s.posRate;
      if (s.mode === 'forward') return this.currentRate;
    }
    if (this.audio.paused) return 0;
    return this.currentRate;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isUnlocked(): boolean {
    return this.unlocked;
  }

  // ───────────────────────────── плейлист ─────────────────────────────

  /** Первый вызов выбирает случайный стартовый трек (воспроизведение — после первого жеста). */
  public setTracks(tracks: readonly Track[]): void {
    const isFirst = this.tracks.length === 0 && tracks.length > 0;
    this.tracks = tracks;
    this.loaded = true;

    if (isFirst) {
      const idx = Math.floor(Math.random() * tracks.length);
      this.loadIndex(idx);
      this.wantsPlay = true;
    } else if (this.currentIndex >= tracks.length) {
      this.currentIndex = -1;
    }
    this.updateMediaSession();
    this.emit();
  }

  /** Метаданные треков обновились (ID3 / обложки) — просто переслать подписчикам. */
  public refreshTracks(): void {
    this.updateMediaSession();
    this.emit();
  }

  // ───────────────────────────── транспорт ─────────────────────────────

  public play(): void {
    if (this.tracks.length === 0) return;
    if (this.currentIndex < 0) this.loadIndex(0);
    if (this.scrub) this.cancelScrub();
    this.wantsPlay = true;
    this.ensureGraph();
    this.resumeContext();
    if (!this.engaged || this.audio.paused) this.startPlayback(true);
    this.emit();
  }

  public pause(): void {
    if (this.scrub) this.cancelScrub();
    this.wantsPlay = false;
    this.tapeStop();
    this.emit();
  }

  public togglePlay(): void {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  public togglePlayPause(): void {
    this.togglePlay();
  }

  public playIndex(index: number, autoplay = true): void {
    const track = this.tracks[index];
    if (!track) return;
    if (this.scrub) this.cancelScrub();

    if (index === this.currentIndex && this.audio.src) {
      if (autoplay && !this.isPlaying) this.play();
      return;
    }

    this.loadIndex(index);
    if (autoplay) {
      this.wantsPlay = true;
      this.ensureGraph();
      this.resumeContext();
      this.startPlayback(true);
    } else {
      this.engaged = false;
    }
    this.updateMediaSession();
    this.emit();
  }

  public next(): void {
    if (this.tracks.length === 0) return;
    const base = this.currentIndex < 0 ? -1 : this.currentIndex;
    this.playIndex((base + 1) % this.tracks.length, true);
  }

  public prev(): void {
    if (this.tracks.length === 0) return;
    if (this.getPosition() > 3 && this.currentIndex >= 0) {
      if (this.scrub) this.cancelScrub();
      this.audio.currentTime = 0;
      if (!this.isPlaying) this.play();
      this.emit();
      return;
    }
    const idx = this.currentIndex <= 0 ? this.tracks.length - 1 : this.currentIndex - 1;
    this.playIndex(idx, true);
  }

  public seek(ratio: number): void {
    const d = this.getDuration();
    if (d <= 0) return;
    this.audio.currentTime = clamp(ratio, 0, 1) * d;
    this.emit();
  }

  // ───────────────────────────── громкость / окружение ─────────────────────────────

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      /* приватный режим */
    }
    if (this.ctx && this.muteGain) {
      rampParam(this.muteGain.gain, muted ? 0 : 1, this.ctx.currentTime, 0.14, false);
      this.audio.muted = false;
    } else {
      this.audio.muted = muted;
    }
    this.emit();
  }

  public toggleMute(): void {
    this.setMuted(!this.muted);
  }

  /** Эффект «из соседней комнаты»: true — глухо (Home и прочие вкладки), false — чисто (Music). */
  public setMuffle(isMuffled: boolean, durationSec = 0.65): void {
    this.tabMuffled = isMuffled;
    this.applyMuffle(durationSec);
  }

  /** Модалка / карточка «Подробнее» поверх контента — глубокий muffle вне зависимости от вкладки. */
  public setModalFocus(active: boolean, durationSec = 0.5): void {
    this.modalFocus = active;
    this.applyMuffle(durationSec);
  }

  // ───────────────────────────── анализ ─────────────────────────────

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getFrequencyData(): Uint8Array<ArrayBuffer> | null {
    if (!this.analyser || !this.freqData) return null;
    this.analyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  private get isSounding(): boolean {
    return (!this.audio.paused || this.scrub !== null) && this.analyser !== null && this.freqData !== null;
  }

  public getAudioBands(): AudioBands {
    if (!this.isSounding || !this.analyser || !this.freqData) {
      this.bassAvg *= 0.9;
      this.midAvg *= 0.9;
      this.highAvg *= 0.9;
      return { bass: 0, mid: 0, high: 0, pulse: 0 };
    }

    this.analyser.getByteFrequencyData(this.freqData);
    const data = this.freqData;
    const len = data.length;

    const clamp01 = (v: number): number => {
      if (!Number.isFinite(v) || v <= 0) return 0;
      return v >= 1 ? 1 : v;
    };

    const bassWeights = [0.5, 1.0, 1.0, 1.0, 1.0, 0.6];
    let bassSum = 0;
    let bassWeightSum = 0;
    for (let i = 0; i < bassWeights.length && i < len; i++) {
      const w = bassWeights[i] ?? 0;
      bassSum += ((data[i] ?? 0) / 255) * w;
      bassWeightSum += w;
    }
    const rawBass = bassWeightSum > 0 ? bassSum / bassWeightSum : 0;

    let midSum = 0;
    let midCount = 0;
    for (let i = 6; i <= 32 && i < len; i++) {
      midSum += (data[i] ?? 0) / 255;
      midCount++;
    }
    const rawMid = midCount > 0 ? midSum / midCount : 0;

    let highSum = 0;
    let highCount = 0;
    for (let i = 33; i <= 105 && i < len; i++) {
      highSum += (data[i] ?? 0) / 255;
      highCount++;
    }
    const rawHigh = highCount > 0 ? highSum / highCount : 0;

    this.bassAvg += (rawBass - this.bassAvg) * 0.06;
    this.midAvg += (rawMid - this.midAvg) * 0.05;
    this.highAvg += (rawHigh - this.highAvg) * 0.06;

    const pulse = clamp01((rawBass - this.bassAvg * 1.03) * 4.2);
    const bass = clamp01(rawBass * 0.48 + clamp01((rawBass - this.bassAvg * 0.65) * 2.4) * 0.52);
    const mid = clamp01(rawMid * 0.52 + clamp01((rawMid - this.midAvg * 0.68) * 2.2) * 0.48);
    const high = clamp01(Math.pow(rawHigh, 1.1) * 0.6 + clamp01((rawHigh - this.highAvg * 0.7) * 2.0) * 0.4);

    return { bass, mid, high, pulse };
  }

  public fillSpectrumBars(out: Float32Array): boolean {
    const count = out.length;
    if (count === 0) return false;

    if (!this.isSounding || !this.freqData) {
      out.fill(0);
      return false;
    }

    if (this.spectrumScratch.length !== count) {
      this.spectrumScratch = new Float32Array(count);
    }

    const data = this.freqData;
    const len = data.length;
    const minBin = 1;
    const maxBin = Math.min(len - 1, 112);
    const ratio = maxBin / minBin;
    const denom = Math.max(1, count - 1);

    for (let b = 0; b < count; b++) {
      const startBin = Math.floor(minBin * Math.pow(ratio, b / count));
      const endBin = Math.min(len, Math.max(startBin + 1, Math.floor(minBin * Math.pow(ratio, (b + 1) / count))));

      let maxVal = 0;
      let sumVal = 0;
      let n = 0;
      for (let k = startBin; k < endBin; k++) {
        const v = (data[k] ?? 0) / 255;
        if (v > maxVal) maxVal = v;
        sumVal += v;
        n++;
      }

      const avgVal = n > 0 ? sumVal / n : 0;
      const blended = 0.65 * maxVal + 0.35 * avgVal;
      const tilt = 0.78 + 0.48 * (b / denom);
      const shaped = Math.pow(Math.min(1, blended * tilt), 1.85);
      this.spectrumScratch[count - 1 - b] = Number.isFinite(shaped) ? shaped : 0;
    }

    for (let i = 0; i < count; i++) {
      const prev = this.spectrumScratch[i > 0 ? i - 1 : i] ?? 0;
      const curr = this.spectrumScratch[i] ?? 0;
      const next = this.spectrumScratch[i < count - 1 ? i + 1 : i] ?? 0;
      const smoothed = 0.08 * prev + 0.84 * curr + 0.08 * next;
      out[i] = smoothed > 1 ? 1 : smoothed < 0 ? 0 : smoothed;
    }

    return true;
  }

  // ───────────────────────────── перемотка жестом ─────────────────────────────

  /** Начало горизонтального жеста по кассете. */
  public beginScrub(): void {
    if (this.scrub || this.currentIndex < 0) return;
    this.ensureGraph();
    this.resumeContext();
    this.tapeToken++; // отменяем незавершённый tape stop / spin-up
    this.setRate(1);

    const wasPlaying = this.isPlaying;
    this.scrub = {
      wasPlaying,
      mode: 'idle',
      pos: this.audio.currentTime || 0,
      anchor: this.now(),
      posRate: 0,
      speed: 0,
      revSource: null,
      revGain: null,
      synth: null,
    };

    if (wasPlaying && this.audio.paused) {
      // жест пришёлся на ожидание play() — возвращаем нормальную подачу
      this.engageMedia();
    } else if (!wasPlaying && !this.audio.paused) {
      // жест прервал незавершённый tape stop — дожимаем паузу
      this.pauseMediaSilently();
    }
    void this.prepareReverse(this.currentIndex);
    this.emit();
  }

  /** value ∈ [-1, 1]: отрицательное — реальный реверс, положительное — протяжка вперёд (если играло). */
  public updateScrub(value: number): void {
    const s = this.scrub;
    if (!s) return;
    const v = clamp(value, -1, 1);
    const mode: ScrubMode = v < -SCRUB_DEADZONE ? 'reverse' : v > SCRUB_DEADZONE && s.wasPlaying ? 'forward' : 'idle';

    if (mode !== s.mode) this.switchScrubMode(s, mode);

    if (mode === 'reverse') {
      const k = (-v - SCRUB_DEADZONE) / (1 - SCRUB_DEADZONE);
      const speed = 0.9 + k * 2.1;
      this.setReverseSpeed(s, speed);
      this.setHiss(0.02 + k * 0.035);
    } else if (mode === 'forward') {
      const k = (v - SCRUB_DEADZONE) / (1 - SCRUB_DEADZONE);
      const rate = 1 + k * (MAX_FORWARD_RATE - 1);
      this.setRate(rate);
      s.speed = rate;
      this.setHiss(0.008 + k * 0.022);
    } else {
      this.setHiss(0);
    }
  }

  /** Конец жеста: фиксируем позицию; если до жеста играло — продолжаем с разгоном. */
  public endScrub(): void {
    const s = this.scrub;
    if (!s) return;

    if (s.mode === 'reverse') {
      const pos = this.virtualPos(s);
      this.stopReverseVoices(s);
      this.scrub = null;
      this.audio.currentTime = pos;
      if (s.wasPlaying && this.wantsPlay) this.startPlayback(true);
    } else if (s.mode === 'forward') {
      this.scrub = null;
      const token = ++this.tapeToken;
      this.animateRate(this.currentRate, 1, 220, token, (t) => 1 - Math.pow(1 - t, 3));
    } else {
      this.scrub = null;
    }

    this.setHiss(0);
    this.emit();
  }

  /** Прервать жест без возобновления (смена трека, пауза). */
  private cancelScrub(): void {
    const s = this.scrub;
    if (!s) return;
    if (s.mode === 'reverse') {
      const pos = this.virtualPos(s);
      this.stopReverseVoices(s);
      this.audio.currentTime = pos;
    }
    this.scrub = null;
    this.setRate(1);
    this.setHiss(0);
  }

  private switchScrubMode(s: ScrubState, next: ScrubMode): void {
    const now = this.now();

    // выход из текущего режима
    if (s.mode === 'reverse') {
      const pos = this.virtualPos(s);
      this.stopReverseVoices(s);
      this.audio.currentTime = pos;
    } else if (s.mode === 'forward') {
      this.setRate(1);
    }

    s.mode = next;

    if (next === 'reverse') {
      if (!this.audio.paused) {
        if (this.ctx && this.tapeGain) rampParam(this.tapeGain.gain, 0, this.ctx.currentTime, 0.03, false);
        this.pauseMediaSilently();
      }
      s.pos = this.audio.currentTime || 0;
      s.anchor = now;
      s.posRate = 0;
      s.speed = 0;

      const track = this.tracks[this.currentIndex];
      const buffer = track ? this.reverseCache.get(track.src) : undefined;
      if (buffer && this.ctx && this.busIn) {
        this.startReverseSource(s, buffer);
      } else {
        this.startRewindSynth(s);
      }
    } else if (next === 'forward' || (next === 'idle' && s.wasPlaying)) {
      if (this.audio.paused && this.wantsPlay) this.engageMedia();
    }
  }

  private virtualPos(s: ScrubState): number {
    const d = this.getDuration();
    const pos = s.pos + (this.now() - s.anchor) * s.posRate;
    return clamp(pos, 0, d > 0 ? d : Math.max(0, pos));
  }

  private setReverseSpeed(s: ScrubState, speed: number): void {
    const now = this.now();
    s.pos = this.virtualPos(s);
    s.anchor = now;
    s.speed = speed;
    s.posRate = -(s.synth ? speed * SYNTH_REWIND_FACTOR : speed);

    if (this.ctx) {
      const t = this.ctx.currentTime;
      s.revSource?.playbackRate.setTargetAtTime(speed, t, 0.035);
      if (s.synth) {
        s.synth.osc.frequency.setTargetAtTime(150 + speed * 230, t, 0.05);
        s.synth.filter.frequency.setTargetAtTime(700 + speed * 520, t, 0.05);
      }
    }
  }

  private startReverseSource(s: ScrubState, buffer: AudioBuffer): void {
    const ctx = this.ctx;
    const bus = this.busIn;
    if (!ctx || !bus) return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = 1;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(gain);
    gain.connect(bus);

    const offset = clamp(buffer.duration - s.pos, 0, Math.max(0, buffer.duration - 0.01));
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.92, t + 0.045);
    src.start(t, offset);
    src.addEventListener('ended', () => {
      if (s.revSource === src) {
        // докрутили до начала ленты
        s.pos = 0;
        s.anchor = this.now();
        s.posRate = 0;
        s.revSource = null;
      }
      src.disconnect();
      gain.disconnect();
    });

    s.revSource = src;
    s.revGain = gain;
  }

  /** Fallback, пока реверс-буфер декодируется: синтез «визга» перемотки + шорох. */
  private startRewindSynth(s: ScrubState): void {
    const ctx = this.ctx;
    const bus = this.busIn;
    if (!ctx || !bus) {
      s.synth = null;
      return;
    }

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 260;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 7.5;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 38;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100;
    filter.Q.value = 2.6;
    const gain = ctx.createGain();
    gain.gain.value = 0;

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bus);

    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.045, t + 0.06);
    osc.start(t);
    lfo.start(t);

    s.synth = { osc, lfo, lfoGain, filter, gain };
  }

  private stopReverseVoices(s: ScrubState): void {
    const ctx = this.ctx;
    const t = ctx?.currentTime ?? 0;

    if (s.revSource && s.revGain && ctx) {
      const src = s.revSource;
      rampParam(s.revGain.gain, 0, t, 0.035, false);
      try {
        src.stop(t + 0.05);
      } catch {
        /* уже остановлен */
      }
    }
    s.revSource = null;
    s.revGain = null;

    if (s.synth && ctx) {
      const { osc, lfo, lfoGain, filter, gain } = s.synth;
      rampParam(gain.gain, 0, t, 0.04, false);
      try {
        osc.stop(t + 0.06);
        lfo.stop(t + 0.06);
      } catch {
        /* уже остановлен */
      }
      osc.addEventListener('ended', () => {
        osc.disconnect();
        lfo.disconnect();
        lfoGain.disconnect();
        filter.disconnect();
        gain.disconnect();
      });
    }
    s.synth = null;
    s.posRate = 0;
  }

  /** Ленивое декодирование трека в реверсированный AudioBuffer (22.05 кГц, LRU 1–2 трека). */
  private prepareReverse(index: number): Promise<AudioBuffer | null> {
    const track = this.tracks[index];
    if (!track) return Promise.resolve(null);
    const key = track.src;

    const cached = this.reverseCache.get(key);
    if (cached) {
      this.reverseCache.delete(key);
      this.reverseCache.set(key, cached);
      return Promise.resolve(cached);
    }
    const pending = this.reverseJobs.get(key);
    if (pending) return pending;

    const Offline = getOfflineContextCtor();
    if (!Offline) return Promise.resolve(null);

    const job = (async (): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(key);
        if (!res.ok) return null;
        const data = await res.arrayBuffer();
        const decoder = new Offline(2, 1, REVERSE_SAMPLE_RATE);
        const buffer = await decoder.decodeAudioData(data);
        for (let c = 0; c < buffer.numberOfChannels; c++) {
          buffer.getChannelData(c).reverse();
        }
        this.reverseCache.set(key, buffer);
        while (this.reverseCache.size > this.reverseCacheLimit) {
          const oldest = this.reverseCache.keys().next().value;
          if (oldest === undefined) break;
          this.reverseCache.delete(oldest);
        }
        return buffer;
      } catch {
        return null;
      } finally {
        this.reverseJobs.delete(key);
      }
    })();

    this.reverseJobs.set(key, job);
    return job;
  }

  private scheduleReversePrep(): void {
    window.clearTimeout(this.reversePrepTimer);
    const index = this.currentIndex;
    this.reversePrepTimer = window.setTimeout(() => {
      if (index !== this.currentIndex) return;
      const run = (): void => {
        void this.prepareReverse(index);
      };
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(run, { timeout: 2500 });
      } else {
        run();
      }
    }, 1400);
  }

  // ───────────────────────────── SFX ─────────────────────────────

  /** Короткий пластиковый щелчок, синтезированный Web Audio (уважает mute). */
  public playSfx(kind: SfxKind): void {
    const ctx = this.ctx;
    if (this.muted || !ctx || ctx.state !== 'running' || !this.sfxGain) return;

    const noise = this.getNoiseBuffer();
    const t0 = ctx.currentTime + 0.004;
    const cfg = kind === 'insert'
      ? { band: 2300, q: 1.6, peak: 0.22, decay: 0.045, thump: 190, thumpGain: 0.12, second: 0.055 }
      : kind === 'drop'
        ? { band: 1500, q: 1.1, peak: 0.2, decay: 0.07, thump: 140, thumpGain: 0.16, second: 0.038 }
        : { band: 3400, q: 2.2, peak: 0.1, decay: 0.025, thump: 260, thumpGain: 0.05, second: 0 };

    const click = (at: number, scale: number): void => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = cfg.band * (0.92 + Math.random() * 0.16);
      band.Q.value = cfg.q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(cfg.peak * scale, at + 0.0025);
      g.gain.exponentialRampToValueAtTime(0.0001, at + cfg.decay);
      src.connect(band);
      band.connect(g);
      g.connect(this.sfxGain as GainNode);
      src.start(at, Math.random() * 0.5, cfg.decay + 0.03);
      src.addEventListener('ended', () => {
        src.disconnect();
        band.disconnect();
        g.disconnect();
      });

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(cfg.thump, at);
      osc.frequency.exponentialRampToValueAtTime(cfg.thump * 0.55, at + 0.06);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.0001, at);
      og.gain.exponentialRampToValueAtTime(cfg.thumpGain * scale, at + 0.004);
      og.gain.exponentialRampToValueAtTime(0.0001, at + 0.075);
      osc.connect(og);
      og.connect(this.sfxGain as GainNode);
      osc.start(at);
      osc.stop(at + 0.09);
      osc.addEventListener('ended', () => {
        osc.disconnect();
        og.disconnect();
      });
    };

    click(t0, 1);
    if (cfg.second > 0) click(t0 + cfg.second, 0.55);
  }

  // ───────────────────────────── разблокировка ─────────────────────────────

  /**
   * Разблокировка AudioContext на первом жесте. Элементы с `[data-audio-gesture]`
   * сами решают, запускать ли музыку (например, тап по кассете), — им разблокируем только контекст.
   */
  public unlock(autoplay = true): void {
    this.ensureGraph();
    this.resumeContext();
    if (autoplay && this.wantsPlay && !this.engaged && this.currentIndex >= 0) {
      this.startPlayback(true);
      this.emit();
    }
  }

  private installUnlockListeners(): void {
    const events = ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend', 'touchstart', 'wheel'] as const;
    const handler = (e: Event): void => {
      if (this.unlocked) return;
      const target = e.target instanceof Element ? e.target : null;
      const selfManaged = target?.closest('[data-audio-gesture]') !== null && target !== null;
      this.unlock(!selfManaged);
    };
    events.forEach((ev) => window.addEventListener(ev, handler, { capture: true, passive: true }));
    this.removeUnlockListeners = () => {
      events.forEach((ev) => window.removeEventListener(ev, handler, { capture: true }));
    };
  }

  private markUnlocked(): void {
    if (this.unlocked) return;
    this.unlocked = true;
    this.removeUnlockListeners?.();
    this.removeUnlockListeners = null;
    this.emit();
  }

  private resumeContext(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'running') return;
    void ctx.resume().then(() => {
      if (ctx.state === 'running') this.markUnlocked();
    }).catch(() => { /* ждём следующего жеста */ });
  }

  // ───────────────────────────── внутреннее воспроизведение ─────────────────────────────

  private loadIndex(index: number): void {
    const track = this.tracks[index];
    if (!track) return;
    window.clearTimeout(this.reversePrepTimer);
    this.tapeToken++;
    this.currentIndex = index;
    if (!this.audio.paused) this.pauseMediaSilently();
    this.audio.src = track.src;
    this.audio.currentTime = 0;
    this.setRate(1);
  }

  /** Запуск с разгоном мотора (playbackRate 0.07 → 1 без сохранения высоты тона). */
  private startPlayback(spinUp: boolean): void {
    if (this.currentIndex < 0) return;
    const token = ++this.tapeToken;
    this.engaged = true;

    const ctx = this.ctx;
    if (ctx && this.tapeGain) {
      const t = ctx.currentTime;
      if (spinUp) {
        rampParam(this.tapeGain.gain, 0, t, 0, false);
        this.tapeGain.gain.linearRampToValueAtTime(1, t + (SPIN_UP_MS / 1000) * 0.85);
      } else {
        rampParam(this.tapeGain.gain, 1, t, 0.02, false);
      }
    }
    if (spinUp) this.setRate(MIN_RATE);

    let playPromise: Promise<void> | undefined;
    try {
      playPromise = this.audio.play();
    } catch {
      playPromise = Promise.reject(new Error('play failed'));
    }

    void Promise.resolve(playPromise).then(() => {
      if (token !== this.tapeToken) return;
      this.markUnlocked();
      if (spinUp) {
        // ease-out: мотор быстро набирает обороты и мягко выходит на номинал
        this.animateRate(MIN_RATE, 1, SPIN_UP_MS, token, (t) => 1 - Math.pow(1 - t, 2.4));
      }
    }).catch(() => {
      if (token !== this.tapeToken) return;
      this.engaged = false;
      this.setRate(1);
      if (ctx && this.tapeGain) rampParam(this.tapeGain.gain, 1, ctx.currentTime, 0, false);
      this.emit();
    });
  }

  /** Возобновить медиапоток без разгона (после реверса в режиме удержания). */
  private engageMedia(): void {
    this.engaged = true;
    this.setRate(1);
    if (this.ctx && this.tapeGain) rampParam(this.tapeGain.gain, 1, this.ctx.currentTime, 0.04, false);
    void this.audio.play().catch(() => {
      this.engaged = false;
      this.emit();
    });
  }

  /** Tape Stop: замедление ленты за ~260 мс с проседанием громкости, затем пауза. */
  private tapeStop(): void {
    const token = ++this.tapeToken;
    this.engaged = false;

    if (this.audio.paused) {
      this.setRate(1);
      return;
    }

    const ctx = this.ctx;
    if (!ctx || !this.tapeGain) {
      this.pauseMediaSilently();
      return;
    }

    const dur = TAPE_STOP_MS / 1000;
    const t = ctx.currentTime;
    rampParam(this.tapeGain.gain, 1, t, 0, false);
    this.tapeGain.gain.setTargetAtTime(0, t + dur * 0.35, dur * 0.22);

    this.animateRate(this.currentRate, MIN_RATE, TAPE_STOP_MS, token, (k) => k * k, () => {
      this.pauseMediaSilently();
      this.setRate(1);
    });
  }

  private pauseMediaSilently(): void {
    if (this.audio.paused) return;
    this.expectedPauses++;
    this.audio.pause();
  }

  private animateRate(
    from: number,
    to: number,
    durationMs: number,
    token: number,
    ease: (t: number) => number,
    done?: () => void
  ): void {
    const start = performance.now();
    const step = (): void => {
      if (token !== this.tapeToken) return;
      const k = clamp((performance.now() - start) / durationMs, 0, 1);
      this.setRate(from + (to - from) * ease(k));
      if (k >= 1) {
        done?.();
        return;
      }
      // setTimeout вместо rAF: в фоновой вкладке пауза всё равно завершится
      window.setTimeout(step, 16);
    };
    step();
  }

  private setRate(rate: number): void {
    const r = clamp(rate, 0.0625, 16);
    this.currentRate = r;
    try {
      this.audio.playbackRate = r;
    } catch {
      /* браузер не поддерживает такую скорость */
    }
  }

  private setPreservesPitch(preserve: boolean): void {
    const el = this.audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    el.preservesPitch = preserve;
    el.mozPreservesPitch = preserve;
    el.webkitPreservesPitch = preserve;
  }

  private now(): number {
    return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
  }

  private ensureGraph(): void {
    if (this.ctx) return;
    const Ctor = getAudioContextCtor();
    if (!Ctor) return;

    let ctx: AudioContext;
    try {
      ctx = new Ctor({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    this.ctx = ctx;

    ctx.addEventListener('statechange', () => {
      if (ctx.state === 'running') this.markUnlocked();
    });

    const media = ctx.createMediaElementSource(this.audio);
    this.tapeGain = ctx.createGain();
    this.busIn = ctx.createGain();
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.peaking = ctx.createBiquadFilter();
    this.peaking.type = 'peaking';
    this.peaking.frequency.value = 120;
    this.peaking.Q.value = 0.9;
    this.muffleGain = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.68;
    this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    this.muteGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = 0.55;

    media.connect(this.tapeGain);
    this.tapeGain.connect(this.busIn);
    this.busIn.connect(this.lowpass);
    this.lowpass.connect(this.peaking);
    this.peaking.connect(this.muffleGain);
    this.muffleGain.connect(this.analyser);
    this.analyser.connect(this.muteGain);
    this.sfxGain.connect(this.muteGain);
    this.muteGain.connect(ctx.destination);

    // Шорох ленты: зацикленный шум через полосовой фильтр, по умолчанию тишина
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = 2800;
    hissFilter.Q.value = 0.8;
    this.hissGain = ctx.createGain();
    this.hissGain.gain.value = 0;
    this.hissSource = ctx.createBufferSource();
    this.hissSource.buffer = this.getNoiseBuffer();
    this.hissSource.loop = true;
    this.hissSource.connect(hissFilter);
    hissFilter.connect(this.hissGain);
    this.hissGain.connect(this.busIn);
    this.hissSource.start();

    this.muteGain.gain.value = this.muted ? 0 : 1;
    this.audio.muted = false;
    this.applyMuffle(0);

    if (ctx.state === 'running') this.markUnlocked();
  }

  private applyMuffle(durationSec: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.lowpass || !this.peaking || !this.muffleGain) return;
    const mode: MuffleMode = this.modalFocus ? 'deep' : this.tabMuffled ? 'room' : 'clean';
    const p = MUFFLE_PRESETS[mode];
    const now = ctx.currentTime;
    const d = Math.max(0, durationSec);
    rampParam(this.lowpass.frequency, p.freq, now, d, true);
    rampParam(this.lowpass.Q, p.q, now, d, false);
    rampParam(this.peaking.gain, p.boostDb, now, d, false);
    rampParam(this.muffleGain.gain, p.gain, now, d, false);
  }

  private setHiss(level: number): void {
    if (!this.ctx || !this.hissGain) return;
    this.hissGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.04);
  }

  private getNoiseBuffer(): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const ctx = this.ctx as AudioContext;
    const length = Math.floor(ctx.sampleRate * 1.0);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;
    return buffer;
  }

  // ───────────────────────────── Media Session ─────────────────────────────

  private installMediaSession(): void {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (action: MediaSessionAction, fn: () => void): void => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        /* действие не поддерживается */
      }
    };
    set('play', () => this.play());
    set('pause', () => this.pause());
    set('nexttrack', () => this.next());
    set('previoustrack', () => this.prev());
  }

  private updateMediaSession(): void {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const track = this.tracks[this.currentIndex];
    if (!track) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || 'aDelete',
        artwork: track.cover ? [{ src: track.cover, sizes: '512x512' }] : [],
      });
    } catch {
      /* не критично */
    }
  }

  private emit(): void {
    const snapshot = this.getState();
    this.listeners.forEach((fn) => fn(snapshot));
  }

  public dispose(): void {
    window.clearTimeout(this.reversePrepTimer);
    this.tapeToken++;
    if (this.scrub) this.cancelScrub();
    this.removeUnlockListeners?.();
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    try {
      this.hissSource?.stop();
    } catch {
      /* уже остановлен */
    }
    void this.ctx?.close().catch(() => { /* ignore */ });
    this.ctx = null;
    this.reverseCache.clear();
    this.listeners.clear();
  }
}
