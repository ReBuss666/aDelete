#ifndef SHADERS_H
#define SHADERS_H

// Общий вершинный шейдер для всех проходов
const char *VERTEX_SHADER_SRC = R"glsl(
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
}
)glsl";

// PASS 1: Мягкие органичные цветовые пятна + плавная диагональная S-волна (aurora flow)
const char *BASE_BLOB_FRAG_SRC = R"glsl(
precision highp float;
varying vec2 v_uv;

uniform float u_flow;
uniform float u_time;
uniform float u_seed;
uniform float u_huePhase;
uniform float u_darkMode;
uniform float u_pageOffset;
uniform float u_audioBass;
uniform float u_audioMid;
uniform float u_audioPulse;
uniform float u_audioRot;
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

float rand(float n) {
    return fract(sin(n * 127.1 + 311.7) * 43758.5453);
}

float shapeEllipse(vec2 p, vec2 scale) {
    vec2 q = p / scale;
    return exp(-dot(q, q) * 3.2);
}

float shapeStripe(vec2 p, float width) {
    return exp(-(p.y * p.y) / (width * width));
}

float shapeTriangle(vec2 p, float size) {
    const float k = 1.7320508; // sqrt(3)
    p.x = abs(p.x) - size;
    p.y = p.y + size / k;
    if (p.x + k * p.y > 0.0) {
        p = vec2(p.x - k * p.y, -k * p.x - p.y) * 0.5;
    }
    p.x -= clamp(p.x, -2.0 * size, 0.0);
    float d = -length(p) * sign(p.y);
    return smoothstep(0.28, -0.06, d);
}

mat2 rot2d(float a) {
    float s = sin(a), c = cos(a);
    return mat2(c, -s, s, c);
}

// Плавная диагональная световая лента / S-образная волна (aurora flow):
// строго монотонный широкий гауссов спад без вычитаний, внутренних дыр и резких порогов
float shapeAuroraRibbon(vec2 uv, float t, float seed, float pageOffset, float bass, float mid) {
    float baseAngle = -0.52 + 0.16 * sin(seed * 1.9 + t * 0.13) + pageOffset * 0.055;
    vec2 p = rot2d(baseAngle) * (uv - 0.5);
    p.x += 0.12 * sin(t * 0.21 + seed * 1.3) - pageOffset * 0.09;
    p.y += 0.10 * cos(t * 0.18 + seed * 2.1);

    float phase = t * 0.40 + seed * 2.9;
    float curveY =
        0.15 * sin(p.x * 3.0 + phase) +
        0.065 * sin(p.x * 1.65 - phase * 0.68) +
        0.055 * p.x * p.x * cos(seed + t * 0.16);

    float d = p.y - curveY;
    float width = 0.24 + 0.045 * sin(p.x * 1.9 + t * 0.32 + seed) + bass * 0.05 + mid * 0.03;
    float crossFalloff = exp(-(d * d) / (width * width));
    float endFalloff = exp(-(p.x * p.x) * 1.25);
    return crossFalloff * endFalloff;
}

vec3 hueShift(vec3 color, float angle) {
    const vec3 k = vec3(0.57735, 0.57735, 0.57735);
    float c = cos(angle);
    return color * c + cross(k, color) * sin(angle) + k * dot(k, color) * (1.0 - c);
}

