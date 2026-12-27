import type { Lang } from './i18n.js';
import { ABOUT_CHAPTERS_JSON } from './aboutChaptersData.js';

export type AboutSide = 'A' | 'B';
export type AboutOpticsMode = 'off' | 'bend' | 'flare' | 'prism';
export type AboutGlslControlMode = AboutOpticsMode | 'debug';
export type AboutMediaKind = 'video' | 'image' | 'gif' | 'youtube';
export type AboutMediaFrameStyle = 'photo' | 'youtube';
export type AboutEditorialAlign = 'left' | 'right';
export type AboutLocale = 'en' | 'ru';

export type MeHeaderEffect =
  | 'none'
  | 'scramble'
  | 'detroit-led'
  | 'portal2'
  | 'terraria-logo'
  | 'undertale'
  | 'lis-rewind'
  | 'eugene-audio';

export type MeTextEffectKind =
  | 'none'
  | 'scramble-wave'
  | 'scramble-glitch'
  | 'typewriter'
  | 'reveal-fade';

export type MeTextEffectTrigger = 'hover' | 'in-view' | 'both' | 'click';
export type MeScrambleGlyphPreset = 'auto' | 'tech' | 'matrix' | 'minimal' | 'custom';

export interface MeTextEffect {
  kind: MeTextEffectKind;
  trigger?: MeTextEffectTrigger;
  durationMs?: number;
  frontierSize?: number;
  glyphPreset?: MeScrambleGlyphPreset;
  customGlyphs?: string;
}

export const SCRAMBLE_GLYPH_PRESETS: Record<Exclude<MeScrambleGlyphPreset, 'auto' | 'custom'>, string> = {
  tech: '!-_\\/[]{}—=+*^?#',
  matrix: '01ABCDEFGHKNPRSTUVXYZ/#',
  minimal: '·—/|:+*',
};

export function resolveScrambleGlyphs(effect?: MeTextEffect): string | undefined {
  if (!effect) return undefined;
  if (effect.glyphPreset === 'custom') {
    const custom = effect.customGlyphs?.trim();
    return custom && custom.length > 0 ? custom : undefined;
  }
  if (effect.glyphPreset === 'tech' || effect.glyphPreset === 'matrix' || effect.glyphPreset === 'minimal') {
    return SCRAMBLE_GLYPH_PRESETS[effect.glyphPreset];
  }
  return undefined;
}

export type MeMediaAspect = '21/9' | '16/9' | '4/3' | '1/1' | '4/5' | '3/4' | 'auto';
export type MeMediaFit = 'cover' | 'contain';
export type MeMediaType = 'image' | 'gif' | 'video';

export interface LocalizedText {
  en: string;
  ru: string;
}

export interface BlockTypography {
  font?: 'sans' | 'flex' | 'mono';
  sizeRem?: number;
  weight?: number;
  width?: number;
  lineHeight?: number;
  letterSpacingEm?: number;
  align?: 'left' | 'center' | 'right';
  opacity?: number;
  marginTopPx?: number;
  marginBottomPx?: number;
}

export interface MeParagraphBlock {
  id: string;
  type: 'paragraph';
  text: LocalizedText;
  variant?: 'lead' | 'body' | 'muted';
  style?: BlockTypography;
  effect?: MeTextEffect;
}

export interface MeQuoteBlock {
  id: string;
  type: 'quote';
  text: LocalizedText;
  /** Массив реплик для интерактивного диалогового окна Undertale (переключаются по клику). */
  lines?: LocalizedText[];
  variant?: 'editorial' | 'undertale-box';
  style?: BlockTypography;
  effect?: MeTextEffect;
}

export const UNDERTALE_DIALOGUE_LINES: readonly LocalizedText[] = [
  {
    en: "Despite everything, it's still you.",
    ru: 'Несмотря ни на что, это всё ещё ты.',
  },
  {
    en: 'Sometimes a few pixels and the right leitmotif stay with you longer than any blockbuster.',
    ru: 'Иногда пары пикселей и правильной мелодии хватает, чтобы запомнить игру навсегда.',
  },
  {
    en: 'No shaders, no 3D in this little black box — and somehow it still hits every time.',
    ru: 'В этом чёрном окне нет ни шейдеров, ни 3D — и всё равно оно работает.',
  },
  {
    en: '(A familiar melody plays quietly. It fills you with determination.)',
    ru: '(Тихо играет знакомая мелодия. Ты наполняешься решимостью.)',
  },
  {
    en: '...wait, are you really just clicking a dialogue box? Fair enough.',
    ru: '...подожди, ты правда просто сидишь и кликаешь по диалоговому окну? Уважаю.',
  },
];

