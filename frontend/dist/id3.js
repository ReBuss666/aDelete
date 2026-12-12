/**
 * Нативный ID3v2-парсер (v2.2 / v2.3 / v2.4) без зависимостей.
 *
 * - читает TIT2/TT2 (название), TPE1/TP1 (артист), TPE2/TP2, TALB/TAL и APIC/PIC (обложка);
 * - учитывает synchsafe-целые, unsynchronisation (тег целиком в v2.3, по кадрам в v2.4),
 *   extended header, group/data-length флаги кадров и кривые не-synchsafe размеры iTunes;
 * - кодировки: ISO-8859-1, UTF-16 с BOM, UTF-16BE, UTF-8;
 * - сетевое чтение только начала файла через HTTP Range с fallback на потоковое чтение
 *   префикса обычного fetch (поток обрывается, как только тег целиком получен).
 */
const HEADER_SIZE = 10;
export const ID3_MAX_TAG_BYTES = 16 * 1024 * 1024;
const INITIAL_RANGE_BYTES = 256 * 1024;
const decoderCache = new Map();
function getDecoder(label) {
    let dec = decoderCache.get(label);
    if (!dec) {
        dec = new TextDecoder(label);
        decoderCache.set(label, dec);
    }
    return dec;
}
function byteAt(b, o) {
    return b[o] ?? 0;
}
function synchsafe32(b, o) {
    return (((byteAt(b, o) & 0x7f) << 21) |
        ((byteAt(b, o + 1) & 0x7f) << 14) |
        ((byteAt(b, o + 2) & 0x7f) << 7) |
        (byteAt(b, o + 3) & 0x7f));
}
function uint32(b, o) {
    return byteAt(b, o) * 0x1000000 + (byteAt(b, o + 1) << 16) + (byteAt(b, o + 2) << 8) + byteAt(b, o + 3);
}
function uint24(b, o) {
    return (byteAt(b, o) << 16) + (byteAt(b, o + 1) << 8) + byteAt(b, o + 2);
}
function latin1(b) {
    return getDecoder('iso-8859-1').decode(b);
}
function concatBytes(chunks, total) {
    const size = total ?? chunks.reduce((sum, c) => sum + c.length, 0);
    const out = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        if (offset >= size)
            break;
        const part = chunk.length > size - offset ? chunk.subarray(0, size - offset) : chunk;
        out.set(part, offset);
        offset += part.length;
    }
    return out;
}
export function hasId3Header(b) {
    return b.length >= 3 && b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33;
}
/**
 * Полная длина тега (заголовок + тело + футер v2.4).
 * `null` — байт пока мало для решения, `0` — тега нет / формат не поддержан.
 */
