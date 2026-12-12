const MUFFLE_PRESETS = {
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
export function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0)
        return '0:00';
    const total = Math.floor(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}
function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}
/** Плавный переход AudioParam от текущего (в т.ч. промежуточного) значения. */
function rampParam(param, target, now, durationSec, exponential) {
    if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
    }
    else {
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
    }
    else {
        param.linearRampToValueAtTime(target, end);
    }
}
function getAudioContextCtor() {
    return window.AudioContext ??
        window.webkitAudioContext;
}
function getOfflineContextCtor() {
    return window.OfflineAudioContext ??
        window.webkitOfflineAudioContext;
}
function readStoredMute() {
    try {
        return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
    }
    catch {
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
    audio;
    ctx = null;
    tapeGain = null;
    busIn = null;
    lowpass = null;
    peaking = null;
    muffleGain = null;
    analyser = null;
    muteGain = null;
    sfxGain = null;
    hissGain = null;
    hissSource = null;
    noiseBuffer = null;
    freqData = null;
    tracks = [];
    currentIndex = -1;
    loaded = false;
    wantsPlay = false;
    engaged = false;
    unlocked = false;
    muted;
    tabMuffled = true;
    modalFocus = false;
    currentRate = 1;
    tapeToken = 0;
    expectedPauses = 0;
    reversePrepTimer = 0;
    removeUnlockListeners = null;
    scrub = null;
    reverseCache = new Map();
    reverseJobs = new Map();
    reverseCacheLimit;
    bassAvg = 0;
    midAvg = 0;
    highAvg = 0;
    spectrumScratch = new Float32Array(0);
    listeners = new Set();
    constructor() {
        this.audio = new Audio();
        this.audio.crossOrigin = 'anonymous';
        this.audio.preload = 'auto';
        this.setPreservesPitch(false);
        this.muted = readStoredMute();
        const deviceMemory = navigator.deviceMemory ?? 4;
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
            }
            else if (!this.scrub && this.engaged) {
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
            }
            else {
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
    getState() {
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
    get isPlaying() {
        return this.wantsPlay && this.engaged;
    }
    subscribe(listener) {
        this.listeners.add(listener);
        listener(this.getState());
        return () => {
            this.listeners.delete(listener);
        };
    }
    getCurrentTrack() {
        return this.tracks[this.currentIndex] ?? null;
    }
    getDuration() {
        const d = this.audio.duration;
        return Number.isFinite(d) && d > 0 ? d : 0;
    }
    /** Позиция с учётом виртуального реверса (во время перемотки назад). */
    getPosition() {
        const s = this.scrub;
        if (s && s.mode === 'reverse')
            return this.virtualPos(s);
        return this.audio.currentTime || 0;
    }
    /** Линейная скорость ленты для визуала: 0 — стоп, 1 — норма, <0 — реверс, >1 — протяжка. */
    getTapeSpeed() {
        const s = this.scrub;
        if (s) {
            if (s.mode === 'reverse')
                return s.posRate;
            if (s.mode === 'forward')
                return this.currentRate;
        }
        if (this.audio.paused)
            return 0;
        return this.currentRate;
    }
    isMuted() {
        return this.muted;
    }
    isUnlocked() {
        return this.unlocked;
    }
    // ───────────────────────────── плейлист ─────────────────────────────
    /** Первый вызов выбирает случайный стартовый трек (воспроизведение — после первого жеста). */
    setTracks(tracks) {
        const isFirst = this.tracks.length === 0 && tracks.length > 0;
        this.tracks = tracks;
        this.loaded = true;
        if (isFirst) {
            const idx = Math.floor(Math.random() * tracks.length);
            this.loadIndex(idx);
            this.wantsPlay = true;
        }
        else if (this.currentIndex >= tracks.length) {
            this.currentIndex = -1;
        }
        this.updateMediaSession();
        this.emit();
    }
    /** Метаданные треков обновились (ID3 / обложки) — просто переслать подписчикам. */
    refreshTracks() {
        this.updateMediaSession();
        this.emit();
    }
    // ───────────────────────────── транспорт ─────────────────────────────
    play() {
        if (this.tracks.length === 0)
            return;
        if (this.currentIndex < 0)
            this.loadIndex(0);
        if (this.scrub)
            this.cancelScrub();
        this.wantsPlay = true;
        this.ensureGraph();
        this.resumeContext();
        if (!this.engaged || this.audio.paused)
            this.startPlayback(true);
        this.emit();
    }
    pause() {
        if (this.scrub)
            this.cancelScrub();
        this.wantsPlay = false;
        this.tapeStop();
        this.emit();
    }
    togglePlay() {
        if (this.isPlaying)
            this.pause();
        else
            this.play();
    }
    togglePlayPause() {
        this.togglePlay();
    }
    playIndex(index, autoplay = true) {
        const track = this.tracks[index];
        if (!track)
            return;
        if (this.scrub)
            this.cancelScrub();
        if (index === this.currentIndex && this.audio.src) {
            if (autoplay && !this.isPlaying)
                this.play();
            return;
        }
        this.loadIndex(index);
        if (autoplay) {
            this.wantsPlay = true;
            this.ensureGraph();
            this.resumeContext();
            this.startPlayback(true);
        }
        else {
            this.engaged = false;
        }
        this.updateMediaSession();
        this.emit();
    }
    next() {
        if (this.tracks.length === 0)
            return;
        const base = this.currentIndex < 0 ? -1 : this.currentIndex;
        this.playIndex((base + 1) % this.tracks.length, true);
    }
    prev() {
        if (this.tracks.length === 0)
            return;
        if (this.getPosition() > 3 && this.currentIndex >= 0) {
            if (this.scrub)
                this.cancelScrub();
            this.audio.currentTime = 0;
            if (!this.isPlaying)
                this.play();
            this.emit();
            return;
        }
        const idx = this.currentIndex <= 0 ? this.tracks.length - 1 : this.currentIndex - 1;
        this.playIndex(idx, true);
    }
    seek(ratio) {
        const d = this.getDuration();
        if (d <= 0)
            return;
        this.audio.currentTime = clamp(ratio, 0, 1) * d;
        this.emit();
    }
    // ───────────────────────────── громкость / окружение ─────────────────────────────
    setMuted(muted) {
        this.muted = muted;
        try {
            localStorage.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
        }
        catch {
            /* приватный режим */
        }
        if (this.ctx && this.muteGain) {
            rampParam(this.muteGain.gain, muted ? 0 : 1, this.ctx.currentTime, 0.14, false);
            this.audio.muted = false;
        }
        else {
            this.audio.muted = muted;
        }
        this.emit();
    }
    toggleMute() {
        this.setMuted(!this.muted);
    }
    /** Эффект «из соседней комнаты»: true — глухо (Home и прочие вкладки), false — чисто (Music). */
    setMuffle(isMuffled, durationSec = 0.65) {
        this.tabMuffled = isMuffled;
        this.applyMuffle(durationSec);
    }
    /** Модалка / карточка «Подробнее» поверх контента — глубокий muffle вне зависимости от вкладки. */
    setModalFocus(active, durationSec = 0.5) {
        this.modalFocus = active;
        this.applyMuffle(durationSec);
    }
    // ───────────────────────────── анализ ─────────────────────────────
    getAnalyser() {
        return this.analyser;
    }
    getFrequencyData() {
        if (!this.analyser || !this.freqData)
            return null;
        this.analyser.getByteFrequencyData(this.freqData);
        return this.freqData;
    }
    get isSounding() {
        return (!this.audio.paused || this.scrub !== null) && this.analyser !== null && this.freqData !== null;
    }
    getAudioBands() {
        if (!this.isSounding || !this.analyser || !this.freqData) {
            this.bassAvg *= 0.9;
            this.midAvg *= 0.9;
            this.highAvg *= 0.9;
            return { bass: 0, mid: 0, high: 0, pulse: 0 };
        }
        this.analyser.getByteFrequencyData(this.freqData);
        const data = this.freqData;
        const len = data.length;
        const clamp01 = (v) => {
            if (!Number.isFinite(v) || v <= 0)
                return 0;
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
    fillSpectrumBars(out) {
        const count = out.length;
        if (count === 0)
            return false;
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
                if (v > maxVal)
                    maxVal = v;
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
    beginScrub() {
        if (this.scrub || this.currentIndex < 0)
            return;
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
        }
        else if (!wasPlaying && !this.audio.paused) {
            // жест прервал незавершённый tape stop — дожимаем паузу
            this.pauseMediaSilently();
        }
        void this.prepareReverse(this.currentIndex);
        this.emit();
    }
    /** value ∈ [-1, 1]: отрицательное — реальный реверс, положительное — протяжка вперёд (если играло). */
    updateScrub(value) {
        const s = this.scrub;
        if (!s)
            return;
        const v = clamp(value, -1, 1);
        const mode = v < -SCRUB_DEADZONE ? 'reverse' : v > SCRUB_DEADZONE && s.wasPlaying ? 'forward' : 'idle';
        if (mode !== s.mode)
            this.switchScrubMode(s, mode);
        if (mode === 'reverse') {
            const k = (-v - SCRUB_DEADZONE) / (1 - SCRUB_DEADZONE);
            const speed = 0.9 + k * 2.1;
            this.setReverseSpeed(s, speed);
            this.setHiss(0.02 + k * 0.035);
        }
        else if (mode === 'forward') {
            const k = (v - SCRUB_DEADZONE) / (1 - SCRUB_DEADZONE);
            const rate = 1 + k * (MAX_FORWARD_RATE - 1);
            this.setRate(rate);
            s.speed = rate;
            this.setHiss(0.008 + k * 0.022);
        }
        else {
            this.setHiss(0);
        }
    }
    /** Конец жеста: фиксируем позицию; если до жеста играло — продолжаем с разгоном. */
    endScrub() {
        const s = this.scrub;
        if (!s)
            return;
        if (s.mode === 'reverse') {
            const pos = this.virtualPos(s);
            this.stopReverseVoices(s);
            this.scrub = null;
            this.audio.currentTime = pos;
            if (s.wasPlaying && this.wantsPlay)
                this.startPlayback(true);
        }
        else if (s.mode === 'forward') {
            this.scrub = null;
            const token = ++this.tapeToken;
            this.animateRate(this.currentRate, 1, 220, token, (t) => 1 - Math.pow(1 - t, 3));
        }
        else {
            this.scrub = null;
        }
        this.setHiss(0);
        this.emit();
    }
    /** Прервать жест без возобновления (смена трека, пауза). */
    cancelScrub() {
        const s = this.scrub;
        if (!s)
            return;
        if (s.mode === 'reverse') {
            const pos = this.virtualPos(s);
            this.stopReverseVoices(s);
            this.audio.currentTime = pos;
        }
        this.scrub = null;
        this.setRate(1);
        this.setHiss(0);
    }
    switchScrubMode(s, next) {
        const now = this.now();
        // выход из текущего режима
        if (s.mode === 'reverse') {
            const pos = this.virtualPos(s);
            this.stopReverseVoices(s);
            this.audio.currentTime = pos;
        }
        else if (s.mode === 'forward') {
            this.setRate(1);
        }
        s.mode = next;
        if (next === 'reverse') {
            if (!this.audio.paused) {
                if (this.ctx && this.tapeGain)
                    rampParam(this.tapeGain.gain, 0, this.ctx.currentTime, 0.03, false);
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
            }
            else {
                this.startRewindSynth(s);
            }
        }
        else if (next === 'forward' || (next === 'idle' && s.wasPlaying)) {
            if (this.audio.paused && this.wantsPlay)
                this.engageMedia();
        }
    }
    virtualPos(s) {
        const d = this.getDuration();
        const pos = s.pos + (this.now() - s.anchor) * s.posRate;
        return clamp(pos, 0, d > 0 ? d : Math.max(0, pos));
    }
    setReverseSpeed(s, speed) {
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
    startReverseSource(s, buffer) {
        const ctx = this.ctx;
        const bus = this.busIn;
        if (!ctx || !bus)
            return;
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
    startRewindSynth(s) {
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
    stopReverseVoices(s) {
        const ctx = this.ctx;
        const t = ctx?.currentTime ?? 0;
        if (s.revSource && s.revGain && ctx) {
            const src = s.revSource;
            rampParam(s.revGain.gain, 0, t, 0.035, false);
            try {
                src.stop(t + 0.05);
            }
            catch {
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
            }
            catch {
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
    prepareReverse(index) {
        const track = this.tracks[index];
        if (!track)
            return Promise.resolve(null);
        const key = track.src;
        const cached = this.reverseCache.get(key);
        if (cached) {
            this.reverseCache.delete(key);
            this.reverseCache.set(key, cached);
            return Promise.resolve(cached);
        }
        const pending = this.reverseJobs.get(key);
        if (pending)
            return pending;
        const Offline = getOfflineContextCtor();
        if (!Offline)
            return Promise.resolve(null);
        const job = (async () => {
            try {
                const res = await fetch(key);
                if (!res.ok)
                    return null;
                const data = await res.arrayBuffer();
                const decoder = new Offline(2, 1, REVERSE_SAMPLE_RATE);
                const buffer = await decoder.decodeAudioData(data);
                for (let c = 0; c < buffer.numberOfChannels; c++) {
                    buffer.getChannelData(c).reverse();
                }
                this.reverseCache.set(key, buffer);
                while (this.reverseCache.size > this.reverseCacheLimit) {
                    const oldest = this.reverseCache.keys().next().value;
                    if (oldest === undefined)
                        break;
                    this.reverseCache.delete(oldest);
                }
                return buffer;
            }
            catch {
                return null;
            }
            finally {
                this.reverseJobs.delete(key);
            }
        })();
        this.reverseJobs.set(key, job);
        return job;
    }
    scheduleReversePrep() {
        window.clearTimeout(this.reversePrepTimer);
        const index = this.currentIndex;
        this.reversePrepTimer = window.setTimeout(() => {
            if (index !== this.currentIndex)
                return;
            const run = () => {
                void this.prepareReverse(index);
            };
            if (typeof window.requestIdleCallback === 'function') {
                window.requestIdleCallback(run, { timeout: 2500 });
            }
            else {
                run();
            }
        }, 1400);
    }
    // ───────────────────────────── SFX ─────────────────────────────
    /** Короткий пластиковый щелчок, синтезированный Web Audio (уважает mute). */
    playSfx(kind) {
        const ctx = this.ctx;
        if (this.muted || !ctx || ctx.state !== 'running' || !this.sfxGain)
            return;
        const noise = this.getNoiseBuffer();
        const t0 = ctx.currentTime + 0.004;
        const cfg = kind === 'insert'
            ? { band: 2300, q: 1.6, peak: 0.22, decay: 0.045, thump: 190, thumpGain: 0.12, second: 0.055 }
            : kind === 'drop'
                ? { band: 1500, q: 1.1, peak: 0.2, decay: 0.07, thump: 140, thumpGain: 0.16, second: 0.038 }
                : { band: 3400, q: 2.2, peak: 0.1, decay: 0.025, thump: 260, thumpGain: 0.05, second: 0 };
        const click = (at, scale) => {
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
            g.connect(this.sfxGain);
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
            og.connect(this.sfxGain);
            osc.start(at);
            osc.stop(at + 0.09);
            osc.addEventListener('ended', () => {
                osc.disconnect();
                og.disconnect();
            });
        };
        click(t0, 1);
        if (cfg.second > 0)
            click(t0 + cfg.second, 0.55);
    }
    // ───────────────────────────── разблокировка ─────────────────────────────
    /**
     * Разблокировка AudioContext на первом жесте. Элементы с `[data-audio-gesture]`
     * сами решают, запускать ли музыку (например, тап по кассете), — им разблокируем только контекст.
     */
    unlock(autoplay = true) {
        this.ensureGraph();
        this.resumeContext();
        if (autoplay && this.wantsPlay && !this.engaged && this.currentIndex >= 0) {
            this.startPlayback(true);
            this.emit();
        }
    }
    installUnlockListeners() {
        const events = ['pointerdown', 'pointerup', 'click', 'keydown', 'touchend', 'touchstart', 'wheel'];
        const handler = (e) => {
            if (this.unlocked)
                return;
            const target = e.target instanceof Element ? e.target : null;
            const selfManaged = target?.closest('[data-audio-gesture]') !== null && target !== null;
            this.unlock(!selfManaged);
        };
        events.forEach((ev) => window.addEventListener(ev, handler, { capture: true, passive: true }));
        this.removeUnlockListeners = () => {
            events.forEach((ev) => window.removeEventListener(ev, handler, { capture: true }));
        };
    }
    markUnlocked() {
        if (this.unlocked)
            return;
        this.unlocked = true;
        this.removeUnlockListeners?.();
        this.removeUnlockListeners = null;
        this.emit();
    }
    resumeContext() {
        const ctx = this.ctx;
        if (!ctx || ctx.state === 'running')
            return;
        void ctx.resume().then(() => {
            if (ctx.state === 'running')
                this.markUnlocked();
        }).catch(() => { });
    }
    // ───────────────────────────── внутреннее воспроизведение ─────────────────────────────
    loadIndex(index) {
        const track = this.tracks[index];
        if (!track)
            return;
        window.clearTimeout(this.reversePrepTimer);
        this.tapeToken++;
        this.currentIndex = index;
        if (!this.audio.paused)
            this.pauseMediaSilently();
        this.audio.src = track.src;
        this.audio.currentTime = 0;
        this.setRate(1);
    }
    /** Запуск с разгоном мотора (playbackRate 0.07 → 1 без сохранения высоты тона). */
    startPlayback(spinUp) {
        if (this.currentIndex < 0)
            return;
        const token = ++this.tapeToken;
        this.engaged = true;
        const ctx = this.ctx;
        if (ctx && this.tapeGain) {
            const t = ctx.currentTime;
            if (spinUp) {
                rampParam(this.tapeGain.gain, 0, t, 0, false);
                this.tapeGain.gain.linearRampToValueAtTime(1, t + (SPIN_UP_MS / 1000) * 0.85);
            }
            else {
                rampParam(this.tapeGain.gain, 1, t, 0.02, false);
            }
        }
        if (spinUp)
            this.setRate(MIN_RATE);
        let playPromise;
        try {
            playPromise = this.audio.play();
        }
        catch {
            playPromise = Promise.reject(new Error('play failed'));
        }
        void Promise.resolve(playPromise).then(() => {
            if (token !== this.tapeToken)
                return;
            this.markUnlocked();
            if (spinUp) {
                // ease-out: мотор быстро набирает обороты и мягко выходит на номинал
                this.animateRate(MIN_RATE, 1, SPIN_UP_MS, token, (t) => 1 - Math.pow(1 - t, 2.4));
            }
        }).catch(() => {
            if (token !== this.tapeToken)
                return;
            this.engaged = false;
            this.setRate(1);
            if (ctx && this.tapeGain)
                rampParam(this.tapeGain.gain, 1, ctx.currentTime, 0, false);
            this.emit();
        });
    }
    /** Возобновить медиапоток без разгона (после реверса в режиме удержания). */
    engageMedia() {
        this.engaged = true;
        this.setRate(1);
        if (this.ctx && this.tapeGain)
            rampParam(this.tapeGain.gain, 1, this.ctx.currentTime, 0.04, false);
        void this.audio.play().catch(() => {
            this.engaged = false;
            this.emit();
        });
    }
    /** Tape Stop: замедление ленты за ~260 мс с проседанием громкости, затем пауза. */
    tapeStop() {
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
    pauseMediaSilently() {
        if (this.audio.paused)
            return;
        this.expectedPauses++;
        this.audio.pause();
    }
    animateRate(from, to, durationMs, token, ease, done) {
        const start = performance.now();
        const step = () => {
            if (token !== this.tapeToken)
                return;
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
    setRate(rate) {
        const r = clamp(rate, 0.0625, 16);
        this.currentRate = r;
        try {
            this.audio.playbackRate = r;
        }
        catch {
            /* браузер не поддерживает такую скорость */
        }
    }
    setPreservesPitch(preserve) {
        const el = this.audio;
        el.preservesPitch = preserve;
        el.mozPreservesPitch = preserve;
        el.webkitPreservesPitch = preserve;
    }
    now() {
        return this.ctx ? this.ctx.currentTime : performance.now() / 1000;
    }
    ensureGraph() {
        if (this.ctx)
            return;
        const Ctor = getAudioContextCtor();
        if (!Ctor)
            return;
        let ctx;
        try {
            ctx = new Ctor({ latencyHint: 'interactive' });
        }
        catch {
            return;
        }
        this.ctx = ctx;
        ctx.addEventListener('statechange', () => {
            if (ctx.state === 'running')
                this.markUnlocked();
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
        if (ctx.state === 'running')
            this.markUnlocked();
    }
    applyMuffle(durationSec) {
        const ctx = this.ctx;
        if (!ctx || !this.lowpass || !this.peaking || !this.muffleGain)
            return;
        const mode = this.modalFocus ? 'deep' : this.tabMuffled ? 'room' : 'clean';
        const p = MUFFLE_PRESETS[mode];
        const now = ctx.currentTime;
        const d = Math.max(0, durationSec);
        rampParam(this.lowpass.frequency, p.freq, now, d, true);
        rampParam(this.lowpass.Q, p.q, now, d, false);
        rampParam(this.peaking.gain, p.boostDb, now, d, false);
        rampParam(this.muffleGain.gain, p.gain, now, d, false);
    }
    setHiss(level) {
        if (!this.ctx || !this.hissGain)
            return;
        this.hissGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.04);
    }
    getNoiseBuffer() {
        if (this.noiseBuffer)
            return this.noiseBuffer;
        const ctx = this.ctx;
        const length = Math.floor(ctx.sampleRate * 1.0);
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++)
            data[i] = Math.random() * 2 - 1;
        this.noiseBuffer = buffer;
        return buffer;
    }
    // ───────────────────────────── Media Session ─────────────────────────────
    installMediaSession() {
        if (!('mediaSession' in navigator))
            return;
        const ms = navigator.mediaSession;
        const set = (action, fn) => {
            try {
                ms.setActionHandler(action, fn);
            }
            catch {
                /* действие не поддерживается */
            }
        };
        set('play', () => this.play());
        set('pause', () => this.pause());
        set('nexttrack', () => this.next());
        set('previoustrack', () => this.prev());
    }
    updateMediaSession() {
        if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined')
            return;
        const track = this.tracks[this.currentIndex];
        if (!track)
            return;
        try {
            navigator.mediaSession.metadata = new MediaMetadata({
                title: track.title,
                artist: track.artist,
                album: track.album || 'aDelete',
                artwork: track.cover ? [{ src: track.cover, sizes: '512x512' }] : [],
            });
        }
        catch {
            /* не критично */
        }
    }
    emit() {
        const snapshot = this.getState();
        this.listeners.forEach((fn) => fn(snapshot));
    }
    dispose() {
        window.clearTimeout(this.reversePrepTimer);
        this.tapeToken++;
        if (this.scrub)
            this.cancelScrub();
        this.removeUnlockListeners?.();
        this.audio.pause();
        this.audio.removeAttribute('src');
        this.audio.load();
        try {
            this.hissSource?.stop();
        }
        catch {
            /* уже остановлен */
        }
        void this.ctx?.close().catch(() => { });
        this.ctx = null;
        this.reverseCache.clear();
        this.listeners.clear();
    }
}
//# sourceMappingURL=audio.js.map