export interface MeMediaItem {
  id: string;
  src?: string;
  mediaType: MeMediaType;
  captionLeft: LocalizedText;
  captionRight: LocalizedText;
  aspect?: MeMediaAspect;
  fit?: MeMediaFit;
  focalX?: number;
  focalY?: number;
  bend?: boolean;
}

export interface MeMediaSingleBlock {
  id: string;
  type: 'media-single';
  item: MeMediaItem;
}

export interface MeMediaPairBlock {
  id: string;
  type: 'media-pair';
  items: [MeMediaItem, MeMediaItem];
}

export interface MeYouTubeBlock {
  id: string;
  type: 'youtube';
  url: string;
  videoId?: string;
  thumbSrc?: string;
  title: LocalizedText;
  meta: LocalizedText;
  caption?: LocalizedText;
  bend?: boolean;
}

export interface MeSpacerBlock {
  id: string;
  type: 'spacer';
  heightPx: number;
}

export type MeBlock =
  | MeParagraphBlock
  | MeQuoteBlock
  | MeMediaSingleBlock
  | MeMediaPairBlock
  | MeYouTubeBlock
  | MeSpacerBlock;

export interface MeChapterTint {
  dark?: string;
  light?: string;
  darkSecondary?: string;
  lightSecondary?: string;
  accentDark?: string;
  accentLight?: string;
}

export interface MeArtFeature {
  imageSrc: string;
  imageCaption: LocalizedText;
  imageYear?: string;
  closing?: LocalizedText;
}

export interface MeAnglerFeature {
  imageSrc: string;
  wikiLabel: LocalizedText;
  wikiUrl: LocalizedText;
  closing?: LocalizedText;
}

export interface MeShowcaseCard {
  id: string;
  title: LocalizedText;
  latin?: string;
  source?: string;
  badge: LocalizedText;
  caption: LocalizedText;
  imageSrc?: string;
  objectPosition?: string;
  wikiUrl: LocalizedText;
}

export interface MeShowcaseFeature {
  columns?: 2 | 3;
  aspect?: '16/10' | '16/9';
  cards: MeShowcaseCard[];
  closing?: LocalizedText;
}

export interface MeAreciboZone {
  id: string;
  startRow: number;
  endRow: number;
  label: LocalizedText;
}

export interface MeAreciboFeature {
  imageSrc: string;
  defaultCaption: LocalizedText;
  zones: MeAreciboZone[];
  wikiLabel: LocalizedText;
  wikiUrl: LocalizedText;
  closing?: LocalizedText;
}

export interface MeFermiHypothesis {
  id: string;
  title: LocalizedText;
  body: LocalizedText;
}

export interface MeFermiFeature {
  hypotheses: MeFermiHypothesis[];
  wikiLabel: LocalizedText;
  wikiUrl: LocalizedText;
  closing?: LocalizedText;
}

export interface MeChapterData {
  id: string;
  side: AboutSide;
  align: AboutEditorialAlign;
  optics: AboutOpticsMode;
  year: string;
  kicker?: LocalizedText;
  title: LocalizedText;
  shortTitle?: LocalizedText;
  subtitle?: LocalizedText;
  hint?: LocalizedText;
  headerEffect: MeHeaderEffect;
  logoSrc?: string;
  audioSrc?: string | null;
  audioTitle?: string;
  audioMode?: 'loop' | 'oneshot';
  tint?: MeChapterTint;
  titleStyle?: BlockTypography;
  subtitleStyle?: BlockTypography;
  titleEffect?: MeTextEffect;
  subtitleEffect?: MeTextEffect;
  kickerEffect?: MeTextEffect;
  facts?: { en: string[]; ru: string[] };
  artFeature?: MeArtFeature;
  anglerFeature?: MeAnglerFeature;
  showcaseFeature?: MeShowcaseFeature;
  areciboFeature?: MeAreciboFeature;
  fermiFeature?: MeFermiFeature;
  blocks: MeBlock[];
}