export function getId3TagLength(head) {
    if (head.length < HEADER_SIZE)
        return hasId3Header(head) || head.length < 3 ? null : 0;
    if (!hasId3Header(head))
        return 0;
    const major = byteAt(head, 3);
    const flags = byteAt(head, 5);
    if (major < 2 || major > 4)
        return 0;
    for (let i = 6; i < 10; i++) {
        if ((byteAt(head, i) & 0x80) !== 0)
            return 0;
    }
    const footer = major === 4 && (flags & 0x10) !== 0 ? HEADER_SIZE : 0;
    return HEADER_SIZE + synchsafe32(head, 6) + footer;
}
/** Убирает unsynchronisation-схему: каждую пару 0xFF 0x00 превращает в 0xFF. */
function removeUnsync(src) {
    let count = 0;
    for (let i = 0; i < src.length - 1; i++) {
        if (src[i] === 0xff && src[i + 1] === 0x00)
            count++;
    }
    if (count === 0)
        return src;
    const out = new Uint8Array(src.length - count);
    let j = 0;
    for (let i = 0; i < src.length; i++) {
        const v = byteAt(src, i);
        out[j++] = v;
        if (v === 0xff && src[i + 1] === 0x00)
            i++;
    }
    return out;
}
function decodeText(encoding, b) {
    let label = 'iso-8859-1';
    let start = 0;
    if (encoding === 1) {
        if (b[0] === 0xff && b[1] === 0xfe) {
            label = 'utf-16le';
            start = 2;
        }
        else if (b[0] === 0xfe && b[1] === 0xff) {
            label = 'utf-16be';
            start = 2;
        }
        else {
            label = 'utf-16le';
        }
    }
    else if (encoding === 2) {
        label = 'utf-16be';
    }
    else if (encoding === 3) {
        label = 'utf-8';
    }
    let text;
    try {
        text = getDecoder(label).decode(b.subarray(start));
    }
    catch {
        text = latin1(b.subarray(start));
    }
    // v2.4 разрешает несколько значений через \0; у UTF-16 у каждого значения может быть свой BOM.
    return text
        .split('\u0000')
        .map((part) => part.replace(/^[\uFEFF\uFFFE]/, '').trim())
        .filter((part) => part.length > 0)
        .join(', ');
}
function isWideEncoding(encoding) {
    return encoding === 1 || encoding === 2;
}
function findTerminator(b, start, encoding) {
    if (isWideEncoding(encoding)) {
        for (let i = start; i + 1 < b.length; i += 2) {
            if (b[i] === 0 && b[i + 1] === 0)
                return i;
        }
        return b.length;
    }
    for (let i = start; i < b.length; i++) {
        if (b[i] === 0)
            return i;
    }
    return b.length;
}
function sniffImageMime(d) {
    if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff)
        return 'image/jpeg';
    if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47)
        return 'image/png';
    if (d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46)
        return 'image/gif';
    if (d[0] === 0x52 && d[1] === 0x49 && d[2] === 0x46 && d[3] === 0x46 &&
        d[8] === 0x57 && d[9] === 0x45 && d[10] === 0x42 && d[11] === 0x50) {
        return 'image/webp';
    }
    if (d[0] === 0x42 && d[1] === 0x4d)
        return 'image/bmp';
    return null;
}
function normalizeMime(raw) {
    const m = raw.trim().toLowerCase();
    if (!m)
        return '';
    if (m.includes('/'))
        return m === 'image/jpg' ? 'image/jpeg' : m;
    if (m === 'jpg' || m === 'jpeg')
        return 'image/jpeg';
    return `image/${m}`;
}
function parsePictureFrame(data, legacyV22) {
    if (data.length < 4)
        return null;
    const encoding = byteAt(data, 0);
    let pos = 1;
    let mime;
    if (legacyV22) {
        mime = normalizeMime(latin1(data.subarray(1, 4)));
        pos = 4;
    }
    else {
        const mimeEnd = findTerminator(data, 1, 0);
        mime = normalizeMime(latin1(data.subarray(1, mimeEnd)));
        pos = mimeEnd + 1;
    }
    // '-->' означает внешнюю ссылку вместо данных
    if (mime === 'image/-->' || mime === '-->')
        return null;
    const type = byteAt(data, pos);
    pos += 1;
    const descEnd = findTerminator(data, pos, encoding);
    pos = descEnd + (isWideEncoding(encoding) ? 2 : 1);
    if (pos >= data.length)
        return null;
    const payload = data.slice(pos);
    const sniffed = sniffImageMime(payload);
    if (!sniffed && !mime.startsWith('image/'))
        return null;
    return { mime: sniffed ?? mime, type, data: payload };
}
function isFrameIdAt(b, o, len) {
    if (o + len > b.length)
        return false;
    for (let i = 0; i < len; i++) {
        const c = byteAt(b, o + i);
        const isUpper = c >= 0x41 && c <= 0x5a;
        const isDigit = c >= 0x30 && c <= 0x39;
        if (!isUpper && !isDigit)
            return false;
    }
    return true;
}
function looksLikeFrameBoundary(b, o) {
    if (o === b.length)
        return true;
    if (o > b.length)
        return false;
    return b[o] === 0 || isFrameIdAt(b, o, 4);
}
/** Разбор ID3v2-тега из начала файла (может быть обрезан — тогда читается всё, что успело прийти). */
export function parseId3(input) {
    const all = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (all.length < HEADER_SIZE || !hasId3Header(all))
        return null;
    const major = byteAt(all, 3);
    const flags = byteAt(all, 5);
    if (major < 2 || major > 4)
        return null;
    const size = synchsafe32(all, 6);
    let body = all.subarray(HEADER_SIZE, Math.min(all.length, HEADER_SIZE + size));
    if ((flags & 0x80) !== 0 && major < 4)
        body = removeUnsync(body);
    let pos = 0;
    if ((flags & 0x40) !== 0 && major >= 3) {
        pos = major === 3 ? 4 + uint32(body, 0) : synchsafe32(body, 0);
    }
    const tags = { version: `2.${major}` };
    const pictures = [];
    const idLen = major === 2 ? 3 : 4;
    const headLen = major === 2 ? 6 : 10;
    while (pos + headLen <= body.length) {
        if (!isFrameIdAt(body, pos, idLen))
            break; // padding / мусор
        const id = latin1(body.subarray(pos, pos + idLen));
        let frameSize;
        let frameFlags = 0;
        if (major === 2) {
            frameSize = uint24(body, pos + 3);
        }
        else if (major === 3) {
            frameSize = uint32(body, pos + 4);
            frameFlags = (byteAt(body, pos + 8) << 8) | byteAt(body, pos + 9);
        }
        else {
            const safe = synchsafe32(body, pos + 4);
            const raw = uint32(body, pos + 4);
            let hasHighBits = false;
            for (let i = 4; i < 8; i++) {
                if ((byteAt(body, pos + i) & 0x80) !== 0)
                    hasHighBits = true;
            }
            // iTunes и ряд старых тэггеров писали в v2.4 обычные 32-битные размеры
            if (hasHighBits) {
                frameSize = raw;
            }
            else if (safe !== raw && !looksLikeFrameBoundary(body, pos + headLen + safe) && looksLikeFrameBoundary(body, pos + headLen + raw)) {
                frameSize = raw;
            }
            else {
                frameSize = safe;
            }
            frameFlags = (byteAt(body, pos + 8) << 8) | byteAt(body, pos + 9);
        }
        pos += headLen;
        if (frameSize <= 0)
            continue;
        const end = Math.min(body.length, pos + frameSize);
        let data = body.subarray(pos, end);
        const truncated = pos + frameSize > body.length;
        pos += frameSize;
        if (major === 3) {
            if ((frameFlags & 0x0080) !== 0 || (frameFlags & 0x0040) !== 0)
                continue; // compressed / encrypted
            if ((frameFlags & 0x0020) !== 0)
                data = data.subarray(1); // grouping id
        }
        else if (major === 4) {
            if ((frameFlags & 0x0008) !== 0 || (frameFlags & 0x0004) !== 0)
                continue; // compressed / encrypted
            let skip = 0;
            if ((frameFlags & 0x0040) !== 0)
                skip += 1;
            if ((frameFlags & 0x0001) !== 0)
                skip += 4;
            data = data.subarray(skip);
            if ((frameFlags & 0x0002) !== 0)
                data = removeUnsync(data);
        }
        if (data.length === 0)
            continue;
        switch (id) {
            case 'TIT2':
            case 'TT2':
                if (!truncated)
                    tags.title = decodeText(byteAt(data, 0), data.subarray(1)) || tags.title;
                break;
            case 'TPE1':
            case 'TP1':
                if (!truncated)
                    tags.artist = decodeText(byteAt(data, 0), data.subarray(1)) || tags.artist;
                break;
            case 'TPE2':
            case 'TP2':
                if (!truncated)
                    tags.albumArtist = decodeText(byteAt(data, 0), data.subarray(1)) || tags.albumArtist;
                break;
            case 'TALB':
            case 'TAL':
                if (!truncated)
                    tags.album = decodeText(byteAt(data, 0), data.subarray(1)) || tags.album;
                break;
            case 'APIC':
            case 'PIC': {
                if (truncated)
                    break;
                const pic = parsePictureFrame(data, id === 'PIC');
                if (pic)
                    pictures.push(pic);
                break;
            }
            default:
                break;
        }
    }
    const front = pictures.find((p) => p.type === 3) ?? pictures[0];
    if (front)
        tags.picture = front;
    return tags;
}
/** Потоково читает префикс ответа, пока не наберётся весь тег; затем обрывает загрузку. */
async function readTagPrefix(response, knownNeed = -1) {
    if (!response.body) {
        const all = new Uint8Array(await response.arrayBuffer());
        const total = knownNeed > 0 ? knownNeed : getId3TagLength(all);
        return total ? all.subarray(0, Math.min(total, all.length, ID3_MAX_TAG_BYTES)) : null;
    }
    const reader = response.body.getReader();
    const chunks = [];
    let received = 0;
    let need = knownNeed;
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                break;
            if (!value)
                continue;
            chunks.push(value);
            received += value.length;
            if (need < 0 && received >= HEADER_SIZE) {
                const total = getId3TagLength(concatBytes(chunks, Math.min(received, HEADER_SIZE)));
                if (total === 0)
                    return null;
                if (total !== null)
                    need = Math.min(total, ID3_MAX_TAG_BYTES);
            }
            if (need > 0 && received >= need)
                break;
        }
    }
    finally {
        void reader.cancel().catch(() => { });
    }
    if (need <= 0)
        return null;
    return concatBytes(chunks, Math.min(need, received));
}
async function fetchTagBytes(url, signal) {
    let response;
    try {
        response = await fetch(url, {
            headers: { Range: `bytes=0-${INITIAL_RANGE_BYTES - 1}` },
            signal,
        });
    }
    catch (err) {
        if (signal?.aborted)
            throw err;
        // Range мог быть отвергнут CORS-политикой чужого хоста — пробуем обычный запрос
        response = await fetch(url, { signal });
    }
    if (response.status === 206) {
        const first = new Uint8Array(await response.arrayBuffer());
        const total = getId3TagLength(first);
        if (!total)
            return null;
        const need = Math.min(total, ID3_MAX_TAG_BYTES);
        if (first.length >= need)
            return first.subarray(0, need);
        // Тег больше первого окна (крупная обложка) — докачиваем ровно недостающий кусок
        const rest = await fetch(url, {
            headers: { Range: `bytes=${first.length}-${need - 1}` },
            signal,
        });
        if (rest.status === 206) {
            const tail = new Uint8Array(await rest.arrayBuffer());
            return concatBytes([first, tail], Math.min(need, first.length + tail.length));
        }
        if (rest.ok)
            return readTagPrefix(rest, need);
        return first;
    }
    if (response.ok)
        return readTagPrefix(response);
    return null;
}
/** Быстро вытягивает ID3v2 из сетевого mp3, не скачивая аудиоданные. */
export async function fetchId3(url, signal) {
    const bytes = await fetchTagBytes(url, signal);
    return bytes ? parseId3(bytes) : null;
}
/** Fallback-метаданные из имени файла: `01 - Artist - Title.mp3` → { artist, title }. */
export function parseFileName(src) {
    let name = src.split(/[?#]/)[0] ?? '';
    name = name.split('/').pop() ?? name;
    try {
        name = decodeURIComponent(name);
    }
    catch {
        /* оставляем как есть */
    }
    name = name
        .replace(/\.[a-z0-9]{2,5}$/i, '')
        .replace(/_+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^\d{1,3}\s*[-.)]\s+/, '');
    const match = name.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (match) {
        return { artist: (match[1] ?? '').trim(), title: (match[2] ?? '').trim() || 'Untitled' };
    }
    return { artist: '', title: name || 'Untitled' };
}
//# sourceMappingURL=id3.js.map