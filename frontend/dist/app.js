import { AboutMeView } from './aboutMe.js';
import { AudioController } from './audio.js';
import { CassetteScene } from './cassette3d.js';
import { HeaderNavController } from './headerNav.js';
import { applyTranslations, getInitialLang, getNextLang, t } from './i18n.js';
import { applyPearlPalette, generatePearlPalette, updateAccentByPhase } from './palette.js';
import { PagerScene } from './pager3d.js';
import { PhotosScene } from './photos3d.js';
import { Playlist } from './playlist.js';
import { ProjectsView } from './projects.js';
import { TextScramble } from './scramble.js';
import './types.js';
const VELOCITY_SCALE = 0.00018;
const MAX_DISTORTION = 0.24;
const ATTACK_SPEED = 16;
const DECAY_SPEED = 6.5;
const HUE_STIR_SENSITIVITY = 0.35;
const HUE_IDLE_DRIFT = 0.07;
const HUE_SMOOTH = 1.0;
const ZERO_AUDIO_BANDS = { bass: 0, mid: 0, high: 0, pulse: 0 };
function initHomeScramble(isDeckScrolling) {
    const heroName = document.querySelector('.hero-name');
    const titleEls = Array.from(document.querySelectorAll('.scramble-title'));
    const subEls = Array.from(document.querySelectorAll('.scramble-sub'));
    const titlePairs = titleEls.map((el) => ({ el, fx: new TextScramble(el) }));
    const subPairs = subEls.map((el) => ({ el, fx: new TextScramble(el) }));
    let staggerTimers = [];
    const clearStagger = () => {
        for (const id of staggerTimers)
            window.clearTimeout(id);
        staggerTimers = [];
    };
    const runTitles = (force = false) => {
        if (!force && titlePairs.some(({ fx }) => fx.isRunning))
            return;
        clearStagger();
        titlePairs.forEach(({ el, fx }, idx) => {
            const targetText = el.dataset.value ?? el.textContent ?? '';
            const run = () => {
                void fx.runWave(targetText, {
                    durationMs: 640,
                    frontierSize: 3,
                    skipIfRunning: !force,
                });
            };
            if (idx === 0) {
                run();
            }
            else {
                staggerTimers.push(window.setTimeout(run, idx * 95));
            }
        });
    };
    const runSubs = (force = false) => {
        subPairs.forEach(({ el, fx }) => {
            const targetText = el.dataset.value ?? el.textContent ?? '';
            void fx.runWave(targetText, {
                durationMs: 580,
                frontierSize: 3,
                skipIfRunning: !force,
            });
        });
    };
    const replayAll = (force = false) => {
        runTitles(force);
        runSubs(force);
    };
    const scheduleInitialReplay = () => {
        window.setTimeout(() => {
            replayAll(true);
        }, 120);
    };
    if (window.__sitePreloader && !window.__sitePreloader.isDone()) {
        window.addEventListener('site-preloader-done', scheduleInitialReplay, { once: true });
    }
    else {
        window.setTimeout(() => {
            replayAll(true);
        }, 220);
    }
    heroName?.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse' || isDeckScrolling())
            return;
        runTitles(false);
    });
    subPairs.forEach(({ el, fx }) => {
        el.addEventListener('pointerenter', (e) => {
            if (e.pointerType !== 'mouse' || isDeckScrolling())
                return;
            const targetText = el.dataset.value ?? el.textContent ?? '';
            void fx.runWave(targetText, {
                durationMs: 580,
                frontierSize: 3,
                skipIfRunning: true,
            });
        });
    });
    return { replayAll };
}
function bootstrap() {
    window.__sitePreloader?.markStage('dom');
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
        void document.fonts.ready
            .then(() => {
            window.__sitePreloader?.markStage('fonts');
        })
            .catch(() => {
            window.__sitePreloader?.markStage('fonts');
        });
    }
    else {
        window.__sitePreloader?.markStage('fonts');
    }
    let currentLang = getInitialLang();
    let langSwirlDir = 1;
    const savedTheme = (() => {
        try {
            return localStorage.getItem('theme');
        }
        catch {
            return null;
        }
    })();
    let isDark = savedTheme === 'dark'
        ? true
        : savedTheme === 'light'
            ? false
            : (window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
    let activePalette = generatePearlPalette(isDark);
    let cassetteScene = null;
    let aboutMeView = null;
    let projectsView = null;
    let photosScene = null;
    let contactPager = null;
    let headerNav = null;
    let isModalFocused = false;
    const reducedMotionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let isReducedMotion = reducedMotionMq?.matches ?? false;
    reducedMotionMq?.addEventListener('change', () => {
        isReducedMotion = reducedMotionMq.matches;
        window.setReducedMotion?.(isReducedMotion ? 1 : 0);
        headerNav?.refreshLayout(false);
    });
    function syncTheme(withSwirl = false) {
        document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
        applyPearlPalette(activePalette);
        window.setDarkMode?.(isDark ? 1 : 0);
        if (withSwirl)
            window.triggerSwirl?.(isDark ? 1.35 : -1.35);
        cassetteScene?.setTheme(isDark, activePalette.cssBg);
        cassetteScene?.setAccent(activePalette.cssAccent);
        aboutMeView?.setTheme(isDark);
        projectsView?.setTheme(isDark);
        photosScene?.setTheme(isDark);
        contactPager?.setTheme(isDark);
        contactPager?.setAccent(activePalette.cssAccent);
        headerNav?.setTheme(isDark);
        const btn = document.getElementById('theme-btn');
        if (btn) {
            const label = btn.querySelector('.btn-label') ?? btn;
            label.textContent = t(currentLang, isDark ? 'theme.light' : 'theme.dark');
        }
    }
    let bootstrapped = false;
    applyTranslations(currentLang);
    syncTheme(false);
    const onWasmReady = () => {
        window.resizeGLCanvas?.();
        window.setReducedMotion?.(isReducedMotion ? 1 : 0);
        syncTheme(false);
        if (bootstrapped)
            syncBgLoopPolicy();
    };
    window.addEventListener('wasm-ready', onWasmReady);
    if (window.__wasmReady) {
        onWasmReady();
    }
    function toggleSiteTheme() {
        isDark = !isDark;
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
        activePalette = generatePearlPalette(isDark);
        syncTheme(true);
    }
    document.getElementById('theme-btn')?.addEventListener('click', toggleSiteTheme);
    const PAGE_KEYS = [
        'nav.home',
        'nav.music',
        'nav.me',
        'nav.dev',
        'nav.photos',
        'nav.contact',
    ];
    const HOME_PAGE_INDEX = 0;
    const MUSIC_PAGE_INDEX = 1;
    const ME_PAGE_INDEX = 2;
    const DEV_PAGE_INDEX = 3;
    const PHOTOS_PAGE_INDEX = 4;
    const CONTACT_PAGE_INDEX = 5;
    const deck = document.getElementById('deck');
    const panels = deck ? Array.from(deck.querySelectorAll('.panel')) : [];
    const header = document.querySelector('.header');
    const navShell = document.getElementById('nav-shell');
    const headerNavEl = document.getElementById('header-nav');
    const navIndicator = document.getElementById('nav-indicator');
    const headerCarousel = document.getElementById('header-carousel');
    const headerCarouselTrack = document.getElementById('header-carousel-track');
    const headerCarouselButtons = Array.from(document.querySelectorAll('.header-carousel-btn'));
    const homeFoot = document.getElementById('home-foot');
    const pullCue = document.getElementById('pull-cue');
    const pullCueLabel = pullCue?.querySelector('.pull-cue-label');
    const navButtons = Array.from(document.querySelectorAll('.nav-btn'));
    const langBtn = document.getElementById('lang-btn');
    const headerAudio = document.querySelector('.header-audio');
    const headerSep = document.querySelector('.header-sep');
    const audioPrevBtn = document.getElementById('audio-prev-btn');
    const audioNextBtn = document.getElementById('audio-next-btn');
    const audioPlayBtn = document.getElementById('audio-play-btn');
    const musicBottomBar = document.getElementById('music-bottom-bar');
    const musicPrevBtn = document.getElementById('music-prev-btn');
    const musicNextBtn = document.getElementById('music-next-btn');
    const musicGridBtn = document.getElementById('music-grid-btn');
    const musicShuffleBtn = document.getElementById('music-shuffle-btn');
    let pageProgress = 0;
    let lastPageProgress = 0;
    let isDeckScrolling = false;
    let isProgrammaticScroll = false;
    let programmaticTargetPage = -1;
    let lastNavPage = -1;
    let deckScrollTimer = 0;
    function getActivePageIndex() {
        return Math.max(0, Math.min(PAGE_KEYS.length - 1, Math.round(pageProgress)));
    }
    function getWrappedPageIndex(pageIdx) {
        const total = PAGE_KEYS.length;
        return ((pageIdx % total) + total) % total;
    }
    function getNextPageIndex(pageIdx) {
        return getWrappedPageIndex(pageIdx + 1);
    }
    function syncDynamicLabels() {
        const active = programmaticTargetPage >= 0 ? programmaticTargetPage : getActivePageIndex();
        if (pullCueLabel) {
            const nextKey = PAGE_KEYS[getNextPageIndex(active)];
            pullCueLabel.textContent = nextKey ? t(currentLang, nextKey) : '';
        }
        const themeBtn = document.getElementById('theme-btn');
        if (themeBtn) {
            const label = themeBtn.querySelector('.btn-label') ?? themeBtn;
            label.textContent = t(currentLang, isDark ? 'theme.light' : 'theme.dark');
        }
        const viewerCloseBtn = document.getElementById('photo-viewer-close');
        if (viewerCloseBtn) {
            const closeLabel = t(currentLang, 'photos.closeAria');
            viewerCloseBtn.setAttribute('aria-label', closeLabel);
            viewerCloseBtn.title = closeLabel;
        }
    }
    // Глобальный аудио-контроллер + плейлист с нативным ID3v2 парсером + 3D-сцена кассет
    const audio = new AudioController();
    const playlist = new Playlist();
    let headerScrollHidden = false;
    let headerCursorNearTop = false;
    let lastHeaderPage = 0;
    let isCassetteStowed = false;
    const panelLastScrollTop = new WeakMap();
    function syncHeaderVisibility() {
        if (!header)
            return;
        if (isModalFocused) {
            header.classList.add('is-auto-hidden');
            return;
        }
        const active = getActivePageIndex();
        const keepVisibleForOutro = active === ME_PAGE_INDEX && Boolean(aboutMeView?.isInOutro());
        const shouldHide = active !== MUSIC_PAGE_INDEX && !keepVisibleForOutro && headerScrollHidden && !headerCursorNearTop;
        header.classList.toggle('is-auto-hidden', shouldHide);
    }
    function setModalFocus(active) {
        isModalFocused = active;
        document.documentElement.classList.toggle('is-modal-open', active);
        if (!active) {
            document.documentElement.classList.remove('is-photo-viewer-open');
        }
        audio.setModalFocus(active);
        syncHeaderVisibility();
        syncBgLoopPolicy();
    }
    window.setModalFocus = setModalFocus;
    const musicStage = document.getElementById('music-stage');
    const musicShelvesEl = document.getElementById('music-shelves');
    const musicHint = document.getElementById('music-hint');
    const musicEmpty = document.getElementById('music-empty');
    let activeShelfTag = null;
    let syncScrubberHook = null;
    const captionRoot = document.getElementById('music-caption');
    const captionTitle = document.getElementById('music-caption-title');
    const captionArtist = document.getElementById('music-caption-artist');
    const captionTime = document.getElementById('music-caption-time');
    const captionProgress = document.getElementById('music-caption-progress');
    const captionProgressFill = document.getElementById('music-caption-progress-fill');
    const caption = captionRoot && captionTitle && captionArtist && captionTime
        ? {
            root: captionRoot,
            title: captionTitle,
            artist: captionArtist,
            time: captionTime,
            progress: captionProgress,
            progressFill: captionProgressFill,
        }
        : null;
    if (captionProgress) {
        let seekingPointerId = -1;
        let downClientX = 0;
        let lastClientX = 0;
        let lastMoveTime = 0;
        let didDrag = false;
        let smoothedSpeed = 0;
        let downStartRatio = 0;
        const ratioFromClientX = (clientX) => {
            const rect = captionProgress.getBoundingClientRect();
            if (rect.width <= 0)
                return 0;
            return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
        };
        const seekAt = (clientX) => {
            const ratio = ratioFromClientX(clientX);
            audio.seek(ratio);
            if (captionProgressFill) {
                captionProgressFill.style.transform = `scaleX(${ratio.toFixed(3)})`;
            }
            return ratio;
        };
        captionProgress.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            e.preventDefault();
            const dur = audio.getDuration();
            downStartRatio = dur > 0 ? Math.max(0, Math.min(1, audio.getPosition() / dur)) : 0;
            seekingPointerId = e.pointerId;
            downClientX = e.clientX;
            lastClientX = e.clientX;
            lastMoveTime = performance.now();
            didDrag = false;
            smoothedSpeed = 0;
            captionProgress.classList.add('is-dragging');
            captionProgress.setPointerCapture(e.pointerId);
            audio.setProgressScrubbing(true);
            seekAt(e.clientX);
        });
        captionProgress.addEventListener('pointermove', (e) => {
            if (e.pointerId !== seekingPointerId)
                return;
            e.stopPropagation();
            const now = performance.now();
            const dtMs = Math.max(4, now - lastMoveTime);
            const dx = e.clientX - lastClientX;
            if (!didDrag && Math.abs(e.clientX - downClientX) > 3) {
                didDrag = true;
            }
            seekAt(e.clientX);
            if (didDrag) {
                const rectW = Math.max(60, captionProgress.getBoundingClientRect().width);
                const rawVel = ((dx / rectW) / (dtMs / 1000)) * 1.35;
                const dirBias = dx === 0 ? 0 : Math.sign(dx) * Math.min(0.35, Math.abs(dx) * 0.08);
                const inst = Math.max(-1, Math.min(1, rawVel + dirBias));
                smoothedSpeed += (inst - smoothedSpeed) * 0.35;
                cassetteScene?.setProgressBarScrub(true, smoothedSpeed);
            }
            lastClientX = e.clientX;
            lastMoveTime = now;
        });
        const endSeek = (e) => {
            if (e.pointerId !== seekingPointerId)
                return;
            e.stopPropagation();
            const wasClick = !didDrag && e.type === 'pointerup';
            const clickedRatio = ratioFromClientX(e.clientX);
            seekingPointerId = -1;
            didDrag = false;
            smoothedSpeed = 0;
            captionProgress.classList.remove('is-dragging');
            if (captionProgress.hasPointerCapture(e.pointerId)) {
                captionProgress.releasePointerCapture(e.pointerId);
            }
            audio.setProgressScrubbing(false);
            cassetteScene?.setProgressBarScrub(false, 0);
            if (wasClick) {
                const dir = clickedRatio >= downStartRatio ? 1 : -1;
                cassetteScene?.pulseProgressBarSeek(dir);
            }
        };
        captionProgress.addEventListener('pointerup', endSeek);
        captionProgress.addEventListener('pointercancel', endSeek);
        window.addEventListener('blur', () => {
            if (seekingPointerId === -1)
                return;
            seekingPointerId = -1;
            didDrag = false;
            smoothedSpeed = 0;
            captionProgress.classList.remove('is-dragging');
            audio.setProgressScrubbing(false);
            cassetteScene?.setProgressBarScrub(false, 0);
        });
        captionProgress.addEventListener('touchstart', (e) => {
            e.stopPropagation();
        }, { passive: false });
        captionProgress.addEventListener('touchmove', (e) => {
            e.stopPropagation();
            if (e.cancelable)
                e.preventDefault();
        }, { passive: false });
        captionProgress.addEventListener('keydown', (e) => {
            const dur = audio.getDuration();
            if (dur <= 0)
                return;
            const cur = audio.getPosition();
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                e.stopPropagation();
                audio.seek((cur + 5) / dur);
                cassetteScene?.pulseProgressBarSeek(1);
            }
            else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                e.stopPropagation();
                audio.seek((cur - 5) / dur);
                cassetteScene?.pulseProgressBarSeek(-1);
            }
        });
    }
    if (musicStage) {
        try {
            cassetteScene = new CassetteScene({
                host: musicStage,
                audio,
                caption,
                hint: musicHint,
                onStateChange: (sceneState) => {
                    isCassetteStowed = sceneState === 'GRID';
                    syncHeaderAudioUI(audio.getState());
                    syncScrubberHook?.();
                },
                onRackChange: () => {
                    syncScrubberHook?.();
                },
                onTrackVisible: (track) => {
                    void playlist.ensureTrackCover(track);
                },
                onShuffleTracks: () => {
                    playlist.shuffleTracks();
                },
                onMotionChange: (active) => {
                    if (active !== isMusicMotionActive) {
                        isMusicMotionActive = active;
                        syncBgLoopPolicy();
                    }
                },
            });
            cassetteScene.setTheme(isDark, activePalette.cssBg);
            cassetteScene.setAccent(activePalette.cssAccent);
            isCassetteStowed = cassetteScene.getState() === 'GRID';
        }
        catch {
            cassetteScene = null;
        }
    }
    const mePanel = document.getElementById('panel-me');
    const meStage = document.getElementById('me-stage');
    if (mePanel && meStage) {
        try {
            aboutMeView = new AboutMeView({
                panel: mePanel,
                host: meStage,
                audio,
                lang: currentLang,
                isDark,
            });
            mePanel.addEventListener('me:outro-change', () => {
                syncHeaderVisibility();
            });
        }
        catch {
            aboutMeView = null;
        }
    }
    const devPanel = document.getElementById('panel-dev');
    const devStage = document.getElementById('dev-stage');
    const projectModal = document.getElementById('project-modal');
    if (devPanel && devStage && projectModal) {
        try {
            projectsView = new ProjectsView({
                panel: devPanel,
                host: devStage,
                dialog: projectModal,
                audio,
                lang: currentLang,
                isDark,
                onModalChange: (open) => {
                    setModalFocus(open);
                },
            });
        }
        catch {
            projectsView = null;
        }
    }
    const photosPanel = document.getElementById('panel-photos');
    const photosTrack = document.getElementById('photos-scroll-track');
    const photosStage = document.getElementById('photos-stage');
    const photosHeroTitle = document.getElementById('photos-hero-title');
    const viewerHudRoot = document.getElementById('photo-viewer-hud');
    const viewerCloseBtn = document.getElementById('photo-viewer-close');
    const viewerMetaWrap = document.getElementById('photo-viewer-meta');
    const viewerMetaLine = document.getElementById('photo-viewer-line');
    const viewerMetaNote = document.getElementById('photo-viewer-note');
    const viewerHud = viewerHudRoot && viewerCloseBtn && viewerMetaWrap && viewerMetaLine && viewerMetaNote
        ? {
            root: viewerHudRoot,
            closeBtn: viewerCloseBtn,
            metaWrap: viewerMetaWrap,
            metaLine: viewerMetaLine,
            metaNote: viewerMetaNote,
        }
        : null;
    if (photosPanel && photosTrack && photosStage) {
        try {
            photosScene = new PhotosScene({
                panel: photosPanel,
                track: photosTrack,
                stage: photosStage,
                heroTitle: photosHeroTitle,
                viewerHud,
                onViewerChange: (open) => {
                    document.documentElement.classList.toggle('is-photo-viewer-open', open);
                    setModalFocus(open);
                },
            });
            photosScene.setTheme(isDark);
            photosScene.setLang(currentLang);
        }
        catch {
            photosScene = null;
        }
    }
    let lastMuffled = null;
    let lastHomeActive = null;
    let lastMusicVisible = null;
    let lastMeActive = null;
    let lastPhotosVisible = null;
    let lastContactVisible = null;
    let lastContactActive = null;
    let homeScramble = null;
    let isMusicMotionActive = false;
    let isPagerMotionActive = false;
    let isDeckScrollingBg = false;
    function syncBgLoopPolicy() {
        if (document.hidden) {
            window.setBgPaused?.(true);
            return;
        }
        window.setBgPaused?.(false);
        const isMobile = (window.matchMedia?.('(pointer: coarse)').matches ?? false) ||
            Math.min(window.innerWidth, window.innerHeight) < 768;
        const has3DActive = Boolean(lastMusicVisible || lastPhotosVisible || lastContactVisible || isModalFocused);
        const heavyMotion = isDeckScrollingBg ||
            (isMusicMotionActive && Boolean(lastMusicVisible)) ||
            (isPagerMotionActive && Boolean(lastContactVisible));
        // Разводим два WebGL-контекста: не даём фону молотить 60–120 FPS одновременно с 3D-сценами и свайпами
        if (isReducedMotion) {
            window.setBgTargetFps?.(15);
        }
        else if (heavyMotion) {
            window.setBgTargetFps?.(isMobile ? 15 : 20);
        }
        else if (has3DActive) {
            window.setBgTargetFps?.(isMobile ? 24 : 30);
        }
        else {
            window.setBgTargetFps?.(isMobile ? 45 : 60);
        }
    }
    function syncMusicPageLifecycle() {
        const active = getActivePageIndex();
        if (active !== lastHeaderPage) {
            lastHeaderPage = active;
            headerScrollHidden = false;
            syncHeaderVisibility();
            syncHeaderAudioUI(audio.getState());
        }
        // Эффект «соседней комнаты» работает только на 00 // Home (и при модальном фокусе внутри audio.ts)
        const shouldMuffle = active === HOME_PAGE_INDEX;
        if (shouldMuffle !== lastMuffled) {
            const initial = lastMuffled === null;
            lastMuffled = shouldMuffle;
            audio.setMuffle(shouldMuffle, initial ? 0 : shouldMuffle ? 0.68 : 0.52);
        }
        let bgPolicyDirty = false;
        const isDeckMoving = Math.abs(pageProgress - Math.round(pageProgress)) > 0.004;
        if (isDeckMoving !== isDeckScrollingBg) {
            isDeckScrollingBg = isDeckMoving;
            bgPolicyDirty = true;
        }
        const musicDist = Math.abs(pageProgress - MUSIC_PAGE_INDEX);
        const photosDist = Math.abs(pageProgress - PHOTOS_PAGE_INDEX);
        const musicVisible = musicDist < 0.995 || (isDeckMoving && musicDist <= 1.15);
        if (musicVisible !== lastMusicVisible) {
            lastMusicVisible = musicVisible;
            cassetteScene?.setVisible(musicVisible);
            bgPolicyDirty = true;
        }
        const homeActive = active === HOME_PAGE_INDEX && Math.abs(pageProgress - HOME_PAGE_INDEX) < 0.35;
        if (homeActive !== lastHomeActive) {
            const wasTracked = lastHomeActive !== null;
            lastHomeActive = homeActive;
            if (homeActive && wasTracked) {
                homeScramble?.replayAll(false);
            }
        }
        const mePanelEl = panels[ME_PAGE_INDEX];
        const rawMeVis = deck && mePanelEl && deck.clientWidth > 0
            ? Math.max(0, Math.min(1, 1 - Math.abs(deck.scrollLeft - mePanelEl.offsetLeft) / deck.clientWidth))
            : active === ME_PAGE_INDEX
                ? 1
                : 0;
        const smoothMeVis = rawMeVis * rawMeVis * (3 - 2 * rawMeVis);
        aboutMeView?.setDeckVisibility(smoothMeVis);
        const meDist = Math.abs(pageProgress - ME_PAGE_INDEX);
        // Гистерезис на свайп: случайный микро-свайп влево/вправо от Me не сбрасывает трек главы;
        // деактивируем Me только при реальном уходе на соседнюю вкладку (~72% ширины), а активируем обратно на <= 42%.
        const meActive = lastMeActive === true ? meDist < 0.72 : meDist <= 0.42;
        if (meActive !== lastMeActive) {
            lastMeActive = meActive;
            aboutMeView?.setActive(meActive);
        }
        if (projectsView?.isModalOpen() && Math.abs(pageProgress - DEV_PAGE_INDEX) > 0.6) {
            projectsView.closeModal();
        }
        photosScene?.setPageDelta(PHOTOS_PAGE_INDEX - pageProgress);
        const photosVisible = photosDist < 0.995 || (isDeckMoving && photosDist <= 1.15);
        if (photosVisible !== lastPhotosVisible) {
            lastPhotosVisible = photosVisible;
            photosScene?.setVisible(photosVisible);
            bgPolicyDirty = true;
        }
        const contactDist = Math.abs(pageProgress - CONTACT_PAGE_INDEX);
        const contactVisible = contactDist < 0.995 || (isDeckMoving && contactDist <= 1.15);
        if (contactVisible !== lastContactVisible) {
            lastContactVisible = contactVisible;
            contactPager?.setVisible(contactVisible);
            bgPolicyDirty = true;
        }
        const contactActive = active === CONTACT_PAGE_INDEX;
        if (contactActive !== lastContactActive) {
            lastContactActive = contactActive;
            contactPager?.setActive(contactActive);
        }
        if (bgPolicyDirty)
            syncBgLoopPolicy();
    }
    function syncHeaderAudioUI(state) {
        if (state.currentIndex >= 0) {
            const curTrack = state.tracks[state.currentIndex];
            if (curTrack && curTrack.coverSource === 'pending' && !cassetteScene?.isStowTransitionActive()) {
                void playlist.ensureTrackCover(curTrack);
            }
        }
        const hasTracks = state.tracks.length > 0;
        const hideHeaderControls = isCassetteStowed && getActivePageIndex() === MUSIC_PAGE_INDEX;
        const prevLabel = t(currentLang, 'audio.prevAria');
        const nextLabel = t(currentLang, 'audio.nextAria');
        headerAudio?.classList.toggle('is-disabled', !hasTracks);
        headerAudio?.classList.toggle('is-stowed', hideHeaderControls);
        headerSep?.classList.toggle('is-stowed', hideHeaderControls);
        musicBottomBar?.classList.toggle('is-empty', !hasTracks);
        musicBottomBar?.classList.toggle('is-stowed', isCassetteStowed);
        if (audioPrevBtn) {
            audioPrevBtn.disabled = !hasTracks || hideHeaderControls;
            audioPrevBtn.setAttribute('aria-label', prevLabel);
            audioPrevBtn.title = prevLabel;
        }
        if (audioNextBtn) {
            audioNextBtn.disabled = !hasTracks || hideHeaderControls;
            audioNextBtn.setAttribute('aria-label', nextLabel);
            audioNextBtn.title = nextLabel;
        }
        if (audioPlayBtn) {
            const canTogglePlay = hasTracks || state.hasMeChapterAudio;
            audioPlayBtn.disabled = !canTogglePlay || hideHeaderControls;
            audioPlayBtn.classList.toggle('is-playing', state.isAnyPlaying);
            const aria = t(currentLang, state.isAnyPlaying ? 'audio.pauseAria' : 'audio.playAria');
            audioPlayBtn.setAttribute('aria-label', aria);
            audioPlayBtn.title = aria;
        }
        if (musicPrevBtn) {
            musicPrevBtn.disabled = !hasTracks || isCassetteStowed;
            musicPrevBtn.setAttribute('aria-label', prevLabel);
            musicPrevBtn.title = prevLabel;
        }
        if (musicNextBtn) {
            musicNextBtn.disabled = !hasTracks || isCassetteStowed;
            musicNextBtn.setAttribute('aria-label', nextLabel);
            musicNextBtn.title = nextLabel;
        }
        if (musicGridBtn) {
            const gridLabel = t(currentLang, 'music.gridAria');
            musicGridBtn.disabled = !hasTracks || isCassetteStowed;
            musicGridBtn.classList.toggle('is-active', isCassetteStowed);
            musicGridBtn.setAttribute('aria-pressed', String(isCassetteStowed));
            musicGridBtn.setAttribute('aria-label', gridLabel);
            musicGridBtn.title = gridLabel;
        }
        if (musicShuffleBtn) {
            const shuffleLabel = t(currentLang, 'music.shuffleAria');
            musicShuffleBtn.disabled = state.tracks.length < 2 || isCassetteStowed;
            musicShuffleBtn.setAttribute('aria-label', shuffleLabel);
            musicShuffleBtn.title = shuffleLabel;
        }
    }
    audioPrevBtn?.addEventListener('click', () => {
        audio.unlock(false);
        audio.prev();
    });
    audioNextBtn?.addEventListener('click', () => {
        audio.unlock(false);
        audio.next();
    });
    audioPlayBtn?.addEventListener('click', () => {
        audio.unlock(false);
        audio.toggleActivePlayback();
    });
    function bindMusicSkipBtn(btn, action) {
        if (!btn)
            return;
        const stop = (ev) => {
            ev.stopPropagation();
        };
        btn.addEventListener('pointerdown', stop);
        btn.addEventListener('pointerup', stop);
        btn.addEventListener('touchstart', stop, { passive: true });
        btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            audio.unlock(false);
            action();
        });
    }
    let shufflePulseTimer = 0;
    bindMusicSkipBtn(musicPrevBtn, () => audio.prev());
    bindMusicSkipBtn(musicNextBtn, () => audio.next());
    bindMusicSkipBtn(musicGridBtn, () => cassetteScene?.toggleGrid());
    bindMusicSkipBtn(musicShuffleBtn, () => {
        playlist.shuffleTracks();
        audio.playSfx('tick', 0.72);
        if (musicShuffleBtn) {
            musicShuffleBtn.classList.add('is-pulsing');
            window.clearTimeout(shufflePulseTimer);
            shufflePulseTimer = window.setTimeout(() => {
                musicShuffleBtn.classList.remove('is-pulsing');
            }, 260);
        }
    });
    audio.subscribe(syncHeaderAudioUI);
    let lastShelfKey = '';
    function renderMusicShelves(tracks) {
        if (!musicShelvesEl)
            return;
        const tags = [];
        const seen = new Set();
        for (const tr of tracks) {
            const tag = tr.tag?.trim();
            if (tag && !seen.has(tag)) {
                seen.add(tag);
                tags.push(tag);
            }
        }
        tags.sort();
        if (tags.length === 0) {
            lastShelfKey = '';
            musicShelvesEl.hidden = true;
            musicShelvesEl.textContent = '';
            if (activeShelfTag !== null) {
                activeShelfTag = null;
                audio.setTagFilter(null);
                cassetteScene?.setTagFilter(null);
            }
            return;
        }
        if (activeShelfTag !== null && !seen.has(activeShelfTag)) {
            activeShelfTag = null;
            audio.setTagFilter(null);
            cassetteScene?.setTagFilter(null);
        }
        const shelfKey = `${currentLang}|${activeShelfTag ?? ''}|${tags.join('\0')}`;
        if (shelfKey === lastShelfKey)
            return;
        lastShelfKey = shelfKey;
        musicShelvesEl.hidden = false;
        musicShelvesEl.textContent = '';
        const items = [
            { label: t(currentLang, 'music.shelfAll'), value: null },
            ...tags.map((tag) => ({ label: tag, value: tag })),
        ];
        const stop = (ev) => {
            ev.stopPropagation();
        };
        items.forEach((item) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'music-shelf-tab';
            btn.setAttribute('role', 'tab');
            const selected = item.value === activeShelfTag;
            btn.classList.toggle('is-active', selected);
            btn.setAttribute('aria-selected', String(selected));
            btn.textContent = item.label;
            btn.addEventListener('pointerdown', stop);
            btn.addEventListener('pointerup', stop);
            btn.addEventListener('touchstart', stop, { passive: true });
            btn.addEventListener('click', (ev) => {
                ev.stopPropagation();
                activeShelfTag = item.value;
                lastShelfKey = `${currentLang}|${activeShelfTag ?? ''}|${tags.join('\0')}`;
                audio.setTagFilter(item.value);
                cassetteScene?.setTagFilter(item.value);
                musicShelvesEl.querySelectorAll('.music-shelf-tab').forEach((el, idx) => {
                    const isSel = items[idx]?.value === activeShelfTag;
                    el.classList.toggle('is-active', isSel);
                    el.setAttribute('aria-selected', String(isSel));
                });
                syncScrubberHook?.();
            });
            musicShelvesEl.appendChild(btn);
        });
    }
    playlist.subscribe((tracks, changed) => {
        if (musicEmpty) {
            musicEmpty.hidden = !playlist.loaded || tracks.length > 0;
        }
        if (changed === null) {
            const isReorder = audio.getState().tracks.length > 0 && tracks.length > 0;
            if (isReorder) {
                cassetteScene?.setTracks(tracks);
                audio.setTracks(tracks);
            }
            else {
                audio.setTracks(tracks);
                cassetteScene?.setTracks(tracks);
            }
            renderMusicShelves(tracks);
        }
        else {
            audio.refreshTracks();
            cassetteScene?.updateTrack(changed);
        }
    });
    void playlist.load();
    // Резиновый pull-down у нижнего края экрана -> переход на следующую вкладку
    const PULL_THRESHOLD = 72;
    const PULL_MAX_VISUAL = 62;
    let rawPull = 0;
    let pullProgress = 0;
    let pullingPanel = null;
    let wheelReleaseTimer = 0;
    function syncHomeFoot() {
        if (!homeFoot)
            return;
        const pageFade = Math.max(0, Math.min(1, 1 - pageProgress * 2.1));
        const pullFade = 1 - Math.min(1, pullProgress * 1.15);
        const fade = pageFade * pullFade;
        homeFoot.style.setProperty('--home-fade', fade.toFixed(3));
        homeFoot.classList.toggle('is-hidden', fade <= 0.004);
    }
    function applyPullVisual(activePage, isDragging) {
        const panel = panels[activePage] ?? null;
        if (pullingPanel && pullingPanel !== panel) {
            pullingPanel.classList.remove('is-pulling');
            pullingPanel.style.setProperty('--panel-pull', '0px');
        }
        pullingPanel = panel;
        const visualY = rawPull > 0 ? PULL_MAX_VISUAL * (1 - Math.exp(-rawPull / 120)) : 0;
        pullProgress = Math.max(0, Math.min(1, rawPull / PULL_THRESHOLD));
        if (panel) {
            panel.classList.toggle('is-pulling', isDragging && rawPull > 0);
            panel.style.setProperty('--panel-pull', `${(-visualY).toFixed(1)}px`);
        }
        if (pullCue) {
            pullCue.style.setProperty('--pull-p', pullProgress.toFixed(3));
            pullCue.classList.toggle('is-visible', pullProgress > 0.004);
            pullCue.classList.toggle('ready', pullProgress >= 1);
            if (pullCueLabel) {
                const nextKey = PAGE_KEYS[getNextPageIndex(activePage)];
                pullCueLabel.textContent = nextKey ? t(currentLang, nextKey) : '';
            }
        }
        syncHomeFoot();
    }
    function releasePull(cancel = false) {
        window.clearTimeout(wheelReleaseTimer);
        if (rawPull <= 0 && !pullingPanel)
            return;
        const current = deck ? Math.round(deck.scrollLeft / Math.max(1, window.innerWidth)) : 0;
        const shouldAdvance = !cancel && pullProgress >= 1;
        rawPull = 0;
        pullProgress = 0;
        if (pullingPanel) {
            pullingPanel.classList.remove('is-pulling');
            pullingPanel.style.setProperty('--panel-pull', '0px');
            pullingPanel = null;
        }
        if (pullCue) {
            pullCue.style.setProperty('--pull-p', '0');
            pullCue.classList.remove('is-visible', 'ready');
        }
        syncHomeFoot();
        if (shouldAdvance) {
            goToPage(getNextPageIndex(current), 1);
        }
    }
    function isPanelAtBottom(panel) {
        if (!panel)
            return false;
        return panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 2;
    }
    // Одна плавная вспышка глитча вдоль бара за один переход/свайп (без повторов)
    let barSweepActive = false;
    let barSweepT = 0;
    let barSweepDir = 1;
    let lastSwipeSweepMs = 0;
    let headerGlitchDirty = false;
    function startBarSweep(dir) {
        barSweepActive = true;
        barSweepT = 0;
        barSweepDir = dir;
        lastSwipeSweepMs = performance.now();
    }
    function markDeckScrolling() {
        isDeckScrolling = true;
        window.clearTimeout(deckScrollTimer);
        deckScrollTimer = window.setTimeout(() => {
            isDeckScrolling = false;
            isProgrammaticScroll = false;
            programmaticTargetPage = -1;
            const settled = getActivePageIndex();
            if (settled !== lastNavPage) {
                lastNavPage = settled;
                headerNav?.setActivePage(settled, true);
            }
        }, 260);
    }
    function goToPage(index, forcedDir) {
        if (!deck)
            return;
        const maxPage = PAGE_KEYS.length - 1;
        const clamped = Math.max(0, Math.min(maxPage, index));
        const current = Math.round(deck.scrollLeft / Math.max(1, window.innerWidth));
        if (clamped !== current) {
            const dir = forcedDir ?? (clamped > current ? 1 : -1);
            isProgrammaticScroll = true;
            programmaticTargetPage = clamped;
            lastNavPage = clamped;
            markDeckScrolling();
            startBarSweep(dir);
            headerNav?.setActivePage(clamped, true, dir);
        }
        deck.scrollTo({
            left: clamped * window.innerWidth,
            behavior: 'smooth',
        });
    }
    if (header && navShell && headerNavEl && navIndicator) {
        const logoEl = header.querySelector('.logo');
        const logoTextEl = logoEl?.querySelector('.logo-text') ?? null;
        const themeBtnEl = document.getElementById('theme-btn');
        const extraMagnets = [];
        if (logoEl) {
            extraMagnets.push({ el: logoEl, pulseTarget: logoTextEl, scale: 1 });
        }
        if (audioPrevBtn) {
            extraMagnets.push({ el: audioPrevBtn, pulseTarget: null, scale: 0.68 });
        }
        if (audioPlayBtn) {
            extraMagnets.push({ el: audioPlayBtn, pulseTarget: null, scale: 0.68 });
        }
        if (audioNextBtn) {
            extraMagnets.push({ el: audioNextBtn, pulseTarget: null, scale: 0.68 });
        }
        if (langBtn) {
            extraMagnets.push({ el: langBtn, pulseTarget: langBtn.querySelector('.btn-label'), scale: 0.92 });
        }
        if (themeBtnEl) {
            extraMagnets.push({ el: themeBtnEl, pulseTarget: themeBtnEl.querySelector('.btn-label'), scale: 0.96 });
        }
        headerNav = new HeaderNavController({
            header,
            navShell,
            nav: headerNavEl,
            buttons: navButtons,
            indicator: navIndicator,
            extraMagnets,
            carousel: headerCarousel,
            carouselTrack: headerCarouselTrack,
            carouselButtons: headerCarouselButtons,
            isDark,
            onSelectPage: (pageIdx) => goToPage(pageIdx),
        });
        lastNavPage = getActivePageIndex();
        headerNav.setActivePage(lastNavPage, false);
    }
    document.querySelector('.logo')?.addEventListener('click', (e) => {
        e.preventDefault();
        goToPage(0);
    });
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (photosScene?.isViewerOpen()) {
                photosScene.closeViewer();
            }
            else if (projectsView?.isModalOpen()) {
                // Нативный <dialog> сам обрабатывает Escape (включая сброс зума и закрытие)
                return;
            }
            else if (isModalFocused) {
                setModalFocus(false);
            }
            return;
        }
        if (e.ctrlKey || e.metaKey || e.altKey)
            return;
        const activeEl = document.activeElement;
        const tag = activeEl?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl?.isContentEditable) {
            return;
        }
        if (e.code === 'KeyM') {
            e.preventDefault();
            audio.toggleMute();
            return;
        }
        if (e.code === 'Space') {
            const keyboardFocusedControl = (tag === 'BUTTON' || tag === 'A') && (activeEl?.matches(':focus-visible') ?? false);
            if (!keyboardFocusedControl) {
                e.preventDefault();
                audio.unlock(false);
                audio.toggleActivePlayback();
            }
            return;
        }
        if (photosScene?.isViewerOpen()) {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                e.preventDefault();
                photosScene.stepViewer(e.key === 'ArrowRight' ? 1 : -1);
            }
            return;
        }
        if (!deck)
            return;
        if (e.key === 'PageDown' ||
            e.key === 'PageUp' ||
            e.key === 'ArrowDown' ||
            e.key === 'ArrowUp') {
            const dir = e.key === 'PageDown' || e.key === 'ArrowDown' ? 1 : -1;
            const isPage = e.key === 'PageDown' || e.key === 'PageUp';
            const current = Math.round(deck.scrollLeft / Math.max(1, window.innerWidth));
            if (!isModalFocused && current === MUSIC_PAGE_INDEX && cassetteScene?.isRackScrollable()) {
                e.preventDefault();
                cassetteScene.scrollGridByRows(dir * (isPage ? 4 : 1));
                return;
            }
            if (!isModalFocused && current === ME_PAGE_INDEX && dir > 0) {
                if (aboutMeView?.isDownScrollBlocked()) {
                    e.preventDefault();
                    return;
                }
                aboutMeView?.notifyManualDownScroll();
            }
            const target = isModalFocused
                ? Array.from(document.querySelectorAll('[data-story-scroll], .story-reader, .story-modal, .me-reader')).find((el) => el.clientHeight > 120 && el.scrollHeight > el.clientHeight + 4) ?? null
                : (panels[current] ?? null);
            if (target && target.scrollHeight > target.clientHeight + 2) {
                e.preventDefault();
                const step = isPage ? Math.round(target.clientHeight * 0.85) : e.repeat ? 64 : 140;
                target.scrollBy({
                    top: dir * step,
                    behavior: e.repeat ? 'auto' : 'smooth',
                });
            }
            return;
        }
        if (isModalFocused)
            return;
        const current = Math.round(deck.scrollLeft / Math.max(1, window.innerWidth));
        // Переключатель режима GLSL-оптики на активной вкладке Me (клавиша G)
        if (current === ME_PAGE_INDEX && aboutMeView && e.code === 'KeyG' && !e.repeat) {
            e.preventDefault();
            aboutMeView.cycleGlslMode();
            return;
        }
        // Неконфликтующие клавиши 3D-пейджера при активном Contact (ArrowLeft/ArrowRight всегда листают вкладки сайта)
        if (current === CONTACT_PAGE_INDEX && contactPager) {
            if (e.code === 'KeyL') {
                e.preventDefault();
                if (!e.repeat)
                    contactPager.setBacklightHeld(true);
                return;
            }
            if (e.code === 'KeyC') {
                e.preventDefault();
                if (!e.repeat)
                    contactPager.copyCurrentContact();
                return;
            }
            if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
                e.preventDefault();
                contactPager.triggerAction();
                return;
            }
        }
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            goToPage(current + 1);
        }
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            goToPage(current - 1);
        }
    });
    window.addEventListener('keyup', (e) => {
        if (e.code === 'KeyL') {
            contactPager?.setBacklightHeld(false);
        }
    });
    const HEADER_WAVE_RADIUS = 100;
    const TOUCH_DEADZONE_PX = 10;
    let hasMouse = false;
    let lastMouseX = 0;
    let lastMouseY = 0;
    let lastClientX = 0;
    let lastClientY = 0;
    let lastMoveTime = performance.now();
    // Состояние локальной глитч-волны от движения/рывка мыши в радиусе 100px от шапки
    let wavePulse = 0;
    let waveX = window.innerWidth * 0.5;
    let waveY = 0;
    let waveDirX = 1;
    let waveDirY = 0;
    let waveActive = false;
    let isTouchActive = false;
    let lastTouchEndTime = 0;
    let isPointerDown = false;
    // Боковая тактильная шкала-скраббер справа (32 риски с гауссианой)
    const TICK_COUNT = 32;
    const TICK_MAX_PX = 34;
    const scrubberEl = document.getElementById('edge-scrubber');
    const scrubTicks = [];
    if (scrubberEl) {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < TICK_COUNT; i++) {
            const tickEl = document.createElement('span');
            tickEl.className = 'scrub-tick';
            frag.appendChild(tickEl);
            scrubTicks.push(tickEl);
        }
        scrubberEl.appendChild(frag);
    }
    let isScrubbing = false;
    let scrubPointerId = -1;
    let scrubActivePage = 0;
    let scrubHasScroll = false;
    let scrubStartY = 0;
    let scrubBottomAnchorY = null;
    let scrubIsCompact = true;
    let scrubCompactMix = 1;
    let scrubExpand = 0;
    let scrubTargetExpand = 0;
    let scrubPointerNorm = 0;
    let scrubTargetPointerNorm = 0;
    let scrubPosNorm = 0;
    let scrubberDirty = true;
    let scrubberActive = false;
    const cavaRaw = new Float32Array(TICK_COUNT);
    const cavaBars = new Float32Array(TICK_COUNT);
    const lastTickScale = new Int16Array(TICK_COUNT).fill(-1);
    const lastTickAlpha = new Int16Array(TICK_COUNT).fill(-1);
    const lastTickAccent = new Uint8Array(TICK_COUNT).fill(255);
    let lastRackScrubNorm = -1;
    function isMusicRackActive(pageIdx = getActivePageIndex()) {
        return pageIdx === MUSIC_PAGE_INDEX && Boolean(cassetteScene?.isRackScrollable());
    }
    function getActivePanelMaxScroll(panel) {
        return panel ? Math.max(0, panel.scrollHeight - panel.clientHeight) : 0;
    }
    function isPanelScrollable(panel) {
        return Boolean(panel && panel.scrollHeight > panel.clientHeight + 2);
    }
    function syncScrubberMode() {
        const active = getActivePageIndex();
        const compact = !isMusicRackActive(active) && !isPanelScrollable(panels[active]);
        scrubberEl?.classList.toggle('is-compact', compact);
        if (compact !== scrubIsCompact) {
            scrubIsCompact = compact;
            scrubberDirty = true;
        }
    }
    syncScrubberHook = syncScrubberMode;
    function getIdleScrubNorm() {
        const active = getActivePageIndex();
        if (active === MUSIC_PAGE_INDEX) {
            return cassetteScene?.isRackScrollable() ? cassetteScene.getRackScrollNorm() : 0;
        }
        const panel = panels[active];
        const maxScroll = getActivePanelMaxScroll(panel);
        if (panel && maxScroll > 2) {
            return Math.max(0, Math.min(1, panel.scrollTop / maxScroll));
        }
        return 0;
    }
    function applyScrubAt(clientY, isInitialDown) {
        if (!scrubberEl)
            return;
        const rect = scrubberEl.getBoundingClientRect();
        const norm = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(rect.height, 1)));
        scrubTargetPointerNorm = norm;
        scrubberDirty = true;
        const canPullNext = true;
        if (isMusicRackActive(scrubActivePage)) {
            cassetteScene?.setRackScrollNorm(norm);
            lastRackScrubNorm = norm;
            return;
        }
        if (scrubHasScroll) {
            const panel = panels[scrubActivePage];
            const maxScroll = getActivePanelMaxScroll(panel);
            if (panel && maxScroll > 2) {
                panel.scrollTop = norm * maxScroll;
            }
            if (norm >= 0.985 || clientY >= rect.bottom - 2) {
                if (scrubBottomAnchorY === null) {
                    scrubBottomAnchorY = clientY;
                }
                const overPx = !isInitialDown && canPullNext ? Math.max(0, clientY - scrubBottomAnchorY) : 0;
                const pull = overPx > 2 ? Math.min(260, (overPx - 2) * 1.05) : 0;
                if (pull > 0 || rawPull > 0) {
                    rawPull = pull;
                    applyPullVisual(scrubActivePage, pull > 0);
                }
            }
            else {
                scrubBottomAnchorY = null;
                if (rawPull > 0) {
                    rawPull = 0;
                    applyPullVisual(scrubActivePage, false);
                }
            }
        }
        else {
            // На вкладке без вертикального скролла потягивание скраббера вниз тянет #pull-cue (без скролла #deck)
            const dy = !isInitialDown && canPullNext ? clientY - scrubStartY : 0;
            const pull = dy > 4 ? Math.min(260, (dy - 4) * 1.05) : 0;
            if (pull > 0 || rawPull > 0) {
                rawPull = pull;
                applyPullVisual(scrubActivePage, pull > 0);
            }
        }
    }
    if (scrubberEl) {
        scrubberEl.addEventListener('touchstart', (e) => {
            e.stopPropagation();
        }, { passive: true });
        scrubberEl.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            isScrubbing = true;
            isPointerDown = true;
            scrubPointerId = e.pointerId;
            scrubberEl.setPointerCapture(e.pointerId);
            resetMouseTracking(true);
            scrubActivePage = getActivePageIndex();
            scrubHasScroll = isMusicRackActive(scrubActivePage) || isPanelScrollable(panels[scrubActivePage]);
            scrubStartY = e.clientY;
            scrubBottomAnchorY = null;
            const rect = scrubberEl.getBoundingClientRect();
            const initialNorm = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(rect.height, 1)));
            scrubPointerNorm = initialNorm;
            scrubTargetPointerNorm = initialNorm;
            scrubTargetExpand = 1;
            scrubberDirty = true;
            applyScrubAt(e.clientY, true);
        });
        scrubberEl.addEventListener('pointermove', (e) => {
            if (!isScrubbing || e.pointerId !== scrubPointerId)
                return;
            e.stopPropagation();
            applyScrubAt(e.clientY, false);
        });
        const finishScrub = (e) => {
            if (!isScrubbing || e.pointerId !== scrubPointerId)
                return;
            isScrubbing = false;
            isPointerDown = false;
            scrubPointerId = -1;
            scrubBottomAnchorY = null;
            scrubTargetExpand = 0;
            scrubberDirty = true;
            if (scrubberEl.hasPointerCapture(e.pointerId)) {
                scrubberEl.releasePointerCapture(e.pointerId);
            }
            if (rawPull > 0 || pullingPanel) {
                releasePull(e.type === 'pointercancel');
            }
        };
        scrubberEl.addEventListener('pointerup', finishScrub);
        scrubberEl.addEventListener('pointercancel', finishScrub);
        window.addEventListener('blur', () => {
            if (!isScrubbing)
                return;
            isScrubbing = false;
            isPointerDown = false;
            scrubPointerId = -1;
            scrubBottomAnchorY = null;
            scrubTargetExpand = 0;
            scrubberDirty = true;
            if (rawPull > 0 || pullingPanel) {
                releasePull(true);
            }
        });
    }
    const panelResizeObserver = typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncScrubberMode();
        })
        : null;
    panels.forEach((panel, panelIdx) => {
        panel.addEventListener('scroll', () => {
            scrubberDirty = true;
            const active = getActivePageIndex();
            if (panelIdx !== active || active === MUSIC_PAGE_INDEX)
                return;
            if (!isPanelScrollable(panel)) {
                if (headerScrollHidden) {
                    headerScrollHidden = false;
                    syncHeaderVisibility();
                }
                panelLastScrollTop.set(panel, 0);
                return;
            }
            const top = panel.scrollTop;
            const prev = panelLastScrollTop.get(panel) ?? top;
            const delta = top - prev;
            panelLastScrollTop.set(panel, top);
            pendingPanelScrollPx += Math.abs(delta);
            if (top <= 24) {
                if (headerScrollHidden) {
                    headerScrollHidden = false;
                    syncHeaderVisibility();
                }
            }
            else if (delta > 5 && top > 32) {
                if (!headerScrollHidden) {
                    headerScrollHidden = true;
                    syncHeaderVisibility();
                }
            }
            else if (delta < -5) {
                if (headerScrollHidden) {
                    headerScrollHidden = false;
                    syncHeaderVisibility();
                }
            }
        }, { passive: true });
        panelResizeObserver?.observe(panel);
    });
    function resetMouseTracking(clearWave = true) {
        hasMouse = false;
        lastMouseX = 0;
        lastMouseY = 0;
        lastClientX = 0;
        lastClientY = 0;
        lastMoveTime = performance.now();
        if (clearWave) {
            wavePulse = 0;
            waveActive = false;
        }
        window.resetMouseVelocity?.();
    }
    function syncPanelReveals() {
        panels.forEach((panel, idx) => {
            const dist = Math.abs(pageProgress - idx);
            if (dist < 0.62) {
                panel.classList.add('is-revealed');
            }
            else if (dist > 1.25) {
                panel.classList.remove('is-revealed');
            }
        });
    }
    syncPanelReveals();
    syncMusicPageLifecycle();
    syncScrubberMode();
    // Событие прокрутки колоды: обновляем прогресс, muffle звука, lifecycle 3D-сцены и 1 свайп-вспышку
    deck?.addEventListener('scroll', () => {
        markDeckScrolling();
        pageProgress = deck.scrollLeft / Math.max(1, window.innerWidth);
        window.setPageOffset?.(pageProgress);
        syncHomeFoot();
        syncPanelReveals();
        syncMusicPageLifecycle();
        syncScrubberMode();
        scrubberDirty = true;
        const delta = pageProgress - lastPageProgress;
        lastPageProgress = pageProgress;
        if (!isProgrammaticScroll && !isScrubbing && Math.abs(delta) > 0.025) {
            const now = performance.now();
            if (!barSweepActive && now - lastSwipeSweepMs > 340) {
                resetMouseTracking(true);
                startBarSweep(delta > 0 ? 1 : -1);
            }
        }
        const active = getActivePageIndex();
        if (!isProgrammaticScroll && active !== lastNavPage) {
            lastNavPage = active;
            headerNav?.setActivePage(active, true);
        }
    }, { passive: true });
    window.addEventListener('resize', () => {
        if (!deck)
            return;
        pageProgress = deck.scrollLeft / Math.max(1, window.innerWidth);
        lastPageProgress = pageProgress;
        syncMusicPageLifecycle();
        syncScrubberMode();
        syncBgLoopPolicy();
        headerNav?.refreshLayout(false);
        scrubberDirty = true;
    }, { passive: true });
    window.addEventListener('wheel', (e) => {
        if (e.defaultPrevented || photosScene?.isViewerOpen())
            return;
        window.addScroll?.(0, -e.deltaY * 0.00028);
        // Зацикливание на главную при протяжке нижнего края на вкладке Contact (через тот же #pull-cue)
        if (!deck || isModalFocused || Math.abs(e.deltaX) > Math.abs(e.deltaY))
            return;
        const current = Math.round(deck.scrollLeft / Math.max(1, window.innerWidth));
        if (current !== CONTACT_PAGE_INDEX)
            return;
        const panel = panels[current];
        if (!isPanelAtBottom(panel))
            return;
        if (e.deltaY > 0) {
            rawPull = Math.min(260, rawPull + e.deltaY * 0.42);
            applyPullVisual(current, true);
            window.clearTimeout(wheelReleaseTimer);
            wheelReleaseTimer = window.setTimeout(() => releasePull(false), 180);
        }
        else if (rawPull > 0) {
            rawPull = Math.max(0, rawPull + e.deltaY * 0.6);
            applyPullVisual(current, true);
            if (rawPull <= 0)
                releasePull(true);
        }
    }, { passive: true });
    let lastTouchX = 0;
    let lastTouchY = 0;
    let lastTouchTime = performance.now();
    let touchStartX = 0;
    let touchStartY = 0;
    let touchPullLocked = false;
    let touchGesture = 'idle';
    window.addEventListener('touchstart', (e) => {
        if (e.defaultPrevented)
            return;
        const touch = e.touches[0];
        if (e.touches.length !== 1 || !touch)
            return;
        isTouchActive = true;
        isPointerDown = true;
        touchGesture = 'idle';
        touchPullLocked = false;
        lastTouchX = touch.clientX;
        lastTouchY = touch.clientY;
        lastTouchTime = performance.now();
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        resetMouseTracking(true);
    }, { passive: true });
    window.addEventListener('touchmove', (e) => {
        if (isScrubbing || e.defaultPrevented || !isTouchActive || photosScene?.isViewerOpen())
            return;
        const touch = e.touches[0];
        if (e.touches.length !== 1 || !touch)
            return;
        const now = performance.now();
        const totalDx = touchStartX - touch.clientX;
        const totalDy = touchStartY - touch.clientY;
        const totalDist = Math.hypot(totalDx, totalDy);
        if (touchGesture === 'idle') {
            if (totalDist < TOUCH_DEADZONE_PX) {
                lastTouchX = touch.clientX;
                lastTouchY = touch.clientY;
                lastTouchTime = now;
                return;
            }
            if (Math.abs(totalDx) > Math.abs(totalDy) * 1.15) {
                touchGesture = 'horizontal';
                if (rawPull > 0)
                    releasePull(true);
                resetMouseTracking(true);
            }
            else {
                touchGesture = 'vertical';
            }
            lastTouchX = touch.clientX;
            lastTouchY = touch.clientY;
            lastTouchTime = now;
            return;
        }
        if (touchGesture === 'horizontal') {
            lastTouchX = touch.clientX;
            lastTouchY = touch.clientY;
            lastTouchTime = now;
            return;
        }
        const dyMove = touch.clientY - lastTouchY;
        lastTouchX = touch.clientX;
        lastTouchY = touch.clientY;
        lastTouchTime = now;
        window.addScroll?.(0, dyMove * 0.00055);
        if (!deck || isModalFocused)
            return;
        const current = Math.round(deck.scrollLeft / Math.max(1, window.innerWidth));
        if (current !== CONTACT_PAGE_INDEX)
            return;
        const panel = panels[current];
        if (!isPanelAtBottom(panel))
            return;
        if (totalDy > TOUCH_DEADZONE_PX) {
            touchPullLocked = true;
            rawPull = Math.max(0, Math.min(260, (totalDy - TOUCH_DEADZONE_PX) * 0.78));
            applyPullVisual(current, true);
        }
        else if (touchPullLocked) {
            rawPull = 0;
            applyPullVisual(current, false);
        }
    }, { passive: true });
    window.addEventListener('touchend', () => {
        isTouchActive = false;
        isPointerDown = false;
        touchGesture = 'idle';
        lastTouchEndTime = performance.now();
        resetMouseTracking(false);
        if (touchPullLocked || rawPull > 0) {
            touchPullLocked = false;
            releasePull(false);
        }
    }, { passive: true });
    window.addEventListener('touchcancel', () => {
        isTouchActive = false;
        isPointerDown = false;
        touchGesture = 'idle';
        lastTouchEndTime = performance.now();
        resetMouseTracking(false);
        if (touchPullLocked || rawPull > 0) {
            touchPullLocked = false;
            releasePull(true);
        }
    }, { passive: true });
    const contactPagerStage = document.getElementById('contact-pager-stage');
    const contactPanel = document.getElementById('panel-contact');
    if (contactPagerStage && contactPanel) {
        try {
            contactPager = new PagerScene({
                host: contactPagerStage,
                panel: contactPanel,
                audio,
                lang: currentLang,
                onLinkHover: () => {
                    targetHuePhase += 0.1;
                },
                onMotionChange: (active) => {
                    if (active !== isPagerMotionActive) {
                        isPagerMotionActive = active;
                        syncBgLoopPolicy();
                    }
                },
            });
            contactPager.setTheme(isDark);
            contactPager.setAccent(activePalette.cssAccent);
            const initialContactVisible = Math.abs(pageProgress - CONTACT_PAGE_INDEX) < 0.995;
            lastContactVisible = initialContactVisible;
            contactPager.setVisible(initialContactVisible);
            if (getActivePageIndex() === CONTACT_PAGE_INDEX) {
                lastContactActive = true;
                contactPager.setActive(true);
            }
        }
        catch {
            contactPager = null;
        }
    }
    homeScramble = initHomeScramble(() => isDeckScrolling);
    syncDynamicLabels();
    function setSiteLang(nextLang) {
        currentLang = nextLang;
        applyTranslations(currentLang);
        headerNav?.onLanguageChanged();
        syncDynamicLabels();
        syncHeaderAudioUI(audio.getState());
        renderMusicShelves(playlist.getTracks());
        aboutMeView?.setLang(currentLang);
        projectsView?.setLang(currentLang);
        photosScene?.setLang(currentLang);
        contactPager?.setLang(currentLang);
        if (getActivePageIndex() === HOME_PAGE_INDEX) {
            homeScramble?.replayAll(true);
        }
        langSwirlDir = -langSwirlDir;
        window.triggerSwirl?.(langSwirlDir * 1.15);
    }
    langBtn?.addEventListener('click', () => {
        setSiteLang(getNextLang(currentLang));
    });
    let targetHuePhase = 0;
    let currentHuePhase = 0;
    let targetDistortion = 0;
    let lastSentDistortion = -1;
    let pendingPanelScrollPx = 0;
    let lastTime = performance.now();
    let tickRafId = 0;
    // Лёгкий отклик WebGL-фона при наведении на интерактивные строки списка (только мышь)
    document.querySelectorAll('.ed-link').forEach((row) => {
        row.addEventListener('pointerenter', (e) => {
            if (e.pointerType !== 'mouse')
                return;
            targetHuePhase += 0.1;
        });
    });
    function getDistToRect(x, y, rect) {
        const nearestX = Math.max(rect.left, Math.min(rect.right, x));
        const nearestY = Math.max(rect.top, Math.min(rect.bottom, y));
        return Math.hypot(x - nearestX, y - nearestY);
    }
    let cachedHeaderRect = header ? header.getBoundingClientRect() : null;
    function refreshHeaderRect() {
        cachedHeaderRect = header ? header.getBoundingClientRect() : null;
    }
    window.addEventListener('resize', refreshHeaderRect, { passive: true });
    window.addEventListener('orientationchange', () => window.setTimeout(refreshHeaderRect, 120), { passive: true });
    function stimulateHeaderGlitch(clientX, clientY, dxPx, dyPx, dtMove, isTap) {
        if (!header)
            return;
        const movePx = Math.hypot(dxPx, dyPx);
        const speedPx = movePx / Math.max(dtMove, 0.008);
        const rect = cachedHeaderRect ?? header.getBoundingClientRect();
        cachedHeaderRect = rect;
        const distToHeader = getDistToRect(clientX, clientY, rect);
        if (distToHeader <= HEADER_WAVE_RADIUS && (isTap || movePx > 1)) {
            const impulse = isTap ? 0.65 : Math.min(1, 0.42 + speedPx / 950);
            wavePulse = Math.min(1, Math.max(wavePulse, impulse));
            waveX = clientX;
            waveY = clientY;
            if (movePx > 0.5) {
                waveDirX = dxPx / movePx;
                waveDirY = dyPx / movePx;
            }
            else {
                waveDirX = clientX < rect.left + rect.width * 0.5 ? -1 : 1;
                waveDirY = 0;
            }
            waveActive = true;
        }
    }
    window.addEventListener('pointerdown', (e) => {
        isPointerDown = true;
        if (e.pointerType !== 'mouse' || isTouchActive) {
            resetMouseTracking(true);
            return;
        }
        const mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        const mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
        resetMouseTracking(false);
        hasMouse = true;
        lastMouseX = mouseX;
        lastMouseY = mouseY;
        lastClientX = e.clientX;
        lastClientY = e.clientY;
        lastMoveTime = performance.now();
        stimulateHeaderGlitch(e.clientX, e.clientY, 0, 0, 0.016, true);
    });
    window.addEventListener('pointerup', () => {
        isPointerDown = false;
    });
    window.addEventListener('pointercancel', () => {
        isPointerDown = false;
    });
    window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse' && !isTouchActive) {
            if (!isModalFocused) {
                if (!headerCursorNearTop && e.clientY <= 72) {
                    headerCursorNearTop = true;
                    syncHeaderVisibility();
                }
                else if (headerCursorNearTop && e.clientY > 110) {
                    headerCursorNearTop = false;
                    syncHeaderVisibility();
                }
            }
            else if (headerCursorNearTop) {
                headerCursorNearTop = false;
            }
        }
        if (isScrubbing || e.pointerType !== 'mouse' || isTouchActive || performance.now() - lastTouchEndTime < 500) {
            return;
        }
        const mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        const mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
        const now = performance.now();
        if (hasMouse) {
            const dist = Math.hypot(mouseX - lastMouseX, mouseY - lastMouseY);
            targetHuePhase += Math.min(dist, 0.35) * HUE_STIR_SENSITIVITY;
            const dtMove = Math.max((now - lastMoveTime) / 1000, 0.008);
            stimulateHeaderGlitch(e.clientX, e.clientY, e.clientX - lastClientX, e.clientY - lastClientY, dtMove, false);
        }
        else {
            hasMouse = true;
        }
        lastMouseX = mouseX;
        lastMouseY = mouseY;
        lastClientX = e.clientX;
        lastClientY = e.clientY;
        lastMoveTime = now;
        window.setMouse?.(mouseX, mouseY);
    });
    // Очень мягкий гироскоп для телефонов и планшетов (фон WASM + параллакс и наклон 3D-кассет)
    function initGyroscope() {
        if (typeof DeviceOrientationEvent === 'undefined')
            return;
        const GYRO_MAX_ANGLE = 35;
        const GYRO_STRENGTH = 0.22;
        const GYRO_BASE_DRIFT = 0.008;
        let hasBase = false;
        let baseBeta = 0;
        let baseGamma = 0;
        function onOrientation(e) {
            if (isScrubbing || isPointerDown || isTouchActive || e.beta === null || e.gamma === null)
                return;
            if (!hasBase) {
                baseBeta = e.beta;
                baseGamma = e.gamma;
                hasBase = true;
                return;
            }
            const dBeta = e.beta - baseBeta;
            const dGamma = e.gamma - baseGamma;
            baseBeta += dBeta * GYRO_BASE_DRIFT;
            baseGamma += dGamma * GYRO_BASE_DRIFT;
            const angle = window.screen.orientation?.angle ?? 0;
            let dx = dGamma;
            let dy = dBeta;
            if (angle === 90) {
                dx = dBeta;
                dy = -dGamma;
            }
            else if (angle === 270) {
                dx = -dBeta;
                dy = dGamma;
            }
            else if (angle === 180) {
                dx = -dGamma;
                dy = -dBeta;
            }
            const rawNx = Math.max(-1, Math.min(1, dx / GYRO_MAX_ANGLE));
            const rawNy = Math.max(-1, Math.min(1, -dy / GYRO_MAX_ANGLE));
            window.setMouse?.(rawNx * GYRO_STRENGTH, rawNy * GYRO_STRENGTH);
            cassetteScene?.setTilt(rawNx, rawNy);
            photosScene?.setTilt(rawNx, rawNy);
            contactPager?.setTilt(rawNx, rawNy);
        }
        const DeviceOrientationWithPerm = DeviceOrientationEvent;
        if (typeof DeviceOrientationWithPerm.requestPermission === 'function') {
            window.addEventListener('pointerdown', () => {
                DeviceOrientationWithPerm.requestPermission?.()
                    .then((res) => {
                    if (res === 'granted') {
                        window.addEventListener('deviceorientation', onOrientation, { passive: true });
                    }
                })
                    .catch(() => { });
            }, { once: true, passive: true });
        }
        else {
            window.addEventListener('deviceorientation', onOrientation, { passive: true });
        }
    }
    initGyroscope();
    function tick(now) {
        if (document.hidden) {
            tickRafId = 0;
            return;
        }
        const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
        lastTime = now;
        if (header) {
            let sweepPulse = 0;
            let sweepNorm = 0.5;
            if (barSweepActive) {
                barSweepT += dt / 0.44;
                if (barSweepT >= 1) {
                    barSweepActive = false;
                    barSweepT = 0;
                }
                else {
                    const eased = barSweepT * barSweepT * (3 - 2 * barSweepT);
                    sweepNorm = barSweepDir > 0 ? eased : 1 - eased;
                    sweepPulse = Math.sin(barSweepT * Math.PI);
                }
            }
            let mouseIntensity = 0;
            let mouseGx = 0;
            let mouseGy = 0;
            let rect = cachedHeaderRect;
            if (waveActive) {
                wavePulse *= Math.exp(-4.8 * dt);
                waveX += waveDirX * 85 * dt * wavePulse;
                waveY += waveDirY * 85 * dt * wavePulse;
                if (!rect) {
                    rect = header.getBoundingClientRect();
                    cachedHeaderRect = rect;
                }
                const distToHeader = getDistToRect(waveX, waveY, rect);
                const proximity = Math.max(0, 1 - distToHeader / HEADER_WAVE_RADIUS);
                mouseIntensity = wavePulse * proximity;
                if (wavePulse < 0.006 || mouseIntensity < 0.005) {
                    wavePulse = 0;
                    waveActive = false;
                    mouseIntensity = 0;
                }
                else {
                    mouseGx = Math.max(0, Math.min(rect.width, waveX - rect.left));
                    mouseGy = Math.max(0, Math.min(rect.height, waveY - rect.top));
                }
            }
            if (barSweepActive && sweepPulse > 0) {
                if (!rect) {
                    rect = header.getBoundingClientRect();
                    cachedHeaderRect = rect;
                }
                header.style.setProperty('--gx', `${(sweepNorm * rect.width).toFixed(1)}px`);
                header.style.setProperty('--gy', `${(rect.height * 0.5).toFixed(1)}px`);
                header.style.setProperty('--g-dx', `${(barSweepDir * 18 * sweepPulse).toFixed(2)}px`);
                header.style.setProperty('--g-dy', '0px');
                header.style.setProperty('--g-pulse', sweepPulse.toFixed(3));
                headerGlitchDirty = true;
            }
            else if (mouseIntensity > 0) {
                header.style.setProperty('--gx', `${mouseGx.toFixed(1)}px`);
                header.style.setProperty('--gy', `${mouseGy.toFixed(1)}px`);
                header.style.setProperty('--g-dx', `${(waveDirX * 12 * mouseIntensity).toFixed(2)}px`);
                header.style.setProperty('--g-dy', `${(waveDirY * 12 * mouseIntensity).toFixed(2)}px`);
                header.style.setProperty('--g-pulse', mouseIntensity.toFixed(3));
                headerGlitchDirty = true;
            }
            else if (headerGlitchDirty) {
                header.style.setProperty('--g-pulse', '0');
                header.style.setProperty('--g-dx', '0px');
                header.style.setProperty('--g-dy', '0px');
                headerGlitchDirty = false;
            }
        }
        const bands = audio.getAudioBands();
        const audioAudible = !audio.isMuted() && audio.isAnyPlaying;
        const bgAudioActive = !isReducedMotion && audioAudible;
        window.setAudio?.(bgAudioActive ? bands.bass : 0, bgAudioActive ? bands.mid : 0, bgAudioActive ? bands.high : 0, bgAudioActive ? bands.pulse : 0);
        cassetteScene?.setAudioBands(bands);
        photosScene?.setAudioBands(bands.bass, bands.mid, bands.high, bands.pulse);
        contactPager?.setAudioBands(audioAudible ? bands : ZERO_AUDIO_BANDS);
        if (bgAudioActive && (bands.mid > 0.01 || bands.pulse > 0.01)) {
            targetHuePhase += (bands.mid * 0.48 + bands.pulse * 0.95) * dt;
        }
        const hasAudioSpectrum = audio.fillSpectrumBars(cavaRaw);
        let maxCava = 0;
        for (let i = 0; i < TICK_COUNT; i++) {
            const target = hasAudioSpectrum ? (cavaRaw[i] ?? 0) : 0;
            const prev = cavaBars[i] ?? 0;
            const rate = target > prev ? 42 : 13.5;
            const next = prev + (target - prev) * (1 - Math.exp(-rate * dt));
            const clean = !hasAudioSpectrum && next < 0.003 ? 0 : next;
            cavaBars[i] = clean;
            if (clean > maxCava)
                maxCava = clean;
        }
        const cavaActive = hasAudioSpectrum || maxCava > 0.003;
        if (cavaActive)
            scrubberDirty = true;
        if (isMusicRackActive()) {
            const rackNorm = cassetteScene?.getRackScrollNorm() ?? 0;
            if (Math.abs(rackNorm - lastRackScrubNorm) > 0.0005) {
                lastRackScrubNorm = rackNorm;
                scrubberDirty = true;
            }
        }
        if (scrubberEl && scrubberDirty) {
            const expandRate = scrubTargetExpand > scrubExpand ? 14 : 7.5;
            scrubExpand += (scrubTargetExpand - scrubExpand) * (1 - Math.exp(-expandRate * dt));
            scrubPointerNorm += (scrubTargetPointerNorm - scrubPointerNorm) * (1 - Math.exp(-22 * dt));
            const targetCompact = scrubIsCompact ? 1 : 0;
            scrubCompactMix += (targetCompact - scrubCompactMix) * (1 - Math.exp(-11 * dt));
            const targetPos = getIdleScrubNorm();
            scrubPosNorm += (targetPos - scrubPosNorm) * (1 - Math.exp(-12 * dt));
            const settling = !isScrubbing &&
                !cavaActive &&
                scrubExpand < 0.004 &&
                Math.abs(targetCompact - scrubCompactMix) < 0.002 &&
                Math.abs(targetPos - scrubPosNorm) < 0.001;
            if (settling) {
                scrubExpand = 0;
                scrubCompactMix = targetCompact;
                scrubPosNorm = targetPos;
            }
            const wantScrubberActive = !settling;
            if (wantScrubberActive !== scrubberActive) {
                scrubberActive = wantScrubberActive;
                scrubberEl.classList.toggle('is-active', scrubberActive);
            }
            const denom = Math.max(1, TICK_COUNT - 1);
            for (let i = 0; i < scrubTicks.length; i++) {
                const tickEl = scrubTicks[i];
                if (!tickEl)
                    continue;
                const normT = i / denom;
                const dIdle = normT - scrubPosNorm;
                const idleBell = Math.exp(-(dIdle * dIdle) / (0.075 * 0.075));
                const dPtr = normT - scrubPointerNorm;
                const ptrPeak = Math.exp(-(dPtr * dPtr) / (0.052 * 0.052));
                const bar = cavaBars[i] ?? 0;
                // Полный размер на скроллящихся вкладках vs укороченный аккуратный режим .is-compact
                const fullIdlePx = 6 + idleBell * 11 + bar * 11;
                const compactIdlePx = 3.2 + bar * 5.8;
                const idlePx = fullIdlePx + (compactIdlePx - fullIdlePx) * scrubCompactMix;
                const fullExpandedPx = 16 + ptrPeak * 17 + idleBell * 3 + bar * 3;
                const compactExpandedPx = 5.5 + ptrPeak * 6.5 + bar * 3.5;
                const expandedPx = fullExpandedPx + (compactExpandedPx - fullExpandedPx) * scrubCompactMix;
                const px = idlePx + (expandedPx - idlePx) * scrubExpand;
                const scaleX = Math.min(1, px / TICK_MAX_PX);
                const fullIdleAlpha = Math.min(0.95, 0.2 + idleBell * 0.58 + bar * 0.48);
                const compactIdleAlpha = Math.min(0.82, 0.16 + bar * 0.42);
                const idleAlpha = fullIdleAlpha + (compactIdleAlpha - fullIdleAlpha) * scrubCompactMix;
                const fullExpandedAlpha = Math.min(1, 0.38 + ptrPeak * 0.62 + bar * 0.12);
                const compactExpandedAlpha = Math.min(0.92, 0.26 + ptrPeak * 0.54 + bar * 0.14);
                const expandedAlpha = fullExpandedAlpha + (compactExpandedAlpha - fullExpandedAlpha) * scrubCompactMix;
                const alpha = idleAlpha + (expandedAlpha - idleAlpha) * scrubExpand;
                const qScale = Math.round(scaleX * 1000);
                if (qScale !== lastTickScale[i]) {
                    lastTickScale[i] = qScale;
                    tickEl.style.transform = `scaleX(${(qScale / 1000).toFixed(3)})`;
                }
                const qAlpha = Math.round(alpha * 1000);
                if (qAlpha !== lastTickAlpha[i]) {
                    lastTickAlpha[i] = qAlpha;
                    tickEl.style.opacity = (qAlpha / 1000).toFixed(3);
                }
                const qAccent = (scrubExpand > 0.15 && ptrPeak > 0.35) || (scrubExpand <= 0.15 && bar > 0.52) ? 1 : 0;
                if (qAccent !== lastTickAccent[i]) {
                    lastTickAccent[i] = qAccent;
                    tickEl.classList.toggle('is-accent', qAccent === 1);
                }
            }
            if (settling) {
                scrubberDirty = false;
            }
        }
        targetHuePhase += dt * HUE_IDLE_DRIFT;
        currentHuePhase += (targetHuePhase - currentHuePhase) * (1 - Math.exp(-HUE_SMOOTH * dt));
        const totalHue = currentHuePhase + pageProgress * 0.72;
        window.setHuePhase?.(totalHue);
        const nextAccent = updateAccentByPhase(activePalette.accentHue, totalHue, isDark, now);
        if (nextAccent) {
            cassetteScene?.setAccent(nextAccent);
            contactPager?.setAccent(nextAccent);
        }
        const deltaY = pendingPanelScrollPx;
        pendingPanelScrollPx = 0;
        const velocity = dt > 0 ? deltaY / dt : 0;
        const velocityTarget = Math.min(velocity * VELOCITY_SCALE, MAX_DISTORTION);
        if (velocityTarget > targetDistortion) {
            targetDistortion += (velocityTarget - targetDistortion) * Math.min(1, dt * ATTACK_SPEED);
        }
        else {
            targetDistortion *= Math.exp(-DECAY_SPEED * dt);
            if (targetDistortion < 0.0005)
                targetDistortion = 0;
        }
        if (targetDistortion !== lastSentDistortion) {
            lastSentDistortion = targetDistortion;
            window.setDistortion?.(targetDistortion);
        }
        tickRafId = requestAnimationFrame(tick);
    }
    document.addEventListener('visibilitychange', () => {
        syncBgLoopPolicy();
        if (!document.hidden && tickRafId === 0) {
            lastTime = performance.now();
            tickRafId = requestAnimationFrame(tick);
        }
    });
    bootstrapped = true;
    syncBgLoopPolicy();
    if (!document.hidden) {
        tickRafId = requestAnimationFrame(tick);
    }
    window.__sitePreloader?.markStage('app');
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
}
else {
    bootstrap();
}
//# sourceMappingURL=app.js.map