vec3 evalScene(vec2 uv, float s, float t, vec3 c0, vec3 c1, vec3 c2, vec3 c3) {
    vec3 col = c0;
    float strength = clamp(mix(0.74, 0.92, u_darkMode) + u_audioBass * 0.06, 0.0, 0.96);

    for (int i = 0; i < 5; i++) {
        float id = s * 31.7 + float(i) * 13.3;

        vec2 pos = vec2(
            0.14 + 0.72 * rand(id + 1.0) + 0.14 * sin(t * (0.38 + 0.28 * rand(id + 2.0)) + id),
            0.14 + 0.72 * rand(id + 3.0) + 0.14 * cos(t * (0.38 + 0.28 * rand(id + 4.0)) + id)
        );

        float rotDir = (i == 0 || i == 2 || i == 4) ? 1.0 : -0.85;
        float angle = rand(id + 5.0) * 6.2831 + t * (rand(id + 6.0) - 0.5) * 0.24 + u_audioRot * rotDir;
        vec2 p = rot2d(angle) * (uv - pos);

        float stretch = 1.0 + u_audioMid * 0.34 + u_audioPulse * 0.18;
        vec2 sp = (i == 0 || i == 2) ? vec2(p.x / stretch, p.y * stretch) : vec2(p.x * stretch, p.y / stretch);
        float sizeBoost = 1.0 + u_audioBass * 0.30 + u_audioPulse * 0.20;

        float kind = rand(id + 7.0);
        float mask = 0.0;
        if (kind < 0.42) {
            vec2 sc = vec2(0.20 + 0.32 * rand(id + 8.0), 0.12 + 0.24 * rand(id + 9.0)) * sizeBoost;
            mask = shapeEllipse(sp, sc);
        } else if (kind < 0.76) {
            float w = (0.12 + 0.14 * rand(id + 8.0)) * sizeBoost;
            mask = shapeStripe(sp, w);
        } else {
            float sz = (0.19 + 0.22 * rand(id + 8.0)) * sizeBoost;
            mask = shapeTriangle(sp, sz);
        }

        if (i == 0)      col = mix(col, c1, mask * strength);
        else if (i == 1) col = mix(col, c2, mask * strength * 0.92);
        else if (i == 2) col = mix(col, c3, mask * strength * 0.88);
        else if (i == 3) col = mix(col, mix(c1, c3, 0.5), mask * strength * 0.58);
        else             col = mix(col, c0, mask * mix(0.48, 0.76, u_darkMode));
    }

    // Мягкая диагональная световая лента / aurora-волна поверх базовых пятен (без клиппинга и без чёрных дыр)
    float ribbon = shapeAuroraRibbon(uv, t, s, u_pageOffset, u_audioBass, u_audioMid);
    vec3 ribbonTint = mix(mix(c2, c3, 0.48), mix(c1, c2, 0.55), 0.5 + 0.5 * sin(s * 1.7 + t * 0.25));
    vec3 softRibbonCol = mix(ribbonTint, vec3(0.94, 0.93, 0.92), mix(0.14, 0.10, u_darkMode));
    col = mix(col, softRibbonCol, ribbon * mix(0.46, 0.56, u_darkMode));

    return clamp(col, 0.0, 0.98);
}

void main() {
    vec2 uv = v_uv;
    float t = u_flow;

    vec3 c1 = clamp(hueShift(u_c1, u_huePhase), 0.0, 1.0);
    vec3 c2 = clamp(hueShift(u_c2, u_huePhase * 1.08 + 0.35), 0.0, 1.0);
    vec3 c3 = clamp(hueShift(u_c3, u_huePhase * 0.92 - 0.35), 0.0, 1.0);

    float phase = u_time / 18.0 + u_seed;
    float sceneA = floor(phase);
    float sceneB = sceneA + 1.0;
    float blend = smoothstep(0.0, 1.0, fract(phase));

    vec3 colA = evalScene(uv, sceneA, t, u_c0, c1, c2, c3);
    vec3 colB = evalScene(uv, sceneB, t, u_c0, c1, c2, c3);
    vec3 col = mix(colA, colB, blend);

    gl_FragColor = vec4(col, 1.0);
}
)glsl";

// PASS 2: Kawase Blur
const char *KAWASE_BLUR_FRAG_SRC = R"glsl(
precision highp float;
varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2 u_texelSize;
uniform float u_offset;

void main() {
    vec2 off = u_texelSize * (u_offset + 0.5);
    vec4 sum = texture2D(u_tex, v_uv + vec2( off.x,  off.y));
    sum     += texture2D(u_tex, v_uv + vec2(-off.x,  off.y));
    sum     += texture2D(u_tex, v_uv + vec2( off.x, -off.y));
    sum     += texture2D(u_tex, v_uv + vec2(-off.x, -off.y));
    gl_FragColor = sum * 0.25;
}
)glsl";

// PASS 3: Чистый жидкий Domain Warping + глубокая атмосфера Dark/Light (без белых колец, дуг и ряби)
const char *WARP_FINAL_FRAG_SRC = R"glsl(
precision highp float;
varying vec2 v_uv;

uniform sampler2D u_tex;
uniform float u_flow;
uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform vec2 u_mouseVel;
uniform vec2 u_scrollPos;
uniform float u_distortion;
uniform float u_swirl;
uniform float u_darkMode;
uniform float u_pageOffset;
uniform float u_audioBass;
uniform float u_audioMid;
uniform float u_audioHigh;
uniform float u_audioPulse;
uniform float u_audioRot;
uniform vec2 u_audioStretch;
uniform float u_reducedMotion;

// Чистый безполосный шум (Dave Hoskins hash) для тонкого film grain
float filmNoise(vec2 p, float t) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33 + fract(t) * 19.19);
    return fract((p3.x + p3.y) * p3.z);
}

mat2 rot2d(float a) {
    float s = sin(a), c = cos(a);
    return mat2(c, -s, s, c);
}

