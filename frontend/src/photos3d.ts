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
  anchorX: number;
  anchorY: number;
  depthLayer: number;
  bobFreq: number;
  bobPhase: number;
  rx: number;
  ry: number;
  rz: number;
  rotSpeedX: number;
  rotSpeedY: number;
}

interface CardUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uMap: THREE.IUniform<THREE.Texture>;
  uCardSize: THREE.IUniform<THREE.Vector2>;
  uCornerRadius: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
  uArchBend: THREE.IUniform<number>;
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

type RingRole = 'outer' | 'vortex';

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
  seed: HeroSeed;

  ringRole: RingRole;
  orbitSlot: number;
  vortexAlpha: number;
  vortexGlow: number;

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
const OUTER_RING_CAP = 12;
const Y_AXIS = new THREE.Vector3(0, 1, 0);

const CARD_VERTEX_SHADER = /* glsl */ `
  uniform vec2 uCardSize;
  uniform float uArchBend;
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
    PaperBendResult bent = evalPaperBend(
      position,
      uv,
      uCardSize,
      uArchBend,
      uVelLocal,
      uHoverUV,
      uHoverStrength,
      0.0,
      uCursorSpeed,
      uTime
    );

    vec4 mvPos = modelViewMatrix * vec4(bent.pos, 1.0);
    vNormalView = normalize(normalMatrix * bent.normal);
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
    vec2 localPos = (vUv - 0.5) * uCardSize;
    float sdf = roundedBoxSDF(localPos, uCardSize * 0.5, uCornerRadius);
    float aa = max(fwidth(sdf), 0.0015);
    float mask = 1.0 - smoothstep(-aa, aa, sdf);
    if (mask <= 0.003) discard;

    vec3 n = normalize(vNormalView);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vViewPos);

    vec3 color;
    if (gl_FrontFacing) {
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
          vec2 winUv = clamp((vUv - winMinUv) / winSizeUv, 0.0, 1.0);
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

        // Подпись на нижней полосе паспарту из общего атласа (цвет uFrameInk плавно интерполируется без перерисовки)
        if (vUv.y < winMinUv.y && vUv.x > winMinUv.x && vUv.x < winMaxUv.x) {
          float bandW = winSizeUv.x * uCardSize.x;
          float stripH = winMinUv.y * uCardSize.y;
          float bandH = min(bandW / max(uCaptionAspect, 1.0), stripH * 0.68);
          float stripBottomY = -uCardSize.y * 0.5 + 0.036;
          float stripTopY = (winMinUv.y - 0.5) * uCardSize.y;
          float bandCenterY = mix(stripBottomY, stripTopY, 0.48);
          float capVLocal = (localPos.y - (bandCenterY - bandH * 0.5)) / max(bandH, 1e-4);
          if (capVLocal > 0.0 && capVLocal < 1.0) {
            float capU = clamp((vUv.x - winMinUv.x) / winSizeUv.x, 0.0, 1.0);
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
        color = samplePhoto(vUv, uMotionVec, defocus, vec2(0.002), vec2(0.998));
        color = applyPreviewLift(color, uFocus);
      }

      // Сатиновый блик баритовой фотобумаги (живо движется от мыши / гироскопа)
      vec3 lightDir = normalize(vec3(0.32 + uSheen.x * 0.85, 0.44 + uSheen.y * 0.85, 1.0));
      vec3 halfVec = normalize(lightDir + v);
      float spec = pow(max(dot(n, halfVec), 0.0), 26.0);
      float sheenAmount = 0.045 + uHoverStrength * 0.055 + uFocus * 0.075;
      color += vec3(1.0, 0.99, 0.97) * spec * sheenAmount;

      // Тонкий бумажный кант по периметру среза + деликатная подсветка при наведении на карточку из вихря
      float rimMask = 1.0 - smoothstep(-aa * 2.5, -aa * 0.5, sdf + 0.022);
      color = mix(color, color + vec3(0.06), (1.0 - rimMask) * 0.35);
      if (uVortexGlow > 0.001) {
        float glowEdge = 1.0 - smoothstep(-aa * 3.0, -aa * 0.2, sdf + 0.055);
        color *= 1.0 + uVortexGlow * 0.14;
        color = mix(color, color + vec3(0.32, 0.36, 0.44), (1.0 - glowEdge) * uVortexGlow * 0.85);
      }
} else {
      // Обратная сторона фотокарточки: плотная архивная подложка с микрозерном и штамп-рамкой
      float grain = (hash12(gl_FragCoord.xy * 0.85) - 0.5) * 0.08;
      vec2 innerQ = abs(localPos) - (uCardSize * 0.5 - vec2(0.28));
      float frameLine = 1.0 - smoothstep(0.0, 0.022, abs(max(innerQ.x, innerQ.y)));
      float diag = 1.0 - smoothstep(0.0, 0.016, abs((vUv.x - 0.5) * 0.25 + (vUv.y - 0.5)) - 0.001);
      vec3 lightDir = normalize(vec3(0.25, 0.45, 1.0));
      float shade = 0.9 + 0.1 * max(dot(n, lightDir), 0.0);
      color = uBackColor * (1.0 + grain) * shade;
      color = mix(color, uBackInk, (frameLine * 0.16 + diag * 0.05));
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
  private outerCount = 0;
  private vortexCount = 0;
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

  // Просмотр открытой фотографии + интерактивное вращение кольца и обмен слотов с вихрем
  private selectedIndex = -1;
  private focusedVortexIndex = -1;
  private downClientX = 0;
  private downClientY = 0;
  private downPointerId = -1;
  private isDraggingRing = false;
  private dragLastClientX = 0;
  private dragLastMs = 0;
  private ringDragOffset = 0;
  private ringDragVel = 0;
  private vortexPhase = 0;
  private lastRingSpin = 0;
  private touchStartClientX = 0;
  private touchStartClientY = 0;
  private touchDragLastX = 0;
  private touchDragLastMs = 0;

  private readonly vortexHintEl: HTMLDivElement;
  private readonly vortexHintTitleEl: HTMLSpanElement;
  private readonly vortexHintActionEl: HTMLSpanElement;
  private lastHintCardIdx = -1;
  private lastHintX = Number.NaN;
  private lastHintY = Number.NaN;

  private readonly resizeObserver: ResizeObserver;

  // Временные векторы и кватернионы без аллокаций в кадре
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly posHero = new THREE.Vector3();
  private readonly quatHero = new THREE.Quaternion();
  private readonly posRing = new THREE.Vector3();
  private readonly quatRing = new THREE.Quaternion();
  private readonly posGrid = new THREE.Vector3();
  private readonly quatGrid = new THREE.Quaternion();
  private readonly posTarget = new THREE.Vector3();
  private readonly quatTarget = new THREE.Quaternion();
  private readonly posViewer = new THREE.Vector3();
  private readonly quatViewer = new THREE.Quaternion();
  private readonly ringAxisQuat = new THREE.Quaternion();
  private readonly cardRingLocalQuat = new THREE.Quaternion();
  private readonly quatVortexBank = new THREE.Quaternion();
  private readonly quatVortexFace = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();
  private readonly invQuat = new THREE.Quaternion();
  private readonly morphOut = {
    scale: 1,
    archBend: 0,
    gridWeight: 0,
    ringWeight: 0,
    opacity: 1,
    isVortex: false,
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

    this.vortexHintEl = document.createElement('div');
    this.vortexHintEl.className = 'photos-vortex-hint';
    this.vortexHintEl.setAttribute('aria-live', 'polite');
    this.vortexHintTitleEl = document.createElement('span');
    this.vortexHintTitleEl.className = 'photos-vortex-hint-title';
    const sep = document.createElement('span');
    sep.className = 'photos-vortex-hint-sep';
    sep.textContent = '·';
    sep.setAttribute('aria-hidden', 'true');
    this.vortexHintActionEl = document.createElement('span');
    this.vortexHintActionEl.className = 'photos-vortex-hint-action';
    this.vortexHintActionEl.textContent = t(this.lang, 'photos.vortexHint');
    this.vortexHintEl.append(this.vortexHintTitleEl, sep, this.vortexHintActionEl);
    this.stage.appendChild(this.vortexHintEl);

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
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('keydown', this.onCanvasKeyDown);
    this.canvas.addEventListener('blur', this.onCanvasBlur);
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
    this.vortexHintActionEl.textContent = t(lang, 'photos.vortexHint');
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
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('keydown', this.onCanvasKeyDown);
    this.canvas.removeEventListener('blur', this.onCanvasBlur);
    this.vortexHintEl.remove();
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
    this.outerCount = Math.min(total, OUTER_RING_CAP);
    this.vortexCount = Math.max(0, total - this.outerCount);
    this.focusedVortexIndex = -1;
    this.stage.dataset.totalPhotos = String(total);
    this.stage.dataset.outerCount = String(this.outerCount);
    this.stage.dataset.vortexCount = String(this.vortexCount);
    const slotH = 64;
    const slotPadY = 10;
    const atlasH = slotH * Math.max(1, total);
    const halfTexel = 0.5 / atlasH;
    this.buildCaptionAtlas(items, slotH, slotPadY);

    const heroCols = Math.max(1, Math.ceil(Math.sqrt(total * 1.33)));
    const heroRows = Math.max(1, Math.ceil(total / heroCols));
    const zOrder = Array.from({ length: total }, (_, idx) => idx);
    const shuffleRnd = mulberry32(1337);
    for (let k = total - 1; k > 0; k--) {
      const j = Math.floor(shuffleRnd() * (k + 1));
      const tmp = zOrder[k]!;
      zOrder[k] = zOrder[j]!;
      zOrder[j] = tmp;
    }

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
        uArchBend: { value: 0 },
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

      const rnd = mulberry32((index + 1) * 4099);
      const col = index % heroCols;
      const row = Math.floor(index / heroCols);
      const zRank = zOrder[index] ?? index;

      const seed: HeroSeed = {
        anchorX: ((col + 0.5) / heroCols) * 2 - 1 + (rnd() - 0.5) * 0.22,
        anchorY: ((row + 0.5) / heroRows) * 2 - 1 + (rnd() - 0.5) * 0.22,
        depthLayer: total > 1 ? zRank / (total - 1) : 0.5,
        bobFreq: 0.42 + rnd() * 0.35,
        bobPhase: rnd() * Math.PI * 2,
        rx: (rnd() - 0.5) * 0.42,
        ry: (rnd() - 0.5) * 0.48,
        rz: (rnd() - 0.5) * 0.46,
        rotSpeedX: (rnd() - 0.5) * 0.18,
        rotSpeedY: (rnd() - 0.5) * 0.2,
      };

      const isOuter = index < this.outerCount;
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
        ringRole: isOuter ? 'outer' : 'vortex',
        orbitSlot: isOuter ? index : index - this.outerCount,
        vortexAlpha: 1,
        vortexGlow: 0,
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

    // Адаптируем высоту скролл-спейсера под число рядов, чтобы ход всех 3 фаз был плавным
    const extraVh = Math.round((overflowWorld / Math.max(1, availHW)) * 105);
    const trackVh = clamp(410 + extraVh, 400, 560);
    this.track.style.setProperty('--photos-track-h', `${trackVh}dvh`);
  }

  private snapInitialized = false;
  private snapInitialPositions(): void {
    if (this.snapInitialized) return;
    this.snapInitialized = true;
    this.readScrollProgress();
    this.smoothT = this.rawScrollT;
    for (const card of this.cards) {
      this.evaluateCardMorph(card, this.smoothT, 0);
      card.pos.copy(this.posTarget);
      card.prevPos.copy(this.posTarget);
      card.quat.copy(this.quatTarget);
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

  private getGridReadyProgress(t: number): number {
    const hasOverflow = this.grid.overflowWorld > 0.05;
    if (hasOverflow && this.isMobile) {
      return smootherstep(0.55, 0.74, t);
    }
    return smootherstep(hasOverflow ? 0.62 : 0.68, hasOverflow ? 0.84 : 0.93, t);
  }

  private getRingPhaseWeight(t: number): number {
    const hasOverflow = this.grid.overflowWorld > 0.05;
    const mobileOverflow = hasOverflow && this.isMobile;
    const wRing = smootherstep(mobileOverflow ? 0.2 : 0.22, mobileOverflow ? 0.4 : 0.42, t);
    const wGrid = smootherstep(mobileOverflow ? 0.52 : hasOverflow ? 0.58 : 0.65, mobileOverflow ? 0.71 : hasOverflow ? 0.82 : 0.92, t);
    return wRing * (1 - wGrid);
  }

  private findActiveOuterCard(): PhotoCard | null {
    const outerN = Math.max(1, this.outerCount);
    let bestCard: PhotoCard | null = null;
    let bestCos = -2;
    for (let k = 0; k < this.cards.length; k++) {
      const c = this.cards[k]!;
      if (c.ringRole !== 'outer') continue;
      const theta = (c.orbitSlot / outerN) * Math.PI * 2 + this.lastRingSpin;
      const frontness = Math.cos(theta);
      if (frontness > bestCos) {
        bestCos = frontness;
        bestCard = c;
      }
    }
    return bestCard;
  }

  private swapVortexWithActiveOuter(vortexCard: PhotoCard): void {
    if (vortexCard.ringRole !== 'vortex') return;
    const activeOuter = this.findActiveOuterCard();
    if (!activeOuter) return;

    const targetOuterSlot = activeOuter.orbitSlot;
    const targetVortexSlot = vortexCard.orbitSlot;

    vortexCard.ringRole = 'outer';
    vortexCard.orbitSlot = targetOuterSlot;
    activeOuter.ringRole = 'vortex';
    activeOuter.orbitSlot = targetVortexSlot;

    if (this.focusedVortexIndex === vortexCard.index) {
      this.focusedVortexIndex = activeOuter.index;
    }
    this.hoveredIndex = -1;
    this.hoverDirty = true;
    this.hideVortexHint();
  }

  private syncHeroTitleDOM(): void {
    const el = this.heroTitle;
    if (!el) return;

    const nearPhotosTab = Math.abs(this.pageDelta) < 1.05;
    const heroFade = 1 - smootherstep(0.06, 0.27, this.smoothT);
    const tabFade = clamp(1 - Math.max(0, Math.abs(this.pageDelta) - 0.55) * 2.1, 0, 1);
    const viewerFade = this.selectedIndex >= 0 ? 0 : 1;
    const opacity = nearPhotosTab ? heroFade * tabFade * viewerFade : 0;

    if (opacity <= 0.004) {
      el.style.opacity = '0';
      el.style.visibility = 'hidden';
      return;
    }

    const liftPx = smootherstep(0.0, 0.28, this.smoothT) * -46;
    const shiftVw = this.pageDelta * 100;
    el.style.visibility = 'visible';
    el.style.opacity = opacity.toFixed(3);
    el.style.transform = `translate3d(${shiftVw.toFixed(3)}vw, ${liftPx.toFixed(1)}px, 0)`;
  }

  /**
   * Вычисляет целевую позу карточки на непрерывной кривой Hero -> 3D Ring (+ внутренний тороидальный вихрь) -> Orthogonal Grid
   * со сферической интерполяцией кватернионов (Quaternion.slerp). Ноль аллокаций на кадр.
   */
  private evaluateCardMorph(
    card: PhotoCard,
    t: number,
    time: number
  ): { scale: number; archBend: number; gridWeight: number; ringWeight: number; opacity: number; isVortex: boolean } {
    const n = Math.max(1, this.cards.length);
    const i = card.index;
    const amp = this.reducedMotion ? 0.25 : 1;
    const hasOverflow = this.grid.overflowWorld > 0.05;
    const at = time > 0 ? this.audioTime : 0;

    // Индивидуальный лёгкий стаггер карточки для живой хореографии перелёта
    const stagger = (i / n) * 0.065;
    const mobileOverflow = hasOverflow && this.isMobile;
    const ringStart = (mobileOverflow ? 0.20 : 0.22) + stagger * (mobileOverflow ? 0.5 : 0.55);
    const ringFull = (mobileOverflow ? 0.40 : 0.42) + stagger * (mobileOverflow ? 0.5 : 0.55);
    const gridStart = (mobileOverflow ? 0.52 : hasOverflow ? 0.58 : 0.65) + stagger * (mobileOverflow ? 0.5 : 0.6);
    const gridFull = (mobileOverflow ? 0.71 : hasOverflow ? 0.82 : 0.92) + stagger * (mobileOverflow ? 0.5 : 0.6);

    const wRing = smootherstep(ringStart, ringFull, t);
    const wGrid = smootherstep(gridStart, Math.min(0.985, gridFull), t);
    const ringPhaseW = wRing * (1 - wGrid);

    // ── Фаза 1: Hero 
    const s = card.seed;
    const halfVisW = this.viewW * this.worldPerPx * 0.5;
    const halfVisH = this.viewH * this.worldPerPx * 0.5;

    // Сдвигаем центр облака вниз от шапки и считаем безопасную высоту
    const heroCenterY = -((this.topReservePx - this.bottomReservePx) * 0.5) * this.worldPerPx;
    const safeHalfH = Math.max(
      2,
      (this.viewH - this.topReservePx - this.bottomReservePx) * this.worldPerPx * 0.5
    );

    const beatBoost = 1 + this.smoothBass * 0.38 + this.bassKick * 0.3;
    const driftX = Math.sin(at * s.bobFreq + s.bobPhase) * 0.13 * beatBoost * amp;
    const driftY = Math.cos(at * s.bobFreq * 0.83 + s.bobPhase) * 0.13 * beatBoost * amp;
    const radialPulse = 1 + (this.smoothBass * 0.042 + this.bassKick * 0.028) * amp;

    const zBase = THREE.MathUtils.lerp(-0.36, 0.18, s.depthLayer) * this.camDist;
    const zKick = (this.bassKick * 0.38 + this.smoothBass * 0.2) * (0.65 + s.depthLayer * 0.55) * amp;

    this.posHero.set(
      (s.anchorX * radialPulse + driftX) * halfVisW * 0.86,
      heroCenterY + (s.anchorY * radialPulse + driftY) * safeHalfH * 0.72,
      zBase + zKick + Math.cos(at * s.bobFreq * 0.8 + i) * 0.08 * amp
    );

    const dir = i % 2 === 0 ? 1 : -1;
    const kickTiltX = this.bassKick * 0.085 * dir * amp;
    const kickTiltY = (this.smoothMid * 0.075 + this.bassKick * 0.055) * (i % 3 === 0 ? 1 : -1) * amp;
    const kickTiltZ = (this.smoothBass * 0.06 + this.smoothHigh * 0.04) * dir * amp;

    this.tmpEuler.set(
      s.rx + Math.sin(at * 0.55 + s.bobPhase) * 0.16 * amp + Math.sin(at * s.rotSpeedX) * 0.08 * amp + kickTiltX,
      s.ry + Math.cos(at * 0.48 + i) * 0.2 * amp + Math.sin(at * s.rotSpeedY) * 0.08 * amp + kickTiltY,
      s.rz + Math.sin(at * 0.42 + i * 0.7) * 0.14 * amp + kickTiltZ,
      'XYZ'
    );
    this.quatHero.setFromEuler(this.tmpEuler);
    const scaleHero =
      clamp(Math.min(halfVisW, halfVisH) * 0.155, 0.52, 0.96) *
      (1 + this.bassKick * 0.022 * amp);

    // ── Фаза 2: 3D-Кольцо (cap = 12 с честным зазором) + внутренний тороидальный вихрь (index >= 12) ──
    const outerN = Math.max(1, this.outerCount);
    const baseOuterScale = clamp(Math.min(halfVisW, halfVisH) * 0.125, 0.42, 0.72);
    const minRadiusForGap = (Math.max(outerN, 3) * BASE_CARD_LONG_EDGE * baseOuterScale * 1.18) / (Math.PI * 2);
    const fitRadius = clamp(Math.min(halfVisW * 0.78, halfVisH * 0.92), 4.2, 9.6);
    const ringRadius =
      Math.max(fitRadius, Math.min(minRadiusForGap, fitRadius * 1.16)) +
      (this.smoothBass * 0.22 + this.bassKick * 0.14) * amp;

    const ringSpin = (t - 0.24) * Math.PI * 2.65 + this.ringDragOffset + Math.sin(at * 0.42) * 0.035 * amp;
    this.lastRingSpin = ringSpin;

    const ringTiltX = THREE.MathUtils.degToRad(11) + Math.sin(t * Math.PI * 2) * 0.06 + -this.smoothNY * 0.05;
    const ringTiltZ = THREE.MathUtils.degToRad(-6.5) + Math.cos(t * Math.PI * 1.5) * 0.04 + -this.smoothNX * 0.04;
    this.tmpEuler.set(ringTiltX, 0, ringTiltZ, 'XYZ');
    this.ringAxisQuat.setFromEuler(this.tmpEuler);

    const circumferenceSlot = (Math.PI * 2 * ringRadius) / Math.max(outerN, 3);
    const scaleOuter = clamp((circumferenceSlot * 0.76) / BASE_CARD_LONG_EDGE, 0.38, 0.78);

    const isVortex = card.ringRole === 'vortex' && this.vortexCount > 0;
    let scaleRing: number;
    let ringBend: number;
    let targetRingOpacity = 1;

    if (!isVortex) {
      const theta = (card.orbitSlot / outerN) * Math.PI * 2 + ringSpin;
      const localWaveY = Math.sin(theta * 2 + at * 0.7) * (0.2 + this.smoothBass * 0.16) * amp;
      this.posRing.set(Math.sin(theta) * ringRadius, localWaveY, Math.cos(theta) * ringRadius);
      this.posRing.applyQuaternion(this.ringAxisQuat);
      this.posRing.z -= ringRadius * 0.38;

      this.cardRingLocalQuat.setFromAxisAngle(Y_AXIS, theta);
      this.quatRing.multiplyQuaternions(this.ringAxisQuat, this.cardRingLocalQuat);

      scaleRing = scaleOuter * (1 + card.hoverStrength * 0.045 * ringPhaseW);
      ringBend = 0.62 + clamp(this.scrollSpeed * 0.45 + this.bassKick * 0.14 * amp, 0, 0.55);
    } else {
      // Замкнутая тороидальная орбита внутри центра кольца (меньший scale, мягкая альфа, фазовый сдвиг по y/z и углу)
      const vN = Math.max(1, this.vortexCount);
      const frac = card.orbitSlot / vN;
      const majorR = ringRadius * 0.44;
      const minorR = ringRadius * 0.16;
      const poloidalTurns = vN >= 10 ? 3 : 2;
      const vPhase = this.reducedMotion ? 0 : this.vortexPhase;

      const u = frac * Math.PI * 2 - vPhase + this.ringDragOffset * 0.42;
      const v = frac * Math.PI * 2 * poloidalTurns + vPhase * 1.35;

      const rho = majorR + minorR * Math.cos(v);
      const localX = Math.sin(u) * rho;
      const localY = minorR * Math.sin(v) * 0.86 + card.vortexGlow * 0.14;
      const localZ = Math.cos(u) * rho - ringRadius * 0.14 + card.vortexGlow * 0.48;

      this.posRing.set(localX, localY, localZ);
      this.posRing.applyQuaternion(this.ringAxisQuat);
      this.posRing.z -= ringRadius * 0.38;

      // Касательная ориентация по тору с лёгким креном; при наведении карточка мягко поворачивается к зрителю
      this.cardRingLocalQuat.setFromAxisAngle(Y_AXIS, u);
      this.tmpEuler.set(Math.sin(v) * 0.18, 0, Math.cos(v) * 0.14, 'XYZ');
      this.quatVortexBank.setFromEuler(this.tmpEuler);
      this.quatRing.multiplyQuaternions(this.ringAxisQuat, this.cardRingLocalQuat).multiply(this.quatVortexBank);
      if (card.vortexGlow > 0.001) {
        this.quatVortexFace.identity();
        this.quatRing.slerp(this.quatVortexFace, card.vortexGlow * 0.65);
      }

      const depth01 = clamp(Math.cos(u) * 0.5 + 0.5, 0, 1);
      scaleRing = scaleOuter * (0.43 + depth01 * 0.09) * (1 + card.vortexGlow * 0.18);
      ringBend = 0.28 + clamp(this.scrollSpeed * 0.22, 0, 0.26);

      const baseVortexAlpha = THREE.MathUtils.lerp(0.38, 0.68, depth01);
      targetRingOpacity = THREE.MathUtils.lerp(baseVortexAlpha, 0.96, card.vortexGlow);
    }

    // ── Фаза 3: Ровная ортогональная сетка (едва заметное покачивание под музыку) ──
    const slot = this.grid.slots[i];
    const gridPanT = hasOverflow ? smootherstep(this.isMobile ? 0.75 : 0.83, 0.995, t) : 0;
    const gridScrollY = gridPanT * this.grid.overflowWorld;

    const gridAudio = (this.smoothBass * 0.65 + this.bassKick * 0.35) * amp;
    const idleFloatY = Math.sin(time * 0.85 + i * 0.9) * (0.035 + gridAudio * 0.055) * amp;
    const hoverLiftZ =
      card.hoverStrength * 0.55 * this.grid.cardScale +
      gridAudio * 0.08 * this.grid.cardScale;
    this.posGrid.set(slot?.x ?? 0, (slot?.y ?? 0) + gridScrollY + idleFloatY, hoverLiftZ);

    // Деликатный микро-наклон плоскости сетки ±1.15° + очень мягкое покачивание в такт
    const hoverTiltX = -(card.hoverUV.y - 0.5) * 0.14 * card.hoverStrength;
    const hoverTiltY = (card.hoverUV.x - 0.5) * 0.14 * card.hoverStrength;
    const gridRockX = Math.cos(time * 0.9 + i * 1.1) * gridAudio * 0.022;
    const gridRockY = Math.sin(time * 0.75 + i * 1.7) * gridAudio * 0.022;
    const gridRockZ = Math.sin(time * 0.65 + i * 1.3) * (0.005 + gridAudio * 0.016) * amp;

    this.tmpEuler.set(
      -this.smoothNY * GRID_MICRO_TILT + hoverTiltX + gridRockX,
      this.smoothNX * GRID_MICRO_TILT + hoverTiltY + gridRockY,
      gridRockZ,
      'XYZ'
    );
    this.quatGrid.setFromEuler(this.tmpEuler);
    const scaleGrid = this.grid.cardScale * (1 + card.hoverStrength * 0.03);

    // ── Плавная композиция фаз через Quaternion.slerp ──
    this.posTarget.lerpVectors(this.posHero, this.posRing, wRing);
    this.quatTarget.slerpQuaternions(this.quatHero, this.quatRing, wRing);
    let scale = THREE.MathUtils.lerp(scaleHero, scaleRing, wRing);
    let archBend = THREE.MathUtils.lerp(0.08, ringBend, wRing);

    this.posTarget.lerp(this.posGrid, wGrid);
    this.quatTarget.slerp(this.quatGrid, wGrid);
    scale = THREE.MathUtils.lerp(scale, scaleGrid, wGrid);
    archBend = THREE.MathUtils.lerp(archBend, 0, wGrid);

    this.morphOut.scale = scale;
    this.morphOut.archBend = archBend;
    this.morphOut.gridWeight = wGrid;
    this.morphOut.ringWeight = ringPhaseW;
    this.morphOut.opacity = THREE.MathUtils.lerp(1, targetRingOpacity, ringPhaseW);
    this.morphOut.isVortex = isVortex;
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

    // Вращение внутреннего тороидального вихря (отключается при prefers-reduced-motion: reduce)
    if (!this.reducedMotion && this.vortexCount > 0) {
      this.vortexPhase += dt * (0.24 + this.smoothBass * 0.14);
    }

    // Инерция ручного вращения кольца после драга мышкой/тачем
    if (!this.isDraggingRing && Math.abs(this.ringDragVel) > 1e-4) {
      this.ringDragOffset += this.ringDragVel * dt;
      this.ringDragVel *= Math.exp(-4.2 * dt);
      if (Math.abs(this.ringDragVel) < 1e-4) this.ringDragVel = 0;
    }

    // Демпфированный прогресс скролла (одинаково плавный вперёд и назад)
    const prevT = this.smoothT;
    this.smoothT = damp(this.smoothT, this.rawScrollT, 8.5, dt);
    const instantSpeed = Math.abs(this.smoothT - prevT) / dt;
    this.scrollSpeed = damp(this.scrollSpeed, instantSpeed, 10, dt);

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

    const viewerOpen = this.selectedIndex >= 0;
    const ringPhaseNow = this.getRingPhaseWeight(this.smoothT);
    const ringInteractive = !viewerOpen && ringPhaseNow >= 0.35 && this.getGridReadyProgress(this.smoothT) < 0.78;
    let activeViewerCard: PhotoCard | null = null;
    let activeVortexHintCard: PhotoCard | null = null;

    for (const card of this.cards) {
      const morph = this.evaluateCardMorph(card, this.smoothT, this.time);
      const isSelected = card.index === this.selectedIndex;

      // Пружина подлёта выбранного листа к камере (и возврата в свой пустой слот сетки)
      const focusTarget = isSelected ? 1 : 0;
      const kSpring = isSelected ? 86 : 74;
      const cSpring = 2 * Math.sqrt(kSpring) * 0.86;
      card.focusVel += ((focusTarget - card.focusProgress) * kSpring - card.focusVel * cSpring) * dt;
      card.focusProgress = clamp(card.focusProgress + card.focusVel * dt, 0, 1.06);
      if (Math.abs(focusTarget - card.focusProgress) < 0.0006 && Math.abs(card.focusVel) < 0.002) {
        card.focusProgress = focusTarget;
        card.focusVel = 0;
      }

      let finalScale = morph.scale;
      let finalBend = morph.archBend;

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
        finalBend *= 1 - f;
      }

      // Сглаживание позиции и расчёт реальной локальной скорости для изгиба и призматического motion-blur
      card.prevPos.copy(card.pos);
      card.pos.lerp(this.posTarget, 1 - Math.exp(-18 * dt));
      card.quat.slerp(this.quatTarget, 1 - Math.exp(-18 * dt));
      card.scale = damp(card.scale, finalScale, 18, dt);

      this.tmpVec.copy(card.pos).sub(card.prevPos).divideScalar(dt);
      this.invQuat.copy(card.quat).invert();
      this.tmpVec.applyQuaternion(this.invQuat);

      const worldCardW = Math.max(0.1, card.baseW * card.scale);
      const worldCardH = Math.max(0.1, card.baseH * card.scale);

      // В полёте листы мягко гнутся от звуковой волны; motion-blur включается только при скролле или перелёте лайтбокса
      const flightWeight = (1 - morph.gridWeight) * (1 - clamp(card.focusProgress, 0, 1));
      const kickDir = card.index % 2 === 0 ? 1 : -1;
      const scrollActivity = clamp((this.scrollSpeed - 0.015) * 4.5, 0, 1);
      const focusFlight = Math.abs(card.focusVel) > 0.03 ? 1 : 0;
      const motionGate = Math.max(scrollActivity, focusFlight);
      const kickPrism =
        scrollActivity > 0.05 && this.bassKick > 0.25
          ? this.bassKick * 0.0035 * flightWeight * scrollActivity * kickDir
          : 0;

      // Вектор призматического motion-blur в UV; в покое (без скролла и перелёта лайтбокса) строго обнуляется в 0.0
      const uvVx = clamp(((this.tmpVec.x / worldCardW) * 0.022 + kickPrism) * motionGate, -0.028, 0.028);
      const uvVy = clamp((this.tmpVec.y / worldCardH) * 0.022 * motionGate, -0.028, 0.028);
      const uvSpeed = Math.hypot(uvVx, uvVy);
      if (uvSpeed < 0.0014) {
        card.uniforms.uMotionVec.value.set(0, 0);
      } else {
        card.uniforms.uMotionVec.value.set(uvVx, uvVy);
      }

      const audioFlexZ = (this.bassKick * 0.38 + this.smoothBass * 0.16) * flightWeight * kickDir;
      card.uniforms.uVelLocal.value.set(
        clamp(this.tmpVec.x * 0.045, -1.4, 1.4),
        clamp(this.tmpVec.y * 0.045, -1.4, 1.4),
        clamp(this.tmpVec.z * 0.045 + (this.rawScrollT - this.smoothT) * 2.2 + audioFlexZ, -1.6, 1.6)
      );

      // Плавная реакция бумаги на курсор и подсветка карточек из тороидального вихря
      const allowHover = !viewerOpen || isSelected;
      const isHoveredOrFocused =
        allowHover &&
        (this.hoveredIndex === card.index ||
          (ringInteractive && morph.isVortex && this.focusedVortexIndex === card.index));
      const hTarget = isHoveredOrFocused ? 1 : 0;
      card.hoverStrength = damp(card.hoverStrength, hTarget, hTarget > 0 ? 14 : 7, dt);
      card.hoverUV.lerp(card.targetHoverUV, 1 - Math.exp(-16 * dt));
      card.cursorSpeed = damp(card.cursorSpeed, hTarget > 0 ? this.pointerSpeedNorm : 0, 10, dt);

      const vortexGlowTarget = ringInteractive && morph.isVortex && isHoveredOrFocused ? 1 : 0;
      card.vortexGlow = damp(card.vortexGlow, vortexGlowTarget, vortexGlowTarget > 0 ? 12 : 8, dt);

      const alphaTarget = card.focusProgress > 0.02 ? 1 : morph.opacity;
      card.vortexAlpha = damp(card.vortexAlpha, alphaTarget, 10, dt);

      // Затемнение и расфокус остальных карточек в шейдере, когда открыт просмотрщик
      const dimTarget = viewerOpen && !isSelected ? 1 : 0;
      card.viewerDim = damp(card.viewerDim, dimTarget, 9, dt);

      card.uniforms.uOpacity.value = card.vortexAlpha;
      card.uniforms.uVortexGlow.value = card.vortexGlow;
      card.uniforms.uArchBend.value = finalBend;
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

      // Без depthWrite-артефактов: непрозрачное внешнее кольцо пишет depth (order 1), полупрозрачный вихрь рисуется следом без depthWrite (order 2)
      const isTranslucentVortex = card.vortexAlpha < 0.96 && card.focusProgress <= 0.02;
      card.mat.depthWrite = !isTranslucentVortex;
      card.mesh.renderOrder = card.focusProgress > 0.02 ? 10 : isTranslucentVortex ? 2 : 1;
      card.mat.depthTest = card.focusProgress <= 0.5;
      card.mesh.updateMatrixWorld(true);

      if (isSelected || (activeViewerCard === null && card.focusProgress > 0.15)) {
        activeViewerCard = card;
      }
      if (vortexGlowTarget > 0) {
        activeVortexHintCard = card;
      }
    }

    this.updateViewerHUDPosition(activeViewerCard);
    this.updateVortexHint(activeVortexHintCard);
    this.updateCursor();
    this.renderer.render(this.scene, this.camera);
  };

  private hideVortexHint(): void {
    if (this.lastHintCardIdx !== -1) {
      this.lastHintCardIdx = -1;
      this.lastHintX = Number.NaN;
      this.lastHintY = Number.NaN;
      this.vortexHintEl.classList.remove('is-visible');
    }
  }

  private updateVortexHint(card: PhotoCard | null): void {
    if (!card || this.selectedIndex >= 0) {
      this.hideVortexHint();
      return;
    }
    if (this.lastHintCardIdx !== card.index) {
      this.lastHintCardIdx = card.index;
      this.vortexHintTitleEl.textContent = card.item.title;
      this.vortexHintEl.classList.add('is-visible');
    }

    this.tmpVec.set(0, 0.52, 0).applyMatrix4(card.mesh.matrixWorld).project(this.camera);
    const sx = clamp((this.tmpVec.x * 0.5 + 0.5) * this.viewW, 120, Math.max(120, this.viewW - 120));
    const sy = clamp((-this.tmpVec.y * 0.5 + 0.5) * this.viewH - 12, this.topReservePx + 24, this.viewH - 28);

    if (
      !Number.isFinite(this.lastHintX) ||
      !Number.isFinite(this.lastHintY) ||
      Math.abs(sx - this.lastHintX) >= 0.25 ||
      Math.abs(sy - this.lastHintY) >= 0.25
    ) {
      this.lastHintX = sx;
      this.lastHintY = sy;
      this.vortexHintEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }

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
    const gridClickable = this.getGridReadyProgress(this.smoothT) >= 0.78 || this.rawScrollT >= 0.85;
    const ringClickable = !gridClickable && this.getRingPhaseWeight(this.smoothT) >= 0.35;
    let next = '';
    if (this.selectedIndex >= 0) {
      next = this.hoveredIndex === this.selectedIndex ? 'default' : 'zoom-out';
    } else if (this.isDraggingRing) {
      next = 'grabbing';
    } else if ((gridClickable || ringClickable) && this.hoveredIndex >= 0) {
      next = 'pointer';
    } else if (ringClickable) {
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
    this.dragLastMs = performance.now();
    this.isDraggingRing = false;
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

    // Драг мышкой по 3D-кольцу с плавной инерцией вращения
    if (
      this.downPointerId === e.pointerId &&
      this.selectedIndex < 0 &&
      this.getRingPhaseWeight(this.smoothT) >= 0.35 &&
      this.getGridReadyProgress(this.smoothT) < 0.78
    ) {
      const totalMoved = Math.hypot(e.clientX - this.downClientX, e.clientY - this.downClientY);
      if (this.isDraggingRing || totalMoved > 6) {
        this.isDraggingRing = true;
        const now = performance.now();
        const dtSec = Math.max(0.004, (now - this.dragLastMs) / 1000);
        const dx = e.clientX - this.dragLastClientX;
        const dAngle = dx * 0.0062;
        this.ringDragOffset += dAngle;
        this.ringDragVel = clamp(dAngle / dtSec, -7.5, 7.5);
        this.dragLastClientX = e.clientX;
        this.dragLastMs = now;
        this.hoveredIndex = -1;
        return;
      }
    }

    this.hoverDirty = true;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.downPointerId) return;
    const wasDragging = this.isDraggingRing;
    this.downPointerId = -1;
    this.isDraggingRing = false;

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

    const gridClickable = this.getGridReadyProgress(this.smoothT) >= 0.78 || this.rawScrollT >= 0.85;
    if (gridClickable && hit.index >= 0) {
      this.openViewer(hit.index);
      return;
    }

    const ringClickable = this.getRingPhaseWeight(this.smoothT) >= 0.35;
    if (ringClickable && hit.index >= 0) {
      const card = this.cards[hit.index];
      if (!card) return;
      if (card.ringRole === 'vortex') {
        this.swapVortexWithActiveOuter(card);
      } else {
        this.openViewer(hit.index);
      }
    }
  };

  private readonly onPointerCancel = (e: PointerEvent): void => {
    if (e.pointerId === this.downPointerId) {
      this.downPointerId = -1;
      this.isDraggingRing = false;
    }
  };

  private readonly onWindowBlur = (): void => {
    this.downPointerId = -1;
    this.isDraggingRing = false;
    this.touchActive = false;
    this.hoverDirty = false;
    this.hoveredIndex = -1;
    this.focusedVortexIndex = -1;
    this.mouseClientX = -1;
    this.mouseClientY = -1;
    this.lastMouseClientX = -1;
    this.lastMouseClientY = -1;
    this.hideVortexHint();
  };

  private readonly onCanvasBlur = (): void => {
    this.focusedVortexIndex = -1;
    if (this.hoveredIndex < 0) this.hideVortexHint();
  };

  private readonly onCanvasKeyDown = (e: KeyboardEvent): void => {
    if (this.selectedIndex >= 0) return;
    if (this.getRingPhaseWeight(this.smoothT) < 0.35 || this.getGridReadyProgress(this.smoothT) >= 0.78) return;

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      if (e.shiftKey && this.vortexCount > 0) {
        e.preventDefault();
        e.stopPropagation();
        // Перебираем карточки внутреннего вихря клавиатурой с фокусом и подсказкой
        let nextSlot = 0;
        if (this.focusedVortexIndex >= 0) {
          const cur = this.cards[this.focusedVortexIndex];
          if (cur && cur.ringRole === 'vortex') {
            nextSlot = (cur.orbitSlot + dir + this.vortexCount) % this.vortexCount;
          }
        }
        for (let k = 0; k < this.cards.length; k++) {
          const c = this.cards[k]!;
          if (c.ringRole === 'vortex' && c.orbitSlot === nextSlot) {
            this.focusedVortexIndex = c.index;
            break;
          }
        }
      } else {
        e.preventDefault();
        e.stopPropagation();
        this.ringDragVel = dir * 2.2;
      }
    } else if ((e.key === 'Enter' || e.key === ' ') && this.focusedVortexIndex >= 0) {
      const card = this.cards[this.focusedVortexIndex];
      if (card && card.ringRole === 'vortex') {
        e.preventDefault();
        e.stopPropagation();
        this.swapVortexWithActiveOuter(card);
      }
    } else if (e.key === 'Escape' && this.focusedVortexIndex >= 0) {
      e.preventDefault();
      e.stopPropagation();
      this.focusedVortexIndex = -1;
      this.hideVortexHint();
    }
  };

  private readonly onReducedMotionChange = (e: MediaQueryListEvent): void => {
    this.reducedMotion = e.matches;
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
    // Горизонтальный тач-драг в фазе 3D-кольца передаёт мягкую инерцию вращения
    if (
      this.selectedIndex < 0 &&
      this.getRingPhaseWeight(this.smoothT) >= 0.35 &&
      this.getGridReadyProgress(this.smoothT) < 0.78
    ) {
      const totalDx = Math.abs(touch.clientX - this.touchStartClientX);
      const totalDy = Math.abs(touch.clientY - this.touchStartClientY);
      if (totalDx > 10 && totalDx > totalDy * 1.15) {
        const now = performance.now();
        const dtSec = Math.max(0.004, (now - this.touchDragLastMs) / 1000);
        const dx = touch.clientX - this.touchDragLastX;
        const dAngle = dx * 0.0055;
        this.ringDragOffset += dAngle;
        this.ringDragVel = clamp(dAngle / dtSec, -6.5, 6.5);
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
