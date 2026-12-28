import * as THREE from 'three';
import { formatTime } from './audio.js';
import { drawProceduralCover, hashString, mulberry32 } from './playlist.js';
// ── размеры кассеты (1 unit ≈ 1 см, корпус компакт-кассеты 10 × 6.3 × 1.1) ──
const CW = 10;
const CH = 6.3;
const CD = 1.1;
const HUB_X = 2.15;
const HUB_Y = 0.55;
const PACK_MIN_R = 0.76;
const PACK_MAX_R = 1.78;
const ROLLER_X = 3.55;
const ROLLER_Y = -2.45;
const ROLLER_R = 0.2;
const TAPE_V = 4.76;
const TAPE_STRIP_W = 7.1;
const TAPE_REPEAT = 4;
const TAPE_THICK = 0.072;
const TAPE_DEPTH = 0.38;
const TAPE_WRAP_PAD = 0.07; // ~4° ниже горизонтали: статический огиб не выступает выше точки касания
const TAPE_WRAP_CAP_ARC = 0.42; // ~24° динамический добор дуги до точной касательной ролика
// Широкая наклейка A-Side с прозрачным геометрическим окном над катушками (никакого перекрытия катушек!)
const LABEL_W = 8.36;
const LABEL_H = 3.86;
const LABEL_CY = 0.62;
const LABEL_WIN_W = 6.34;
const LABEL_WIN_H = 1.68;
const LABEL_WIN_CY = HUB_Y;
// ── размеры 3D-футляра из двух половинок: глубокий задний лоток baseTray + тонкая передняя крышка frontLid на верхней петле ──
const CASE_W = 10.88;
const CASE_H = 7.0;
const CASE_D = 1.82;
const CASE_WALL = 0.1;
const CASE_TRAY_D = 1.47; // задний лоток z ∈ [-0.91, +0.56] полностью вмещает кассету
const CASE_LID_D = CASE_D - CASE_TRAY_D; // тонкая передняя створка z ∈ [+0.59, +0.91]
const CASSETTE_SEAT_Z = -0.18; // посадка кассеты строго внутри baseTray: [-0.708, +0.361]
const LID_HINGE_Y = CASE_H / 2 - 0.04; // верхнее длинное ребро стыка baseTray и frontLid
const LID_HINGE_Z = -CASE_D / 2 + CASE_TRAY_D + 0.02; // +0.58 (с чистым зазором 0.02 от кромки лотка)
// Лицевая J-card внутри передней откидной створки frontLid
const JCARD_W = 6.72;
const JCARD_H = 6.56;
const JCARD_X = -CASE_W / 2 + 0.18 + JCARD_W / 2;
const SPINE_D = CASE_TRAY_D - 0.18;
// Фиксированный пул 3D-сущностей (4 cols × (4 видимые + 2 буферные строки) = 24), LRU-кэш и лимит парящих коробок
const POOL_SIZE = 24;
const LRU_TEXTURE_LIMIT = 48;
const COVER_CACHE_LIMIT = 256;
const MAX_FLOATING = 9;
const VISIBLE_GRID_ROWS = 4;
// Деликатный живой микро-наклон ±1.25°
const GRID_MICRO_TILT = THREE.MathUtils.degToRad(1.25);
const HINT_STORAGE_KEY = 'cassetteHintSeen';
const LABEL_CANVAS_W = 1024;
const LABEL_CANVAS_H = Math.round((LABEL_CANVAS_W * LABEL_H) / LABEL_W);
const JCARD_CANVAS_W = 768;
const JCARD_CANVAS_H = Math.round((JCARD_CANVAS_W * JCARD_H) / JCARD_W);
const SPINE_CANVAS_W = 160;
const SPINE_CANVAS_H = 768;
const BACK_CANVAS_W = 512;
const BACK_CANVAS_H = 320;
const GRID_CASSETTE_W = 1024;
const GRID_CASSETTE_H = Math.round((GRID_CASSETTE_W * CH) / CW);
function applyInstancedOpacityShader(mat) {
    mat.customProgramCacheKey = () => 'cassette-inst-opacity-v1';
    mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aInstOpacity;\nvarying float vInstOpacity;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstOpacity = aInstOpacity;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vInstOpacity;')
            .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse, opacity * vInstOpacity );');
    };
}
const PAPER = '#f2f0ea';
const INK = '#111114';
const SIGNAL_RED = '#ff3b30';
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
function easeOutCubic(x) {
    const t = clamp(x, 0, 1);
    return 1 - Math.pow(1 - t, 3);
}
function smootherstep01(x) {
    const t = clamp(x, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);
}
/** Пружинная кривая с лёгким физическим перелётом (~3.2% overshoot) и мягкой посадкой. */
function springOvershoot(x) {
    const t = clamp(x, 0, 1);
    if (t >= 1)
        return 1;
    return 1 - Math.exp(-6.2 * t) * (Math.cos(4.4 * t) + 1.41 * Math.sin(4.4 * t) * (1 - t * 0.65));
}
function rubber(distance, limit) {
    if (distance <= 0)
        return 0;
    return limit * (1 - Math.exp(-distance / Math.max(1, limit)));
}
function makeFloatSeed(key, index) {
    const rnd = mulberry32(hashString(`${key}#${index}`));
    const ang = (index * 2.399963 + rnd() * 0.65) % (Math.PI * 2);
    const rad = 0.56 + rnd() * 0.42;
    return {
        fx: Math.cos(ang) * rad,
        fy: Math.sin(ang) * rad,
        depth: 0.68 + rnd() * 0.85,
        f1: 0.08 + rnd() * 0.1,
        f2: 0.07 + rnd() * 0.09,
        f3: 0.11 + rnd() * 0.14,
        p1: rnd() * Math.PI * 2,
        p2: rnd() * Math.PI * 2,
        p3: rnd() * Math.PI * 2,
        rx: (rnd() - 0.5) * 0.7,
        ry: (rnd() - 0.5) * 1.1,
        rz: (rnd() - 0.5) * 0.6,
        spin: (rnd() - 0.5) * 0.14,
    };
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
/**
 * Строит 3D-ленту постоянной толщины вдоль 2D-кривой (x, y) с внешней нормалью (nx, ny).
 * Координата UV.u строго растёт вдоль хода ленты (arc length / TAPE_STRIP_W), UV.v — поперёк.
 */
function buildTapeRibbon(pts, thickness, depth) {
    const segs = Math.max(0, pts.length - 1);
    const hz = depth / 2;
    // 4 грани (front +Z, back -Z, outer +n, inner -n) × 2 треугольника × 3 вершины = 24 вершины на сегмент
    const pos = new Float32Array(segs * 24 * 3);
    const nor = new Float32Array(segs * 24 * 3);
    const uv = new Float32Array(segs * 24 * 2);
    let pi = 0;
    let ui = 0;
    const pushVert = (x, y, z, nx, ny, nz, u, v) => {
        pos[pi] = x;
        pos[pi + 1] = y;
        pos[pi + 2] = z;
        nor[pi] = nx;
        nor[pi + 1] = ny;
        nor[pi + 2] = nz;
        pi += 3;
        uv[ui] = u;
        uv[ui + 1] = v;
        ui += 2;
    };
    const pushQuad = (a, b, c, d, nx, ny, nz) => {
        pushVert(a[0], a[1], a[2], nx, ny, nz, a[3], a[4]);
        pushVert(b[0], b[1], b[2], nx, ny, nz, b[3], b[4]);
        pushVert(c[0], c[1], c[2], nx, ny, nz, c[3], c[4]);
        pushVert(a[0], a[1], a[2], nx, ny, nz, a[3], a[4]);
        pushVert(c[0], c[1], c[2], nx, ny, nz, c[3], c[4]);
        pushVert(d[0], d[1], d[2], nx, ny, nz, d[3], d[4]);
    };
    for (let i = 0; i < segs; i++) {
        const p0 = pts[i];
        const p1 = pts[i + 1];
        const i0x = p0.x;
        const i0y = p0.y;
        const o0x = p0.x + p0.nx * thickness;
        const o0y = p0.y + p0.ny * thickness;
        const i1x = p1.x;
        const i1y = p1.y;
        const o1x = p1.x + p1.nx * thickness;
        const o1y = p1.y + p1.ny * thickness;
        const u0 = p0.u;
        const u1 = p1.u;
        // Передняя грань (+Z): CCW для нормали (0, 0, +1) при tangent × outNormal = -Z
        pushQuad([i0x, i0y, hz, u0, 0], [o0x, o0y, hz, u0, 1], [o1x, o1y, hz, u1, 1], [i1x, i1y, hz, u1, 0], 0, 0, 1);
        // Задняя грань (-Z)
        pushQuad([i0x, i0y, -hz, u0, 0], [i1x, i1y, -hz, u1, 0], [o1x, o1y, -hz, u1, 1], [o0x, o0y, -hz, u0, 1], 0, 0, -1);
        // Внешняя плоская поверхность ленты (нормаль +n)
        const mnx = (p0.nx + p1.nx) * 0.5;
        const mny = (p0.ny + p1.ny) * 0.5;
        const mLen = Math.hypot(mnx, mny) || 1;
        const enx = mnx / mLen;
        const eny = mny / mLen;
        pushQuad([o0x, o0y, hz, u0, 0], [o0x, o0y, -hz, u0, 1], [o1x, o1y, -hz, u1, 1], [o1x, o1y, hz, u1, 0], enx, eny, 0);
        // Внутренняя поверхность ленты (нормаль -n)
        pushQuad([i0x, i0y, -hz, u0, 0], [i0x, i0y, hz, u0, 1], [i1x, i1y, hz, u1, 1], [i1x, i1y, -hz, u1, 0], -enx, -eny, 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
}
function buildTapeArcGeo(startAngle, endAngle, steps) {
    const rIn = ROLLER_R + 0.0012;
    const rMid = rIn + TAPE_THICK * 0.5;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = startAngle + (endAngle - startAngle) * t;
        const nx = Math.cos(a);
        const ny = Math.sin(a);
        const arcLen = Math.abs(a - startAngle) * rMid;
        pts.push({
            x: rIn * nx,
            y: rIn * ny,
            nx,
            ny,
            u: arcLen / TAPE_STRIP_W,
        });
    }
    return buildTapeRibbon(pts, TAPE_THICK, TAPE_DEPTH - 0.004);
}
function buildGeometries(isMobile) {
    // Корпус кассеты: скруглённый прямоугольник с фасками
    const bevel = 0.085;
    const shell = new THREE.ExtrudeGeometry(roundedRectShape(CW - bevel * 2, CH - bevel * 2, 0.32), {
        depth: CD - bevel * 2,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: isMobile ? 1 : 3,
        curveSegments: isMobile ? 5 : 10,
    });
    shell.translate(0, 0, -(CD - bevel * 2) / 2);
    // Наклейка A-Side с физическим геометрическим вырезом-окном вокруг обеих катушек
    const labelShape = roundedRectShape(LABEL_W, LABEL_H, 0.22, 0, LABEL_CY);
    labelShape.holes.push(roundedRectPath(LABEL_WIN_W, LABEL_WIN_H, LABEL_WIN_H / 2, 0, LABEL_WIN_CY));
    const label = new THREE.ShapeGeometry(labelShape, isMobile ? 7 : 14);
    normalizeUVs(label);
    // Строго снаружи передней грани корпуса (z = +0.55 + 0.014) без пересечения с плоскостью стекла
    label.translate(0, 0, CD / 2 + 0.014);
    // Нижняя трапеция головки
    const trap = new THREE.Shape();
    trap.moveTo(-3.9, -3.02);
    trap.lineTo(3.9, -3.02);
    trap.lineTo(3.2, -1.72);
    trap.lineTo(-3.2, -1.72);
    trap.closePath();
    const plate = new THREE.ExtrudeGeometry(trap, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: isMobile ? 1 : 2,
        curveSegments: isMobile ? 2 : 4,
    });
    plate.translate(0, 0, CD / 2 - 0.015);
    // Винтики
    const screwSpots = [
        [-4.52, 2.72, CD / 2],
        [4.52, 2.72, CD / 2],
        [-4.52, -2.72, CD / 2],
        [4.52, -2.72, CD / 2],
        [0, -2.42, CD / 2 + 0.085],
    ];
    const screwParts = [];
    const screwSegs = isMobile ? 8 : 18;
    screwSpots.forEach(([x, y, z]) => {
        const head = new THREE.CylinderGeometry(0.18, 0.18, 0.07, screwSegs);
        head.rotateX(Math.PI / 2);
        head.translate(x, y, z + 0.03);
        screwParts.push({ geo: head, color: 0xc9ccd2 });
        const slotA = new THREE.BoxGeometry(0.25, 0.045, 0.03);
        slotA.translate(x, y, z + 0.07);
        const slotB = new THREE.BoxGeometry(0.045, 0.25, 0.03);
        slotB.translate(x, y, z + 0.07);
        screwParts.push({ geo: slotA, color: 0x2a2c31 }, { geo: slotB, color: 0x2a2c31 });
    });
    const screws = mergeColored(screwParts);
    // Внутренняя механика кассеты
    const internalsParts = [];
    const rollerSegs = isMobile ? 8 : 18;
    const pinSegs = isMobile ? 6 : 12;
    [-ROLLER_X, ROLLER_X].forEach((x) => {
        const roller = new THREE.CylinderGeometry(ROLLER_R, ROLLER_R, 0.62, rollerSegs);
        roller.rotateX(Math.PI / 2);
        roller.translate(x, ROLLER_Y, 0);
        internalsParts.push({ geo: roller, color: 0xf4f4f6 });
        const pin = new THREE.CylinderGeometry(0.09, 0.09, 0.62, pinSegs);
        pin.rotateX(Math.PI / 2);
        pin.translate(x * 0.72, ROLLER_Y - 0.12, 0);
        internalsParts.push({ geo: pin, color: 0x9a9ea8 });
    });
    const felt = new THREE.BoxGeometry(0.9, 0.12, 0.4);
    felt.translate(0, -2.84, 0);
    internalsParts.push({ geo: felt, color: 0xd9ccb0 });
    const spring = new THREE.BoxGeometry(1.3, 0.035, 0.32);
    spring.translate(0, -2.74, 0);
    internalsParts.push({ geo: spring, color: 0xb8bcc4 });
    const internals = mergeColored(internalsParts);
    // Хаб катушки с 6 зубцами
    const hubShape = new THREE.Shape();
    hubShape.absarc(0, 0, 0.56, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    const steps = 36;
    for (let k = 0; k <= steps; k++) {
        const a = (k / steps) * Math.PI * 2;
        const r = k % 6 < 2 ? 0.26 : 0.36;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (k === 0)
            hole.moveTo(px, py);
        else
            hole.lineTo(px, py);
    }
    hubShape.holes.push(hole);
    const hub = new THREE.ExtrudeGeometry(hubShape, {
        depth: 0.6,
        bevelEnabled: !isMobile,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
        curveSegments: isMobile ? 12 : 28,
    });
    hub.translate(0, 0, -0.3);
    const pack = new THREE.CylinderGeometry(1, 1, 0.5, isMobile ? 24 : 52, 1, false);
    pack.rotateX(Math.PI / 2);
    // Непрерывная нижняя магнитная лента + плавные огибы обоих направляющих роликов с дуговой UV-развёрткой вдоль хода
    const arcSteps = isMobile ? 6 : 12;
    const rIn = ROLLER_R;
    const rMid = rIn + TAPE_THICK * 0.5;
    const tapePts = [];
    let accArc = 0;
    // 1) Левый ролик: огиб по внешней нижней дуге (184° → 270°, движение вниз и вправо)
    const leftStart = Math.PI + TAPE_WRAP_PAD;
    const leftEnd = Math.PI * 1.5;
    for (let i = 0; i <= arcSteps; i++) {
        const a = leftStart + ((leftEnd - leftStart) * i) / arcSteps;
        const nx = Math.cos(a);
        const ny = Math.sin(a);
        if (i > 0)
            accArc += ((leftEnd - leftStart) / arcSteps) * rMid;
        tapePts.push({
            x: -ROLLER_X + rIn * nx,
            y: ROLLER_Y + rIn * ny,
            nx,
            ny,
            u: accArc / TAPE_STRIP_W,
        });
    }
    // 2) Нижний горизонтальный участок строго по касательной между роликами (слева направо)
    accArc += TAPE_STRIP_W;
    tapePts.push({
        x: ROLLER_X,
        y: ROLLER_Y - rIn,
        nx: 0,
        ny: -1,
        u: accArc / TAPE_STRIP_W,
    });
    // 3) Правый ролик: огиб по внешней нижней дуге (-90° → -4°, движение вправо и вверх)
    const rightStart = -Math.PI * 0.5;
    const rightEnd = -TAPE_WRAP_PAD;
    for (let i = 1; i <= arcSteps; i++) {
        const a = rightStart + ((rightEnd - rightStart) * i) / arcSteps;
        const nx = Math.cos(a);
        const ny = Math.sin(a);
        accArc += ((rightEnd - rightStart) / arcSteps) * rMid;
        tapePts.push({
            x: ROLLER_X + rIn * nx,
            y: ROLLER_Y + rIn * ny,
            nx,
            ny,
            u: accArc / TAPE_STRIP_W,
        });
    }
    const tape = buildTapeRibbon(tapePts, TAPE_THICK, TAPE_DEPTH);
    const capSteps = isMobile ? 4 : 7;
    const wrapL = buildTapeArcGeo(0, TAPE_WRAP_CAP_ARC, capSteps);
    const wrapR = buildTapeArcGeo(-TAPE_WRAP_CAP_ARC, 0, capSteps);
    // Боковые наклонные сегменты: UV.u вдоль локальной оси X (направление хода ленты), масштаб под TAPE_STRIP_W
    const segment = new THREE.BoxGeometry(1, TAPE_THICK, TAPE_DEPTH - 0.002);
    const segUv = segment.getAttribute('uv');
    if (segUv) {
        const segUvScale = 3.25 / TAPE_STRIP_W;
        for (let i = 0; i < segUv.count; i++) {
            segUv.setX(i, segUv.getX(i) * segUvScale);
        }
        segUv.needsUpdate = true;
    }
    // ── 3D Jewel Case из 2 честных половинок: глубокий лоток baseTray (InstancedMesh) + тонкая передняя створка frontLid на верхней петле ──
    const trayBackWall = new THREE.BoxGeometry(CASE_W - 0.12, CASE_H - 0.12, 0.08);
    trayBackWall.translate(0, 0, -CASE_D / 2 + 0.04);
    const trayRimShape = roundedRectShape(CASE_W - 0.04, CASE_H - 0.04, 0.22);
    trayRimShape.holes.push(roundedRectPath(CASE_W - 0.28, CASE_H - 0.28, 0.14));
    const trayRim = new THREE.ExtrudeGeometry(trayRimShape, {
        depth: CASE_TRAY_D - 0.08,
        bevelEnabled: !isMobile,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 1,
        curveSegments: isMobile ? 4 : 8,
    });
    trayRim.translate(0, 0, -CASE_D / 2 + 0.03);
    // Тонкий чёткий передний кант лотка (z ≈ +0.53..+0.56), подчёркивающий ложемент под открытой крышкой
    const trayLipShape = roundedRectShape(CASE_W - 0.04, CASE_H - 0.04, 0.22);
    trayLipShape.holes.push(roundedRectPath(CASE_W - 0.22, CASE_H - 0.22, 0.16));
    const trayFrontLip = new THREE.ExtrudeGeometry(trayLipShape, {
        depth: 0.035,
        bevelEnabled: false,
        curveSegments: isMobile ? 4 : 8,
    });
    trayFrontLip.translate(0, 0, -CASE_D / 2 + CASE_TRAY_D - 0.035);
    const caseTray = mergeColored([
        { geo: trayBackWall, color: 0xbcc2ce },
        { geo: trayRim, color: 0xd9dee8 },
        { geo: trayFrontLip, color: 0xffffff },
    ]);
    const trayOutline = new THREE.BoxGeometry(CASE_W - 0.04, CASE_H - 0.04, CASE_TRAY_D);
    trayOutline.translate(0, 0, -CASE_D / 2 + CASE_TRAY_D / 2);
    const caseTrayEdges = new THREE.EdgesGeometry(trayOutline, 24);
    trayOutline.dispose();
    // Тонкая передняя створка frontLid в локальных координатах верхней петли (0, LID_HINGE_Y, LID_HINGE_Z)
    const lidRimShape = roundedRectShape(CASE_W - 0.04, CASE_H - 0.04, 0.22);
    lidRimShape.holes.push(roundedRectPath(CASE_W - 0.22, CASE_H - 0.22, 0.16));
    const lidRim = new THREE.ExtrudeGeometry(lidRimShape, {
        depth: Math.max(0.12, CASE_LID_D - 0.1),
        bevelEnabled: !isMobile,
        bevelThickness: 0.02,
        bevelSize: 0.02,
        bevelSegments: 1,
        curveSegments: isMobile ? 4 : 8,
    });
    lidRim.translate(0, -LID_HINGE_Y, 0.03);
    const lidFrontFace = new THREE.BoxGeometry(CASE_W - 0.1, CASE_H - 0.1, 0.06);
    lidFrontFace.translate(0, -LID_HINGE_Y, CASE_LID_D - 0.03);
    const caseLid = mergePlain([lidRim, lidFrontFace]);
    const lidOutline = new THREE.BoxGeometry(CASE_W - 0.04, CASE_H - 0.04, Math.max(0.16, CASE_LID_D - 0.02));
    lidOutline.translate(0, -LID_HINGE_Y, CASE_LID_D / 2 + 0.01);
    const caseLidEdges = new THREE.EdgesGeometry(lidOutline, 24);
    lidOutline.dispose();
    // Задняя внутренняя карточка-вкладыш внутри задней стенки baseTray (z = -0.80)
    const caseBack = new THREE.PlaneGeometry(CASE_W - 0.36, CASE_H - 0.36);
    caseBack.translate(0, 0, -CASE_D / 2 + CASE_WALL + 0.01);
    // Лицевая J-card крепится изнутри переднего стекла frontLid (в закрытом виде z = +0.58 + 0.21 = +0.79)
    const caseJCard = new THREE.ShapeGeometry(roundedRectShape(JCARD_W, JCARD_H, 0.12, JCARD_X, -LID_HINGE_Y), isMobile ? 4 : 6);
    normalizeUVs(caseJCard);
    caseJCard.translate(0, 0, CASE_LID_D - 0.12);
    // Боковой 3D-корешок внутри левой стенки baseTray
    const caseSpine = new THREE.PlaneGeometry(SPINE_D, JCARD_H);
    caseSpine.rotateY(-Math.PI / 2);
    caseSpine.translate(-CASE_W / 2 + CASE_WALL + 0.025, 0, -CASE_D / 2 + CASE_TRAY_D / 2);
    const geos = {
        shell,
        label,
        plate,
        screws,
        internals,
        hub,
        pack,
        tape,
        segment,
        wrapL,
        wrapR,
        caseTray,
        caseTrayEdges,
        caseLid,
        caseLidEdges,
        caseBack,
        caseJCard,
        caseSpine,
    };
    Object.values(geos).forEach((g) => {
        g.computeBoundingBox();
        g.computeBoundingSphere();
    });
    return geos;
}
function buildEnvironment(renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = new THREE.Scene();
    const sphere = new THREE.SphereGeometry(20, 32, 16);
    const colors = new Float32Array(sphere.getAttribute('position').count * 3);
    const pos = sphere.getAttribute('position');
    const sky = new THREE.Color(0xf4f5f8);
    const ground = new THREE.Color(0x24252b);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
        const t = clamp((pos.getY(i) / 20 + 1) / 2, 0, 1);
        tmp.copy(ground).lerp(sky, Math.pow(t, 0.8));
        colors[i * 3] = tmp.r;
        colors[i * 3 + 1] = tmp.g;
        colors[i * 3 + 2] = tmp.b;
    }
    sphere.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const sphereMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
    env.add(new THREE.Mesh(sphere, sphereMat));
    const panelGeo = new THREE.PlaneGeometry(1, 1);
    const panelMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(5), side: THREE.DoubleSide });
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
function makeTapeTexture() {
    const W = 256;
    const H = 32;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    if (ctx) {
        // Базовый магнитный оксид (тёплый тёмно-коричневый CrO2)
        ctx.fillStyle = '#2a1a12';
        ctx.fillRect(0, 0, W, H);
        // Продольный (горизонтальный вдоль U) градиент объёма и металлического блеска магнитной ленты
        const band = ctx.createLinearGradient(0, 0, 0, H);
        band.addColorStop(0, 'rgba(12, 6, 3, 0.56)');
        band.addColorStop(0.18, 'rgba(255, 204, 164, 0.06)');
        band.addColorStop(0.46, 'rgba(255, 214, 178, 0.16)');
        band.addColorStop(0.78, 'rgba(255, 200, 158, 0.05)');
        band.addColorStop(1, 'rgba(10, 5, 2, 0.6)');
        ctx.fillStyle = band;
        ctx.fillRect(0, 0, W, H);
        // Тонкие непрерывные продольные микродорожки строго вдоль ленты (никаких вертикальных полос)
        ctx.fillStyle = 'rgba(255, 216, 182, 0.11)';
        ctx.fillRect(0, 8, W, 1);
        ctx.fillRect(0, 16, W, 1.2);
        ctx.fillRect(0, 23, W, 1);
        // Вытянутые горизонтальные блики оксида с бесшовным переносом по X — дают плавный ход вдоль ленты при проигрывании и перемотке
        const rnd = mulberry32(41);
        const rows = [6, 11, 15, 20, 25];
        for (let i = 0; i < 14; i++) {
            const len = 24 + rnd() * 34;
            const sx = rnd() * W;
            const sy = rows[i % rows.length] + (rnd() - 0.5) * 1.4;
            const sh = 1.6 + rnd() * 1.4;
            const alpha = 0.16 + rnd() * 0.2;
            const drawStreak = (x0) => {
                const g = ctx.createLinearGradient(x0, 0, x0 + len, 0);
                g.addColorStop(0, 'rgba(255, 214, 178, 0)');
                g.addColorStop(0.35, `rgba(255, 214, 178, ${alpha.toFixed(3)})`);
                g.addColorStop(0.65, `rgba(255, 218, 184, ${(alpha * 0.92).toFixed(3)})`);
                g.addColorStop(1, 'rgba(255, 214, 178, 0)');
                ctx.fillStyle = g;
                ctx.fillRect(x0, sy, len, sh);
            };
            drawStreak(sx);
            if (sx + len > W)
                drawStreak(sx - W);
        }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(TAPE_REPEAT, 1);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}
function makePackTexture() {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (ctx) {
        const rnd = mulberry32(7);
        ctx.fillStyle = '#2a1a12';
        ctx.fillRect(0, 0, size, size);
        for (let r = size / 2; r > 8; r -= 1.5) {
            const l = 12 + rnd() * 10;
            ctx.strokeStyle = `hsl(22, 38%, ${l}%)`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, r, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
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
function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}
function closeCoverImage(img) {
    if (img && typeof ImageBitmap !== 'undefined' && img instanceof ImageBitmap) {
        try {
            img.close();
        }
        catch {
            /* уже закрыт */
        }
    }
}
function drawCoverInto(ctx, img, x, y, w, h, track) {
    const iw = img ? (img instanceof HTMLImageElement ? img.naturalWidth : img.width) : 0;
    const ih = img ? (img instanceof HTMLImageElement ? img.naturalHeight : img.height) : 0;
    if (img && iw > 0 && ih > 0) {
        const scale = Math.max(w / iw, h / ih);
        const sw = w / scale;
        const sh = h / scale;
        const sx = (iw - sw) / 2;
        const sy = (ih - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
        return;
    }
    const size = Math.max(w, h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    drawProceduralCover(ctx, x + (w - size) / 2, y + (h - size) / 2, size, track.title, track.artist);
    ctx.restore();
}
async function loadCoverBitmap(url, resizePx = 384) {
    if (!url)
        return null;
    if (typeof createImageBitmap === 'function') {
        let fetchedBlob = null;
        try {
            const res = await fetch(url);
            if (!res.ok)
                return null;
            const ct = res.headers.get('content-type') ?? '';
            if (ct && !ct.startsWith('image/'))
                return null;
            fetchedBlob = await res.blob();
        }
        catch {
            return null;
        }
        try {
            return await createImageBitmap(fetchedBlob, {
                resizeWidth: resizePx,
                resizeHeight: resizePx,
                resizeQuality: 'medium',
            });
        }
        catch {
            try {
                return await createImageBitmap(fetchedBlob);
            }
            catch {
                /* fallback на HTMLImageElement + decode() из уже скачанного blob (без повторного GET) */
                const blobUrl = URL.createObjectURL(fetchedBlob);
                return new Promise((resolve) => {
                    const img = new Image();
                    img.decoding = 'async';
                    const finish = (result) => {
                        URL.revokeObjectURL(blobUrl);
                        resolve(result);
                    };
                    img.onload = () => {
                        if (typeof img.decode === 'function') {
                            void img.decode().then(() => finish(img)).catch(() => finish(img));
                        }
                        else {
                            finish(img);
                        }
                    };
                    img.onerror = () => finish(null);
                    img.src = blobUrl;
                });
            }
        }
    }
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        img.onload = () => {
            if (typeof img.decode === 'function') {
                void img.decode().then(() => resolve(img)).catch(() => resolve(img));
            }
            else {
                resolve(img);
            }
        };
        img.onerror = () => resolve(null);
        img.src = url;
    });
}
function makeCanvasTexture(canvas, anisotropy, useMipmaps = false) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    // Для слотов сетки GRID mipmaps выключены (без GPU-спайков при скролле),
    // для наклейки активной кассеты в деке включаем mipmaps + trilinear + anisotropy
    tex.generateMipmaps = useMipmaps;
    tex.minFilter = useMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = anisotropy;
    return tex;
}
/**
 * Точная внешняя общая касательная между окружностью катушки (c1, r1) и направляющего ролика (c2, r2).
 * Возвращает точки касания на обеих окружностях и угол внешней нормали nAngle.
 */
function externalCommonTangent(c1x, c1y, r1, c2x, c2y, r2, pickLeft) {
    const dx = c2x - c1x;
    const dy = c2y - c1y;
    const d = Math.hypot(dx, dy);
    const base = Math.atan2(dy, dx);
    const cosA = d > 1e-4 ? clamp((r1 - r2) / d, -1, 1) : 0;
    const alpha = Math.acos(cosA);
    const a1 = base + alpha;
    const a2 = base - alpha;
    const n1x = Math.cos(a1);
    const n2x = Math.cos(a2);
    const nAngle = pickLeft ? (n1x < n2x ? a1 : a2) : n1x > n2x ? a1 : a2;
    const nx = Math.cos(nAngle);
    const ny = Math.sin(nAngle);
    return {
        t1x: c1x + r1 * nx,
        t1y: c1y + r1 * ny,
        t2x: c2x + r2 * nx,
        t2y: c2y + r2 * ny,
        nAngle,
    };
}
function packRadius(fill) {
    const f = clamp(fill, 0, 1);
    return Math.sqrt(PACK_MIN_R * PACK_MIN_R + (PACK_MAX_R * PACK_MAX_R - PACK_MIN_R * PACK_MIN_R) * f);
}
export class CassetteScene {
    host;
    audio;
    caption;
    hint;
    onStateChange;
    onRackChange;
    onTrackVisible;
    onShuffleTracks;
    onMotionChange;
    renderer;
    canvas;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
    gridGroup = new THREE.Group();
    gridContent = new THREE.Group();
    caseLayer = new THREE.Group();
    entityLayer = new THREE.Group();
    fog;
    hemi;
    keyLight;
    rimLight;
    envRT;
    geo;
    baseTapeTex;
    activeTapeTex;
    packTex;
    blankCardTex;
    sharedMats;
    gridCassetteCanvas;
    gridCassetteTex;
    gridInstOpacityAttr;
    gridTrayOpacityAttr;
    gridTrayGeo;
    gridTrayMat;
    gridTrayMesh;
    gridCassetteShellGeo;
    gridCassetteCoreGeo;
    gridCassetteShellMat;
    gridCassetteCoreMat;
    gridCassetteShellMesh;
    gridCassetteCoreMesh;
    prewarmGroup = new THREE.Group();
    anisotropy;
    reducedMotion;
    isMobile;
    pool = [];
    texCache = new Map();
    texUploadQueue = [];
    texUploadSet = new Set();
    deferredCoverTracks = new Set();
    // Сессионный кэш декодированных обложек (URL -> ImageBitmap/HTMLImageElement | null для 404)
    coverCache = new Map();
    coverHighQueue = [];
    coverLowQueue = [];
    coverQueuedSet = new Set();
    coverInFlight = new Set();
    coverWaiters = new Map();
    coverPrefetchCursor = 0;
    coverIdleTimer = 0;
    tracks = [];
    filteredIndices = [];
    activeTag = null;
    state = 'PAUSED';
    activeIndex = -1;
    audioState = null;
    bands = { bass: 0, mid: 0, high: 0, pulse: 0 };
    visible = false;
    running = false;
    disposed = false;
    layoutPending = true;
    lastFrameMs = 0;
    time = 0;
    // раскладка
    viewW = 1;
    viewH = 1;
    canvasLeft = 0;
    canvasTop = 0;
    canvasWidth = 1;
    canvasHeight = 1;
    worldPerPx = 0.02;
    camDist = 30;
    anchorY = 0;
    gridY = 0;
    grid = {
        cols: 4,
        rows: 1,
        scale: 0.34,
        cellW: 4,
        cellH: 3,
        topY: 0,
        bandHalfH: 6,
        gridCenterY: 0,
        scrollMax: 0,
    };
    // вертикальный скролл адаптивной сетки (в world units: 0..scrollMax)
    gridScrollTarget = 0;
    gridScrollCurrent = 0;
    gridScrollVel = 0;
    gridScrollLockUntil = 0;
    gridDim = 0.46;
    touchSamples = [];
    touchStartX = 0;
    touchStartY = 0;
    gridZ = 0;
    gridTiltX = 0;
    gridTiltY = 0;
    gridPxPerUnit = 10;
    lastReconcileKey = '';
    orderVersion = 0;
    initialSnapped = false;
    cachedTopReserve = 88;
    enteringGrid = false;
    stowFreezeUntil = 0;
    pendingStowDragOffsetY = 0;
    pendingStowDragVelY = 0;
    motionActive = false;
    motionHoldUntil = 0;
    // телеметрия (?perf=1 / window.__musicPerf())
    perfEnabled;
    perfLastLogMs = 0;
    perfFrameMsSum = 0;
    perfCpuMsSum = 0;
    perfFrameCount = 0;
    perfGridMsSum = 0;
    perfGridCount = 0;
    perfStowMsSum = 0;
    perfStowCount = 0;
    perfLastCalls = 0;
    perfLastTriangles = 0;
    perfLastTextures = 0;
    perfLastGeometries = 0;
    perfLastVisibleSlots = 0;
    // ввод
    pointerNX = 0;
    pointerNY = 0;
    smoothNX = 0;
    smoothNY = 0;
    gyroX = 0;
    gyroY = 0;
    gyroAt = -1e9;
    gesture = null;
    captureTouch = false;
    dragX = 0;
    dragY = 0;
    skipNod = 0;
    skipNodVel = 0;
    barScrubActive = false;
    barScrubTarget = 0;
    barScrubTilt = 0;
    barScrubTiltVel = 0;
    barSeekPulseDir = 0;
    barSeekPulseStart = 0;
    barSeekPulseVal = 0;
    hoverIndex = -1;
    hoverDirty = false;
    mouseClientX = -1;
    mouseClientY = -1;
    cursor = '';
    // визуал
    isDark = false;
    shellOpacity = 0.26;
    caseShellOpacity = 0.22;
    caseEdgeOpacity = 0.24;
    plateOpacity = 0.52;
    accent = new THREE.Color(0x6d7cff);
    accentCss = '';
    captionKey = '';
    captionTime = '';
    captionProgress = -1;
    captionProgressPct = -1;
    hintShown = false;
    resizeObserver;
    unsubscribeAudio;
    // временные объекты (0 аллокаций в кадре)
    raycaster = new THREE.Raycaster();
    ndc = new THREE.Vector2();
    localRay = new THREE.Ray();
    invMat = new THREE.Matrix4();
    hitPoint = new THREE.Vector3();
    hitBox = new THREE.Box3(new THREE.Vector3(-CW / 2, -CH / 2, -CD / 2), new THREE.Vector3(CW / 2, CH / 2, CD / 2));
    caseHitBox = new THREE.Box3(new THREE.Vector3(-CASE_W / 2, -CASE_H / 2, -CASE_D / 2), new THREE.Vector3(CASE_W / 2, CASE_H / 2, CASE_D / 2));
    activeEntriesScratch = new Set();
    pinnedTexScratch = new Set();
    desiredScratch = [];
    desiredSetScratch = new Set();
    usedFloatRanksScratch = new Set();
    indexBySrcScratch = new Map();
    usedSlotsScratch = new Set();
    boundTracksScratch = new Set();
    boundSrcsScratch = new Set();
    boundRanksScratch = new Set();
    overflowScratch = [];
    caseTargetOut = { scale: 1, opacity: 1, stiffness: 40 };
    casTargetOut = { scale: 1, opacity: 1, stiffness: 44 };
    tmpPos = new THREE.Vector3();
    tmpPos2 = new THREE.Vector3();
    caseForward = new THREE.Vector3();
    gatePos = new THREE.Vector3();
    ctrlPos = new THREE.Vector3();
    arcPosA = new THREE.Vector3();
    arcPosB = new THREE.Vector3();
    tmpQuat = new THREE.Quaternion();
    arcQuat = new THREE.Quaternion();
    bankQuat = new THREE.Quaternion();
    gridQuat = new THREE.Quaternion();
    tmpEuler = new THREE.Euler();
    tmpColor = new THREE.Color();
    instMat = new THREE.Matrix4();
    instScale = new THREE.Vector3();
    constructor(options) {
        this.host = options.host;
        this.audio = options.audio;
        this.caption = options.caption ?? null;
        this.hint = options.hint ?? null;
        this.onStateChange = options.onStateChange;
        this.onRackChange = options.onRackChange;
        this.onTrackVisible = options.onTrackVisible;
        this.onShuffleTracks = options.onShuffleTracks;
        this.onMotionChange = options.onMotionChange;
        this.perfEnabled =
            typeof window !== 'undefined' &&
                new URLSearchParams(window.location.search).get('perf') === '1';
        this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        this.isMobile = detectMobileProfile();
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
        this.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
        this.canvas = this.renderer.domElement;
        this.canvas.className = 'music-canvas';
        this.canvas.setAttribute('aria-hidden', 'true');
        this.host.prepend(this.canvas);
        this.envRT = buildEnvironment(this.renderer);
        this.scene.environment = this.envRT.texture;
        this.fog = new THREE.Fog(0xf5f5f7, 40, 120);
        this.scene.fog = this.fog;
        this.hemi = new THREE.HemisphereLight(0xffffff, 0x3a3a44, 0.9);
        this.keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
        this.keyLight.position.set(6, 10, 14);
        this.rimLight = new THREE.DirectionalLight(0x6d7cff, 1.1);
        this.rimLight.position.set(-10, -5, -8);
        this.scene.add(this.hemi, this.keyLight, this.rimLight);
        this.geo = buildGeometries(this.isMobile);
        this.baseTapeTex = makeTapeTexture();
        this.activeTapeTex = this.baseTapeTex.clone();
        this.activeTapeTex.needsUpdate = true;
        this.packTex = makePackTexture();
        this.blankCardTex = new THREE.DataTexture(new Uint8Array([24, 24, 30, 255]), 1, 1);
        this.blankCardTex.colorSpace = THREE.SRGBColorSpace;
        this.blankCardTex.needsUpdate = true;
        this.sharedMats = this.buildSharedMaterials();
        // Общая запечённая кассета внутри всех закрытых футляров сетки (2 draw call на всю сетку через InstancedMesh)
        const instCanvasScale = this.isMobile ? 0.75 : 1;
        this.gridCassetteCanvas = document.createElement('canvas');
        this.gridCassetteCanvas.width = Math.round(GRID_CASSETTE_W * instCanvasScale);
        this.gridCassetteCanvas.height = Math.round(GRID_CASSETTE_H * instCanvasScale);
        this.gridCassetteTex = makeCanvasTexture(this.gridCassetteCanvas, this.anisotropy, true);
        const opacityBuffer = new Float32Array(POOL_SIZE);
        opacityBuffer.fill(1);
        this.gridInstOpacityAttr = new THREE.InstancedBufferAttribute(opacityBuffer, 1);
        this.gridInstOpacityAttr.setUsage(THREE.DynamicDrawUsage);
        const trayOpacityBuffer = new Float32Array(POOL_SIZE);
        trayOpacityBuffer.fill(1);
        this.gridTrayOpacityAttr = new THREE.InstancedBufferAttribute(trayOpacityBuffer, 1);
        this.gridTrayOpacityAttr.setUsage(THREE.DynamicDrawUsage);
        // Общий задний лоток baseTray для всех видимых футляров (1 draw call на всю сетку)
        this.gridTrayGeo = this.geo.caseTray.clone();
        this.gridTrayGeo.setAttribute('aInstOpacity', this.gridTrayOpacityAttr);
        this.gridTrayMat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            color: 0xd9d6ce,
            roughness: 0.24,
            metalness: 0.04,
            envMapIntensity: 1.05,
            transparent: true,
            opacity: 0.54,
            depthTest: true,
            depthWrite: false,
            side: THREE.FrontSide,
        });
        applyInstancedOpacityShader(this.gridTrayMat);
        this.gridTrayMesh = new THREE.InstancedMesh(this.gridTrayGeo, this.gridTrayMat, POOL_SIZE);
        this.gridTrayMesh.renderOrder = 1.5;
        this.gridTrayMesh.frustumCulled = false;
        this.gridTrayMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.gridTrayMesh.count = 0;
        this.gridTrayMesh.visible = false;
        this.gridCassetteShellGeo = this.geo.shell.clone();
        this.gridCassetteShellGeo.setAttribute('aInstOpacity', this.gridInstOpacityAttr);
        this.gridCassetteCoreGeo = new THREE.PlaneGeometry(CW, CH);
        this.gridCassetteCoreGeo.translate(0, 0, CD / 2 + 0.014);
        this.gridCassetteCoreGeo.setAttribute('aInstOpacity', this.gridInstOpacityAttr);
        this.gridCassetteShellMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.12,
            metalness: 0.02,
            envMapIntensity: 1.15,
            transparent: true,
            opacity: this.shellOpacity,
            depthTest: true,
            depthWrite: false,
            side: THREE.FrontSide,
        });
        applyInstancedOpacityShader(this.gridCassetteShellMat);
        this.gridCassetteCoreMat = new THREE.MeshStandardMaterial({
            map: this.gridCassetteTex,
            roughness: 0.48,
            metalness: 0.05,
            envMapIntensity: 0.45,
            transparent: true,
            opacity: 1,
            depthTest: true,
            depthWrite: false,
            side: THREE.FrontSide,
        });
        applyInstancedOpacityShader(this.gridCassetteCoreMat);
        this.gridCassetteShellMesh = new THREE.InstancedMesh(this.gridCassetteShellGeo, this.gridCassetteShellMat, POOL_SIZE);
        this.gridCassetteShellMesh.renderOrder = 2;
        this.gridCassetteShellMesh.frustumCulled = false;
        this.gridCassetteShellMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.gridCassetteShellMesh.count = 0;
        this.gridCassetteShellMesh.visible = false;
        this.gridCassetteCoreMesh = new THREE.InstancedMesh(this.gridCassetteCoreGeo, this.gridCassetteCoreMat, POOL_SIZE);
        this.gridCassetteCoreMesh.renderOrder = 2.5;
        this.gridCassetteCoreMesh.frustumCulled = false;
        this.gridCassetteCoreMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.gridCassetteCoreMesh.count = 0;
        this.gridCassetteCoreMesh.visible = false;
        this.drawGridCassetteTexture();
        this.caseLayer.add(this.gridTrayMesh);
        this.entityLayer.add(this.gridCassetteShellMesh, this.gridCassetteCoreMesh);
        // Держим opaque + transparent варианты текстурированного MeshStandardMaterial закреплёнными в WebGLPrograms
        const pinMeshA = new THREE.Mesh(this.geo.tape, this.sharedMats.pinOpaqueTextured);
        const pinMeshB = new THREE.Mesh(this.geo.tape, this.sharedMats.pinFadeTextured);
        const pinMeshC = new THREE.Mesh(this.geo.shell, this.sharedMats.shellFull);
        const pinMeshD = new THREE.Mesh(this.geo.caseTray, this.sharedMats.caseShellGrid);
        const pinMeshE = new THREE.Mesh(this.geo.internals, this.sharedMats.internalsOpaque);
        const pinMeshF = new THREE.Mesh(this.geo.screws, this.sharedMats.screwsOpaque);
        const pinMeshG = new THREE.Mesh(this.geo.pack, this.sharedMats.packOpaque);
        const pinMeshH = new THREE.Mesh(this.geo.hub, this.sharedMats.hubOpaque);
        const pinEdges = new THREE.LineSegments(this.geo.caseTrayEdges, this.sharedMats.caseEdgesGrid);
        const pinJCardA = new THREE.Mesh(this.geo.caseJCard, this.sharedMats.pinJCardOpaque);
        const pinJCardB = new THREE.Mesh(this.geo.caseJCard, this.sharedMats.pinJCardFade);
        this.prewarmGroup.add(pinMeshA, pinMeshB, pinMeshC, pinMeshD, pinMeshE, pinMeshF, pinMeshG, pinMeshH, pinEdges, pinJCardA, pinJCardB);
        this.prewarmGroup.visible = false;
        this.gridGroup.add(this.gridContent);
        this.scene.add(this.gridGroup, this.caseLayer, this.entityLayer, this.prewarmGroup);
        this.canvas.addEventListener('pointerdown', this.onPointerDown);
        this.canvas.addEventListener('pointermove', this.onPointerMove);
        this.canvas.addEventListener('pointerup', this.onPointerUp);
        this.canvas.addEventListener('pointercancel', this.onPointerCancel);
        this.canvas.addEventListener('pointerleave', this.onPointerLeave);
        this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
        this.canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
        this.canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
        this.canvas.addEventListener('touchend', this.onTouchEnd, { passive: false });
        this.canvas.addEventListener('touchcancel', this.onTouchEnd, { passive: false });
        this.canvas.addEventListener('webglcontextlost', this.onContextLost);
        window.addEventListener('pointermove', this.onWindowPointerMove, { passive: true });
        window.addEventListener('blur', this.onWindowBlur);
        document.addEventListener('visibilitychange', this.onVisibilityChange);
        this.resizeObserver = new ResizeObserver(() => {
            this.layoutPending = true;
            if (this.running)
                this.layout();
        });
        this.resizeObserver.observe(this.host);
        window.visualViewport?.addEventListener('resize', this.onViewportResize, { passive: true });
        this.unsubscribeAudio = this.audio.subscribe((s) => this.onAudioState(s));
        void document.fonts?.ready.then(() => {
            if (this.disposed)
                return;
            this.drawGridCassetteTexture();
            this.texCache.forEach((entry) => {
                this.enqueueTextureUpdate(entry, entry.trackIndex === this.activeIndex);
            });
        });
        this.host.dataset.cassetteState = this.state;
        window.__musicPerf = () => {
            const stats = this.getPerfStats();
            console.table(stats);
            return stats;
        };
    }
    buildSharedMaterials() {
        // Лёгкий MeshStandardMaterial вместо тяжёлого MeshPhysicalMaterial (clearcoat) для стабильных 60+ FPS
        const shellFull = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.12,
            metalness: 0.02,
            envMapIntensity: 1.15,
            transparent: true,
            opacity: this.shellOpacity,
            depthWrite: false,
            side: THREE.FrontSide,
            emissive: new THREE.Color(0x000000),
        });
        const caseShellGrid = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.1,
            metalness: 0.02,
            envMapIntensity: 1.2,
            transparent: true,
            opacity: this.caseShellOpacity,
            depthWrite: false,
            side: THREE.FrontSide,
            emissive: new THREE.Color(0x000000),
        });
        return {
            screwsOpaque: new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.32,
                metalness: 0.85,
                transparent: false,
                depthWrite: true,
            }),
            internalsOpaque: new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.4,
                metalness: 0.1,
                transparent: false,
                depthWrite: true,
            }),
            hubOpaque: new THREE.MeshStandardMaterial({
                color: 0xf7f7f9,
                roughness: 0.3,
                metalness: 0,
                transparent: false,
                depthWrite: true,
            }),
            packOpaque: new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: this.packTex,
                roughness: 0.34,
                metalness: 0.12,
                transparent: false,
                depthWrite: true,
            }),
            idleTapeOpaque: new THREE.MeshStandardMaterial({
                map: this.baseTapeTex,
                roughness: 0.4,
                metalness: 0.1,
                transparent: false,
                depthWrite: true,
                side: THREE.DoubleSide,
            }),
            activeTapeOpaque: new THREE.MeshStandardMaterial({
                map: this.activeTapeTex,
                roughness: 0.4,
                metalness: 0.1,
                transparent: false,
                depthWrite: true,
                side: THREE.DoubleSide,
            }),
            shellFull,
            plateFull: new THREE.MeshStandardMaterial({
                color: 0xf0f0f3,
                roughness: 0.42,
                metalness: 0,
                transparent: true,
                opacity: this.plateOpacity,
                depthWrite: false,
                side: THREE.FrontSide,
            }),
            caseShellGrid,
            caseEdgesGrid: new THREE.LineBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: this.caseEdgeOpacity,
                depthWrite: false,
            }),
            pinOpaqueTextured: new THREE.MeshStandardMaterial({
                map: this.packTex,
                roughness: 0.52,
                metalness: 0,
                transparent: false,
                depthWrite: true,
                side: THREE.DoubleSide,
            }),
            pinFadeTextured: new THREE.MeshStandardMaterial({
                map: this.packTex,
                roughness: 0.52,
                metalness: 0,
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
            }),
            pinJCardOpaque: new THREE.MeshStandardMaterial({
                map: this.blankCardTex,
                roughness: 0.52,
                metalness: 0,
                envMapIntensity: 0.5,
                transparent: false,
                depthTest: true,
                depthWrite: true,
                alphaTest: 0.5,
                side: THREE.DoubleSide,
            }),
            pinJCardFade: new THREE.MeshStandardMaterial({
                map: this.blankCardTex,
                roughness: 0.52,
                metalness: 0,
                envMapIntensity: 0.5,
                transparent: true,
                depthTest: true,
                depthWrite: true,
                alphaTest: 0.5,
                side: THREE.DoubleSide,
            }),
        };
    }
    applyThemeToSharedMaterials() {
        const dark = this.isDark;
        const sm = this.sharedMats;
        sm.shellFull.color.set(dark ? 0xd2d6e0 : 0xffffff);
        sm.shellFull.opacity = this.shellOpacity;
        sm.plateFull.color.set(dark ? 0x262830 : 0xf0f0f3);
        sm.plateFull.opacity = this.plateOpacity;
        sm.internalsOpaque.color.set(dark ? 0xc2c6d0 : 0xffffff);
        sm.hubOpaque.color.set(dark ? 0xdcdfe6 : 0xf7f7f9);
        sm.screwsOpaque.color.set(dark ? 0xd6d9e0 : 0xffffff);
        sm.caseShellGrid.color.set(dark ? 0xcfd4e0 : 0xffffff);
        sm.caseShellGrid.opacity = this.caseShellOpacity;
        sm.caseEdgesGrid.color.set(dark ? 0xe5e9f5 : 0x20222a);
        sm.caseEdgesGrid.opacity = this.caseEdgeOpacity;
        this.gridCassetteShellMat.color.set(dark ? 0xd2d6e0 : 0xffffff);
        this.gridCassetteShellMat.opacity = this.shellOpacity;
        this.gridTrayMat.color.set(dark ? 0x3a404f : 0xd9d6ce);
        this.gridTrayMat.opacity = dark ? 0.58 : 0.54;
    }
    // ───────────────────────────── публичный API ─────────────────────────────
    setTracks(tracks) {
        const sameOrder = tracks.length === this.tracks.length && tracks.every((t, i) => this.tracks[i]?.src === t.src);
        const hadTracks = this.tracks.length > 0 && this.pool.length > 0;
        this.tracks = tracks;
        if (tracks.length === 0) {
            this.filteredIndices = [];
            this.activeTag = null;
            this.pool.forEach((e) => this.unbindSlot(e));
            this.syncGridCassetteInstances();
            this.lastReconcileKey = '';
            this.syncLoop();
            this.onRackChange?.();
            return;
        }
        const firstPoolInit = this.pool.length === 0;
        this.ensurePool();
        this.rebuildFilteredIndices();
        if (sameOrder) {
            for (const e of this.pool) {
                if (e.track && e.texEntry)
                    this.syncCachedCover(e.texEntry, e.track);
            }
            this.onRackChange?.();
            return;
        }
        this.orderVersion++;
        this.lastReconcileKey = '';
        // Плавное переупорядочивание (шаффл): сохраняем текущие 3D-координаты слотов для плавного перелёта пружиной
        if (hadTracks && !firstPoolInit) {
            const indexBySrc = this.indexBySrcScratch;
            indexBySrc.clear();
            for (let i = 0; i < tracks.length; i++) {
                const tr = tracks[i];
                if (tr)
                    indexBySrc.set(tr.src, i);
            }
            for (const e of this.pool) {
                if (e.trackIndex < 0 || e.trackSrc.length === 0)
                    continue;
                const newIdx = indexBySrc.get(e.trackSrc);
                if (newIdx === undefined) {
                    this.unbindSlot(e);
                    continue;
                }
                e.trackIndex = newIdx;
                e.track = tracks[newIdx] ?? null;
                e.gridRank = this.filteredIndices.indexOf(newIdx);
                if (e.role === 'front') {
                    this.activeIndex = newIdx;
                }
                if (e.caseRole === 'slot') {
                    e.gridSettled = false;
                }
                if (e.texEntry && e.texEntry.trackIndex !== newIdx) {
                    e.texEntry.trackIndex = newIdx;
                    this.enqueueTextureUpdate(e.texEntry, newIdx === this.activeIndex);
                }
            }
            // Если шаффл вызван внутри enterGrid(), раскладка и reconcilePool(true) выполнятся ровно один раз там
            if (this.enteringGrid) {
                return;
            }
            this.updateGridLayout();
            this.motionHoldUntil = Math.max(this.motionHoldUntil, performance.now() + 360);
            if (this.state !== 'PLAYING') {
                this.centerGridOnActive(true);
            }
            this.syncGridWorldMatrix();
            this.reconcilePool(true);
            this.onRackChange?.();
            return;
        }
        this.layoutPending = true;
        this.layout();
        this.centerGridOnActive(true);
        this.reconcilePool(true);
        this.snapGrid();
        this.pool.forEach((e) => {
            if (e.trackIndex >= 0)
                this.snapEntity(e);
        });
        this.syncGridCassetteInstances();
        this.initialSnapped = true;
        this.updateHintVisibility();
        this.syncLoop();
        this.onRackChange?.();
        if (firstPoolInit) {
            const savedRootVis = this.pool.map((e) => e.root.visible);
            const savedCaseVis = this.pool.map((e) => e.caseRoot.visible);
            try {
                this.prewarmGroup.visible = true;
                for (const e of this.pool) {
                    e.root.visible = true;
                    e.caseRoot.visible = true;
                }
                this.instMat.identity();
                this.gridTrayMesh.setMatrixAt(0, this.instMat);
                this.gridTrayOpacityAttr.array[0] = 1;
                this.gridTrayMesh.count = 1;
                this.gridTrayMesh.visible = true;
                this.gridTrayMesh.instanceMatrix.needsUpdate = true;
                this.gridTrayOpacityAttr.needsUpdate = true;
                this.gridCassetteShellMesh.setMatrixAt(0, this.instMat);
                this.gridCassetteCoreMesh.setMatrixAt(0, this.instMat);
                this.gridInstOpacityAttr.array[0] = 1;
                this.gridCassetteShellMesh.count = 1;
                this.gridCassetteCoreMesh.count = 1;
                this.gridCassetteShellMesh.visible = true;
                this.gridCassetteCoreMesh.visible = true;
                this.gridCassetteShellMesh.instanceMatrix.needsUpdate = true;
                this.gridCassetteCoreMesh.instanceMatrix.needsUpdate = true;
                this.gridInstOpacityAttr.needsUpdate = true;
                this.renderer.compile(this.scene, this.camera);
            }
            catch {
                /* прогрев шейдеров не обязателен */
            }
            finally {
                this.prewarmGroup.visible = false;
                this.pool.forEach((e, i) => {
                    e.root.visible = savedRootVis[i] ?? false;
                    e.caseRoot.visible = savedCaseVis[i] ?? false;
                });
                this.syncGridCassetteInstances();
            }
        }
    }
    updateTrack(track) {
        const entry = this.texCache.get(track.src);
        if (entry) {
            entry.track = track;
            this.syncCachedCover(entry, track);
            this.enqueueTextureUpdate(entry, entry.trackIndex === this.activeIndex);
        }
        const slot = this.pool.find((e) => e.track === track);
        if (slot && !slot.texEntry) {
            this.bindSlotTextures(slot, track, slot.trackIndex);
        }
    }
    setTagFilter(tag) {
        const normalized = tag && tag.trim().length > 0 ? tag.trim() : null;
        if (normalized === this.activeTag)
            return;
        this.activeTag = normalized;
        this.rebuildFilteredIndices();
        this.updateGridLayout();
        this.gridScrollVel = 0;
        this.touchSamples.length = 0;
        this.hoverIndex = -1;
        this.centerGridOnActive(true);
        this.lastReconcileKey = '';
        this.reconcilePool(true);
        this.onRackChange?.();
    }
    openGrid() {
        this.enterGrid();
    }
    exitGrid() {
        if (this.state !== 'GRID')
            return;
        this.dismissHint();
        this.audio.unlock(false);
        this.setState(this.audio.isPlaying ? 'PLAYING' : 'PAUSED');
    }
    toggleGrid() {
        if (this.state === 'GRID') {
            this.exitGrid();
        }
        else {
            this.enterGrid();
        }
    }
    setProgressBarScrub(active, signedSpeed) {
        this.barScrubActive = active;
        this.barScrubTarget = active ? clamp(signedSpeed, -1, 1) : 0;
        if (active) {
            this.barSeekPulseDir = 0;
            this.barSeekPulseVal = 0;
        }
    }
    pulseProgressBarSeek(direction) {
        this.barSeekPulseDir = direction;
        this.barSeekPulseStart = performance.now();
        this.barSeekPulseVal = direction;
    }
    isGridScrollLocked() {
        return this.state !== 'GRID' || this.gesture?.kind === 'cassette' || performance.now() < this.gridScrollLockUntil;
    }
    scrollGridByRows(deltaRows) {
        if (this.isGridScrollLocked() || this.grid.scrollMax <= 0.01)
            return;
        this.gridScrollTarget = clamp(this.gridScrollTarget + deltaRows * this.grid.cellH, 0, this.grid.scrollMax);
        this.gridScrollVel = 0;
        this.hoverIndex = -1;
        this.dismissHint();
    }
    isRackScrollable() {
        return this.state === 'GRID' && this.grid.scrollMax > 0.01;
    }
    getRackScrollNorm() {
        if (this.grid.scrollMax <= 0.01)
            return 0;
        return clamp(this.gridScrollCurrent / this.grid.scrollMax, 0, 1);
    }
    setRackScrollNorm(norm) {
        if (this.state !== 'GRID' || this.gesture?.kind === 'cassette' || this.grid.scrollMax <= 0.01)
            return;
        this.gridScrollTarget = clamp(norm, 0, 1) * this.grid.scrollMax;
        this.gridScrollVel = 0;
        this.hoverIndex = -1;
    }
    setVisible(visible) {
        this.visible = visible;
        if (visible) {
            this.refreshCanvasRect();
            this.updateHintVisibility();
            this.scheduleIdleCoverPrefetch();
        }
        else {
            this.cancelIdleCoverPrefetch();
            if (this.motionActive) {
                this.motionActive = false;
                this.onMotionChange?.(false);
            }
        }
        this.syncLoop();
    }
    setTheme(isDark, bgCss) {
        this.isDark = isDark;
        try {
            this.fog.color.setStyle(bgCss);
        }
        catch {
            this.fog.color.set(isDark ? 0x07070a : 0xfaf9fc);
        }
        this.hemi.intensity = isDark ? 0.56 : 0.95;
        this.hemi.groundColor.set(isDark ? 0x101016 : 0x4a4a55);
        this.keyLight.intensity = isDark ? 1.32 : 1.7;
        this.shellOpacity = isDark ? 0.22 : 0.28;
        this.caseShellOpacity = isDark ? 0.18 : 0.22;
        this.caseEdgeOpacity = isDark ? 0.28 : 0.2;
        this.plateOpacity = isDark ? 0.56 : 0.5;
        this.applyThemeToSharedMaterials();
        this.drawGridCassetteTexture();
        this.pool.forEach((e) => {
            this.applyThemeToEntity(e);
        });
        this.texCache.forEach((entry) => {
            this.enqueueTextureUpdate(entry, entry.trackIndex === this.activeIndex);
        });
    }
    setAccent(cssColor) {
        if (!cssColor || cssColor === this.accentCss)
            return;
        this.accentCss = cssColor;
        try {
            this.tmpColor.setStyle(cssColor);
            this.accent.copy(this.tmpColor);
            this.rimLight.color.copy(this.accent);
            for (const e of this.pool) {
                if (e.lift > 0.001)
                    e.lastLift = -1;
            }
        }
        catch {
            /* нераспознанный цвет */
        }
    }
    setAudioBands(bands) {
        this.bands = bands;
    }
    setTilt(x, y) {
        this.gyroX = clamp(x, -1, 1);
        this.gyroY = clamp(y, -1, 1);
        this.gyroAt = performance.now();
    }
    getState() {
        return this.state;
    }
    isStowTransitionActive() {
        return this.isSceneBusyForTextures();
    }
    isStowFrozen() {
        return performance.now() < this.stowFreezeUntil;
    }
    isSceneBusyForTextures() {
        if (this.isStowFrozen())
            return true;
        for (const e of this.pool) {
            if (e.flightMode === 'stow')
                return true;
        }
        if (this.state === 'GRID') {
            const cellH = Math.max(0.1, this.grid.cellH);
            if (this.gesture?.mode === 'pan' ||
                Math.abs(this.gridScrollVel) > cellH * 1.1 ||
                Math.abs(this.gridScrollTarget - this.gridScrollCurrent) > cellH * 0.14) {
                return true;
            }
        }
        return false;
    }
    syncMotionState(hasFlight, hasUnsettledGrid) {
        const nowMs = performance.now();
        const isScrollingGrid = this.state === 'GRID' &&
            (this.gesture?.mode === 'pan' ||
                Math.abs(this.gridScrollVel) > 0.05 ||
                Math.abs(this.gridScrollTarget - this.gridScrollCurrent) > 0.02);
        const nextActive = this.visible && (hasFlight || isScrollingGrid || hasUnsettledGrid || nowMs < this.motionHoldUntil);
        if (nextActive !== this.motionActive) {
            this.motionActive = nextActive;
            this.onMotionChange?.(nextActive);
        }
    }
    refreshCanvasRect() {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            this.canvasLeft = rect.left;
            this.canvasTop = rect.top;
            this.canvasWidth = rect.width;
            this.canvasHeight = rect.height;
        }
    }
    getPerfStats() {
        const avgFrameMs = this.perfFrameCount > 0 ? this.perfFrameMsSum / this.perfFrameCount : 0;
        const avgCpuMs = this.perfFrameCount > 0 ? this.perfCpuMsSum / this.perfFrameCount : 0;
        const avgGridFrameMs = this.perfGridCount > 0 ? this.perfGridMsSum / this.perfGridCount : 0;
        const avgStowFrameMs = this.perfStowCount > 0 ? this.perfStowMsSum / this.perfStowCount : 0;
        return {
            state: this.state,
            calls: this.perfLastCalls,
            triangles: this.perfLastTriangles,
            textures: this.perfLastTextures,
            geometries: this.perfLastGeometries,
            visibleSlots: this.perfLastVisibleSlots,
            poolSize: this.pool.length,
            fps: avgFrameMs > 0.1 ? Math.round((1000 / avgFrameMs) * 10) / 10 : 0,
            avgFrameMs: Math.round(avgFrameMs * 100) / 100,
            avgCpuMs: Math.round(avgCpuMs * 100) / 100,
            avgGridFrameMs: Math.round(avgGridFrameMs * 100) / 100,
            avgStowFrameMs: Math.round(avgStowFrameMs * 100) / 100,
            bgMotionThrottled: this.motionActive,
            pixelRatio: this.renderer.getPixelRatio(),
        };
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        if (this.motionActive) {
            this.motionActive = false;
            this.onMotionChange?.(false);
        }
        delete window.__musicPerf;
        this.renderer.setAnimationLoop(null);
        this.running = false;
        this.resizeObserver.disconnect();
        this.unsubscribeAudio();
        if (this.gesture?.scrubbing)
            this.audio.endScrub();
        this.canvas.removeEventListener('pointerdown', this.onPointerDown);
        this.canvas.removeEventListener('pointermove', this.onPointerMove);
        this.canvas.removeEventListener('pointerup', this.onPointerUp);
        this.canvas.removeEventListener('pointercancel', this.onPointerCancel);
        this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
        this.canvas.removeEventListener('wheel', this.onWheel);
        this.canvas.removeEventListener('touchstart', this.onTouchStart);
        this.canvas.removeEventListener('touchmove', this.onTouchMove);
        this.canvas.removeEventListener('touchend', this.onTouchEnd);
        this.canvas.removeEventListener('touchcancel', this.onTouchEnd);
        this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
        window.removeEventListener('pointermove', this.onWindowPointerMove);
        window.removeEventListener('blur', this.onWindowBlur);
        window.visualViewport?.removeEventListener('resize', this.onViewportResize);
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        this.pool.forEach((e) => this.disposeEntity(e));
        this.pool = [];
        this.cancelIdleCoverPrefetch();
        this.caseLayer.remove(this.gridTrayMesh);
        this.gridTrayMesh.dispose();
        this.gridTrayGeo.dispose();
        this.gridTrayMat.dispose();
        this.entityLayer.remove(this.gridCassetteShellMesh, this.gridCassetteCoreMesh);
        this.gridCassetteShellMesh.dispose();
        this.gridCassetteCoreMesh.dispose();
        this.gridCassetteShellGeo.dispose();
        this.gridCassetteCoreGeo.dispose();
        this.gridCassetteShellMat.dispose();
        this.gridCassetteCoreMat.dispose();
        this.gridCassetteTex.dispose();
        this.texUploadQueue.length = 0;
        this.texUploadSet.clear();
        this.deferredCoverTracks.clear();
        this.coverHighQueue.length = 0;
        this.coverLowQueue.length = 0;
        this.coverQueuedSet.clear();
        this.coverInFlight.clear();
        this.coverWaiters.clear();
        this.texCache.forEach((entry) => this.disposeTextureEntry(entry));
        this.texCache.clear();
        this.coverCache.forEach((img) => closeCoverImage(img));
        this.coverCache.clear();
        Object.values(this.sharedMats).forEach((m) => m.dispose());
        Object.values(this.geo).forEach((g) => g.dispose());
        this.baseTapeTex.dispose();
        this.activeTapeTex.dispose();
        this.packTex.dispose();
        this.blankCardTex.dispose();
        this.envRT.dispose();
        this.scene.environment = null;
        this.renderer.dispose();
        this.canvas.remove();
    }
    // ───────────────────────────── стейт-машина ─────────────────────────────
    setState(next) {
        if (next === this.state)
            return;
        this.state = next;
        this.host.dataset.cassetteState = next;
        if (next === 'GRID') {
            this.updateGridLayout();
            this.centerGridOnActive(true);
            this.gridScrollVel = 0;
            this.touchSamples.length = 0;
            this.syncGridWorldMatrix();
            const frontSlot = this.pool.find((e) => e.role === 'front' && e.trackIndex === this.activeIndex);
            if (frontSlot) {
                frontSlot.caseRole = 'slot';
                frontSlot.pendingCaseRole = 'slot';
                frontSlot.caseSwitchAt = 0;
                frontSlot.gridSettled = false;
            }
        }
        else if (next === 'PAUSED') {
            this.centerGridOnActive(true);
            this.gridScrollVel = 0;
            this.touchSamples.length = 0;
            this.hoverIndex = -1;
        }
        else {
            this.hoverIndex = -1;
        }
        this.lastReconcileKey = '';
        this.reconcilePool(true);
        this.onStateChange?.(next);
        this.onRackChange?.();
    }
    onAudioState(s) {
        this.audioState = s;
        if (this.enteringGrid) {
            this.activeIndex = s.currentIndex;
            return;
        }
        if (s.currentIndex !== this.activeIndex) {
            const prev = this.findSlotByTrack(this.activeIndex);
            this.activeIndex = s.currentIndex;
            if (prev) {
                prev.lastOpacity = -1;
                prev.lastCaseOpacity = -1;
            }
            if (this.state === 'PAUSED') {
                this.centerGridOnActive(true);
            }
            this.lastReconcileKey = '';
            this.reconcilePool(true);
            const next = this.findSlotByTrack(this.activeIndex);
            if (next) {
                next.lastOpacity = -1;
                next.lastCaseOpacity = -1;
                if (next.texEntry?.dirty)
                    this.enqueueTextureUpdate(next.texEntry, true);
            }
        }
        if (s.isPlaying && s.currentIndex >= 0 && this.state !== 'PLAYING') {
            this.setState('PLAYING');
        }
        else if (!s.isPlaying && !s.scrubbing && this.state === 'PLAYING' && !this.gesture?.scrubbing) {
            // На паузе кассета остаётся в центральной деке (убираем в сетку только свайпом вниз или кнопкой Grid)
            this.setState('PAUSED');
        }
    }
    cassetteRoleFor(trackIndex) {
        return trackIndex >= 0 && trackIndex === this.activeIndex && this.state !== 'GRID' ? 'front' : 'inCase';
    }
    caseRoleFor() {
        return this.state === 'PLAYING' ? 'float' : 'slot';
    }
    onCassetteRoleChanged(e, prev) {
        const now = this.time;
        e.flightFromPos.copy(e.pos);
        e.flightFromQuat.copy(e.quat);
        e.flightFromScale = e.scale;
        e.flightT = 0;
        e.vel.set(0, 0, 0);
        if (prev === 'front' && e.role === 'inCase') {
            e.flyingHome = true;
            e.flightMode = 'stow';
            e.flightDur = 0.72;
            e.stowCarryY = 0;
            const residualY = this.pendingStowDragOffsetY < 0 ? this.pendingStowDragOffsetY - (e.pos.y - this.anchorY) : 0;
            e.stowVelY = clamp(this.pendingStowDragVelY + clamp(residualY * 4, -6, 0), -22, 0);
            this.pendingStowDragOffsetY = 0;
            this.pendingStowDragVelY = 0;
            this.stowFreezeUntil = Math.max(this.stowFreezeUntil, performance.now() + 145);
            e.root.visible = true;
            e.lastOpacity = -1;
            e.pendingSfx = 'drop';
            e.sfxDeadline = now + 2.2;
        }
        else if (e.role === 'front' && prev === 'inCase') {
            e.flyingHome = false;
            e.flightMode = 'eject';
            e.flightDur = 0.68;
            e.stowCarryY = 0;
            e.stowVelY = 0;
            e.root.visible = true;
            e.opacity = Math.max(e.opacity, Math.max(0.35, e.caseOpacity));
            e.lastOpacity = -1;
            // Придерживаем коробку в слоте на долю секунды, пока открывается крышка и кассета выходит вперёд по +Z
            e.caseSwitchAt = Math.max(e.caseSwitchAt, now + 0.24);
            e.pendingSfx = 'insert';
            e.sfxDeadline = now + 2.2;
        }
    }
    handleTap() {
        this.dismissHint();
        this.audio.unlock(false);
        this.audio.playSfx('tick', 0.65);
        if (this.state === 'PLAYING') {
            this.audio.pause();
            this.setState('PAUSED');
        }
        else {
            this.audio.play();
        }
    }
    enterGrid(releaseDragOffsetY = 0, releaseDragVelY = 0) {
        if (this.state === 'GRID')
            return;
        this.dismissHint();
        this.audio.unlock(false);
        const shouldShuffle = this.tracks.length > 1;
        const nowMs = performance.now();
        this.gridScrollLockUntil = nowMs + 260;
        this.stowFreezeUntil = Math.max(this.stowFreezeUntil, nowMs + 145);
        this.motionHoldUntil = Math.max(this.motionHoldUntil, nowMs + 420);
        this.syncMotionState(true, true);
        this.pendingStowDragOffsetY = releaseDragOffsetY;
        this.pendingStowDragVelY = releaseDragVelY;
        this.gridScrollVel = 0;
        this.touchSamples.length = 0;
        this.hoverIndex = -1;
        this.enteringGrid = true;
        try {
            this.state = 'GRID';
            this.host.dataset.cassetteState = 'GRID';
            if (shouldShuffle) {
                this.onShuffleTracks?.();
            }
            this.updateGridLayout();
            this.centerGridOnActive(true);
            this.syncGridWorldMatrix();
            const frontSlot = this.pool.find((e) => e.role === 'front' && e.trackIndex === this.activeIndex);
            if (frontSlot) {
                frontSlot.caseRole = 'slot';
                frontSlot.pendingCaseRole = 'slot';
                frontSlot.caseSwitchAt = 0;
                frontSlot.gridSettled = false;
            }
            this.lastReconcileKey = '';
            this.reconcilePool(true);
            this.onStateChange?.('GRID');
            this.onRackChange?.();
        }
        finally {
            this.enteringGrid = false;
        }
        if (this.audio.isPlaying)
            this.audio.pause();
    }
    selectIndex(trackIndex) {
        this.dismissHint();
        this.audio.unlock(false);
        const startDelayMs = this.state === 'GRID' ? 360 : 0;
        if (trackIndex === this.activeIndex) {
            this.audio.play(startDelayMs);
            return;
        }
        const dir = this.activeIndex < 0 || trackIndex >= this.activeIndex ? 1 : -1;
        this.audio.playIndex(trackIndex, true, dir, startDelayMs);
    }
    // ───────────────────────────── пул сущностей + LRU-кэш текстур ─────────────────────────────
    findSlotByTrack(trackIndex) {
        if (trackIndex < 0)
            return undefined;
        return this.pool.find((e) => e.trackIndex === trackIndex);
    }
    ensurePool() {
        if (this.pool.length >= POOL_SIZE)
            return;
        for (let s = this.pool.length; s < POOL_SIZE; s++) {
            this.pool.push(this.createPoolSlot(s));
        }
    }
    rebuildFilteredIndices() {
        const out = [];
        const tag = this.activeTag;
        for (let i = 0; i < this.tracks.length; i++) {
            const tr = this.tracks[i];
            if (!tr)
                continue;
            if (tag === null || tr.tag === tag)
                out.push(i);
        }
        if (out.length === 0 && tag !== null && this.tracks.length > 0) {
            this.activeTag = null;
            for (let i = 0; i < this.tracks.length; i++)
                out.push(i);
        }
        this.filteredIndices = out;
    }
    centerGridOnActive(immediate) {
        const max = this.grid.scrollMax;
        if (max <= 0.01) {
            this.gridScrollTarget = 0;
            this.gridScrollCurrent = 0;
            this.gridScrollVel = 0;
            return;
        }
        const rank = this.filteredIndices.indexOf(this.activeIndex);
        let target = clamp(this.gridScrollTarget, 0, max);
        if (rank >= 0) {
            const row = Math.floor(rank / Math.max(1, this.grid.cols));
            target = clamp(row * this.grid.cellH - this.grid.topY, 0, max);
        }
        this.gridScrollTarget = target;
        this.gridScrollVel = 0;
        if (immediate) {
            this.gridScrollCurrent = target;
        }
    }
    createPoolSlot(slotId) {
        const shellMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.12,
            metalness: 0.02,
            envMapIntensity: 1.15,
            transparent: true,
            opacity: this.shellOpacity,
            depthWrite: false,
            side: THREE.FrontSide,
            emissive: new THREE.Color(0x000000),
        });
        const plateMat = new THREE.MeshStandardMaterial({
            color: 0xf0f0f3,
            roughness: 0.42,
            metalness: 0,
            transparent: true,
            opacity: this.plateOpacity,
            depthWrite: false,
            side: THREE.FrontSide,
        });
        const caseShellMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.1,
            metalness: 0.02,
            envMapIntensity: 1.2,
            transparent: true,
            opacity: this.caseShellOpacity,
            depthWrite: false,
            side: THREE.FrontSide,
            emissive: new THREE.Color(0x000000),
        });
        const mats = {
            shell: shellMat,
            label: new THREE.MeshStandardMaterial({
                map: this.blankCardTex,
                roughness: 0.5,
                metalness: 0,
                envMapIntensity: 0.45,
                transparent: false,
                depthWrite: true,
                alphaTest: 0.08,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1,
            }),
            plate: plateMat,
            screws: new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.32,
                metalness: 0.85,
                transparent: true,
                depthWrite: true,
            }),
            internals: new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.4,
                metalness: 0.1,
                transparent: true,
                depthWrite: true,
            }),
            hub: new THREE.MeshStandardMaterial({
                color: 0xf7f7f9,
                roughness: 0.3,
                metalness: 0,
                transparent: true,
                depthWrite: true,
            }),
            pack: new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: this.packTex,
                roughness: 0.34,
                metalness: 0.12,
                transparent: true,
                depthWrite: true,
            }),
            tape: new THREE.MeshStandardMaterial({
                map: this.baseTapeTex,
                roughness: 0.4,
                metalness: 0.1,
                transparent: true,
                depthWrite: true,
                side: THREE.DoubleSide,
            }),
            caseShell: caseShellMat,
            caseEdges: new THREE.LineBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: this.caseEdgeOpacity,
                depthWrite: false,
            }),
            caseBack: new THREE.MeshStandardMaterial({
                map: this.blankCardTex,
                roughness: 0.72,
                metalness: 0,
                envMapIntensity: 0.35,
                transparent: false,
                depthWrite: true,
                side: THREE.DoubleSide,
            }),
            caseJCard: new THREE.MeshStandardMaterial({
                map: this.blankCardTex,
                roughness: 0.52,
                metalness: 0,
                envMapIntensity: 0.5,
                transparent: false,
                depthTest: true,
                depthWrite: true,
                alphaTest: 0.5,
                side: THREE.DoubleSide,
            }),
            caseSpine: new THREE.MeshStandardMaterial({
                map: this.blankCardTex,
                roughness: 0.52,
                metalness: 0,
                envMapIntensity: 0.45,
                transparent: false,
                depthWrite: true,
                side: THREE.DoubleSide,
            }),
        };
        const root = new THREE.Group();
        const addCassettePart = (geo, mat, order, isStatic = true) => {
            const m = new THREE.Mesh(geo, mat);
            m.renderOrder = order;
            m.matrixAutoUpdate = false;
            if (isStatic)
                m.updateMatrix();
            root.add(m);
            return m;
        };
        const sm = this.sharedMats;
        const internalsMesh = addCassettePart(this.geo.internals, sm.internalsOpaque, 1, true);
        const packL = addCassettePart(this.geo.pack, sm.packOpaque, 1, false);
        const packR = addCassettePart(this.geo.pack, sm.packOpaque, 1, false);
        const hubL = addCassettePart(this.geo.hub, sm.hubOpaque, 2, false);
        const hubR = addCassettePart(this.geo.hub, sm.hubOpaque, 2, false);
        const tapeMesh = addCassettePart(this.geo.tape, sm.idleTapeOpaque, 1, true);
        const segL = addCassettePart(this.geo.segment, sm.idleTapeOpaque, 1, false);
        const segR = addCassettePart(this.geo.segment, sm.idleTapeOpaque, 1, false);
        const wrapL = addCassettePart(this.geo.wrapL, sm.idleTapeOpaque, 1, false);
        const wrapR = addCassettePart(this.geo.wrapR, sm.idleTapeOpaque, 1, false);
        const shellMesh = addCassettePart(this.geo.shell, sm.shellFull, 3, true);
        const plateMesh = addCassettePart(this.geo.plate, sm.plateFull, 4, true);
        addCassettePart(this.geo.label, mats.label, 5, true);
        const screwsMesh = addCassettePart(this.geo.screws, sm.screwsOpaque, 5, true);
        packL.position.set(-HUB_X, HUB_Y, 0);
        packR.position.set(HUB_X, HUB_Y, 0);
        hubL.position.set(-HUB_X, HUB_Y, 0);
        hubR.position.set(HUB_X, HUB_Y, 0);
        hubL.scale.set(1, 1, 1.06);
        hubR.scale.set(1, 1, 1.06);
        wrapL.position.set(-ROLLER_X, ROLLER_Y, 0);
        wrapR.position.set(ROLLER_X, ROLLER_Y, 0);
        packL.updateMatrix();
        packR.updateMatrix();
        hubL.updateMatrix();
        hubR.updateMatrix();
        segL.updateMatrix();
        segR.updateMatrix();
        wrapL.updateMatrix();
        wrapR.updateMatrix();
        const caseRoot = new THREE.Group();
        const addToGroup = (parent, geo, mat, order) => {
            const m = new THREE.Mesh(geo, mat);
            m.renderOrder = order;
            m.matrixAutoUpdate = false;
            m.updateMatrix();
            parent.add(m);
            return m;
        };
        const caseBackMesh = addToGroup(caseRoot, this.geo.caseBack, mats.caseBack, 1);
        const caseSpineMesh = addToGroup(caseRoot, this.geo.caseSpine, mats.caseSpine, 6);
        const caseTrayMesh = addToGroup(caseRoot, this.geo.caseTray, sm.caseShellGrid, 1.5);
        caseTrayMesh.visible = false;
        const trayEdges = new THREE.LineSegments(this.geo.caseTrayEdges, sm.caseEdgesGrid);
        trayEdges.renderOrder = 8;
        trayEdges.matrixAutoUpdate = false;
        trayEdges.updateMatrix();
        trayEdges.visible = false;
        caseRoot.add(trayEdges);
        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, LID_HINGE_Y, LID_HINGE_Z);
        lidPivot.matrixAutoUpdate = false;
        lidPivot.updateMatrix();
        const caseJCardMesh = addToGroup(lidPivot, this.geo.caseJCard, mats.caseJCard, 0);
        const caseLidMesh = addToGroup(lidPivot, this.geo.caseLid, sm.caseShellGrid, 7);
        const lidEdges = new THREE.LineSegments(this.geo.caseLidEdges, sm.caseEdgesGrid);
        lidEdges.renderOrder = 8;
        lidEdges.matrixAutoUpdate = false;
        lidEdges.updateMatrix();
        lidPivot.add(lidEdges);
        caseRoot.add(lidPivot);
        root.visible = false;
        caseRoot.visible = false;
        this.caseLayer.add(caseRoot);
        this.entityLayer.add(root);
        const e = {
            slotId,
            trackIndex: -1,
            trackSrc: '',
            track: null,
            gridRank: -1,
            floatRank: -1,
            texEntry: null,
            root,
            caseRoot,
            lidPivot,
            mats,
            internalsMesh,
            screwsMesh,
            shellMesh,
            plateMesh,
            tapeMesh,
            caseBackMesh,
            caseSpineMesh,
            caseJCardMesh,
            caseTrayMesh,
            caseLidMesh,
            trayEdges,
            lidEdges,
            hubL,
            hubR,
            packL,
            packR,
            segL,
            segR,
            wrapL,
            wrapR,
            usingOpaqueCassette: true,
            usingSharedCase: true,
            usingActiveTape: false,
            offscreenCulled: true,
            closedLod: false,
            lastLidApplied: 0,
            pos: new THREE.Vector3(),
            vel: new THREE.Vector3(),
            quat: new THREE.Quaternion(),
            scale: 1,
            opacity: 0,
            lastOpacity: -1,
            role: 'inCase',
            flyingHome: false,
            flightMode: 'none',
            flightT: 1,
            flightDur: 0.68,
            flightFromPos: new THREE.Vector3(),
            flightFromQuat: new THREE.Quaternion(),
            flightFromScale: 1,
            stowCarryY: 0,
            stowVelY: 0,
            casePos: new THREE.Vector3(),
            caseVel: new THREE.Vector3(),
            caseQuat: new THREE.Quaternion(),
            caseScale: 1,
            caseOpacity: 0,
            lastCaseOpacity: -1,
            caseRole: 'slot',
            pendingCaseRole: 'slot',
            caseSwitchAt: 0,
            gridSettled: false,
            lidAngle: 0,
            lidVel: 0,
            lidOpenedWide: false,
            lidOpenSfxPlayed: false,
            seed: makeFloatSeed(`slot`, slotId),
            reelAngleL: (slotId * 1.13) % (Math.PI * 2),
            reelAngleR: (slotId * 2.17) % (Math.PI * 2),
            reelSpeed: 0,
            progress: 0,
            segProgress: -1,
            lift: 0,
            lastLift: -1,
            pendingSfx: null,
            sfxDeadline: 0,
        };
        this.applyThemeToEntity(e);
        this.updateReels(e, 0);
        return e;
    }
    unbindSlot(e) {
        e.trackIndex = -1;
        e.trackSrc = '';
        e.track = null;
        e.gridRank = -1;
        e.floatRank = -1;
        e.texEntry = null;
        e.mats.label.map = this.blankCardTex;
        e.mats.caseJCard.map = this.blankCardTex;
        e.mats.caseSpine.map = this.blankCardTex;
        e.mats.caseBack.map = this.blankCardTex;
        e.flightMode = 'none';
        e.flyingHome = false;
        e.stowCarryY = 0;
        e.stowVelY = 0;
        e.pendingSfx = null;
        e.gridSettled = false;
        e.lidAngle = 0;
        e.lidVel = 0;
        e.lidOpenedWide = false;
        e.lidOpenSfxPlayed = false;
        e.lidPivot.rotation.x = 0;
        e.lidPivot.updateMatrix();
        e.lastLidApplied = 0;
        e.offscreenCulled = true;
        e.closedLod = false;
        e.caseTrayMesh.visible = false;
        e.trayEdges.visible = false;
        e.caseSpineMesh.visible = true;
        e.lift = 0;
        e.lastLift = -1;
        e.opacity = 0;
        e.lastOpacity = -1;
        e.caseOpacity = 0;
        e.lastCaseOpacity = -1;
        e.root.visible = false;
        e.caseRoot.visible = false;
    }
    disposeEntity(e) {
        this.entityLayer.remove(e.root);
        this.caseLayer.remove(e.caseRoot);
        Object.values(e.mats).forEach((m) => m.dispose());
        e.texEntry = null;
    }
    enqueueTextureUpdate(entry, priority = false) {
        entry.dirty = true;
        entry.cardDirty = true;
        entry.detailDirty = true;
        if (this.texUploadSet.has(entry)) {
            if (priority) {
                const idx = this.texUploadQueue.indexOf(entry);
                if (idx > 0) {
                    this.texUploadQueue.splice(idx, 1);
                    this.texUploadQueue.unshift(entry);
                }
            }
            return;
        }
        this.texUploadSet.add(entry);
        if (priority)
            this.texUploadQueue.unshift(entry);
        else
            this.texUploadQueue.push(entry);
    }
    flushOneTextureUpdate() {
        const activeSlot = this.findSlotByTrack(this.activeIndex);
        const hoverSlot = this.hoverIndex >= 0 ? this.findSlotByTrack(this.hoverIndex) : undefined;
        if (this.texUploadQueue.length === 0 && !activeSlot?.texEntry?.dirty && !hoverSlot?.texEntry?.dirty) {
            return false;
        }
        const activeEntries = this.activeEntriesScratch;
        activeEntries.clear();
        for (const e of this.pool) {
            if (e.trackIndex >= 0 && e.texEntry)
                activeEntries.add(e.texEntry);
        }
        const consumeEntry = (entry) => {
            if (this.texUploadSet.delete(entry)) {
                const idx = this.texUploadQueue.indexOf(entry);
                if (idx >= 0)
                    this.texUploadQueue.splice(idx, 1);
            }
            this.redrawTextureEntry(entry);
        };
        if (activeSlot?.texEntry?.dirty) {
            consumeEntry(activeSlot.texEntry);
            return true;
        }
        if (hoverSlot?.texEntry?.dirty) {
            consumeEntry(hoverSlot.texEntry);
            return true;
        }
        while (this.texUploadQueue.length > 0) {
            const entry = this.texUploadQueue.shift();
            if (!entry)
                break;
            this.texUploadSet.delete(entry);
            if (!entry.dirty || this.texCache.get(entry.key) !== entry || !activeEntries.has(entry))
                continue;
            this.redrawTextureEntry(entry);
            return true;
        }
        for (const e of this.pool) {
            if (e.trackIndex >= 0 && e.texEntry?.dirty) {
                consumeEntry(e.texEntry);
                return true;
            }
        }
        return false;
    }
    disposeTextureEntry(entry) {
        if (this.texUploadSet.delete(entry)) {
            const idx = this.texUploadQueue.indexOf(entry);
            if (idx >= 0)
                this.texUploadQueue.splice(idx, 1);
        }
        if (entry.coverUrl) {
            const waiters = this.coverWaiters.get(entry.coverUrl);
            if (waiters) {
                waiters.delete(entry);
                if (waiters.size === 0)
                    this.coverWaiters.delete(entry.coverUrl);
            }
        }
        entry.labelTex.dispose();
        entry.jcardTex.dispose();
        entry.spineTex.dispose();
        entry.backTex.dispose();
        // ImageBitmap принадлежит сессионному this.coverCache — не закрываем его при вытеснении слота,
        // чтобы при возврате скроллом обложка отрисовалась за 0 мс без повторного GET и декодирования
        entry.coverImage = null;
    }
    acquireTrackTextures(track, trackIndex, coverPriority = 'high') {
        const key = track.src;
        const existing = this.texCache.get(key);
        if (existing) {
            // Обновляем позицию в LRU (самый свежий — в конце Map)
            this.texCache.delete(key);
            this.texCache.set(key, existing);
            if (existing.track !== track || existing.trackIndex !== trackIndex) {
                existing.track = track;
                existing.trackIndex = trackIndex;
                this.enqueueTextureUpdate(existing, trackIndex === this.activeIndex);
            }
            if (existing.themeDark !== this.isDark) {
                this.enqueueTextureUpdate(existing, trackIndex === this.activeIndex);
            }
            this.syncCachedCover(existing, track, coverPriority);
            return existing;
        }
        // Оптимальное разрешение J-card и задника для мгновенного drawImage + texImage2D в GRID
        const jcardScale = this.isMobile ? 0.45 : 0.6;
        const backScale = this.isMobile ? 0.4 : 0.5;
        const labelScale = this.isMobile ? 0.5 : 0.75;
        const labelCanvas = document.createElement('canvas');
        labelCanvas.width = Math.round(LABEL_CANVAS_W * labelScale);
        labelCanvas.height = Math.round(LABEL_CANVAS_H * labelScale);
        const jcardCanvas = document.createElement('canvas');
        jcardCanvas.width = Math.round(JCARD_CANVAS_W * jcardScale);
        jcardCanvas.height = Math.round(JCARD_CANVAS_H * jcardScale);
        const spineCanvas = document.createElement('canvas');
        spineCanvas.width = Math.round(SPINE_CANVAS_W * jcardScale);
        spineCanvas.height = Math.round(SPINE_CANVAS_H * jcardScale);
        const backCanvas = document.createElement('canvas');
        backCanvas.width = Math.round(BACK_CANVAS_W * backScale);
        backCanvas.height = Math.round(BACK_CANVAS_H * backScale);
        const entry = {
            key,
            track,
            trackIndex,
            labelCanvas,
            labelTex: makeCanvasTexture(labelCanvas, this.anisotropy, trackIndex === this.activeIndex),
            jcardCanvas,
            jcardTex: makeCanvasTexture(jcardCanvas, this.anisotropy, false),
            spineCanvas,
            spineTex: makeCanvasTexture(spineCanvas, this.anisotropy, false),
            backCanvas,
            backTex: makeCanvasTexture(backCanvas, this.anisotropy, false),
            coverUrl: '',
            coverImage: null,
            themeDark: this.isDark,
            dirty: true,
            cardDirty: true,
            detailDirty: true,
        };
        this.texCache.set(key, entry);
        this.enqueueTextureUpdate(entry, trackIndex === this.activeIndex);
        this.syncCachedCover(entry, track, coverPriority);
        this.evictTextureCache();
        return entry;
    }
    evictTextureCache() {
        if (this.texCache.size <= LRU_TEXTURE_LIMIT)
            return;
        const pinned = this.pinnedTexScratch;
        pinned.clear();
        for (const e of this.pool) {
            if (e.texEntry)
                pinned.add(e.texEntry.key);
        }
        for (const [k, entry] of this.texCache) {
            if (this.texCache.size <= LRU_TEXTURE_LIMIT)
                break;
            if (pinned.has(k))
                continue;
            this.texCache.delete(k);
            this.disposeTextureEntry(entry);
        }
    }
    evictCoverCache() {
        if (this.coverCache.size <= COVER_CACHE_LIMIT)
            return;
        const pinnedUrls = this.pinnedTexScratch;
        pinnedUrls.clear();
        for (const e of this.pool) {
            if (e.texEntry?.coverUrl)
                pinnedUrls.add(e.texEntry.coverUrl);
        }
        for (const [url, img] of this.coverCache) {
            if (this.coverCache.size <= COVER_CACHE_LIMIT)
                break;
            if (pinnedUrls.has(url))
                continue;
            this.coverCache.delete(url);
            closeCoverImage(img);
        }
    }
    requestCoverUrl(url, priority, waiter) {
        if (!url || this.disposed)
            return;
        if (this.coverCache.has(url)) {
            const cached = this.coverCache.get(url) ?? null;
            // Обновляем LRU-позицию в сессионном кэше обложек
            this.coverCache.delete(url);
            this.coverCache.set(url, cached);
            if (waiter && waiter.coverUrl === url && waiter.coverImage !== cached) {
                waiter.coverImage = cached;
                this.enqueueTextureUpdate(waiter, waiter.trackIndex === this.activeIndex);
            }
            return;
        }
        if (waiter) {
            let set = this.coverWaiters.get(url);
            if (!set) {
                set = new Set();
                this.coverWaiters.set(url, set);
            }
            set.add(waiter);
        }
        if (this.coverInFlight.has(url))
            return;
        if (this.coverQueuedSet.has(url)) {
            if (priority === 'high') {
                const lowIdx = this.coverLowQueue.indexOf(url);
                if (lowIdx >= 0) {
                    this.coverLowQueue.splice(lowIdx, 1);
                    this.coverHighQueue.push(url);
                }
            }
            return;
        }
        this.coverQueuedSet.add(url);
        if (priority === 'high')
            this.coverHighQueue.push(url);
        else
            this.coverLowQueue.push(url);
        this.pumpCoverQueue();
    }
    pumpCoverQueue() {
        if (this.disposed)
            return;
        const maxConcurrency = this.isMobile ? 4 : 6;
        while (this.coverInFlight.size < maxConcurrency) {
            const url = this.coverHighQueue.shift() ?? this.coverLowQueue.shift();
            if (!url)
                break;
            this.coverQueuedSet.delete(url);
            if (this.coverCache.has(url) || this.coverInFlight.has(url))
                continue;
            this.coverInFlight.add(url);
            const resizePx = this.isMobile ? 256 : 384;
            void loadCoverBitmap(url, resizePx).then((img) => {
                this.coverInFlight.delete(url);
                if (this.disposed) {
                    closeCoverImage(img);
                    return;
                }
                if (this.coverCache.has(url)) {
                    closeCoverImage(img);
                }
                else {
                    this.coverCache.set(url, img);
                    this.evictCoverCache();
                }
                const cached = this.coverCache.get(url) ?? null;
                const waiters = this.coverWaiters.get(url);
                if (waiters) {
                    this.coverWaiters.delete(url);
                    for (const entry of waiters) {
                        if (this.texCache.get(entry.key) === entry && entry.coverUrl === url) {
                            if (entry.coverImage !== cached) {
                                entry.coverImage = cached;
                                this.enqueueTextureUpdate(entry, entry.trackIndex === this.activeIndex);
                            }
                        }
                    }
                }
                this.pumpCoverQueue();
                if (this.coverHighQueue.length === 0 && this.coverLowQueue.length === 0 && this.coverInFlight.size === 0) {
                    this.scheduleIdleCoverPrefetch();
                }
            });
        }
    }
    prefetchNeighborCovers(topVisibleRow, cols, rows) {
        const fLen = this.filteredIndices.length;
        if (fLen === 0)
            return;
        const visStart = Math.max(0, topVisibleRow * cols);
        const visEnd = Math.min(fLen, (topVisibleRow + VISIBLE_GRID_ROWS) * cols);
        // 1) Высокий приоритет — все видимые строки вьюпорта
        for (let r = visStart; r < visEnd; r++) {
            const idx = this.filteredIndices[r];
            const tr = idx !== undefined ? this.tracks[idx] : undefined;
            if (tr && tr.coverSource !== 'generated' && tr.cover) {
                this.requestCoverUrl(tr.cover, 'high');
            }
        }
        // 2) Фоновый prefetch на 2 ряда выше и 2 ряда ниже вьюпорта
        const preStartRow = Math.max(0, topVisibleRow - 2);
        const preEndRow = Math.min(rows, topVisibleRow + VISIBLE_GRID_ROWS + 2);
        const preStart = preStartRow * cols;
        const preEnd = Math.min(fLen, preEndRow * cols);
        for (let r = preStart; r < preEnd; r++) {
            if (r >= visStart && r < visEnd)
                continue;
            const idx = this.filteredIndices[r];
            const tr = idx !== undefined ? this.tracks[idx] : undefined;
            if (tr && tr.coverSource !== 'generated' && tr.cover) {
                this.requestCoverUrl(tr.cover, 'low');
            }
        }
        this.scheduleIdleCoverPrefetch();
    }
    cancelIdleCoverPrefetch() {
        if (this.coverIdleTimer !== 0) {
            window.clearTimeout(this.coverIdleTimer);
            this.coverIdleTimer = 0;
        }
    }
    scheduleIdleCoverPrefetch() {
        if (this.disposed || !this.visible || this.tracks.length === 0)
            return;
        if (this.coverIdleTimer !== 0)
            return;
        if (this.coverHighQueue.length > 0 || this.coverLowQueue.length > 0)
            return;
        this.coverIdleTimer = window.setTimeout(() => {
            this.coverIdleTimer = 0;
            if (this.disposed || !this.visible)
                return;
            if (this.isStowFrozen() || this.coverHighQueue.length > 0 || this.coverLowQueue.length > 0) {
                this.scheduleIdleCoverPrefetch();
                return;
            }
            const n = this.tracks.length;
            let queued = 0;
            let checked = 0;
            while (checked < n && queued < 2) {
                const idx = this.coverPrefetchCursor % n;
                this.coverPrefetchCursor = (idx + 1) % n;
                checked++;
                const tr = this.tracks[idx];
                if (!tr || tr.coverSource === 'generated' || !tr.cover)
                    continue;
                if (this.coverCache.has(tr.cover) || this.coverInFlight.has(tr.cover) || this.coverQueuedSet.has(tr.cover)) {
                    continue;
                }
                this.requestCoverUrl(tr.cover, 'low');
                queued++;
            }
        }, 110);
    }
    syncCachedCover(entry, track, priority = 'high') {
        const url = track.coverSource === 'generated' ? '' : track.cover;
        if (url === entry.coverUrl) {
            if (url && !entry.coverImage && !this.coverCache.has(url)) {
                this.requestCoverUrl(url, priority, entry);
            }
            return;
        }
        if (entry.coverUrl) {
            const prevWaiters = this.coverWaiters.get(entry.coverUrl);
            if (prevWaiters) {
                prevWaiters.delete(entry);
                if (prevWaiters.size === 0)
                    this.coverWaiters.delete(entry.coverUrl);
            }
        }
        entry.coverUrl = url;
        entry.coverImage = null;
        if (!url) {
            this.enqueueTextureUpdate(entry, entry.trackIndex === this.activeIndex);
            return;
        }
        if (this.coverCache.has(url)) {
            entry.coverImage = this.coverCache.get(url) ?? null;
            this.enqueueTextureUpdate(entry, entry.trackIndex === this.activeIndex);
            return;
        }
        this.enqueueTextureUpdate(entry, entry.trackIndex === this.activeIndex);
        this.requestCoverUrl(url, priority, entry);
    }
    bindSlotTextures(e, track, trackIndex, priority = 'high') {
        if (!track.metaReady) {
            if (this.isStowFrozen()) {
                this.deferredCoverTracks.add(track);
            }
            else {
                this.onTrackVisible?.(track);
            }
        }
        const entry = this.acquireTrackTextures(track, trackIndex, priority);
        if (trackIndex === this.activeIndex && !entry.labelTex.generateMipmaps) {
            entry.labelTex.generateMipmaps = true;
            entry.labelTex.minFilter = THREE.LinearMipmapLinearFilter;
            entry.labelTex.anisotropy = this.anisotropy;
            entry.labelTex.needsUpdate = true;
        }
        e.texEntry = entry;
        if (e.mats.label.map !== entry.labelTex) {
            const hadMap = e.mats.label.map !== null;
            e.mats.label.map = entry.labelTex;
            if (!hadMap)
                e.mats.label.needsUpdate = true;
        }
        if (e.mats.caseJCard.map !== entry.jcardTex) {
            const hadMap = e.mats.caseJCard.map !== null;
            e.mats.caseJCard.map = entry.jcardTex;
            if (!hadMap)
                e.mats.caseJCard.needsUpdate = true;
        }
        if (e.mats.caseSpine.map !== entry.spineTex) {
            const hadMap = e.mats.caseSpine.map !== null;
            e.mats.caseSpine.map = entry.spineTex;
            if (!hadMap)
                e.mats.caseSpine.needsUpdate = true;
        }
        if (e.mats.caseBack.map !== entry.backTex) {
            const hadMap = e.mats.caseBack.map !== null;
            e.mats.caseBack.map = entry.backTex;
            if (!hadMap)
                e.mats.caseBack.needsUpdate = true;
        }
    }
    /**
     * Поддерживает фиксированный пул из 24 слотов (4 cols × (4 видимые + 2 буферные строки)):
     * - в GRID и PAUSED: окно рядов строго от gridScrollCurrent с детерминированной привязкой trackIndex % POOL_SIZE;
     * - в PLAYING: активная кассета в деке + максимум MAX_FLOATING - 1 (8) парящих футляров.
     */
    reconcilePool(force) {
        if (this.pool.length === 0 || this.tracks.length === 0)
            return;
        const cols = Math.max(1, this.grid.cols);
        const rows = Math.max(1, this.grid.rows);
        const topVisibleRow = this.grid.cellH > 1e-4
            ? clamp(Math.floor(this.gridScrollCurrent / this.grid.cellH), 0, rows - 1)
            : 0;
        const poolRows = Math.max(VISIBLE_GRID_ROWS + 2, Math.floor(POOL_SIZE / cols));
        const startRow = clamp(topVisibleRow - 1, 0, Math.max(0, rows - poolRows));
        const reconcileKey = `${this.state}|${this.orderVersion}|${this.activeIndex}|${this.activeTag ?? ''}|${cols}|${startRow}|${this.filteredIndices.length}`;
        if (!force && reconcileKey === this.lastReconcileKey)
            return;
        this.lastReconcileKey = reconcileKey;
        const desired = this.desiredScratch;
        const desiredSet = this.desiredSetScratch;
        desired.length = 0;
        desiredSet.clear();
        const addDesired = (idx) => {
            if (idx < 0 || idx >= this.tracks.length || desiredSet.has(idx) || desired.length >= POOL_SIZE)
                return;
            desiredSet.add(idx);
            desired.push(idx);
        };
        // Сохраняем в пуле кассеты, которые сейчас в полёте (eject / stow)
        for (const e of this.pool) {
            if (e.trackIndex >= 0 && e.flightMode !== 'none') {
                addDesired(e.trackIndex);
            }
        }
        if (this.state === 'PLAYING') {
            if (this.activeIndex >= 0)
                addDesired(this.activeIndex);
            const n = this.tracks.length;
            const limit = Math.min(MAX_FLOATING, POOL_SIZE, n);
            // Сохраняем уже парящие футляры, чтобы при скипе (next/prev) фон не перетасовывался рывком
            for (const e of this.pool) {
                if (desired.length >= limit)
                    break;
                if (e.trackIndex >= 0 && e.trackSrc === this.tracks[e.trackIndex]?.src) {
                    addDesired(e.trackIndex);
                }
            }
            if (n > 1 && desired.length < limit) {
                const step = n > MAX_FLOATING * 2 ? Math.max(1, Math.floor(n / MAX_FLOATING)) : 1;
                for (let k = 1; desired.length < limit && k <= n; k++) {
                    const offset = k % 2 === 1 ? Math.ceil(k / 2) * step : -Math.ceil(k / 2) * step;
                    const idx = ((Math.max(0, this.activeIndex) + offset) % n + n) % n;
                    addDesired(idx);
                }
                for (let i = 0; desired.length < limit && i < n; i++) {
                    addDesired(i);
                }
            }
        }
        else {
            // PAUSED и GRID: активная кассета (в деке на PAUSED) + окно рядов строго от gridScrollCurrent
            if (this.state === 'PAUSED' && this.activeIndex >= 0) {
                addDesired(this.activeIndex);
            }
            const fLen = this.filteredIndices.length;
            if (fLen > 0) {
                const startRank = startRow * cols;
                const endRank = Math.min(fLen, startRank + POOL_SIZE);
                for (let r = startRank; r < endRank; r++) {
                    const tIdx = this.filteredIndices[r];
                    if (tIdx !== undefined)
                        addDesired(tIdx);
                }
            }
        }
        const usedFloatRanks = this.usedFloatRanksScratch;
        usedFloatRanks.clear();
        const allocFloatRank = (fallbackSlotId) => {
            for (let r = 0; r < MAX_FLOATING; r++) {
                if (!usedFloatRanks.has(r)) {
                    usedFloatRanks.add(r);
                    return r;
                }
            }
            return fallbackSlotId % MAX_FLOATING;
        };
        // 0) Строгое соответствие 1 трек = 1 слот = 1 ячейка (row, col): сначала фиксируем активный/летящий слот
        const usedSlots = this.usedSlotsScratch;
        const boundTracks = this.boundTracksScratch;
        const boundSrcs = this.boundSrcsScratch;
        const boundRanks = this.boundRanksScratch;
        usedSlots.clear();
        boundTracks.clear();
        boundSrcs.clear();
        boundRanks.clear();
        const tryKeepSlot = (e) => {
            const expectedTrack = e.trackIndex >= 0 ? this.tracks[e.trackIndex] : undefined;
            if (!expectedTrack || e.trackSrc !== expectedTrack.src || !desiredSet.has(e.trackIndex)) {
                return false;
            }
            if (boundTracks.has(e.trackIndex) || boundSrcs.has(e.trackSrc)) {
                return false;
            }
            const rank = this.filteredIndices.indexOf(e.trackIndex);
            if (this.state !== 'PLAYING' && rank >= 0 && boundRanks.has(rank)) {
                return false;
            }
            usedSlots.add(e.slotId);
            boundTracks.add(e.trackIndex);
            boundSrcs.add(e.trackSrc);
            if (rank >= 0)
                boundRanks.add(rank);
            e.track = expectedTrack;
            e.gridRank = rank;
            if (this.state === 'PLAYING') {
                if (e.floatRank >= 0 && e.floatRank < MAX_FLOATING && !usedFloatRanks.has(e.floatRank)) {
                    usedFloatRanks.add(e.floatRank);
                }
                else {
                    e.floatRank = allocFloatRank(e.slotId);
                }
            }
            if (e.texEntry && e.texEntry.trackIndex !== e.trackIndex) {
                e.texEntry.trackIndex = e.trackIndex;
                this.enqueueTextureUpdate(e.texEntry, e.trackIndex === this.activeIndex);
            }
            return true;
        };
        // Сначала приоритетно сохраняем кассету в деке / в полёте, чтобы ни один другой слот не занял её трек или ячейку
        for (const e of this.pool) {
            if (e.role === 'front' || e.flightMode !== 'none') {
                if (!tryKeepSlot(e))
                    this.unbindSlot(e);
            }
        }
        for (const e of this.pool) {
            if (usedSlots.has(e.slotId))
                continue;
            if (!tryKeepSlot(e))
                this.unbindSlot(e);
        }
        const lastVisibleRow = topVisibleRow + VISIBLE_GRID_ROWS - 1;
        const bindSlotToTrack = (slot, trackIdx) => {
            const track = this.tracks[trackIdx];
            if (!track || boundTracks.has(trackIdx) || boundSrcs.has(track.src))
                return;
            const rank = this.filteredIndices.indexOf(trackIdx);
            if (this.state !== 'PLAYING' && rank >= 0 && boundRanks.has(rank))
                return;
            usedSlots.add(slot.slotId);
            boundTracks.add(trackIdx);
            boundSrcs.add(track.src);
            if (rank >= 0)
                boundRanks.add(rank);
            slot.trackIndex = trackIdx;
            slot.trackSrc = track.src;
            slot.track = track;
            slot.gridRank = rank;
            slot.floatRank = this.state === 'PLAYING' ? allocFloatRank(slot.slotId) : slot.slotId % MAX_FLOATING;
            slot.seed = makeFloatSeed(track.src, trackIdx);
            slot.lift = 0;
            slot.lastLift = -1;
            slot.lastOpacity = -1;
            slot.lastCaseOpacity = -1;
            const slotRow = rank >= 0 ? Math.floor(rank / cols) : -1;
            const isVisibleRow = this.state !== 'GRID' || (slotRow >= topVisibleRow && slotRow <= lastVisibleRow);
            this.bindSlotTextures(slot, track, trackIdx, isVisibleRow ? 'high' : 'low');
            const isOffscreenGridBuffer = this.state === 'GRID' && slotRow >= 0 && (slotRow < topVisibleRow - 1 || slotRow > lastVisibleRow + 1);
            if (!this.initialSnapped || isOffscreenGridBuffer) {
                this.snapEntity(slot);
            }
            else {
                slot.role = this.cassetteRoleFor(trackIdx);
                slot.flyingHome = false;
                slot.flightMode = 'none';
                slot.flightT = 1;
                slot.pendingSfx = null;
                slot.lidAngle = 0;
                slot.lidVel = 0;
                slot.lidOpenedWide = false;
                slot.lidOpenSfxPlayed = false;
                slot.lidPivot.rotation.x = 0;
                slot.lidPivot.updateMatrix();
                slot.lastLidApplied = 0;
                slot.offscreenCulled = false;
                slot.closedLod = false;
                slot.caseTrayMesh.visible = false;
                slot.trayEdges.visible = false;
                slot.caseSpineMesh.visible = true;
                slot.caseRole = this.caseRoleFor();
                slot.pendingCaseRole = slot.caseRole;
                slot.caseSwitchAt = 0;
                slot.gridSettled = false;
                const ct = this.computeCaseTarget(slot);
                slot.casePos.copy(this.tmpPos);
                slot.casePos.z -= 1.8;
                slot.caseVel.set(0, 0, 0);
                slot.caseQuat.copy(this.tmpQuat);
                slot.caseScale = ct.scale * 0.96;
                slot.caseOpacity = 0;
                this.applyCaseTransform(slot);
                const casT = this.computeCassetteTarget(slot);
                slot.pos.copy(this.tmpPos);
                slot.vel.set(0, 0, 0);
                slot.quat.copy(this.tmpQuat);
                slot.scale = casT.scale;
                slot.opacity = 0;
                this.applyTransform(slot);
                this.applyLook(slot);
            }
        };
        // 1) Привязываем новые треки в детерминированный кольцевой слот trackIndex % POOL_SIZE
        this.syncGridWorldMatrix();
        const overflow = this.overflowScratch;
        overflow.length = 0;
        for (const trackIdx of desired) {
            if (boundTracks.has(trackIdx))
                continue;
            const prefId = ((trackIdx % POOL_SIZE) + POOL_SIZE) % POOL_SIZE;
            const prefSlot = this.pool[prefId];
            if (prefSlot && !usedSlots.has(prefId)) {
                bindSlotToTrack(prefSlot, trackIdx);
            }
            else {
                overflow.push(trackIdx);
            }
        }
        // 2) Fallback при коллизии (разреженный фильтр тегов или занятый летящей в stow кассетой слот)
        for (const trackIdx of overflow) {
            const baseId = ((trackIdx % POOL_SIZE) + POOL_SIZE) % POOL_SIZE;
            for (let off = 1; off < POOL_SIZE; off++) {
                const candId = (baseId + off) % POOL_SIZE;
                const candSlot = this.pool[candId];
                if (candSlot && !usedSlots.has(candId)) {
                    bindSlotToTrack(candSlot, trackIdx);
                    break;
                }
            }
        }
        this.evictTextureCache();
        this.prefetchNeighborCovers(topVisibleRow, cols, rows);
    }
    drawDetailTextures(entry) {
        entry.detailDirty = false;
        entry.themeDark = this.isDark;
        if (entry.trackIndex === this.activeIndex && !entry.labelTex.generateMipmaps) {
            entry.labelTex.generateMipmaps = true;
            entry.labelTex.minFilter = THREE.LinearMipmapLinearFilter;
            entry.labelTex.anisotropy = this.anisotropy;
        }
        this.drawLabel(entry);
        this.drawSpine(entry);
        entry.labelTex.needsUpdate = true;
        entry.spineTex.needsUpdate = true;
    }
    redrawTextureEntry(entry) {
        entry.dirty = false;
        entry.themeDark = this.isDark;
        if (entry.cardDirty) {
            entry.cardDirty = false;
            this.drawJCard(entry);
            this.drawCaseBack(entry);
            entry.jcardTex.needsUpdate = true;
            entry.backTex.needsUpdate = true;
        }
        const needDetailsNow = this.state !== 'GRID' || entry.trackIndex === this.activeIndex;
        if (entry.detailDirty && needDetailsNow) {
            this.drawDetailTextures(entry);
        }
    }
    /**
     * Запечённая общая текстура кассеты (корпус-наклейка A-Side, обе катушки с 6 зубцами и намоткой,
     * направляющие ролики, лента, нижняя трапеция головки и 5 металлических винтов) для InstancedMesh в GRID/PAUSED.
     * Пропорции и палитра строго совпадают с живой 3D-кассетой в деке (Dark / Light).
     */
    drawGridCassetteTexture() {
        const ctx = this.gridCassetteCanvas.getContext('2d');
        if (!ctx)
            return;
        const W = GRID_CASSETTE_W;
        const H = GRID_CASSETTE_H;
        const dark = this.isDark;
        const toX = (wx) => ((wx + CW / 2) / CW) * W;
        const toY = (wy) => ((CH / 2 - wy) / CH) * H;
        const toS = (ws) => (ws / CW) * W;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, this.gridCassetteCanvas.width, this.gridCassetteCanvas.height);
        ctx.save();
        ctx.scale(this.gridCassetteCanvas.width / W, this.gridCassetteCanvas.height / H);
        // Клип по внешнему скруглённому контуру кассеты; углы вокруг наклейки остаются прозрачными,
        // чтобы сквозь 3D-оболочку gridCassetteShellMesh просвечивал реальный caseBack
        roundRectPath(ctx, 0, 0, W, H, toS(0.32));
        ctx.clip();
        // 1) Бобины с магнитной лентой (p = 0: левая полная, правая стартовая — 1-в-1 с неактивной кассетой)
        const rL = PACK_MAX_R;
        const rR = PACK_MIN_R;
        const drawPack = (cxW, cyW, radiusW, seed) => {
            const cx = toX(cxW);
            const cy = toY(cyW);
            const r = toS(radiusW);
            const rnd = mulberry32(seed);
            ctx.save();
            ctx.fillStyle = '#2a1a12';
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
            const minRing = toS(0.54);
            for (let rr = r - 1; rr > minRing; rr -= 2.2) {
                const l = 12 + rnd() * 10;
                ctx.strokeStyle = `hsl(22, 38%, ${l}%)`;
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.arc(cx, cy, rr, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        };
        drawPack(-HUB_X, HUB_Y, rL, 7);
        drawPack(HUB_X, HUB_Y, rR, 13);
        // 2) Внутренние отрезки ленты (по внешней общей касательной), огиб роликов и горизонтальная нижняя лента
        const tapeHalf = TAPE_THICK * 0.5;
        const drawTapeSeg = (cx, cy, r, rx, ry, left) => {
            const tan = externalCommonTangent(cx, cy, r + tapeHalf, rx, ry, ROLLER_R + tapeHalf, left);
            ctx.save();
            ctx.strokeStyle = '#2a1a12';
            ctx.lineWidth = Math.max(2, toS(TAPE_THICK));
            ctx.beginPath();
            ctx.moveTo(toX(tan.t1x), toY(tan.t1y));
            ctx.lineTo(toX(tan.t2x), toY(tan.t2y));
            ctx.stroke();
            ctx.restore();
            return tan.nAngle;
        };
        const nAngleL = drawTapeSeg(-HUB_X, HUB_Y, rL, -ROLLER_X, ROLLER_Y, true);
        const nAngleR = drawTapeSeg(HUB_X, HUB_Y, rR, ROLLER_X, ROLLER_Y, false);
        // Плавные огибы вокруг роликов (в 2D-канвасе ось Y направлена вниз, поэтому инвертируем угол)
        ctx.save();
        ctx.strokeStyle = '#2a1a12';
        ctx.lineWidth = Math.max(2, toS(TAPE_THICK));
        const wrapR2d = toS(ROLLER_R + tapeHalf);
        ctx.beginPath();
        ctx.arc(toX(-ROLLER_X), toY(ROLLER_Y), wrapR2d, -nAngleL, Math.PI * 0.5, true);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(toX(ROLLER_X), toY(ROLLER_Y), wrapR2d, Math.PI * 0.5, -nAngleR, true);
        ctx.stroke();
        ctx.restore();
        // Горизонтальная лента снизу строго по касательной к роликам с продольным бликом
        const stripX = toX(-TAPE_STRIP_W / 2);
        const stripY = toY(ROLLER_Y - ROLLER_R);
        const stripW = toS(TAPE_STRIP_W);
        const stripH = Math.max(2, toS(TAPE_THICK));
        ctx.fillStyle = '#2a1a12';
        ctx.fillRect(stripX, stripY, stripW, stripH);
        ctx.fillStyle = 'rgba(255, 214, 178, 0.16)';
        ctx.fillRect(stripX, stripY + stripH * 0.38, stripW, Math.max(1, stripH * 0.24));
        // Прижимная подушечка и пружинка снизу по центру
        ctx.fillStyle = dark ? '#9a9fa8' : '#b8bcc4';
        ctx.fillRect(toX(-0.65), toY(-2.74 + 0.0175), toS(1.3), toS(0.035));
        ctx.fillStyle = dark ? '#b8ac94' : '#d9ccb0';
        ctx.fillRect(toX(-0.45), toY(-2.84 + 0.06), toS(0.9), toS(0.12));
        // Направляющие белые ролики и металлические штифты
        for (const rx of [-ROLLER_X, ROLLER_X]) {
            const cx = toX(rx);
            const cy = toY(ROLLER_Y);
            const rr = toS(ROLLER_R);
            const grad = ctx.createRadialGradient(cx - rr * 0.25, cy - rr * 0.25, rr * 0.1, cx, cy, rr);
            grad.addColorStop(0, dark ? '#dfe2e8' : '#ffffff');
            grad.addColorStop(1, dark ? '#9ca0aa' : '#d6d8de');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, rr, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(20, 22, 28, 0.45)';
            ctx.beginPath();
            ctx.arc(cx, cy, rr * 0.32, 0, Math.PI * 2);
            ctx.fill();
            const px = toX(rx * 0.72);
            const py = toY(ROLLER_Y - 0.12);
            ctx.fillStyle = dark ? '#7e838e' : '#9a9ea8';
            ctx.beginPath();
            ctx.arc(px, py, toS(0.09), 0, Math.PI * 2);
            ctx.fill();
        }
        // 3) Белые хабы катушек с 6 зубцами (точная копия геометрии hub)
        const drawHub = (cxW, cyW, rot) => {
            const cx = toX(cxW);
            const cy = toY(cyW);
            const outerR = toS(0.56);
            const steps = 36;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(rot);
            // Тёмная шахта центрального отверстия за зубцами
            ctx.fillStyle = dark ? 'rgba(10, 11, 16, 0.78)' : 'rgba(28, 30, 36, 0.42)';
            ctx.beginPath();
            ctx.arc(0, 0, toS(0.39), 0, Math.PI * 2);
            ctx.fill();
            // Кольцо хаба с 6 внутренними зубцами (evenodd)
            ctx.beginPath();
            ctx.arc(0, 0, outerR, 0, Math.PI * 2, false);
            for (let k = 0; k <= steps; k++) {
                const a = (k / steps) * Math.PI * 2;
                const r = toS(k % 6 < 2 ? 0.26 : 0.36);
                const hx = Math.cos(a) * r;
                const hy = Math.sin(a) * r;
                if (k === 0)
                    ctx.moveTo(hx, hy);
                else
                    ctx.lineTo(hx, hy);
            }
            ctx.closePath();
            const hubGrad = ctx.createLinearGradient(-outerR, -outerR, outerR, outerR);
            if (dark) {
                hubGrad.addColorStop(0, '#eef0f5');
                hubGrad.addColorStop(0.55, '#d5d8e0');
                hubGrad.addColorStop(1, '#aeb3be');
            }
            else {
                hubGrad.addColorStop(0, '#ffffff');
                hubGrad.addColorStop(0.55, '#f4f4f7');
                hubGrad.addColorStop(1, '#d6d8df');
            }
            ctx.fillStyle = hubGrad;
            ctx.fill('evenodd');
            // Контур ободка хаба
            ctx.strokeStyle = dark ? 'rgba(0, 0, 0, 0.26)' : 'rgba(0, 0, 0, 0.16)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, outerR - 1, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        };
        drawHub(-HUB_X, HUB_Y, 0.25);
        drawHub(HUB_X, HUB_Y, 0.65);
        // 4) Лёгкая глубина и блик прозрачного окошка над катушками
        const winX = toX(-LABEL_WIN_W / 2);
        const winY = toY(LABEL_WIN_CY + LABEL_WIN_H / 2);
        const winW = toS(LABEL_WIN_W);
        const winH = toS(LABEL_WIN_H);
        ctx.save();
        roundRectPath(ctx, winX, winY, winW, winH, winH / 2);
        ctx.clip();
        const winSheen = ctx.createLinearGradient(winX, winY, winX + winW * 0.45, winY + winH);
        winSheen.addColorStop(0, dark ? 'rgba(0, 0, 0, 0.28)' : 'rgba(0, 0, 0, 0.12)');
        winSheen.addColorStop(0.28, 'rgba(255, 255, 255, 0.05)');
        winSheen.addColorStop(0.55, 'rgba(255, 255, 255, 0.0)');
        winSheen.addColorStop(1, dark ? 'rgba(0, 0, 0, 0.22)' : 'rgba(0, 0, 0, 0.08)');
        ctx.fillStyle = winSheen;
        ctx.fillRect(winX, winY, winW, winH);
        ctx.restore();
        // 5) Нижняя трапеция головки (plate)
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(toX(-3.9), toY(-3.02));
        ctx.lineTo(toX(3.9), toY(-3.02));
        ctx.lineTo(toX(3.2), toY(-1.72));
        ctx.lineTo(toX(-3.2), toY(-1.72));
        ctx.closePath();
        ctx.fillStyle = dark ? 'rgba(38, 40, 48, 0.58)' : 'rgba(240, 240, 243, 0.52)';
        ctx.fill();
        ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(17, 17, 20, 0.12)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
        // 6) Наклейка A-Side с физическим пилюлеобразным вырезом окна (1-в-1 с drawLabel)
        const lblX = toX(-LABEL_W / 2);
        const lblY = toY(LABEL_CY + LABEL_H / 2);
        const lblW = toS(LABEL_W);
        const lblH = toS(LABEL_H);
        const lblR = toS(0.22);
        const paperBg = dark ? '#18191e' : PAPER;
        const mutedInk = dark ? 'rgba(243, 243, 246, 0.56)' : 'rgba(17, 17, 20, 0.58)';
        ctx.save();
        // Путь наклейки с вырезом центрального окна (evenodd)
        ctx.beginPath();
        const addRoundedSubpath = (x, y, w, h, r) => {
            const rr = Math.min(r, w / 2, h / 2);
            ctx.moveTo(x + rr, y);
            ctx.arcTo(x + w, y, x + w, y + h, rr);
            ctx.arcTo(x + w, y + h, x, y + h, rr);
            ctx.arcTo(x, y + h, x, y, rr);
            ctx.arcTo(x, y, x + w, y, rr);
            ctx.closePath();
        };
        addRoundedSubpath(lblX, lblY, lblW, lblH, lblR);
        addRoundedSubpath(winX, winY, winW, winH, winH / 2);
        ctx.clip('evenodd');
        ctx.fillStyle = paperBg;
        ctx.fillRect(lblX, lblY, lblW, lblH);
        // Ободок окна наклейки
        ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(0, 0, 0, 0.14)';
        ctx.lineWidth = 2.8;
        roundRectPath(ctx, winX - 3.5, winY - 3.5, winW + 7, winH + 7, (winH + 7) / 2);
        ctx.stroke();
        // Верхняя зона наклейки: аккуратная типографика слева/по центру (видна при приоткрытии крышки на ховере) + красная точка и C-60 справа
        const padX = lblW * (34 / LABEL_CANVAS_W);
        const topBandH = winY - lblY;
        const ruleY = lblY + topBandH * 0.56;
        ctx.fillStyle = dark ? 'rgba(243, 243, 246, 0.14)' : 'rgba(17, 17, 20, 0.12)';
        ctx.fillRect(lblX + padX, ruleY, lblW - padX * 2 - 78, 1.5);
        ctx.fillStyle = dark ? 'rgba(243, 243, 246, 0.72)' : 'rgba(17, 17, 20, 0.72)';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '600 18px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.fillText('aDELETE ARCHIVE', lblX + padX, lblY + topBandH * 0.44);
        ctx.fillStyle = mutedInk;
        ctx.font = '400 13px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('TYPE II · HIGH BIAS · STEREO', lblX + padX, lblY + topBandH * 0.8);
        ctx.fillStyle = SIGNAL_RED;
        ctx.beginPath();
        ctx.arc(lblX + lblW - padX - 8, lblY + topBandH * 0.36, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = mutedInk;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.font = '400 15px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('C-60', lblX + lblW - padX, lblY + topBandH * 0.76);
        ctx.textAlign = 'left';
        // Нижняя полоса наклейки: шкала ленты и техмаркировка (точная пропорция drawLabel)
        const botBandY = winY + winH;
        const botBandH = lblY + lblH - botBandY;
        const rulerW = lblW * 0.54;
        const rulerX = lblX + (lblW - rulerW) / 2;
        const rulerY = botBandY + botBandH * 0.38;
        ctx.fillStyle = mutedInk;
        for (let i = 0; i <= 40; i++) {
            const rx = rulerX + (i * rulerW) / 40;
            const major = i % 10 === 0;
            const hTick = major ? 13 : 7;
            ctx.fillRect(rx - 0.9, rulerY - hTick, 1.8, hTick);
        }
        ctx.font = '400 14px "JetBrains Mono", ui-monospace, monospace';
        const footY = botBandY + botBandH - 18;
        ctx.fillText('SIDE A · C-60', lblX + padX, footY);
        ctx.textAlign = 'center';
        ctx.fillText('100          50          0', lblX + lblW / 2, footY);
        ctx.textAlign = 'right';
        ctx.fillText('CrO₂ · 70µs', lblX + lblW - padX, footY);
        ctx.textAlign = 'left';
        ctx.restore();
        // Тонкая кромка наклейки
        ctx.strokeStyle = dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(17, 17, 20, 0.08)';
        ctx.lineWidth = 1.6;
        roundRectPath(ctx, lblX, lblY, lblW, lblH, lblR);
        ctx.stroke();
        // 7) 5 металлических винтов со шлицем '+' (4 угловых + нижний центральный)
        const screwSpots = [
            [-4.52, 2.72],
            [4.52, 2.72],
            [-4.52, -2.72],
            [4.52, -2.72],
            [0, -2.42],
        ];
        const screwR = toS(0.18);
        const slotLen = toS(0.24);
        const slotW = Math.max(2, toS(0.044));
        for (const [sxW, syW] of screwSpots) {
            const sx = toX(sxW);
            const sy = toY(syW);
            const grad = ctx.createRadialGradient(sx - screwR * 0.3, sy - screwR * 0.3, screwR * 0.1, sx, sy, screwR);
            if (dark) {
                grad.addColorStop(0, '#cfd3dc');
                grad.addColorStop(0.65, '#9ea3ae');
                grad.addColorStop(1, '#686c76');
            }
            else {
                grad.addColorStop(0, '#eff1f5');
                grad.addColorStop(0.65, '#c2c6ce');
                grad.addColorStop(1, '#8c9099');
            }
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(sx, sy, screwR, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.34)';
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.fillStyle = '#26282e';
            ctx.fillRect(sx - slotLen / 2, sy - slotW / 2, slotLen, slotW);
            ctx.fillRect(sx - slotW / 2, sy - slotLen / 2, slotW, slotLen);
        }
        ctx.restore();
        this.gridCassetteTex.needsUpdate = true;
    }
    /**
     * Наклейка на самой кассете (вокруг центрального окна катушек):
     * сверху — мини-обложка, название и артист; посередине — прозрачный вырез катушек;
     * снизу — шкала ленты TE/Nothing и индекс кассеты.
     */
    drawLabel(entry) {
        const ctx = entry.labelCanvas.getContext('2d');
        if (!ctx)
            return;
        const W = LABEL_CANVAS_W;
        const H = LABEL_CANVAS_H;
        const total = Math.max(1, this.tracks.length);
        const idxStr = `${String(entry.trackIndex + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`;
        const dark = this.isDark;
        const paperBg = dark ? '#18191e' : PAPER;
        const paperInk = dark ? '#f3f3f6' : INK;
        const mutedInk = dark ? 'rgba(243, 243, 246, 0.56)' : 'rgba(17, 17, 20, 0.58)';
        const labelTopWorld = LABEL_CY + LABEL_H / 2;
        const winTopWorld = LABEL_WIN_CY + LABEL_WIN_H / 2;
        const winBotWorld = LABEL_WIN_CY - LABEL_WIN_H / 2;
        const topBandH = Math.round(((labelTopWorld - winTopWorld) / LABEL_H) * H);
        const botBandY = Math.round(((labelTopWorld - winBotWorld) / LABEL_H) * H);
        const botBandH = H - botBandY;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, entry.labelCanvas.width, entry.labelCanvas.height);
        ctx.save();
        ctx.scale(entry.labelCanvas.width / W, entry.labelCanvas.height / H);
        roundRectPath(ctx, 0, 0, W, H, 26);
        ctx.clip();
        ctx.fillStyle = paperBg;
        ctx.fillRect(0, 0, W, H);
        const winW = Math.round((LABEL_WIN_W / LABEL_W) * W);
        const winH = botBandY - topBandH;
        const winX = Math.round((W - winW) / 2);
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
        ctx.lineWidth = 3;
        roundRectPath(ctx, winX - 4, topBandH - 4, winW + 8, winH + 8, (winH + 8) / 2);
        ctx.stroke();
        const padX = 34;
        const thumbSize = Math.max(48, topBandH - 28);
        const thumbY = Math.round((topBandH - thumbSize) / 2);
        ctx.save();
        roundRectPath(ctx, padX, thumbY, thumbSize, thumbSize, 12);
        ctx.clip();
        drawCoverInto(ctx, entry.coverImage, padX, thumbY, thumbSize, thumbSize, entry.track);
        ctx.restore();
        const textX = padX + thumbSize + 22;
        const textMaxW = W - textX - padX - 110;
        ctx.fillStyle = paperInk;
        ctx.textBaseline = 'alphabetic';
        ctx.font = '600 38px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.fillText(fitText(ctx, entry.track.title || 'Untitled', textMaxW), textX, thumbY + Math.round(thumbSize * 0.48));
        ctx.fillStyle = mutedInk;
        ctx.font = '400 20px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(fitText(ctx, (entry.track.artist || 'Unknown').toUpperCase(), textMaxW), textX, thumbY + Math.round(thumbSize * 0.84));
        ctx.fillStyle = SIGNAL_RED;
        ctx.beginPath();
        ctx.arc(W - padX - 10, Math.round(topBandH * 0.36), 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = mutedInk;
        ctx.textAlign = 'right';
        ctx.font = '400 18px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(idxStr, W - padX, Math.round(topBandH * 0.76));
        ctx.textAlign = 'left';
        const rulerW = Math.round(W * 0.54);
        const rulerX = Math.round((W - rulerW) / 2);
        const rulerY = botBandY + Math.round(botBandH * 0.38);
        ctx.fillStyle = mutedInk;
        for (let i = 0; i <= 40; i++) {
            const rx = rulerX + (i * rulerW) / 40;
            const major = i % 10 === 0;
            const hTick = major ? 15 : 8;
            ctx.fillRect(rx - 1, rulerY - hTick, 2, hTick);
        }
        ctx.font = '400 17px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText('SIDE A · C-60', padX, botBandY + botBandH - 22);
        ctx.textAlign = 'center';
        ctx.fillText('100          50          0', W / 2, botBandY + botBandH - 22);
        ctx.textAlign = 'right';
        ctx.fillText(' CrO₂ · 70µs', W - padX, botBandY + botBandH - 22);
        ctx.textAlign = 'left';
        ctx.restore();
    }
    /** Чёткая лицевая J-card футляра (без размытия — одинаково резкая в ящике и в фоне). */
    drawJCard(entry) {
        const ctx = entry.jcardCanvas.getContext('2d');
        if (!ctx)
            return;
        const W = JCARD_CANVAS_W;
        const H = JCARD_CANVAS_H;
        const spineBandW = Math.round(W * 0.125);
        const artX = spineBandW;
        const artW = W - spineBandW;
        const dark = this.isDark;
        const bandBg = dark ? '#15161b' : '#efede7';
        const bandInk = dark ? '#f3f3f6' : INK;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, entry.jcardCanvas.width, entry.jcardCanvas.height);
        ctx.save();
        ctx.scale(entry.jcardCanvas.width / W, entry.jcardCanvas.height / H);
        roundRectPath(ctx, 0, 0, W, H, 16);
        ctx.clip();
        ctx.fillStyle = bandBg;
        ctx.fillRect(0, 0, spineBandW, H);
        drawCoverInto(ctx, entry.coverImage, artX, 0, artW, H, entry.track);
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(artX - 2, 0, 2, H);
        ctx.fillStyle = SIGNAL_RED;
        ctx.beginPath();
        ctx.arc(Math.round(spineBandW / 2), 36, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bandInk;
        ctx.font = '700 26px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(String(entry.trackIndex + 1).padStart(2, '0'), Math.round(spineBandW / 2), 78);
        ctx.save();
        ctx.translate(Math.round(spineBandW / 2) + 7, H - 32);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'left';
        ctx.globalAlpha = 0.78;
        ctx.font = '400 19px "JetBrains Mono", ui-monospace, monospace';
        const label = `${(entry.track.artist || 'aDelete').toUpperCase()} — ${entry.track.title || 'Untitled'}`;
        ctx.fillText(fitText(ctx, label, H - 140), 0, 0);
        ctx.restore();
        ctx.restore();
    }
    /**
     * 3D-корешок футляра (торец коробки): в 3D-ящике повернут горизонтально к пользователю,
     * поэтому рисуем в системе (u: 0..H слева-направо, v: 0..W сверху-вниз) с чётким номером и Artist — Title.
     */
    drawSpine(entry) {
        const ctx = entry.spineCanvas.getContext('2d');
        if (!ctx)
            return;
        const W = SPINE_CANVAS_W;
        const H = SPINE_CANVAS_H;
        const dark = this.isDark;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.save();
        ctx.scale(entry.spineCanvas.width / W, entry.spineCanvas.height / H);
        // Поворот холста: (u: 0..H) слева-направо, (v: 0..W) сверху-вниз на лицевом торце в ящике
        ctx.translate(W, 0);
        ctx.rotate(Math.PI / 2);
        ctx.fillStyle = dark ? '#181920' : '#eceae3';
        ctx.fillRect(0, 0, H, W);
        // Тонкие кромки вкладыша
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.09)' : 'rgba(17,17,20,0.09)';
        ctx.fillRect(0, 0, H, 3);
        ctx.fillRect(0, W - 3, H, 3);
        // Сигнальная красная полоса слева
        ctx.fillStyle = SIGNAL_RED;
        ctx.fillRect(0, 0, 16, W);
        // Порядковый номер (01, 02, ...)
        const numStr = String(entry.trackIndex + 1).padStart(2, '0');
        ctx.fillStyle = dark ? '#f3f3f6' : INK;
        ctx.font = '700 40px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(numStr, 36, W / 2 + 2);
        // Разделительная вертикальная риска
        const textStart = numStr.length > 2 ? 136 : 114;
        ctx.fillStyle = dark ? 'rgba(243,243,246,0.2)' : 'rgba(17,17,20,0.2)';
        ctx.fillRect(textStart - 16, 30, 2, W - 60);
        // Необязательный бейдж тега справа
        let rightReserve = 28;
        if (entry.track.tag) {
            const tagText = entry.track.tag.toUpperCase();
            ctx.font = '500 22px "JetBrains Mono", ui-monospace, monospace';
            const tw = Math.min(160, ctx.measureText(tagText).width + 24);
            ctx.fillStyle = dark ? 'rgba(243,243,246,0.1)' : 'rgba(17,17,20,0.08)';
            roundRectPath(ctx, H - 24 - tw, W / 2 - 22, tw, 44, 22);
            ctx.fill();
            ctx.fillStyle = dark ? 'rgba(243,243,246,0.72)' : 'rgba(17,17,20,0.68)';
            ctx.textAlign = 'center';
            ctx.fillText(fitText(ctx, tagText, tw - 16), H - 24 - tw / 2, W / 2 + 1);
            ctx.textAlign = 'left';
            rightReserve = tw + 44;
        }
        // Artist — Title (чётким контрастным шрифтом)
        const maxTextW = Math.max(120, H - textStart - rightReserve);
        const artist = entry.track.artist || 'aDelete';
        const title = entry.track.title || 'Untitled';
        ctx.fillStyle = dark ? '#f3f3f6' : INK;
        ctx.font = '600 34px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.fillText(fitText(ctx, `${artist} — ${title}`, maxTextW), textStart, W / 2 + 2);
        ctx.restore();
    }
    /** Внутренний задний вкладыш футляра. */
    drawCaseBack(entry) {
        const ctx = entry.backCanvas.getContext('2d');
        if (!ctx)
            return;
        const W = BACK_CANVAS_W;
        const H = BACK_CANVAS_H;
        const dark = this.isDark;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.save();
        ctx.scale(entry.backCanvas.width / W, entry.backCanvas.height / H);
        ctx.fillStyle = dark ? '#121318' : '#e7e5de';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
        ctx.lineWidth = 2;
        ctx.strokeRect(16, 16, W - 32, H - 32);
        const rx = Math.round(W * 0.64);
        ctx.fillStyle = dark ? 'rgba(243,243,246,0.38)' : 'rgba(17,17,20,0.36)';
        ctx.font = '400 15px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText('aDelete ARCHIVE', rx, 48);
        ctx.fillText(`TAPE #${String(entry.trackIndex + 1).padStart(2, '0')}`, rx, 72);
        ctx.fillText(fitText(ctx, (entry.track.title || '').toUpperCase(), W - rx - 28), rx, H - 48);
        ctx.fillText('STEREO · C-60', rx, H - 26);
        ctx.restore();
    }
    applyThemeToEntity(e) {
        const dark = this.isDark;
        e.mats.shell.color.set(dark ? 0xd2d6e0 : 0xffffff);
        e.mats.plate.color.set(dark ? 0x262830 : 0xf0f0f3);
        e.mats.internals.color.set(dark ? 0xc2c6d0 : 0xffffff);
        e.mats.hub.color.set(dark ? 0xdcdfe6 : 0xf7f7f9);
        e.mats.screws.color.set(dark ? 0xd6d9e0 : 0xffffff);
        e.mats.caseShell.color.set(dark ? 0xcfd4e0 : 0xffffff);
        e.mats.caseEdges.color.set(dark ? 0xe5e9f5 : 0x20222a);
        e.lastOpacity = -1;
        e.lastCaseOpacity = -1;
        e.lastLift = -1;
    }
    snapGrid() {
        this.gridZ = this.state === 'GRID' ? 0 : -this.camDist * 0.44;
        this.updateGrid(0);
    }
    snapEntity(e) {
        if (e.trackIndex < 0)
            return;
        e.role = this.cassetteRoleFor(e.trackIndex);
        e.flyingHome = false;
        e.flightMode = 'none';
        e.flightT = 1;
        e.stowCarryY = 0;
        e.stowVelY = 0;
        e.pendingSfx = null;
        e.lift = 0;
        e.lastLift = -1;
        e.lastOpacity = -1;
        e.lastCaseOpacity = -1;
        e.lidAngle = 0;
        e.lidVel = 0;
        e.lidOpenedWide = false;
        e.lidOpenSfxPlayed = false;
        e.lidPivot.rotation.x = 0;
        e.lidPivot.updateMatrix();
        e.lastLidApplied = 0;
        e.offscreenCulled = false;
        e.closedLod = false;
        e.caseTrayMesh.visible = false;
        e.trayEdges.visible = false;
        e.caseSpineMesh.visible = true;
        e.caseRole = this.caseRoleFor();
        e.pendingCaseRole = e.caseRole;
        e.caseSwitchAt = 0;
        e.gridSettled = e.caseRole === 'slot' && this.state !== 'PLAYING';
        const caseTarget = this.computeCaseTarget(e);
        e.casePos.copy(this.tmpPos);
        e.caseVel.set(0, 0, 0);
        e.caseQuat.copy(this.tmpQuat);
        e.caseScale = caseTarget.scale;
        e.caseOpacity = caseTarget.opacity;
        this.applyCaseTransform(e);
        const casTarget = this.computeCassetteTarget(e);
        e.pos.copy(this.tmpPos);
        e.vel.set(0, 0, 0);
        e.quat.copy(this.tmpQuat);
        e.scale = casTarget.scale;
        e.opacity = casTarget.opacity;
        this.applyTransform(e);
        this.applyLook(e);
    }
    // ───────────────────────────── адаптивная раскладка ─────────────────────────────
    getGridSafeBand() {
        const h = Math.max(1, this.viewH);
        const topReserve = clamp(this.cachedTopReserve, 88, Math.max(88, h * 0.28));
        const bottomReserve = 52;
        const gridAvailH = Math.max(120, h - topReserve - bottomReserve);
        const gridCenterY = -(topReserve + gridAvailH / 2 - h / 2) * this.worldPerPx;
        return { gridAvailH, gridCenterY };
    }
    updateGridLayout() {
        const { gridAvailH, gridCenterY } = this.getGridSafeBand();
        this.computeGridLayout(this.viewW, gridAvailH, gridCenterY);
    }
    onViewportResize = () => {
        this.layoutPending = true;
        if (this.running)
            this.layout();
    };
    layout() {
        this.layoutPending = false;
        const rect = this.host.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        this.viewW = w;
        this.viewH = h;
        this.canvasLeft = rect.left;
        this.canvasTop = rect.top;
        this.canvasWidth = rect.width;
        this.canvasHeight = rect.height;
        this.isMobile = detectMobileProfile();
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
        this.renderer.setSize(w, h, false);
        const header = document.querySelector('.header');
        const hr = header?.getBoundingClientRect();
        this.cachedTopReserve = hr ? clamp(Math.max(88, hr.bottom - rect.top + 16), 88, h * 0.28) : 88;
        const topReserve = hr ? clamp(hr.bottom - rect.top + 16, 40, h * 0.3) : 78;
        const cap = this.caption?.root.getBoundingClientRect();
        const capTop = cap && cap.height > 0 ? cap.top - rect.top : h - 72;
        const bottomReserve = clamp(h - capTop + 14, 52, h * 0.32);
        const availH = Math.max(80, h - topReserve - bottomReserve);
        const aspect = w / h;
        const narrow = w < 560;
        const portrait = aspect < 0.9;
        const fracW = narrow ? 0.78 : portrait ? 0.66 : aspect > 2.1 ? 0.38 : 0.5;
        let pxW = Math.min(w * fracW, availH * 0.7 * (CW / CH), 700);
        pxW = Math.max(pxW, Math.min(w * 0.86, 140));
        this.worldPerPx = CW / pxW;
        const fov = portrait ? 34 : 30;
        this.camera.fov = fov;
        this.camera.aspect = aspect;
        const visH = h * this.worldPerPx;
        this.camDist = visH / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
        this.camera.position.set(0, 0, this.camDist);
        this.camera.near = Math.max(0.05, this.camDist * 0.04);
        this.camera.far = this.camDist * 6;
        this.camera.lookAt(0, 0, 0);
        this.camera.updateProjectionMatrix();
        this.anchorY = -(topReserve + availH / 2 - h / 2) * this.worldPerPx;
        this.fog.near = this.camDist * 1.25;
        this.fog.far = this.camDist * 3.5;
        this.updateGridLayout();
        this.gridY = this.state === 'PLAYING' ? this.anchorY : this.grid.gridCenterY;
        this.gridZ = this.state === 'GRID' ? 0 : this.state === 'PAUSED' ? -this.camDist * 0.28 : -this.camDist * 0.44;
        this.gridDim = this.state === 'GRID' ? 1 : 0.46;
    }
    /**
     * Адаптивная сетка 4×4 / 3×4 / 2×4 с окном максимум в 4 видимые строки:
     * - viewW >= 1200 -> 4 столбца;
     * - 760 <= viewW < 1200 -> 3 столбца;
     * - viewW < 760 -> 2 столбца.
     * Если треков больше cols * 4, размер карточек не сжимается — лишние строки скроллятся вертикально.
     */
    computeGridLayout(w, availH, gridCenterY) {
        const n = Math.max(1, this.filteredIndices.length);
        const maxCols = w >= 1200 ? 4 : w >= 760 ? 3 : 2;
        const cols = Math.max(1, Math.min(n, maxCols));
        const rows = Math.max(1, Math.ceil(n / cols));
        const padX = clamp(w * 0.05, 18, 64);
        const availW = Math.max(120, w - padX * 2);
        const wpp = this.worldPerPx;
        const availWW = availW * wpp;
        const availHW = availH * wpp;
        // Зазоры гарантируют отсутствие пересечений при наклоне и ховер-подъёме
        const gapX = 1.2;
        const gapY = 1.1;
        const unitW = CASE_W + gapX;
        const unitH = CASE_H + gapY;
        const totalGridUnitsW = cols * unitW - gapX;
        const fourRowUnitsH = VISIBLE_GRID_ROWS * unitH - gapY;
        const totalGridUnitsH = rows * unitH - gapY;
        const sByWidth = (availWW * 0.92) / totalGridUnitsW;
        const sByFourRows = (availHW * 0.94) / fourRowUnitsH;
        const idealCapPx = clamp(Math.min(availW, availH * 1.42) * (n === 1 ? 0.5 : n === 2 ? 0.42 : 0.34), 136, 320);
        const sCap = (idealCapPx * wpp) / CASE_W;
        const scale = n <= 2 ? Math.min(sByWidth, sByFourRows, sCap) : Math.min(sByWidth, sByFourRows);
        const cellW = unitW * scale;
        const cellH = unitH * scale;
        const contentH = totalGridUnitsH * scale;
        const windowH = fourRowUnitsH * scale;
        const bandHalfH = windowH * 0.5;
        let topY;
        let scrollMax;
        if (rows <= VISIBLE_GRID_ROWS) {
            scrollMax = 0;
            topY = ((rows - 1) / 2) * cellH;
        }
        else {
            topY = bandHalfH - (CASE_H * scale) * 0.5;
            scrollMax = Math.max(0, contentH - windowH);
        }
        this.grid = { cols, rows, scale, cellW, cellH, topY, bandHalfH, gridCenterY, scrollMax };
        this.gridScrollTarget = clamp(this.gridScrollTarget, 0, scrollMax);
        this.gridScrollCurrent = clamp(this.gridScrollCurrent, 0, scrollMax);
    }
    // ───────────────────────────── кадр ─────────────────────────────
    syncLoop() {
        const shouldRun = this.visible && !this.disposed && !document.hidden && this.tracks.length > 0;
        if (shouldRun && !this.running) {
            this.running = true;
            if (this.layoutPending)
                this.layout();
            this.lastFrameMs = 0;
            this.renderer.setAnimationLoop(this.frame);
        }
        else if (!shouldRun && this.running) {
            this.running = false;
            this.renderer.setAnimationLoop(null);
        }
    }
    frame = (timeMs) => {
        if (this.disposed)
            return;
        const frameStartMs = performance.now();
        const rawDt = this.lastFrameMs === 0 ? 0.016 : Math.max(0, (timeMs - this.lastFrameMs) / 1000);
        const dt = Math.min(rawDt, 1 / 45);
        this.lastFrameMs = timeMs;
        this.time += dt;
        const t = this.time;
        const useGyro = frameStartMs - this.gyroAt < 1500;
        const tx = useGyro ? this.gyroX : this.pointerNX;
        const ty = useGyro ? this.gyroY : this.pointerNY;
        this.smoothNX = damp(this.smoothNX, tx, 4.5, dt);
        this.smoothNY = damp(this.smoothNY, ty, 4.5, dt);
        this.updateGrid(dt);
        this.reconcilePool(false);
        if (this.hoverDirty)
            this.updateHover();
        // Во время stow не грузим GPU аплоадами; при обычном скролле GRID плавно заливаем 1 готовую J-card за кадр,
        // а в покое — до 3 готовых карточек за кадр для мгновенного появления обложек
        if (!this.isStowFrozen()) {
            if (this.deferredCoverTracks.size > 0) {
                for (const track of this.deferredCoverTracks) {
                    if (!track.metaReady)
                        this.onTrackVisible?.(track);
                    const entry = this.texCache.get(track.src);
                    if (entry)
                        this.syncCachedCover(entry, track, 'high');
                }
                this.deferredCoverTracks.clear();
            }
            const flushBudget = this.isSceneBusyForTextures() ? 1 : 3;
            for (let i = 0; i < flushBudget; i++) {
                if (!this.flushOneTextureUpdate())
                    break;
            }
        }
        // Упругий «кивок» кассеты при скипе трека (~260мс) и наклон при скраббинге прогресс-бара
        const skip = this.audio.getSkipWindImpulse();
        const skipGoal = skip.dir * skip.strength;
        const skipStiff = 220;
        const skipDamp = 2 * Math.sqrt(skipStiff) * 0.68;
        this.skipNodVel += ((skipGoal - this.skipNod) * skipStiff - this.skipNodVel * skipDamp) * dt;
        this.skipNod = clamp(this.skipNod + this.skipNodVel * dt, -1.25, 1.25);
        if (skipGoal === 0 && Math.abs(this.skipNod) < 0.001 && Math.abs(this.skipNodVel) < 0.005) {
            this.skipNod = 0;
            this.skipNodVel = 0;
        }
        if (this.barSeekPulseDir !== 0) {
            const elapsed = frameStartMs - this.barSeekPulseStart;
            if (elapsed >= 0 && elapsed < 280) {
                this.barSeekPulseVal = this.barSeekPulseDir * Math.pow(1 - elapsed / 280, 1.5);
            }
            else {
                this.barSeekPulseDir = 0;
                this.barSeekPulseVal = 0;
            }
        }
        if (this.barScrubActive) {
            this.barScrubTarget = damp(this.barScrubTarget, 0, 7, dt);
        }
        const scrubGoal = this.barScrubActive ? this.barScrubTarget : this.barSeekPulseVal;
        const scrubStiff = this.barScrubActive ? 190 : 140;
        const scrubDamp = 2 * Math.sqrt(scrubStiff) * 0.72;
        this.barScrubTiltVel += ((scrubGoal - this.barScrubTilt) * scrubStiff - this.barScrubTiltVel * scrubDamp) * dt;
        this.barScrubTilt = clamp(this.barScrubTilt + this.barScrubTiltVel * dt, -1.2, 1.2);
        if (scrubGoal === 0 && Math.abs(this.barScrubTilt) < 0.001 && Math.abs(this.barScrubTiltVel) < 0.005) {
            this.barScrubTilt = 0;
            this.barScrubTiltVel = 0;
        }
        let hasFlight = false;
        let hasStow = false;
        let hasUnsettledGrid = false;
        let visibleSlots = 0;
        for (const e of this.pool) {
            if (e.trackIndex >= 0) {
                this.updateEntity(e, dt, t);
                if (e.flightMode !== 'none') {
                    hasFlight = true;
                    if (e.flightMode === 'stow')
                        hasStow = true;
                }
                if (this.state === 'GRID' && !e.offscreenCulled && !e.gridSettled) {
                    hasUnsettledGrid = true;
                }
                if (e.caseRoot.visible || e.root.visible) {
                    visibleSlots++;
                }
            }
        }
        this.syncGridCassetteInstances();
        this.syncMotionState(hasFlight, hasUnsettledGrid);
        this.updateCaption();
        this.updateCursor();
        this.renderer.render(this.scene, this.camera);
        const frameEndMs = performance.now();
        const cpuMs = frameEndMs - frameStartMs;
        const pacingMs = Math.min(rawDt * 1000, 120);
        this.perfLastCalls = this.renderer.info.render.calls;
        this.perfLastTriangles = this.renderer.info.render.triangles;
        this.perfLastTextures = this.renderer.info.memory.textures;
        this.perfLastGeometries = this.renderer.info.memory.geometries;
        this.perfLastVisibleSlots = visibleSlots;
        this.perfFrameMsSum += pacingMs;
        this.perfCpuMsSum += cpuMs;
        this.perfFrameCount++;
        if (this.perfFrameCount > 240) {
            this.perfFrameMsSum *= 0.5;
            this.perfCpuMsSum *= 0.5;
            this.perfFrameCount = Math.floor(this.perfFrameCount * 0.5);
        }
        if (this.state === 'GRID') {
            this.perfGridMsSum += pacingMs;
            this.perfGridCount++;
            if (this.perfGridCount > 240) {
                this.perfGridMsSum *= 0.5;
                this.perfGridCount = Math.floor(this.perfGridCount * 0.5);
            }
        }
        if (hasStow) {
            this.perfStowMsSum += pacingMs;
            this.perfStowCount++;
            if (this.perfStowCount > 120) {
                this.perfStowMsSum *= 0.5;
                this.perfStowCount = Math.floor(this.perfStowCount * 0.5);
            }
        }
        if (this.perfEnabled && frameEndMs - this.perfLastLogMs >= 2000) {
            this.perfLastLogMs = frameEndMs;
            const stats = this.getPerfStats();
            console.log(`[MusicPerf] state=${stats.state} calls=${stats.calls} tris=${stats.triangles} tex=${stats.textures} vis=${stats.visibleSlots}/${stats.poolSize} fps=${stats.fps} frame=${stats.avgFrameMs}ms cpu=${stats.avgCpuMs}ms grid=${stats.avgGridFrameMs}ms stow=${stats.avgStowFrameMs}ms bgThrottle=${stats.bgMotionThrottled}`);
        }
    };
    syncGridWorldMatrix() {
        this.gridGroup.position.set(0, this.gridY, this.gridZ);
        this.gridGroup.rotation.set(this.gridTiltX, this.gridTiltY, 0, 'XYZ');
        this.gridContent.position.set(0, this.gridScrollCurrent, 0);
        this.gridGroup.updateMatrixWorld(true);
        this.gridContent.getWorldQuaternion(this.gridQuat);
    }
    updateGrid(dt) {
        const targetZ = this.state === 'GRID' ? 0 : this.state === 'PAUSED' ? -this.camDist * 0.28 : -this.camDist * 0.44;
        const targetY = this.state === 'PLAYING' ? this.anchorY : this.grid.gridCenterY;
        const targetDim = this.state === 'GRID' ? 1 : 0.46;
        this.gridZ = damp(this.gridZ, targetZ, 4.5, dt);
        this.gridY = damp(this.gridY, targetY, 5, dt);
        this.gridDim = damp(this.gridDim, targetDim, 6.5, dt);
        this.gridTiltX = damp(this.gridTiltX, -this.smoothNY * GRID_MICRO_TILT, 5, dt);
        this.gridTiltY = damp(this.gridTiltY, this.smoothNX * GRID_MICRO_TILT, 5, dt);
        const panning = this.gesture?.kind === 'pan' && this.gesture.mode === 'pan';
        const max = this.grid.scrollMax;
        if (!panning) {
            if (Math.abs(this.gridScrollVel) > 0.001) {
                this.gridScrollTarget += this.gridScrollVel * dt;
                this.gridScrollVel *= Math.exp(-4.2 * dt);
                if (this.gridScrollTarget > max) {
                    this.gridScrollTarget = damp(this.gridScrollTarget, max, 14, dt);
                    this.gridScrollVel *= Math.exp(-18 * dt);
                }
                else if (this.gridScrollTarget < 0) {
                    this.gridScrollTarget = damp(this.gridScrollTarget, 0, 14, dt);
                    this.gridScrollVel *= Math.exp(-18 * dt);
                }
                if (Math.abs(this.gridScrollVel) < 0.002)
                    this.gridScrollVel = 0;
            }
            else if (this.gridScrollTarget > max || this.gridScrollTarget < 0) {
                const bound = clamp(this.gridScrollTarget, 0, max);
                this.gridScrollTarget = damp(this.gridScrollTarget, bound, 14, dt);
                if (Math.abs(this.gridScrollTarget - bound) < 0.001) {
                    this.gridScrollTarget = bound;
                }
            }
        }
        const prevScroll = this.gridScrollCurrent;
        const followAlpha = 1 - Math.exp(-16 * dt);
        this.gridScrollCurrent += (this.gridScrollTarget - this.gridScrollCurrent) * followAlpha;
        if (!panning && Math.abs(this.gridScrollVel) < 0.001 && Math.abs(this.gridScrollTarget - this.gridScrollCurrent) < 0.0005) {
            this.gridScrollCurrent = this.gridScrollTarget;
        }
        // Единый сдвиг по Y для всех слотов сетки, чтобы левый и правый столбцы скроллились синхронно даже в полёте
        const scrollDeltaY = this.gridScrollCurrent - prevScroll;
        if (this.state === 'GRID' && Math.abs(scrollDeltaY) > 1e-6) {
            for (const e of this.pool) {
                if (e.trackIndex >= 0 && e.caseRole === 'slot') {
                    e.casePos.y += scrollDeltaY;
                    if (e.role === 'inCase' && !e.flyingHome) {
                        e.pos.y += scrollDeltaY;
                    }
                }
            }
        }
        this.syncGridWorldMatrix();
        this.tmpPos.set(0, 0, 0).applyMatrix4(this.gridContent.matrixWorld).project(this.camera);
        this.tmpPos2.set(0, 1, 0).applyMatrix4(this.gridContent.matrixWorld).project(this.camera);
        const sy = Math.abs((this.tmpPos2.y - this.tmpPos.y) * 0.5 * this.viewH);
        if (sy > 1e-4)
            this.gridPxPerUnit = sy;
    }
    staggerFor(e) {
        const rank = this.activeIndex >= 0 ? Math.abs(e.trackIndex - this.activeIndex) : e.slotId;
        return Math.min(rank, 10) * 0.028;
    }
    /** Целевая поза 3D-футляра (записывается в tmpPos / tmpQuat). */
    computeCaseTarget(e) {
        const t = this.time;
        const amp = this.reducedMotion ? 0.3 : 1;
        if (e.caseRole === 'float') {
            // Разделяем до MAX_FLOATING = 9 парящих футляров по непересекающимся угловым секторам и слоям глубины Z
            const s = e.seed;
            const kIdx = e.floatRank >= 0 ? e.floatRank : e.slotId % MAX_FLOATING;
            const D = this.camDist;
            const depth = 0.76 + (kIdx % 3) * 0.38;
            const z = -depth * D;
            const k = (D - z) / D;
            const halfW = this.viewW * this.worldPerPx * 0.5 * k;
            const halfH = this.viewH * this.worldPerPx * 0.5 * k;
            const sectorAng = (kIdx / MAX_FLOATING) * Math.PI * 2 + 0.35;
            const rad = 0.74 + (kIdx % 2) * 0.18;
            const groove = this.bands.bass * (0.5 + 0.5 * Math.sin(t * 1.7 + s.p3)) * 0.42 * k * amp;
            this.tmpPos.set(Math.cos(sectorAng) * rad * halfW * 0.88 + Math.sin(t * s.f1 * 5 + s.p1) * halfW * 0.035 * amp, this.anchorY * 0.35 + Math.sin(sectorAng) * rad * halfH * 0.82 + Math.cos(t * s.f2 * 5 + s.p2) * halfH * 0.035 * amp + groove, z);
            this.tmpEuler.set(s.rx * 0.7 + Math.sin(t * s.f3 * 2.5 + s.p1) * 0.18 * amp, s.ry * 0.6 + t * s.spin * 0.75 * amp, s.rz * 0.6 + Math.sin(t * s.f1 * 3 + s.p2) * 0.14 * amp, 'XYZ');
            this.tmpQuat.setFromEuler(this.tmpEuler);
            this.caseTargetOut.scale = 0.86 + this.bands.pulse * 0.025;
            this.caseTargetOut.opacity = 0.62;
            this.caseTargetOut.stiffness = 15;
            return this.caseTargetOut;
        }
        // Адаптивная сетка 4×4 / 3×4 / 2×4 лицом к пользователю (без пересечений и с мягким краем окна 4 строк)
        if (e.gridRank < 0) {
            this.tmpPos.set(0, this.gridY, -this.camDist * 0.5);
            this.tmpQuat.copy(this.gridQuat);
            this.caseTargetOut.scale = this.grid.scale * 0.9;
            this.caseTargetOut.opacity = 0;
            this.caseTargetOut.stiffness = 40;
            return this.caseTargetOut;
        }
        const { cols, scale: sg, cellW, cellH, topY, bandHalfH, scrollMax } = this.grid;
        const n = Math.max(1, this.filteredIndices.length);
        const rank = e.gridRank;
        const row = Math.floor(rank / Math.max(1, cols));
        const col = rank % Math.max(1, cols);
        const rowCols = Math.min(cols, n - row * cols);
        const sx = (col - (rowCols - 1) / 2) * cellW;
        const sy = topY - row * cellH;
        const lift = e.lift;
        this.tmpPos.set(sx, sy + lift * 0.18 * sg, lift * 1.15 * sg);
        this.tmpPos.applyMatrix4(this.gridContent.matrixWorld);
        this.tmpQuat.copy(this.gridQuat);
        if (lift > 0.001) {
            this.tmpEuler.set(-0.06 * lift, 0.05 * lift, 0, 'XYZ');
            this.tmpQuat.multiply(this.tmpQuat2FromEuler(this.tmpEuler));
        }
        let edgeOpacity = 1;
        let edgeScale = 1;
        if (scrollMax > 0.01) {
            const visY = sy + this.gridScrollCurrent;
            const workHalfY = bandHalfH - CASE_H * sg * 0.5;
            const over = Math.max(0, Math.abs(visY) - workHalfY);
            const edgeT = clamp(over / Math.max(1e-4, cellH * 0.55), 0, 1);
            const smoothFade = 1 - edgeT * edgeT * (3 - 2 * edgeT);
            edgeOpacity = smoothFade;
            edgeScale = 0.94 + 0.06 * smoothFade;
        }
        this.caseTargetOut.scale = sg * edgeScale * (1 + lift * 0.045);
        this.caseTargetOut.opacity = edgeOpacity * this.gridDim;
        this.caseTargetOut.stiffness = 46;
        return this.caseTargetOut;
    }
    hoverQuat = new THREE.Quaternion();
    tmpQuat2FromEuler(euler) {
        return this.hoverQuat.setFromEuler(euler);
    }
    /** Целевая поза самой кассеты (в фокусе на переднем плане ИЛИ внутри своего 3D-футляра). */
    computeCassetteTarget(e) {
        const t = this.time;
        const amp = this.reducedMotion ? 0.3 : 1;
        if (e.role === 'front') {
            const wpp = this.worldPerPx;
            const pullLimit = this.viewH * 0.4;
            const pullPx = this.dragY > 0 ? rubber(this.dragY, pullLimit) : -rubber(-this.dragY, 50);
            const pullNorm = clamp(pullPx / pullLimit, -0.3, 1);
            const hNorm = clamp(this.dragX / this.scrubRangePx(), -1, 1);
            const playing = this.state === 'PLAYING';
            const bob = Math.sin(t * 1.15) * 0.07 * amp * (playing ? 1 : 0.45);
            const barTilt = this.barScrubTilt;
            const skipNod = this.skipNod;
            this.tmpPos.set(this.dragX * wpp * 0.3 + barTilt * 0.38 + skipNod * 0.34, this.anchorY - pullPx * wpp + bob + this.bands.bass * 0.05, pullNorm * -1.2);
            this.tmpEuler.set(-this.smoothNY * 0.13 + pullNorm * 0.32 + Math.sin(t * 0.7) * 0.015 * amp, this.smoothNX * 0.2 + hNorm * 0.34 + barTilt * 0.16 + skipNod * 0.14, -hNorm * 0.2 - barTilt * 0.045 - skipNod * 0.045 + Math.sin(t * 0.9) * 0.01 * amp, 'XYZ');
            this.tmpQuat.setFromEuler(this.tmpEuler);
            const dragging = this.gesture?.kind === 'cassette' && this.gesture.mode !== 'pending';
            this.casTargetOut.scale = 1 - Math.max(0, pullNorm) * 0.1 + this.bands.pulse * 0.012;
            this.casTargetOut.opacity = 1;
            this.casTargetOut.stiffness = dragging ? 240 : 62;
            return this.casTargetOut;
        }
        // Внутри заднего лотка baseTray (строго утоплена по Z за передней крышкой frontLid)
        this.caseForward.set(0, 0, 1).applyQuaternion(e.caseQuat);
        this.tmpPos.copy(e.casePos).addScaledVector(this.caseForward, CASSETTE_SEAT_Z * e.caseScale);
        this.tmpQuat.copy(e.caseQuat);
        this.casTargetOut.scale = e.caseScale * 0.96;
        this.casTargetOut.opacity = e.caseOpacity;
        this.casTargetOut.stiffness = 44;
        return this.casTargetOut;
    }
    stepSpring(pos, vel, target, stiffness, dt) {
        const c = 2 * Math.sqrt(stiffness) * 0.9;
        const steps = Math.max(1, Math.ceil(dt / 0.012));
        const h = dt / steps;
        for (let i = 0; i < steps; i++) {
            vel.x += ((target.x - pos.x) * stiffness - vel.x * c) * h;
            vel.y += ((target.y - pos.y) * stiffness - vel.y * c) * h;
            vel.z += ((target.z - pos.z) * stiffness - vel.z * c) * h;
            pos.x += vel.x * h;
            pos.y += vel.y * h;
            pos.z += vel.z * h;
        }
    }
    /** Квадратичная 3D-кривая Безье (с поддержкой s > 1 для живого пружинного overshoot). */
    evalQuadraticBezier(out, p0, p1, p2, s) {
        const inv = 1 - s;
        const w0 = inv * inv;
        const w1 = 2 * inv * s;
        const w2 = s * s;
        out.set(p0.x * w0 + p1.x * w1 + p2.x * w2, p0.y * w0 + p1.y * w1 + p2.y * w2, p0.z * w0 + p1.z * w1 + p2.z * w2);
    }
    updateEntity(e, dt, now) {
        // 1) Обновляем роль и пружину 3D-футляра
        const desiredCaseRole = this.caseRoleFor();
        if (desiredCaseRole !== e.pendingCaseRole) {
            e.pendingCaseRole = desiredCaseRole;
            e.caseSwitchAt = desiredCaseRole === 'slot' && this.state === 'GRID' ? now : now + this.staggerFor(e);
        }
        if (e.caseRole !== e.pendingCaseRole && now >= e.caseSwitchAt) {
            e.caseRole = e.pendingCaseRole;
            e.gridSettled = false;
        }
        const liftTarget = this.state === 'GRID' && e.caseRole === 'slot' && this.hoverIndex === e.trackIndex ? 1 : 0;
        e.lift = damp(e.lift, liftTarget, 13, dt);
        const caseTarget = this.computeCaseTarget(e);
        // Строгий culling за пределами видимого вьюпорта сетки: не тратим CPU на матрицы/пружины/анимации
        const desiredRole = this.cassetteRoleFor(e.trackIndex);
        if (e.caseRole === 'slot' &&
            this.state !== 'PLAYING' &&
            desiredRole === 'inCase' &&
            e.role === 'inCase' &&
            e.flightMode === 'none' &&
            !e.flyingHome &&
            caseTarget.opacity <= 0.015 &&
            e.caseOpacity <= 0.025) {
            e.casePos.copy(this.tmpPos);
            e.caseVel.set(0, 0, 0);
            e.caseQuat.copy(this.tmpQuat);
            e.caseScale = caseTarget.scale;
            e.caseOpacity = 0;
            e.opacity = 0;
            e.gridSettled = true;
            e.offscreenCulled = true;
            if (e.caseRoot.visible)
                e.caseRoot.visible = false;
            if (e.root.visible)
                e.root.visible = false;
            return;
        }
        e.offscreenCulled = false;
        if (e.caseRole === 'slot' && this.state !== 'PLAYING') {
            if (e.gridSettled) {
                e.casePos.copy(this.tmpPos);
                e.caseVel.set(0, 0, 0);
                e.caseQuat.copy(this.tmpQuat);
                e.caseScale = caseTarget.scale;
                e.caseOpacity = caseTarget.opacity;
            }
            else {
                this.stepSpring(e.casePos, e.caseVel, this.tmpPos, caseTarget.stiffness, dt);
                e.caseQuat.slerp(this.tmpQuat, 1 - Math.exp(-caseTarget.stiffness * 0.16 * dt));
                e.caseScale = damp(e.caseScale, caseTarget.scale, caseTarget.stiffness * 0.16, dt);
                e.caseOpacity = damp(e.caseOpacity, caseTarget.opacity, 5.2, dt);
                if (e.casePos.distanceToSquared(this.tmpPos) < 0.0025 &&
                    e.caseVel.lengthSq() < 0.02 &&
                    Math.abs(e.caseScale - caseTarget.scale) < 0.005) {
                    e.gridSettled = true;
                }
            }
        }
        else {
            e.gridSettled = false;
            this.stepSpring(e.casePos, e.caseVel, this.tmpPos, caseTarget.stiffness, dt);
            e.caseQuat.slerp(this.tmpQuat, 1 - Math.exp(-caseTarget.stiffness * 0.16 * dt));
            e.caseScale = damp(e.caseScale, caseTarget.scale, caseTarget.stiffness * 0.16, dt);
            e.caseOpacity = damp(e.caseOpacity, caseTarget.opacity, 5.2, dt);
        }
        // 2) Проверяем смену роли самой кассеты
        if (desiredRole !== e.role) {
            const prev = e.role;
            e.role = desiredRole;
            this.onCassetteRoleChanged(e, prev);
        }
        // 3) Упругая пружина передней створки frontLid (откидывается наружу к камере в +Z вокруг верхней петли)
        let lidTarget = 0;
        if (e.flightMode === 'eject') {
            lidTarget = e.flightT < 0.54 ? 1.24 : 0;
        }
        else if (e.flightMode === 'stow') {
            lidTarget = e.flightT < 0.88 ? 1.22 : 0;
        }
        else if (e.lift > 0.01 && e.role === 'inCase') {
            // При наведении frontLid плавно откидывается наружу на ~20.6° вокруг верхней петли, открывая кассету в baseTray
            lidTarget = e.lift * 0.36;
        }
        if (lidTarget > 0 || e.lidAngle > 0 || Math.abs(e.lidVel) > 0.0001) {
            const prevLidAngle = e.lidAngle;
            const lidStiff = lidTarget > e.lidAngle ? 360 : 260;
            const lidDamp = 2 * Math.sqrt(lidStiff) * 0.72;
            e.lidVel += ((lidTarget - e.lidAngle) * lidStiff - e.lidVel * lidDamp) * dt;
            const rawNextLid = e.lidAngle + e.lidVel * dt;
            e.lidAngle = clamp(rawNextLid, 0, 1.42);
            const inForeground = this.state === 'GRID' || e.caseRole === 'slot';
            const caseAudible = inForeground || (e.caseRoot.visible && e.caseOpacity > 0.25);
            if (lidTarget > 0.5 && prevLidAngle <= 0.1 && e.lidAngle > 0.1 && !e.lidOpenSfxPlayed) {
                e.lidOpenSfxPlayed = true;
                if (caseAudible) {
                    this.audio.playSfx('case-open', inForeground ? 0.8 : 0.28);
                }
            }
            if (e.lidAngle > 0.58) {
                e.lidOpenedWide = true;
            }
            if (lidTarget === 0 && rawNextLid <= 0.015) {
                if (e.lidOpenedWide && e.lidVel < -0.4 && caseAudible) {
                    this.audio.playSfx('case-close', inForeground ? 1.0 : 0.36);
                }
                e.lidOpenedWide = false;
                e.lidOpenSfxPlayed = false;
                e.lidAngle = 0;
                e.lidVel = 0;
            }
            else if (lidTarget === 0 && e.lidAngle < 0.002 && Math.abs(e.lidVel) < 0.01) {
                e.lidAngle = 0;
                e.lidVel = 0;
                e.lidOpenedWide = false;
                e.lidOpenSfxPlayed = false;
            }
            if (Math.abs(e.lidAngle - e.lastLidApplied) > 1e-4) {
                e.lastLidApplied = e.lidAngle;
                e.lidPivot.rotation.x = -e.lidAngle;
                e.lidPivot.updateMatrix();
            }
        }
        const inForeground = this.state === 'GRID' || e.caseRole === 'slot';
        this.applyCaseTransform(e);
        // 4) Движение кассеты: строго через передний выход +Z лотка по 3D-дуге без клиппинга задней стенки
        if (e.flightMode === 'eject') {
            e.flightT = clamp(e.flightT + dt / e.flightDur, 0, 1);
            const u = e.flightT;
            const frontTarget = this.computeCassetteTarget(e);
            // Точка ворот строго спереди (+Z) от открытого лотка (без касания соседних коробок)
            this.caseForward.set(0, 0, 1).applyQuaternion(e.caseQuat);
            const gateDist = CASE_D * 1.85 * e.caseScale;
            this.gatePos.copy(e.casePos).addScaledVector(this.caseForward, gateDist);
            this.gatePos.y += 0.22 * e.caseScale;
            if (u <= 0.26) {
                // Фаза А: чистый выезд вперёд по +Z из лотка baseTray при раскрытой створке frontLid
                const s1 = easeOutCubic(u / 0.26);
                this.arcPosA.copy(e.casePos).addScaledVector(this.caseForward, CASSETTE_SEAT_Z * e.caseScale);
                e.pos.lerpVectors(this.arcPosA, this.gatePos, s1);
                this.tmpEuler.set(-0.11 * s1, 0.08 * s1, 0, 'XYZ');
                this.bankQuat.setFromEuler(this.tmpEuler);
                e.quat.copy(e.caseQuat).multiply(this.bankQuat);
                e.scale = THREE.MathUtils.lerp(e.caseScale * 0.96, e.caseScale * 1.04, s1);
            }
            else {
                // Фаза Б: объёмная 3D-дуга в центр экрана строго спереди (+Z) от сетки
                const raw2 = (u - 0.26) / 0.74;
                const s2 = springOvershoot(raw2);
                const arcBow = Math.sin(clamp(raw2, 0, 1) * Math.PI);
                this.ctrlPos.lerpVectors(this.gatePos, this.tmpPos, 0.46);
                this.ctrlPos.z = Math.max(this.gatePos.z, this.tmpPos.z) + 3.2;
                this.ctrlPos.y += 0.85;
                this.evalQuadraticBezier(e.pos, this.gatePos, this.ctrlPos, this.tmpPos, s2);
                this.tmpEuler.set(-0.14 * arcBow, 0.16 * arcBow, -0.06 * arcBow, 'XYZ');
                this.bankQuat.setFromEuler(this.tmpEuler);
                this.arcQuat.slerpQuaternions(e.caseQuat, this.tmpQuat, clamp(s2, 0, 1));
                e.quat.copy(this.arcQuat).multiply(this.bankQuat);
                e.scale = THREE.MathUtils.lerp(e.caseScale * 1.04, frontTarget.scale, s2);
            }
            e.opacity = damp(e.opacity, 1, 9, dt);
            if (e.pendingSfx === 'insert' && u >= 0.62) {
                this.audio.playSfx('insert', 1);
                e.pendingSfx = null;
            }
            if (u >= 1) {
                e.flightMode = 'none';
                e.vel.set(0, 0, 0);
            }
        }
        else if (e.flightMode === 'stow') {
            e.flightT = clamp(e.flightT + dt / e.flightDur, 0, 1);
            const u = e.flightT;
            // Точка захода строго спереди (+Z) в заранее открытый футляр
            this.caseForward.set(0, 0, 1).applyQuaternion(e.caseQuat);
            const gateDist = CASE_D * 1.85 * e.caseScale;
            this.gatePos.copy(e.casePos).addScaledVector(this.caseForward, gateDist);
            if (u <= 0.68) {
                // Фаза А: плавная 3D-дуга от переднего плана к входным воротам +Z перед лотком
                const raw1 = u / 0.68;
                const s1 = smootherstep01(raw1);
                const arcBow = Math.sin(raw1 * Math.PI);
                this.ctrlPos.lerpVectors(e.flightFromPos, this.gatePos, 0.5);
                this.ctrlPos.z = Math.max(e.flightFromPos.z, this.gatePos.z) + 3.2;
                this.ctrlPos.y += 0.65;
                this.evalQuadraticBezier(e.pos, e.flightFromPos, this.ctrlPos, this.gatePos, s1);
                this.tmpEuler.set(0.12 * arcBow, -0.1 * arcBow, 0.04 * arcBow, 'XYZ');
                this.bankQuat.setFromEuler(this.tmpEuler);
                this.arcQuat.slerpQuaternions(e.flightFromQuat, e.caseQuat, s1);
                e.quat.copy(this.arcQuat).multiply(this.bankQuat);
                e.scale = THREE.MathUtils.lerp(e.flightFromScale, e.caseScale * 0.98, s1);
            }
            else {
                // Фаза Б: чёткая посадка спереди (+Z -> CASSETTE_SEAT_Z) строго внутрь лотка baseTray
                const raw2 = (u - 0.68) / 0.32;
                const s2 = 1 - Math.pow(1 - clamp(raw2, 0, 1), 2.7);
                this.arcPosA.copy(this.gatePos);
                this.arcPosB.copy(e.casePos).addScaledVector(this.caseForward, CASSETTE_SEAT_Z * e.caseScale);
                e.pos.lerpVectors(this.arcPosA, this.arcPosB, s2);
                e.quat.copy(e.caseQuat);
                e.scale = THREE.MathUtils.lerp(e.caseScale * 0.98, e.caseScale * 0.96, s2);
            }
            // Плавно гасим инерцию вертикального смахивания в начале траектории stow без стыка
            if (Math.abs(e.stowVelY) > 1e-4 || Math.abs(e.stowCarryY) > 1e-4) {
                e.stowVelY *= Math.exp(-10 * dt);
                e.stowCarryY = (e.stowCarryY + e.stowVelY * dt) * Math.exp(-6.5 * dt);
                const fadeT = clamp((u - 0.45) / 0.4, 0, 1);
                const fade = 1 - fadeT * fadeT * (3 - 2 * fadeT);
                e.pos.y += e.stowCarryY * fade;
                if (u >= 0.85 || (Math.abs(e.stowVelY) < 1e-3 && Math.abs(e.stowCarryY) < 1e-3)) {
                    e.stowVelY = 0;
                    e.stowCarryY = 0;
                }
            }
            e.opacity = damp(e.opacity, e.caseOpacity, 7, dt);
            if (e.pendingSfx === 'drop' && u >= 0.93) {
                if (inForeground) {
                    this.audio.playSfx('drop', 0.85);
                }
                else if (e.caseRoot.visible && e.caseOpacity > 0.25) {
                    this.audio.playSfx('drop', 0.28);
                }
                e.pendingSfx = null;
            }
            if (u >= 1) {
                e.flightMode = 'none';
                e.flyingHome = false;
                e.stowCarryY = 0;
                e.stowVelY = 0;
                e.pos.copy(e.casePos).addScaledVector(this.caseForward, CASSETTE_SEAT_Z * e.caseScale);
                e.quat.copy(e.caseQuat);
                e.scale = e.caseScale * 0.96;
            }
        }
        else if (e.role === 'inCase' && !e.flyingHome) {
            // Кассета утоплена строго внутри заднего лотка baseTray (наклон/выдвижение даёт весь футляр целиком)
            this.caseForward.set(0, 0, 1).applyQuaternion(e.caseQuat);
            e.pos.copy(e.casePos).addScaledVector(this.caseForward, CASSETTE_SEAT_Z * e.caseScale);
            e.vel.copy(e.caseVel);
            e.quat.copy(e.caseQuat);
            e.scale = e.caseScale * 0.96;
            if (e.caseRole === 'float') {
                e.opacity = damp(e.opacity, 0, 6.5, dt);
            }
            else if (e.gridSettled) {
                e.opacity = e.caseOpacity;
            }
            else {
                e.opacity = damp(e.opacity, e.caseOpacity, 8.5, dt);
                if (Math.abs(e.opacity - e.caseOpacity) < 0.002) {
                    e.opacity = e.caseOpacity;
                }
            }
        }
        else {
            const casTarget = this.computeCassetteTarget(e);
            this.stepSpring(e.pos, e.vel, this.tmpPos, casTarget.stiffness, dt);
            e.quat.slerp(this.tmpQuat, 1 - Math.exp(-casTarget.stiffness * 0.16 * dt));
            e.scale = damp(e.scale, casTarget.scale, casTarget.stiffness * 0.16, dt);
            e.opacity = damp(e.opacity, casTarget.opacity, 5.5, dt);
        }
        const useLiveCassette = e.role === 'front' || e.flightMode !== 'none' || e.flyingHome || e.lidOpenedWide;
        if (useLiveCassette) {
            this.applyTransform(e);
        }
        this.applyLook(e);
        if (e.root.visible || (e.trackIndex === this.activeIndex && e.role === 'front')) {
            this.updateReels(e, dt);
        }
        if (e.pendingSfx && now > e.sfxDeadline) {
            e.pendingSfx = null;
        }
    }
    applyCaseTransform(e) {
        e.caseRoot.position.copy(e.casePos);
        e.caseRoot.quaternion.copy(e.caseQuat);
        e.caseRoot.scale.setScalar(Math.max(0.0001, e.caseScale));
    }
    applyTransform(e) {
        e.root.position.copy(e.pos);
        e.root.quaternion.copy(e.quat);
        e.root.scale.setScalar(Math.max(0.0001, e.scale));
    }
    /**
     * Синхронизирует матрицы и per-instance прозрачность:
     * - общего заднего лотка baseTray (gridTrayMesh, 1 draw call на все видимые футляры),
     * - и двух слоёв запечённой кассеты (gridCassetteShellMesh + gridCassetteCoreMesh, 2 draw call).
     * Живой e.root (в деке/eject/stow) автоматически исключается из инстансов кассеты.
     */
    syncGridCassetteInstances() {
        let trayCount = 0;
        let casCount = 0;
        const trayOpArr = this.gridTrayOpacityAttr.array;
        const casOpArr = this.gridInstOpacityAttr.array;
        for (const e of this.pool) {
            if (e.trackIndex < 0 || e.offscreenCulled || !e.caseRoot.visible)
                continue;
            if (e.caseOpacity > 0.02) {
                this.instScale.setScalar(Math.max(0.0001, e.caseScale));
                this.instMat.compose(e.casePos, e.caseQuat, this.instScale);
                this.gridTrayMesh.setMatrixAt(trayCount, this.instMat);
                trayOpArr[trayCount] = clamp(e.caseOpacity, 0, 1);
                trayCount++;
            }
            if (e.role !== 'inCase' ||
                e.flightMode !== 'none' ||
                e.flyingHome ||
                e.root.visible ||
                e.opacity <= 0.02) {
                continue;
            }
            this.instScale.setScalar(Math.max(0.0001, e.scale));
            this.instMat.compose(e.pos, e.quat, this.instScale);
            this.gridCassetteShellMesh.setMatrixAt(casCount, this.instMat);
            this.gridCassetteCoreMesh.setMatrixAt(casCount, this.instMat);
            casOpArr[casCount] = clamp(e.opacity, 0, 1);
            casCount++;
        }
        const showTray = trayCount > 0;
        this.gridTrayMesh.visible = showTray;
        this.gridTrayMesh.count = trayCount;
        if (showTray) {
            this.gridTrayMesh.instanceMatrix.needsUpdate = true;
            this.gridTrayOpacityAttr.needsUpdate = true;
        }
        const showCas = casCount > 0;
        this.gridCassetteShellMesh.visible = showCas;
        this.gridCassetteCoreMesh.visible = showCas;
        this.gridCassetteShellMesh.count = casCount;
        this.gridCassetteCoreMesh.count = casCount;
        if (showCas) {
            this.gridCassetteShellMesh.instanceMatrix.needsUpdate = true;
            this.gridCassetteCoreMesh.instanceMatrix.needsUpdate = true;
            this.gridInstOpacityAttr.needsUpdate = true;
        }
    }
    updateReels(e, dt) {
        const isActive = e.trackIndex >= 0 && e.trackIndex === this.activeIndex;
        let target = isActive ? this.audio.getTapeSpeed() : 0;
        if (isActive) {
            if (this.barScrubActive) {
                target = this.barScrubTarget * 6.8;
            }
            else if (Math.abs(this.barSeekPulseVal) > 0.01) {
                target += this.barSeekPulseVal * 6.5;
            }
        }
        // Прямо следуем за кривой мотора, скип-импульсом (±7.5x) и перемоткой прогресс-бара без обрезки скорости
        e.reelSpeed = damp(e.reelSpeed, target, 20, dt);
        if (Math.abs(e.reelSpeed) < 1e-4 && target === 0)
            e.reelSpeed = 0;
        const duration = isActive ? this.audio.getDuration() : 0;
        const p = isActive && duration > 0 ? clamp(this.audio.getPosition() / duration, 0, 1) : isActive ? e.progress : 0;
        e.progress = damp(e.progress, p, 8, dt || 1);
        const rL = packRadius(1 - e.progress);
        const rR = packRadius(e.progress);
        e.reelAngleL += ((e.reelSpeed * TAPE_V) / rL) * dt;
        e.reelAngleR += ((e.reelSpeed * TAPE_V) / rR) * dt;
        e.hubL.rotation.z = e.reelAngleL;
        e.hubR.rotation.z = e.reelAngleR;
        e.packL.rotation.z = e.reelAngleL;
        e.packR.rotation.z = e.reelAngleR;
        e.packL.scale.set(rL, rL, 1);
        e.packR.scale.set(rR, rR, 1);
        e.hubL.updateMatrix();
        e.hubR.updateMatrix();
        e.packL.updateMatrix();
        e.packR.updateMatrix();
        if (isActive) {
            const nextOffset = this.activeTapeTex.offset.x - ((e.reelSpeed * TAPE_V * dt) / TAPE_STRIP_W) * TAPE_REPEAT;
            this.activeTapeTex.offset.x = ((nextOffset % 1) + 1) % 1;
        }
        if (Math.abs(e.progress - e.segProgress) > 0.0004) {
            e.segProgress = e.progress;
            this.placeSegment(e.segL, e.wrapL, -HUB_X, HUB_Y, rL, -ROLLER_X, ROLLER_Y, true);
            this.placeSegment(e.segR, e.wrapR, HUB_X, HUB_Y, rR, ROLLER_X, ROLLER_Y, false);
        }
    }
    placeSegment(mesh, wrapMesh, cx, cy, r, rx, ry, left) {
        const half = TAPE_THICK * 0.5;
        const tan = externalCommonTangent(cx, cy, r + half, rx, ry, ROLLER_R + half, left);
        // Ориентируем локальную ось +X строго вдоль направления движения ленты при проигрывании:
        // слева — от катушки вниз к ролику (t1 → t2), справа — от ролика вверх к катушке (t2 → t1)
        const sx = left ? tan.t1x : tan.t2x;
        const sy = left ? tan.t1y : tan.t2y;
        const ex = left ? tan.t2x : tan.t1x;
        const ey = left ? tan.t2y : tan.t1y;
        const dx = ex - sx;
        const dy = ey - sy;
        const len = Math.max(0.01, Math.hypot(dx, dy));
        mesh.position.set((sx + ex) / 2, (sy + ey) / 2, 0);
        mesh.rotation.set(0, 0, Math.atan2(dy, dx));
        mesh.scale.set(len, 1, 1);
        mesh.updateMatrix();
        wrapMesh.rotation.set(0, 0, tan.nAngle);
        wrapMesh.updateMatrix();
    }
    syncCardTransparency(mat, opaque, opacity, alwaysWriteDepth = false) {
        const wantTransparent = !opaque;
        const wantDepthWrite = alwaysWriteDepth || opaque;
        if (mat.transparent !== wantTransparent || mat.depthWrite !== wantDepthWrite) {
            mat.transparent = wantTransparent;
            mat.depthWrite = wantDepthWrite;
            mat.needsUpdate = true;
        }
        if (alwaysWriteDepth) {
            mat.alphaTest = opaque ? 0.5 : Math.max(0.005, opacity * 0.5);
        }
        mat.opacity = opaque ? 1 : opacity;
    }
    applyLook(e) {
        const o = clamp(e.opacity, 0, 1);
        const isActive = e.trackIndex >= 0 && e.trackIndex === this.activeIndex;
        const sm = this.sharedMats;
        // LOD-culling внутренностей: для всех футляров в сетке (включая ховер с приоткрытой крышкой)
        // рисуем единую InstancedMesh-кассету без поп-ина; живой e.root включаем только при деке / eject / stow
        const useLiveCassette = e.role === 'front' || e.flightMode !== 'none' || e.flyingHome || e.lidOpenedWide;
        const wantClosedSlotLod = !useLiveCassette && e.caseRole === 'slot';
        if (wantClosedSlotLod !== e.closedLod) {
            e.closedLod = wantClosedSlotLod;
            e.caseSpineMesh.visible = !wantClosedSlotLod;
        }
        if (!useLiveCassette) {
            if (e.root.visible)
                e.root.visible = false;
        }
        else {
            // Если кассета перешла в активный 3D-режим (дека / eject / stow) — гарантируем отрисовку label + spine
            if (e.texEntry?.detailDirty) {
                this.drawDetailTextures(e.texEntry);
            }
            if (Math.abs(o - e.lastOpacity) > 0.004 || isActive !== e.usingActiveTape || !e.root.visible) {
                e.lastOpacity = o;
                e.usingActiveTape = isActive;
                const m = e.mats;
                const wantOpaque = o >= 0.995;
                if (wantOpaque) {
                    if (!e.usingOpaqueCassette) {
                        e.usingOpaqueCassette = true;
                        e.internalsMesh.material = sm.internalsOpaque;
                        e.screwsMesh.material = sm.screwsOpaque;
                        e.hubL.material = sm.hubOpaque;
                        e.hubR.material = sm.hubOpaque;
                        e.packL.material = sm.packOpaque;
                        e.packR.material = sm.packOpaque;
                        e.shellMesh.material = sm.shellFull;
                        e.plateMesh.material = sm.plateFull;
                    }
                    const tapeMat = isActive ? sm.activeTapeOpaque : sm.idleTapeOpaque;
                    e.tapeMesh.material = tapeMat;
                    e.segL.material = tapeMat;
                    e.segR.material = tapeMat;
                    e.wrapL.material = tapeMat;
                    e.wrapR.material = tapeMat;
                    this.syncCardTransparency(m.label, true, 1);
                }
                else {
                    if (e.usingOpaqueCassette) {
                        e.usingOpaqueCassette = false;
                        e.internalsMesh.material = m.internals;
                        e.screwsMesh.material = m.screws;
                        e.hubL.material = m.hub;
                        e.hubR.material = m.hub;
                        e.packL.material = m.pack;
                        e.packR.material = m.pack;
                        e.tapeMesh.material = m.tape;
                        e.segL.material = m.tape;
                        e.segR.material = m.tape;
                        e.wrapL.material = m.tape;
                        e.wrapR.material = m.tape;
                        e.shellMesh.material = m.shell;
                        e.plateMesh.material = m.plate;
                    }
                    const targetTapeTex = isActive ? this.activeTapeTex : this.baseTapeTex;
                    if (m.tape.map !== targetTapeTex) {
                        m.tape.map = targetTapeTex;
                    }
                    const shellFade = Math.min(1, o / 0.35);
                    m.shell.opacity = this.shellOpacity * shellFade * (0.55 + 0.45 * o);
                    m.plate.opacity = this.plateOpacity * o;
                    m.screws.opacity = o;
                    m.internals.opacity = o;
                    m.hub.opacity = o;
                    m.pack.opacity = o;
                    m.tape.opacity = o;
                    this.syncCardTransparency(m.label, false, o);
                }
                e.root.visible = o > 0.02;
            }
        }
        const co = clamp(e.caseOpacity, 0, 1);
        const activeHighlight = isActive && this.state === 'GRID' ? 0.58 : 0;
        const highlight = Math.max(e.lift, activeHighlight);
        const liftChanged = Math.abs(highlight - e.lastLift) > 0.004;
        if (Math.abs(co - e.lastCaseOpacity) > 0.004 || liftChanged || e.caseRoot.visible !== co > 0.02) {
            e.lastCaseOpacity = co;
            e.lastLift = highlight;
            const m = e.mats;
            const caseOpaque = co >= 0.995;
            const useSharedCase = caseOpaque && highlight <= 0.004;
            if (useSharedCase) {
                if (!e.usingSharedCase) {
                    e.usingSharedCase = true;
                    e.caseTrayMesh.material = sm.caseShellGrid;
                    e.caseLidMesh.material = sm.caseShellGrid;
                    e.trayEdges.material = sm.caseEdgesGrid;
                    e.lidEdges.material = sm.caseEdgesGrid;
                }
            }
            else {
                if (e.usingSharedCase) {
                    e.usingSharedCase = false;
                    e.caseTrayMesh.material = m.caseShell;
                    e.caseLidMesh.material = m.caseShell;
                    e.trayEdges.material = m.caseEdges;
                    e.lidEdges.material = m.caseEdges;
                }
                m.caseShell.opacity = (this.caseShellOpacity + highlight * 0.08) * co;
                m.caseShell.emissive.copy(this.accent).multiplyScalar(0.24 * highlight);
                if (activeHighlight > 0 && e.lift < 0.1) {
                    m.caseEdges.color.copy(this.accent);
                }
                else {
                    m.caseEdges.color.set(this.isDark ? 0xe5e9f5 : 0x20222a);
                }
                m.caseEdges.opacity = (this.caseEdgeOpacity + highlight * 0.42) * co;
            }
            this.syncCardTransparency(m.caseJCard, caseOpaque, co, true);
            if (e.caseSpineMesh.visible) {
                this.syncCardTransparency(m.caseSpine, caseOpaque, co);
            }
            this.syncCardTransparency(m.caseBack, caseOpaque, co);
            e.caseRoot.visible = co > 0.02;
        }
    }
    updateCaption() {
        const cap = this.caption;
        if (!cap)
            return;
        const showIdx = this.state === 'GRID' && this.hoverIndex >= 0 ? this.hoverIndex : this.activeIndex;
        const track = this.tracks[showIdx];
        const key = `${showIdx}|${track?.title ?? ''}|${track?.artist ?? ''}`;
        if (key !== this.captionKey) {
            this.captionKey = key;
            cap.title.textContent = track?.title ?? '';
            cap.artist.textContent = track?.artist ?? '';
            cap.root.classList.toggle('is-empty', !track);
        }
        let time;
        let progress = 0;
        if (showIdx === this.activeIndex && showIdx >= 0) {
            const pos = this.audio.getPosition();
            const dur = this.audio.getDuration();
            time = `${formatTime(pos)} / ${formatTime(dur)}`;
            progress = dur > 0 ? Math.max(0, Math.min(1, pos / dur)) : 0;
        }
        else {
            const total = String(this.tracks.length).padStart(2, '0');
            time = `${String(showIdx + 1).padStart(2, '0')} / ${total}`;
        }
        if (time !== this.captionTime) {
            this.captionTime = time;
            cap.time.textContent = time;
        }
        const quantized = Math.round(progress * 1000) / 1000;
        if (cap.progressFill && quantized !== this.captionProgress) {
            this.captionProgress = quantized;
            cap.progressFill.style.transform = `scaleX(${quantized.toFixed(3)})`;
        }
        const pct = Math.round(progress * 100);
        if (cap.progress && pct !== this.captionProgressPct) {
            this.captionProgressPct = pct;
            cap.progress.setAttribute('aria-valuenow', String(pct));
        }
    }
    updateCursor() {
        let cursor = '';
        const g = this.gesture;
        if (g?.kind === 'cassette' && g.mode !== 'pending')
            cursor = 'grabbing';
        else if (g?.kind === 'pan' && g.mode === 'pan')
            cursor = 'grabbing';
        else if (this.hoverIndex >= 0)
            cursor = this.hoverIndex === this.activeIndex && this.state !== 'GRID' ? 'grab' : 'pointer';
        else if (this.state === 'GRID' && this.grid.scrollMax > 0.01)
            cursor = 'grab';
        if (cursor !== this.cursor) {
            this.cursor = cursor;
            this.canvas.style.cursor = cursor;
        }
    }
    updateHover() {
        this.hoverDirty = false;
        if (this.mouseClientX < 0 || this.gesture?.mode === 'pan') {
            this.hoverIndex = -1;
            return;
        }
        this.hoverIndex = this.pick(this.mouseClientX, this.mouseClientY);
    }
    // ───────────────────────────── пикинг ─────────────────────────────
    pick(clientX, clientY) {
        if (this.canvasWidth <= 0 || this.canvasHeight <= 0)
            return -1;
        this.ndc.set(((clientX - this.canvasLeft) / this.canvasWidth) * 2 - 1, -((clientY - this.canvasTop) / this.canvasHeight) * 2 + 1);
        this.raycaster.setFromCamera(this.ndc, this.camera);
        let best = -1;
        let bestDist = Infinity;
        for (const e of this.pool) {
            if (e.trackIndex < 0 || e.offscreenCulled)
                continue;
            if (e.role === 'front') {
                if (e.opacity < 0.3 || !e.root.visible)
                    continue;
                e.root.updateMatrixWorld(false);
                this.invMat.copy(e.root.matrixWorld).invert();
                this.localRay.copy(this.raycaster.ray).applyMatrix4(this.invMat);
                if (this.localRay.intersectBox(this.hitBox, this.hitPoint)) {
                    this.hitPoint.applyMatrix4(e.root.matrixWorld);
                    const d = this.hitPoint.distanceTo(this.raycaster.ray.origin);
                    if (d < bestDist) {
                        bestDist = d;
                        best = e.trackIndex;
                    }
                }
            }
            else if (e.caseRole === 'slot') {
                if (e.caseOpacity < 0.25 || !e.caseRoot.visible)
                    continue;
                e.caseRoot.updateMatrixWorld(false);
                this.invMat.copy(e.caseRoot.matrixWorld).invert();
                this.localRay.copy(this.raycaster.ray).applyMatrix4(this.invMat);
                if (this.localRay.intersectBox(this.caseHitBox, this.hitPoint)) {
                    this.hitPoint.applyMatrix4(e.caseRoot.matrixWorld);
                    const d = this.hitPoint.distanceTo(this.raycaster.ray.origin);
                    if (d < bestDist) {
                        bestDist = d;
                        best = e.trackIndex;
                    }
                }
            }
        }
        return best;
    }
    // ───────────────────────────── жесты ─────────────────────────────
    scrubRangePx() {
        return clamp(this.viewW * 0.3, 110, 360);
    }
    swipeThresholdPx() {
        return clamp(this.viewW * 0.1, 44, 120);
    }
    downThresholdPx() {
        return clamp(this.viewH * 0.1, 72, 92);
    }
    onPointerDown = (e) => {
        if (this.gesture || this.tracks.length === 0)
            return;
        if (e.pointerType === 'mouse' && e.button !== 0)
            return;
        const touchLike = e.pointerType !== 'mouse';
        this.refreshCanvasRect();
        const hit = this.pick(e.clientX, e.clientY);
        const nearEdge = e.clientX - this.canvasLeft < 26 || this.canvasLeft + this.canvasWidth - e.clientX < 26;
        let kind;
        if (this.state === 'GRID')
            kind = hit >= 0 ? 'box' : this.isGridScrollLocked() ? 'void' : 'pan';
        else if (hit >= 0 && hit === this.activeIndex)
            kind = 'cassette';
        else if (hit >= 0 && this.state === 'PAUSED')
            kind = 'box';
        else
            kind = 'void';
        if (touchLike && nearEdge && kind !== 'cassette')
            kind = 'void';
        // Захватываем тач сразу только если попали именно в активную кассету на переднем плане;
        // по пустому фону и в GRID оставляем горизонтальные свайпы свободными для перелистывания #deck.
        this.captureTouch = touchLike && kind === 'cassette';
        const now = performance.now();
        this.gesture = {
            kind,
            mode: 'pending',
            pointerId: e.pointerId,
            pointerType: e.pointerType,
            index: hit,
            startX: e.clientX,
            startY: e.clientY,
            lastX: e.clientX,
            lastY: e.clientY,
            startT: now,
            lastT: now,
            vx: 0,
            vy: 0,
            wasPlaying: this.audio.isPlaying,
            scrubbing: false,
        };
        if (this.state === 'GRID' && (kind === 'pan' || kind === 'box')) {
            this.gridScrollVel = 0;
            this.gridScrollTarget = clamp(this.gridScrollCurrent, 0, this.grid.scrollMax);
            this.touchSamples.length = 0;
        }
        if (kind === 'cassette' || (!touchLike && (kind === 'pan' || (kind === 'box' && this.state === 'GRID')))) {
            try {
                this.canvas.setPointerCapture(e.pointerId);
            }
            catch {
                /* не критично */
            }
        }
    };
    onPointerMove = (e) => {
        if (e.pointerType === 'mouse') {
            this.mouseClientX = e.clientX;
            this.mouseClientY = e.clientY;
            this.hoverDirty = true;
        }
        const g = this.gesture;
        if (!g || e.pointerId !== g.pointerId)
            return;
        const now = performance.now();
        const dtm = Math.max(1, now - g.lastT);
        g.vx += ((e.clientX - g.lastX) / dtm - g.vx) * 0.35;
        g.vy += ((e.clientY - g.lastY) / dtm - g.vy) * 0.35;
        const dx = e.clientX - g.startX;
        const dy = e.clientY - g.startY;
        const dist = Math.hypot(dx, dy);
        const slop = g.pointerType === 'mouse' ? 6 : 11;
        if (g.kind === 'cassette') {
            if (g.mode === 'pending' && dist > slop) {
                if (Math.abs(dy) > Math.abs(dx)) {
                    g.mode = dy > 0 ? 'down' : 'up';
                    if (dy > 0)
                        this.dismissHint();
                }
                else {
                    g.mode = 'horizontal';
                    g.scrubbing = true;
                    this.audio.beginScrub();
                    this.dismissHint();
                }
            }
            if (g.mode === 'horizontal') {
                this.dragX = dx;
                this.dragY = 0;
                this.audio.updateScrub(clamp(dx / this.scrubRangePx(), -1, 1));
            }
            else if (g.mode === 'down') {
                this.dragY = dy;
                this.dragX = dx * 0.25;
            }
            else if (g.mode === 'up') {
                this.dragY = dy;
                this.dragX = 0;
            }
        }
        else if (g.kind === 'box' && dist > slop) {
            if (this.state === 'GRID' && !this.isGridScrollLocked() && Math.abs(dy) > Math.abs(dx) * 1.15) {
                g.kind = 'pan';
            }
            else {
                g.kind = 'void';
                this.captureTouch = false;
            }
        }
        if (g.kind === 'pan') {
            if (this.isGridScrollLocked()) {
                g.kind = 'void';
                this.captureTouch = false;
            }
            else if (g.mode === 'pan' || (dist > slop && Math.abs(dy) > Math.abs(dx) * 1.15)) {
                if (g.mode !== 'pan') {
                    g.mode = 'pan';
                    this.gridScrollVel = 0;
                    this.touchSamples.length = 0;
                    this.touchSamples.push({ y: g.lastY, t: g.lastT });
                    if (g.pointerType !== 'mouse') {
                        this.captureTouch = true;
                        try {
                            this.canvas.setPointerCapture(e.pointerId);
                        }
                        catch {
                            /* не критично */
                        }
                    }
                }
                const ddy = e.clientY - g.lastY;
                let deltaWorld = -ddy / Math.max(1e-3, this.gridPxPerUnit);
                const max = this.grid.scrollMax;
                if ((this.gridScrollTarget > max && deltaWorld > 0) || (this.gridScrollTarget < 0 && deltaWorld < 0)) {
                    deltaWorld *= 0.28;
                }
                this.gridScrollTarget += deltaWorld;
                this.touchSamples.push({ y: e.clientY, t: now });
                while (this.touchSamples.length > 2) {
                    const oldest = this.touchSamples[0];
                    if (oldest && now - oldest.t > 65) {
                        this.touchSamples.shift();
                    }
                    else {
                        break;
                    }
                }
                this.hoverIndex = -1;
                this.dismissHint();
            }
            else if (dist > slop && Math.abs(dx) > Math.abs(dy) * 1.15) {
                g.kind = 'void';
                this.captureTouch = false;
            }
        }
        g.lastX = e.clientX;
        g.lastY = e.clientY;
        g.lastT = now;
    };
    onPointerUp = (e) => {
        const g = this.gesture;
        if (!g || e.pointerId !== g.pointerId)
            return;
        this.gesture = null;
        this.captureTouch = false;
        this.releaseCapture(e.pointerId);
        const dx = e.clientX - g.startX;
        const dy = e.clientY - g.startY;
        const dist = Math.hypot(dx, dy);
        const dur = performance.now() - g.startT;
        const slop = g.pointerType === 'mouse' ? 6 : 11;
        switch (g.kind) {
            case 'cassette':
                if (g.mode === 'pending' && dist <= slop && dur < 700) {
                    this.handleTap();
                }
                else if (g.mode === 'horizontal') {
                    this.audio.endScrub();
                    if (!g.wasPlaying && dx > this.swipeThresholdPx()) {
                        this.dismissHint();
                        this.audio.play();
                    }
                }
                else if (g.mode === 'down') {
                    if (dy > this.downThresholdPx() || (g.vy > 0.55 && dy > 30)) {
                        const pullLimit = this.viewH * 0.4;
                        const dragOffsetY = this.dragY > 0 ? -rubber(this.dragY, pullLimit) * this.worldPerPx : 0;
                        const dragVelY = -clamp(g.vy * 1000, 0, 2600) * this.worldPerPx;
                        this.enterGrid(dragOffsetY, dragVelY);
                    }
                }
                break;
            case 'box':
                if (dist <= slop * 1.5 && g.index >= 0)
                    this.selectIndex(g.index);
                break;
            case 'pan': {
                if (g.mode === 'pan' && this.touchSamples.length >= 2) {
                    const nowUp = performance.now();
                    const first = this.touchSamples[0];
                    const last = this.touchSamples[this.touchSamples.length - 1];
                    if (first && last && nowUp - last.t < 90 && last.t - first.t >= 8) {
                        const velPx = (last.y - first.y) / ((last.t - first.t) / 1000);
                        const velWorld = -velPx / Math.max(1e-3, this.gridPxPerUnit);
                        this.gridScrollVel = clamp(velWorld, -this.grid.cellH * 18, this.grid.cellH * 18);
                    }
                }
                this.touchSamples.length = 0;
                break;
            }
            case 'void':
                break;
        }
        this.dragX = 0;
        this.dragY = 0;
    };
    onPointerCancel = (e) => {
        const g = this.gesture;
        if (!g || e.pointerId !== g.pointerId)
            return;
        this.gesture = null;
        this.releaseCapture(e.pointerId);
        if (g.scrubbing)
            this.audio.endScrub();
        this.dragX = 0;
        this.dragY = 0;
        this.touchSamples.length = 0;
        this.captureTouch = false;
    };
    onPointerLeave = (e) => {
        if (e.pointerType !== 'mouse')
            return;
        this.mouseClientX = -1;
        this.mouseClientY = -1;
        this.hoverDirty = true;
    };
    releaseCapture(pointerId) {
        try {
            if (this.canvas.hasPointerCapture(pointerId))
                this.canvas.releasePointerCapture(pointerId);
        }
        catch {
            /* не критично */
        }
    }
    onWheel = (e) => {
        if (this.state !== 'GRID')
            return;
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY))
            return;
        e.preventDefault();
        e.stopPropagation();
        if (this.isGridScrollLocked() || this.grid.scrollMax <= 0.01)
            return;
        const deltaPx = e.deltaMode === 1
            ? e.deltaY * 32
            : e.deltaMode === 2
                ? e.deltaY * this.viewH * 0.85
                : e.deltaY;
        const deltaWorld = deltaPx / Math.max(1e-3, this.gridPxPerUnit);
        this.gridScrollVel = 0;
        this.gridScrollTarget = clamp(this.gridScrollTarget + deltaWorld, 0, this.grid.scrollMax);
        this.motionHoldUntil = Math.max(this.motionHoldUntil, performance.now() + 260);
        this.hoverIndex = -1;
        this.dismissHint();
    };
    onTouchStart = (e) => {
        const t0 = e.touches[0];
        if (t0 && e.touches.length === 1) {
            this.touchStartX = t0.clientX;
            this.touchStartY = t0.clientY;
        }
        if (!this.captureTouch)
            return;
        if (e.cancelable)
            e.preventDefault();
        e.stopPropagation();
    };
    onTouchMove = (e) => {
        if (!this.captureTouch && !this.isGridScrollLocked() && this.grid.scrollMax > 0.01 && e.touches.length === 1) {
            const t0 = e.touches[0];
            if (t0) {
                const tdx = t0.clientX - this.touchStartX;
                const tdy = t0.clientY - this.touchStartY;
                if (Math.hypot(tdx, tdy) > 8 && Math.abs(tdy) > Math.abs(tdx) * 1.15) {
                    this.captureTouch = true;
                }
            }
        }
        if (!this.captureTouch)
            return;
        if (e.cancelable)
            e.preventDefault();
        e.stopPropagation();
    };
    onTouchEnd = (e) => {
        if (this.captureTouch)
            e.stopPropagation();
        if (e.touches.length === 0)
            this.captureTouch = false;
    };
    onWindowPointerMove = (e) => {
        if (e.pointerType !== 'mouse')
            return;
        this.pointerNX = clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
        this.pointerNY = clamp(-((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1), -1, 1);
    };
    onWindowBlur = () => {
        const g = this.gesture;
        if (g) {
            this.gesture = null;
            this.releaseCapture(g.pointerId);
            if (g.scrubbing)
                this.audio.endScrub();
        }
        this.dragX = 0;
        this.dragY = 0;
        this.touchSamples.length = 0;
        this.captureTouch = false;
        this.barScrubActive = false;
        this.barScrubTarget = 0;
        this.hoverIndex = -1;
    };
    onVisibilityChange = () => {
        this.syncLoop();
    };
    onContextLost = (e) => {
        e.preventDefault();
    };
    updateHintVisibility() {
        const hint = this.hint;
        if (!hint || this.hintShown || this.tracks.length === 0 || !this.visible)
            return;
        let seen = false;
        try {
            seen = localStorage.getItem(HINT_STORAGE_KEY) === '1';
        }
        catch {
            seen = false;
        }
        if (seen)
            return;
        this.hintShown = true;
        hint.hidden = false;
        requestAnimationFrame(() => hint.classList.add('is-visible'));
    }
    dismissHint() {
        const hint = this.hint;
        try {
            localStorage.setItem(HINT_STORAGE_KEY, '1');
        }
        catch {
            /* приватный режим */
        }
        if (!hint || hint.hidden)
            return;
        hint.classList.remove('is-visible');
        window.setTimeout(() => {
            hint.hidden = true;
        }, 420);
    }
}
//# sourceMappingURL=cassette3d.js.map