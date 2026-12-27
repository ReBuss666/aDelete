import { ABOUT_CHAPTERS, ABOUT_GLSL_MODES, UNDERTALE_DIALOGUE_LINES, applyTypographyStyles, cloneMeChapters, getYouTubeFallbackThumbUrl, getYouTubeThumbUrl, parseYouTubeVideoId, resolveAboutLocale, resolveScrambleGlyphs, } from './aboutChapters.js';
import { DetroitZone, EugeneZone, LifeIsStrangeZone, MeKineticEngine, PortalZone, UndertaleZone, } from './meKinetic.js';
import { MeMedia3DLayer } from './meMedia3d.js';
import { TextScramble } from './scramble.js';
const GLSL_STORAGE_KEY = 'meGlslMode';
const CHAPTER_AUDIO_DEBOUNCE_MS = 250;
function isValidGlslMode(value) {
    return (value === 'off' ||
        value === 'flare' ||
        value === 'prism' ||
        value === 'bend' ||
        value === 'debug');
}
function prefersReducedMotion() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
/** Возвращает вертикальную позицию узла относительно скролл-контейнера panel, учитывая вложенные position: relative. */
function getOffsetTopInPanel(node, panel) {
    let y = 0;
    let cur = node;
    while (cur && cur !== panel) {
        y += cur.offsetTop;
        const parent = cur.offsetParent;
        if (!parent || parent === cur)
            break;
        cur = parent;
    }
    return y;
}
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (text !== undefined)
        node.textContent = text;
    return node;
}
function createPixelHeartSvg(width = 20, height = 18) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 9 8');
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('me-ut-heart-svg');
    const pixels = [
        [1, 0, 2], [6, 0, 2],
        [0, 1, 4], [5, 1, 4],
        [0, 2, 9],
        [0, 3, 9],
        [1, 4, 7],
        [2, 5, 5],
        [3, 6, 3],
        [4, 7, 1],
    ];
    for (const [x, y, w] of pixels) {
        const rect = document.createElementNS(ns, 'rect');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', String(w));
        rect.setAttribute('height', '1');
        rect.setAttribute('fill', 'currentColor');
        svg.appendChild(rect);
    }
    return svg;
}
function createPixelHeartHalfSvg(side, width = 20, height = 18) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 9 8');
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    // Зигзагообразный вертикальный раскол по центру (как в Undertale)
    const pixels = side === 'left'
        ? [
            [1, 0, 2],
            [0, 1, 4],
            [0, 2, 4],
            [0, 3, 5],
            [1, 4, 3],
            [2, 5, 3],
            [3, 6, 1],
        ]
        : [
            [6, 0, 2],
            [5, 1, 4],
            [4, 2, 5],
            [5, 3, 4],
            [4, 4, 4],
            [5, 5, 2],
            [4, 6, 2],
            [4, 7, 1],
        ];
    for (const [x, y, w] of pixels) {
        const rect = document.createElementNS(ns, 'rect');
        rect.setAttribute('x', String(x));
        rect.setAttribute('y', String(y));
        rect.setAttribute('width', String(w));
        rect.setAttribute('height', '1');
        rect.setAttribute('fill', 'currentColor');
        svg.appendChild(rect);
    }
    return svg;
}
/**
 * Трёхфазная fixed-анимация вылета, раскола и взрыва души (сердечка) Undertale:
 * 1) Подлёт вверх (~240ms) с лёгким замедлением и микро-дрожью в верхней точке;
 * 2) Раскол по вертикальному зигзагу на 2 половинки (~180ms), расходящиеся на ±5px;
 * 3) Взрыв на 6 красных пиксельных осколков (~700ms) с 2D-гравитацией и вращением по 90°.
 * После завершения полностью удаляет слой из DOM и останавливает rAF (0% нагрузки в простое).
 */
