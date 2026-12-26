import { ABOUT_CHAPTERS, ABOUT_GLSL_MODES, resolveAboutLocale, } from './aboutChapters.js';
import { DetroitZone, EugeneZone, LifeIsStrangeZone, MeKineticEngine, PortalZone, UndertaleZone, } from './meKinetic.js';
import { MeMedia3DLayer } from './meMedia3d.js';
import { TextScramble } from './scramble.js';
const GLSL_STORAGE_KEY = 'meGlslMode';
const CHAPTER_AUDIO_DEBOUNCE_MS = 350;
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
function createPixelHeartSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 9 8');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '18');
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
/**
 * Органичная ~3.5-витковая спираль перемотки времени Life is Strange (живые кривые Безье без тяжёлых SVG-фильтров).
 * Слой 1 — тихий след; Слой 2 — активная дуга (stroke-dashoffset); Слой 3 — маркер-колечко (getPointAtLength).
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
/**
 * Авторский компактный inline-SVG синей бабочки Морфо (Morpho menelaus) для финала главы Life is Strange.
 * Разбит на 3 отдельных SVG-слоя (wing-left, wing-right, body) с общей осью x=32, чтобы CSS perspective + rotateY
 * складывали крылья в честном 3D без артефактов во всех браузерах (Chrome, Safari, Firefox).
 */
function createBlueMorphoElement(onStartle) {
    const ns = 'http://www.w3.org/2000/svg';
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
        const gradId = `me-morpho-grad-${side}`;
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
        // Нижнее (заднее) крыло с мягким фестончатым краем
        const hind = document.createElementNS(ns, 'path');
        hind.setAttribute('d', 'M 31.3 28.4 C 24.4 28.2 15.8 30.2 12.2 33.8 C 9.8 36.2 11.1 40.3 13.8 42.9 ' +
            'C 16.0 45.1 17.8 48.2 21.0 48.4 C 24.4 48.6 27.6 44.5 29.6 40.6 C 30.7 38.4 31.3 35.8 31.4 33.0 Z');
        hind.setAttribute('fill', `url(#${gradId})`);
        hind.setAttribute('stroke', 'var(--morpho-edge)');
        hind.setAttribute('stroke-width', '1.45');
        hind.setAttribute('stroke-linejoin', 'round');
        // Верхнее (переднее) крыло с характерным вытянутым кончиком Морфо
        const fore = document.createElementNS(ns, 'path');
        fore.setAttribute('d', 'M 31.2 22.4 C 24.8 14.8 14.6 8.2 7.4 9.0 C 4.6 9.3 4.3 13.0 5.6 16.8 ' +
            'C 7.1 21.1 9.0 25.0 11.5 28.1 C 14.2 31.4 22.8 30.8 31.2 29.4 Z');
        fore.setAttribute('fill', `url(#${gradId})`);
        fore.setAttribute('stroke', 'var(--morpho-edge)');
        fore.setAttribute('stroke-width', '1.5');
        fore.setAttribute('stroke-linejoin', 'round');
        // Тонкие светлые жилки и 2 деликатных переливчатых блика (без неона)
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
    // Тельце и усики строго по центральной оси x=32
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
    btn.addEventListener('mouseenter', onStartle);
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onStartle();
    });
    return btn;
}
/**
 * Каноничное вращающееся височное LED-кольцо CyberLife (inline-SVG, чистые CSS-анимации без rAF).
 * Две вложенные группы вращения (base + hover boost) позволяют плавно ускорять кольцо на ховере без скачка фазы.
 */
