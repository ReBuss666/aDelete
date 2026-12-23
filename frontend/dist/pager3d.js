import * as THREE from 'three';
import { t } from './i18n.js';
/**
 * Единый расширяемый список контактов пейджера.
 * Добавление новой ссылки сводится к одной записи — счётчик MSG, приветствие
 * и чанки по 4 ссылки в стеклянной таблетке перестроятся автоматически.
 */
export const PAGER_CONTACTS = [
    {
        id: 'github',
        labelKey: 'contact.github',
        fallbackLabel: 'GitHub',
        lcdPrefix: 'GITHUB',
        displayValue: '@ReBuss666',
        url: 'https://github.com/ReBuss666',
        copyValue: '@ReBuss666',
    },
    {
        id: 'discord',
        labelKey: 'contact.discord',
        fallbackLabel: 'Discord',
        lcdPrefix: 'DISCORD',
        displayValue: 'rebuss666',
        url: 'https://discord.com/users/1099348103900954714',
        copyValue: 'rebuss666',
    },
    {
        id: 'telegram',
        labelKey: 'contact.telegram',
        fallbackLabel: 'Telegram',
        lcdPrefix: 'TELEGRAM',
        displayValue: '@ReBuss15',
        url: 'https://t.me/ReBuss15',
        copyValue: '@ReBuss15',
    },
    {
        id: 'email',
        labelKey: 'contact.email',
        fallbackLabel: 'Email',
        lcdPrefix: 'EMAIL',
        displayValue: 'deathnewacc@gmail.com',
        url: 'https://mail.google.com/mail/?view=cm&to=deathnewacc@gmail.com',
        copyValue: 'deathnewacc@gmail.com',
    },
    {
        id: 'linkedin',
        labelKey: 'contact.linkedin',
        fallbackLabel: 'LinkedIn',
        lcdPrefix: 'LINKEDIN',
        displayValue: 'adilet-shamzaev',
        url: 'https://www.linkedin.com/in/adilet-shamzaev-34087044b/',
        copyValue: 'https://www.linkedin.com/in/adilet-shamzaev-34087044b/',
    },
    {
        id: 'youtube',
        labelKey: 'contact.youtube',
        fallbackLabel: 'YouTube',
        lcdPrefix: 'YOUTUBE',
        displayValue: '@rebuss7052',
        url: 'https://www.youtube.com/@rebuss7052',
        copyValue: '@rebuss7052',
    },
    {
        id: 'spotify',
        labelKey: 'contact.spotify',
        fallbackLabel: 'Spotify',
        lcdPrefix: 'SPOTIFY',
        displayValue: 'ReBuss',
        url: 'https://open.spotify.com/user/312zpzjyru5xmkevqj3lrt47ytue',
        copyValue: 'https://open.spotify.com/user/312zpzjyru5xmkevqj3lrt47ytue',
    },
    {
        id: 'reddit',
        labelKey: 'contact.reddit',
        fallbackLabel: 'Reddit',
        lcdPrefix: 'REDDIT',
        displayValue: 'u/ReBuss666',
        url: 'https://www.reddit.com/u/ReBuss666',
        copyValue: 'u/ReBuss666',
    },
    {
        id: 'pinterest',
        labelKey: 'contact.pinterest',
        fallbackLabel: 'Pinterest',
        lcdPrefix: 'PINTEREST',
        displayValue: 'pin.it/56UkUhhgv',
        url: 'https://pin.it/56UkUhhgv',
        copyValue: 'https://pin.it/56UkUhhgv',
    },
    {
        id: '2gis',
        labelKey: 'contact.2gis',
        fallbackLabel: '2GIS',
        lcdPrefix: '2GIS',
        displayValue: 'ReBuss',
        url: 'https://2gis.kg/user/46ce1a70e9014fae850dbb04b7d20b89',
        copyValue: 'https://2gis.kg/user/46ce1a70e9014fae850dbb04b7d20b89',
    },
];
// ── габариты 3D-пейджера (1 unit ≈ 1 см, единая шкала с cassette3d.ts) ──
const PW = 10.6;
const PH = 6.2;
const CORE_W = 9.48;
const CORE_H = 5.18;
const CORE_Z_MIN = -0.68;
const CORE_Z_MAX = 0.58;
const LCD_W = 7.92;
const LCD_H = 2.02;
const LCD_CY = 0.72;
const LCD_RECESS_Z = 0.27;
const FACE_Z = 0.595;
const GLASS_Z = 0.605;
const BTN_Y = -1.32;
const BTN_H = 1.04;
const BTN_REST_Z = 0.52;
const BTN_DEPTH = 0.34;
const BTN_PRESS_TRAVEL = 0.19;
const PILL_ROW_SIZE = 4;
const WELCOME_MS = 2000;
const REFRESH_MS = 80;
const OPENING_FLASH_MS = 1050;
const COPIED_FLASH_MS = 1500;
const SCREEN_CLICK_MAX_PX = 6;
const LCD_CANVAS_W = 1024;
const LCD_CANVAS_H = 256;
const FACE_CANVAS_W = 1024;
const FACE_CANVAS_H = 560;
// Ровная фронтальная базовая поза (без крена) + деликатный 3D-параллакс ±5°
const BASE_ROT_X = -0.015;
const BASE_ROT_Y = 0;
const PARALLAX_MAX_Y = THREE.MathUtils.degToRad(5);
const PARALLAX_MAX_X = THREE.MathUtils.degToRad(4.5);
const DRAG_MAX_Y = THREE.MathUtils.degToRad(34);
const DRAG_MAX_X = THREE.MathUtils.degToRad(24);
const LCD_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const LCD_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uBacklight;
uniform float uDark;
uniform float uRefresh;
varying vec2 vUv;

