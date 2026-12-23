export type Lang = 'en' | 'ru' | 'tr';

export const LANG_ORDER: readonly Lang[] = ['en', 'ru', 'tr'];

const TRANSLATIONS: Record<Lang, Record<string, string>> = {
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

    'music.label': '01 // music',
    'music.title': 'On Rotation',
    'music.shelfAll': 'All',
    'music.gridAria': 'Open track grid',
    'music.shuffleAria': 'Shuffle tracks',
    'music.hint': 'tap — pause · drag ←/→ — tape · swipe ↓ — archive',
    'music.emptyTitle': 'No tracks in playlist',
    'music.emptyDesc': 'Add .mp3 filenames to assets/music/tracks.json — ID3 tags & covers load automatically.',

    'me.label': '02 // me',
    'me.title': 'Me',

    'dev.label': '03 // dev',
    'dev.title': 'Dev',

    'photos.label': '04 // photos',
    'photos.title': 'Photos',
    'photos.heroTitle': 'Photos I want to share',
    'photos.closeAria': 'Close photo',

    'contact.label': '05 // end',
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
    'pager.prevAria': 'Previous contact (Left arrow)',
    'pager.nextAria': 'Next contact (Right arrow)',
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

    'music.label': '01 // музыка',
    'music.title': 'В ротации',
    'music.shelfAll': 'Все',
    'music.gridAria': 'Открыть сетку треков',
    'music.shuffleAria': 'Перемешать треки',
    'music.hint': 'тап — пауза · тяни ←/→ — лента · свайп ↓ — архив',
    'music.emptyTitle': 'Плейлист пока пуст',
    'music.emptyDesc': 'Укажи имена .mp3 файлов в assets/music/tracks.json — ID3-теги и обложки подтянутся сами.',

    'me.label': '02 // обо мне',
    'me.title': 'Обо мне',

    'dev.label': '03 // проекты',
    'dev.title': 'Проекты',

    'photos.label': '04 // фото',
    'photos.title': 'Фото',
    'photos.heroTitle': 'Фотки, которыми хочу поделиться',
    'photos.closeAria': 'Закрыть фото',

    'contact.label': '05 // финал',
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
    'pager.prevAria': 'Предыдущий контакт (стрелка влево)',
    'pager.nextAria': 'Следующий контакт (стрелка вправо)',
    'pager.lightAria': 'Удерживай для подсветки LCD (L)',
    'pager.actionOpenAria': 'Открыть ссылку (Enter)',
    'pager.screenCopyAria': 'Клик по LCD или C — скопировать',
  },

  tr: {
    'nav.home': 'Ana Sayfa',
    'nav.music': 'Müzik',
    'nav.me': 'Hakkımda',
    'nav.dev': 'Projeler',
    'nav.photos': 'Fotoğraflar',
    'nav.contact': 'İletişim',

    'theme.light': 'Açık',
    'theme.dark': 'Koyu',

    'audio.mute': 'MUTE',
    'audio.unmute': 'UNMUTE',
    'audio.muteAria': 'Sesi kapat (M)',
    'audio.unmuteAria': 'Sesi aç (M)',
    'audio.playAria': 'Çal (Boşluk)',
    'audio.pauseAria': 'Duraklat (Boşluk)',
    'audio.prevAria': 'Önceki parça',
    'audio.nextAria': 'Sonraki parça',

    'hero.role': 'Yazılım Mühendisi',
    'hero.tagline': 'grafik, motorlar ve düşük seviye web',
    'hero.footLeft': 'Manas Üniversitesi · Bişkek',

    'music.label': '01 // müzik',
    'music.title': 'Dinlediklerim',
    'music.shelfAll': 'Tümü',
    'music.gridAria': 'Parça ızgarasını aç',
    'music.shuffleAria': 'Parçaları karıştır',
    'music.hint': 'dokun — duraklat · sürükle ←/→ — bant · aşağı kaydır — arşiv',
    'music.emptyTitle': 'Çalma listesi boş',
    'music.emptyDesc': 'assets/music/tracks.json içine .mp3 dosya adlarını ekle — ID3 etiketleri ve kapaklar otomatik okunur.',

    'me.label': '02 // hakkımda',
    'me.title': 'Hakkımda',

    'dev.label': '03 // projeler',
    'dev.title': 'Projeler',

    'photos.label': '04 // fotoğraflar',
    'photos.title': 'Fotoğraflar',
    'photos.heroTitle': 'Paylaşmak istediğim fotoğraflar',
    'photos.closeAria': 'Fotoğrafı kapat',

    'contact.label': '05 // son',
    'contact.title': 'İletişim',
    'contact.github': 'GitHub',
    'contact.discord': 'Discord',
    'contact.email': 'E-posta',
    'contact.telegram': 'Telegram',
    'contact.linkedin': 'LinkedIn',
    'contact.youtube': 'YouTube',
    'contact.spotify': 'Spotify',
    'contact.reddit': 'Reddit',
    'contact.pinterest': 'Pinterest',
    'contact.2gis': '2GIS',
    'contact.phone': 'Telefon',
    'contact.backHome': '← Ana Sayfaya Dön',
    'contact.copied': 'Kopyalandı!',

    'pager.welcome': 'YENİ MSJ · {count} KİŞİ',
    'pager.welcomeOne': 'YENİ MSJ · {count} KİŞİ',
    'pager.welcomeSub': 'HAZIR · ◄ ► BAS',
    'pager.msgPrefix': 'MSG',
    'pager.opening': 'AÇILIYOR...',
    'pager.copied': 'KOPYALANDI!',
    'pager.copyFailed': 'HATA',
    'pager.prevAria': 'Önceki kişi (Sol ok)',
    'pager.nextAria': 'Sonraki kişi (Sağ ok)',
    'pager.lightAria': 'LCD ışığı için basılı tut (L)',
    'pager.actionOpenAria': 'Bağlantıyı aç (Enter)',
    'pager.screenCopyAria': 'Kopyalamak için LCD’ye tıkla veya C',
  },
};

function isLang(value: string | null): value is Lang {
  return value === 'en' || value === 'ru' || value === 'tr';
}

export function getInitialLang(): Lang {
  const saved = localStorage.getItem('lang');
  return isLang(saved) ? saved : 'en';
}

export function getNextLang(lang: Lang): Lang {
  const idx = LANG_ORDER.indexOf(lang);
  return LANG_ORDER[(idx + 1) % LANG_ORDER.length] ?? 'en';
}

export function t(lang: Lang, key: string): string {
  return TRANSLATIONS[lang][key] ?? TRANSLATIONS.en[key] ?? key;
}

export function applyTranslations(lang: Lang): void {
  localStorage.setItem('lang', lang);
  document.documentElement.lang = lang;

  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (!key) return;
    const text = t(lang, key);
    el.textContent = text;
    if (el.hasAttribute('data-value')) {
      el.dataset.value = text;
    }
  });

  const langBtn = document.getElementById('lang-btn');
  if (langBtn) langBtn.textContent = lang.toUpperCase();
}
