const MUFFLE_PRESETS = {
    clean: { freq: 20000, q: 0.707, boostDb: 0, gain: 1 },
    room: { freq: 500, q: 1.05, boostDb: 3.5, gain: 0.8 },
    deep: { freq: 380, q: 1.2, boostDb: 4.5, gain: 0.64 },
};
const TAPE_STOP_MS = 2400;
const TAPE_STOP_FADE_TAIL_SEC = 0.4;
const SPIN_UP_MS = 2200;
const SPIN_UP_GAIN_SEC = 0.22;
const TAPE_CATCH_MS = 650;
const TAPE_CATCH_START_RATE = 0.28;
const SWITCH_WHIP_MS = 220;
const SKIP_WIND_MS = 260;
const SKIP_WIND_PEAK = 7.5;
const MIN_RATE = 0.065;
const MAX_FORWARD_RATE = 2.6;
const REVERSE_SAMPLE_RATE = 22050;
const SCRUB_DEADZONE = 0.1;
const SYNTH_REWIND_FACTOR = 2.6;
const MUTE_STORAGE_KEY = 'audioMuted';
const BASS_WEIGHTS = [0.5, 1.0, 1.0, 1.0, 1.0, 0.6];
// Equal-power кроссфейды для 02 // Me
const ME_CURVE_POINTS = 96;
const ME_XFADE_CASSETTE_SEC = 1.7;
const ME_XFADE_CHAPTER_SEC = 1.5;
const ME_TOGGLE_FADE_SEC = 0.22;
const ME_READY_TIMEOUT_MS = 1200;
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
/** Гарантированно сбрасывает запланированные переходы, фиксирует текущее значение и линейно доводит AudioParam до цели. */
function anchorAndRampLinear(param, target, now, durationSec) {
    const current = Number.isFinite(param.value) ? param.value : target;
    param.cancelScheduledValues(now);
    param.setValueAtTime(current, now);
    if (durationSec <= 0.008) {
        param.setValueAtTime(target, now);
        return;
    }
    param.linearRampToValueAtTime(target, now + durationSec);
}
function createGainTrack(initial) {
    return { from: initial, to: initial, startTime: 0, duration: 0, shape: 'in' };
}
function sampleGainTrack(track, now) {
    if (track.duration <= 0.001 || now >= track.startTime + track.duration) {
        return track.to;
    }
    if (now <= track.startTime) {
        return track.from;
    }
    const u = clamp((now - track.startTime) / track.duration, 0, 1);
    if (track.shape === 'in') {
        return track.from + (track.to - track.from) * Math.sin(u * Math.PI * 0.5);
    }
    return track.to + (track.from - track.to) * Math.cos(u * Math.PI * 0.5);
}
function setGainImmediate(param, track, value, now) {
    const v = clamp(value, 0, 1);
    // cancelScheduledValues(0) отменяет и уже запущенные активные setValueCurveAtTime (startTime < now),
    // иначе при быстром свайпе туда-обратно старая кривая может перетереть новый фейд или уронить Gain в 0
    param.cancelScheduledValues(0);
    param.setValueAtTime(v, now);
    track.from = v;
    track.to = v;
    track.startTime = now;
    track.duration = 0;
    track.shape = v >= 0.5 ? 'in' : 'out';
}
/**
 * Бесшовный equal-power фейд через setValueCurveAtTime (Math.sin для нарастания, Math.cos для затухания):
 * - считывает точное текущее значение (без скачков при перехвате на лету);
 * - отменяет все прошлые/активные кривые через cancelScheduledValues(0), чтобы не ловить overlap при быстром свайпе;
 * - фиксирует точку старта на `now`, а кривую запускает с `now + 0.001` (защита от NotSupportedError в Safari/Firefox/Chrome);
 * - масштабирует длительность пропорционально остатку, если перехват произошёл посреди фейда.
 */