export type AboutChapter = MeChapterData;

export const ABOUT_GLSL_MODES: readonly AboutGlslControlMode[] = [
  'off',
  'flare',
  'prism',
  'bend',
  'debug',
];

export const ME_HEADER_EFFECTS: readonly MeHeaderEffect[] = [
  'none',
  'scramble',
  'detroit-led',
  'portal2',
  'terraria-logo',
  'undertale',
  'lis-rewind',
  'eugene-audio',
];

export const ME_TEXT_EFFECT_KINDS: readonly MeTextEffectKind[] = [
  'none',
  'scramble-wave',
  'scramble-glitch',
  'typewriter',
  'reveal-fade',
];

export const ME_MEDIA_ASPECTS: readonly MeMediaAspect[] = [
  '16/9',
  '4/3',
  '1/1',
  '3/4',
  '4/5',
  '21/9',
  'auto',
];

export function resolveAboutLocale(lang: Lang): AboutLocale {
  return lang === 'ru' ? 'ru' : 'en';
}

export function parseYouTubeVideoId(input: string): string | undefined {
  const raw = input.trim();
  if (!raw) return undefined;
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const url = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const seg = url.pathname.split('/').filter(Boolean)[0];
      if (seg && /^[a-zA-Z0-9_-]{11}$/.test(seg)) return seg;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') &&
        parts[1] &&
        /^[a-zA-Z0-9_-]{11}$/.test(parts[1])
      ) {
        return parts[1];
      }
    }
  } catch {
    /* not a URL */
  }
  return undefined;
}

export function getYouTubeThumbUrl(block: Pick<MeYouTubeBlock, 'thumbSrc' | 'videoId' | 'url'>): string | undefined {
  if (block.thumbSrc && block.thumbSrc.trim()) return block.thumbSrc.trim();
  const id = block.videoId?.trim() || parseYouTubeVideoId(block.url);
  return id ? `https://i.ytimg.com/vi/${id}/maxresdefault.jpg` : undefined;
}

