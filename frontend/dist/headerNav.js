function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}
function prefersReducedMotion() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
function isTouchOnlyDevice() {
    return window.matchMedia?.('(hover: none), (pointer: coarse)').matches ?? false;
}
const MAGNET_BASE_RANGE_X = 3.2;
const MAGNET_BASE_RANGE_Y = 2.4;
const MAGNET_STIFFNESS = 290;
const MAGNET_DAMPING = 22;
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
const COMPACT_HEADER_MAX_WIDTH = 920;
export class HeaderNavController {
    header;
    navShell;
    nav;
    indicator;
    carousel;
    carouselTrack;
    carouselButtons;
    onSelectPage;
    entries;
    magnets = [];
    magnetRafId = 0;
    magnetLastMs = 0;
    chars = [];
    isDark;
    isCompact = false;
    isOverflow = false;
    navViewW = 0;
    activePage = 0;
    // Узкий режим (<= 920px): 3-элементная лента-карусель (предыдущая · ТЕКУЩАЯ · следующая)
    carouselBlurTimer = 0;
    logoNaturalTextW = 0;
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
        this.carousel = options.carousel ?? null;
        this.carouselTrack = options.carouselTrack ?? null;
        this.carouselButtons = options.carouselButtons ?? [];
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
            };
        });
        // Регистрируем единую пружинно-магнитную физику на все интерактивные элементы капсулы:
        // 1) вкладки навигации (десктоп)
        for (const entry of this.entries) {
            this.registerMagnet({
                el: entry.btn,
                pulseTarget: entry.label,
                scale: 1,
                disableInOverflow: true,
            });
        }
        // 2) кнопки карусели (узкий экран <= 920px; без pulseTarget, чтобы не конфликтовать с motion-blur при сдвиге)
        for (const cBtn of this.carouselButtons) {
            this.registerMagnet({
                el: cBtn,
                pulseTarget: null,
                scale: 0.85,
                disableInOverflow: false,
            });
        }
        // 3) логотип, кнопки плеера (< ▶ >), язык и тема
        if (options.extraMagnets) {
            for (const extra of options.extraMagnets) {
                this.registerMagnet({
                    el: extra.el,
                    pulseTarget: extra.pulseTarget ?? null,
                    scale: extra.scale ?? 1,
                    disableInOverflow: false,
                });
            }
        }
        this.rebuildCharacters();
        this.bindEvents();
        this.updateCarouselRelStates(this.activePage, false, this.activePage);
        // Измеряем геометрию сразу и после подгрузки веб-шрифтов
        this.refreshLayout(false);
        void document.fonts?.ready.then(() => {
            if (!this.disposed) {
                this.logoNaturalTextW = 0;
                this.refreshLayout(false);
            }
        });
        if (typeof ResizeObserver !== 'undefined') {
            this.resizeObserver = new ResizeObserver(() => {
                if (!this.disposed)
                    this.refreshLayout(false);
            });
            this.resizeObserver.observe(this.header);
            this.resizeObserver.observe(this.navShell);
            if (this.carousel) {
                this.resizeObserver.observe(this.carousel);
            }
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
    setActivePage(pageIndex, animate = true, _forcedDir) {
        const prevPage = this.activePage;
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
        this.updateCarouselRelStates(pageIndex, animate && pageIndex !== prevPage, prevPage);
        if (this.isCompact) {
            this.syncCarouselLayout(animate && pageIndex !== prevPage);
            return;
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
        if (prefersReducedMotion() || isTouchOnlyDevice()) {
            this.resetAllMagnetOffsets(true);
        }
        else {
            for (const m of this.magnets)
                m.rect = null;
        }
        const nextCompact = window.innerWidth <= COMPACT_HEADER_MAX_WIDTH;
        this.isCompact = nextCompact;
        if (nextCompact) {
            if (this.isOverflow) {
                this.isOverflow = false;
                this.header.classList.remove('is-nav-overflow');
                this.navShell.classList.remove('is-overflow');
                this.nav.classList.remove('is-overflow');
                this.clearAllCharDistortions();
                this.resetAllMagnetOffsets(true);
            }
            this.syncCarouselLayout(false);
            return;
        }
        this.header.classList.remove('is-logo-fade');
        this.carousel?.classList.remove('is-tight');
        // 1) Сбрасываем краевые трансформы перед замером чистой геометрии
        this.clearAllCharDistortions();
        // 2) Определяем естественную ширину всех кнопок без учёта padding ленты
        const computedNav = window.getComputedStyle(this.nav);
        const gapPx = Number.parseFloat(computedNav.columnGap || computedNav.gap || '0') || 0;
        let naturalButtonsW = 0;
        for (let i = 0; i < this.entries.length; i++) {
            const entry = this.entries[i];
            naturalButtonsW += entry.btn.offsetWidth;
            if (i > 0)
                naturalButtonsW += gapPx;
        }
        const computedHeader = window.getComputedStyle(this.header);
        const padL = Number.parseFloat(computedHeader.paddingLeft || '0') || 0;
        const padR = Number.parseFloat(computedHeader.paddingRight || '0') || 0;
        const headerColGap = Number.parseFloat(computedHeader.columnGap || '0') || 0;
        const headerInnerW = Math.max(0, this.header.clientWidth - padL - padR);
        const logoEl = this.header.querySelector('.logo');
        const actionsEl = this.header.querySelector('.header-actions');
        const logoW = logoEl?.offsetWidth ?? 0;
        const actionsW = actionsEl?.offsetWidth ?? 0;
        const isSymmetricGrid = window.innerWidth > 1040;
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
        cancelAnimationFrame(this.magnetRafId);
        window.clearTimeout(this.carouselBlurTimer);
        for (const m of this.magnets) {
            window.clearTimeout(m.pulseTimer);
        }
    }
    // ───────────────────────────── 3-элементная лента-карусель (<= 920px) ─────────────────────────────
    updateCarouselRelStates(pageIndex, withBlurPulse, prevPage) {
        if (this.carouselButtons.length === 0)
            return;
        window.clearTimeout(this.carouselBlurTimer);
        this.carouselBlurTimer = 0;
        for (const btn of this.carouselButtons) {
            const idx = Number(btn.dataset.page ?? -1);
            const dist = Math.abs(idx - pageIndex);
            btn.classList.remove('is-motion-blur');
            if (dist === 0) {
                btn.dataset.rel = 'active';
                btn.setAttribute('aria-current', 'page');
                btn.removeAttribute('aria-hidden');
                btn.tabIndex = 0;
            }
            else if (dist === 1) {
                btn.dataset.rel = 'neighbor';
                btn.removeAttribute('aria-current');
                btn.removeAttribute('aria-hidden');
                btn.tabIndex = 0;
            }
            else {
                btn.dataset.rel = 'far';
                btn.removeAttribute('aria-current');
                btn.setAttribute('aria-hidden', 'true');
                btn.tabIndex = -1;
            }
        }
        if (withBlurPulse && !prefersReducedMotion()) {
            for (const btn of this.carouselButtons) {
                const idx = Number(btn.dataset.page ?? -1);
                if (idx === pageIndex || idx === prevPage) {
                    btn.classList.add('is-motion-blur');
                }
            }
            this.carouselBlurTimer = window.setTimeout(() => {
                this.carouselBlurTimer = 0;
                for (const btn of this.carouselButtons) {
                    btn.classList.remove('is-motion-blur');
                }
            }, 170);
        }
    }
    syncCarouselLayout(animate) {
        if (!this.carousel || !this.carouselTrack || this.carouselButtons.length === 0)
            return;
        // 1) Динамически проверяем запас ширины в капсуле (учитывая реальные ширины логотипа и правого плеера на RU/EN)
        const computedHeader = window.getComputedStyle(this.header);
        const padL = Number.parseFloat(computedHeader.paddingLeft || '0') || 0;
        const padR = Number.parseFloat(computedHeader.paddingRight || '0') || 0;
        const gapHeader = Number.parseFloat(computedHeader.columnGap || computedHeader.gap || '0') || 0;
        const headerInnerW = Math.max(0, this.header.clientWidth - padL - padR);
        const logoMark = this.header.querySelector('.logo-mark');
        const logoText = this.header.querySelector('.logo-text');
        const actionsEl = this.header.querySelector('.header-actions');
        if (logoText && this.logoNaturalTextW <= 0 && !this.header.classList.contains('is-logo-fade')) {
            const measured = logoText.scrollWidth;
            if (measured > 0)
                this.logoNaturalTextW = measured;
        }
        const logoFullW = (logoMark?.offsetWidth ?? 16) + 7 + (this.logoNaturalTextW || 56);
        const actionsW = actionsEl?.offsetWidth ?? 0;
        const availWithFullLogo = Math.max(0, headerInnerW - logoFullW - actionsW - gapHeader * 2);
        // Считаем реальную ширину текущей тройки (предыдущая · активная · следующая)
        const activeBtn = this.carouselButtons.find((b) => Number(b.dataset.page ?? -1) === this.activePage);
        const prevBtn = this.carouselButtons.find((b) => Number(b.dataset.page ?? -1) === this.activePage - 1);
        const nextBtn = this.carouselButtons.find((b) => Number(b.dataset.page ?? -1) === this.activePage + 1);
        const trackStyle = window.getComputedStyle(this.carouselTrack);
        const trackGap = Number.parseFloat(trackStyle.columnGap || trackStyle.gap || '14') || 14;
        const sideWingW = Math.max(prevBtn?.offsetWidth ?? 0, nextBtn?.offsetWidth ?? 0);
        const tripletNeedW = (activeBtn?.offsetWidth ?? 70) + sideWingW * 2 + trackGap * 2;
        // Если при полном логотипе места не хватает под комфортную тройку — плавно растворяем подпись aDelete с blur,
        // оставляя иконку логотипа на левом краю, и усиливаем краевой fade карусели у плеера
        const shouldFadeLogo = availWithFullLogo < Math.min(220, Math.max(178, tripletNeedW * 0.88));
        this.header.classList.toggle('is-logo-fade', shouldFadeLogo);
        const viewW = this.carousel.clientWidth;
        const isTight = viewW > 0 && tripletNeedW > viewW - 8;
        this.carousel.classList.toggle('is-tight', isTight);
        if (!activeBtn || viewW <= 0)
            return;
        // 2) Центрируем ровно центр активной кнопки в центре видимого окна карусели
        const offset = viewW * 0.5 - (activeBtn.offsetLeft + activeBtn.offsetWidth * 0.5);
        if (!animate) {
            this.carouselTrack.classList.add('is-instant');
            this.carouselTrack.style.transform = `translate3d(${offset.toFixed(2)}px, 0, 0)`;
            void this.carouselTrack.offsetWidth;
            this.carouselTrack.classList.remove('is-instant');
        }
        else {
            this.carouselTrack.style.transform = `translate3d(${offset.toFixed(2)}px, 0, 0)`;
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
            this.resetAllMagnetOffsets(false);
        });
        // 2) Единая пружинно-магнитная физика + blur от скорости для ВСЕХ интерактивных элементов шапки
        for (const m of this.magnets) {
            m.el.addEventListener('pointerenter', (e) => {
                if (!this.canRunMagnet(m, e))
                    return;
                const r = m.el.getBoundingClientRect();
                // Компенсируем текущее смещение (m.x, m.y), чтобы база координат не дрожала при повторном заходе
                m.rect = new DOMRect(r.left - m.x, r.top - m.y, r.width, r.height);
                this.triggerMagnetPulse(m);
                this.updateMagnetTarget(m, e.clientX, e.clientY);
            });
            m.el.addEventListener('pointermove', (e) => {
                if (!this.canRunMagnet(m, e))
                    return;
                if (!m.rect) {
                    const r = m.el.getBoundingClientRect();
                    m.rect = new DOMRect(r.left - m.x, r.top - m.y, r.width, r.height);
                }
                this.updateMagnetTarget(m, e.clientX, e.clientY);
            });
            m.el.addEventListener('pointerleave', () => {
                m.rect = null;
                if (m.tx !== 0 || m.ty !== 0 || Math.abs(m.x) > 0.01 || Math.abs(m.y) > 0.01) {
                    m.tx = 0;
                    m.ty = 0;
                    this.startMagnetLoop();
                }
            });
        }
        // Клики по вкладкам навигации (десктоп)
        for (const entry of this.entries) {
            const { btn, label, pageIndex } = entry;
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
            this.resetAllMagnetOffsets(true);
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
        // 7) Узкий режим: клик по соседней (или активной) вкладке в 3-элементной карусели
        for (const btn of this.carouselButtons) {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const pageIdx = Number(btn.dataset.page ?? 0);
                if (pageIdx !== this.activePage) {
                    this.onSelectPage(pageIdx);
                }
            });
        }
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
    registerMagnet(cfg) {
        const scale = clamp(cfg.scale, 0.25, 1.5);
        this.magnets.push({
            el: cfg.el,
            pulseTarget: cfg.pulseTarget,
            rangeX: MAGNET_BASE_RANGE_X * scale,
            rangeY: MAGNET_BASE_RANGE_Y * scale,
            disableInOverflow: cfg.disableInOverflow,
            x: 0,
            y: 0,
            vx: 0,
            vy: 0,
            tx: 0,
            ty: 0,
            blur: 0,
            rect: null,
            pulseTimer: 0,
        });
    }
    canRunMagnet(m, e) {
        if (e.pointerType !== 'mouse')
            return false;
        if (prefersReducedMotion() || isTouchOnlyDevice())
            return false;
        if (m.disableInOverflow && this.isOverflow)
            return false;
        return true;
    }
    updateMagnetTarget(m, clientX, clientY) {
        const rect = m.rect;
        if (!rect || rect.width <= 0 || rect.height <= 0)
            return;
        const nx = clamp(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
        const ny = clamp(((clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
        m.tx = nx * m.rangeX;
        m.ty = ny * m.rangeY;
        this.startMagnetLoop();
    }
    triggerMagnetPulse(m) {
        const target = m.pulseTarget;
        if (!target)
            return;
        window.clearTimeout(m.pulseTimer);
        target.classList.remove('is-bend-pulse');
        void target.offsetWidth;
        target.classList.add('is-bend-pulse');
        m.pulseTimer = window.setTimeout(() => {
            target.classList.remove('is-bend-pulse');
            m.pulseTimer = 0;
        }, 235);
    }
    startMagnetLoop() {
        if (this.magnetRafId !== 0 || this.disposed)
            return;
        this.magnetLastMs = performance.now();
        this.magnetRafId = requestAnimationFrame(this.stepMagnets);
    }
    stepMagnets = (now) => {
        this.magnetRafId = 0;
        if (this.disposed)
            return;
        if (prefersReducedMotion() || isTouchOnlyDevice()) {
            this.resetAllMagnetOffsets(true);
            return;
        }
        const dt = clamp((now - this.magnetLastMs) / 1000, 0.001, 0.045);
        this.magnetLastMs = now;
        let anyActive = false;
        for (const m of this.magnets) {
            const dx = m.tx - m.x;
            const dy = m.ty - m.y;
            if (Math.abs(dx) < 0.025 &&
                Math.abs(dy) < 0.025 &&
                Math.abs(m.vx) < 0.35 &&
                Math.abs(m.vy) < 0.35 &&
                m.blur < 0.015) {
                if (m.x !== m.tx || m.y !== m.ty || m.blur !== 0) {
                    m.x = m.tx;
                    m.y = m.ty;
                    m.vx = 0;
                    m.vy = 0;
                    m.blur = 0;
                    m.el.style.setProperty('--mag-x', m.x === 0 ? '0px' : `${m.x.toFixed(2)}px`);
                    m.el.style.setProperty('--mag-y', m.y === 0 ? '0px' : `${m.y.toFixed(2)}px`);
                    m.el.style.setProperty('--mag-blur', '0px');
                }
                continue;
            }
            const ax = dx * MAGNET_STIFFNESS - m.vx * MAGNET_DAMPING;
            const ay = dy * MAGNET_STIFFNESS - m.vy * MAGNET_DAMPING;
            m.vx += ax * dt;
            m.vy += ay * dt;
            m.x += m.vx * dt;
            m.y += m.vy * dt;
            const speed = Math.hypot(m.vx, m.vy);
            const targetBlur = speed > 14 ? clamp((speed - 14) / 110, 0, 1.4) : 0;
            m.blur += (targetBlur - m.blur) * (1 - Math.exp(-26 * dt));
            if (m.blur < 0.012 && targetBlur === 0)
                m.blur = 0;
            m.el.style.setProperty('--mag-x', `${m.x.toFixed(2)}px`);
            m.el.style.setProperty('--mag-y', `${m.y.toFixed(2)}px`);
            m.el.style.setProperty('--mag-blur', m.blur > 0 ? `${m.blur.toFixed(2)}px` : '0px');
            anyActive = true;
        }
        if (anyActive) {
            this.magnetRafId = requestAnimationFrame(this.stepMagnets);
        }
    };
    resetAllMagnetOffsets(immediate = false) {
        if (immediate || prefersReducedMotion() || isTouchOnlyDevice()) {
            cancelAnimationFrame(this.magnetRafId);
            this.magnetRafId = 0;
            for (const m of this.magnets) {
                m.rect = null;
                m.x = 0;
                m.y = 0;
                m.vx = 0;
                m.vy = 0;
                m.tx = 0;
                m.ty = 0;
                m.blur = 0;
                m.el.style.setProperty('--mag-x', '0px');
                m.el.style.setProperty('--mag-y', '0px');
                m.el.style.setProperty('--mag-blur', '0px');
            }
            return;
        }
        let needLoop = false;
        for (const m of this.magnets) {
            m.rect = null;
            if (m.tx !== 0 || m.ty !== 0 || Math.abs(m.x) > 0.02 || Math.abs(m.y) > 0.02 || m.blur > 0) {
                m.tx = 0;
                m.ty = 0;
                needLoop = true;
            }
        }
        if (needLoop) {
            this.startMagnetLoop();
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