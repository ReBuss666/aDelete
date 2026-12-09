const SPACING_X = 110;
const SPACING_Y = 32;
const ROW_SHIFT = 35; // Сдвиг каждого ряда влево
const GLITCH_CHARS = '@#$%&*!?aDeLtE01';
const ACTIVE_WORD = ['a', 'D', 'e', 'l', 'e', 't', 'e'];
const IDLE_WORD = ['D', 'e', 'l', 'e', 't', 'e', ' '];
const IDLE_COLOR = 'rgba(156, 164, 155, 0.12)';
// Константы FSM в секундах (не зависят от герцовки монитора)
const FREEZE_DECAY_PER_SEC = 1.8; // Эквивалент 0.03 за кадр при 60 FPS
const SCRAMBLE_MIN_SEC = 0.33; // ~20 кадров при 60 FPS
const SCRAMBLE_RANGE_SEC = 0.33; // ~20..40 кадров при 60 FPS
const SCRAMBLE_ALPHA_DIV = 0.58; // ~35 кадров при 60 FPS
const GLITCH_STEP_SEC = 0.033; // Частота смены случайного символа (~30 Гц)
export function startTextGrid(getDistortion) {
    const el = document.getElementById('text-canvas');
    if (!(el instanceof HTMLCanvasElement)) {
        throw new Error('Canvas #text-canvas not found');
    }
    const maybeCtx = el.getContext('2d');
    if (!maybeCtx) {
        throw new Error('Failed to acquire 2D context for #text-canvas');
    }
    const canvas = el;
    const ctx = maybeCtx;
    let viewWidth = 0;
    let viewHeight = 0;
    let cols = 0;
    let rows = 0;
    let rafId = 0;
    let lastTime = performance.now();
    const gridState = [];
    function initGrid() {
        gridState.length = 0;
        for (let r = 0; r < rows; r++) {
            const row = [];
            for (let c = 0; c < cols; c++) {
                const wordChars = [];
                for (let i = 0; i < ACTIVE_WORD.length; i++) {
                    wordChars.push({
                        state: 'IDLE',
                        freezeProgress: 0,
                        scrambleTimer: 0,
                        glitchCooldown: 0,
                        char: IDLE_WORD[i] ?? ' ',
                        color: IDLE_COLOR,
                    });
                }
                row.push(wordChars);
            }
            gridState.push(row);
        }
    }
    function resizeTextCanvas() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        viewWidth = window.innerWidth;
        viewHeight = window.innerHeight;
        canvas.width = Math.floor(viewWidth * dpr);
        canvas.height = Math.floor(viewHeight * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        rows = Math.ceil(viewHeight / SPACING_Y) + 2;
        // Запас колонок с учётом максимального сдвига рядов влево
        const maxShift = rows * ROW_SHIFT;
        cols = Math.ceil((viewWidth + maxShift) / SPACING_X) + 4;
        initGrid();
    }
    window.addEventListener('resize', resizeTextCanvas);
    resizeTextCanvas();
    function drawTextGrid(now) {
        // Ограничиваем dt до 0.1 сек, чтобы переключение вкладок не ломало FSM
        const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
        lastTime = now;
        ctx.clearRect(0, 0, viewWidth, viewHeight);
        ctx.font = '14px "JetBrains Mono", monospace';
        const distortion = getDistortion();
        const aspect = viewHeight > 0 ? viewWidth / viewHeight : 1;
        const charWidth = ctx.measureText('M').width || 8.4;
        const uTime = now / 1000.0;
        const wavePos = ((uTime * 0.45) % 2.4) - 0.7;
        for (let r = 0; r < rows; r++) {
            const row = gridState[r];
            if (!row)
                continue;
            const y = r * SPACING_Y;
            for (let c = 0; c < cols; c++) {
                const wordChars = row[c];
                if (!wordChars)
                    continue;
                const baseX = c * SPACING_X - r * ROW_SHIFT;
                for (let i = 0; i < ACTIVE_WORD.length; i++) {
                    const charObj = wordChars[i];
                    if (!charObj)
                        continue;
                    const sourceX = baseX + i * charWidth;
                    const sourceY = y;
                    const centeredX = (sourceX / viewWidth - 0.5) * aspect;
                    const centeredY = sourceY / viewHeight - 0.5;
                    const radius = centeredX * centeredX + centeredY * centeredY;
                    const scale = 1.0 + distortion * radius * 0.35;
                    const x = ((centeredX * scale) / aspect + 0.5) * viewWidth;
                    const drawY = (centeredY * scale + 0.5) * viewHeight;
                    if (x + charWidth < 0 ||
                        x > viewWidth ||
                        drawY < -SPACING_Y ||
                        drawY > viewHeight + SPACING_Y) {
                        continue;
                    }
                    const uvX = sourceX / viewWidth;
                    const uvY = sourceY / viewHeight;
                    const diag = (uvX + uvY) * 0.5;
                    const dist = Math.abs(diag - wavePos);
                    // 1. УДАР ЛАЗЕРА
                    if (dist < 0.018 && charObj.state === 'IDLE') {
                        charObj.state = 'FREEZE';
                        charObj.char = ACTIVE_WORD[i] ?? ' ';
                        charObj.freezeProgress = 1.0;
                    }
                    // 2. ФАЗА FREEZE
                    if (charObj.state === 'FREEZE') {
                        const p = Math.max(charObj.freezeProgress, 0);
                        const rCol = Math.floor(124 + (255 - 124) * p);
                        const gCol = Math.floor(7 + (255 - 7) * p);
                        const bCol = Math.floor(27 + (255 - 27) * p);
                        charObj.color = `rgb(${rCol}, ${gCol}, ${bCol})`;
                        charObj.freezeProgress -= FREEZE_DECAY_PER_SEC * dt;
                        if (charObj.freezeProgress <= 0) {
                            charObj.state = 'SCRAMBLE';
                            charObj.scrambleTimer = SCRAMBLE_MIN_SEC + Math.random() * SCRAMBLE_RANGE_SEC;
                            charObj.glitchCooldown = 0;
                        }
                    }
                    // 3. ФАЗА SCRAMBLE
                    else if (charObj.state === 'SCRAMBLE') {
                        charObj.scrambleTimer -= dt;
                        charObj.glitchCooldown -= dt;
                        if (charObj.glitchCooldown <= 0) {
                            const randomIdx = Math.floor(Math.random() * GLITCH_CHARS.length);
                            charObj.char = GLITCH_CHARS[randomIdx] ?? '#';
                            charObj.glitchCooldown = GLITCH_STEP_SEC;
                        }
                        const alpha = charObj.scrambleTimer / SCRAMBLE_ALPHA_DIV;
                        charObj.color = `rgba(124, 7, 27, ${Math.max(alpha, 0.2)})`;
                        if (charObj.scrambleTimer <= 0) {
                            charObj.state = 'IDLE';
                            charObj.char = IDLE_WORD[i] ?? ' ';
                            charObj.color = IDLE_COLOR;
                        }
                    }
                    if (charObj.char !== ' ') {
                        ctx.fillStyle = charObj.color;
                        ctx.fillText(charObj.char, x, drawY);
                    }
                }
            }
        }
        rafId = requestAnimationFrame(drawTextGrid);
    }
    rafId = requestAnimationFrame(drawTextGrid);
    return () => {
        cancelAnimationFrame(rafId);
        window.removeEventListener('resize', resizeTextCanvas);
    };
}
//# sourceMappingURL=text_bg.js.map