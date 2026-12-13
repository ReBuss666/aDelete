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
const TAPE_REPEAT = 9;
// Широкая наклейка A-Side с прозрачным геометрическим окном над катушками (никакого перекрытия катушек!)
const LABEL_W = 8.36;
const LABEL_H = 3.86;
const LABEL_CY = 0.62;
const LABEL_WIN_W = 6.34;
const LABEL_WIN_H = 1.68;
const LABEL_WIN_CY = HUB_Y;
// ── размеры 3D-футляра с откидной крышкой на левой петле (Jewel Case: 10.88 × 7.0 × 1.62) ──
const CASE_W = 10.88;
const CASE_H = 7.0;
const CASE_D = 1.62;
const CASE_WALL = 0.1;
const CASE_TRAY_D = 0.92;
const CASE_LID_D = CASE_D - CASE_TRAY_D;
const LID_HINGE_X = -CASE_W / 2 + 0.06;
const LID_HINGE_Z = -CASE_D / 2 + CASE_TRAY_D;
// Лицевая J-card внутри передней откидной крышки
const JCARD_W = 6.72;
const JCARD_H = 6.56;
const JCARD_X = -CASE_W / 2 + 0.18 + JCARD_W / 2;
const SPINE_D = CASE_D - 0.22;
// Ровная ортогональная сетка + деликатный живой микро-наклон ±1.25°
const GRID_MICRO_TILT = THREE.MathUtils.degToRad(1.25);
const HINT_STORAGE_KEY = 'cassetteHintSeen';
const LABEL_CANVAS_W = 1024;
const LABEL_CANVAS_H = Math.round((LABEL_CANVAS_W * LABEL_H) / LABEL_W);
const JCARD_CANVAS_W = 768;
const JCARD_CANVAS_H = Math.round((JCARD_CANVAS_W * JCARD_H) / JCARD_W);
const JCARD_BLUR_W = 160;
const JCARD_BLUR_H = Math.round((JCARD_BLUR_W * JCARD_H) / JCARD_W);
const SPINE_CANVAS_W = 160;
const SPINE_CANVAS_H = 768;
const BACK_CANVAS_W = 512;
const BACK_CANVAS_H = 320;
const PAPER = '#f2f0ea';
const INK = '#111114';
const SIGNAL_RED = '#ff3b30';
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
let filterSupport = null;
function supportsCanvasFilter() {
    if (filterSupport !== null)
        return filterSupport;
    const probe = document.createElement('canvas').getContext('2d');
    if (!probe || typeof probe.filter !== 'string') {
        filterSupport = false;
        return false;
    }
    probe.filter = 'blur(2px)';
    filterSupport = probe.filter === 'blur(2px)';
    return filterSupport;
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
    out.computeBoundingSphere();
    return out;
}
function buildGeometries() {
    // Корпус кассеты: скруглённый прямоугольник с фасками
    const bevel = 0.085;
    const shell = new THREE.ExtrudeGeometry(roundedRectShape(CW - bevel * 2, CH - bevel * 2, 0.32), {
        depth: CD - bevel * 2,
        bevelEnabled: true,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 3,
        curveSegments: 10,
    });
    shell.translate(0, 0, -(CD - bevel * 2) / 2);
    // Наклейка A-Side с физическим геометрическим вырезом-окном вокруг обеих катушек
    const labelShape = roundedRectShape(LABEL_W, LABEL_H, 0.22, 0, LABEL_CY);
    labelShape.holes.push(roundedRectPath(LABEL_WIN_W, LABEL_WIN_H, LABEL_WIN_H / 2, 0, LABEL_WIN_CY));
    const label = new THREE.ShapeGeometry(labelShape, 14);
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
        bevelSegments: 2,
        curveSegments: 4,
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
    screwSpots.forEach(([x, y, z]) => {
        const head = new THREE.CylinderGeometry(0.18, 0.18, 0.07, 18);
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
    [-ROLLER_X, ROLLER_X].forEach((x) => {
        const roller = new THREE.CylinderGeometry(ROLLER_R, ROLLER_R, 0.62, 18);
        roller.rotateX(Math.PI / 2);
        roller.translate(x, ROLLER_Y, 0);
        internalsParts.push({ geo: roller, color: 0xf4f4f6 });
        const pin = new THREE.CylinderGeometry(0.09, 0.09, 0.62, 12);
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
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
        curveSegments: 28,
    });
    hub.translate(0, 0, -0.3);
    const pack = new THREE.CylinderGeometry(1, 1, 0.5, 52, 1, false);
    pack.rotateX(Math.PI / 2);
    const tape = new THREE.PlaneGeometry(TAPE_STRIP_W, 0.14);
    tape.translate(0, ROLLER_Y - ROLLER_R - 0.02, 0.02);
    const segment = new THREE.BoxGeometry(1, 0.03, 0.38);
    // ── 3D Jewel Case из 2 частей: чистый задний лоток (без штырьков!) + откидная передняя крышка на левой петле ──
    const trayRimShape = roundedRectShape(CASE_W - 0.06, CASE_H - 0.06, 0.22);
    trayRimShape.holes.push(roundedRectPath(CASE_W - 0.24, CASE_H - 0.24, 0.16));
    const trayRim = new THREE.ExtrudeGeometry(trayRimShape, {
        depth: CASE_TRAY_D - 0.04,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
        curveSegments: 8,
    });
    trayRim.translate(0, 0, -CASE_D / 2 + 0.03);
    const trayBackWall = new THREE.BoxGeometry(CASE_W - 0.14, CASE_H - 0.14, 0.08);
    trayBackWall.translate(0, 0, -CASE_D / 2 + 0.04);
    const caseTray = mergePlain([trayRim, trayBackWall]);
    const trayOutline = new THREE.BoxGeometry(CASE_W - 0.06, CASE_H - 0.06, CASE_TRAY_D);
    trayOutline.translate(0, 0, -CASE_D / 2 + CASE_TRAY_D / 2);
    const caseTrayEdges = new THREE.EdgesGeometry(trayOutline, 24);
    trayOutline.dispose();
    // Откидная передняя крышка в локальных координатах левой петли (LID_HINGE_X, 0, LID_HINGE_Z)
    const lidRimShape = roundedRectShape(CASE_W - 0.04, CASE_H - 0.04, 0.22);
    lidRimShape.holes.push(roundedRectPath(CASE_W - 0.22, CASE_H - 0.22, 0.16));
    const lidRim = new THREE.ExtrudeGeometry(lidRimShape, {
        depth: CASE_LID_D - 0.08,
        bevelEnabled: true,
        bevelThickness: 0.03,
        bevelSize: 0.03,
        bevelSegments: 1,
        curveSegments: 8,
    });
    lidRim.translate(-LID_HINGE_X, 0, 0.02);
    const lidFrontFace = new THREE.BoxGeometry(CASE_W - 0.1, CASE_H - 0.1, 0.08);
    lidFrontFace.translate(-LID_HINGE_X, 0, CASE_LID_D - 0.04);
    const caseLid = mergePlain([lidRim, lidFrontFace]);
    const lidOutline = new THREE.BoxGeometry(CASE_W - 0.04, CASE_H - 0.04, CASE_LID_D);
    lidOutline.translate(-LID_HINGE_X, 0, CASE_LID_D / 2);
    const caseLidEdges = new THREE.EdgesGeometry(lidOutline, 24);
    lidOutline.dispose();
    // Задняя внутренняя карточка-вкладыш футляра (чистый интерьер лотка)
    const caseBack = new THREE.PlaneGeometry(CASE_W - 0.36, CASE_H - 0.36);
    caseBack.translate(0, 0, -CASE_D / 2 + CASE_WALL + 0.02);
    // Лицевая J-card крепится изнутри к откидной передней крышке и открывается вместе с ней
    const caseJCard = new THREE.ShapeGeometry(roundedRectShape(JCARD_W, JCARD_H, 0.12, JCARD_X - LID_HINGE_X, 0), 6);
    normalizeUVs(caseJCard);
    caseJCard.translate(0, 0, CASE_LID_D - CASE_WALL - 0.015);
    // Боковой 3D-корешок J-card вдоль левой грани лотка
    const caseSpine = new THREE.PlaneGeometry(SPINE_D, JCARD_H);
    caseSpine.rotateY(-Math.PI / 2);
    caseSpine.translate(-CASE_W / 2 + CASE_WALL + 0.025, 0, 0);
    return {
        shell,
        label,
        plate,
        screws,
        internals,
        hub,
        pack,
        tape,
        segment,
        caseTray,
        caseTrayEdges,
        caseLid,
        caseLidEdges,
        caseBack,
        caseJCard,
        caseSpine,
    };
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
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 8;
    const ctx = c.getContext('2d');
    if (ctx) {
        ctx.fillStyle = '#2b1b13';
        ctx.fillRect(0, 0, 128, 8);
        for (let i = 0; i < 128; i += 4) {
            ctx.fillStyle = i % 16 === 0 ? 'rgba(255, 210, 170, 0.32)' : 'rgba(255, 200, 160, 0.1)';
            ctx.fillRect(i, 0, 1, 8);
        }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(TAPE_REPEAT, 1);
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
function drawCoverInto(ctx, img, x, y, w, h, track) {
    if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
        const sw = w / scale;
        const sh = h / scale;
        const sx = (img.naturalWidth - sw) / 2;
        const sy = (img.naturalHeight - sh) / 2;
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
function loadImage(url) {
    return new Promise((resolve) => {
        if (!url) {
            resolve(null);
            return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.decoding = 'async';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
    });
}
function makeCanvasTexture(canvas, anisotropy) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    return tex;
}
function tangentPoint(cx, cy, r, px, py, pickLeft) {
    const dx = px - cx;
    const dy = py - cy;
    const d = Math.hypot(dx, dy);
    if (d <= r + 1e-4)
        return [px, py];
    const base = Math.atan2(dy, dx);
    const a = Math.acos(r / d);
    const x1 = cx + r * Math.cos(base + a);
    const y1 = cy + r * Math.sin(base + a);
    const x2 = cx + r * Math.cos(base - a);
    const y2 = cy + r * Math.sin(base - a);
    if (pickLeft)
        return x1 < x2 ? [x1, y1] : [x2, y2];
    return x1 > x2 ? [x1, y1] : [x2, y2];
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
    packTex;
    anisotropy;
    reducedMotion;
    entities = [];
    tracks = [];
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
    worldPerPx = 0.02;
    camDist = 30;
    anchorY = 0;
    grid = { rows: 1, cols: 1, scale: 0.3, cellW: 4, cellH: 3, scrollMax: 0, slots: [] };
    // ортогональная сетка (вертикальный скролл при избытке рядов)
    scroll = 0;
    scrollVel = 0;
    scrollGoal = null;
    gridZ = 0;
    gridTiltX = 0;
    gridTiltY = 0;
    gridPxPerUnit = 10;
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
    accentTimer = 0;
    captionKey = '';
    captionTime = '';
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
    hitBoxLoose = new THREE.Box3(new THREE.Vector3(-CW / 2 - 0.6, -CH / 2 - 0.6, -CD / 2 - 0.6), new THREE.Vector3(CW / 2 + 0.6, CH / 2 + 0.6, CD / 2 + 0.6));
    caseHitBox = new THREE.Box3(new THREE.Vector3(-CASE_W / 2, -CASE_H / 2, -CASE_D / 2), new THREE.Vector3(CASE_W / 2, CASE_H / 2, CASE_D / 2));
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
    constructor(options) {
        this.host = options.host;
        this.audio = options.audio;
        this.caption = options.caption ?? null;
        this.hint = options.hint ?? null;
        this.onStateChange = options.onStateChange;
        this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
        this.renderer = new THREE.WebGLRenderer({
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance',
        });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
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
        this.geo = buildGeometries();
        this.baseTapeTex = makeTapeTexture();
        this.packTex = makePackTexture();
        this.gridGroup.add(this.gridContent);
        this.scene.add(this.gridGroup, this.caseLayer, this.entityLayer);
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
        document.addEventListener('visibilitychange', this.onVisibilityChange);
        this.resizeObserver = new ResizeObserver(() => {
            this.layoutPending = true;
            if (this.running)
                this.layout();
        });
        this.resizeObserver.observe(this.host);
        this.unsubscribeAudio = this.audio.subscribe((s) => this.onAudioState(s));
        void document.fonts?.ready.then(() => {
            if (!this.disposed)
                this.entities.forEach((e) => this.redrawEntity(e));
        });
        this.host.dataset.cassetteState = this.state;
    }
    // ───────────────────────────── публичный API ─────────────────────────────
    setTracks(tracks) {
        const same = tracks.length === this.entities.length && tracks.every((t, i) => this.entities[i]?.track === t);
        this.tracks = tracks;
        if (same) {
            this.entities.forEach((e) => this.syncEntityCover(e));
            return;
        }
        this.entities.forEach((e) => this.disposeEntity(e));
        this.entities = tracks.map((t, i) => this.createEntity(t, i));
        this.layoutPending = true;
        this.layout();
        this.snapGrid();
        this.entities.forEach((e) => this.snapEntity(e));
        this.updateHintVisibility();
        try {
            this.renderer.compile(this.scene, this.camera);
        }
        catch {
            /* прогрев шейдеров не обязателен */
        }
    }
    updateTrack(track) {
        const e = this.entities.find((x) => x.track === track);
        if (!e)
            return;
        this.syncEntityCover(e);
        this.redrawEntity(e);
    }
    setVisible(visible) {
        this.visible = visible;
        this.syncLoop();
        if (visible)
            this.updateHintVisibility();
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
        this.entities.forEach((e) => {
            this.applyThemeToEntity(e);
            this.redrawEntity(e);
        });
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
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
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
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        this.entities.forEach((e) => this.disposeEntity(e));
        this.entities = [];
        Object.values(this.geo).forEach((g) => g.dispose());
        this.baseTapeTex.dispose();
        this.packTex.dispose();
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
            const slot = this.grid.slots[this.activeIndex];
            if (slot)
                this.scrollGoal = clamp(-slot.y, -this.grid.scrollMax, this.grid.scrollMax);
            this.scrollVel = 0;
        }
        else {
            this.hoverIndex = -1;
        }
        this.onStateChange?.(next);
    }
    onAudioState(s) {
        this.audioState = s;
        if (s.currentIndex !== this.activeIndex) {
            this.activeIndex = s.currentIndex;
        }
        if (s.isPlaying && s.currentIndex >= 0 && this.state !== 'PLAYING') {
            this.setState('PLAYING');
        }
        else if (!s.isPlaying && !s.scrubbing && this.state === 'PLAYING' && !this.gesture?.scrubbing) {
            this.setState('PAUSED');
        }
    }
    cassetteRoleFor(index) {
        return index === this.activeIndex && this.state !== 'GRID' ? 'front' : 'inCase';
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
            e.pendingSfx = 'drop';
            e.sfxDeadline = now + 2.2;
        }
        else if (e.role === 'front' && prev === 'inCase') {
            e.flyingHome = false;
            e.flightMode = 'eject';
            e.flightDur = 0.68;
            // Придерживаем коробку в слоте на долю секунды, пока открывается крышка и кассета выходит вперёд по +Z
            e.caseSwitchAt = Math.max(e.caseSwitchAt, now + 0.24);
            e.pendingSfx = 'insert';
            e.sfxDeadline = now + 2.2;
        }
    }
    handleTap() {
        this.dismissHint();
        if (this.state === 'PLAYING') {
            this.audio.pause();
            this.setState('PAUSED');
        }
        else {
            this.audio.play();
        }
    }
    enterGrid() {
        this.dismissHint();
        this.setState('GRID');
        if (this.audio.isPlaying)
            this.audio.pause();
    }
    selectIndex(index) {
        this.dismissHint();
        if (index === this.activeIndex) {
            this.audio.play();
            return;
        }
        this.audio.playIndex(index, true);
    }
    // ───────────────────────────── сущности ─────────────────────────────
    createEntity(track, index) {
        const labelCanvas = document.createElement('canvas');
        labelCanvas.width = LABEL_CANVAS_W;
        labelCanvas.height = LABEL_CANVAS_H;
        const jcardCanvas = document.createElement('canvas');
        jcardCanvas.width = JCARD_CANVAS_W;
        jcardCanvas.height = JCARD_CANVAS_H;
        const jcardBlurCanvas = document.createElement('canvas');
        jcardBlurCanvas.width = JCARD_BLUR_W;
        jcardBlurCanvas.height = JCARD_BLUR_H;
        const spineCanvas = document.createElement('canvas');
        spineCanvas.width = SPINE_CANVAS_W;
        spineCanvas.height = SPINE_CANVAS_H;
        const backCanvas = document.createElement('canvas');
        backCanvas.width = BACK_CANVAS_W;
        backCanvas.height = BACK_CANVAS_H;
        const labelTex = makeCanvasTexture(labelCanvas, this.anisotropy);
        const jcardTex = makeCanvasTexture(jcardCanvas, this.anisotropy);
        const jcardBlurTex = makeCanvasTexture(jcardBlurCanvas, 1);
        const spineTex = makeCanvasTexture(spineCanvas, this.anisotropy);
        const backTex = makeCanvasTexture(backCanvas, this.anisotropy);
        const tapeTex = this.baseTapeTex.clone();
        tapeTex.needsUpdate = true;
        const mats = {
            // Корпус кассеты: только FrontSide + depthWrite:false (без самоперекрытия с наклейкой!)
            shell: new THREE.MeshPhysicalMaterial({
                color: 0xffffff,
                roughness: 0.08,
                metalness: 0,
                clearcoat: 1.0,
                clearcoatRoughness: 0.06,
                envMapIntensity: 1.2,
                transparent: true,
                opacity: this.shellOpacity,
                depthWrite: false,
                side: THREE.FrontSide,
                emissive: new THREE.Color(0x000000),
            }),
            // Наклейка снаружи корпуса с polygonOffset и renderOrder выше корпуса
            label: new THREE.MeshStandardMaterial({
                map: labelTex,
                roughness: 0.5,
                metalness: 0,
                envMapIntensity: 0.45,
                transparent: true,
                alphaTest: 0.08,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1,
            }),
            plate: new THREE.MeshPhysicalMaterial({
                color: 0xf0f0f3,
                roughness: 0.42,
                metalness: 0,
                clearcoat: 0.6,
                clearcoatRoughness: 0.3,
                transparent: true,
                opacity: this.plateOpacity,
                depthWrite: false,
                side: THREE.FrontSide,
            }),
            screws: new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.32,
                metalness: 0.85,
                transparent: true,
            }),
            internals: new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.4,
                metalness: 0.1,
                transparent: true,
            }),
            hub: new THREE.MeshStandardMaterial({
                color: 0xf7f7f9,
                roughness: 0.3,
                metalness: 0,
                transparent: true,
            }),
            pack: new THREE.MeshStandardMaterial({
                color: 0xffffff,
                map: this.packTex,
                roughness: 0.34,
                metalness: 0.12,
                transparent: true,
            }),
            tape: new THREE.MeshStandardMaterial({
                map: tapeTex,
                roughness: 0.4,
                metalness: 0.1,
                transparent: true,
                side: THREE.DoubleSide,
            }),
            // Материалы 3D-футляра (Jewel Case)
            caseShell: new THREE.MeshPhysicalMaterial({
                color: 0xffffff,
                roughness: 0.06,
                metalness: 0,
                clearcoat: 1.0,
                clearcoatRoughness: 0.05,
                envMapIntensity: 1.35,
                transparent: true,
                opacity: this.caseShellOpacity,
                depthWrite: false,
                side: THREE.FrontSide,
                emissive: new THREE.Color(0x000000),
            }),
            caseEdges: new THREE.LineBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: this.caseEdgeOpacity,
                depthWrite: false,
            }),
            caseBack: new THREE.MeshStandardMaterial({
                map: backTex,
                roughness: 0.72,
                metalness: 0,
                envMapIntensity: 0.35,
                transparent: true,
                side: THREE.DoubleSide,
            }),
            caseJCard: new THREE.MeshStandardMaterial({
                map: jcardTex,
                roughness: 0.52,
                metalness: 0,
                envMapIntensity: 0.5,
                transparent: true,
                alphaTest: 0.05,
                side: THREE.DoubleSide,
            }),
            caseSpine: new THREE.MeshStandardMaterial({
                map: spineTex,
                roughness: 0.52,
                metalness: 0,
                envMapIntensity: 0.45,
                transparent: true,
                side: THREE.DoubleSide,
            }),
        };
        // Сборка кассеты: внутренности (order 1) -> прозрачный корпус (order 3) -> трапеция (4) -> наклейка и винты снаружи (5)
        const root = new THREE.Group();
        const addCassettePart = (geo, mat, order) => {
            const m = new THREE.Mesh(geo, mat);
            m.renderOrder = order;
            m.frustumCulled = false;
            root.add(m);
            return m;
        };
        addCassettePart(this.geo.internals, mats.internals, 1);
        const packL = addCassettePart(this.geo.pack, mats.pack, 1);
        const packR = addCassettePart(this.geo.pack, mats.pack, 1);
        const hubL = addCassettePart(this.geo.hub, mats.hub, 1);
        const hubR = addCassettePart(this.geo.hub, mats.hub, 1);
        addCassettePart(this.geo.tape, mats.tape, 1);
        const segL = addCassettePart(this.geo.segment, mats.tape, 1);
        const segR = addCassettePart(this.geo.segment, mats.tape, 1);
        addCassettePart(this.geo.shell, mats.shell, 3);
        addCassettePart(this.geo.plate, mats.plate, 4);
        addCassettePart(this.geo.label, mats.label, 5);
        addCassettePart(this.geo.screws, mats.screws, 5);
        packL.position.set(-HUB_X, HUB_Y, 0);
        packR.position.set(HUB_X, HUB_Y, 0);
        hubL.position.set(-HUB_X, HUB_Y, 0);
        hubR.position.set(HUB_X, HUB_Y, 0);
        hubL.scale.set(1, 1, 1.06);
        hubR.scale.set(1, 1, 1.06);
        // Сборка 3D Jewel Case: чистый задний лоток (без штырьков!) + откидная крышка lidPivot на левой петле
        const caseRoot = new THREE.Group();
        const addToGroup = (parent, geo, mat, order) => {
            const m = new THREE.Mesh(geo, mat);
            m.renderOrder = order;
            m.frustumCulled = false;
            parent.add(m);
            return m;
        };
        addToGroup(caseRoot, this.geo.caseBack, mats.caseBack, 0);
        addToGroup(caseRoot, this.geo.caseSpine, mats.caseSpine, 6);
        addToGroup(caseRoot, this.geo.caseTray, mats.caseShell, 7);
        const trayEdges = new THREE.LineSegments(this.geo.caseTrayEdges, mats.caseEdges);
        trayEdges.renderOrder = 8;
        trayEdges.frustumCulled = false;
        caseRoot.add(trayEdges);
        const lidPivot = new THREE.Group();
        lidPivot.position.set(LID_HINGE_X, 0, LID_HINGE_Z);
        addToGroup(lidPivot, this.geo.caseJCard, mats.caseJCard, 6);
        addToGroup(lidPivot, this.geo.caseLid, mats.caseShell, 7);
        const lidEdges = new THREE.LineSegments(this.geo.caseLidEdges, mats.caseEdges);
        lidEdges.renderOrder = 8;
        lidEdges.frustumCulled = false;
        lidPivot.add(lidEdges);
        caseRoot.add(lidPivot);
        this.caseLayer.add(caseRoot);
        this.entityLayer.add(root);
        // Для парящего фона распределяем коробки по кольцу вокруг центра, чтобы не заслоняли фокус
        const rnd = mulberry32(hashString(`${track.src}#${index}`));
        const ang = (index * 2.399963 + rnd() * 0.65) % (Math.PI * 2);
        const rad = 0.56 + rnd() * 0.42;
        const seed = {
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
        const e = {
            index,
            track,
            root,
            caseRoot,
            lidPivot,
            mats,
            labelCanvas,
            labelTex,
            jcardCanvas,
            jcardTex,
            jcardBlurCanvas,
            jcardBlurTex,
            spineCanvas,
            spineTex,
            backCanvas,
            backTex,
            tapeTex,
            hubL,
            hubR,
            packL,
            packR,
            segL,
            segR,
            pos: new THREE.Vector3(),
            vel: new THREE.Vector3(),
            quat: new THREE.Quaternion(),
            scale: 1,
            opacity: 1,
            lastOpacity: -1,
            role: 'inCase',
            flyingHome: false,
            flightMode: 'none',
            flightT: 1,
            flightDur: 0.68,
            flightFromPos: new THREE.Vector3(),
            flightFromQuat: new THREE.Quaternion(),
            flightFromScale: 1,
            casePos: new THREE.Vector3(),
            caseVel: new THREE.Vector3(),
            caseQuat: new THREE.Quaternion(),
            caseScale: 1,
            caseOpacity: 1,
            lastCaseOpacity: -1,
            caseRole: 'slot',
            pendingCaseRole: 'slot',
            caseSwitchAt: 0,
            caseBlurred: false,
            lidAngle: 0,
            lidVel: 0,
            seed,
            reelAngleL: rnd() * Math.PI * 2,
            reelAngleR: rnd() * Math.PI * 2,
            reelSpeed: 0,
            progress: 0,
            segProgress: -1,
            lift: 0,
            lastLift: -1,
            pendingSfx: null,
            sfxDeadline: 0,
            coverUrl: '',
            coverImage: null,
        };
        this.applyThemeToEntity(e);
        this.redrawEntity(e);
        this.syncEntityCover(e);
        this.updateReels(e, 0);
        return e;
    }
    disposeEntity(e) {
        this.entityLayer.remove(e.root);
        this.caseLayer.remove(e.caseRoot);
        e.labelTex.dispose();
        e.jcardTex.dispose();
        e.jcardBlurTex.dispose();
        e.spineTex.dispose();
        e.backTex.dispose();
        e.tapeTex.dispose();
        Object.values(e.mats).forEach((m) => m.dispose());
        e.coverImage = null;
    }
    syncEntityCover(e) {
        const url = e.track.cover;
        if (url === e.coverUrl)
            return;
        e.coverUrl = url;
        e.coverImage = null;
        if (!url) {
            this.redrawEntity(e);
            return;
        }
        void loadImage(url).then((img) => {
            if (this.disposed || e.coverUrl !== url)
                return;
            e.coverImage = img;
            this.redrawEntity(e);
        });
    }
    redrawEntity(e) {
        this.drawLabel(e);
        this.drawJCard(e);
        this.drawJCardBlur(e);
        this.drawSpine(e);
        this.drawCaseBack(e);
        e.labelTex.needsUpdate = true;
        e.jcardTex.needsUpdate = true;
        e.jcardBlurTex.needsUpdate = true;
        e.spineTex.needsUpdate = true;
        e.backTex.needsUpdate = true;
    }
    /**
     * Наклейка на самой кассете (вокруг центрального окна катушек):
     * сверху — мини-обложка, название и артист; посередине — прозрачный вырез катушек;
     * снизу — шкала ленты TE/Nothing и индекс кассеты.
     */
    drawLabel(e) {
        const ctx = e.labelCanvas.getContext('2d');
        if (!ctx)
            return;
        const W = LABEL_CANVAS_W;
        const H = LABEL_CANVAS_H;
        const total = Math.max(1, this.tracks.length);
        const idxStr = `${String(e.index + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`;
        const dark = this.isDark;
        const paperBg = dark ? '#18191e' : PAPER;
        const paperInk = dark ? '#f3f3f6' : INK;
        const mutedInk = dark ? 'rgba(243, 243, 246, 0.56)' : 'rgba(17, 17, 20, 0.58)';
        // Геометрические координаты окна в системе холста (Y сверху вниз)
        const labelTopWorld = LABEL_CY + LABEL_H / 2;
        const winTopWorld = LABEL_WIN_CY + LABEL_WIN_H / 2;
        const winBotWorld = LABEL_WIN_CY - LABEL_WIN_H / 2;
        const topBandH = Math.round(((labelTopWorld - winTopWorld) / LABEL_H) * H);
        const botBandY = Math.round(((labelTopWorld - winBotWorld) / LABEL_H) * H);
        const botBandH = H - botBandY;
        ctx.clearRect(0, 0, W, H);
        ctx.save();
        roundRectPath(ctx, 0, 0, W, H, 26);
        ctx.clip();
        ctx.fillStyle = paperBg;
        ctx.fillRect(0, 0, W, H);
        // Тонкая окантовка вокруг окна катушек
        const winW = Math.round((LABEL_WIN_W / LABEL_W) * W);
        const winH = botBandY - topBandH;
        const winX = Math.round((W - winW) / 2);
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
        ctx.lineWidth = 3;
        roundRectPath(ctx, winX - 4, topBandH - 4, winW + 8, winH + 8, (winH + 8) / 2);
        ctx.stroke();
        // Верхняя полоса: мини-обложка слева + название/артист + индикатор
        const padX = 34;
        const thumbSize = Math.max(48, topBandH - 28);
        const thumbY = Math.round((topBandH - thumbSize) / 2);
        ctx.save();
        roundRectPath(ctx, padX, thumbY, thumbSize, thumbSize, 12);
        ctx.clip();
        drawCoverInto(ctx, e.coverImage, padX, thumbY, thumbSize, thumbSize, e.track);
        ctx.restore();
        const textX = padX + thumbSize + 22;
        const textMaxW = W - textX - padX - 110;
        ctx.fillStyle = paperInk;
        ctx.textBaseline = 'alphabetic';
        ctx.font = '600 38px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.fillText(fitText(ctx, e.track.title || 'Untitled', textMaxW), textX, thumbY + Math.round(thumbSize * 0.48));
        ctx.fillStyle = mutedInk;
        ctx.font = '400 20px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(fitText(ctx, (e.track.artist || 'Unknown').toUpperCase(), textMaxW), textX, thumbY + Math.round(thumbSize * 0.84));
        // Бейдж A-SIDE справа вверху
        ctx.fillStyle = SIGNAL_RED;
        ctx.beginPath();
        ctx.arc(W - padX - 10, Math.round(topBandH * 0.36), 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = mutedInk;
        ctx.textAlign = 'right';
        ctx.font = '400 18px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(idxStr, W - padX, Math.round(topBandH * 0.76));
        ctx.textAlign = 'left';
        // Нижняя полоса под окном катушек: шкала 100..50..0 + тех-маркировка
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
    /** Лицевая J-card футляра: слева узкая полоса корешка (OBI), справа крупная обложка альбома. */
    drawJCard(e) {
        const ctx = e.jcardCanvas.getContext('2d');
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
        ctx.clearRect(0, 0, W, H);
        ctx.save();
        roundRectPath(ctx, 0, 0, W, H, 16);
        ctx.clip();
        // Полоса лицевого корешка слева
        ctx.fillStyle = bandBg;
        ctx.fillRect(0, 0, spineBandW, H);
        // Полноразмерная обложка альбома
        drawCoverInto(ctx, e.coverImage, artX, 0, artW, H, e.track);
        // Разделительная линия сгиба J-card
        ctx.fillStyle = dark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(artX - 2, 0, 2, H);
        // Номер трека и сигнальная точка на лицевом корешке
        ctx.fillStyle = SIGNAL_RED;
        ctx.beginPath();
        ctx.arc(Math.round(spineBandW / 2), 36, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bandInk;
        ctx.font = '700 26px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(String(e.index + 1).padStart(2, '0'), Math.round(spineBandW / 2), 78);
        // Вертикальная подпись на сгибе корешка
        ctx.save();
        ctx.translate(Math.round(spineBandW / 2) + 7, H - 32);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'left';
        ctx.globalAlpha = 0.78;
        ctx.font = '400 19px "JetBrains Mono", ui-monospace, monospace';
        const label = `${(e.track.artist || 'aDelete').toUpperCase()} — ${e.track.title || 'Untitled'}`;
        ctx.fillText(fitText(ctx, label, H - 140), 0, 0);
        ctx.restore();
        ctx.restore();
    }
    /** Пре-размытая копия J-card для коробок в расфокусированном парящем фоне (PLAYING). */
    drawJCardBlur(e) {
        const ctx = e.jcardBlurCanvas.getContext('2d');
        if (!ctx)
            return;
        const W = JCARD_BLUR_W;
        const H = JCARD_BLUR_H;
        ctx.clearRect(0, 0, W, H);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        if (supportsCanvasFilter()) {
            ctx.filter = 'blur(7px)';
            ctx.drawImage(e.jcardCanvas, 4, 4, W - 8, H - 8);
            ctx.filter = 'none';
        }
        else {
            ctx.drawImage(e.jcardCanvas, 2, 2, W - 4, H - 4);
        }
    }
    /** Боковой 3D-корешок футляра (торец коробки). */
    drawSpine(e) {
        const ctx = e.spineCanvas.getContext('2d');
        if (!ctx)
            return;
        const W = SPINE_CANVAS_W;
        const H = SPINE_CANVAS_H;
        const dark = this.isDark;
        ctx.fillStyle = dark ? '#181920' : '#eceae3';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = SIGNAL_RED;
        ctx.fillRect(0, 0, W, 14);
        ctx.fillStyle = dark ? '#f3f3f6' : INK;
        ctx.font = '700 34px "Bricolage Grotesque", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(String(e.index + 1).padStart(2, '0'), W / 2, 68);
        ctx.save();
        ctx.translate(W / 2 + 10, H - 36);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'left';
        ctx.font = '600 28px "Bricolage Grotesque", system-ui, sans-serif';
        const full = `${e.track.title || 'Untitled'} · ${e.track.artist || 'aDelete'}`;
        ctx.fillText(fitText(ctx, full, H - 140), 0, 0);
        ctx.restore();
    }
    /** Внутренний задний вкладыш футляра (виден сквозь прозрачное окно и в пустой коробке). */
    drawCaseBack(e) {
        const ctx = e.backCanvas.getContext('2d');
        if (!ctx)
            return;
        const W = BACK_CANVAS_W;
        const H = BACK_CANVAS_H;
        const dark = this.isDark;
        ctx.fillStyle = dark ? '#121318' : '#e7e5de';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
        ctx.lineWidth = 2;
        ctx.strokeRect(16, 16, W - 32, H - 32);
        // Техническая разметка в правой части (под прозрачным окном футляра)
        const rx = Math.round(W * 0.64);
        ctx.fillStyle = dark ? 'rgba(243,243,246,0.38)' : 'rgba(17,17,20,0.36)';
        ctx.font = '400 15px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText('aDelete ARCHIVE', rx, 48);
        ctx.fillText(`TAPE #${String(e.index + 1).padStart(2, '0')}`, rx, 72);
        ctx.fillText(fitText(ctx, (e.track.title || '').toUpperCase(), W - rx - 28), rx, H - 48);
        ctx.fillText('STEREO · C-60', rx, H - 26);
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
        e.role = this.cassetteRoleFor(e.index);
        e.flyingHome = false;
        e.flightMode = 'none';
        e.flightT = 1;
        e.lidAngle = 0;
        e.lidVel = 0;
        e.lidPivot.rotation.y = 0;
        e.caseRole = this.caseRoleFor();
        e.pendingCaseRole = e.caseRole;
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
    }
    // ───────────────────────────── адаптивная раскладка ─────────────────────────────
    layout() {
        this.layoutPending = false;
        const rect = this.host.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width));
        const h = Math.max(1, Math.round(rect.height));
        this.viewW = w;
        this.viewH = h;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        this.renderer.setSize(w, h, false);
        const header = document.querySelector('.header');
        const hr = header?.getBoundingClientRect();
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
        this.computeGridLayout(w, availH);
    }
    /**
     * Ровная ортогональная сетка футляров:
     * - ПК: 3–4 в ряд (2–3 трека — красиво отцентрированы по горизонтали; 4 на среднем окне — 2×2);
     * - Планшеты / средние окна: 2–3 в ряд;
     * - Узкие телефоны в портрете: 1–2 в ряд компактной вертикальной колонкой без обрезки по краям.
     */
    computeGridLayout(w, availH) {
        const n = Math.max(1, this.entities.length);
        const padX = clamp(w * 0.055, 18, 64);
        const availW = Math.max(120, w - padX * 2);
        const aspect = availW / Math.max(1, availH);
        let maxCols;
        if (w < 480) {
            maxCols = n <= 2 || w < 380 ? 1 : 2;
        }
        else if (w < 820) {
            maxCols = aspect < 0.88 ? 2 : 3;
        }
        else if (w < 1360) {
            maxCols = n === 4 && w < 1140 ? 2 : 3;
        }
        else {
            maxCols = n === 4 || n >= 7 ? 4 : 3;
        }
        const cols = clamp(Math.min(n, maxCols), 1, n);
        const rows = Math.ceil(n / cols);
        const wpp = this.worldPerPx;
        const availWW = availW * wpp;
        const availHW = availH * wpp;
        const gapX = 1.08;
        const gapY = 0.96;
        const unitW = CASE_W + gapX;
        const unitH = CASE_H + gapY;
        const totalGridUnitsW = cols * unitW - gapX;
        const totalGridUnitsH = rows * unitH - gapY;
        // 1) Масштаб по ширине с запасом 8% под перспективный подъём hover и микро-наклон ±1.25°
        const sWidth = (availWW * 0.92) / totalGridUnitsW;
        // 2) Оптимальный максимальный размер одной коробки в пикселях, чтобы 1–2 коробки не были гигантскими
        const idealBoxPx = clamp(Math.min(availW, availH * 1.42) * (n === 1 ? 0.56 : n <= 2 && cols === 1 ? 0.68 : n <= 2 ? 0.44 : 0.36), 136, 336);
        const sCap = (idealBoxPx * wpp) / CASE_W;
        // 3) Масштаб по высоте: стараемся уместить все ряды без скролла, но не мельче комфортного минимума
        const minBoxPx = w < 480 ? (cols === 1 ? 190 : 132) : 165;
        const sMinComfort = Math.min(sWidth, (minBoxPx * wpp) / CASE_W);
        const sFitAllRows = (availHW * 0.88) / totalGridUnitsH;
        const scale = Math.min(sWidth, sCap, Math.max(sFitAllRows, sMinComfort));
        const cellW = unitW * scale;
        const cellH = unitH * scale;
        const contentH = totalGridUnitsH * scale;
        // Каждая строка центрируется по своему числу карточек (даже неполный последний ряд стоит ровно по центру)
        const slots = [];
        for (let i = 0; i < this.entities.length; i++) {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const rowCols = Math.min(cols, n - r * cols);
            const sx = (c - (rowCols - 1) / 2) * cellW;
            const sy = ((rows - 1) / 2 - r) * cellH;
            slots.push(new THREE.Vector2(sx, sy));
        }
        const scrollMax = Math.max(0, (contentH - availHW * 0.86) * 0.5);
        this.grid = { rows, cols, scale, cellW, cellH, scrollMax, slots };
        this.scroll = clamp(this.scroll, -scrollMax, scrollMax);
    }
    // ───────────────────────────── кадр ─────────────────────────────
    syncLoop() {
        const shouldRun = this.visible && !this.disposed && !document.hidden && this.entities.length > 0;
        if (shouldRun && !this.running) {
            this.running = true;
            if (this.layoutPending)
                this.layout();
            this.lastFrameMs = performance.now();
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
        const dt = clamp((timeMs - this.lastFrameMs) / 1000, 0, 0.05);
        this.lastFrameMs = timeMs;
        this.time += dt;
        const t = this.time;
        const useGyro = performance.now() - this.gyroAt < 1500;
        const tx = useGyro ? this.gyroX : this.pointerNX;
        const ty = useGyro ? this.gyroY : this.pointerNY;
        this.smoothNX = damp(this.smoothNX, tx, 4.5, dt);
        this.smoothNY = damp(this.smoothNY, ty, 4.5, dt);
        this.updateAccent(dt);
        this.updateGrid(dt);
        if (this.hoverDirty)
            this.updateHover();
        for (const e of this.entities)
            this.updateEntity(e, dt, t);
        this.updateCaption();
        this.updateCursor();
        this.renderer.render(this.scene, this.camera);
    };
    updateGrid(dt) {
        const inGrid = this.state === 'GRID';
        const targetZ = inGrid ? 0 : -this.camDist * 0.44;
        this.gridZ = damp(this.gridZ, targetZ, 4.2, dt);
        // Ровная плоскость + деликатный живой микро-наклон ±1.25° от курсора / гироскопа
        this.gridTiltX = damp(this.gridTiltX, -this.smoothNY * GRID_MICRO_TILT, 5, dt);
        this.gridTiltY = damp(this.gridTiltY, this.smoothNX * GRID_MICRO_TILT, 5, dt);
        const panning = this.gesture?.kind === 'pan' && this.gesture.mode === 'pan';
        const max = this.grid.scrollMax;
        if (!panning) {
            if (this.scrollGoal !== null) {
                this.scroll = damp(this.scroll, this.scrollGoal, 6, dt);
                this.scrollVel = 0;
                if (Math.abs(this.scroll - this.scrollGoal) < 0.002)
                    this.scrollGoal = null;
            }
            else {
                this.scroll += this.scrollVel * dt;
                this.scrollVel *= Math.exp(-3.6 * dt);
                if (this.scroll > max) {
                    this.scroll = damp(this.scroll, max, 11, dt);
                    this.scrollVel *= 0.8;
                }
                else if (this.scroll < -max) {
                    this.scroll = damp(this.scroll, -max, 11, dt);
                    this.scrollVel *= 0.8;
                }
                if (Math.abs(this.scrollVel) < 0.001)
                    this.scrollVel = 0;
            }
        }
        this.gridGroup.position.set(0, this.anchorY, this.gridZ);
        this.gridGroup.rotation.set(this.gridTiltX, this.gridTiltY, 0, 'XYZ');
        this.gridContent.position.set(0, this.scroll, 0);
        this.gridGroup.updateMatrixWorld(true);
        this.gridContent.getWorldQuaternion(this.gridQuat);
        // Масштаб экранных пикселей на 1 world unit по вертикали сетки для точного вертикального перетаскивания
        this.tmpPos.set(0, 0, 0).applyMatrix4(this.gridContent.matrixWorld).project(this.camera);
        this.tmpPos2.set(0, 1, 0).applyMatrix4(this.gridContent.matrixWorld).project(this.camera);
        const sy = Math.abs((this.tmpPos2.y - this.tmpPos.y) * 0.5 * this.viewH);
        if (sy > 1e-4)
            this.gridPxPerUnit = sy;
    }
    staggerFor(e) {
        const rank = this.activeIndex >= 0 ? Math.abs(e.index - this.activeIndex) : e.index;
        return Math.min(rank, 14) * 0.032;
    }
    /** Целевая поза 3D-футляра (записывается в tmpPos / tmpQuat). */
    computeCaseTarget(e) {
        const t = this.time;
        const amp = this.reducedMotion ? 0.3 : 1;
        if (e.caseRole === 'float') {
            const s = e.seed;
            const D = this.camDist;
            const z = -s.depth * D;
            const k = (D - z) / D;
            const halfW = this.viewW * this.worldPerPx * 0.5 * k;
            const halfH = this.viewH * this.worldPerPx * 0.5 * k;
            const groove = this.bands.bass * (0.5 + 0.5 * Math.sin(t * 1.7 + s.p3)) * 0.52 * k * amp;
            this.tmpPos.set(s.fx * halfW * 0.88 + Math.sin(t * s.f1 * 6 + s.p1) * halfW * 0.05 * amp, this.anchorY * 0.4 + s.fy * halfH * 0.82 + Math.cos(t * s.f2 * 6 + s.p2) * halfH * 0.05 * amp + groove, z);
            this.tmpEuler.set(s.rx + Math.sin(t * s.f3 * 3 + s.p1) * 0.26 * amp, s.ry + t * s.spin * amp, s.rz + Math.sin(t * s.f1 * 4 + s.p2) * 0.18 * amp, 'XYZ');
            this.tmpQuat.setFromEuler(this.tmpEuler);
            return {
                scale: 0.92 + this.bands.pulse * 0.03,
                opacity: 0.38,
                stiffness: 15,
            };
        }
        // slot в ровной ортогональной сетке: при hover коробочка плавно приподнимается вверх и к камере
        const slot = this.grid.slots[e.index];
        const sg = this.grid.scale;
        const lift = e.lift;
        this.tmpPos.set(slot?.x ?? 0, (slot?.y ?? 0) + lift * 0.22 * sg, lift * 1.35 * sg);
        this.tmpPos.applyMatrix4(this.gridContent.matrixWorld);
        this.tmpQuat.copy(this.gridQuat);
        if (lift > 0.001) {
            this.tmpEuler.set(-0.075 * lift, 0.06 * lift, 0, 'XYZ');
            this.tmpQuat.multiply(this.tmpQuat2FromEuler(this.tmpEuler));
        }
        const inGrid = this.state === 'GRID';
        return {
            scale: sg * (1 + lift * 0.045),
            opacity: inGrid ? 1 : 0.76,
            stiffness: 38,
        };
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
            this.tmpPos.set(this.dragX * wpp * 0.3, this.anchorY - pullPx * wpp + bob + this.bands.bass * 0.05, pullNorm * -1.2);
            this.tmpEuler.set(-this.smoothNY * 0.13 + pullNorm * 0.32 + Math.sin(t * 0.7) * 0.015 * amp, this.smoothNX * 0.2 + hNorm * 0.34, -hNorm * 0.2 + Math.sin(t * 0.9) * 0.01 * amp, 'XYZ');
            this.tmpQuat.setFromEuler(this.tmpEuler);
            const dragging = this.gesture?.kind === 'cassette' && this.gesture.mode !== 'pending';
            return {
                scale: 1 - Math.max(0, pullNorm) * 0.1 + this.bands.pulse * 0.012,
                opacity: 1,
                stiffness: dragging ? 240 : 62,
            };
        }
        // Внутри своей коробочки
        this.tmpPos.copy(e.casePos);
        this.tmpQuat.copy(e.caseQuat);
        return {
            scale: e.caseScale * 0.96,
            opacity: e.caseOpacity,
            stiffness: 44,
        };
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
            e.caseSwitchAt = now + this.staggerFor(e);
        }
        if (e.caseRole !== e.pendingCaseRole && now >= e.caseSwitchAt) {
            e.caseRole = e.pendingCaseRole;
        }
        const liftTarget = this.hoverIndex === e.index && e.caseRole === 'slot' && this.state === 'GRID' ? 1 : 0;
        e.lift = damp(e.lift, liftTarget, 13, dt);
        const caseTarget = this.computeCaseTarget(e);
        this.stepSpring(e.casePos, e.caseVel, this.tmpPos, caseTarget.stiffness, dt);
        e.caseQuat.slerp(this.tmpQuat, 1 - Math.exp(-caseTarget.stiffness * 0.16 * dt));
        e.caseScale = damp(e.caseScale, caseTarget.scale, caseTarget.stiffness * 0.16, dt);
        e.caseOpacity = damp(e.caseOpacity, caseTarget.opacity, 5.2, dt);
        // 2) Проверяем смену роли самой кассеты
        const desiredRole = this.cassetteRoleFor(e.index);
        if (desiredRole !== e.role) {
            const prev = e.role;
            e.role = desiredRole;
            this.onCassetteRoleChanged(e, prev);
        }
        // 3) Упругая пружина откидной передней крышки футляра (вращение вперёд по +Z вокруг левой петли)
        let lidTarget = 0;
        if (e.flightMode === 'eject') {
            lidTarget = e.flightT < 0.54 ? 1.2 : 0;
        }
        else if (e.flightMode === 'stow') {
            lidTarget = e.flightT < 0.88 ? 1.18 : 0;
        }
        else if (e.lift > 0.01 && e.role === 'inCase') {
            // Едва заметное приоткрытие крышки при наведении курсора в GRID
            lidTarget = e.lift * 0.11;
        }
        const lidStiff = lidTarget > e.lidAngle ? 360 : 260;
        const lidDamp = 2 * Math.sqrt(lidStiff) * 0.72;
        e.lidVel += ((lidTarget - e.lidAngle) * lidStiff - e.lidVel * lidDamp) * dt;
        e.lidAngle = clamp(e.lidAngle + e.lidVel * dt, 0, 1.42);
        if (lidTarget === 0 && e.lidAngle < 0.002 && Math.abs(e.lidVel) < 0.01) {
            e.lidAngle = 0;
            e.lidVel = 0;
        }
        e.lidPivot.rotation.y = -e.lidAngle;
        this.applyCaseTransform(e);
        // 4) Движение кассеты: строго через передний выход +Z лотка по 3D-дуге без клиппинга задней стенки
        if (e.flightMode === 'eject') {
            e.flightT = clamp(e.flightT + dt / e.flightDur, 0, 1);
            const u = e.flightT;
            const frontTarget = this.computeCassetteTarget(e);
            // Точка ворот строго спереди (+Z) от открытого лотка
            this.caseForward.set(0, 0, 1).applyQuaternion(e.caseQuat);
            const gateDist = CASE_D * 1.72 * e.caseScale;
            this.gatePos.copy(e.casePos).addScaledVector(this.caseForward, gateDist);
            this.gatePos.y += 0.22 * e.caseScale;
            if (u <= 0.26) {
                // Фаза А: чистый выезд вперёд по +Z из лотка при раскрытой крышке
                const s1 = easeOutCubic(u / 0.26);
                e.pos.lerpVectors(e.casePos, this.gatePos, s1);
                this.tmpEuler.set(-0.11 * s1, 0.08 * s1, 0, 'XYZ');
                this.bankQuat.setFromEuler(this.tmpEuler);
                e.quat.copy(e.caseQuat).multiply(this.bankQuat);
                e.scale = THREE.MathUtils.lerp(e.caseScale * 0.96, e.caseScale * 1.04, s1);
            }
            else {
                // Фаза Б: объёмная 3D-дуга в центр экрана с весомым пружинным overshoot
                const raw2 = (u - 0.26) / 0.74;
                const s2 = springOvershoot(raw2);
                const arcBow = Math.sin(clamp(raw2, 0, 1) * Math.PI);
                this.ctrlPos.lerpVectors(this.gatePos, this.tmpPos, 0.46);
                this.ctrlPos.z = Math.max(this.gatePos.z, this.tmpPos.z) + 2.8;
                this.ctrlPos.y += 0.85;
                this.evalQuadraticBezier(e.pos, this.gatePos, this.ctrlPos, this.tmpPos, s2);
                this.tmpEuler.set(-0.14 * arcBow, 0.16 * arcBow, -0.06 * arcBow, 'XYZ');
                this.bankQuat.setFromEuler(this.tmpEuler);
                this.arcQuat.slerpQuaternions(e.caseQuat, this.tmpQuat, clamp(s2, 0, 1));
                e.quat.copy(this.arcQuat).multiply(this.bankQuat);
                e.scale = THREE.MathUtils.lerp(e.caseScale * 1.04, frontTarget.scale, s2);
            }
            e.opacity = damp(e.opacity, 1, 9, dt);
            if (e.pendingSfx === 'insert' && u >= 0.78) {
                this.audio.playSfx('insert');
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
            const gateDist = CASE_D * 1.72 * e.caseScale;
            this.gatePos.copy(e.casePos).addScaledVector(this.caseForward, gateDist);
            if (u <= 0.68) {
                // Фаза А: плавная 3D-дуга от переднего плана к входным воротам +Z перед лотком
                const raw1 = u / 0.68;
                const s1 = smootherstep01(raw1);
                const arcBow = Math.sin(raw1 * Math.PI);
                this.ctrlPos.lerpVectors(e.flightFromPos, this.gatePos, 0.5);
                this.ctrlPos.z = Math.max(e.flightFromPos.z, this.gatePos.z) + 2.4;
                this.ctrlPos.y += 0.65;
                this.evalQuadraticBezier(e.pos, e.flightFromPos, this.ctrlPos, this.gatePos, s1);
                this.tmpEuler.set(0.12 * arcBow, -0.1 * arcBow, 0.04 * arcBow, 'XYZ');
                this.bankQuat.setFromEuler(this.tmpEuler);
                this.arcQuat.slerpQuaternions(e.flightFromQuat, e.caseQuat, s1);
                e.quat.copy(this.arcQuat).multiply(this.bankQuat);
                e.scale = THREE.MathUtils.lerp(e.flightFromScale, e.caseScale * 0.98, s1);
            }
            else {
                // Фаза Б: чёткая посадка спереди (+Z -> 0) внутрь лотка без провала за заднюю стенку
                const raw2 = (u - 0.68) / 0.32;
                const s2 = 1 - Math.pow(1 - clamp(raw2, 0, 1), 2.7);
                this.arcPosA.copy(this.gatePos);
                this.arcPosB.copy(e.casePos);
                e.pos.lerpVectors(this.arcPosA, this.arcPosB, s2);
                e.quat.copy(e.caseQuat);
                e.scale = THREE.MathUtils.lerp(e.caseScale * 0.98, e.caseScale * 0.96, s2);
            }
            e.opacity = damp(e.opacity, e.caseOpacity, 7, dt);
            if (e.pendingSfx === 'drop' && u >= 0.88) {
                this.audio.playSfx('drop');
                e.pendingSfx = null;
            }
            if (u >= 1) {
                e.flightMode = 'none';
                e.flyingHome = false;
                e.pos.copy(e.casePos);
                e.quat.copy(e.caseQuat);
                e.scale = e.caseScale * 0.96;
            }
        }
        else if (e.role === 'inCase' && !e.flyingHome) {
            // Кассета уложена в футляр — двигается монолитно со своей коробочкой
            e.pos.copy(e.casePos);
            e.vel.copy(e.caseVel);
            e.quat.copy(e.caseQuat);
            e.scale = e.caseScale * 0.96;
            e.opacity = e.caseOpacity;
        }
        else {
            const casTarget = this.computeCassetteTarget(e);
            this.stepSpring(e.pos, e.vel, this.tmpPos, casTarget.stiffness, dt);
            e.quat.slerp(this.tmpQuat, 1 - Math.exp(-casTarget.stiffness * 0.16 * dt));
            e.scale = damp(e.scale, casTarget.scale, casTarget.stiffness * 0.16, dt);
            e.opacity = damp(e.opacity, casTarget.opacity, 5.5, dt);
        }
        this.applyTransform(e);
        this.updateReels(e, dt);
        this.applyLook(e);
        if (e.pendingSfx && now > e.sfxDeadline) {
            e.pendingSfx = null;
        }
    }
    applyCaseTransform(e) {
        e.caseRoot.position.copy(e.casePos);
        e.caseRoot.quaternion.copy(e.caseQuat);
        e.caseRoot.scale.setScalar(Math.max(0.0001, e.caseScale));
        e.caseRoot.updateMatrixWorld(true);
    }
    applyTransform(e) {
        e.root.position.copy(e.pos);
        e.root.quaternion.copy(e.quat);
        e.root.scale.setScalar(Math.max(0.0001, e.scale));
        e.root.updateMatrixWorld(true);
    }
    updateReels(e, dt) {
        const isActive = e.index === this.activeIndex;
        const target = isActive ? this.audio.getTapeSpeed() : 0;
        const scrubbing = this.audioState?.scrubbing ?? false;
        const rate = Math.abs(target) > Math.abs(e.reelSpeed) ? 10 : scrubbing ? 14 : 4.2;
        e.reelSpeed = damp(e.reelSpeed, target, rate, dt);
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
        e.tapeTex.offset.x -= ((e.reelSpeed * TAPE_V * dt) / TAPE_STRIP_W) * TAPE_REPEAT;
        if (Math.abs(e.progress - e.segProgress) > 0.0004) {
            e.segProgress = e.progress;
            this.placeSegment(e.segL, -HUB_X, HUB_Y, rL, -ROLLER_X - ROLLER_R * 0.6, ROLLER_Y, true);
            this.placeSegment(e.segR, HUB_X, HUB_Y, rR, ROLLER_X + ROLLER_R * 0.6, ROLLER_Y, false);
        }
    }
    placeSegment(mesh, cx, cy, r, px, py, left) {
        const [tx, ty] = tangentPoint(cx, cy, r, px, py, left);
        const dx = px - tx;
        const dy = py - ty;
        const len = Math.max(0.01, Math.hypot(dx, dy));
        mesh.position.set((tx + px) / 2, (ty + py) / 2, 0);
        mesh.rotation.set(0, 0, Math.atan2(dy, dx));
        mesh.scale.set(len, 1, 1);
    }
    applyLook(e) {
        // Пре-размытая обложка футляра в глубоком парящем фоне (PLAYING)
        const wantCaseBlur = e.caseRole === 'float';
        if (wantCaseBlur !== e.caseBlurred) {
            e.caseBlurred = wantCaseBlur;
            e.mats.caseJCard.map = wantCaseBlur ? e.jcardBlurTex : e.jcardTex;
            e.mats.caseJCard.needsUpdate = true;
        }
        const o = clamp(e.opacity, 0, 1);
        if (Math.abs(o - e.lastOpacity) > 0.004) {
            e.lastOpacity = o;
            const m = e.mats;
            m.shell.opacity = this.shellOpacity * (0.55 + 0.45 * o);
            m.label.opacity = o;
            m.plate.opacity = this.plateOpacity * o;
            m.screws.opacity = o;
            m.internals.opacity = o;
            m.hub.opacity = o;
            m.pack.opacity = o;
            m.tape.opacity = o;
            e.root.visible = o > 0.02;
        }
        const co = clamp(e.caseOpacity, 0, 1);
        const liftChanged = Math.abs(e.lift - e.lastLift) > 0.004;
        if (Math.abs(co - e.lastCaseOpacity) > 0.004 || liftChanged) {
            e.lastCaseOpacity = co;
            e.lastLift = e.lift;
            const m = e.mats;
            m.caseShell.opacity = (this.caseShellOpacity + e.lift * 0.08) * co;
            m.caseShell.emissive.copy(this.accent).multiplyScalar(0.24 * e.lift);
            m.caseShell.clearcoatRoughness = 0.05 - e.lift * 0.035;
            m.caseEdges.opacity = (this.caseEdgeOpacity + e.lift * 0.34) * co;
            m.caseBack.opacity = co;
            m.caseJCard.opacity = co;
            m.caseSpine.opacity = co;
            e.caseRoot.visible = co > 0.02;
        }
    }
    updateAccent(dt) {
        this.accentTimer -= dt;
        if (this.accentTimer > 0)
            return;
        this.accentTimer = 0.35;
        const css = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
        if (!css || css === this.accentCss)
            return;
        this.accentCss = css;
        try {
            this.tmpColor.setStyle(css);
            this.accent.copy(this.tmpColor);
            this.rimLight.color.copy(this.accent);
            for (const e of this.entities)
                e.lastLift = -1;
        }
        catch {
            /* нераспознанный цвет */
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
        if (showIdx === this.activeIndex && showIdx >= 0) {
            time = `${formatTime(this.audio.getPosition())} / ${formatTime(this.audio.getDuration())}`;
        }
        else {
            const total = String(this.tracks.length).padStart(2, '0');
            time = `${String(showIdx + 1).padStart(2, '0')} / ${total}`;
        }
        if (time !== this.captionTime) {
            this.captionTime = time;
            cap.time.textContent = time;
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
        this.hoverIndex = this.pick(this.mouseClientX, this.mouseClientY, false);
    }
    // ───────────────────────────── пикинг ─────────────────────────────
    pick(clientX, clientY, loose) {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0)
            return -1;
        this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
        this.raycaster.setFromCamera(this.ndc, this.camera);
        let best = -1;
        let bestDist = Infinity;
        for (const e of this.entities) {
            if (e.role === 'front') {
                if (e.opacity < 0.3 || !e.root.visible)
                    continue;
                this.invMat.copy(e.root.matrixWorld).invert();
                this.localRay.copy(this.raycaster.ray).applyMatrix4(this.invMat);
                const box = loose ? this.hitBoxLoose : this.hitBox;
                if (this.localRay.intersectBox(box, this.hitPoint)) {
                    this.hitPoint.applyMatrix4(e.root.matrixWorld);
                    const d = this.hitPoint.distanceTo(this.raycaster.ray.origin);
                    if (d < bestDist) {
                        bestDist = d;
                        best = e.index;
                    }
                }
            }
            else if (e.caseRole === 'slot') {
                if (e.caseOpacity < 0.35 || !e.caseRoot.visible)
                    continue;
                this.invMat.copy(e.caseRoot.matrixWorld).invert();
                this.localRay.copy(this.raycaster.ray).applyMatrix4(this.invMat);
                if (this.localRay.intersectBox(this.caseHitBox, this.hitPoint)) {
                    this.hitPoint.applyMatrix4(e.caseRoot.matrixWorld);
                    const d = this.hitPoint.distanceTo(this.raycaster.ray.origin);
                    if (d < bestDist) {
                        bestDist = d;
                        best = e.index;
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
        return clamp(this.viewH * 0.12, 56, 150);
    }
    onPointerDown = (e) => {
        if (this.gesture || this.entities.length === 0)
            return;
        if (e.pointerType === 'mouse' && e.button !== 0)
            return;
        const touchLike = e.pointerType !== 'mouse';
        const hit = this.pick(e.clientX, e.clientY, touchLike);
        const rect = this.canvas.getBoundingClientRect();
        const nearEdge = e.clientX - rect.left < 26 || rect.right - e.clientX < 26;
        let kind;
        if (this.state === 'GRID')
            kind = hit >= 0 ? 'box' : 'pan';
        else if (hit >= 0 && hit === this.activeIndex)
            kind = 'cassette';
        else if (hit >= 0 && this.state === 'PAUSED')
            kind = 'box';
        else
            kind = 'void';
        if (touchLike && nearEdge && kind !== 'cassette')
            kind = 'void';
        this.captureTouch = false;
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
        if (kind === 'cassette' || kind === 'pan' || (kind === 'box' && this.state === 'GRID')) {
            try {
                this.canvas.setPointerCapture(e.pointerId);
            }
            catch {
                /* не критично */
            }
            if (kind === 'pan')
                this.scrollGoal = null;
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
                if (Math.abs(dx) > Math.abs(dy) * 1.1) {
                    if (g.pointerType === 'mouse') {
                        g.mode = 'horizontal';
                        g.scrubbing = true;
                        this.audio.beginScrub();
                        this.dismissHint();
                    }
                }
                else if (dy > 0) {
                    g.mode = 'down';
                    this.dismissHint();
                }
                else {
                    g.mode = 'up';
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
            if (this.state === 'GRID' && Math.abs(dy) > Math.abs(dx)) {
                g.kind = 'pan';
                this.scrollGoal = null;
            }
            else {
                g.kind = 'void';
            }
        }
        if (g.kind === 'pan' && (g.mode === 'pan' || (dist > slop && Math.abs(dy) > Math.abs(dx)))) {
            g.mode = 'pan';
            const ddy = e.clientY - g.lastY;
            let deltaWorld = -ddy / Math.max(1e-3, this.gridPxPerUnit);
            const max = this.grid.scrollMax;
            if ((this.scroll > max && deltaWorld > 0) || (this.scroll < -max && deltaWorld < 0)) {
                deltaWorld *= 0.28;
            }
            this.scroll += deltaWorld;
            this.scrollVel = this.scrollVel * 0.6 + (deltaWorld / (dtm / 1000)) * 0.4;
            this.dismissHint();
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
                    if (dy > this.downThresholdPx() || (g.vy > 0.55 && dy > 30))
                        this.enterGrid();
                }
                break;
            case 'box':
                if (dist <= slop * 1.5 && g.index >= 0)
                    this.selectIndex(g.index);
                break;
            case 'pan':
                break;
            case 'void':
                if (dist <= slop && dur < 700)
                    this.audio.unlock(true);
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
        if (this.grid.scrollMax <= 0.001)
            return;
        const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? this.viewH : 1;
        this.scrollGoal = null;
        this.scrollVel = clamp(this.scrollVel + e.deltaY * unit * this.grid.cellH * 0.0045, -this.grid.cellH * 14, this.grid.cellH * 14);
        this.dismissHint();
    };
    onTouchStart = (e) => {
        if (!this.captureTouch)
            return;
        e.preventDefault();
        e.stopPropagation();
    };
    onTouchMove = (e) => {
        if (!this.captureTouch)
            return;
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
    onVisibilityChange = () => {
        this.syncLoop();
    };
    onContextLost = (e) => {
        e.preventDefault();
    };
    // ───────────────────────────── подсказка ─────────────────────────────
    updateHintVisibility() {
        const hint = this.hint;
        if (!hint || this.hintShown || this.entities.length === 0 || !this.visible)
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