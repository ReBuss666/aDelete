import type { ScrambleQueueItem } from './types.js';

export interface ScrambleWaveOptions {
  /** Общая длительность волны слева направо (по умолчанию 620 мс). */
  durationMs?: number;
  /** Сколько крайних символов одновременно перебираются на фронте волны (2–3). */
  frontierSize?: number;
  /** Пользовательский набор глифов (если не задан — подбирается по регистру без скачков ширины). */
  glyphs?: string;
  /** Не перезапускать, если волна уже идёт (защита от дёрганья при быстром ховере). */
  skipIfRunning?: boolean;
}

const DEFAULT_HERO_CHARS = '!-_\\/[]{}—=+*^?#';
const UPPER_WAVE_GLYPHS = 'ABCDEFGHKNPRSTUVXYZ0123456789/#';
const UPPER_NARROW_GLYPHS = 'IJLT1/';
const UPPER_WIDE_GLYPHS = 'MWOQ0#';
const LOWER_WAVE_GLYPHS = 'acdeghknpqsuvxyz023456789';
const LOWER_NARROW_GLYPHS = 'iljfrt1/';
const LOWER_WIDE_GLYPHS = 'mw0#';
const CYR_UPPER_GLYPHS = 'АБВГДЕКНОПРСТУХЦЧ0123456789';
const CYR_LOWER_GLYPHS = 'абвгдекнопрстухцч0123456789';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
}

