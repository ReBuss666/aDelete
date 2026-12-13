import * as THREE from 'three';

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
  uSheen: THREE.IUniform<THREE.Vector2>;
  uBackColor: THREE.IUniform<THREE.Color>;
  uBackInk: THREE.IUniform<THREE.Color>;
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
  loadedImage: HTMLImageElement | null;
  loadedCanvas: HTMLCanvasElement | null;
  loadedTex: THREE.CanvasTexture | null;
  aspect: number;
  baseW: number;
  baseH: number;
  seed: HeroSeed;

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

const BASE_CARD_LONG_EDGE = 4.5;
const GRID_MICRO_TILT = THREE.MathUtils.degToRad(1.15);
const VIEWER_TILT_MAX = THREE.MathUtils.degToRad(3.6);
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

  void main() {
    vUv = uv;
    vec3 p = position;

    // Дуговой изгиб плотной фотобумаги в 3D-кольце (с сохранением центра масс)
    float halfW = max(0.001, uCardSize.x * 0.5);
    float nx = position.x * 2.0;
    float archZ = -uArchBend * (nx * nx - 0.333) * halfW * 0.55;

    // Упругий прогиб краёв листа от сопротивления воздуха при ускорении/перелёте и басах
    float edgeR2 = dot(position.xy, position.xy) * 4.0;
    float dragZ = -clamp(uVelLocal.z, -1.6, 1.6) * edgeR2 * 0.22
      - clamp(uVelLocal.y, -1.4, 1.4) * position.y * 0.28
      - clamp(uVelLocal.x, -1.4, 1.4) * position.x * 0.24;

    // Живая реакция бумаги под курсором (мягкая вмятина + бегущая волна)
    float minSide = min(uCardSize.x, uCardSize.y);
    float distUv = distance(uv, uHoverUV);
    float dent = exp(-distUv * distUv * 13.0) * uHoverStrength;
    float wave = sin(distUv * 17.0 - uTime * 6.5) * exp(-distUv * 4.2) * uCursorSpeed * uHoverStrength;
    float hoverZ = (-0.095 * dent + 0.065 * wave) * minSide;

    p.z += archZ + dragZ + hoverZ;

    // Аналитическая оценка наклона нормали для естественного бумажного блика
    float dzdx = (-uArchBend * 2.0 * nx * 0.55 - clamp(uVelLocal.x, -1.4, 1.4) * 0.24) / max(0.5, uCardSize.x);
    float dzdy = (-clamp(uVelLocal.y, -1.4, 1.4) * 0.28) / max(0.5, uCardSize.y);
    if (uHoverStrength > 0.001) {
      vec2 dUv = uv - uHoverUV;
      float g = 2.47 * dent;
      dzdx += dUv.x * g;
      dzdy += dUv.y * g;
    }
    vec3 localNormal = normalize(vec3(-dzdx, -dzdy, 1.0));

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    vNormalView = normalize(normalMatrix * localNormal);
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
  uniform vec2 uSheen;
  uniform vec3 uBackColor;
  uniform vec3 uBackInk;
  uniform float uHoverStrength;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  float roundedBoxSDF(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 samplePhoto(vec2 uv, vec2 motion, float defocus) {
    float speed = length(motion);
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

    acc.r += texture2D(uMap, clamp(uv + o1 + prism, 0.002, 0.998)).r * 0.16;
    acc.r += texture2D(uMap, clamp(uv + o2 + prism * 0.5, 0.002, 0.998)).r * 0.24;
    acc.r += texture2D(uMap, clamp(uv + o3, 0.002, 0.998)).r * 0.20;
    acc.r += texture2D(uMap, clamp(uv + o4 + prism * 0.3, 0.002, 0.998)).r * 0.24;
    acc.r += texture2D(uMap, clamp(uv + o5 + prism * 0.7, 0.002, 0.998)).r * 0.16;

    acc.g += texture2D(uMap, clamp(uv + o1, 0.002, 0.998)).g * 0.16;
    acc.g += texture2D(uMap, clamp(uv + o2, 0.002, 0.998)).g * 0.24;
    acc.g += texture2D(uMap, clamp(uv + o3, 0.002, 0.998)).g * 0.20;
    acc.g += texture2D(uMap, clamp(uv + o4, 0.002, 0.998)).g * 0.24;
    acc.g += texture2D(uMap, clamp(uv + o5, 0.002, 0.998)).g * 0.16;

    acc.b += texture2D(uMap, clamp(uv + o1 - prism * 0.7, 0.002, 0.998)).b * 0.16;
    acc.b += texture2D(uMap, clamp(uv + o2 - prism * 0.3, 0.002, 0.998)).b * 0.24;
    acc.b += texture2D(uMap, clamp(uv + o3, 0.002, 0.998)).b * 0.20;
    acc.b += texture2D(uMap, clamp(uv + o4 - prism * 0.5, 0.002, 0.998)).b * 0.24;
    acc.b += texture2D(uMap, clamp(uv + o5 - prism, 0.002, 0.998)).b * 0.16;

    return acc;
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
      color = samplePhoto(vUv, uMotionVec, defocus);

      // В полёте и сетке (uFocus = 0) слегка высветляем тени и средние тона,
      // а при открытии в лайтбоксе (uFocus -> 1) плавно возвращаем 100% оригинал
      float previewAmt = 1.0 - clamp(uFocus, 0.0, 1.0);
      if (previewAmt > 0.001) {
        vec3 lifted = pow(max(color, vec3(0.0)), vec3(0.86)) * 1.18;
        lifted = lifted / (1.0 + max(lifted - 0.85, vec3(0.0)) * 0.65);
        color = mix(color, lifted, previewAmt);
      }

      // Сатиновый блик баритовой фотобумаги (живо движется от мыши / гироскопа)
      vec3 lightDir = normalize(vec3(0.32 + uSheen.x * 0.85, 0.44 + uSheen.y * 0.85, 1.0));
      vec3 halfVec = normalize(lightDir + v);
      float spec = pow(max(dot(n, halfVec), 0.0), 26.0);
      float sheenAmount = 0.045 + uHoverStrength * 0.055 + uFocus * 0.075;
      color += vec3(1.0, 0.99, 0.97) * spec * sheenAmount;

      // Тонкий бумажный кант по периметру среза
      float rimMask = 1.0 - smoothstep(-aa * 2.5, -aa * 0.5, sdf + 0.022);
      color = mix(color, color + vec3(0.06), (1.0 - rimMask) * 0.35);
    } else {
      // Обратная сторона фотокарточки: плотная архивная подложка с микрозерном и штамп-рамкой
      float grain = (hash12(gl_FragCoord.xy * 0.85) - 0.5) * 0.035;
      vec2 innerQ = abs(localPos) - (uCardSize * 0.5 - vec2(0.28));
      float frameLine = 1.0 - smoothstep(0.0, 0.022, abs(max(innerQ.x, innerQ.y)));
      float diag = 1.0 - smoothstep(0.0, 0.016, abs((vUv.x - 0.5) * 0.25 + (vUv.y - 0.5)) - 0.001);
      vec3 lightDir = normalize(vec3(0.25, 0.45, 1.0));
      float shade = 0.9 + 0.1 * max(dot(n, lightDir), 0.0);
      color = (uBackColor + grain) * shade;
      color = mix(color, uBackInk, (frameLine * 0.16 + diag * 0.05));
    }

    // Затемнение и десатурация остальных карточек, когда одно фото открыто в режиме просмотра
    if (uViewerDim > 0.001) {
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(color, vec3(luma), uViewerDim * 0.45);
      color *= mix(1.0, 0.18, uViewerDim);
    }

    // Линейный RGB -> sRGB (фиксит провал теней у ShaderMaterial)
    color = clamp(color, 0.0, 1.0);
    color = mix(
      color * 12.92,
      1.055 * pow(max(color, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
      step(vec3(0.0031308), color)
    );

    float alpha = mask * uOpacity * mix(1.0, 0.22, uViewerDim);
    gl_FragColor = vec4(color, alpha);
  }
`;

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
  aspect: number
): void {
  const baseRes = 640;
  const w = aspect >= 1 ? baseRes : Math.round(baseRes * aspect);
  const h = aspect >= 1 ? Math.round(baseRes / aspect) : baseRes;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const paperStock = isDark ? '#f2f3f6' : '#141519';
  const innerField = isDark ? '#e6e8ee' : '#1f2128';
  const primaryInk = isDark ? '#111318' : '#f3f1eb';
  const secondaryInk = isDark ? 'rgba(17, 19, 24, 0.58)' : 'rgba(243, 241, 235, 0.56)';
  const ruleInk = isDark ? 'rgba(17, 19, 24, 0.15)' : 'rgba(243, 241, 235, 0.16)';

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
  ctx.fillText(`ARCHIVE FRAME // ${idxStr}—${totalStr}`, w / 2, pad + frameH * 0.41);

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

function drawFramedPhoto(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  item: PhotoItem,
  index: number,
  total: number,
  isDark: boolean
): number {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const imgAspect = clamp(iw / ih, 0.55, 1.85);

  const longEdge = 1280;
  const frameW = imgAspect >= 1 ? longEdge : Math.round(longEdge * imgAspect);
  const frameH = imgAspect >= 1 ? Math.round(longEdge / imgAspect) : longEdge;

  const minSide = Math.min(frameW, frameH);
  const pad = Math.round(minSide * 0.055);
  const footerH = Math.round(minSide * 0.115);

  const w = frameW + pad * 2;
  const h = frameH + pad * 2 + footerH;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return w / h;

  const paperStock = isDark ? '#f2f3f6' : '#141519';
  const secondaryInk = isDark ? 'rgba(17, 19, 24, 0.58)' : 'rgba(243, 241, 235, 0.56)';
  const ruleInk = isDark ? 'rgba(17, 19, 24, 0.15)' : 'rgba(243, 241, 235, 0.16)';

  ctx.fillStyle = paperStock;
  ctx.fillRect(0, 0, w, h);

  // Мягкий center-crop только если кадр сильно вытянут (> 1.85 или < 0.55)
  const srcRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (srcRatio > imgAspect + 0.01) {
    sw = ih * imgAspect;
    sx = (iw - sw) * 0.5;
  } else if (srcRatio < imgAspect - 0.01) {
    sh = iw / imgAspect;
    sy = (ih - sh) * 0.5;
  }
  ctx.drawImage(img, sx, sy, sw, sh, pad, pad, frameW, frameH);

  // Внутренняя и внешняя тонкие рамки
  ctx.strokeStyle = ruleInk;
  ctx.lineWidth = 2;
  ctx.strokeRect(pad, pad, frameW, frameH);
  ctx.strokeRect(8, 8, w - 16, h - 16);

  // Подпись на нижней полосе карточки
  const footY = h - pad - Math.round(footerH * 0.28);
  const fontSize = Math.round(minSide * 0.025);
  ctx.fillStyle = secondaryInk;
  ctx.font = `400 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.textBaseline = 'alphabetic';

  const idxStr = String(index + 1).padStart(2, '0');
  const totalStr = String(total).padStart(2, '0');
  ctx.textAlign = 'left';
  ctx.fillText((item.location || `№${idxStr} / ${totalStr}`).toUpperCase(), pad, footY);

  const rightLabel = [item.camera, item.date].filter(Boolean).join(' · ').toUpperCase();
  if (rightLabel) {
    ctx.textAlign = 'right';
    ctx.fillText(rightLabel, w - pad, footY);
  }

  return w / h;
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
  private readonly reducedMotion: boolean;

  private readonly cards: PhotoCard[] = [];
  private readonly cardMeshes: THREE.Mesh[] = [];
  private readonly meshToCard = new Map<THREE.Object3D, PhotoCard>();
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
  private cursor = '';

  // Просмотр открытой фотографии
  private selectedIndex = -1;
  private downClientX = 0;
  private downClientY = 0;
  private downPointerId = -1;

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
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();
  private readonly invQuat = new THREE.Quaternion();
  private readonly backColor = new THREE.Color(0x1a1c23);
  private readonly backInk = new THREE.Color(0xf2f0ea);

  constructor(options: PhotosSceneOptions) {
    this.panel = options.panel;
    this.track = options.track;
    this.stage = options.stage;
    this.heroTitle = options.heroTitle ?? null;
    this.viewerHud = options.viewerHud ?? null;
    this.onViewerChange = options.onViewerChange;
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());

    this.canvas = this.renderer.domElement;
    this.canvas.className = 'photos-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.stage.prepend(this.canvas);

    this.sharedGeo = new THREE.PlaneGeometry(1, 1, 16, 16);
    this.initCards(PHOTOS_DATA);
    void this.loadManifest();

    this.panel.addEventListener('scroll', this.onPanelScroll, { passive: true });
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    window.addEventListener('pointermove', this.onWindowPointerMove, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.viewerHud?.closeBtn.addEventListener('click', this.onCloseClick);

    this.resizeObserver = new ResizeObserver(() => {
      this.layoutPending = true;
      if (this.running) {
        this.layout();
        this.readScrollProgress();
      }
    });
    this.resizeObserver.observe(this.stage);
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

  public setTheme(isDark: boolean): void {
    this.isDark = isDark;
    this.backColor.set(isDark ? 0xe7e9ef : 0x1a1c23);
    this.backInk.set(isDark ? 0x16181f : 0xf2f0ea);

    for (const card of this.cards) {
      card.uniforms.uBackColor.value.copy(this.backColor);
      card.uniforms.uBackInk.value.copy(this.backInk);

      if (card.loadedImage && card.loadedCanvas && card.loadedTex) {
        drawFramedPhoto(
          card.loadedCanvas,
          card.loadedImage,
          card.item,
          card.index,
          this.cards.length,
          this.isDark
        );
        card.loadedTex.needsUpdate = true;
      } else {
        drawPlaceholderPhoto(
          card.placeholderCanvas,
          card.item,
          card.index,
          this.cards.length,
          this.isDark,
          card.aspect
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
    this.viewerHud?.root.classList.remove('is-open');
    this.onViewerChange?.(false);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.selectedIndex >= 0) this.closeViewer();
    this.renderer.setAnimationLoop(null);
    this.running = false;
    this.resizeObserver.disconnect();

    this.panel.removeEventListener('scroll', this.onPanelScroll);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointerleave', this.onPointerLeave);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.viewerHud?.closeBtn.removeEventListener('click', this.onCloseClick);

    for (const card of this.cards) {
      this.scene.remove(card.mesh);
      card.placeholderTex.dispose();
      card.loadedTex?.dispose();
      card.mat.dispose();
    }
    this.cards.length = 0;
    this.cardMeshes.length = 0;
    this.meshToCard.clear();
    this.sharedGeo.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  // ───────────────────────────── инициализация карточек ─────────────────────────────

  private initCards(items: readonly PhotoItem[] = PHOTOS_DATA): void {
    const total = items.length;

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
      drawPlaceholderPhoto(placeholderCanvas, item, index, total, this.isDark, aspect);
      const placeholderTex = new THREE.CanvasTexture(placeholderCanvas);
      placeholderTex.colorSpace = THREE.SRGBColorSpace;
      placeholderTex.anisotropy = this.anisotropy;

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
        uSheen: { value: new THREE.Vector2() },
        uBackColor: { value: this.backColor.clone() },
        uBackInk: { value: this.backInk.clone() },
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

      const card: PhotoCard = {
        index,
        item,
        mesh,
        mat,
        uniforms,
        placeholderCanvas,
        placeholderTex,
        loadedTex: null,
        loadedImage: null, loadedCanvas: null,
        aspect,
        baseW: dims.w,
        baseH: dims.h,
        seed,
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
      if (this.disposed) return;
      for (const card of this.cards) {
        if (card.loadedImage && card.loadedCanvas && card.loadedTex) {
          drawFramedPhoto(
            card.loadedCanvas,
            card.loadedImage,
            card.item,
            card.index,
            this.cards.length,
            this.isDark
          );
          card.loadedTex.needsUpdate = true;
        } else {
          drawPlaceholderPhoto(
            card.placeholderCanvas,
            card.item,
            card.index,
            this.cards.length,
            this.isDark,
            card.aspect
          );
          card.placeholderTex.needsUpdate = true;
        }
      }
    });
  }

  private loadRealTexture(card: PhotoCard, src: string): void {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      if (this.disposed || !this.cards.includes(card)) return;
      const canvas = document.createElement('canvas');
      const totalAspect = drawFramedPhoto(
        canvas,
        img,
        card.item,
        card.index,
        this.cards.length,
        this.isDark
      );
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = this.anisotropy;

      card.aspect = clamp(totalAspect, 0.55, 1.85);
      const dims = computeCardDims(card.aspect);
      card.baseW = dims.w;
      card.baseH = dims.h;
      card.uniforms.uCardSize.value.set(dims.w, dims.h);

      card.loadedImage = img;
      card.loadedCanvas = canvas;
      card.loadedTex?.dispose();
      card.loadedTex = tex;
      card.uniforms.uMap.value = tex;
    };
    img.src = src;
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

    for (const card of this.cards) {
      this.scene.remove(card.mesh);
      card.placeholderTex.dispose();
      card.loadedTex?.dispose();
      card.mat.dispose();
    }
    this.cards.length = 0;
    this.cardMeshes.length = 0;
    this.meshToCard.clear();

    this.initCards(items);
    this.snapInitialized = false;
    this.layoutPending = true;

    if (this.running) {
      this.layout();
      this.readScrollProgress();
    } else if (this.viewW > 1 && this.viewH > 1) {
      this.computeGridMetrics(this.viewW, this.viewH);
      this.snapInitialPositions();
    }

    this.setTheme(this.isDark);
    this.syncHeroTitleDOM();
  }

  // ───────────────────────────── адаптивная раскладка ─────────────────────────────

  private layout(): void {
    this.layoutPending = false;
    const rect = this.stage.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    this.viewW = w;
    this.viewH = h;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.setSize(w, h, false);

    const header = document.querySelector<HTMLElement>('.header');
    const hr = header?.getBoundingClientRect();
    this.topReservePx = hr && hr.height > 0 ? clamp(hr.bottom + 18, 62, h * 0.24) : 80;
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
    const topAlignedStart = centerShiftY + (overflowWorld > 0 ? overflowWorld * 0.5 : 0);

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
      this.lastFrameMs = performance.now();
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
  };

  private getGridReadyProgress(t: number): number {
    const hasOverflow = this.grid.overflowWorld > 0.05;
    return smootherstep(hasOverflow ? 0.62 : 0.68, hasOverflow ? 0.84 : 0.93, t);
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
   * Вычисляет целевую позу карточки на непрерывной кривой Hero -> 3D Ring -> Orthogonal Grid
   * со сферической интерполяцией кватернионов (Quaternion.slerp).
   */
  private evaluateCardMorph(
    card: PhotoCard,
    t: number,
    time: number
  ): { scale: number; archBend: number; gridWeight: number } {
    const n = Math.max(1, this.cards.length);
    const i = card.index;
    const amp = this.reducedMotion ? 0.25 : 1;
    const hasOverflow = this.grid.overflowWorld > 0.05;
    const at = time > 0 ? this.audioTime : 0;

    // Индивидуальный лёгкий стаггер карточки для живой хореографии перелёта
    const stagger = (i / n) * 0.065;
    const ringStart = 0.22 + stagger * 0.55;
    const ringFull = 0.42 + stagger * 0.55;
    const gridStart = (hasOverflow ? 0.58 : 0.65) + stagger * 0.6;
    const gridFull = (hasOverflow ? 0.82 : 0.92) + stagger * 0.6;

    const wRing = smootherstep(ringStart, ringFull, t);
    const wGrid = smootherstep(gridStart, Math.min(0.985, gridFull), t);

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

    const beatBoost = 1 + this.smoothBass * 1.15 + this.bassKick * 0.95;
    const driftX = Math.sin(at * s.bobFreq + s.bobPhase) * 0.13 * beatBoost * amp;
    const driftY = Math.cos(at * s.bobFreq * 0.83 + s.bobPhase) * 0.13 * beatBoost * amp;
    const radialPulse = 1 + (this.smoothBass * 0.12 + this.bassKick * 0.08) * amp;

    const zBase = THREE.MathUtils.lerp(-0.36, 0.18, s.depthLayer) * this.camDist;
    const zKick = (this.bassKick * 1.15 + this.smoothBass * 0.55) * (0.65 + s.depthLayer * 0.55) * amp;

    this.posHero.set(
      (s.anchorX * radialPulse + driftX) * halfVisW * 0.86,
      heroCenterY + (s.anchorY * radialPulse + driftY) * safeHalfH * 0.72,
      zBase + zKick + Math.cos(at * s.bobFreq * 0.8 + i) * 0.08 * amp
    );

    const dir = i % 2 === 0 ? 1 : -1;
    const kickTiltX = this.bassKick * 0.24 * dir * amp;
    const kickTiltY = (this.smoothMid * 0.22 + this.bassKick * 0.16) * (i % 3 === 0 ? 1 : -1) * amp;
    const kickTiltZ = (this.smoothBass * 0.18 + this.smoothHigh * 0.12) * dir * amp;

    this.tmpEuler.set(
      s.rx + Math.sin(at * 0.55 + s.bobPhase) * 0.16 * amp + Math.sin(at * s.rotSpeedX) * 0.08 * amp + kickTiltX,
      s.ry + Math.cos(at * 0.48 + i) * 0.2 * amp + Math.sin(at * s.rotSpeedY) * 0.08 * amp + kickTiltY,
      s.rz + Math.sin(at * 0.42 + i * 0.7) * 0.14 * amp + kickTiltZ,
      'XYZ'
    );
    this.quatHero.setFromEuler(this.tmpEuler);
    const scaleHero =
      clamp(Math.min(halfVisW, halfVisH) * 0.155, 0.52, 0.96) *
      (1 + this.bassKick * 0.065 * amp);

    // ── Фаза 2: 3D-Кольцо (вращающийся цилиндр из изогнутых листов бумаги) ──
    const ringRadius =
      clamp(Math.min(halfVisW * 0.64, halfVisH * 0.82), 3.6, 8.6) +
      (this.smoothBass * 0.55 + this.bassKick * 0.35) * amp;
    const ringSpin = (t - 0.24) * Math.PI * 2.65 + Math.sin(at * 0.42) * 0.035 * amp;
    const theta = (i / n) * Math.PI * 2 + ringSpin;

    const ringTiltX = THREE.MathUtils.degToRad(11) + Math.sin(t * Math.PI * 2) * 0.06 + -this.smoothNY * 0.05;
    const ringTiltZ = THREE.MathUtils.degToRad(-6.5) + Math.cos(t * Math.PI * 1.5) * 0.04 + -this.smoothNX * 0.04;
    this.tmpEuler.set(ringTiltX, 0, ringTiltZ, 'XYZ');
    this.ringAxisQuat.setFromEuler(this.tmpEuler);

    const localWaveY = Math.sin(theta * 2 + at * 0.7) * (0.22 + this.smoothBass * 0.18) * amp;
    this.posRing.set(Math.sin(theta) * ringRadius, localWaveY, Math.cos(theta) * ringRadius);
    this.posRing.applyQuaternion(this.ringAxisQuat);
    this.posRing.z -= ringRadius * 0.38;

    this.cardRingLocalQuat.setFromAxisAngle(Y_AXIS, theta);
    this.quatRing.multiplyQuaternions(this.ringAxisQuat, this.cardRingLocalQuat);

    const circumferenceSlot = (2 * Math.PI * ringRadius) / n;
    const scaleRing = clamp((circumferenceSlot * 0.82) / BASE_CARD_LONG_EDGE, 0.44, 0.88);
    const ringBend = 0.62 + clamp(this.scrollSpeed * 0.45 + this.bassKick * 0.32 * amp, 0, 0.55);

    // ── Фаза 3: Ровная ортогональная сетка (едва заметное покачивание под музыку) ──
    const slot = this.grid.slots[i];
    const gridPanT = hasOverflow ? smootherstep(0.83, 0.995, t) : 0;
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

    return { scale, archBend, gridWeight: wGrid };
  }

  private readonly frame = (nowMs: number): void => {
    if (this.disposed) return;
    const dt = clamp((nowMs - this.lastFrameMs) / 1000, 0.001, 0.05);
    this.lastFrameMs = nowMs;
    this.time += dt;

    // Сглаживание аудио-полос и выделение удара бочки
    const prevBass = this.smoothBass;
    this.smoothBass = damp(this.smoothBass, this.rawBass, 14, dt);
    this.smoothMid = damp(this.smoothMid, this.rawMid, 10, dt);
    this.smoothHigh = damp(this.smoothHigh, this.rawHigh, 12, dt);

    const kickDelta = Math.max(0, this.rawBass - prevBass) * 4.2;
    const kickTarget = clamp(Math.max(kickDelta, this.rawPulse * 0.85), 0, 1);
    this.bassKick = damp(this.bassKick, kickTarget, 15, dt);

    // Под бит полёт ускоряется, на паузе/в тишине плывёт спокойно
    this.audioTime += dt * (1 + this.smoothBass * 2.4 + this.smoothMid * 1.1);

    // Демпфированный прогресс скролла (одинаково плавный вперёд и назад)
    const prevT = this.smoothT;
    this.smoothT = damp(this.smoothT, this.rawScrollT, 8.5, dt);
    const instantSpeed = Math.abs(this.smoothT - prevT) / dt;
    this.scrollSpeed = damp(this.scrollSpeed, instantSpeed, 10, dt);

    this.syncHeroTitleDOM();

    // Параллакс: мышь (ПК) или гироскоп (телефоны и планшеты)
    const useGyro = performance.now() - this.gyroAt < 1500;
    const tx = useGyro ? this.gyroX : this.pointerNX;
    const ty = useGyro ? this.gyroY : this.pointerNY;
    this.smoothNX = damp(this.smoothNX, tx, 5, dt);
    this.smoothNY = damp(this.smoothNY, ty, 5, dt);
    this.pointerSpeedNorm = damp(this.pointerSpeedNorm, 0, 9, dt);

    if (this.hoverDirty) {
      this.updateHoverRaycast();
    }

    const viewerOpen = this.selectedIndex >= 0;
    let activeViewerCard: PhotoCard | null = null;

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
        const botPad = clamp(this.viewH * 0.15, 76, 126);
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

      // В полёте листы гнутся от звуковой волны и ловят лёгкий призматический всплеск на бите
      const flightWeight = (1 - morph.gridWeight) * (1 - clamp(card.focusProgress, 0, 1));
      const kickDir = card.index % 2 === 0 ? 1 : -1;
      const kickPrism = this.bassKick > 0.18 ? this.bassKick * 0.011 * flightWeight * kickDir : 0;

      // Вектор призматического motion-blur в UV; при остановке строго обнуляется в 0.0
      const uvVx = clamp((this.tmpVec.x / worldCardW) * 0.022 + kickPrism, -0.028, 0.028);
      const uvVy = clamp((this.tmpVec.y / worldCardH) * 0.022, -0.028, 0.028);
      const uvSpeed = Math.hypot(uvVx, uvVy);
      if (uvSpeed < 0.00045) {
        card.uniforms.uMotionVec.value.set(0, 0);
      } else {
        card.uniforms.uMotionVec.value.set(uvVx, uvVy);
      }

      const audioFlexZ = (this.bassKick * 1.15 + this.smoothBass * 0.45) * flightWeight * kickDir;
      card.uniforms.uVelLocal.value.set(
        clamp(this.tmpVec.x * 0.045, -1.4, 1.4),
        clamp(this.tmpVec.y * 0.045, -1.4, 1.4),
        clamp(this.tmpVec.z * 0.045 + (this.rawScrollT - this.smoothT) * 2.2 + audioFlexZ, -1.6, 1.6)
      );

      // Плавная реакция бумаги на курсор
      const allowHover = !viewerOpen || isSelected;
      const hTarget = allowHover && this.hoveredIndex === card.index ? 1 : 0;
      card.hoverStrength = damp(card.hoverStrength, hTarget, hTarget > 0 ? 14 : 7, dt);
      card.hoverUV.lerp(card.targetHoverUV, 1 - Math.exp(-16 * dt));
      card.cursorSpeed = damp(card.cursorSpeed, hTarget > 0 ? this.pointerSpeedNorm : 0, 10, dt);

      // Затемнение и расфокус остальных карточек в шейдере, когда открыт просмотрщик
      const dimTarget = viewerOpen && !isSelected ? 1 : 0;
      card.viewerDim = damp(card.viewerDim, dimTarget, 9, dt);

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
      card.mesh.renderOrder = card.focusProgress > 0.02 ? 10 : 1;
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
    hud.closeBtn.style.left = `${closeX.toFixed(1)}px`;
    hud.closeBtn.style.top = `${closeY.toFixed(1)}px`;

    const metaX = clamp(bottomCenterX, 120, this.viewW - 120);
    const metaY = clamp(bottomCenterY + 14, 60, this.viewH - 46);
    hud.metaWrap.style.left = `${metaX.toFixed(1)}px`;
    hud.metaWrap.style.top = `${metaY.toFixed(1)}px`;
  }

  private updateCursor(): void {
    const gridClickable = this.getGridReadyProgress(this.smoothT) >= 0.78 || this.rawScrollT >= 0.85;
    let next = '';
    if (this.selectedIndex >= 0) {
      next = this.hoveredIndex === this.selectedIndex ? 'default' : 'zoom-out';
    } else if (gridClickable && this.hoveredIndex >= 0) {
      next = 'pointer';
    }
    if (next !== this.cursor) {
      this.cursor = next;
      this.canvas.style.cursor = next;
    }
  }

  // ───────────────────────────── пикинг и ввод ─────────────────────────────

  private pickCard(clientX: number, clientY: number): { index: number; uv: THREE.Vector2 | null } {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { index: -1, uv: null };

    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this.ndc, this.camera);

    if (this.selectedIndex >= 0) {
      const selected = this.cards[this.selectedIndex];
      if (!selected) return { index: -1, uv: null };
      const hits = this.raycaster.intersectObject(selected.mesh, false);
      const hit = hits[0];
      return hit ? { index: selected.index, uv: hit.uv ?? null } : { index: -1, uv: null };
    }

    const hits = this.raycaster.intersectObjects(this.cardMeshes, false);
    const hit = hits[0];
    if (!hit) return { index: -1, uv: null };

    const card = this.meshToCard.get(hit.object);
    return card ? { index: card.index, uv: hit.uv ?? null } : { index: -1, uv: null };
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
      this.viewerHud.root.classList.add('is-open');
    }

    this.onViewerChange?.(true);
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.downPointerId = e.pointerId;
    this.downClientX = e.clientX;
    this.downClientY = e.clientY;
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
    this.hoverDirty = true;
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.downPointerId) return;
    this.downPointerId = -1;

    const moved = Math.hypot(e.clientX - this.downClientX, e.clientY - this.downClientY);
    const slop = e.pointerType === 'mouse' ? 7 : 13;
    if (moved > slop) return;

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

  private readonly onCloseClick = (e: MouseEvent): void => {
    e.preventDefault();
    e.stopPropagation();
    this.closeViewer();
  };

  private readonly onWindowPointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    this.pointerNX = clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
    this.pointerNY = clamp(-((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1), -1, 1);
  };

  private readonly onVisibilityChange = (): void => {
    this.syncLoop();
  };

  private readonly onContextLost = (e: Event): void => {
    e.preventDefault();
  };
}