void main() {
  // uMap: R = яркость рефлективного поля, G = маска чернил пикселей (1 = активный пиксель, 0 = фон)
  vec4 tex = texture2D(uMap, vUv);
  float ink = clamp(tex.g, 0.0, 1.0) * (1.0 - uRefresh * 0.82);
  float ghost = tex.b;

  vec2 centered = (vUv - 0.5) * vec2(1.0, 1.15);
  float vig = clamp(1.0 - dot(centered, centered) * 0.92, 0.0, 1.0);

  // Спокойное оливково-серое рефлективное стекло в покое (адаптация под Dark/Light)
  vec3 idleCenter = mix(vec3(0.585, 0.625, 0.545), vec3(0.555, 0.595, 0.515), uDark);
  vec3 idleEdge   = mix(vec3(0.495, 0.535, 0.455), vec3(0.455, 0.495, 0.415), uDark);
  vec3 idleBg = mix(idleEdge, idleCenter, 0.42 + 0.58 * vig);

  // Чистое кислотно-зелёное EL-свечение строго внутри стекла при зажатой кнопке ●
  vec3 elCenter = vec3(0.69, 1.0, 0.41);
  vec3 elEdge   = vec3(0.32, 0.72, 0.15);
  vec3 elBg = mix(elEdge, elCenter, 0.28 + 0.72 * vig);

  vec3 bg = mix(idleBg, elBg, uBacklight);

  // Призраки неактивных сегментов и тонкая пиксельная сетка
  bg -= ghost * mix(0.036, 0.048, uBacklight);
  vec2 gridCell = fract(vUv * vec2(260.0, 66.0));
  float gridLine = step(0.86, gridCell.x) + step(0.86, gridCell.y);
  bg -= min(gridLine, 1.0) * mix(0.022, 0.028, uBacklight);

  // Активные пиксели чернил остаются бритвенно-тёмными даже при максимальной EL-подсветке
  vec3 inkIdle = vec3(0.075, 0.115, 0.065);
  vec3 inkLit  = vec3(0.045, 0.125, 0.025);
  vec3 inkCol = mix(inkIdle, inkLit, uBacklight);

  vec3 col = mix(bg, inkCol, ink);

  // Лёгкая внутренняя тень от стенок ниши по 4 кромкам LCD
  float edgeShadow =
    smoothstep(0.0, 0.045, vUv.x) *
    smoothstep(0.0, 0.045, 1.0 - vUv.x) *
    smoothstep(0.0, 0.14, vUv.y) *
    smoothstep(0.0, 0.14, 1.0 - vUv.y);
  col *= mix(0.76, 1.0, edgeShadow);

  gl_FragColor = vec4(col, 1.0);
}
`;
function detectMobileProfile() {
    return ((window.matchMedia?.('(pointer: coarse)').matches ?? false) ||
        Math.min(window.innerWidth, window.innerHeight) < 768);
}
function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
}
function damp(current, target, rate, dt) {
    return current + (target - current) * (1 - Math.exp(-rate * dt));
}
function formatClockParts(date) {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return { hh, mm };
}
function formatWelcomeMessage(lang, count) {
    const n = Math.max(0, count);
    let key = 'pager.welcome';
    if (lang === 'ru') {
        const mod10 = n % 10;
        const mod100 = n % 100;
        if (mod10 === 1 && mod100 !== 11) {
            key = 'pager.welcomeOne';
        }
        else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
            key = 'pager.welcomeFew';
        }
    }
    else if (n === 1) {
        key = 'pager.welcomeOne';
    }
    return t(lang, key).replace('{count}', String(n));
}
function resolveContactLabel(lang, contact) {
    if (!contact.labelKey)
        return contact.fallbackLabel;
    const translated = t(lang, contact.labelKey);
    return translated === contact.labelKey ? contact.fallbackLabel : translated;
}
function fallbackCopyText(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try {
        ok = document.execCommand('copy');
    }
    catch {
        ok = false;
    }
    document.body.removeChild(ta);
    return ok;
}
async function copyToClipboard(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        }
        catch {
            return fallbackCopyText(text);
        }
    }
    return fallbackCopyText(text);
}
function roundedRectShape(w, h, r, cx = 0, cy = 0) {
    const s = new THREE.Shape();
    const x = cx - w / 2;
    const y = cy - h / 2;
    const rr = Math.min(r, w / 2, h / 2);
    s.moveTo(x + rr, y);
    s.lineTo(x + w - rr, y);
    s.quadraticCurveTo(x + w, y, x + w, y + rr);
    s.lineTo(x + w, y + h - rr);
    s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    s.lineTo(x + rr, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - rr);
    s.lineTo(x, y + rr);
    s.quadraticCurveTo(x, y, x + rr, y);
    return s;
}
function roundedRectPath(w, h, r, cx = 0, cy = 0) {
    const p = new THREE.Path();
    const x = cx - w / 2;
    const y = cy - h / 2;
    const rr = Math.min(r, w / 2, h / 2);
    p.moveTo(x + rr, y);
    p.lineTo(x + w - rr, y);
    p.quadraticCurveTo(x + w, y, x + w, y + rr);
    p.lineTo(x + w, y + h - rr);
    p.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    p.lineTo(x + rr, y + h);
    p.quadraticCurveTo(x, y + h, x, y + h - rr);
    p.lineTo(x, y + rr);
    p.quadraticCurveTo(x, y, x + rr, y);
    return p;
}
function angledActionShape(w, h) {
    // Слегка скошенная правая кнопка Action в духе классических пейджеров
    const s = new THREE.Shape();
    const hw = w / 2;
    const hh = h / 2;
    const r = 0.2;
    const slant = 0.14;
    s.moveTo(-hw + r, -hh);
    s.lineTo(hw - r - slant, -hh);
    s.quadraticCurveTo(hw - slant, -hh, hw - slant * 0.4, -hh + r);
    s.lineTo(hw, hh - r);
    s.quadraticCurveTo(hw, hh, hw - r, hh);
    s.lineTo(-hw + r, hh);
    s.quadraticCurveTo(-hw, hh, -hw, hh - r);
    s.lineTo(-hw, -hh + r);
    s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
    return s;
}
function normalizeUVs(geo) {
    geo.computeBoundingBox();
    const box = geo.boundingBox;
    const pos = geo.getAttribute('position');
    if (!box || !pos)
        return;
    const w = Math.max(1e-6, box.max.x - box.min.x);
    const h = Math.max(1e-6, box.max.y - box.min.y);
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) - box.min.x) / w;
        uv[i * 2 + 1] = (pos.getY(i) - box.min.y) / h;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
function mergeColored(parts) {
    const prepared = parts.map((p) => {
        const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
        if (!g.getAttribute('normal'))
            g.computeVertexNormals();
        return { g, color: new THREE.Color(p.color), source: p.geo };
    });
    let total = 0;
    prepared.forEach(({ g }) => {
        total += g.getAttribute('position').count;
    });
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    const col = new Float32Array(total * 3);
    let o = 0;
    prepared.forEach(({ g, color, source }) => {
        const pa = g.getAttribute('position');
        const na = g.getAttribute('normal');
        for (let i = 0; i < pa.count; i++) {
            const k = (o + i) * 3;
            pos[k] = pa.getX(i);
            pos[k + 1] = pa.getY(i);
            pos[k + 2] = pa.getZ(i);
            nor[k] = na.getX(i);
            nor[k + 1] = na.getY(i);
            nor[k + 2] = na.getZ(i);
            col[k] = color.r;
            col[k + 1] = color.g;
            col[k + 2] = color.b;
        }
        o += pa.count;
        if (g !== source)
            g.dispose();
        source.dispose();
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
}
function mergePlain(geos) {
    const prepared = geos.map((src) => {
        const g = src.index ? src.toNonIndexed() : src;
        if (!g.getAttribute('normal'))
            g.computeVertexNormals();
        return { g, src };
    });
    let total = 0;
    prepared.forEach(({ g }) => {
        total += g.getAttribute('position').count;
    });
    const pos = new Float32Array(total * 3);
    const nor = new Float32Array(total * 3);
    let o = 0;
    prepared.forEach(({ g, src }) => {
        const pa = g.getAttribute('position');
        const na = g.getAttribute('normal');
        for (let i = 0; i < pa.count; i++) {
            const k = (o + i) * 3;
            pos[k] = pa.getX(i);
            pos[k + 1] = pa.getY(i);
            pos[k + 2] = pa.getZ(i);
            nor[k] = na.getX(i);
            nor[k + 1] = na.getY(i);
            nor[k + 2] = na.getZ(i);
        }
        o += pa.count;
        if (g !== src)
            g.dispose();
        src.dispose();
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
}
/** Студийный PMREM 1-в-1 в стандарте cassette3d.ts (софтбоксы для бликов на акриле и винтах). */
function buildEnvironment(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new THREE.Scene();
    const sphere = new THREE.SphereGeometry(20, 28, 14);
    const pos = sphere.getAttribute('position');
    const colors = new Float32Array(pos.count * 3);
    const sky = new THREE.Color(0xf4f5f8);
    const ground = new THREE.Color(0x24252b);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
        const k = clamp((pos.getY(i) / 20 + 1) / 2, 0, 1);
        tmp.copy(ground).lerp(sky, Math.pow(k, 0.8));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
    }
    sphere.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const sphereMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
    env.add(new THREE.Mesh(sphere, sphereMat));
    const panelGeo = new THREE.PlaneGeometry(1, 1);
    const panelMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(1, 1, 1).multiplyScalar(4.4),
        side: THREE.DoubleSide,
    });
    const panels = [
        [0, 12, 8, 14, 5],
        [-14, 4, 6, 3, 10],
        [13, -2, 10, 4, 7],
    ];
    panels.forEach(([x, y, z, w, h]) => {
        const m = new THREE.Mesh(panelGeo, panelMat);
        m.position.set(x, y, z);
        m.scale.set(w, h, 1);
        m.lookAt(0, 0, 0);
        env.add(m);
    });
    const rt = pmrem.fromScene(env, 0.035);
    sphere.dispose();
    sphereMat.dispose();
    panelGeo.dispose();
    panelMat.dispose();
    pmrem.dispose();
    return rt;
}
function fitText(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth)
        return text;
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth)
            lo = mid;
        else
            hi = mid - 1;
    }
    return `${text.slice(0, lo).trimEnd()}…`;
}
function drawPixelIconEnvelope(ctx, x, y, px) {
    const rects = [
        [0, 0, 11, 1],
        [0, 7, 11, 1],
        [0, 1, 1, 6],
        [10, 1, 1, 6],
        [1, 1, 1, 1],
        [9, 1, 1, 1],
        [2, 2, 1, 1],
        [8, 2, 1, 1],
        [3, 3, 1, 1],
        [7, 3, 1, 1],
        [4, 4, 3, 1],
    ];
    for (const [rx, ry, rw, rh] of rects) {
        ctx.fillRect(x + rx * px, y + ry * px, rw * px, rh * px);
    }
}
function drawPixelIconBell(ctx, x, y, px) {
    const rects = [
        [5, 0, 1, 1],
        [3, 1, 5, 1],
        [2, 2, 7, 3],
        [1, 5, 9, 1],
        [0, 6, 11, 1],
        [4, 8, 3, 1],
    ];
    for (const [rx, ry, rw, rh] of rects) {
        ctx.fillRect(x + rx * px, y + ry * px, rw * px, rh * px);
    }
}
/**
 * 05 // Contact — лёгкий 3D-пейджер на Three.js в линейке гаджетов cassette3d.ts.
 *
 * Бюджет рендера: 11 draw calls (≤ 12), 0 shadowMap, 0 MeshPhysicalMaterial,
 * 0 draw calls и полная остановка rAF вне вкладки Contact или при скрытой вкладке браузера.
 */
export class PagerScene {
    host;
    panel;
    audio;
    contacts;
    onLinkHover;
    onMotionChange;
    isMobile;
    reducedMotion;
    canHover;
    lang;
    isDark = false;
    accent = new THREE.Color(0x6d7cff);
    accentCss = '';
    renderer;
    canvas;
    stageWrap;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(27, 1, 0.5, 80);
    envRT;
    hemi;
    keyLight;
    rimLight;
    pagerRoot = new THREE.Group();
    geometries = [];
    materials = [];
    internalsMat;
    faceplateMat;
    screwsMat;
    buttonMat;
    lcdMat;
    lcdGlassMat;
    acrylicMat;
    acrylicEdgesMat;
    hitboxMat;
    faceplateCanvas;
    faceplateTex;
    lcdCanvas;
    lcdTex;
    hitBodyMeshes = [];
    hitScreenMeshes = [];
    hitButtonMap = new Map();
    buttonMeshes;
    colorGroups = [];
    buttonPos = { prev: 0, next: 0, light: 0, action: 0 };
    buttonVel = { prev: 0, next: 0, light: 0, action: 0 };
    buttonPulseUntil = { prev: 0, next: 0, light: 0, action: 0 };
    pillButtons = [];
    // Состояние логики пейджера
    visible = false;
    isActive = false;
    running = false;
    disposed = false;
    rafId = 0;
    lastTime = 0;
    elapsed = 0;
    layoutPending = true;
    viewW = 1;
    viewH = 1;
    motionActive = false;
    isWelcome = true;
    activeIndex = 0;
    statusFlashKey = null;
    isMuted = false;
    colonOn = true;
    lcdDirty = true;
    faceplateDirty = true;
    refreshFade = 0;
    refreshing = false;
    // Hold-to-light на красной кнопке ● / клавише L (строго пока зажата!)
    lightHeldByPointer = false;
    lightHeldByKey = false;
    backlightLevel = 0;
    // 3D-поза: параллакс от курсора + перетаскивание корпуса с пружинным возвратом + гироскоп
    pointerNormX = 0;
    pointerNormY = 0;
    pointerInside = false;
    gyroX = 0;
    gyroY = 0;
    gyroAt = 0;
    rotX = BASE_ROT_X;
    rotY = BASE_ROT_Y;
    dragRotX = 0;
    dragRotY = 0;
    dragTargetX = 0;
    dragTargetY = 0;
    dragPointerId = -1;
    dragStartX = 0;
    dragStartY = 0;
    dragLastX = 0;
    dragLastY = 0;
    dragStartedOnScreen = false;
    dragMoved = false;
    isDraggingBody = false;
    activeBtnPointerId = -1;
    activeBtnId = null;
    activeBtnDownX = 0;
    activeBtnDownY = 0;
    hoveredBtnId = null;
    hoveredScreen = false;
    hoveredBody = false;
    raycaster = new THREE.Raycaster();
    ndc = new THREE.Vector2();
    tmpColor = new THREE.Color();
    welcomeTimer = 0;
    refreshTimer = 0;
    statusTimer = 0;
    clockTimer = 0;
    resizeObserver;
    unsubAudio;
    cleanups = [];
    constructor(options) {
        this.host = options.host;
        this.panel = options.panel;
        this.audio = options.audio;
        this.lang = options.lang;
        this.contacts = options.contacts && options.contacts.length > 0 ? options.contacts : PAGER_CONTACTS;
        this.onLinkHover = options.onLinkHover;
        this.onMotionChange = options.onMotionChange;
        this.isMobile = detectMobileProfile();
        this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        this.canHover = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
        const motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
        const hoverMq = window.matchMedia?.('(hover: hover) and (pointer: fine)');
        const syncCaps = () => {
            this.reducedMotion = motionMq?.matches ?? false;
            this.canHover = hoverMq?.matches ?? false;
        };
        if (motionMq) {
            motionMq.addEventListener('change', syncCaps);
            this.cleanups.push(() => motionMq.removeEventListener('change', syncCaps));
        }
        if (hoverMq) {
            hoverMq.addEventListener('change', syncCaps);
            this.cleanups.push(() => hoverMq.removeEventListener('change', syncCaps));
        }
        // ── Renderer 1-в-1 в стандарте cassette3d.ts ──
        this.renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias: !this.isMobile,
            powerPreference: 'high-performance',
        });
        this.renderer.shadowMap.enabled = false;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.25 : 1.5));
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.NeutralToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        this.canvas = this.renderer.domElement;
        this.canvas.className = 'pager-canvas';
        this.canvas.setAttribute('role', 'img');
        this.canvas.setAttribute('aria-label', 'Interactive 3D aDelete Contact Pager');
        this.host.textContent = '';
        this.stageWrap = document.createElement('div');
        this.stageWrap.className = 'pager-canvas-wrap';
        this.stageWrap.appendChild(this.canvas);
        this.host.appendChild(this.stageWrap);
        this.mountGlassPill();
        // ── Студийный свет + PMREM ──
        this.envRT = buildEnvironment(this.renderer);
        this.scene.environment = this.envRT.texture;
        this.hemi = new THREE.HemisphereLight(0xffffff, 0x3a3a44, 0.9);
        this.keyLight = new THREE.DirectionalLight(0xffffff, 1.58);
        this.keyLight.position.set(6, 10, 14);
        this.rimLight = new THREE.DirectionalLight(0x6d7cff, 1.15);
        this.rimLight.position.set(-10, -5, -8);
        this.scene.add(this.hemi, this.keyLight, this.rimLight);
        // ── Текстуры (обновляются строго по событию!) ──
        this.faceplateCanvas = document.createElement('canvas');
        this.faceplateCanvas.width = FACE_CANVAS_W;
        this.faceplateCanvas.height = FACE_CANVAS_H;
        this.faceplateTex = new THREE.CanvasTexture(this.faceplateCanvas);
        this.faceplateTex.colorSpace = THREE.SRGBColorSpace;
        this.faceplateTex.anisotropy = this.isMobile ? 1 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
        this.lcdCanvas = document.createElement('canvas');
        this.lcdCanvas.width = LCD_CANVAS_W;
        this.lcdCanvas.height = LCD_CANVAS_H;
        this.lcdTex = new THREE.CanvasTexture(this.lcdCanvas);
        this.lcdTex.colorSpace = THREE.NoColorSpace;
        this.lcdTex.minFilter = THREE.LinearFilter;
        this.lcdTex.magFilter = THREE.LinearFilter;
        this.lcdTex.generateMipmaps = false;
        // ── Материалы (лёгкий MeshStandardMaterial + ShaderMaterial, без MeshPhysicalMaterial) ──
        this.internalsMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.48,
            metalness: 0.08,
            envMapIntensity: 0.75,
        });
        this.faceplateMat = new THREE.MeshStandardMaterial({
            map: this.faceplateTex,
            roughness: 0.52,
            metalness: 0.04,
            envMapIntensity: 0.55,
        });
        this.screwsMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.3,
            metalness: 0.85,
            envMapIntensity: 1.15,
        });
        this.buttonMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.42,
            metalness: 0.06,
            envMapIntensity: 0.75,
        });
        this.lcdMat = new THREE.ShaderMaterial({
            vertexShader: LCD_VERT,
            fragmentShader: LCD_FRAG,
            uniforms: {
                uMap: { value: this.lcdTex },
                uBacklight: { value: 0 },
                uDark: { value: 0 },
                uRefresh: { value: 0 },
            },
            toneMapped: false,
        });
        this.lcdGlassMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.08,
            metalness: 0.05,
            envMapIntensity: 1.35,
            transparent: true,
            opacity: 0.14,
            depthWrite: false,
            emissive: new THREE.Color(0x52e22a),
            emissiveIntensity: 0,
        });
        this.acrylicMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.12,
            metalness: 0.02,
            envMapIntensity: 1.22,
            transparent: true,
            opacity: 0.28,
            depthWrite: false,
            side: THREE.FrontSide,
            emissive: new THREE.Color(0x000000),
        });
        this.acrylicEdgesMat = new THREE.LineBasicMaterial({
            color: 0x20222a,
            transparent: true,
            opacity: 0.24,
            depthWrite: false,
        });
        // Невидимый материал хитбоксов кнопок: 0 draw calls (Three.js не рисует material.visible=false), но Raycaster ловит
        this.hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
        this.materials.push(this.internalsMat, this.faceplateMat, this.screwsMat, this.buttonMat, this.lcdMat, this.lcdGlassMat, this.acrylicMat, this.acrylicEdgesMat, this.hitboxMat);
        // ── Сборка 3D-геометрии (11 draw calls) ──
        this.buttonMeshes = this.buildPagerModel();
        this.pagerRoot.rotation.set(this.rotX, this.rotY, 0);
        this.scene.add(this.pagerRoot);
        this.bindEvents();
        this.resizeObserver = new ResizeObserver(() => {
            this.layoutPending = true;
            if (this.running)
                this.layout();
        });
        this.resizeObserver.observe(this.stageWrap);
        this.unsubAudio = this.audio.subscribe((state) => {
            if (state.muted !== this.isMuted) {
                this.isMuted = state.muted;
                this.lcdDirty = true;
            }
        });
        void document.fonts?.ready.then(() => {
            if (this.disposed)
                return;
            this.faceplateDirty = true;
            this.lcdDirty = true;
        });
        this.syncPillSelection();
        this.redrawFaceplate();
        this.redrawLcd();
        this.layout();
    }
    mountGlassPill() {
        const pill = document.createElement('div');
        pill.className = 'pager-pill';
        pill.setAttribute('role', 'tablist');
        pill.setAttribute('aria-label', 'Contact links');
        const rowCount = Math.ceil(this.contacts.length / PILL_ROW_SIZE);
        pill.classList.toggle('is-multiline', rowCount > 1);
        this.pillButtons = [];
        for (let start = 0; start < this.contacts.length; start += PILL_ROW_SIZE) {
            const rowEl = document.createElement('div');
            rowEl.className = 'pager-pill-row';
            const end = Math.min(start + PILL_ROW_SIZE, this.contacts.length);
            for (let idx = start; idx < end; idx++) {
                const contact = this.contacts[idx];
                if (!contact)
                    continue;
                if (idx > start) {
                    const sep = document.createElement('span');
                    sep.className = 'pager-pill-sep';
                    sep.setAttribute('aria-hidden', 'true');
                    sep.textContent = '·';
                    rowEl.appendChild(sep);
                }
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'pager-pill-link';
                btn.setAttribute('role', 'tab');
                btn.dataset.pagerIdx = String(idx);
                btn.textContent = resolveContactLabel(this.lang, contact);
                btn.addEventListener('click', () => this.selectIndex(idx, true));
                btn.addEventListener('pointerenter', (e) => {
                    if (e.pointerType === 'mouse')
                        this.onLinkHover?.();
                });
                rowEl.appendChild(btn);
                this.pillButtons.push(btn);
            }
            pill.appendChild(rowEl);
        }
        this.host.appendChild(pill);
    }
    mergeThemed(parts) {
        const baseParts = parts.map((p) => ({ geo: p.geo, color: p.dark }));
        const counts = parts.map((p) => (p.geo.index ? p.geo.index.count : p.geo.getAttribute('position').count));
        const merged = mergeColored(baseParts);
        let offset = 0;
        for (let i = 0; i < parts.length; i++) {
            const part = parts[i];
            const count = counts[i] ?? 0;
            if (part && count > 0) {
                this.colorGroups.push({
                    geo: merged,
                    start: offset,
                    count,
                    dark: new THREE.Color(part.dark),
                    light: new THREE.Color(part.light),
                });
            }
            offset += count;
        }
        return merged;
    }
    applyThemedVertexColors() {
        const touched = new Set();
        for (const grp of this.colorGroups) {
            const attr = grp.geo.getAttribute('color');
            if (!attr)
                continue;
            const c = this.isDark ? grp.dark : grp.light;
            const arr = attr.array;
            const end = grp.start + grp.count;
            for (let i = grp.start; i < end; i++) {
                const k = i * 3;
                arr[k] = c.r;
                arr[k + 1] = c.g;
                arr[k + 2] = c.b;
            }
            touched.add(grp.geo);
        }
        touched.forEach((geo) => {
            const attr = geo.getAttribute('color');
            if (attr)
                attr.needsUpdate = true;
        });
    }
    buildPagerModel() {
        const segs = this.isMobile ? 6 : 12;
        const bevelSegs = this.isMobile ? 1 : 3;
        // 1. Внутренний корпус + утопленная ниша LCD + боковые ребристые насечки + задний кожух (1 draw call)
        const intParts = [];
        // Задняя/основная монолитная часть ядра позади LCD-ниши
        const coreBackShape = roundedRectShape(CORE_W, CORE_H, 0.42);
        const coreBackDepth = LCD_RECESS_Z - CORE_Z_MIN;
        const coreBack = new THREE.ExtrudeGeometry(coreBackShape, {
            depth: coreBackDepth,
            bevelEnabled: false,
            curveSegments: segs,
        });
        coreBack.translate(0, 0, CORE_Z_MIN);
        intParts.push({ geo: coreBack, dark: 0x1a1c22, light: 0xdad6cc });
        // Передняя рамка ядра вокруг реального сквозного выреза LCD-ниши (даёт реальную глубину 0.31u)
        const coreFrontShape = roundedRectShape(CORE_W, CORE_H, 0.42);
        coreFrontShape.holes.push(roundedRectPath(LCD_W, LCD_H, 0.14, 0, LCD_CY));
        const coreFrontDepth = CORE_Z_MAX - LCD_RECESS_Z;
        const coreFront = new THREE.ExtrudeGeometry(coreFrontShape, {
            depth: coreFrontDepth,
            bevelEnabled: false,
            curveSegments: segs,
        });
        coreFront.translate(0, 0, LCD_RECESS_Z);
        intParts.push({ geo: coreFront, dark: 0x12141a, light: 0x262930 });
        // Боковые ребристые насечки на левом и правом торцах ядра (видны сквозь полупрозрачный акрил!)
        for (const side of [-1, 1]) {
            for (let i = -3; i <= 3; i++) {
                const rib = new THREE.BoxGeometry(0.11, 0.14, 0.72);
                rib.translate(side * (CORE_W / 2 + 0.03), i * 0.42, -0.08);
                intParts.push({ geo: rib, dark: 0x2a2e38, light: 0xc2bdb2 });
            }
        }
        // Тонкий технологический стык половинок корпуса по периметру торца
        const seamTop = new THREE.BoxGeometry(CORE_W - 0.6, 0.05, 0.06);
        seamTop.translate(0, CORE_H / 2 + 0.02, -0.08);
        const seamBot = new THREE.BoxGeometry(CORE_W - 0.6, 0.05, 0.06);
        seamBot.translate(0, -CORE_H / 2 - 0.02, -0.08);
        intParts.push({ geo: seamTop, dark: 0x303440, light: 0xb7b2a6 }, { geo: seamBot, dark: 0x303440, light: 0xb7b2a6 });
        // Аккуратные прорези-окантовки вокруг 4 физических кнопок
        const btnCollarSpecs = [
            [-3.12, 1.74, BTN_H + 0.12, false],
            [-1.16, 1.74, BTN_H + 0.12, false],
            [0.88, 1.94, BTN_H + 0.12, true],
            [3.1, 2.16, BTN_H + 0.12, false],
        ];
        for (const [bx, bw, bh, isPill] of btnCollarSpecs) {
            const collarShape = roundedRectShape(bw, bh, isPill ? bh / 2 : 0.24);
            const collar = new THREE.ExtrudeGeometry(collarShape, {
                depth: 0.04,
                bevelEnabled: false,
                curveSegments: isPill ? segs : 6,
            });
            collar.translate(bx, BTN_Y, FACE_Z - 0.015);
            intParts.push({ geo: collar, dark: 0x0b0c10, light: 0xbfbab0 });
        }
        const internalsGeo = this.mergeThemed(intParts);
        this.geometries.push(internalsGeo);
        const internalsMesh = new THREE.Mesh(internalsGeo, this.internalsMat);
        internalsMesh.renderOrder = 1;
        internalsMesh.matrixAutoUpdate = false;
        internalsMesh.updateMatrix();
        this.pagerRoot.add(internalsMesh);
        this.hitBodyMeshes.push(internalsMesh);
        // 2. Лицевая панель с геометрическим окном под LCD и маркировкой aDELETE / PG-04 · 900MHZ (1 draw call)
        const faceShape = roundedRectShape(CORE_W - 0.18, CORE_H - 0.18, 0.34);
        faceShape.holes.push(roundedRectPath(LCD_W + 0.02, LCD_H + 0.02, 0.14, 0, LCD_CY));
        const faceGeo = new THREE.ShapeGeometry(faceShape, segs);
        normalizeUVs(faceGeo);
        faceGeo.translate(0, 0, FACE_Z);
        this.geometries.push(faceGeo);
        const faceplateMesh = new THREE.Mesh(faceGeo, this.faceplateMat);
        faceplateMesh.renderOrder = 2;
        faceplateMesh.matrixAutoUpdate = false;
        faceplateMesh.updateMatrix();
        this.pagerRoot.add(faceplateMesh);
        this.hitBodyMeshes.push(faceplateMesh);
        // 3. Утопленный LCD-экран на реальной глубине внутри ниши (1 draw call)
        const lcdGeo = new THREE.PlaneGeometry(LCD_W + 0.04, LCD_H + 0.04);
        lcdGeo.translate(0, LCD_CY, LCD_RECESS_Z + 0.01);
        this.geometries.push(lcdGeo);
        const lcdMesh = new THREE.Mesh(lcdGeo, this.lcdMat);
        lcdMesh.renderOrder = 3;
        lcdMesh.matrixAutoUpdate = false;
        lcdMesh.updateMatrix();
        this.pagerRoot.add(lcdMesh);
        this.hitBodyMeshes.push(lcdMesh);
        // 4. 4 настоящих 3D-винта со шлицем «+» по углам акрилового корпуса (1 draw call)
        const screwParts = [];
        const screwSegs = this.isMobile ? 10 : 18;
        const screwSpots = [
            [-4.88, 2.7],
            [4.88, 2.7],
            [-4.88, -2.7],
            [4.88, -2.7],
        ];
        for (const [sx, sy] of screwSpots) {
            const head = new THREE.CylinderGeometry(0.175, 0.175, 0.08, screwSegs);
            head.rotateX(Math.PI / 2);
            head.translate(sx, sy, 0.8);
            screwParts.push({ geo: head, color: 0xcfd3da });
            const slotA = new THREE.BoxGeometry(0.24, 0.042, 0.032);
            slotA.translate(sx, sy, 0.842);
            const slotB = new THREE.BoxGeometry(0.042, 0.24, 0.032);
            slotB.translate(sx, sy, 0.842);
            screwParts.push({ geo: slotA, color: 0x25272d }, { geo: slotB, color: 0x25272d });
        }
        const screwsGeo = mergeColored(screwParts);
        this.geometries.push(screwsGeo);
        const screwsMesh = new THREE.Mesh(screwsGeo, this.screwsMat);
        screwsMesh.renderOrder = 4;
        screwsMesh.matrixAutoUpdate = false;
        screwsMesh.updateMatrix();
        this.pagerRoot.add(screwsMesh);
        // 5–8. 4 физические 3D-кнопки (◄, ►, овальная ●, правая скошенная зелёная —) — 4 draw calls
        const makeArrowGlyph = (dir) => {
            const tri = new THREE.Shape();
            tri.moveTo(dir * 0.24, 0);
            tri.lineTo(-dir * 0.18, 0.22);
            tri.lineTo(-dir * 0.18, -0.22);
            tri.closePath();
            const g = new THREE.ExtrudeGeometry(tri, { depth: 0.035, bevelEnabled: false });
            g.translate(0, 0, BTN_DEPTH + 0.045);
            return g;
        };
        const buildButtonMesh = (id, x, hitW, capShape, accentGeo, accentDark, accentLight) => {
            const cap = new THREE.ExtrudeGeometry(capShape, {
                depth: BTN_DEPTH,
                bevelEnabled: true,
                bevelThickness: 0.055,
                bevelSize: 0.055,
                bevelSegments: this.isMobile ? 1 : 2,
                curveSegments: segs,
            });
            const geo = this.mergeThemed([
                { geo: cap, dark: 0x282b34, light: 0xeeebe4 },
                { geo: accentGeo, dark: accentDark, light: accentLight },
            ]);
            this.geometries.push(geo);
            const mesh = new THREE.Mesh(geo, this.buttonMat);
            mesh.position.set(x, BTN_Y, BTN_REST_Z);
            mesh.renderOrder = 5;
            // Чуть увеличенный невидимый хитбокс прямо поверх клавиши для удобного попадания (0 draw calls)
            const hitGeo = new THREE.BoxGeometry(hitW, BTN_H + 0.16, BTN_DEPTH + 0.24);
            hitGeo.translate(0, 0, BTN_DEPTH * 0.5 + 0.06);
            this.geometries.push(hitGeo);
            const hitMesh = new THREE.Mesh(hitGeo, this.hitboxMat);
            mesh.add(hitMesh);
            this.pagerRoot.add(mesh);
            this.hitButtonMap.set(mesh, id);
            this.hitButtonMap.set(hitMesh, id);
            return mesh;
        };
        const btnPrevMesh = buildButtonMesh('prev', -3.12, 1.78, roundedRectShape(1.52, BTN_H - 0.12, 0.18), makeArrowGlyph(-1), 0xcfd4de, 0x343842);
        const btnNextMesh = buildButtonMesh('next', -1.16, 1.78, roundedRectShape(1.52, BTN_H - 0.12, 0.18), makeArrowGlyph(1), 0xcfd4de, 0x343842);
        const redDotGeo = new THREE.CylinderGeometry(0.21, 0.22, 0.055, this.isMobile ? 12 : 22);
        redDotGeo.rotateX(Math.PI / 2);
        redDotGeo.translate(0, 0, BTN_DEPTH + 0.06);
        const btnLightMesh = buildButtonMesh('light', 0.88, 2.0, roundedRectShape(1.74, BTN_H - 0.12, (BTN_H - 0.12) / 2), redDotGeo, 0xeb3c3c, 0xe13737);
        const greenBarShape = roundedRectShape(0.84, 0.15, 0.075);
        const greenBarGeo = new THREE.ExtrudeGeometry(greenBarShape, { depth: 0.04, bevelEnabled: false });
        greenBarGeo.translate(-0.04, 0, BTN_DEPTH + 0.045);
        const btnActionMesh = buildButtonMesh('action', 3.1, 2.2, angledActionShape(1.94, BTN_H - 0.12), greenBarGeo, 0x29c96b, 0x22b45e);
        // 9. Защитное стекло поверх утопленной ниши LCD (1 draw call + цель клика для копирования)
        const glassShape = roundedRectShape(LCD_W + 0.02, LCD_H + 0.02, 0.14, 0, LCD_CY);
        const glassGeo = new THREE.ShapeGeometry(glassShape, segs);
        glassGeo.translate(0, 0, GLASS_Z);
        this.geometries.push(glassGeo);
        const lcdGlassMesh = new THREE.Mesh(glassGeo, this.lcdGlassMat);
        lcdGlassMesh.renderOrder = 6;
        lcdGlassMesh.matrixAutoUpdate = false;
        lcdGlassMesh.updateMatrix();
        this.pagerRoot.add(lcdGlassMesh);
        this.hitScreenMeshes.push(lcdGlassMesh);
        // 10. Полупрозрачный экструдированный акриловый корпус с фасками и открытым фронтом (1 draw call)
        const bevel = 0.14;
        const frameShape = roundedRectShape(PW - bevel * 2, PH - bevel * 2, 0.66);
        frameShape.holes.push(roundedRectPath(CORE_W - 0.26, CORE_H - 0.26, 0.34));
        const acrylicFrame = new THREE.ExtrudeGeometry(frameShape, {
            depth: 1.44,
            bevelEnabled: true,
            bevelThickness: bevel,
            bevelSize: bevel,
            bevelSegments: bevelSegs,
            curveSegments: segs,
        });
        acrylicFrame.translate(0, 0, -0.78);
        const backShape = roundedRectShape(PW - bevel * 2 - 0.06, PH - bevel * 2 - 0.06, 0.6);
        const acrylicBack = new THREE.ExtrudeGeometry(backShape, {
            depth: 0.14,
            bevelEnabled: false,
            curveSegments: segs,
        });
        acrylicBack.translate(0, 0, -0.92);
        const acrylicGeo = mergePlain([acrylicFrame, acrylicBack]);
        this.geometries.push(acrylicGeo);
        const acrylicShellMesh = new THREE.Mesh(acrylicGeo, this.acrylicMat);
        acrylicShellMesh.renderOrder = 7;
        acrylicShellMesh.matrixAutoUpdate = false;
        acrylicShellMesh.updateMatrix();
        this.pagerRoot.add(acrylicShellMesh);
        this.hitBodyMeshes.push(acrylicShellMesh);
        // 11. Чёткие грани акрилового корпуса (1 draw call — как caseTrayEdges в cassette3d.ts)
        const edgesGeo = new THREE.EdgesGeometry(acrylicGeo, 26);
        this.geometries.push(edgesGeo);
        const acrylicEdgesMesh = new THREE.LineSegments(edgesGeo, this.acrylicEdgesMat);
        acrylicEdgesMesh.renderOrder = 8;
        acrylicEdgesMesh.matrixAutoUpdate = false;
        acrylicEdgesMesh.updateMatrix();
        this.pagerRoot.add(acrylicEdgesMesh);
        return {
            prev: btnPrevMesh,
            next: btnNextMesh,
            light: btnLightMesh,
            action: btnActionMesh,
        };
    }
    redrawFaceplate() {
        this.faceplateDirty = false;
        const ctx = this.faceplateCanvas.getContext('2d');
        if (!ctx)
            return;
        const w = FACE_CANVAS_W;
        const h = FACE_CANVAS_H;
        const dark = this.isDark;
        // Плоский матовый пластик лицевой панели (графит в Dark, тёплый молочно-кремовый в Light)
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        if (dark) {
            grad.addColorStop(0, '#1e2027');
            grad.addColorStop(1, '#15171c');
        }
        else {
            grad.addColorStop(0, '#f1eee7');
            grad.addColorStop(1, '#e4e0d6');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        // Тончайшая внутренняя hairline-рамка по периметру
        ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(18, 20, 26, 0.1)';
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 10, w - 20, h - 20);
        // Брендинг aDELETE слева сверху и индекс PG-04 · 900MHZ справа сверху
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = dark ? '#ccb688' : '#2c2f37';
        ctx.font = '700 26px "Bricolage Grotesque", -apple-system, sans-serif';
        this.drawTrackedText(ctx, 'aDELETE', 76, 56, 5.5);
        ctx.textAlign = 'right';
        ctx.fillStyle = dark ? 'rgba(235, 238, 246, 0.44)' : 'rgba(28, 30, 38, 0.48)';
        ctx.font = '500 18px "JetBrains Mono", monospace';
        const specText = `PG-${String(this.contacts.length).padStart(2, '0')} · 900MHZ`;
        ctx.fillText(specText, w - 76, 57);
        // Едва заметные микро-подписи над прорезями кнопок
        ctx.textAlign = 'center';
        ctx.font = '500 14px "JetBrains Mono", monospace';
        ctx.fillStyle = dark ? 'rgba(235, 238, 246, 0.28)' : 'rgba(28, 30, 38, 0.34)';
        const faceW = CORE_W - 0.18;
        const toCanvasX = (worldX) => ((worldX / faceW) + 0.5) * w;
        ctx.fillText('PREV', toCanvasX(-3.12), 344);
        ctx.fillText('NEXT', toCanvasX(-1.16), 344);
        ctx.fillText('LIGHT', toCanvasX(0.88), 344);
        ctx.fillText('OPEN', toCanvasX(3.1), 344);
        this.faceplateTex.needsUpdate = true;
    }
    drawTrackedText(ctx, text, x, y, tracking) {
        let cursorX = x;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i] ?? '';
            ctx.fillText(ch, cursorX, y);
            cursorX += ctx.measureText(ch).width + tracking;
        }
    }
    /**
     * Рендерит маску пикселей LCD в 1024×256:
     *  - канал G: активные пиксели чернил (255 = максимум, 0 = фон)
     *  - канал B: призраки неактивных сегментов (для лёгкой глубины матрицы)
     */
    redrawLcd() {
        this.lcdDirty = false;
        const ctx = this.lcdCanvas.getContext('2d');
        if (!ctx)
            return;
        const w = LCD_CANVAS_W;
        const h = LCD_CANVAS_H;
        ctx.fillStyle = 'rgb(0, 0, 0)';
        ctx.fillRect(0, 0, w, h);
        // Призрачные неактивные сегменты в канале B
        ctx.fillStyle = 'rgb(0, 0, 220)';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.font = '600 44px "JetBrains Mono", monospace';
        ctx.fillText('888888888888888888888888888', 112, 84);
        ctx.font = '600 46px "JetBrains Mono", monospace';
        ctx.fillText('888888888888888888888888888', 112, 174);
        // Активные пиксели чернил в канале G
        const msgAlpha = this.isWelcome && !this.colonOn && !this.reducedMotion ? 0.2 : 1;
        ctx.fillStyle = `rgba(0, 255, 0, ${msgAlpha})`;
        drawPixelIconEnvelope(ctx, 36, 56, 4.5);
        const soundAlpha = this.isMuted ? 0.18 : 0.95;
        ctx.fillStyle = `rgba(0, 255, 0, ${soundAlpha})`;
        drawPixelIconBell(ctx, 36, 152, 4.5);
        const textX = 114;
        const maxTextW = w - textX - 34;
        ctx.fillStyle = 'rgb(0, 255, 0)';
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        if (this.isWelcome) {
            ctx.font = '600 44px "JetBrains Mono", monospace';
            const welcome = fitText(ctx, formatWelcomeMessage(this.lang, this.contacts.length), maxTextW - 36);
            ctx.fillText(welcome, textX, 84);
            if (this.colonOn || this.reducedMotion) {
                const tw = ctx.measureText(welcome).width;
                ctx.fillRect(textX + tw + 14, 62, 22, 42);
            }
            ctx.font = '600 44px "JetBrains Mono", monospace';
            const sub = fitText(ctx, t(this.lang, 'pager.welcomeSub'), maxTextW);
            ctx.fillStyle = 'rgba(0, 255, 0, 0.88)';
            ctx.fillText(sub, textX, 174);
        }
        else {
            const contact = this.contacts[this.activeIndex] ?? this.contacts[0];
            if (!contact)
                return;
            const currentNum = String(this.activeIndex + 1).padStart(2, '0');
            const totalNum = String(this.contacts.length).padStart(2, '0');
            const { hh, mm } = formatClockParts(new Date());
            const colon = this.colonOn || this.reducedMotion ? ':' : ' ';
            ctx.font = '600 44px "JetBrains Mono", monospace';
            const line1 = `${t(this.lang, 'pager.msgPrefix')} ${currentNum}/${totalNum} · ${hh}${colon}${mm}`;
            ctx.fillText(fitText(ctx, line1, maxTextW), textX, 84);
            const line2 = this.statusFlashKey
                ? t(this.lang, this.statusFlashKey)
                : `${contact.lcdPrefix}: ${contact.displayValue}`;
            // Автоподстройка кегля второй строки, чтобы длинные адреса (EMAIL, PINTEREST, LINKEDIN) никогда не резались
            let fontSize = 46;
            ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
            const measured = ctx.measureText(line2).width;
            if (measured > maxTextW) {
                fontSize = Math.max(36, Math.floor((fontSize * maxTextW) / measured));
                ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
            }
            ctx.fillText(fitText(ctx, line2, maxTextW), textX, 174);
        }
        this.lcdTex.needsUpdate = true;
    }
    bindEvents() {
        const onCanvasTouchStart = (e) => {
            if (!this.visible)
                return;
            const touch = e.touches[0];
            if (e.touches.length !== 1 || !touch)
                return;
            const hit = this.raycastAt(touch.clientX, touch.clientY);
            if (hit.button) {
                // Изолируем касание по 3D-кнопке от глобального свайпа/pull-down в app.ts
                e.stopPropagation();
            }
        };
        const onCanvasPointerDown = (e) => {
            if (!this.visible)
                return;
            const hit = this.raycastAt(e.clientX, e.clientY);
            if (hit.button) {
                e.preventDefault();
                e.stopPropagation();
                this.activeBtnPointerId = e.pointerId;
                this.activeBtnId = hit.button;
                this.activeBtnDownX = e.clientX;
                this.activeBtnDownY = e.clientY;
                try {
                    this.canvas.setPointerCapture(e.pointerId);
                }
                catch {
                    /* ignore */
                }
                if (hit.button === 'light') {
                    this.setPointerLightHeld(true);
                }
                else if (hit.button === 'prev') {
                    this.prev();
                }
                else if (hit.button === 'next') {
                    this.next();
                }
                else if (hit.button === 'action') {
                    // Физически продавливаем зелёную кнопку на down; действие (window.open / copy) — синхронно в pointerup
                    this.audio.unlock(false);
                    this.audio.playSfx('pager-click', 0.9);
                    this.buttonPulseUntil.action = performance.now() + 90;
                }
                return;
            }
            if (hit.screen || hit.body) {
                if (e.pointerType === 'mouse') {
                    e.preventDefault();
                    e.stopPropagation();
                }
                this.isDraggingBody = true;
                this.dragPointerId = e.pointerId;
                this.dragStartX = e.clientX;
                this.dragStartY = e.clientY;
                this.dragLastX = e.clientX;
                this.dragLastY = e.clientY;
                this.dragStartedOnScreen = hit.screen;
                this.dragMoved = !hit.screen;
                this.updateCursor();
                try {
                    this.canvas.setPointerCapture(e.pointerId);
                }
                catch {
                    /* ignore */
                }
            }
        };
        const onCanvasPointerMove = (e) => {
            if (!this.visible)
                return;
            if (this.isDraggingBody && e.pointerId === this.dragPointerId) {
                const dx = e.clientX - this.dragLastX;
                const dy = e.clientY - this.dragLastY;
                this.dragLastX = e.clientX;
                this.dragLastY = e.clientY;
                if (!this.dragMoved) {
                    const totalDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
                    if (totalDist < SCREEN_CLICK_MAX_PX)
                        return;
                    this.dragMoved = true;
                    this.updateCursor();
                }
                this.dragTargetY = clamp(this.dragTargetY + dx * 0.0068, -DRAG_MAX_Y, DRAG_MAX_Y);
                this.dragTargetX = clamp(this.dragTargetX + dy * 0.0058, -DRAG_MAX_X, DRAG_MAX_X);
                return;
            }
            if (e.pointerType === 'mouse' && this.activeBtnPointerId === -1) {
                const hit = this.raycastAt(e.clientX, e.clientY);
                if (hit.button !== this.hoveredBtnId ||
                    hit.screen !== this.hoveredScreen ||
                    hit.body !== this.hoveredBody) {
                    this.hoveredBtnId = hit.button;
                    this.hoveredScreen = hit.screen;
                    this.hoveredBody = hit.body;
                    this.updateCursor();
                }
            }
        };
        const finishPointer = (e, isCancel) => {
            if (this.activeBtnPointerId === e.pointerId) {
                const btn = this.activeBtnId;
                const moveDist = Math.hypot(e.clientX - this.activeBtnDownX, e.clientY - this.activeBtnDownY);
                this.activeBtnPointerId = -1;
                this.activeBtnId = null;
                if (this.canvas.hasPointerCapture(e.pointerId)) {
                    try {
                        this.canvas.releasePointerCapture(e.pointerId);
                    }
                    catch {
                        /* ignore */
                    }
                }
                if (btn === 'light') {
                    this.setPointerLightHeld(false);
                }
                else if (btn === 'action' && !isCancel) {
                    const hit = this.raycastAt(e.clientX, e.clientY);
                    if (hit.button === 'action' || moveDist < 16) {
                        this.openCurrentContact(false);
                    }
                }
            }
            if (this.isDraggingBody && this.dragPointerId === e.pointerId) {
                const startedOnScreen = this.dragStartedOnScreen;
                const moved = this.dragMoved;
                const totalDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
                this.isDraggingBody = false;
                this.dragPointerId = -1;
                this.dragStartedOnScreen = false;
                this.dragMoved = false;
                this.dragTargetX = 0;
                this.dragTargetY = 0;
                if (this.canvas.hasPointerCapture(e.pointerId)) {
                    try {
                        this.canvas.releasePointerCapture(e.pointerId);
                    }
                    catch {
                        /* ignore */
                    }
                }
                this.updateCursor();
                // Короткий клик по стеклу LCD (< 6 px без вращения корпуса) — копируем контакт
                if (!isCancel && startedOnScreen && !moved && totalDist < SCREEN_CLICK_MAX_PX) {
                    this.copyCurrentContact();
                }
            }
        };
        const onWindowPointerUp = (e) => finishPointer(e, false);
        const onWindowPointerCancel = (e) => finishPointer(e, true);
        const onPanelPointerMove = (e) => {
            if (!this.visible || !this.canHover || this.reducedMotion || e.pointerType !== 'mouse')
                return;
            const rect = this.canvas.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0)
                return;
            const cx = rect.left + rect.width * 0.5;
            const cy = rect.top + rect.height * 0.5;
            this.pointerNormX = clamp((e.clientX - cx) / (rect.width * 0.85), -1, 1);
            this.pointerNormY = clamp((e.clientY - cy) / (rect.height * 0.95), -1, 1);
            this.pointerInside = true;
        };
        const onPointerLeaveArea = () => {
            this.pointerInside = false;
            this.hoveredBtnId = null;
            this.hoveredScreen = false;
            this.hoveredBody = false;
            this.updateCursor();
        };
        const onWindowMouseOut = (e) => {
            if (!e.relatedTarget) {
                onPointerLeaveArea();
            }
        };
        const onWindowBlur = () => {
            this.pointerInside = false;
            this.releaseAllHolds();
        };
        const onVisibilityChange = () => {
            if (document.hidden) {
                this.pointerInside = false;
                this.releaseAllHolds();
            }
            this.syncLoop();
        };
        const onContextLost = (e) => {
            e.preventDefault();
            this.stopLoop();
        };
        const onResize = () => {
            this.layoutPending = true;
            if (this.running)
                this.layout();
        };
        this.canvas.addEventListener('touchstart', onCanvasTouchStart, { passive: true });
        this.canvas.addEventListener('pointerdown', onCanvasPointerDown);
        this.canvas.addEventListener('pointermove', onCanvasPointerMove);
        this.canvas.addEventListener('webglcontextlost', onContextLost);
        this.panel.addEventListener('pointermove', onPanelPointerMove, { passive: true });
        this.panel.addEventListener('pointerleave', onPointerLeaveArea);
        document.addEventListener('pointerleave', onPointerLeaveArea);
        window.addEventListener('mouseout', onWindowMouseOut);
        window.addEventListener('pointerup', onWindowPointerUp);
        window.addEventListener('pointercancel', onWindowPointerCancel);
        window.addEventListener('blur', onWindowBlur);
        window.addEventListener('resize', onResize, { passive: true });
        document.addEventListener('visibilitychange', onVisibilityChange);
        this.cleanups.push(() => {
            this.canvas.removeEventListener('touchstart', onCanvasTouchStart);
            this.canvas.removeEventListener('pointerdown', onCanvasPointerDown);
            this.canvas.removeEventListener('pointermove', onCanvasPointerMove);
            this.canvas.removeEventListener('webglcontextlost', onContextLost);
            this.panel.removeEventListener('pointermove', onPanelPointerMove);
            this.panel.removeEventListener('pointerleave', onPointerLeaveArea);
            document.removeEventListener('pointerleave', onPointerLeaveArea);
            window.removeEventListener('mouseout', onWindowMouseOut);
            window.removeEventListener('pointerup', onWindowPointerUp);
            window.removeEventListener('pointercancel', onWindowPointerCancel);
            window.removeEventListener('blur', onWindowBlur);
            window.removeEventListener('resize', onResize);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        });
    }
    raycastAt(clientX, clientY) {
        // Живой getBoundingClientRect() (вызывается только по событиям указателя, никогда в rAF) —
        // исключает устаревший rect.left после горизонтального скролла #deck к Contact.
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0)
            return { button: null, screen: false, body: false };
        this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        this.pagerRoot.updateMatrixWorld(true);
        this.raycaster.setFromCamera(this.ndc, this.camera);
        // 1. Проверяем строго 4 кнопки (с их невидимыми хитбоксами, recursive: true) ДО экрана и корпуса
        const btnObjects = Object.values(this.buttonMeshes);
        const btnHits = this.raycaster.intersectObjects(btnObjects, true);
        const firstBtn = btnHits[0]?.object;
        if (firstBtn) {
            const id = this.hitButtonMap.get(firstBtn) ?? null;
            if (id)
                return { button: id, screen: false, body: true };
        }
        // 2. Стекло LCD-экрана (клик < 6px копирует contact.copyValue, драг вращает корпус)
        const screenHits = this.raycaster.intersectObjects(this.hitScreenMeshes, false);
        if (screenHits.length > 0) {
            return { button: null, screen: true, body: true };
        }
        // 3. Остальной корпус пейджера
        const bodyHits = this.raycaster.intersectObjects(this.hitBodyMeshes, false);
        return { button: null, screen: false, body: bodyHits.length > 0 };
    }
    updateCursor() {
        if (this.isDraggingBody && this.dragMoved) {
            this.canvas.style.cursor = 'grabbing';
            this.canvas.removeAttribute('title');
        }
        else if (this.hoveredBtnId) {
            this.canvas.style.cursor = 'pointer';
            const key = this.hoveredBtnId === 'prev'
                ? 'pager.prevAria'
                : this.hoveredBtnId === 'next'
                    ? 'pager.nextAria'
                    : this.hoveredBtnId === 'light'
                        ? 'pager.lightAria'
                        : 'pager.actionOpenAria';
            this.canvas.title = t(this.lang, key);
        }
        else if (this.hoveredScreen) {
            this.canvas.style.cursor = 'pointer';
            this.canvas.title = t(this.lang, 'pager.screenCopyAria');
        }
        else if (this.hoveredBody) {
            this.canvas.style.cursor = 'grab';
            this.canvas.removeAttribute('title');
        }
        else {
            this.canvas.style.cursor = 'default';
            this.canvas.removeAttribute('title');
        }
    }
    layout() {
        this.layoutPending = false;
        const w = Math.max(1, Math.round(this.stageWrap.clientWidth));
        const h = Math.max(1, Math.round(this.stageWrap.clientHeight));
        if (w !== this.viewW || h !== this.viewH) {
            this.viewW = w;
            this.viewH = h;
            this.renderer.setSize(w, h, false);
        }
        const aspect = w / Math.max(1, h);
        this.camera.aspect = aspect;
        // Ровное фронтальное кадрирование 3D-пейджера с запасом под повороты при осмотре
        const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
        const fitW = PW * 1.16;
        const fitH = PH * 1.3;
        const distH = fitH / (2 * Math.tan(vFovRad / 2));
        const distW = fitW / (2 * Math.tan(vFovRad / 2) * Math.max(0.5, aspect));
        this.camera.position.set(0, 0, Math.max(distH, distW, 18.2));
        this.camera.lookAt(0, 0, 0);
        this.camera.updateProjectionMatrix();
    }
    // ───────────────────────────── публичный API ─────────────────────────────
    setVisible(visible) {
        if (visible === this.visible)
            return;
        this.visible = visible;
        if (visible) {
            this.layoutPending = true;
        }
        else {
            this.pointerInside = false;
            this.releaseAllHolds();
            if (this.motionActive) {
                this.motionActive = false;
                this.onMotionChange?.(false);
            }
        }
        this.syncLoop();
    }
    setActive(active) {
        if (active === this.isActive)
            return;
        this.isActive = active;
        if (active) {
            this.startClock();
            this.startWelcome();
        }
        else {
            this.stopClock();
            this.clearTimers();
            this.releaseAllHolds();
            this.statusFlashKey = null;
            this.refreshing = false;
            this.refreshFade = 0;
        }
    }
    setTheme(isDark) {
        this.isDark = isDark;
        this.hemi.intensity = isDark ? 0.56 : 0.95;
        this.hemi.groundColor.set(isDark ? 0x101016 : 0x4a4a55);
        this.keyLight.intensity = isDark ? 1.32 : 1.68;
        // Полупрозрачный дымчатый акрил в Dark / матовый прозрачный акрил в Light
        this.acrylicMat.color.set(isDark ? 0xcad0de : 0xffffff);
        this.acrylicMat.opacity = isDark ? 0.24 : 0.3;
        this.acrylicEdgesMat.color.set(isDark ? 0xe5e9f5 : 0x20222a);
        this.acrylicEdgesMat.opacity = isDark ? 0.3 : 0.22;
        this.internalsMat.color.set(0xffffff);
        this.screwsMat.color.set(isDark ? 0xd8dce4 : 0xffffff);
        this.buttonMat.color.set(0xffffff);
        this.lcdGlassMat.opacity = isDark ? 0.14 : 0.16;
        this.applyThemedVertexColors();
        const uDark = this.lcdMat.uniforms['uDark'];
        if (uDark)
            uDark.value = isDark ? 1 : 0;
        this.faceplateDirty = true;
        this.lcdDirty = true;
    }
    setAccent(cssColor) {
        if (!cssColor || cssColor === this.accentCss)
            return;
        this.accentCss = cssColor;
        try {
            this.tmpColor.setStyle(cssColor);
            this.accent.copy(this.tmpColor);
            this.rimLight.color.copy(this.accent);
            // Деликатный отсвет --accent по кромке акрила
            this.acrylicMat.emissive.copy(this.accent).multiplyScalar(this.isDark ? 0.08 : 0.035);
        }
        catch {
            /* ignore */
        }
    }
    setTilt(x, y) {
        this.gyroX = clamp(x, -1, 1);
        this.gyroY = clamp(y, -1, 1);
        this.gyroAt = performance.now();
    }
    setLang(lang) {
        this.lang = lang;
        this.pillButtons.forEach((btn, idx) => {
            const contact = this.contacts[idx];
            if (contact)
                btn.textContent = resolveContactLabel(this.lang, contact);
        });
        this.lcdDirty = true;
    }
    prev() {
        this.buttonPulseUntil.prev = performance.now() + 125;
        this.playFeedback('nav');
        if (this.isWelcome) {
            this.dismissWelcome(0);
            return;
        }
        const nextIdx = (this.activeIndex - 1 + this.contacts.length) % this.contacts.length;
        this.switchTo(nextIdx);
    }
    next() {
        this.buttonPulseUntil.next = performance.now() + 125;
        this.playFeedback('nav');
        if (this.isWelcome) {
            this.dismissWelcome(0);
            return;
        }
        const nextIdx = (this.activeIndex + 1) % this.contacts.length;
        this.switchTo(nextIdx);
    }
    selectIndex(index, withSound = true) {
        const clamped = ((index % this.contacts.length) + this.contacts.length) % this.contacts.length;
        if (withSound)
            this.playFeedback('nav');
        if (this.isWelcome) {
            this.dismissWelcome(clamped);
            return;
        }
        this.switchTo(clamped);
    }
    /** Hold-to-light для клавиши L (строго пока зажата, без залипания). */
    setBacklightHeld(held) {
        if (held === this.lightHeldByKey)
            return;
        this.lightHeldByKey = held;
        if (held) {
            this.playFeedback('light');
            if (this.isWelcome)
                this.dismissWelcome(0);
        }
    }
    /** Зелёная кнопка / клавиша Enter — всегда открывает ссылку текущего контакта. */
    triggerAction() {
        this.buttonPulseUntil.action = performance.now() + 135;
        this.openCurrentContact(true);
    }
    /** Клик по LCD-экрану / клавиша C — всегда копирует copyValue текущего контакта. */
    copyCurrentContact() {
        this.audio.unlock(false);
        this.audio.playSfx('pager-click', 0.85);
        this.audio.playSfx('pager-beep', 0.72);
        if (this.isWelcome) {
            window.clearTimeout(this.welcomeTimer);
            this.isWelcome = false;
            this.activeIndex = 0;
            this.syncPillSelection();
        }
        const contact = this.contacts[this.activeIndex];
        if (!contact)
            return;
        this.flashStatus('pager.copied', COPIED_FLASH_MS);
        void copyToClipboard(contact.copyValue).then((ok) => {
            if (!ok && this.isActive) {
                this.flashStatus('pager.copyFailed', 1400);
            }
        });
    }
    getDrawCallCount() {
        return this.renderer.info.render.calls;
    }
    // ───────────────────────────── логика кнопок и LCD ─────────────────────────────
    setPointerLightHeld(held) {
        if (held === this.lightHeldByPointer)
            return;
        this.lightHeldByPointer = held;
        if (held) {
            this.playFeedback('light');
            if (this.isWelcome)
                this.dismissWelcome(0);
        }
    }
    releaseAllHolds() {
        this.lightHeldByPointer = false;
        this.lightHeldByKey = false;
        this.activeBtnPointerId = -1;
        this.activeBtnId = null;
        this.isDraggingBody = false;
        this.dragPointerId = -1;
        this.dragStartedOnScreen = false;
        this.dragMoved = false;
        this.dragTargetX = 0;
        this.dragTargetY = 0;
        this.updateCursor();
    }
    openCurrentContact(withClickSound) {
        this.audio.unlock(false);
        if (withClickSound) {
            this.audio.playSfx('pager-click', 0.95);
        }
        this.audio.playSfx('pager-beep', 0.88);
        if (this.isWelcome) {
            this.dismissWelcome(0);
            return;
        }
        const contact = this.contacts[this.activeIndex];
        if (!contact)
            return;
        // Синхронно внутри pointerup / keydown, чтобы не сработал popup-blocker
        window.open(contact.url, '_blank', 'noopener,noreferrer');
        this.flashStatus('pager.opening', OPENING_FLASH_MS);
    }
    startWelcome() {
        window.clearTimeout(this.welcomeTimer);
        window.clearTimeout(this.statusTimer);
        this.statusFlashKey = null;
        this.isWelcome = true;
        this.activeIndex = 0;
        this.colonOn = true;
        this.syncPillSelection();
        this.lcdDirty = true;
        this.welcomeTimer = window.setTimeout(() => {
            if (!this.isActive || !this.isWelcome)
                return;
            this.dismissWelcome(0);
        }, WELCOME_MS);
    }
    dismissWelcome(targetIndex) {
        window.clearTimeout(this.welcomeTimer);
        this.isWelcome = false;
        this.activeIndex = targetIndex;
        this.syncPillSelection();
        this.triggerPixelRefresh();
    }
    switchTo(nextIndex) {
        window.clearTimeout(this.statusTimer);
        this.statusFlashKey = null;
        this.activeIndex = nextIndex;
        this.syncPillSelection();
        this.triggerPixelRefresh();
    }
    flashStatus(key, durationMs) {
        window.clearTimeout(this.statusTimer);
        this.statusFlashKey = key;
        this.lcdDirty = true;
        this.statusTimer = window.setTimeout(() => {
            this.statusFlashKey = null;
            if (this.isActive)
                this.lcdDirty = true;
        }, durationMs);
    }
    triggerPixelRefresh() {
        window.clearTimeout(this.refreshTimer);
        this.lcdDirty = true;
        if (this.reducedMotion) {
            this.refreshing = false;
            this.refreshFade = 0;
            return;
        }
        this.refreshing = true;
        this.refreshFade = 1;
        this.refreshTimer = window.setTimeout(() => {
            this.refreshing = false;
        }, REFRESH_MS);
    }
    syncPillSelection() {
        this.pillButtons.forEach((btn, idx) => {
            const selected = !this.isWelcome && idx === this.activeIndex;
            btn.classList.toggle('is-active', selected);
            btn.setAttribute('aria-selected', String(selected));
        });
    }
    startClock() {
        this.stopClock();
        this.clockTimer = window.setInterval(() => {
            if (!this.isActive || document.hidden)
                return;
            this.colonOn = !this.colonOn;
            this.lcdDirty = true;
        }, 1000);
    }
    stopClock() {
        if (this.clockTimer !== 0) {
            window.clearInterval(this.clockTimer);
            this.clockTimer = 0;
        }
    }
    playFeedback(kind) {
        this.audio.unlock(false);
        if (kind === 'nav') {
            this.audio.playSfx('pager-click', 0.85);
            this.audio.playSfx('pager-beep', 0.56);
        }
        else {
            this.audio.playSfx('pager-click', 0.9);
            this.audio.playSfx('pager-beep', 0.38);
        }
    }
    // ───────────────────────────── цикл рендера ─────────────────────────────
    syncLoop() {
        const shouldRun = !this.disposed && this.visible && !document.hidden;
        if (shouldRun && !this.running) {
            this.running = true;
            this.lastTime = performance.now();
            this.rafId = requestAnimationFrame(this.tick);
        }
        else if (!shouldRun && this.running) {
            this.stopLoop();
        }
    }
    stopLoop() {
        this.running = false;
        if (this.rafId !== 0) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    }
    tick = (now) => {
        if (!this.running)
            return;
        const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0), 0.05);
        this.lastTime = now;
        this.elapsed += dt;
        if (this.layoutPending)
            this.layout();
        if (this.faceplateDirty)
            this.redrawFaceplate();
        if (this.lcdDirty)
            this.redrawLcd();
        // Плавный ручной поворот при перетаскивании + пружинный возврат
        const dragRate = this.isDraggingBody ? 16 : 7.2;
        this.dragRotX = damp(this.dragRotX, this.dragTargetX, dragRate, dt);
        this.dragRotY = damp(this.dragRotY, this.dragTargetY, dragRate, dt);
        // Спокойный 3D-параллакс ±5° от курсора / мягкого гироскопа, строго без крена (rotation.z = 0)
        let targetX = BASE_ROT_X + this.dragRotX;
        let targetY = BASE_ROT_Y + this.dragRotY;
        if (!this.reducedMotion) {
            const hasGyro = now - this.gyroAt < 1800;
            const px = this.pointerInside ? this.pointerNormX : hasGyro ? this.gyroX * 0.5 : 0;
            const py = this.pointerInside ? this.pointerNormY : hasGyro ? this.gyroY * 0.5 : 0;
            targetY += px * PARALLAX_MAX_Y;
            targetX += py * PARALLAX_MAX_X;
        }
        this.rotX = damp(this.rotX, targetX, 8.0, dt);
        this.rotY = damp(this.rotY, targetY, 8.0, dt);
        this.pagerRoot.rotation.set(this.rotX, this.rotY, 0);
        this.pagerRoot.position.y = 0;
        // Физика 4 физических 3D-кнопок по оси -Z (упругая пружина + честное удержание ●)
        const isLightHeld = this.lightHeldByPointer || this.lightHeldByKey;
        const ids = ['prev', 'next', 'light', 'action'];
        for (const id of ids) {
            const held = id === 'light'
                ? isLightHeld
                : (this.activeBtnId === id && this.activeBtnPointerId !== -1) || now < this.buttonPulseUntil[id];
            const target = held ? 1 : 0;
            const pos = this.buttonPos[id];
            let vel = this.buttonVel[id];
            const stiffness = held ? 460 : 320;
            const damping = held ? 32 : 21;
            vel += ((target - pos) * stiffness - vel * damping) * dt;
            const nextPos = clamp(pos + vel * dt, -0.06, 1.08);
            this.buttonPos[id] = nextPos;
            this.buttonVel[id] = vel;
            this.buttonMeshes[id].position.z = BTN_REST_Z - nextPos * BTN_PRESS_TRAVEL;
        }
        // EL-подсветка LCD (мгновенное зажигание при зажатии, мягкое ~140 мс затухание при отпускании)
        const targetBacklight = isLightHeld ? 1 : 0;
        const elRate = isLightHeld ? 28 : 19;
        this.backlightLevel = damp(this.backlightLevel, targetBacklight, elRate, dt);
        if (!isLightHeld && this.backlightLevel < 0.002)
            this.backlightLevel = 0;
        const uBacklight = this.lcdMat.uniforms['uBacklight'];
        if (uBacklight)
            uBacklight.value = this.backlightLevel;
        // Лёгкий внутренний зелёный отсвет внутри ниши защитного стекла при зажатой ●
        this.lcdGlassMat.emissiveIntensity = this.backlightLevel * 0.32;
        // Короткое 80 мс пиксельное обновление при переключении контакта
        const targetRefresh = this.refreshing ? 1 : 0;
        this.refreshFade = damp(this.refreshFade, targetRefresh, 34, dt);
        if (!this.refreshing && this.refreshFade < 0.004)
            this.refreshFade = 0;
        const uRefresh = this.lcdMat.uniforms['uRefresh'];
        if (uRefresh)
            uRefresh.value = this.refreshFade;
        const busy = this.isDraggingBody || Math.abs(this.dragRotX) > 0.02 || Math.abs(this.dragRotY) > 0.02;
        if (busy !== this.motionActive) {
            this.motionActive = busy;
            this.onMotionChange?.(busy);
        }
        this.renderer.render(this.scene, this.camera);
        this.rafId = requestAnimationFrame(this.tick);
    };
    clearTimers() {
        window.clearTimeout(this.welcomeTimer);
        window.clearTimeout(this.refreshTimer);
        window.clearTimeout(this.statusTimer);
    }
    dispose() {
        this.disposed = true;
        this.stopLoop();
        this.stopClock();
        this.clearTimers();
        this.unsubAudio();
        this.resizeObserver.disconnect();
        this.cleanups.forEach((fn) => fn());
        this.cleanups.length = 0;
        this.geometries.forEach((g) => g.dispose());
        this.materials.forEach((m) => m.dispose());
        this.faceplateTex.dispose();
        this.lcdTex.dispose();
        this.envRT.dispose();
        this.renderer.dispose();
    }
}
//# sourceMappingURL=pager3d.js.map