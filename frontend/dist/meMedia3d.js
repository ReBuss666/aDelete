import * as THREE from 'three';
import { PAPER_BASE_LONG_EDGE, PAPER_BEND_VERTEX_FUNCS_GLSL, PAPER_HOVER_LIFT_Z, PAPER_HOVER_SCALE_BOOST, PAPER_HOVER_TILT_MAX, PAPER_PRESS_LIFT_DIP, PAPER_PRESS_SCALE_DIP, PAPER_SDF_AND_SRGB_GLSL, paperClamp, paperDamp, } from './paperBend.js';
const ME_CARD_VERTEX_SHADER = /* glsl */ `
  uniform vec2 uCardSize;
  uniform float uArchBend;
  uniform vec3 uVelLocal;
  uniform vec2 uHoverUV;
  uniform float uHoverStrength;
  uniform float uPressStrength;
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
      uPressStrength,
      uCursorSpeed,
      uTime
    );

    vec4 mvPos = modelViewMatrix * vec4(bent.pos, 1.0);
    vNormalView = normalize(normalMatrix * bent.normal);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`;
const ME_CARD_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uCardMap;
  uniform sampler2D uMediaMap;
  uniform float uHasMedia;
  uniform vec4 uMediaBounds;
  uniform vec4 uMediaCrop;
  uniform float uMediaContain;
  uniform float uMediaRadius;
  uniform vec2 uCardSize;
  uniform float uCornerRadius;
  uniform float uHoverStrength;
  uniform float uPressStrength;
  uniform vec2 uSheen;
  uniform float uGlassMode;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  ${PAPER_SDF_AND_SRGB_GLSL}

  void main() {
    vec2 localPos = (vUv - 0.5) * uCardSize;
    float sdf = roundedBoxSDF(localPos, uCardSize * 0.5, uCornerRadius);
    float aa = max(fwidth(sdf), 0.0014);
    float mask = 1.0 - smoothstep(-aa, aa, sdf);
    if (mask <= 0.003) discard;

    vec4 baseSample = texture2D(uCardMap, vUv);
    vec3 color = baseSample.rgb;
    float outAlpha = baseSample.a;

    // Если у карточки есть реальная картинка или видео — вклеиваем живую текстуру прямо в окно
    if (uHasMedia > 0.5) {
      vec2 winMinUv = uMediaBounds.xy;
      vec2 winMaxUv = uMediaBounds.zw;
      vec2 winSizeUv = max(winMaxUv - winMinUv, vec2(1e-4));
      vec2 winCenter = ((winMinUv + winMaxUv) * 0.5 - 0.5) * uCardSize;
      vec2 winHalf = winSizeUv * uCardSize * 0.5;
      float winSdf = roundedBoxSDF(localPos - winCenter, winHalf, uMediaRadius);
      float aaWin = max(fwidth(winSdf), 0.0014);
      float winMask = 1.0 - smoothstep(-aaWin * 0.6, aaWin * 0.6, winSdf);
      if (winMask > 0.002) {
        vec2 winUv = clamp((vUv - winMinUv) / winSizeUv, 0.0, 1.0);
        if (uMediaContain > 0.5) {
          vec2 padMin = uMediaCrop.xy;
          vec2 padSpan = max(uMediaCrop.zw, vec2(1e-4));
          vec2 localUv = (winUv - padMin) / padSpan;
          if (localUv.x >= 0.0 && localUv.x <= 1.0 && localUv.y >= 0.0 && localUv.y <= 1.0) {
            vec2 texUv = clamp(localUv, vec2(0.001), vec2(0.999));
            vec3 mediaCol = texture2D(uMediaMap, texUv).rgb;
            color = mix(color, mediaCol, winMask);
            outAlpha = max(outAlpha, winMask);
          }
        } else {
          vec2 cropMin = uMediaCrop.xy;
          vec2 cropSpan = uMediaCrop.zw;
          vec2 texUv = clamp(cropMin + winUv * cropSpan, cropMin + vec2(0.001), cropMin + cropSpan - vec2(0.001));
          vec3 mediaCol = texture2D(uMediaMap, texUv).rgb;
          color = mix(color, mediaCol, winMask);
          outAlpha = max(outAlpha, winMask);
        }
      }
    }

    // Сатиновый блик баритовой фотобумаги (1-в-1 с Photos; мягко оживает от ховера и нажатия)
    vec3 n = normalize(vNormalView);
    if (!gl_FrontFacing) n = -n;
    vec3 v = normalize(vViewPos);
    vec3 lightDir = normalize(vec3(0.32 + uSheen.x * 0.85, 0.44 + uSheen.y * 0.85, 1.0));
    vec3 halfVec = normalize(lightDir + v);
    float spec = pow(max(dot(n, halfVec), 0.0), 26.0);
    float sheenAmount = (0.042 + uHoverStrength * 0.062 + uPressStrength * 0.032) * mix(1.0, 1.25, uGlassMode);
    color += vec3(1.0, 0.99, 0.97) * spec * sheenAmount;

    // Тонкий бумажный/акриловый кант по срезу
    float rimMask = 1.0 - smoothstep(-aa * 2.5, -aa * 0.5, sdf + 0.02);
    float rimBoost = (0.28 + uHoverStrength * 0.25) * (1.0 - rimMask);
    color = mix(color, color + vec3(0.065), rimBoost);

    color = linearToSrgb(color);
    float finalAlpha = mask * outAlpha;
    if (finalAlpha <= 0.003) discard;
    gl_FragColor = vec4(color, finalAlpha);
  }