function isStaticChar(ch: string): boolean {
  return /[\s·.,:;—–\-!?«»"“”()[\]/|+*]/.test(ch);
}

function pickGlyphPool(ch: string, custom?: string): string {
  if (custom) return custom;
  const code = ch.charCodeAt(0);
  if (code >= 0x0410 && code <= 0x042f) return CYR_UPPER_GLYPHS;
  if (code >= 0x0430 && code <= 0x044f) return CYR_LOWER_GLYPHS;
  if (ch >= 'a' && ch <= 'z') {
    if (ch === 'i' || ch === 'l' || ch === 'j' || ch === 'f' || ch === 'r' || ch === 't') {
      return LOWER_NARROW_GLYPHS;
    }
    if (ch === 'm' || ch === 'w') {
      return LOWER_WIDE_GLYPHS;
    }
    return LOWER_WAVE_GLYPHS;
  }
  if (ch === 'I' || ch === 'J' || ch === 'L' || ch === '1') {
    return UPPER_NARROW_GLYPHS;
  }
  if (ch === 'M' || ch === 'W') {
    return UPPER_WIDE_GLYPHS;
  }
  return UPPER_WAVE_GLYPHS;
}

export class TextScramble {
  private readonly el: HTMLElement;
  private readonly chars = DEFAULT_HERO_CHARS;
  private queue: ScrambleQueueItem[] = [];
  private rafId = 0;
  private startTime = 0;
  private resolve?: () => void;

  // Состояние волнового режима слева направо (0 layout shift, 2–3 активных символа)
  private waveTarget = '';
  private waveDurationMs = 620;
  private waveFrontier = 3;
  private waveCustomGlyphs: string | undefined;
  private waveLastTick = 0;
  private waveCache: string[] = [];

  constructor(el: HTMLElement) {
    this.el = el;
    this.update = this.update.bind(this);
    this.updateWave = this.updateWave.bind(this);
  }

  public get isRunning(): boolean {
    return this.rafId !== 0;
  }

  public cancel(restoreTarget = false): void {
    const wasRunning = this.rafId !== 0;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    if (restoreTarget && wasRunning && this.waveTarget) {
      this.el.textContent = this.waveTarget;
    }
    this.resolve?.();
    this.resolve = undefined;
  }

  public setText(newText: string): Promise<void> {
    if (prefersReducedMotion()) {
      this.cancel();
      this.el.textContent = newText;
      return Promise.resolve();
    }

    const oldText = this.el.textContent ?? '';
    const length = Math.max(oldText.length, newText.length);

    this.cancel();

    const promise = new Promise<void>((res) => {
      this.resolve = res;
    });

    this.queue = [];
    for (let i = 0; i < length; i++) {
      const from = oldText.charAt(i);
      const to = newText.charAt(i);
      const start = Math.random() * 0.28;
      const end = start + 0.18 + Math.random() * 0.32;
      this.queue.push({ from, to, start, end, char: '' });
    }

    this.startTime = performance.now();
    this.update();
    return promise;
  }

  /**
   * Тактильная читаемая волна слева направо (~550–720 мс):
   * одновременно перебираются 2–3 крайних символа с подбором глифов по регистру,
   * пробелы и пунктуация остаются стабильными, при prefers-reduced-motion текст ставится мгновенно.
   */
  public runWave(targetText?: string, options?: ScrambleWaveOptions): Promise<void> {
    const nextText = targetText ?? this.el.dataset.value ?? this.el.textContent ?? '';

    if (options?.skipIfRunning && this.rafId !== 0 && nextText === this.waveTarget) {
      return Promise.resolve();
    }

    this.cancel();

    if (prefersReducedMotion() || nextText.length === 0) {
      this.waveTarget = nextText;
      this.el.textContent = nextText;
      return Promise.resolve();
    }

    this.waveTarget = nextText;
    this.waveDurationMs = Math.max(180, options?.durationMs ?? 620);
    this.waveFrontier = Math.max(1, Math.min(4, options?.frontierSize ?? 3));
    this.waveCustomGlyphs = options?.glyphs;
    this.waveCache = Array.from(nextText);
    this.waveLastTick = 0;
    this.startTime = performance.now();

    const promise = new Promise<void>((res) => {
      this.resolve = res;
    });

    this.updateWave();
    return promise;
  }

  private update(): void {
    const elapsed = (performance.now() - this.startTime) / 1000;
    const fragment = document.createDocumentFragment();
    let complete = 0;

    for (const item of this.queue) {
      if (elapsed >= item.end) {
        complete++;
        fragment.appendChild(document.createTextNode(item.to));
      } else if (elapsed >= item.start) {
        if (!item.char || Math.random() < 0.25) {
          item.char = this.randomChar(this.chars);
        }
        const span = document.createElement('span');
        span.className = 'd-glitch';
        span.textContent = item.char;
        fragment.appendChild(span);
      } else {
        fragment.appendChild(document.createTextNode(item.from));
      }
    }

    this.el.replaceChildren(fragment);

    if (complete === this.queue.length) {
      this.rafId = 0;
      this.resolve?.();
      this.resolve = undefined;
    } else {
      this.rafId = requestAnimationFrame(this.update);
    }
  }

  private updateWave(): void {
    const now = performance.now();
    const t = Math.min(1, (now - this.startTime) / this.waveDurationMs);
    const len = this.waveTarget.length;

    if (t >= 1) {
      this.el.textContent = this.waveTarget;
      this.rafId = 0;
      this.resolve?.();
      this.resolve = undefined;
      return;
    }

    // Частота смены глифов ~22 Гц (44 мс) — каждый шаг чётко читается глазом
    const shouldRefreshGlyphs = now - this.waveLastTick >= 44;
    if (shouldRefreshGlyphs) {
      this.waveLastTick = now;
    }

    // Позиция фронта волны слева направо: [0 .. len + frontier]
    const head = Math.floor(t * (len + this.waveFrontier));
    const settled = Math.max(0, head - this.waveFrontier);
    const frontierEnd = Math.min(len, head);

    const fragment = document.createDocumentFragment();
    if (settled > 0) {
      fragment.appendChild(document.createTextNode(this.waveTarget.slice(0, settled)));
    }

    for (let i = settled; i < frontierEnd; i++) {
      const ch = this.waveTarget.charAt(i);
      if (isStaticChar(ch)) {
        fragment.appendChild(document.createTextNode(ch));
        continue;
      }
      if (shouldRefreshGlyphs || !this.waveCache[i] || this.waveCache[i] === ch) {
        const pool = pickGlyphPool(ch, this.waveCustomGlyphs);
        this.waveCache[i] = this.randomChar(pool);
      }
      const span = document.createElement('span');
      span.className = 'd-glitch';
      span.textContent = this.waveCache[i] ?? ch;
      fragment.appendChild(span);
    }

    if (frontierEnd < len) {
      fragment.appendChild(document.createTextNode(this.waveTarget.slice(frontierEnd)));
    }

    this.el.replaceChildren(fragment);
    this.rafId = requestAnimationFrame(this.updateWave);
  }

  private randomChar(pool: string): string {
    const idx = Math.floor(Math.random() * pool.length);
    return pool.charAt(idx);
  }
}