function scheduleEqualPowerFade(param, track, target, now, baseDurationSec, shape, scaleByRemaining = true) {
    const goal = clamp(target, 0, 1);
    const current = clamp(sampleGainTrack(track, now), 0, 1);
    const delta = Math.abs(goal - current);
    param.cancelScheduledValues(0);
    param.setValueAtTime(current, now);
    if (baseDurationSec <= 0.012 || delta <= 0.0015) {
        param.setValueAtTime(goal, now);
        track.from = goal;
        track.to = goal;
        track.startTime = now;
        track.duration = 0;
        track.shape = shape;
        return 0;
    }
    const effectiveDur = scaleByRemaining
        ? Math.max(0.14, baseDurationSec * clamp(delta, 0.16, 1))
        : baseDurationSec;
    const curve = new Float32Array(ME_CURVE_POINTS);
    const denom = ME_CURVE_POINTS - 1;
    if (shape === 'in') {
        for (let i = 0; i < ME_CURVE_POINTS; i++) {
            const u = i / denom;
            curve[i] = current + (goal - current) * Math.sin(u * Math.PI * 0.5);
        }
    }
    else {
        for (let i = 0; i < ME_CURVE_POINTS; i++) {
            const u = i / denom;
            curve[i] = goal + (current - goal) * Math.cos(u * Math.PI * 0.5);
        }
    }
    curve[0] = current;
    curve[denom] = goal;
    const curveStart = now + 0.001;
    try {
        param.setValueCurveAtTime(curve, curveStart, effectiveDur);
    }
    catch {
        param.linearRampToValueAtTime(goal, curveStart + effectiveDur);
    }
    track.from = current;
    track.to = goal;
    track.startTime = curveStart;
    track.duration = effectiveDur;
    track.shape = shape;
    return effectiveDur;
}
/** Ждёт фактической готовности буфера (<audio> readyState >= 2), чтобы фейд-ин не «выстреливал» в середине кривой. */
function waitForMediaDataReady(el, isStale, timeoutMs = ME_READY_TIMEOUT_MS) {
    if (isStale())
        return Promise.resolve(false);
    if (el.readyState >= 2)
        return Promise.resolve(true);
    return new Promise((resolve) => {
        let done = false;
        const finish = (ok) => {
            if (done)
                return;
            done = true;
            window.clearTimeout(timer);
            el.removeEventListener('canplay', onReady);
            el.removeEventListener('playing', onReady);
            el.removeEventListener('loadeddata', onReady);
            el.removeEventListener('timeupdate', onReady);
            el.removeEventListener('error', onFail);
            resolve(ok && !isStale());
        };
        const onReady = () => {
            if (isStale()) {
                finish(false);
            }
            else if (el.readyState >= 2) {
                finish(true);
            }
        };
        const onFail = () => finish(false);
        const timer = window.setTimeout(() => finish(!isStale()), timeoutMs);
        el.addEventListener('canplay', onReady);
        el.addEventListener('playing', onReady);
        el.addEventListener('loadeddata', onReady);
        el.addEventListener('timeupdate', onReady);
        el.addEventListener('error', onFail);
    });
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
    cassetteDuckGain = null;
    cassetteDuckTrack = createGainTrack(1);
    meChapterMaster = null;
    meChapterSlots;
    meActiveSlotIdx = 0;
    mePendingChapterParams = null;
    meOneShotAnalyser = null;
    meOneShotFreqData = null;
    meOneShotSource = null;
    meOneShotPlaying = false;
    meOneShotDuckTimer = 0;
    analyser = null;
    muteGain = null;
    sfxGain = null;
    sfxLimiter = null;
    lisRewindStopper = null;
    hissGain = null;
    hissSource = null;
    noiseBuffer = null;
    freqData = null;
    tracks = [];
    activeTag = null;
    currentIndex = -1;
    loaded = false;
    /** Единственный честный флаг намерения пользователя слушать музыку (меняется ТОЛЬКО по явному действию). */
    playingIntent = false;
    wantsPlay = false;
    engaged = false;
    unlocked = false;
    muted;
    tabMuffled = true;
    modalFocus = false;
    currentRate = 1;
    meChapterParams = null;
    meUsingChapterTrack = false;
    meUserPaused = false;
    meCassetteOverride = false;
    mePausedCassette = false;
    meSavedCassetteTime = 0;
    meDuckPauseTimer = 0;
    meDuckVersion = 0;
    meChapterToken = 0;
    /** Монотонный токен аудио-переходов: отсекает устаревшие таймеры пауз/кроссфейдов при быстрых свайпах. */
    transitionToken = 0;
    meBufferCache = new Map();
    meMissingUrls = new Set();
    meBufferJobs = new Map();
    tapeToken = 0;
    expectedPauses = 0;
    reversePrepTimer = 0;
    startHoldUntil = 0;
    startHoldTimer = 0;
    skipWindSpeed = 0;
    skipWindStart = 0;
    skipWindDir = 0;
    skipWindSeq = 0;
    progressScrubbing = false;
    disposed = false;
    bandsOut = { bass: 0, mid: 0, high: 0, pulse: 0 };
    skipImpulseOut = {
        seq: 0,
        dir: 0,
        strength: 0,
    };
    scrub = null;
    reverseCache = new Map();
    reverseJobs = new Map();
    reverseCacheLimit;
    bassAvg = 0;
    midAvg = 0;
    highAvg = 0;
    spectrumScratch = new Float32Array(0);
    spectrumStartBins = new Uint16Array(0);
    spectrumEndBins = new Uint16Array(0);
    spectrumBinLen = 0;
    listeners = new Set();
    constructor() {
        this.audio = new Audio();
        this.audio.crossOrigin = 'anonymous';
        this.audio.preload = 'metadata';
        this.setPreservesPitch(false);
        this.muted = readStoredMute();
        const makeMeSlot = () => {
            const el = new Audio();
            el.crossOrigin = 'anonymous';
            el.loop = true;
            el.preload = 'none';
            return {
                audio: el,
                source: null,
                gain: null,
                gainTrack: createGainTrack(0),
                fadeTimer: 0,
                url: '',
                version: 0,
            };
        };
        this.meChapterSlots = [makeMeSlot(), makeMeSlot()];
        const deviceMemory = navigator.deviceMemory ?? 4;
        const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
        this.reverseCacheLimit = deviceMemory <= 4 || coarse ? 1 : 2;
        this.audio.addEventListener('play', () => {
            const ctxLive = !this.ctx || this.ctx.state === 'running';
            if (!this.engaged && !this.scrub && ctxLive) {
                // Внешний запуск (media keys / системный плеер)
                this.engaged = true;
                this.wantsPlay = true;
                this.playingIntent = true;
                this.meUserPaused = false;
            }
            this.emit();
        });
        this.audio.addEventListener('playing', () => {
            // не качаем весь файл второй раз на старте — реверс подгрузится лениво в beginScrub()
        });
        this.audio.addEventListener('pause', () => {
            if (this.expectedPauses > 0) {
                this.expectedPauses--;
            }
            else if (!this.scrub && !this.progressScrubbing && this.engaged) {
                // Внешняя пауза (наушники, системный плеер)
                this.engaged = false;
                this.wantsPlay = false;
                if (!this.mePausedCassette && !this.meUsingChapterTrack) {
                    this.playingIntent = false;
                }
            }
            this.emit();
        });
        this.audio.addEventListener('timeupdate', () => this.emit());
        this.audio.addEventListener('loadedmetadata', () => this.emit());
        this.audio.addEventListener('durationchange', () => this.emit());
        this.audio.addEventListener('ended', () => {
            if (this.progressScrubbing) {
                const d = this.getDuration();
                if (d > 0)
                    this.audio.currentTime = Math.max(0, d - 0.08);
                return;
            }
            if (this.tracks.length > 1) {
                this.next();
            }
            else {
                this.engaged = false;
                this.wantsPlay = false;
                this.playingIntent = false;
                this.emit();
            }
        });
        this.audio.addEventListener('error', () => {
            this.engaged = false;
            this.emit();
        });
        this.installMediaSession();
    }
    // ───────────────────────────── состояние ─────────────────────────────
    getState() {
        return {
            tracks: this.tracks,
            currentIndex: this.currentIndex,
            isPlaying: this.isPlaying,
            isAnyPlaying: this.isAnyPlaying,
            isMeChapterPlaying: this.meUsingChapterTrack,
            hasMeChapterAudio: Boolean(this.meChapterParams?.src && this.meChapterParams.mode !== 'oneshot'),
            currentTime: this.getPosition(),
            duration: this.getDuration(),
            loaded: this.loaded,
            muted: this.muted,
            unlocked: this.unlocked,
            scrubbing: this.scrub !== null,
        };
    }
    get isPlaying() {
        const mediaLive = !this.audio.paused || this.scrub !== null;
        const ctxLive = !this.ctx || this.ctx.state === 'running';
        return this.wantsPlay && this.engaged && !this.mePausedCassette && mediaLive && ctxLive;
    }
    get isAnyPlaying() {
        return this.isPlaying || this.meUsingChapterTrack;
    }
    get isMeChapterPlaying() {
        return this.meUsingChapterTrack;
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
    triggerSkipWind(dir) {
        this.skipWindDir = dir;
        this.skipWindSpeed = dir * SKIP_WIND_PEAK;
        this.skipWindStart = performance.now();
        this.skipWindSeq++;
    }
    clearSkipWind() {
        this.skipWindSpeed = 0;
        this.skipWindDir = 0;
        this.skipWindStart = 0;
    }
    /** Текущий импульс скипа трека (~260мс) для упругого наклона кассеты в деке. */
    getSkipWindImpulse() {
        this.skipImpulseOut.seq = this.skipWindSeq;
        if (this.skipWindSpeed === 0) {
            this.skipImpulseOut.dir = 0;
            this.skipImpulseOut.strength = 0;
            return this.skipImpulseOut;
        }
        const elapsed = performance.now() - this.skipWindStart;
        if (elapsed >= 0 && elapsed < SKIP_WIND_MS) {
            this.skipImpulseOut.dir = this.skipWindDir;
            this.skipImpulseOut.strength = Math.pow(1 - elapsed / SKIP_WIND_MS, 1.35);
            return this.skipImpulseOut;
        }
        this.clearSkipWind();
        this.skipImpulseOut.dir = 0;
        this.skipImpulseOut.strength = 0;
        return this.skipImpulseOut;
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
        if (this.skipWindSpeed !== 0) {
            const elapsed = performance.now() - this.skipWindStart;
            if (elapsed >= 0 && elapsed < SKIP_WIND_MS) {
                const k = elapsed / SKIP_WIND_MS;
                const env = Math.pow(1 - k, 1.35);
                const base = this.startHoldUntil > performance.now() || this.audio.paused ? 0 : this.currentRate;
                return base + (this.skipWindSpeed - base) * env;
            }
            this.clearSkipWind();
        }
        if (this.startHoldUntil > performance.now())
            return 0;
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
    /** Первый вызов выбирает случайный стартовый трек; при переупорядочивании/шаффле сохраняет активный трек без сброса воспроизведения. */
    setTracks(tracks) {
        const isFirst = this.tracks.length === 0 && tracks.length > 0;
        const activeSrc = this.currentIndex >= 0 ? this.tracks[this.currentIndex]?.src : undefined;
        this.tracks = tracks;
        this.loaded = true;
        if (isFirst) {
            const idx = Math.floor(Math.random() * tracks.length);
            this.loadIndex(idx);
            this.playingIntent = false;
            this.wantsPlay = false;
            this.engaged = false;
        }
        else if (activeSrc) {
            const newIdx = tracks.findIndex((t) => t.src === activeSrc);
            this.currentIndex = newIdx >= 0 ? newIdx : tracks.length > 0 ? Math.min(this.currentIndex, tracks.length - 1) : -1;
        }
        else if (this.currentIndex >= tracks.length) {
            this.currentIndex = tracks.length > 0 ? tracks.length - 1 : -1;
        }
        this.updateMediaSession();
        this.emit();
    }
    setTagFilter(tag) {
        const normalized = tag && tag.trim().length > 0 ? tag.trim() : null;
        this.activeTag = normalized;
    }
    getNavigableIndices() {
        const total = this.tracks.length;
        if (total === 0)
            return [];
        const tag = this.activeTag;
        if (!tag) {
            const all = [];
            for (let i = 0; i < total; i++)
                all.push(i);
            return all;
        }
        const filtered = [];
        for (let i = 0; i < total; i++) {
            if (this.tracks[i]?.tag === tag)
                filtered.push(i);
        }
        if (filtered.length > 0)
            return filtered;
        const all = [];
        for (let i = 0; i < total; i++)
            all.push(i);
        return all;
    }
    /** Метаданные треков обновились (ID3 / обложки) — просто переслать подписчикам. */
    refreshTracks() {
        this.updateMediaSession();
        this.emit();
    }
    // ───────────────────────────── транспорт ─────────────────────────────
    beginMeTransition() {
        const token = ++this.transitionToken;
        this.meDuckVersion++;
        window.clearTimeout(this.meDuckPauseTimer);
        this.meDuckPauseTimer = 0;
        return token;
    }
    releaseMeChapterForCassette() {
        const hadMeActivity = this.meUsingChapterTrack ||
            this.mePausedCassette ||
            this.mePendingChapterParams !== null ||
            this.meDuckPauseTimer !== 0 ||
            this.hasAnyAudibleMeSlot();
        if (!hadMeActivity) {
            if (this.ctx && this.cassetteDuckGain) {
                scheduleEqualPowerFade(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 1, this.ctx.currentTime, ME_TOGGLE_FADE_SEC, 'in');
            }
            return;
        }
        const tToken = this.beginMeTransition();
        this.meChapterToken++;
        this.mePendingChapterParams = null;
        this.mePausedCassette = false;
        if (this.audio.paused) {
            this.engaged = false;
        }
        const now = this.ctx?.currentTime;
        this.stopMeChapterVoice(0.28, now, tToken);
        if (this.ctx && this.cassetteDuckGain) {
            scheduleEqualPowerFade(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 1, now ?? this.ctx.currentTime, 0.25, 'in');
        }
    }
    enterMeCassetteOverride() {
        if (this.meChapterParams?.src && this.meChapterParams.mode !== 'oneshot') {
            this.meCassetteOverride = true;
        }
        this.meUserPaused = false;
        this.releaseMeChapterForCassette();
    }
    play(startDelayMs = 0) {
        if (this.tracks.length === 0)
            return;
        if (this.currentIndex < 0)
            this.loadIndex(0);
        if (this.scrub)
            this.cancelScrub();
        this.meUserPaused = false;
        this.releaseMeChapterForCassette();
        this.ensureGraph();
        if (!this.engaged || this.audio.paused || (this.ctx && this.ctx.state !== 'running')) {
            void this.startPlayback('spinUp', startDelayMs);
        }
    }
    pause() {
        if (this.scrub)
            this.cancelScrub();
        const tToken = this.beginMeTransition();
        this.meChapterToken++;
        this.playingIntent = false;
        this.wantsPlay = false;
        this.meUserPaused = true;
        if (this.hasAnyAudibleMeSlot()) {
            this.stopMeChapterVoice(ME_TOGGLE_FADE_SEC, undefined, tToken);
        }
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
    /**
     * Единый владелец кнопки ▶ / ⏸ (и пробела) в шапке:
     * - на главе Me с audioSrc (если пользователь не переключился на кассету кнопками < / >) управляет треком этой главы;
     * - на интро «Обо мне», главах без audioSrc и любых других вкладках управляет основной кассетой.
     */
    toggleActivePlayback() {
        const hasChapterTrack = Boolean(this.meChapterParams?.src && this.meChapterParams.mode !== 'oneshot');
        if (hasChapterTrack && !this.meCassetteOverride) {
            if (this.meUsingChapterTrack) {
                this.pauseMeChapterAudio();
            }
            else {
                void this.resumeMeChapterAudio();
            }
            return;
        }
        this.togglePlay();
    }
    /** Ставит всю музыку сайта (трек главы Me и основную кассету) на паузу при запуске встроенного видео YouTube. */
    pauseAllForExternalMedia() {
        const hasChapterContext = Boolean(this.meChapterParams?.src && this.meChapterParams.mode !== 'oneshot');
        if (this.meUsingChapterTrack || this.hasAnyAudibleMeSlot() || hasChapterContext) {
            this.pauseMeChapterAudio();
        }
        if (this.isPlaying || !this.audio.paused) {
            this.pause();
        }
    }
    playIndex(index, autoplay = true, direction, startDelayMs = 0) {
        const track = this.tracks[index];
        if (!track)
            return;
        if (this.scrub)
            this.cancelScrub();
        if (autoplay) {
            this.meUserPaused = false;
            this.releaseMeChapterForCassette();
        }
        this.progressScrubbing = false;
        if (index === this.currentIndex && this.audio.src) {
            if (autoplay && (!this.isPlaying || this.audio.paused))
                this.play(startDelayMs);
            return;
        }
        const dir = direction ?? (this.currentIndex < 0 || index >= this.currentIndex ? 1 : -1);
        const prevIndex = this.currentIndex;
        const wasAudible = !this.audio.paused && prevIndex >= 0 && Boolean(this.audio.src);
        if (prevIndex >= 0 && startDelayMs === 0) {
            this.triggerSkipWind(dir);
        }
        if (autoplay && wasAudible) {
            this.ensureGraph();
            this.resumeContext();
            this.clearStartHold();
            this.playingIntent = true;
            this.wantsPlay = true;
            this.engaged = true;
            this.currentIndex = index;
            window.clearTimeout(this.reversePrepTimer);
            const token = ++this.tapeToken;
            this.playSfx(dir >= 0 ? 'scratch-up' : 'scratch-down');
            const ctx = this.ctx;
            const whipSec = SWITCH_WHIP_MS / 1000;
            if (ctx && this.tapeGain) {
                const now = ctx.currentTime;
                rampParam(this.tapeGain.gain, 0, now, whipSec * 0.92, false);
            }
            const whipTarget = dir >= 0 ? 1.85 : 0.16;
            this.animateRate(this.currentRate, whipTarget, SWITCH_WHIP_MS, token, (k) => 1 - Math.pow(1 - k, 2.2), () => {
                if (token !== this.tapeToken)
                    return;
                this.pauseMediaSilently();
                this.audio.src = track.src;
                this.audio.currentTime = 0;
                this.startPlayback('catch');
            });
            this.updateMediaSession();
            this.emit();
            return;
        }
        this.clearStartHold();
        this.loadIndex(index);
        if (autoplay) {
            this.ensureGraph();
            void this.startPlayback('catch', startDelayMs);
        }
        else {
            this.playingIntent = false;
            this.wantsPlay = false;
            this.engaged = false;
        }
        this.updateMediaSession();
        this.emit();
    }
    next() {
        const nav = this.getNavigableIndices();
        if (nav.length === 0)
            return;
        this.enterMeCassetteOverride();
        const pos = nav.indexOf(this.currentIndex);
        const nextIdx = nav[(pos + 1) % nav.length] ?? 0;
        this.playIndex(nextIdx, true, 1);
    }
    prev() {
        const nav = this.getNavigableIndices();
        if (nav.length === 0)
            return;
        this.enterMeCassetteOverride();
        if (this.getPosition() > 3 && this.currentIndex >= 0) {
            if (this.scrub)
                this.cancelScrub();
            this.triggerSkipWind(-1);
            this.audio.currentTime = 0;
            if (!this.isPlaying || this.audio.paused)
                this.play();
            this.emit();
            return;
        }
        const pos = nav.indexOf(this.currentIndex);
        const prevPos = pos <= 0 ? nav.length - 1 : pos - 1;
        const prevIdx = nav[prevPos] ?? 0;
        this.playIndex(prevIdx, true, -1);
    }
    setProgressScrubbing(active) {
        this.progressScrubbing = active;
        if (!active && this.wantsPlay && this.engaged && this.audio.paused) {
            void this.audio.play().catch(() => { });
        }
    }
    seek(ratio) {
        const d = this.getDuration();
        if (d <= 0)
            return;
        const maxTime = Math.max(0, d - 0.08);
        this.audio.currentTime = clamp(clamp(ratio, 0, 1) * d, 0, maxTime);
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
    // ───────────────────────────── Me: чистые ручные треки по главам (без фильтров и питч-шифта) ─────────────────────────────
    /**
     * Синхронно обновляет контекст активной главы Me (вызывается сразу при смене главы до debounce),
     * чтобы нажатие ▶ / ⏸ в шапке всегда знало актуальный трек текущей главы и чтобы любая
     * асинхронная загрузка предыдущей главы (например, Portal 2 при быстром вверх→вниз на Terraria)
     * немедленно отменялась и не могла включиться поверх новой главы.
     */
    setMeChapterContext(params) {
        const prevId = this.meChapterParams?.id ?? null;
        const prevSrc = this.meChapterParams?.src ?? null;
        const nextId = params?.id ?? null;
        const nextSrc = params?.src ?? null;
        if (nextId !== prevId) {
            this.meCassetteOverride = false;
        }
        if (nextId !== prevId || nextSrc !== prevSrc) {
            this.meChapterToken++;
        }
        this.meChapterParams = params;
        this.emit();
    }
    /** Ставит на паузу именно трек активной главы Me (кассета остаётся на паузе; полная тишина без щелчка). */
    pauseMeChapterAudio() {
        const tToken = this.beginMeTransition();
        this.meChapterToken++;
        this.playingIntent = false;
        this.wantsPlay = false;
        this.meUserPaused = true;
        this.mePendingChapterParams = null;
        // Если кассета ещё доигрывала хвост затухания — мягко и быстро гасим её без щелчка
        const duckVer = this.meDuckVersion;
        if (!this.audio.paused) {
            this.meSavedCassetteTime = this.audio.currentTime || this.meSavedCassetteTime;
            const ctx = this.ctx;
            if (ctx && this.cassetteDuckGain) {
                const dur = scheduleEqualPowerFade(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 0, ctx.currentTime, 0.14, 'out');
                if (dur > 0.01) {
                    this.meDuckPauseTimer = window.setTimeout(() => {
                        this.meDuckPauseTimer = 0;
                        if (this.meDuckVersion !== duckVer || this.transitionToken !== tToken)
                            return;
                        if (!this.audio.paused) {
                            this.meSavedCassetteTime = this.audio.currentTime || this.meSavedCassetteTime;
                            this.pauseMediaSilently();
                        }
                    }, Math.round(dur * 1000) + 24);
                }
                else {
                    this.pauseMediaSilently();
                }
            }
            else {
                this.pauseMediaSilently();
            }
        }
        this.stopMeOneShot();
        this.stopMeChapterVoice(ME_TOGGLE_FADE_SEC, undefined, tToken);
        this.emit();
    }
    /** Запускает или возобновляет с той же позиции трек активной главы Me на полной громкости (gain = 1.0). */
    async resumeMeChapterAudio() {
        const params = this.meChapterParams;
        if (!params || !params.src || params.mode === 'oneshot') {
            this.play();
            return false;
        }
        const src = params.src;
        if (this.meMissingUrls.has(src)) {
            this.play();
            return false;
        }
        const tToken = this.beginMeTransition();
        const token = ++this.meChapterToken;
        this.meUserPaused = false;
        this.meCassetteOverride = false;
        this.mePendingChapterParams = null;
        this.ensureGraph();
        const ctx = this.ctx;
        if (!ctx || !this.meChapterMaster)
            return false;
        if (ctx.state !== 'running') {
            try {
                await ctx.resume();
            }
            catch {
                return false;
            }
            if (this.disposed ||
                token !== this.meChapterToken ||
                tToken !== this.transitionToken ||
                ctx.state !== 'running') {
                return false;
            }
        }
        this.markUnlocked();
        // Гарантируем чистую мастер-шину и рабочую громкость muteGain без остаточного залипания в 0
        const masterNow = ctx.currentTime;
        this.meChapterMaster.gain.cancelScheduledValues(0);
        this.meChapterMaster.gain.setValueAtTime(1, masterNow);
        if (this.muteGain) {
            rampParam(this.muteGain.gain, this.muted ? 0 : 1, masterNow, 0.04, false);
        }
        // Ищем слот, где этот трек уже загружен (активный или соседний хвост) — возобновляем с той же позиции
        const activeIdx = this.meActiveSlotIdx;
        const altIdx = activeIdx === 0 ? 1 : 0;
        const matchedIdx = this.meChapterSlots[activeIdx].url === src && this.meChapterSlots[activeIdx].audio.src
            ? activeIdx
            : this.meChapterSlots[altIdx].url === src && this.meChapterSlots[altIdx].audio.src
                ? altIdx
                : -1;
        if (matchedIdx !== -1) {
            const slot = this.meChapterSlots[matchedIdx];
            const otherSlot = this.meChapterSlots[matchedIdx === 0 ? 1 : 0];
            if (!slot.gain)
                return false;
            window.clearTimeout(slot.fadeTimer);
            slot.fadeTimer = 0;
            const version = ++slot.version;
            slot.audio.loop = true;
            slot.audio.playbackRate = 1;
            if (slot.audio.paused) {
                setGainImmediate(slot.gain.gain, slot.gainTrack, 0, ctx.currentTime);
                try {
                    await slot.audio.play();
                }
                catch (err) {
                    if (this.disposed ||
                        token !== this.meChapterToken ||
                        tToken !== this.transitionToken ||
                        slot.version !== version) {
                        return false;
                    }
                    const name = err instanceof Error ? err.name : '';
                    if (name !== 'NotAllowedError' && name !== 'AbortError') {
                        this.meMissingUrls.add(src);
                    }
                    return false;
                }
                const isStale = () => this.disposed ||
                    token !== this.meChapterToken ||
                    tToken !== this.transitionToken ||
                    slot.version !== version;
                const ready = await waitForMediaDataReady(slot.audio, isStale);
                if (!ready || isStale()) {
                    // Паузим слот ТОЛЬКО если его ещё не перехватил более новый вызов
                    if (slot.version === version) {
                        slot.audio.pause();
                    }
                    return false;
                }
            }
            const t0 = ctx.currentTime;
            this.playingIntent = true;
            this.fadeOutMeSlot(otherSlot, ME_TOGGLE_FADE_SEC, t0, tToken);
            this.duckAndPauseCassetteForMe(ME_TOGGLE_FADE_SEC, t0, tToken);
            scheduleEqualPowerFade(slot.gain.gain, slot.gainTrack, 1, t0, ME_TOGGLE_FADE_SEC, 'in');
            this.meActiveSlotIdx = matchedIdx;
            this.meUsingChapterTrack = true;
            this.emit();
            return true;
        }
        const started = await this.startMeChapterStream(src, token, tToken, ME_TOGGLE_FADE_SEC, true);
        if (!started)
            return false;
        this.playingIntent = true;
        this.emit();
        return true;
    }
    /**
     * Ручная привязка аудио к активной главе 02 // Me (после debounce ~250 мс или сразу при возврате на Me):
     * - если `src` не задан или файл отсутствует (404 — тихо кэшируется) — плавный equal-power возврат к кассете;
     * - если стоит пауза (`!playingIntent` или `meUserPaused`) — обновляет контекст главы без автозапуска;
     * - если тот же трек ещё доигрывает хвост в любом из 2 слотов — бесшовно подхватывает его с текущего gain → 1;
     * - иначе — держит входящий GainNode в 0 до фактического старта буфера и запускает синхронный equal-power кроссфейд.
     */
    async setMeChapterAudio(params) {
        const tToken = this.beginMeTransition();
        const token = ++this.meChapterToken;
        const prevId = this.meChapterParams?.id ?? null;
        const nextId = params?.id ?? null;
        if (nextId !== prevId) {
            this.meCassetteOverride = false;
        }
        this.meChapterParams = params;
        this.mePendingChapterParams = null;
        if (!params || !params.src || params.mode === 'oneshot') {
            this.crossfadeMeBackToCassette(ME_XFADE_CASSETTE_SEC);
            this.emit();
            return false;
        }
        // Пользователь переключил трек кассеты кнопками < / > на этой главе — не перебиваем кассету
        if (this.meCassetteOverride) {
            this.emit();
            return false;
        }
        const src = params.src;
        if (this.meMissingUrls.has(src)) {
            this.crossfadeMeBackToCassette(ME_XFADE_CASSETTE_SEC);
            this.emit();
            return false;
        }
        // Опираемся строго на намерение пользователя (playingIntent): внутренние свайпы его не сбрасывают,
        // а если пользователь музыку не включал или нажал паузу — скролл/возврат остаётся тихим
        const shouldAutoPlay = this.playingIntent && !this.meUserPaused;
        if (!shouldAutoPlay) {
            this.stopMeChapterVoice(ME_TOGGLE_FADE_SEC, undefined, tToken);
            this.emit();
            return false;
        }
        if (!this.unlocked) {
            this.mePendingChapterParams = params;
            this.emit();
            return false;
        }
        this.ensureGraph();
        const ctx = this.ctx;
        if (!ctx || !this.meChapterMaster) {
            this.mePendingChapterParams = params;
            this.emit();
            return false;
        }
        if (ctx.state !== 'running') {
            try {
                await ctx.resume();
            }
            catch {
                this.mePendingChapterParams = params;
                this.emit();
                return false;
            }
            if (this.disposed ||
                token !== this.meChapterToken ||
                tToken !== this.transitionToken ||
                ctx.state !== 'running') {
                if (!this.disposed && token === this.meChapterToken && tToken === this.transitionToken) {
                    this.mePendingChapterParams = params;
                }
                return false;
            }
        }
        // Гарантируем чистую мастер-шину и рабочую громкость muteGain без остаточного залипания в 0
        const masterNow = ctx.currentTime;
        this.meChapterMaster.gain.cancelScheduledValues(0);
        this.meChapterMaster.gain.setValueAtTime(1, masterNow);
        if (this.muteGain) {
            rampParam(this.muteGain.gain, this.muted ? 0 : 1, masterNow, 0.04, false);
        }
        // 1) Бесшовный подхват (tail-catch): если этот трек ещё играет в активном ИЛИ затухающем соседнем слоте
        const playingIdx = this.findPlayingMeSlotByUrl(src);
        if (playingIdx !== -1) {
            const slot = this.meChapterSlots[playingIdx];
            const otherSlot = this.meChapterSlots[playingIdx === 0 ? 1 : 0];
            if (slot.gain) {
                window.clearTimeout(slot.fadeTimer);
                slot.fadeTimer = 0;
                slot.version++;
                const t0 = ctx.currentTime;
                const fromCassette = otherSlot.audio.paused && !this.audio.paused;
                const xfadeSec = fromCassette ? ME_XFADE_CASSETTE_SEC : ME_XFADE_CHAPTER_SEC;
                this.fadeOutMeSlot(otherSlot, xfadeSec, t0, tToken);
                this.duckAndPauseCassetteForMe(ME_XFADE_CASSETTE_SEC, t0, tToken);
                scheduleEqualPowerFade(slot.gain.gain, slot.gainTrack, 1, t0, xfadeSec, 'in');
                this.meActiveSlotIdx = playingIdx;
                this.meUsingChapterTrack = true;
                this.emit();
                return true;
            }
        }
        // 2) Новый (или ранее остановленный) трек: выбираем тайминг кроссфейда (1.7s из кассеты, 1.5s между постами)
        const comingFromCassette = !this.meUsingChapterTrack && !this.hasAnyAudibleMeSlot();
        const xfadeSec = comingFromCassette ? ME_XFADE_CASSETTE_SEC : ME_XFADE_CHAPTER_SEC;
        const started = await this.startMeChapterStream(src, token, tToken, xfadeSec, false);
        if (!started) {
            if (!this.disposed &&
                token === this.meChapterToken &&
                tToken === this.transitionToken &&
                !this.meMissingUrls.has(src)) {
                this.mePendingChapterParams = params;
            }
            return false;
        }
        this.emit();
        return true;
    }
    /**
     * Одноразовый чистый сэмпл для главы 02 // Me (например, Eugene Sagaz):
     * мягко приглушает кассету на время сэмпла через GainNode, отдаёт живой спектр через meOneShotAnalyser
     * и тихо игнорирует 404 (кэширует отсутствие без ошибок в консоли).
     */
    async playMeOneShot(src) {
        if (!src || this.muted || !this.unlocked || this.meMissingUrls.has(src)) {
            return false;
        }
        this.ensureGraph();
        const ctx = this.ctx;
        if (!ctx || !this.sfxGain || !this.meOneShotAnalyser)
            return false;
        if (ctx.state !== 'running') {
            try {
                await ctx.resume();
            }
            catch {
                return false;
            }
            if (this.disposed || ctx.state !== 'running')
                return false;
        }
        const buffer = await this.loadMeAudioBuffer(src);
        if (this.disposed || !buffer || this.muted || !this.sfxGain || !this.meOneShotAnalyser) {
            return false;
        }
        this.stopMeOneShot();
        const voice = ctx.createBufferSource();
        voice.buffer = buffer;
        const g = ctx.createGain();
        g.gain.value = 0.85;
        voice.connect(g);
        g.connect(this.meOneShotAnalyser);
        this.meOneShotSource = voice;
        this.meOneShotPlaying = true;
        // Мягкий короткий ducking кассеты на время one-shot сэмпла (без паузы и фильтров)
        if (!this.meUsingChapterTrack && this.cassetteDuckGain) {
            scheduleEqualPowerFade(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 0.26, ctx.currentTime, 0.1, 'out');
        }
        const restoreAfter = () => {
            if (this.meOneShotSource === voice) {
                this.meOneShotSource = null;
                this.meOneShotPlaying = false;
            }
            voice.disconnect();
            g.disconnect();
            window.clearTimeout(this.meOneShotDuckTimer);
            this.meOneShotDuckTimer = 0;
            if (!this.disposed && !this.meUsingChapterTrack && this.ctx && this.cassetteDuckGain) {
                scheduleEqualPowerFade(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 1, this.ctx.currentTime, 0.18, 'in');
            }
        };
        voice.addEventListener('ended', restoreAfter);
        window.clearTimeout(this.meOneShotDuckTimer);
        this.meOneShotDuckTimer = window.setTimeout(restoreAfter, Math.max(400, Math.round(buffer.duration * 1000) + 180));
        try {
            voice.start();
            return true;
        }
        catch {
            restoreAfter();
            return false;
        }
    }
    isMeOneShotPlaying() {
        return this.meOneShotPlaying && !this.muted;
    }
    /** Заполняет массив [0..1] живыми частотными полосами для EugeneZone (поддерживает и one-shot, и потоковый loop-трек). */
    fillMeOneShotBars(out, chapterId = 'eugene') {
        const count = out.length;
        if (count === 0)
            return false;
        if (this.muted) {
            out.fill(0);
            return false;
        }
        let data = null;
        let maxBinCap = 44;
        if (this.meOneShotPlaying && this.meOneShotAnalyser && this.meOneShotFreqData) {
            this.meOneShotAnalyser.getByteFrequencyData(this.meOneShotFreqData);
            data = this.meOneShotFreqData;
            maxBinCap = 44;
        }
        else if (this.meUsingChapterTrack &&
            (!chapterId || this.meChapterParams?.id === chapterId) &&
            this.analyser &&
            this.freqData) {
            this.analyser.getByteFrequencyData(this.freqData);
            data = this.freqData;
            maxBinCap = 84;
        }
        else {
            out.fill(0);
            return false;
        }
        const minBin = 1;
        const maxBin = Math.min(data.length - 1, maxBinCap);
        const span = Math.max(1, maxBin - minBin);
        for (let i = 0; i < count; i++) {
            const a = minBin + Math.floor((i / count) * span);
            const b = Math.min(data.length, Math.max(a + 1, minBin + Math.floor(((i + 1) / count) * span)));
            let peak = 0;
            for (let k = a; k < b; k++) {
                const v = (data[k] ?? 0) / 255;
                if (v > peak)
                    peak = v;
            }
            out[i] = Math.pow(clamp(peak * 1.12, 0, 1), 1.15);
        }
        return true;
    }
    stopMeOneShot() {
        window.clearTimeout(this.meOneShotDuckTimer);
        this.meOneShotDuckTimer = 0;
        const prev = this.meOneShotSource;
        this.meOneShotSource = null;
        this.meOneShotPlaying = false;
        if (prev) {
            try {
                prev.stop();
            }
            catch {
                /* уже остановлен */
            }
            try {
                prev.disconnect();
            }
            catch {
                /* ignore */
            }
        }
    }
    /** Чистый equal-power возврат к основной кассете при возврате на интро, нажатии ^ или уходе с вкладки Me. */
    resetMeAudio(durationSec = ME_XFADE_CASSETTE_SEC) {
        const hasBusySlot = this.meChapterSlots.some((s) => !s.audio.paused || s.url !== '');
        const hadAnyMeState = this.meChapterParams !== null ||
            this.mePendingChapterParams !== null ||
            this.meUsingChapterTrack ||
            this.mePausedCassette ||
            this.meUserPaused ||
            this.meCassetteOverride ||
            this.meOneShotPlaying ||
            this.meDuckPauseTimer !== 0 ||
            hasBusySlot ||
            this.hasAnyAudibleMeSlot();
        // Всегда инвалидируем летящие async-запросы глав, даже если они ещё ждут буфер до readyState
        this.meChapterToken++;
        if (!hadAnyMeState)
            return;
        const wasUserPaused = this.meUserPaused;
        this.meChapterParams = null;
        this.mePendingChapterParams = null;
        this.meCassetteOverride = false;
        this.stopMeOneShot();
        this.stopLisRewind(0.04);
        // Внутренний уход с Me НИКОГДА не сбрасывает playingIntent: если пользователь слушал музыку —
        // crossfadeMeBackToCassette плавно переведёт её на кассету; если была пауза — сохранит тишину
        this.crossfadeMeBackToCassette(durationSec);
        if (wasUserPaused || !this.playingIntent) {
            this.wantsPlay = false;
        }
        this.meUserPaused = false;
        this.emit();
    }
    getMeAudioStatus() {
        const curTrack = this.getCurrentTrack();
        const cassetteTitle = curTrack
            ? curTrack.artist
                ? `${curTrack.artist} — ${curTrack.title}`
                : curTrack.title
            : null;
        const cassetteActive = this.isPlaying && !this.meUsingChapterTrack;
        const isAudioActive = this.meUsingChapterTrack || cassetteActive;
        const activeLabel = this.meUsingChapterTrack && this.meChapterParams
            ? (this.meChapterParams.title ?? cassetteTitle ?? '')
            : (cassetteTitle ?? '');
        return {
            usingChapterTrack: this.meUsingChapterTrack,
            isAudioActive,
            muted: this.muted,
            cassetteTitle,
            activeLabel,
        };
    }
    async loadMeAudioBuffer(url) {
        if (this.meMissingUrls.has(url))
            return null;
        const cached = this.meBufferCache.get(url);
        if (cached)
            return cached;
        const pending = this.meBufferJobs.get(url);
        if (pending)
            return pending;
        const job = (async () => {
            try {
                const res = await fetch(url);
                if (!res.ok || this.disposed) {
                    if (!this.disposed)
                        this.meMissingUrls.add(url);
                    return null;
                }
                const ct = res.headers.get('content-type') ?? '';
                if (ct && !ct.startsWith('audio/') && !ct.includes('ogg') && !ct.includes('mp4') && !ct.includes('octet-stream')) {
                    this.meMissingUrls.add(url);
                    return null;
                }
                const data = await res.arrayBuffer();
                if (this.disposed)
                    return null;
                this.ensureGraph();
                const ctx = this.ctx;
                if (!ctx)
                    return null;
                const decoded = await ctx.decodeAudioData(data);
                if (this.disposed)
                    return null;
                this.meBufferCache.set(url, decoded);
                return decoded;
            }
            catch {
                if (!this.disposed)
                    this.meMissingUrls.add(url);
                return null;
            }
            finally {
                this.meBufferJobs.delete(url);
            }
        })();
        this.meBufferJobs.set(url, job);
        return job;
    }
    hasAnyAudibleMeSlot() {
        const now = this.ctx?.currentTime ?? 0;
        for (const slot of this.meChapterSlots) {
            if (!slot.audio.paused && sampleGainTrack(slot.gainTrack, now) > 0.002) {
                return true;
            }
        }
        return false;
    }
    getPlayingMeChapterSrc() {
        if (!this.meUsingChapterTrack)
            return null;
        const slot = this.meChapterSlots[this.meActiveSlotIdx];
        return !slot.audio.paused && slot.url ? slot.url : null;
    }
    /**
     * Проверяет, что прямо сейчас в Me без рассинхрона играет именно ожидаемый трек главы `expectedSrc`
     * (или если пользователь сам поставил паузу / переключился на кассету — ничего догружать не нужно).
     */
    isMeChapterAudioSettled(expectedSrc) {
        if (!this.unlocked || this.meUserPaused || this.meCassetteOverride)
            return true;
        if (this.meMissingUrls.has(expectedSrc))
            return true;
        if (!this.playingIntent)
            return true;
        if (!this.meUsingChapterTrack)
            return false;
        const activeSlot = this.meChapterSlots[this.meActiveSlotIdx];
        const otherSlot = this.meChapterSlots[this.meActiveSlotIdx === 0 ? 1 : 0];
        if (activeSlot.url !== expectedSrc || activeSlot.audio.paused)
            return false;
        if (activeSlot.gainTrack.to < 0.95)
            return false;
        if (!otherSlot.audio.paused && otherSlot.gainTrack.to > 0.05)
            return false;
        return true;
    }
    findPlayingMeSlotByUrl(url) {
        const activeIdx = this.meActiveSlotIdx;
        const altIdx = activeIdx === 0 ? 1 : 0;
        const activeSlot = this.meChapterSlots[activeIdx];
        if (activeSlot.url === url && !activeSlot.audio.paused)
            return activeIdx;
        const altSlot = this.meChapterSlots[altIdx];
        if (altSlot.url === url && !altSlot.audio.paused)
            return altIdx;
        return -1;
    }
    /**
     * Запускает новый поток главы Me с защитой от буферных скачков:
     * держит входящий GainNode строго в 0 до `await play()` и `readyState >= 2`,
     * после чего в один и тот же тик `ctx.currentTime` запускает equal-power sin (0 → 1)
     * и одновременный equal-power cos (current → 0) на предыдущем слоте и основной кассете.
     */
    async startMeChapterStream(url, token, tToken, xfadeSec, fromManualToggle) {
        const ctx = this.ctx;
        if (!ctx || !this.meChapterMaster)
            return false;
        const activeIdx = this.meActiveSlotIdx;
        const altIdx = activeIdx === 0 ? 1 : 0;
        const activeSlot = this.meChapterSlots[activeIdx];
        // Если нужный трек уже загружен в остановленном активном слоте (например, вернулись в Me после ухода),
        // переиспользуем именно его без повторного скачивания и риска AbortError
        const nextIdx = activeSlot.audio.paused && activeSlot.url === url && Boolean(activeSlot.audio.src)
            ? activeIdx
            : altIdx;
        const prevIdx = nextIdx === 0 ? 1 : 0;
        const prevSlot = this.meChapterSlots[prevIdx];
        const nextSlot = this.meChapterSlots[nextIdx];
        if (!nextSlot.gain)
            return false;
        // Гарантируем полную громкость чистой шины Me (без случайного дрейфа GainNode)
        const masterNow = ctx.currentTime;
        this.meChapterMaster.gain.cancelScheduledValues(0);
        this.meChapterMaster.gain.setValueAtTime(1, masterNow);
        // Отменяем прошлый таймер затухания на выбранном слоте и поднимаем токен версии
        window.clearTimeout(nextSlot.fadeTimer);
        nextSlot.fadeTimer = 0;
        const version = ++nextSlot.version;
        // Если переиспользуемый слот ещё слышно доигрывал хвост (быстрый скролл через 3+ глав) — 20мс de-click до смены src
        const recycleGain = sampleGainTrack(nextSlot.gainTrack, ctx.currentTime);
        if (!nextSlot.audio.paused && recycleGain > 0.01) {
            scheduleEqualPowerFade(nextSlot.gain.gain, nextSlot.gainTrack, 0, ctx.currentTime, 0.02, 'out', false);
            await new Promise((r) => window.setTimeout(r, 24));
            if (this.disposed ||
                token !== this.meChapterToken ||
                tToken !== this.transitionToken ||
                nextSlot.version !== version) {
                return false;
            }
            nextSlot.audio.pause();
        }
        // Если в этом слоте уже загружен тот же самый трек (например, быстрый вверх→вниз или возврат на Me),
        // не сбрасываем src повторно (в Firefox/Zen это вызывает AbortError и срыв загрузки)
        const reuseLoaded = nextSlot.url === url && Boolean(nextSlot.audio.src) && nextSlot.audio.readyState >= 2;
        nextSlot.url = url;
        nextSlot.audio.loop = true;
        nextSlot.audio.playbackRate = 1;
        if (!reuseLoaded) {
            nextSlot.audio.src = url;
            try {
                nextSlot.audio.currentTime = 0;
            }
            catch {
                /* ignore until metadata loads */
            }
        }
        // Держим GainNode строго в 0 до реального старта буфера
        setGainImmediate(nextSlot.gain.gain, nextSlot.gainTrack, 0, ctx.currentTime);
        const isStale = () => this.disposed ||
            token !== this.meChapterToken ||
            tToken !== this.transitionToken ||
            nextSlot.version !== version;
        const tryPlaySlot = async () => {
            for (let attempt = 0; attempt < 2; attempt++) {
                try {
                    await nextSlot.audio.play();
                    return true;
                }
                catch (err) {
                    if (isStale())
                        return false;
                    const name = err instanceof Error ? err.name : '';
                    if (name === 'AbortError' && attempt === 0) {
                        await new Promise((r) => window.setTimeout(r, 36));
                        if (isStale())
                            return false;
                        continue;
                    }
                    // Помечаем URL отсутствующим ТОЛЬКО если браузер явно сообщил MEDIA_ERR_SRC_NOT_SUPPORTED (реальный 404/битый файл)
                    if (name !== 'NotAllowedError' &&
                        name !== 'AbortError' &&
                        nextSlot.audio.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
                        this.meMissingUrls.add(url);
                    }
                    return false;
                }
            }
            return false;
        };
        const played = await tryPlaySlot();
        if (!played || isStale()) {
            if (nextSlot.version === version) {
                nextSlot.audio.pause();
                if (!reuseLoaded)
                    nextSlot.url = '';
            }
            return false;
        }
        const ready = await waitForMediaDataReady(nextSlot.audio, isStale);
        if (!ready || isStale()) {
            // Никогда не трогаем слот, если его уже перехватил более новый вызов (nextSlot.version !== version)
            if (nextSlot.version === version) {
                nextSlot.audio.pause();
                if (!reuseLoaded)
                    nextSlot.url = '';
            }
            return false;
        }
        // Точка синхронного equal-power кроссфейда: оба трека (входящий и уходящий/кассета) перекрываются одновременно
        const t0 = ctx.currentTime;
        const fadeSec = Math.max(0.12, xfadeSec);
        const cassetteFadeSec = fromManualToggle ? ME_TOGGLE_FADE_SEC : ME_XFADE_CASSETTE_SEC;
        this.fadeOutMeSlot(prevSlot, fadeSec, t0, tToken);
        this.duckAndPauseCassetteForMe(cassetteFadeSec, t0, tToken);
        setGainImmediate(nextSlot.gain.gain, nextSlot.gainTrack, 0, t0);
        scheduleEqualPowerFade(nextSlot.gain.gain, nextSlot.gainTrack, 1, t0, fadeSec, 'in', false);
        this.meActiveSlotIdx = nextIdx;
        this.meUsingChapterTrack = true;
        return true;
    }
    fadeOutMeSlot(slot, fadeSec, atTime, expectedToken) {
        window.clearTimeout(slot.fadeTimer);
        slot.fadeTimer = 0;
        const version = ++slot.version;
        const token = expectedToken ?? this.transitionToken;
        const ctx = this.ctx;
        if (ctx && slot.gain && fadeSec > 0.01 && !slot.audio.paused) {
            const t0 = atTime ?? ctx.currentTime;
            const effectiveDur = scheduleEqualPowerFade(slot.gain.gain, slot.gainTrack, 0, t0, fadeSec, 'out');
            if (effectiveDur > 0.01) {
                slot.fadeTimer = window.setTimeout(() => {
                    slot.fadeTimer = 0;
                    if (slot.version !== version)
                        return;
                    if (this.transitionToken !== token)
                        return;
                    if (this.meUsingChapterTrack && this.meChapterSlots[this.meActiveSlotIdx] === slot)
                        return;
                    slot.audio.pause();
                }, Math.round(effectiveDur * 1000) + 60);
            }
            else {
                slot.audio.pause();
            }
        }
        else {
            if (ctx && slot.gain) {
                setGainImmediate(slot.gain.gain, slot.gainTrack, 0, atTime ?? ctx.currentTime);
            }
            slot.audio.pause();
        }
    }
    stopMeChapterVoice(fadeSec, atTime, expectedToken) {
        this.meUsingChapterTrack = false;
        for (const slot of this.meChapterSlots) {
            this.fadeOutMeSlot(slot, fadeSec, atTime, expectedToken);
        }
    }
    /** Одновременный equal-power увод кассеты (current → 0); реальный pause() вызывается строго после конца хвоста. */
    duckAndPauseCassetteForMe(fadeSec, atTime, expectedToken) {
        window.clearTimeout(this.meDuckPauseTimer);
        this.meDuckPauseTimer = 0;
        const ver = ++this.meDuckVersion;
        const token = expectedToken ?? this.transitionToken;
        const ctx = this.ctx;
        let effectiveDur = 0;
        if (ctx && this.cassetteDuckGain) {
            effectiveDur = scheduleEqualPowerFade(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 0, atTime ?? ctx.currentTime, fadeSec, 'out');
        }
        if ((!this.audio.paused || this.engaged) && (this.wantsPlay || this.playingIntent)) {
            this.mePausedCassette = true;
            this.clearStartHold();
            this.tapeToken++;
            this.meSavedCassetteTime = this.audio.currentTime || this.meSavedCassetteTime;
            if (!this.audio.paused) {
                if (effectiveDur > 0.01) {
                    this.meDuckPauseTimer = window.setTimeout(() => {
                        this.meDuckPauseTimer = 0;
                        if (this.meDuckVersion !== ver || this.transitionToken !== token)
                            return;
                        if (this.mePausedCassette && !this.audio.paused) {
                            this.meSavedCassetteTime = this.audio.currentTime || this.meSavedCassetteTime;
                            this.pauseMediaSilently();
                        }
                    }, Math.round(effectiveDur * 1000) + 60);
                }
                else {
                    this.pauseMediaSilently();
                }
            }
        }
    }
    /**
     * Настоящее одновременное наложение при выходе из главы Me обратно в кассету:
     * - если `playingIntent === true` (пользователь слушает музыку — неважно, запускал ли он кассету или стартовал сразу с главы Me),
     *   кассета возобновляется на gain = 0 и синхронно с уходом слота главы (cos) выходит по equal-power sin (0 → 1);
     * - при быстром свайпе обратно в Me `transitionToken` мгновенно отменяет все летящие таймеры и async-колбэки.
     */
    crossfadeMeBackToCassette(fadeSec) {
        const tToken = this.beginMeTransition();
        const duckVer = this.meDuckVersion;
        const ctx = this.ctx;
        const shouldResumeCassette = this.playingIntent && !this.meUserPaused && this.currentIndex >= 0 && this.tracks.length > 0;
        if (shouldResumeCassette) {
            this.mePausedCassette = false;
            this.wantsPlay = true;
            // Случай A: кассета ещё не успела встать на паузу (быстрый возврат) — подхватываем хвост синхронно
            if (!this.audio.paused) {
                const t0 = ctx?.currentTime;
                this.engaged = true;
                this.stopMeChapterVoice(fadeSec, t0, tToken);
                if (ctx && this.cassetteDuckGain) {
                    scheduleEqualPowerFade(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 1, t0 ?? ctx.currentTime, fadeSec, 'in');
                }
                return;
            }
            // Случай B: кассета на паузе (либо пользователь стартовал воспроизведение прямо на главе Me) —
            // восстанавливаем позицию на gain = 0, ждём буфер и делаем синхронный equal-power кроссфейд
            this.ensureGraph();
            const activeCtx = this.ctx;
            if (Number.isFinite(this.meSavedCassetteTime) && this.meSavedCassetteTime > 0) {
                try {
                    this.audio.currentTime = this.meSavedCassetteTime;
                }
                catch {
                    /* ignore */
                }
            }
            this.setRate(1);
            if (activeCtx) {
                const now = activeCtx.currentTime;
                if (this.muteGain) {
                    rampParam(this.muteGain.gain, this.muted ? 0 : 1, now, 0.03, false);
                }
                if (this.tapeGain) {
                    anchorAndRampLinear(this.tapeGain.gain, 1, now, 0.02);
                }
                if (this.cassetteDuckGain) {
                    setGainImmediate(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 0, now);
                }
            }
            this.engaged = true;
            this.meUsingChapterTrack = false;
            const isStale = () => this.disposed || this.transitionToken !== tToken || this.meDuckVersion !== duckVer;
            const resumeCtxIfNeeded = activeCtx && activeCtx.state !== 'running'
                ? activeCtx.resume().catch(() => { })
                : Promise.resolve();
            void resumeCtxIfNeeded
                .then(() => {
                if (isStale())
                    return false;
                return Promise.resolve(this.audio.play()).then(() => waitForMediaDataReady(this.audio, isStale));
            })
                .then((ready) => {
                if (isStale()) {
                    // Если за время ожидания буфера пользователь уже вернулся в главу Me или нажал паузу,
                    // гарантируем, что кассета не останется играть поверх главы или в паузе
                    if (!this.disposed && !this.audio.paused) {
                        if (!this.playingIntent) {
                            this.pauseMediaSilently();
                        }
                        else if (this.meUsingChapterTrack && this.meDuckPauseTimer === 0) {
                            this.mePausedCassette = true;
                            this.meSavedCassetteTime = this.audio.currentTime || this.meSavedCassetteTime;
                            this.pauseMediaSilently();
                        }
                    }
                    return;
                }
                if (!ready) {
                    if (!this.disposed && !this.meUsingChapterTrack && this.transitionToken === tToken) {
                        this.stopMeChapterVoice(fadeSec, undefined, tToken);
                    }
                    return;
                }
                const t0 = this.ctx?.currentTime;
                this.stopMeChapterVoice(fadeSec, t0, tToken);
                if (this.ctx && this.cassetteDuckGain) {
                    setGainImmediate(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 0, t0 ?? this.ctx.currentTime);
                    scheduleEqualPowerFade(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 1, t0 ?? this.ctx.currentTime, fadeSec, 'in', false);
                }
                this.emit();
            })
                .catch(() => {
                if (isStale())
                    return;
                // Никогда не сбрасываем playingIntent при временной ошибке перехода
                this.engaged = false;
                this.stopMeChapterVoice(fadeSec, undefined, tToken);
                if (this.ctx && this.cassetteDuckGain) {
                    setGainImmediate(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 1, this.ctx.currentTime);
                }
                this.emit();
            });
            return;
        }
        // Пользователь не включал музыку или явно поставил паузу — держим тишину без автозапуска
        this.mePausedCassette = false;
        this.stopMeChapterVoice(this.meUserPaused ? ME_TOGGLE_FADE_SEC : fadeSec, undefined, tToken);
        if (!this.audio.paused) {
            this.pauseMediaSilently();
        }
        this.wantsPlay = false;
        this.engaged = false;
        if (ctx && this.cassetteDuckGain) {
            setGainImmediate(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 1, ctx.currentTime);
        }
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
        return (((!this.audio.paused && !this.mePausedCassette) || this.scrub !== null || this.meUsingChapterTrack) &&
            this.analyser !== null &&
            this.freqData !== null);
    }
    getAudioBands() {
        if (!this.isSounding || !this.analyser || !this.freqData) {
            this.bassAvg *= 0.9;
            this.midAvg *= 0.9;
            this.highAvg *= 0.9;
            this.bandsOut.bass = 0;
            this.bandsOut.mid = 0;
            this.bandsOut.high = 0;
            this.bandsOut.pulse = 0;
            return this.bandsOut;
        }
        this.analyser.getByteFrequencyData(this.freqData);
        const data = this.freqData;
        const len = data.length;
        let bassSum = 0;
        let bassWeightSum = 0;
        for (let i = 0; i < BASS_WEIGHTS.length && i < len; i++) {
            const w = BASS_WEIGHTS[i] ?? 0;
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
        const pulse = clamp((rawBass - this.bassAvg * 1.03) * 4.2, 0, 1);
        const bass = clamp(rawBass * 0.48 + clamp((rawBass - this.bassAvg * 0.65) * 2.4, 0, 1) * 0.52, 0, 1);
        const mid = clamp(rawMid * 0.52 + clamp((rawMid - this.midAvg * 0.68) * 2.2, 0, 1) * 0.48, 0, 1);
        const high = clamp(Math.pow(rawHigh, 1.1) * 0.6 + clamp((rawHigh - this.highAvg * 0.7) * 2.0, 0, 1) * 0.4, 0, 1);
        this.bandsOut.bass = Number.isFinite(bass) ? bass : 0;
        this.bandsOut.mid = Number.isFinite(mid) ? mid : 0;
        this.bandsOut.high = Number.isFinite(high) ? high : 0;
        this.bandsOut.pulse = Number.isFinite(pulse) ? pulse : 0;
        return this.bandsOut;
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
        if (this.spectrumStartBins.length !== count || this.spectrumBinLen !== len) {
            this.spectrumStartBins = new Uint16Array(count);
            this.spectrumEndBins = new Uint16Array(count);
            this.spectrumBinLen = len;
            const minBin = 1;
            const maxBin = Math.min(len - 1, 112);
            const ratio = maxBin / minBin;
            for (let b = 0; b < count; b++) {
                const s = Math.floor(minBin * Math.pow(ratio, b / count));
                const e = Math.min(len, Math.max(s + 1, Math.floor(minBin * Math.pow(ratio, (b + 1) / count))));
                this.spectrumStartBins[b] = s;
                this.spectrumEndBins[b] = e;
            }
        }
        const denom = Math.max(1, count - 1);
        for (let b = 0; b < count; b++) {
            const startBin = this.spectrumStartBins[b] ?? 1;
            const endBin = this.spectrumEndBins[b] ?? startBin + 1;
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
        this.clearStartHold();
        this.clearSkipWind();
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
                this.startPlayback('catch');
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
        this.clearStartHold();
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
                if (!res.ok || this.disposed)
                    return null;
                const data = await res.arrayBuffer();
                if (this.disposed)
                    return null;
                const decoder = new Offline(2, 1, REVERSE_SAMPLE_RATE);
                const buffer = await decoder.decodeAudioData(data);
                if (this.disposed)
                    return null;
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
    playSfx(kind, volume = 1) {
        const ctx = this.ctx;
        if (this.muted || !ctx || !this.sfxGain)
            return;
        if (ctx.state !== 'running') {
            void ctx.resume().then(() => {
                if (!this.muted && this.ctx === ctx && ctx.state === 'running' && this.sfxGain) {
                    this.synthesizeSfx(ctx, kind, volume);
                }
            }).catch(() => { });
            return;
        }
        this.synthesizeSfx(ctx, kind, volume);
    }
    /**
     * Короткий 8-битный голос рассказчика Undertale (square + мягкий lowpass ~2350 Hz, ~285–310 Hz, ~36ms).
     * - При авто-печати звучит только если AudioContext уже разблокирован и музыка не на паузе (`!meUserPaused`).
     * - При явном клике по боксу мягко разблокирует AudioContext (не запуская кассету) и звучит, если не замьючено.
     */
    playUndertaleBlip(fromUserClick = false) {
        if (this.muted || this.disposed)
            return;
        if (fromUserClick) {
            this.ensureGraph();
            this.resumeContext();
        }
        else {
            if (!this.unlocked || this.meUserPaused)
                return;
            if (!this.isAnyPlaying && !this.playingIntent)
                return;
        }
        const ctx = this.ctx;
        const sfx = this.sfxGain;
        if (!ctx || !sfx || ctx.state !== 'running')
            return;
        const t0 = ctx.currentTime + 0.002;
        const osc = ctx.createOscillator();
        osc.type = 'square';
        const baseFreq = 294 * (0.97 + Math.random() * 0.06);
        osc.frequency.setValueAtTime(baseFreq, t0);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 2350;
        lp.Q.value = 0.7;
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t0);
        env.gain.linearRampToValueAtTime(0.08, t0 + 0.002);
        env.gain.setValueAtTime(0.072, t0 + 0.022);
        env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.036);
        osc.connect(lp);
        lp.connect(env);
        env.connect(sfx);
        osc.start(t0);
        osc.stop(t0 + 0.042);
        osc.addEventListener('ended', () => {
            osc.disconnect();
            lp.disconnect();
            env.disconnect();
        });
    }
    /**
     * Каноничный 8-битный звук раскола и взрыва души (сердечка) Undertale:
     * - Фаза 1 (t0, ~45ms): сухой 8-битный хруст/трещина (square + короткий шум).
     * - Фаза 2 (t0 + shatterDelaySec, ~260ms): нисходящий 8-битный noise-burst + каскад из 4 падающих импульсов.
     * Звучит только если AudioContext уже разблокирован и пользователь не держит музыку на паузе.
     */
    playUndertaleShatter(shatterDelaySec = 0.18) {
        if (this.muted || this.disposed)
            return;
        if (!this.unlocked || this.meUserPaused)
            return;
        if (!this.isAnyPlaying && !this.playingIntent)
            return;
        const ctx = this.ctx;
        const sfx = this.sfxGain;
        if (!ctx || !sfx || ctx.state !== 'running')
            return;
        const noiseBuf = this.getNoiseBuffer();
        const t0 = ctx.currentTime + 0.004;
        // ── Фаза 1: трещина (~45ms) ──
        const crackOsc = ctx.createOscillator();
        crackOsc.type = 'square';
        crackOsc.frequency.setValueAtTime(590, t0);
        crackOsc.frequency.setValueAtTime(340, t0 + 0.014);
        crackOsc.frequency.setValueAtTime(195, t0 + 0.028);
        const crackLp = ctx.createBiquadFilter();
        crackLp.type = 'lowpass';
        crackLp.frequency.value = 2600;
        const crackEnv = ctx.createGain();
        crackEnv.gain.setValueAtTime(0.0001, t0);
        crackEnv.gain.linearRampToValueAtTime(0.085, t0 + 0.002);
        crackEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.045);
        crackOsc.connect(crackLp);
        crackLp.connect(crackEnv);
        crackEnv.connect(sfx);
        crackOsc.start(t0);
        crackOsc.stop(t0 + 0.05);
        crackOsc.addEventListener('ended', () => {
            crackOsc.disconnect();
            crackLp.disconnect();
            crackEnv.disconnect();
        });
        const crackNoise = ctx.createBufferSource();
        crackNoise.buffer = noiseBuf;
        const crackBp = ctx.createBiquadFilter();
        crackBp.type = 'bandpass';
        crackBp.frequency.value = 2400;
        crackBp.Q.value = 1.4;
        const crackNoiseEnv = ctx.createGain();
        crackNoiseEnv.gain.setValueAtTime(0.0001, t0);
        crackNoiseEnv.gain.linearRampToValueAtTime(0.075, t0 + 0.002);
        crackNoiseEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.036);
        crackNoise.connect(crackBp);
        crackBp.connect(crackNoiseEnv);
        crackNoiseEnv.connect(sfx);
        crackNoise.start(t0);
        crackNoise.stop(t0 + 0.042);
        crackNoise.addEventListener('ended', () => {
            crackNoise.disconnect();
            crackBp.disconnect();
            crackNoiseEnv.disconnect();
        });
        // ── Фаза 2: взрыв (~260ms, с задержкой под раскол) ──
        const t1 = t0 + Math.max(0.04, shatterDelaySec);
        // 2a) Нисходящий 8-битный noise-burst
        const burstNoise = ctx.createBufferSource();
        burstNoise.buffer = noiseBuf;
        const burstLp = ctx.createBiquadFilter();
        burstLp.type = 'lowpass';
        burstLp.frequency.setValueAtTime(2800, t1);
        burstLp.frequency.exponentialRampToValueAtTime(520, t1 + 0.255);
        burstLp.Q.value = 1.1;
        const burstEnv = ctx.createGain();
        burstEnv.gain.setValueAtTime(0.0001, t1);
        burstEnv.gain.linearRampToValueAtTime(0.09, t1 + 0.008);
        burstEnv.gain.setValueAtTime(0.078, t1 + 0.06);
        burstEnv.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.265);
        burstNoise.connect(burstLp);
        burstLp.connect(burstEnv);
        burstEnv.connect(sfx);
        burstNoise.start(t1);
        burstNoise.stop(t1 + 0.275);
        burstNoise.addEventListener('ended', () => {
            burstNoise.disconnect();
            burstLp.disconnect();
            burstEnv.disconnect();
        });
        // 2b) Каскад из 4 быстрых падающих 8-битных импульсов
        const steps = [
            [0.0, 420, 0.075],
            [0.056, 305, 0.068],
            [0.114, 215, 0.058],
            [0.174, 142, 0.046],
        ];
        for (const [offset, freq, peak] of steps) {
            const st = t1 + offset;
            const osc = ctx.createOscillator();
            osc.type = 'square';
            osc.frequency.setValueAtTime(freq, st);
            osc.frequency.exponentialRampToValueAtTime(Math.max(70, freq * 0.62), st + 0.054);
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.value = 2100;
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, st);
            env.gain.linearRampToValueAtTime(peak, st + 0.003);
            env.gain.exponentialRampToValueAtTime(0.0001, st + 0.058);
            osc.connect(lp);
            lp.connect(env);
            env.connect(sfx);
            osc.start(st);
            osc.stop(st + 0.064);
            osc.addEventListener('ended', () => {
                osc.disconnect();
                lp.disconnect();
                env.disconnect();
            });
        }
    }
    /**
     * Чисто останавливает текущий хвост звука перемотки времени Life is Strange (без щелчков и наложений).
     */
    stopLisRewind(fadeSec = 0.055) {
        const stop = this.lisRewindStopper;
        if (stop) {
            this.lisRewindStopper = null;
            stop(fadeSec);
        }
    }
    /**
     * Кинематографичный аналоговый звук перемотки времени в духе Life is Strange (~0.95s):
     * - Глубокий тёплый sub-swell (вдох/сжатие пространства, без визжащих сирен);
     * - Плёночная обратная прокрутка (filtered noise с LFO-флаттером 16 → 28 Hz);
     * - «Перевёрнутый» тёплый реверб-аккорд (F#m/Dmaj7 reverse swell с tape-wow вибрато);
     * - Мягкий глубокий плёночный thump + деликатный щелчок фиксации времени в конце (~0.84s);
     * - Лёгкое временное приглушение музыки главы на время удержания (эффект вакуума) с чистым возвратом.
     */
    playLisRewind() {
        if (this.muted || this.disposed)
            return;
        if (!this.unlocked || this.meUserPaused)
            return;
        if (!this.isAnyPlaying && !this.wantsPlay)
            return;
        this.stopLisRewind(0.03);
        const ctx = this.ctx;
        const sfx = this.sfxGain;
        if (!ctx || !sfx || ctx.state !== 'running')
            return;
        const noiseBuf = this.getNoiseBuffer();
        const t0 = ctx.currentTime + 0.004;
        const sweepDur = 0.84;
        const totalDur = 0.98;
        const masterEnv = ctx.createGain();
        masterEnv.gain.setValueAtTime(1, t0);
        masterEnv.connect(sfx);
        // Лёгкий «вакуум» на музыке главы во время перемотки (1.0 → 0.58 → 1.0 на фиксации)
        const chapterMaster = this.meChapterMaster;
        if (chapterMaster && this.meUsingChapterTrack) {
            chapterMaster.gain.cancelScheduledValues(t0);
            chapterMaster.gain.setValueAtTime(chapterMaster.gain.value, t0);
            chapterMaster.gain.linearRampToValueAtTime(0.58, t0 + 0.18);
            chapterMaster.gain.setValueAtTime(0.58, t0 + sweepDur - 0.02);
            chapterMaster.gain.linearRampToValueAtTime(1, t0 + sweepDur + 0.12);
        }
        const sources = [];
        const nodes = [masterEnv];
        // ── Слой 1: Глубокий аналоговый sub-swell (вдох пространства, проседает 96 → 62 Hz) ──
        const subOsc = ctx.createOscillator();
        subOsc.type = 'sine';
        subOsc.frequency.setValueAtTime(96, t0);
        subOsc.frequency.exponentialRampToValueAtTime(62, t0 + sweepDur);
        const subEnv = ctx.createGain();
        subEnv.gain.setValueAtTime(0.0008, t0);
        subEnv.gain.exponentialRampToValueAtTime(0.045, t0 + sweepDur * 0.45);
        subEnv.gain.exponentialRampToValueAtTime(0.22, t0 + sweepDur - 0.015);
        subEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + sweepDur + 0.018);
        subOsc.connect(subEnv);
        subEnv.connect(masterEnv);
        sources.push(subOsc);
        nodes.push(subEnv);
        // ── Слой 2: Аналоговая плёночная перемотка назад (bandpass-шум + LFO flutter 16 → 28 Hz) ──
        const tapeNoise = ctx.createBufferSource();
        tapeNoise.buffer = noiseBuf;
        tapeNoise.loop = true;
        const tapeBp = ctx.createBiquadFilter();
        tapeBp.type = 'bandpass';
        tapeBp.frequency.setValueAtTime(380, t0);
        tapeBp.frequency.exponentialRampToValueAtTime(1320, t0 + sweepDur);
        tapeBp.Q.value = 1.5;
        const flutterGain = ctx.createGain();
        flutterGain.gain.setValueAtTime(0.65, t0);
        const flutterLfo = ctx.createOscillator();
        flutterLfo.type = 'sine';
        flutterLfo.frequency.setValueAtTime(15, t0);
        flutterLfo.frequency.exponentialRampToValueAtTime(28, t0 + sweepDur);
        const flutterDepth = ctx.createGain();
        flutterDepth.gain.setValueAtTime(0.35, t0);
        flutterLfo.connect(flutterDepth);
        flutterDepth.connect(flutterGain.gain);
        const tapeEnv = ctx.createGain();
        tapeEnv.gain.setValueAtTime(0.001, t0);
        tapeEnv.gain.exponentialRampToValueAtTime(0.055, t0 + sweepDur * 0.4);
        tapeEnv.gain.exponentialRampToValueAtTime(0.24, t0 + sweepDur - 0.015);
        tapeEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + sweepDur + 0.018);
        tapeNoise.connect(tapeBp);
        tapeBp.connect(flutterGain);
        flutterGain.connect(tapeEnv);
        tapeEnv.connect(masterEnv);
        sources.push(tapeNoise, flutterLfo);
        nodes.push(tapeBp, flutterGain, flutterDepth, tapeEnv);
        // ── Слой 3: «Перевёрнутый» тёплый аккорд (reverse reverb swell + tape wow) ──
        const chordLp = ctx.createBiquadFilter();
        chordLp.type = 'lowpass';
        chordLp.frequency.setValueAtTime(520, t0);
        chordLp.frequency.exponentialRampToValueAtTime(1480, t0 + sweepDur);
        chordLp.Q.value = 0.85;
        const chordEnv = ctx.createGain();
        chordEnv.gain.setValueAtTime(0.0006, t0);
        chordEnv.gain.exponentialRampToValueAtTime(0.025, t0 + sweepDur * 0.48);
        chordEnv.gain.exponentialRampToValueAtTime(0.115, t0 + sweepDur - 0.015);
        chordEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + sweepDur + 0.016);
        const wowLfo = ctx.createOscillator();
        wowLfo.type = 'sine';
        wowLfo.frequency.setValueAtTime(6.2, t0);
        wowLfo.frequency.linearRampToValueAtTime(9.5, t0 + sweepDur);
        const wowDepth = ctx.createGain();
        wowDepth.gain.setValueAtTime(22, t0); // ±22 cents аналогового «плавания» ленты
        wowLfo.connect(wowDepth);
        sources.push(wowLfo);
        nodes.push(chordLp, chordEnv, wowDepth);
        // Ностальгический тёплый аккорд (F#3, A3, C#4 — в духе инди-акустики Arcadia Bay)
        const chordNotes = [
            [185.0, 'triangle', 0.44],
            [220.0, 'sine', 0.34],
            [277.18, 'triangle', 0.26],
        ];
        for (const [freq, type, weight] of chordNotes) {
            const o = ctx.createOscillator();
            o.type = type;
            // Лёгкий обратный наплыв питча (~полтона вниз → в ноту, как в reverse-сэмпле)
            o.frequency.setValueAtTime(freq * 0.94, t0);
            o.frequency.exponentialRampToValueAtTime(freq, t0 + sweepDur);
            wowDepth.connect(o.detune);
            const g = ctx.createGain();
            g.gain.value = weight;
            o.connect(g);
            g.connect(chordLp);
            sources.push(o);
            nodes.push(g);
        }
        chordLp.connect(chordEnv);
        chordEnv.connect(masterEnv);
        // ── Слой 4: Мягкий глубокий плёночный thump + сухой щелчок фиксации времени ──
        const lockAt = t0 + sweepDur;
        const thumpOsc = ctx.createOscillator();
        thumpOsc.type = 'sine';
        thumpOsc.frequency.setValueAtTime(118, lockAt);
        thumpOsc.frequency.exponentialRampToValueAtTime(44, lockAt + 0.095);
        const thumpEnv = ctx.createGain();
        thumpEnv.gain.setValueAtTime(0.0001, lockAt);
        thumpEnv.gain.linearRampToValueAtTime(0.24, lockAt + 0.005);
        thumpEnv.gain.exponentialRampToValueAtTime(0.0001, lockAt + 0.11);
        thumpOsc.connect(thumpEnv);
        thumpEnv.connect(masterEnv);
        sources.push(thumpOsc);
        nodes.push(thumpEnv);
        const snapNoise = ctx.createBufferSource();
        snapNoise.buffer = noiseBuf;
        const snapBp = ctx.createBiquadFilter();
        snapBp.type = 'bandpass';
        snapBp.frequency.value = 1850;
        snapBp.Q.value = 1.2;
        const snapEnv = ctx.createGain();
        snapEnv.gain.setValueAtTime(0.0001, lockAt);
        snapEnv.gain.linearRampToValueAtTime(0.085, lockAt + 0.002);
        snapEnv.gain.exponentialRampToValueAtTime(0.0001, lockAt + 0.022);
        snapNoise.connect(snapBp);
        snapBp.connect(snapEnv);
        snapEnv.connect(masterEnv);
        sources.push(snapNoise);
        nodes.push(snapBp, snapEnv);
        let cleaned = false;
        let cleanupTimer = 0;
        const disconnectAll = () => {
            if (cleaned)
                return;
            cleaned = true;
            window.clearTimeout(cleanupTimer);
            cleanupTimer = 0;
            if (this.lisRewindStopper === stopFn) {
                this.lisRewindStopper = null;
            }
            for (const src of sources) {
                try {
                    src.stop();
                }
                catch {
                    /* already stopped */
                }
                try {
                    src.disconnect();
                }
                catch {
                    /* ignore */
                }
            }
            for (const node of nodes) {
                try {
                    node.disconnect();
                }
                catch {
                    /* ignore */
                }
            }
        };
        const stopFn = (fadeSec = 0.055) => {
            if (cleaned)
                return;
            const now = ctx.currentTime;
            const dur = Math.max(0.015, fadeSec);
            masterEnv.gain.cancelScheduledValues(now);
            masterEnv.gain.setValueAtTime(Math.max(0.0001, masterEnv.gain.value), now);
            masterEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            if (chapterMaster && this.meUsingChapterTrack) {
                chapterMaster.gain.cancelScheduledValues(now);
                chapterMaster.gain.setValueAtTime(chapterMaster.gain.value, now);
                chapterMaster.gain.linearRampToValueAtTime(1, now + 0.14);
            }
            window.clearTimeout(cleanupTimer);
            cleanupTimer = window.setTimeout(disconnectAll, Math.round(dur * 1000) + 25);
        };
        this.lisRewindStopper = stopFn;
        subOsc.start(t0);
        subOsc.stop(t0 + sweepDur + 0.03);
        tapeNoise.start(t0);
        tapeNoise.stop(t0 + sweepDur + 0.03);
        flutterLfo.start(t0);
        flutterLfo.stop(t0 + sweepDur + 0.03);
        wowLfo.start(t0);
        wowLfo.stop(t0 + sweepDur + 0.03);
        for (const src of sources) {
            if (src !== subOsc && src !== tapeNoise && src !== flutterLfo && src !== wowLfo && src !== thumpOsc && src !== snapNoise) {
                src.start(t0);
                src.stop(t0 + sweepDur + 0.03);
            }
        }
        thumpOsc.start(lockAt);
        thumpOsc.stop(lockAt + 0.12);
        snapNoise.start(lockAt);
        snapNoise.stop(lockAt + 0.03);
        cleanupTimer = window.setTimeout(disconnectAll, Math.round(totalDur * 1000) + 60);
    }
    synthesizeSfx(ctx, kind, volume = 1) {
        if (!this.sfxGain)
            return;
        const vol = clamp(volume, 0.05, 1.5);
        const noise = this.getNoiseBuffer();
        const t0 = ctx.currentTime + 0.004;
        if (kind === 'pager-buzz') {
            // Двойной глухой вибро-гул мотора пейджера (~125–140 Hz через lowpass ~300 Hz с 30 Hz АМ)
            const fireBurst = (startAt, durSec) => {
                const oscSaw = ctx.createOscillator();
                oscSaw.type = 'sawtooth';
                oscSaw.frequency.setValueAtTime(118, startAt);
                oscSaw.frequency.linearRampToValueAtTime(138, startAt + 0.032);
                oscSaw.frequency.setValueAtTime(132, startAt + durSec - 0.025);
                oscSaw.frequency.linearRampToValueAtTime(108, startAt + durSec);
                const oscTri = ctx.createOscillator();
                oscTri.type = 'triangle';
                oscTri.frequency.setValueAtTime(124, startAt);
                oscTri.frequency.linearRampToValueAtTime(142, startAt + 0.035);
                oscTri.frequency.linearRampToValueAtTime(112, startAt + durSec);
                const lp = ctx.createBiquadFilter();
                lp.type = 'lowpass';
                lp.frequency.value = 300;
                lp.Q.value = 1.45;
                const amGain = ctx.createGain();
                amGain.gain.value = 0.72;
                const lfo = ctx.createOscillator();
                lfo.type = 'sine';
                lfo.frequency.value = 30;
                const lfoDepth = ctx.createGain();
                lfoDepth.gain.value = 0.28;
                lfo.connect(lfoDepth);
                lfoDepth.connect(amGain.gain);
                const env = ctx.createGain();
                env.gain.setValueAtTime(0.0001, startAt);
                env.gain.linearRampToValueAtTime(0.24 * vol, startAt + 0.014);
                env.gain.setValueAtTime(0.22 * vol, startAt + durSec - 0.022);
                env.gain.exponentialRampToValueAtTime(0.0001, startAt + durSec);
                oscSaw.connect(lp);
                oscTri.connect(lp);
                lp.connect(amGain);
                amGain.connect(env);
                env.connect(this.sfxGain);
                oscSaw.start(startAt);
                oscTri.start(startAt);
                lfo.start(startAt);
                const stopAt = startAt + durSec + 0.012;
                oscSaw.stop(stopAt);
                oscTri.stop(stopAt);
                lfo.stop(stopAt);
                oscSaw.addEventListener('ended', () => {
                    oscSaw.disconnect();
                    oscTri.disconnect();
                    lfo.disconnect();
                    lfoDepth.disconnect();
                    lp.disconnect();
                    amGain.disconnect();
                    env.disconnect();
                });
            };
            // Два плотных такта: 160 мс ON → 110 мс пауза → 160 мс ON
            fireBurst(t0, 0.16);
            fireBurst(t0 + 0.27, 0.16);
            return;
        }
        if (kind === 'pager-beep') {
            // Короткий пьезо-бип ретро-пейджера (~2040 Hz, ~40 мс, мягкий envelope без щелчка)
            const osc = ctx.createOscillator();
            osc.type = 'sine';
            const baseFreq = 2040 + (Math.random() - 0.5) * 90;
            osc.frequency.setValueAtTime(baseFreq, t0);
            osc.frequency.setValueAtTime(baseFreq * 1.015, t0 + 0.016);
            const overtone = ctx.createOscillator();
            overtone.type = 'triangle';
            overtone.frequency.setValueAtTime(baseFreq * 2, t0);
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = 2150;
            filter.Q.value = 1.8;
            const overGain = ctx.createGain();
            overGain.gain.value = 0.16;
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, t0);
            env.gain.linearRampToValueAtTime(0.11 * vol, t0 + 0.004);
            env.gain.setValueAtTime(0.095 * vol, t0 + 0.022);
            env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.044);
            osc.connect(filter);
            overtone.connect(overGain);
            overGain.connect(filter);
            filter.connect(env);
            env.connect(this.sfxGain);
            osc.start(t0);
            overtone.start(t0);
            osc.stop(t0 + 0.048);
            overtone.stop(t0 + 0.048);
            osc.addEventListener('ended', () => {
                osc.disconnect();
                overtone.disconnect();
                overGain.disconnect();
                filter.disconnect();
                env.disconnect();
            });
            return;
        }
        if (kind === 'pager-click') {
            // Тихий тактильный клик резиновой/мембранной кнопки пейджера
            const src = ctx.createBufferSource();
            src.buffer = noise;
            const band = ctx.createBiquadFilter();
            band.type = 'bandpass';
            band.frequency.value = 2900 * (0.94 + Math.random() * 0.12);
            band.Q.value = 2.4;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.075 * vol), t0 + 0.002);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.017);
            src.connect(band);
            band.connect(g);
            g.connect(this.sfxGain);
            src.start(t0, Math.random() * 0.5, 0.024);
            src.addEventListener('ended', () => {
                src.disconnect();
                band.disconnect();
                g.disconnect();
            });
            const osc = ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(340, t0);
            osc.frequency.exponentialRampToValueAtTime(165, t0 + 0.018);
            const og = ctx.createGain();
            og.gain.setValueAtTime(0.0001, t0);
            og.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.042 * vol), t0 + 0.002);
            og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022);
            osc.connect(og);
            og.connect(this.sfxGain);
            osc.start(t0);
            osc.stop(t0 + 0.026);
            osc.addEventListener('ended', () => {
                osc.disconnect();
                og.disconnect();
            });
            return;
        }
        if (kind === 'scratch-up' || kind === 'scratch-down') {
            const up = kind === 'scratch-up';
            // 1) Ленточный шорох-свип (bandpass noise sweep)
            const nSrc = ctx.createBufferSource();
            nSrc.buffer = noise;
            const nBand = ctx.createBiquadFilter();
            nBand.type = 'bandpass';
            nBand.Q.value = 1.9;
            nBand.frequency.setValueAtTime(up ? 1300 : 4000, t0);
            nBand.frequency.exponentialRampToValueAtTime(up ? 4400 : 850, t0 + 0.19);
            const nGain = ctx.createGain();
            nGain.gain.setValueAtTime(0.0001, t0);
            nGain.gain.linearRampToValueAtTime(0.18 * vol, t0 + 0.025);
            nGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.21);
            nSrc.connect(nBand);
            nBand.connect(nGain);
            nGain.connect(this.sfxGain);
            nSrc.start(t0, Math.random() * 0.4, 0.24);
            nSrc.addEventListener('ended', () => {
                nSrc.disconnect();
                nBand.disconnect();
                nGain.disconnect();
            });
            // 2) Характерный deck-zip / tape-scratch свип
            const zOsc = ctx.createOscillator();
            zOsc.type = 'sawtooth';
            zOsc.frequency.setValueAtTime(up ? 310 : 1350, t0);
            zOsc.frequency.exponentialRampToValueAtTime(up ? 1480 : 240, t0 + 0.17);
            const zFilter = ctx.createBiquadFilter();
            zFilter.type = 'bandpass';
            zFilter.Q.value = 2.6;
            zFilter.frequency.setValueAtTime(up ? 720 : 2400, t0);
            zFilter.frequency.exponentialRampToValueAtTime(up ? 2800 : 580, t0 + 0.17);
            const zGain = ctx.createGain();
            zGain.gain.setValueAtTime(0.0001, t0);
            zGain.gain.linearRampToValueAtTime(0.085 * vol, t0 + 0.02);
            zGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.185);
            zOsc.connect(zFilter);
            zFilter.connect(zGain);
            zGain.connect(this.sfxGain);
            zOsc.start(t0);
            zOsc.stop(t0 + 0.2);
            zOsc.addEventListener('ended', () => {
                zOsc.disconnect();
                zFilter.disconnect();
                zGain.disconnect();
            });
            // 3) Начальный механический щелчок расцепления старой кассеты (фиксация новой — отдельным 'insert')
            const osc = ctx.createOscillator();
            osc.type = 'triangle';
            const freq = up ? 210 : 175;
            osc.frequency.setValueAtTime(freq, t0);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.52, t0 + 0.05);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0001, 0.13 * vol), t0 + 0.003);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.06);
            osc.connect(g);
            g.connect(this.sfxGain);
            osc.start(t0);
            osc.stop(t0 + 0.07);
            osc.addEventListener('ended', () => {
                osc.disconnect();
                g.disconnect();
            });
            return;
        }
        const cfg = kind === 'insert'
            ? { band: 2350, q: 1.65, peak: 0.22, decay: 0.042, thump: 195, thumpGain: 0.12, second: 0.042 }
            : kind === 'drop'
                ? { band: 1450, q: 1.1, peak: 0.15, decay: 0.055, thump: 135, thumpGain: 0.14, second: 0 }
                : kind === 'case-open'
                    ? { band: 3100, q: 2.0, peak: 0.11, decay: 0.028, thump: 290, thumpGain: 0.045, second: 0 }
                    : kind === 'case-close'
                        ? { band: 2650, q: 1.75, peak: 0.23, decay: 0.038, thump: 225, thumpGain: 0.14, second: 0.026 }
                        : { band: 3400, q: 2.2, peak: 0.1, decay: 0.024, thump: 260, thumpGain: 0.05, second: 0 };
        const click = (at, scale) => {
            const src = ctx.createBufferSource();
            src.buffer = noise;
            const band = ctx.createBiquadFilter();
            band.type = 'bandpass';
            band.frequency.value = cfg.band * (0.92 + Math.random() * 0.16);
            band.Q.value = cfg.q;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, at);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0001, cfg.peak * scale * vol), at + 0.0025);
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
            og.gain.exponentialRampToValueAtTime(Math.max(0.0001, cfg.thumpGain * scale * vol), at + 0.004);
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
            click(t0 + cfg.second, 0.5);
    }
    // ───────────────────────────── разблокировка ─────────────────────────────
    /**
     * Разблокировка AudioContext только для UI-SFX при явном действии пользователя.
     * Никогда не запускает музыку автоматически — воспроизведение стартует строго по клику по плееру.
     */
    unlock(_autoplay = false) {
        this.ensureGraph();
        this.resumeContext();
    }
    markUnlocked() {
        if (this.unlocked)
            return;
        this.unlocked = true;
        this.mePendingChapterParams = null;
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
    clearStartHold() {
        window.clearTimeout(this.startHoldTimer);
        this.startHoldTimer = 0;
        this.startHoldUntil = 0;
    }
    /**
     * Честный запуск воспроизведения (без «немого воспроизведения»):
     * - сначала гарантированно делает `await ctx.resume()`, затем проверяет/поднимает `muteGain` и `cassetteDuckGain`,
     *   затем `await this.audio.play()`;
     * - переводит UI в состояние playing (`wantsPlay && engaged`) ТОЛЬКО если `ctx.state === 'running'` и `!this.audio.paused`.
     * - `spinUp`: тяжёлый холодный разгон мотора (2.2с от 0.065 до 1.0, без скачка если перехватили торможение);
     * - `catch`: живой подхват ленты после смены кассеты (~650мс от 0.28 до 1.0);
     * - `instant`: мгновенный старт.
     */
    async startPlayback(mode, delayMs = 0) {
        if (this.currentIndex < 0)
            return false;
        this.clearStartHold();
        const token = ++this.tapeToken;
        this.ensureGraph();
        const ctx = this.ctx;
        // 1) Сначала гарантированно выводим AudioContext из suspended
        if (ctx && ctx.state !== 'running') {
            try {
                await ctx.resume();
            }
            catch {
                if (token === this.tapeToken) {
                    this.engaged = false;
                    this.wantsPlay = false;
                    this.emit();
                }
                return false;
            }
            if (this.disposed || token !== this.tapeToken)
                return false;
            if (ctx.state !== 'running') {
                this.engaged = false;
                this.wantsPlay = false;
                this.emit();
                return false;
            }
        }
        const wasPaused = this.audio.paused;
        let startRate = 1;
        let rampMs = 0;
        let gainFadeSec = 0.02;
        let ease = (t) => 1 - Math.pow(1 - t, 2.2);
        if (mode === 'spinUp') {
            startRate = !wasPaused ? clamp(this.currentRate, MIN_RATE, 0.96) : MIN_RATE;
            const frac = clamp((1 - startRate) / (1 - MIN_RATE), 0.12, 1);
            rampMs = Math.round(SPIN_UP_MS * frac);
            gainFadeSec = SPIN_UP_GAIN_SEC;
            ease = (t) => 1 - Math.pow(1 - t, 2.2);
        }
        else if (mode === 'catch') {
            startRate = TAPE_CATCH_START_RATE;
            rampMs = TAPE_CATCH_MS;
            gainFadeSec = 0.08;
            ease = (t) => 1 - Math.pow(1 - t, 2.5);
        }
        const effectiveDelayMs = delayMs > 0 && wasPaused && mode !== 'instant' && ctx && this.tapeGain ? delayMs : 0;
        // 2) Гарантируем рабочую громкость всех шин (чтобы не залипали в 0 после старых кроссфейдов)
        if (ctx) {
            const t = ctx.currentTime;
            if (this.muteGain) {
                rampParam(this.muteGain.gain, this.muted ? 0 : 1, t, 0.03, false);
            }
            if (this.cassetteDuckGain) {
                scheduleEqualPowerFade(this.cassetteDuckGain.gain, this.cassetteDuckTrack, 1, t, 0.06, 'in', false);
            }
            if (this.tapeGain) {
                if (effectiveDelayMs > 0) {
                    const delaySec = effectiveDelayMs / 1000;
                    rampParam(this.tapeGain.gain, 0, t, 0, false);
                    this.tapeGain.gain.setValueAtTime(0, t + delaySec);
                    this.tapeGain.gain.linearRampToValueAtTime(1, t + delaySec + gainFadeSec);
                }
                else if (wasPaused && mode !== 'instant') {
                    rampParam(this.tapeGain.gain, 0, t, 0, false);
                    this.tapeGain.gain.linearRampToValueAtTime(1, t + gainFadeSec);
                }
                else {
                    rampParam(this.tapeGain.gain, 1, t, gainFadeSec, false);
                }
            }
        }
        if (effectiveDelayMs > 0) {
            this.setRate(MIN_RATE);
            this.startHoldUntil = performance.now() + effectiveDelayMs;
        }
        else if (mode !== 'instant') {
            this.setRate(startRate);
        }
        else {
            this.setRate(1);
        }
        // 3) Запускаем <audio> и переводим UI в playing ТОЛЬКО после подтверждённого старта
        try {
            await this.audio.play();
        }
        catch {
            if (token !== this.tapeToken)
                return false;
            this.clearStartHold();
            this.engaged = false;
            this.wantsPlay = false;
            this.setRate(1);
            if (ctx && this.tapeGain)
                rampParam(this.tapeGain.gain, 1, ctx.currentTime, 0, false);
            this.emit();
            return false;
        }
        if (this.disposed || token !== this.tapeToken)
            return false;
        if (this.audio.paused || (ctx && ctx.state !== 'running')) {
            this.clearStartHold();
            this.engaged = false;
            this.wantsPlay = false;
            this.emit();
            return false;
        }
        this.playingIntent = true;
        this.meUserPaused = false;
        this.wantsPlay = true;
        this.engaged = true;
        this.markUnlocked();
        this.emit();
        if (effectiveDelayMs > 0) {
            const remaining = Math.max(0, this.startHoldUntil - performance.now());
            if (remaining > 8) {
                this.startHoldTimer = window.setTimeout(() => {
                    if (token !== this.tapeToken)
                        return;
                    this.startHoldTimer = 0;
                    this.startHoldUntil = 0;
                    this.setRate(startRate);
                    if (rampMs > 0)
                        this.animateRate(startRate, 1, rampMs, token, ease);
                }, remaining);
                return true;
            }
            this.startHoldUntil = 0;
            this.setRate(startRate);
        }
        if (rampMs > 0) {
            this.animateRate(startRate, 1, rampMs, token, ease);
        }
        return true;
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
    /** Tape Stop: тяжёлое инерционное торможение ленты за 2.4с с удержанием громкости до последних ~400мс. */
    tapeStop() {
        this.clearStartHold();
        this.clearSkipWind();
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
        const fadeStart = Math.max(0.05, dur - TAPE_STOP_FADE_TAIL_SEC);
        rampParam(this.tapeGain.gain, 1, t, 0.02, false);
        this.tapeGain.gain.setValueAtTime(1, t + fadeStart);
        this.tapeGain.gain.linearRampToValueAtTime(0, t + dur);
        this.animateRate(this.currentRate, MIN_RATE, TAPE_STOP_MS, token, (k) => Math.pow(k, 1.35), () => {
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
            if (ctx.state === 'running') {
                this.markUnlocked();
            }
            this.emit();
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
        this.cassetteDuckGain = ctx.createGain();
        this.cassetteDuckGain.gain.value = 1;
        // Чистая шина для ручных треков глав Me + потоковые 2-слотовые кроссфейдеры + AnalyserNode для one-shot
        this.meChapterMaster = ctx.createGain();
        this.meChapterMaster.gain.value = 1;
        for (const slot of this.meChapterSlots) {
            if (!slot.source) {
                slot.source = ctx.createMediaElementSource(slot.audio);
            }
            slot.gain = ctx.createGain();
            slot.gain.gain.value = 0;
            slot.source.connect(slot.gain);
            slot.gain.connect(this.meChapterMaster);
        }
        this.meOneShotAnalyser = ctx.createAnalyser();
        this.meOneShotAnalyser.fftSize = 128;
        this.meOneShotAnalyser.smoothingTimeConstant = 0.65;
        this.meOneShotFreqData = new Uint8Array(new ArrayBuffer(this.meOneShotAnalyser.frequencyBinCount));
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 512;
        this.analyser.smoothingTimeConstant = 0.68;
        this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
        this.muteGain = ctx.createGain();
        this.sfxGain = ctx.createGain();
        // +25% к базовой громкости всех SFX (0.55 → 0.6875); музыка кассеты и глав Me идёт мимо sfxGain
        this.sfxGain.gain.value = 0.6875;
        // Мягкий лимитер на SFX-шине защищает от клиппинга при наложении кликов/скретчей (потолок <= 0.95)
        this.sfxLimiter = ctx.createDynamicsCompressor();
        this.sfxLimiter.threshold.value = -3.5;
        this.sfxLimiter.knee.value = 6;
        this.sfxLimiter.ratio.value = 6;
        this.sfxLimiter.attack.value = 0.002;
        this.sfxLimiter.release.value = 0.08;
        media.connect(this.tapeGain);
        this.tapeGain.connect(this.busIn);
        this.busIn.connect(this.lowpass);
        this.lowpass.connect(this.peaking);
        this.peaking.connect(this.muffleGain);
        this.muffleGain.connect(this.cassetteDuckGain);
        this.cassetteDuckGain.connect(this.analyser);
        this.meChapterMaster.connect(this.analyser);
        this.analyser.connect(this.muteGain);
        this.meOneShotAnalyser.connect(this.sfxGain);
        this.sfxGain.connect(this.sfxLimiter);
        this.sfxLimiter.connect(this.muteGain);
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
        const now = ctx.currentTime;
        const d = Math.max(0, durationSec);
        const mode = this.modalFocus ? 'deep' : this.tabMuffled ? 'room' : 'clean';
        const p = MUFFLE_PRESETS[mode];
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
        set('play', () => {
            if (this.meChapterParams?.src && this.meChapterParams.mode !== 'oneshot' && !this.meCassetteOverride) {
                void this.resumeMeChapterAudio();
            }
            else {
                this.play();
            }
        });
        set('pause', () => {
            if (this.meUsingChapterTrack) {
                this.pauseMeChapterAudio();
            }
            else {
                this.pause();
            }
        });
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
        this.disposed = true;
        window.clearTimeout(this.reversePrepTimer);
        this.beginMeTransition();
        this.meChapterToken++;
        this.mePendingChapterParams = null;
        this.stopMeOneShot();
        this.stopMeChapterVoice(0);
        for (const slot of this.meChapterSlots) {
            window.clearTimeout(slot.fadeTimer);
            slot.audio.pause();
            slot.audio.removeAttribute('src');
            slot.audio.load();
        }
        this.meBufferCache.clear();
        this.meMissingUrls.clear();
        this.meBufferJobs.clear();
        this.clearStartHold();
        this.clearSkipWind();
        this.progressScrubbing = false;
        this.tapeToken++;
        if (this.scrub)
            this.cancelScrub();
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