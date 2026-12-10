import { applyPearlPalette, generatePearlPalette, updateAccentByPhase } from './palette.js';
import { TextScramble } from './scramble.js';
const VELOCITY_SCALE = 0.00018;
const MAX_DISTORTION = 0.24;
const ATTACK_SPEED = 16;
const DECAY_SPEED = 6.5;
const HUE_STIR_SENSITIVITY = 0.35;
const HUE_IDLE_DRIFT = 0.07;
const HUE_SMOOTH = 1.0;
function initScrambleElements(isDeckScrolling) {
    const elements = document.querySelectorAll('.scramble-title, .scramble-sub');
    elements.forEach((el) => {
        const fx = new TextScramble(el);
        const targetText = el.dataset.value ?? el.textContent ?? '';
        window.setTimeout(() => {
            void fx.setText(targetText);
        }, 220);
        el.addEventListener('mouseenter', () => {
            if (isDeckScrolling())
                return;
            void fx.setText(targetText);
        });
    });
}
function bootstrap() {
    let isDark = localStorage.getItem('theme') === 'dark';
    let activePalette = generatePearlPalette(isDark);
    function syncTheme(withSwirl = false) {
        document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
        applyPearlPalette(activePalette);
        window.setDarkMode?.(isDark ? 1 : 0);
        if (withSwirl)
            window.triggerSwirl?.(isDark ? 1.35 : -1.35);
        const btn = document.getElementById('theme-btn');
        if (btn)
            btn.textContent = isDark ? 'Light' : 'Dark';
    }
    syncTheme(false);
    window.addEventListener('wasm-ready', () => syncTheme(false));
    document.getElementById('theme-btn')?.addEventListener('click', () => {
        isDark = !isDark;
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
        activePalette = generatePearlPalette(isDark);
        syncTheme(true);
    });
    const deck = document.getElementById('deck');
    const header = document.querySelector('.header');
    const menuBtn = document.getElementById('menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    const navButtons = document.querySelectorAll('.nav-btn');
    let pageProgress = 0;
    let isDeckScrolling = false;
    let deckScrollTimer = 0;
    function markDeckScrolling() {
        isDeckScrolling = true;
        window.clearTimeout(deckScrollTimer);
        deckScrollTimer = window.setTimeout(() => {
            isDeckScrolling = false;
        }, 260);
    }
    function setMenuOpen(open) {
        if (!menuBtn || !mobileMenu)
            return;
        menuBtn.setAttribute('aria-expanded', String(open));
        mobileMenu.hidden = !open;
    }
    menuBtn?.addEventListener('click', () => {
        const isOpen = menuBtn.getAttribute('aria-expanded') === 'true';
        setMenuOpen(!isOpen);
        window.triggerSwirl?.(isOpen ? -0.95 : 0.95);
    });
    function goToPage(index) {
        if (!deck)
            return;
        const maxPage = 3;
        const clamped = Math.max(0, Math.min(maxPage, index));
        setMenuOpen(false);
        markDeckScrolling();
        deck.scrollTo({
            left: clamped * window.innerWidth,
            behavior: 'smooth'
        });
    }
    navButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            goToPage(Number(btn.dataset.page ?? 0));
        });
    });
    document.querySelector('.logo')?.addEventListener('click', (e) => {
        e.preventDefault();
        goToPage(0);
    });
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            setMenuOpen(false);
            return;
        }
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || !deck)
            return;
        const current = Math.round(deck.scrollLeft / window.innerWidth);
        if (e.key === 'ArrowRight')
            goToPage(current + 1);
        if (e.key === 'ArrowLeft')
            goToPage(current - 1);
    });
    // Событие прокрутки колоды: обновляем прогресс и активную кнопку
    deck?.addEventListener('scroll', () => {
        markDeckScrolling();
        pageProgress = deck.scrollLeft / window.innerWidth;
        window.setPageOffset?.(pageProgress);
        const active = Math.round(pageProgress);
        navButtons.forEach((btn) => {
            if (Number(btn.dataset.page) === active) {
                btn.setAttribute('aria-current', 'page');
            }
            else {
                btn.removeAttribute('aria-current');
            }
        });
    }, { passive: true });
    window.addEventListener('wheel', (e) => {
        window.addScroll?.(0, -e.deltaY * 0.00028);
    }, { passive: true });
    let lastTouchX = 0;
    let lastTouchY = 0;
    window.addEventListener('touchstart', (e) => {
        const touch = e.touches[0];
        if (e.touches.length !== 1 || !touch)
            return;
        lastTouchX = touch.clientX;
        lastTouchY = touch.clientY;
    }, { passive: true });
    window.addEventListener('touchmove', (e) => {
        const touch = e.touches[0];
        if (e.touches.length !== 1 || !touch)
            return;
        const dx = lastTouchX - touch.clientX;
        const dy = lastTouchY - touch.clientY;
        lastTouchX = touch.clientX;
        lastTouchY = touch.clientY;
        window.addScroll?.(0, -dy * 0.00055);
    }, { passive: true });
    initScrambleElements(() => isDeckScrolling);
    const HEADER_WAVE_RADIUS = 100;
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
    let targetHuePhase = 0;
    let currentHuePhase = 0;
    let targetDistortion = 0;
    let lastScrollY = window.scrollY;
    let lastTime = performance.now();
    const floatCards = document.querySelectorAll('.float-card');
    function getDistToRect(x, y, rect) {
        const nearestX = Math.max(rect.left, Math.min(rect.right, x));
        const nearestY = Math.max(rect.top, Math.min(rect.bottom, y));
        return Math.hypot(x - nearestX, y - nearestY);
    }
    window.addEventListener('pointermove', (e) => {
        const mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        const mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
        const now = performance.now();
        floatCards.forEach((card) => {
            const depth = Number(card.dataset.depth ?? 16);
            card.style.setProperty('--px', `${(-mouseX * depth).toFixed(1)}px`);
            card.style.setProperty('--py', `${(mouseY * depth).toFixed(1)}px`);
        });
        if (hasMouse) {
            const dist = Math.hypot(mouseX - lastMouseX, mouseY - lastMouseY);
            targetHuePhase += Math.min(dist, 0.35) * HUE_STIR_SENSITIVITY;
            // Локальный глитч-отклик по стеклу, когда курсор в пределах 100px от .header
            if (header) {
                const rect = header.getBoundingClientRect();
                const distToHeader = getDistToRect(e.clientX, e.clientY, rect);
                if (distToHeader <= HEADER_WAVE_RADIUS) {
                    const dtMove = Math.max((now - lastMoveTime) / 1000, 0.008);
                    const dxPx = e.clientX - lastClientX;
                    const dyPx = e.clientY - lastClientY;
                    const movePx = Math.hypot(dxPx, dyPx);
                    const speedPx = movePx / dtMove;
                    if (movePx > 1) {
                        const impulse = Math.min(1, 0.42 + speedPx / 950);
                        wavePulse = Math.min(1, Math.max(wavePulse, impulse));
                        waveX = e.clientX;
                        waveY = e.clientY;
                        waveDirX = dxPx / movePx;
                        waveDirY = dyPx / movePx;
                        waveActive = true;
                    }
                }
            }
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
    function tick(now) {
        const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
        lastTime = now;
        // Затухание и проекция глитч-волны в радиусе 100px от .header
        if (header && waveActive) {
            wavePulse *= Math.exp(-4.8 * dt);
            waveX += waveDirX * 85 * dt * wavePulse;
            waveY += waveDirY * 85 * dt * wavePulse;
            const rect = header.getBoundingClientRect();
            const distToHeader = getDistToRect(waveX, waveY, rect);
            const proximity = Math.max(0, 1 - distToHeader / HEADER_WAVE_RADIUS);
            const intensity = wavePulse * proximity;
            if (wavePulse < 0.006 || intensity < 0.005) {
                wavePulse = 0;
                waveActive = false;
                header.style.setProperty('--g-pulse', '0');
                header.style.setProperty('--g-dx', '0px');
                header.style.setProperty('--g-dy', '0px');
            }
            else {
                const gx = Math.max(0, Math.min(rect.width, waveX - rect.left));
                const gy = Math.max(0, Math.min(rect.height, waveY - rect.top));
                header.style.setProperty('--gx', `${gx.toFixed(1)}px`);
                header.style.setProperty('--gy', `${gy.toFixed(1)}px`);
                header.style.setProperty('--g-dx', `${(waveDirX * 16 * intensity).toFixed(2)}px`);
                header.style.setProperty('--g-dy', `${(waveDirY * 7 * intensity).toFixed(2)}px`);
                header.style.setProperty('--g-pulse', intensity.toFixed(3));
            }
        }
        targetHuePhase += dt * HUE_IDLE_DRIFT;
        currentHuePhase += (targetHuePhase - currentHuePhase) * (1 - Math.exp(-HUE_SMOOTH * dt));
        const totalHue = currentHuePhase + pageProgress * 0.85;
        window.setHuePhase?.(totalHue);
        updateAccentByPhase(activePalette.accentHue, totalHue, isDark);
        const deltaY = Math.abs(window.scrollY - lastScrollY);
        lastScrollY = window.scrollY;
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
        window.setDistortion?.(targetDistortion);
        requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
}
else {
    bootstrap();
}
//# sourceMappingURL=app.js.map