export function getYouTubeFallbackThumbUrl(block: Pick<MeYouTubeBlock, 'videoId' | 'url'>): string | undefined {
  const id = block.videoId?.trim() || parseYouTubeVideoId(block.url);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : undefined;
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asString(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback;
}

function asOptionalString(v: unknown): string | undefined {
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}

function asOptionalNumber(v: unknown, min?: number, max?: number): number | undefined {
  if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
  let out = v;
  if (min !== undefined && out < min) out = min;
  if (max !== undefined && out > max) out = max;
  return out;
}

function sanitizeLocalized(v: unknown, fallback = ''): LocalizedText {
  if (isRecord(v)) {
    const en = asString(v.en, asString(v.ru, fallback));
    const ru = asString(v.ru, en);
    return { en, ru };
  }
  if (typeof v === 'string') return { en: v, ru: v };
  return { en: fallback, ru: fallback };
}

function sanitizeTypography(v: unknown): BlockTypography | undefined {
  if (!isRecord(v)) return undefined;
  const out: BlockTypography = {};
  if (v.font === 'sans' || v.font === 'flex' || v.font === 'mono') out.font = v.font;
  const sizeRem = asOptionalNumber(v.sizeRem, 0.5, 10);
  if (sizeRem !== undefined) out.sizeRem = sizeRem;
  const weight = asOptionalNumber(v.weight, 100, 1000);
  if (weight !== undefined) out.weight = Math.round(weight);
  const width = asOptionalNumber(v.width, 25, 151);
  if (width !== undefined) out.width = Math.round(width);
  const lineHeight = asOptionalNumber(v.lineHeight, 0.8, 3);
  if (lineHeight !== undefined) out.lineHeight = lineHeight;
  const letterSpacingEm = asOptionalNumber(v.letterSpacingEm, -0.15, 0.5);
  if (letterSpacingEm !== undefined) out.letterSpacingEm = letterSpacingEm;
  if (v.align === 'left' || v.align === 'center' || v.align === 'right') out.align = v.align;
  const opacity = asOptionalNumber(v.opacity, 0.05, 1);
  if (opacity !== undefined) out.opacity = opacity;
  const marginTopPx = asOptionalNumber(v.marginTopPx, -40, 200);
  if (marginTopPx !== undefined) out.marginTopPx = Math.round(marginTopPx);
  const marginBottomPx = asOptionalNumber(v.marginBottomPx, -40, 200);
  if (marginBottomPx !== undefined) out.marginBottomPx = Math.round(marginBottomPx);
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeTextEffect(v: unknown): MeTextEffect | undefined {
  if (!isRecord(v) || typeof v.kind !== 'string') return undefined;
  if (!ME_TEXT_EFFECT_KINDS.includes(v.kind as MeTextEffectKind) || v.kind === 'none') {
    return undefined;
  }
  const out: MeTextEffect = {
    kind: v.kind as MeTextEffectKind,
  };
  if (
    v.trigger === 'hover' ||
    v.trigger === 'in-view' ||
    v.trigger === 'both' ||
    v.trigger === 'click'
  ) {
    out.trigger = v.trigger;
  }
  const durationMs = asOptionalNumber(v.durationMs, 150, 3000);
  if (durationMs !== undefined) out.durationMs = Math.round(durationMs);
  const frontierSize = asOptionalNumber(v.frontierSize, 1, 4);
  if (frontierSize !== undefined) out.frontierSize = Math.round(frontierSize);
  if (
    v.glyphPreset === 'auto' ||
    v.glyphPreset === 'tech' ||
    v.glyphPreset === 'matrix' ||
    v.glyphPreset === 'minimal' ||
    v.glyphPreset === 'custom'
  ) {
    out.glyphPreset = v.glyphPreset;
  }
  const customGlyphs = asOptionalString(v.customGlyphs);
  if (customGlyphs) out.customGlyphs = customGlyphs.slice(0, 64);
  return out;
}

function sanitizeMediaItem(v: unknown, fallbackId: string): MeMediaItem {
  const r = isRecord(v) ? v : {};
  const mediaType: MeMediaType =
    r.mediaType === 'video' || r.mediaType === 'gif' || r.mediaType === 'image'
      ? r.mediaType
      : 'image';
  const aspect: MeMediaAspect = ME_MEDIA_ASPECTS.includes(r.aspect as MeMediaAspect)
    ? (r.aspect as MeMediaAspect)
    : '16/9';
  const fit: MeMediaFit = r.fit === 'contain' ? 'contain' : 'cover';
  const item: MeMediaItem = {
    id: asString(r.id, fallbackId) || fallbackId,
    mediaType,
    aspect,
    fit,
    focalX: asOptionalNumber(r.focalX, 0, 100) ?? 50,
    focalY: asOptionalNumber(r.focalY, 0, 100) ?? 50,
    bend: typeof r.bend === 'boolean' ? r.bend : true,
    captionLeft: sanitizeLocalized(r.captionLeft),
    captionRight: sanitizeLocalized(r.captionRight),
  };
  const src = asOptionalString(r.src);
  if (src) item.src = src;
  return item;
}

function sanitizeBlock(v: unknown, fallbackId: string): MeBlock | null {
  if (!isRecord(v) || typeof v.type !== 'string') return null;
  const id = asString(v.id, fallbackId) || fallbackId;

  if (v.type === 'paragraph') {
    const block: MeParagraphBlock = {
      id,
      type: 'paragraph',
      text: sanitizeLocalized(v.text),
      variant:
        v.variant === 'lead' || v.variant === 'muted' || v.variant === 'body'
          ? v.variant
          : 'body',
    };
    const style = sanitizeTypography(v.style);
    if (style) block.style = style;
    const effect = sanitizeTextEffect(v.effect);
    if (effect) block.effect = effect;
    return block;
  }

  if (v.type === 'quote') {
    const block: MeQuoteBlock = {
      id,
      type: 'quote',
      text: sanitizeLocalized(v.text),
      variant: v.variant === 'undertale-box' ? 'undertale-box' : 'editorial',
    };
    if (Array.isArray(v.lines)) {
      const parsedLines = v.lines.map((ln) => sanitizeLocalized(ln)).filter((ln) => ln.en || ln.ru);
      if (parsedLines.length > 0) block.lines = parsedLines;
    }
    const style = sanitizeTypography(v.style);
    if (style) block.style = style;
    const effect = sanitizeTextEffect(v.effect);
    if (effect) block.effect = effect;
    return block;
  }

  if (v.type === 'media-single') {
    return {
      id,
      type: 'media-single',
      item: sanitizeMediaItem(v.item, `${id}-item`),
    };
  }

  if (v.type === 'media-pair') {
    const rawItems = Array.isArray(v.items) ? v.items : [];
    return {
      id,
      type: 'media-pair',
      items: [
        sanitizeMediaItem(rawItems[0], `${id}-a`),
        sanitizeMediaItem(rawItems[1], `${id}-b`),
      ],
    };
  }

  if (v.type === 'youtube') {
    const url = asString(v.url, 'https://www.youtube.com');
    const parsedId = asOptionalString(v.videoId) ?? parseYouTubeVideoId(url);
    const block: MeYouTubeBlock = {
      id,
      type: 'youtube',
      url,
      title: sanitizeLocalized(v.title, 'YouTube'),
      meta: sanitizeLocalized(v.meta, 'YOUTUBE ↗'),
      bend: typeof v.bend === 'boolean' ? v.bend : true,
    };
    if (parsedId) block.videoId = parsedId;
    const thumbSrc = asOptionalString(v.thumbSrc);
    if (thumbSrc) block.thumbSrc = thumbSrc;
    if (v.caption !== undefined) block.caption = sanitizeLocalized(v.caption);
    return block;
  }

  if (v.type === 'spacer') {
    return {
      id,
      type: 'spacer',
      heightPx: Math.round(asOptionalNumber(v.heightPx, 8, 320) ?? 32),
    };
  }

  return null;
}

export function validateMeChapters(raw: unknown): MeChapterData[] {
  if (!Array.isArray(raw)) return [];
  const result: MeChapterData[] = [];
  const usedIds = new Set<string>();

  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!isRecord(entry)) continue;

    let id = asString(entry.id, `chapter-${i + 1}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '-');
    if (!id) id = `chapter-${i + 1}`;
    while (usedIds.has(id)) id = `${id}-${i + 1}`;
    usedIds.add(id);

    const side: AboutSide = entry.side === 'A' ? 'A' : 'B';
    const align: AboutEditorialAlign = entry.align === 'right' ? 'right' : 'left';
    const optics: AboutOpticsMode =
      entry.optics === 'bend' || entry.optics === 'flare' || entry.optics === 'prism'
        ? entry.optics
        : 'off';
    const headerEffect: MeHeaderEffect = ME_HEADER_EFFECTS.includes(entry.headerEffect as MeHeaderEffect)
      ? (entry.headerEffect as MeHeaderEffect)
      : 'none';
    const year = asString(entry.year, '');

    const rawBlocks = Array.isArray(entry.blocks) ? entry.blocks : [];
    const blocks: MeBlock[] = [];
    for (let b = 0; b < rawBlocks.length; b++) {
      const parsed = sanitizeBlock(rawBlocks[b], `${id}-b${b + 1}`);
      if (parsed) blocks.push(parsed);
    }

    const chapter: MeChapterData = {
      id,
      side,
      align,
      optics,
      year,
      title: sanitizeLocalized(entry.title, id.toUpperCase()),
      headerEffect,
      blocks,
    };

    if (entry.kicker !== undefined) chapter.kicker = sanitizeLocalized(entry.kicker, year);
    if (entry.shortTitle !== undefined) chapter.shortTitle = sanitizeLocalized(entry.shortTitle);
    if (entry.subtitle !== undefined) chapter.subtitle = sanitizeLocalized(entry.subtitle);
    if (entry.hint !== undefined) chapter.hint = sanitizeLocalized(entry.hint);

    const logoSrc = asOptionalString(entry.logoSrc);
    if (logoSrc) chapter.logoSrc = logoSrc;

    const audioSrc = asOptionalString(entry.audioSrc);
    if (audioSrc) {
      chapter.audioSrc = audioSrc;
    } else if (side === 'A' || entry.audioSrc === null) {
      chapter.audioSrc = null;
    }

    const audioTitle = asOptionalString(entry.audioTitle);
    if (audioTitle) chapter.audioTitle = audioTitle;

    if (entry.audioMode === 'loop' || entry.audioMode === 'oneshot') {
      chapter.audioMode = entry.audioMode;
    } else if (audioSrc) {
      chapter.audioMode = 'loop';
    }

    if (isRecord(entry.tint)) {
      const tint: MeChapterTint = {};
      if (typeof entry.tint.dark === 'string') tint.dark = entry.tint.dark;
      if (typeof entry.tint.light === 'string') tint.light = entry.tint.light;
      if (typeof entry.tint.darkSecondary === 'string') tint.darkSecondary = entry.tint.darkSecondary;
      if (typeof entry.tint.lightSecondary === 'string') tint.lightSecondary = entry.tint.lightSecondary;
      if (typeof entry.tint.accentDark === 'string') tint.accentDark = entry.tint.accentDark;
      if (typeof entry.tint.accentLight === 'string') tint.accentLight = entry.tint.accentLight;
      if (Object.keys(tint).length > 0) chapter.tint = tint;
    }

    const titleStyle = sanitizeTypography(entry.titleStyle);
    if (titleStyle) chapter.titleStyle = titleStyle;
    const subtitleStyle = sanitizeTypography(entry.subtitleStyle);
    if (subtitleStyle) chapter.subtitleStyle = subtitleStyle;
    const titleEffect = sanitizeTextEffect(entry.titleEffect);
    if (titleEffect) chapter.titleEffect = titleEffect;
    const subtitleEffect = sanitizeTextEffect(entry.subtitleEffect);
    if (subtitleEffect) chapter.subtitleEffect = subtitleEffect;
    const kickerEffect = sanitizeTextEffect(entry.kickerEffect);
    if (kickerEffect) chapter.kickerEffect = kickerEffect;

    if (isRecord(entry.facts)) {
      const en = Array.isArray(entry.facts.en) ? entry.facts.en.filter((x): x is string => typeof x === 'string') : [];
      const ru = Array.isArray(entry.facts.ru) ? entry.facts.ru.filter((x): x is string => typeof x === 'string') : en;
      if (en.length > 0 || ru.length > 0) chapter.facts = { en, ru };
    }

    if (isRecord(entry.artFeature)) {
      const af = entry.artFeature;
      const imageSrc = asOptionalString(af.imageSrc) ?? '';
      const imageYear = asOptionalString(af.imageYear);
      const closing = af.closing !== undefined ? sanitizeLocalized(af.closing) : undefined;
      chapter.artFeature = {
        imageSrc,
        imageCaption: sanitizeLocalized(af.imageCaption),
        ...(imageYear ? { imageYear } : {}),
        ...(closing && (closing.en || closing.ru) ? { closing } : {}),
      };
    }

    if (isRecord(entry.anglerFeature)) {
      const ag = entry.anglerFeature;
      const imageSrc = asOptionalString(ag.imageSrc) ?? '';
      const closing = ag.closing !== undefined ? sanitizeLocalized(ag.closing) : undefined;
      chapter.anglerFeature = {
        imageSrc,
        wikiLabel: sanitizeLocalized(ag.wikiLabel),
        wikiUrl: sanitizeLocalized(ag.wikiUrl),
        ...(closing && (closing.en || closing.ru) ? { closing } : {}),
      };
    }

    if (isRecord(entry.showcaseFeature)) {
      const sf = entry.showcaseFeature;
      const rawCards = Array.isArray(sf.cards) ? sf.cards : [];
      const cards: MeShowcaseCard[] = [];
      for (let c = 0; c < rawCards.length; c++) {
        const item = rawCards[c];
        if (!isRecord(item)) continue;
        const cardId = asString(item.id, `${id}-card-${c + 1}`);
        const latin = asOptionalString(item.latin);
        const source = asOptionalString(item.source);
        const imageSrc = asOptionalString(item.imageSrc);
        const objectPosition = asOptionalString(item.objectPosition);
        cards.push({
          id: cardId,
          title: sanitizeLocalized(item.title),
          ...(latin ? { latin } : {}),
          ...(source ? { source } : {}),
          badge: sanitizeLocalized(item.badge),
          caption: sanitizeLocalized(item.caption),
          ...(imageSrc ? { imageSrc } : {}),
          ...(objectPosition ? { objectPosition } : {}),
          wikiUrl: sanitizeLocalized(item.wikiUrl),
        });
      }
      const columns = sf.columns === 3 ? 3 : sf.columns === 2 ? 2 : undefined;
      const aspect = sf.aspect === '16/9' ? '16/9' : sf.aspect === '16/10' ? '16/10' : undefined;
      const closing = sf.closing !== undefined ? sanitizeLocalized(sf.closing) : undefined;
      if (cards.length > 0) {
        chapter.showcaseFeature = {
          ...(columns ? { columns } : {}),
          ...(aspect ? { aspect } : {}),
          cards,
          ...(closing && (closing.en || closing.ru) ? { closing } : {}),
        };
      }
    }

    if (isRecord(entry.areciboFeature)) {
      const ar = entry.areciboFeature;
      const imageSrc = asOptionalString(ar.imageSrc) ?? '';
      const rawZones = Array.isArray(ar.zones) ? ar.zones : [];
      const zones: MeAreciboZone[] = [];
      for (let z = 0; z < rawZones.length; z++) {
        const item = rawZones[z];
        if (!isRecord(item)) continue;
        const startRow = typeof item.startRow === 'number' ? item.startRow : 1;
        const endRow = typeof item.endRow === 'number' ? item.endRow : startRow;
        zones.push({
          id: asString(item.id, `zone-${z + 1}`),
          startRow,
          endRow,
          label: sanitizeLocalized(item.label),
        });
      }
      const closing = ar.closing !== undefined ? sanitizeLocalized(ar.closing) : undefined;
      chapter.areciboFeature = {
        imageSrc,
        defaultCaption: sanitizeLocalized(ar.defaultCaption),
        zones,
        wikiLabel: sanitizeLocalized(ar.wikiLabel),
        wikiUrl: sanitizeLocalized(ar.wikiUrl),
        ...(closing && (closing.en || closing.ru) ? { closing } : {}),
      };
    }

    if (isRecord(entry.fermiFeature)) {
      const ff = entry.fermiFeature;
      const rawHypotheses = Array.isArray(ff.hypotheses) ? ff.hypotheses : [];
      const hypotheses: MeFermiHypothesis[] = [];
      for (let h = 0; h < rawHypotheses.length; h++) {
        const item = rawHypotheses[h];
        if (!isRecord(item)) continue;
        hypotheses.push({
          id: asString(item.id, `hyp-${h + 1}`),
          title: sanitizeLocalized(item.title),
          body: sanitizeLocalized(item.body),
        });
      }
      const closing = ff.closing !== undefined ? sanitizeLocalized(ff.closing) : undefined;
      chapter.fermiFeature = {
        hypotheses,
        wikiLabel: sanitizeLocalized(ff.wikiLabel),
        wikiUrl: sanitizeLocalized(ff.wikiUrl),
        ...(closing && (closing.en || closing.ru) ? { closing } : {}),
      };
    }

    result.push(chapter);
  }

  return result;
}

export function cloneMeChapters(chapters: readonly MeChapterData[]): MeChapterData[] {
  return JSON.parse(JSON.stringify(chapters)) as MeChapterData[];
}

export function applyTypographyStyles(el: HTMLElement, style?: BlockTypography): void {
  if (!style) return;
  if (style.font === 'sans') el.style.fontFamily = 'var(--font-sans)';
  else if (style.font === 'flex') el.style.fontFamily = '"Roboto Flex", var(--font-sans)';
  else if (style.font === 'mono') el.style.fontFamily = 'var(--font-mono)';

  if (style.sizeRem !== undefined) el.style.fontSize = `${style.sizeRem}rem`;
  if (style.weight !== undefined) el.style.fontWeight = String(style.weight);
  if (style.width !== undefined) {
    const wght = style.weight ?? 600;
    el.style.fontVariationSettings = `'wght' ${wght}, 'wdth' ${style.width}`;
  }
  if (style.lineHeight !== undefined) el.style.lineHeight = String(style.lineHeight);
  if (style.letterSpacingEm !== undefined) el.style.letterSpacing = `${style.letterSpacingEm}em`;
  if (style.align !== undefined) el.style.textAlign = style.align;
  if (style.opacity !== undefined) el.style.opacity = String(style.opacity);
  if (style.marginTopPx !== undefined) el.style.marginTop = `${style.marginTopPx}px`;
  if (style.marginBottomPx !== undefined) el.style.marginBottom = `${style.marginBottomPx}px`;
}

export const ABOUT_CHAPTERS: readonly MeChapterData[] = validateMeChapters(ABOUT_CHAPTERS_JSON);
