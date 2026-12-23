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

// PASS 1: Контрастные световые облака + тёмный/минеральный провал
const char *BASE_BLOB_FRAG_SRC = R"glsl(
precision highp float;
varying vec2 v_uv;

uniform float u_flow;
uniform float u_time;
uniform float u_seed;
uniform float u_huePhase;
uniform float u_darkMode;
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
    return smoothstep(0.22, -0.04, d);
}

mat2 rot2d(float a) {
    float s = sin(a), c = cos(a);
    return mat2(c, -s, s, c);
}

vec3 hueShift(vec3 color, float angle) {
    const vec3 k = vec3(0.57735, 0.57735, 0.57735);
    float c = cos(angle);
    return color * c + cross(k, color) * sin(angle) + k * dot(k, color) * (1.0 - c);
}

vec3 evalScene(vec2 uv, float s, float t, vec3 c0, vec3 c1, vec3 c2, vec3 c3) {
    vec3 col = c0;
    // В светлой теме даём фигурам заметную пигментную плотность вместо стерильной выбеленности
    float strength = clamp(mix(0.76, 0.96, u_darkMode) + u_audioBass * 0.09, 0.0, 1.0);

    for (int i = 0; i < 4; i++) {
        float id = s * 31.7 + float(i) * 13.3;

        vec2 pos = vec2(
            0.15 + 0.70 * rand(id + 1.0) + 0.14 * sin(t * (0.4 + 0.3 * rand(id + 2.0)) + id),
            0.15 + 0.70 * rand(id + 3.0) + 0.14 * cos(t * (0.4 + 0.3 * rand(id + 4.0)) + id)
        );

        float rotDir = (i == 0 || i == 2) ? 1.0 : -0.85;
        float angle = rand(id + 5.0) * 6.2831 + t * (rand(id + 6.0) - 0.5) * 0.25 + u_audioRot * rotDir;
        vec2 p = rot2d(angle) * (uv - pos);

        float stretch = 1.0 + u_audioMid * 0.38 + u_audioPulse * 0.22;
        vec2 sp = (i == 0 || i == 2) ? vec2(p.x / stretch, p.y * stretch) : vec2(p.x * stretch, p.y / stretch);
        float sizeBoost = 1.0 + u_audioBass * 0.36 + u_audioPulse * 0.26;

        float kind = rand(id + 7.0);
        float mask = 0.0;
        if (kind < 0.34) {
            vec2 sc = vec2(0.18 + 0.32 * rand(id + 8.0), 0.10 + 0.24 * rand(id + 9.0)) * sizeBoost;
            mask = shapeEllipse(sp, sc);
        } else if (kind < 0.68) {
            float w = (0.09 + 0.14 * rand(id + 8.0)) * sizeBoost;
            mask = shapeStripe(sp, w);
        } else {
            float sz = (0.18 + 0.24 * rand(id + 8.0)) * sizeBoost;
            mask = shapeTriangle(sp, sz);
        }

        if (i == 0)      col = mix(col, c1, mask * strength);
        else if (i == 1) col = mix(col, c2, mask * strength * 0.94);
        else if (i == 2) col = mix(col, c3, mask * strength * 0.90);
        else             col = mix(col, c0, mask * mix(0.62, 0.92, u_darkMode));
    }

    return col;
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

// PASS 3: Domain Warping + графичные оптические фигуры + реактивные волны (Music / Photos / Contact) + Light-фактура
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
uniform float u_audioRipplePhase;
uniform float u_photoFlowVel;
uniform float u_photoFlowPos;
uniform float u_photoLoopPulse;
uniform vec2 u_pulseCenter;
uniform vec4 u_pulseWaves; // x = ampA, y = radiusA, z = ampB, w = radiusB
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

// Радиальная волна давления от корпуса пейджера (Contact)
void evalPressureWave(vec2 toOrigin, float dist, float amp, float radius, inout vec2 disp, inout float glow) {
    if (amp <= 0.001) return;
    float d = dist - radius;
    float band = exp(-(d * d) * 34.0);
    float inner = exp(-(d * d) * 95.0);
    vec2 dir = dist > 0.0005 ? (toOrigin / dist) : vec2(0.0);
    // Упругое радиальное смещение + тонкий световой гребень
    disp += dir * (sin(d * 18.0) * 0.45 + 0.55) * band * amp * 0.068;
    glow += inner * amp * 0.42;
}

void main() {
    vec2 uv = v_uv;
    float aspect = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 centered = (uv - 0.5) * vec2(aspect, 1.0);
    float motion = 1.0 - u_reducedMotion;

    // 1. Завихрение (vortex) + живое вращение, увеличение и растяжение от музыки
    float dist = length(centered);
    float swirlAngle = u_swirl * exp(-dist * 1.45) * 2.6 * motion;
    float audioSpin = (u_audioRot * 0.48 + (u_audioPulse * 0.36 + u_audioMid * 0.16) * exp(-dist * 1.15)) * motion;
    centered = rot2d(swirlAngle + audioSpin) * centered;

    float audioEnergy = clamp(u_audioBass * 0.72 + u_audioPulse * 0.58, 0.0, 1.2) * motion;
    float audioZoom = 1.0 + (u_audioBass * 0.20 + u_audioPulse * 0.18) * motion;
    centered /= audioZoom;
    centered *= 1.0 - u_audioPulse * exp(-dist * 1.7) * 0.12 * motion;

    float sAmt = 1.0 + u_audioStretch.x * motion;
    vec2 sCoord = rot2d(u_audioStretch.y) * centered;
    sCoord = vec2(sCoord.x / sAmt, sCoord.y * sAmt);
    centered = rot2d(-u_audioStretch.y) * sCoord;

    // 2. Реакция на скролл и закольцовывание Photos (инерционное смещение/вытяжение)
    float pVel = clamp(u_photoFlowVel, -1.6, 1.6) * motion;
    float pLoop = clamp(u_photoLoopPulse, 0.0, 1.0) * motion;
    centered.y += u_photoFlowPos * 0.18 * motion;
    centered.y /= 1.0 + abs(pVel) * 0.14;
    centered.x *= 1.0 + abs(pVel) * 0.06;
    // Мягкий фазовый перекат при прохождении шва закольцовывания ленты фото
    float loopWave = sin(dist * 10.5 - pLoop * 6.28318) * exp(-dist * 1.2) * pLoop;
    centered += (dist > 0.001 ? centered / dist : vec2(0.0)) * loopWave * 0.042;

    // 3. Деликатная концентрическая рябь от центра кассеты в такт биту (Music)
    float rippleMask = exp(-dist * 1.65) * smoothstep(0.03, 0.24, dist);
    float musicRipple = sin(dist * 20.0 - u_audioRipplePhase) * rippleMask * audioEnergy;
    vec2 radialDir = dist > 0.0005 ? (centered / dist) : vec2(0.0);
    centered -= radialDir * musicRipple * 0.022;

    // 4. Радиальные волны давления от двух «бзз-бзз» пейджера (Contact)
    vec2 toPager = (uv - u_pulseCenter) * vec2(aspect, 1.0);
    float pagerDist = length(toPager);
    vec2 pagerDisp = vec2(0.0);
    float pagerGlow = 0.0;
    evalPressureWave(toPager, pagerDist, u_pulseWaves.x * motion, u_pulseWaves.y, pagerDisp, pagerGlow);
    evalPressureWave(toPager, pagerDist, u_pulseWaves.z * motion, u_pulseWaves.w, pagerDisp, pagerGlow);

    // 5. Лёгкая линза от скролла и параллакс мыши
    centered *= 1.0 + u_distortion * dot(centered, centered) * 0.22 * motion;
    centered -= u_mouse * 0.015 * motion;
    centered.x += u_pageOffset * 0.28;

    // 6. Живой Domain Warping + ленивый 2D-скролл
    float t = u_flow * 0.95;
    vec2 q = centered * 1.45 + u_scrollPos * 0.65 + vec2(0.0, u_photoFlowPos * 0.24 * motion);

    vec2 warp1 = vec2(
        sin(q.y * 2.2 + t) + cos(q.x * 1.7 - t * 0.85),
        cos(q.x * 2.1 + t * 0.95) - sin(q.y * 1.8 + t * 0.75)
    ) * (0.21 * (1.0 + (u_audioBass * 0.48 + u_audioMid * 0.42) * motion));

    vec2 r = q + warp1;
    vec2 warp2 = vec2(
        sin(r.x * 2.8 - r.y * 2.1 + t * 1.25),
        cos(r.x * 2.0 + r.y * 2.7 - t * 1.05)
    ) * (0.125 * (1.0 + (u_audioHigh * 0.75 + u_audioPulse * 0.48) * motion));

    vec2 sampleUv = (centered + warp1 * 0.9 + warp2 - pagerDisp) / vec2(aspect, 1.0) + 0.5 + u_scrollPos;
    sampleUv = abs(fract(sampleUv * 0.5 + 0.5) * 2.0 - 1.0);

    // 7. Мягкая широкая волна-натяжение за курсором
    vec2 mouseUv = u_mouse * 0.5 + 0.5;
    vec2 toMouse = (v_uv - mouseUv) * vec2(aspect, 1.0);
    float waveMask = exp(-dot(toMouse, toMouse) * 4.5);

    vec2 baseUv = sampleUv - u_mouseVel * waveMask * 0.24 * motion;
    vec3 color = texture2D(u_tex, baseUv).rgb;

    // 8. Графичные оптические слои поверх градиента: тонкие световые дуги/кольца + мягкие призматические лучи
    vec2 figP = (uv - 0.5) * vec2(aspect, 1.0) - pagerDisp * 1.65;
    figP.x += (u_pageOffset - 2.5) * 0.05;
    figP.y += u_photoFlowPos * 0.14 * motion;

    // Две медленно дрейфующие тонкие оптические дуги/кольца, дышащие от музыки и переката фото
    vec2 arcCenterA = vec2(-0.24 + 0.09 * sin(t * 0.32), 0.10 + 0.07 * cos(t * 0.27));
    vec2 dArcA = figP - arcCenterA;
    float rArcA = length(dArcA);
    float angA = atan(dArcA.y, dArcA.x) + t * 0.14 + u_audioRot * 0.18 * motion;
    float targetRadA = 0.44 + (u_audioBass * 0.055 + u_audioPulse * 0.04) * motion + pLoop * 0.07;
    float ringA = exp(-pow((rArcA - targetRadA) * 34.0, 2.0)) * (0.48 + 0.52 * smoothstep(-0.35, 0.85, cos(angA)));

    vec2 arcCenterB = vec2(0.32 + 0.08 * cos(t * 0.24), -0.14 + 0.08 * sin(t * 0.31));
    vec2 dArcB = figP - arcCenterB;
    float rArcB = length(dArcB);
    float angB = atan(dArcB.y, dArcB.x) - t * 0.11 - u_audioRot * 0.14 * motion;
    float targetRadB = 0.58 + (u_audioMid * 0.045 + u_audioPulse * 0.03) * motion - pLoop * 0.05;
    float ringB = exp(-pow((rArcB - targetRadB) * 38.0, 2.0)) * (0.42 + 0.58 * smoothstep(-0.25, 0.9, sin(angB)));

    // Концентрическая оптическая рябь от кассеты (видна мягко, только когда музыка играет)
    float beatRings = pow(max(0.0, sin(dist * 22.0 - u_audioRipplePhase)), 4.0) * rippleMask * audioEnergy * 0.52;

    // Мягкий диагональный призматический луч (сдвигается и вытягивается от скролла Photos)
    vec2 beamCoord = rot2d(0.54 + pVel * 0.14) * figP;
    float beamShift = 0.16 * sin(t * 0.22) + pVel * 0.12;
    float prismBeam = exp(-pow((beamCoord.x - beamShift) * 3.4, 2.0)) * (0.55 + 0.45 * smoothstep(-0.5, 0.7, beamCoord.y));
    float prismEdge = exp(-pow((beamCoord.x - beamShift - 0.11) * 26.0, 2.0)) * 0.45;

    float opticalLine = clamp(ringA * 0.65 + ringB * 0.55 + prismEdge + beatRings + pagerGlow + abs(loopWave) * 0.5, 0.0, 1.35);

    // Светлая тема: тёплая минерально-бумажная атмосфера с глубиной и контрастом (без стерильной выбеленности)
    float lightVig = smoothstep(1.55, 0.12, dist);
    vec3 warmPaper = vec3(0.922, 0.912, 0.892);
    vec3 lightPigment = pow(max(color, 0.0), vec3(1.14));
    vec3 lightCol = mix(warmPaper, lightPigment, 0.74 + 0.14 * lightVig);
    // Призматический луч мягко подсвечивает бумагу, а тонкие оптические дуги дают графичную глубину
    lightCol += vec3(0.048, 0.044, 0.038) * prismBeam * (0.8 + u_audioMid * 0.35 * motion);
    vec3 lightArcTint = mix(vec3(0.24, 0.25, 0.30), lightPigment * 0.52, 0.65);
    lightCol = mix(lightCol, lightArcTint, clamp(opticalLine * 0.22, 0.0, 0.28));
    lightCol += vec3(0.06, 0.055, 0.05) * (pagerGlow + pLoop * 0.25);

    // Тёмная тема: глубокие провалы + шёлковые ленты + благородные световые оптические дуги
    float vig = smoothstep(1.45, 0.15, dist);
    vec3 darkCol = pow(max(color, 0.0), vec3(1.36)) * (0.56 + 0.74 * vig + (u_audioPulse * 0.16 + u_audioBass * 0.08) * motion);
    float ribbonGlow = smoothstep(0.10, 0.32, warp2.x - warp2.y) * (0.10 + (u_audioHigh * 0.12 + u_audioPulse * 0.09) * motion);
    darkCol += vec3(ribbonGlow) * (0.4 + color);
    darkCol += (0.28 + color * 0.95) * (prismBeam * 0.065 + opticalLine * 0.17);

    vec3 finalColor = mix(lightCol, darkCol, u_darkMode);

    // Тонкий чистый film grain (24 fps, ощутимая плёночная фактура и в Light, и в Dark)
    float grainFrame = u_reducedMotion > 0.5 ? 0.0 : floor(u_time * 24.0) * 0.0713;
    float grain = filmNoise(gl_FragCoord.xy, grainFrame) - 0.5;
    finalColor += grain * mix(0.030, 0.030, u_darkMode);

    gl_FragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
}
)glsl";

#endif // SHADERS_H
