function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}
function prefersReducedMotion() {
    return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
}
/** Создаёт <span>-разбивку текста по символам, сохраняя слова (nowrap на слове), пробелы и aria-label. */
export function buildCharSpans(container, text, charClass = 'me-k-char') {
    container.setAttribute('aria-label', text);
    const frag = document.createDocumentFragment();
    const spans = [];
    const tokens = text.split(/(\s+)/);
    for (const token of tokens) {
        if (!token)
            continue;
        if (/^\s+$/.test(token)) {
            const space = document.createElement('span');
            space.className = 'me-k-space';
            space.setAttribute('aria-hidden', 'true');
            space.textContent = '\u00A0';
            frag.appendChild(space);
            continue;
        }
        const word = document.createElement('span');
        word.className = 'me-k-word';
        word.setAttribute('aria-hidden', 'true');
        for (const ch of Array.from(token)) {
            const sp = document.createElement('span');
            sp.className = charClass;
            sp.textContent = ch;
            word.appendChild(sp);
            spans.push(sp);
        }
        frag.appendChild(word);
    }
    container.replaceChildren(frag);
    return spans;
}
function measureCharBoxes(root, spans) {
    const rootRect = root.getBoundingClientRect();
    const out = [];
    for (const el of spans) {
        const prev = el.style.transform;
        el.style.transform = 'none';
        const r = el.getBoundingClientRect();
        el.style.transform = prev;
        out.push({
            el,
            baseX: r.left - rootRect.left + r.width * 0.5,
            baseY: r.top - rootRect.top + r.height * 0.5,
            w: Math.max(8, r.width),
            h: Math.max(16, r.height),
        });
    }
    return out;
}
function getChromaColors(isDark) {
    return isDark
        ? { cyan: 'rgba(64, 224, 255, 0.58)', red: 'rgba(255, 76, 118, 0.54)' }
        : { cyan: 'rgba(0, 146, 212, 0.44)', red: 'rgba(222, 42, 74, 0.4)' };
}
function applyHeadingScrollStyle(el, stretch, velSign, isDark, _baseWght = 820) {
    // Используем строго GPU transform вместо font-variation-settings на скролле:
    // ноль перевёрстки строк, ноль перерастеризации глифов и ноль синхронных reflow при скролле.
    if (stretch <= 0.004) {
        if (el.style.transform)
            el.style.transform = '';
        if (el.style.textShadow)
            el.style.textShadow = '';
        return;
    }
    const sxScale = 1 + stretch * 0.045;
    const syScale = 1 + stretch * 0.085;
    const skewY = clamp(velSign >= 0 ? -stretch * 1.4 : stretch * 1.4, -1.6, 1.6);
    const chroma = stretch * 2.1;
    const { cyan, red } = getChromaColors(isDark);
    const cx = velSign >= 0 ? chroma : -chroma;
    el.style.transform = `scale3d(${sxScale.toFixed(4)}, ${syScale.toFixed(4)}, 1) skewY(${skewY.toFixed(2)}deg)`;
    el.style.textShadow =
        chroma > 0.14
            ? `${(-cx).toFixed(2)}px ${(stretch * 0.5).toFixed(2)}px 0 ${cyan}, ${cx.toFixed(2)}px ${(-stretch * 0.5).toFixed(2)}px 0 ${red}`
            : '';
}
// ───────────────────────────── 1. Detroit: Become Human — чистый заголовок + общая физика скролла ─────────────────────────────
export class DetroitZone {
    id;
    rootEl;
    headingEl;
    isDark;
    constructor(rootEl, headingEl, isDark, zoneId = 'detroit') {
        this.id = zoneId;
        this.rootEl = rootEl;
        this.headingEl = headingEl;
        this.isDark = isDark;
    }
    setTheme(isDark) {
        this.isDark = isDark;
    }
    measure() {
        /* Заголовок цельный, без посимвольных замеров */
    }
    onEnter() {
        /* Вращение и перелив CyberLife LED живут на чистом CSS под IntersectionObserver */
    }
    onLeave() {
        applyHeadingScrollStyle(this.headingEl, 0, 0, this.isDark, 820);
    }
    update(_dt, scrollVel, scrollStretch) {
        if (prefersReducedMotion())
            return false;
        applyHeadingScrollStyle(this.headingEl, scrollStretch, scrollVel, this.isDark, 820);
        return scrollStretch > 0.005;
    }
    dispose() {
        /* nothing to clean up */
    }
}
export class PortalZone {
    id;
    rootEl;
    boxEl;
    headingEl;
    wake;
    letters;
    isDark;
    boxHeight = 110;
    lastScrollKickMs = 0;
    blueFlash = 0;
    orangeFlash = 0;
    constructor(rootEl, boxEl, headingEl, text, isDark, wake, zoneId = 'portal2') {
        this.id = zoneId;
        this.rootEl = rootEl;
        this.boxEl = boxEl;
        this.headingEl = headingEl;
        this.isDark = isDark;
        this.wake = wake;
        const spans = buildCharSpans(headingEl, text);
        this.letters = spans.map((el) => ({
            el,
            y: 0,
            vy: 0,
            phase: 'idle',
            cooldownUntil: 0,
        }));
        this.letters.forEach((item) => {
            item.el.addEventListener('pointerenter', (e) => {
                if (e.pointerType !== 'mouse')
                    return;
                this.dropLetter(item);
            });
            item.el.addEventListener('pointerdown', (e) => {
                e.stopPropagation();
                this.dropLetter(item);
            });
        });
        this.measure();
    }
    dropLetter(item) {
        if (prefersReducedMotion())
            return;
        const now = performance.now();
        if (item.phase !== 'idle' || now < item.cooldownUntil)
            return;
        item.phase = 'falling';
        item.vy = 115 + Math.random() * 65;
        this.wake();
    }
    setTheme(isDark) {
        this.isDark = isDark;
    }
    measure() {
        this.boxHeight = Math.max(84, this.boxEl.clientHeight);
    }
    onEnter() {
        this.measure();
    }
    onLeave() {
        for (const item of this.letters) {
            item.phase = 'idle';
            item.y = 0;
            item.vy = 0;
            item.el.style.transform = '';
        }
        this.blueFlash = 0;
        this.orangeFlash = 0;
        this.boxEl.style.setProperty('--portal-blue-glow', '0');
        this.boxEl.style.setProperty('--portal-orange-glow', '0');
    }
    update(dt, scrollVel, scrollStretch, now) {
        if (prefersReducedMotion())
            return false;
        applyHeadingScrollStyle(this.headingEl, scrollStretch, scrollVel, this.isDark, 840);
        // Сильный скролл-импульс может «сорвать» 1–2 буквы в петлю порталов
        if (Math.abs(scrollVel) > 1250 && now - this.lastScrollKickMs > 340) {
            this.lastScrollKickMs = now;
            const idle = this.letters.filter((l) => l.phase === 'idle' && now >= l.cooldownUntil);
            if (idle.length > 0) {
                const pick = idle[Math.floor(Math.random() * idle.length)];
                this.dropLetter(pick);
            }
        }
        const wrapDist = this.boxHeight * 0.72 + 24;
        let activeCount = 0;
        for (const item of this.letters) {
            if (item.phase === 'falling') {
                activeCount++;
                item.vy += 2250 * dt;
                item.y += item.vy * dt;
                if (item.y >= wrapDist) {
                    // Провал за нижний синий край → мгновенный вылет сверху из оранжевого
                    item.y = -wrapDist;
                    item.vy = Math.min(item.vy * 0.62, 620);
                    item.phase = 'reentering';
                    this.blueFlash = 1;
                    this.orangeFlash = 1;
                }
                const sy = 1 + clamp(item.vy / 2400, 0, 0.22);
                const sx = 1 / Math.sqrt(sy);
                item.el.style.transform = `translate3d(0, ${item.y.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
            }
            else if (item.phase === 'reentering') {
                activeCount++;
                const stiffness = 230;
                const damping = 18;
                const acc = (0 - item.y) * stiffness - item.vy * damping;
                item.vy += acc * dt;
                item.y += item.vy * dt;
                if (Math.abs(item.y) < 0.35 && Math.abs(item.vy) < 4) {
                    item.y = 0;
                    item.vy = 0;
                    item.phase = 'idle';
                    item.cooldownUntil = now + 260;
                    item.el.style.transform = '';
                }
                else {
                    const squash = clamp(-item.vy / 2600, -0.14, 0.14);
                    const sy = 1 + Math.abs(squash);
                    const sx = 1 / Math.sqrt(sy);
                    item.el.style.transform = `translate3d(0, ${item.y.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
                }
            }
        }
        if (this.blueFlash > 0.005 || this.orangeFlash > 0.005) {
            this.blueFlash *= Math.exp(-7 * dt);
            this.orangeFlash *= Math.exp(-5.5 * dt);
            if (this.blueFlash < 0.005)
                this.blueFlash = 0;
            if (this.orangeFlash < 0.005)
                this.orangeFlash = 0;
            this.boxEl.style.setProperty('--portal-blue-glow', this.blueFlash.toFixed(3));
            this.boxEl.style.setProperty('--portal-orange-glow', this.orangeFlash.toFixed(3));
            activeCount++;
        }
        return activeCount > 0 || scrollStretch > 0.005;
    }
    dispose() {
        /* обработчики чистятся вместе с DOM при удалении */
    }
}
export class UndertaleZone {
    id;
    rootEl;
    stageEl;
    headingEl;
    heartEl;
    quoteEl;
    fullQuoteText;
    wake;
    letters = [];
    spans = [];
    isDark;
    stageRect = null;
    restHeartX = 24;
    restHeartY = 24;
    heartX = 24;
    heartY = 24;
    targetHeartX = 24;
    targetHeartY = 24;
    pointerInside = false;
    // Одноразовая живая печать заголовка и цитаты "* ..."
    typedStarted = false;
    typedTitleCount = 0;
    typedQuoteCount = 0;
    nextTypeMs = 0;
    typingDone = false;
    constructor(rootEl, stageEl, headingEl, heartEl, quoteEl, titleText, quoteText, isDark, wake, zoneId = 'undertale') {
        this.id = zoneId;
        this.rootEl = rootEl;
        this.stageEl = stageEl;
        this.headingEl = headingEl;
        this.heartEl = heartEl;
        this.quoteEl = quoteEl;
        this.fullQuoteText = quoteText;
        this.isDark = isDark;
        this.wake = wake;
        this.spans = buildCharSpans(headingEl, titleText);
        this.letters = this.spans.map((el) => ({
            el,
            baseX: 0,
            baseY: 0,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
        }));
        if (prefersReducedMotion()) {
            this.typingDone = true;
            this.typedTitleCount = this.letters.length;
            this.typedQuoteCount = this.fullQuoteText.length;
        }
        else {
            for (const l of this.letters)
                l.el.style.opacity = '0';
            if (this.quoteEl)
                this.quoteEl.textContent = '';
        }
        this.stageEl.addEventListener('pointerenter', this.onPointerEnter);
        this.stageEl.addEventListener('pointermove', this.onPointerMove);
        this.stageEl.addEventListener('pointerleave', this.onPointerLeave);
        this.measure();
    }
    onPointerEnter = (e) => {
        if (prefersReducedMotion())
            return;
        this.stageRect = this.stageEl.getBoundingClientRect();
        this.pointerInside = true;
        this.targetHeartX = e.clientX - this.stageRect.left;
        this.targetHeartY = e.clientY - this.stageRect.top;
        this.heartEl.classList.add('is-tracking');
        this.wake();
    };
    onPointerMove = (e) => {
        if (prefersReducedMotion())
            return;
        const rect = this.stageRect ?? this.stageEl.getBoundingClientRect();
        this.stageRect = rect;
        this.pointerInside = true;
        this.targetHeartX = clamp(e.clientX - rect.left, 10, Math.max(10, rect.width - 10));
        this.targetHeartY = clamp(e.clientY - rect.top, 10, Math.max(10, rect.height - 10));
        this.wake();
    };
    onPointerLeave = () => {
        this.pointerInside = false;
        this.targetHeartX = this.restHeartX;
        this.targetHeartY = this.restHeartY;
        this.heartEl.classList.remove('is-tracking');
        this.wake();
    };
    setTheme(isDark) {
        this.isDark = isDark;
    }
    measure() {
        const rect = this.stageEl.getBoundingClientRect();
        this.stageRect = rect;
        const boxes = measureCharBoxes(this.stageEl, this.spans);
        let maxRight = 40;
        let avgY = rect.height * 0.5;
        for (let i = 0; i < this.letters.length; i++) {
            const b = boxes[i];
            const l = this.letters[i];
            if (b) {
                l.baseX = b.baseX;
                l.baseY = b.baseY;
                maxRight = Math.max(maxRight, b.baseX + b.w * 0.5);
                avgY = b.baseY;
            }
        }
        this.restHeartX = Math.min(rect.width - 18, maxRight + 24);
        this.restHeartY = avgY;
        if (!this.pointerInside) {
            this.heartX = this.restHeartX;
            this.heartY = this.restHeartY;
            this.targetHeartX = this.restHeartX;
            this.targetHeartY = this.restHeartY;
            this.heartEl.style.transform = `translate3d(${this.heartX.toFixed(1)}px, ${this.heartY.toFixed(1)}px, 0) translate(-50%, -50%)`;
        }
    }
    onEnter() {
        this.measure();
        if (!this.typedStarted && !prefersReducedMotion()) {
            this.typedStarted = true;
            this.nextTypeMs = performance.now() + 90;
            this.wake();
        }
    }
    onLeave() {
        this.pointerInside = false;
        this.targetHeartX = this.restHeartX;
        this.targetHeartY = this.restHeartY;
        this.heartEl.classList.remove('is-tracking');
    }
    update(dt, scrollVel, scrollStretch, now) {
        if (prefersReducedMotion())
            return false;
        applyHeadingScrollStyle(this.headingEl, scrollStretch, scrollVel, this.isDark, 840);
        let busy = scrollStretch > 0.005;
        // 1) Живая посимвольная печать с выразительными микро-паузами и лёгкой дрожью
        if (this.typedStarted && !this.typingDone) {
            busy = true;
            if (now >= this.nextTypeMs) {
                if (this.typedTitleCount < this.letters.length) {
                    const cur = this.letters[this.typedTitleCount];
                    cur.el.style.opacity = '1';
                    this.typedTitleCount++;
                    this.nextTypeMs = now + 52 + Math.random() * 24;
                }
                else if (this.quoteEl && this.typedQuoteCount < this.fullQuoteText.length) {
                    this.typedQuoteCount++;
                    const ch = this.fullQuoteText.charAt(this.typedQuoteCount - 1);
                    this.quoteEl.textContent = this.fullQuoteText.slice(0, this.typedQuoteCount);
                    const isPauseChar = ch === ',' || ch === '.' || ch === '*' || ch === '—';
                    this.nextTypeMs = now + (isPauseChar ? 165 : 28 + Math.random() * 18);
                }
                else {
                    this.typingDone = true;
                }
            }
        }
        // 2) Плавное следование пиксельного сердечка
        const followRate = this.pointerInside ? 18 : 9;
        const fk = 1 - Math.exp(-followRate * dt);
        this.heartX += (this.targetHeartX - this.heartX) * fk;
        this.heartY += (this.targetHeartY - this.heartY) * fk;
        this.heartEl.style.transform = `translate3d(${this.heartX.toFixed(1)}px, ${this.heartY.toFixed(1)}px, 0) translate(-50%, -50%)`;
        if (Math.hypot(this.targetHeartX - this.heartX, this.targetHeartY - this.heartY) > 0.4) {
            busy = true;
        }
        // 3) Физическое отталкивание соседних букв от сердечка + пружинный возврат
        const radius = 98;
        const maxPush = 26;
        const stiffness = 210;
        const damping = 17;
        for (let i = 0; i < this.letters.length; i++) {
            const l = this.letters[i];
            let tx = 0;
            let ty = 0;
            if (this.pointerInside) {
                const dx = l.baseX - this.heartX;
                const dy = l.baseY - this.heartY;
                const dist = Math.hypot(dx, dy);
                if (dist < radius && dist > 0.01) {
                    const factor = 1 - dist / radius;
                    const push = factor * factor * maxPush;
                    tx = (dx / dist) * push;
                    ty = (dy / dist) * push;
                }
            }
            // Едва заметная дрожь на свежепропечатанных буквах во время набора
            if (!this.typingDone && i < this.typedTitleCount && i >= this.typedTitleCount - 2) {
                tx += (Math.random() - 0.5) * 1.6;
                ty += (Math.random() - 0.5) * 1.6;
            }
            const ax = (tx - l.x) * stiffness - l.vx * damping;
            const ay = (ty - l.y) * stiffness - l.vy * damping;
            l.vx += ax * dt;
            l.vy += ay * dt;
            l.x += l.vx * dt;
            l.y += l.vy * dt;
            if (Math.abs(l.x) > 0.12 || Math.abs(l.y) > 0.12 || Math.abs(l.vx) > 0.5 || Math.abs(l.vy) > 0.5) {
                busy = true;
                const rot = clamp(l.x * 0.25, -9, 9);
                l.el.style.transform = `translate3d(${l.x.toFixed(1)}px, ${l.y.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`;
            }
            else if (l.x !== 0 || l.y !== 0) {
                l.x = 0;
                l.y = 0;
                l.vx = 0;
                l.vy = 0;
                l.el.style.transform = '';
            }
        }
        return busy || this.pointerInside;
    }
    dispose() {
        this.stageEl.removeEventListener('pointerenter', this.onPointerEnter);
        this.stageEl.removeEventListener('pointermove', this.onPointerMove);
        this.stageEl.removeEventListener('pointerleave', this.onPointerLeave);
    }
}
export class LifeIsStrangeZone {
    id;
    rootEl;
    stageEl;
    headingEl;
    hintEl;
    spiral;
    wake;
    onRewindStart;
    onRewindStop;
    letters;
    isDark;
    holding = false;
    holdPointerId = -1;
    holdStartMs = 0;
    rewindT = 0; // 0 = рассыпано, 1 = собрано в идеальную строку
    locked = false;
    completedOnce = false;
    lockPulse = 0; // 1 -> 0 короткий импульс фиксации (1.08 -> 1.0)
    pathLen = 0;
    lastSpiralT = -1;
    driftPhase = 0;
    inView = false;
    constructor(rootEl, stageEl, headingEl, hintEl, spiral, text, isDark, wake, zoneId = 'lis', onRewindStart, onRewindStop) {
        this.id = zoneId;
        this.rootEl = rootEl;
        this.stageEl = stageEl;
        this.headingEl = headingEl;
        this.hintEl = hintEl;
        this.spiral = spiral;
        this.isDark = isDark;
        this.wake = wake;
        this.onRewindStart = onRewindStart;
        this.onRewindStop = onRewindStop;
        const spans = buildCharSpans(headingEl, text);
        this.letters = spans.map((el, idx) => {
            const seed = Math.sin((idx + 1) * 12.9898) * 43758.5453;
            const r1 = seed - Math.floor(seed);
            const r2 = Math.sin((idx + 3) * 78.233) * 0.5 + 0.5;
            return {
                el,
                scatterX: (r1 - 0.5) * 34,
                scatterY: (r2 - 0.5) * 26,
                scatterRot: (r1 - 0.5) * 14,
                phase: idx * 0.85,
            };
        });
        this.stageEl.addEventListener('pointerdown', this.onPointerDown);
        this.stageEl.addEventListener('pointerup', this.onPointerUp);
        this.stageEl.addEventListener('pointercancel', this.onPointerUp);
        window.addEventListener('blur', this.onBlur);
        if (!prefersReducedMotion()) {
            this.renderLetters(0, 0);
        }
    }
    ensureSpiralLength() {
        if (!this.spiral)
            return 0;
        if (this.pathLen > 0)
            return this.pathLen;
        try {
            const len = this.spiral.activePath.getTotalLength();
            if (len > 0) {
                this.pathLen = len;
                this.spiral.activePath.style.strokeDasharray = `${len.toFixed(2)}`;
                this.spiral.activePath.style.strokeDashoffset = prefersReducedMotion() ? '0' : `${len.toFixed(2)}`;
            }
        }
        catch {
            return 0;
        }
        return this.pathLen;
    }
    renderSpiral(t) {
        if (!this.spiral)
            return;
        const len = this.ensureSpiralLength();
        if (len <= 0)
            return;
        const clampedT = clamp(t, 0, 1);
        if (Math.abs(clampedT - this.lastSpiralT) > 0.0005) {
            this.lastSpiralT = clampedT;
            const drawLen = len * clampedT;
            this.spiral.activePath.style.strokeDashoffset = (len - drawLen).toFixed(2);
            const pt = this.spiral.activePath.getPointAtLength(drawLen);
            this.spiral.marker.setAttribute('cx', pt.x.toFixed(2));
            this.spiral.marker.setAttribute('cy', pt.y.toFixed(2));
        }
        if (this.lockPulse > 0.004) {
            const s = 1 + 0.08 * this.lockPulse;
            this.spiral.root.style.transform = `scale(${s.toFixed(4)})`;
        }
        else if (this.holding) {
            // Едва заметное живое подрагивание спирали в момент активной перемотки
            const jx = Math.sin(this.driftPhase * 19.0) * 0.85;
            const jy = Math.cos(this.driftPhase * 23.0) * 0.85;
            this.spiral.root.style.transform = `translate3d(${jx.toFixed(2)}px, ${jy.toFixed(2)}px, 0) scale(1.03)`;
        }
        else if (this.spiral.root.style.transform) {
            this.spiral.root.style.transform = '';
        }
    }
    onPointerDown = (e) => {
        if (prefersReducedMotion())
            return;
        if (e.pointerType === 'mouse' && e.button !== 0)
            return;
        e.stopPropagation();
        if (this.locked) {
            // Короткий клик по зафиксированному заголовку или спирали снова «отпускает» время
            this.locked = false;
            this.lockPulse = 0;
            this.stageEl.classList.remove('is-locked');
            if (this.hintEl && !this.completedOnce) {
                this.hintEl.classList.remove('is-hidden');
            }
            this.onRewindStop?.();
            this.wake();
            return;
        }
        this.holding = true;
        this.holdPointerId = e.pointerId;
        this.holdStartMs = performance.now();
        this.stageEl.classList.add('is-rewinding');
        this.onRewindStart?.();
        try {
            this.stageEl.setPointerCapture(e.pointerId);
        }
        catch {
            /* ignore */
        }
        this.wake();
    };
    onPointerUp = (e) => {
        if (e.pointerId !== this.holdPointerId)
            return;
        e.stopPropagation();
        this.holding = false;
        this.holdPointerId = -1;
        this.stageEl.classList.remove('is-rewinding');
        if (this.stageEl.hasPointerCapture(e.pointerId)) {
            this.stageEl.releasePointerCapture(e.pointerId);
        }
        if (!this.locked) {
            this.onRewindStop?.();
        }
        if (performance.now() - this.holdStartMs > 120 || !this.locked) {
            this.wake();
        }
    };
    onBlur = () => {
        if (!this.holding)
            return;
        this.holding = false;
        this.holdPointerId = -1;
        this.stageEl.classList.remove('is-rewinding');
        this.onRewindStop?.();
        this.wake();
    };
    setTheme(isDark) {
        this.isDark = isDark;
    }
    measure() {
        this.ensureSpiralLength();
        this.renderSpiral(prefersReducedMotion() ? 1 : this.rewindT);
    }
    onEnter() {
        this.inView = true;
        this.ensureSpiralLength();
        this.renderSpiral(prefersReducedMotion() ? 1 : this.rewindT);
        if (!prefersReducedMotion() && !this.locked) {
            this.wake();
        }
    }
    onLeave() {
        this.inView = false;
        this.holding = false;
        this.holdPointerId = -1;
        this.lockPulse = 0;
        this.stageEl.classList.remove('is-rewinding');
        this.onRewindStop?.();
        if (this.spiral)
            this.spiral.root.style.transform = '';
    }
    renderLetters(t, scrollStretch) {
        const spread = 1 - t * t * (3 - 2 * t); // smoothstep inverse: 1 = scattered, 0 = aligned
        const warmGlow = this.holding ? t * 14 : this.lockPulse > 0.01 ? 10 * this.lockPulse : this.locked ? 4 : 0;
        if (warmGlow > 0.2) {
            this.headingEl.style.textShadow = `0 0 ${warmGlow.toFixed(1)}px rgba(255, 170, 76, ${(0.42 * (warmGlow / 14)).toFixed(3)})`;
        }
        else if (scrollStretch <= 0.005) {
            this.headingEl.style.textShadow = '';
        }
        for (const l of this.letters) {
            if (spread <= 0.002) {
                l.el.style.transform = '';
            }
            else {
                const floatY = Math.sin(this.driftPhase + l.phase) * 3.2 * spread;
                const dx = l.scatterX * spread;
                const dy = l.scatterY * spread + floatY;
                const rot = l.scatterRot * spread;
                l.el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg)`;
            }
        }
    }
    update(dt, scrollVel, scrollStretch) {
        if (prefersReducedMotion()) {
            this.renderSpiral(1);
            return false;
        }
        applyHeadingScrollStyle(this.headingEl, scrollStretch, scrollVel, this.isDark, 820);
        // Скролл слегка сдвигает фазу дрейфа воспоминания
        this.driftPhase += dt * 0.9 + Math.abs(scrollVel) * dt * 0.0018;
        let busy = scrollStretch > 0.005;
        if (this.holding) {
            this.rewindT = Math.min(1, this.rewindT + dt / 0.95);
            busy = true;
            if (this.rewindT >= 0.995) {
                this.rewindT = 1;
                this.locked = true;
                this.completedOnce = true;
                this.lockPulse = 1;
                this.holding = false;
                this.stageEl.classList.remove('is-rewinding');
                this.stageEl.classList.add('is-locked');
                if (this.hintEl) {
                    this.hintEl.classList.add('is-hidden', 'is-dismissed');
                }
            }
        }
        else if (!this.locked) {
            if (this.rewindT > 0.004) {
                this.rewindT = Math.max(0, this.rewindT - dt * 1.45);
                busy = true;
            }
            else {
                this.rewindT = 0;
            }
        }
        if (this.lockPulse > 0.004) {
            this.lockPulse *= Math.exp(-11 * dt);
            if (this.lockPulse < 0.004)
                this.lockPulse = 0;
            busy = true;
        }
        this.renderLetters(this.rewindT, scrollStretch);
        this.renderSpiral(this.rewindT);
        // В покое rAF полностью спит (0% CPU), просыпаясь на скролл, удержание или импульс фиксации
        return busy || (this.inView && this.holding);
    }
    dispose() {
        this.onRewindStop?.();
        this.stageEl.removeEventListener('pointerdown', this.onPointerDown);
        this.stageEl.removeEventListener('pointerup', this.onPointerUp);
        this.stageEl.removeEventListener('pointercancel', this.onPointerUp);
        window.removeEventListener('blur', this.onBlur);
    }
}
// ───────────────────────────── 7. Eugene Sagaz — аудио-реактивный заголовок (без текста GROOVIE) ─────────────────────────────
export class EugeneZone {
    id;
    rootEl;
    headingEl;
    logoEl;
    outroLogoEl;
    audio;
    sampleSrc;
    wake;
    spans;
    boxes = [];
    rawBars;
    smoothBars;
    isDark;
    headingRect = null;
    pointerX = -1;
    pointerInside = false;
    playedOnceOnEnter = false;
    logoEnergy = 0;
    constructor(rootEl, headingEl, text, audio, sampleSrc, isDark, wake, zoneId = 'eugene', logoEl = null, outroLogoEl = null) {
        this.id = zoneId;
        this.rootEl = rootEl;
        this.headingEl = headingEl;
        this.logoEl = logoEl;
        this.outroLogoEl = outroLogoEl;
        this.audio = audio;
        this.sampleSrc = sampleSrc;
        this.isDark = isDark;
        this.wake = wake;
        this.spans = buildCharSpans(headingEl, text);
        this.rawBars = new Float32Array(this.spans.length);
        this.smoothBars = new Float32Array(this.spans.length);
        this.headingEl.addEventListener('pointerenter', this.onPointerEnter);
        this.headingEl.addEventListener('pointermove', this.onPointerMove);
        this.headingEl.addEventListener('pointerleave', this.onPointerLeave);
        this.headingEl.addEventListener('click', this.onClick);
        this.measure();
    }
    onClick = () => {
        this.triggerSample();
    };
    onPointerEnter = (e) => {
        if (e.pointerType !== 'mouse' || prefersReducedMotion())
            return;
        this.headingRect = this.headingEl.getBoundingClientRect();
        this.pointerInside = true;
        this.pointerX = e.clientX - this.headingRect.left;
        this.wake();
    };
    onPointerMove = (e) => {
        if (e.pointerType !== 'mouse' || prefersReducedMotion())
            return;
        const rect = this.headingRect ?? this.headingEl.getBoundingClientRect();
        this.headingRect = rect;
        this.pointerInside = true;
        this.pointerX = e.clientX - rect.left;
        this.wake();
    };
    onPointerLeave = () => {
        this.pointerInside = false;
        this.wake();
    };
    triggerSample() {
        if (!this.sampleSrc) {
            // Даже без аудиофайла лёгкий тактильный всплеск волны по клику
            if (!prefersReducedMotion()) {
                for (let i = 0; i < this.smoothBars.length; i++) {
                    this.smoothBars[i] = Math.max(this.smoothBars[i] ?? 0, 0.55 * Math.sin(((i + 1) / (this.smoothBars.length + 1)) * Math.PI));
                }
                this.wake();
            }
            return;
        }
        void this.audio.playMeOneShot(this.sampleSrc).then((started) => {
            if (started)
                this.wake();
        });
    }
    setTheme(isDark) {
        this.isDark = isDark;
    }
    measure() {
        this.headingRect = this.headingEl.getBoundingClientRect();
        this.boxes = measureCharBoxes(this.headingEl, this.spans);
    }
    onEnter() {
        this.measure();
        if (!this.playedOnceOnEnter) {
            this.playedOnceOnEnter = true;
            if (this.sampleSrc && this.audio.isUnlocked()) {
                this.triggerSample();
            }
        }
    }
    onLeave() {
        this.pointerInside = false;
        this.logoEnergy = 0;
        if (this.logoEl)
            this.logoEl.style.transform = '';
        if (this.outroLogoEl)
            this.outroLogoEl.style.transform = '';
        for (let i = 0; i < this.spans.length; i++) {
            this.smoothBars[i] = 0;
            const sp = this.spans[i];
            sp.style.fontVariationSettings = '';
            sp.style.transform = '';
            sp.style.textShadow = '';
        }
    }
    update(dt, scrollVel, scrollStretch) {
        if (prefersReducedMotion()) {
            if (this.logoEl && this.logoEl.style.transform)
                this.logoEl.style.transform = '';
            if (this.outroLogoEl && this.outroLogoEl.style.transform)
                this.outroLogoEl.style.transform = '';
            return false;
        }
        applyHeadingScrollStyle(this.headingEl, scrollStretch, scrollVel, this.isDark, 820);
        const hasAudio = this.audio.fillMeOneShotBars(this.rawBars, this.id);
        let maxEnergy = 0;
        let audioSum = 0;
        const sigma = 68;
        for (let i = 0; i < this.spans.length; i++) {
            let target = 0;
            if (hasAudio) {
                target = this.rawBars[i] ?? 0;
                audioSum += target;
            }
            else if (this.pointerInside && this.boxes[i]) {
                const dx = this.boxes[i].baseX - this.pointerX;
                target = Math.exp(-(dx * dx) / (2 * sigma * sigma)) * 0.92;
            }
            const prev = this.smoothBars[i] ?? 0;
            const rate = target > prev ? 24 : 10;
            const next = prev + (target - prev) * (1 - Math.exp(-rate * dt));
            const clean = next < 0.004 ? 0 : next;
            this.smoothBars[i] = clean;
            if (clean > maxEnergy)
                maxEnergy = clean;
            const sp = this.spans[i];
            if (clean <= 0.004) {
                sp.style.fontVariationSettings = '';
                sp.style.transform = '';
                sp.style.textShadow = '';
            }
            else {
                const wght = Math.round(780 + clean * 215);
                const wdth = (100 + clean * 22).toFixed(1);
                const sy = 1 + clean * 0.34;
                sp.style.fontVariationSettings = `"wdth" ${wdth}, "wght" ${wght}`;
                sp.style.transform = `scaleY(${sy.toFixed(3)})`;
                sp.style.textShadow =
                    clean > 0.18
                        ? `0 0 ${(12 * clean).toFixed(1)}px rgba(255, 188, 98, ${(0.38 * clean).toFixed(3)})`
                        : '';
            }
        }
        // Упругий аудио-кик масштабом на внешних обёртках логотипов Юджина (не перебивает CSS-качание внутренних <img>)
        if (this.logoEl || this.outroLogoEl) {
            const targetLogo = hasAudio && this.spans.length > 0 ? clamp(audioSum / this.spans.length, 0, 1) : 0;
            const logoRate = targetLogo > this.logoEnergy ? 18 : 7.5;
            this.logoEnergy += (targetLogo - this.logoEnergy) * (1 - Math.exp(-logoRate * dt));
            if (this.logoEnergy < 0.002 && targetLogo === 0) {
                this.logoEnergy = 0;
                if (this.logoEl && this.logoEl.style.transform)
                    this.logoEl.style.transform = '';
                if (this.outroLogoEl && this.outroLogoEl.style.transform)
                    this.outroLogoEl.style.transform = '';
            }
            else if (this.logoEnergy >= 0.002) {
                if (this.logoEl) {
                    const scaleSmall = 1 + this.logoEnergy * 0.045;
                    this.logoEl.style.transform = `scale(${scaleSmall.toFixed(4)})`;
                }
                if (this.outroLogoEl) {
                    const scaleBig = 1 + Math.min(0.095, this.logoEnergy * 0.11);
                    this.outroLogoEl.style.transform = `scale(${scaleBig.toFixed(4)})`;
                }
            }
        }
        return hasAudio || maxEnergy > 0.004 || this.logoEnergy > 0.002 || this.pointerInside || scrollStretch > 0.005;
    }
    dispose() {
        this.headingEl.removeEventListener('pointerenter', this.onPointerEnter);
        this.headingEl.removeEventListener('pointermove', this.onPointerMove);
        this.headingEl.removeEventListener('pointerleave', this.onPointerLeave);
        this.headingEl.removeEventListener('click', this.onClick);
    }
}
// ───────────────────────────── Единый планировщик (строго 1 активная зона, 0% CPU в покое) ─────────────────────────────
export class MeKineticEngine {
    zones = new Map();
    activeZoneId = null;
    tabActive = false;
    isDark;
    scrollVel = 0;
    scrollStretch = 0;
    rafId = 0;
    lastMs = 0;
    disposed = false;
    constructor(isDark) {
        this.isDark = isDark;
    }
    register(zone) {
        this.zones.set(zone.id, zone);
    }
    clear() {
        this.stopLoop();
        this.zones.forEach((z) => z.dispose());
        this.zones.clear();
        this.activeZoneId = null;
    }
    setTabActive(active) {
        if (this.tabActive === active)
            return;
        this.tabActive = active;
        if (!active) {
            this.stopLoop();
            this.scrollVel = 0;
            this.scrollStretch = 0;
            if (this.activeZoneId) {
                this.zones.get(this.activeZoneId)?.onLeave();
            }
        }
        else if (this.activeZoneId) {
            this.zones.get(this.activeZoneId)?.onEnter();
            this.wake();
        }
    }
    setActiveZone(id) {
        if (id === this.activeZoneId)
            return;
        if (this.activeZoneId) {
            this.zones.get(this.activeZoneId)?.onLeave();
        }
        this.activeZoneId = id;
        if (this.tabActive && id) {
            this.zones.get(id)?.onEnter();
            this.wake();
        }
    }
    setTheme(isDark) {
        this.isDark = isDark;
        this.zones.forEach((z) => z.setTheme(isDark));
    }
    notifyScroll(velocityPxPerSec) {
        if (!this.tabActive || this.disposed)
            return;
        this.scrollVel = clamp(velocityPxPerSec, -4000, 4000);
        this.wake();
    }
    measureAll() {
        this.zones.forEach((z) => z.measure());
    }
    wake = () => {
        if (!this.tabActive || this.disposed || this.rafId !== 0)
            return;
        this.lastMs = performance.now();
        this.rafId = requestAnimationFrame(this.tick);
    };
    /** Будит движок и при необходимости делает зону активной (например, при клике/ховере). */
    wakeZone(id) {
        if (!this.tabActive || this.disposed)
            return;
        if (this.activeZoneId !== id && this.zones.has(id)) {
            this.setActiveZone(id);
        }
        this.wake();
    }
    stopLoop() {
        if (this.rafId !== 0) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    }
    tick = (now) => {
        this.rafId = 0;
        if (!this.tabActive || this.disposed)
            return;
        const dt = clamp((now - this.lastMs) / 1000, 0.001, 0.05);
        this.lastMs = now;
        // Затухание импульса скорости скролла и пружина вытяжения
        this.scrollVel *= Math.exp(-10 * dt);
        if (Math.abs(this.scrollVel) < 2)
            this.scrollVel = 0;
        const targetStretch = clamp(Math.abs(this.scrollVel) / 2100, 0, 1);
        const rate = targetStretch > this.scrollStretch ? 18 : 11;
        this.scrollStretch += (targetStretch - this.scrollStretch) * (1 - Math.exp(-rate * dt));
        if (this.scrollStretch < 0.003 && targetStretch === 0)
            this.scrollStretch = 0;
        const active = this.activeZoneId ? this.zones.get(this.activeZoneId) ?? null : null;
        const zoneBusy = active
            ? active.update(dt, this.scrollVel, this.scrollStretch, now)
            : false;
        if (zoneBusy || this.scrollStretch > 0.003 || Math.abs(this.scrollVel) > 2) {
            this.rafId = requestAnimationFrame(this.tick);
        }
    };
    dispose() {
        this.disposed = true;
        this.clear();
    }
}
//# sourceMappingURL=meKinetic.js.map