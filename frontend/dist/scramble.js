const DEFAULT_HERO_CHARS = '!-_\\/[]{}—=+*^?#';
const UPPER_WAVE_GLYPHS = 'ABCDEFGHKNPRSTUVXYZ0123456789/#';
const UPPER_NARROW_GLYPHS = 'IJLT1/';
const UPPER_WIDE_GLYPHS = 'MWOQ0#';
const LOWER_WAVE_GLYPHS = 'acdeghknpqsuvxyz023456789';
const LOWER_NARROW_GLYPHS = 'iljfrt1/';
const LOWER_WIDE_GLYPHS = 'mw0#';
const CYR_UPPER_GLYPHS = 'АБВГДЕКНОПРСТУХЦЧ0123456789';
const CYR_LOWER_GLYPHS = 'абвгдекнопрстухцч0123456789';
function prefersReducedMotion() {
    return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
}
function isStaticChar(ch) {
    return /[\s·.,:;—–\-!?«»"“”()[\]/|+*]/.test(ch);
}
function pickGlyphPool(ch, custom) {
    if (custom)
        return custom;
    const code = ch.charCodeAt(0);
    if (code >= 0x0410 && code <= 0x042f)
        return CYR_UPPER_GLYPHS;
    if (code >= 0x0430 && code <= 0x044f)
        return CYR_LOWER_GLYPHS;
    if (ch >= 'a' && ch <= 'z') {
        if (ch === 'i' || ch === 'l' || ch === 'j' || ch === 'f' || ch === 'r' || ch === 't') {
            return LOWER_NARROW_GLYPHS;
        }
        if (ch === 'm' || ch === 'w') {
            return LOWER_WIDE_GLYPHS;
        }
        return LOWER_WAVE_GLYPHS;
    }
    if (ch === 'I' || ch === 'J' || ch === 'L' || ch === '1') {
        return UPPER_NARROW_GLYPHS;
    }
    if (ch === 'M' || ch === 'W') {
        return UPPER_WIDE_GLYPHS;
    }
    return UPPER_WAVE_GLYPHS;
}
export class TextScramble {
    el;
    chars = DEFAULT_HERO_CHARS;
    queue = [];
    rafId = 0;
    startTime = 0;
    resolve;
    // Состояние волнового режима слева направо (0 layout shift, 2–3 активных символа)
    activeTarget = '';
    waveTarget = '';
    waveDurationMs = 620;
    waveFrontier = 3;
    waveCustomGlyphs;
    waveLastTick = 0;
    waveCache = [];
    constructor(el) {
        this.el = el;
        // Фиксируем чистый исходный текст в dataset.original, если он ещё не задан
        if (!this.el.dataset.original) {
            const init = this.el.dataset.value ?? this.el.textContent ?? '';
            if (init)
                this.el.dataset.original = init;
        }
        this.update = this.update.bind(this);
        this.updateWave = this.updateWave.bind(this);
    }
    get isRunning() {
        return this.rafId !== 0;
    }
    getKineticCharSpans() {
        const spans = this.el.querySelectorAll('.me-k-char');
        return spans.length > 0 ? Array.from(spans) : null;
    }
    writeCleanText(text) {
        const kSpans = this.getKineticCharSpans();
        if (kSpans) {
            const chars = Array.from(text);
            let charIdx = 0;
            for (const sp of kSpans) {
                while (charIdx < chars.length && chars[charIdx] === ' ')
                    charIdx++;
                sp.textContent = chars[charIdx] ?? '';
                sp.classList.remove('d-glitch');
                charIdx++;
            }
            return;
        }
        this.el.textContent = text;
    }
    cancel(restoreTarget = false) {
        const wasRunning = this.rafId !== 0;
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
        const clean = this.el.dataset.original || this.activeTarget || this.waveTarget;
        if (restoreTarget && (wasRunning || clean)) {
            if (clean)
                this.writeCleanText(clean);
        }
        this.resolve?.();
        this.resolve = undefined;
    }
    setText(newText) {
        this.el.dataset.original = newText;
        this.activeTarget = newText;
        this.waveTarget = newText;
        if (prefersReducedMotion()) {
            this.cancel(false);
            this.writeCleanText(newText);
            return Promise.resolve();
        }
        // Никогда не берём мусор из текущей середины скрамбла — для старта читаем чистый текст
        const oldText = this.rafId !== 0 ? newText : (this.el.textContent ?? newText);
        const length = Math.max(oldText.length, newText.length);
        this.cancel(false);
        const kSpans = this.getKineticCharSpans();
        if (kSpans) {
            return this.runWave(newText, { durationMs: 560, frontierSize: 3 });
        }
        const promise = new Promise((res) => {
            this.resolve = res;
        });
        this.queue = [];
        for (let i = 0; i < length; i++) {
            const from = oldText.charAt(i);
            const to = newText.charAt(i);
            const start = Math.random() * 0.28;
            const end = start + 0.18 + Math.random() * 0.32;
            this.queue.push({ from, to, start, end, char: '' });
        }
        this.startTime = performance.now();
        this.update();
        return promise;
    }
    /**
     * Тактильная читаемая волна слева направо (~550–720 мс):
     * одновременно перебираются 2–3 крайних символа с подбором глифов по регистру,
     * пробелы и пунктуация остаются стабильными, при prefers-reduced-motion текст ставится мгновенно.
     * Всегда хранит и восстанавливает чистую целевую строку из dataset.original (без чтения textContent).
     */
    runWave(targetText, options) {
        const nextText = targetText ?? this.el.dataset.value ?? this.el.dataset.original ?? '';
        this.el.dataset.original = nextText;
        this.activeTarget = nextText;
        if (options?.skipIfRunning && this.rafId !== 0 && nextText === this.waveTarget) {
            return Promise.resolve();
        }
        this.cancel(false);
        if (prefersReducedMotion() || nextText.length === 0) {
            this.waveTarget = nextText;
            this.writeCleanText(nextText);
            return Promise.resolve();
        }
        this.waveTarget = nextText;
        this.waveDurationMs = Math.max(180, options?.durationMs ?? 620);
        this.waveFrontier = Math.max(1, Math.min(4, options?.frontierSize ?? 3));
        this.waveCustomGlyphs = options?.glyphs;
        this.waveCache = Array.from(nextText);
        this.waveLastTick = 0;
        this.startTime = performance.now();
        const promise = new Promise((res) => {
            this.resolve = res;
        });
        this.updateWave();
        return promise;
    }
    update() {
        const elapsed = (performance.now() - this.startTime) / 1000;
        const fragment = document.createDocumentFragment();
        let complete = 0;
        for (const item of this.queue) {
            if (elapsed >= item.end) {
                complete++;
                fragment.appendChild(document.createTextNode(item.to));
            }
            else if (elapsed >= item.start) {
                if (!item.char || Math.random() < 0.25) {
                    item.char = this.randomChar(this.chars);
                }
                const span = document.createElement('span');
                span.className = 'd-glitch';
                span.textContent = item.char;
                fragment.appendChild(span);
            }
            else {
                fragment.appendChild(document.createTextNode(item.from));
            }
        }
        this.el.replaceChildren(fragment);
        if (complete === this.queue.length) {
            this.rafId = 0;
            this.resolve?.();
            this.resolve = undefined;
        }
        else {
            this.rafId = requestAnimationFrame(this.update);
        }
    }
    updateWave() {
        const now = performance.now();
        const t = Math.min(1, (now - this.startTime) / this.waveDurationMs);
        const len = this.waveTarget.length;
        if (t >= 1) {
            this.writeCleanText(this.waveTarget);
            this.rafId = 0;
            this.resolve?.();
            this.resolve = undefined;
            return;
        }
        // Частота смены глифов ~22 Гц (44 мс) — каждый шаг чётко читается глазом
        const shouldRefreshGlyphs = now - this.waveLastTick >= 44;
        if (shouldRefreshGlyphs) {
            this.waveLastTick = now;
        }
        // Позиция фронта волны слева направо: [0 .. len + frontier]
        const head = Math.floor(t * (len + this.waveFrontier));
        const settled = Math.max(0, head - this.waveFrontier);
        const frontierEnd = Math.min(len, head);
        // Если буквы уже обёрнуты в кинетические <span class="me-k-char">, меняем их содержимое, не ломая DOM
        const kSpans = this.getKineticCharSpans();
        if (kSpans) {
            let spanIdx = 0;
            for (let i = 0; i < len && spanIdx < kSpans.length; i++) {
                const ch = this.waveTarget.charAt(i);
                if (ch === ' ')
                    continue;
                const sp = kSpans[spanIdx++];
                if (i >= settled && i < frontierEnd && !isStaticChar(ch)) {
                    if (shouldRefreshGlyphs || !this.waveCache[i] || this.waveCache[i] === ch) {
                        const pool = pickGlyphPool(ch, this.waveCustomGlyphs);
                        this.waveCache[i] = this.randomChar(pool);
                    }
                    sp.textContent = this.waveCache[i] ?? ch;
                    sp.classList.add('d-glitch');
                }
                else {
                    sp.textContent = ch;
                    sp.classList.remove('d-glitch');
                }
            }
            this.rafId = requestAnimationFrame(this.updateWave);
            return;
        }
        const fragment = document.createDocumentFragment();
        if (settled > 0) {
            fragment.appendChild(document.createTextNode(this.waveTarget.slice(0, settled)));
        }
        for (let i = settled; i < frontierEnd; i++) {
            const ch = this.waveTarget.charAt(i);
            if (isStaticChar(ch)) {
                fragment.appendChild(document.createTextNode(ch));
                continue;
            }
            if (shouldRefreshGlyphs || !this.waveCache[i] || this.waveCache[i] === ch) {
                const pool = pickGlyphPool(ch, this.waveCustomGlyphs);
                this.waveCache[i] = this.randomChar(pool);
            }
            const span = document.createElement('span');
            span.className = 'd-glitch';
            span.textContent = this.waveCache[i] ?? ch;
            fragment.appendChild(span);
        }
        if (frontierEnd < len) {
            fragment.appendChild(document.createTextNode(this.waveTarget.slice(frontierEnd)));
        }
        this.el.replaceChildren(fragment);
        this.rafId = requestAnimationFrame(this.updateWave);
    }
    randomChar(pool) {
        const idx = Math.floor(Math.random() * pool.length);
        return pool.charAt(idx);
    }
}
//# sourceMappingURL=scramble.js.map