import { fetchId3, parseFileName } from './id3.js';

export type CoverSource = 'pending' | 'manifest' | 'id3' | 'generated';

export interface Track {
  index: number;
  readonly src: string;
  title: string;
  artist: string;
  album: string;
  /** Необязательный тег полки/настроения из tracks.json (например, "Night", "Chill"). */
  tag?: string;
  /** URL обложки: путь из манифеста, blob: из APIC или blob: процедурной графики. */
  cover: string;
  coverSource: CoverSource;
  /** Детерминированный оттенок трека (для процедурных акцентов). */
  hue: number;
  metaReady: boolean;
}

/** `changed === null` — список целиком (пере)загружен; иначе обновились метаданные одного трека. */
export type PlaylistListener = (tracks: readonly Track[], changed: Track | null) => void;

interface ManifestEntry {
  src: string;
  title?: string;
  artist?: string;
  /** Явный путь к обложке или `null`, если у трека заведомо нет файла обложки (без сетевых запросов). */
  cover?: string | null;
  tag?: string;
}

interface TrackInternal extends Track {
  lockedTitle: boolean;
  lockedArtist: boolean;
}

export const DEFAULT_MANIFEST_URL = '../assets/music/tracks.json';

function extractBaseName(src: string): string {
  const clean = src.split(/[?#]/)[0] ?? '';
  const lastSlash = clean.lastIndexOf('/');
  const encoded = lastSlash >= 0 ? clean.slice(lastSlash + 1) : clean;
  let decoded = encoded;
  try {
    decoded = decodeURIComponent(encoded);
  } catch {
    decoded = encoded;
  }
  return decoded.replace(/\.[^.]+$/, '').trim();
}

/** Прямой путь к `.webp`-обложке рядом с локальным аудиофайлом без предварительных HEAD-проб. */
function deriveLocalWebpCover(src: string): string {
  if (/^(https?:|blob:|data:)/.test(src)) return '';
  const base = extractBaseName(src);
  if (!base) return '';
  return resolveAssetPath(`covers/${base}.webp`);
}

function encodePathSegments(path: string): string {
  return path
    .split('/')
    .map((seg) => (seg === '' || seg === '.' || seg === '..' ? seg : encodeURIComponent(seg)))
    .join('/');
}

export function resolveAssetPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^(https?:|blob:|data:)/.test(trimmed)) return trimmed;
  if (/^(\/|\.\.\/)/.test(trimmed)) return encodePathSegments(trimmed);
  if (trimmed.startsWith('assets/')) return encodePathSegments(`../${trimmed}`);
  return encodePathSegments(`../assets/music/${trimmed}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function optString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

/** Поддерживает `["a.mp3", ...]`, `[{ src, title?, artist?, cover? }, ...]` и `{ tracks: [...] }`. */
function normalizeManifest(raw: unknown): ManifestEntry[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : isRecord(raw) && Array.isArray(raw.tracks)
      ? (raw.tracks as unknown[])
      : [];

  const out: ManifestEntry[] = [];
  for (const item of list) {
    if (typeof item === 'string') {
      if (item.trim()) out.push({ src: item.trim() });
      continue;
    }
    if (!isRecord(item)) continue;
    const src = optString(item.src);
    if (!src) continue;
    const cover: string | null | undefined =
      item.cover === null ? null : optString(item.cover);
    out.push({
      src,
      title: optString(item.title),
      artist: optString(item.artist),
      cover,
      tag: optString(item.tag),
    });
  }
  return out;
}

/** FNV-1a 32-bit. */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return `${text.slice(0, lo).trimEnd()}…`;
}

/**
 * Минималистичная процедурная обложка альбома по хэшу названия:
 * один из 4 мотивов (кольца, диагональные полосы, точечная сетка, баухаус) + мелкая типографика.
 */
export function drawProceduralCover(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  title: string,
  artist: string
): void {
  const seed = hashString(`${artist}\u2014${title}`);
  const rnd = mulberry32(seed);
  const hue = seed % 360;
  const dark = rnd() > 0.42;
  const bg = dark ? `hsl(${hue}, 16%, 10%)` : `hsl(${hue}, 22%, 90%)`;
  const ink = dark ? 'rgba(244, 243, 238, 0.9)' : 'rgba(14, 14, 18, 0.88)';
  const accent = `hsl(${Math.round((hue + 140 + rnd() * 80) % 360)}, 74%, ${dark ? 60 : 50}%)`;
  const u = size / 100;

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, size, size);

  const variant = (seed >>> 3) % 4;
  ctx.lineCap = 'round';

  if (variant === 0) {
    const cx = x + (28 + rnd() * 44) * u;
    const cy = y + (24 + rnd() * 40) * u;
    ctx.strokeStyle = ink;
    for (let i = 0; i < 11; i++) {
      ctx.globalAlpha = 0.85 - i * 0.065;
      ctx.lineWidth = 1.1 * u;
      ctx.beginPath();
      ctx.arc(cx, cy, (7 + i * 6.5) * u, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx, cy, 6 * u, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 1) {
    ctx.save();
    ctx.translate(x + size / 2, y + size / 2);
    ctx.rotate(rnd() > 0.5 ? Math.PI / 4 : -Math.PI / 4);
    const accentIdx = Math.floor(rnd() * 9);
    for (let i = -9; i <= 9; i++) {
      ctx.fillStyle = i === accentIdx ? accent : ink;
      ctx.globalAlpha = i === accentIdx ? 1 : 0.82;
      ctx.fillRect(i * 11 * u, -80 * u, 5 * u, 160 * u);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  } else if (variant === 2) {
    const n = 8;
    const step = 76 / (n - 1);
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const lit = rnd() < 0.16;
        ctx.fillStyle = lit ? accent : ink;
        ctx.globalAlpha = lit ? 1 : 0.7;
        ctx.beginPath();
        ctx.arc(x + (12 + col * step) * u, y + (10 + row * step) * u, (lit ? 2.8 : 1.4) * u, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  } else {
    const corner = Math.floor(rnd() * 4);
    const cx = x + (corner % 2 === 0 ? 30 : 70) * u;
    const cy = y + (corner < 2 ? 32 : 62) * u;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx, cy, 26 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.fillRect(x + 10 * u, y + (corner < 2 ? 66 : 18) * u, 80 * u, 5 * u);
    ctx.beginPath();
    ctx.arc(x + (corner % 2 === 0 ? 74 : 26) * u, cy, 12 * u, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
  }

  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.9;
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${7 * u}px "Bricolage Grotesque", system-ui, sans-serif`;
  ctx.fillText(fitText(ctx, title, 84 * u), x + 8 * u, y + 90 * u);
  ctx.font = `400 ${3.6 * u}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.globalAlpha = 0.6;
  ctx.fillText(fitText(ctx, (artist || 'aDelete').toUpperCase(), 84 * u), x + 8 * u, y + 95.5 * u);
  ctx.restore();
}

export class Playlist {
  private tracks: TrackInternal[] = [];
  private readonly listeners = new Set<PlaylistListener>();
  private readonly objectUrls = new Set<string>();
  private readonly probedSrcs = new Set<string>();
  private readonly inFlightProbes = new Map<string, Promise<void>>();
  private abort: AbortController | null = null;
  private loadedFlag = false;

  public get loaded(): boolean {
    return this.loadedFlag;
  }

  public getTracks(): readonly Track[] {
    return this.tracks;
  }

  public subscribe(listener: PlaylistListener): () => void {
    this.listeners.add(listener);
    if (this.loadedFlag) listener(this.tracks, null);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async load(manifestUrl = DEFAULT_MANIFEST_URL): Promise<readonly Track[]> {
    this.releaseResources();
    const abort = new AbortController();
    this.abort = abort;

    let entries: ManifestEntry[] = [];
    try {
      const sep = manifestUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${manifestUrl}${sep}t=${Date.now()}`, { cache: 'no-store', signal: abort.signal });
      if (res.ok) entries = normalizeManifest(await res.json());
    } catch {
      entries = [];
    }
    if (abort.signal.aborted) return this.tracks;

    this.tracks = entries
      .map((entry, index) => this.createTrack(entry, index))
      .filter((t) => t.src.length > 0);
    this.loadedFlag = true;
    this.emit(null);

    // Обложки и ID3 проверяются лениво через ensureTrackCover() при попадании в видимый пул или активации трека
    return this.tracks;
  }

  /** Перемешивает треки алгоритмом Фишера — Йетса, гарантируя новый порядок при 2+ треках и возвращая новый массив. */
  public shuffleTracks(): readonly Track[] {
    const n = this.tracks.length;
    if (n <= 1) return this.tracks;

    const prevSrcs = this.tracks.map((t) => t.src);
    const next = [...this.tracks];
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const a = next[i];
      const b = next[j];
      if (a && b) {
        next[i] = b;
        next[j] = a;
      }
    }

    if (next.every((t, i) => t.src === prevSrcs[i])) {
      const first = next[0];
      const second = next[1];
      if (first && second) {
        next[0] = second;
        next[1] = first;
      }
    }

    for (let i = 0; i < next.length; i++) {
      const item = next[i];
      if (item) item.index = i;
    }

    this.tracks = next;
    this.emit(null);
    return next;
  }

  /**
   * Ленивая проверка обложки в `covers/` (и ID3 для `.mp3`) строго по требованию —
   * с дедупликацией параллельных вызовов и кэшированием неудачных проверок.
   */
  public ensureTrackCover(track: Track | null | undefined): Promise<void> {
    if (!track) return Promise.resolve();
    const byIdx = this.tracks[track.index];
    const internal = byIdx && byIdx.src === track.src
      ? byIdx
      : this.tracks.find((t) => t.src === track.src);
    if (!internal || internal.metaReady || this.probedSrcs.has(internal.src)) {
      return Promise.resolve();
    }

    const pending = this.inFlightProbes.get(internal.src);
    if (pending) return pending;

    const signal = this.abort?.signal;
    if (!signal || signal.aborted) return Promise.resolve();

    const job = this.resolveTrack(internal, signal)
      .then(() => {
        if (!signal.aborted) {
          this.probedSrcs.add(internal.src);
        }
      })
      .finally(() => {
        this.inFlightProbes.delete(internal.src);
      });

    this.inFlightProbes.set(internal.src, job);
    return job;
  }

  public dispose(): void {
    this.releaseResources();
    this.listeners.clear();
    this.tracks = [];
    this.loadedFlag = false;
  }

  private releaseResources(): void {
    this.abort?.abort();
    this.abort = null;
    this.probedSrcs.clear();
    this.inFlightProbes.clear();
    this.objectUrls.forEach((url) => URL.revokeObjectURL(url));
    this.objectUrls.clear();
  }

  private createTrack(entry: ManifestEntry, index: number): TrackInternal {
    const fromName = parseFileName(entry.src);
    const title = entry.title ?? fromName.title;
    const artist = entry.artist ?? fromName.artist;
    const src = resolveAssetPath(entry.src);
    const isMp3 = /\.mp3(?:$|[?#])/i.test(src);

    let cover = '';
    let coverSource: CoverSource = 'generated';
    if (entry.cover === null) {
      cover = '';
      coverSource = 'generated';
    } else if (entry.cover) {
      cover = resolveAssetPath(entry.cover);
      coverSource = cover ? 'manifest' : 'generated';
    } else {
      cover = deriveLocalWebpCover(src);
      coverSource = cover ? 'manifest' : 'generated';
    }

    const lockedTitle = entry.title !== undefined;
    const lockedArtist = entry.artist !== undefined;
    const metaReady = !isMp3 || (lockedTitle && lockedArtist && (entry.cover === null || cover.length > 0));

    return {
      index,
      src,
      title,
      artist,
      album: '',
      ...(entry.tag !== undefined ? { tag: entry.tag } : {}),
      cover,
      coverSource,
      hue: hashString(`${artist}\u2014${title}`) % 360,
      metaReady,
      lockedTitle,
      lockedArtist,
    };
  }

  private async resolveTrack(track: TrackInternal, signal: AbortSignal): Promise<void> {
    const isMp3 = /\.mp3(?:$|[?#])/i.test(track.src);
    const hasAllMeta = track.lockedTitle && track.lockedArtist && track.cover.length > 0;

    if (hasAllMeta || !isMp3) {
      if (!track.cover) track.coverSource = 'generated';
      track.metaReady = true;
      this.emit(track);
      return;
    }

    let tags: Awaited<ReturnType<typeof fetchId3>> = null;
    try {
      tags = await fetchId3(track.src, signal);
    } catch {
      tags = null;
    }
    if (signal.aborted) return;

    if (tags) {
      if (!track.lockedTitle && tags.title) track.title = tags.title;
      const artist = tags.artist ?? tags.albumArtist;
      if (!track.lockedArtist && artist) track.artist = artist;
      if (tags.album) track.album = tags.album;
    }

    if (!track.cover && tags?.picture) {
      const url = URL.createObjectURL(new Blob([tags.picture.data], { type: tags.picture.mime }));
      this.objectUrls.add(url);
      track.cover = url;
      track.coverSource = 'id3';
    }

    if (!track.cover) {
      // Процедурную обложку cassette3d.ts рисует напрямую через drawProceduralCover без лишнего PNG encode/decode
      track.coverSource = 'generated';
    }

    track.hue = hashString(`${track.artist}\u2014${track.title}`) % 360;
    track.metaReady = true;
    this.emit(track);
  }

  private emit(changed: Track | null): void {
    this.listeners.forEach((fn) => fn(this.tracks, changed));
  }
}