void main() {
    vec2 uv = v_uv;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 centered = (uv - 0.5) * vec2(aspect, 1.0);
    float motion = 1.0 - u_reducedMotion;

    // 1. Завихрение (vortex) + мягкое жидкое дыхание от музыки
    float dist = length(centered);
    float swirlAngle = u_swirl * exp(-dist * 1.45) * 2.6 * motion;
    float audioSpin = (u_audioRot * 0.45 + (u_audioPulse * 0.34 + u_audioMid * 0.15) * exp(-dist * 1.15)) * motion;
    centered = rot2d(swirlAngle + audioSpin) * centered;

    float audioZoom = 1.0 + (u_audioBass * 0.18 + u_audioPulse * 0.16) * motion;
    centered /= audioZoom;
    centered *= 1.0 - u_audioPulse * exp(-dist * 1.7) * 0.11 * motion;

    float sAmt = 1.0 + u_audioStretch.x * motion;
    vec2 sCoord = rot2d(u_audioStretch.y) * centered;
    sCoord = vec2(sCoord.x / sAmt, sCoord.y * sAmt);
    centered = rot2d(-u_audioStretch.y) * sCoord;

    // 2. Лёгкая линза от скролла и параллакс мыши
    centered *= 1.0 + u_distortion * dot(centered, centered) * 0.22 * motion;
    centered -= u_mouse * 0.015 * motion;
    centered.x += u_pageOffset * 0.28;

    // 3. Живой Domain Warping + ленивый 2D-скролл
    float t = u_flow * 0.95;
    vec2 q = centered * 1.45 + u_scrollPos * 0.65;

    vec2 warp1 = vec2(
        sin(q.y * 2.2 + t) + cos(q.x * 1.7 - t * 0.85),
        cos(q.x * 2.1 + t * 0.95) - sin(q.y * 1.8 + t * 0.75)
    ) * (0.21 * (1.0 + (u_audioBass * 0.45 + u_audioMid * 0.38) * motion));

    vec2 r = q + warp1;
    vec2 warp2 = vec2(
        sin(r.x * 2.8 - r.y * 2.1 + t * 1.25),
        cos(r.x * 2.0 + r.y * 2.7 - t * 1.05)
    ) * (0.125 * (1.0 + (u_audioHigh * 0.70 + u_audioPulse * 0.44) * motion));

    vec2 sampleUv = (centered + warp1 * 0.9 + warp2) / vec2(aspect, 1.0) + 0.5 + u_scrollPos;
    sampleUv = abs(fract(sampleUv * 0.5 + 0.5) * 2.0 - 1.0);

    // 4. Мягкая широкая волна-натяжение за курсором
    vec2 mouseUv = u_mouse * 0.5 + 0.5;
    vec2 toMouse = (v_uv - mouseUv) * vec2(aspect, 1.0);
    float waveMask = exp(-dot(toMouse, toMouse) * 4.5);

    vec2 baseUv = sampleUv - u_mouseVel * waveMask * 0.24 * motion;
    vec3 color = texture2D(u_tex, baseUv).rgb;

    // Светлая тема: тёплая минерально-бумажная глубина с мягким пигментом (алгебраическая гамма без дорогих pow)
    float lightVig = smoothstep(1.55, 0.12, dist);
    vec3 warmPaper = vec3(0.922, 0.912, 0.892);
    vec3 safeCol = max(color, 0.0);
    vec3 lightPigment = safeCol * mix(vec3(1.0), safeCol, 0.14);
    vec3 lightCol = mix(warmPaper, lightPigment, 0.74 + 0.14 * lightVig);

    // Тёмная тема: глубокие провалы + мягкие шёлковые переливы
    float vig = smoothstep(1.45, 0.15, dist);
    vec3 darkBase = safeCol * mix(vec3(1.0), safeCol, 0.34);
    vec3 darkCol = darkBase * (0.56 + 0.72 * vig + (u_audioPulse * 0.14 + u_audioBass * 0.08) * motion);
    float ribbonGlow = smoothstep(0.10, 0.32, warp2.x - warp2.y) * (0.09 + (u_audioHigh * 0.11 + u_audioPulse * 0.08) * motion);
    darkCol += vec3(ribbonGlow) * (0.4 + safeCol);

    vec3 finalColor = mix(lightCol, darkCol, u_darkMode);

    // Быстрый безветвленный film grain (24 fps, без лишней тригонометрии)
    float grainFrame = floor(u_time * 24.0) * 0.0713 * motion;
    float grain = filmNoise(gl_FragCoord.xy, grainFrame) - 0.5;
    finalColor += grain * 0.028;

    gl_FragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
}
)glsl";

#endif // SHADERS_H