`;
function prefersReducedMotion() {
    return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
}
function detectMobileProfile() {
    return ((window.matchMedia?.('(pointer: coarse)').matches ?? false) ||
        Math.min(window.innerWidth, window.innerHeight) < 768);
}
function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
}
function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
    const words = text.trim().split(/\s+/);
    if (words.length === 0 || !words[0])
        return;
    let line = '';
    let cy = y;
    let linesDrawn = 0;
    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width <= maxWidth || !line) {
            line = test;
        }
        else {
            linesDrawn++;
            if (linesDrawn >= maxLines) {
                ctx.fillText(truncateEllipsis(ctx, `${line} ${word}`, maxWidth), x, cy);
                return;
            }
            ctx.fillText(line, x, cy);
            cy += lineHeight;
            line = word;
        }
    }
    if (line) {
        ctx.fillText(line, x, cy);
    }
}
function truncateEllipsis(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth)
        return text;
    let out = text;
    while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
        out = out.slice(0, -1);
    }
    return `${out.trimEnd()}…`;
}
function computeCoverCrop(srcW, srcH, dstW, dstH, focalX = 50, focalY = 50, flipYForGl = false) {
    const fx = paperClamp(focalX / 100, 0, 1);
    const fy = paperClamp(focalY / 100, 0, 1);
    const glFy = flipYForGl ? 1 - fy : fy;
    const srcRatio = Math.max(0.01, srcW / Math.max(1, srcH));
    const dstRatio = Math.max(0.01, dstW / Math.max(1, dstH));
    if (srcRatio > dstRatio + 0.005) {
        const cw = dstRatio / srcRatio;
        return [(1 - cw) * fx, 0, cw, 1];
    }
    if (srcRatio < dstRatio - 0.005) {
        const ch = srcRatio / dstRatio;
        return [0, (1 - ch) * glFy, 1, ch];
    }
    return [0, 0, 1, 1];
}
function computeContainRect(srcW, srcH, dstW, dstH, focalX = 50, focalY = 50) {
    const fx = paperClamp(focalX / 100, 0, 1);
    const fy = 1 - paperClamp(focalY / 100, 0, 1); // WebGL UV Y goes bottom-up
    const srcRatio = Math.max(0.01, srcW / Math.max(1, srcH));
    const dstRatio = Math.max(0.01, dstW / Math.max(1, dstH));
    if (srcRatio > dstRatio + 0.005) {
        const spanY = dstRatio / srcRatio;
        return [0, (1 - spanY) * fy, 1, spanY];
    }
    if (srcRatio < dstRatio - 0.005) {
        const spanX = srcRatio / dstRatio;
        return [(1 - spanX) * fx, 0, spanX, 1];
    }
    return [0, 0, 1, 1];
}
function createDummyTexture() {
    const tex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
    tex.needsUpdate = true;
    return tex;
}
/**
 * Единый легковесный WebGL-слой для всех фото- и медиа-карточек раздела `Me`.
 * Использует один `WebGLRenderer`, общую подразделённую `PlaneGeometry` и физику прогиба из `paperBend.ts` (1-в-1 с `Photos`),
 * синхронизирует только видимые карточки (`IntersectionObserver`) и останавливает `rAF` (0 draw calls) в покое.
 */
export class MeMedia3DLayer {
    panel;
    isDark;
    layerEl = null;
    renderer = null;
    canvas = null;
    scene = null;
    camera = null;
    cardGeo = null;
    dummyTex = null;
    anisotropy = 1;
    isMobile = false;
    webglFailed = false;
    pendingSpecs = [];
    entries = [];
    intersectionObserver = null;
    active = false;
    suspended = false;
    disposed = false;
    rafId = 0;
    lastMs = 0;
    time = 0;
    needsRender = false;
    renderedOnce = false;
    viewW = 1;
    viewH = 1;
    worldPerPx = 0.02;
    camDist = 28;
    scrollVelPx = 0;
    smoothScrollVel = 0;
    lastTrackedScrollTop = 0;
    pointerNX = 0;
    pointerNY = 0;
    smoothNX = 0;
    smoothNY = 0;
    tmpEuler = new THREE.Euler();
    constructor(panel, isDark) {
        this.panel = panel;
        this.isDark = isDark;
        this.isMobile = detectMobileProfile();
        window.addEventListener('pointermove', this.onWindowPointerMove, { passive: true });
        window.addEventListener('blur', this.onWindowBlur);
        document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
    isEnabled() {
        return !this.webglFailed && !this.suspended && !prefersReducedMotion();
    }
    /** Временно приостанавливает WebGL-наложение и чисто восстанавливает его при возврате. */
    setSuspended(suspended) {
        if (this.disposed || this.suspended === suspended)
            return;
        this.suspended = suspended;
        if (suspended) {
            this.stopLoop();
            for (const entry of this.entries) {
                entry.glMounted = false;
                entry.mesh.visible = false;
                entry.spec.el.classList.remove('is-gl-ready');
            }
            if (this.layerEl)
                this.layerEl.style.display = 'none';
            if (this.renderer && this.scene && this.camera) {
                this.renderer.clear();
            }
        }
        else {
            if (this.layerEl)
                this.layerEl.style.display = '';
            if (this.active && this.isEnabled()) {
                if (!this.ensureRenderer())
                    return;
                this.clearEntries();
                this.buildEntriesFromSpecs();
                this.layout();
                this.measureAll(true);
                this.requestRender();
            }
        }
    }
    setCards(specs) {
        this.clearEntries();
        // Анимированные GIF и карточки с bend=false рендерятся напрямую в DOM, чтобы GIF играл живо
        this.pendingSpecs = specs.filter((s) => s.bend !== false && s.kind !== 'gif');
        if (!this.isEnabled())
            return;
        if (this.renderer) {
            this.buildEntriesFromSpecs();
            if (this.active) {
                this.measureAll(true);
                this.requestRender();
            }
        }
    }
    setActive(active) {
        if (this.disposed || active === this.active)
            return;
        this.active = active;
        if (!this.isEnabled())
            return;
        if (active) {
            if (!this.ensureRenderer())
                return;
            if (this.entries.length === 0 && this.pendingSpecs.length > 0) {
                this.buildEntriesFromSpecs();
            }
            this.layout();
            this.lastTrackedScrollTop = this.panel.scrollTop;
            this.measureAll(false);
            this.requestRender();
        }
        else {
            // Уход на другую вкладку: мягко сбрасываем ховер/пресс/инерцию, рендерим 1 ровный кадр и гарантированно спим (0 draw calls)
            this.stopLoop();
            this.scrollVelPx = 0;
            this.smoothScrollVel = 0;
            for (const entry of this.entries) {
                entry.hoverTarget = 0;
                entry.hoverStrength = 0;
                entry.pressTarget = 0;
                entry.pressStrength = 0;
                entry.cursorSpeed = 0;
                entry.touchPointerId = -1;
                window.clearTimeout(entry.touchReleaseTimer);
                entry.touchReleaseTimer = 0;
            }
            if (this.renderer && this.renderedOnce) {
                this.renderSettledFrame();
            }
        }
    }
    setTheme(isDark) {
        if (this.isDark === isDark)
            return;
        this.isDark = isDark;
        if (!this.renderer || this.entries.length === 0)
            return;
        for (const entry of this.entries) {
            entry.texDirty = true;
            if (entry.inView && this.active) {
                this.paintEntryTexture(entry);
            }
        }
        if (this.active) {
            this.requestRender();
        }
    }
    notifyScroll() {
        if (!this.active || !this.renderer || this.disposed)
            return;
        this.needsRender = true;
        this.wake();
    }
    measureAll(repaintTextures = true) {
        if (!this.renderer || this.disposed)
            return;
        this.layout();
        const panelRect = this.panel.getBoundingClientRect();
        const scrollTop = this.panel.scrollTop;
        const scrollLeft = this.panel.scrollLeft;
        this.lastTrackedScrollTop = scrollTop;
        for (const entry of this.entries) {
            const r = entry.spec.el.getBoundingClientRect();
            const prevW = entry.width;
            const prevH = entry.height;
            entry.docLeft = r.left - panelRect.left + scrollLeft;
            entry.docTop = r.top - panelRect.top + scrollTop;
            entry.width = Math.max(1, r.width);
            entry.height = Math.max(1, r.height);
            const cs = window.getComputedStyle(entry.spec.el);
            entry.cornerRadiusPx = Number.parseFloat(cs.borderTopLeftRadius) || (entry.spec.frameStyle === 'youtube' ? 16 : 6);
            const wcs = window.getComputedStyle(entry.spec.windowEl);
            entry.windowRadiusPx = Number.parseFloat(wcs.borderTopLeftRadius) || (entry.spec.frameStyle === 'youtube' ? 10 : 2);
            const aspect = paperClamp(entry.width / entry.height, 0.35, 3.2);
            if (aspect >= 1) {
                entry.baseW = PAPER_BASE_LONG_EDGE;
                entry.baseH = PAPER_BASE_LONG_EDGE / aspect;
            }
            else {
                entry.baseW = PAPER_BASE_LONG_EDGE * aspect;
                entry.baseH = PAPER_BASE_LONG_EDGE;
            }
            entry.uniforms.uCardSize.value.set(entry.baseW, entry.baseH);
            entry.uniforms.uCornerRadius.value = (entry.cornerRadiusPx / Math.max(entry.width, entry.height)) * PAPER_BASE_LONG_EDGE;
            entry.uniforms.uMediaRadius.value = (entry.windowRadiusPx / Math.max(entry.width, entry.height)) * PAPER_BASE_LONG_EDGE;
            const screenTop = entry.docTop - scrollTop;
            entry.inView = screenTop < this.viewH + 220 && screenTop + entry.height > -220;
            // Самолечение: если событие load пропущено (пересборка карточек, lazy-декод), подхватываем уже готовую картинку
            const spImg = entry.spec.imgEl;
            if (!entry.hasMediaReady && spImg && spImg.complete && spImg.naturalWidth > 0) {
                this.attachMediaTexture(entry);
            }
            // Кроп всегда пересчитываем по актуальной раскладке окна (а не только при перерисовке канваса)
            if (entry.hasMediaReady) {
                const mw = entry.spec.videoEl?.videoWidth || spImg?.naturalWidth || 0;
                const mh = entry.spec.videoEl?.videoHeight || spImg?.naturalHeight || 0;
                if (mw > 0 && mh > 0)
                    this.syncMediaCrop(entry, mw, mh);
            }
            const sizeChanged = Math.abs(entry.width - prevW) > 0.75 || Math.abs(entry.height - prevH) > 0.75;
            if (repaintTextures || sizeChanged || entry.texDirty) {
                entry.texDirty = true;
                if (entry.inView) {
                    this.paintEntryTexture(entry);
                }
            }
        }
        if (this.active) {
            this.requestRender();
        }
    }
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        this.stopLoop();
        window.removeEventListener('pointermove', this.onWindowPointerMove);
        window.removeEventListener('blur', this.onWindowBlur);
        document.removeEventListener('visibilitychange', this.onVisibilityChange);
        this.clearEntries();
        this.dummyTex?.dispose();
        this.dummyTex = null;
        this.cardGeo?.dispose();
        this.cardGeo = null;
        this.renderer?.dispose();
        this.renderer = null;
        this.canvas = null;
        this.layerEl?.remove();
        this.layerEl = null;
        this.scene = null;
        this.camera = null;
    }
    // ───────────────────────────── инициализация WebGL ─────────────────────────────
    ensureRenderer() {
        if (this.renderer)
            return true;
        if (this.webglFailed || prefersReducedMotion())
            return false;
        try {
            this.isMobile = detectMobileProfile();
            const renderer = new THREE.WebGLRenderer({
                alpha: true,
                antialias: true,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: true,
            });
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
            renderer.setClearColor(0x000000, 0);
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            this.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
            const layer = document.createElement('div');
            layer.className = 'me-media-layer';
            layer.setAttribute('aria-hidden', 'true');
            const canvas = renderer.domElement;
            canvas.className = 'me-media-canvas';
            canvas.setAttribute('aria-hidden', 'true');
            canvas.addEventListener('webglcontextlost', this.onContextLost);
            layer.appendChild(canvas);
            this.panel.prepend(layer);
            this.layerEl = layer;
            this.canvas = canvas;
            this.renderer = renderer;
            this.scene = new THREE.Scene();
            this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 300);
            this.cardGeo = this.isMobile
                ? new THREE.PlaneGeometry(1, 1, 8, 8)
                : new THREE.PlaneGeometry(1, 1, 16, 16);
            this.dummyTex = createDummyTexture();
            return true;
        }
        catch {
            this.webglFailed = true;
            return false;
        }
    }
    onContextLost = (e) => {
        e.preventDefault();
        this.stopLoop();
        for (const entry of this.entries) {
            entry.glMounted = false;
            entry.spec.el.classList.remove('is-gl-ready');
        }
    };
    layout() {
        if (!this.renderer || !this.camera)
            return;
        const w = Math.max(1, Math.round(this.panel.clientWidth));
        const h = Math.max(1, Math.round(this.panel.clientHeight));
        if (w === this.viewW && h === this.viewH && this.renderedOnce)
            return;
        this.viewW = w;
        this.viewH = h;
        this.isMobile = detectMobileProfile();
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
        this.renderer.setSize(w, h, false);
        // Точно та же перспектива и масштаб мира, что в `PhotosScene` — глубина и изгиб идентичны 1-в-1
        const aspect = w / h;
        const fov = aspect < 0.85 ? 38 : 33;
        this.camera.fov = fov;
        this.camera.aspect = aspect;
        const refPx = paperClamp(Math.min(w, h * 1.15), 320, 1180);
        const targetWorldH = aspect < 0.85 ? 21 : 17.5;
        this.worldPerPx = targetWorldH / refPx;
        const visWorldH = h * this.worldPerPx;
        this.camDist = visWorldH / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
        this.camera.position.set(0, 0, this.camDist);
        this.camera.near = Math.max(0.1, this.camDist * 0.04);
        this.camera.far = this.camDist * 6;
        this.camera.lookAt(0, 0, 0);
        this.camera.updateProjectionMatrix();
    }
    // ───────────────────────────── карточки & наблюдатель ─────────────────────────────
    clearEntries() {
        this.intersectionObserver?.disconnect();
        this.intersectionObserver = null;
        for (const entry of this.entries) {
            window.clearTimeout(entry.touchReleaseTimer);
            entry.spec.el.classList.remove('is-gl-ready');
            entry.spec.el.removeEventListener('pointerenter', entry.onPointerEnter);
            entry.spec.el.removeEventListener('pointermove', entry.onPointerMove);
            entry.spec.el.removeEventListener('pointerleave', entry.onPointerLeave);
            entry.spec.el.removeEventListener('pointerdown', entry.onPointerDown);
            entry.spec.el.removeEventListener('pointerup', entry.onPointerUp);
            entry.spec.el.removeEventListener('pointercancel', entry.onPointerUp);
            entry.spec.imgEl?.removeEventListener('load', entry.onImgLoad);
            entry.spec.videoEl?.removeEventListener('loadeddata', entry.onVideoReady);
            entry.spec.videoEl?.removeEventListener('canplay', entry.onVideoReady);
            entry.spec.videoEl?.removeEventListener('play', entry.onVideoReady);
            entry.spec.videoEl?.removeEventListener('playing', entry.onVideoReady);
            this.scene?.remove(entry.mesh);
            entry.tex.dispose();
            entry.mediaTex?.dispose();
            entry.mat.dispose();
        }
        this.entries = [];
    }
    buildEntriesFromSpecs() {
        if (!this.scene || !this.cardGeo || !this.dummyTex)
            return;
        const elToEntry = new Map();
        for (const spec of this.pendingSpecs) {
            const canvas = document.createElement('canvas');
            canvas.width = 4;
            canvas.height = 4;
            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.generateMipmaps = false;
            tex.minFilter = THREE.LinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.anisotropy = this.anisotropy;
            const uniforms = {
                uCardMap: { value: tex },
                uMediaMap: { value: this.dummyTex },
                uHasMedia: { value: 0 },
                uMediaBounds: { value: new THREE.Vector4(0.05, 0.2, 0.95, 0.95) },
                uMediaCrop: { value: new THREE.Vector4(0, 0, 1, 1) },
                uMediaContain: { value: spec.fit === 'contain' ? 1 : 0 },
                uMediaRadius: { value: 0.05 },
                uCardSize: { value: new THREE.Vector2(PAPER_BASE_LONG_EDGE, PAPER_BASE_LONG_EDGE * 0.65) },
                uCornerRadius: { value: 0.1 },
                uArchBend: { value: 0 },
                uVelLocal: { value: new THREE.Vector3() },
                uHoverUV: { value: new THREE.Vector2(0.5, 0.5) },
                uHoverStrength: { value: 0 },
                uPressStrength: { value: 0 },
                uCursorSpeed: { value: 0 },
                uSheen: { value: new THREE.Vector2() },
                uGlassMode: { value: spec.frameStyle === 'youtube' ? 1 : 0 },
                uTime: { value: 0 },
            };
            const mat = new THREE.ShaderMaterial({
                uniforms,
                vertexShader: ME_CARD_VERTEX_SHADER,
                fragmentShader: ME_CARD_FRAGMENT_SHADER,
                side: THREE.DoubleSide,
                transparent: true,
                depthWrite: false,
                depthTest: false,
            });
            const mesh = new THREE.Mesh(this.cardGeo, mat);
            mesh.frustumCulled = false;
            mesh.visible = false;
            mesh.renderOrder = 2;
            this.scene.add(mesh);
            const entry = {
                spec,
                mesh,
                mat,
                uniforms,
                canvas,
                tex,
                mediaTex: null,
                isVideoTex: false,
                hasMediaReady: false,
                cropStale: false,
                docLeft: 0,
                docTop: 0,
                width: 300,
                height: 200,
                baseW: PAPER_BASE_LONG_EDGE,
                baseH: PAPER_BASE_LONG_EDGE * 0.66,
                cornerRadiusPx: spec.frameStyle === 'youtube' ? 16 : 6,
                windowRadiusPx: spec.frameStyle === 'youtube' ? 10 : 2,
                inView: false,
                texDirty: true,
                glMounted: false,
                hoverTarget: 0,
                hoverStrength: 0,
                pressTarget: 0,
                pressStrength: 0,
                hoverUV: new THREE.Vector2(0.5, 0.5),
                targetHoverUV: new THREE.Vector2(0.5, 0.5),
                cursorSpeed: 0,
                lastClientX: -1,
                lastClientY: -1,
                touchPointerId: -1,
                touchDownX: 0,
                touchDownY: 0,
                touchReleaseTimer: 0,
                onPointerEnter: (e) => {
                    if (e.pointerType !== 'mouse' || !this.active)
                        return;
                    this.updateEntryPointerUV(entry, e.clientX, e.clientY);
                    entry.hoverTarget = 1;
                    entry.lastClientX = e.clientX;
                    entry.lastClientY = e.clientY;
                    entry.cursorSpeed = Math.max(entry.cursorSpeed, 0.25);
                    this.wake();
                },
                onPointerMove: (e) => {
                    if (!this.active)
                        return;
                    if (e.pointerType === 'mouse') {
                        if (entry.lastClientX >= 0) {
                            const dist = Math.hypot(e.clientX - entry.lastClientX, e.clientY - entry.lastClientY);
                            entry.cursorSpeed = paperClamp(entry.cursorSpeed + dist * 0.025, 0, 1.3);
                        }
                        entry.lastClientX = e.clientX;
                        entry.lastClientY = e.clientY;
                        entry.hoverTarget = 1;
                        this.updateEntryPointerUV(entry, e.clientX, e.clientY);
                        this.wake();
                    }
                    else if (e.pointerId === entry.touchPointerId) {
                        // Если пользователь начал вертикальный скролл или горизонтальный свайп — сразу отпускаем карточку, не мешая жесту
                        const moved = Math.hypot(e.clientX - entry.touchDownX, e.clientY - entry.touchDownY);
                        if (moved > 10) {
                            entry.touchPointerId = -1;
                            entry.pressTarget = 0;
                            entry.hoverTarget = 0;
                            this.wake();
                        }
                        else {
                            this.updateEntryPointerUV(entry, e.clientX, e.clientY);
                            this.wake();
                        }
                    }
                },
                onPointerLeave: (e) => {
                    if (e.pointerType !== 'mouse')
                        return;
                    entry.hoverTarget = 0;
                    entry.pressTarget = 0;
                    entry.lastClientX = -1;
                    entry.lastClientY = -1;
                    this.wake();
                },
                onPointerDown: (e) => {
                    if (!this.active)
                        return;
                    if (e.pointerType === 'mouse' && e.button !== 0)
                        return;
                    window.clearTimeout(entry.touchReleaseTimer);
                    entry.touchReleaseTimer = 0;
                    this.updateEntryPointerUV(entry, e.clientX, e.clientY);
                    entry.hoverTarget = 1;
                    entry.pressTarget = 1;
                    entry.cursorSpeed = Math.max(entry.cursorSpeed, 0.42);
                    if (e.pointerType !== 'mouse') {
                        entry.touchPointerId = e.pointerId;
                        entry.touchDownX = e.clientX;
                        entry.touchDownY = e.clientY;
                    }
                    this.wake();
                },
                onPointerUp: (e) => {
                    if (e.pointerType === 'mouse') {
                        entry.pressTarget = 0;
                        this.wake();
                    }
                    else if (e.pointerId === entry.touchPointerId) {
                        entry.touchPointerId = -1;
                        entry.pressTarget = 0;
                        // Короткий упругий откат после тапа на мобилке
                        entry.touchReleaseTimer = window.setTimeout(() => {
                            entry.touchReleaseTimer = 0;
                            entry.hoverTarget = 0;
                            this.wake();
                        }, 150);
                        this.wake();
                    }
                },
                onImgLoad: () => {
                    this.attachMediaTexture(entry);
                    if (this.active)
                        this.measureAll(false);
                    this.requestRender();
                },
                onVideoReady: () => {
                    this.attachMediaTexture(entry);
                    this.requestRender();
                },
            };
            spec.el.addEventListener('pointerenter', entry.onPointerEnter, { passive: true });
            spec.el.addEventListener('pointermove', entry.onPointerMove, { passive: true });
            spec.el.addEventListener('pointerleave', entry.onPointerLeave, { passive: true });
            spec.el.addEventListener('pointerdown', entry.onPointerDown, { passive: true });
            spec.el.addEventListener('pointerup', entry.onPointerUp, { passive: true });
            spec.el.addEventListener('pointercancel', entry.onPointerUp, { passive: true });
            if (spec.imgEl) {
                spec.imgEl.addEventListener('load', entry.onImgLoad, { passive: true });
                if (spec.imgEl.complete && spec.imgEl.naturalWidth > 0) {
                    this.attachMediaTexture(entry);
                }
            }
            else if (spec.videoEl) {
                spec.videoEl.addEventListener('loadeddata', entry.onVideoReady, { passive: true });
                spec.videoEl.addEventListener('canplay', entry.onVideoReady, { passive: true });
                spec.videoEl.addEventListener('play', entry.onVideoReady, { passive: true });
                spec.videoEl.addEventListener('playing', entry.onVideoReady, { passive: true });
                if (spec.videoEl.readyState >= 2) {
                    this.attachMediaTexture(entry);
                }
            }
            this.entries.push(entry);
            elToEntry.set(spec.el, entry);
        }
        this.intersectionObserver = new IntersectionObserver((obsEntries) => {
            let changed = false;
            for (const item of obsEntries) {
                const entry = elToEntry.get(item.target);
                if (!entry)
                    continue;
                const nextInView = item.isIntersecting;
                if (nextInView !== entry.inView) {
                    entry.inView = nextInView;
                    changed = true;
                    if (nextInView && entry.texDirty) {
                        this.paintEntryTexture(entry);
                    }
                    if (!nextInView) {
                        entry.hoverTarget = 0;
                        entry.pressTarget = 0;
                        entry.mesh.visible = false;
                    }
                }
            }
            if (changed && this.active) {
                this.requestRender();
            }
        }, {
            root: this.panel,
            rootMargin: '220px 0px',
            threshold: 0,
        });
        for (const entry of this.entries) {
            this.intersectionObserver.observe(entry.spec.el);
        }
    }
    updateEntryPointerUV(entry, clientX, clientY) {
        const panelRect = this.panel.getBoundingClientRect();
        const screenLeft = panelRect.left + entry.docLeft - this.panel.scrollLeft;
        const screenTop = panelRect.top + entry.docTop - this.panel.scrollTop;
        const u = paperClamp((clientX - screenLeft) / Math.max(1, entry.width), 0, 1);
        const v = paperClamp(1 - (clientY - screenTop) / Math.max(1, entry.height), 0, 1);
        entry.targetHoverUV.set(u, v);
    }
    attachMediaTexture(entry) {
        const { imgEl, videoEl, frameStyle } = entry.spec;
        // Для YouTube-карточек поверх превью-картинки лежит стеклянная кнопка Play — её рисуем в Canvas2D вместе с картинкой
        if (frameStyle === 'youtube') {
            entry.texDirty = true;
            if (entry.inView || this.active) {
                this.paintEntryTexture(entry);
            }
            return;
        }
        if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
            if (!entry.isVideoTex) {
                entry.mediaTex?.dispose();
                const vTex = new THREE.VideoTexture(videoEl);
                vTex.colorSpace = THREE.SRGBColorSpace;
                vTex.minFilter = THREE.LinearFilter;
                vTex.magFilter = THREE.LinearFilter;
                entry.mediaTex = vTex;
                entry.isVideoTex = true;
            }
            entry.hasMediaReady = true;
            entry.uniforms.uMediaMap.value = entry.mediaTex;
            entry.uniforms.uHasMedia.value = 1;
            this.syncMediaCrop(entry, videoEl.videoWidth, videoEl.videoHeight);
        }
        else if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
            entry.mediaTex?.dispose();
            // Не отдаём <img> в three напрямую: у HTMLImageElement `.width/.height` — это размер в раскладке, а не натуральный.
            // Пока картинка ещё не разложена (быстрая загрузка маленького файла), texStorage2D получал нулевые/кривые размеры,
            // загрузка падала с GL_INVALID_OPERATION и карточка рисовалась чёрной. Копируем пиксели в канвас натурального размера.
            const natW = imgEl.naturalWidth;
            const natH = imgEl.naturalHeight;
            const maxEdge = 2048;
            const k = Math.min(1, maxEdge / Math.max(natW, natH));
            const texCanvas = document.createElement('canvas');
            texCanvas.width = Math.max(1, Math.round(natW * k));
            texCanvas.height = Math.max(1, Math.round(natH * k));
            const tctx = texCanvas.getContext('2d');
            tctx?.drawImage(imgEl, 0, 0, texCanvas.width, texCanvas.height);
            const iTex = new THREE.CanvasTexture(texCanvas);
            iTex.colorSpace = THREE.SRGBColorSpace;
            iTex.generateMipmaps = true;
            iTex.minFilter = THREE.LinearMipmapLinearFilter;
            iTex.magFilter = THREE.LinearFilter;
            iTex.anisotropy = this.anisotropy;
            iTex.needsUpdate = true;
            entry.mediaTex = iTex;
            entry.isVideoTex = false;
            entry.hasMediaReady = true;
            entry.uniforms.uMediaMap.value = iTex;
            entry.uniforms.uHasMedia.value = 1;
            this.syncMediaCrop(entry, imgEl.naturalWidth, imgEl.naturalHeight);
        }
    }
    syncMediaCrop(entry, srcW, srcH) {
        // Берём нетрансформированный layout-размер окна: getBoundingClientRect во время reveal-анимации/до раскладки
        // мог давать нулевую высоту, и кроп схлопывался в тонкую полоску (карточка выглядела чёрной до первого ховера).
        const winEl = entry.spec.windowEl;
        const winW = winEl.offsetWidth;
        const winH = winEl.offsetHeight;
        if (winW < 8 || winH < 8) {
            // Окно ещё не разложено — оставляем прошлый кроп, измерение повторится в measureAll()
            entry.cropStale = true;
            return;
        }
        entry.cropStale = false;
        const winRect = { width: winW, height: winH };
        const fx = entry.spec.focalX ?? 50;
        const fy = entry.spec.focalY ?? 50;
        if (entry.spec.fit === 'contain') {
            entry.uniforms.uMediaContain.value = 1;
            const [px, py, pw, ph] = computeContainRect(srcW, srcH, Math.max(1, winRect.width), Math.max(1, winRect.height), fx, fy);
            entry.uniforms.uMediaCrop.value.set(px, py, pw, ph);
        }
        else {
            entry.uniforms.uMediaContain.value = 0;
            const [cx, cy, cw, ch] = computeCoverCrop(srcW, srcH, Math.max(1, winRect.width), Math.max(1, winRect.height), fx, fy, true);
            entry.uniforms.uMediaCrop.value.set(cx, cy, cw, ch);
        }
    }
    // ───────────────────────────── 1-в-1 отрисовка текстуры карточки ─────────────────────────────
    paintEntryTexture(entry) {
        const el = entry.spec.el;
        const cardRect = el.getBoundingClientRect();
        if (cardRect.width < 4 || cardRect.height < 4)
            return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
        const w = cardRect.width;
        const h = cardRect.height;
        const pxW = Math.max(1, Math.round(w * dpr));
        const pxH = Math.max(1, Math.round(h * dpr));
        if (entry.canvas.width !== pxW || entry.canvas.height !== pxH) {
            entry.canvas.width = pxW;
            entry.canvas.height = pxH;
        }
        const ctx = entry.canvas.getContext('2d');
        if (!ctx)
            return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);
        if ('letterSpacing' in ctx) {
            ctx.letterSpacing = '0px';
        }
        const rootCs = window.getComputedStyle(document.documentElement);
        const cardCs = window.getComputedStyle(el);
        const winEl = entry.spec.windowEl;
        const winRect = winEl.getBoundingClientRect();
        const wx = winRect.left - cardRect.left;
        const wy = winRect.top - cardRect.top;
        const ww = Math.max(1, winRect.width);
        const wh = Math.max(1, winRect.height);
        // Обновляем UV-границы окна под живое фото/видео с отступом 1px под чёткую внутреннюю рамку (WebGL UV: Y снизу вверх)
        const inset = 1;
        entry.uniforms.uMediaBounds.value.set(paperClamp((wx + inset) / w, 0, 1), paperClamp(1 - (wy + wh - inset) / h, 0, 1), paperClamp((wx + ww - inset) / w, 0, 1), paperClamp(1 - (wy + inset) / h, 0, 1));
        if (entry.hasMediaReady) {
            const srcW = entry.spec.videoEl?.videoWidth || entry.spec.imgEl?.naturalWidth || ww;
            const srcH = entry.spec.videoEl?.videoHeight || entry.spec.imgEl?.naturalHeight || wh;
            this.syncMediaCrop(entry, srcW, srcH);
        }
        const accent = this.isDark ? entry.spec.accentDark : entry.spec.accentLight;
        if (entry.spec.frameStyle === 'youtube') {
            this.paintYouTubeGlassCard(ctx, entry, w, h, cardRect, wx, wy, ww, wh, rootCs, cardCs, accent);
        }
        else {
            this.paintPhotoArchivalCard(ctx, entry, w, h, cardRect, wx, wy, ww, wh, rootCs, cardCs, accent);
        }
        entry.tex.needsUpdate = true;
        entry.texDirty = false;
    }
    paintPhotoArchivalCard(ctx, entry, w, h, cardRect, wx, wy, ww, wh, rootCs, cardCs, accent) {
        const bg = cardCs.backgroundColor || rootCs.getPropertyValue('--photo-frame-bg').trim() || (this.isDark ? '#141519' : '#f2f3f6');
        const rule = cardCs.borderColor || rootCs.getPropertyValue('--photo-frame-rule').trim() || (this.isDark ? '#38383b' : '#d0d1d5');
        const fieldBg = rootCs.getPropertyValue('--photo-frame-field').trim() || (this.isDark ? '#1f2128' : '#e6e8ee');
        const inkStrong = rootCs.getPropertyValue('--photo-frame-ink-strong').trim() || (this.isDark ? '#f3f1eb' : '#111318');
        const radius = entry.cornerRadiusPx;
        // 1) Основа плотной архивной фотобумаги + 1px кант
        drawRoundedRectPath(ctx, 0, 0, w, h, radius);
        ctx.fillStyle = bg;
        ctx.fill();
        drawRoundedRectPath(ctx, 0.5, 0.5, w - 1, h - 1, Math.max(0, radius - 0.5));
        ctx.strokeStyle = rule;
        ctx.lineWidth = 1;
        ctx.stroke();
        // 2) Внутреннее окно кадра (градиентная спокойная подложка, пока нет реального src)
        const winR = entry.windowRadiusPx;
        ctx.save();
        drawRoundedRectPath(ctx, wx, wy, ww, wh, winR);
        ctx.clip();
        ctx.fillStyle = fieldBg;
        ctx.fillRect(wx, wy, ww, wh);
        this.paintQuietSurface(ctx, entry.spec.chapterId, wx, wy, ww, wh, fieldBg, inkStrong, accent);
        ctx.restore();
        // 1px рамка окна
        drawRoundedRectPath(ctx, wx + 0.5, wy + 0.5, ww - 1, wh - 1, Math.max(0, winR - 0.5));
        ctx.strokeStyle = rule;
        ctx.lineWidth = 1;
        ctx.stroke();
        // 3) Нижняя моноширинная подпись слева и штамп справа (точно по DOM-метрикам)
        const capEl = entry.spec.el.querySelector('.me-photo-caption');
        const stampEl = entry.spec.el.querySelector('.me-photo-stamp');
        if (capEl && capEl.textContent) {
            const cr = capEl.getBoundingClientRect();
            const ccs = window.getComputedStyle(capEl);
            const fontSize = Number.parseFloat(ccs.fontSize) || 10.5;
            const lh = Number.parseFloat(ccs.lineHeight) || fontSize * 1.45;
            ctx.fillStyle = ccs.color;
            ctx.font = `${ccs.fontWeight} ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
            if ('letterSpacing' in ctx)
                ctx.letterSpacing = ccs.letterSpacing;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            const tx = cr.left - cardRect.left;
            const ty = cr.top - cardRect.top + (lh - fontSize) * 0.28;
            drawWrappedText(ctx, capEl.textContent, tx, ty, Math.max(40, cr.width + 2), lh, 3);
        }
        if (stampEl && stampEl.textContent) {
            const sr = stampEl.getBoundingClientRect();
            const scs = window.getComputedStyle(stampEl);
            const fontSize = Number.parseFloat(scs.fontSize) || 10;
            const lh = Number.parseFloat(scs.lineHeight) || fontSize * 1.3;
            ctx.save();
            ctx.globalAlpha = Number.parseFloat(scs.opacity) || 0.85;
            ctx.fillStyle = scs.color;
            ctx.font = `${scs.fontWeight} ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
            if ('letterSpacing' in ctx)
                ctx.letterSpacing = scs.letterSpacing;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'top';
            const tx = sr.right - cardRect.left;
            const ty = sr.top - cardRect.top + (lh - fontSize) * 0.22;
            ctx.fillText(stampEl.textContent.toUpperCase(), tx, ty);
            ctx.restore();
        }
    }
    paintYouTubeGlassCard(ctx, entry, w, h, cardRect, wx, wy, ww, wh, rootCs, cardCs, accent) {
        const glassBg = cardCs.backgroundColor || rootCs.getPropertyValue('--glass-bg').trim() || (this.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(240,236,228,0.54)');
        const glassBorder = cardCs.borderColor || rootCs.getPropertyValue('--glass-border').trim() || (this.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(18,19,25,0.18)');
        const rimTop = rootCs.getPropertyValue('--glass-rim-top').trim() || (this.isDark ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.72)');
        const rule = rootCs.getPropertyValue('--rule').trim() || (this.isDark ? 'rgba(246,246,249,0.14)' : 'rgba(17,18,24,0.18)');
        const fieldBg = rootCs.getPropertyValue('--photo-frame-field').trim() || (this.isDark ? '#1f2128' : '#e6e8ee');
        const inkStrong = rootCs.getPropertyValue('--ink').trim() || (this.isDark ? '#f6f6f9' : '#111218');
        const radius = entry.cornerRadiusPx;
        // 1) Полупрозрачная матово-стеклянная подложка (читается чисто поверх GLSL-фона без backdrop-filter)
        drawRoundedRectPath(ctx, 0, 0, w, h, radius);
        ctx.fillStyle = this.isDark ? 'rgba(20, 22, 29, 0.52)' : 'rgba(244, 240, 232, 0.68)';
        ctx.fill();
        ctx.fillStyle = glassBg;
        ctx.fill();
        // Тонкий верхний блик стекла (`inset 0 1px 0 var(--glass-rim-top)`)
        ctx.save();
        drawRoundedRectPath(ctx, 1, 1, w - 2, h - 2, Math.max(0, radius - 1));
        ctx.clip();
        const topGloss = ctx.createLinearGradient(0, 0, 0, Math.min(28, h * 0.25));
        topGloss.addColorStop(0, this.isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.36)');
        topGloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = topGloss;
        ctx.fillRect(0, 0, w, Math.min(28, h * 0.25));
        ctx.strokeStyle = rimTop;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(radius, 1);
        ctx.lineTo(w - radius, 1);
        ctx.stroke();
        ctx.restore();
        drawRoundedRectPath(ctx, 0.5, 0.5, w - 1, h - 1, Math.max(0, radius - 0.5));
        ctx.strokeStyle = glassBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
        // 2) Превью-окно ролика
        const winR = entry.windowRadiusPx;
        ctx.save();
        drawRoundedRectPath(ctx, wx, wy, ww, wh, winR);
        ctx.clip();
        if (entry.spec.imgEl && entry.spec.imgEl.complete && entry.spec.imgEl.naturalWidth > 0) {
            const img = entry.spec.imgEl;
            const [cx, cy, cw, ch] = computeCoverCrop(img.naturalWidth, img.naturalHeight, ww, wh);
            ctx.drawImage(img, cx * img.naturalWidth, cy * img.naturalHeight, cw * img.naturalWidth, ch * img.naturalHeight, wx, wy, ww, wh);
        }
        else {
            ctx.fillStyle = fieldBg;
            ctx.fillRect(wx, wy, ww, wh);
            this.paintQuietSurface(ctx, 'eugene', wx, wy, ww, wh, fieldBg, inkStrong, accent);
        }
        ctx.restore();
        drawRoundedRectPath(ctx, wx + 0.5, wy + 0.5, ww - 1, wh - 1, Math.max(0, winR - 0.5));
        ctx.strokeStyle = rule;
        ctx.lineWidth = 1;
        ctx.stroke();
        // 3) Круглый стеклянный бейдж Play в правом нижнем углу превью
        const badgeEl = entry.spec.el.querySelector('.me-yt-play-badge');
        if (badgeEl) {
            const br = badgeEl.getBoundingClientRect();
            const bx = br.left - cardRect.left + br.width * 0.5;
            const by = br.top - cardRect.top + br.height * 0.5;
            const bRad = Math.min(br.width, br.height) * 0.5;
            ctx.save();
            ctx.beginPath();
            ctx.arc(bx, by, bRad, 0, Math.PI * 2);
            ctx.fillStyle = this.isDark ? 'rgba(20, 22, 28, 0.58)' : 'rgba(244, 241, 235, 0.72)';
            ctx.fill();
            ctx.strokeStyle = glassBorder;
            ctx.lineWidth = 1;
            ctx.stroke();
            // Треугольник Play (точная форма viewBox 0..24: M8.2 5.6 L18.4 12 L8.2 18.4 Z)
            const s = 14 / 24;
            const ox = bx - 7;
            const oy = by - 7;
            ctx.fillStyle = inkStrong;
            ctx.beginPath();
            ctx.moveTo(ox + 8.2 * s, oy + 5.6 * s);
            ctx.lineTo(ox + 18.4 * s, oy + 12 * s);
            ctx.lineTo(ox + 8.2 * s, oy + 18.4 * s);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
        }
        // 4) Заголовок, штамп и подпись ролика
        const titleEl = entry.spec.el.querySelector('.me-yt-glass-title');
        const stampEl = entry.spec.el.querySelector('.me-yt-glass-stamp');
        const capEl = entry.spec.el.querySelector('.me-yt-glass-caption');
        if (titleEl && titleEl.textContent) {
            const tr = titleEl.getBoundingClientRect();
            const tcs = window.getComputedStyle(titleEl);
            const fontSize = Number.parseFloat(tcs.fontSize) || 13.5;
            const lh = Number.parseFloat(tcs.lineHeight) || fontSize * 1.25;
            ctx.fillStyle = tcs.color;
            ctx.font = `${tcs.fontWeight} ${fontSize}px "Bricolage Grotesque", system-ui, sans-serif`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            const txt = truncateEllipsis(ctx, titleEl.textContent, Math.max(40, tr.width));
            ctx.fillText(txt, tr.left - cardRect.left, tr.top - cardRect.top + (lh - fontSize) * 0.22);
        }
        if (stampEl && stampEl.textContent) {
            const sr = stampEl.getBoundingClientRect();
            const scs = window.getComputedStyle(stampEl);
            const fontSize = Number.parseFloat(scs.fontSize) || 10;
            const lh = Number.parseFloat(scs.lineHeight) || fontSize * 1.25;
            ctx.fillStyle = scs.color;
            ctx.font = `${scs.fontWeight} ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'top';
            ctx.fillText(stampEl.textContent.toUpperCase(), sr.right - cardRect.left, sr.top - cardRect.top + (lh - fontSize) * 0.2);
        }
        if (capEl && capEl.textContent) {
            const cr = capEl.getBoundingClientRect();
            const ccs = window.getComputedStyle(capEl);
            const fontSize = Number.parseFloat(ccs.fontSize) || 10.5;
            const lh = Number.parseFloat(ccs.lineHeight) || fontSize * 1.45;
            ctx.fillStyle = ccs.color;
            ctx.font = `${ccs.fontWeight} ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            drawWrappedText(ctx, capEl.textContent, cr.left - cardRect.left, cr.top - cardRect.top + (lh - fontSize) * 0.25, Math.max(40, cr.width + 2), lh, 3);
        }
    }
    paintQuietSurface(ctx, chapterId, x, y, w, h, fieldBg, inkStrong, accent) {
        const diag = ctx.createLinearGradient(x, y, x + w, y + h);
        if (chapterId === 'lis') {
            diag.addColorStop(0, this.isDark ? '#342318' : '#d5c1af');
            diag.addColorStop(1, fieldBg);
            ctx.fillStyle = diag;
            ctx.fillRect(x, y, w, h);
            const rad = ctx.createRadialGradient(x + w * 0.72, y + h * 0.24, 0, x + w * 0.72, y + h * 0.24, Math.max(w, h) * 0.65);
            rad.addColorStop(0, 'rgba(255, 174, 78, 0.28)');
            rad.addColorStop(1, 'rgba(255, 174, 78, 0)');
            ctx.fillStyle = rad;
            ctx.fillRect(x, y, w, h);
            return;
        }
        if (chapterId === 'eugene') {
            diag.addColorStop(0, this.isDark ? '#32251b' : '#d8c8b9');
            diag.addColorStop(1, fieldBg);
            ctx.fillStyle = diag;
            ctx.fillRect(x, y, w, h);
            const rad = ctx.createRadialGradient(x + w * 0.28, y + h * 0.26, 0, x + w * 0.28, y + h * 0.26, Math.max(w, h) * 0.65);
            rad.addColorStop(0, 'rgba(255, 188, 98, 0.24)');
            rad.addColorStop(1, 'rgba(255, 188, 98, 0)');
            ctx.fillStyle = rad;
            ctx.fillRect(x, y, w, h);
            return;
        }
        // Общая спокойная архивная поверхность с лёгким акцентом главы
        ctx.save();
        ctx.globalAlpha = 0.08;
        diag.addColorStop(0, inkStrong);
        diag.addColorStop(1, 'transparent');
        ctx.fillStyle = diag;
        ctx.fillRect(x, y, w, h);
        ctx.restore();
        ctx.save();
        ctx.globalAlpha = 0.2;
        const rad = ctx.createRadialGradient(x + w * 0.24, y + h * 0.3, 0, x + w * 0.24, y + h * 0.3, Math.max(w, h) * 0.65);
        rad.addColorStop(0, accent);
        rad.addColorStop(1, 'transparent');
        ctx.fillStyle = rad;
        ctx.fillRect(x, y, w, h);
        ctx.restore();
    }
    // ───────────────────────────── цикл рендера (0 draw calls в покое) ─────────────────────────────
    requestRender() {
        this.needsRender = true;
        this.wake();
    }
    wake() {
        if (!this.active || this.disposed || document.hidden || !this.renderer)
            return;
        if (this.rafId !== 0)
            return;
        this.lastMs = performance.now();
        this.rafId = requestAnimationFrame(this.tick);
    }
    stopLoop() {
        if (this.rafId !== 0) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    }
    tick = (now) => {
        this.rafId = 0;
        if (!this.active || this.disposed || document.hidden || !this.renderer || !this.scene || !this.camera) {
            return;
        }
        const dt = paperClamp((now - this.lastMs) / 1000, 0.001, 0.05);
        this.lastMs = now;
        this.time += dt;
        // Считаем скорость скролла строго 1 раз за rAF по реальному смещению scrollTop — без всплесков и двойных рендеров
        const curScrollTop = this.panel.scrollTop;
        const scrollDelta = curScrollTop - this.lastTrackedScrollTop;
        this.lastTrackedScrollTop = curScrollTop;
        if (Math.abs(scrollDelta) > 0.25) {
            const instantVel = paperClamp(scrollDelta / dt, -2800, 2800);
            this.scrollVelPx = paperDamp(this.scrollVelPx, instantVel, 14, dt);
        }
        else {
            this.scrollVelPx *= Math.exp(-11 * dt);
            if (Math.abs(this.scrollVelPx) < 1.5)
                this.scrollVelPx = 0;
        }
        const normScrollTarget = paperClamp(this.scrollVelPx / 1900, -1.1, 1.1);
        this.smoothScrollVel = paperDamp(this.smoothScrollVel, normScrollTarget, 11, dt);
        if (Math.abs(this.smoothScrollVel) < 0.002 && normScrollTarget === 0) {
            this.smoothScrollVel = 0;
        }
        // Глобальный вектор блика бумаги за курсором
        this.smoothNX = paperDamp(this.smoothNX, this.pointerNX, 5, dt);
        this.smoothNY = paperDamp(this.smoothNY, this.pointerNY, 5, dt);
        const anyBusy = this.updateAndRender(dt);
        const stillMoving = anyBusy ||
            this.needsRender ||
            Math.abs(this.scrollVelPx) > 1.5 ||
            Math.abs(this.smoothScrollVel) > 0.003;
        if (stillMoving) {
            this.rafId = requestAnimationFrame(this.tick);
        }
    };
    renderSettledFrame() {
        this.smoothScrollVel = 0;
        this.scrollVelPx = 0;
        this.updateAndRender(0.016);
    }
    updateAndRender(dt) {
        if (!this.renderer || !this.scene || !this.camera)
            return false;
        this.needsRender = false;
        const scrollTop = this.panel.scrollTop;
        const scrollLeft = this.panel.scrollLeft;
        this.lastTrackedScrollTop = scrollTop;
        const halfViewW = this.viewW * 0.5;
        const halfViewH = this.viewH * 0.5;
        let anyBusy = false;
        for (const entry of this.entries) {
            if (!entry.inView) {
                entry.mesh.visible = false;
                continue;
            }
            if (entry.texDirty) {
                this.paintEntryTexture(entry);
            }
            if (entry.cropStale && entry.hasMediaReady) {
                const sw = entry.spec.videoEl?.videoWidth || entry.spec.imgEl?.naturalWidth || 0;
                const sh = entry.spec.videoEl?.videoHeight || entry.spec.imgEl?.naturalHeight || 0;
                if (sw > 0 && sh > 0)
                    this.syncMediaCrop(entry, sw, sh);
            }
            // Пружинное сглаживание ховера, нажатия и волны (точные константы `Photos`)
            const hRate = entry.hoverTarget > entry.hoverStrength ? 14 : 7.5;
            const pRate = entry.pressTarget > entry.pressStrength ? 20 : 11;
            entry.hoverStrength = paperDamp(entry.hoverStrength, entry.hoverTarget, hRate, dt);
            entry.pressStrength = paperDamp(entry.pressStrength, entry.pressTarget, pRate, dt);
            entry.hoverUV.lerp(entry.targetHoverUV, 1 - Math.exp(-16 * dt));
            entry.cursorSpeed = paperDamp(entry.cursorSpeed, 0, 10, dt);
            if (entry.hoverStrength < 0.0015 && entry.hoverTarget === 0)
                entry.hoverStrength = 0;
            if (entry.pressStrength < 0.0015 && entry.pressTarget === 0)
                entry.pressStrength = 0;
            if (entry.cursorSpeed < 0.002)
                entry.cursorSpeed = 0;
            const screenLeft = entry.docLeft - scrollLeft;
            const screenTop = entry.docTop - scrollTop;
            const cx = screenLeft + entry.width * 0.5;
            const cy = screenTop + entry.height * 0.5;
            const worldW = entry.width * this.worldPerPx;
            const worldH = entry.height * this.worldPerPx;
            const cardScale = Math.max(worldW, worldH) / PAPER_BASE_LONG_EDGE;
            const wx = (cx - halfViewW) * this.worldPerPx;
            const wy = -(cy - halfViewH) * this.worldPerPx;
            // Подъём и лёгкий масштаб на ховере + мягкое продавливание при нажатии
            const liftZ = (entry.hoverStrength * PAPER_HOVER_LIFT_Z - entry.pressStrength * PAPER_PRESS_LIFT_DIP) *
                cardScale;
            const scaleMul = 1 +
                entry.hoverStrength * PAPER_HOVER_SCALE_BOOST -
                entry.pressStrength * PAPER_PRESS_SCALE_DIP;
            // Угол наклона листа: ховер-точка (1-в-1 с Photos) + деликатная инерция скролла
            const hoverTiltX = -(entry.hoverUV.y - 0.5) * PAPER_HOVER_TILT_MAX * entry.hoverStrength;
            const hoverTiltY = (entry.hoverUV.x - 0.5) * PAPER_HOVER_TILT_MAX * entry.hoverStrength;
            const scrollTiltX = paperClamp(this.smoothScrollVel * 0.048, -0.055, 0.055);
            this.tmpEuler.set(hoverTiltX + scrollTiltX, hoverTiltY, 0, 'XYZ');
            // Воздушный прогиб краёв бумаги от скорости вертикального скролла
            entry.uniforms.uVelLocal.value.set(0, paperClamp(this.smoothScrollVel * 0.95, -1.1, 1.1), paperClamp(Math.abs(this.smoothScrollVel) * 0.42, 0, 0.8));
            entry.uniforms.uHoverUV.value.copy(entry.hoverUV);
            entry.uniforms.uHoverStrength.value = entry.hoverStrength;
            entry.uniforms.uPressStrength.value = entry.pressStrength;
            entry.uniforms.uCursorSpeed.value = entry.cursorSpeed;
            entry.uniforms.uSheen.value.set(this.smoothNX, this.smoothNY);
            entry.uniforms.uTime.value = this.time;
            entry.mesh.position.set(wx, wy, liftZ);
            entry.mesh.quaternion.setFromEuler(this.tmpEuler);
            entry.mesh.scale.set(worldW * scaleMul, worldH * scaleMul, cardScale);
            entry.mesh.renderOrder = entry.hoverStrength > 0.04 ? 4 : 2;
            entry.mesh.visible = true;
            const videoPlaying = entry.isVideoTex &&
                entry.spec.videoEl !== null &&
                !entry.spec.videoEl.paused &&
                entry.spec.videoEl.readyState >= 2;
            if (videoPlaying && entry.mediaTex) {
                entry.mediaTex.needsUpdate = true;
            }
            if (videoPlaying ||
                entry.hoverStrength > 0.0015 ||
                entry.hoverTarget > 0 ||
                entry.pressStrength > 0.0015 ||
                entry.pressTarget > 0 ||
                entry.cursorSpeed > 0.002) {
                anyBusy = true;
            }
        }
        this.renderer.render(this.scene, this.camera);
        this.renderedOnce = true;
        // Скрываем DOM-дубликаты ТОЛЬКО после того, как WebGL уже нарисовал их на канвасе (ноль моргания)
        for (const entry of this.entries) {
            if (entry.inView && !entry.glMounted) {
                entry.glMounted = true;
                entry.spec.el.classList.add('is-gl-ready');
            }
        }
        return anyBusy;
    }
    onWindowPointerMove = (e) => {
        if (e.pointerType !== 'mouse' || !this.active)
            return;
        this.pointerNX = paperClamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
        this.pointerNY = paperClamp(-((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1), -1, 1);
    };
    onWindowBlur = () => {
        for (const entry of this.entries) {
            entry.hoverTarget = 0;
            entry.pressTarget = 0;
            entry.touchPointerId = -1;
        }
        this.wake();
    };
    onVisibilityChange = () => {
        if (document.hidden) {
            this.stopLoop();
        }
        else if (this.active) {
            this.requestRender();
        }
    };
}
//# sourceMappingURL=meMedia3d.js.map