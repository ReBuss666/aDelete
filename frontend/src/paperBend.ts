import * as THREE from 'three';

/**
 * Общие параметры и GLSL-шейдеры физического прогиба плотной фотобумаги.
 * Используются одновременно в `photos3d.ts` (04 // Photos) и `meMedia3d.ts` (02 // Me),
 * чтобы карточки в обоих разделах гнулись, откликались на курсор и бликовали 1-в-1.
 */

export const PAPER_BASE_LONG_EDGE = 4.5;
export const PAPER_GRID_MICRO_TILT = THREE.MathUtils.degToRad(1.15);
export const PAPER_HOVER_TILT_MAX = 0.14;
export const PAPER_HOVER_LIFT_Z = 0.55;
export const PAPER_HOVER_SCALE_BOOST = 0.03;
export const PAPER_PRESS_LIFT_DIP = 0.24;
export const PAPER_PRESS_SCALE_DIP = 0.014;

export function paperClamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function paperDamp(current: number, target: number, rate: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

/**
 * Общая функция деформации вершин и аналитического расчёта нормали фотобумаги.
 * Повторяет точную физику `Photos`:
 *  - дуговой изгиб (`uArchBend`)
 *  - упругий прогиб краёв от скорости движения / скролла (`uVelLocal`)
 *  - живая вмятина под точкой курсора/пальца + усиление при нажатии (`uPressStrength`) + бегущая волна (`uCursorSpeed`)
 */
export const PAPER_BEND_VERTEX_FUNCS_GLSL = /* glsl */ `
  struct PaperBendResult {
    vec3 pos;
    vec3 normal;
  };

  PaperBendResult evalPaperBend(
    vec3 basePos,
    vec2 uvCoord,
    vec2 cardSize,
    float archBend,
    vec3 velLocal,
    vec2 hoverUV,
    float hoverStrength,
    float pressStrength,
    float cursorSpeed,
    float timeSec
  ) {
    vec3 p = basePos;

    // Дуговой изгиб плотной фотобумаги (с сохранением центра масс)
    float halfW = max(0.001, cardSize.x * 0.5);
    float nx = p.x * 2.0;
    float archZ = -archBend * (nx * nx - 0.333) * halfW * 0.55;

    // Упругий прогиб краёв листа от сопротивления воздуха при ускорении/скролле
    float edgeR2 = dot(p.xy, p.xy) * 4.0;
    float dragZ = -clamp(velLocal.z, -1.6, 1.6) * edgeR2 * 0.22
      - clamp(velLocal.y, -1.4, 1.4) * p.y * 0.28
      - clamp(velLocal.x, -1.4, 1.4) * p.x * 0.24;

    // Живая реакция бумаги под курсором / пальцем (мягкая вмятина + продавливание при нажатии + бегущая волна)
    float minSide = min(cardSize.x, cardSize.y);
    float distUv = distance(uvCoord, hoverUV);
    float pressBoost = 1.0 + pressStrength * 0.72;
    float dent = exp(-distUv * distUv * 13.0) * hoverStrength * pressBoost;
    float pressCup = exp(-distUv * distUv * 4.8) * pressStrength;
    float wave = sin(distUv * 17.0 - timeSec * 6.5) * exp(-distUv * 4.2) * cursorSpeed * hoverStrength;
    float hoverZ = (-0.095 * dent - 0.036 * pressCup + 0.065 * wave) * minSide;

    p.z += archZ + dragZ + hoverZ;

    // Аналитическая оценка наклона нормали для естественного сатинового блика бумаги
    float dzdx = (-archBend * 2.0 * nx * 0.55 - clamp(velLocal.x, -1.4, 1.4) * 0.24) / max(0.5, cardSize.x);
    float dzdy = (-clamp(velLocal.y, -1.4, 1.4) * 0.28) / max(0.5, cardSize.y);
    if (hoverStrength > 0.001 || pressStrength > 0.001) {
      vec2 dUv = uvCoord - hoverUV;
      float g = 2.47 * dent + 0.35 * pressCup;
      dzdx += dUv.x * g;
      dzdy += dUv.y * g;
    }

    PaperBendResult res;
    res.pos = p;
    res.normal = normalize(vec3(-dzdx, -dzdy, 1.0));
    return res;
  }
`;

/** Общий SDF скруглённого прямоугольника и sRGB-кодировка для фрагментных шейдеров. */
export const PAPER_SDF_AND_SRGB_GLSL = /* glsl */ `
  float roundedBoxSDF(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  vec3 linearToSrgb(vec3 c) {
    vec3 clamped = clamp(c, 0.0, 1.0);
    return mix(
      clamped * 12.92,
      1.055 * pow(max(clamped, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
      step(vec3(0.0031308), clamped)
    );
  }
`;
