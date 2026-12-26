function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}
function prefersReducedMotion() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
/**
 * Единый контроллер навигации верхней стеклянной шапки:
 * 1) Полный режим (все вкладки помещаются):
 *    - мягкий внутренний блик стекла за курсором (--nav-pointer-x);
 *    - тонкий светящийся нижний индикатор с пружинной физикой и инерционным stretch по scaleX;
 *    - магнитное притяжение вкладок (±2.5px) + короткий ~220ms оптический импульс Bend на mouseenter.
 * 2) Узкий режим / переполнение (overflow):
 *    - горизонтальная лента (тач, мышиный драг с stopPropagation, колесо мыши, автоцентрирование активного таба);
 *    - посимвольный краевой эффект Bend (растяжение, микросдвиг, блюр, хроматическая дисперсия, затухание)
 *      по нелинейной кривой edge² без getBoundingClientRect() во время скролла.
 *
 * В покое полностью усыпляет rAF (0 фоновой нагрузки).
 */
export class HeaderNavController {
    header;
    navShell;
    nav;
    indicator;
    onSelectPage;
    entries;
    chars = [];
    isDark;
    isOverflow = false;
    navViewW = 0;
    activePage = 0;
    // Пружинный нижний индикатор (усыпляется при остановке)
    indX = 0;
    indVelX = 0;
    indW = 0;
    indVelW = 0;
    indOpacity = 0;
    indTargetX = 0;
    indTargetW = 0;
    indTargetOpacity = 0;
    indHasPos = false;
    indRafId = 0;
    indLastMs = 0;
    // Bend-рендер по rAF только при скролле ленты
    bendRafId = 0;
    // Драг ленты мышкой в overflow-режиме (без ложного клика и без запуска свайпа #deck)
    dragPointerId = -1;
    dragStartX = 0;
    dragStartScroll = 0;
    dragDidMove = false;
    suppressNextClickUntil = 0;
    // Кэш прямоугольника шапки и кнопок для магнитного ховера (обновляется на enter/resize)
    headerRect = null;
    resizeObserver = null;
    disposed = false;
    constructor(options) {
        this.header = options.header;
        this.navShell = options.navShell;
        this.nav = options.nav;
        this.indicator = options.indicator;
        this.isDark = options.isDark;
        this.onSelectPage = options.onSelectPage;
        this.entries = options.buttons.map((btn) => {
            const label = btn.querySelector('.btn-label') ?? btn;
            return {
                btn,
                label,
                pageIndex: Number(btn.dataset.page ?? 0),
                offsetLeft: 0,
                offsetWidth: 0,
                labelWidth: 0,
                pulseTimer: 0,
            };
        });
        this.rebuildCharacters();
        this.bindEvents();
        // Измеряем геометрию сразу и после подгрузки веб-шрифтов
        this.refreshLayout(false);
        void document.fonts?.ready.then(() => {
            if (!this.disposed)
                this.refreshLayout(false);
        });
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => {
                if (!this.disposed)
                    this.refreshLayout(false);
            });
            this.resizeObserver.observe(this.header);
            this.resizeObserver.observe(this.navShell);
        }
    }
    setTheme(isDark) {
        this.isDark = isDark;
        if (this.isOverflow) {
            this.scheduleBendUpdate();
        }
    }
    /** Вызывать после applyTranslations() при смене языка. */
    onLanguageChanged() {
        this.rebuildCharacters();
        this.refreshLayout(false);
    }
    setActivePage(pageIndex, animate = true) {
        this.activePage = pageIndex;
        let activeEntry = null;
        for (const entry of this.entries) {
            const isCur = entry.pageIndex === pageIndex;
            if (isCur) {
                entry.btn.setAttribute('aria-current', 'page');
                activeEntry = entry;
            }
            else {
                entry.btn.removeAttribute('aria-current');
            }
        }
        this.updateIndicatorTarget(activeEntry, animate);
        if (this.isOverflow && activeEntry) {
            this.centerEntryInRibbon(activeEntry, animate);
        }
        else if (this.isOverflow && !activeEntry) {
            this.nav.scrollTo({
                left: 0,
                behavior: animate && !prefersReducedMotion() ? 'smooth' : 'auto',
            });
        }
    }
    refreshLayout(animateIndicator = false) {
        this.headerRect = this.header.getBoundingClientRect();
        // 1) Сбрасываем краевые трансформы перед замером чистой геометрии
        this.clearAllCharDistortions();
        // 2) Определяем естественную ширину всех кнопок без учёта padding ленты (без гистерезиса)
        const computedNav = window.getComputedStyle(this.nav);
        const gapPx = Number.parseFloat(computedNav.columnGap || computedNav.gap || '0') || 0;
        let naturalButtonsW = 0;
        for (let i = 0; i < this.entries.length; i++) {
            const entry = this.entries[i];
            naturalButtonsW += entry.btn.offsetWidth;
            if (i > 0)
                naturalButtonsW += gapPx;
        }
        // Реальная доступная ширина центральной зоны шапки (учитывает 3-колоночную сетку 1fr auto 1fr vs auto 1fr auto)
        const computedHeader = window.getComputedStyle(this.header);
        const padL = Number.parseFloat(computedHeader.paddingLeft || '0') || 0;
        const padR = Number.parseFloat(computedHeader.paddingRight || '0') || 0;
        const headerColGap = Number.parseFloat(computedHeader.columnGap || '0') || 0;
        const headerInnerW = Math.max(0, this.header.clientWidth - padL - padR);
        const logoEl = this.header.querySelector('.logo');
        const actionsEl = this.header.querySelector('.header-actions');
        const logoW = logoEl?.offsetWidth ?? 0;
        const actionsW = actionsEl?.offsetWidth ?? 0;
        const isSymmetricGrid = window.innerWidth > 920;
        const sideBudget = isSymmetricGrid
            ? Math.max(logoW, actionsW) * 2 + headerColGap * 2
            : logoW + actionsW + headerColGap * 2;
        const availW = Math.max(0, headerInnerW - sideBudget);
        const nextOverflow = availW > 0 && naturalButtonsW > availW - 2;
        const overflowChanged = nextOverflow !== this.isOverflow;
        this.isOverflow = nextOverflow;
        this.header.classList.toggle('is-nav-overflow', nextOverflow);
        this.navShell.classList.toggle('is-overflow', nextOverflow);
        this.nav.classList.toggle('is-overflow', nextOverflow);
        if (!nextOverflow) {
            if (this.nav.scrollLeft !== 0)
                this.nav.scrollLeft = 0;
            this.resetAllMagnetOffsets();
        }
        // 3) Кэшируем геометрию кнопок и центры каждого символа относительно .nav
        this.navViewW = this.nav.clientWidth;
        for (const entry of this.entries) {
            entry.offsetLeft = entry.btn.offsetLeft;
            entry.offsetWidth = entry.btn.offsetWidth;
            entry.labelWidth = entry.label.offsetWidth;
        }
        this.measureCharacterOffsets();
        // 4) Обновляем позицию пружинного индикатора и краевой Bend
        const activeEntry = this.entries.find((e) => e.pageIndex === this.activePage) ?? null;
        this.updateIndicatorTarget(activeEntry, animateIndicator);
        if (this.isOverflow) {
            if (overflowChanged && activeEntry) {
                this.centerEntryInRibbon(activeEntry, false);
            }
            this.applyBendEffect();
        }
        else {
            this.clearAllCharDistortions();
        }
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        cancelAnimationFrame(this.indRafId);
        cancelAnimationFrame(this.bendRafId);
        for (const entry of this.entries) {
            window.clearTimeout(entry.pulseTimer);
        }
    }
    // ───────────────────────────── разбиение на символы и кэш ─────────────────────────────
    rebuildCharacters() {
        const nextChars = [];
        for (const entry of this.entries) {
            const rawText = (entry.label.textContent ?? '').trim();
            entry.btn.setAttribute('aria-label', rawText);
            const frag = document.createDocumentFragment();
            for (const ch of Array.from(rawText)) {
                const span = document.createElement('span');
                span.className = 'nav-char';
                span.setAttribute('aria-hidden', 'true');
                span.textContent = ch === ' ' ? '\u00A0' : ch;
                frag.appendChild(span);
                nextChars.push({ el: span, centerX: 0, wasDistorted: false });
            }
            entry.label.replaceChildren(frag);
        }
        this.chars = nextChars;
    }
    measureCharacterOffsets() {
        for (const ch of this.chars) {
            let x = ch.el.offsetWidth * 0.5;
            let node = ch.el;
            while (node && node !== this.nav) {
                x += node.offsetLeft;
                node = node.offsetParent;
            }
            ch.centerX = x;
        }
    }
    // ───────────────────────────── события ─────────────────────────────
    bindEvents() {
        // 1) Внутренний световой блик стекла шапки за курсором (только мышь, без лишнего rAF)
        this.header.addEventListener('pointerenter', (e) => {
            if (e.pointerType !== 'mouse')
                return;
            this.headerRect = this.header.getBoundingClientRect();
            this.updateSheenFromClientX(e.clientX, true);
        });
        this.header.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'mouse')
                return;
            this.updateSheenFromClientX(e.clientX, true);
        });
        this.header.addEventListener('pointerleave', () => {
            this.header.style.setProperty('--nav-sheen-opacity', '0');
            this.resetAllMagnetOffsets();
        });
        // 2) Кнопки вкладок: магнитное притяжение + короткий Bend-импульс + клик
        for (const entry of this.entries) {
            const { btn, label, pageIndex } = entry;
            let btnRect = null;
            btn.addEventListener('pointerenter', (e) => {
                if (e.pointerType !== 'mouse' || this.isOverflow || prefersReducedMotion())
                    return;
                btnRect = btn.getBoundingClientRect();
                this.triggerHoverOpticalPulse(entry);
            });
            btn.addEventListener('pointermove', (e) => {
                if (e.pointerType !== 'mouse' || this.isOverflow || prefersReducedMotion())
                    return;
                const rect = btnRect ?? btn.getBoundingClientRect();
                btnRect = rect;
                if (rect.width <= 0 || rect.height <= 0)
                    return;
                const nx = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
                const ny = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
                btn.style.setProperty('--mag-x', `${(nx * 2.5).toFixed(2)}px`);
                btn.style.setProperty('--mag-y', `${(ny * 2.0).toFixed(2)}px`);
            });
            btn.addEventListener('pointerleave', () => {
                btnRect = null;
                btn.style.setProperty('--mag-x', '0px');
                btn.style.setProperty('--mag-y', '0px');
            });
            btn.addEventListener('click', (e) => {
                if (performance.now() < this.suppressNextClickUntil) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                }
                label.classList.remove('is-bend-pulse');
                this.onSelectPage(pageIndex);
            });
        }
        // 3) Скролл ленты в overflow-режиме (1 rAF на кадр)
        this.nav.addEventListener('scroll', () => {
            if (!this.isOverflow)
                return;
            this.scheduleBendUpdate();
        }, { passive: true });
        // 4) Тач-изоляция ленты от глобального свайпа #deck в overflow-режиме
        const stopTouchIfOverflow = (ev) => {
            if (this.isOverflow)
                ev.stopPropagation();
        };
        this.nav.addEventListener('touchstart', stopTouchIfOverflow, { passive: true });
        this.nav.addEventListener('touchmove', stopTouchIfOverflow, { passive: true });
        this.nav.addEventListener('touchend', stopTouchIfOverflow, { passive: true });
        this.nav.addEventListener('touchcancel', stopTouchIfOverflow, { passive: true });
        // 5) Перетаскивание ленты мышкой в overflow-режиме (захват указателя только после сдвига > 4px, чтобы клики по табам не ломались)
        this.nav.addEventListener('pointerdown', (e) => {
            if (!this.isOverflow)
                return;
            e.stopPropagation();
            if (e.pointerType !== 'mouse' || e.button !== 0)
                return;
            this.dragPointerId = e.pointerId;
            this.dragStartX = e.clientX;
            this.dragStartScroll = this.nav.scrollLeft;
            this.dragDidMove = false;
        });
        const onWindowPointerMove = (e) => {
            if (!this.isOverflow || e.pointerId !== this.dragPointerId)
                return;
            const dx = e.clientX - this.dragStartX;
            if (!this.dragDidMove && Math.abs(dx) > 4) {
                this.dragDidMove = true;
                this.nav.classList.add('is-dragging');
                try {
                    this.nav.setPointerCapture(e.pointerId);
                }
                catch {
                    /* ignore */
                }
            }
            if (this.dragDidMove) {
                e.stopPropagation();
                this.nav.scrollLeft = this.dragStartScroll - dx;
            }
        };
        const endRibbonDrag = (e) => {
            if (e.pointerId !== this.dragPointerId)
                return;
            if (this.dragDidMove) {
                e.stopPropagation();
                this.suppressNextClickUntil = performance.now() + 180;
            }
            this.dragPointerId = -1;
            this.dragDidMove = false;
            this.nav.classList.remove('is-dragging');
            if (this.nav.hasPointerCapture(e.pointerId)) {
                this.nav.releasePointerCapture(e.pointerId);
            }
        };
        window.addEventListener('pointermove', onWindowPointerMove);
        window.addEventListener('pointerup', endRibbonDrag);
        window.addEventListener('pointercancel', endRibbonDrag);
        window.addEventListener('blur', () => {
            if (this.dragPointerId !== -1) {
                this.dragPointerId = -1;
                this.dragDidMove = false;
                this.nav.classList.remove('is-dragging');
            }
            this.header.style.setProperty('--nav-sheen-opacity', '0');
            this.resetAllMagnetOffsets();
        });
        // 6) Горизонтальная прокрутка ленты колесом мыши в overflow-режиме
        this.nav.addEventListener('wheel', (e) => {
            if (!this.isOverflow)
                return;
            e.preventDefault();
            e.stopPropagation();
            const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
            this.nav.scrollLeft += delta;
        }, { passive: false });
    }
    updateSheenFromClientX(clientX, visible) {
        if (prefersReducedMotion()) {
            this.header.style.setProperty('--nav-sheen-opacity', '0');
            return;
        }
        const rect = this.headerRect ?? this.header.getBoundingClientRect();
        this.headerRect = rect;
        const x = clamp(clientX - rect.left, 0, rect.width);
        this.header.style.setProperty('--nav-pointer-x', `${x.toFixed(1)}px`);
        this.header.style.setProperty('--nav-sheen-opacity', visible && !this.isOverflow ? '1' : '0.45');
    }
    triggerHoverOpticalPulse(entry) {
        const { label } = entry;
        window.clearTimeout(entry.pulseTimer);
        label.classList.remove('is-bend-pulse');
        void label.offsetWidth;
        label.classList.add('is-bend-pulse');
        entry.pulseTimer = window.setTimeout(() => {
            label.classList.remove('is-bend-pulse');
            entry.pulseTimer = 0;
        }, 235);
    }
    resetAllMagnetOffsets() {
        for (const entry of this.entries) {
            entry.btn.style.setProperty('--mag-x', '0px');
            entry.btn.style.setProperty('--mag-y', '0px');
        }
    }
    // ───────────────────────────── пружинный индикатор активной вкладки ─────────────────────────────
    updateIndicatorTarget(activeEntry, animate) {
        if (!activeEntry) {
            this.indTargetOpacity = 0;
            if (!animate || prefersReducedMotion()) {
                this.indOpacity = 0;
                this.indVelX = 0;
                this.indVelW = 0;
                this.renderIndicator(0);
                return;
            }
            this.startIndicatorLoop();
            return;
        }
        const w = Math.max(12, activeEntry.labelWidth || activeEntry.offsetWidth - 16);
        const x = activeEntry.offsetLeft + (activeEntry.offsetWidth - w) * 0.5;
        this.indTargetX = x;
        this.indTargetW = w;
        this.indTargetOpacity = 1;
        const snap = !animate || !this.indHasPos || this.indOpacity < 0.05 || prefersReducedMotion();
        if (snap) {
            this.indX = x;
            this.indW = w;
            this.indVelX = 0;
            this.indVelW = 0;
            this.indHasPos = true;
            if (!animate || prefersReducedMotion()) {
                this.indOpacity = 1;
                this.renderIndicator(0);
                return;
            }
        }
        this.indHasPos = true;
        this.startIndicatorLoop();
    }
    startIndicatorLoop() {
        if (this.indRafId !== 0 || this.disposed)
            return;
        this.indLastMs = performance.now();
        this.indRafId = requestAnimationFrame(this.stepIndicator);
    }
    stepIndicator = (now) => {
        this.indRafId = 0;
        if (this.disposed)
            return;
        const dt = clamp((now - this.indLastMs) / 1000, 0.001, 0.045);
        this.indLastMs = now;
        // Упругая пружина с естественным перелётом и инерционным растяжением по скорости
        const stiffness = 280;
        const damping = 26;
        const ax = (this.indTargetX - this.indX) * stiffness - this.indVelX * damping;
        this.indVelX += ax * dt;
        this.indX += this.indVelX * dt;
        const aw = (this.indTargetW - this.indW) * stiffness - this.indVelW * damping;
        this.indVelW += aw * dt;
        this.indW = Math.max(4, this.indW + this.indVelW * dt);
        const opRate = this.indTargetOpacity > this.indOpacity ? 16 : 14;
        this.indOpacity += (this.indTargetOpacity - this.indOpacity) * (1 - Math.exp(-opRate * dt));
        const settled = Math.abs(this.indTargetX - this.indX) < 0.12 &&
            Math.abs(this.indVelX) < 0.6 &&
            Math.abs(this.indTargetW - this.indW) < 0.12 &&
            Math.abs(this.indVelW) < 0.6 &&
            Math.abs(this.indTargetOpacity - this.indOpacity) < 0.004;
        if (settled) {
            this.indX = this.indTargetX;
            this.indW = this.indTargetW;
            this.indVelX = 0;
            this.indVelW = 0;
            this.indOpacity = this.indTargetOpacity;
            this.renderIndicator(0);
            return;
        }
        this.renderIndicator(this.indVelX);
        this.indRafId = requestAnimationFrame(this.stepIndicator);
    };
    renderIndicator(velX) {
        // Жидкое растяжение пропорционально скорости перелёта (исчезает точно при остановке)
        const speedStretch = prefersReducedMotion() ? 0 : Math.min(0.46, Math.abs(velX) / 920);
        const visualW = Math.max(1, this.indW * (1 + speedStretch));
        const stretchLag = velX !== 0 ? -Math.sign(velX) * (visualW - this.indW) * 0.35 : 0;
        const visualX = this.indX + stretchLag;
        this.indicator.style.opacity = this.indOpacity.toFixed(3);
        this.indicator.style.transform = `translate3d(${visualX.toFixed(2)}px, 0, 0) scaleX(${visualW.toFixed(2)})`;
    }
    // ───────────────────────────── overflow-лента и краевой эффект Bend ─────────────────────────────
    centerEntryInRibbon(entry, smooth) {
        const viewW = this.nav.clientWidth;
        const maxScroll = Math.max(0, this.nav.scrollWidth - viewW);
        if (maxScroll <= 1)
            return;
        const targetLeft = clamp(entry.offsetLeft + entry.offsetWidth * 0.5 - viewW * 0.5, 0, maxScroll);
        this.nav.scrollTo({
            left: targetLeft,
            behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
        });
    }
    scheduleBendUpdate() {
        if (this.bendRafId !== 0 || this.disposed)
            return;
        this.bendRafId = requestAnimationFrame(() => {
            this.bendRafId = 0;
            this.applyBendEffect();
        });
    }
    applyBendEffect() {
        if (!this.isOverflow || prefersReducedMotion()) {
            this.clearAllCharDistortions();
            return;
        }
        const viewW = this.navViewW || this.nav.clientWidth;
        if (viewW <= 0)
            return;
        const scrollLeft = this.nav.scrollLeft;
        const edgeZone = Math.max(24, viewW * 0.26);
        const rightStart = viewW - edgeZone;
        const chromaCyan = this.isDark ? 'rgba(64, 224, 255, 0.72)' : 'rgba(0, 146, 212, 0.54)';
        const chromaRed = this.isDark ? 'rgba(255, 76, 118, 0.68)' : 'rgba(222, 42, 74, 0.48)';
        for (let i = 0; i < this.chars.length; i++) {
            const ch = this.chars[i];
            const vx = ch.centerX - scrollLeft;
            let edge = 0;
            let sign = 0;
            if (vx < edgeZone) {
                edge = clamp((edgeZone - vx) / edgeZone, 0, 1);
                sign = -1;
            }
            else if (vx > rightStart) {
                edge = clamp((vx - rightStart) / edgeZone, 0, 1);
                sign = 1;
            }
            if (edge <= 0.004) {
                if (ch.wasDistorted) {
                    ch.el.style.transform = '';
                    ch.el.style.filter = '';
                    ch.el.style.textShadow = '';
                    ch.el.style.opacity = '';
                    ch.wasDistorted = false;
                }
                continue;
            }
            const e2 = edge * edge;
            const scaleX = 1 + e2 * 0.46;
            const scaleY = 1 - e2 * 0.06;
            const shiftX = sign * e2 * 5.2;
            const blurPx = e2 * 2.4;
            const chromaPx = e2 * 1.85;
            const opacity = Math.max(0.06, 1 - e2 * 0.88);
            ch.el.style.transform = `translate3d(${shiftX.toFixed(2)}px, 0, 0) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
            ch.el.style.filter = blurPx > 0.06 ? `blur(${blurPx.toFixed(2)}px)` : '';
            ch.el.style.textShadow =
                chromaPx > 0.08
                    ? `${(-chromaPx).toFixed(2)}px 0 0 ${chromaCyan}, ${chromaPx.toFixed(2)}px 0 0 ${chromaRed}`
                    : '';
            ch.el.style.opacity = opacity.toFixed(3);
            ch.wasDistorted = true;
        }
    }
    clearAllCharDistortions() {
        for (let i = 0; i < this.chars.length; i++) {
            const ch = this.chars[i];
            if (!ch.wasDistorted)
                continue;
            ch.el.style.transform = '';
            ch.el.style.filter = '';
            ch.el.style.textShadow = '';
            ch.el.style.opacity = '';
            ch.wasDistorted = false;
        }
    }
}
//# sourceMappingURL=headerNav.js.map