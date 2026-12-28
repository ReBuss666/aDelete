export const LANG_ORDER = ['en', 'ru'];
const TRANSLATIONS = {
    en: {
        'nav.home': 'Home',
        'nav.music': 'Music',
        'nav.me': 'Me',
        'nav.dev': 'Dev',
        'nav.photos': 'Photos',
        'nav.contact': 'Contact',
        'theme.light': 'Light',
        'theme.dark': 'Dark',
        'audio.mute': 'MUTE',
        'audio.unmute': 'UNMUTE',
        'audio.muteAria': 'Mute audio (M)',
        'audio.unmuteAria': 'Unmute audio (M)',
        'audio.playAria': 'Play (Space)',
        'audio.pauseAria': 'Pause (Space)',
        'audio.prevAria': 'Previous track',
        'audio.nextAria': 'Next track',
        'hero.role': 'Software Engineer',
        'hero.tagline': 'graphics, engines & low-level web',
        'hero.footLeft': 'Manas University · Bishkek',
        'music.label': 'Music',
        'music.title': 'On Rotation',
        'music.shelfAll': 'All',
        'music.gridAria': 'Open track grid',
        'music.shuffleAria': 'Shuffle tracks',
        'music.hint': 'tap — pause · drag ←/→ — tape · swipe ↓ — archive',
        'music.emptyTitle': 'No tracks in playlist',
        'music.emptyDesc': 'Add .mp3 filenames to assets/music/tracks.json — ID3 tags & covers load automatically.',
        'me.label': 'Me',
        'me.title': 'Me',
        'dev.label': 'Dev',
        'dev.title': 'Dev',
        'dev.subtitle': 'C++, graphics & Linux systems',
        'dev.openProject': 'Open project',
        'dev.openRepo': 'GitHub',
        'dev.closeModalAria': 'Close project window (Esc)',
        'dev.galleryAria': 'Project screenshots and demos',
        'dev.prevMediaAria': 'Previous media',
        'dev.nextMediaAria': 'Next media',
        'dev.zoomInAria': 'Zoom media',
        'dev.zoomOutAria': 'Reset zoom',
        'dev.mediaFallback': 'Media preview will appear here',
        'photos.label': 'Photos',
        'photos.title': 'Photos',
        'photos.heroTitle': 'Photos I want to share',
        'photos.closeAria': 'Close photo',
        'photos.vortexHint': 'Click to bring to ring',
        'contact.label': 'Contact',
        'contact.title': 'Contact',
        'contact.github': 'GitHub',
        'contact.discord': 'Discord',
        'contact.email': 'Email',
        'contact.telegram': 'Telegram',
        'contact.linkedin': 'LinkedIn',
        'contact.youtube': 'YouTube',
        'contact.spotify': 'Spotify',
        'contact.reddit': 'Reddit',
        'contact.pinterest': 'Pinterest',
        'contact.2gis': '2GIS',
        'contact.phone': 'Phone',
        'contact.backHome': '← Back to Home',
        'contact.copied': 'Copied!',
        'pager.welcome': 'NEW MSG · {count} CONTACTS',
        'pager.welcomeOne': 'NEW MSG · {count} CONTACT',
        'pager.welcomeSub': 'READY · PRESS ◄ ►',
        'pager.msgPrefix': 'MSG',
        'pager.opening': 'OPENING...',
        'pager.copied': 'COPIED!',
        'pager.copyFailed': 'COPY FAILED',
        'pager.prevAria': 'Previous contact',
        'pager.nextAria': 'Next contact',
        'pager.lightAria': 'Hold for LCD light (L)',
        'pager.actionOpenAria': 'Open link (Enter)',
        'pager.screenCopyAria': 'Click LCD or press C to copy',
    },
    ru: {
        'nav.home': 'Главная',
        'nav.music': 'Музыка',
        'nav.me': 'Обо мне',
        'nav.dev': 'Проекты',
        'nav.photos': 'Фото',
        'nav.contact': 'Контакты',
        'theme.light': 'Светлая',
        'theme.dark': 'Тёмная',
        'audio.mute': 'MUTE',
        'audio.unmute': 'UNMUTE',
        'audio.muteAria': 'Выключить звук (M)',
        'audio.unmuteAria': 'Включить звук (M)',
        'audio.playAria': 'Воспроизвести (Пробел)',
        'audio.pauseAria': 'Пауза (Пробел)',
        'audio.prevAria': 'Предыдущий трек',
        'audio.nextAria': 'Следующий трек',
        'hero.role': 'Инженер-программист',
        'hero.tagline': 'графика, движки и низкоуровневый веб',
        'hero.footLeft': 'Университет Манас · Бишкек',
        'music.label': 'Музыка',
        'music.title': 'В ротации',
        'music.shelfAll': 'Все',
        'music.gridAria': 'Открыть сетку треков',
        'music.shuffleAria': 'Перемешать треки',
        'music.hint': 'тап — пауза · тяни ←/→ — лента · свайп ↓ — архив',
        'music.emptyTitle': 'Плейлист пока пуст',
        'music.emptyDesc': 'Укажи имена .mp3 файлов в assets/music/tracks.json — ID3-теги и обложки подтянутся сами.',
        'me.label': 'Обо мне',
        'me.title': 'Обо мне',
        'dev.label': 'Проекты',
        'dev.title': 'Проекты',
        'dev.subtitle': 'C++, графика и системный Linux',
        'dev.openProject': 'Открыть',
        'dev.openRepo': 'GitHub',
        'dev.closeModalAria': 'Закрыть окно проекта (Esc)',
        'dev.galleryAria': 'Скриншоты и демки проекта',
        'dev.prevMediaAria': 'Предыдущий слайд',
        'dev.nextMediaAria': 'Следующий слайд',
        'dev.zoomInAria': 'Увеличить',
        'dev.zoomOutAria': 'Обычный размер',
        'dev.mediaFallback': 'Превью появится здесь',
        'photos.label': 'Фото',
        'photos.title': 'Фото',
        'photos.heroTitle': 'Фотки, которыми хочу поделиться',
        'photos.closeAria': 'Закрыть фото',
        'photos.vortexHint': 'Клик — вынести в кольцо',
        'contact.label': 'Контакты',
        'contact.title': 'Контакты',
        'contact.github': 'GitHub',
        'contact.discord': 'Discord',
        'contact.email': 'Почта',
        'contact.telegram': 'Telegram',
        'contact.linkedin': 'LinkedIn',
        'contact.youtube': 'YouTube',
        'contact.spotify': 'Spotify',
        'contact.reddit': 'Reddit',
        'contact.pinterest': 'Pinterest',
        'contact.2gis': '2ГИС',
        'contact.phone': 'Телефон',
        'contact.backHome': '← На главную',
        'contact.copied': 'Скопировано!',
        'pager.welcome': 'СООБЩ · {count} КОНТАКТОВ',
        'pager.welcomeOne': 'СООБЩ · {count} КОНТАКТ',
        'pager.welcomeFew': 'СООБЩ · {count} КОНТАКТА',
        'pager.welcomeSub': 'ГОТОВ · ЖМИ ◄ ►',
        'pager.msgPrefix': 'MSG',
        'pager.opening': 'ОТКРЫВАЮ...',
        'pager.copied': 'СКОПИРОВАНО!',
        'pager.copyFailed': 'ОШИБКА',
        'pager.prevAria': 'Предыдущий контакт',
        'pager.nextAria': 'Следующий контакт',
        'pager.lightAria': 'Удерживай для подсветки LCD (L)',
        'pager.actionOpenAria': 'Открыть ссылку (Enter)',
        'pager.screenCopyAria': 'Клик по LCD или C — скопировать',
    },
};
function isLang(value) {
    return value === 'en' || value === 'ru';
}
export function getInitialLang() {
    const saved = localStorage.getItem('lang');
    return isLang(saved) ? saved : 'en';
}
export function getNextLang(lang) {
    const idx = LANG_ORDER.indexOf(lang);
    return LANG_ORDER[(idx + 1) % LANG_ORDER.length] ?? 'en';
}
export function t(lang, key) {
    return TRANSLATIONS[lang][key] ?? TRANSLATIONS.en[key] ?? key;
}
export function applyTranslations(lang) {
    localStorage.setItem('lang', lang);
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.dataset.i18n;
        if (!key)
            return;
        const text = t(lang, key);
        el.textContent = text;
        if (el.hasAttribute('data-value')) {
            el.dataset.value = text;
        }
        if (el.hasAttribute('data-original')) {
            el.dataset.original = text;
        }
    });
    const langBtn = document.getElementById('lang-btn');
    if (langBtn) {
        const label = langBtn.querySelector('.btn-label') ?? langBtn;
        label.textContent = lang.toUpperCase();
    }
}
//# sourceMappingURL=i18n.js.map