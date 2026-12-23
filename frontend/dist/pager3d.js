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
// Последовательность входящего «бзз-бзз»: 160 мс ON → 110 мс пауза → 160 мс ON
const BUZZ_P1_END_MS = 160;
const BUZZ_P2_START_MS = 270;
const BUZZ_P2_END_MS = 430;
const BUZZ_TOTAL_MS = 950;
const BUZZ_COOLDOWN_MS = 2200;
const LCD_CANVAS_W = 1024;
const LCD_CANVAS_H = 256;
const FACE_CANVAS_W = 1024;
const FACE_CANVAS_H = 560;
const BACK_CANVAS_W = 1024;
const BACK_CANVAS_H = 640;
// Ровная фронтальная базовая поза + еле заметное парение (±1.5°) + деликатный параллакс ±5°
const BASE_ROT_X = -0.015;
const BASE_ROT_Y = 0;
const IDLE_BREATH_X = THREE.MathUtils.degToRad(1.35);
const IDLE_BREATH_Y = THREE.MathUtils.degToRad(1.5);
const IDLE_FLOAT_Y = 0.018;
const PARALLAX_MAX_Y = THREE.MathUtils.degToRad(5);
const PARALLAX_MAX_X = THREE.MathUtils.degToRad(4.5);
const DRAG_MAX_X = THREE.MathUtils.degToRad(30);
const DRAG_SENS_Y = 0.0082;
const DRAG_SENS_X = 0.0056;
const FLIP_THRESHOLD_RAD = THREE.MathUtils.degToRad(115);
/**
 * Настоящая матрица QR-кода (Version 3, 29×29, ECC Level Q) для https://youtu.be/dQw4w9WgXcQ.
 * Сгенерирована и проверена декодером (zbarimg → https://youtu.be/dQw4w9WgXcQ).
 */
