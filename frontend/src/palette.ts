export type RGB = [number, number, number];

export interface PearlPalette {
  colors: [RGB, RGB, RGB, RGB];
  cssBg: string;
  cssAccent: string;
  accentHue: number;
}

const RAD_TO_DEG = 180 / Math.PI;
const ACCENT_MIN_INTERVAL_MS = 95;
let lastAppliedHue = Number.NaN;
let lastAccentUpdateMs = -1e9;

function hslToRgb(h: number, s: number, l: number): RGB {
  const hue = ((h % 360) + 360) % 360;
  const sat = s / 100;
  const light = l / 100;

  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;

  let r = 0, g = 0, b = 0;
  if (hue < 60) { r = c; g = x; }
  else if (hue < 120) { r = x; g = c; }
  else if (hue < 180) { g = c; b = x; }
  else if (hue < 240) { g = x; b = c; }
  else if (hue < 300) { r = x; b = c; }
  else { r = c; b = x; }

  return [r + m, g + m, b + m];
}

function getLuminance([r, g, b]: RGB): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function rgbToCss([r, g, b]: RGB): string {
  return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
}

export function generatePearlPalette(isDark = false): PearlPalette {
  const baseHue = Math.random() * 360;

  const raw: RGB[] = isDark
    ? [
      hslToRgb(baseHue, 18, 2.5 + Math.random() * 2.0),                       // почти чёрный провал
      hslToRgb(baseHue, 68 + Math.random() * 14, 34 + Math.random() * 8),     // глубокий основной цвет
      hslToRgb(baseHue + 34, 62 + Math.random() * 14, 48 + Math.random() * 8),// яркая лента
      hslToRgb(baseHue - 24, 35 + Math.random() * 15, 66 + Math.random() * 8),// светлый шёлковый блик
    ]
    : [
      hslToRgb(36 + (baseHue % 24) - 12, 16 + Math.random() * 6, 91.2 + Math.random() * 1.4), // тёплая минеральная бумага вместо стерильного белого
      hslToRgb(baseHue + 12, 54 + Math.random() * 14, 64 + Math.random() * 6),                // плотный основной пигмент
      hslToRgb(baseHue + 122, 56 + Math.random() * 14, 62 + Math.random() * 6),               // контрастная лента
      hslToRgb(baseHue + 232, 50 + Math.random() * 14, 66 + Math.random() * 6),               // мягкий оптический акцент
    ];

  raw.sort((a, b) => (isDark ? getLuminance(a) - getLuminance(b) : getLuminance(b) - getLuminance(a)));

  const colors = raw as [RGB, RGB, RGB, RGB];
  const accentHue = (baseHue + 15) % 360;
  const accentLight = isDark ? 72 : 34;

  return {
    colors,
    cssBg: rgbToCss(colors[0]),
    cssAccent: `hsl(${Math.round(accentHue)}, 62%, ${accentLight}%)`,
    accentHue,
  };
}

export function applyPearlPalette(palette: PearlPalette): void {
  lastAppliedHue = Number.NaN;
  lastAccentUpdateMs = -1e9;
  document.documentElement.style.setProperty('--bg-main', palette.cssBg);
  document.documentElement.style.setProperty('--accent', palette.cssAccent);

  const [c0, c1, c2, c3] = palette.colors;
  window.setPalette?.(
    c0[0], c0[1], c0[2],
    c1[0], c1[1], c1[2],
    c2[0], c2[1], c2[2],
    c3[0], c3[1], c3[2]
  );
}

export function updateAccentByPhase(
  baseAccentHue: number,
  phaseRad: number,
  isDark: boolean,
  nowMs = performance.now()
): string | null {
  const hue = (((baseAccentHue + phaseRad * RAD_TO_DEG) % 360) + 360) % 360;
  const quantizedHue = (Math.round(hue / 2) * 2) % 360;

  if (quantizedHue === lastAppliedHue || nowMs - lastAccentUpdateMs < ACCENT_MIN_INTERVAL_MS) {
    return null;
  }
  lastAppliedHue = quantizedHue;
  lastAccentUpdateMs = nowMs;

  const light = isDark ? 72 : 34;
  const accentCss = `hsl(${quantizedHue}, 62%, ${light}%)`;
  document.documentElement.style.setProperty('--accent', accentCss);

  const glitchLight = isDark ? 64 : 52;
  document.documentElement.style.setProperty('--glitch-a', `hsl(${(quantizedHue + 25) % 360}, 85%, ${glitchLight}%)`);
  document.documentElement.style.setProperty('--glitch-b', `hsl(${(quantizedHue + 205) % 360}, 85%, ${glitchLight}%)`);
  return accentCss;
}
