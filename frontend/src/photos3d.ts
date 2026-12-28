import * as THREE from 'three';
import { t, type Lang } from './i18n.js';
import {
  PAPER_BASE_LONG_EDGE,
  PAPER_BEND_VERTEX_FUNCS_GLSL,
  PAPER_GRID_MICRO_TILT,
  PAPER_SDF_AND_SRGB_GLSL,
} from './paperBend.js';

/**
 * Данные фотографий секции 04 // Photos.
 * Встроенный fallback-набор: 12 редакционных заглушек. Используется, если
 * `assets/photos/photos.json` отсутствует (404), невалиден или содержит пустой массив.
 * Чтобы подключить реальные снимки, укажите путь в `src`
 * (например, '../assets/photos/01.webp') — пропорции подстроятся автоматически.
 */
export interface PhotoItem {
  readonly id: string;
  readonly title: string;
  readonly src: string | null;
  readonly camera: string;
  readonly date: string;
  readonly location: string;
  readonly note?: string;
  /** Пропорция заглушки (ширина / высота), пока src === null. */
  readonly aspect?: number;
}

export const PHOTOS_DATA: readonly PhotoItem[] = [
  {
    id: 'photo-01',
    title: 'Photo №01',
    src: null,
    camera: 'Nikon Coolpix',
    date: '2026.10',
    location: 'Bishkek',
    note: 'Late afternoon sodium vapour & wet asphalt after rain',
    aspect: 0.8,
  },
  {
    id: 'photo-02',
    title: 'Photo №02',
    src: null,
    camera: 'iPhone',
    date: '2026.09',
    location: 'Issyk-Kul',
    note: 'Cold horizon line before the autumn wind picked up',
    aspect: 1.32,
  },
  {
    id: 'photo-03',
    title: 'Photo №03',
    src: null,
    camera: 'Redmi Note',
    date: '2026.08',
    location: 'Ala-Archa',
    note: 'Granite ridge in high-altitude mist',
    aspect: 0.78,
  },
  {
    id: 'photo-04',
    title: 'Photo №04',
    src: null,
    camera: 'Nikon Coolpix',
    date: '2026.08',
    location: 'Bishkek',
    aspect: 1.0,
  },
  {
    id: 'photo-05',
    title: 'Photo №05',
    src: null,
    camera: 'iPhone',
    date: '2026.07',
    location: 'Song-Kul',
    note: '3016m elevation — quiet steppe light at dusk',
    aspect: 1.35,
  },
  {
    id: 'photo-06',
    title: 'Photo №06',
    src: null,
    camera: 'Nikon Coolpix',
    date: '2026.06',
    location: 'Karakol',
    aspect: 0.8,
  },
  {
    id: 'photo-07',
    title: 'Photo №07',
    src: null,
    camera: 'Redmi Note',
    date: '2026.05',
    location: 'Toktogul',
    note: 'Turquoise reservoir curve from the mountain pass',
    aspect: 1.28,
  },
  {
    id: 'photo-08',
    title: 'Photo №08',
    src: null,
    camera: 'iPhone',
    date: '2026.04',
    location: 'Bishkek',
    aspect: 0.76,
  },
  {
    id: 'photo-09',
    title: 'Photo №09',
    src: null,
    camera: 'Nikon Coolpix',
    date: '2026.03',
    location: 'Ala-Archa',
    aspect: 1.0,
  },
  {
    id: 'photo-10',
    title: 'Photo №10',
    src: null,
    camera: 'Redmi Note',
    date: '2026.02',
    location: 'Bishkek',
    note: 'Brutalist concrete stairwell & winter sun',
    aspect: 0.8,
  },
  {
    id: 'photo-11',
    title: 'Photo №11',
    src: null,
    camera: 'iPhone',
    date: '2026.01',
    location: 'Issyk-Kul',
    aspect: 1.34,
  },
  {
    id: 'photo-12',
    title: 'Photo №12',
    src: null,
    camera: 'Nikon Coolpix',
    date: '2025.12',
    location: 'Bishkek',
    note: 'First snow over quiet courtyard wires',
    aspect: 0.82,
  },
];

/** Манифест кадров. В .gitignore: если файла нет (GitHub Pages) — работает fallback `PHOTOS_DATA`. */
export const PHOTOS_MANIFEST_URL = '../assets/photos/photos.json';

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function encodePathSegments(path: string): string {
  return path
    .split('/')
    .map((seg) => (seg === '' || seg === '.' || seg === '..' ? seg : encodeURIComponent(seg)))
    .join('/');
}

/** `null`/пусто → заглушка; `../`, `/`, `http(s)://` → как есть; имя файла → `../assets/photos/…`. */
export function resolvePhotoSrc(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(https?:|data:|blob:)/.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/') || trimmed.startsWith('../')) return encodePathSegments(trimmed);
  return encodePathSegments(`../assets/photos/${trimmed.replace(/^\.\//, '')}`);
}

function readString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readPositiveNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * Поддерживает `[ { … }, … ]` и `{ "photos": [ … ] }`.
 * Строка вида `"photo-01.webp"` тоже валидна и даёт кадр без подписи.
 */
export function normalizePhotoManifest(raw: unknown): PhotoItem[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : isPlainRecord(raw) && Array.isArray(raw.photos)
      ? (raw.photos as unknown[])
      : [];

  const out: PhotoItem[] = [];
  for (const entry of list) {
    const index = out.length;
    const num = String(index + 1).padStart(2, '0');
    const fallbackId = `photo-${num}`;
    const fallbackTitle = `Photo №${num}`;

    if (typeof entry === 'string') {
      const src = resolvePhotoSrc(entry);
      if (!src) continue;
      out.push({ id: fallbackId, title: fallbackTitle, src, camera: '', date: '', location: '' });
      continue;
    }

    if (!isPlainRecord(entry)) continue;

    const note = readString(entry.note);
    const aspect = readPositiveNumber(entry.aspect);
    out.push({
      id: readString(entry.id) ?? fallbackId,
      title: readString(entry.title) ?? fallbackTitle,
      src: resolvePhotoSrc(entry.src),
      camera: readString(entry.camera) ?? '',
      date: readString(entry.date) ?? '',
      location: readString(entry.location) ?? '',
      ...(note !== undefined ? { note } : {}),
      ...(aspect !== undefined ? { aspect } : {}),
    });
  }
  return out;
}

export interface PhotoViewerHUD {
  root: HTMLElement;
  closeBtn: HTMLButtonElement;
  metaWrap: HTMLElement;
  metaLine: HTMLElement;
  metaNote: HTMLElement;
}

export interface PhotosSceneOptions {
  panel: HTMLElement;
  track: HTMLElement;
  stage: HTMLElement;
  heroTitle?: HTMLElement | null;
  viewerHud?: PhotoViewerHUD | null;
  onViewerChange?: (open: boolean) => void;
}

interface HeroSeed {
  cloudX: number;
  cloudY: number;
  depth: number;
  scaleJitter: number;
  driftFreq: number;
  driftPhase: number;
  driftAx: number;
  driftAy: number;
  rx: number;
  ry: number;
  rz: number;
}

interface CardUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uMap: THREE.IUniform<THREE.Texture>;
  uCardSize: THREE.IUniform<THREE.Vector2>;
  uCornerRadius: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
  uTorusBend: THREE.IUniform<THREE.Vector4>;
  uWorldScale: THREE.IUniform<THREE.Vector3>;
  uVelLocal: THREE.IUniform<THREE.Vector3>;
  uHoverUV: THREE.IUniform<THREE.Vector2>;
  uHoverStrength: THREE.IUniform<number>;
  uCursorSpeed: THREE.IUniform<number>;
  uMotionVec: THREE.IUniform<THREE.Vector2>;
  uViewerDim: THREE.IUniform<number>;
  uFocus: THREE.IUniform<number>;
  uVortexGlow: THREE.IUniform<number>;
  uSheen: THREE.IUniform<THREE.Vector2>;
  uBackColor: THREE.IUniform<THREE.Color>;
  uBackInk: THREE.IUniform<THREE.Color>;
  uFrameColor: THREE.IUniform<THREE.Color>;
  uFrameRule: THREE.IUniform<THREE.Color>;
  uFrameInk: THREE.IUniform<THREE.Color>;
  uPhotoBounds: THREE.IUniform<THREE.Vector4>;
  uPhotoCrop: THREE.IUniform<THREE.Vector4>;
  uCaptionAtlas: THREE.IUniform<THREE.Texture>;
  uCaptionSlot: THREE.IUniform<THREE.Vector2>;
  uCaptionHalfTexel: THREE.IUniform<number>;
  uCaptionAspect: THREE.IUniform<number>;
  uFramed: THREE.IUniform<number>;
  uQuality: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
}

interface PhotoCard {
  readonly index: number;
  readonly item: PhotoItem;
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly mat: THREE.ShaderMaterial;
  readonly uniforms: CardUniforms;
  placeholderCanvas: HTMLCanvasElement;
  placeholderTex: THREE.CanvasTexture;
  loadedTex: THREE.Texture | null;
  pendingTex: THREE.Texture | null;
  pendingAspect: number;
  pendingBounds: THREE.Vector4;
  pendingCrop: THREE.Vector4;
  aspect: number;
  baseW: number;
  baseH: number;

  // Параметрические координаты на едином торе (u — азимут, vBase — начальная полоидальная фаза) и seed фазы 0
  seed: HeroSeed;
  torusU: number;
  torusVBase: number;
  cardOpacity: number;
  hoverGlow: number;

  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: number;

  hoverTarget: number;
  hoverStrength: number;
  hoverUV: THREE.Vector2;
  targetHoverUV: THREE.Vector2;
  cursorSpeed: number;

  focusProgress: number;
  focusVel: number;
  viewerDim: number;
}

interface GridMetrics {
  cols: number;
  rows: number;
  cardScale: number;
  cellW: number;
  cellH: number;
  overflowWorld: number;
  slots: THREE.Vector2[];
}

const BASE_CARD_LONG_EDGE = PAPER_BASE_LONG_EDGE;
const GRID_MICRO_TILT = PAPER_GRID_MICRO_TILT;
const VIEWER_TILT_MAX = THREE.MathUtils.degToRad(3.6);