const RICKROLL_QR_MATRIX = [
    '11111110010011110000101111111',
    '10000010100100111110001000001',
    '10111010111001100010001011101',
    '10111010011100010100101011101',
    '10111010001011000111001011101',
    '10000010001101000001101000001',
    '11111110101010101010101111111',
    '00000000001111001111000000000',
    '01110110000000111000000000110',
    '10101001100010110011101011001',
    '11110111000111011110101010110',
    '10010001101111100001000100001',
    '10000111100101111101010101011',
    '00001100110100010011001101101',
    '11110010100101000111100111011',
    '01010100111010100110000011001',
    '01111110111011011111010011011',
    '01100101001101001001111101000',
    '10110111101100111000101011000',
    '00011100100110000111011001100',
    '01100110111111101101111110110',
    '00000000110001101011100011011',
    '11111110001101000101101010100',
    '10000010100011011010100010011',
    '10111010001111110010111111100',
    '10111010111101101011000011110',
    '10111010110001111110100100101',
    '10000010100111101010100010010',
    '11111110000011010011111101010',
];
// ── параметры тканевых брелоков (jet tags) на боковом металлическом кольце ──
const TAG_LENGTH = 7.15; // реальный 12–13 см jet tag, заметно свисает ниже корпуса пейджера
const TAG_WIDTH = 1.56; // пропорция ~1:4.58 (+30% по ширине, +36% по длине)
const TAG_THICKNESS = 0.115; // плотная вышитая тесьма (~0.016 от длины)
const TAG_CORNER_RADIUS = TAG_WIDTH * 0.22; // скругление всех 4 углов срезает белые уголки фото
const TAG_GROMMET_TOP_OFFSET = TAG_LENGTH * 0.046; // центр металлического люверса совпадает с отверстием на фото
const TAG_UV_INSET_X = 0.05; // 5% ужатие UV от левого/правого края текстуры (4–6%)
const TAG_UV_INSET_Y = 0.028; // 2.8% ужатие UV от верхнего/нижнего края текстуры (2.5–3.5%)
const TAG_BODY_V_SEGS = 6; // 6 вертикальных сегментов для живого изгиба ткани
const TAG_CORNER_SEGS = 5; // плавная дуга скругления верхних/нижних углов
// Адаптивный множитель яркости ткани по теме (убирает пересвет/выбеленность рядом с корпусом)
const TAG_FACE_ALBEDO_DARK = 0x989794;
const TAG_FACE_ALBEDO_LIGHT = 0xd6d3cd;
// Ограничители коллизий лент между собой и с правым торцом акрилового корпуса
const TAG_BODY_WALL_ROT_Z_BLACK = 0.035;
const TAG_BODY_WALL_ROT_Z_PINK = 0.06;
const TAG_MAX_OUTWARD_ROT_Z_BLACK = 0.44;
const TAG_MAX_OUTWARD_ROT_Z_PINK = 0.50;
const TAG_DEPTH_OVERLAP_Z = 0.34;
const TAG_MIN_DEPTH_GAP_X = 0.048; // минимальный угловой зазор по глубине при перекрытии
const TAG_COLLISION_RESTITUTION = 0.3; // мягкий неупругий обмен скоростью плотной ткани
const TAG_CLOSE_MAX_TWIST_Y = THREE.MathUtils.degToRad(16); // ±16° пока ленты рядом, чтобы ребро не протыкало соседку
const TAG_FREE_MAX_TWIST_Y = THREE.MathUtils.degToRad(38); // естественное подкручивание без переворота на 180° на месте
// ── физически честная 90°-цепочка крепления: ушко (XZ) → большое кольцо (XY) → звено (YZ) → люверсы (XY) ──
const LUG_Y = 2.18;
const LUG_Z = -0.06;
const LUG_ROOT_X = PW / 2 - 0.12; // 5.18 — встык с правым акриловым торцом (PW/2 = 5.30)
const LUG_HOLE_OFFSET_X = 0.4; // центр вертикального отверстия x = 5.58 (вне акрила)
const LUG_HOLE_RADIUS = 0.145;
const BIG_RING_R = 0.56;
const BIG_RING_TUBE = 0.056;
const BIG_RING_CY = -0.08;
const BIG_RING_CX = Math.sqrt(BIG_RING_R * BIG_RING_R - BIG_RING_CY * BIG_RING_CY);
const JUMP_RING_X = 0.64; // точка сцепления на нижней дуге большого кольца
const JUMP_RING_R = 0.46; // > TAG_GROMMET_TOP_OFFSET (0.329) — ткань не задевает ни звено, ни большое кольцо
const JUMP_RING_TUBE = 0.044;
const BIG_RING_BOT_Y_AT_JUMP = BIG_RING_CY - Math.sqrt(BIG_RING_R * BIG_RING_R - (JUMP_RING_X - BIG_RING_CX) * (JUMP_RING_X - BIG_RING_CX));
// Верхняя внутренняя дуга звена YZ плотно сцеплена с нижней горизонтальной дугой большого кольца XY
const JUMP_RING_CY = BIG_RING_BOT_Y_AT_JUMP + BIG_RING_TUBE + JUMP_RING_TUBE - JUMP_RING_R;
const TAG_LAYER_Z = 0.21; // слои брелоков ±0.21 (зазор 0.42 ≈ 3.65× толщины ленты)
// Точная высота нижней дуги звена YZ в плоскостях Z = ±0.21 — центры люверсов и пивоты обоих брелоков
const TAG_PIVOT_Y = JUMP_RING_CY - Math.sqrt(JUMP_RING_R * JUMP_RING_R - TAG_LAYER_Z * TAG_LAYER_Z);
const JET_TAG_CONFIGS = [
    {
        id: 'black',
        frontUrl: '../assets/pager/black-front.webp',
        backUrl: '../assets/pager/black-back.webp',
        edgeColorDark: 0x121215,
        edgeColorLight: 0x19191d,
        fallbackFaceColor: 0x202126,
        // Передний слой (+Z = +0.21) строго на нижней дуге перпендикулярного звена YZ
        pivotPos: [JUMP_RING_X, TAG_PIVOT_Y, TAG_LAYER_Z],
        // Отрицательный rotX слегка подаёт свисающий конец вперёд (+Z)
        restRotX: -0.036,
        restRotY: 0.08,
        restRotZ: 0.09,
        minWallRotZ: TAG_BODY_WALL_ROT_Z_BLACK,
        maxOutRotZ: TAG_MAX_OUTWARD_ROT_Z_BLACK,
        staticCurlZ: 0.042,
        stiffZ: 22,
        dampZ: 2.55,
        stiffX: 27,
        dampX: 3.1,
        stiffY: 13.5,
        dampY: 2.05,
        inertiaScale: 1.0,
    },
    {
        id: 'pink',
        frontUrl: '../assets/pager/pink-front.webp',
        backUrl: '../assets/pager/pink-back.webp',
        edgeColorDark: 0x8a716f,
        edgeColorLight: 0xb19592,
        fallbackFaceColor: 0xa48d8a,
        // Задний слой (-Z = -0.21) строго на нижней дуге звена YZ + веерное разведение по rotZ
        pivotPos: [JUMP_RING_X, TAG_PIVOT_Y, -TAG_LAYER_Z],
        // Положительный rotX слегка уводит свисающий конец назад (-Z)
        restRotX: 0.04,
        restRotY: -0.1,
        restRotZ: 0.3,
        minWallRotZ: TAG_BODY_WALL_ROT_Z_PINK,
        maxOutRotZ: TAG_MAX_OUTWARD_ROT_Z_PINK,
        staticCurlZ: -0.046,
        stiffZ: 27,
        dampZ: 2.2,
        stiffX: 31,
        dampX: 2.75,
        stiffY: 16,
        dampY: 1.85,
        inertiaScale: 1.16,
    },
];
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
function wrapAnglePi(a) {
    let x = (a + Math.PI) % (Math.PI * 2);
    if (x < 0)
        x += Math.PI * 2;
    return x - Math.PI;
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
/**
 * Геометрия тканевого брелока со скруглёнными углами, 6 вертикальными сегментами
 * для живого изгиба ткани, UV-ужатием от краёв и 3 группами материалов:
 *  - group 0: лицевая сторона (+Z)
 *  - group 1: оборотная сторона (-Z, не отзеркалена при повороте на 180° вокруг Y)
 *  - group 2: замкнутый боковой торец вышитой окантовки
 */
function buildJetTagGeometry(w, h, thickness, cornerRadius, grommetTopOffset, bodyVSegs, cornerSegs, uvInsetX, uvInsetY) {
    const hw = w * 0.5;
    const ht = thickness * 0.5;
    const yTop = grommetTopOffset;
    const yBot = grommetTopOffset - h;
    const cr = Math.min(cornerRadius, hw * 0.92, h * 0.18);
    // Горизонтальные срезы снизу вверх по точному контуру скруглённого прямоугольника
    const rows = [];
    for (let i = 0; i <= cornerSegs; i++) {
        const a = (i / cornerSegs) * (Math.PI * 0.5);
        rows.push({
            y: yBot + cr * (1 - Math.cos(a)),
            halfW: hw - cr + cr * Math.sin(a),
        });
    }
    const midStart = yBot + cr;
    const midEnd = yTop - cr;
    for (let i = 1; i < bodyVSegs; i++) {
        const t = i / bodyVSegs;
        rows.push({
            y: midStart + t * (midEnd - midStart),
            halfW: hw,
        });
    }
    for (let i = 0; i <= cornerSegs; i++) {
        const a = (i / cornerSegs) * (Math.PI * 0.5);
        rows.push({
            y: midEnd + cr * Math.sin(a),
            halfW: hw - cr + cr * Math.cos(a),
        });
    }
    const pos = [];
    const nor = [];
    const uvs = [];
    const pushVert = (x, y, z, nx, ny, nz, u, v) => {
        pos.push(x, y, z);
        nor.push(nx, ny, nz);
        uvs.push(u, v);
    };
    const mapFrontU = (x) => uvInsetX + ((x + hw) / w) * (1 - 2 * uvInsetX);
    const mapBackU = (x) => uvInsetX + (1 - (x + hw) / w) * (1 - 2 * uvInsetX);
    const mapV = (y) => uvInsetY + ((y - yBot) / h) * (1 - 2 * uvInsetY);
    // ── Group 0: лицевая грань (+Z) ──
    const frontStart = 0;
    for (let j = 0; j < rows.length - 1; j++) {
        const r0 = rows[j];
        const r1 = rows[j + 1];
        if (!r0 || !r1)
            continue;
        const xs0 = [-r0.halfW, 0, r0.halfW];
        const xs1 = [-r1.halfW, 0, r1.halfW];
        for (let c = 0; c < 2; c++) {
            const x00 = xs0[c] ?? 0;
            const x10 = xs0[c + 1] ?? 0;
            const x01 = xs1[c] ?? 0;
            const x11 = xs1[c + 1] ?? 0;
            const v0 = mapV(r0.y);
            const v1 = mapV(r1.y);
            pushVert(x00, r0.y, ht, 0, 0, 1, mapFrontU(x00), v0);
            pushVert(x10, r0.y, ht, 0, 0, 1, mapFrontU(x10), v0);
            pushVert(x11, r1.y, ht, 0, 0, 1, mapFrontU(x11), v1);
            pushVert(x00, r0.y, ht, 0, 0, 1, mapFrontU(x00), v0);
            pushVert(x11, r1.y, ht, 0, 0, 1, mapFrontU(x11), v1);
            pushVert(x01, r1.y, ht, 0, 0, 1, mapFrontU(x01), v1);
        }
    }
    const frontCount = pos.length / 3 - frontStart;
    // ── Group 1: оборотная грань (-Z) ──
    const backStart = pos.length / 3;
    for (let j = 0; j < rows.length - 1; j++) {
        const r0 = rows[j];
        const r1 = rows[j + 1];
        if (!r0 || !r1)
            continue;
        const xs0 = [-r0.halfW, 0, r0.halfW];
        const xs1 = [-r1.halfW, 0, r1.halfW];
        for (let c = 0; c < 2; c++) {
            const x00 = xs0[c] ?? 0;
            const x10 = xs0[c + 1] ?? 0;
            const x01 = xs1[c] ?? 0;
            const x11 = xs1[c + 1] ?? 0;
            const v0 = mapV(r0.y);
            const v1 = mapV(r1.y);
            pushVert(x00, r0.y, -ht, 0, 0, -1, mapBackU(x00), v0);
            pushVert(x11, r1.y, -ht, 0, 0, -1, mapBackU(x11), v1);
            pushVert(x10, r0.y, -ht, 0, 0, -1, mapBackU(x10), v0);
            pushVert(x00, r0.y, -ht, 0, 0, -1, mapBackU(x00), v0);
            pushVert(x01, r1.y, -ht, 0, 0, -1, mapBackU(x01), v1);
            pushVert(x11, r1.y, -ht, 0, 0, -1, mapBackU(x11), v1);
        }
    }
    const backCount = pos.length / 3 - backStart;
    // ── Group 2: боковой торец вышитой окантовки (замкнутый CCW периметр) ──
    const edgeStart = pos.length / 3;
    const perim = [];
    const firstRow = rows[0];
    const lastRow = rows[rows.length - 1];
    if (firstRow && lastRow) {
        perim.push({ x: -firstRow.halfW, y: firstRow.y });
        perim.push({ x: firstRow.halfW, y: firstRow.y });
        for (let j = 1; j < rows.length; j++) {
            const r = rows[j];
            if (r)
                perim.push({ x: r.halfW, y: r.y });
        }
        perim.push({ x: -lastRow.halfW, y: lastRow.y });
        for (let j = rows.length - 2; j >= 0; j--) {
            const r = rows[j];
            if (r)
                perim.push({ x: -r.halfW, y: r.y });
        }
    }
    let totalPerimLen = 0;
    for (let i = 0; i < perim.length - 1; i++) {
        const p0 = perim[i];
        const p1 = perim[i + 1];
        if (p0 && p1)
            totalPerimLen += Math.hypot(p1.x - p0.x, p1.y - p0.y);
    }
    const invPerim = totalPerimLen > 1e-6 ? 1 / totalPerimLen : 1;
    let accum = 0;
    for (let i = 0; i < perim.length - 1; i++) {
        const p0 = perim[i];
        const p1 = perim[i + 1];
        if (!p0 || !p1)
            continue;
        const dx = p1.x - p0.x;
        const dy = p1.y - p0.y;
        const segLen = Math.hypot(dx, dy);
        if (segLen < 1e-6)
            continue;
        const enx = dy / segLen;
        const eny = -dx / segLen;
        const u0 = accum * invPerim * 10;
        const u1 = (accum + segLen) * invPerim * 10;
        accum += segLen;
        pushVert(p0.x, p0.y, ht, enx, eny, 0, u0, 1);
        pushVert(p0.x, p0.y, -ht, enx, eny, 0, u0, 0);
        pushVert(p1.x, p1.y, -ht, enx, eny, 0, u1, 0);
        pushVert(p0.x, p0.y, ht, enx, eny, 0, u0, 1);
        pushVert(p1.x, p1.y, -ht, enx, eny, 0, u1, 0);
        pushVert(p1.x, p1.y, ht, enx, eny, 0, u1, 1);
    }
    const edgeCount = pos.length / 3 - edgeStart;
    const posArr = new Float32Array(pos);
    const restPos = new Float32Array(pos);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uvs), 2));
    geo.addGroup(frontStart, frontCount, 0);
    geo.addGroup(backStart, backCount, 1);
    geo.addGroup(edgeStart, edgeCount, 2);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return { geo, restPos };
}
/** Процедурная микрофактура плотной вышивки/плетения (bumpMap + roughnessMap) на крохотном offscreen canvas. */
function createFabricMicroTextures(anisotropy) {
    const size = 128;
    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');
    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = size;
    roughCanvas.height = size;
    const rCtx = roughCanvas.getContext('2d');
    if (bCtx && rCtx) {
        const bImg = bCtx.createImageData(size, size);
        const rImg = rCtx.createImageData(size, size);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const twill = Math.sin(((x + y * 2) / size) * Math.PI * 32) * 0.5 + 0.5;
                const weft = Math.sin((y / size) * Math.PI * 48) * 0.5 + 0.5;
                const warp = Math.sin((x / size) * Math.PI * 48) * 0.5 + 0.5;
                const hash = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
                const grain = hash - Math.floor(hash);
                const weave = clamp(twill * 0.52 + weft * 0.22 + warp * 0.16 + grain * 0.1, 0, 1);
                const bByte = Math.round(weave * 255);
                // При material.roughness = 0.96 даёт плотный матовый текстиль в диапазоне ~0.86–0.92
                const rByte = Math.round(226 + (1 - weave) * 18);
                const idx = (y * size + x) * 4;
                bImg.data[idx] = bByte;
                bImg.data[idx + 1] = bByte;
                bImg.data[idx + 2] = bByte;
                bImg.data[idx + 3] = 255;
                rImg.data[idx] = rByte;
                rImg.data[idx + 1] = rByte;
                rImg.data[idx + 2] = rByte;
                rImg.data[idx + 3] = 255;
            }
        }
        bCtx.putImageData(bImg, 0, 0);
        rCtx.putImageData(rImg, 0, 0);
    }
    const setup = (canvas) => {
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.NoColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 13);
        tex.anisotropy = anisotropy;
        return tex;
    };
    return {
        bumpMap: setup(bumpCanvas),
        roughnessMap: setup(roughCanvas),
    };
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
 * Бюджет рендера: 21 draw calls (≤ 22 с двумя тканевыми брелоками и люверсами),
 * 0 shadowMap, 0 MeshPhysicalMaterial, 0 draw calls и полная остановка rAF
 * вне вкладки Contact или при скрытой вкладке браузера.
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
    // Иерархия вращения: внешний pagerPivot (экранный pitch X + roll Z + позиция) → внутренний pagerRoot (чистый yaw Y)
    pagerPivot = new THREE.Group();
    pagerRoot = new THREE.Group();
    geometries = [];
    materials = [];
    extraTextures = [];
    internalsMat;
    faceplateMat;
    backplateMat;
    screwsMat;
    buttonMat;
    lcdMat;
    lcdGlassMat;
    acrylicMat;
    acrylicEdgesMat;
    ledMat;
    hitboxMat;
    lanyardRingPivot = new THREE.Group();
    jetTags = [];
    tagTexturesRequested = false;
    faceplateCanvas;
    faceplateTex;
    backplateCanvas;
    backplateTex;
    lcdCanvas;
    lcdTex;
    hitBodyMeshes = [];
    hitScreenMeshes = [];
    hitBackMeshes = [];
    hitTagMeshes = [];
    hitTagMap = new Map();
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
    backplateDirty = true;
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
    prevRotX = BASE_ROT_X;
    prevRotY = BASE_ROT_Y;
    ringSwingZ = 0;
    ringVelZ = 0;
    ringSwingX = 0;
    ringVelX = 0;
    // Входящий вызов «бзз-бзз»
    buzzStartMs = -1e9;
    lastBuzzAtMs = -1e9;
    buzzPulse2Kicked = false;
    ledGlow = 0.08;
    // Адаптивный onset-детектор ритм-секции (кик/снейр) + короткая физическая пружина отдачи
    rawBass = 0;
    rawHigh = 0;
    rawPulse = 0;
    fastBass = 0;
    avgBass = 0;
    prevHigh = 0;
    avgHigh = 0;
    lastBeatMs = -1e9;
    beatSign = 1;
    beatRecoilPos = 0;
    beatRecoilVel = 0;
    beatRollPos = 0;
    beatRollVel = 0;
    dragRotX = 0;
    dragRotY = 0;
    dragTargetX = 0;
    dragTargetY = 0;
    isFlippedBack = false;
    flipRestY = 0;
    camCurrentX = 0;
    camNarrowShift = 0;
    camBaseY = -1.48;
    camDist = 22.0;
    dragPointerId = -1;
    dragStartX = 0;
    dragStartY = 0;
    dragLastX = 0;
    dragLastY = 0;
    dragStartedOnScreen = false;
    dragStartedOnBack = false;
    dragMoved = false;
    isDraggingBody = false;
    activeBtnPointerId = -1;
    activeBtnId = null;
    activeBtnDownX = 0;
    activeBtnDownY = 0;
    hoveredBtnId = null;
    hoveredScreen = false;
    hoveredBack = false;
    hoveredBody = false;
    hoveredTagIndex = null;
    lastHoverMoveX = 0;
    lastHoverMoveY = 0;
    lastHoverMoveMs = 0;
    hasLastHoverMove = false;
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
        // ── Renderer 1-в-1 в стандарте cassette3d.ts (MSAA + чёткий pixelRatio до 2.0 на мобилках и десктопе) ──
        this.renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance',
        });
        this.renderer.shadowMap.enabled = false;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.NeutralToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        const maxAniso = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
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
        // ── Текстуры (обновляются строго по событию; mipmaps + anisotropy для чёткого текста на мобилках) ──
        this.faceplateCanvas = document.createElement('canvas');
        this.faceplateCanvas.width = FACE_CANVAS_W;
        this.faceplateCanvas.height = FACE_CANVAS_H;
        this.faceplateTex = new THREE.CanvasTexture(this.faceplateCanvas);
        this.faceplateTex.colorSpace = THREE.SRGBColorSpace;
        this.faceplateTex.generateMipmaps = true;
        this.faceplateTex.minFilter = THREE.LinearMipmapLinearFilter;
        this.faceplateTex.magFilter = THREE.LinearFilter;
        this.faceplateTex.anisotropy = maxAniso;
        this.backplateCanvas = document.createElement('canvas');
        this.backplateCanvas.width = BACK_CANVAS_W;
        this.backplateCanvas.height = BACK_CANVAS_H;
        this.backplateTex = new THREE.CanvasTexture(this.backplateCanvas);
        this.backplateTex.colorSpace = THREE.SRGBColorSpace;
        this.backplateTex.generateMipmaps = true;
        this.backplateTex.minFilter = THREE.LinearMipmapLinearFilter;
        this.backplateTex.magFilter = THREE.LinearFilter;
        this.backplateTex.anisotropy = maxAniso;
        this.lcdCanvas = document.createElement('canvas');
        this.lcdCanvas.width = LCD_CANVAS_W;
        this.lcdCanvas.height = LCD_CANVAS_H;
        this.lcdTex = new THREE.CanvasTexture(this.lcdCanvas);
        this.lcdTex.colorSpace = THREE.NoColorSpace;
        this.lcdTex.generateMipmaps = true;
        this.lcdTex.minFilter = THREE.LinearMipmapLinearFilter;
        this.lcdTex.magFilter = THREE.LinearFilter;
        this.lcdTex.anisotropy = maxAniso;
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
        // Тыльная крышка: чистый матовый пластик (roughness 0.84, metalness 0 — мягкий свет и ноль бликов на QR)
        this.backplateMat = new THREE.MeshStandardMaterial({
            map: this.backplateTex,
            roughness: 0.84,
            metalness: 0,
            envMapIntensity: 0.18,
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
            opacity: 0.28,
            depthWrite: false,
        });
        this.ledMat = new THREE.MeshStandardMaterial({
            color: 0x3b0b0e,
            emissive: new THREE.Color(0xff2922),
            emissiveIntensity: 0.08,
            roughness: 0.16,
            metalness: 0.1,
            envMapIntensity: 1.2,
        });
        // Невидимый материал хитбоксов кнопок: 0 draw calls (Three.js не рисует material.visible=false), но Raycaster ловит
        this.hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
        this.materials.push(this.internalsMat, this.faceplateMat, this.backplateMat, this.screwsMat, this.buttonMat, this.lcdMat, this.lcdGlassMat, this.acrylicMat, this.acrylicEdgesMat, this.ledMat, this.hitboxMat);
        // ── Сборка 3D-геометрии (22 draw calls) ──
        this.buttonMeshes = this.buildPagerModel();
        this.pagerPivot.rotation.set(this.rotX, 0, 0);
        this.pagerRoot.rotation.set(0, this.rotY, 0);
        this.pagerPivot.add(this.pagerRoot);
        this.scene.add(this.pagerPivot);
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
            this.backplateDirty = true;
            this.lcdDirty = true;
        });
        this.syncPillSelection();
        this.redrawFaceplate();
        this.redrawBackplate();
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
        intParts.push({ geo: coreBack, dark: 0x1a1c22, light: 0xd1cbc0 });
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
        intParts.push({ geo: coreFront, dark: 0x12141a, light: 0x22252d });
        // Боковые ребристые насечки на левом и правом торцах ядра (видны сквозь полупрозрачный акрил!)
        for (const side of [-1, 1]) {
            for (let i = -3; i <= 3; i++) {
                const rib = new THREE.BoxGeometry(0.11, 0.14, 0.72);
                rib.translate(side * (CORE_W / 2 + 0.03), i * 0.42, -0.08);
                intParts.push({ geo: rib, dark: 0x2a2e38, light: 0xb5aea0 });
            }
        }
        // Тонкий технологический стык половинок корпуса по периметру торца
        const seamTop = new THREE.BoxGeometry(CORE_W - 0.6, 0.05, 0.06);
        seamTop.translate(0, CORE_H / 2 + 0.02, -0.08);
        const seamBot = new THREE.BoxGeometry(CORE_W - 0.6, 0.05, 0.06);
        seamBot.translate(0, -CORE_H / 2 - 0.02, -0.08);
        intParts.push({ geo: seamTop, dark: 0x303440, light: 0xa8a194 }, { geo: seamBot, dark: 0x303440, light: 0xa8a194 });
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
            intParts.push({ geo: collar, dark: 0x0b0c10, light: 0xa8a194 });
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
        // 4. 4 настоящих 3D-винта «+» + металлическая проушина под шнурок + оправа LED (1 draw call!)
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
        // Горизонтальная проушина (ушко в плоскости XZ, вертикальное отверстие вдоль оси Y) встык с правым торцом
        const lugShape = new THREE.Shape();
        lugShape.moveTo(0, -0.32);
        lugShape.lineTo(LUG_HOLE_OFFSET_X - 0.04, -0.28);
        lugShape.absarc(LUG_HOLE_OFFSET_X, 0, 0.28, -Math.PI / 2, Math.PI / 2, false);
        lugShape.lineTo(0, 0.32);
        lugShape.closePath();
        const lugHole = new THREE.Path();
        lugHole.absarc(LUG_HOLE_OFFSET_X, 0, LUG_HOLE_RADIUS, 0, Math.PI * 2, true);
        lugShape.holes.push(lugHole);
        const lugDepthY = 0.22;
        const lugGeo = new THREE.ExtrudeGeometry(lugShape, {
            depth: lugDepthY,
            bevelEnabled: !this.isMobile,
            bevelThickness: 0.024,
            bevelSize: 0.022,
            bevelSegments: 1,
            curveSegments: 14,
        });
        lugGeo.translate(0, 0, -lugDepthY * 0.5);
        lugGeo.rotateX(Math.PI / 2);
        lugGeo.translate(LUG_ROOT_X, LUG_Y, LUG_Z);
        screwParts.push({ geo: lugGeo, color: 0xc4c8d0 });
        // Тонкая металлическая оправа микро-LED в левом верхнем углу лицевой панели
        const ledX = -4.22;
        const ledY = 2.06;
        const ledCollar = new THREE.CylinderGeometry(0.135, 0.145, 0.055, this.isMobile ? 12 : 20);
        ledCollar.rotateX(Math.PI / 2);
        ledCollar.translate(ledX, ledY, FACE_Z + 0.02);
        screwParts.push({ geo: ledCollar, color: 0xbec2ca });
        const screwsGeo = mergeColored(screwParts);
        this.geometries.push(screwsGeo);
        const screwsMesh = new THREE.Mesh(screwsGeo, this.screwsMat);
        screwsMesh.renderOrder = 4;
        screwsMesh.matrixAutoUpdate = false;
        screwsMesh.updateMatrix();
        this.pagerRoot.add(screwsMesh);
        // 4b. Большое кольцо (плоскость XY, левая дуга проходит строго сквозь вертикальное отверстие ушка)
        //     + перпендикулярное соединительное звено (плоскость YZ, нижняя дуга проходит сквозь оба люверса) — 1 draw call
        this.lanyardRingPivot.position.set(LUG_ROOT_X + LUG_HOLE_OFFSET_X, LUG_Y, LUG_Z);
        const bigRingGeo = new THREE.TorusGeometry(BIG_RING_R, BIG_RING_TUBE, this.isMobile ? 10 : 14, this.isMobile ? 24 : 34);
        bigRingGeo.translate(BIG_RING_CX, BIG_RING_CY, 0);
        const jumpRingGeo = new THREE.TorusGeometry(JUMP_RING_R, JUMP_RING_TUBE, this.isMobile ? 10 : 12, this.isMobile ? 22 : 30);
        jumpRingGeo.rotateY(Math.PI / 2);
        jumpRingGeo.translate(JUMP_RING_X, JUMP_RING_CY, 0);
        const ringColoredGeo = mergeColored([
            { geo: bigRingGeo, color: 0xd4d8e0 },
            { geo: jumpRingGeo, color: 0xcbd0da },
        ]);
        this.geometries.push(ringColoredGeo);
        const lanyardRingMesh = new THREE.Mesh(ringColoredGeo, this.screwsMat);
        lanyardRingMesh.renderOrder = 4;
        lanyardRingMesh.matrixAutoUpdate = false;
        lanyardRingMesh.updateMatrix();
        this.lanyardRingPivot.add(lanyardRingMesh);
        this.pagerRoot.add(this.lanyardRingPivot);
        // 4b-tags. Два тканевых брелока (jet tags) с металлическими люверсами на боковом кольце (+8 draw calls)
        this.buildJetTags();
        // 4c. Физическая выпуклая микро-линза LED-диода (+1 draw call — всего 13 draw calls ≤ 15!)
        const ledLensGeo = new THREE.SphereGeometry(0.095, this.isMobile ? 10 : 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56);
        ledLensGeo.rotateX(Math.PI / 2);
        ledLensGeo.translate(ledX, ledY, FACE_Z + 0.035);
        this.geometries.push(ledLensGeo);
        const ledLensMesh = new THREE.Mesh(ledLensGeo, this.ledMat);
        ledLensMesh.renderOrder = 5;
        ledLensMesh.matrixAutoUpdate = false;
        ledLensMesh.updateMatrix();
        this.pagerRoot.add(ledLensMesh);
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
                { geo: cap, dark: 0x282b34, light: 0xe6e0d5 },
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
            depth: 0.12,
            bevelEnabled: false,
            curveSegments: segs,
        });
        acrylicBack.translate(0, 0, -0.9);
        const acrylicGeo = mergePlain([acrylicFrame, acrylicBack]);
        this.geometries.push(acrylicGeo);
        const acrylicShellMesh = new THREE.Mesh(acrylicGeo, this.acrylicMat);
        acrylicShellMesh.renderOrder = 7;
        acrylicShellMesh.matrixAutoUpdate = false;
        acrylicShellMesh.updateMatrix();
        this.pagerRoot.add(acrylicShellMesh);
        this.hitBodyMeshes.push(acrylicShellMesh);
        // 10b. Задняя крышка в стиле aDelete с батарейным отсеком и рабочим QR-кодом (+1 draw call)
        // Поворот на π вокруг Y разворачивает нормаль строго наружу (-Z) и даёт незеркальную UV при развороте на 180°
        const backplateShape = roundedRectShape(CORE_W - 0.18, CORE_H - 0.18, 0.34);
        const backplateGeo = new THREE.ShapeGeometry(backplateShape, segs);
        normalizeUVs(backplateGeo);
        backplateGeo.rotateY(Math.PI);
        backplateGeo.translate(0, 0, -0.925);
        this.geometries.push(backplateGeo);
        const backplateMesh = new THREE.Mesh(backplateGeo, this.backplateMat);
        backplateMesh.renderOrder = 2;
        backplateMesh.matrixAutoUpdate = false;
        backplateMesh.updateMatrix();
        this.pagerRoot.add(backplateMesh);
        this.hitBackMeshes.push(backplateMesh);
        this.hitBodyMeshes.push(backplateMesh);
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
    buildJetTags() {
        const anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
        const { bumpMap, roughnessMap } = createFabricMicroTextures(anisotropy);
        bumpMap.generateMipmaps = true;
        bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
        bumpMap.magFilter = THREE.LinearFilter;
        roughnessMap.generateMipmaps = true;
        roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
        roughnessMap.magFilter = THREE.LinearFilter;
        this.extraTextures.push(bumpMap, roughnessMap);
        // Общая геометрия металлического люверса (+18% пропорционально укрупнённым лентам)
        const grommetSegs = this.isMobile ? 12 : 20;
        const grommetHalfZ = TAG_THICKNESS * 0.5 + 0.01;
        const gFront = new THREE.TorusGeometry(0.172, 0.052, this.isMobile ? 8 : 12, grommetSegs);
        gFront.translate(0, 0, grommetHalfZ);
        const gBack = new THREE.TorusGeometry(0.172, 0.052, this.isMobile ? 8 : 12, grommetSegs);
        gBack.translate(0, 0, -grommetHalfZ);
        const gHole = new THREE.CylinderGeometry(0.124, 0.124, TAG_THICKNESS + 0.024, grommetSegs, 1, false);
        gHole.rotateX(Math.PI / 2);
        const sharedGrommetGeo = mergeColored([
            { geo: gFront, color: 0xd4d8e0 },
            { geo: gBack, color: 0xd4d8e0 },
            { geo: gHole, color: 0x15171c },
        ]);
        this.geometries.push(sharedGrommetGeo);
        JET_TAG_CONFIGS.forEach((cfg, idx) => {
            const pivot = new THREE.Group();
            pivot.position.set(cfg.pivotPos[0], cfg.pivotPos[1], cfg.pivotPos[2]);
            pivot.rotation.set(cfg.restRotX, cfg.restRotY, cfg.restRotZ);
            const { geo: ribbonGeo, restPos } = buildJetTagGeometry(TAG_WIDTH, TAG_LENGTH, TAG_THICKNESS, TAG_CORNER_RADIUS, TAG_GROMMET_TOP_OFFSET, TAG_BODY_V_SEGS, TAG_CORNER_SEGS, TAG_UV_INSET_X, TAG_UV_INSET_Y);
            this.geometries.push(ribbonGeo);
            const frontMat = new THREE.MeshStandardMaterial({
                color: cfg.fallbackFaceColor,
                roughness: 0.95,
                metalness: 0,
                bumpMap,
                bumpScale: 0.028,
                roughnessMap,
                envMapIntensity: 0.24,
            });
            const backMat = new THREE.MeshStandardMaterial({
                color: cfg.fallbackFaceColor,
                roughness: 0.95,
                metalness: 0,
                bumpMap,
                bumpScale: 0.028,
                roughnessMap,
                envMapIntensity: 0.24,
            });
            const edgeMat = new THREE.MeshStandardMaterial({
                color: this.isDark ? cfg.edgeColorDark : cfg.edgeColorLight,
                roughness: 0.95,
                metalness: 0,
                bumpMap,
                bumpScale: 0.022,
                roughnessMap,
                envMapIntensity: 0.22,
            });
            this.materials.push(frontMat, backMat, edgeMat);
            const ribbonMesh = new THREE.Mesh(ribbonGeo, [frontMat, backMat, edgeMat]);
            ribbonMesh.renderOrder = 4;
            pivot.add(ribbonMesh);
            const grommetMesh = new THREE.Mesh(sharedGrommetGeo, this.screwsMat);
            grommetMesh.renderOrder = 4;
            grommetMesh.matrixAutoUpdate = false;
            grommetMesh.updateMatrix();
            pivot.add(grommetMesh);
            this.lanyardRingPivot.add(pivot);
            this.hitTagMeshes.push(ribbonMesh, grommetMesh);
            this.hitTagMap.set(ribbonMesh, idx);
            this.hitTagMap.set(grommetMesh, idx);
            const state = {
                cfg,
                pivot,
                ribbonGeo,
                restPos,
                frontMat,
                backMat,
                edgeMat,
                frontLoaded: false,
                backLoaded: false,
                swingZ: 0,
                velZ: 0,
                swingX: 0,
                velX: 0,
                twistY: 0,
                velY: 0,
                bendX: 0,
                bendZ: cfg.staticCurlZ,
                lastBendX: 0,
                lastBendZ: 0,
                lastBrushMs: -1e9,
            };
            this.applyTagBend(state, 0, cfg.staticCurlZ, true);
            this.jetTags.push(state);
        });
    }
    /**
     * Ленивая загрузка и компактный асинхронный декод текстур брелоков (макс. сторона 896px десктоп / 768px мобилка)
     * с mipmaps + LinearMipmapLinearFilter + anisotropy до 4 для резкой вышивки без лесенок и муара.
     */
    ensureTagTexturesLoaded() {
        if (this.tagTexturesRequested || this.disposed)
            return;
        this.tagTexturesRequested = true;
        const maxDim = this.isMobile ? 768 : 896;
        const anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
        const loadCompactTexture = (url, mat, state, isFront) => {
            const img = new Image();
            img.decoding = 'async';
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                if (this.disposed)
                    return;
                const srcW = Math.max(1, img.naturalWidth || img.width);
                const srcH = Math.max(1, img.naturalHeight || img.height);
                const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
                const dstW = Math.max(1, Math.round(srcW * scale));
                const dstH = Math.max(1, Math.round(srcH * scale));
                let tex;
                if (scale < 0.99) {
                    const canvas = document.createElement('canvas');
                    canvas.width = dstW;
                    canvas.height = dstH;
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                        ctx.imageSmoothingEnabled = true;
                        ctx.imageSmoothingQuality = 'high';
                        ctx.drawImage(img, 0, 0, dstW, dstH);
                        tex = new THREE.CanvasTexture(canvas);
                    }
                    else {
                        tex = new THREE.Texture(img);
                        tex.needsUpdate = true;
                    }
                }
                else {
                    tex = new THREE.Texture(img);
                    tex.needsUpdate = true;
                }
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.generateMipmaps = true;
                tex.minFilter = THREE.LinearMipmapLinearFilter;
                tex.magFilter = THREE.LinearFilter;
                tex.anisotropy = anisotropy;
                tex.wrapS = THREE.ClampToEdgeWrapping;
                tex.wrapT = THREE.ClampToEdgeWrapping;
                this.extraTextures.push(tex);
                mat.map = tex;
                if (isFront)
                    state.frontLoaded = true;
                else
                    state.backLoaded = true;
                this.syncTagMaterialsTheme();
                mat.needsUpdate = true;
            };
            img.src = url;
        };
        for (const tag of this.jetTags) {
            loadCompactTexture(tag.cfg.frontUrl, tag.frontMat, tag, true);
            loadCompactTexture(tag.cfg.backUrl, tag.backMat, tag, false);
        }
    }
    syncTagMaterialsTheme() {
        const faceTint = this.isDark ? TAG_FACE_ALBEDO_DARK : TAG_FACE_ALBEDO_LIGHT;
        for (const tag of this.jetTags) {
            tag.frontMat.color.setHex(tag.frontLoaded ? faceTint : tag.cfg.fallbackFaceColor);
            tag.backMat.color.setHex(tag.backLoaded ? faceTint : tag.cfg.fallbackFaceColor);
            tag.edgeMat.color.setHex(this.isDark ? tag.cfg.edgeColorDark : tag.cfg.edgeColorLight);
        }
    }
    applyTagBend(tag, bendX, bendZ, force = false) {
        if (!force && Math.abs(bendX - tag.lastBendX) < 0.0008 && Math.abs(bendZ - tag.lastBendZ) < 0.0008) {
            return;
        }
        tag.lastBendX = bendX;
        tag.lastBendZ = bendZ;
        const posAttr = tag.ribbonGeo.getAttribute('position');
        if (!posAttr)
            return;
        const arr = posAttr.array;
        const rest = tag.restPos;
        const invLen = 1 / TAG_LENGTH;
        const count = posAttr.count;
        for (let i = 0; i < count; i++) {
            const k = i * 3;
            const rx = rest[k] ?? 0;
            const ry = rest[k + 1] ?? 0;
            const rz = rest[k + 2] ?? 0;
            const s = clamp(-ry * invLen, 0, 1);
            const s2 = s * s;
            arr[k] = rx + bendX * s2;
            arr[k + 1] = ry;
            arr[k + 2] = rz + bendZ * s2;
        }
        posAttr.needsUpdate = true;
    }
    flickTag(index, dirX, dirY, isClick) {
        if (this.reducedMotion)
            return;
        const tag = this.jetTags[index];
        if (!tag)
            return;
        const sign = dirX === 0 ? (index === 0 ? -1 : 1) : Math.sign(dirX);
        if (isClick) {
            // Физический щелчок и раскачивание на кольце (без неестественного переворота на 180° на месте)
            if (index === 0) {
                tag.velZ += 2.1;
                tag.velX -= 1.35;
                tag.velY += 2.2;
            }
            else {
                tag.velZ += 3.1;
                tag.velX += 1.25;
                tag.velY -= 2.4;
            }
            this.ringVelZ += sign * 1.25;
            this.ringVelX += 0.7;
            const other = this.jetTags[index === 0 ? 1 : 0];
            if (other) {
                other.velZ += index === 0 ? 1.85 : -0.95;
                other.velX += index === 0 ? 0.55 : -0.55;
            }
        }
        else {
            tag.velZ += clamp(dirX * 0.0036, -4.4, 4.4);
            tag.velY += clamp(dirX * 0.0028, -3.4, 3.4);
            tag.velX += clamp(dirY * 0.0024, -2.6, 2.6);
            this.ringVelZ += clamp(dirX * 0.001, -1.3, 1.3);
        }
    }
    redrawFaceplate() {
        this.faceplateDirty = false;
        const ctx = this.faceplateCanvas.getContext('2d');
        if (!ctx)
            return;
        const w = FACE_CANVAS_W;
        const h = FACE_CANVAS_H;
        const dark = this.isDark;
        // Плоский матовый пластик / тёплая керамика лицевой панели
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        if (dark) {
            grad.addColorStop(0, '#1e2027');
            grad.addColorStop(1, '#15171c');
        }
        else {
            grad.addColorStop(0, '#e8e2d7');
            grad.addColorStop(1, '#d8d1c3');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        // Тончайшая внутренняя hairline-рамка по периметру
        ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(18, 20, 26, 0.16)';
        ctx.lineWidth = 2;
        ctx.strokeRect(10, 10, w - 20, h - 20);
        // Брендинг aDELETE (чуть правее физического LED-диода) и индекс PG-10 · 900MHZ справа
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = dark ? '#ccb688' : '#24272f';
        ctx.font = '700 26px "Bricolage Grotesque", -apple-system, sans-serif';
        this.drawTrackedText(ctx, 'aDELETE', 108, 56, 5.5);
        ctx.textAlign = 'right';
        ctx.fillStyle = dark ? 'rgba(235, 238, 246, 0.44)' : 'rgba(24, 26, 34, 0.56)';
        ctx.font = '500 18px "JetBrains Mono", monospace';
        const specText = `PG-${String(this.contacts.length).padStart(2, '0')} · 900MHZ`;
        ctx.fillText(specText, w - 76, 57);
        // Едва заметные микро-подписи над прорезями кнопок
        ctx.textAlign = 'center';
        ctx.font = '500 14px "JetBrains Mono", monospace';
        ctx.fillStyle = dark ? 'rgba(235, 238, 246, 0.28)' : 'rgba(24, 26, 34, 0.42)';
        const faceW = CORE_W - 0.18;
        const toCanvasX = (worldX) => ((worldX / faceW) + 0.5) * w;
        ctx.fillText('PREV', toCanvasX(-3.12), 344);
        ctx.fillText('NEXT', toCanvasX(-1.16), 344);
        ctx.fillText('LIGHT', toCanvasX(0.88), 344);
        ctx.fillText('OPEN', toCanvasX(3.1), 344);
        this.faceplateTex.needsUpdate = true;
    }
    /**
     * Тыльная крышка пейджера (1024×640) в чистом индустриальном минимализме (Teenage Engineering / cassette3d.ts):
     *  - слева (со стороны брелоков на 180°): тонкий 1px контур батарейного отсека с микро-насечкой + сдержанная маркировка
     *  - справа (свободно от брелоков): утопленная матовая бумажная наклейка DIAG // LINK + рабочий QR-код
     */
    redrawBackplate() {
        this.backplateDirty = false;
        const ctx = this.backplateCanvas.getContext('2d');
        if (!ctx)
            return;
        const w = BACK_CANVAS_W;
        const h = BACK_CANVAS_H;
        const dark = this.isDark;
        const pathRoundedRect = (x, y, rw, rh, r) => {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + rw - r, y);
            ctx.quadraticCurveTo(x + rw, y, x + rw, y + r);
            ctx.lineTo(x + rw, y + rh - r);
            ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
            ctx.lineTo(x + r, y + rh);
            ctx.quadraticCurveTo(x, y + rh, x, y + rh - r);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
            ctx.closePath();
        };
        // Ровное матовое шасси (графит в Dark / тёплый матовый камень-крем в Light)
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        if (dark) {
            grad.addColorStop(0, '#1c1e24');
            grad.addColorStop(1, '#16181d');
        }
        else {
            grad.addColorStop(0, '#e8e3d9');
            grad.addColorStop(1, '#ded8cc');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        // Тонкий 1px технологический шов по периметру
        const seamCol = dark ? 'rgba(255, 255, 255, 0.085)' : 'rgba(20, 22, 28, 0.13)';
        const seamSoft = dark ? 'rgba(255, 255, 255, 0.055)' : 'rgba(20, 22, 28, 0.09)';
        const inkStrong = dark ? 'rgba(235, 238, 246, 0.62)' : 'rgba(24, 26, 34, 0.68)';
        const inkMuted = dark ? 'rgba(235, 238, 246, 0.36)' : 'rgba(24, 26, 34, 0.44)';
        pathRoundedRect(20.5, 20.5, w - 41, h - 41, 22);
        ctx.strokeStyle = seamCol;
        ctx.lineWidth = 1;
        ctx.stroke();
        // 4 аккуратные тыльные стойки угловых винтов (тонкие концентрические кольца в углах)
        const bossSpots = [
            [54, 54],
            [w - 54, 54],
            [54, h - 54],
            [w - 54, h - 54],
        ];
        for (const [bx, by] of bossSpots) {
            ctx.beginPath();
            ctx.arc(bx, by, 13, 0, Math.PI * 2);
            ctx.strokeStyle = seamSoft;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(bx, by, 5, 0, Math.PI * 2);
            ctx.fillStyle = dark ? 'rgba(0, 0, 0, 0.34)' : 'rgba(20, 22, 28, 0.10)';
            ctx.fill();
            ctx.strokeStyle = seamCol;
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        // ── ЛЕВАЯ ЧАСТЬ: лаконичный 1px отсек батареи + минималистичная моноширинная маркировка ──
        const bayX = 76.5;
        const bayY = 86.5;
        const bayW = 414;
        const bayH = 318;
        pathRoundedRect(bayX, bayY, bayW, bayH, 14);
        ctx.strokeStyle = seamCol;
        ctx.lineWidth = 1;
        ctx.stroke();
        // Крохотная тактильная насечка сдвига (3 тонкие риски + микро-шеврон ›) на левом крае отсека
        const notchX = bayX + 26;
        const notchMidY = bayY + bayH * 0.5;
        ctx.fillStyle = dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(20, 22, 28, 0.18)';
        for (let i = 0; i < 3; i++) {
            ctx.fillRect(notchX + i * 7, notchMidY - 18, 2, 36);
        }
        ctx.strokeStyle = inkMuted;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(notchX + 28, notchMidY - 4.5);
        ctx.lineTo(notchX + 33, notchMidY);
        ctx.lineTo(notchX + 28, notchMidY + 4.5);
        ctx.stroke();
        // Тонкая горизонтальная линия сетки + сдержанная заводская типографика снизу слева
        const specX = 78;
        ctx.strokeStyle = seamSoft;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(specX, 440.5);
        ctx.lineTo(bayX + bayW - 2, 440.5);
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = inkStrong;
        ctx.font = '600 17px "JetBrains Mono", monospace';
        this.drawTrackedText(ctx, `aDELETE // PG-${String(this.contacts.length).padStart(2, '0')}`, specX, 474, 1.4);
        ctx.fillStyle = inkMuted;
        ctx.font = '500 14.5px "JetBrains Mono", monospace';
        ctx.fillText('900 MHZ · 1×AAA 1.5V', specX, 508);
        ctx.fillText('BISHKEK / KG', specX, 536);
        // ── ПРАВАЯ ЧАСТЬ: аккуратное углубление + компактная матовая наклейка DIAG // LINK + QR ──
        const qrModules = RICKROLL_QR_MATRIX.length; // 29
        const quietZone = 4;
        const totalModules = qrModules + quietZone * 2; // 37
        const cellPx = 9; // строго целые пиксели: 261×261 QR + 36px quiet zone → 333×333
        const totalBoxPx = totalModules * cellPx; // 333
        const stW = 374;
        const stH = 440;
        const stX = Math.round(w - 86 - stW); // 564..938 — строго справа, вдали от брелоков
        const stY = Math.round((h - stH) * 0.5); // 100..540
        // Тонкая фрезерованная выемка под наклейку (посадка в корпус, не «висящая бумажка»)
        pathRoundedRect(stX - 5.5, stY - 5.5, stW + 11, stH + 11, 14);
        ctx.fillStyle = dark ? 'rgba(0, 0, 0, 0.28)' : 'rgba(20, 22, 28, 0.055)';
        ctx.fill();
        ctx.strokeStyle = seamCol;
        ctx.lineWidth = 1;
        ctx.stroke();
        // Ровная матовая бумажная наклейка тёплого оттенка #eceae4 (всегда светлая в Dark и Light)
        pathRoundedRect(stX, stY, stW, stH, 10);
        ctx.fillStyle = '#eceae4';
        ctx.fill();
        ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(20, 22, 28, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
        // Крохотная техническая подпись DIAG // LINK сверху наклейки
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#4c4e55';
        ctx.font = '600 12.5px "JetBrains Mono", monospace';
        ctx.fillText('DIAG // LINK', stX + 20, stY + 28);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#7c7e84';
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.fillText(`PG-${String(this.contacts.length).padStart(2, '0')}`, stX + stW - 20, stY + 28);
        ctx.strokeStyle = 'rgba(17, 18, 21, 0.11)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(stX + 20, stY + 46.5);
        ctx.lineTo(stX + stW - 20, stY + 46.5);
        ctx.stroke();
        // Пиксельно резкий QR-код (quiet zone = 4 модуля = 36px со всех 4 сторон)
        const boxLeft = Math.round(stX + (stW - totalBoxPx) * 0.5);
        const boxTop = Math.round(stY + 56);
        ctx.fillStyle = '#eceae4';
        ctx.fillRect(boxLeft, boxTop, totalBoxPx, totalBoxPx);
        const qrOriginX = boxLeft + quietZone * cellPx;
        const qrOriginY = boxTop + quietZone * cellPx;
        ctx.fillStyle = '#111215';
        for (let r = 0; r < qrModules; r++) {
            const rowStr = RICKROLL_QR_MATRIX[r];
            if (!rowStr)
                continue;
            for (let c = 0; c < qrModules; c++) {
                if (rowStr.charCodeAt(c) === 49) {
                    ctx.fillRect(qrOriginX + c * cellPx, qrOriginY + r * cellPx, cellPx, cellPx);
                }
            }
        }
        // Минимальный технический индекс в самом низу наклейки (за пределами quiet zone)
        ctx.strokeStyle = 'rgba(17, 18, 21, 0.09)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(stX + 20, stY + stH - 42.5);
        ctx.lineTo(stX + stW - 20, stY + stH - 42.5);
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#686a71';
        ctx.font = '500 11.5px "JetBrains Mono", monospace';
        ctx.fillText('SN 00-AD-26', stX + 20, stY + stH - 22);
        ctx.textAlign = 'right';
        ctx.fillText('REV 2.4', stX + stW - 20, stY + stH - 22);
        this.backplateTex.needsUpdate = true;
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
            if (hit.button || hit.tagIndex !== null) {
                // Изолируем касание по 3D-кнопке или брелоку от глобального свайпа/pull-down в app.ts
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
            if (hit.screen || hit.back || hit.body) {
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
                this.dragTargetX = this.dragRotX;
                this.dragTargetY = this.dragRotY;
                this.dragStartedOnScreen = hit.screen;
                this.dragStartedOnBack = hit.back;
                this.dragMoved = !hit.screen && !hit.back;
                this.updateCursor();
                try {
                    this.canvas.setPointerCapture(e.pointerId);
                }
                catch {
                    /* ignore */
                }
                return;
            }
            if (hit.tagIndex !== null) {
                e.preventDefault();
                e.stopPropagation();
                // Щелчок/тап по брелоку — просто физический толчок и раскачивание на кольце
                const rect = this.canvas.getBoundingClientRect();
                const pivotFrac = this.isFlippedBack ? 0.28 : 0.72;
                const relX = rect.width > 0 ? (e.clientX - (rect.left + rect.width * pivotFrac)) / (rect.width * 0.25) : 0;
                this.flickTag(hit.tagIndex, relX >= 0 ? 1 : -1, 0, true);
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
                // Одинаковая сенса на 0° и 180° без ветвлений и инверсии: экранный pitch X (внешний pagerPivot) + свободный yaw Y
                this.dragTargetY = clamp(this.dragTargetY + dx * DRAG_SENS_Y, this.flipRestY - Math.PI * 1.35, this.flipRestY + Math.PI * 1.35);
                this.dragTargetX = clamp(this.dragTargetX + dy * DRAG_SENS_X, -DRAG_MAX_X, DRAG_MAX_X);
                return;
            }
            if (e.pointerType === 'mouse' && this.activeBtnPointerId === -1) {
                const now = performance.now();
                const hit = this.raycastAt(e.clientX, e.clientY);
                // Резкое проведение курсором по брелоку качает ленту в направлении движения мыши
                if (hit.tagIndex !== null && !this.reducedMotion && this.hasLastHoverMove) {
                    const dtMove = Math.max((now - this.lastHoverMoveMs) / 1000, 0.008);
                    const vx = (e.clientX - this.lastHoverMoveX) / dtMove;
                    const vy = (e.clientY - this.lastHoverMoveY) / dtMove;
                    const speed = Math.hypot(vx, vy);
                    const tag = this.jetTags[hit.tagIndex];
                    if (tag && speed > 115 && now - tag.lastBrushMs > 55) {
                        tag.lastBrushMs = now;
                        this.flickTag(hit.tagIndex, vx, vy, false);
                    }
                }
                this.lastHoverMoveX = e.clientX;
                this.lastHoverMoveY = e.clientY;
                this.lastHoverMoveMs = now;
                this.hasLastHoverMove = true;
                if (hit.button !== this.hoveredBtnId ||
                    hit.screen !== this.hoveredScreen ||
                    hit.back !== this.hoveredBack ||
                    hit.body !== this.hoveredBody ||
                    hit.tagIndex !== this.hoveredTagIndex) {
                    this.hoveredBtnId = hit.button;
                    this.hoveredScreen = hit.screen;
                    this.hoveredBack = hit.back;
                    this.hoveredBody = hit.body;
                    this.hoveredTagIndex = hit.tagIndex;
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
                const startedOnBack = this.dragStartedOnBack;
                const moved = this.dragMoved;
                const totalDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
                this.isDraggingBody = false;
                this.dragPointerId = -1;
                this.dragStartedOnScreen = false;
                this.dragStartedOnBack = false;
                this.dragMoved = false;
                this.dragTargetX = 0;
                if (this.canvas.hasPointerCapture(e.pointerId)) {
                    try {
                        this.canvas.releasePointerCapture(e.pointerId);
                    }
                    catch {
                        /* ignore */
                    }
                }
                // Короткий клик по задней крышке (когда зафиксирована спинкой) — плавный возврат лицом в 0°
                if (!isCancel && startedOnBack && this.isFlippedBack && !moved && totalDist < SCREEN_CLICK_MAX_PX) {
                    this.isFlippedBack = false;
                    this.flipRestY = 0;
                    this.dragTargetY = 0;
                    this.updateCursor();
                    return;
                }
                // Фиксация на 180° при развороте > ~115°, иначе мягкий пружинный возврат в 0°
                const wrappedY = wrapAnglePi(this.dragTargetY);
                if (Math.abs(wrappedY) >= FLIP_THRESHOLD_RAD) {
                    this.isFlippedBack = true;
                    const nearestHalfTurn = Math.round((this.dragTargetY - Math.PI) / (Math.PI * 2)) * Math.PI * 2 + Math.PI;
                    const altHalfTurn = nearestHalfTurn - Math.PI * 2;
                    const snapY = Math.abs(this.dragTargetY - nearestHalfTurn) <= Math.abs(this.dragTargetY - altHalfTurn)
                        ? nearestHalfTurn
                        : altHalfTurn;
                    // Нормализуем углы в [-π, +π] без видимого скачка
                    const shift = snapY > Math.PI + 0.01 ? -Math.PI * 2 : snapY < -Math.PI - 0.01 ? Math.PI * 2 : 0;
                    if (shift !== 0) {
                        this.dragRotY += shift;
                        this.rotY += shift;
                        this.prevRotY += shift;
                    }
                    this.flipRestY = snapY + shift;
                    this.dragTargetY = this.flipRestY;
                }
                else {
                    // Сворачиваем полный оборот на кратчайший путь к 0°
                    const turns = Math.round(this.dragTargetY / (Math.PI * 2));
                    if (turns !== 0) {
                        const shift = -turns * Math.PI * 2;
                        this.dragRotY += shift;
                        this.rotY += shift;
                        this.prevRotY += shift;
                    }
                    this.isFlippedBack = false;
                    this.flipRestY = 0;
                    this.dragTargetY = 0;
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
            const refW = Math.min(rect.width, 760);
            this.pointerNormX = clamp((e.clientX - cx) / (refW * 0.85), -1, 1);
            this.pointerNormY = clamp((e.clientY - cy) / (rect.height * 0.95), -1, 1);
            this.pointerInside = true;
        };
        const onPointerLeaveArea = () => {
            this.pointerInside = false;
            this.hoveredBtnId = null;
            this.hoveredScreen = false;
            this.hoveredBack = false;
            this.hoveredBody = false;
            this.hoveredTagIndex = null;
            this.hasLastHoverMove = false;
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
        window.visualViewport?.addEventListener('resize', onResize, { passive: true });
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
            window.visualViewport?.removeEventListener('resize', onResize);
            document.removeEventListener('visibilitychange', onVisibilityChange);
        });
    }
    raycastAt(clientX, clientY) {
        // Живой getBoundingClientRect() (вызывается только по событиям указателя, никогда в rAF) —
        // исключает устаревший rect.left после горизонтального скролла #deck к Contact.
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            return { button: null, screen: false, back: false, body: false, tagIndex: null };
        }
        this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        this.pagerPivot.updateMatrixWorld(true);
        this.raycaster.setFromCamera(this.ndc, this.camera);
        const isShowingBack = Math.abs(wrapAnglePi(this.rotY)) > Math.PI * 0.5;
        if (!isShowingBack) {
            // 1. Проверяем строго 4 кнопки (с их невидимыми хитбоксами, recursive: true) ДО экрана, корпуса и брелоков
            const btnObjects = Object.values(this.buttonMeshes);
            const btnHits = this.raycaster.intersectObjects(btnObjects, true);
            const firstBtn = btnHits[0]?.object;
            if (firstBtn) {
                const id = this.hitButtonMap.get(firstBtn) ?? null;
                if (id)
                    return { button: id, screen: false, back: false, body: true, tagIndex: null };
            }
            // 2. Стекло LCD-экрана (клик < 6px копирует contact.copyValue, драг вращает корпус)
            const screenHits = this.raycaster.intersectObjects(this.hitScreenMeshes, false);
            if (screenHits.length > 0) {
                return { button: null, screen: true, back: false, body: true, tagIndex: null };
            }
        }
        else {
            // На тыльной стороне (180°) короткий клик по крышке возвращает пейджер лицом в 0°
            const backHits = this.raycaster.intersectObjects(this.hitBackMeshes, false);
            if (backHits.length > 0) {
                return { button: null, screen: false, back: true, body: true, tagIndex: null };
            }
        }
        // 3. Остальной корпус пейджера
        const bodyHits = this.raycaster.intersectObjects(this.hitBodyMeshes, false);
        if (bodyHits.length > 0) {
            return { button: null, screen: false, back: false, body: true, tagIndex: null };
        }
        // 4. Тканевые брелоки на боковом кольце (клик/проведение качает ленту)
        const tagHits = this.raycaster.intersectObjects(this.hitTagMeshes, false);
        const firstTag = tagHits[0]?.object;
        if (firstTag) {
            const idx = this.hitTagMap.get(firstTag);
            if (idx !== undefined) {
                return { button: null, screen: false, back: false, body: false, tagIndex: idx };
            }
        }
        return { button: null, screen: false, back: false, body: false, tagIndex: null };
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
        else if (this.hoveredTagIndex !== null) {
            this.canvas.style.cursor = 'pointer';
            this.canvas.removeAttribute('title');
        }
        else if (this.hoveredBack || this.hoveredBody) {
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
        const rect = this.stageWrap.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width || this.stageWrap.clientWidth));
        const h = Math.max(1, Math.round(rect.height || this.stageWrap.clientHeight));
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
        if (w !== this.viewW || h !== this.viewH) {
            this.viewW = w;
            this.viewH = h;
            this.renderer.setSize(w, h, false);
        }
        const aspect = w / Math.max(1, h);
        this.camera.aspect = aspect;
        // Симметричное кадрирование вокруг X = 0 с полным запасом под корпус и оба качающихся брелока на 0° и 180°
        const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
        const fitH = PH * 1.72;
        const fitW = aspect < 1.85 ? 19.6 : 21.4;
        const distH = fitH / (2 * Math.tan(vFovRad / 2));
        const distW = fitW / (2 * Math.tan(vFovRad / 2) * Math.max(0.5, aspect));
        this.camBaseY = -1.48;
        this.camDist = Math.max(distH, distW, 22.0);
        // На десктопе строго X = 0 (полная ширина канваса не режет брелоки), на узких телефонах — мягкая доводка
        this.camNarrowShift = aspect < 1.85 ? clamp((1.85 - aspect) * 1.15, 0, 0.85) : 0;
        this.camCurrentX = Math.cos(this.rotY) * this.camNarrowShift;
        this.camera.position.set(this.camCurrentX, this.camBaseY, this.camDist);
        this.camera.lookAt(this.camCurrentX, this.camBaseY, 0);
        this.camera.updateProjectionMatrix();
    }
    // ───────────────────────────── публичный API ─────────────────────────────
    setVisible(visible) {
        if (visible === this.visible)
            return;
        this.visible = visible;
        if (visible) {
            this.layoutPending = true;
            this.ensureTagTexturesLoaded();
        }
        else {
            this.pointerInside = false;
            this.stopIncomingBuzz();
            this.isFlippedBack = false;
            this.flipRestY = 0;
            this.dragRotX = 0;
            this.dragRotY = 0;
            this.rotX = BASE_ROT_X;
            this.rotY = BASE_ROT_Y;
            this.prevRotX = BASE_ROT_X;
            this.prevRotY = BASE_ROT_Y;
            this.camCurrentX = this.camNarrowShift;
            this.releaseAllHolds();
            this.fastBass = 0;
            this.avgBass = 0;
            this.prevHigh = 0;
            this.avgHigh = 0;
            this.beatRecoilPos = 0;
            this.beatRecoilVel = 0;
            this.beatRollPos = 0;
            this.beatRollVel = 0;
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
            this.triggerIncomingBuzz();
        }
        else {
            this.stopClock();
            this.clearTimers();
            this.stopIncomingBuzz();
            this.isFlippedBack = false;
            this.flipRestY = 0;
            this.releaseAllHolds();
            this.statusFlashKey = null;
            this.refreshing = false;
            this.refreshFade = 0;
        }
    }
    setTheme(isDark) {
        this.isDark = isDark;
        this.hemi.intensity = isDark ? 0.56 : 0.92;
        this.hemi.groundColor.set(isDark ? 0x101016 : 0x48443d);
        this.keyLight.intensity = isDark ? 1.32 : 1.62;
        // Полупрозрачный дымчатый акрил в Dark / тёплый матовый акрил с чёткими гранями в Light
        this.acrylicMat.color.set(isDark ? 0xcad0de : 0xf7f4ec);
        this.acrylicMat.opacity = isDark ? 0.24 : 0.34;
        this.acrylicEdgesMat.color.set(isDark ? 0xe5e9f5 : 0x1b1d24);
        this.acrylicEdgesMat.opacity = isDark ? 0.3 : 0.3;
        this.internalsMat.color.set(0xffffff);
        this.screwsMat.color.set(isDark ? 0xd8dce4 : 0xe8e5de);
        this.buttonMat.color.set(0xffffff);
        this.lcdGlassMat.opacity = isDark ? 0.14 : 0.16;
        this.applyThemedVertexColors();
        this.syncTagMaterialsTheme();
        const uDark = this.lcdMat.uniforms['uDark'];
        if (uDark)
            uDark.value = isDark ? 1 : 0;
        this.faceplateDirty = true;
        this.backplateDirty = true;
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
    setAudioBands(bands) {
        this.rawBass = clamp(bands.bass, 0, 1);
        this.rawHigh = clamp(bands.high, 0, 1);
        this.rawPulse = clamp(bands.pulse, 0, 1);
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
        this.dragStartedOnBack = false;
        this.dragMoved = false;
        this.dragTargetX = 0;
        this.dragTargetY = this.flipRestY;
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
    triggerIncomingBuzz() {
        const now = performance.now();
        if (now - this.lastBuzzAtMs < BUZZ_COOLDOWN_MS)
            return;
        this.lastBuzzAtMs = now;
        this.buzzStartMs = now;
        this.buzzPulse2Kicked = false;
        // Звук мотора уважает mute и состояние AudioContext, никогда не запускает фоновую музыку
        this.audio.playSfx('pager-buzz', 0.92);
        if (!this.reducedMotion) {
            this.ringVelZ += 4.2;
            this.ringVelX += 2.1;
            for (let i = 0; i < this.jetTags.length; i++) {
                const tag = this.jetTags[i];
                if (!tag)
                    continue;
                tag.velZ += (2.5 + i * 0.9) * tag.cfg.inertiaScale;
                tag.velX += i === 0 ? -1.4 : 1.6;
                tag.velY += i === 0 ? 3.8 : -4.6;
            }
        }
    }
    stopIncomingBuzz() {
        this.buzzStartMs = -1e9;
        this.buzzPulse2Kicked = false;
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
        if (this.backplateDirty)
            this.redrawBackplate();
        if (this.lcdDirty)
            this.redrawLcd();
        // Входящий «бзз-бзз»: два коротких импульса (0..160 мс и 270..430 мс)
        const buzzAge = now - this.buzzStartMs;
        const inPulse1 = buzzAge >= 0 && buzzAge <= BUZZ_P1_END_MS;
        const inPulse2 = buzzAge >= BUZZ_P2_START_MS && buzzAge <= BUZZ_P2_END_MS;
        const isBuzzing = inPulse1 || inPulse2;
        if (inPulse2 && !this.buzzPulse2Kicked && !this.reducedMotion) {
            this.buzzPulse2Kicked = true;
            this.ringVelZ -= 4.8;
            this.ringVelX += 2.4;
            for (let i = 0; i < this.jetTags.length; i++) {
                const tag = this.jetTags[i];
                if (!tag)
                    continue;
                tag.velZ += (i === 0 ? -1.8 : 2.9) * tag.cfg.inertiaScale;
                tag.velX += i === 0 ? -1.4 : 1.7;
                tag.velY += i === 0 ? -4.2 : 5.0;
            }
        }
        // Плавный ручной поворот при перетаскивании + пружинный возврат
        const dragRate = this.isDraggingBody ? 16 : 7.2;
        this.dragRotX = damp(this.dragRotX, this.dragTargetX, dragRate, dt);
        this.dragRotY = damp(this.dragRotY, this.dragTargetY, dragRate, dt);
        // Адаптивный flux/onset-детектор по низам (кик) + снейр-акцент (без sin(time)-покачивания)
        if (!this.reducedMotion) {
            const hasSignal = this.rawBass > 0.004 || this.rawHigh > 0.004 || this.rawPulse > 0.004;
            const prevFastBass = this.fastBass;
            const bassRate = this.rawBass > this.fastBass ? 52 : 18;
            this.fastBass = damp(this.fastBass, hasSignal ? this.rawBass : 0, bassRate, dt);
            this.avgBass = damp(this.avgBass, hasSignal ? this.fastBass : 0, hasSignal ? 2.8 : 8, dt);
            this.avgHigh = damp(this.avgHigh, hasSignal ? this.rawHigh : 0, hasSignal ? 3.2 : 8, dt);
            const bassFlux = Math.max(0, this.fastBass - prevFastBass);
            const bassExcess = this.fastBass - this.avgBass * 1.15;
            const highFlux = Math.max(0, this.rawHigh - this.prevHigh);
            const highExcess = this.rawHigh - this.avgHigh * 1.32;
            this.prevHigh = this.rawHigh;
            if (hasSignal && now - this.lastBeatMs >= 100) {
                const isKick = this.fastBass > 0.13 &&
                    (bassExcess > 0.042 || (this.rawPulse > 0.24 && bassFlux > 0.01));
                const isSnare = !isKick &&
                    this.rawHigh > 0.16 &&
                    highExcess > 0.078 &&
                    highFlux > 0.036;
                if (isKick || isSnare) {
                    this.lastBeatMs = now;
                    this.beatSign = -this.beatSign;
                    const strength = isKick
                        ? clamp(Math.max(bassExcess * 3.2 + bassFlux * 2.4, this.rawPulse * 0.92), 0.36, 1)
                        : clamp(highExcess * 2.2 + highFlux * 1.8, 0.24, 0.55);
                    // Резкий импульс в короткую упругую пружину отдачи (возврат ~130–150 мс)
                    this.beatRecoilVel += (isKick ? 11.4 : 6.2) * strength;
                    this.beatRollVel += this.beatSign * (isKick ? 0.66 : 0.42) * strength;
                    // Пробрасываем тот же удар в боковое металлическое кольцо и оба тканевых брелока
                    this.ringVelZ += this.beatSign * (isKick ? 3.1 : 1.7) * strength;
                    this.ringVelX += (isKick ? 2.1 : 1.1) * strength;
                    for (let i = 0; i < this.jetTags.length; i++) {
                        const tag = this.jetTags[i];
                        if (!tag)
                            continue;
                        tag.velZ += this.beatSign * (2.2 + i * 0.6) * strength * tag.cfg.inertiaScale;
                        tag.velX += (i === 0 ? -1.35 : 1.35) * strength;
                        tag.velY += this.beatSign * (2.2 + i * 0.75) * strength;
                    }
                }
            }
            // Короткая упругая пружина корпуса (stiffness 280 / damping 24 → быстрый чистый возврат без вязкости)
            this.beatRecoilVel += (-this.beatRecoilPos * 280 - this.beatRecoilVel * 24) * dt;
            this.beatRecoilPos = clamp(this.beatRecoilPos + this.beatRecoilVel * dt, -0.35, 1.15);
            if (Math.abs(this.beatRecoilPos) < 0.0006 && Math.abs(this.beatRecoilVel) < 0.004) {
                this.beatRecoilPos = 0;
                this.beatRecoilVel = 0;
            }
            this.beatRollVel += (-this.beatRollPos * 215 - this.beatRollVel * 21) * dt;
            this.beatRollPos = clamp(this.beatRollPos + this.beatRollVel * dt, -0.055, 0.055);
            if (Math.abs(this.beatRollPos) < 0.0003 && Math.abs(this.beatRollVel) < 0.003) {
                this.beatRollPos = 0;
                this.beatRollVel = 0;
            }
        }
        else {
            this.fastBass = 0;
            this.avgBass = 0;
            this.prevHigh = 0;
            this.avgHigh = 0;
            this.beatRecoilPos = 0;
            this.beatRecoilVel = 0;
            this.beatRollPos = 0;
            this.beatRollVel = 0;
        }
        // Еле заметное органичное парение (±1.5°) + деликатный параллакс ±5° + прямая пружина отдачи бита
        let targetX = BASE_ROT_X + this.dragRotX;
        let targetY = BASE_ROT_Y + this.dragRotY;
        let posX = 0;
        let posY = 0;
        let posZ = 0;
        let vibRotX = 0;
        let vibRotY = 0;
        let vibRotZ = 0;
        if (!this.reducedMotion) {
            const hasGyro = now - this.gyroAt < 1800;
            const px = this.pointerInside ? this.pointerNormX : hasGyro ? this.gyroX * 0.5 : 0;
            const py = this.pointerInside ? this.pointerNormY : hasGyro ? this.gyroY * 0.5 : 0;
            // Внешний pitch X (pagerPivot) и внутренний yaw Y (pagerRoot) работают одинаково на 0° и на 180°
            targetY += px * PARALLAX_MAX_Y + Math.sin(this.elapsed * 0.52 + 1.15) * IDLE_BREATH_Y;
            targetX += py * PARALLAX_MAX_X + Math.sin(this.elapsed * 0.68) * IDLE_BREATH_X;
            // Прямой тактильный отклик пружины отдачи без повторного сглаживания
            posY = Math.sin(this.elapsed * 0.92) * IDLE_FLOAT_Y - this.beatRecoilPos * 0.068;
            posZ = this.beatRecoilPos * 0.24;
            vibRotX = this.beatRecoilPos * 0.044;
            vibRotY = this.beatRollPos * 0.42;
            vibRotZ = this.beatRollPos;
            if (isBuzzing) {
                const localT = inPulse1 ? buzzAge / BUZZ_P1_END_MS : (buzzAge - BUZZ_P2_START_MS) / (BUZZ_P2_END_MS - BUZZ_P2_START_MS);
                const env = Math.sin(clamp(localT, 0, 1) * Math.PI);
                const w1 = now * 0.36;
                const w2 = now * 0.43;
                posX = Math.sin(w1) * 0.056 * env;
                posY += Math.cos(w2) * 0.042 * env;
                posZ += Math.sin(w1 * 1.18 + 0.9) * 0.03 * env;
                vibRotX += Math.cos(w2 * 0.95) * 0.012 * env;
                vibRotY += Math.sin(w1 * 0.88) * 0.013 * env;
                vibRotZ += Math.sin(w2 * 1.12) * 0.014 * env;
            }
        }
        this.prevRotX = this.rotX;
        this.prevRotY = this.rotY;
        this.rotX = damp(this.rotX, targetX, 8.0, dt);
        this.rotY = damp(this.rotY, targetY, 8.0, dt);
        // Внешний экранный наклон/крен/позиция (X/Z) + внутренний поворот корпуса (Y) → ноль инверсии на 180°
        this.pagerPivot.rotation.set(this.rotX + vibRotX, 0, vibRotZ);
        this.pagerPivot.position.set(posX, posY, posZ);
        this.pagerRoot.rotation.set(0, this.rotY + vibRotY, 0);
        // Симметричная камера (0 на широких экранах; на узких мобилках плавная подстройка без обрезки брелоков)
        const targetCamX = Math.cos(this.rotY) * this.camNarrowShift;
        if (Math.abs(targetCamX - this.camCurrentX) > 0.001) {
            this.camCurrentX = damp(this.camCurrentX, targetCamX, 8.5, dt);
            this.camera.position.set(this.camCurrentX, this.camBaseY, this.camDist);
            this.camera.lookAt(this.camCurrentX, this.camBaseY, 0);
        }
        // Вторичное маятниковое покачивание металлического кольца и двух тканевых брелоков
        if (!this.reducedMotion) {
            const safeDt = Math.max(dt, 0.004);
            const dRotY = clamp((this.rotY - this.prevRotY) / safeDt, -3.5, 3.5);
            const dRotX = clamp((this.rotX - this.prevRotX) / safeDt, -3.5, 3.5);
            const buzzDriveZ = isBuzzing ? Math.sin(now * 0.28) * 26 : 0;
            const buzzDriveX = isBuzzing ? Math.cos(now * 0.31) * 18 : 0;
            this.ringVelZ += (-this.ringSwingZ * 62 - this.ringVelZ * 5.2 - dRotY * 6.5 + buzzDriveZ) * dt;
            this.ringSwingZ = clamp(this.ringSwingZ + this.ringVelZ * dt, -0.45, 0.45);
            this.ringVelX += (-this.ringSwingX * 54 - this.ringVelX * 4.8 + dRotX * 5.5 + buzzDriveX) * dt;
            this.ringSwingX = clamp(this.ringSwingX + this.ringVelX * dt, -0.35, 0.35);
            this.lanyardRingPivot.rotation.set(this.ringSwingX, 0, this.ringSwingZ);
            // Пружинная физика маятника + лёгкое подкручивание по Y + живой изгиб ткани для каждого брелока
            for (let i = 0; i < this.jetTags.length; i++) {
                const tag = this.jetTags[i];
                if (!tag)
                    continue;
                const cfg = tag.cfg;
                const phase = i * 1.45;
                const idleZ = Math.sin(this.elapsed * (0.88 + i * 0.17) + phase) * 0.22;
                const idleY = Math.cos(this.elapsed * (0.64 + i * 0.13) + phase) * 0.32;
                const tagBuzzZ = isBuzzing ? Math.sin(now * (0.33 + i * 0.05) + phase) * 15 : 0;
                const tagBuzzX = isBuzzing ? Math.cos(now * (0.29 + i * 0.04) + phase) * 11 : 0;
                const tagBuzzY = isBuzzing ? Math.sin(now * (0.22 + i * 0.05) + phase) * 16 : 0;
                // Инерция от вращения корпуса пейджера, параллакса и качания кольца
                const driveZ = (-dRotY * 3.6 - this.ringVelZ * 0.95) * cfg.inertiaScale + idleZ + tagBuzzZ;
                const driveX = (dRotX * 3.2 - this.ringVelX * 0.85) * cfg.inertiaScale + tagBuzzX;
                const driveY = (dRotY * 4.4 + this.ringVelZ * 0.72) * cfg.inertiaScale + idleY + tagBuzzY;
                tag.velZ += (-tag.swingZ * cfg.stiffZ - tag.velZ * cfg.dampZ + driveZ) * dt;
                tag.velX += (-tag.swingX * cfg.stiffX - tag.velX * cfg.dampX + driveX) * dt;
                tag.velY += (-tag.twistY * cfg.stiffY - tag.velY * cfg.dampY + driveY) * dt;
                tag.swingZ += tag.velZ * dt;
                tag.swingX = clamp(tag.swingX + tag.velX * dt, -0.34, 0.34);
                tag.twistY += tag.velY * dt;
                // 1. Односторонний упор о правый торец акрилового корпуса пейджера + внешний лимит кадра
                const totalZ = cfg.restRotZ + tag.swingZ;
                if (totalZ < cfg.minWallRotZ) {
                    tag.swingZ = cfg.minWallRotZ - cfg.restRotZ;
                    if (tag.velZ < 0) {
                        tag.velZ = -tag.velZ * TAG_COLLISION_RESTITUTION;
                    }
                    tag.velY *= 0.68;
                }
                else if (totalZ > cfg.maxOutRotZ) {
                    tag.swingZ = cfg.maxOutRotZ - cfg.restRotZ;
                    if (tag.velZ > 0) {
                        tag.velZ = -tag.velZ * 0.25;
                    }
                }
            }
            // 2. Коллизия двух брелоков по глубине (rotX), веерному порядку и ограничению скручивания (rotY)
            const blackTag = this.jetTags[0];
            const pinkTag = this.jetTags[1];
            if (blackTag && pinkTag) {
                let blackZ = blackTag.cfg.restRotZ + blackTag.swingZ;
                let pinkZ = pinkTag.cfg.restRotZ + pinkTag.swingZ;
                // Мягкое подталкивание в веерной плоскости rotZ, чтобы передний и задний не схлопывались в одну линию
                const fanGap = pinkZ - blackZ;
                if (fanGap < 0.085) {
                    const push = (0.085 - fanGap) * 16;
                    blackTag.velZ -= push * dt;
                    pinkTag.velZ += push * dt;
                }
                // При перекрытии по rotZ держим строгий угловой зазор по глубине rotX (black спереди: blackX < pinkX)
                const sepZ = Math.abs(pinkZ - blackZ);
                if (sepZ < TAG_DEPTH_OVERLAP_Z) {
                    const blackX = blackTag.cfg.restRotX + blackTag.swingX;
                    const pinkX = pinkTag.cfg.restRotX + pinkTag.swingX;
                    const depthGap = pinkX - blackX;
                    if (depthGap < TAG_MIN_DEPTH_GAP_X) {
                        const pen = TAG_MIN_DEPTH_GAP_X - depthGap;
                        blackTag.swingX = clamp(blackTag.swingX - pen * 0.46, -0.36, 0.34);
                        pinkTag.swingX = clamp(pinkTag.swingX + pen * 0.54, -0.34, 0.36);
                        // Мягкий неупругий обмен скоростью (restitution ≈ 0.30) — одна лента физически толкает другую
                        const relVelX = pinkTag.velX - blackTag.velX;
                        if (relVelX < 0) {
                            const impulse = -(1 + TAG_COLLISION_RESTITUTION) * relVelX * 0.5;
                            blackTag.velX -= impulse * 0.92;
                            pinkTag.velX += impulse * 1.08;
                            // Лёгкое касательное трение ткани при контакте
                            const avgVelZ = (blackTag.velZ + pinkTag.velZ) * 0.5;
                            blackTag.velZ += (avgVelZ - blackTag.velZ) * 0.16;
                            pinkTag.velZ += (avgVelZ - pinkTag.velZ) * 0.16;
                        }
                    }
                }
                // Повторно держим упор о корпус, если столкновение толкнуло чёрный брелок влево
                blackZ = blackTag.cfg.restRotZ + blackTag.swingZ;
                if (blackZ < blackTag.cfg.minWallRotZ) {
                    blackTag.swingZ = blackTag.cfg.minWallRotZ - blackTag.cfg.restRotZ;
                    if (blackTag.velZ < 0)
                        blackTag.velZ = -blackTag.velZ * TAG_COLLISION_RESTITUTION;
                }
                // 3. Ограничение скручивания по Y: ±16° пока ленты рядом, до ±38° при расхождении (без 180° переворота на месте)
                const twistFreedom = clamp((sepZ - 0.22) / 0.2, 0, 1);
                const maxTotalTwistY = TAG_CLOSE_MAX_TWIST_Y + twistFreedom * (TAG_FREE_MAX_TWIST_Y - TAG_CLOSE_MAX_TWIST_Y);
                for (const tag of [blackTag, pinkTag]) {
                    const totalY = tag.cfg.restRotY + tag.twistY;
                    if (totalY > maxTotalTwistY) {
                        tag.twistY = maxTotalTwistY - tag.cfg.restRotY;
                        if (tag.velY > 0)
                            tag.velY = -tag.velY * 0.22;
                    }
                    else if (totalY < -maxTotalTwistY) {
                        tag.twistY = -maxTotalTwistY - tag.cfg.restRotY;
                        if (tag.velY < 0)
                            tag.velY = -tag.velY * 0.22;
                    }
                }
            }
            for (const tag of this.jetTags) {
                tag.pivot.rotation.set(tag.cfg.restRotX + tag.swingX, tag.cfg.restRotY + tag.twistY, tag.cfg.restRotZ + tag.swingZ);
                // Живой инерционный изгиб 6-сегментной ткани по длине ленты (ограничен, чтобы не съедать Z-зазор)
                const targetBendX = clamp(-tag.velZ * 0.034, -0.16, 0.16);
                const targetBendZ = clamp(tag.cfg.staticCurlZ + tag.velX * 0.032 + Math.sin(tag.twistY) * 0.022, -0.14, 0.14);
                tag.bendX = damp(tag.bendX, targetBendX, 12, dt);
                tag.bendZ = damp(tag.bendZ, targetBendZ, 12, dt);
                this.applyTagBend(tag, tag.bendX, tag.bendZ);
            }
        }
        else {
            this.lanyardRingPivot.rotation.set(0, 0, 0);
            for (const tag of this.jetTags) {
                tag.swingZ = 0;
                tag.velZ = 0;
                tag.swingX = 0;
                tag.velX = 0;
                tag.twistY = 0;
                tag.velY = 0;
                tag.pivot.rotation.set(tag.cfg.restRotX, tag.cfg.restRotY, tag.cfg.restRotZ);
                this.applyTagBend(tag, 0, tag.cfg.staticCurlZ);
            }
        }
        // Физический LED-диод: два ярких красных мигания в такт «бзз-бзз», затем спокойный дежурный пульс
        const standbyCycle = (this.elapsed % 4.6) / 4.6;
        const standbyPulse = standbyCycle < 0.055 ? Math.sin((standbyCycle / 0.055) * Math.PI) * 0.32 : 0;
        const targetLed = isBuzzing
            ? 2.85
            : this.reducedMotion
                ? 0.24
                : 0.06 + standbyPulse;
        const ledRate = targetLed > this.ledGlow ? 36 : 14;
        this.ledGlow = damp(this.ledGlow, targetLed, ledRate, dt);
        this.ledMat.emissiveIntensity = this.ledGlow;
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
        const busy = this.isDraggingBody ||
            Math.abs(this.dragRotX) > 0.02 ||
            Math.abs(this.dragRotY - this.flipRestY) > 0.04;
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
        this.extraTextures.forEach((t) => t.dispose());
        this.extraTextures.length = 0;
        this.faceplateTex.dispose();
        this.backplateTex.dispose();
        this.lcdTex.dispose();
        this.envRT.dispose();
        this.renderer.dispose();
    }
}
//# sourceMappingURL=pager3d.js.map