import { t } from './i18n.js';
const PROJECTS = [
    {
        id: 'voxet',
        title: 'VoxetGameEngine',
        repoUrl: 'https://github.com/ReBuss666/VoxetGameEngine',
        repoLabel: 'ReBuss666/VoxetGameEngine',
        role: { en: '2.5D Sector Engine', ru: '2.5D-движок' },
        version: 'v0.0.1',
        summary: {
            en: 'Doom & Build-inspired 2.5D sector engine in C++17 & SFML 3 with portals, 480×300 retro pipeline, and custom map editor.',
            ru: '2.5D-секторный движок на C++17 и SFML 3 в духе Doom и Build: порталы, ретро-буфер 480×300 и редактор карт.',
        },
        previewSrc: '../assets/projects/voxet-still.webp',
        previewAlt: {
            en: 'VoxetGameEngine title menu with PSX fire effect',
            ru: 'Главное меню VoxetGameEngine с PSX-эффектом огня',
        },
        stack: ['C++17', 'SFML 3', 'OpenGL', 'CMake', 'PySide6'],
        overview: {
            en: 'Custom 2.5D engine built from scratch around portal-connected sectors, crunchy nearest-neighbor presentation (480×300 internal buffer + 1920×1200 scalable UI), and responsive FPS physics.',
            ru: 'Собственный 2.5D-движок с нуля: комнаты-секторы с порталами, чёткий ретро-пайплайн без мыла (внутренний буфер 480×300 и масштабируемый UI 1920×1200) и отзывчивая шутерная физика.',
        },
        media: [
            {
                kind: 'video',
                src: '../assets/projects/voxet-demo.mp4',
                poster: '../assets/projects/voxet-still.webp',
                label: { en: 'Live demo', ru: 'Демо' },
                caption: {
                    en: 'PSX fire menu, portal sectors, 3D hitscan & bullet decals',
                    ru: 'PSX-огонь в меню, секторные порталы, 3D hitscan и декали пуль',
                },
                alt: { en: 'VoxetGameEngine live gameplay demo', ru: 'Видеодемонстрация VoxetGameEngine' },
            },
            {
                kind: 'image',
                src: '../assets/projects/voxet-gameplay.webp',
                label: { en: 'Gameplay', ru: 'Геймплей' },
                caption: {
                    en: 'Polygon map · 480×300 nearest-neighbor viewport + 2D minimap',
                    ru: 'Карта «Полигон» · ретро-вьюпорт 480×300 и 2D-миникарта',
                },
                alt: { en: 'VoxetGameEngine gameplay frame', ru: 'Кадр геймплея VoxetGameEngine' },
            },
            {
                kind: 'image',
                src: '../assets/projects/voxet-still.webp',
                label: { en: 'Menu & Fire', ru: 'Меню и огонь' },
                caption: {
                    en: 'GLSL logo shader, JSON map selector & real-time PSX fire buffer',
                    ru: 'GLSL-шейдер логотипа, выбор JSON-карт и буфер PSX-огня',
                },
                alt: { en: 'VoxetGameEngine menu screen', ru: 'Экран меню VoxetGameEngine' },
            },
            {
                kind: 'image',
                src: '../assets/projects/voxet-map-editor.png',
                label: { en: 'Map Editor', ru: 'Редактор карт' },
                caption: {
                    en: 'PySide6 sector & portal GUI editor: heights, lighting, textures & neighbor walls',
                    ru: 'GUI-редактор уровней на PySide6: секторы, порталы, высоты, свет и текстуры стен',
                },
                alt: { en: 'VoxetGameEngine PySide6 Map Editor utility', ru: 'Утилита редактора карт VoxetGameEngine на PySide6' },
            },
        ],
        features: [
            {
                en: 'Sector & portal renderer: multi-height rooms, textured floors & ceilings, vertical pitch look, sector lighting, and distance fog.',
                ru: 'Секторный рендер и порталы: комнаты с разными высотами, текстурированный пол/потолок, вертикальный обзор (pitch), освещение секторов и затухание по дистанции.',
            },
            {
                en: 'Retro pipeline: 480×300 nearest-neighbor internal buffer, scalable 1920×1200 UI, PSX fire menu, GLSL logo shader, and 2D top-down view (Tab).',
                ru: 'Ретро-пайплайн: внутренний буфер 480×300 (nearest-neighbor), масштабируемый UI 1920×1200, PSX-огонь в меню, GLSL-шейдер логотипа и 2D-карта (Tab).',
            },
            {
                en: 'Combat & physics: 3D hitscan, material-aware bullet decals, static & moving targets with zonal damage, step-up collisions, jump, sprint, crouch & recoil.',
                ru: 'Стрельба и физика: 3D hitscan, декали от пуль по материалу стен, мишени с зональным уроном, ступеньки, прыжок, спринт, приседание и отдача.',
            },
            {
                en: 'Level tooling: JSON maps (assets/maps/) paired with a standalone PySide6 GUI Map Editor.',
                ru: 'Инструменты: уровни в JSON (assets/maps/) и собственный GUI-редактор карт на PySide6.',
            },
        ],
    },
    {
        id: 'fswap',
        title: 'fswap',
        repoUrl: 'https://github.com/ReBuss666/fswap',
        repoLabel: 'ReBuss666/fswap',
        role: { en: 'Atomic Swap CLI', ru: 'CLI для атомарного обмена' },
        version: 'MIT',
        summary: {
            en: 'Fast C++17 Linux CLI for safe content & atomic kernel file/directory swapping via renameat2(RENAME_EXCHANGE).',
            ru: 'Быстрая C++17 CLI-утилита для Linux: безопасный обмен содержимым и мгновенный атомарный обмен через renameat2(RENAME_EXCHANGE).',
        },
        previewSrc: '../assets/projects/fswap-still.webp',
        previewAlt: {
            en: 'fswap terminal output showing swap and instant undo',
            ru: 'Вывод утилиты fswap в Linux-терминале',
        },
        stack: ['C++17', 'Linux', 'renameat2', 'POSIX', 'Bash / Zsh'],
        overview: {
            en: 'Built to replace fragile temporary mv chains. By default fswap exchanges contents while keeping original paths, inodes, ownership & chmod intact; with -a it executes zero-copy kernel renameat2(RENAME_EXCHANGE).',
            ru: 'Замена хрупким цепочкам с временным mv. По умолчанию fswap безопасно меняет содержимое (сохраняя исходные пути, inode, владельцев и права chmod), а с флагом -a делает мгновенный обмен на уровне ядра через renameat2(RENAME_EXCHANGE).',
        },
        media: [
            {
                kind: 'image',
                src: '../assets/projects/fswap-demo.gif',
                label: { en: 'CLI Demo GIF', ru: 'Демо в терминале' },
                caption: {
                    en: 'Content swap, atomic kernel exchange (-a) & instant undo (-u)',
                    ru: 'Обмен содержимым, атомарный режим (-a) и мгновенный откат (-u)',
                },
                alt: { en: 'Animated terminal demo of fswap CLI', ru: 'Анимация работы fswap в терминале' },
            },
            {
                kind: 'image',
                src: '../assets/projects/fswap-still.webp',
                label: { en: 'Directory swap', ru: 'Обмен папок' },
                caption: {
                    en: 'Directory tree content exchange preserving top-level folder permissions',
                    ru: 'Обмен содержимого директорий с сохранением прав исходных папок',
                },
                alt: { en: 'fswap directory swap screenshot', ru: 'Скриншот обмена директорий в fswap' },
            },
        ],
        fswapFlags: [
            {
                flag: '-a, --atomic',
                desc: {
                    en: 'Instant kernel renameat2(AT_FDCWD, ..., RENAME_EXCHANGE) for files, dirs & symlinks (auto-fallback cross-device).',
                    ru: 'Мгновенный ядерный renameat2(AT_FDCWD, ..., RENAME_EXCHANGE) для файлов, папок и симлинков (с фолбэком между дисками).',
                },
            },
            {
                flag: '-p, --perms',
                desc: {
                    en: 'Swap chmod permission bits alongside file contents in default mode.',
                    ru: 'Меняет права chmod вместе с содержимым в стандартном режиме.',
                },
            },
            {
                flag: '-n, --dry-run',
                desc: {
                    en: 'Preview every swap or undo operation without modifying anything on disk.',
                    ru: 'Показывает план обмена или отката без изменений на диске.',
                },
            },
            {
                flag: '-u, --undo',
                desc: {
                    en: 'Safely revert the previous swap from $XDG_STATE_HOME/fswap/last_swap.',
                    ru: 'Безопасно откатывает последний обмен из $XDG_STATE_HOME/fswap/last_swap.',
                },
            },
        ],
        fswapSafety: {
            en: 'Safety & ergonomics: pre-flight permission checks, private 0600 mkstemp / 0700 mkdtemp staging with automatic rollback on failure, -- separator for dash-prefixed names, Bash/Zsh completions & Arch PKGBUILD.',
            ru: 'Безопасность и детали: проверка прав до старта, приватные временные файлы 0600 (mkstemp) и каталоги 0700 (mkdtemp) с автооткатом при сбое, разделитель -- для имён с дефисом, автодополнения Bash/Zsh и Arch PKGBUILD.',
        },
    },
    {
        id: 'blackhole',
        title: 'BlackHole',
        repoUrl: 'https://github.com/ReBuss666/BlackHole',
        repoLabel: 'ReBuss666/BlackHole',
        role: { en: 'Contribution · GPU Rework', ru: 'Контрибьют · Рефакторинг и 3D' },
        version: 'OpenGL 4.3',
        summary: {
            en: 'Contribution & deep rework of kavan010’s black hole simulation: refactored pipeline, GPU optimization, 3D mesh lensing & reworked light ring.',
            ru: 'Контрибьют и переработка симуляции чёрной дыры: рефакторинг, оптимизация, 3D-объекты в искривлённом пространстве и новое световое кольцо.',
        },
        previewSrc: '../assets/projects/blackhole-still.webp',
        previewAlt: {
            en: 'BlackHole real-time Schwarzschild lensing with reworked accretion ring and polar grid',
            ru: 'Рендер чёрной дыры BlackHole с переработанным световым кольцом и полярной сеткой',
        },
        stack: ['C++17', 'OpenGL 4.3', 'Compute Shaders', 'GLSL', 'GLM', 'libepoxy', 'tiny_obj_loader'],
        overview: {
            en: 'Real-time Schwarzschild geodesic ray-marcher running completely on GPU Compute Shaders — refactored from kavan010’s flat YouTube prototype into a modular HDR-lit engine with curved-space 3D geometry.',
            ru: 'Симуляция чёрной дыры в метрике Шварцшильда целиком на GPU Compute Shaders — переработана из плоского прототипа ютубера kavan010 в модульный HDR-движок с линзированием 3D-мешей.',
        },
        media: [
            {
                kind: 'video',
                src: '../assets/projects/blackhole-demo.mp4',
                poster: '../assets/projects/blackhole-still.webp',
                label: { en: 'GPU Simulation', ru: 'Симуляция GPU' },
                caption: {
                    en: 'Adaptive RK4 geodesics, reworked Doppler-beamed accretion ring & equatorial polar grid',
                    ru: 'Адаптивный RK4, переработанное кольцо с эффектом Доплера и полярная сетка',
                },
                alt: { en: 'BlackHole GPU ray-marching demo', ru: 'Видеодемонстрация симуляции BlackHole' },
            },
            {
                kind: 'image',
                src: '../assets/projects/blackhole-still.webp',
                label: { en: 'Light ring & grid', ru: 'Световое кольцо' },
                caption: {
                    en: 'Photon sphere, gravitational redshift & unified polar grid inside geodesic.comp',
                    ru: 'Фотонная сфера, гравитационное красное смещение и встроенная сетка в geodesic.comp',
                },
                alt: { en: 'BlackHole light ring and equatorial grid', ru: 'Световое кольцо и сетка BlackHole' },
            },
        ],
        blackholeCredit: {
            author: 'kavan010/black_hole',
            origUrl: 'https://github.com/kavan010/black_hole',
            videoUrl: 'https://youtu.be/8-B6ryuBkCM',
            note: {
                en: 'Contribution / expanded rework based on kavan010’s original black hole simulation & YouTube video.',
                ru: 'Контрибьют и расширенная переработка на базе симуляции и видео ютубера kavan010.',
            },
            originalLabel: { en: 'Original prototype (kavan010)', ru: 'Исходный код ютубера (kavan010)' },
            originalItems: [
                {
                    en: 'Flat single-folder files (black_hole.cpp, 2D_lensing.cpp, CPU-geodesic.cpp) with vcpkg & prebuilt .exe.',
                    ru: 'Плоская папка с разрозненными прототипами (black_hole.cpp, 2D_lensing.cpp, CPU-geodesic.cpp), vcpkg и готовым .exe.',
                },
                {
                    en: 'Separate grid.vert / grid.frag pass and basic flat accretion ring around primitive spheres.',
                    ru: 'Отдельный проход grid.vert / grid.frag, простой плоский диск и базовые сферы без сложных 3D-моделей.',
                },
                {
                    en: 'No HDR render target, bloom, tone mapping, or polar-safe orbital camera controls.',
                    ru: 'Без HDR-буфера, bloom, tone mapping и плавной полносферной орбитальной камеры.',
                },
            ],
            reworkedLabel: { en: 'Refactored & added by me', ru: 'Переработано и добавлено мной' },
            reworkedItems: [
                {
                    en: 'Modular src/include/shaders/assets layout + clean CMake & libepoxy build (dropped vcpkg & stray binaries).',
                    ru: 'Модульная архитектура src/include/shaders/assets и чистая сборка CMake + libepoxy (без vcpkg и мусорных бинарников).',
                },
                {
                    en: 'Reworked light ring & accretion disk: adaptive RK4 solver, procedural fBM turbulence, Keplerian rotation, Doppler beaming, gravitational redshift & unified polar grid.',
                    ru: 'Переработанное световое кольцо и диск: адаптивный шаг RK4, fBM-турбулентность, кеплеровское вращение, эффект Доплера, красное смещение и встроенная полярная сетка.',
                },
                {
                    en: 'Curved-space 3D .obj rendering (Blender Suzanne) via SSBO + Möller–Trumbore + bounding-sphere culling + Blinn-Phong/Fresnel disk lighting.',
                    ru: 'Рендер 3D-объектов (.obj, Suzanne) в искривлённом пространстве через SSBO, Мёллер–Трумбор, bounding-sphere culling и освещение от диска.',
                },
                {
                    en: 'Full rgba16f HDR pipeline (12-tap bloom, ACES filmic tone mapping) + full-sphere camera, auto-orbit (C), pause (Space) & FPS counter.',
                    ru: 'Полноценный HDR-пайплайн (rgba16f, 12-точечный bloom, ACES tone mapping), полносферная камера, автооблёт (C), пауза (Space) и счётчик FPS.',
                },
            ],
        },
    },
];
// Классическая 37-цветная палитра PSX/DOOM огня для кнопки VoxetGameEngine
const DOOM_FIRE_PALETTE = [
    [12, 8, 8, 0],
    [28, 9, 8, 0],
    [48, 12, 8, 65],
    [68, 15, 8, 130],
    [88, 18, 8, 185],
    [112, 26, 8, 224],
    [136, 36, 8, 244],
    [158, 46, 8, 255],
    [175, 58, 8, 255],
    [191, 70, 8, 255],
    [207, 78, 8, 255],
    [220, 86, 8, 255],
    [226, 94, 10, 255],
    [230, 102, 12, 255],
    [228, 110, 14, 255],
    [224, 118, 16, 255],
    [220, 126, 18, 255],
    [216, 134, 20, 255],
    [214, 142, 24, 255],
    [212, 150, 28, 255],
    [210, 158, 32, 255],
    [208, 166, 36, 255],
    [206, 174, 42, 255],
    [206, 180, 48, 255],
    [206, 186, 54, 255],
    [208, 192, 62, 255],
    [212, 198, 72, 255],
    [216, 204, 84, 255],
    [220, 210, 98, 255],
    [226, 216, 116, 255],
    [232, 222, 136, 255],
    [238, 228, 158, 255],
    [244, 234, 180, 255],
    [248, 240, 202, 255],
    [252, 246, 222, 255],
    [255, 251, 238, 255],
    [255, 255, 255, 255],
];
const FSWAP_GLYPHS = '0101abcdef0123456789#/$>_[]';
function prefersReducedMotion() {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className)
        node.className = className;
    if (text !== undefined)
        node.textContent = text;
    return node;
}
function createExternalLinkIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '13');
    svg.setAttribute('height', '13');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M5 11L11 5M11 5H6.2M11 5V9.8');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.5');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    return svg;
}
function createCloseIcon() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', 'M4 4L12 12M12 4L4 12');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linecap', 'round');
    svg.appendChild(path);
    return svg;
}
function createChevronIcon(dir) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '15');
    svg.setAttribute('height', '15');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', dir === 'prev' ? 'M10.2 3.4L5.6 8L10.2 12.6' : 'M5.8 3.4L10.4 8L5.8 12.6');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path);
    return svg;
}
class VoxetButtonFire {
    canvas;
    ctx;
    w;
    h;
    pixels;
    imgData;
    state = 'idle';
    rafId = 0;
    lastStepMs = 0;
    baseHeat = 0;
    disposed = false;
    constructor(canvas, w = 58, h = 20) {
        this.canvas = canvas;
        this.w = w;
        this.h = h;
        this.canvas.width = w;
        this.canvas.height = h;
        this.ctx = canvas.getContext('2d', { alpha: true });
        this.pixels = new Uint8Array(w * h);
        this.imgData = this.ctx ? this.ctx.createImageData(w, h) : null;
    }
    start() {
        if (this.disposed || prefersReducedMotion())
            return;
        this.state = 'hover';
        this.canvas.classList.add('is-active');
        this.ensureLoop();
    }
    stop() {
        if (this.disposed || this.state !== 'hover')
            return;
        this.state = 'cooling';
        this.ensureLoop();
    }
    reset() {
        this.stopLoop();
        this.state = 'idle';
        this.baseHeat = 0;
        this.pixels.fill(0);
        this.ctx?.clearRect(0, 0, this.w, this.h);
        this.canvas.classList.remove('is-active');
    }
    dispose() {
        this.disposed = true;
        this.reset();
    }
    isAlive() {
        return this.state !== 'idle';
    }
    ensureLoop() {
        if (this.rafId !== 0 || this.disposed)
            return;
        this.lastStepMs = 0;
        this.rafId = requestAnimationFrame(this.tick);
    }
    stopLoop() {
        if (this.rafId !== 0) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    }
    tick = (now) => {
        this.rafId = 0;
        if (this.disposed || !this.isAlive())
            return;
        if (this.lastStepMs === 0 || now - this.lastStepMs >= 32) {
            this.lastStepMs = now;
            if (this.step()) {
                this.draw();
            }
        }
        if (this.isAlive()) {
            this.rafId = requestAnimationFrame(this.tick);
        }
    };
    step() {
        const w = this.w;
        const h = this.h;
        const buf = this.pixels;
        if (this.state === 'hover') {
            this.baseHeat = Math.min(36, this.baseHeat + 7);
            const bottom = (h - 1) * w;
            for (let x = 0; x < w; x++) {
                const drop = Math.random() < 0.2 ? 4 : 0;
                buf[bottom + x] = Math.max(0, this.baseHeat - drop);
            }
        }
        else if (this.state === 'cooling') {
            this.baseHeat = Math.max(0, this.baseHeat - 8);
            const bottom = (h - 1) * w;
            for (let x = 0; x < w; x++) {
                buf[bottom + x] = Math.max(0, (buf[bottom + x] ?? 0) - 6 - Math.floor(Math.random() * 4));
            }
        }
        let anyPixel = false;
        for (let y = 1; y < h; y++) {
            const srcRow = y * w;
            const dstRow = (y - 1) * w;
            for (let x = 0; x < w; x++) {
                const v = buf[srcRow + x] ?? 0;
                if (v === 0) {
                    buf[dstRow + x] = 0;
                    continue;
                }
                const r = Math.floor(Math.random() * 4);
                const decay = this.state === 'cooling' ? 3 + (r & 1) : 1 + (r & 2 ? 1 : 0);
                const next = Math.max(0, v - decay);
                const nx = Math.max(0, Math.min(w - 1, x - (r & 1) + (Math.random() < 0.5 ? 0 : 1)));
                buf[dstRow + nx] = next;
                if (next > 2)
                    anyPixel = true;
            }
        }
        if (this.state === 'cooling' && !anyPixel) {
            this.state = 'idle';
            this.pixels.fill(0);
            this.ctx?.clearRect(0, 0, w, h);
            this.canvas.classList.remove('is-active');
            return false;
        }
        return true;
    }
    draw() {
        if (!this.ctx || !this.imgData)
            return;
        const data = this.imgData.data;
        const buf = this.pixels;
        for (let i = 0; i < buf.length; i++) {
            const col = DOOM_FIRE_PALETTE[Math.min(36, buf[i] ?? 0)] ?? DOOM_FIRE_PALETTE[0];
            const p = i * 4;
            data[p] = col[0];
            data[p + 1] = col[1];
            data[p + 2] = col[2];
            data[p + 3] = col[3];
        }
        this.ctx.putImageData(this.imgData, 0, 0);
    }
}
class FswapButtonMatrix {
    btnEl;
    canvas;
    ctx;
    hovered = false;
    pointerActive = false;
    strength = 0;
    pointerEnergy = 0;
    targetPtrX = 0.5;
    targetPtrY = 0.5;
    smoothPtrX = 0.5;
    smoothPtrY = 0.5;
    magX = 0;
    magY = 0;
    tiltX = 0;
    tiltY = 0;
    rafId = 0;
    lastMs = 0;
    cssW = 0;
    cssH = 0;
    dpr = 1;
    cols = [];
    rowsCount = 5;
    disposed = false;
    static COL_W = 8.0;
    static ROW_H = 8.0;
    constructor(btnEl, canvas) {
        this.btnEl = btnEl;
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d', { alpha: true });
    }
    start(nx = 0.5, ny = 0.5, fromPointer = false) {
        if (this.disposed || prefersReducedMotion())
            return;
        const cx = Math.max(0.02, Math.min(0.98, nx));
        const cy = Math.max(0.05, Math.min(0.95, ny));
        if (!this.hovered && this.strength < 0.02) {
            this.smoothPtrX = cx;
            this.smoothPtrY = cy;
        }
        this.hovered = true;
        this.pointerActive = fromPointer;
        this.targetPtrX = cx;
        this.targetPtrY = cy;
        if (fromPointer) {
            this.pointerEnergy = Math.min(1, this.pointerEnergy + 0.45);
        }
        this.syncCssPointerVars(cx, cy);
        this.btnEl.classList.add('is-fswap-matrix');
        this.canvas.classList.add('is-active');
        this.ensureLoop();
    }
    updatePointer(nx, ny) {
        if (this.disposed || prefersReducedMotion())
            return;
        const cx = Math.max(0.02, Math.min(0.98, nx));
        const cy = Math.max(0.05, Math.min(0.95, ny));
        const moveDist = Math.hypot(cx - this.targetPtrX, cy - this.targetPtrY);
        this.targetPtrX = cx;
        this.targetPtrY = cy;
        this.pointerActive = true;
        this.pointerEnergy = Math.min(1, this.pointerEnergy + Math.min(0.55, moveDist * 3.8 + 0.1));
        this.syncCssPointerVars(cx, cy);
        if (!this.hovered) {
            this.hovered = true;
            this.btnEl.classList.add('is-fswap-matrix');
            this.canvas.classList.add('is-active');
        }
        this.ensureLoop();
    }
    stop() {
        this.hovered = false;
        this.pointerActive = false;
        this.btnEl.classList.remove('is-fswap-matrix');
        if (this.strength > 0.005 || Math.abs(this.magX) > 0.04 || Math.abs(this.magY) > 0.04) {
            this.ensureLoop();
        }
        else {
            this.reset();
        }
    }
    reset() {
        this.stopLoop();
        this.hovered = false;
        this.pointerActive = false;
        this.strength = 0;
        this.pointerEnergy = 0;
        this.smoothPtrX = 0.5;
        this.smoothPtrY = 0.5;
        this.targetPtrX = 0.5;
        this.targetPtrY = 0.5;
        this.magX = 0;
        this.magY = 0;
        this.tiltX = 0;
        this.tiltY = 0;
        this.btnEl.classList.remove('is-fswap-matrix');
        this.canvas.classList.remove('is-active');
        this.clearCssMotionVars();
        if (this.ctx) {
            this.ctx.setTransform(1, 0, 0, 1, 0, 0);
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        }
    }
    dispose() {
        this.disposed = true;
        this.reset();
    }
    syncCssPointerVars(nx, ny) {
        this.btnEl.style.setProperty('--mx', `${(nx * 100).toFixed(1)}%`);
        this.btnEl.style.setProperty('--my', `${(ny * 100).toFixed(1)}%`);
    }
    syncCssMotionVars() {
        this.btnEl.style.setProperty('--fswap-tx', `${this.magX.toFixed(2)}px`);
        this.btnEl.style.setProperty('--fswap-ty', `${this.magY.toFixed(2)}px`);
        this.btnEl.style.setProperty('--fswap-rx', `${this.tiltX.toFixed(2)}deg`);
        this.btnEl.style.setProperty('--fswap-ry', `${this.tiltY.toFixed(2)}deg`);
    }
    clearCssMotionVars() {
        this.btnEl.style.removeProperty('--mx');
        this.btnEl.style.removeProperty('--my');
        this.btnEl.style.removeProperty('--fswap-tx');
        this.btnEl.style.removeProperty('--fswap-ty');
        this.btnEl.style.removeProperty('--fswap-rx');
        this.btnEl.style.removeProperty('--fswap-ry');
    }
    randomGlyph() {
        return FSWAP_GLYPHS[Math.floor(Math.random() * FSWAP_GLYPHS.length)] ?? '0';
    }
    ensureLoop() {
        if (this.rafId !== 0 || this.disposed)
            return;
        this.lastMs = performance.now();
        this.rafId = requestAnimationFrame(this.tick);
    }
    stopLoop() {
        if (this.rafId !== 0) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    }
    syncSize() {
        const r = this.btnEl.getBoundingClientRect();
        const w = Math.round(r.width);
        const h = Math.round(r.height);
        if (w < 8 || h < 8)
            return false;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const needRebuild = w !== this.cssW || h !== this.cssH || this.cols.length === 0;
        if (needRebuild || dpr !== this.dpr) {
            this.cssW = w;
            this.cssH = h;
            this.dpr = dpr;
            this.canvas.width = Math.round(w * dpr);
            this.canvas.height = Math.round(h * dpr);
            if (needRebuild) {
                this.initColumns(w, h);
            }
        }
        return true;
    }
    initColumns(w, h) {
        const colCount = Math.max(9, Math.floor(w / FswapButtonMatrix.COL_W));
        const rows = Math.max(4, Math.ceil(h / FswapButtonMatrix.ROW_H) + 1);
        this.rowsCount = rows;
        this.cols = [];
        for (let i = 0; i < colCount; i++) {
            const trail = 3 + Math.floor(Math.random() * 3);
            const chars = [];
            for (let k = 0; k < rows + 4; k++) {
                chars.push(this.randomGlyph());
            }
            this.cols.push({
                y: Math.random() * (rows + 1.4),
                speed: 4.8 + Math.random() * 3.8,
                trail,
                lastRow: -999,
                chars,
            });
        }
    }
    draw(dt) {
        const ctx = this.ctx;
        if (!ctx || !this.syncSize())
            return;
        const w = this.cssW;
        const h = this.cssH;
        const s = this.strength;
        const isDark = document.documentElement.dataset.theme === 'dark';
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        if (s <= 0.002)
            return;
        const colCount = this.cols.length;
        const stepX = w / Math.max(1, colCount);
        const rowH = FswapButtonMatrix.ROW_H;
        const rows = this.rowsCount;
        const mx = w * this.smoothPtrX;
        const my = h * this.smoothPtrY;
        const ptrInfluence = this.pointerActive ? s : s * 0.25;
        const sigmaX = Math.max(22, w * 0.2);
        const invTwoSigmaX2 = 1 / (2 * sigmaX * sigmaX);
        const sigmaR = Math.max(24, w * 0.22);
        const invTwoSigmaR2 = 1 / (2 * sigmaR * sigmaR);
        ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let c = 0; c < colCount; c++) {
            const col = this.cols[c];
            const x = (c + 0.5) * stepX;
            const dx = x - mx;
            const colProx = ptrInfluence * Math.exp(-(dx * dx) * invTwoSigmaX2);
            // Столбцы рядом с курсором ускоряются — живая волна возмущения от мыши
            const speedMul = 1 + colProx * (1.55 + this.pointerEnergy * 0.95);
            col.y += col.speed * speedMul * dt;
            if (col.y - col.trail > rows + 0.3) {
                col.y = -0.25 - Math.random() * 1.35;
                col.speed = 4.8 + Math.random() * 3.8;
                col.trail = 3 + Math.floor(Math.random() * 3);
            }
            const headRow = Math.floor(col.y);
            if (headRow !== col.lastRow) {
                col.lastRow = headRow;
                const slot = ((headRow % col.chars.length) + col.chars.length) % col.chars.length;
                col.chars[slot] = this.randomGlyph();
            }
            for (let t = 0; t <= col.trail; t++) {
                const r = headRow - t;
                if (r < 0 || r >= rows)
                    continue;
                const py = (r + 0.5) * rowH;
                if (py > h + 4)
                    continue;
                const dy = py - my;
                const cellProx = ptrInfluence * Math.exp(-(dx * dx + dy * dy) * invTwoSigmaR2);
                // Деликатно смягчаем глифы прямо под строкой текста, чтобы буквы читались чисто без text-shadow
                const cxNorm = (x / Math.max(1, w) - 0.54) / 0.34;
                const cyNorm = (py / Math.max(1, h) - 0.5) / 0.24;
                const textZone = Math.exp(-(cxNorm * cxNorm + cyNorm * cyNorm));
                const textCalm = 1 - textZone * 0.42;
                const slot = ((r % col.chars.length) + col.chars.length) % col.chars.length;
                if (t > 0 && Math.random() < 0.035 + cellProx * 0.14) {
                    col.chars[slot] = this.randomGlyph();
                }
                const ch = col.chars[slot] ?? '0';
                if (t === 0) {
                    // Яркая голова потока + мягкий размытый glow-шлейф
                    const headBoost = cellProx * (0.14 + this.pointerEnergy * 0.1);
                    if (isDark) {
                        const headAlpha = Math.min(0.96, (0.86 + headBoost) * textCalm * s);
                        ctx.shadowColor = `rgba(88, 255, 212, ${(0.72 + cellProx * 0.25).toFixed(3)})`;
                        ctx.shadowBlur = 5.5 + cellProx * 4.5;
                        ctx.fillStyle = cellProx > 0.35
                            ? `rgba(218, 255, 246, ${headAlpha.toFixed(3)})`
                            : `rgba(164, 255, 228, ${headAlpha.toFixed(3)})`;
                    }
                    else {
                        const headAlpha = Math.min(0.94, (0.84 + headBoost) * textCalm * s);
                        ctx.shadowColor = `rgba(12, 132, 86, ${(0.56 + cellProx * 0.28).toFixed(3)})`;
                        ctx.shadowBlur = 4.5 + cellProx * 4;
                        ctx.fillStyle = cellProx > 0.35
                            ? `rgba(4, 114, 72, ${headAlpha.toFixed(3)})`
                            : `rgba(8, 72, 50, ${headAlpha.toFixed(3)})`;
                    }
                }
                else {
                    // Читаемый хвост (alpha ~ 0.42–0.75) с мягким размытым glow-слоем поверх градиента
                    const fade = Math.max(0, 1 - t / (col.trail + 0.65));
                    const baseTail = 0.42 + 0.33 * fade;
                    const tailAlpha = Math.min(0.88, baseTail * Math.pow(fade, 0.55) * (1 + cellProx * 0.38) * textCalm * s);
                    if (tailAlpha < 0.04)
                        continue;
                    if (isDark) {
                        ctx.shadowColor = `rgba(48, 232, 174, ${(0.34 + cellProx * 0.34).toFixed(3)})`;
                        ctx.shadowBlur = 3.5 + cellProx * 3.5;
                        ctx.fillStyle = cellProx > 0.38
                            ? `rgba(116, 255, 216, ${tailAlpha.toFixed(3)})`
                            : `rgba(68, 236, 184, ${tailAlpha.toFixed(3)})`;
                    }
                    else {
                        ctx.shadowColor = `rgba(10, 88, 58, ${(0.28 + cellProx * 0.3).toFixed(3)})`;
                        ctx.shadowBlur = 3 + cellProx * 3;
                        ctx.fillStyle = cellProx > 0.38
                            ? `rgba(6, 94, 62, ${tailAlpha.toFixed(3)})`
                            : `rgba(11, 38, 29, ${tailAlpha.toFixed(3)})`;
                    }
                }
                ctx.fillText(ch, x, py);
            }
        }
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
    }
    tick = (now) => {
        this.rafId = 0;
        if (this.disposed)
            return;
        const dt = Math.min(0.05, Math.max(0.004, (now - this.lastMs) / 1000));
        this.lastMs = now;
        const target = this.hovered ? 1 : 0;
        const rate = this.hovered ? 12 : 7.5;
        this.strength += (target - this.strength) * (1 - Math.exp(-rate * dt));
        this.pointerEnergy *= Math.exp(-3.6 * dt);
        if (this.pointerEnergy < 0.004)
            this.pointerEnergy = 0;
        const ptrAlpha = 1 - Math.exp(-15 * dt);
        this.smoothPtrX += (this.targetPtrX - this.smoothPtrX) * ptrAlpha;
        this.smoothPtrY += (this.targetPtrY - this.smoothPtrY) * ptrAlpha;
        // Лёгкий магнитный микро-сдвиг и наклон за курсором с мягким затуханием к нулю
        const targetMagX = this.hovered && this.pointerActive ? (this.smoothPtrX - 0.5) * 5.6 : 0;
        const targetMagY = this.hovered && this.pointerActive ? (this.smoothPtrY - 0.5) * 3.4 : 0;
        const targetTiltY = this.hovered && this.pointerActive ? (this.smoothPtrX - 0.5) * 7.5 : 0;
        const targetTiltX = this.hovered && this.pointerActive ? -(this.smoothPtrY - 0.5) * 5.5 : 0;
        const motionAlpha = 1 - Math.exp(-(this.hovered ? 14 : 9.5) * dt);
        this.magX += (targetMagX - this.magX) * motionAlpha;
        this.magY += (targetMagY - this.magY) * motionAlpha;
        this.tiltX += (targetTiltX - this.tiltX) * motionAlpha;
        this.tiltY += (targetTiltY - this.tiltY) * motionAlpha;
        this.syncCssMotionVars();
        const motionSettled = Math.abs(this.magX) < 0.03 &&
            Math.abs(this.magY) < 0.03 &&
            Math.abs(this.tiltX) < 0.03 &&
            Math.abs(this.tiltY) < 0.03;
        if (!this.hovered && this.strength < 0.006 && motionSettled) {
            this.reset();
            return;
        }
        this.draw(dt);
        this.rafId = requestAnimationFrame(this.tick);
    };
}
// ───────────────────────────── Hover 3: BlackHole (синяя гравитационная сетка внутри кнопки) ─────────────────────────────
class BlackHoleButtonGrid {
    btnEl;
    canvas;
    ctx;
    hovered = false;
    targetX = 0.5;
    targetY = 0.5;
    smoothX = 0.5;
    smoothY = 0.5;
    strength = 0;
    rafId = 0;
    lastMs = 0;
    cssW = 0;
    cssH = 0;
    dpr = 1;
    disposed = false;
    constructor(btnEl, canvas) {
        this.btnEl = btnEl;
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d', { alpha: true });
    }
    start(nx = 0.5, ny = 0.5) {
        if (this.disposed || prefersReducedMotion())
            return;
        const clampedX = Math.max(0.04, Math.min(0.96, nx));
        const clampedY = Math.max(0.08, Math.min(0.92, ny));
        if (!this.hovered && this.strength < 0.02) {
            // Стартуем воронку сразу из точки входа курсора, без рывка из центра
            this.smoothX = clampedX;
            this.smoothY = clampedY;
        }
        this.hovered = true;
        this.targetX = clampedX;
        this.targetY = clampedY;
        this.btnEl.classList.add('is-bh-grid');
        this.canvas.classList.add('is-active');
        this.ensureLoop();
    }
    updatePointer(nx, ny) {
        if (!this.hovered || this.disposed || prefersReducedMotion())
            return;
        this.targetX = Math.max(0.04, Math.min(0.96, nx));
        this.targetY = Math.max(0.08, Math.min(0.92, ny));
        this.ensureLoop();
    }
    stop() {
        this.hovered = false;
        this.btnEl.classList.remove('is-bh-grid');
        if (this.strength > 0.005) {
            this.ensureLoop();
        }
        else {
            this.reset();
        }
    }
    reset() {
        this.stopLoop();
        this.hovered = false;
        this.strength = 0;
        this.smoothX = 0.5;
        this.smoothY = 0.5;
        this.btnEl.classList.remove('is-bh-grid');
        this.canvas.classList.remove('is-active');
        if (this.ctx) {
            this.ctx.setTransform(1, 0, 0, 1, 0, 0);
            this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        }
    }
    dispose() {
        this.disposed = true;
        this.reset();
    }
    ensureLoop() {
        if (this.rafId !== 0 || this.disposed)
            return;
        this.lastMs = performance.now();
        this.rafId = requestAnimationFrame(this.tick);
    }
    stopLoop() {
        if (this.rafId !== 0) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    }
    syncSize() {
        const r = this.btnEl.getBoundingClientRect();
        const w = Math.round(r.width);
        const h = Math.round(r.height);
        if (w < 8 || h < 8)
            return false;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (w !== this.cssW || h !== this.cssH || dpr !== this.dpr) {
            this.cssW = w;
            this.cssH = h;
            this.dpr = dpr;
            this.canvas.width = Math.round(w * dpr);
            this.canvas.height = Math.round(h * dpr);
        }
        return true;
    }
    /**
     * Строго радиальное притяжение вершины (x, y) к курсору (mx, my).
     * Монотонный гауссов профиль (pullRatio <= 0.58 < 1) гарантирует плавную воронку
     * без перехлёста, изломов и «выворачивания» линий за точку курсора.
     */
    warpPoint(x, y, mx, my, s, invTwoSigma2, maxShift) {
        const dx = mx - x;
        const dy = my - y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= 1e-6)
            return [x, y];
        const d = Math.sqrt(d2);
        const gauss = Math.exp(-d2 * invTwoSigma2);
        const pull = Math.min(d * 0.58, maxShift, d * 0.56 * s * gauss);
        const k = pull / d;
        return [x + dx * k, y + dy * k];
    }
    traceWarpedGrid(ctx, w, h, mx, my, s, invTwoSigma2, maxShift) {
        const cell = 9.5;
        const padX = 22;
        const padY = 20;
        const sampleStep = 2;
        ctx.beginPath();
        // Горизонтальные линии с плотной сегментацией (2px) для шелковистой кривизны
        const startY = ((h * 0.5) % cell) - cell * 3;
        for (let gy = startY; gy <= h + padY; gy += cell) {
            let first = true;
            for (let gx = -padX; gx <= w + padX; gx += sampleStep) {
                const [nx, ny] = this.warpPoint(gx, gy, mx, my, s, invTwoSigma2, maxShift);
                if (first) {
                    ctx.moveTo(nx, ny);
                    first = false;
                }
                else {
                    ctx.lineTo(nx, ny);
                }
            }
        }
        // Вертикальные линии с плотной сегментацией (2px)
        const startX = ((w * 0.5) % cell) - cell * 3;
        for (let gx = startX; gx <= w + padX; gx += cell) {
            let first = true;
            for (let gy = -padY; gy <= h + padY; gy += sampleStep) {
                const [nx, ny] = this.warpPoint(gx, gy, mx, my, s, invTwoSigma2, maxShift);
                if (first) {
                    ctx.moveTo(nx, ny);
                    first = false;
                }
                else {
                    ctx.lineTo(nx, ny);
                }
            }
        }
    }
    draw() {
        const ctx = this.ctx;
        if (!ctx || !this.syncSize())
            return;
        const w = this.cssW;
        const h = this.cssH;
        const s = this.strength;
        const isDark = document.documentElement.dataset.theme === 'dark';
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        if (s <= 0.002)
            return;
        const mx = w * this.smoothX;
        const my = h * this.smoothY;
        const sigma = Math.max(24, Math.min(w * 0.28, 36));
        const invTwoSigma2 = 1 / (2 * sigma * sigma);
        const maxShift = 13 * s;
        // Мягкий рассеянный градиент глубины воронки (без чёткого круга или пузыря)
        const washR = Math.max(w * 0.68, 78);
        const wash = ctx.createRadialGradient(mx, my, 0, mx, my, washR);
        if (isDark) {
            wash.addColorStop(0, `rgba(42, 134, 248, ${(0.22 * s).toFixed(3)})`);
            wash.addColorStop(0.55, `rgba(20, 82, 186, ${(0.09 * s).toFixed(3)})`);
            wash.addColorStop(1, 'rgba(10, 38, 102, 0)');
        }
        else {
            wash.addColorStop(0, `rgba(34, 120, 228, ${(0.16 * s).toFixed(3)})`);
            wash.addColorStop(0.55, `rgba(34, 120, 228, ${(0.06 * s).toFixed(3)})`);
            wash.addColorStop(1, 'rgba(34, 120, 228, 0)');
        }
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, w, h);
        // Строим путь искривлённой сетки один раз и прорисовываем в 2 слоя для глубины
        this.traceWarpedGrid(ctx, w, h, mx, my, s, invTwoSigma2, maxShift);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        // Слой 1: вся сетка — мягче к краям капсулы
        const outerR = Math.max(w * 0.66, 76);
        const baseGrad = ctx.createRadialGradient(mx, my, 0, mx, my, outerR);
        if (isDark) {
            baseGrad.addColorStop(0, `rgba(116, 206, 255, ${(0.72 * s).toFixed(3)})`);
            baseGrad.addColorStop(0.52, `rgba(66, 158, 248, ${(0.48 * s).toFixed(3)})`);
            baseGrad.addColorStop(1, `rgba(44, 112, 208, ${(0.18 * s).toFixed(3)})`);
        }
        else {
            baseGrad.addColorStop(0, `rgba(16, 108, 224, ${(0.68 * s).toFixed(3)})`);
            baseGrad.addColorStop(0.52, `rgba(34, 122, 220, ${(0.44 * s).toFixed(3)})`);
            baseGrad.addColorStop(1, `rgba(54, 134, 218, ${(0.15 * s).toFixed(3)})`);
        }
        ctx.strokeStyle = baseGrad;
        ctx.lineWidth = 0.85;
        ctx.stroke();
        // Слой 2: лёгкий акцент глубины — линии чуть ярче и толще рядом с курсором
        const coreR = sigma * 1.45;
        const coreGrad = ctx.createRadialGradient(mx, my, 0, mx, my, coreR);
        if (isDark) {
            coreGrad.addColorStop(0, `rgba(170, 236, 255, ${(0.78 * s).toFixed(3)})`);
            coreGrad.addColorStop(0.55, `rgba(98, 192, 255, ${(0.34 * s).toFixed(3)})`);
            coreGrad.addColorStop(1, 'rgba(72, 162, 255, 0)');
        }
        else {
            coreGrad.addColorStop(0, `rgba(8, 96, 218, ${(0.72 * s).toFixed(3)})`);
            coreGrad.addColorStop(0.55, `rgba(24, 118, 226, ${(0.28 * s).toFixed(3)})`);
            coreGrad.addColorStop(1, 'rgba(34, 124, 222, 0)');
        }
        ctx.strokeStyle = coreGrad;
        ctx.lineWidth = 1.4;
        ctx.stroke();
    }
    tick = (now) => {
        this.rafId = 0;
        if (this.disposed)
            return;
        const dt = Math.min(0.05, Math.max(0.004, (now - this.lastMs) / 1000));
        this.lastMs = now;
        const targetStrength = this.hovered ? 1 : 0;
        const strengthRate = this.hovered ? 10 : 7.5;
        const posRate = 14;
        const sAlpha = 1 - Math.exp(-strengthRate * dt);
        const pAlpha = 1 - Math.exp(-posRate * dt);
        this.strength += (targetStrength - this.strength) * sAlpha;
        if (this.hovered) {
            this.smoothX += (this.targetX - this.smoothX) * pAlpha;
            this.smoothY += (this.targetY - this.smoothY) * pAlpha;
        }
        if (!this.hovered && this.strength < 0.006) {
            this.reset();
            return;
        }
        this.draw();
        this.rafId = requestAnimationFrame(this.tick);
    };
}
// Детектор реальной поддержки дискретных переходов `display` (Firefox парсит allow-discrete без анимации выхода)
let supportsDisplayTransitionCache;
function canTransitionDisplay() {
    if (supportsDisplayTransitionCache !== undefined)
        return supportsDisplayTransitionCache;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
        return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransitionCache = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransitionCache;
}
function supportsTopLayerExit() {
    return Boolean(window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay());
}
export class ProjectsView {
    host;
    dialog;
    audio;
    onModalChange;
    lang;
    isDark;
    disposed = false;
    hoverEffects = [];
    openProject = null;
    activeMediaIdx = 0;
    mediaZoomed = false;
    lastTriggerBtn = null;
    isClosingDialog = false;
    pressedOutsideBackdrop = false;
    suppressFocusHover = false;
    mediaStageEl = null;
    mediaCaptionEl = null;
    mediaZoomBtn = null;
    mediaThumbs = [];
    constructor(opts) {
        this.host = opts.host;
        this.dialog = opts.dialog;
        this.audio = opts.audio;
        this.lang = opts.lang;
        this.isDark = opts.isDark;
        this.onModalChange = opts.onModalChange;
        this.bindDialogEvents();
        this.renderGrid();
    }
    isModalOpen() {
        return this.dialog.open;
    }
    setTheme(isDark) {
        this.isDark = isDark;
    }
    setLang(lang) {
        if (this.disposed || lang === this.lang)
            return;
        this.lang = lang;
        this.renderGrid();
        if (this.dialog.open && this.openProject) {
            this.renderModalContent(this.openProject, this.activeMediaIdx);
        }
    }
    closeModal() {
        if (!this.dialog.open)
            return;
        void this.requestDialogClose();
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.disposeHoverEffects();
        this.dialog.removeEventListener('cancel', this.onDialogCancel);
        this.dialog.removeEventListener('close', this.onDialogClose);
        this.dialog.removeEventListener('pointerdown', this.onDialogPointerDown);
        this.dialog.removeEventListener('pointerup', this.onDialogPointerUp);
        this.host.textContent = '';
    }
    disposeHoverEffects() {
        for (const fx of this.hoverEffects)
            fx.dispose();
        this.hoverEffects = [];
    }
    resetAllHoverEffects() {
        for (const fx of this.hoverEffects)
            fx.reset();
    }
    // ───────────────────────────── Сетка 2 стеклянных карточек ─────────────────────────────
    renderGrid() {
        this.disposeHoverEffects();
        const lang = this.lang;
        this.host.textContent = '';
        const grid = el('div', 'projects-grid');
        for (const spec of PROJECTS) {
            const card = el('article', `project-card project-card--${spec.id}`);
            card.dataset.project = spec.id;
            // Превью-окно со скриншотом и мягким фолбэком
            const mediaWrap = el('div', 'project-card-media');
            const img = el('img', 'project-card-img');
            img.src = spec.previewSrc;
            img.alt = spec.previewAlt[lang];
            img.loading = 'lazy';
            img.decoding = 'async';
            img.addEventListener('error', () => {
                img.remove();
                mediaWrap.appendChild(this.createMediaFallback(spec.title, spec.role[lang]));
            });
            const roleChip = el('span', 'project-card-chip', spec.role[lang]);
            const verChip = el('span', 'project-card-ver', spec.version);
            const chips = el('div', 'project-card-chips');
            chips.append(roleChip, verChip);
            mediaWrap.append(img, chips);
            // Текстовый блок: название, 1–2 строки сути, стек и стеклянная кнопка с индивидуальным hover
            const body = el('div', 'project-card-body');
            const title = el('h3', 'project-card-title', spec.title);
            const summary = el('p', 'project-card-summary', spec.summary[lang]);
            const stack = el('div', 'project-stack');
            for (const tech of spec.stack.slice(0, 5)) {
                stack.appendChild(el('span', 'project-stack-pill', tech));
            }
            const actions = el('div', 'project-card-actions');
            const openBtn = this.buildProjectOpenButton(spec, lang);
            const repoLink = this.createRepoLink(spec, false);
            actions.append(openBtn, repoLink);
            body.append(title, summary, stack, actions);
            card.append(mediaWrap, body);
            grid.appendChild(card);
        }
        this.host.appendChild(grid);
    }
    buildProjectOpenButton(spec, lang) {
        const labelText = t(lang, 'dev.openProject');
        const openBtn = el('button', `project-open-btn project-open-btn--${spec.id}`);
        openBtn.type = 'button';
        openBtn.setAttribute('aria-haspopup', 'dialog');
        if (spec.id === 'voxet') {
            // Мягкий внутренний блик за курсором для кнопки VoxetGameEngine
            openBtn.addEventListener('pointermove', (e) => {
                if (e.pointerType !== 'mouse' || prefersReducedMotion())
                    return;
                const r = openBtn.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0)
                    return;
                const x = ((e.clientX - r.left) / r.width) * 100;
                const y = ((e.clientY - r.top) / r.height) * 100;
                openBtn.style.setProperty('--btn-x', `${x.toFixed(1)}%`);
                openBtn.style.setProperty('--btn-y', `${y.toFixed(1)}%`);
            });
        }
        if (spec.id === 'voxet') {
            // 1) VoxetGameEngine: пиксельный DOOM-огонь внутри кнопки
            const dot = el('span', 'project-open-btn-dot');
            dot.setAttribute('aria-hidden', 'true');
            const fireCanvas = el('canvas', 'voxet-btn-fire');
            fireCanvas.setAttribute('aria-hidden', 'true');
            const textSpan = el('span', 'project-open-btn-text', labelText);
            openBtn.append(fireCanvas, dot, textSpan);
            const fireFx = new VoxetButtonFire(fireCanvas, 58, 20);
            this.hoverEffects.push(fireFx);
            openBtn.addEventListener('pointerenter', () => fireFx.start());
            openBtn.addEventListener('pointerleave', () => fireFx.stop());
            openBtn.addEventListener('focus', () => {
                if (!this.suppressFocusHover && openBtn.matches(':focus-visible'))
                    fireFx.start();
            });
            openBtn.addEventListener('blur', () => fireFx.stop());
        }
        else if (spec.id === 'fswap') {
            // 2) fswap: ASCII / cmatrix-дождь на <canvas> за контрастным слоем подписи
            const matrixCanvas = el('canvas', 'fswap-btn-matrix');
            matrixCanvas.setAttribute('aria-hidden', 'true');
            const dot = el('span', 'project-open-btn-dot');
            dot.setAttribute('aria-hidden', 'true');
            const textSpan = el('span', 'project-open-btn-text fswap-btn-label', labelText);
            openBtn.append(matrixCanvas, dot, textSpan);
            const matrixFx = new FswapButtonMatrix(openBtn, matrixCanvas);
            this.hoverEffects.push(matrixFx);
            openBtn.addEventListener('pointerenter', (e) => {
                const r = openBtn.getBoundingClientRect();
                const nx = r.width > 0 ? (e.clientX - r.left) / r.width : 0.5;
                const ny = r.height > 0 ? (e.clientY - r.top) / r.height : 0.5;
                matrixFx.start(nx, ny, e.pointerType === 'mouse');
            });
            openBtn.addEventListener('pointermove', (e) => {
                if (e.pointerType !== 'mouse')
                    return;
                const r = openBtn.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0)
                    return;
                matrixFx.updatePointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
            });
            openBtn.addEventListener('pointerleave', () => matrixFx.stop());
            openBtn.addEventListener('focus', () => {
                if (!this.suppressFocusHover && openBtn.matches(':focus-visible'))
                    matrixFx.start(0.5, 0.5, false);
            });
            openBtn.addEventListener('blur', () => matrixFx.stop());
        }
        else {
            // 3) BlackHole: чистая кнопка без точки/линзы + синяя гравитационная сетка при наведении
            const gridCanvas = el('canvas', 'bh-btn-grid');
            gridCanvas.setAttribute('aria-hidden', 'true');
            const textSpan = el('span', 'project-open-btn-text', labelText);
            openBtn.append(gridCanvas, textSpan);
            const gridFx = new BlackHoleButtonGrid(openBtn, gridCanvas);
            this.hoverEffects.push(gridFx);
            openBtn.addEventListener('pointerenter', (e) => {
                const r = openBtn.getBoundingClientRect();
                const nx = r.width > 0 ? (e.clientX - r.left) / r.width : 0.5;
                const ny = r.height > 0 ? (e.clientY - r.top) / r.height : 0.5;
                gridFx.start(nx, ny);
            });
            openBtn.addEventListener('pointermove', (e) => {
                if (e.pointerType !== 'mouse')
                    return;
                const r = openBtn.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0)
                    return;
                gridFx.updatePointer((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
            });
            openBtn.addEventListener('pointerleave', () => gridFx.stop());
            openBtn.addEventListener('focus', () => {
                if (!this.suppressFocusHover && openBtn.matches(':focus-visible'))
                    gridFx.start(0.5, 0.5);
            });
            openBtn.addEventListener('blur', () => gridFx.stop());
        }
        // Чистое мгновенное открытие модального окна по клику (без сгорания, вспышки и задержек)
        openBtn.addEventListener('click', () => {
            this.openModalForProject(spec, openBtn);
        });
        return openBtn;
    }
    createRepoLink(spec, fullLabel) {
        const a = el('a', fullLabel ? 'project-repo-link project-repo-link--full' : 'project-repo-link');
        a.href = spec.repoUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.append(document.createTextNode(fullLabel ? spec.repoLabel : t(this.lang, 'dev.openRepo')), createExternalLinkIcon());
        return a;
    }
    createMediaFallback(title, subtitle) {
        const box = el('div', 'project-media-fallback');
        box.append(el('span', 'project-media-fallback-title', title), el('span', 'project-media-fallback-sub', subtitle || t(this.lang, 'dev.mediaFallback')));
        return box;
    }
    // ───────────────────────────── Большое <dialog> окно (чистое открытие) ─────────────────────────────
    openModalForProject(spec, triggerBtn) {
        if (this.disposed || this.dialog.open)
            return;
        this.lastTriggerBtn = triggerBtn;
        this.audio.playSfx('tick', 0.55);
        this.resetAllHoverEffects();
        this.isClosingDialog = false;
        this.dialog.removeAttribute('data-closing');
        this.openProject = spec;
        this.activeMediaIdx = 0;
        this.mediaZoomed = false;
        this.dialog.dataset.project = spec.id;
        this.renderModalContent(spec, 0);
        this.dialog.showModal();
        this.onModalChange(true);
    }
    renderModalContent(spec, mediaIdx) {
        const lang = this.lang;
        this.dialog.textContent = '';
        this.mediaThumbs = [];
        const shell = el('div', 'project-modal-shell');
        // ── Шапка модалки ──
        const head = el('header', 'project-modal-head');
        const headInfo = el('div', 'project-modal-head-info');
        const metaRow = el('div', 'project-modal-meta');
        metaRow.append(el('span', `project-modal-role project-modal-role--${spec.id}`, spec.role[lang]), el('span', 'project-modal-ver', spec.version));
        const h1 = el('h1', 'project-modal-title', spec.title);
        h1.id = 'project-modal-title';
        headInfo.append(metaRow, h1);
        const closeBtn = el('button', 'project-modal-close');
        closeBtn.type = 'button';
        closeBtn.autofocus = true;
        closeBtn.setAttribute('aria-label', t(lang, 'dev.closeModalAria'));
        closeBtn.title = t(lang, 'dev.closeModalAria');
        closeBtn.appendChild(createCloseIcon());
        closeBtn.addEventListener('click', () => {
            void this.requestDialogClose();
        });
        head.append(headInfo, closeBtn);
        // ── Прокручиваемое тело модалки ──
        const scrollArea = el('div', 'project-modal-body');
        scrollArea.dataset.storyScroll = 'true';
        // Единый блок скриншотов и гифок/демок
        const gallery = el('section', 'project-gallery');
        gallery.setAttribute('aria-label', t(lang, 'dev.galleryAria'));
        const stageWrap = el('div', 'project-gallery-stage-wrap');
        const stage = el('div', 'project-gallery-stage');
        this.mediaStageEl = stage;
        const zoomBtn = el('button', 'project-gallery-zoom');
        zoomBtn.type = 'button';
        zoomBtn.setAttribute('aria-label', t(lang, 'dev.zoomInAria'));
        zoomBtn.textContent = '+';
        zoomBtn.addEventListener('click', () => {
            this.toggleMediaZoom();
        });
        this.mediaZoomBtn = zoomBtn;
        stageWrap.append(stage, zoomBtn);
        if (spec.media.length > 1) {
            const prevBtn = el('button', 'project-gallery-arrow project-gallery-arrow--prev');
            prevBtn.type = 'button';
            prevBtn.setAttribute('aria-label', t(lang, 'dev.prevMediaAria'));
            prevBtn.appendChild(createChevronIcon('prev'));
            prevBtn.addEventListener('click', () => {
                this.selectMedia((this.activeMediaIdx - 1 + spec.media.length) % spec.media.length);
            });
            const nextBtn = el('button', 'project-gallery-arrow project-gallery-arrow--next');
            nextBtn.type = 'button';
            nextBtn.setAttribute('aria-label', t(lang, 'dev.nextMediaAria'));
            nextBtn.appendChild(createChevronIcon('next'));
            nextBtn.addEventListener('click', () => {
                this.selectMedia((this.activeMediaIdx + 1) % spec.media.length);
            });
            stageWrap.append(prevBtn, nextBtn);
        }
        const caption = el('p', 'project-gallery-caption');
        this.mediaCaptionEl = caption;
        gallery.append(stageWrap, caption);
        if (spec.media.length > 1) {
            const thumbs = el('div', 'project-gallery-thumbs');
            spec.media.forEach((item, idx) => {
                const btn = el('button', 'project-gallery-thumb', item.label[lang]);
                btn.type = 'button';
                btn.addEventListener('click', () => {
                    this.selectMedia(idx);
                });
                this.mediaThumbs.push(btn);
                thumbs.appendChild(btn);
            });
            gallery.appendChild(thumbs);
        }
        scrollArea.appendChild(gallery);
        // Описание и стек
        const details = el('div', 'project-modal-details');
        details.appendChild(el('p', 'project-modal-overview', spec.overview[lang]));
        const stackRow = el('div', 'project-stack project-stack--modal');
        for (const tech of spec.stack) {
            stackRow.appendChild(el('span', 'project-stack-pill', tech));
        }
        details.appendChild(stackRow);
        if (spec.features && spec.features.length > 0) {
            const ul = el('ul', 'project-feature-list');
            for (const feat of spec.features) {
                ul.appendChild(el('li', 'project-feature-item', feat[lang]));
            }
            details.appendChild(ul);
        }
        if (spec.fswapFlags && spec.fswapFlags.length > 0) {
            const cliExample = el('pre', 'project-cli-example');
            cliExample.innerHTML =
                `<span class="cli-prompt">$</span> fswap -a path_a path_b\n` +
                    `<span class="cli-trace">→ renameat2(AT_FDCWD, "path_a", AT_FDCWD, "path_b", RENAME_EXCHANGE)</span>\n` +
                    `<span class="cli-ok">status: ok (atomic swap, zero-copy metadata)</span>`;
            details.appendChild(cliExample);
            const cliGrid = el('div', 'project-cli-grid');
            for (const item of spec.fswapFlags) {
                const row = el('div', 'project-cli-row');
                row.append(el('code', 'project-cli-flag', item.flag), el('span', 'project-cli-desc', item.desc[lang]));
                cliGrid.appendChild(row);
            }
            details.appendChild(cliGrid);
            if (spec.fswapSafety) {
                details.appendChild(el('p', 'project-modal-note', spec.fswapSafety[lang]));
            }
        }
        if (spec.blackholeCredit) {
            const credit = spec.blackholeCredit;
            const creditBar = el('div', 'project-credit-bar');
            creditBar.appendChild(el('span', 'project-credit-text', credit.note[lang]));
            const creditLinks = el('div', 'project-credit-links');
            const origA = el('a', 'project-credit-link', credit.author);
            origA.href = credit.origUrl;
            origA.target = '_blank';
            origA.rel = 'noopener noreferrer';
            origA.appendChild(createExternalLinkIcon());
            const vidA = el('a', 'project-credit-link', 'YouTube');
            vidA.href = credit.videoUrl;
            vidA.target = '_blank';
            vidA.rel = 'noopener noreferrer';
            vidA.appendChild(createExternalLinkIcon());
            creditLinks.append(origA, vidA);
            creditBar.appendChild(creditLinks);
            details.appendChild(creditBar);
            const diffGrid = el('div', 'project-diff-grid');
            const origCol = el('div', 'project-diff-col project-diff-col--orig');
            origCol.appendChild(el('h2', 'project-diff-heading', credit.originalLabel[lang]));
            const origUl = el('ul', 'project-diff-list');
            for (const item of credit.originalItems) {
                origUl.appendChild(el('li', '', item[lang]));
            }
            origCol.appendChild(origUl);
            const newCol = el('div', 'project-diff-col project-diff-col--new');
            newCol.appendChild(el('h2', 'project-diff-heading', credit.reworkedLabel[lang]));
            const newUl = el('ul', 'project-diff-list');
            for (const item of credit.reworkedItems) {
                newUl.appendChild(el('li', '', item[lang]));
            }
            newCol.appendChild(newUl);
            diffGrid.append(origCol, newCol);
            details.appendChild(diffGrid);
        }
        scrollArea.appendChild(details);
        // ── Подвал модалки ──
        const foot = el('footer', 'project-modal-foot');
        const repoLink = this.createRepoLink(spec, true);
        const escBadge = el('span', 'project-esc-hint', 'ESC');
        escBadge.setAttribute('aria-hidden', 'true');
        foot.append(repoLink, escBadge);
        shell.append(head, scrollArea, foot);
        this.dialog.appendChild(shell);
        this.selectMedia(mediaIdx);
    }
    selectMedia(index) {
        const spec = this.openProject;
        const stage = this.mediaStageEl;
        if (!spec || !stage)
            return;
        const clamped = Math.max(0, Math.min(spec.media.length - 1, index));
        this.activeMediaIdx = clamped;
        this.mediaZoomed = false;
        stage.classList.remove('is-zoomed');
        this.syncZoomButton();
        stage.querySelectorAll('video').forEach((v) => {
            v.pause();
            v.removeAttribute('src');
            v.load();
        });
        stage.textContent = '';
        const slide = spec.media[clamped];
        const lang = this.lang;
        if (!slide) {
            stage.appendChild(this.createMediaFallback(spec.title, t(lang, 'dev.mediaFallback')));
            if (this.mediaCaptionEl)
                this.mediaCaptionEl.textContent = '';
            return;
        }
        if (slide.kind === 'video') {
            const video = el('video', 'project-gallery-media');
            video.autoplay = !prefersReducedMotion();
            video.loop = true;
            video.muted = true;
            video.defaultMuted = true;
            video.playsInline = true;
            video.controls = true;
            video.preload = 'metadata';
            video.setAttribute('muted', '');
            video.setAttribute('playsinline', '');
            if (slide.poster)
                video.poster = slide.poster;
            video.src = slide.src;
            video.addEventListener('error', () => {
                video.remove();
                stage.appendChild(this.createMediaFallback(slide.label[lang], slide.caption[lang]));
            });
            stage.appendChild(video);
            if (this.mediaZoomBtn)
                this.mediaZoomBtn.hidden = true;
        }
        else {
            const img = el('img', 'project-gallery-media project-gallery-img');
            img.src = slide.src;
            img.alt = slide.alt[lang];
            img.loading = 'lazy';
            img.decoding = 'async';
            img.addEventListener('click', () => {
                this.toggleMediaZoom();
            });
            img.addEventListener('error', () => {
                img.remove();
                stage.appendChild(this.createMediaFallback(slide.label[lang], slide.caption[lang]));
            });
            stage.appendChild(img);
            if (this.mediaZoomBtn)
                this.mediaZoomBtn.hidden = false;
        }
        if (this.mediaCaptionEl) {
            this.mediaCaptionEl.textContent = slide.caption[lang];
        }
        this.mediaThumbs.forEach((btn, idx) => {
            const active = idx === clamped;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-current', active ? 'true' : 'false');
        });
    }
    toggleMediaZoom() {
        const stage = this.mediaStageEl;
        if (!stage || this.mediaZoomBtn?.hidden)
            return;
        this.mediaZoomed = !this.mediaZoomed;
        stage.classList.toggle('is-zoomed', this.mediaZoomed);
        this.syncZoomButton();
    }
    syncZoomButton() {
        if (!this.mediaZoomBtn)
            return;
        const label = t(this.lang, this.mediaZoomed ? 'dev.zoomOutAria' : 'dev.zoomInAria');
        this.mediaZoomBtn.textContent = this.mediaZoomed ? '−' : '+';
        this.mediaZoomBtn.setAttribute('aria-label', label);
        this.mediaZoomBtn.title = label;
    }
    // ───────────────────────────── Нативный <dialog> lifecycle и фолбэки ─────────────────────────────
    bindDialogEvents() {
        this.dialog.addEventListener('cancel', this.onDialogCancel);
        this.dialog.addEventListener('close', this.onDialogClose);
        if (!('closedBy' in HTMLDialogElement.prototype)) {
            this.dialog.addEventListener('pointerdown', this.onDialogPointerDown);
            this.dialog.addEventListener('pointerup', this.onDialogPointerUp);
        }
    }
    isOutsideDialog(e) {
        const r = this.dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    }
    onDialogPointerDown = (e) => {
        this.pressedOutsideBackdrop = this.isOutsideDialog(e);
    };
    onDialogPointerUp = (e) => {
        if (this.pressedOutsideBackdrop && this.isOutsideDialog(e)) {
            void this.requestDialogClose();
        }
        this.pressedOutsideBackdrop = false;
    };
    onDialogCancel = (e) => {
        if (this.mediaZoomed) {
            e.preventDefault();
            this.toggleMediaZoom();
            return;
        }
        if (!supportsTopLayerExit() && !prefersReducedMotion()) {
            e.preventDefault();
            void this.requestDialogClose();
        }
    };
    async requestDialogClose() {
        if (!this.dialog.open || this.isClosingDialog)
            return;
        this.isClosingDialog = true;
        this.audio.playSfx('tick', 0.42);
        if (!supportsTopLayerExit() && !prefersReducedMotion()) {
            this.dialog.setAttribute('data-closing', '');
            const animations = this.dialog.getAnimations({ subtree: true });
            if (animations.length > 0) {
                await Promise.race([
                    Promise.allSettled(animations.map((a) => a.finished)),
                    new Promise((r) => window.setTimeout(r, 320)),
                ]);
            }
            if (!this.dialog.hasAttribute('data-closing')) {
                this.isClosingDialog = false;
                return;
            }
            this.dialog.removeAttribute('data-closing');
        }
        if (this.dialog.open) {
            this.dialog.close();
        }
    }
    onDialogClose = () => {
        this.isClosingDialog = false;
        this.dialog.removeAttribute('data-closing');
        this.dialog.returnValue = '';
        this.dialog.querySelectorAll('video').forEach((v) => {
            v.pause();
        });
        this.openProject = null;
        this.mediaZoomed = false;
        this.onModalChange(false);
        const trigger = this.lastTriggerBtn;
        this.lastTriggerBtn = null;
        if (trigger && trigger.isConnected && document.activeElement !== trigger) {
            this.suppressFocusHover = true;
            trigger.focus({ preventScroll: true });
            this.suppressFocusHover = false;
        }
    };
}
//# sourceMappingURL=projects.js.map