const CARD_VERTEX_SHADER = /* glsl */ `
  uniform vec2 uCardSize;
  uniform vec4 uTorusBend;
  uniform vec3 uWorldScale;
  uniform vec3 uVelLocal;
  uniform vec2 uHoverUV;
  uniform float uHoverStrength;
  uniform float uCursorSpeed;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  ${PAPER_BEND_VERTEX_FUNCS_GLSL}

  void main() {
    vUv = uv;

    // Точный двухосный прогиб вершин об невидимый тор по u и v (выпуклый снаружи, седлообразный в горле)
    vec3 basePos = position;
    vec3 baseNormal = vec3(0.0, 0.0, 1.0);
    float tWeight = clamp(uTorusBend.x, 0.0, 1.0);

    if (tWeight > 0.0005) {
      float R = max(0.5, uTorusBend.y);
      float r = max(0.2, uTorusBend.z);
      float v0 = uTorusBend.w;
      float cosV0 = cos(v0);
      float sinV0 = sin(v0);
      float rho0 = max(0.25, R + r * cosV0);

      float worldW = max(0.001, uWorldScale.x);
      float worldH = max(0.001, uWorldScale.y);
      float worldS = max(0.001, uWorldScale.z);

      float dxWorld = position.x * worldW;
      float dyWorld = position.y * worldH;

      // Угловые шаги вдоль обеих осей тора: v (полоидальный поток по Y) и u (окружность кольца)
      float dv = clamp(dyWorld / r, -1.15, 1.15);
      float v = v0 + dv;
      float cosV = cos(v);
      float sinV = sin(v);
      float rho = max(0.25, R + r * cosV);
      float du = clamp(-dxWorld / mix(rho0, rho, 0.35), -1.05, 1.05);
      float cosDu = cos(du);
      float sinDu = sin(du);

      float dRad = rho * cosDu - rho0;
      float dAlt = r * (sinV - sinV0);
      float dTan = rho * sinDu;

      // Проекция в локальный ортонормированный базис карточки (e_x, e_y, e_z)
      vec3 torusPos = vec3(
        (-dTan) / worldW,
        (-dRad * sinV0 + dAlt * cosV0) / worldH,
        (dRad * cosV0 + dAlt * sinV0) / worldS
      );

      vec3 torusNormal = normalize(vec3(
        -cosV * sinDu,
        -cosV * cosDu * sinV0 + sinV * cosV0,
        cosV * cosDu * cosV0 + sinV * sinV0
      ));

      basePos = mix(position, torusPos, tWeight);
      baseNormal = normalize(mix(baseNormal, torusNormal, tWeight));
    }

    // Упругий прогиб фотобумаги (жёсткий цилиндрический archBend обнулён — в grid/hero листы ровные)
    PaperBendResult paper = evalPaperBend(
      position,
      uv,
      uCardSize,
      0.0,
      uVelLocal,
      uHoverUV,
      uHoverStrength,
      0.0,
      uCursorSpeed,
      uTime
    );

    vec3 finalPos = basePos + baseNormal * (paper.pos.z - position.z);
    vec3 finalNormal = normalize(baseNormal + vec3(paper.normal.x, paper.normal.y, 0.0));

    vec4 mvPos = modelViewMatrix * vec4(finalPos, 1.0);
    vNormalView = normalize(normalMatrix * finalNormal);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CARD_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uMap;
  uniform vec2 uCardSize;
  uniform float uCornerRadius;
  uniform float uOpacity;
  uniform vec2 uMotionVec;
  uniform float uViewerDim;
  uniform float uFocus;
  uniform float uVortexGlow;
  uniform vec2 uSheen;
  uniform vec3 uBackColor;
  uniform vec3 uBackInk;
  uniform vec3 uFrameColor;
  uniform vec3 uFrameRule;
  uniform vec3 uFrameInk;
  uniform vec4 uPhotoBounds;
  uniform vec4 uPhotoCrop;
  uniform sampler2D uCaptionAtlas;
  uniform vec2 uCaptionSlot;
  uniform float uCaptionHalfTexel;
  uniform float uCaptionAspect;
  uniform float uFramed;
  uniform float uQuality;
  uniform float uHoverStrength;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  ${PAPER_SDF_AND_SRGB_GLSL}

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 samplePhoto(vec2 uv, vec2 motion, float defocus, vec2 uvMin, vec2 uvMax) {
    float speed = length(motion);
    if (uQuality < 0.5) {
      if (speed <= 0.0025) {
        return texture2D(uMap, uv).rgb;
      }
      vec2 shift = motion * 0.45;
      float r = texture2D(uMap, clamp(uv + shift, uvMin, uvMax)).r;
      float g = texture2D(uMap, uv).g;
      float b = texture2D(uMap, clamp(uv - shift, uvMin, uvMax)).b;
      return vec3(r, g, b);
    }

    if (speed < 0.00035 && defocus < 0.001) {
      return texture2D(uMap, uv).rgb;
    }

    // Призматический направленный motion-blur (оранжевый/циан RGB-сплит вдоль вектора скорости)
    vec2 dir = speed > 0.0001 ? motion : vec2(0.0);
    vec2 prism = dir * 0.42;

    vec3 acc = vec3(0.0);
    // 5 выборок вдоль траектории движения + мягкий крестовой расфокус фона в режиме просмотра
    vec2 o1 = dir * -0.5 + vec2(-defocus, -defocus * 0.6);
    vec2 o2 = dir * -0.25 + vec2(defocus, -defocus * 0.5);
    vec2 o3 = vec2(0.0);
    vec2 o4 = dir * 0.25 + vec2(-defocus * 0.5, defocus);
    vec2 o5 = dir * 0.5 + vec2(defocus * 0.7, defocus * 0.6);

    acc.r += texture2D(uMap, clamp(uv + o1 + prism, uvMin, uvMax)).r * 0.16;
    acc.r += texture2D(uMap, clamp(uv + o2 + prism * 0.5, uvMin, uvMax)).r * 0.24;
    acc.r += texture2D(uMap, clamp(uv + o3, uvMin, uvMax)).r * 0.20;
    acc.r += texture2D(uMap, clamp(uv + o4 + prism * 0.3, uvMin, uvMax)).r * 0.24;
    acc.r += texture2D(uMap, clamp(uv + o5 + prism * 0.7, uvMin, uvMax)).r * 0.16;

    acc.g += texture2D(uMap, clamp(uv + o1, uvMin, uvMax)).g * 0.16;
    acc.g += texture2D(uMap, clamp(uv + o2, uvMin, uvMax)).g * 0.24;
    acc.g += texture2D(uMap, clamp(uv + o3, uvMin, uvMax)).g * 0.20;
    acc.g += texture2D(uMap, clamp(uv + o4, uvMin, uvMax)).g * 0.24;
    acc.g += texture2D(uMap, clamp(uv + o5, uvMin, uvMax)).g * 0.16;

    acc.b += texture2D(uMap, clamp(uv + o1 - prism * 0.7, uvMin, uvMax)).b * 0.16;
    acc.b += texture2D(uMap, clamp(uv + o2 - prism * 0.3, uvMin, uvMax)).b * 0.24;
    acc.b += texture2D(uMap, clamp(uv + o3, uvMin, uvMax)).b * 0.20;
    acc.b += texture2D(uMap, clamp(uv + o4 - prism * 0.5, uvMin, uvMax)).b * 0.24;
    acc.b += texture2D(uMap, clamp(uv + o5 - prism, uvMin, uvMax)).b * 0.16;

    return acc;
  }

  vec3 applyPreviewLift(vec3 c, float focus) {
    // В полёте и сетке (uFocus = 0) слегка высветляем тени и средние тона,
    // а при открытии в лайтбоксе (uFocus -> 1) плавно возвращаем 100% оригинал
    float previewAmt = 1.0 - clamp(focus, 0.0, 1.0);
    if (previewAmt > 0.001) {
      vec3 lifted = pow(max(c, vec3(0.0)), vec3(0.86)) * 1.18;
      lifted = lifted / (1.0 + max(lifted - 0.85, vec3(0.0)) * 0.65);
      return mix(c, lifted, previewAmt);
    }
    return c;
  }

  void main() {
    // Двусторонний рендер фото и паспарту: на обратной стороне отражаем U по X, чтобы внутренняя сторона тора читалась без чёрной изнанки
    vec2 faceUv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);
    vec2 localPos = (faceUv - 0.5) * uCardSize;
    float sdf = roundedBoxSDF(localPos, uCardSize * 0.5, uCornerRadius);
    float aa = max(fwidth(sdf), 0.0015);
    float mask = 1.0 - smoothstep(-aa, aa, sdf);
    if (mask <= 0.003) discard;

    vec3 n = normalize(vNormalView);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vViewPos);

    vec3 color;
    float defocus = uViewerDim * 0.012;
    if (uFramed > 0.5) {
      vec2 winMinUv = uPhotoBounds.xy;
      vec2 winMaxUv = uPhotoBounds.zw;
      vec2 winSizeUv = max(winMaxUv - winMinUv, vec2(1e-4));
      vec2 winCenter = ((winMinUv + winMaxUv) * 0.5 - 0.5) * uCardSize;
      vec2 winHalf = winSizeUv * uCardSize * 0.5;
      vec2 qWin = abs(localPos - winCenter) - winHalf;
      float winSdf = length(max(qWin, 0.0)) + min(max(qWin.x, qWin.y), 0.0);
      float aaWin = max(fwidth(winSdf), 0.0015);
      float photoMask = 1.0 - smoothstep(-aaWin * 0.5, aaWin * 0.5, winSdf);

      vec3 photoCol = uFrameColor;
      if (photoMask > 0.001) {
        vec2 winUv = clamp((faceUv - winMinUv) / winSizeUv, 0.0, 1.0);
        vec2 cropMin = uPhotoCrop.xy;
        vec2 cropSpan = uPhotoCrop.zw;
        vec2 padUv = min(vec2(0.002), cropSpan * 0.01);
        vec2 uvMin = cropMin + padUv;
        vec2 uvMax = cropMin + cropSpan - padUv;
        vec2 texUv = clamp(cropMin + winUv * cropSpan, uvMin, uvMax);
        vec2 texMotion = (uMotionVec / winSizeUv) * cropSpan;
        photoCol = samplePhoto(texUv, texMotion, defocus, uvMin, uvMax);
        photoCol = applyPreviewLift(photoCol, uFocus);
      }

      color = mix(uFrameColor, photoCol, photoMask);

      // Тонкие внутренний (вокруг снимка) и внешний (вдоль кромки паспарту) канты
      float ruleHalfW = max(0.0032, aaWin * 0.55);
      float innerRule = 1.0 - smoothstep(ruleHalfW - aaWin * 0.55, ruleHalfW + aaWin * 0.55, abs(winSdf));
      float outerRuleHalfW = max(0.0032, aa * 0.55);
      float outerRule = 1.0 - smoothstep(outerRuleHalfW - aa * 0.55, outerRuleHalfW + aa * 0.55, abs(sdf + 0.036));
      color = mix(color, uFrameRule, max(innerRule, outerRule));

      // Подпись на нижней полосе паспарту из общего атласа
      if (faceUv.y < winMinUv.y && faceUv.x > winMinUv.x && faceUv.x < winMaxUv.x) {
        float bandW = winSizeUv.x * uCardSize.x;
        float stripH = winMinUv.y * uCardSize.y;
        float bandH = min(bandW / max(uCaptionAspect, 1.0), stripH * 0.68);
        float stripBottomY = -uCardSize.y * 0.5 + 0.036;
        float stripTopY = (winMinUv.y - 0.5) * uCardSize.y;
        float bandCenterY = mix(stripBottomY, stripTopY, 0.48);
        float capVLocal = (localPos.y - (bandCenterY - bandH * 0.5)) / max(bandH, 1e-4);
        if (capVLocal > 0.0 && capVLocal < 1.0) {
          float capU = clamp((faceUv.x - winMinUv.x) / winSizeUv.x, 0.0, 1.0);
          float atlasV = clamp(
            mix(uCaptionSlot.x, uCaptionSlot.y, capVLocal),
            uCaptionSlot.x + uCaptionHalfTexel,
            uCaptionSlot.y - uCaptionHalfTexel
          );
          float capAlpha = texture2D(uCaptionAtlas, vec2(capU, atlasV)).a;
          color = mix(color, uFrameInk, capAlpha);
        }
      }
    } else {
      color = samplePhoto(faceUv, uMotionVec, defocus, vec2(0.002), vec2(0.998));
      color = applyPreviewLift(color, uFocus);
    }

    // Мягкий объём и сатиновый блик фотобумаги по корректной нормали (для обеих сторон карточки)
    vec3 lightDir = normalize(vec3(0.32 + uSheen.x * 0.85, 0.44 + uSheen.y * 0.85, 1.0));
    float lambert = 0.86 + 0.14 * max(dot(n, lightDir), 0.0);
    color *= gl_FrontFacing ? lambert : lambert * 0.92;
    vec3 halfVec = normalize(lightDir + v);
    float spec = pow(max(dot(n, halfVec), 0.0), 26.0);
    float sheenAmount = 0.045 + uHoverStrength * 0.055 + uFocus * 0.075;
    color += vec3(1.0, 0.99, 0.97) * spec * sheenAmount;

    // Тонкий бумажный кант по периметру среза + деликатная подсветка при наведении на карточку тора
    float rimMask = 1.0 - smoothstep(-aa * 2.5, -aa * 0.5, sdf + 0.022);
    color = mix(color, color + vec3(0.06), (1.0 - rimMask) * 0.35);
    if (uVortexGlow > 0.001) {
      float glowEdge = 1.0 - smoothstep(-aa * 3.0, -aa * 0.2, sdf + 0.055);
      color *= 1.0 + uVortexGlow * 0.12;
      color = mix(color, color + vec3(0.28, 0.32, 0.4), (1.0 - glowEdge) * uVortexGlow * 0.78);
    }

    // Мягкое затемнение и десатурация остальных карточек при открытом просмотре (без прозрачности)
    if (uViewerDim > 0.001) {
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(color, vec3(luma), uViewerDim * 0.35);
      color *= mix(1.0, 0.52, uViewerDim);
    }

    // Линейный RGB -> sRGB (фиксит провал теней у ShaderMaterial)
    color = linearToSrgb(color);

    float alpha = mask * uOpacity;
    gl_FragColor = vec4(color, alpha);
  }
`;

function detectMobileProfile(): boolean {
  return (
    (window.matchMedia?.('(pointer: coarse)').matches ?? false) ||
    Math.min(window.innerWidth, window.innerHeight) < 768
  );
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function damp(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function computeCardDims(aspect: number): { w: number; h: number } {
  const safe = clamp(aspect, 0.55, 1.85);
  if (safe >= 1) {
    return { w: BASE_CARD_LONG_EDGE, h: BASE_CARD_LONG_EDGE / safe };
  }
  return { w: BASE_CARD_LONG_EDGE * safe, h: BASE_CARD_LONG_EDGE };
}

/**
 * Генерирует редакционную текстуру-заглушку плотной фотобумаги.
 */
function drawPlaceholderPhoto(
  canvas: HTMLCanvasElement,
  item: PhotoItem,
  index: number,
  total: number,
  isDark: boolean,
  aspect: number,
  isMobile: boolean
): void {
  const baseRes = isMobile ? 420 : 640;
  const w = aspect >= 1 ? baseRes : Math.round(baseRes * aspect);
  const h = aspect >= 1 ? Math.round(baseRes / aspect) : baseRes;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const paperStock = isDark ? '#141519' : '#f2f3f6';
  const innerField = isDark ? '#1f2128' : '#e6e8ee';
  const primaryInk = isDark ? '#f3f1eb' : '#111318';
  const secondaryInk = isDark ? 'rgba(243, 241, 235, 0.56)' : 'rgba(17, 19, 24, 0.58)';
  const ruleInk = isDark ? 'rgba(243, 241, 235, 0.16)' : 'rgba(17, 19, 24, 0.15)';

  ctx.fillStyle = paperStock;
  ctx.fillRect(0, 0, w, h);

  const pad = Math.round(Math.min(w, h) * 0.065);
  const footerH = Math.round(Math.min(w, h) * 0.14);
  const frameW = w - pad * 2;
  const frameH = h - pad * 2 - footerH;

  // Внутреннее поле кадра
  ctx.fillStyle = innerField;
  ctx.fillRect(pad, pad, frameW, frameH);

  // Деликатная тональная композиция внутри кадра
  const rnd = mulberry32((index + 1) * 977);
  const grad = ctx.createLinearGradient(pad, pad, pad + frameW, pad + frameH);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.09)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.38)');
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, frameW, frameH);

  // Геометрический мотив кадра (разный у каждого снимка)
  ctx.save();
  ctx.beginPath();
  ctx.rect(pad, pad, frameW, frameH);
  ctx.clip();

  const horizonY = pad + frameH * (0.48 + (rnd() - 0.5) * 0.22);
  ctx.strokeStyle = ruleInk;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, horizonY);
  ctx.lineTo(pad + frameW, horizonY);
  ctx.stroke();

  const circleR = Math.min(frameW, frameH) * (0.14 + rnd() * 0.12);
  const circleX = pad + frameW * (0.3 + rnd() * 0.4);
  const circleY = pad + frameH * (0.32 + rnd() * 0.3);
  ctx.beginPath();
  ctx.arc(circleX, circleY, circleR, 0, Math.PI * 2);
  ctx.stroke();

  // Угловые кроп-метки видоискателя
  const mark = Math.round(Math.min(frameW, frameH) * 0.045);
  const inset = Math.round(pad * 0.65);
  ctx.strokeStyle = secondaryInk;
  ctx.lineWidth = 1.5;
  const corners: Array<[number, number, number, number]> = [
    [pad + inset, pad + inset, 1, 1],
    [pad + frameW - inset, pad + inset, -1, 1],
    [pad + inset, pad + frameH - inset, 1, -1],
    [pad + frameW - inset, pad + frameH - inset, -1, -1],
  ];
  corners.forEach(([cx, cy, sx, sy]) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + sy * mark);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + sx * mark, cy);
    ctx.stroke();
  });
  ctx.restore();

  // Тонкая рамка вокруг кадра и внешнего края листа
  ctx.strokeStyle = ruleInk;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(pad, pad, frameW, frameH);
  ctx.strokeRect(5, 5, w - 10, h - 10);

  // Редакционная типографика по центру отпечатка
  const idxStr = String(index + 1).padStart(2, '0');
  const totalStr = String(total).padStart(2, '0');

  ctx.fillStyle = secondaryInk;
  ctx.font = `400 ${Math.round(Math.min(w, h) * 0.028)}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`ARCHIVE FRAME · ${idxStr}—${totalStr}`, w / 2, pad + frameH * 0.41);

  ctx.fillStyle = primaryInk;
  ctx.font = `600 ${Math.round(Math.min(w, h) * 0.072)}px "Bricolage Grotesque", system-ui, sans-serif`;
  ctx.fillText(item.title, w / 2, pad + frameH * 0.52);

  // Нижний колонтитул контактного листа
  const footY = h - pad - Math.round(footerH * 0.34);
  ctx.fillStyle = secondaryInk;
  ctx.font = `400 ${Math.round(Math.min(w, h) * 0.026)}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(item.location.toUpperCase(), pad, footY);

  ctx.textAlign = 'right';
  ctx.fillText(`${item.camera.toUpperCase()} · ${item.date}`, w - pad, footY);
}