function createCyberLifeLedRing() {
    const ns = 'http://www.w3.org/2000/svg';
    const wrap = el('span', 'me-cyberlife-led');
    wrap.setAttribute('aria-hidden', 'true');
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 36 36');
    svg.setAttribute('fill', 'none');
    svg.classList.add('me-cyberlife-svg');
    // Приглушённое базовое кольцо-подложка (окружность r=13 -> длина ≈ 81.68)
    const track = document.createElementNS(ns, 'circle');
    track.setAttribute('cx', '18');
    track.setAttribute('cy', '18');
    track.setAttribute('r', '13');
    track.classList.add('me-cyberlife-track');
    // Двухслойный вращатель: базовый темп + ускорение при наведении без скачка угла
    const spinBase = document.createElementNS(ns, 'g');
    spinBase.classList.add('me-cyberlife-spin-base');
    const spinBoost = document.createElementNS(ns, 'g');
    spinBoost.classList.add('me-cyberlife-spin-boost');
    const arcMain = document.createElementNS(ns, 'circle');
    arcMain.setAttribute('cx', '18');
    arcMain.setAttribute('cy', '18');
    arcMain.setAttribute('r', '13');
    arcMain.setAttribute('stroke-linecap', 'round');
    arcMain.setAttribute('stroke-dasharray', '25 57');
    arcMain.classList.add('me-cyberlife-arc-main');
    const arcTail = document.createElementNS(ns, 'circle');
    arcTail.setAttribute('cx', '18');
    arcTail.setAttribute('cy', '18');
    arcTail.setAttribute('r', '13');
    arcTail.setAttribute('stroke-linecap', 'round');
    arcTail.setAttribute('stroke-dasharray', '13 69');
    arcTail.setAttribute('stroke-dashoffset', '-29');
    arcTail.classList.add('me-cyberlife-arc-tail');
    const arcScan = document.createElementNS(ns, 'circle');
    arcScan.setAttribute('cx', '18');
    arcScan.setAttribute('cy', '18');
    arcScan.setAttribute('r', '13');
    arcScan.setAttribute('stroke-linecap', 'round');
    arcScan.setAttribute('stroke-dasharray', '7 75');
    arcScan.setAttribute('stroke-dashoffset', '-54');
    arcScan.classList.add('me-cyberlife-arc-scan');
    spinBoost.append(arcTail, arcScan, arcMain);
    spinBase.appendChild(spinBoost);
    svg.append(track, spinBase);
    wrap.appendChild(svg);
    return wrap;
}
export class AboutMeView {
    panel;
    host;
    audio;
    kinetic;
    media3d;
    locale;
    isDark;
    active = false;
    // Состояние активной главы и скрытого GLSL-переключателя (горячая клавиша G)
    activeChapterIdx = 0;
    scrollProgress = 0;
    glslMode = 'off';
    glslManualOverride = false;
    // Внешние хромы (деликатный scrim + кнопка ^ в правом нижнем углу)
    scrimEl;
    hudEl;
    hudTopBtn;
    // Элементы текущей локали
    chapterEls = [];
    chapterTops = [];
    kineticEls = [];
    kineticCenters = new Map();
    mediaCardSpecs = [];
    videoEls = [];
    morphoEl = null;
    lisChapterInView = false;
    morphoFlutterTimer = 0;
    detroitLedEl = null;
    detroitChapterInView = false;
    terrariaLogoEl = null;
    terrariaChapterInView = false;
    activeScrambles = new Set();
    staggerTimers = [];
    // Наблюдатели и таймеры
    chapterObserver = null;
    kineticObserver = null;
    videoObserver = null;
    resizeObserver = null;
    chapterRatios = new Map();
    kineticRatios = new Map();
    scrollRafId = 0;
    chapterAudioTimer = 0;
    lastScrollTop = 0;
    lastScrollMs = 0;
    disposed = false;
    constructor(options) {
        this.panel = options.panel;
        this.host = options.host;
        this.audio = options.audio;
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
        // 2) В правом нижнем углу — только аккуратная круглая стеклянная кнопка возврата наверх ^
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
    setActive(active) {
        if (this.disposed || active === this.active)
            return;
        this.active = active;
        this.scrimEl.classList.toggle('is-active', active);
        this.hudEl.classList.toggle('is-tab-active', active);
        this.kinetic.setTabActive(active);
        this.media3d.setActive(active);
        this.syncMorphoAnimationState();
        this.syncDetroitLedState();
        this.syncTerrariaLogoState();
        if (!active) {
            window.clearTimeout(this.chapterAudioTimer);
            this.chapterAudioTimer = 0;
            this.pauseAllVideos();
            this.resetGlobalMood();
            this.audio.resetMeAudio(0.45);
        }
        else {
            this.syncTallChapters();
            this.kinetic.measureAll();
            this.media3d.measureAll(false);
            this.scheduleScrollSync();
            this.syncActiveChapterVisuals();
            this.scheduleChapterAudio(ABOUT_CHAPTERS[this.activeChapterIdx] ?? ABOUT_CHAPTERS[0]);
        }
        this.dispatchStateEvent('me:visibility-change');
    }
    setLang(lang) {
        const nextLocale = resolveAboutLocale(lang);
        if (nextLocale === this.locale)
            return;
        this.locale = nextLocale;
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
        this.applyChapterAtmosphere(ABOUT_CHAPTERS[this.activeChapterIdx] ?? ABOUT_CHAPTERS[0]);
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
        const ch = ABOUT_CHAPTERS[this.activeChapterIdx] ?? ABOUT_CHAPTERS[0];
        return {
            active: this.active,
            chapterId: ch.id,
            side: ch.side,
            glslMode: this.glslMode,
            effectiveOptics: this.getEffectiveOptics(),
            scrollProgress: this.scrollProgress,
        };
    }
    scrollToTop() {
        window.clearTimeout(this.chapterAudioTimer);
        this.chapterAudioTimer = 0;
        this.audio.resetMeAudio(0.45);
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
        cancelAnimationFrame(this.scrollRafId);
        window.clearTimeout(this.chapterAudioTimer);
        window.clearTimeout(this.morphoFlutterTimer);
        this.morphoFlutterTimer = 0;
        this.clearStaggerTimers();
        this.teardownObservers();
        this.resizeObserver?.disconnect();
        this.resizeObserver = null;
        this.kinetic.dispose();
        this.media3d.dispose();
        this.activeScrambles.forEach((fx) => fx.cancel(true));
        this.activeScrambles.clear();
        this.audio.resetMeAudio(0.2);
        this.resetGlobalMood();
        this.scrimEl.remove();
        this.hudEl.remove();
    }
    // ───────────────────────────── рендер DOM ─────────────────────────────
    clearStaggerTimers() {
        for (const id of this.staggerTimers)
            window.clearTimeout(id);
        this.staggerTimers = [];
    }
    render() {
        this.teardownObservers();
        this.clearStaggerTimers();
        this.activeScrambles.forEach((fx) => fx.cancel(true));
        this.activeScrambles.clear();
        this.kinetic.clear();
        this.chapterEls = [];
        this.kineticEls = [];
        this.mediaCardSpecs = [];
        this.videoEls = [];
        this.morphoEl = null;
        this.lisChapterInView = false;
        this.detroitLedEl = null;
        this.detroitChapterInView = false;
        this.terrariaLogoEl = null;
        this.terrariaChapterInView = false;
        window.clearTimeout(this.morphoFlutterTimer);
        this.morphoFlutterTimer = 0;
        this.chapterRatios.clear();
        this.kineticRatios.clear();
        const frag = document.createDocumentFragment();
        const loc = this.locale;
        // ── SIDE A (спокойная визитка прямо на шёлковом GLSL-фоне, без коробок и без треклиста) ──
        const sideAChapter = ABOUT_CHAPTERS[0];
        const sideACopy = sideAChapter.copy[loc];
        const sideASection = el('article', 'me-chapter me-side-a');
        sideASection.id = `me-chapter-${sideAChapter.id}`;
        sideASection.dataset.chapterId = sideAChapter.id;
        sideASection.dataset.chapterIndex = '0';
        sideASection.dataset.side = 'A';
        const heroStage = el('div', 'me-side-a-stage');
        const topMeta = el('div', 'me-side-a-meta');
        const sideAKicker = el('span', 'panel-label me-kicker-hover', sideACopy.kicker);
        const kickerFx = new TextScramble(sideAKicker);
        this.activeScrambles.add(kickerFx);
        sideAKicker.addEventListener('pointerenter', (ev) => {
            if (ev.pointerType !== 'mouse')
                return;
            void kickerFx.runWave(sideACopy.kicker, { durationMs: 560, frontierSize: 3, skipIfRunning: true });
        });
        topMeta.appendChild(sideAKicker);
        const headlineWrap = el('div', 'me-headline-wrap me-headline-stepped me-title-underlined');
        const nameParts = sideACopy.title.split(' ');
        const lineA = nameParts[0] ?? sideACopy.title;
        const lineB = nameParts.slice(1).join(' ');
        const h2 = el('h2', 'me-display-title me-display-title--stepped');
        const spanA = el('span', 'me-step-line me-step-line--a', lineA);
        const spanB = el('span', 'me-step-line me-step-line--b', lineB);
        h2.append(spanA, spanB);
        const fxA = new TextScramble(spanA);
        const fxB = new TextScramble(spanB);
        this.activeScrambles.add(fxA);
        this.activeScrambles.add(fxB);
        headlineWrap.addEventListener('pointerenter', (ev) => {
            if (ev.pointerType !== 'mouse')
                return;
            if (fxA.isRunning || fxB.isRunning)
                return;
            void fxA.runWave(lineA, { durationMs: 600, frontierSize: 3, skipIfRunning: true });
            const tid = window.setTimeout(() => {
                if (!this.disposed) {
                    void fxB.runWave(lineB, { durationMs: 600, frontierSize: 3, skipIfRunning: true });
                }
            }, 90);
            this.staggerTimers.push(tid);
        });
        headlineWrap.appendChild(h2);
        const bioFlow = el('div', 'me-bio-flow');
        const firstBlock = sideACopy.blocks[0];
        if (firstBlock) {
            for (const para of firstBlock.body) {
                bioFlow.appendChild(el('p', 'me-prose', para));
            }
        }
        const bioFoot = el('div', 'me-bio-foot');
        const facts = loc === 'ru'
            ? ['Бишкек · Манас', 'C++ / OpenGL / GLSL / WASM', 'Linux']
            : ['Bishkek · Manas University', 'C++ / OpenGL / GLSL / WASM', 'Linux'];
        facts.forEach((fact, i) => {
            if (i > 0)
                bioFoot.appendChild(el('span', 'me-foot-dot', '·'));
            bioFoot.appendChild(el('span', 'me-mono-tag me-mono-dim', fact));
        });
        bioFlow.appendChild(bioFoot);
        heroStage.append(topMeta, headlineWrap, bioFlow);
        const introSnapEnd = el('span', 'me-chapter-snap-end');
        introSnapEnd.setAttribute('aria-hidden', 'true');
        sideASection.append(heroStage, introSnapEnd);
        this.chapterEls.push(sideASection);
        frag.appendChild(sideASection);
        // ── Кинетические главы на отдельных экранах с магнитным scroll-snap ──
        ABOUT_CHAPTERS.slice(1).forEach((ch, offset) => {
            const chapterIdx = offset + 1;
            const section = this.buildSideBChapter(ch, chapterIdx, loc);
            this.chapterEls.push(section);
            frag.appendChild(section);
        });
        this.host.replaceChildren(frag);
        this.syncTallChapters();
        this.setupObservers();
        this.kinetic.measureAll();
        this.media3d.setCards(this.mediaCardSpecs);
    }
    buildSideBChapter(ch, chapterIdx, loc) {
        const copy = ch.copy[loc];
        const section = el('article', `me-chapter me-side-b me-chapter--${ch.id} me-chapter--align-${ch.align}`);
        section.id = `me-chapter-${ch.id}`;
        section.dataset.chapterId = ch.id;
        section.dataset.chapterIndex = String(chapterIdx);
        section.dataset.side = 'B';
        section.dataset.optics = ch.optics;
        section.style.setProperty('--ch-accent-dark', ch.palette.accent);
        section.style.setProperty('--ch-accent-light', ch.palette.lightAccent);
        const inner = el('div', 'me-chapter-inner');
        const headWrap = el('header', 'me-chapter-head');
        let undertaleQuoteTextEl = null;
        // ── Построение уникального физического заголовка для каждой из 6 глав ──
        if (ch.kinetic === 'detroit') {
            const stage = el('div', 'me-kinetic-stage me-detroit-stage');
            stage.dataset.kineticId = 'detroit';
            const row = el('div', 'me-detroit-row');
            const h3 = el('h3', 'me-kinetic-title me-detroit-title', copy.title);
            const led = createCyberLifeLedRing();
            this.detroitLedEl = led;
            row.append(h3, led);
            stage.appendChild(row);
            headWrap.appendChild(stage);
            const zone = new DetroitZone(stage, h3, this.isDark);
            this.kinetic.register(zone);
            this.kineticEls.push(stage);
        }
        else if (ch.kinetic === 'portal') {
            const box = el('div', 'me-kinetic-stage me-portal-box');
            box.dataset.kineticId = 'portal2';
            const orangeSlit = el('span', 'me-portal-slit me-portal-slit--orange');
            orangeSlit.setAttribute('aria-hidden', 'true');
            const blueSlit = el('span', 'me-portal-slit me-portal-slit--blue');
            blueSlit.setAttribute('aria-hidden', 'true');
            const h3 = el('h3', 'me-kinetic-title me-portal-title');
            box.append(orangeSlit, h3, blueSlit);
            headWrap.appendChild(box);
            const zone = new PortalZone(box, box, h3, copy.title, this.isDark, () => this.kinetic.wakeZone('portal2'));
            this.kinetic.register(zone);
            this.kineticEls.push(box);
        }
        else if (ch.kinetic === 'terraria') {
            const stage = el('div', 'me-kinetic-stage me-terraria-stage');
            const h3 = el('h3', 'me-terraria-heading');
            const swayWrap = el('span', 'me-terraria-logo-sway');
            const breatheWrap = el('span', 'me-terraria-logo-breathe');
            const fallback = el('span', 'me-kinetic-title me-terraria-fallback', copy.title);
            fallback.hidden = true;
            const img = el('img', 'me-terraria-logo-img');
            img.alt = 'Terraria';
            img.decoding = 'async';
            img.draggable = false;
            const primarySrc = ch.logoSrc ?? '../assets/me/terraria-logo.png';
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
            this.terrariaLogoEl = stage;
        }
        else if (ch.kinetic === 'undertale') {
            const stage = el('div', 'me-kinetic-stage me-undertale-stage');
            stage.dataset.kineticId = 'undertale';
            const h3 = el('h3', 'me-kinetic-title me-undertale-title');
            const heart = el('span', 'me-ut-heart');
            heart.setAttribute('aria-hidden', 'true');
            heart.appendChild(createPixelHeartSvg());
            stage.append(h3, heart);
            headWrap.appendChild(stage);
            // Диалоговая строка "* ..." создаётся заранее и пропечатывается вместе с заголовком
            const quoteText = copy.blocks[0]?.quote ?? '';
            if (quoteText) {
                undertaleQuoteTextEl = el('p', 'me-ut-dialogue-text', quoteText);
            }
            const zone = new UndertaleZone(stage, stage, h3, heart, undertaleQuoteTextEl, copy.title, quoteText, this.isDark, () => this.kinetic.wakeZone('undertale'));
            this.kinetic.register(zone);
            this.kineticEls.push(stage);
        }
        else if (ch.kinetic === 'lis') {
            const stage = el('div', 'me-kinetic-stage me-lis-stage');
            stage.dataset.kineticId = 'lis';
            stage.title = copy.hint ?? (loc === 'ru' ? 'удерживай' : 'hold to rewind');
            const row = el('div', 'me-lis-row');
            const h3 = el('h3', 'me-kinetic-title me-lis-title');
            const spiral = createLisSpiralControl();
            row.append(h3, spiral.root);
            const hint = copy.hint ? el('span', 'me-lis-hint', copy.hint) : null;
            stage.appendChild(row);
            if (hint)
                stage.appendChild(hint);
            headWrap.appendChild(stage);
            const zone = new LifeIsStrangeZone(stage, stage, h3, hint, spiral, copy.title, this.isDark, () => this.kinetic.wakeZone('lis'));
            this.kinetic.register(zone);
            this.kineticEls.push(stage);
        }
        else if (ch.kinetic === 'eugene') {
            const stage = el('div', 'me-kinetic-stage me-eugene-stage');
            stage.dataset.kineticId = 'eugene';
            const h3 = el('h3', 'me-kinetic-title me-eugene-title');
            stage.appendChild(h3);
            headWrap.appendChild(stage);
            const zone = new EugeneZone(stage, h3, copy.title, this.audio, ch.audioMode === 'oneshot' ? ch.audioSrc : undefined, this.isDark, () => this.kinetic.wakeZone('eugene'));
            this.kinetic.register(zone);
            this.kineticEls.push(stage);
        }
        // Тихая подпись года + краткий подзаголовок
        const subRow = el('div', 'me-chapter-sub-row');
        subRow.append(el('p', 'me-chapter-sub', copy.subtitle), el('span', 'me-chapter-year', copy.kicker));
        headWrap.appendChild(subRow);
        // Спокойная, резкая одиночная колонка абзацев (никакого дёрганья на основном тексте)
        const proseWrap = el('div', 'me-chapter-prose');
        for (const block of copy.blocks) {
            for (const p of block.body) {
                proseWrap.appendChild(el('p', 'me-prose', p));
            }
            if (block.quote) {
                if (ch.kinetic === 'undertale' && undertaleQuoteTextEl) {
                    const dialog = el('div', 'me-ut-dialogue');
                    dialog.appendChild(undertaleQuoteTextEl);
                    proseWrap.appendChild(dialog);
                }
                else {
                    proseWrap.appendChild(el('blockquote', 'me-quote', block.quote));
                }
            }
        }
        // Спокойный второй план: медиа-карточки в стиле Photos + лёгкие стеклянные YouTube-фасады у Юджина
        const mediaWrap = this.buildMediaSection(ch, loc);
        inner.append(headWrap, proseWrap);
        if (mediaWrap)
            inner.appendChild(mediaWrap);
        if (ch.id === 'lis') {
            const morpho = createBlueMorphoElement(() => this.triggerMorphoFlutter());
            this.morphoEl = morpho;
            inner.appendChild(morpho);
        }
        const snapEnd = el('span', 'me-chapter-snap-end');
        snapEnd.setAttribute('aria-hidden', 'true');
        section.append(inner, snapEnd);
        return section;
    }
    /** Кэширует вертикальные координаты глав и кинетических заголовков + помечает высокие посты (> 100svh) — ноль DOM reflow при скролле. */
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
    }
    syncDetroitLedState() {
        if (!this.detroitLedEl)
            return;
        this.detroitLedEl.classList.toggle('is-in-view', this.active && this.detroitChapterInView);
    }
    syncTerrariaLogoState() {
        if (!this.terrariaLogoEl)
            return;
        this.terrariaLogoEl.classList.toggle('is-in-view', this.active && this.terrariaChapterInView);
    }
    syncMorphoAnimationState() {
        if (!this.morphoEl)
            return;
        const live = this.active && this.lisChapterInView;
        this.morphoEl.classList.toggle('is-in-view', live);
        if (!live) {
            window.clearTimeout(this.morphoFlutterTimer);
            this.morphoFlutterTimer = 0;
            this.morphoEl.classList.remove('is-fluttering');
        }
    }
    triggerMorphoFlutter() {
        if (!this.morphoEl || prefersReducedMotion())
            return;
        window.clearTimeout(this.morphoFlutterTimer);
        this.morphoEl.classList.remove('is-fluttering');
        void this.morphoEl.offsetWidth;
        this.morphoEl.classList.add('is-fluttering');
        this.morphoFlutterTimer = window.setTimeout(() => {
            this.morphoFlutterTimer = 0;
            this.morphoEl?.classList.remove('is-fluttering');
        }, 920);
    }
    buildMediaSection(ch, loc) {
        if (ch.media.length === 0)
            return null;
        const isTwoUp = ch.media.length === 2 && ch.media.every((m) => m.kind !== 'youtube');
        const isYoutubeShelf = ch.media.every((m) => m.kind === 'youtube');
        const container = el('div', isTwoUp
            ? 'me-media-grid me-media-grid--two'
            : isYoutubeShelf
                ? 'me-media-grid me-media-grid--youtube'
                : 'me-media-grid');
        for (const slot of ch.media) {
            if (slot.kind === 'youtube') {
                container.appendChild(this.buildYouTubeGlassCard(ch, slot, loc));
            }
            else {
                container.appendChild(this.buildPhotoCard(ch, slot, loc));
            }
        }
        return container;
    }
    /** Тонкая архивная рамка в стиле Photos с мелкой моно-подписью слева и штампом справа. */
    buildPhotoCard(ch, slot, loc) {
        const card = el('figure', 'me-photo-card');
        const hasSrc = Boolean(slot.src);
        const frame = el('div', hasSrc ? 'me-photo-window' : 'me-photo-window me-photo-window--quiet');
        frame.style.aspectRatio = slot.aspect;
        frame.dataset.glMedia = slot.id;
        frame.dataset.glKind = slot.kind;
        frame.dataset.glOptics = ch.optics;
        frame.dataset.chapter = ch.id;
        let imgEl = null;
        let videoEl = null;
        if (slot.src && slot.kind === 'video') {
            const video = el('video', 'me-media-el');
            video.muted = true;
            video.loop = true;
            video.playsInline = true;
            video.preload = 'none';
            if (slot.poster)
                video.poster = slot.poster;
            video.src = slot.src;
            this.videoEls.push(video);
            videoEl = video;
            frame.appendChild(video);
        }
        else if (slot.src && slot.kind === 'image') {
            const img = el('img', 'me-media-el');
            img.src = slot.src;
            img.alt = slot.caption[loc];
            img.loading = 'lazy';
            img.decoding = 'async';
            imgEl = img;
            frame.appendChild(img);
        }
        else {
            frame.appendChild(el('div', `me-quiet-surface me-quiet-surface--${ch.id}`));
        }
        const foot = el('figcaption', 'me-photo-foot');
        foot.append(el('span', 'me-photo-caption', slot.caption[loc]), el('span', 'me-photo-stamp', slot.metaStamp));
        card.append(frame, foot);
        this.mediaCardSpecs.push({
            id: slot.id,
            chapterId: ch.id,
            kind: slot.kind,
            frameStyle: 'photo',
            el: card,
            windowEl: frame,
            imgEl,
            videoEl,
            accentDark: ch.palette.accent,
            accentLight: ch.palette.lightAccent,
        });
        return card;
    }
    /** Лёгкий стеклянный превью-фасад YouTube без eager <iframe> (в стиле стекла шапки). */
    buildYouTubeGlassCard(ch, slot, loc) {
        const href = slot.url ??
            (slot.youtubeId ? `https://www.youtube.com/watch?v=${slot.youtubeId}` : 'https://www.youtube.com');
        const link = el('a', 'me-yt-glass-card');
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        const thumb = el('div', 'me-yt-glass-thumb');
        thumb.style.aspectRatio = slot.aspect;
        thumb.dataset.glMedia = slot.id;
        thumb.dataset.glKind = 'youtube';
        thumb.dataset.glOptics = ch.optics;
        thumb.dataset.chapter = ch.id;
        let imgEl = null;
        if (slot.poster || slot.src) {
            const img = el('img', 'me-media-el');
            img.src = slot.poster ?? slot.src ?? '';
            img.alt = slot.caption[loc];
            img.loading = 'lazy';
            img.decoding = 'async';
            imgEl = img;
            thumb.appendChild(img);
        }
        else {
            thumb.appendChild(el('div', 'me-quiet-surface me-quiet-surface--eugene'));
        }
        const playBadge = el('span', 'me-yt-play-badge');
        playBadge.setAttribute('aria-hidden', 'true');
        playBadge.appendChild(createYouTubePlaySvg());
        thumb.appendChild(playBadge);
        const meta = el('div', 'me-yt-glass-meta');
        const headRow = el('div', 'me-yt-glass-head');
        headRow.append(el('span', 'me-yt-glass-title', slot.title?.[loc] ?? 'YouTube'), el('span', 'me-yt-glass-stamp', slot.metaStamp));
        meta.append(headRow, el('span', 'me-yt-glass-caption', slot.caption[loc]));
        link.append(thumb, meta);
        this.mediaCardSpecs.push({
            id: slot.id,
            chapterId: ch.id,
            kind: 'youtube',
            frameStyle: 'youtube',
            el: link,
            windowEl: thumb,
            imgEl,
            videoEl: null,
            accentDark: ch.palette.accent,
            accentLight: ch.palette.lightAccent,
        });
        return link;
    }
    // ───────────────────────────── observers & scroll ─────────────────────────────
    setupObservers() {
        this.chapterObserver = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                const target = entry.target;
                const idx = Number(target.dataset.chapterIndex ?? -1);
                if (idx >= 0) {
                    this.chapterRatios.set(idx, entry.isIntersecting ? entry.intersectionRatio : 0);
                }
                if (target.dataset.chapterId === 'detroit') {
                    this.detroitChapterInView = entry.isIntersecting;
                    this.syncDetroitLedState();
                }
                if (target.dataset.chapterId === 'terraria') {
                    this.terrariaChapterInView = entry.isIntersecting;
                    this.syncTerrariaLogoState();
                }
                if (target.dataset.chapterId === 'lis') {
                    this.lisChapterInView = entry.isIntersecting;
                    this.syncMorphoAnimationState();
                }
            }
            this.pickActiveChapterFromRatios();
        }, {
            root: this.panel,
            threshold: [0, 0.15, 0.35, 0.6, 0.85],
            rootMargin: '-14% 0px -28% 0px',
        });
        this.chapterEls.forEach((node) => this.chapterObserver?.observe(node));
        // Жёсткое правило производительности: одновременно симулируется строго 1 активный заголовок в центре viewport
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
                    if (entry.isIntersecting && this.active) {
                        void vid.play().catch(() => { });
                    }
                    else {
                        vid.pause();
                    }
                }
            }, {
                root: this.panel,
                threshold: 0.08,
            });
            this.videoEls.forEach((v) => this.videoObserver?.observe(v));
        }
    }
    teardownObservers() {
        this.chapterObserver?.disconnect();
        this.chapterObserver = null;
        this.kineticObserver?.disconnect();
        this.kineticObserver = null;
        this.videoObserver?.disconnect();
        this.videoObserver = null;
    }
    pauseAllVideos() {
        for (const v of this.videoEls) {
            if (!v.paused)
                v.pause();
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
    pickActiveChapterFromRatios() {
        if (this.panel.scrollTop < Math.max(120, this.panel.clientHeight * 0.35)) {
            this.setActiveChapter(0);
            return;
        }
        let bestIdx = this.activeChapterIdx;
        let bestScore = -1;
        for (const [idx, ratio] of this.chapterRatios.entries()) {
            if (ratio > bestScore) {
                bestScore = ratio;
                bestIdx = idx;
            }
        }
        if (bestScore > 0.04) {
            this.setActiveChapter(bestIdx);
        }
    }
    setActiveChapter(idx) {
        const clamped = Math.max(0, Math.min(ABOUT_CHAPTERS.length - 1, idx));
        if (clamped === this.activeChapterIdx)
            return;
        this.activeChapterIdx = clamped;
        this.syncActiveChapterVisuals();
        if (this.active) {
            this.scheduleChapterAudio(ABOUT_CHAPTERS[clamped] ?? ABOUT_CHAPTERS[0]);
        }
        this.dispatchStateEvent('me:chapter-change');
    }
    scheduleChapterAudio(ch) {
        window.clearTimeout(this.chapterAudioTimer);
        this.chapterAudioTimer = 0;
        if (ch.side === 'A') {
            this.audio.resetMeAudio(0.45);
            return;
        }
        // Чистое ручное управление: loop-трек мягко кроссфейдит через GainNode; oneshot у Юджина играет внутри EugeneZone
        this.chapterAudioTimer = window.setTimeout(() => {
            this.chapterAudioTimer = 0;
            if (!this.active || this.disposed)
                return;
            const cur = ABOUT_CHAPTERS[this.activeChapterIdx];
            if (!cur || cur.id !== ch.id || cur.side !== 'B')
                return;
            if (!cur.audioSrc || cur.audioMode === 'oneshot') {
                void this.audio.setMeChapterAudio(null);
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
                if (started && !this.disposed && this.active && cur.id === 'eugene') {
                    this.kinetic.wakeZone('eugene');
                }
            });
        }, CHAPTER_AUDIO_DEBOUNCE_MS);
    }
    bindScroll() {
        this.panel.addEventListener('scroll', this.onPanelScroll, { passive: true });
    }
    onPanelScroll = () => {
        if (this.active) {
            this.media3d.notifyScroll();
        }
        this.scheduleScrollSync();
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
        // Кнопка ^ в правом нижнем углу появляется, как только вошли в главы ниже визитки (читаем из кэша без reflow)
        const firstChapterTop = this.chapterTops[1] ?? viewH * 0.85;
        const pastIntro = top > Math.max(120, firstChapterTop - viewH * 0.45);
        this.hudEl.classList.toggle('is-visible', this.active && pastIntro);
        // Обновляем активную кинетическую зону и активную главу при быстром скролле
        this.pickActiveKineticZone();
        if (top < Math.max(80, firstChapterTop - viewH * 0.36) && this.activeChapterIdx !== 0) {
            this.setActiveChapter(0);
        }
        else if (this.chapterTops.length > 1) {
            const probeY = top + viewH * 0.42;
            let matched = 0;
            for (let i = 0; i < this.chapterTops.length; i++) {
                if ((this.chapterTops[i] ?? Infinity) <= probeY) {
                    matched = i;
                }
            }
            if (matched !== this.activeChapterIdx) {
                this.setActiveChapter(matched);
            }
        }
    }
    // ───────────────────────────── атмосфера & HUD ─────────────────────────────
    syncActiveChapterVisuals() {
        const ch = ABOUT_CHAPTERS[this.activeChapterIdx] ?? ABOUT_CHAPTERS[0];
        this.syncGlslAttribute();
        this.applyChapterAtmosphere(ch);
    }
    applyChapterAtmosphere(ch) {
        const showSideBMood = this.active && ch.side === 'B';
        if (!showSideBMood) {
            this.resetGlobalMood();
            return;
        }
        const p = ch.palette;
        const primary = this.isDark ? p.primary : p.lightPrimary;
        const secondary = this.isDark ? p.secondary : p.lightSecondary;
        const accent = this.isDark ? p.accent : p.lightAccent;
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
        const ch = ABOUT_CHAPTERS[this.activeChapterIdx] ?? ABOUT_CHAPTERS[0];
        return ch.optics;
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