class UndertaleHeartShatter {
    static LIFT_MS = 240;
    static CRACK_MS = 180;
    static SHATTER_MS = 700;
    static GRAVITY = 780;
    layerEl;
    wholeEl;
    leftHalfEl;
    rightHalfEl;
    shards = [];
    audio;
    onDone;
    startX;
    startY;
    liftDist;
    width;
    height;
    startTime = 0;
    phase = 1;
    rafId = 0;
    disposed = false;
    constructor(opts) {
        this.audio = opts.audio;
        this.onDone = opts.onDone;
        this.width = Math.max(14, Math.round(opts.width || 20));
        this.height = Math.max(12, Math.round(opts.height || 18));
        // Держим старт строго ниже верхней стеклянной шапки (~70px), чтобы взрыв всегда был виден
        const safeMinPeakY = 78;
        const clampedTop = Math.max(safeMinPeakY + 34, Math.min(window.innerHeight - 64, opts.top));
        this.startX = Math.max(16, Math.min(window.innerWidth - this.width - 16, opts.left));
        this.startY = opts.top >= safeMinPeakY + 12 ? opts.top : clampedTop;
        const rawLift = 68;
        this.liftDist = Math.max(36, Math.min(rawLift, this.startY - safeMinPeakY));
        this.layerEl = el('div', 'me-ut-shatter-layer');
        this.layerEl.setAttribute('aria-hidden', 'true');
        // Фаза 1: целое сердечко
        this.wholeEl = el('div', 'me-ut-shatter-piece');
        const wholeSvg = createPixelHeartSvg(this.width, this.height);
        wholeSvg.classList.remove('me-ut-heart-svg');
        this.wholeEl.appendChild(wholeSvg);
        this.wholeEl.style.transform = `translate3d(${this.startX.toFixed(1)}px, ${this.startY.toFixed(1)}px, 0)`;
        // Фаза 2: левая и правая половинки
        this.leftHalfEl = el('div', 'me-ut-shatter-piece');
        this.leftHalfEl.appendChild(createPixelHeartHalfSvg('left', this.width, this.height));
        this.leftHalfEl.style.display = 'none';
        this.rightHalfEl = el('div', 'me-ut-shatter-piece');
        this.rightHalfEl.appendChild(createPixelHeartHalfSvg('right', this.width, this.height));
        this.rightHalfEl.style.display = 'none';
        this.layerEl.append(this.wholeEl, this.leftHalfEl, this.rightHalfEl);
        // Фаза 3: 6 крошечных красных пиксельных осколков
        const peakCenterX = this.startX + this.width * 0.5;
        const peakCenterY = this.startY - this.liftDist + this.height * 0.5;
        const shardTemplates = [
            { ox: -5, oy: -2, vx: -195, vy: -190, size: 5, spinDir: -1, spinMs: 92 },
            { ox: -3, oy: -4, vx: -122, vy: -278, size: 6, spinDir: 1, spinMs: 112 },
            { ox: -2, oy: 2, vx: -48, vy: -222, size: 4, spinDir: -1, spinMs: 102 },
            { ox: 2, oy: 2, vx: 54, vy: -236, size: 4, spinDir: 1, spinMs: 98 },
            { ox: 3, oy: -4, vx: 128, vy: -286, size: 6, spinDir: -1, spinMs: 116 },
            { ox: 5, oy: -2, vx: 202, vy: -184, size: 5, spinDir: 1, spinMs: 90 },
        ];
        for (let i = 0; i < shardTemplates.length; i++) {
            const tpl = shardTemplates[i];
            const shardEl = el('div', 'me-ut-shard');
            shardEl.style.width = `${tpl.size}px`;
            shardEl.style.height = `${tpl.size}px`;
            shardEl.style.display = 'none';
            this.layerEl.appendChild(shardEl);
            const jitter = 0.9 + Math.random() * 0.2;
            this.shards.push({
                el: shardEl,
                x0: peakCenterX + tpl.ox - tpl.size * 0.5,
                y0: peakCenterY + tpl.oy - tpl.size * 0.5,
                vx: tpl.vx * jitter,
                vy: tpl.vy * (0.92 + Math.random() * 0.16),
                spinDir: tpl.spinDir,
                spinMs: tpl.spinMs,
                startRot: (i % 4) * 90,
            });
        }
        document.body.appendChild(this.layerEl);
        this.startTime = performance.now();
        this.rafId = requestAnimationFrame(this.tick);
    }
    tick = (now) => {
        if (this.disposed)
            return;
        const elapsed = Math.max(0, now - this.startTime);
        const liftEnd = UndertaleHeartShatter.LIFT_MS;
        const crackEnd = liftEnd + UndertaleHeartShatter.CRACK_MS;
        const totalEnd = crackEnd + UndertaleHeartShatter.SHATTER_MS;
        const peakY = this.startY - this.liftDist;
        if (elapsed < liftEnd) {
            // Фаза 1: резвый подлёт вверх с замедлением и микро-дрожью в верхней точке
            const p = elapsed / liftEnd;
            const easeOut = 1 - Math.pow(1 - p, 3);
            const y = this.startY - this.liftDist * easeOut;
            let jx = 0;
            let jy = 0;
            if (p > 0.62) {
                const shakeAmp = ((p - 0.62) / 0.38) * 1.9;
                const step = Math.floor(elapsed / 26);
                jx = (step % 2 === 0 ? 1 : -1) * shakeAmp;
                jy = ((step >> 1) % 2 === 0 ? 0.6 : -0.6) * shakeAmp;
            }
            this.wholeEl.style.transform = `translate3d(${(this.startX + jx).toFixed(1)}px, ${(y + jy).toFixed(1)}px, 0)`;
        }
        else if (elapsed < crackEnd) {
            // Фаза 2: раскол на две половинки и короткая пауза перед взрывом
            if (this.phase === 1) {
                this.phase = 2;
                this.wholeEl.style.display = 'none';
                this.leftHalfEl.style.display = 'block';
                this.rightHalfEl.style.display = 'block';
                this.audio.playUndertaleShatter(UndertaleHeartShatter.CRACK_MS / 1000);
            }
            const crackElapsed = elapsed - liftEnd;
            const splitP = Math.min(1, crackElapsed / 46);
            const splitEase = 1 - Math.pow(1 - splitP, 3);
            const sep = 5.5 * splitEase;
            const tilt = 5.5 * splitEase;
            // Едва заметная дрожь перед разлётом на осколки
            let jitterX = 0;
            let jitterY = 0;
            if (crackElapsed > 105) {
                const step = Math.floor(crackElapsed / 24);
                jitterX = step % 2 === 0 ? 1.1 : -1.1;
                jitterY = (step >> 1) % 2 === 0 ? 0.7 : -0.7;
            }
            this.leftHalfEl.style.transform =
                `translate3d(${(this.startX - sep + jitterX).toFixed(1)}px, ${(peakY + jitterY).toFixed(1)}px, 0) rotate(${(-tilt).toFixed(1)}deg)`;
            this.rightHalfEl.style.transform =
                `translate3d(${(this.startX + sep - jitterX).toFixed(1)}px, ${(peakY - jitterY).toFixed(1)}px, 0) rotate(${tilt.toFixed(1)}deg)`;
        }
        else if (elapsed < totalEnd) {
            // Фаза 3: веерный разлёт 6 пиксельных осколков с гравитацией и поворотами по 90°
            if (this.phase !== 3) {
                this.phase = 3;
                this.wholeEl.style.display = 'none';
                this.leftHalfEl.style.display = 'none';
                this.rightHalfEl.style.display = 'none';
                for (const s of this.shards) {
                    s.el.style.display = 'block';
                }
            }
            const shatterMs = elapsed - crackEnd;
            const tSec = shatterMs / 1000;
            const p = Math.min(1, shatterMs / UndertaleHeartShatter.SHATTER_MS);
            const opacity = p < 0.44 ? 1 : Math.max(0, 1 - (p - 0.44) / 0.56);
            const opStr = opacity.toFixed(3);
            for (const s of this.shards) {
                const x = s.x0 + s.vx * tSec;
                const y = s.y0 + s.vy * tSec + 0.5 * UndertaleHeartShatter.GRAVITY * tSec * tSec;
                const deg = s.startRot + s.spinDir * Math.floor(shatterMs / s.spinMs) * 90;
                s.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${deg}deg)`;
                s.el.style.opacity = opStr;
            }
        }
        else {
            this.dispose();
            this.onDone();
            return;
        }
        this.rafId = requestAnimationFrame(this.tick);
    };
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        if (this.rafId !== 0) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
        this.layerEl.remove();
    }
}
function createYouTubePlaySvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M8.2 5.6L18.4 12L8.2 18.4V5.6Z');
    path.setAttribute('fill', 'currentColor');
    svg.appendChild(path);
    return svg;
}
function createUndertaleNextArrowSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 7 4');
    svg.setAttribute('width', '10');
    svg.setAttribute('height', '6');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    const rows = [
        [0, 0, 7],
        [1, 1, 5],
        [2, 2, 3],
        [3, 3, 1],
    ];
    for (const [x, y, w] of rows) {
        const r = document.createElementNS(ns, 'rect');
        r.setAttribute('x', String(x));
        r.setAttribute('y', String(y));
        r.setAttribute('width', String(w));
        r.setAttribute('height', '1');
        r.setAttribute('fill', 'currentColor');
        svg.appendChild(r);
    }
    return svg;
}
function stripLeadingAsterisk(text) {
    return text.replace(/^\s*\*\s*/, '');
}
const UT_SILENT_CHAR_RE = /[\s.,!?;:()—–\-«»"“”'…*]/;
class UndertaleDialogueController {
    chapterId;
    blockId;
    boxEl;
    textEl;
    lines;
    audio;
    isEditing;
    onLineChange;
    locale;
    lineIdx;
    fullText = '';
    charIdx = 0;
    audibleCount = 0;
    typing = false;
    startedOnce = false;
    userInitiated = false;
    inView = false;
    timerId = 0;
    disposed = false;
    constructor(opts) {
        this.chapterId = opts.chapterId;
        this.blockId = opts.blockId;
        this.boxEl = opts.boxEl;
        this.textEl = opts.textEl;
        this.lines = opts.lines.length > 0 ? opts.lines : UNDERTALE_DIALOGUE_LINES;
        this.locale = opts.locale;
        this.lineIdx = ((opts.initialLineIdx % this.lines.length) + this.lines.length) % this.lines.length;
        this.audio = opts.audio;
        this.isEditing = opts.isEditing;
        this.onLineChange = opts.onLineChange;
        this.fullText = this.getCurrentLineText();
        if (prefersReducedMotion() || this.isEditing()) {
            this.showCompleteInstant();
        }
        else {
            this.textEl.textContent = '';
            this.boxEl.classList.remove('is-complete');
        }
        this.boxEl.addEventListener('click', this.onClick);
        this.boxEl.addEventListener('keydown', this.onKeyDown);
    }
    getCurrentLineText() {
        const entry = this.lines[this.lineIdx] ?? this.lines[0];
        if (!entry)
            return '';
        return stripLeadingAsterisk(entry[this.locale] || entry.en || entry.ru || '');
    }
    showCompleteInstant() {
        this.stopTimer();
        this.typing = false;
        this.charIdx = this.fullText.length;
        this.textEl.textContent = this.fullText;
        this.boxEl.classList.add('is-complete');
    }
    startTypingLine(fromUserClick) {
        this.stopTimer();
        this.fullText = this.getCurrentLineText();
        this.userInitiated = fromUserClick;
        this.startedOnce = true;
        if (prefersReducedMotion() || this.isEditing() || this.fullText.length === 0) {
            this.showCompleteInstant();
            return;
        }
        this.charIdx = 0;
        this.audibleCount = 0;
        this.typing = true;
        this.textEl.textContent = '';
        this.boxEl.classList.remove('is-complete');
        this.scheduleNextChar(fromUserClick ? 12 : 90);
    }
    scheduleNextChar(delayMs) {
        this.stopTimer();
        this.timerId = window.setTimeout(() => {
            this.timerId = 0;
            if (this.disposed || !this.typing || !this.inView || this.isEditing()) {
                this.typing = false;
                return;
            }
            const chars = Array.from(this.fullText);
            if (this.charIdx >= chars.length) {
                this.typing = false;
                this.boxEl.classList.add('is-complete');
                return;
            }
            const ch = chars[this.charIdx] ?? '';
            const prevCh = this.charIdx > 0 ? (chars[this.charIdx - 1] ?? '') : '';
            const nextCh = this.charIdx + 1 < chars.length ? (chars[this.charIdx + 1] ?? '') : '';
            this.charIdx++;
            this.textEl.textContent = chars.slice(0, this.charIdx).join('');
            if (!UT_SILENT_CHAR_RE.test(ch)) {
                if (this.audibleCount % 2 === 0) {
                    this.audio.playUndertaleBlip(this.userInitiated);
                }
                this.audibleCount++;
            }
            if (this.charIdx >= chars.length) {
                this.typing = false;
                this.boxEl.classList.add('is-complete');
                return;
            }
            let nextDelay = 36;
            if (ch === '…' || (ch === '.' && (prevCh === '.' || nextCh === '.'))) {
                nextDelay = 160;
            }
            else if (ch === '.' || ch === '!' || ch === '?' || ch === '—' || ch === '–') {
                nextDelay = 240;
            }
            else if (ch === ',' || ch === ';' || ch === ':') {
                nextDelay = 150;
            }
            this.scheduleNextChar(nextDelay);
        }, delayMs);
    }
    stopTimer() {
        if (this.timerId !== 0) {
            window.clearTimeout(this.timerId);
            this.timerId = 0;
        }
    }
    onClick = (ev) => {
        if (this.disposed || this.isEditing())
            return;
        ev.stopPropagation();
        this.handleAdvance();
    };
    onKeyDown = (ev) => {
        if (this.disposed || this.isEditing())
            return;
        if (ev.key === 'Enter' || ev.key === ' ') {
            ev.preventDefault();
            ev.stopPropagation();
            this.handleAdvance();
        }
    };
    handleAdvance() {
        this.inView = true;
        this.audio.unlock(false);
        if (this.typing) {
            this.showCompleteInstant();
            return;
        }
        this.lineIdx = (this.lineIdx + 1) % this.lines.length;
        this.onLineChange(this.lineIdx);
        this.startTypingLine(true);
    }
    setInView(visible) {
        if (this.disposed)
            return;
        this.inView = visible;
        if (!visible) {
            this.stopTimer();
            this.typing = false;
            return;
        }
        if (this.isEditing()) {
            this.showCompleteInstant();
            return;
        }
        if (!this.startedOnce) {
            this.startTypingLine(false);
        }
        else if (this.charIdx < this.fullText.length && !this.typing) {
            // Если пользователь вернулся в главу, прервав печать раньше — допечатываем без рывка
            this.typing = true;
            this.scheduleNextChar(40);
        }
    }
    pause() {
        this.inView = false;
        this.stopTimer();
        this.typing = false;
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.stopTimer();
        this.boxEl.removeEventListener('click', this.onClick);
        this.boxEl.removeEventListener('keydown', this.onKeyDown);
    }
}
function smoothstep01(t) {
    const x = Math.max(0, Math.min(1, t));
    return x * x * (3 - 2 * x);
}
/**
 * Живая «человеческая» клавиатурная печать для Шага 1 главы Eugene Sagaz:
 * - Неравномерный живой ритм (~22–44ms) с паузами на пунктуации (без 8-битного звука);
 * - Резервирует высоту через невидимый дубликат-распорку (0 скачков верстки);
 * - Клик по тексту мгновенно допечатывает до конца;
 * - При prefers-reduced-motion показывает текст целиком без анимации.
 */
class EugeneKeyboardTyper {
    chapterId;
    hostEl;
    textEl;
    chars;
    fullText;
    isEditing;
    onComplete;
    onClickAll;
    onFinished;
    unlocked;
    idx = 0;
    typing = false;
    completed = false;
    inView = false;
    timerId = 0;
    doneTimerId = 0;
    disposed = false;
    constructor(opts) {
        this.chapterId = opts.chapterId;
        this.hostEl = opts.hostEl;
        this.textEl = opts.textEl;
        this.fullText = opts.fullText;
        this.chars = Array.from(opts.fullText);
        this.isEditing = opts.isEditing;
        this.unlocked = !opts.deferred;
        this.onClickAll = opts.onClickAll;
        this.onFinished = opts.onFinished;
        if (prefersReducedMotion() || this.isEditing() || this.chars.length === 0) {
            this.finishInstant();
        }
        else {
            this.textEl.textContent = '';
            this.hostEl.classList.remove('is-typing');
            this.hostEl.classList.toggle('is-done', !this.unlocked);
        }
        this.hostEl.addEventListener('click', this.onClick);
    }
    chainNext(next) {
        this.onComplete = () => {
            if (this.disposed)
                return;
            this.doneTimerId = window.setTimeout(() => {
                this.doneTimerId = 0;
                if (!this.disposed)
                    next.unlockAndStart();
            }, 220);
        };
    }
    unlockAndStart() {
        if (this.disposed || this.completed)
            return;
        this.unlocked = true;
        this.hostEl.classList.remove('is-done');
        if (this.inView) {
            this.setInView(true);
        }
    }
    clearTimers() {
        if (this.timerId !== 0) {
            window.clearTimeout(this.timerId);
            this.timerId = 0;
        }
        if (this.doneTimerId !== 0) {
            window.clearTimeout(this.doneTimerId);
            this.doneTimerId = 0;
        }
    }
    isCompleted() {
        return this.completed;
    }
    finishInstant() {
        const wasCompleted = this.completed;
        this.clearTimers();
        this.unlocked = true;
        this.typing = false;
        this.completed = true;
        this.idx = this.chars.length;
        this.textEl.textContent = this.fullText;
        this.hostEl.classList.remove('is-typing');
        this.hostEl.classList.add('is-done');
        if (!wasCompleted && !this.disposed) {
            this.onFinished?.();
        }
    }
    scheduleNext(delayMs) {
        if (this.timerId !== 0) {
            window.clearTimeout(this.timerId);
            this.timerId = 0;
        }
        this.timerId = window.setTimeout(() => {
            this.timerId = 0;
            if (this.disposed || !this.typing || !this.inView || this.isEditing()) {
                this.typing = false;
                this.hostEl.classList.remove('is-typing');
                return;
            }
            if (this.idx >= this.chars.length) {
                this.onCompleteTyping();
                return;
            }
            const ch = this.chars[this.idx] ?? '';
            const prevCh = this.idx > 0 ? (this.chars[this.idx - 1] ?? '') : '';
            this.idx++;
            this.textEl.textContent = this.chars.slice(0, this.idx).join('');
            if (this.idx >= this.chars.length) {
                this.onCompleteTyping();
                return;
            }
            // Живой «человеческий» ритм набора с паузами на пунктуации
            let nextDelay = 22 + Math.random() * 21;
            if (ch === ',' || ch === ';' || ch === ':') {
                nextDelay = 140 + Math.random() * 45;
            }
            else if (ch === '.' || ch === '!' || ch === '?' || ch === '—' || ch === '–') {
                nextDelay = 235 + Math.random() * 65;
            }
            else if (ch === ' ') {
                nextDelay = 26 + Math.random() * 24;
            }
            else if (prevCh === ' ') {
                nextDelay = 30 + Math.random() * 20;
            }
            this.scheduleNext(nextDelay);
        }, delayMs);
    }
    onCompleteTyping() {
        this.typing = false;
        this.completed = true;
        this.hostEl.classList.remove('is-typing');
        if (this.onComplete) {
            // Передаём курсор следующему абзацу
            this.hostEl.classList.add('is-done');
            this.onComplete();
            return;
        }
        this.onFinished?.();
        // Последний абзац: оставляем курсор спокойно помигать пару секунд, затем мягко растворяем
        this.doneTimerId = window.setTimeout(() => {
            this.doneTimerId = 0;
            if (!this.disposed) {
                this.hostEl.classList.add('is-done');
            }
        }, 2200);
    }
    onClick = () => {
        if (this.disposed || this.isEditing())
            return;
        if (this.onClickAll) {
            this.onClickAll();
            return;
        }
        if (!this.completed)
            this.finishInstant();
    };
    setInView(visible) {
        if (this.disposed)
            return;
        this.inView = visible;
        if (!visible) {
            if (this.timerId !== 0) {
                window.clearTimeout(this.timerId);
                this.timerId = 0;
            }
            this.typing = false;
            this.hostEl.classList.remove('is-typing');
            return;
        }
        if (this.completed)
            return;
        if (prefersReducedMotion() || this.isEditing()) {
            this.finishInstant();
            return;
        }
        if (!this.unlocked)
            return;
        if (!this.typing) {
            this.typing = true;
            this.hostEl.classList.add('is-typing');
            this.scheduleNext(this.idx === 0 ? 150 : 45);
        }
    }
    pause() {
        this.setInView(false);
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.clearTimers();
        this.hostEl.removeEventListener('click', this.onClick);
    }
}
/**
 * Органичная ~3.5-витковая спираль перемотки времени Life is Strange (живые кривые Безье без тяжёлых SVG-фильтров).
 */
const LIS_SPIRAL_PATH_D = 'M 56.52 23.05 C 55.17 21.47 51.52 16.16 48.41 13.60 C 45.30 11.03 41.65 8.68 37.84 7.66 ' +
    'C 34.03 6.65 29.34 6.48 25.56 7.52 C 21.78 8.56 17.91 11.14 15.15 13.91 ' +
    'C 12.40 16.69 10.12 20.52 9.04 24.18 C 7.96 27.84 7.77 32.32 8.68 35.87 ' +
    'C 9.59 39.42 12.04 42.95 14.50 45.50 C 16.95 48.05 20.25 49.82 23.42 51.15 ' +
    'C 26.59 52.49 30.13 53.58 33.54 53.52 C 36.95 53.46 41.07 52.63 43.88 50.78 ' +
    'C 46.70 48.92 49.15 45.46 50.42 42.40 C 51.70 39.34 51.82 35.58 51.56 32.42 ' +
    'C 51.30 29.25 50.36 26.02 48.87 23.40 C 47.38 20.78 45.09 18.26 42.63 16.69 ' +
    'C 40.16 15.12 36.95 14.25 34.06 14.01 C 31.18 13.76 27.98 14.17 25.33 15.22 ' +
    'C 22.67 16.27 19.78 18.10 18.12 20.32 C 16.45 22.53 15.46 25.83 15.32 28.50 ' +
    'C 15.18 31.17 16.26 34.00 17.28 36.33 C 18.29 38.65 19.72 40.71 21.42 42.43 ' +
    'C 23.12 44.16 25.22 45.92 27.47 46.66 C 29.72 47.39 32.65 47.47 34.90 46.86 ' +
    'C 37.16 46.25 39.41 44.63 41.01 43.01 C 42.60 41.40 43.87 39.22 44.49 37.17 ' +
    'C 45.12 35.12 45.20 32.68 44.75 30.72 C 44.31 28.76 43.05 26.86 41.81 25.39 ' +
    'C 40.58 23.92 38.98 22.75 37.33 21.90 C 35.68 21.04 33.72 20.24 31.91 20.24 ' +
    'C 30.11 20.25 27.90 20.88 26.49 21.91 C 25.08 22.95 24.06 24.88 23.47 26.43 ' +
    'C 22.88 27.98 22.86 29.71 22.93 31.22 C 22.99 32.73 23.25 34.25 23.87 35.50 ' +
    'C 24.49 36.76 25.52 38.01 26.64 38.76 C 27.75 39.51 29.26 39.89 30.56 40.00 ' +
    'C 31.85 40.10 33.28 39.88 34.40 39.38 C 35.52 38.89 36.65 37.98 37.25 37.03 ' +
    'C 37.85 36.08 38.01 34.70 38.00 33.67 C 37.99 32.64 37.52 31.68 37.17 30.84 ' +
    'C 36.82 29.99 36.46 29.22 35.91 28.61 C 35.35 28.00 34.59 27.35 33.84 27.17 ' +
    'C 33.09 26.99 32.08 27.20 31.42 27.51 C 30.76 27.83 30.24 28.52 29.89 29.05 ' +
    'C 29.53 29.57 29.35 30.16 29.29 30.67 C 29.23 31.17 29.48 31.85 29.52 32.09';
function createLisSpiralControl() {
    const ns = 'http://www.w3.org/2000/svg';
    const root = el('span', 'me-lis-spiral');
    root.setAttribute('aria-hidden', 'true');
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('fill', 'none');
    svg.classList.add('me-lis-spiral-svg');
    const trailPath = document.createElementNS(ns, 'path');
    trailPath.setAttribute('d', LIS_SPIRAL_PATH_D);
    trailPath.setAttribute('stroke-linecap', 'round');
    trailPath.setAttribute('stroke-linejoin', 'round');
    trailPath.classList.add('me-lis-spiral-trail');
    const activePath = document.createElementNS(ns, 'path');
    activePath.setAttribute('d', LIS_SPIRAL_PATH_D);
    activePath.setAttribute('stroke-linecap', 'round');
    activePath.setAttribute('stroke-linejoin', 'round');
    activePath.classList.add('me-lis-spiral-active');
    const marker = document.createElementNS(ns, 'circle');
    marker.setAttribute('cx', '56.52');
    marker.setAttribute('cy', '23.05');
    marker.setAttribute('r', '3.2');
    marker.classList.add('me-lis-spiral-marker');
    svg.append(trailPath, activePath, marker);
    root.appendChild(svg);
    return { root, activePath, marker };
}
let morphoUid = 0;
function createBlueMorphoElement(onStartle) {
    const ns = 'http://www.w3.org/2000/svg';
    const uid = ++morphoUid;
    const btn = el('button', 'me-morpho');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Blue Morpho butterfly');
    const rig = el('span', 'me-morpho-rig');
    rig.setAttribute('aria-hidden', 'true');
    const makeSvg = (cls) => {
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('viewBox', '0 0 64 56');
        svg.setAttribute('fill', 'none');
        svg.classList.add('me-morpho-layer', cls);
        return svg;
    };
    const buildWingSvg = (side) => {
        const svg = makeSvg(side === 'left' ? 'me-morpho-wing-left' : 'me-morpho-wing-right');
        const gradId = `me-morpho-grad-${uid}-${side}`;
        const defs = document.createElementNS(ns, 'defs');
        const grad = document.createElementNS(ns, 'linearGradient');
        grad.setAttribute('id', gradId);
        grad.setAttribute('x1', '31');
        grad.setAttribute('y1', '18');
        grad.setAttribute('x2', '7');
        grad.setAttribute('y2', '42');
        grad.setAttribute('gradientUnits', 'userSpaceOnUse');
        const stops = [
            ['0%', 'var(--morpho-blue-core)'],
            ['56%', 'var(--morpho-blue-mid)'],
            ['88%', 'var(--morpho-blue-deep)'],
            ['100%', 'var(--morpho-edge)'],
        ];
        for (const [offset, color] of stops) {
            const s = document.createElementNS(ns, 'stop');
            s.setAttribute('offset', offset);
            s.setAttribute('stop-color', color);
            grad.appendChild(s);
        }
        defs.appendChild(grad);
        svg.appendChild(defs);
        const g = document.createElementNS(ns, 'g');
        if (side === 'right') {
            g.setAttribute('transform', 'translate(64 0) scale(-1 1)');
        }
        const hind = document.createElementNS(ns, 'path');
        hind.setAttribute('d', 'M 31.3 28.4 C 24.4 28.2 15.8 30.2 12.2 33.8 C 9.8 36.2 11.1 40.3 13.8 42.9 ' +
            'C 16.0 45.1 17.8 48.2 21.0 48.4 C 24.4 48.6 27.6 44.5 29.6 40.6 C 30.7 38.4 31.3 35.8 31.4 33.0 Z');
        hind.setAttribute('fill', `url(#${gradId})`);
        hind.setAttribute('stroke', 'var(--morpho-edge)');
        hind.setAttribute('stroke-width', '1.45');
        hind.setAttribute('stroke-linejoin', 'round');
        const fore = document.createElementNS(ns, 'path');
        fore.setAttribute('d', 'M 31.2 22.4 C 24.8 14.8 14.6 8.2 7.4 9.0 C 4.6 9.3 4.3 13.0 5.6 16.8 ' +
            'C 7.1 21.1 9.0 25.0 11.5 28.1 C 14.2 31.4 22.8 30.8 31.2 29.4 Z');
        fore.setAttribute('fill', `url(#${gradId})`);
        fore.setAttribute('stroke', 'var(--morpho-edge)');
        fore.setAttribute('stroke-width', '1.5');
        fore.setAttribute('stroke-linejoin', 'round');
        const veins = document.createElementNS(ns, 'path');
        veins.setAttribute('d', 'M 29.5 24.8 C 23.2 19.6 16.2 15.4 9.8 13.4 ' +
            'M 29.4 26.8 C 22.4 24.6 16.5 23.6 11.4 23.6 ' +
            'M 29.8 31.6 C 24.4 34.8 19.8 39.2 17.6 43.2');
        veins.setAttribute('stroke', 'var(--morpho-vein)');
        veins.setAttribute('stroke-width', '0.75');
        veins.setAttribute('stroke-linecap', 'round');
        const specUpper = document.createElementNS(ns, 'path');
        specUpper.setAttribute('d', 'M 23.8 17.8 C 18.8 14.6 14.0 12.8 10.6 12.8');
        specUpper.setAttribute('stroke', 'var(--morpho-spec)');
        specUpper.setAttribute('stroke-width', '1.5');
        specUpper.setAttribute('stroke-linecap', 'round');
        const specLower = document.createElementNS(ns, 'path');
        specLower.setAttribute('d', 'M 24.4 34.4 C 21.2 36.6 18.6 39.5 17.4 42.0');
        specLower.setAttribute('stroke', 'var(--morpho-spec)');
        specLower.setAttribute('stroke-width', '1.15');
        specLower.setAttribute('stroke-linecap', 'round');
        g.append(hind, fore, veins, specUpper, specLower);
        svg.appendChild(g);
        return svg;
    };
    const bodySvg = makeSvg('me-morpho-body');
    const antennae = document.createElementNS(ns, 'path');
    antennae.setAttribute('d', 'M 31.4 17.2 C 30.2 13.0 28.4 9.8 25.8 7.8 M 32.6 17.2 C 33.8 13.0 35.6 9.8 38.2 7.8');
    antennae.setAttribute('stroke', 'var(--morpho-body)');
    antennae.setAttribute('stroke-width', '0.95');
    antennae.setAttribute('stroke-linecap', 'round');
    const thorax = document.createElementNS(ns, 'path');
    thorax.setAttribute('d', 'M 32 16.2 C 33.1 17.4 33.4 21.0 32.9 25.4 C 33.2 29.8 32.8 35.6 32.0 39.4 ' +
        'C 31.2 35.6 30.8 29.8 31.1 25.4 C 30.6 21.0 30.9 17.4 32 16.2 Z');
    thorax.setAttribute('fill', 'var(--morpho-body)');
    bodySvg.append(antennae, thorax);
    rig.append(buildWingSvg('left'), buildWingSvg('right'), bodySvg);
    btn.appendChild(rig);
    btn.addEventListener('mouseenter', () => onStartle(btn));
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onStartle(btn);
    });
    return btn;
}
export class AboutMeView {
    panel;
    host;
    audio;
    kinetic;
    media3d;
    chapters;
    locale;
    isDark;
    active = false;
    // Состояние активной главы и скрытого GLSL-переключателя (горячая клавиша G)
    activeChapterIdx = 0;
    scrollProgress = 0;
    glslMode = 'off';
    glslManualOverride = false;
    // Внешние хромы (деликатный scrim + голубой аутро-слой с лучами + летящий логотип + кнопка ^ в правом нижнем углу)
    scrimEl;
    outroBgEl;
    outroSkyEl;
    outroRaysWrapEl;
    eugeneFlightLogoEl;
    hudEl;
    hudTopBtn;
    // Элементы текущей локали
    chapterEls = [];
    chapterTops = [];
    kineticEls = [];
    kineticCenters = new Map();
    mediaCardSpecs = [];
    videoEls = [];
    visibleVideos = new Set();
    activeYouTube = null;
    utDialogues = [];
    utDialogueLineIndices = new Map();
    eugeneTypers = [];
    eugeneOutroChapterId = null;
    eugeneTextStepEl = null;
    eugeneOutroStepEl = null;
    eugeneHeaderLogoEl = null;
    eugeneOutroLogoEl = null;
    eugeneTextStepTop = 0;
    eugeneOutroStepTop = 0;
    eugeneOutroProgress = 0;
    deckVisibility = 0;
    outroSmoothFadeTimer = 0;
    outroHideTimer = 0;
    lastInOutroFlag = false;
    utHeartEls = new Map();
    utHeartShattered = new Set();
    activeHeartShatter = null;
    morphoEls = new Map();
    terrariaLogoEls = new Map();
    areciboResetters = new Map();
    chaptersInView = new Set();
    morphoFlutterTimers = new Map();
    activeScrambles = new Set();
    staggerTimers = [];
    effectRafs = new Set();
    textEffectRunners = new Map();
    inViewEffectTargets = new Map();
    // Наблюдатели и таймеры
    chapterObserver = null;
    kineticObserver = null;
    videoObserver = null;
    effectObserver = null;
    resizeObserver = null;
    chapterRatios = new Map();
    kineticRatios = new Map();
    scrollRafId = 0;
    scrollSettleTimer = 0;
    softSnapTimer = 0;
    smoothGlideRafId = 0;
    chapterAudioTimer = 0;
    scrollingToTop = false;
    scrollToTopGuardTimer = 0;
    // Задержка перед прокруткой вниз на Eugene Sagaz (минимум 10с) и автопереход к Outro через +2с после печати
    eugeneEnteredAt = 0;
    eugeneTypingDoneAt = 0;
    eugeneDownLockActive = false;
    eugeneLockReleaseTimer = 0;
    eugeneAutoAdvanceTimer = 0;
    eugeneAutoAdvanceCancelled = false;
    panelTouchStartX = 0;
    panelTouchStartY = 0;
    panelTouchActive = false;
    unsubAudio = null;
    lastScrollTop = 0;
    lastScrollMs = 0;
    disposed = false;
    constructor(options) {
        this.panel = options.panel;
        this.host = options.host;
        this.audio = options.audio;
        this.chapters = cloneMeChapters(ABOUT_CHAPTERS);
        this.locale = resolveAboutLocale(options.lang);
        this.isDark = options.isDark;
        this.kinetic = new MeKineticEngine(this.isDark);
        this.media3d = new MeMedia3DLayer(this.panel, this.isDark);
        const savedGlsl = localStorage.getItem(GLSL_STORAGE_KEY);
        if (isValidGlslMode(savedGlsl)) {
            this.glslMode = savedGlsl;
            this.glslManualOverride = true;
        }
        // 1) Деликатный полупрозрачный цветовой акцент под .deck (живой background_gl просвечивает)
        this.scrimEl = el('div', 'me-atmosphere-scrim');
        this.scrimEl.id = 'me-atmosphere-scrim';
        this.scrimEl.setAttribute('aria-hidden', 'true');
        const bgCanvas = document.getElementById('bg-canvas');
        if (bgCanvas && bgCanvas.parentElement) {
            bgCanvas.insertAdjacentElement('afterend', this.scrimEl);
        }
        else {
            document.body.prepend(this.scrimEl);
        }
        // 1b) Слой голубого перехода и вращающихся лучей для Outro главы Eugene Sagaz (строго поверх #bg-canvas и под .deck)
        this.outroBgEl = el('div', 'me-eugene-outro-bg');
        this.outroBgEl.setAttribute('aria-hidden', 'true');
        this.outroSkyEl = el('div', 'me-eugene-sky-wash');
        this.outroRaysWrapEl = el('div', 'me-eugene-rays-wrap');
        this.outroRaysWrapEl.appendChild(el('div', 'me-eugene-rays'));
        this.outroBgEl.append(this.outroSkyEl, this.outroRaysWrapEl);
        this.scrimEl.insertAdjacentElement('afterend', this.outroBgEl);
        // 1c) Единственный летящий логотип Юджина (активен только во время вертикального перехода Шаг 1 ↔ Outro)
        this.eugeneFlightLogoEl = el('img', 'me-eugene-flight-logo');
        this.eugeneFlightLogoEl.alt = '';
        this.eugeneFlightLogoEl.decoding = 'async';
        this.eugeneFlightLogoEl.draggable = false;
        this.eugeneFlightLogoEl.setAttribute('aria-hidden', 'true');
        document.body.appendChild(this.eugeneFlightLogoEl);
        // 2) В правом нижнем углу — аккуратная круглая стеклянная кнопка возврата наверх ^
        this.hudEl = el('div', 'me-hud');
        this.hudTopBtn = el('button', 'me-hud-btn me-hud-top-btn', '^');
        this.hudTopBtn.type = 'button';
        this.hudTopBtn.addEventListener('click', () => this.scrollToTop());
        this.hudEl.appendChild(this.hudTopBtn);
        document.body.appendChild(this.hudEl);
        this.render();
        this.bindScroll();
        this.syncHudLabels();
        this.syncGlslAttribute();
        this.syncActiveChapterVisuals();
        this.unsubAudio = this.audio.subscribe((st) => {
            if (!this.active || this.disposed)
                return;
            const cur = this.chapters[this.activeChapterIdx];
            if (st.isMeChapterPlaying && cur && cur.headerEffect === 'eugene-audio') {
                this.kinetic.wakeZone(cur.id);
            }
        });
        void document.fonts?.ready.then(() => {
            if (!this.disposed) {
                this.syncTallChapters();
                this.kinetic.measureAll();
                this.media3d.measureAll(true);
            }
        });
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => {
                if (!this.disposed) {
                    this.syncTallChapters();
                    this.kinetic.measureAll();
                    this.media3d.measureAll(true);
                }
            });
            this.resizeObserver.observe(this.host);
            this.resizeObserver.observe(this.panel);
        }
    }
    // ───────────────────────────── жизненный цикл ─────────────────────────────
    isInOutro() {
        return this.eugeneOutroProgress > 0.35;
    }
    /**
     * Непрерывная видимость вкладки Me в горизонтальном #deck (0..1, уже сглаженная smoothstep).
     * Управляет плавным растворением голубых лучей Outro и мгновенно возвращает логотип в DOM при свайпе вбок.
     */
    setDeckVisibility(vis) {
        if (this.disposed)
            return;
        const clamped = Math.max(0, Math.min(1, Number.isFinite(vis) ? vis : 0));
        const prev = this.deckVisibility;
        if (Math.abs(clamped - prev) < 0.0005)
            return;
        // Если произошёл мгновенный прыжок между вкладками (а не плавный свайп), включаем мягкий CSS-fade ~620ms
        if (Math.abs(clamped - prev) > 0.45 && !prefersReducedMotion()) {
            this.outroBgEl.classList.add('is-smooth-fade');
            window.clearTimeout(this.outroSmoothFadeTimer);
            this.outroSmoothFadeTimer = window.setTimeout(() => {
                this.outroSmoothFadeTimer = 0;
                this.outroBgEl.classList.remove('is-smooth-fade');
            }, 660);
        }
        this.deckVisibility = clamped;
        this.updateEugeneOutroTransition(this.panel.scrollTop);
    }
    setActive(active) {
        if (this.disposed || active === this.active)
            return;
        this.active = active;
        this.scrimEl.classList.toggle('is-active', active);
        this.hudEl.classList.toggle('is-tab-active', active);
        this.kinetic.setTabActive(active);
        this.media3d.setActive(active);
        this.syncAmbientAnimationsState();
        if (!active) {
            window.clearTimeout(this.chapterAudioTimer);
            this.chapterAudioTimer = 0;
            window.clearTimeout(this.scrollSettleTimer);
            this.scrollSettleTimer = 0;
            window.clearTimeout(this.scrollToTopGuardTimer);
            this.scrollToTopGuardTimer = 0;
            this.scrollingToTop = false;
            this.cancelSmoothGlide();
            this.resetEugeneGate();
            this.closeActiveYouTubePlayer();
            this.pauseAllUtDialogues();
            this.pauseAllEugeneTypers();
            this.cancelActiveHeartShatter();
            this.restoreAllUtHearts();
            for (const reset of this.areciboResetters.values())
                reset();
            // НЕ обрываем Outro-фон резко — его прозрачность плавно ведёт horizontalMeVisibility (#deck)
            this.updateEugeneOutroTransition(this.panel.scrollTop);
            this.pauseAllVideos();
            this.resetGlobalMood();
            this.audio.stopLisRewind(0.04);
            this.audio.resetMeAudio();
        }
        else {
            this.syncTallChapters();
            this.kinetic.measureAll();
            this.media3d.measureAll(false);
            this.playVisibleVideos();
            this.scheduleScrollSync();
            this.syncActiveChapterFromViewport(true, true);
            this.syncActiveChapterVisuals();
            this.updateEugeneOutroTransition(this.panel.scrollTop);
            const activeCh = this.chapters[this.activeChapterIdx];
            if (activeCh && activeCh.id === this.eugeneOutroChapterId && this.eugeneOutroProgress < 0.25) {
                this.enterEugeneGate();
            }
            this.scheduleScrollSettleCheck(260);
        }
        this.dispatchStateEvent('me:visibility-change');
    }
    setLang(lang) {
        const nextLocale = resolveAboutLocale(lang);
        if (nextLocale === this.locale)
            return;
        this.locale = nextLocale;
        this.cancelSmoothGlide();
        this.resetEugeneGate();
        const savedScroll = this.panel.scrollTop;
        this.render();
        this.panel.scrollTo({ top: savedScroll, behavior: 'instant' });
        this.syncHudLabels();
        this.syncActiveChapterVisuals();
        this.updateScrollDerivedState();
        this.syncTallChapters();
        this.kinetic.measureAll();
        this.media3d.measureAll(true);
    }
    setTheme(isDark) {
        this.isDark = isDark;
        this.kinetic.setTheme(isDark);
        this.media3d.setTheme(isDark);
        const cur = this.chapters[this.activeChapterIdx] ?? this.chapters[0];
        if (cur)
            this.applyChapterAtmosphere(cur);
    }
    /** Скрытый переключатель GLSL-оптики (горячая клавиша G). */
    cycleGlslMode() {
        const current = this.getEffectiveOptics();
        const idx = ABOUT_GLSL_MODES.indexOf(current);
        const next = ABOUT_GLSL_MODES[(idx + 1) % ABOUT_GLSL_MODES.length] ?? 'off';
        this.glslMode = next;
        this.glslManualOverride = true;
        try {
            localStorage.setItem(GLSL_STORAGE_KEY, next);
        }
        catch {
            /* приватный режим */
        }
        this.syncGlslAttribute();
        this.dispatchStateEvent('me:optics-change');
    }
    getState() {
        const ch = this.chapters[this.activeChapterIdx] ?? this.chapters[0];
        return {
            active: this.active,
            chapterId: ch?.id ?? 'about',
            side: ch?.side ?? 'A',
            glslMode: this.glslMode,
            effectiveOptics: this.getEffectiveOptics(),
            scrollProgress: this.scrollProgress,
        };
    }
    scrollToTop() {
        this.cancelSmoothGlide();
        this.resetEugeneGate();
        window.clearTimeout(this.chapterAudioTimer);
        this.chapterAudioTimer = 0;
        this.scrollingToTop = true;
        window.clearTimeout(this.scrollToTopGuardTimer);
        this.scrollToTopGuardTimer = window.setTimeout(() => {
            this.scrollToTopGuardTimer = 0;
            this.scrollingToTop = false;
        }, 1200);
        this.audio.resetMeAudio();
        this.panel.scrollTo({
            top: 0,
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.panel.removeEventListener('scroll', this.onPanelScroll);
        this.panel.removeEventListener('scrollend', this.onPanelScrollEnd);
        this.panel.removeEventListener('wheel', this.onPanelWheel);
        this.panel.removeEventListener('touchstart', this.onPanelTouchStart);
        this.panel.removeEventListener('touchmove', this.onPanelTouchMove);
        this.panel.removeEventListener('touchend', this.onPanelTouchEnd);
        this.panel.removeEventListener('touchcancel', this.onPanelTouchEnd);
        this.cancelSmoothGlide();
        this.resetEugeneGate();
        cancelAnimationFrame(this.scrollRafId);
        window.clearTimeout(this.scrollSettleTimer);
        this.scrollSettleTimer = 0;
        window.clearTimeout(this.chapterAudioTimer);
        window.clearTimeout(this.scrollToTopGuardTimer);
        this.scrollToTopGuardTimer = 0;
        this.scrollingToTop = false;
        this.clearMorphoTimers();
        this.clearStaggerTimers();
        this.clearEffectRafs();
        this.closeActiveYouTubePlayer();
        this.disposeUtDialogues();
        this.disposeEugeneTypers();
        this.cancelActiveHeartShatter();
        this.teardownObservers();
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.unsubAudio?.();
        this.unsubAudio = null;
        this.kinetic.dispose();
        this.media3d.dispose();
        this.activeScrambles.forEach((fx) => fx.cancel(true));
        this.activeScrambles.clear();
        this.audio.resetMeAudio(0.18);
        this.resetGlobalMood();
        this.resetEugeneOutroVisuals(true);
        this.scrimEl.remove();
        this.outroBgEl.remove();
        this.eugeneFlightLogoEl.remove();
        this.hudEl.remove();
    }
    // ───────────────────────────── рендер DOM ─────────────────────────────
    clearStaggerTimers() {
        for (const id of this.staggerTimers)
            window.clearTimeout(id);
        this.staggerTimers = [];
    }
    clearEffectRafs() {
        for (const id of this.effectRafs)
            cancelAnimationFrame(id);
        this.effectRafs.clear();
    }
    clearMorphoTimers() {
        for (const tid of this.morphoFlutterTimers.values())
            window.clearTimeout(tid);
        this.morphoFlutterTimers.clear();
    }
    registerTextEffect(node, text, effect, runnerKey) {
        if (!effect || effect.kind === 'none')
            return;
        const trigger = effect.trigger ?? 'hover';
        const durationMs = Math.max(150, effect.durationMs ?? 620);
        const frontierSize = Math.max(1, Math.min(4, effect.frontierSize ?? 3));
        const glyphs = resolveScrambleGlyphs(effect);
        // Всегда храним чистый оригинал в dataset.original — никогда не читаем цель из textContent
        node.dataset.original = text;
        let fx = null;
        let activeTypeRaf = 0;
        const getCleanTarget = () => node.dataset.original || text;
        const play = () => {
            if (this.disposed || node.isContentEditable)
                return;
            const target = getCleanTarget();
            if (!target)
                return;
            if (prefersReducedMotion()) {
                fx?.cancel(true);
                if (activeTypeRaf) {
                    cancelAnimationFrame(activeTypeRaf);
                    this.effectRafs.delete(activeTypeRaf);
                    activeTypeRaf = 0;
                }
                node.textContent = target;
                return;
            }
            if (effect.kind === 'scramble-wave') {
                if (!fx) {
                    fx = new TextScramble(node);
                    this.activeScrambles.add(fx);
                }
                fx.cancel(true);
                void fx.runWave(target, {
                    durationMs,
                    frontierSize,
                    glyphs,
                    skipIfRunning: false,
                });
            }
            else if (effect.kind === 'scramble-glitch') {
                if (!fx) {
                    fx = new TextScramble(node);
                    this.activeScrambles.add(fx);
                }
                fx.cancel(true);
                void fx.setText(target);
            }
            else if (effect.kind === 'typewriter') {
                if (prefersReducedMotion()) {
                    node.textContent = target;
                    return;
                }
                if (activeTypeRaf) {
                    cancelAnimationFrame(activeTypeRaf);
                    this.effectRafs.delete(activeTypeRaf);
                }
                const chars = Array.from(target);
                const start = performance.now();
                node.textContent = '';
                const step = () => {
                    if (this.disposed || node.isContentEditable) {
                        node.textContent = target;
                        this.effectRafs.delete(activeTypeRaf);
                        activeTypeRaf = 0;
                        return;
                    }
                    const k = Math.min(1, (performance.now() - start) / durationMs);
                    const count = Math.max(1, Math.floor(k * chars.length));
                    node.textContent = chars.slice(0, count).join('');
                    if (k >= 1) {
                        node.textContent = target;
                        this.effectRafs.delete(activeTypeRaf);
                        activeTypeRaf = 0;
                        return;
                    }
                    activeTypeRaf = requestAnimationFrame(step);
                    this.effectRafs.add(activeTypeRaf);
                };
                activeTypeRaf = requestAnimationFrame(step);
                this.effectRafs.add(activeTypeRaf);
            }
            else if (effect.kind === 'reveal-fade') {
                node.style.setProperty('--me-fx-dur', `${durationMs}ms`);
                node.classList.add('me-fx-reveal');
                node.classList.remove('is-revealed');
                void node.offsetWidth;
                const rid = requestAnimationFrame(() => {
                    this.effectRafs.delete(rid);
                    if (!this.disposed)
                        node.classList.add('is-revealed');
                });
                this.effectRafs.add(rid);
            }
        };
        this.textEffectRunners.set(runnerKey, play);
        if (effect.kind === 'reveal-fade' && (trigger === 'in-view' || trigger === 'both')) {
            node.style.setProperty('--me-fx-dur', `${durationMs}ms`);
            node.classList.add('me-fx-reveal');
        }
        if (trigger === 'hover' || trigger === 'both') {
            node.addEventListener('pointerenter', (ev) => {
                if (ev.pointerType !== 'mouse')
                    return;
                play();
            });
        }
        if (trigger === 'click') {
            node.style.cursor = 'pointer';
            node.addEventListener('click', () => {
                play();
            });
        }
        if ((trigger === 'in-view' || trigger === 'both')) {
            this.inViewEffectTargets.set(node, { play, played: false });
        }
    }
    render() {
        this.cancelSmoothGlide();
        this.resetEugeneGate();
        this.closeActiveYouTubePlayer();
        this.disposeUtDialogues();
        this.disposeEugeneTypers();
        this.cancelActiveHeartShatter();
        this.teardownObservers();
        this.clearStaggerTimers();
        this.clearEffectRafs();
        this.clearMorphoTimers();
        this.activeScrambles.forEach((fx) => fx.cancel(true));
        this.activeScrambles.clear();
        this.textEffectRunners.clear();
        this.inViewEffectTargets.clear();
        this.areciboResetters.clear();
        this.kinetic.clear();
        this.chapterEls = [];
        this.kineticEls = [];
        this.mediaCardSpecs = [];
        this.videoEls = [];
        this.visibleVideos.clear();
        this.eugeneOutroChapterId = null;
        this.eugeneTextStepEl = null;
        this.eugeneOutroStepEl = null;
        this.eugeneHeaderLogoEl = null;
        this.eugeneOutroLogoEl = null;
        this.eugeneFlightLogoEl.style.visibility = 'hidden';
        this.eugeneTextStepTop = 0;
        this.eugeneOutroStepTop = 0;
        this.eugeneOutroProgress = 0;
        this.utHeartEls.clear();
        this.morphoEls.clear();
        this.terrariaLogoEls.clear();
        this.chaptersInView.clear();
        this.chapterRatios.clear();
        this.kineticRatios.clear();
        const frag = document.createDocumentFragment();
        const loc = this.locale;
        this.chapters.forEach((ch, idx) => {
            const section = ch.side === 'A'
                ? this.buildSideAChapter(ch, idx, loc)
                : this.buildSideBChapter(ch, idx, loc);
            this.chapterEls.push(section);
            frag.appendChild(section);
        });
        this.host.replaceChildren(frag);
        this.syncTallChapters();
        this.setupObservers();
        this.kinetic.measureAll();
        this.media3d.setCards(this.mediaCardSpecs);
    }
    buildSideAChapter(ch, chapterIdx, loc) {
        const isArtPage = Boolean(ch.artFeature);
        const isAnglerPage = Boolean(ch.anglerFeature);
        const isShowcasePage = Boolean(ch.showcaseFeature);
        const isAreciboPage = Boolean(ch.areciboFeature);
        const isFermiPage = Boolean(ch.fermiFeature);
        const cls = isArtPage
            ? 'me-chapter me-side-a me-side-a--art'
            : isAnglerPage
                ? 'me-chapter me-side-a me-side-a--angler'
                : isShowcasePage
                    ? 'me-chapter me-side-a me-side-a--showcase'
                    : isAreciboPage
                        ? 'me-chapter me-side-a me-side-a--arecibo'
                        : isFermiPage
                            ? 'me-chapter me-side-a me-side-a--fermi'
                            : 'me-chapter me-side-a';
        const section = el('article', cls);
        section.id = `me-chapter-${ch.id}`;
        section.dataset.chapterId = ch.id;
        section.dataset.chapterIndex = String(chapterIdx);
        section.dataset.side = 'A';
        section.dataset.role = 'intro';
        if (ch.artFeature) {
            return this.buildIntroArtChapter(section, ch, loc);
        }
        if (ch.anglerFeature) {
            return this.buildAnglerChapter(section, ch, loc);
        }
        if (ch.showcaseFeature) {
            return this.buildShowcaseChapter(section, ch, loc);
        }
        if (ch.areciboFeature) {
            return this.buildAreciboChapter(section, ch, loc);
        }
        if (ch.fermiFeature) {
            return this.buildFermiChapter(section, ch, loc);
        }
        const heroStage = el('div', 'me-side-a-stage');
        const topMeta = el('div', 'me-side-a-meta');
        const kickerText = ch.kicker?.[loc] ?? ch.year ?? (loc === 'ru' ? 'Обо мне' : 'About Me');
        const sideAKicker = el('span', 'panel-label me-kicker-hover', kickerText);
        this.registerTextEffect(sideAKicker, kickerText, ch.kickerEffect, `${ch.id}::kicker`);
        topMeta.appendChild(sideAKicker);
        const headlineWrap = el('div', 'me-headline-wrap me-headline-stepped me-title-underlined');
        const titleText = ch.title[loc];
        const h2 = el('h2', 'me-display-title me-display-title--stepped');
        applyTypographyStyles(h2, ch.titleStyle);
        const effectiveTitleFx = ch.titleEffect;
        {
            const nameParts = titleText.trim().split(/\s+/);
            const lineA = nameParts[0] ?? titleText;
            const lineB = nameParts.slice(1).join(' ');
            const spanA = el('span', 'me-step-line me-step-line--a', lineA);
            spanA.dataset.original = lineA;
            const spanB = el('span', 'me-step-line me-step-line--b', lineB);
            spanB.dataset.original = lineB;
            h2.append(spanA, spanB);
            if (effectiveTitleFx && effectiveTitleFx.kind !== 'none') {
                const fxA = new TextScramble(spanA);
                const fxB = new TextScramble(spanB);
                this.activeScrambles.add(fxA);
                this.activeScrambles.add(fxB);
                const dur = Math.max(180, effectiveTitleFx.durationMs ?? 600);
                const frontier = Math.max(1, Math.min(4, effectiveTitleFx.frontierSize ?? 3));
                const glyphs = resolveScrambleGlyphs(effectiveTitleFx);
                let localStaggerTid = 0;
                const playStepped = () => {
                    if (this.disposed)
                        return;
                    if (localStaggerTid !== 0) {
                        window.clearTimeout(localStaggerTid);
                        localStaggerTid = 0;
                    }
                    const origA = spanA.dataset.original ?? lineA;
                    const origB = spanB.dataset.original ?? lineB;
                    if (prefersReducedMotion()) {
                        fxA.cancel(false);
                        fxB.cancel(false);
                        spanA.textContent = origA;
                        spanB.textContent = origB;
                        return;
                    }
                    if (effectiveTitleFx.kind === 'scramble-glitch') {
                        fxA.cancel(true);
                        fxB.cancel(true);
                        void fxA.setText(origA);
                        localStaggerTid = window.setTimeout(() => {
                            localStaggerTid = 0;
                            if (!this.disposed)
                                void fxB.setText(origB);
                        }, 90);
                        this.staggerTimers.push(localStaggerTid);
                        return;
                    }
                    if (effectiveTitleFx.kind === 'reveal-fade') {
                        h2.style.setProperty('--me-fx-dur', `${dur}ms`);
                        h2.classList.add('me-fx-reveal');
                        h2.classList.remove('is-revealed');
                        void h2.offsetWidth;
                        const rid = requestAnimationFrame(() => {
                            this.effectRafs.delete(rid);
                            if (!this.disposed)
                                h2.classList.add('is-revealed');
                        });
                        this.effectRafs.add(rid);
                        return;
                    }
                    fxA.cancel(true);
                    fxB.cancel(true);
                    void fxA.runWave(origA, { durationMs: dur, frontierSize: frontier, glyphs, skipIfRunning: false });
                    localStaggerTid = window.setTimeout(() => {
                        localStaggerTid = 0;
                        if (!this.disposed) {
                            void fxB.runWave(origB, { durationMs: dur, frontierSize: frontier, glyphs, skipIfRunning: false });
                        }
                    }, 90);
                    this.staggerTimers.push(localStaggerTid);
                };
                this.textEffectRunners.set(`${ch.id}::title`, playStepped);
                const trig = effectiveTitleFx.trigger ?? 'hover';
                if (effectiveTitleFx.kind === 'reveal-fade' && (trig === 'in-view' || trig === 'both')) {
                    h2.style.setProperty('--me-fx-dur', `${dur}ms`);
                    h2.classList.add('me-fx-reveal');
                }
                if (trig === 'hover' || trig === 'both') {
                    headlineWrap.addEventListener('pointerenter', (ev) => {
                        if (ev.pointerType !== 'mouse')
                            return;
                        playStepped();
                    });
                }
                if (trig === 'click') {
                    headlineWrap.addEventListener('click', () => playStepped());
                }
                if (trig === 'in-view' || trig === 'both') {
                    this.inViewEffectTargets.set(headlineWrap, { play: playStepped, played: false });
                }
            }
        }
        headlineWrap.appendChild(h2);
        const bioFlow = el('div', 'me-bio-flow me-chapter-blocks');
        this.appendChapterBlocks(bioFlow, ch, loc);
        const facts = ch.facts?.[loc] ??
            (loc === 'ru'
                ? ['Бишкек · Манас', 'C++ / OpenGL / GLSL / WASM', 'Linux']
                : ['Bishkek · Manas University', 'C++ / OpenGL / GLSL / WASM', 'Linux']);
        if (facts.length > 0) {
            const bioFoot = el('div', 'me-bio-foot');
            facts.forEach((fact, i) => {
                if (i > 0)
                    bioFoot.appendChild(el('span', 'me-foot-dot', '·'));
                bioFoot.appendChild(el('span', 'me-mono-tag me-mono-dim', fact));
            });
            bioFlow.appendChild(bioFoot);
        }
        heroStage.append(topMeta, headlineWrap, bioFlow);
        const introSnapEnd = el('span', 'me-chapter-snap-end');
        introSnapEnd.setAttribute('aria-hidden', 'true');
        section.append(heroStage, introSnapEnd);
        return section;
    }
    buildIntroArtChapter(section, ch, loc) {
        const art = ch.artFeature;
        const stage = el('div', 'me-intro-art-stage');
        // Верхний текстовый блок (2 абзаца про книги и тягу к искусству)
        const leadWrap = el('div', 'me-intro-art-lead me-chapter-blocks');
        this.appendChapterBlocks(leadWrap, ch, loc);
        // Одноколоночная чистая подача картины «Постоянство памяти» (без теней и без лишней справки)
        const card = el('figure', 'me-art-card');
        const frame = el('div', 'me-art-frame');
        const placeholder = el('div', 'me-art-placeholder');
        placeholder.setAttribute('aria-hidden', 'true');
        placeholder.append(el('span', 'me-art-placeholder-title', loc === 'ru' ? '«Постоянство памяти»' : 'The Persistence of Memory'), el('span', 'me-art-placeholder-meta', '1931 · 24 × 33 cm'));
        const imgSrc = art.imageSrc || '../assets/me/dali.jpg';
        const img = el('img', 'me-media-el me-art-img');
        img.alt = art.imageCaption[loc];
        img.decoding = 'async';
        let glRegistered = false;
        const onImgReady = () => {
            if (img.naturalWidth <= 0)
                return;
            img.hidden = false;
            placeholder.hidden = true;
            if (glRegistered || this.disposed)
                return;
            glRegistered = true;
            this.mediaCardSpecs.push({
                id: `${ch.id}-painting`,
                chapterId: ch.id,
                kind: 'image',
                frameStyle: 'photo',
                el: card,
                windowEl: frame,
                imgEl: img,
                videoEl: null,
                accentDark: ch.tint?.accentDark ?? '#7c8cff',
                accentLight: ch.tint?.accentLight ?? '#3949ab',
                fit: 'cover',
                focalX: 50,
                focalY: 50,
                bend: true,
            });
            this.media3d.setCards(this.mediaCardSpecs);
        };
        img.addEventListener('load', onImgReady);
        img.addEventListener('error', () => {
            img.hidden = true;
            placeholder.hidden = false;
        });
        img.src = imgSrc;
        if (img.complete && img.naturalWidth > 0) {
            onImgReady();
        }
        frame.append(placeholder, img);
        // Используем .me-photo-foot / .me-photo-caption / .me-photo-stamp, чтобы WebGL-слой MeMedia3DLayer запекал подпись 1-в-1
        const foot = el('figcaption', 'me-photo-foot');
        foot.append(el('span', 'me-photo-caption', art.imageCaption[loc]), el('span', 'me-photo-stamp', art.imageYear ?? '1931'));
        card.append(frame, foot);
        stage.append(leadWrap, card);
        if (art.closing && (art.closing.en || art.closing.ru)) {
            const closing = el('p', 'me-intro-art-closing', art.closing[loc]);
            stage.appendChild(closing);
        }
        const snapEnd = el('span', 'me-chapter-snap-end');
        snapEnd.setAttribute('aria-hidden', 'true');
        section.append(stage, snapEnd);
        return section;
    }
    buildAnglerChapter(section, ch, loc) {
        const angler = ch.anglerFeature;
        const stage = el('div', 'me-angler-stage');
        const head = el('header', 'me-chapter-head');
        const titleText = ch.title[loc];
        const h3 = el('h3', 'me-kinetic-title me-angler-title', titleText);
        applyTypographyStyles(h3, ch.titleStyle);
        this.registerTextEffect(h3, titleText, ch.titleEffect, `${ch.id}::title`);
        head.appendChild(h3);
        const subRow = el('div', 'me-chapter-sub-row');
        const subText = ch.subtitle?.[loc] ?? '';
        const subEl = el('p', 'me-chapter-sub', subText);
        applyTypographyStyles(subEl, ch.subtitleStyle);
        this.registerTextEffect(subEl, subText, ch.subtitleEffect, `${ch.id}::subtitle`);
        const yearText = (ch.year || '').trim();
        subRow.appendChild(subEl);
        if (yearText) {
            const yearEl = el('span', 'me-chapter-year', yearText);
            subRow.appendChild(yearEl);
        }
        head.appendChild(subRow);
        const body = el('div', 'me-angler-body');
        const copyCol = el('div', 'me-angler-copy');
        const blocksWrap = el('div', 'me-chapter-blocks me-angler-prose');
        this.appendChapterBlocks(blocksWrap, ch, loc);
        const wikiLink = el('a', 'me-angler-wiki-btn', angler.wikiLabel[loc]);
        wikiLink.href = angler.wikiUrl[loc];
        wikiLink.target = '_blank';
        wikiLink.rel = 'noopener noreferrer';
        wikiLink.addEventListener('click', (ev) => {
            ev.stopPropagation();
        });
        copyCol.append(blocksWrap, wikiLink);
        // Обычная архивная фото-рамка в едином стиле с Дали и Photos (без теней и спецэффектов)
        const card = el('figure', 'me-photo-card me-angler-card');
        const frame = el('div', 'me-photo-window me-angler-frame');
        const imgSrc = angler.imageSrc || '../assets/me/anglerfish.webp';
        const img = el('img', 'me-media-el me-angler-photo');
        img.alt = 'Melanocetus johnsonii';
        img.decoding = 'async';
        img.draggable = false;
        let glRegistered = false;
        const onImgReady = () => {
            if (img.naturalWidth <= 0 || glRegistered || this.disposed)
                return;
            glRegistered = true;
            this.mediaCardSpecs.push({
                id: `${ch.id}-photo`,
                chapterId: ch.id,
                kind: 'image',
                frameStyle: 'photo',
                el: card,
                windowEl: frame,
                imgEl: img,
                videoEl: null,
                accentDark: ch.tint?.accentDark ?? '#7c8cff',
                accentLight: ch.tint?.accentLight ?? '#3949ab',
                fit: 'contain',
                focalX: 50,
                focalY: 50,
                bend: true,
            });
            this.media3d.setCards(this.mediaCardSpecs);
        };
        img.addEventListener('load', onImgReady);
        img.src = imgSrc;
        if (img.complete && img.naturalWidth > 0) {
            onImgReady();
        }
        frame.appendChild(img);
        const foot = el('figcaption', 'me-photo-foot');
        foot.append(el('span', 'me-photo-caption', 'Melanocetus johnsonii'), el('span', 'me-photo-stamp', loc === 'ru' ? '1000–3000 м' : '1000–3000 m'));
        card.append(frame, foot);
        body.append(copyCol, card);
        stage.append(head, body);
        if (angler.closing && (angler.closing.en || angler.closing.ru)) {
            const closing = el('p', 'me-intro-art-closing me-angler-closing', angler.closing[loc]);
            stage.appendChild(closing);
        }
        const snapEnd = el('span', 'me-chapter-snap-end');
        snapEnd.setAttribute('aria-hidden', 'true');
        section.append(stage, snapEnd);
        return section;
    }
    buildShowcaseChapter(section, ch, loc) {
        const sf = ch.showcaseFeature;
        const isThreeCols = sf.columns === 3;
        const isWideAspect = sf.aspect === '16/9';
        const stage = el('div', isThreeCols ? 'me-showcase-stage me-showcase-stage--wide' : 'me-showcase-stage');
        const head = el('header', 'me-chapter-head');
        const titleText = ch.title[loc];
        const h3 = el('h3', 'me-kinetic-title me-showcase-title', titleText);
        applyTypographyStyles(h3, ch.titleStyle);
        this.registerTextEffect(h3, titleText, ch.titleEffect, `${ch.id}::title`);
        head.appendChild(h3);
        const subRow = el('div', 'me-chapter-sub-row');
        const subText = ch.subtitle?.[loc] ?? '';
        const subEl = el('p', 'me-chapter-sub', subText);
        applyTypographyStyles(subEl, ch.subtitleStyle);
        this.registerTextEffect(subEl, subText, ch.subtitleEffect, `${ch.id}::subtitle`);
        const yearText = (ch.year || '').trim();
        subRow.appendChild(subEl);
        if (yearText) {
            const yearEl = el('span', 'me-chapter-year', yearText);
            subRow.appendChild(yearEl);
        }
        head.appendChild(subRow);
        const blocksWrap = el('div', 'me-chapter-blocks me-showcase-prose');
        this.appendChapterBlocks(blocksWrap, ch, loc);
        const grid = el('div', isThreeCols ? 'me-showcase-grid me-showcase-grid--3' : 'me-showcase-grid');
        const wikiCtaText = loc === 'ru' ? 'ВИКИПЕДИЯ ↗' : 'WIKIPEDIA ↗';
        for (const item of sf.cards) {
            const card = el('a', 'me-showcase-card');
            card.href = item.wikiUrl[loc];
            card.target = '_blank';
            card.rel = 'noopener noreferrer';
            card.addEventListener('click', (ev) => {
                ev.stopPropagation();
            });
            const thumb = el('div', isWideAspect ? 'me-showcase-thumb me-showcase-thumb--wide' : 'me-showcase-thumb');
            if (item.imageSrc) {
                const img = el('img', 'me-media-el me-showcase-img');
                img.src = item.imageSrc;
                img.alt = item.title[loc];
                img.decoding = 'async';
                img.draggable = false;
                if (item.objectPosition) {
                    img.style.objectPosition = item.objectPosition;
                }
                img.addEventListener('error', () => {
                    img.remove();
                    thumb.prepend(el('div', 'me-quiet-surface'));
                });
                thumb.appendChild(img);
            }
            else {
                thumb.appendChild(el('div', 'me-quiet-surface'));
            }
            const badge = el('span', 'me-showcase-badge', item.badge[loc]);
            thumb.appendChild(badge);
            const meta = el('div', 'me-showcase-meta');
            const cardTitle = el('h4', 'me-showcase-card-title', item.title[loc]);
            const caption = el('p', 'me-showcase-caption', item.caption[loc]);
            const foot = el('div', 'me-showcase-card-foot');
            foot.append(el('span', 'me-showcase-latin', item.source || item.latin || item.title.en), el('span', 'me-showcase-wiki', wikiCtaText));
            meta.append(cardTitle, caption, foot);
            card.append(thumb, meta);
            grid.appendChild(card);
        }
        stage.append(head, blocksWrap, grid);
        if (sf.closing && (sf.closing.en || sf.closing.ru)) {
            const closing = el('p', 'me-intro-art-closing me-showcase-closing', sf.closing[loc]);
            stage.appendChild(closing);
        }
        const snapEnd = el('span', 'me-chapter-snap-end');
        snapEnd.setAttribute('aria-hidden', 'true');
        section.append(stage, snapEnd);
        return section;
    }
    buildAreciboChapter(section, ch, loc) {
        const ar = ch.areciboFeature;
        const stage = el('div', 'me-arecibo-stage');
        const head = el('header', 'me-chapter-head');
        const titleText = ch.title[loc];
        const h3 = el('h3', 'me-kinetic-title me-arecibo-title', titleText);
        applyTypographyStyles(h3, ch.titleStyle);
        this.registerTextEffect(h3, titleText, ch.titleEffect, `${ch.id}::title`);
        head.appendChild(h3);
        const subRow = el('div', 'me-chapter-sub-row');
        const subText = ch.subtitle?.[loc] ?? '';
        const subEl = el('p', 'me-chapter-sub', subText);
        applyTypographyStyles(subEl, ch.subtitleStyle);
        this.registerTextEffect(subEl, subText, ch.subtitleEffect, `${ch.id}::subtitle`);
        subRow.appendChild(subEl);
        head.appendChild(subRow);
        const body = el('div', 'me-arecibo-body');
        const copyCol = el('div', 'me-arecibo-copy');
        const blocksWrap = el('div', 'me-chapter-blocks me-arecibo-prose');
        this.appendChapterBlocks(blocksWrap, ch, loc);
        const wikiLink = el('a', 'me-angler-wiki-btn', ar.wikiLabel[loc]);
        wikiLink.href = ar.wikiUrl[loc];
        wikiLink.target = '_blank';
        wikiLink.rel = 'noopener noreferrer';
        wikiLink.addEventListener('click', (ev) => {
            ev.stopPropagation();
        });
        copyCol.append(blocksWrap, wikiLink);
        // Правая колонка: строгая чёрная рамка с оригинальной 23×73 сеткой и точной привязкой к строкам 0..72
        const card = el('figure', 'me-photo-card me-arecibo-card');
        const frame = el('div', 'me-photo-window me-arecibo-frame');
        // Внутренний контейнер без padding/border: 0% и 100% по вертикали совпадают строго с краями <img>
        const gridBox = el('div', 'me-arecibo-grid-box');
        const img = el('img', 'me-arecibo-img');
        img.src = ar.imageSrc || '../assets/me/arecibo.png';
        img.alt = loc === 'ru' ? 'Послание Аресибо (23 × 73)' : 'Arecibo message (23 × 73)';
        img.decoding = 'async';
        img.draggable = false;
        const highlightEl = el('div', 'me-arecibo-highlight');
        highlightEl.setAttribute('aria-hidden', 'true');
        const defaultCap = ar.defaultCaption[loc];
        const foot = el('figcaption', 'me-photo-foot me-arecibo-foot');
        const capEl = el('span', 'me-photo-caption me-arecibo-caption', defaultCap);
        capEl.setAttribute('aria-live', 'polite');
        foot.appendChild(capEl);
        const TOTAL_ROWS = 73;
        let activeZoneId = null;
        let swapTimer = 0;
        const setCaptionText = (text, isDecoded) => {
            if (capEl.textContent === text)
                return;
            window.clearTimeout(swapTimer);
            capEl.classList.add('is-swapping');
            capEl.classList.toggle('is-decoded', isDecoded);
            swapTimer = window.setTimeout(() => {
                swapTimer = 0;
                capEl.textContent = text;
                capEl.classList.remove('is-swapping');
            }, 90);
        };
        const setActiveZone = (zone) => {
            const nextId = zone?.id ?? null;
            if (nextId === activeZoneId)
                return;
            activeZoneId = nextId;
            if (zone) {
                const start = Math.max(0, Math.min(TOTAL_ROWS - 1, zone.startRow));
                const end = Math.max(start, Math.min(TOTAL_ROWS - 1, zone.endRow));
                const topPct = (start / TOTAL_ROWS) * 100;
                const heightPct = ((end - start + 1) / TOTAL_ROWS) * 100;
                highlightEl.style.top = `${topPct.toFixed(4)}%`;
                highlightEl.style.height = `${heightPct.toFixed(4)}%`;
                highlightEl.classList.add('is-visible');
                setCaptionText(zone.label[loc], true);
            }
            else {
                highlightEl.classList.remove('is-visible');
                setCaptionText(defaultCap, false);
            }
        };
        const resolveZoneFromClientY = (clientY) => {
            const rect = img.getBoundingClientRect();
            if (rect.height <= 0)
                return null;
            const rawRow = Math.floor(((clientY - rect.top) / rect.height) * TOTAL_ROWS);
            const row = Math.max(0, Math.min(TOTAL_ROWS - 1, rawRow));
            for (const z of ar.zones) {
                if (row >= z.startRow && row <= z.endRow)
                    return z;
            }
            return null;
        };
        const onPointerTrack = (ev) => {
            if (ev.pointerType !== 'mouse')
                return;
            setActiveZone(resolveZoneFromClientY(ev.clientY));
        };
        gridBox.addEventListener('pointerenter', onPointerTrack);
        gridBox.addEventListener('pointermove', onPointerTrack);
        gridBox.addEventListener('pointerleave', (ev) => {
            if (ev.pointerType !== 'mouse')
                return;
            setActiveZone(null);
        });
        gridBox.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const hit = resolveZoneFromClientY(ev.clientY);
            if (!hit || hit.id === activeZoneId) {
                setActiveZone(null);
            }
            else {
                setActiveZone(hit);
            }
        });
        this.areciboResetters.set(ch.id, () => setActiveZone(null));
        gridBox.append(img, highlightEl);
        frame.appendChild(gridBox);
        card.append(frame, foot);
        body.append(copyCol, card);
        stage.append(head, body);
        if (ar.closing && (ar.closing.en || ar.closing.ru)) {
            const closing = el('p', 'me-intro-art-closing', ar.closing[loc]);
            stage.appendChild(closing);
        }
        const snapEnd = el('span', 'me-chapter-snap-end');
        snapEnd.setAttribute('aria-hidden', 'true');
        section.append(stage, snapEnd);
        return section;
    }
    buildFermiChapter(section, ch, loc) {
        const ff = ch.fermiFeature;
        const stage = el('div', 'me-fermi-stage');
        const head = el('header', 'me-chapter-head');
        const titleText = ch.title[loc];
        const h3 = el('h3', 'me-kinetic-title me-fermi-title', titleText);
        applyTypographyStyles(h3, ch.titleStyle);
        this.registerTextEffect(h3, titleText, ch.titleEffect, `${ch.id}::title`);
        head.appendChild(h3);
        const subRow = el('div', 'me-chapter-sub-row');
        const subText = ch.subtitle?.[loc] ?? '';
        const subEl = el('p', 'me-chapter-sub', subText);
        applyTypographyStyles(subEl, ch.subtitleStyle);
        this.registerTextEffect(subEl, subText, ch.subtitleEffect, `${ch.id}::subtitle`);
        subRow.appendChild(subEl);
        head.appendChild(subRow);
        const blocksWrap = el('div', 'me-chapter-blocks me-fermi-prose');
        this.appendChapterBlocks(blocksWrap, ch, loc);
        const grid = el('div', 'me-fermi-grid');
        for (const hyp of ff.hypotheses) {
            const card = el('article', 'me-fermi-card');
            const cardTitle = el('h4', 'me-fermi-card-title', hyp.title[loc]);
            const cardBody = el('p', 'me-fermi-card-body', hyp.body[loc]);
            card.append(cardTitle, cardBody);
            grid.appendChild(card);
        }
        const wikiLink = el('a', 'me-angler-wiki-btn me-fermi-wiki', ff.wikiLabel[loc]);
        wikiLink.href = ff.wikiUrl[loc];
        wikiLink.target = '_blank';
        wikiLink.rel = 'noopener noreferrer';
        wikiLink.addEventListener('click', (ev) => {
            ev.stopPropagation();
        });
        stage.append(head, blocksWrap, grid, wikiLink);
        if (ff.closing && (ff.closing.en || ff.closing.ru)) {
            const closing = el('p', 'me-intro-art-closing me-fermi-closing', ff.closing[loc]);
            stage.appendChild(closing);
        }
        const snapEnd = el('span', 'me-chapter-snap-end');
        snapEnd.setAttribute('aria-hidden', 'true');
        section.append(stage, snapEnd);
        return section;
    }
    buildSideBChapter(ch, chapterIdx, loc) {
        const section = el('article', `me-chapter me-side-b me-chapter--${ch.id} me-chapter--align-${ch.align}`);
        section.id = `me-chapter-${ch.id}`;
        section.dataset.chapterId = ch.id;
        section.dataset.chapterIndex = String(chapterIdx);
        section.dataset.side = 'B';
        section.dataset.optics = ch.optics;
        const accentDark = ch.tint?.accentDark ?? '#7c8cff';
        const accentLight = ch.tint?.accentLight ?? '#3949ab';
        section.style.setProperty('--ch-accent-dark', accentDark);
        section.style.setProperty('--ch-accent-light', accentLight);
        const inner = el('div', 'me-chapter-inner');
        const headWrap = el('header', 'me-chapter-head');
        const titleText = ch.title[loc];
        const pauseKinetic = false;
        const ytBlocks = ch.blocks.filter((b) => b.type === 'youtube');
        const isEugeneDuo = ch.headerEffect === 'eugene-audio' && ytBlocks.length > 0;
        let eugeneOutroLogoWrap = null;
        let eugeneOutroStep = null;
        if (isEugeneDuo) {
            section.classList.add('me-chapter--eugene-duo');
            const outroStep = el('section', 'me-eugene-step me-eugene-step--outro');
            outroStep.setAttribute('aria-label', loc === 'ru' ? 'Финальная заставка Eugene Sagaz' : 'Eugene Sagaz Outro');
            const outroStage = el('div', 'me-eugene-outro-stage');
            // Внешний якорь (slotEnd): отвечает за позицию, visibility при полёте и аудио-кик scale от analyser
            const logoWrap = el('div', 'me-eugene-outro-logo-wrap');
            // Внутренний <img>: крутит каноничную CSS-анимацию качания головы, не конфликтуя с JS scale
            const bigLogo = el('img', 'me-eugene-outro-logo');
            bigLogo.src = ch.logoSrc ?? '../assets/me/eugene-logo.png';
            bigLogo.alt = 'Eugene Sagaz';
            bigLogo.decoding = 'async';
            bigLogo.draggable = false;
            bigLogo.addEventListener('error', () => {
                bigLogo.hidden = true;
            });
            logoWrap.appendChild(bigLogo);
            outroStage.appendChild(logoWrap);
            const slotClasses = [
                'me-eugene-outro-slot me-eugene-outro-slot--left',
                'me-eugene-outro-slot me-eugene-outro-slot--right',
                'me-eugene-outro-slot me-eugene-outro-slot--bottom',
            ];
            ytBlocks.forEach((yt, idx) => {
                const slot = el('div', slotClasses[idx] ?? 'me-eugene-outro-slot me-eugene-outro-slot--bottom');
                slot.appendChild(this.buildYouTubeGlassCard(ch, yt, loc));
                outroStage.appendChild(slot);
            });
            const outroSnapEnd = el('span', 'me-chapter-snap-end');
            outroSnapEnd.setAttribute('aria-hidden', 'true');
            outroStep.append(outroStage, outroSnapEnd);
            eugeneOutroLogoWrap = logoWrap;
            eugeneOutroStep = outroStep;
        }
        // ── Построение заголовка по headerEffect ──
        if (ch.headerEffect === 'portal2') {
            const box = el('div', 'me-kinetic-stage me-portal-box');
            box.dataset.kineticId = ch.id;
            const orangeSlit = el('span', 'me-portal-slit me-portal-slit--orange');
            orangeSlit.setAttribute('aria-hidden', 'true');
            const blueSlit = el('span', 'me-portal-slit me-portal-slit--blue');
            blueSlit.setAttribute('aria-hidden', 'true');
            const h3 = el('h3', 'me-kinetic-title me-portal-title');
            applyTypographyStyles(h3, ch.titleStyle);
            box.append(orangeSlit, h3, blueSlit);
            headWrap.appendChild(box);
            if (pauseKinetic) {
                h3.textContent = titleText;
            }
            else {
                const zone = new PortalZone(box, box, h3, titleText, this.isDark, () => this.kinetic.wakeZone(ch.id), ch.id);
                this.kinetic.register(zone);
                this.kineticEls.push(box);
            }
        }
        else if (ch.headerEffect === 'terraria-logo') {
            const stage = el('div', 'me-kinetic-stage me-terraria-stage');
            const h3 = el('h3', 'me-terraria-heading');
            const swayWrap = el('span', 'me-terraria-logo-sway');
            const breatheWrap = el('span', 'me-terraria-logo-breathe');
            const fallback = el('span', 'me-kinetic-title me-terraria-fallback', titleText);
            applyTypographyStyles(fallback, ch.titleStyle);
            fallback.hidden = true;
            const img = el('img', 'me-terraria-logo-img');
            img.alt = titleText || 'Terraria';
            img.decoding = 'async';
            img.draggable = false;
            const primarySrc = ch.logoSrc ?? '../assets/me/Terraria_Logo.png';
            const altSrc = '../assets/me/Terraria_Logo.png';
            let triedAlt = false;
            img.addEventListener('error', () => {
                if (!triedAlt && primarySrc !== altSrc) {
                    triedAlt = true;
                    img.src = altSrc;
                    return;
                }
                img.hidden = true;
                fallback.hidden = false;
            });
            img.src = primarySrc;
            breatheWrap.append(img, fallback);
            swayWrap.appendChild(breatheWrap);
            h3.appendChild(swayWrap);
            stage.appendChild(h3);
            headWrap.appendChild(stage);
            this.terrariaLogoEls.set(ch.id, stage);
        }
        else if (ch.headerEffect === 'undertale') {
            const stage = el('div', 'me-kinetic-stage me-undertale-stage');
            stage.dataset.kineticId = ch.id;
            const h3 = el('h3', 'me-kinetic-title me-undertale-title');
            applyTypographyStyles(h3, ch.titleStyle);
            const heart = el('span', 'me-ut-heart');
            heart.setAttribute('aria-hidden', 'true');
            heart.appendChild(createPixelHeartSvg());
            if (this.utHeartShattered.has(ch.id)) {
                heart.classList.add('is-shattered');
            }
            this.utHeartEls.set(ch.id, heart);
            stage.append(h3, heart);
            headWrap.appendChild(stage);
            if (pauseKinetic) {
                h3.textContent = titleText;
            }
            else {
                const zone = new UndertaleZone(stage, stage, h3, heart, null, titleText, '', this.isDark, () => this.kinetic.wakeZone(ch.id), ch.id);
                this.kinetic.register(zone);
                this.kineticEls.push(stage);
            }
        }
        else if (ch.headerEffect === 'lis-rewind') {
            const stage = el('div', 'me-kinetic-stage me-lis-stage');
            stage.dataset.kineticId = ch.id;
            const hintText = ch.hint?.[loc] ?? (loc === 'ru' ? 'удерживай' : 'hold to rewind');
            stage.title = hintText;
            const row = el('div', 'me-lis-row');
            const h3 = el('h3', 'me-kinetic-title me-lis-title');
            applyTypographyStyles(h3, ch.titleStyle);
            const spiral = createLisSpiralControl();
            row.append(h3, spiral.root);
            const hint = hintText ? el('span', 'me-lis-hint', hintText) : null;
            stage.appendChild(row);
            if (hint)
                stage.appendChild(hint);
            headWrap.appendChild(stage);
            if (pauseKinetic) {
                h3.textContent = titleText;
            }
            else {
                const zone = new LifeIsStrangeZone(stage, stage, h3, hint, spiral, titleText, this.isDark, () => this.kinetic.wakeZone(ch.id), ch.id, () => this.audio.playLisRewind(), () => this.audio.stopLisRewind());
                this.kinetic.register(zone);
                this.kineticEls.push(stage);
            }
        }
        else if (ch.headerEffect === 'eugene-audio') {
            const stage = el('div', 'me-kinetic-stage me-eugene-stage');
            if (isEugeneDuo) {
                section.dataset.kineticId = ch.id;
            }
            else {
                stage.dataset.kineticId = ch.id;
            }
            const row = el('div', 'me-eugene-row');
            const h3 = el('h3', 'me-kinetic-title me-eugene-title');
            applyTypographyStyles(h3, ch.titleStyle);
            const logoSrc = ch.logoSrc ?? '../assets/me/eugene-logo.png';
            const logoWrap = el('span', 'me-eugene-logo-wrap');
            const logoImg = el('img', 'me-eugene-logo');
            logoImg.src = logoSrc;
            logoImg.alt = '';
            logoImg.decoding = 'async';
            logoImg.draggable = false;
            logoImg.addEventListener('error', () => {
                logoWrap.hidden = true;
            });
            logoWrap.appendChild(logoImg);
            if (isEugeneDuo) {
                this.eugeneHeaderLogoEl = logoWrap;
                this.eugeneFlightLogoEl.src = logoSrc;
            }
            row.append(h3, logoWrap);
            stage.appendChild(row);
            headWrap.appendChild(stage);
            if (pauseKinetic) {
                h3.textContent = titleText;
            }
            else {
                const zone = new EugeneZone(stage, h3, titleText, this.audio, ch.audioMode === 'oneshot' ? (ch.audioSrc ?? undefined) : undefined, this.isDark, () => this.kinetic.wakeZone(ch.id), ch.id, logoWrap, eugeneOutroLogoWrap);
                this.kinetic.register(zone);
                this.kineticEls.push(isEugeneDuo ? section : stage);
            }
        }
        else if (ch.headerEffect === 'scramble') {
            const stage = el('div', 'me-kinetic-stage');
            stage.dataset.kineticId = ch.id;
            const h3 = el('h3', 'me-kinetic-title', titleText);
            applyTypographyStyles(h3, ch.titleStyle);
            const eff = ch.titleEffect ?? {
                kind: 'scramble-wave',
                trigger: 'both',
                durationMs: 660,
                frontierSize: 3,
            };
            this.registerTextEffect(h3, titleText, eff, `${ch.id}::title`);
            stage.appendChild(h3);
            headWrap.appendChild(stage);
            if (!pauseKinetic) {
                const zone = new DetroitZone(stage, h3, this.isDark, ch.id);
                this.kinetic.register(zone);
                this.kineticEls.push(stage);
            }
        }
        else {
            const stage = el('div', 'me-kinetic-stage');
            stage.dataset.kineticId = ch.id;
            const h3 = el('h3', 'me-kinetic-title', titleText);
            applyTypographyStyles(h3, ch.titleStyle);
            this.registerTextEffect(h3, titleText, ch.titleEffect, `${ch.id}::title`);
            stage.appendChild(h3);
            headWrap.appendChild(stage);
            if (!pauseKinetic) {
                const zone = new DetroitZone(stage, h3, this.isDark, ch.id);
                this.kinetic.register(zone);
                this.kineticEls.push(stage);
            }
        }
        // Подзаголовок + год
        const subRow = el('div', 'me-chapter-sub-row');
        const subText = ch.subtitle?.[loc] ?? '';
        const subEl = el('p', 'me-chapter-sub', subText);
        applyTypographyStyles(subEl, ch.subtitleStyle);
        this.registerTextEffect(subEl, subText, ch.subtitleEffect, `${ch.id}::subtitle`);
        const yearEl = el('span', 'me-chapter-year', ch.year || ch.kicker?.[loc] || '');
        subRow.append(subEl, yearEl);
        headWrap.appendChild(subRow);
        // Конструктор контент-блоков
        const blocksWrap = el('div', 'me-chapter-blocks');
        this.appendChapterBlocks(blocksWrap, ch, loc, {
            excludeYouTube: isEugeneDuo,
            keyboardTypeParagraphs: ch.headerEffect === 'eugene-audio',
        });
        inner.append(headWrap, blocksWrap);
        if (ch.headerEffect === 'lis-rewind') {
            const morpho = createBlueMorphoElement((btn) => this.triggerMorphoFlutter(btn));
            this.morphoEls.set(ch.id, morpho);
            inner.appendChild(morpho);
        }
        if (isEugeneDuo && eugeneOutroStep) {
            const textStep = el('div', 'me-eugene-step me-eugene-step--text');
            textStep.appendChild(inner);
            this.eugeneOutroChapterId = ch.id;
            this.eugeneTextStepEl = textStep;
            this.eugeneOutroStepEl = eugeneOutroStep;
            this.eugeneOutroLogoEl = eugeneOutroLogoWrap;
            section.append(textStep, eugeneOutroStep);
            return section;
        }
        const snapEnd = el('span', 'me-chapter-snap-end');
        snapEnd.setAttribute('aria-hidden', 'true');
        section.append(inner, snapEnd);
        return section;
    }
    appendChapterBlocks(container, ch, loc, opts = {}) {
        const blocks = ch.blocks;
        let i = 0;
        while (i < blocks.length) {
            const block = blocks[i];
            // Группируем идущие подряд YouTube-блоки в единую адаптивную стеклянную сетку
            if (block.type === 'youtube') {
                const group = [];
                while (i < blocks.length && blocks[i]?.type === 'youtube') {
                    group.push(blocks[i]);
                    i++;
                }
                if (opts.excludeYouTube) {
                    continue;
                }
                const gridClass = group.length === 1
                    ? 'me-media-grid me-media-grid--youtube me-media-grid--youtube-1'
                    : group.length === 2
                        ? 'me-media-grid me-media-grid--youtube me-media-grid--youtube-2'
                        : 'me-media-grid me-media-grid--youtube';
                const grid = el('div', gridClass);
                for (const yt of group) {
                    grid.appendChild(this.buildYouTubeGlassCard(ch, yt, loc));
                }
                container.appendChild(grid);
                continue;
            }
            i++;
            if (block.type === 'paragraph') {
                const variantCls = block.variant === 'lead'
                    ? ' me-prose--lead'
                    : block.variant === 'muted'
                        ? ' me-prose--muted'
                        : '';
                const textVal = block.text[loc];
                if (opts.keyboardTypeParagraphs) {
                    const p = el('p', `me-prose${variantCls} me-eugene-type-p`);
                    applyTypographyStyles(p, block.style);
                    const sizer = el('span', 'me-eugene-type-sizer', textVal);
                    sizer.setAttribute('aria-hidden', 'true');
                    const live = el('span', 'me-eugene-type-live');
                    const textSpan = el('span', 'me-eugene-type-text');
                    const caret = el('span', 'me-eugene-caret');
                    caret.setAttribute('aria-hidden', 'true');
                    live.append(textSpan, caret);
                    p.append(sizer, live);
                    const prevChapterTyper = this.eugeneTypers
                        .slice()
                        .reverse()
                        .find((t) => t.chapterId === ch.id);
                    const typer = new EugeneKeyboardTyper({
                        chapterId: ch.id,
                        hostEl: p,
                        textEl: textSpan,
                        fullText: textVal,
                        isEditing: () => false,
                        deferred: Boolean(prevChapterTyper),
                        onClickAll: () => {
                            for (const t of this.eugeneTypers) {
                                if (t.chapterId === ch.id)
                                    t.finishInstant();
                            }
                        },
                        onFinished: () => this.onEugeneTyperFinished(ch.id),
                    });
                    if (prevChapterTyper) {
                        prevChapterTyper.chainNext(typer);
                    }
                    this.eugeneTypers.push(typer);
                    container.appendChild(p);
                }
                else {
                    const p = el('p', `me-prose${variantCls}`, textVal);
                    applyTypographyStyles(p, block.style);
                    this.registerTextEffect(p, textVal, block.effect, `${ch.id}::${block.id}::text`);
                    container.appendChild(p);
                }
            }
            else if (block.type === 'quote') {
                if (block.variant === 'undertale-box') {
                    const dialog = el('div', 'me-ut-dialogue');
                    dialog.tabIndex = 0;
                    dialog.setAttribute('role', 'button');
                    dialog.setAttribute('aria-label', loc === 'ru' ? 'Диалоговое окно Undertale — нажми для следующей реплики' : 'Undertale dialogue box — click for next line');
                    const asterisk = el('span', 'me-ut-asterisk', '*');
                    asterisk.setAttribute('aria-hidden', 'true');
                    const p = el('p', 'me-ut-dialogue-text');
                    applyTypographyStyles(p, block.style);
                    const nextCue = el('span', 'me-ut-next');
                    nextCue.setAttribute('aria-hidden', 'true');
                    nextCue.appendChild(createUndertaleNextArrowSvg());
                    dialog.append(asterisk, p, nextCue);
                    const lines = block.lines && block.lines.length > 0
                        ? block.lines
                        : UNDERTALE_DIALOGUE_LINES;
                    const savedIdx = this.utDialogueLineIndices.get(block.id) ?? 0;
                    const ctrl = new UndertaleDialogueController({
                        chapterId: ch.id,
                        blockId: block.id,
                        boxEl: dialog,
                        textEl: p,
                        lines,
                        locale: loc,
                        initialLineIdx: savedIdx,
                        audio: this.audio,
                        isEditing: () => false,
                        onLineChange: (idx) => {
                            this.utDialogueLineIndices.set(block.id, idx);
                        },
                    });
                    this.utDialogues.push(ctrl);
                    container.appendChild(dialog);
                }
                else {
                    const bq = el('blockquote', 'me-quote', block.text[loc]);
                    applyTypographyStyles(bq, block.style);
                    this.registerTextEffect(bq, block.text[loc], block.effect, `${ch.id}::${block.id}::text`);
                    container.appendChild(bq);
                }
            }
            else if (block.type === 'media-single') {
                const grid = el('div', 'me-media-grid');
                grid.appendChild(this.buildPhotoCard(ch, block.id, block.item, loc));
                container.appendChild(grid);
            }
            else if (block.type === 'media-pair') {
                const grid = el('div', 'me-media-grid me-media-grid--two');
                grid.appendChild(this.buildPhotoCard(ch, block.id, block.items[0], loc, 0));
                grid.appendChild(this.buildPhotoCard(ch, block.id, block.items[1], loc, 1));
                container.appendChild(grid);
            }
            else if (block.type === 'spacer') {
                const sp = el('div', 'me-spacer');
                sp.style.height = `${block.heightPx}px`;
                container.appendChild(sp);
            }
        }
    }
    /** Тонкая архивная рамка в стиле Photos с моно-подписью слева и штампом справа. */
    buildPhotoCard(ch, blockId, item, loc, slotIndex) {
        const card = el('figure', 'me-photo-card');
        const hasSrc = Boolean(item.src);
        const isAutoAspect = item.aspect === 'auto';
        const frameCls = [
            'me-photo-window',
            !hasSrc ? 'me-photo-window--quiet' : '',
            isAutoAspect ? 'me-photo-window--auto' : '',
        ]
            .filter(Boolean)
            .join(' ');
        const frame = el('div', frameCls);
        if (!isAutoAspect) {
            frame.style.aspectRatio = item.aspect ?? '16/9';
        }
        frame.dataset.glMedia = item.id;
        frame.dataset.glKind = item.mediaType;
        frame.dataset.glOptics = ch.optics;
        frame.dataset.chapter = ch.id;
        let imgEl = null;
        let videoEl = null;
        const objFit = item.fit ?? 'cover';
        const objPos = `${item.focalX ?? 50}% ${item.focalY ?? 50}%`;
        if (item.src && item.mediaType === 'video') {
            const video = el('video', 'me-media-el');
            video.autoplay = true;
            video.muted = true;
            video.defaultMuted = true;
            video.loop = true;
            video.playsInline = true;
            video.setAttribute('muted', '');
            video.setAttribute('playsinline', '');
            video.preload = 'metadata';
            video.src = item.src;
            video.style.objectFit = objFit;
            video.style.objectPosition = objPos;
            this.videoEls.push(video);
            videoEl = video;
            frame.appendChild(video);
        }
        else if (item.src) {
            const img = el('img', 'me-media-el');
            img.src = item.src;
            img.alt = item.captionLeft[loc];
            // Фото-карточки лёгкие и рисуются через WebGL: грузим сразу, без lazy (иначе текстура могла так и не подхватиться)
            img.loading = 'eager';
            img.decoding = 'async';
            img.style.objectFit = objFit;
            img.style.objectPosition = objPos;
            imgEl = img;
            frame.appendChild(img);
        }
        else {
            frame.appendChild(el('div', `me-quiet-surface me-quiet-surface--${ch.id}`));
        }
        const foot = el('figcaption', 'me-photo-foot');
        const capLeftEl = el('span', 'me-photo-caption', item.captionLeft[loc]);
        const capRightEl = el('span', 'me-photo-stamp', item.captionRight[loc]);
        foot.append(capLeftEl, capRightEl);
        card.append(frame, foot);
        const isGif = item.mediaType === 'gif' || (typeof item.src === 'string' && /\.gif(\?|$)/i.test(item.src));
        this.mediaCardSpecs.push({
            id: item.id,
            chapterId: ch.id,
            kind: isGif ? 'gif' : item.mediaType,
            frameStyle: 'photo',
            el: card,
            windowEl: frame,
            imgEl,
            videoEl,
            accentDark: ch.tint?.accentDark ?? '#7c8cff',
            accentLight: ch.tint?.accentLight ?? '#3949ab',
            fit: objFit,
            focalX: item.focalX ?? 50,
            focalY: item.focalY ?? 50,
            bend: item.bend !== false,
        });
        return card;
    }
    closeActiveYouTubePlayer() {
        if (!this.activeYouTube)
            return;
        const prev = this.activeYouTube;
        this.activeYouTube = null;
        prev.restore();
    }
    openYouTubePlayer(chapterId, thumbEl, videoId, title, restorePreview) {
        this.closeActiveYouTubePlayer();
        // Ставим на паузу трек главы (eugene.m4a) и основную кассету, чтобы звуки не накладывались
        this.audio.pauseAllForExternalMedia();
        const iframe = document.createElement('iframe');
        iframe.className = 'me-yt-iframe';
        iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`;
        iframe.title = title || 'YouTube video player';
        iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        iframe.allowFullscreen = true;
        iframe.loading = 'eager';
        iframe.referrerPolicy = 'strict-origin-when-cross-origin';
        thumbEl.classList.add('is-playing-embed');
        thumbEl.replaceChildren(iframe);
        this.activeYouTube = {
            chapterId,
            restore: () => {
                iframe.src = 'about:blank';
                thumbEl.classList.remove('is-playing-embed');
                restorePreview();
            },
        };
    }
    /** Click-to-Play стеклянный YouTube-фасад: реальные превью maxresdefault → hqdefault и встроенный iframe по клику. */
    buildYouTubeGlassCard(ch, block, loc) {
        const videoId = block.videoId?.trim() || parseYouTubeVideoId(block.url);
        const href = block.url || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : 'https://www.youtube.com');
        const card = el('article', 'me-yt-glass-card');
        const thumb = el('div', 'me-yt-glass-thumb');
        thumb.style.aspectRatio = '16/9';
        thumb.dataset.glMedia = block.id;
        thumb.dataset.glKind = 'youtube';
        thumb.dataset.glOptics = ch.optics;
        thumb.dataset.chapter = ch.id;
        const mountPreview = () => {
            const btn = el('button', 'me-yt-thumb-btn');
            btn.type = 'button';
            btn.setAttribute('aria-label', `${loc === 'ru' ? 'Смотреть' : 'Play'}: ${block.title[loc]}`);
            const primaryThumb = getYouTubeThumbUrl(block);
            const fallbackThumb = getYouTubeFallbackThumbUrl(block);
            if (primaryThumb) {
                const img = el('img', 'me-media-el');
                img.alt = block.title[loc];
                img.loading = 'lazy';
                img.decoding = 'async';
                let fellBack = false;
                const switchToFallback = () => {
                    if (fellBack || !fallbackThumb || img.src === fallbackThumb)
                        return;
                    fellBack = true;
                    img.src = fallbackThumb;
                };
                // Для старых роликов (2015/2018) YouTube отдаёт 120×90 заглушку на maxresdefault.jpg — ловим и меняем на hqdefault.jpg
                img.addEventListener('load', () => {
                    if (img.naturalWidth <= 120)
                        switchToFallback();
                });
                img.addEventListener('error', switchToFallback);
                img.src = primaryThumb;
                btn.appendChild(img);
            }
            else {
                btn.appendChild(el('div', `me-quiet-surface me-quiet-surface--${ch.id}`));
            }
            const playBadge = el('span', 'me-yt-play-badge');
            playBadge.setAttribute('aria-hidden', 'true');
            playBadge.appendChild(createYouTubePlaySvg());
            btn.appendChild(playBadge);
            btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                if (videoId) {
                    this.openYouTubePlayer(ch.id, thumb, videoId, block.title[loc], mountPreview);
                }
                else {
                    window.open(href, '_blank', 'noopener,noreferrer');
                }
            });
            thumb.replaceChildren(btn);
        };
        mountPreview();
        const meta = el('div', 'me-yt-glass-meta');
        const titleEl = el('h4', 'me-yt-glass-title', block.title[loc]);
        const footRow = el('div', 'me-yt-glass-foot');
        const stampEl = el('span', 'me-yt-glass-stamp', block.meta[loc]);
        const extLink = el('a', 'me-yt-ext-link', 'YOUTUBE ↗');
        extLink.href = href;
        extLink.target = '_blank';
        extLink.rel = 'noopener noreferrer';
        extLink.addEventListener('click', (ev) => {
            ev.stopPropagation();
        });
        footRow.append(stampEl, extLink);
        meta.append(titleEl, footRow);
        if (block.caption && (block.caption.en || block.caption.ru)) {
            const capEl = el('span', 'me-yt-glass-caption', block.caption[loc]);
            meta.appendChild(capEl);
        }
        card.append(thumb, meta);
        return card;
    }
    // ───────────────────────────── observers & scroll ─────────────────────────────
    syncTallChapters() {
        const viewH = this.panel.clientHeight;
        if (viewH <= 0)
            return;
        this.chapterTops = this.chapterEls.map((ch) => {
            ch.classList.toggle('is-tall', ch.scrollHeight > viewH + 24);
            return getOffsetTopInPanel(ch, this.panel);
        });
        this.kineticCenters.clear();
        for (const node of this.kineticEls) {
            const id = node.dataset.kineticId;
            if (id) {
                this.kineticCenters.set(id, getOffsetTopInPanel(node, this.panel) + node.offsetHeight * 0.5);
            }
        }
        if (this.eugeneTextStepEl && this.eugeneOutroStepEl) {
            this.eugeneOutroStepEl.classList.toggle('is-tall', this.eugeneOutroStepEl.scrollHeight > viewH + 24);
            this.eugeneTextStepTop = getOffsetTopInPanel(this.eugeneTextStepEl, this.panel);
            this.eugeneOutroStepTop = getOffsetTopInPanel(this.eugeneOutroStepEl, this.panel);
        }
        this.updateEugeneOutroTransition(this.panel.scrollTop);
    }
    syncAmbientAnimationsState() {
        for (const [id, node] of this.terrariaLogoEls.entries()) {
            node.classList.toggle('is-in-view', this.active && this.chaptersInView.has(id));
        }
        for (const [id, node] of this.morphoEls.entries()) {
            const live = this.active && this.chaptersInView.has(id);
            node.classList.toggle('is-in-view', live);
            if (!live) {
                const tid = this.morphoFlutterTimers.get(node);
                if (tid) {
                    window.clearTimeout(tid);
                    this.morphoFlutterTimers.delete(node);
                }
                node.classList.remove('is-fluttering');
            }
        }
        for (const dlg of this.utDialogues) {
            dlg.setInView(this.active && this.chaptersInView.has(dlg.chapterId));
        }
        for (const typer of this.eugeneTypers) {
            typer.setInView(this.active && this.chaptersInView.has(typer.chapterId));
        }
        this.syncEugeneLogoFlight(this.eugeneOutroProgress, this.deckVisibility);
    }
    pauseAllUtDialogues() {
        for (const dlg of this.utDialogues) {
            dlg.pause();
        }
    }
    disposeUtDialogues() {
        for (const dlg of this.utDialogues) {
            dlg.dispose();
        }
        this.utDialogues = [];
    }
    pauseAllEugeneTypers() {
        for (const typer of this.eugeneTypers) {
            typer.pause();
        }
    }
    disposeEugeneTypers() {
        for (const typer of this.eugeneTypers) {
            typer.dispose();
        }
        this.eugeneTypers = [];
    }
    resetEugeneOutroVisuals(immediate = false) {
        window.clearTimeout(this.outroHideTimer);
        this.outroHideTimer = 0;
        this.eugeneFlightLogoEl.style.visibility = 'hidden';
        if (immediate) {
            window.clearTimeout(this.outroSmoothFadeTimer);
            this.outroSmoothFadeTimer = 0;
            this.outroBgEl.classList.remove('is-smooth-fade', 'is-visible', 'is-rays-active');
            this.outroSkyEl.style.opacity = '0';
            this.outroRaysWrapEl.style.opacity = '0';
            delete document.documentElement.dataset.meOutro;
            return;
        }
        this.outroSkyEl.style.opacity = '0';
        this.outroRaysWrapEl.style.opacity = '0';
        delete document.documentElement.dataset.meOutro;
        if (this.outroBgEl.classList.contains('is-smooth-fade')) {
            // Дожидаемся завершения мягкого CSS fade-out (620ms), затем ставим вращение на паузу и скрываем слой
            this.outroHideTimer = window.setTimeout(() => {
                this.outroHideTimer = 0;
                this.outroBgEl.classList.remove('is-visible', 'is-rays-active');
            }, 650);
        }
        else {
            this.outroBgEl.classList.remove('is-visible', 'is-rays-active');
        }
    }
    /**
     * Гарантирует строго ОДИН видимый логотип Юджина на экране в любой момент времени:
     * - В покое на Шаге 1 (t <= 0.02): виден только slotStart (в заголовке);
     * - В покое на Шаге 2 / Outro (t >= 0.98): виден только slotEnd (в центре лучей с аудио-пульсацией);
     * - Во время вертикального полёта (0.02 < t < 0.98 при deckVisibility >= 0.99): оба якоря скрыты,
     *   а единственный fixed-логотип плавно летит и растёт от slotStart к slotEnd;
     * - При горизонтальном свайпе #deck (deckVisibility < 0.99) или reduced-motion: fixed-слой мгновенно выключен,
     *   виден ближайший DOM-якорь внутри секции Me, чтобы логотип уезжал вбок вместе со страницей.
     */
    syncEugeneLogoFlight(t, horizontalVis) {
        const slotStart = this.eugeneHeaderLogoEl;
        const slotEnd = this.eugeneOutroLogoEl;
        const flight = this.eugeneFlightLogoEl;
        if (!slotStart || !slotEnd) {
            flight.style.visibility = 'hidden';
            return;
        }
        const chapterVisible = Boolean(this.eugeneOutroChapterId && this.chaptersInView.has(this.eugeneOutroChapterId));
        const reduced = prefersReducedMotion();
        const canBobSmall = !reduced && horizontalVis > 0.01 && chapterVisible && t <= 0.02;
        const canBobOutro = !reduced && horizontalVis > 0.01 && chapterVisible && t >= 0.98;
        const canFly = !reduced &&
            horizontalVis >= 0.99 &&
            this.active;
        if (!canFly) {
            flight.style.visibility = 'hidden';
            const showEnd = t >= 0.5;
            slotStart.style.visibility = showEnd ? 'hidden' : 'visible';
            slotEnd.style.visibility = showEnd ? 'visible' : 'hidden';
            slotStart.classList.toggle('is-bobbing', !showEnd && !reduced && horizontalVis > 0.01 && chapterVisible);
            slotEnd.classList.toggle('is-bobbing', showEnd && !reduced && horizontalVis > 0.01 && chapterVisible);
            return;
        }
        if (t <= 0.02) {
            slotStart.style.visibility = 'visible';
            slotEnd.style.visibility = 'hidden';
            flight.style.visibility = 'hidden';
            slotStart.classList.toggle('is-bobbing', canBobSmall);
            slotEnd.classList.remove('is-bobbing');
            return;
        }
        if (t >= 0.98) {
            slotStart.style.visibility = 'hidden';
            slotEnd.style.visibility = 'visible';
            flight.style.visibility = 'hidden';
            slotStart.classList.remove('is-bobbing');
            slotEnd.classList.toggle('is-bobbing', canBobOutro);
            return;
        }
        slotStart.classList.remove('is-bobbing');
        slotEnd.classList.remove('is-bobbing');
        const rStart = slotStart.getBoundingClientRect();
        const rEnd = slotEnd.getBoundingClientRect();
        if (rStart.width <= 0 || rEnd.width <= 0) {
            flight.style.visibility = 'hidden';
            const showEnd = t >= 0.5;
            slotStart.style.visibility = showEnd ? 'hidden' : 'visible';
            slotEnd.style.visibility = showEnd ? 'visible' : 'hidden';
            return;
        }
        const eased = smoothstep01((t - 0.02) / 0.96);
        const startCx = rStart.left + rStart.width * 0.5;
        const startCy = rStart.top + rStart.height * 0.5;
        const endCx = rEnd.left + rEnd.width * 0.5;
        const endCy = rEnd.top + rEnd.height * 0.5;
        const cx = startCx + (endCx - startCx) * eased;
        const cy = startCy + (endCy - startCy) * eased;
        const startW = Math.max(16, slotStart.offsetWidth || rStart.width);
        const endW = Math.max(40, slotEnd.offsetWidth || rEnd.width);
        const curW = startW + (endW - startW) * eased;
        const scale = curW / endW;
        const tiltDeg = Math.sin(eased * Math.PI) * -6;
        slotStart.style.visibility = 'hidden';
        slotEnd.style.visibility = 'hidden';
        flight.style.width = `${endW.toFixed(1)}px`;
        flight.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(4)}) rotate(${tiltDeg.toFixed(2)}deg)`;
        flight.style.visibility = 'visible';
    }
    updateEugeneOutroTransition(scrollTop) {
        if (this.disposed || !this.eugeneTextStepEl || !this.eugeneOutroStepEl) {
            this.eugeneOutroProgress = 0;
            this.resetEugeneOutroVisuals(true);
            return;
        }
        const textTop = this.eugeneTextStepTop;
        const outroTop = this.eugeneOutroStepTop;
        const span = Math.max(1, outroTop - textTop);
        const t = Math.max(0, Math.min(1, (scrollTop - textTop) / span));
        this.eugeneOutroProgress = t;
        const nowInOutro = this.isInOutro();
        if (nowInOutro !== this.lastInOutroFlag) {
            this.lastInOutroFlag = nowInOutro;
            this.dispatchStateEvent('me:outro-change');
        }
        // При t <= 0.02 (на текстовом экране) карточки Outro скрыты и не торчат снизу в кадре
        const staticMode = prefersReducedMotion();
        const reveal = staticMode ? (t <= 0.02 ? 0 : 1) : smoothstep01((t - 0.05) / 0.75);
        this.eugeneOutroStepEl.style.setProperty('--outro-reveal', reveal.toFixed(4));
        if (t < 0.12 && this.activeYouTube && this.activeYouTube.chapterId === this.eugeneOutroChapterId) {
            this.closeActiveYouTubePlayer();
        }
        const hVis = this.deckVisibility;
        this.syncEugeneLogoFlight(t, hVis);
        // Итоговая прозрачность = вертикальный прогресс Outro × горизонтальная видимость вкладки Me в #deck
        const skyAlpha = smoothstep01(t / 0.55) * hVis;
        const raysAlpha = smoothstep01((t - 0.45) / 0.55) * hVis;
        const outroFinalAlpha = Math.max(skyAlpha, raysAlpha);
        if (outroFinalAlpha <= 0.002) {
            this.resetEugeneOutroVisuals(false);
            return;
        }
        window.clearTimeout(this.outroHideTimer);
        this.outroHideTimer = 0;
        this.outroBgEl.classList.add('is-visible');
        this.outroBgEl.classList.toggle('is-rays-active', raysAlpha > 0.01 && !prefersReducedMotion());
        this.outroSkyEl.style.opacity = skyAlpha.toFixed(4);
        this.outroRaysWrapEl.style.opacity = raysAlpha.toFixed(4);
        // Пока вкладка Me в фокусе (не уезжает вбок), держим центр лучей точно по центру логотипа Outro
        if (this.eugeneOutroLogoEl && hVis >= 0.98) {
            const rect = this.eugeneOutroLogoEl.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                const cx = rect.left + rect.width * 0.5;
                const cy = rect.top + rect.height * 0.5;
                this.outroBgEl.style.setProperty('--outro-cx', `${cx.toFixed(1)}px`);
                this.outroBgEl.style.setProperty('--outro-cy', `${cy.toFixed(1)}px`);
            }
        }
        if (outroFinalAlpha > 0.34) {
            document.documentElement.dataset.meOutro = '1';
        }
        else {
            delete document.documentElement.dataset.meOutro;
        }
    }
    triggerMorphoFlutter(node) {
        if (prefersReducedMotion())
            return;
        const prev = this.morphoFlutterTimers.get(node);
        if (prev)
            window.clearTimeout(prev);
        node.classList.remove('is-fluttering');
        void node.offsetWidth;
        node.classList.add('is-fluttering');
        const tid = window.setTimeout(() => {
            this.morphoFlutterTimers.delete(node);
            node.classList.remove('is-fluttering');
        }, 920);
        this.morphoFlutterTimers.set(node, tid);
    }
    setupObservers() {
        this.chapterObserver = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                const target = entry.target;
                const idx = Number(target.dataset.chapterIndex ?? -1);
                const cid = target.dataset.chapterId;
                if (idx >= 0) {
                    this.chapterRatios.set(idx, entry.isIntersecting ? entry.intersectionRatio : 0);
                }
                if (cid) {
                    if (entry.isIntersecting) {
                        this.chaptersInView.add(cid);
                    }
                    else {
                        this.chaptersInView.delete(cid);
                        if (this.activeYouTube && this.activeYouTube.chapterId === cid) {
                            this.closeActiveYouTubePlayer();
                        }
                    }
                }
            }
            this.syncAmbientAnimationsState();
            this.syncActiveChapterFromViewport();
        }, {
            root: this.panel,
            threshold: [0, 0.15, 0.35, 0.6, 0.85],
            rootMargin: '-14% 0px -28% 0px',
        });
        this.chapterEls.forEach((node) => this.chapterObserver?.observe(node));
        this.kineticObserver = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                const id = entry.target.dataset.kineticId;
                if (id) {
                    this.kineticRatios.set(id, entry.isIntersecting ? entry.intersectionRatio : 0);
                }
            }
            this.pickActiveKineticZone();
        }, {
            root: this.panel,
            threshold: [0, 0.15, 0.4, 0.7, 1],
            rootMargin: '-12% 0px -12% 0px',
        });
        this.kineticEls.forEach((node) => this.kineticObserver?.observe(node));
        if (this.videoEls.length > 0) {
            this.videoObserver = new IntersectionObserver((entries) => {
                for (const entry of entries) {
                    const vid = entry.target;
                    if (entry.isIntersecting) {
                        this.visibleVideos.add(vid);
                        if (this.active) {
                            void vid.play().catch(() => { });
                        }
                    }
                    else {
                        this.visibleVideos.delete(vid);
                        vid.pause();
                    }
                }
            }, {
                root: this.panel,
                threshold: 0.08,
            });
            this.videoEls.forEach((v) => this.videoObserver?.observe(v));
        }
        if (this.inViewEffectTargets.size > 0) {
            this.effectObserver = new IntersectionObserver((entries) => {
                for (const entry of entries) {
                    if (!entry.isIntersecting || !this.active)
                        continue;
                    const rec = this.inViewEffectTargets.get(entry.target);
                    if (rec && !rec.played) {
                        rec.played = true;
                        rec.play();
                    }
                }
            }, {
                root: this.panel,
                threshold: 0.2,
            });
            for (const target of this.inViewEffectTargets.keys()) {
                this.effectObserver.observe(target);
            }
        }
    }
    teardownObservers() {
        this.chapterObserver?.disconnect();
        this.chapterObserver = null;
        this.kineticObserver?.disconnect();
        this.kineticObserver = null;
        this.videoObserver?.disconnect();
        this.videoObserver = null;
        this.effectObserver?.disconnect();
        this.effectObserver = null;
    }
    pauseAllVideos() {
        for (const v of this.videoEls) {
            if (!v.paused)
                v.pause();
        }
    }
    playVisibleVideos() {
        if (!this.active)
            return;
        for (const v of this.visibleVideos) {
            if (v.paused) {
                void v.play().catch(() => { });
            }
        }
    }
    pickActiveKineticZone() {
        const viewCenter = this.panel.scrollTop + this.panel.clientHeight * 0.5;
        let bestId = null;
        let bestScore = -Infinity;
        for (const node of this.kineticEls) {
            const id = node.dataset.kineticId;
            if (!id)
                continue;
            const ratio = this.kineticRatios.get(id) ?? 0;
            if (ratio <= 0.01)
                continue;
            const nodeCenter = this.kineticCenters.get(id) ?? viewCenter;
            const dist = Math.abs(nodeCenter - viewCenter);
            const score = ratio * 1000 - dist;
            if (score > bestScore) {
                bestScore = score;
                bestId = id;
            }
        }
        this.kinetic.setActiveZone(bestId);
    }
    /**
     * Единый детерминированный источник истины для активной главы:
     * выбирает главу, которая реально покрывает вертикальный центр вьюпорта (по актуальным DOMRect),
     * без искажений от разной высоты глав (например Terraria vs Undertale) и без устаревших offsetTop.
     */
    resolveActiveChapterIndex() {
        const count = this.chapterEls.length;
        if (count === 0)
            return 0;
        const panelRect = this.panel.getBoundingClientRect();
        if (panelRect.height <= 0) {
            return this.panel.scrollTop <= 80 ? 0 : this.activeChapterIdx;
        }
        // Стартовый экран «Обо мне» (intro) всегда имеет индекс 0 наверху ленты
        if (this.panel.scrollTop <= Math.max(80, panelRect.height * 0.3)) {
            return 0;
        }
        const centerY = panelRect.top + panelRect.height * 0.5;
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < count; i++) {
            const node = this.chapterEls[i];
            if (!node)
                continue;
            const r = node.getBoundingClientRect();
            if (r.top <= centerY && r.bottom >= centerY) {
                return i;
            }
            const rCenter = r.top + r.height * 0.5;
            const dist = Math.abs(rCenter - centerY);
            if (dist < bestDist) {
                bestDist = dist;
                bestIdx = i;
            }
        }
        return Math.max(0, Math.min(count - 1, bestIdx));
    }
    syncActiveChapterFromViewport(forceAudio = false, immediateAudio = false) {
        const idx = this.resolveActiveChapterIndex();
        if (idx !== this.activeChapterIdx) {
            this.setActiveChapter(idx, immediateAudio);
            return;
        }
        if (forceAudio && this.active) {
            const cur = this.chapters[this.activeChapterIdx];
            if (cur)
                this.scheduleChapterAudio(cur, immediateAudio);
        }
    }
    cancelActiveHeartShatter() {
        if (this.activeHeartShatter) {
            this.activeHeartShatter.dispose();
            this.activeHeartShatter = null;
        }
    }
    restoreUndertaleHeart(chapterId) {
        this.utHeartShattered.delete(chapterId);
        const heart = this.utHeartEls.get(chapterId);
        if (heart) {
            heart.classList.remove('is-shattered');
        }
    }
    restoreAllUtHearts() {
        for (const chapterId of Array.from(this.utHeartShattered)) {
            this.restoreUndertaleHeart(chapterId);
        }
    }
    triggerUndertaleHeartShatter(chapterId) {
        if (this.disposed ||
            !this.active ||
            this.scrollingToTop ||
            prefersReducedMotion()) {
            return;
        }
        if (this.utHeartShattered.has(chapterId))
            return;
        const heart = this.utHeartEls.get(chapterId);
        if (!heart)
            return;
        const rect = heart.getBoundingClientRect();
        // Если сердечко уже улетело далеко за пределы экрана (например, резкий прыжок через несколько глав), не запускаем из пустоты
        if (rect.width <= 0 || rect.height <= 0)
            return;
        if (rect.bottom < -220 || rect.top > window.innerHeight + 60)
            return;
        this.utHeartShattered.add(chapterId);
        heart.classList.add('is-shattered');
        this.cancelActiveHeartShatter();
        const anim = new UndertaleHeartShatter({
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            audio: this.audio,
            onDone: () => {
                if (this.activeHeartShatter === anim) {
                    this.activeHeartShatter = null;
                }
            },
        });
        this.activeHeartShatter = anim;
    }
    setActiveChapter(idx, immediateAudio = false) {
        const clamped = Math.max(0, Math.min(this.chapters.length - 1, idx));
        if (clamped === this.activeChapterIdx)
            return;
        const prevIdx = this.activeChapterIdx;
        const prev = this.chapters[prevIdx];
        this.activeChapterIdx = clamped;
        this.syncActiveChapterVisuals();
        const cur = this.chapters[clamped];
        // Уход с главы Аресибо (скролл вверх или вниз) — сбрасываем тач-подсветку и подпись по умолчанию
        if (prev && this.areciboResetters.has(prev.id)) {
            this.areciboResetters.get(prev.id)?.();
        }
        // Вход / уход с главы Eugene Sagaz: 10с задержка скролла вниз и автоперелистывание к Outro после печати
        if (cur && cur.id === this.eugeneOutroChapterId && this.active && this.eugeneOutroProgress < 0.25) {
            this.enterEugeneGate();
        }
        else if (prev && prev.id === this.eugeneOutroChapterId) {
            this.resetEugeneGate();
        }
        // Уход строго вниз с главы Undertale (например Undertale → Life is Strange): вылет и взрыв сердечка
        if (prev && prev.headerEffect === 'undertale' && clamped > prevIdx) {
            this.triggerUndertaleHeartShatter(prev.id);
        }
        // Возврат на главу Undertale (или выше неё): мягко проявляем целое сердечко на своём месте
        for (let i = 0; i < this.chapters.length; i++) {
            const ch = this.chapters[i];
            if (ch && ch.headerEffect === 'undertale' && clamped <= i && this.utHeartShattered.has(ch.id)) {
                this.restoreUndertaleHeart(ch.id);
            }
        }
        if (this.active && cur) {
            this.scheduleChapterAudio(cur, immediateAudio);
        }
        this.dispatchStateEvent('me:chapter-change');
    }
    scheduleChapterAudio(ch, immediate = false) {
        window.clearTimeout(this.chapterAudioTimer);
        this.chapterAudioTimer = 0;
        if (ch.side === 'A' || ch.id === 'about' || !ch.audioSrc || ch.audioMode === 'oneshot') {
            window.clearTimeout(this.scrollSettleTimer);
            this.scrollSettleTimer = 0;
            if (ch.side === 'A' && (this.activeChapterIdx === 0 || this.panel.scrollTop < 120)) {
                this.scrollingToTop = false;
                window.clearTimeout(this.scrollToTopGuardTimer);
                this.scrollToTopGuardTimer = 0;
            }
            this.audio.setMeChapterContext(null);
            this.audio.resetMeAudio();
            return;
        }
        // Во время плавного скролла наверх по кнопке ^ не перебиваем возврат кассеты пролетающими главами
        if (this.scrollingToTop)
            return;
        this.audio.setMeChapterContext({
            id: ch.id,
            src: ch.audioSrc,
            title: ch.audioTitle,
            mode: ch.audioMode ?? 'loop',
        });
        const applyNow = () => {
            this.chapterAudioTimer = 0;
            if (!this.active || this.disposed)
                return;
            // Финальная сверка с реальной позицией экрана: если scroll-snap доехал до другой главы — берём её
            const liveIdx = this.resolveActiveChapterIndex();
            if (liveIdx !== this.activeChapterIdx) {
                this.setActiveChapter(liveIdx);
                return;
            }
            const cur = this.chapters[this.activeChapterIdx];
            if (!cur || cur.id !== ch.id)
                return;
            if (cur.side === 'A' || cur.id === 'about' || !cur.audioSrc || cur.audioMode === 'oneshot') {
                this.audio.setMeChapterContext(null);
                this.audio.resetMeAudio();
                return;
            }
            void this.audio
                .setMeChapterAudio({
                id: cur.id,
                src: cur.audioSrc,
                title: cur.audioTitle,
                mode: cur.audioMode ?? 'loop',
            })
                .then((started) => {
                if (this.disposed || !this.active)
                    return;
                if (started && cur.headerEffect === 'eugene-audio') {
                    this.kinetic.wakeZone(cur.id);
                }
                // Финальная перепроверка после завершения async-переключения: если экран уехал дальше
                // или загрузка была прервана быстрым вверх→вниз — гарантированно доводим трек до активной главы
                const settledIdx = this.resolveActiveChapterIndex();
                if (settledIdx !== this.activeChapterIdx) {
                    this.setActiveChapter(settledIdx);
                }
                else if (!started && !this.audio.isMeChapterAudioSettled(cur.audioSrc)) {
                    this.scheduleScrollSettleCheck(220);
                }
            });
        };
        if (immediate) {
            applyNow();
            return;
        }
        this.chapterAudioTimer = window.setTimeout(applyNow, CHAPTER_AUDIO_DEBOUNCE_MS);
    }
    reconcileChapterAudio() {
        if (!this.active || this.disposed || this.scrollingToTop)
            return;
        const liveIdx = this.resolveActiveChapterIndex();
        if (liveIdx !== this.activeChapterIdx) {
            this.setActiveChapter(liveIdx);
            return;
        }
        const cur = this.chapters[this.activeChapterIdx];
        if (!cur)
            return;
        // На стартовых экранах (intro / Дали / Удильщики / Гиганты карбона) или главах без трека — возвращаем кассету
        if (cur.side === 'A' || cur.id === 'about' || !cur.audioSrc || cur.audioMode === 'oneshot') {
            if (this.audio.getPlayingMeChapterSrc() !== null) {
                this.audio.setMeChapterContext(null);
                this.audio.resetMeAudio();
            }
            return;
        }
        // Если после остановки скролла играет трек соседней главы (например Portal 2 вместо Terraria)
        // или переключение прервалось при быстром вверх→вниз — плавно доводим до нужного трека
        if (this.chapterAudioTimer === 0 && !this.audio.isMeChapterAudioSettled(cur.audioSrc)) {
            this.scheduleChapterAudio(cur);
        }
    }
    scheduleScrollSettleCheck(delayMs = 360) {
        window.clearTimeout(this.scrollSettleTimer);
        this.scrollSettleTimer = window.setTimeout(() => {
            this.scrollSettleTimer = 0;
            this.reconcileChapterAudio();
        }, delayMs);
    }
    // ───────────────────────────── Eugene Sagaz: задержка 10с и автопереход к Outro ─────────────────────────────
    isDownScrollBlocked() {
        if (this.disposed ||
            !this.active ||
            prefersReducedMotion() ||
            !this.eugeneDownLockActive ||
            !this.eugeneOutroChapterId) {
            return false;
        }
        const cur = this.chapters[this.activeChapterIdx];
        if (!cur || cur.id !== this.eugeneOutroChapterId)
            return false;
        if (performance.now() - this.eugeneEnteredAt >= 10000) {
            this.eugeneDownLockActive = false;
            return false;
        }
        // Не застреваем на полпути между Life is Strange и Eugene: блокируем прокрутку вниз ровно от верхней границы Шага 1
        if (this.eugeneTextStepEl && this.panel.scrollTop < this.eugeneTextStepTop - 16) {
            return false;
        }
        return this.eugeneOutroProgress < 0.35;
    }
    notifyManualDownScroll() {
        // Инерция/колесо, которыми пользователь только ДОЕХАЛ до Eugene, не должны отменять автоперелистывание:
        // отмена возможна лишь когда он уже стоит на текстовом шаге (или ниже) и сам крутит дальше вниз.
        if (this.eugeneTextStepEl && this.panel.scrollTop < this.eugeneTextStepTop - 16)
            return;
        if (this.eugeneAutoAdvanceTimer !== 0) {
            window.clearTimeout(this.eugeneAutoAdvanceTimer);
            this.eugeneAutoAdvanceTimer = 0;
        }
        if (this.eugeneEnteredAt > 0) {
            this.eugeneAutoAdvanceCancelled = true;
        }
    }
    enterEugeneGate() {
        if (this.disposed || !this.active || prefersReducedMotion() || !this.eugeneOutroChapterId) {
            return;
        }
        if (this.eugeneOutroProgress >= 0.25)
            return;
        this.resetEugeneGate();
        this.eugeneEnteredAt = performance.now();
        this.eugeneDownLockActive = true;
        this.eugeneAutoAdvanceCancelled = false;
        this.eugeneLockReleaseTimer = window.setTimeout(() => {
            this.eugeneLockReleaseTimer = 0;
            this.eugeneDownLockActive = false;
        }, 10000);
        // Если текст уже был полностью напечатан ранее (повторный заход) — всё равно выдерживаем минимум 10с от входа
        const chapterTypers = this.eugeneTypers.filter((t) => t.chapterId === this.eugeneOutroChapterId);
        if (chapterTypers.length > 0 && chapterTypers.every((t) => t.isCompleted())) {
            this.onEugeneTypingCompleted();
        }
    }
    resetEugeneGate() {
        window.clearTimeout(this.eugeneLockReleaseTimer);
        this.eugeneLockReleaseTimer = 0;
        window.clearTimeout(this.eugeneAutoAdvanceTimer);
        this.eugeneAutoAdvanceTimer = 0;
        this.eugeneDownLockActive = false;
        this.eugeneEnteredAt = 0;
        this.eugeneTypingDoneAt = 0;
        this.eugeneAutoAdvanceCancelled = false;
    }
    onEugeneTyperFinished(chapterId) {
        if (chapterId !== this.eugeneOutroChapterId)
            return;
        const chapterTypers = this.eugeneTypers.filter((t) => t.chapterId === chapterId);
        if (chapterTypers.length === 0 || !chapterTypers.every((t) => t.isCompleted()))
            return;
        this.onEugeneTypingCompleted();
    }
    onEugeneTypingCompleted() {
        if (this.disposed ||
            !this.active ||
            prefersReducedMotion() ||
            this.eugeneAutoAdvanceCancelled ||
            this.eugeneEnteredAt <= 0 ||
            this.eugeneOutroProgress >= 0.25) {
            return;
        }
        if (this.eugeneTypingDoneAt > 0)
            return;
        this.eugeneTypingDoneAt = performance.now();
        const elapsedSinceEnter = this.eugeneTypingDoneAt - this.eugeneEnteredAt;
        const delayMs = Math.max(2000, 10000 - elapsedSinceEnter);
        window.clearTimeout(this.eugeneAutoAdvanceTimer);
        this.eugeneAutoAdvanceTimer = window.setTimeout(() => {
            this.eugeneAutoAdvanceTimer = 0;
            this.triggerEugeneAutoAdvanceToOutro();
        }, Math.round(delayMs));
    }
    triggerEugeneAutoAdvanceToOutro() {
        if (this.disposed ||
            !this.active ||
            prefersReducedMotion() ||
            this.eugeneAutoAdvanceCancelled ||
            !this.eugeneOutroStepEl) {
            return;
        }
        // Опираемся на реальную позицию скролла, а не на activeChapterIdx (он может запаздывать на сдвоенной главе)
        if (this.panel.scrollTop < this.eugeneTextStepTop - 40)
            return;
        if (this.eugeneOutroProgress >= 0.25)
            return;
        // Идёт доводка/касание пальцем — не теряем автопереход, а мягко повторяем чуть позже
        if (this.smoothGlideRafId !== 0 || this.panelTouchActive) {
            window.clearTimeout(this.eugeneAutoAdvanceTimer);
            this.eugeneAutoAdvanceTimer = window.setTimeout(() => {
                this.eugeneAutoAdvanceTimer = 0;
                this.triggerEugeneAutoAdvanceToOutro();
            }, 400);
            return;
        }
        this.eugeneDownLockActive = false;
        window.clearTimeout(this.eugeneLockReleaseTimer);
        this.eugeneLockReleaseTimer = 0;
        const targetTop = getOffsetTopInPanel(this.eugeneOutroStepEl, this.panel);
        this.smoothScrollPanelTo(targetTop, 1050);
    }
    // ───────────────────────────── мягкий «магнит» и плавная доводка (ease-out-expo) ─────────────────────────────
    cancelSmoothGlide() {
        window.clearTimeout(this.softSnapTimer);
        this.softSnapTimer = 0;
        if (this.smoothGlideRafId !== 0) {
            cancelAnimationFrame(this.smoothGlideRafId);
            this.smoothGlideRafId = 0;
        }
        this.panel.classList.remove('is-smooth-gliding');
    }
    smoothScrollPanelTo(targetTop, durationMs = 900) {
        this.cancelSmoothGlide();
        const maxScroll = Math.max(0, this.panel.scrollHeight - this.panel.clientHeight);
        const goal = Math.max(0, Math.min(maxScroll, Math.round(targetTop)));
        const start = this.panel.scrollTop;
        const delta = goal - start;
        if (Math.abs(delta) < 2)
            return;
        if (prefersReducedMotion()) {
            this.panel.scrollTop = goal;
            return;
        }
        this.panel.classList.add('is-smooth-gliding');
        const t0 = performance.now();
        const dur = Math.max(240, durationMs);
        // Кривая, близкая к cubic-bezier(0.16, 1, 0.3, 1): плавный мягкий подъезд без рывка
        const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -9.2 * x));
        const normMax = 1 - Math.pow(2, -9.2);
        const step = (now) => {
            this.smoothGlideRafId = 0;
            if (this.disposed || !this.active) {
                this.panel.classList.remove('is-smooth-gliding');
                return;
            }
            const p = Math.min(1, (now - t0) / dur);
            const eased = p >= 1 ? 1 : easeOutExpo(p) / normMax;
            this.panel.scrollTop = start + delta * eased;
            if (p < 1) {
                this.smoothGlideRafId = requestAnimationFrame(step);
            }
            else {
                this.panel.scrollTop = goal;
                this.panel.classList.remove('is-smooth-gliding');
            }
        };
        this.smoothGlideRafId = requestAnimationFrame(step);
    }
    scheduleSoftSnap(delayMs = 220) {
        window.clearTimeout(this.softSnapTimer);
        if (!this.active ||
            this.disposed ||
            this.scrollingToTop ||
            this.panelTouchActive ||
            this.smoothGlideRafId !== 0 ||
            prefersReducedMotion()) {
            return;
        }
        this.softSnapTimer = window.setTimeout(() => {
            this.softSnapTimer = 0;
            this.runSoftSnap();
        }, delayMs);
    }
    runSoftSnap() {
        if (!this.active ||
            this.disposed ||
            this.scrollingToTop ||
            this.panelTouchActive ||
            this.smoothGlideRafId !== 0 ||
            prefersReducedMotion()) {
            return;
        }
        const viewH = this.panel.clientHeight;
        if (viewH <= 0)
            return;
        const top = this.panel.scrollTop;
        // Не тянем назад, если пользователь спокойно читает внутри высокого поста (> 100svh)
        for (let i = 0; i < this.chapterEls.length; i++) {
            const node = this.chapterEls[i];
            if (!node || !node.classList.contains('is-tall'))
                continue;
            if (node.classList.contains('me-chapter--eugene-duo'))
                continue;
            const chTop = this.chapterTops[i] ?? 0;
            const chBottom = chTop + node.offsetHeight;
            if (top > chTop + 14 && top < chBottom - viewH - 14) {
                return;
            }
        }
        // Собираем якорные позиции всех постов (и обоих шагов Eugene Sagaz)
        const anchors = [];
        for (let i = 0; i < this.chapterEls.length; i++) {
            const node = this.chapterEls[i];
            if (!node)
                continue;
            if (node.classList.contains('me-chapter--eugene-duo')) {
                if (this.eugeneTextStepEl)
                    anchors.push(this.eugeneTextStepTop);
                if (this.eugeneOutroStepEl && !this.isDownScrollBlocked()) {
                    anchors.push(this.eugeneOutroStepTop);
                }
                continue;
            }
            const chTop = this.chapterTops[i] ?? 0;
            anchors.push(chTop);
            if (node.classList.contains('is-tall')) {
                anchors.push(Math.max(chTop, chTop + node.offsetHeight - viewH));
            }
        }
        let nearest = top;
        let bestDist = Infinity;
        for (const anchor of anchors) {
            const d = Math.abs(anchor - top);
            if (d < bestDist) {
                bestDist = d;
                nearest = anchor;
            }
        }
        // Высокий порог: при лёгком микродвижении не «выстреливаем» в соседа, мягко доводим только рядом с границей поста
        if (bestDist <= 4 || bestDist > viewH * 0.32)
            return;
        if (this.isDownScrollBlocked() && nearest > this.eugeneTextStepTop + 4)
            return;
        this.smoothScrollPanelTo(nearest, 880);
    }
    bindScroll() {
        this.panel.addEventListener('scroll', this.onPanelScroll, { passive: true });
        this.panel.addEventListener('scrollend', this.onPanelScrollEnd, { passive: true });
        this.panel.addEventListener('wheel', this.onPanelWheel, { passive: false });
        this.panel.addEventListener('touchstart', this.onPanelTouchStart, { passive: true });
        this.panel.addEventListener('touchmove', this.onPanelTouchMove, { passive: false });
        this.panel.addEventListener('touchend', this.onPanelTouchEnd, { passive: true });
        this.panel.addEventListener('touchcancel', this.onPanelTouchEnd, { passive: true });
    }
    onPanelWheel = (e) => {
        if (!this.active || this.disposed)
            return;
        this.cancelSmoothGlide();
        // Горизонтальный скролл/свайп #deck не трогаем
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX))
            return;
        if (e.deltaY > 0) {
            if (this.isDownScrollBlocked()) {
                e.preventDefault();
                return;
            }
            this.notifyManualDownScroll();
        }
    };
    onPanelTouchStart = (e) => {
        const t = e.touches[0];
        if (!t)
            return;
        this.panelTouchActive = true;
        this.panelTouchStartX = t.clientX;
        this.panelTouchStartY = t.clientY;
        this.cancelSmoothGlide();
    };
    onPanelTouchMove = (e) => {
        if (!this.active || this.disposed)
            return;
        const t = e.touches[0];
        if (!t)
            return;
        const dx = t.clientX - this.panelTouchStartX;
        // Свайп пальцем вверх = прокрутка ленты вниз (dy > 0)
        const dy = this.panelTouchStartY - t.clientY;
        if (dy > 6 && Math.abs(dy) > Math.abs(dx) * 1.15) {
            if (this.isDownScrollBlocked()) {
                e.preventDefault();
                return;
            }
            this.notifyManualDownScroll();
        }
    };
    onPanelTouchEnd = () => {
        this.panelTouchActive = false;
        this.scheduleSoftSnap(220);
    };
    onPanelScroll = () => {
        if (this.active) {
            // Страховка на случай перетаскивания ползунка или инерции с предыдущей главы во время 10с блокировки Eugene
            if (this.isDownScrollBlocked() &&
                this.eugeneTextStepEl &&
                this.panel.scrollTop > this.eugeneTextStepTop + 2) {
                this.panel.scrollTop = this.eugeneTextStepTop;
            }
            this.media3d.notifyScroll();
            this.scheduleScrollSettleCheck();
            if (this.smoothGlideRafId === 0 && !this.panelTouchActive) {
                this.scheduleSoftSnap(220);
            }
        }
        this.scheduleScrollSync();
    };
    onPanelScrollEnd = () => {
        if (!this.active || this.disposed)
            return;
        this.updateScrollDerivedState();
        this.reconcileChapterAudio();
        if (this.smoothGlideRafId === 0 && !this.panelTouchActive) {
            this.scheduleSoftSnap(140);
        }
        // Повторная страховка через 280мс на случай, если в момент scrollend ещё доигрывал debounce или кроссфейд
        this.scheduleScrollSettleCheck(280);
    };
    scheduleScrollSync() {
        if (this.scrollRafId !== 0 || this.disposed)
            return;
        this.scrollRafId = requestAnimationFrame(() => {
            this.scrollRafId = 0;
            this.updateScrollDerivedState();
        });
    }
    updateScrollDerivedState() {
        const top = this.panel.scrollTop;
        const viewH = Math.max(1, this.panel.clientHeight);
        const maxScroll = Math.max(1, this.panel.scrollHeight - viewH);
        this.scrollProgress = Math.max(0, Math.min(1, top / maxScroll));
        const now = performance.now();
        const dtSec = Math.max(0.012, (now - this.lastScrollMs) / 1000);
        const velPx = (top - this.lastScrollTop) / dtSec;
        this.lastScrollTop = top;
        this.lastScrollMs = now;
        if (this.active && Math.abs(velPx) > 16) {
            this.kinetic.notifyScroll(velPx);
        }
        const firstChapterTop = this.chapterTops[1] ?? viewH * 0.85;
        const pastIntro = top > Math.max(120, firstChapterTop - viewH * 0.45);
        this.hudEl.classList.toggle('is-visible', this.active && pastIntro);
        this.pickActiveKineticZone();
        this.updateEugeneOutroTransition(top);
        // Плавный скролл вниз с Undertale: срываем сердечко ещё до того, как заголовок уедет под верхнюю шапку
        const activeCh = this.chapters[this.activeChapterIdx];
        if (activeCh &&
            activeCh.headerEffect === 'undertale' &&
            this.active &&
            !this.scrollingToTop) {
            const utEl = this.chapterEls[this.activeChapterIdx];
            const utTop = this.chapterTops[this.activeChapterIdx] ?? 0;
            const utExtra = Math.max(0, (utEl?.offsetHeight ?? viewH) - viewH);
            const utScrollPast = top - (utTop + utExtra);
            if (!this.utHeartShattered.has(activeCh.id) && velPx > 24 && utScrollPast > viewH * 0.24) {
                this.triggerUndertaleHeartShatter(activeCh.id);
            }
            else if (this.utHeartShattered.has(activeCh.id) &&
                this.activeHeartShatter === null &&
                utScrollPast < viewH * 0.08) {
                // Пользователь передумал и вернулся обратно к покою на Undertale — проявляем целое сердечко
                this.restoreUndertaleHeart(activeCh.id);
            }
        }
        this.syncActiveChapterFromViewport();
    }
    // ───────────────────────────── атмосфера & HUD ─────────────────────────────
    syncActiveChapterVisuals() {
        const ch = this.chapters[this.activeChapterIdx] ?? this.chapters[0];
        if (!ch)
            return;
        this.syncGlslAttribute();
        this.applyChapterAtmosphere(ch);
    }
    applyChapterAtmosphere(ch) {
        const showSideBMood = this.active && ch.side === 'B';
        if (!showSideBMood) {
            this.resetGlobalMood();
            return;
        }
        const tint = ch.tint;
        const primary = this.isDark ? (tint?.dark ?? 'transparent') : (tint?.light ?? 'transparent');
        const secondary = this.isDark
            ? (tint?.darkSecondary ?? tint?.dark ?? 'transparent')
            : (tint?.lightSecondary ?? tint?.light ?? 'transparent');
        const accent = this.isDark ? (tint?.accentDark ?? '#7c8cff') : (tint?.accentLight ?? '#3949ab');
        this.scrimEl.style.setProperty('--me-mood-primary', primary);
        this.scrimEl.style.setProperty('--me-mood-secondary', secondary);
        this.scrimEl.style.setProperty('--me-mood-accent', accent);
        this.scrimEl.classList.add('is-side-b');
        document.documentElement.dataset.meSide = 'B';
        document.documentElement.dataset.meChapter = ch.id;
        document.documentElement.style.setProperty('--me-active-accent', accent);
    }
    resetGlobalMood() {
        this.scrimEl.classList.remove('is-side-b');
        delete document.documentElement.dataset.meSide;
        delete document.documentElement.dataset.meChapter;
        document.documentElement.style.removeProperty('--me-active-accent');
    }
    getEffectiveOptics() {
        if (this.glslManualOverride)
            return this.glslMode;
        const ch = this.chapters[this.activeChapterIdx] ?? this.chapters[0];
        return ch?.optics ?? 'off';
    }
    syncGlslAttribute() {
        this.panel.dataset.meOptics = this.getEffectiveOptics();
    }
    syncHudLabels() {
        const ru = this.locale === 'ru';
        const label = ru ? 'Наверх' : 'Back to top';
        this.hudTopBtn.setAttribute('aria-label', label);
        this.hudTopBtn.title = label;
    }
    dispatchStateEvent(name) {
        this.panel.dispatchEvent(new CustomEvent(name, {
            bubbles: true,
            detail: this.getState(),
        }));
    }
}
//# sourceMappingURL=aboutMe.js.map