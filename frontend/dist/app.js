import { applyPearlPalette, generatePearlPalette, updateAccentByPhase } from './palette.js';
import { TextScramble } from './scramble.js';
const VELOCITY_SCALE = 0.00018;
const MAX_DISTORTION = 0.24;
const ATTACK_SPEED = 16;
const DECAY_SPEED = 6.5;
const HUE_STIR_SENSITIVITY = 0.35;
const HUE_IDLE_DRIFT = 0.07;
const HUE_SMOOTH = 1.0;
function initScrambleElements() {
    const elements = document.querySelectorAll('.scramble-title, .scramble-sub');
    elements.forEach((el) => {
        const fx = new TextScramble(el);
        const targetText = el.dataset.value ?? el.textContent ?? '';
        window.setTimeout(() => {
            void fx.setText(targetText);
        }, 220);
        el.addEventListener('mouseenter', () => {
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
            btn.textContent = isDark ? 'light' : 'dark';
    }
    syncTheme(false);
    window.addEventListener('wasm-ready', () => syncTheme(false));
    document.getElementById('theme-btn')?.addEventListener('click', () => {
        isDark = !isDark;
        localStorage.setItem('theme', isDark ? 'dark' : 'light');
        activePalette = generatePearlPalette(isDark);
        syncTheme(true);
    });
    // Ленивый тягучий 2D-скролл фона (вертикальный и горизонтальный, колёсико + тач)
    window.addEventListener('wheel', (e) => {
        window.addScroll?.(e.deltaX * 0.00028, -e.deltaY * 0.00028);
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
        window.addScroll?.(dx * 0.00055, -dy * 0.00055);
    }, { passive: true });
    initScrambleElements();
    let hasMouse = false;
    let lastMouseX = 0;
    let lastMouseY = 0;
    let targetHuePhase = 0;
    let currentHuePhase = 0;
    let targetDistortion = 0;
    let lastScrollY = window.scrollY;
    let lastTime = performance.now();
    const floatCards = document.querySelectorAll('.float-card');
    window.addEventListener('mousemove', (e) => {
        const mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        const mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
        floatCards.forEach((card) => {
            const depth = Number(card.dataset.depth ?? 16);
            card.style.setProperty('--px', `${(-mouseX * depth).toFixed(1)}px`);
            card.style.setProperty('--py', `${(mouseY * depth).toFixed(1)}px`);
        });
        if (hasMouse) {
            const dist = Math.hypot(mouseX - lastMouseX, mouseY - lastMouseY);
            targetHuePhase += Math.min(dist, 0.35) * HUE_STIR_SENSITIVITY;
        }
        else {
            hasMouse = true;
        }
        lastMouseX = mouseX;
        lastMouseY = mouseY;
        window.setMouse?.(mouseX, mouseY);
    });
    function tick(now) {
        const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
        lastTime = now;
        targetHuePhase += dt * HUE_IDLE_DRIFT;
        currentHuePhase += (targetHuePhase - currentHuePhase) * (1 - Math.exp(-HUE_SMOOTH * dt));
        window.setHuePhase?.(currentHuePhase);
        updateAccentByPhase(activePalette.accentHue, currentHuePhase, isDark);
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