export class PhotosScene {
  private readonly panel: HTMLElement;
  private readonly track: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly heroTitle: HTMLElement | null;
  private readonly viewerHud: PhotoViewerHUD | null;
  private readonly onViewerChange: ((open: boolean) => void) | undefined;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly canvas: HTMLCanvasElement;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 300);
  private readonly sharedGeo: THREE.PlaneGeometry;
  private readonly anisotropy: number;
  private readonly reducedMotionMql: MediaQueryList | null;
  private reducedMotion: boolean;
  private isMobile: boolean;
  private lang: Lang = 'en';

  private readonly cards: PhotoCard[] = [];
  private readonly cardMeshes: THREE.Mesh[] = [];
  private readonly meshToCard = new Map<THREE.Object3D, PhotoCard>();
  private torusCols = 10;
  private torusRows = 3;
  private grid: GridMetrics = {
    cols: 4,
    rows: 3,
    cardScale: 1,
    cellW: 5,
    cellH: 5,
    overflowWorld: 0,
    slots: [],
  };

  private visible = false;
  private running = false;
  private disposed = false;
  private layoutPending = true;
  private isDark = false;

  private viewW = 1;
  private viewH = 1;
  private worldPerPx = 0.02;
  private camDist = 28;
  private topReservePx = 82;
  private bottomReservePx = 36;

  private rawScrollT = 0;
  private smoothT = 0;
  private scrollSpeed = 0;
  private pageDelta = 4;
  private lastFrameMs = 0;
  private time = 0;

  // Аудио-реактивность (синхронизируется из app.ts)
  private rawBass = 0;
  private rawMid = 0;
  private rawHigh = 0;
  private rawPulse = 0;
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothHigh = 0;
  private bassKick = 0;
  private audioTime = 0;

  // Курсор и гироскоп
  private pointerNX = 0;
  private pointerNY = 0;
  private smoothNX = 0;
  private smoothNY = 0;
  private gyroX = 0;
  private gyroY = 0;
  private gyroAt = -1e9;
  private mouseClientX = -1;
  private mouseClientY = -1;
  private lastMouseClientX = -1;
  private lastMouseClientY = -1;
  private pointerSpeedNorm = 0;
  private hoverDirty = false;
  private hoveredIndex = -1;
  private touchActive = false;
  private lastHoverRaycastMs = -1e9;
  private cursor = '';

  // Просмотр открытой фотографии + ручной драг тора с инерцией и полоидальный поток по Y
  private selectedIndex = -1;
  private downClientX = 0;
  private downClientY = 0;
  private downPointerId = -1;
  private isDraggingTorus = false;
  private dragLastClientX = 0;
  private dragLastClientY = 0;
  private dragLastMs = 0;
  private torusYawOffset = 0;
  private torusYawVel = 0;
  private torusPitchOffset = 0;
  private torusPitchVel = 0;
  private torusAutoSpinY = 0;
  private torusScrollTiltX = 0;
  private torusScrollTiltXVel = 0;
  private poloidalPhase = 0;
  private poloidalSpeed = 1;
  private touchStartClientX = 0;
  private touchStartClientY = 0;
  private touchDragLastX = 0;
  private touchDragLastMs = 0;

  private readonly resizeObserver: ResizeObserver;

  // Временные векторы, матрицы и кватернионы без аллокаций в кадре
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly posHero = new THREE.Vector3();
  private readonly quatHero = new THREE.Quaternion();
  private readonly posTorus = new THREE.Vector3();
  private readonly quatTorus = new THREE.Quaternion();
  private readonly posGrid = new THREE.Vector3();
  private readonly quatGrid = new THREE.Quaternion();
  private readonly posTarget = new THREE.Vector3();
  private readonly quatTarget = new THREE.Quaternion();
  private readonly posViewer = new THREE.Vector3();
  private readonly quatViewer = new THREE.Quaternion();
  private readonly torusAxisQuat = new THREE.Quaternion();
  private readonly cardTorusLocalQuat = new THREE.Quaternion();
  private readonly torusBasisMat = new THREE.Matrix4();
  private readonly tmpBasisX = new THREE.Vector3();
  private readonly tmpBasisY = new THREE.Vector3();
  private readonly tmpBasisZ = new THREE.Vector3();
  private readonly quatFaceCam = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();
  private readonly invQuat = new THREE.Quaternion();
  private readonly morphOut = {
    scale: 1,
    torusBendWeight: 0,
    torusR: 3.6,
    torusTubeR: 1.6,
    torusV: 0,
    gridWeight: 0,
    torusWeight: 0,
    opacity: 1,
  };
  private readonly rayHits: THREE.Intersection[] = [];
  private readonly pickOut: { index: number; uv: THREE.Vector2 | null } = { index: -1, uv: null };
  private readonly currentBackColor = new THREE.Color(0xe7e9ef);
  private readonly targetBackColor = new THREE.Color(0xe7e9ef);
  private readonly currentBackInk = new THREE.Color(0x16181f);
  private readonly targetBackInk = new THREE.Color(0x16181f);
  private readonly currentFrameColor = new THREE.Color(0xf2f3f6);
  private readonly targetFrameColor = new THREE.Color(0xf2f3f6);
  private readonly currentFrameRule = new THREE.Color(0xd0d1d5);
  private readonly targetFrameRule = new THREE.Color(0xd0d1d5);
  private readonly currentFrameInk = new THREE.Color(0x6f7075);
  private readonly targetFrameInk = new THREE.Color(0x6f7075);
  private themeInitialized = false;

  // Общий компактный атлас подписей на нижней полосе паспарту (рисуется 1 раз, цвет задаётся uFrameInk)
  private readonly captionAtlasCanvas = document.createElement('canvas');
  private captionAtlasTex: THREE.CanvasTexture;
  private captionAtlasAspect = 768 / 56;

  // Фоновый прогрев GPU и поэтапная заливка текстур (1 текстура/кадр)
  private readonly uploadQueue: PhotoCard[] = [];
  private uploadRafId = 0;
  private prewarmId = 0;
  private prewarmUsedIdle = false;
  private shaderCompiled = false;
  private loadGeneration = 0;

  // Кэш экранных координат HUD лайтбокса и таймер мягкого авто-растворения
  private lastHudCloseX = Number.NaN;
  private lastHudCloseY = Number.NaN;
  private lastHudMetaX = Number.NaN;
  private lastHudMetaY = Number.NaN;
  private hudIdleTimer = 0;
  private hudHovering = false;
  private lastWakeClientX = -1;
  private lastWakeClientY = -1;

  constructor(options: PhotosSceneOptions) {
    this.panel = options.panel;
    this.track = options.track;
    this.stage = options.stage;
    this.heroTitle = options.heroTitle ?? null;
    this.viewerHud = options.viewerHud ?? null;
    this.onViewerChange = options.onViewerChange;
    this.reducedMotionMql = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.reducedMotion = this.reducedMotionMql?.matches ?? false;
    this.poloidalSpeed = this.reducedMotion ? 0 : 1;
    this.reducedMotionMql?.addEventListener('change', this.onReducedMotionChange);
    this.isMobile = detectMobileProfile();

    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    this.canvas = this.renderer.domElement;
    this.canvas.className = 'photos-canvas';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('aria-label', t(this.lang, 'photos.label'));
    this.stage.prepend(this.canvas);

    this.captionAtlasCanvas.width = 4;
    this.captionAtlasCanvas.height = 4;
    this.captionAtlasTex = new THREE.CanvasTexture(this.captionAtlasCanvas);
    this.captionAtlasTex.colorSpace = THREE.NoColorSpace;
    this.captionAtlasTex.generateMipmaps = false;
    this.captionAtlasTex.minFilter = THREE.LinearFilter;
    this.captionAtlasTex.magFilter = THREE.LinearFilter;
    this.captionAtlasTex.wrapS = THREE.ClampToEdgeWrapping;
    this.captionAtlasTex.wrapT = THREE.ClampToEdgeWrapping;

    this.sharedGeo = this.isMobile
      ? new THREE.PlaneGeometry(1, 1, 8, 8)
      : new THREE.PlaneGeometry(1, 1, 16, 16);
    this.initCards(PHOTOS_DATA);
    void this.loadManifest();
    this.schedulePrewarm();

    this.panel.addEventListener('scroll', this.onPanelScroll, { passive: true });
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerCancel);
    this.canvas.addEventListener('pointerenter', this.onPointerEnter);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('keydown', this.onCanvasKeyDown);
    this.canvas.addEventListener('touchstart', this.onTouchStart, { passive: true });
    this.canvas.addEventListener('touchmove', this.onTouchMove, { passive: true });
    this.canvas.addEventListener('touchend', this.onTouchEnd, { passive: true });
    this.canvas.addEventListener('touchcancel', this.onTouchEnd, { passive: true });
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    window.addEventListener('pointermove', this.onWindowPointerMove, { passive: true });
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.viewerHud?.closeBtn.addEventListener('click', this.onCloseClick);
    this.viewerHud?.closeBtn.addEventListener('pointerenter', this.onHudPointerEnter);
    this.viewerHud?.closeBtn.addEventListener('pointerleave', this.onHudPointerLeave);
    this.viewerHud?.metaWrap.addEventListener('pointerenter', this.onHudPointerEnter);
    this.viewerHud?.metaWrap.addEventListener('pointerleave', this.onHudPointerLeave);

    this.resizeObserver = new ResizeObserver(() => {
      this.layoutPending = true;
      if (this.running) {
        this.layout();
        this.readScrollProgress();
      }
    });
    this.resizeObserver.observe(this.stage);
    window.visualViewport?.addEventListener('resize', this.onViewportResize, { passive: true });
  }

  // ───────────────────────────── публичный API ─────────────────────────────

  public setVisible(visible: boolean): void {
    if (!visible && this.selectedIndex >= 0) {
      this.closeViewer();
    }
    this.visible = visible;
    this.syncHeroTitleDOM();
    this.syncLoop();
  }

  /** Сдвиг вкладки относительно 04 // Photos (`4 - pageProgress`) для синхронного движения fixed-заголовка. */
  public setPageDelta(delta: number): void {
    this.pageDelta = delta;
    this.syncHeroTitleDOM();
  }

  public setLang(lang: Lang): void {
    this.lang = lang;
    this.canvas.setAttribute('aria-label', t(lang, 'photos.label'));
  }

  public stepViewer(delta: number): void {
    if (this.selectedIndex < 0 || this.cards.length === 0) return;
    const total = this.cards.length;
    const nextIdx = (this.selectedIndex + delta + total) % total;
    this.openViewer(nextIdx);
  }

  public setTheme(isDark: boolean): void {
    this.isDark = isDark;
    this.targetBackColor.set(isDark ? 0x1a1c23 : 0xe7e9ef);
    this.targetBackInk.set(isDark ? 0xf2f0ea : 0x16181f);
    this.targetFrameColor.set(isDark ? 0x141519 : 0xf2f3f6);
    this.targetFrameRule.set(isDark ? 0x38383b : 0xd0d1d5);
    this.targetFrameInk.set(isDark ? 0x929190 : 0x6f7075);

    if (!this.themeInitialized || !this.running) {
      this.currentBackColor.copy(this.targetBackColor);
      this.currentBackInk.copy(this.targetBackInk);
      this.currentFrameColor.copy(this.targetFrameColor);
      this.currentFrameRule.copy(this.targetFrameRule);
      this.currentFrameInk.copy(this.targetFrameInk);
      this.themeInitialized = true;
    }

    for (const card of this.cards) {
      if (!card.loadedTex && !card.pendingTex) {
        drawPlaceholderPhoto(
          card.placeholderCanvas,
          card.item,
          card.index,
          this.cards.length,
          this.isDark,
          card.aspect,
          this.isMobile
        );
        card.placeholderTex.needsUpdate = true;
      }
    }
  }

  public setTilt(x: number, y: number): void {
    this.gyroX = clamp(x, -1, 1);
    this.gyroY = clamp(y, -1, 1);
    this.gyroAt = performance.now();
  }

  /** Передаёт частотные полосы из AudioController для живой качки и отклика листов на музыку. */
  public setAudioBands(bass: number, mid: number, high: number, pulse = 0): void {
    this.rawBass = clamp(bass, 0, 1);
    this.rawMid = clamp(mid, 0, 1);
    this.rawHigh = clamp(high, 0, 1);
    this.rawPulse = clamp(pulse, 0, 1);
  }

  public isViewerOpen(): boolean {
    return this.selectedIndex >= 0;
  }

  public closeViewer(): void {
    if (this.selectedIndex < 0) return;
    this.selectedIndex = -1;
    this.panel.classList.remove('is-viewer-locked');
    this.clearViewerHudIdle();
    this.viewerHud?.root.classList.remove('is-open');
    this.onViewerChange?.(false);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.selectedIndex >= 0) this.closeViewer();
    this.renderer.setAnimationLoop(null);
    this.running = false;
    this.cancelBackgroundQueues();
    this.loadGeneration++;
    this.resizeObserver.disconnect();

    this.reducedMotionMql?.removeEventListener('change', this.onReducedMotionChange);
    this.panel.removeEventListener('scroll', this.onPanelScroll);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerCancel);
    this.canvas.removeEventListener('pointerenter', this.onPointerEnter);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('keydown', this.onCanvasKeyDown);
    this.canvas.removeEventListener('touchstart', this.onTouchStart);
    this.canvas.removeEventListener('touchmove', this.onTouchMove);
    this.canvas.removeEventListener('touchend', this.onTouchEnd);
    this.canvas.removeEventListener('touchcancel', this.onTouchEnd);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    window.removeEventListener('blur', this.onWindowBlur);
    window.visualViewport?.removeEventListener('resize', this.onViewportResize);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.clearViewerHudIdle();
    this.viewerHud?.closeBtn.removeEventListener('click', this.onCloseClick);
    this.viewerHud?.closeBtn.removeEventListener('pointerenter', this.onHudPointerEnter);
    this.viewerHud?.closeBtn.removeEventListener('pointerleave', this.onHudPointerLeave);
    this.viewerHud?.metaWrap.removeEventListener('pointerenter', this.onHudPointerEnter);
    this.viewerHud?.metaWrap.removeEventListener('pointerleave', this.onHudPointerLeave);

    for (const card of this.cards) {
      this.scene.remove(card.mesh);
      card.placeholderTex.dispose();
      this.disposeTextureWithBitmap(card.loadedTex);
      this.disposeTextureWithBitmap(card.pendingTex);
      card.mat.dispose();
    }
    this.cards.length = 0;
    this.cardMeshes.length = 0;
    this.meshToCard.clear();
    this.captionAtlasTex.dispose();
    this.sharedGeo.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  // ───────────────────────────── инициализация карточек ─────────────────────────────

  private initCards(items: readonly PhotoItem[] = PHOTOS_DATA): void {
    const gen = this.loadGeneration;
    const total = items.length;
    this.torusRows = total <= 5 ? 1 : clamp(Math.round(Math.sqrt(total / 3.0)), 2, 4);
    this.torusCols = Math.max(1, Math.ceil(total / this.torusRows));
    this.stage.dataset.mode = 'torus';
    this.stage.dataset.totalPhotos = String(total);
    this.stage.dataset.torusCols = String(this.torusCols);
    this.stage.dataset.torusRows = String(this.torusRows);
    const slotH = 64;
    const slotPadY = 10;
    const atlasH = slotH * Math.max(1, total);
    const halfTexel = 0.5 / atlasH;
    this.buildCaptionAtlas(items, slotH, slotPadY);

    items.forEach((item, index) => {
      const aspect = clamp(item.aspect ?? 0.8, 0.55, 1.85);
      const dims = computeCardDims(aspect);

      const placeholderCanvas = document.createElement('canvas');
      drawPlaceholderPhoto(placeholderCanvas, item, index, total, this.isDark, aspect, this.isMobile);
      const placeholderTex = new THREE.CanvasTexture(placeholderCanvas);
      placeholderTex.colorSpace = THREE.SRGBColorSpace;
      placeholderTex.generateMipmaps = true;
      placeholderTex.minFilter = THREE.LinearMipmapLinearFilter;
      placeholderTex.magFilter = THREE.LinearFilter;
      placeholderTex.anisotropy = this.anisotropy;

      const vTop = 1 - (index * slotH + slotPadY) / atlasH;
      const vBot = 1 - ((index + 1) * slotH - slotPadY) / atlasH;

      const uniforms: CardUniforms = {
        uMap: { value: placeholderTex },
        uCardSize: { value: new THREE.Vector2(dims.w, dims.h) },
        uCornerRadius: { value: 0.16 },
        uOpacity: { value: 1 },
        uTorusBend: { value: new THREE.Vector4(0, 3.6, 1.6, 0) },
        uWorldScale: { value: new THREE.Vector3(dims.w, dims.h, 1) },
        uVelLocal: { value: new THREE.Vector3() },
        uHoverUV: { value: new THREE.Vector2(0.5, 0.5) },
        uHoverStrength: { value: 0 },
        uCursorSpeed: { value: 0 },
        uMotionVec: { value: new THREE.Vector2() },
        uViewerDim: { value: 0 },
        uFocus: { value: 0 },
        uVortexGlow: { value: 0 },
        uSheen: { value: new THREE.Vector2() },
        uBackColor: { value: this.currentBackColor },
        uBackInk: { value: this.currentBackInk },
        uFrameColor: { value: this.currentFrameColor },
        uFrameRule: { value: this.currentFrameRule },
        uFrameInk: { value: this.currentFrameInk },
        uPhotoBounds: { value: new THREE.Vector4(0.06, 0.16, 0.94, 0.94) },
        uPhotoCrop: { value: new THREE.Vector4(0, 0, 1, 1) },
        uCaptionAtlas: { value: this.captionAtlasTex },
        uCaptionSlot: { value: new THREE.Vector2(vBot, vTop) },
        uCaptionHalfTexel: { value: halfTexel },
        uCaptionAspect: { value: this.captionAtlasAspect },
        uFramed: { value: 0 },
        uQuality: { value: this.isMobile ? 0 : 1 },
        uTime: { value: 0 },
      };

      const mat = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: CARD_VERTEX_SHADER,
        fragmentShader: CARD_FRAGMENT_SHADER,
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: true,
      });

      const mesh = new THREE.Mesh(this.sharedGeo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);

      // Свободное 3D-облако для Фазы 0 по всему объёму (включая центр, без выталкивания)
      const rnd = mulberry32((index + 1) * 7919);
      // Квазислучайная последовательность Halton(2, 3, 5) равномерно распределяет карточки по X, Y и глубине Z
      const halton = (idx: number, base: number): number => {
        let f = 1;
        let r = 0;
        let n = idx + 1;
        while (n > 0) {
          f /= base;
          r += f * (n % base);
          n = Math.floor(n / base);
        }
        return r;
      };
      const cloudX = (halton(index, 2) * 2 - 1) * 0.96 + (rnd() - 0.5) * 0.12;
      const cloudY = (halton(index, 3) * 2 - 1) * 0.88 + (rnd() - 0.5) * 0.12;
      const depth = THREE.MathUtils.lerp(-0.52, 0.1, halton(index, 5));
      const seed: HeroSeed = {
        cloudX: clamp(cloudX, -1.04, 1.04),
        cloudY: clamp(cloudY, -0.94, 0.94),
        depth,
        scaleJitter: 0.88 + rnd() * 0.24,
        driftFreq: 0.24 + rnd() * 0.26,
        driftPhase: rnd() * Math.PI * 2,
        driftAx: 0.18 + rnd() * 0.22,
        driftAy: 0.16 + rnd() * 0.2,
        rx: (rnd() - 0.5) * 0.34,
        ry: (rnd() - 0.5) * 0.42,
        rz: (rnd() - 0.5) * 0.28,
      };

      // Равномерное шахматное распределение всех фото по единому параметрическому тору (u, v) без шума
      const lane = index % this.torusRows;
      const posInLane = Math.floor(index / this.torusRows);
      const countInLane = Math.max(1, Math.ceil((total - lane) / this.torusRows));
      const torusU =
        (posInLane / countInLane) * Math.PI * 2 +
        (lane / this.torusRows) * ((Math.PI * 2) / countInLane) * 0.5;
      const torusVBase = (lane / this.torusRows) * Math.PI * 2;

      const card: PhotoCard = {
        index,
        item,
        mesh,
        mat,
        uniforms,
        placeholderCanvas,
        placeholderTex,
        loadedTex: null,
        pendingTex: null,
        pendingAspect: aspect,
        pendingBounds: new THREE.Vector4(0.06, 0.16, 0.94, 0.94),
        pendingCrop: new THREE.Vector4(0, 0, 1, 1),
        aspect,
        baseW: dims.w,
        baseH: dims.h,
        seed,
        torusU,
        torusVBase,
        cardOpacity: 1,
        hoverGlow: 0,
        pos: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        quat: new THREE.Quaternion(),
        scale: 1,
        hoverTarget: 0,
        hoverStrength: 0,
        hoverUV: new THREE.Vector2(0.5, 0.5),
        targetHoverUV: new THREE.Vector2(0.5, 0.5),
        cursorSpeed: 0,
        focusProgress: 0,
        focusVel: 0,
        viewerDim: 0,
      };

      this.cards.push(card);
      this.cardMeshes.push(mesh);
      this.meshToCard.set(mesh, card);

      if (item.src) {
        this.loadRealTexture(card, item.src);
      }
    });

    void document.fonts?.ready.then(() => {
      if (this.disposed || gen !== this.loadGeneration) return;
      this.drawCaptionAtlasContent(items, slotH, slotPadY);
      this.captionAtlasTex.needsUpdate = true;
      if (this.shaderCompiled) {
        this.renderer.initTexture(this.captionAtlasTex);
      }
      for (const card of this.cards) {
        if (!card.loadedTex && !card.pendingTex) {
          drawPlaceholderPhoto(
            card.placeholderCanvas,
            card.item,
            card.index,
            this.cards.length,
            this.isDark,
            card.aspect,
            this.isMobile
          );
          card.placeholderTex.needsUpdate = true;
        }
      }
    });
  }

  private buildCaptionAtlas(items: readonly PhotoItem[], slotH: number, slotPadY: number): void {
    const total = Math.max(1, items.length);
    const atlasW = this.isMobile ? 512 : 768;
    const atlasH = slotH * total;
    const innerH = Math.max(1, slotH - slotPadY * 2);
    this.captionAtlasCanvas.width = atlasW;
    this.captionAtlasCanvas.height = atlasH;
    this.captionAtlasAspect = atlasW / innerH;

    this.drawCaptionAtlasContent(items, slotH, slotPadY);

    this.captionAtlasTex.dispose();
    const tex = new THREE.CanvasTexture(this.captionAtlasCanvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    this.captionAtlasTex = tex;
  }

  private drawCaptionAtlasContent(items: readonly PhotoItem[], slotH: number, slotPadY: number): void {
    const canvas = this.captionAtlasCanvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const total = Math.max(1, items.length);
    const totalStr = String(total).padStart(2, '0');
    const innerH = Math.max(1, slotH - slotPadY * 2);
    const fontSize = Math.min(Math.max(13, Math.round(w * 0.027)), Math.floor(innerH * 0.62));

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.font = `400 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textBaseline = 'middle';

    items.forEach((item, index) => {
      const cy = index * slotH + slotH * 0.5;
      const idxStr = String(index + 1).padStart(2, '0');
      const leftLabel = (item.location || `№${idxStr} / ${totalStr}`).toUpperCase();
      const rightLabel = [item.camera, item.date].filter(Boolean).join(' · ').toUpperCase();

      ctx.textAlign = 'left';
      ctx.fillText(leftLabel, 2, cy, w * (rightLabel ? 0.44 : 0.98));

      if (rightLabel) {
        ctx.textAlign = 'right';
        ctx.fillText(rightLabel, w - 2, cy, w * 0.54);
      }
    });
  }

  private disposeTextureWithBitmap(tex: THREE.Texture | null): void {
    if (!tex) return;
    const src = tex.image as { close?: () => void } | null | undefined;
    if (src && typeof src.close === 'function') {
      try {
        src.close();
      } catch {
        /* ignore */
      }
    }
    tex.dispose();
  }

  private cancelBackgroundQueues(): void {
    if (this.uploadRafId) {
      cancelAnimationFrame(this.uploadRafId);
      this.uploadRafId = 0;
    }
    if (this.prewarmId) {
      if (this.prewarmUsedIdle && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(this.prewarmId);
      } else {
        window.clearTimeout(this.prewarmId);
      }
      this.prewarmId = 0;
      this.prewarmUsedIdle = false;
    }
    this.uploadQueue.length = 0;
  }

  private schedulePrewarm(): void {
    if (this.disposed || document.hidden || this.prewarmId || this.shaderCompiled) return;
    const run = (): void => {
      this.prewarmId = 0;
      this.prewarmUsedIdle = false;
      if (this.disposed || document.hidden) return;
      if (this.layoutPending) {
        this.layout();
      }
      this.scheduleUploadPump();
    };
    if (typeof window.requestIdleCallback === 'function') {
      this.prewarmUsedIdle = true;
      this.prewarmId = window.requestIdleCallback(run, { timeout: 350 });
    } else {
      this.prewarmUsedIdle = false;
      this.prewarmId = window.setTimeout(run, 90);
    }
  }

  private scheduleUploadPump(): void {
    if (this.disposed || document.hidden || this.uploadRafId) return;
    if (!this.shaderCompiled || this.uploadQueue.length > 0) {
      this.uploadRafId = requestAnimationFrame(this.flushUploadStep);
    }
  }

  private readonly flushUploadStep = (): void => {
    this.uploadRafId = 0;
    if (this.disposed || document.hidden) return;

    // Шаг 1 фонового прогрева: валидный размер канваса + компиляция шейдеров и атласа подписей до первого захода
    if (!this.shaderCompiled && this.cards.length > 0) {
      if (this.layoutPending) {
        this.layout();
      }
      try {
        this.renderer.initTexture(this.captionAtlasTex);
        this.renderer.compile(this.scene, this.camera);
        if (!this.running) {
          this.renderer.render(this.scene, this.camera);
        }
      } catch {
        /* прогрев шейдера не критичен */
      }
      this.shaderCompiled = true;
      if (this.uploadQueue.length > 0) {
        this.uploadRafId = requestAnimationFrame(this.flushUploadStep);
      }
      return;
    }

    // Шаг 2: строго по 1 текстуре за кадр заливаем в GPU через initTexture, чтобы не было просадок
    while (this.uploadQueue.length > 0) {
      const card = this.uploadQueue.shift();
      if (!card || !card.pendingTex || !this.cards.includes(card)) continue;

      const tex = card.pendingTex;
      card.pendingTex = null;
      this.renderer.initTexture(tex);

      card.aspect = card.pendingAspect;
      const dims = computeCardDims(card.aspect);
      card.baseW = dims.w;
      card.baseH = dims.h;
      card.uniforms.uCardSize.value.set(dims.w, dims.h);
      card.uniforms.uPhotoBounds.value.copy(card.pendingBounds);
      card.uniforms.uPhotoCrop.value.copy(card.pendingCrop);
      card.uniforms.uFramed.value = 1;

      this.disposeTextureWithBitmap(card.loadedTex);
      card.loadedTex = tex;
      card.uniforms.uMap.value = tex;

      card.placeholderTex.dispose();
      card.placeholderCanvas.width = 1;
      card.placeholderCanvas.height = 1;
      break;
    }

    if (this.uploadQueue.length > 0) {
      this.uploadRafId = requestAnimationFrame(this.flushUploadStep);
    }
  };

  private loadRealTexture(card: PhotoCard, src: string): void {
    const gen = this.loadGeneration;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      void this.prepareLoadedImage(card, img, gen);
    };
    img.src = src;
  }

  private async prepareLoadedImage(card: PhotoCard, img: HTMLImageElement, gen: number): Promise<void> {
    if (this.disposed || gen !== this.loadGeneration || !this.cards.includes(card)) return;
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;
    const srcRatio = iw / ih;
    const imgAspect = clamp(srcRatio, 0.55, 1.85);

    const frameW = imgAspect >= 1 ? 1 : imgAspect;
    const frameH = imgAspect >= 1 ? 1 / imgAspect : 1;
    const minSide = Math.min(frameW, frameH);
    const pad = minSide * 0.055;
    const footerH = minSide * 0.115;
    const totalW = frameW + pad * 2;
    const totalH = frameH + pad * 2 + footerH;
    const totalAspect = totalW / totalH;

    let cropX = 0;
    let cropY = 0;
    let cropW = 1;
    let cropH = 1;
    if (srcRatio > imgAspect + 0.01) {
      cropW = imgAspect / srcRatio;
      cropX = (1 - cropW) * 0.5;
    } else if (srcRatio < imgAspect - 0.01) {
      cropH = srcRatio / imgAspect;
      cropY = (1 - cropH) * 0.5;
    }

    let tex: THREE.Texture;
    if (typeof createImageBitmap === 'function') {
      let bitmap: ImageBitmap | null = null;
      const maxLongEdge = this.isMobile ? 768 : 1280;
      const maxSide = Math.max(iw, ih);
      if (maxSide > maxLongEdge) {
        const s = maxLongEdge / maxSide;
        try {
          bitmap = await createImageBitmap(img, {
            resizeWidth: Math.max(1, Math.round(iw * s)),
            resizeHeight: Math.max(1, Math.round(ih * s)),
            resizeQuality: 'high',
            imageOrientation: 'flipY',
          });
        } catch {
          bitmap = null;
        }
      }
      if (!bitmap) {
        try {
          bitmap = await createImageBitmap(img, { imageOrientation: 'flipY' });
        } catch {
          bitmap = null;
        }
      }
      if (this.disposed || gen !== this.loadGeneration || !this.cards.includes(card)) {
        bitmap?.close();
        return;
      }
      if (bitmap) {
        tex = new THREE.Texture(bitmap);
        // imageOrientation: 'flipY' уже перевернул строки на воркере под WebGL UV
        tex.flipY = false;
      } else {
        try {
          await img.decode();
        } catch {
          /* ignore */
        }
        if (this.disposed || gen !== this.loadGeneration || !this.cards.includes(card)) return;
        tex = new THREE.Texture(img);
        tex.flipY = true;
      }
    } else {
      try {
        await img.decode();
      } catch {
        /* ignore */
      }
      if (this.disposed || gen !== this.loadGeneration || !this.cards.includes(card)) return;
      tex = new THREE.Texture(img);
      tex.flipY = true;
    }

    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = this.anisotropy;
    tex.needsUpdate = true;

    this.disposeTextureWithBitmap(card.pendingTex);
    card.pendingTex = tex;
    card.pendingAspect = clamp(totalAspect, 0.55, 1.85);
    card.pendingBounds.set(
      pad / totalW,
      (pad + footerH) / totalH,
      1 - pad / totalW,
      1 - pad / totalH
    );
    card.pendingCrop.set(cropX, cropY, cropW, cropH);

    if (!this.uploadQueue.includes(card)) {
      this.uploadQueue.push(card);
    }
    this.scheduleUploadPump();
  }

  // ───────────────────────────── манифест кадров ─────────────────────────────

  /** Подтягивает `assets/photos/photos.json`; при 404/битом JSON/пустом массиве остаётся fallback. */
  private async loadManifest(): Promise<void> {
    let items: PhotoItem[] = [];
    try {
      const sep = PHOTOS_MANIFEST_URL.includes('?') ? '&' : '?';
      const res = await fetch(`${PHOTOS_MANIFEST_URL}${sep}t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      items = normalizePhotoManifest(await res.json());
    } catch {
      return;
    }
    if (this.disposed || items.length === 0) return;
    this.rebuildCards(items);
  }

  /** Пересобирает карточки под манифест: синхронные заглушки уже отрисованы, здесь — замена. */
  private rebuildCards(items: readonly PhotoItem[]): void {
    if (this.selectedIndex >= 0) this.closeViewer();
    this.hoveredIndex = -1;
    this.hoverDirty = false;
    this.loadGeneration++;
    this.cancelBackgroundQueues();

    for (const card of this.cards) {
      this.scene.remove(card.mesh);
      card.placeholderTex.dispose();
      this.disposeTextureWithBitmap(card.loadedTex);
      this.disposeTextureWithBitmap(card.pendingTex);
      card.mat.dispose();
    }
    this.cards.length = 0;
    this.cardMeshes.length = 0;
    this.meshToCard.clear();

    this.initCards(items);
    this.snapInitialized = false;
    this.shaderCompiled = false;
    this.layoutPending = true;

    if (this.running) {
      this.layout();
      this.readScrollProgress();
    } else if (this.viewW > 1 && this.viewH > 1) {
      this.computeGridMetrics(this.viewW, this.viewH);
      this.snapInitialPositions();
      this.layoutPending = false;
    }

    this.schedulePrewarm();
    this.syncHeroTitleDOM();
  }

  // ───────────────────────────── адаптивная раскладка ─────────────────────────────

  private readonly onViewportResize = (): void => {
    this.layoutPending = true;
    if (this.running) {
      this.layout();
      this.readScrollProgress();
    }
  };

  private layout(): void {
    this.layoutPending = false;
    this.lastHudCloseX = Number.NaN;
    this.lastHudCloseY = Number.NaN;
    this.lastHudMetaX = Number.NaN;
    this.lastHudMetaY = Number.NaN;
    const rect = this.stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    this.viewW = w;
    this.viewH = h;

    this.isMobile = detectMobileProfile();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
    this.renderer.setSize(w, h, false);
    const quality = this.isMobile ? 0 : 1;
    for (const card of this.cards) {
      card.uniforms.uQuality.value = quality;
    }

    const header = document.querySelector<HTMLElement>('.header');
    const hr = header?.getBoundingClientRect();
    const headerBottom = hr && hr.height > 0 ? Math.max(hr.bottom, hr.height + 16) : 62;
    this.topReservePx = clamp(headerBottom + 18, 62, h * 0.24);
    this.bottomReservePx = clamp(h * 0.055, 24, 52);

    const aspect = w / h;
    const fov = aspect < 0.85 ? 38 : 33;
    this.camera.fov = fov;
    this.camera.aspect = aspect;

    // Масштабируем мир так, чтобы карточки выглядели сбалансированно от 340px до 2560px+
    const refPx = clamp(Math.min(w, h * 1.15), 320, 1180);
    const targetWorldH = aspect < 0.85 ? 21 : 17.5;
    this.worldPerPx = targetWorldH / refPx;
    const visWorldH = h * this.worldPerPx;
    this.camDist = visWorldH / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));

    this.camera.position.set(0, 0, this.camDist);
    this.camera.near = Math.max(0.1, this.camDist * 0.04);
    this.camera.far = this.camDist * 6;
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();

    this.computeGridMetrics(w, h);
    this.snapInitialPositions();
  }

  private computeGridMetrics(w: number, h: number): void {
    const n = Math.max(1, this.cards.length);
    const padX = clamp(w * 0.055, 16, 72);
    const availW = Math.max(140, w - padX * 2);
    const availH = Math.max(140, h - this.topReservePx - this.bottomReservePx);

    let cols: number;
    if (w < 680) {
      cols = 2;
    } else if (w < 1120) {
      cols = 3;
    } else {
      cols = 4;
    }
    cols = clamp(Math.min(n, cols), 1, n);
    const rows = Math.ceil(n / cols);

    const availWW = availW * this.worldPerPx;
    const availHW = availH * this.worldPerPx;

    const gapX = 0.62;
    const gapY = 0.68;
    const unitW = BASE_CARD_LONG_EDGE + gapX;
    const unitH = BASE_CARD_LONG_EDGE + gapY;

    const totalBaseW = cols * unitW - gapX;
    const totalBaseH = rows * unitH - gapY;

    const sByWidth = (availWW * 0.94) / totalBaseW;
    const maxCardPx = clamp(Math.min(availW / cols, 310), 124, 295);
    const sByMaxPx = (maxCardPx * this.worldPerPx) / BASE_CARD_LONG_EDGE;
    const minCardPx = w < 680 ? 128 : 168;
    const sMinComfort = Math.min(sByWidth, (minCardPx * this.worldPerPx) / BASE_CARD_LONG_EDGE);
    const sFitHeight = (availHW * 0.92) / totalBaseH;

    const cardScale = Math.min(sByWidth, sByMaxPx, Math.max(sFitHeight, sMinComfort));
    const cellW = unitW * cardScale;
    const cellH = unitH * cardScale;
    const contentH = totalBaseH * cardScale;
    const overflowWorld = Math.max(0, contentH - availHW * 0.9);

    // Центрируем сетку в доступном окне между .header и нижним отступом
    const centerShiftY = -((this.topReservePx - this.bottomReservePx) * 0.5) * this.worldPerPx;
    const topAlignedStart = centerShiftY - (overflowWorld > 0 ? overflowWorld * 0.5 : 0);

    const slots: THREE.Vector2[] = [];
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const rowCols = Math.min(cols, n - r * cols);
      const sx = (c - (rowCols - 1) / 2) * cellW;
      const sy = topAlignedStart + ((rows - 1) / 2 - r) * cellH;
      slots.push(new THREE.Vector2(sx, sy));
    }

    this.grid = { cols, rows, cardScale, cellW, cellH, overflowWorld, slots };

    // Адаптируем высоту скролл-спейсера под 3 фазы: Hero (разлёт) → Torus (пончик) → Grid (сетка)
    const extraVh = Math.round((overflowWorld / Math.max(1, availHW)) * 105);
    const trackVh = clamp(395 + extraVh, 385, 550);
    this.track.style.setProperty('--photos-track-h', `${trackVh}dvh`);
  }

  private snapInitialized = false;
  private snapInitialPositions(): void {
    if (this.snapInitialized) return;
    this.snapInitialized = true;
    this.readScrollProgress();
    this.smoothT = this.rawScrollT;
    for (const card of this.cards) {
      const m = this.evaluateCardMorph(card, this.smoothT, 0);
      card.pos.copy(this.posTarget);
      card.prevPos.copy(this.posTarget);
      card.quat.copy(this.quatTarget);
      card.scale = m.scale;
      card.cardOpacity = m.opacity;
    }
  }

  // ───────────────────────────── цикл рендера ─────────────────────────────

  private syncLoop(): void {
    const shouldRun = this.visible && !this.disposed && !document.hidden;
    if (shouldRun && !this.running) {
      this.running = true;
      if (this.layoutPending) this.layout();
      this.readScrollProgress();
      this.lastFrameMs = 0;
      this.renderer.setAnimationLoop(this.frame);
    } else if (!shouldRun && this.running) {
      this.running = false;
      this.renderer.setAnimationLoop(null);
    }
  }

  private readScrollProgress(): void {
    const maxScroll = Math.max(1, this.panel.scrollHeight - this.panel.clientHeight);
    this.rawScrollT = clamp(this.panel.scrollTop / maxScroll, 0, 1);
  }

  private readonly onPanelScroll = (): void => {
    if (this.selectedIndex >= 0) return;
    this.readScrollProgress();
    if (this.touchActive || this.mouseClientX >= 0) this.hoverDirty = true;
  };

  /** Вес фазы 1 (собранный тор): 0 в Hero, 1 в Torus, 0 в Grid. */
  private getTorusPhaseWeight(t: number): number {
    const hasOverflow = this.grid.overflowWorld > 0.05;
    const wTorus = smootherstep(0.14, 0.34, t);
    const wGrid = smootherstep(hasOverflow ? 0.56 : 0.6, hasOverflow ? (this.isMobile ? 0.72 : 0.78) : 0.88, t);
    return wTorus * (1 - wGrid);
  }

  /** Прогресс морфа в ортогональную сетку (Фаза 2). */
  private getGridMorphProgress(t: number): number {
    const hasOverflow = this.grid.overflowWorld > 0.05;
    if (hasOverflow) {
      return smootherstep(0.56, this.isMobile ? 0.72 : 0.78, t);
    }
    return smootherstep(0.6, 0.88, t);
  }

  private syncHeroTitleDOM(): void {
    const gridW = this.getGridMorphProgress(this.smoothT);
    const torusW = this.getTorusPhaseWeight(this.smoothT);
    const nextMode = gridW >= 0.62 ? 'grid' : torusW >= 0.35 ? 'torus' : 'hero';
    if (this.stage.dataset.mode !== nextMode) {
      this.stage.dataset.mode = nextMode;
    }

    const el = this.heroTitle;
    if (!el) return;

    const nearPhotosTab = Math.abs(this.pageDelta) < 1.05;
    const heroFade = 1 - smootherstep(0.06, 0.25, this.smoothT);
    const tabFade = clamp(1 - Math.max(0, Math.abs(this.pageDelta) - 0.55) * 2.1, 0, 1);
    const viewerFade = this.selectedIndex >= 0 ? 0 : 1;
    const opacity = nearPhotosTab ? heroFade * tabFade * viewerFade : 0;

    if (opacity <= 0.004) {
      el.style.opacity = '0';
      el.style.visibility = 'hidden';
      return;
    }

    const liftPx = smootherstep(0.0, 0.26, this.smoothT) * -46;
    const shiftVw = this.pageDelta * 100;
    el.style.visibility = 'visible';
    el.style.opacity = opacity.toFixed(3);
    el.style.transform = `translate3d(${shiftVw.toFixed(3)}vw, ${liftPx.toFixed(1)}px, 0)`;
  }

  /**
   * 3-фазный морф по скроллу:
   *   Фаза 0 (Hero)  — лёгкий разлёт/орбитальный дрейф с чистым коридором по центру под заголовком;
   *   Фаза 1 (Torus) — плотный параметрический тор (пончик) с полоидальным потоком по Y (без авто-вращения оси u);
   *   Фаза 2 (Grid)  — ровная ортогональная сетка (поток по Y остановлен).
   * Ноль аллокаций в rAF.
   */
  private evaluateCardMorph(
    card: PhotoCard,
    t: number,
    _time: number
  ): {
    scale: number;
    torusBendWeight: number;
    torusR: number;
    torusTubeR: number;
    torusV: number;
    gridWeight: number;
    torusWeight: number;
    opacity: number;
  } {
    const n = Math.max(1, this.cards.length);
    const i = card.index;
    const amp = this.reducedMotion ? 0 : 1;
    const hasOverflow = this.grid.overflowWorld > 0.05;
    const at = amp > 0 ? this.audioTime : 0;

    // Небольшой стаггер по карточкам для живого перелёта (отключён при reduced-motion)
    const stagger = this.reducedMotion ? 0 : (i / n) * 0.055;
    const wTorus = smootherstep(0.14 + stagger * 0.5, 0.34 + stagger * 0.5, t);
    const gridStart = (hasOverflow ? 0.56 : 0.6) + stagger * 0.55;
    const gridFull = (hasOverflow ? (this.isMobile ? 0.72 : 0.78) : 0.88) + stagger * 0.55;
    const wGrid = smootherstep(gridStart, Math.min(0.97, gridFull), t);
    const torusPhaseW = wTorus * (1 - wGrid);
    const heroPhaseW = 1 - wTorus;

    const halfVisW = this.viewW * this.worldPerPx * 0.5;
    const halfVisH = this.viewH * this.worldPerPx * 0.5;
    const centerShiftY = -((this.topReservePx - this.bottomReservePx) * 0.5) * this.worldPerPx;
    const safeHalfH = Math.max(
      2.2,
      (this.viewH - this.topReservePx - this.bottomReservePx) * this.worldPerPx * 0.5
    );

    // ── Фаза 0: Свободное 3D-облако по всему объёму (включая центр для инверсии заголовка) ──
    const s = card.seed;
    const hz = s.depth * this.camDist;
    // Учитываем перспективный масштаб на глубине hz, чтобы облако равномерно заполняло весь объём экрана
    const depthSpan = (this.camDist - hz) / Math.max(1, this.camDist);
    const driftX = Math.sin(at * s.driftFreq + s.driftPhase) * s.driftAx * amp;
    const driftY = Math.cos(at * s.driftFreq * 0.83 + s.driftPhase * 1.3) * s.driftAy * amp;
    const driftZ = Math.sin(at * s.driftFreq * 0.6 + s.driftPhase * 0.7) * 0.25 * amp;
    const parallaxMul = THREE.MathUtils.lerp(0.35, 1.0, clamp((s.depth + 0.52) / 0.62, 0, 1));
    const hx = s.cloudX * halfVisW * depthSpan + driftX + this.smoothNX * 0.42 * parallaxMul * amp;
    const hy = centerShiftY + s.cloudY * safeHalfH * depthSpan + driftY + this.smoothNY * 0.28 * parallaxMul * amp;

    this.posHero.set(hx, hy, hz + driftZ);
    this.tmpEuler.set(
      s.rx + Math.sin(at * 0.38 + s.driftPhase) * 0.09 * amp - this.smoothNY * 0.05 * amp,
      s.ry + Math.cos(at * 0.34 + i) * 0.11 * amp + this.smoothNX * 0.05 * amp,
      s.rz + Math.sin(at * 0.28 + i * 0.7) * 0.07 * amp,
      'XYZ'
    );
    this.quatHero.setFromEuler(this.tmpEuler);
    const scaleHero =
      clamp(Math.min(halfVisW, halfVisH) * 0.108, 0.36, 0.62) *
      s.scaleJitter *
      (1 + card.hoverGlow * 0.1 * heroPhaseW);
    const heroAlpha = THREE.MathUtils.lerp(0.78, 1.0, clamp((s.depth + 0.52) / 0.62, 0, 1));

    // ── Фаза 1: Плотный параметрический тор (пончик) с двухосным изгибом (u, v) без шума ──
    const R =
      clamp(Math.min(halfVisW * 0.46, halfVisH * 0.56), 2.8, 5.4) +
      (this.smoothBass * 0.12 + this.bassKick * 0.08) * amp;
    const r = R * 0.44; // явное отверстие в центре (R - r = 0.56·R)

    const u = card.torusU + this.torusYawOffset;
    const v = card.torusVBase + this.poloidalPhase;
    const cosU = Math.cos(u);
    const sinU = Math.sin(u);
    const cosV = Math.cos(v);
    const sinV = Math.sin(v);

    // Строгая формула параметрического тора: radial = R + r*cos(v), x = radial*cos(u), z = radial*sin(u), y = r*sin(v)
    const radial = R + r * cosV;
    const localX = radial * cosU;
    const localZ = radial * sinU;
    const localY = r * sinV;

    // Живой наклон тора за курсором по X, Y и Z (гаснет в 0 при переходе в grid или reduced-motion)
    const cursorTiltX = -this.smoothNY * 0.22 * torusPhaseW * amp;
    const cursorTiltY = this.smoothNX * 0.16 * torusPhaseW * amp;
    const cursorTiltZ = -this.smoothNX * 0.15 * torusPhaseW * amp;
    const baseTiltX =
      THREE.MathUtils.degToRad(28) +
      (this.torusPitchOffset + this.torusScrollTiltX) * torusPhaseW +
      cursorTiltX;
    const baseTiltZ = THREE.MathUtils.degToRad(-5.5) + cursorTiltZ;
    this.tmpEuler.set(baseTiltX, cursorTiltY, baseTiltZ, 'XYZ');
    this.torusAxisQuat.setFromEuler(this.tmpEuler);

    this.posTorus.set(localX, localY, localZ);
    this.posTorus.applyQuaternion(this.torusAxisQuat);
    this.posTorus.y += centerShiftY;
    this.posTorus.z -= R * 0.28;
    if (card.hoverGlow > 0.001) {
      this.posTorus.z += card.hoverGlow * 0.36 * torusPhaseW;
    }

    // Ортонормированный базис поверхности тора (правая тройка: X = касательная u, Y = поток v, Z = внешняя нормаль)
    this.tmpBasisX.set(sinU, 0, -cosU);
    this.tmpBasisY.set(-sinV * cosU, cosV, -sinV * sinU);
    this.tmpBasisZ.set(cosV * cosU, sinV, cosV * sinU);
    this.torusBasisMat.makeBasis(this.tmpBasisX, this.tmpBasisY, this.tmpBasisZ);
    this.cardTorusLocalQuat.setFromRotationMatrix(this.torusBasisMat);
    this.quatTorus.multiplyQuaternions(this.torusAxisQuat, this.cardTorusLocalQuat);
    if (card.hoverGlow > 0.001 && torusPhaseW > 0.05) {
      this.quatFaceCam.identity();
      this.quatTorus.slerp(this.quatFaceCam, card.hoverGlow * 0.32 * torusPhaseW);
    }

    // Плотное покрытие силуэта тора + мягкая интерполяция scale и opacity при проходе через внутреннее горло
    const outer01 = (cosV + 1) * 0.5; // 0 в горле (v = π), 1 на внешней дуге (v = 0)
    const outerSlotArc = (Math.PI * 2 * (R + r)) / Math.max(this.torusCols, 4);
    const tubeSlotArc = (Math.PI * 2 * r) / Math.max(this.torusRows, 2);
    const baseTorusScale = clamp((Math.min(outerSlotArc, tubeSlotArc) * 0.8) / BASE_CARD_LONG_EDGE, 0.4, 0.7);
    const throatScale = THREE.MathUtils.lerp(0.62, 1.0, outer01);
    const scaleTorus = baseTorusScale * throatScale * (1 + card.hoverGlow * 0.1 * torusPhaseW);

    const baseTorusAlpha = THREE.MathUtils.lerp(0.66, 1.0, Math.pow(outer01, 0.68));
    const targetTorusAlpha = THREE.MathUtils.lerp(baseTorusAlpha, 1.0, card.hoverGlow);

    // ── Фаза 2: Ровная ортогональная сетка (вертикальный поток по Y остановлен, изгиб выпрямлен в 0) ──
    const slot = this.grid.slots[i];
    const gridPanT = hasOverflow ? smootherstep(this.isMobile ? 0.74 : 0.8, 0.995, t) : 0;
    const gridScrollY = gridPanT * this.grid.overflowWorld;

    const gridAudio = (this.smoothBass * 0.45 + this.bassKick * 0.25) * amp;
    const hoverLiftZ =
      card.hoverStrength * 0.55 * this.grid.cardScale +
      gridAudio * 0.06 * this.grid.cardScale;
    this.posGrid.set(slot?.x ?? 0, (slot?.y ?? 0) + gridScrollY, hoverLiftZ);

    const hoverTiltX = -(card.hoverUV.y - 0.5) * 0.14 * card.hoverStrength;
    const hoverTiltY = (card.hoverUV.x - 0.5) * 0.14 * card.hoverStrength;
    this.tmpEuler.set(
      -this.smoothNY * GRID_MICRO_TILT * amp + hoverTiltX,
      this.smoothNX * GRID_MICRO_TILT * amp + hoverTiltY,
      0,
      'XYZ'
    );
    this.quatGrid.setFromEuler(this.tmpEuler);
    const scaleGrid = this.grid.cardScale * (1 + card.hoverStrength * 0.03);

    // ── Плавная композиция 3 фаз: Hero → Torus → Grid через Quaternion.slerp ──
    this.posTarget.lerpVectors(this.posHero, this.posTorus, wTorus);
    this.quatTarget.slerpQuaternions(this.quatHero, this.quatTorus, wTorus);
    let scale = THREE.MathUtils.lerp(scaleHero, scaleTorus, wTorus);
    let opacity = THREE.MathUtils.lerp(heroAlpha, targetTorusAlpha, wTorus);

    this.posTarget.lerp(this.posGrid, wGrid);
    this.quatTarget.slerp(this.quatGrid, wGrid);
    scale = THREE.MathUtils.lerp(scale, scaleGrid, wGrid);
    opacity = THREE.MathUtils.lerp(opacity, 1, wGrid);

    this.morphOut.scale = scale;
    // Двухосный изгиб активен строго на фазе тора и плавно обнуляется в Hero и при переходе в Grid
    this.morphOut.torusBendWeight = torusPhaseW;
    this.morphOut.torusR = R;
    this.morphOut.torusTubeR = r;
    this.morphOut.torusV = v;
    this.morphOut.gridWeight = wGrid;
    this.morphOut.torusWeight = torusPhaseW;
    this.morphOut.opacity = opacity;
    return this.morphOut;
  }

  private readonly frame = (nowMs: number): void => {
    if (this.disposed) return;
    const dt = this.lastFrameMs === 0 ? 0.016 : clamp((nowMs - this.lastFrameMs) / 1000, 0.001, 0.05);
    this.lastFrameMs = nowMs;
    this.time += dt;

    // Сглаживание аудио-полос и выделение удара бочки
    const prevBass = this.smoothBass;
    this.smoothBass = damp(this.smoothBass, this.rawBass, 9, dt);
    this.smoothMid = damp(this.smoothMid, this.rawMid, 8, dt);
    this.smoothHigh = damp(this.smoothHigh, this.rawHigh, 9, dt);

    const kickDelta = Math.max(0, this.rawBass - prevBass) * 2.6;
    const kickTarget = clamp(Math.max(kickDelta, this.rawPulse * 0.6), 0, 1);
    this.bassKick = damp(this.bassKick, kickTarget, 9.5, dt);

    // Мягкое «дыхание» темпа под музыку без дёрганья фазы
    this.audioTime += dt * (1 + this.smoothBass * 0.75 + this.smoothMid * 0.35);

    // Демпфированный прогресс скролла (при prefers-reduced-motion — мгновенный переход)
    const prevT = this.smoothT;
    this.smoothT = this.reducedMotion ? this.rawScrollT : damp(this.smoothT, this.rawScrollT, 8.5, dt);
    const scrollDelta = this.smoothT - prevT;
    const instantSpeed = Math.abs(scrollDelta) / dt;
    this.scrollSpeed = this.reducedMotion ? 0 : damp(this.scrollSpeed, instantSpeed, 10, dt);

    const gridMorphNow = this.getGridMorphProgress(this.smoothT);
    const torusPhaseNow = this.getTorusPhaseWeight(this.smoothT);
    const viewerOpen = this.selectedIndex >= 0;

    // Полоидальный поток по Y вдоль замкнутого тора: активен в фазе тора, плавно останавливается в grid / при reduced-motion / при лайтбоксе
    const poloidalTarget =
      !this.reducedMotion && !viewerOpen ? torusPhaseNow : 0;
    this.poloidalSpeed = this.reducedMotion
      ? 0
      : damp(this.poloidalSpeed, poloidalTarget, poloidalTarget > 0.05 ? 5.5 : 7.5, dt);
    if (this.poloidalSpeed < 0.0006 && poloidalTarget < 0.001) this.poloidalSpeed = 0;
    if (this.poloidalSpeed > 0) {
      this.poloidalPhase += dt * (0.48 + this.smoothBass * 0.16) * this.poloidalSpeed;
    }

    // Постоянное мягкое вращение тора вокруг оси Y на фазе тора (плавно гаснет до 0 в grid / viewer / reduced-motion)
    const autoSpinTarget =
      !this.reducedMotion && !viewerOpen && !this.isDraggingTorus ? torusPhaseNow : 0;
    this.torusAutoSpinY = this.reducedMotion
      ? 0
      : damp(this.torusAutoSpinY, autoSpinTarget, autoSpinTarget > 0.05 ? 4.8 : 7.5, dt);
    if (this.torusAutoSpinY < 0.0005 && autoSpinTarget < 0.001) this.torusAutoSpinY = 0;
    if (this.torusAutoSpinY > 0) {
      this.torusYawOffset += dt * (0.34 + this.smoothBass * 0.1) * this.torusAutoSpinY;
    }

    // Вращение/перекат тора по оси X от пролистывания (с плавным затуханием инерции и обнулением в grid)
    if (this.reducedMotion || viewerOpen) {
      this.torusScrollTiltX = 0;
      this.torusScrollTiltXVel = 0;
    } else {
      if (Math.abs(scrollDelta) > 1e-6 && torusPhaseNow > 0.02) {
        const impulse = clamp(scrollDelta * 16.0 * torusPhaseNow, -2.0, 2.0);
        this.torusScrollTiltXVel = clamp(this.torusScrollTiltXVel + impulse, -4.5, 4.5);
        this.poloidalPhase += scrollDelta * 9.0 * torusPhaseNow;
      }
      this.torusScrollTiltX = clamp(this.torusScrollTiltX + this.torusScrollTiltXVel * dt, -0.78, 0.78);
      this.torusScrollTiltXVel *= Math.exp(-3.4 * dt);
      const returnRate = torusPhaseNow < 0.15 ? 8.5 : 1.9;
      this.torusScrollTiltX = damp(this.torusScrollTiltX, 0, returnRate, dt);
      if (Math.abs(this.torusScrollTiltX) < 0.0005 && Math.abs(this.torusScrollTiltXVel) < 0.001) {
        this.torusScrollTiltX = 0;
        this.torusScrollTiltXVel = 0;
      }
    }

    // Инерция ручного драга тора мышкой/тачем
    if (!this.isDraggingTorus) {
      if (Math.abs(this.torusYawVel) > 1e-4) {
        this.torusYawOffset += this.torusYawVel * dt;
        this.torusYawVel *= Math.exp(-4.2 * dt);
        if (Math.abs(this.torusYawVel) < 1e-4) this.torusYawVel = 0;
      }
      if (Math.abs(this.torusPitchVel) > 1e-4) {
        this.torusPitchOffset = clamp(this.torusPitchOffset + this.torusPitchVel * dt, -0.5, 0.5);
        this.torusPitchVel *= Math.exp(-5.0 * dt);
        if (Math.abs(this.torusPitchVel) < 1e-4) this.torusPitchVel = 0;
      }
    }

    this.syncHeroTitleDOM();

    // Плавная интерполяция цветов рамки, подписи и подложки при смене темы без перерисовки Canvas2D
    const themeAlpha = 1 - Math.exp(-11 * dt);
    this.currentBackColor.lerp(this.targetBackColor, themeAlpha);
    this.currentBackInk.lerp(this.targetBackInk, themeAlpha);
    this.currentFrameColor.lerp(this.targetFrameColor, themeAlpha);
    this.currentFrameRule.lerp(this.targetFrameRule, themeAlpha);
    this.currentFrameInk.lerp(this.targetFrameInk, themeAlpha);

    // Параллакс: мышь (ПК), активный палец (тач) или гироскоп (телефоны и планшеты)
    const useGyro = !this.touchActive && performance.now() - this.gyroAt < 1500;
    const tx = useGyro ? this.gyroX : this.pointerNX;
    const ty = useGyro ? this.gyroY : this.pointerNY;
    this.smoothNX = damp(this.smoothNX, tx, 5, dt);
    this.smoothNY = damp(this.smoothNY, ty, 5, dt);
    this.pointerSpeedNorm = damp(this.pointerSpeedNorm, 0, 9, dt);

    if (this.hoverDirty) {
      const minInterval = this.isMobile || this.touchActive ? 32 : 0;
      if (nowMs - this.lastHoverRaycastMs >= minInterval) {
        this.lastHoverRaycastMs = nowMs;
        this.updateHoverRaycast();
      }
    }

    const torusInteractive = !viewerOpen && torusPhaseNow >= 0.25 && gridMorphNow < 0.72;
    let activeViewerCard: PhotoCard | null = null;

    for (const card of this.cards) {
      const morph = this.evaluateCardMorph(card, this.smoothT, this.time);
      const isSelected = card.index === this.selectedIndex;

      // Пружина подлёта выбранного листа к камере (при prefers-reduced-motion — мгновенно)
      const focusTarget = isSelected ? 1 : 0;
      if (this.reducedMotion) {
        card.focusProgress = focusTarget;
        card.focusVel = 0;
      } else {
        const kSpring = isSelected ? 86 : 74;
        const cSpring = 2 * Math.sqrt(kSpring) * 0.86;
        card.focusVel += ((focusTarget - card.focusProgress) * kSpring - card.focusVel * cSpring) * dt;
        card.focusProgress = clamp(card.focusProgress + card.focusVel * dt, 0, 1.06);
        if (Math.abs(focusTarget - card.focusProgress) < 0.0006 && Math.abs(card.focusVel) < 0.002) {
          card.focusProgress = focusTarget;
          card.focusVel = 0;
        }
      }

      let finalScale = morph.scale;
      let finalTorusBendWeight = morph.torusBendWeight;

      if (card.focusProgress > 0.0005) {
        // Позиция просмотра в центре экрана с запасом под крестик × и нижнюю подпись Shot on ...
        const padW = clamp(this.viewW * 0.14, 36, 150);
        const topPad = clamp(this.viewH * 0.09, 44, 86);
        const botPad = clamp(this.viewH * 0.16, 88, 140);
        const fitPxW = Math.max(140, this.viewW - padW * 2);
        const fitPxH = Math.max(140, this.viewH - topPad - botPad);

        const viewerZ = this.camDist * 0.36;
        const depthRatio = (this.camDist - viewerZ) / this.camDist;
        const wppAtViewer = this.worldPerPx * depthRatio;

        const maxWorldW = fitPxW * wppAtViewer;
        const maxWorldH = fitPxH * wppAtViewer;
        const viewerScale = Math.min(maxWorldW / card.baseW, maxWorldH / card.baseH);
        const centerOffsetY = ((botPad - topPad) * 0.5) * wppAtViewer;

        this.posViewer.set(0, centerOffsetY, viewerZ);
        this.tmpEuler.set(
          -this.smoothNY * VIEWER_TILT_MAX,
          this.smoothNX * VIEWER_TILT_MAX,
          0,
          'XYZ'
        );
        this.quatViewer.setFromEuler(this.tmpEuler);

        const f = clamp(card.focusProgress, 0, 1);
        this.posTarget.lerp(this.posViewer, f);
        this.quatTarget.slerp(this.quatViewer, f);
        finalScale = THREE.MathUtils.lerp(finalScale, viewerScale, card.focusProgress);
        finalTorusBendWeight *= 1 - f;
      }

      // Сглаживание позиции (мгновенное при prefers-reduced-motion) и расчёт скорости для сгиба/motion-blur
      card.prevPos.copy(card.pos);
      if (this.reducedMotion) {
        card.pos.copy(this.posTarget);
        card.quat.copy(this.quatTarget);
        card.scale = finalScale;
      } else {
        const follow = 1 - Math.exp(-18 * dt);
        card.pos.lerp(this.posTarget, follow);
        card.quat.slerp(this.quatTarget, follow);
        card.scale = damp(card.scale, finalScale, 18, dt);
      }

      this.tmpVec.copy(card.pos).sub(card.prevPos).divideScalar(dt);
      this.invQuat.copy(card.quat).invert();
      this.tmpVec.applyQuaternion(this.invQuat);

      const worldCardW = Math.max(0.1, card.baseW * card.scale);
      const worldCardH = Math.max(0.1, card.baseH * card.scale);

      const flightWeight = (1 - morph.gridWeight) * (1 - clamp(card.focusProgress, 0, 1));
      const kickDir = card.index % 2 === 0 ? 1 : -1;
      const scrollActivity = this.reducedMotion ? 0 : clamp((this.scrollSpeed - 0.015) * 4.5, 0, 1);
      const focusFlight = !this.reducedMotion && Math.abs(card.focusVel) > 0.03 ? 1 : 0;
      const motionGate = Math.max(scrollActivity, focusFlight);
      const kickPrism =
        scrollActivity > 0.05 && this.bassKick > 0.25
          ? this.bassKick * 0.0035 * flightWeight * scrollActivity * kickDir
          : 0;

      const uvVx = clamp(((this.tmpVec.x / worldCardW) * 0.022 + kickPrism) * motionGate, -0.028, 0.028);
      const uvVy = clamp((this.tmpVec.y / worldCardH) * 0.022 * motionGate, -0.028, 0.028);
      const uvSpeed = Math.hypot(uvVx, uvVy);
      if (uvSpeed < 0.0014) {
        card.uniforms.uMotionVec.value.set(0, 0);
      } else {
        card.uniforms.uMotionVec.value.set(uvVx, uvVy);
      }

      const audioFlexZ = this.reducedMotion ? 0 : (this.bassKick * 0.28 + this.smoothBass * 0.12) * flightWeight * kickDir;
      card.uniforms.uVelLocal.value.set(
        clamp(this.tmpVec.x * 0.035, -1.2, 1.2),
        clamp(this.tmpVec.y * 0.035, -1.2, 1.2),
        clamp(this.tmpVec.z * 0.035 + (this.rawScrollT - this.smoothT) * 2.0 + audioFlexZ, -1.4, 1.4)
      );

      // Реакция бумаги на курсор и мягкая подсветка на фазе тора
      const allowHover = !viewerOpen || isSelected;
      const isHovered = allowHover && this.hoveredIndex === card.index;
      const hTarget = isHovered ? 1 : 0;
      card.hoverStrength = this.reducedMotion ? hTarget : damp(card.hoverStrength, hTarget, hTarget > 0 ? 14 : 7, dt);
      card.hoverUV.lerp(card.targetHoverUV, this.reducedMotion ? 1 : 1 - Math.exp(-16 * dt));
      card.cursorSpeed = this.reducedMotion ? 0 : damp(card.cursorSpeed, hTarget > 0 ? this.pointerSpeedNorm : 0, 10, dt);

      const glowTarget = torusInteractive && isHovered ? 1 : 0;
      card.hoverGlow = this.reducedMotion ? glowTarget : damp(card.hoverGlow, glowTarget, glowTarget > 0 ? 12 : 8, dt);

      const alphaTarget = card.focusProgress > 0.02 ? 1 : morph.opacity;
      card.cardOpacity = this.reducedMotion ? alphaTarget : damp(card.cardOpacity, alphaTarget, 12, dt);

      const dimTarget = viewerOpen && !isSelected ? 1 : 0;
      card.viewerDim = this.reducedMotion ? dimTarget : damp(card.viewerDim, dimTarget, 9, dt);

      card.uniforms.uOpacity.value = card.cardOpacity;
      card.uniforms.uVortexGlow.value = card.hoverGlow;
      card.uniforms.uTorusBend.value.set(
        finalTorusBendWeight,
        morph.torusR,
        morph.torusTubeR,
        morph.torusV
      );
      card.uniforms.uWorldScale.value.set(worldCardW, worldCardH, card.scale);
      card.uniforms.uHoverUV.value.copy(card.hoverUV);
      card.uniforms.uHoverStrength.value = card.hoverStrength;
      card.uniforms.uCursorSpeed.value = card.cursorSpeed;
      card.uniforms.uViewerDim.value = card.viewerDim;
      card.uniforms.uFocus.value = clamp(card.focusProgress, 0, 1);
      card.uniforms.uSheen.value.set(this.smoothNX, this.smoothNY);
      card.uniforms.uTime.value = this.time;

      card.mesh.position.copy(card.pos);
      card.mesh.quaternion.copy(card.quat);
      card.mesh.scale.set(worldCardW, worldCardH, card.scale);

      // Без depthWrite-артефактов: непрозрачные карточки пишут depth (order 1), полупрозрачные в горле тора — без depthWrite (order 2)
      const isTranslucent = card.cardOpacity < 0.96 && card.focusProgress <= 0.02;
      card.mat.depthWrite = !isTranslucent;
      card.mesh.renderOrder = card.focusProgress > 0.02 ? 10 : isTranslucent ? 2 : 1;
      card.mat.depthTest = card.focusProgress <= 0.5;
      card.mesh.updateMatrixWorld(true);

      if (isSelected || (activeViewerCard === null && card.focusProgress > 0.15)) {
        activeViewerCard = card;
      }
    }

    this.updateViewerHUDPosition(activeViewerCard);
    this.updateCursor();
    this.renderer.render(this.scene, this.camera);
  };

  /** Проецирует углы открытого 3D-листа в экранные координаты для крестика × и плашки Shot on ... */
  private updateViewerHUDPosition(card: PhotoCard | null): void {
    const hud = this.viewerHud;
    if (!hud) return;
    if (!card || this.selectedIndex < 0) return;

    // Верхний правый угол открытого 3D-листа (PlaneGeometry 1×1 масштабирована через mesh.scale)
    this.tmpVec.set(0.5, 0.5, 0).applyMatrix4(card.mesh.matrixWorld).project(this.camera);
    const topRightX = (this.tmpVec.x * 0.5 + 0.5) * this.viewW;
    const topRightY = (-this.tmpVec.y * 0.5 + 0.5) * this.viewH;

    // Середина нижнего края открытого 3D-листа
    this.tmpVec2.set(0, -0.5, 0).applyMatrix4(card.mesh.matrixWorld).project(this.camera);
    const bottomCenterX = (this.tmpVec2.x * 0.5 + 0.5) * this.viewW;
    const bottomCenterY = (-this.tmpVec2.y * 0.5 + 0.5) * this.viewH;

    const closeX = clamp(topRightX + 14, 24, this.viewW - 26);
    const closeY = clamp(topRightY - 14, 22, this.viewH - 64);
    if (
      !Number.isFinite(this.lastHudCloseX) ||
      !Number.isFinite(this.lastHudCloseY) ||
      Math.abs(closeX - this.lastHudCloseX) >= 0.15 ||
      Math.abs(closeY - this.lastHudCloseY) >= 0.15
    ) {
      this.lastHudCloseX = closeX;
      this.lastHudCloseY = closeY;
      hud.closeBtn.style.transform = `translate3d(${closeX.toFixed(1)}px, ${closeY.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }

    const metaX = clamp(bottomCenterX, 120, this.viewW - 120);
    const metaY = clamp(bottomCenterY + 18, 60, this.viewH - 28);
    if (
      !Number.isFinite(this.lastHudMetaX) ||
      !Number.isFinite(this.lastHudMetaY) ||
      Math.abs(metaX - this.lastHudMetaX) >= 0.15 ||
      Math.abs(metaY - this.lastHudMetaY) >= 0.15
    ) {
      this.lastHudMetaX = metaX;
      this.lastHudMetaY = metaY;
      hud.metaWrap.style.transform = `translate3d(${metaX.toFixed(1)}px, ${metaY.toFixed(1)}px, 0) translate(-50%, 0)`;
    }
  }

  private updateCursor(): void {
    const inTorus = this.getTorusPhaseWeight(this.smoothT) >= 0.35;
    let next = '';
    if (this.selectedIndex >= 0) {
      next = this.hoveredIndex === this.selectedIndex ? 'default' : 'zoom-out';
    } else if (this.isDraggingTorus) {
      next = 'grabbing';
    } else if (this.hoveredIndex >= 0) {
      next = 'pointer';
    } else if (inTorus) {
      next = 'grab';
    }
    if (next !== this.cursor) {
      this.cursor = next;
      this.canvas.style.cursor = next;
    }
  }

  // ───────────────────────────── пикинг и ввод ─────────────────────────────

  private pickCard(clientX: number, clientY: number): { index: number; uv: THREE.Vector2 | null } {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      this.pickOut.index = -1;
      this.pickOut.uv = null;
      return this.pickOut;
    }

    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);
    this.rayHits.length = 0;

    if (this.selectedIndex >= 0) {
      const selected = this.cards[this.selectedIndex];
      if (!selected) {
        this.pickOut.index = -1;
        this.pickOut.uv = null;
        return this.pickOut;
      }
      this.raycaster.intersectObject(selected.mesh, false, this.rayHits);
      const hit = this.rayHits[0];
      this.pickOut.index = hit ? selected.index : -1;
      this.pickOut.uv = hit?.uv ?? null;
      return this.pickOut;
    }

    this.raycaster.intersectObjects(this.cardMeshes, false, this.rayHits);
    const hit = this.rayHits[0];
    if (!hit) {
      this.pickOut.index = -1;
      this.pickOut.uv = null;
      return this.pickOut;
    }

    const card = this.meshToCard.get(hit.object);
    this.pickOut.index = card ? card.index : -1;
    this.pickOut.uv = card ? (hit.uv ?? null) : null;
    return this.pickOut;
  }

  private updateHoverRaycast(): void {
    this.hoverDirty = false;
    if (this.mouseClientX < 0) {
      this.hoveredIndex = -1;
      return;
    }
    const res = this.pickCard(this.mouseClientX, this.mouseClientY);
    this.hoveredIndex = res.index;
    if (res.index >= 0 && res.uv) {
      this.cards[res.index]?.targetHoverUV.copy(res.uv);
    }
  }

  private openViewer(index: number): void {
    const card = this.cards[index];
    if (!card) return;
    this.selectedIndex = index;
    this.lastHudCloseX = Number.NaN;
    this.lastHudCloseY = Number.NaN;
    this.lastHudMetaX = Number.NaN;
    this.lastHudMetaY = Number.NaN;
    this.panel.classList.add('is-viewer-locked');

    if (this.viewerHud) {
      const { item } = card;
      const metaParts = [
        item.camera ? `Shot on ${item.camera}` : '',
        item.date,
        item.location,
      ].filter((part) => part.length > 0);
      this.viewerHud.metaLine.textContent = metaParts.join(' · ');
      const note = item.note?.trim() ?? '';
      this.viewerHud.metaNote.textContent = note;
      this.viewerHud.metaNote.hidden = note.length === 0;
      card.mesh.updateMatrixWorld(true);
      this.camera.updateMatrixWorld();
      this.updateViewerHUDPosition(card);
      this.viewerHud.root.classList.add('is-open');
      this.hudHovering = false;
      this.wakeViewerHud();
    }

    this.onViewerChange?.(true);
  }

  private wakeViewerHud(): void {
    const hud = this.viewerHud;
    if (!hud || this.selectedIndex < 0) return;
    hud.root.classList.remove('is-idle');
    window.clearTimeout(this.hudIdleTimer);
    this.hudIdleTimer = 0;
    if (!this.hudHovering) {
      this.hudIdleTimer = window.setTimeout(() => {
        this.hudIdleTimer = 0;
        if (!this.disposed && this.selectedIndex >= 0 && !this.hudHovering) {
          this.viewerHud?.root.classList.add('is-idle');
        }
      }, 2400);
    }
  }

  private clearViewerHudIdle(): void {
    window.clearTimeout(this.hudIdleTimer);
    this.hudIdleTimer = 0;
    this.hudHovering = false;
    this.viewerHud?.root.classList.remove('is-idle');
  }

  private readonly onHudPointerEnter = (): void => {
    this.hudHovering = true;
    this.wakeViewerHud();
  };

  private readonly onHudPointerLeave = (): void => {
    this.hudHovering = false;
    this.wakeViewerHud();
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (this.selectedIndex >= 0) this.wakeViewerHud();
    this.downPointerId = e.pointerId;
    this.downClientX = e.clientX;
    this.downClientY = e.clientY;
    this.dragLastClientX = e.clientX;
    this.dragLastClientY = e.clientY;
    this.dragLastMs = performance.now();
    this.isDraggingTorus = false;
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    if (this.lastMouseClientX >= 0) {
      const distPx = Math.hypot(e.clientX - this.lastMouseClientX, e.clientY - this.lastMouseClientY);
      this.pointerSpeedNorm = clamp(this.pointerSpeedNorm + distPx * 0.025, 0, 1.3);
    }
    this.lastMouseClientX = e.clientX;
    this.lastMouseClientY = e.clientY;
    this.mouseClientX = e.clientX;
    this.mouseClientY = e.clientY;

    // Ручной драг 3D-тора мышкой (горизонтальный + мягкий наклон) с инерцией камеры
    if (
      this.downPointerId === e.pointerId &&
      this.selectedIndex < 0 &&
      this.getTorusPhaseWeight(this.smoothT) >= 0.25
    ) {
      const totalMoved = Math.hypot(e.clientX - this.downClientX, e.clientY - this.downClientY);
      if (this.isDraggingTorus || totalMoved > 6) {
        this.isDraggingTorus = true;
        const now = performance.now();
        const dtSec = Math.max(0.004, (now - this.dragLastMs) / 1000);
        const dx = e.clientX - this.dragLastClientX;
        const dy = e.clientY - this.dragLastClientY;
        // Передняя сторона тора (u = π/2) имеет ∂x/∂u < 0, поэтому минус даёт естественное вращение за рукой
        const dYaw = -dx * 0.0062;
        const dPitch = dy * 0.0038;
        this.torusYawOffset += dYaw;
        this.torusYawVel = clamp(dYaw / dtSec, -7.5, 7.5);
        this.torusPitchOffset = clamp(this.torusPitchOffset + dPitch, -0.5, 0.5);
        this.torusPitchVel = clamp(dPitch / dtSec, -3.5, 3.5);
        this.dragLastClientX = e.clientX;
        this.dragLastClientY = e.clientY;
        this.dragLastMs = now;
        this.hoveredIndex = -1;
        return;
      }
    }

    this.hoverDirty = true;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.downPointerId) return;
    const wasDragging = this.isDraggingTorus;
    this.downPointerId = -1;
    this.isDraggingTorus = false;

    const moved = Math.hypot(e.clientX - this.downClientX, e.clientY - this.downClientY);
    const slop = e.pointerType === 'mouse' ? 7 : 13;
    if (wasDragging || moved > slop) return;

    const hit = this.pickCard(e.clientX, e.clientY);

    if (this.selectedIndex >= 0) {
      // Клик мимо открытого 3D-листа закрывает просмотр
      if (hit.index !== this.selectedIndex) {
        this.closeViewer();
      }
      return;
    }

    // Прямой клик по любой фотокарточке (внешняя/внутренняя сторона тора или сетка) сразу открывает просмотр
    if (hit.index >= 0) {
      this.openViewer(hit.index);
    }
  };

  private readonly onPointerEnter = (_e: PointerEvent): void => {
    // Поток тора зависит от фазы морфа и reduced-motion, без резких рывков при входе курсора
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    if (e.pointerId === this.downPointerId) {
      this.downPointerId = -1;
      this.isDraggingTorus = false;
    }
  };

  private readonly onWindowBlur = (): void => {
    this.downPointerId = -1;
    this.isDraggingTorus = false;
    this.touchActive = false;
    this.hoverDirty = false;
    this.hoveredIndex = -1;
    this.mouseClientX = -1;
    this.mouseClientY = -1;
    this.lastMouseClientX = -1;
    this.lastMouseClientY = -1;
  };

  private readonly onCanvasKeyDown = (e: KeyboardEvent): void => {
    if (this.selectedIndex >= 0) return;
    if (this.getTorusPhaseWeight(this.smoothT) < 0.25) return;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      e.preventDefault();
      e.stopPropagation();
      this.torusYawVel = -dir * 2.2;
    }
  };

  private readonly onReducedMotionChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches;
    if (this.reducedMotion) {
      this.poloidalSpeed = 0;
      this.torusAutoSpinY = 0;
      this.torusScrollTiltX = 0;
      this.torusScrollTiltXVel = 0;
    }
  };

  private readonly onPointerLeave = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    this.mouseClientX = -1;
    this.mouseClientY = -1;
    this.lastMouseClientX = -1;
    this.lastMouseClientY = -1;
    this.hoveredIndex = -1;
  };

  private readonly onTouchStart = (e: TouchEvent): void => {
    const touch = e.touches[0];
    if (!touch) return;
    if (this.selectedIndex >= 0) this.wakeViewerHud();
    this.touchActive = true;
    this.touchStartClientX = touch.clientX;
    this.touchStartClientY = touch.clientY;
    this.touchDragLastX = touch.clientX;
    this.touchDragLastMs = performance.now();
    this.lastMouseClientX = touch.clientX;
    this.lastMouseClientY = touch.clientY;
    this.mouseClientX = touch.clientX;
    this.mouseClientY = touch.clientY;
    this.pointerNX = clamp((touch.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
    this.pointerNY = clamp(-((touch.clientY / Math.max(1, window.innerHeight)) * 2 - 1), -1, 1);
    this.pointerSpeedNorm = Math.max(this.pointerSpeedNorm, 0.35);
    this.lastHoverRaycastMs = -1e9;
    this.hoverDirty = true;
  };

  private readonly onTouchMove = (e: TouchEvent): void => {
    const touch = e.touches[0];
    if (!touch) return;
    this.touchActive = true;
    if (this.lastMouseClientX >= 0) {
      const distPx = Math.hypot(touch.clientX - this.lastMouseClientX, touch.clientY - this.lastMouseClientY);
      this.pointerSpeedNorm = clamp(this.pointerSpeedNorm + distPx * 0.032, 0, 1.3);
    }
    // Горизонтальный тач-драг в фазе тора передаёт мягкую инерцию вращения
    if (this.selectedIndex < 0 && this.getTorusPhaseWeight(this.smoothT) >= 0.25) {
      const totalDx = Math.abs(touch.clientX - this.touchStartClientX);
      const totalDy = Math.abs(touch.clientY - this.touchStartClientY);
      if (totalDx > 10 && totalDx > totalDy * 1.15) {
        const now = performance.now();
        const dtSec = Math.max(0.004, (now - this.touchDragLastMs) / 1000);
        const dx = touch.clientX - this.touchDragLastX;
        const dAngle = -dx * 0.0055;
        this.torusYawOffset += dAngle;
        this.torusYawVel = clamp(dAngle / dtSec, -6.5, 6.5);
        this.touchDragLastX = touch.clientX;
        this.touchDragLastMs = now;
      }
    }
    this.lastMouseClientX = touch.clientX;
    this.lastMouseClientY = touch.clientY;
    this.mouseClientX = touch.clientX;
    this.mouseClientY = touch.clientY;
    this.pointerNX = clamp((touch.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
    this.pointerNY = clamp(-((touch.clientY / Math.max(1, window.innerHeight)) * 2 - 1), -1, 1);
    this.hoverDirty = true;
  };

  private readonly onTouchEnd = (e: TouchEvent): void => {
    if (e.touches.length > 0) return;
    this.touchActive = false;
    this.hoverDirty = false;
    this.mouseClientX = -1;
    this.mouseClientY = -1;
    this.lastMouseClientX = -1;
    this.lastMouseClientY = -1;
    this.hoveredIndex = -1;
    this.pointerNX = 0;
    this.pointerNY = 0;
  };

  private readonly onCloseClick = (e: MouseEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    this.closeViewer();
  };

  private readonly onWindowPointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    this.pointerNX = clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
    this.pointerNY = clamp(-((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1), -1, 1);
    if (this.selectedIndex >= 0) {
      const moved =
        this.lastWakeClientX < 0 ||
        Math.hypot(e.clientX - this.lastWakeClientX, e.clientY - this.lastWakeClientY) >= 2.5;
      if (moved) {
        this.lastWakeClientX = e.clientX;
        this.lastWakeClientY = e.clientY;
        this.wakeViewerHud();
      }
    }
  };

  private readonly onVisibilityChange = (): void => {
    this.syncLoop();
    if (!document.hidden) {
      if (!this.shaderCompiled) {
        this.schedulePrewarm();
      } else {
        this.scheduleUploadPump();
      }
    }
  };

  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
  };
}
