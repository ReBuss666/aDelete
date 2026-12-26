export const ABOUT_GLSL_MODES = [
    'off',
    'flare',
    'prism',
    'bend',
    'debug',
];
export function resolveAboutLocale(lang) {
    return lang === 'ru' ? 'ru' : 'en';
}
export const ABOUT_CHAPTERS = [
    {
        id: 'about',
        side: 'A',
        align: 'left',
        optics: 'off',
        kinetic: 'none',
        palette: {
            primary: 'transparent',
            secondary: 'transparent',
            accent: '#7c8cff',
            lightPrimary: 'transparent',
            lightSecondary: 'transparent',
            lightAccent: '#3949ab',
            grain: 0.08,
            dither: 0.04,
            halation: 0.0,
        },
        media: [],
        copy: {
            en: {
                kicker: 'About Me',
                title: 'ADILET SHAMZAEV',
                shortTitle: 'About Me',
                subtitle: 'Software Engineering · Bishkek · C++ / OpenGL / GLSL / WASM',
                blocks: [
                    {
                        body: [
                            'I study Software Engineering in Bishkek and like building things from scratch — C++, OpenGL and GLSL shaders, small rendering engines, and native code compiled to WebAssembly.',
                            'I work on Linux and care about software that feels honest, fast, and uncluttered. Outside of programming, I’m drawn to tactile retro hardware, analog sound, quiet photography, and stories with a strong sense of place.',
                        ],
                    },
                ],
            },
            ru: {
                kicker: 'Обо мне',
                title: 'АДИЛЕТ ШАМЗАЕВ',
                shortTitle: 'Обо мне',
                subtitle: 'Software Engineering · Бишкек · C++ / OpenGL / GLSL / WASM',
                blocks: [
                    {
                        body: [
                            'Учусь на Software Engineering в Бишкеке. Люблю собирать вещи с нуля: пишу на C++, разбираюсь с графикой и шейдерами на OpenGL / GLSL, делаю небольшие движки и переношу нативный код в WebAssembly.',
                            'Работаю на Linux и ценю программы без лишнего шума — быстрые, понятные и собранные руками. Вне кода мне близки тактильная старая техника, аналоговый звук, спокойная фотография и истории, в которых важна атмосфера.',
                        ],
                    },
                ],
            },
        },
    },
    {
        id: 'detroit',
        side: 'B',
        align: 'left',
        optics: 'bend',
        kinetic: 'detroit',
        palette: {
            primary: '#0c192a',
            secondary: '#142a44',
            accent: '#54b9ff',
            lightPrimary: '#d8e6f3',
            lightSecondary: '#c7dbed',
            lightAccent: '#1d6ce0',
            grain: 0.14,
            dither: 0.06,
            halation: 0.16,
        },
        audioSrc: '../assets/me/audio/detroit.m4a',
        audioTitle: 'Norman Dück — Detroit: Become Human',
        audioMode: 'loop',
        media: [
            {
                id: 'detroit-rain-loop',
                kind: 'video',
                aspect: '21/9',
                frameStyle: 'photo',
                metaStamp: 'DETROIT · 2018',
                caption: {
                    en: 'Umbrellas in cold blue rain — Detroit, 2038',
                    ru: 'Зонты под холодным дождём — Детройт, 2038',
                },
            },
        ],
        copy: {
            en: {
                kicker: '2018',
                title: 'DETROIT: BECOME HUMAN',
                shortTitle: 'Detroit',
                subtitle: 'Cold rain, wet glass, and the quiet tension between protocol and choice.',
                blocks: [
                    {
                        body: [
                            'What stays with me in Detroit is its visual restraint: overcast steel light, wet asphalt, and clean interfaces slowly cracking under human hesitation.',
                            'Connor’s arc works because it never shouts — every calm analytical check carries a faint layer of doubt underneath, until a small decision turns the whole story personal.',
                        ],
                        quote: '“Software instability.”',
                    },
                ],
            },
            ru: {
                kicker: '2018',
                title: 'DETROIT: BECOME HUMAN',
                shortTitle: 'Detroit',
                subtitle: 'Холодный дождь, мокрое стекло и тихое напряжение между протоколом и выбором.',
                blocks: [
                    {
                        body: [
                            'В Detroit сильнее всего держит сдержанная картинка: пасмурный стальной свет, мокрый асфальт и безупречные интерфейсы, в которых постепенно появляются живые трещины.',
                            'Арка Коннора цепляет именно тишиной — за каждой холодной проверкой начинает проступать сомнение, пока одна небольшая пауза не делает историю по-настоящему личной.',
                        ],
                        quote: '«Нестабильность программы.»',
                    },
                ],
            },
        },
    },
    {
        id: 'portal2',
        side: 'B',
        align: 'right',
        optics: 'bend',
        kinetic: 'portal',
        palette: {
            primary: '#161b22',
            secondary: '#222933',
            accent: '#32c5ff',
            lightPrimary: '#e3e7ec',
            lightSecondary: '#d6dde6',
            lightAccent: '#0077b6',
            grain: 0.1,
            dither: 0.08,
            halation: 0.12,
        },
        // audioSrc: '../assets/me/audio/portal2.m4a',
        audioMode: 'loop',
        media: [
            {
                id: 'portal2-chamber',
                kind: 'video',
                aspect: '16/9',
                frameStyle: 'photo',
                metaStamp: 'PORTAL 2 · 2011',
                caption: {
                    en: 'White panels, cyan & orange light, and the elevator ride',
                    ru: 'Белые панели, циан с оранжевым и подъём на лифте',
                },
            },
        ],
        copy: {
            en: {
                kicker: '2011',
                title: 'PORTAL 2',
                shortTitle: 'Portal 2',
                subtitle: 'Clean industrial design, dry sarcasm, and spatial puzzles that respect your time.',
                blocks: [
                    {
                        body: [
                            'Portal 2 showed how much character can live inside minimal industrial geometry: clean numbered chambers, subtle light cues, and mechanics that explain themselves naturally.',
                            'Going down into Old Aperture and riding the elevator out to the turret opera still feels like one of the sharpest tonal shifts in any game.',
                        ],
                        quote: '“Cara bel, cara mia bella…”',
                    },
                ],
            },
            ru: {
                kicker: '2011',
                title: 'PORTAL 2',
                shortTitle: 'Portal 2',
                subtitle: 'Чистая индустриальная геометрия, сухой сарказм и задачи без лишнего шума.',
                blocks: [
                    {
                        body: [
                            'Portal 2 показал, сколько характера может жить в строгом индустриальном минимализме: чистые панели, точные световые акценты и механики, которые не нуждаются в долгих объяснениях.',
                            'Спуск в старые шахты Aperture и финальный подъём на лифте под турельную оперу до сих пор ощущаются как один из самых точных финалов в играх.',
                        ],
                        quote: '«Cara bel, cara mia bella…»',
                    },
                ],
            },
        },
    },
    {
        id: 'terraria',
        side: 'B',
        align: 'left',
        optics: 'off',
        kinetic: 'terraria',
        logoSrc: '../assets/me/terraria-logo.png',
        palette: {
            primary: '#0a1626',
            secondary: '#0f2830',
            accent: '#39d399',
            lightPrimary: '#d8ece5',
            lightSecondary: '#c7e3d9',
            lightAccent: '#0f8a60',
            grain: 0.1,
            dither: 0.16,
            halation: 0.1,
        },
        audioSrc: '../assets/me/audio/terraria.m4a',
        audioTitle: 'Re-Logic — Underground',
        audioMode: 'loop',
        media: [
            {
                id: 'terraria-biome',
                kind: 'image',
                aspect: '16/9',
                frameStyle: 'photo',
                metaStamp: 'TERRARIA · 2011',
                caption: {
                    en: 'Night sky, lantern warmth, and emerald caves',
                    ru: 'Ночное небо, свет фонарей и изумрудные пещеры',
                },
            },
        ],
        copy: {
            en: {
                kicker: '2011',
                title: 'TERRARIA',
                shortTitle: 'Terraria',
                subtitle: 'Deep blue nights, quiet lantern bases, and a progression loop that always feels earned.',
                blocks: [
                    {
                        body: [
                            'Few games balance cozy exploration and genuine mastery like Terraria. Every tier changes how you move, light the dark, and prepare for the next boss.',
                            'It has that rare late-night comfort — building a quiet shelter underground while the night theme drifts in the background.',
                        ],
                    },
                ],
            },
            ru: {
                kicker: '2011',
                title: 'TERRARIA',
                shortTitle: 'Terraria',
                subtitle: 'Глубокие синие ночи, уютные базы с фонарями и честное чувство роста.',
                blocks: [
                    {
                        body: [
                            'Мало какая игра так естественно соединяет спокойное исследование и сложные бои. Каждый этап меняет движение, свет вокруг и сам ритм мира.',
                            'В ней есть редкий ночной уют — когда обустраиваешь тихую подземную базу под мягкую ночную мелодию перед очередным боссом.',
                        ],
                    },
                ],
            },
        },
    },
    {
        id: 'undertale',
        side: 'B',
        align: 'right',
        optics: 'off',
        kinetic: 'undertale',
        palette: {
            primary: '#08080a',
            secondary: '#131317',
            accent: '#ff2b3a',
            lightPrimary: '#eae9e5',
            lightSecondary: '#dedcd6',
            lightAccent: '#d41727',
            grain: 0.08,
            dither: 0.2,
            halation: 0.04,
        },
        audioSrc: '../assets/me/audio/undertale.m4a',
        audioTitle: 'Toby Fox — Once Upon a Time',
        audioMode: 'loop',
        media: [],
        copy: {
            en: {
                kicker: '2015',
                title: 'UNDERTALE',
                shortTitle: 'Undertale',
                subtitle: 'Stark monochrome, one red accent, and proof that restraint beats spectacle.',
                blocks: [
                    {
                        body: [
                            'Undertale does more with black, white, and a few shared musical motifs than most massive productions. Even the UI becomes part of the storytelling.',
                            'It stays memorable because every joke and every quiet pause feels deeply sincere.',
                        ],
                        quote: '* Despite everything, it’s still you.',
                    },
                ],
            },
            ru: {
                kicker: '2015',
                title: 'UNDERTALE',
                shortTitle: 'Undertale',
                subtitle: 'Высококонтрастный монохром, один красный акцент и честная мелодия.',
                blocks: [
                    {
                        body: [
                            'Undertale делает с чёрным, белым и несколькими сквозными лейтмотивами больше, чем огромные проекты. Здесь даже сам интерфейс участвует в разговоре.',
                            'Она остаётся в памяти потому, что и каждая шутка, и каждая тихая пауза в ней звучат по-настоящему искренне.',
                        ],
                        quote: '* Несмотря ни на что, это всё ещё ты.',
                    },
                ],
            },
        },
    },
    {
        id: 'lis',
        side: 'B',
        align: 'left',
        optics: 'flare',
        kinetic: 'lis',
        palette: {
            primary: '#25150b',
            secondary: '#3c2211',
            accent: '#ffaa4c',
            lightPrimary: '#f2e4d1',
            lightSecondary: '#e8d3b8',
            lightAccent: '#c46312',
            grain: 0.22,
            dither: 0.04,
            halation: 0.34,
        },
        audioSrc: '../assets/me/audio/lis.m4a',
        audioTitle: 'Angus & Julia Stone — Santa Monica Dream',
        audioMode: 'loop',
        media: [
            {
                id: 'lis-frame-01',
                kind: 'image',
                aspect: '4/5',
                frameStyle: 'photo',
                metaStamp: 'ARCADIA BAY · 01',
                caption: {
                    en: 'Late October light over Arcadia Bay',
                    ru: 'Октябрьский закат над Аркадия-Бэй',
                },
            },
            {
                id: 'lis-frame-02',
                kind: 'image',
                aspect: '4/5',
                frameStyle: 'photo',
                metaStamp: 'ARCADIA BAY · 02',
                caption: {
                    en: 'Quiet acoustic pause between episodes',
                    ru: 'Тихая акустическая пауза между главами',
                },
            },
        ],
        copy: {
            en: {
                kicker: '2015',
                title: 'LIFE IS STRANGE',
                shortTitle: 'Life is Strange',
                hint: 'hold to rewind',
                subtitle: 'Warm sunset amber, acoustic guitars, and the ache of holding onto a moment.',
                blocks: [
                    {
                        body: [
                            'Life is Strange feels like late autumn sun through a window — indie folk on headphones, instant film warmth, and quiet scenes where the game simply lets you sit and listen.',
                            'Those unhurried pauses shaped how I think about light, pacing, and mood in everything I build.',
                        ],
                        quote: '“I wish I could stay in this moment forever.”',
                    },
                ],
            },
            ru: {
                kicker: '2015',
                title: 'LIFE IS STRANGE',
                shortTitle: 'Life is Strange',
                hint: 'удерживай',
                subtitle: 'Тёплый закатный янтарь, акустическая гитара и попытка удержать ускользающий момент.',
                blocks: [
                    {
                        body: [
                            'Life is Strange ощущается как поздний октябрьский закат в окне — инди-фолк в наушниках, тёплое зерно плёнки и сцены, в которых игра просто даёт посидеть в тишине.',
                            'Именно эти неспешные паузы сильно повлияли на то, как я чувствую свет, ритм и настроение в визуальных вещах.',
                        ],
                        quote: '«Хотелось бы остаться в этом моменте навсегда.»',
                    },
                ],
            },
        },
    },
    {
        id: 'eugene',
        side: 'B',
        align: 'right',
        optics: 'prism',
        kinetic: 'eugene',
        palette: {
            primary: '#23160f',
            secondary: '#382217',
            accent: '#ffbc62',
            lightPrimary: '#f1e5d5',
            lightSecondary: '#e7d5c0',
            lightAccent: '#b85d00',
            grain: 0.14,
            dither: 0.05,
            halation: 0.22,
        },
        audioSrc: '../assets/me/audio/eugene.m4a',
        audioTitle: 'Eugene Sagaz',
        audioMode: 'loop',
        media: [
            {
                id: 'eugene-yt-01',
                kind: 'youtube',
                url: 'https://www.youtube.com/@EugeneSagaz',
                aspect: '16/9',
                frameStyle: 'youtube',
                metaStamp: 'YOUTUBE ↗',
                title: {
                    en: 'Eugene Sagaz — Channel',
                    ru: 'Eugene Sagaz — Канал',
                },
                caption: {
                    en: 'Warm nostalgia and classic evening let’s plays',
                    ru: 'Тёплые ламповые вечера и классические прохождения',
                },
            },
            {
                id: 'eugene-yt-02',
                kind: 'youtube',
                url: 'https://www.youtube.com/@EugeneSagaz/videos',
                aspect: '16/9',
                frameStyle: 'youtube',
                metaStamp: 'VIDEOS ↗',
                title: {
                    en: 'Late-night classics',
                    ru: 'Ночные прохождения',
                },
                caption: {
                    en: 'Horror, comedy, and zero pretense',
                    ru: 'Хорроры, юмор и полное отсутствие пафоса',
                },
            },
            {
                id: 'eugene-yt-03',
                kind: 'youtube',
                url: 'https://www.youtube.com/@EugeneSagaz/playlists',
                aspect: '16/9',
                frameStyle: 'youtube',
                metaStamp: 'ARCHIVE ↗',
                title: {
                    en: 'Playlists archive',
                    ru: 'Плейлисты',
                },
                caption: {
                    en: 'Episodes like catching up with an old friend',
                    ru: 'Выпуски, к которым приятно возвращаться спустя годы',
                },
            },
        ],
        copy: {
            en: {
                kicker: 'YouTube',
                title: 'EUGENE SAGAZ',
                shortTitle: 'Eugene Sagaz',
                subtitle: 'Warm desk-lamp comfort, genuine humor, and effortless late-night company.',
                blocks: [
                    {
                        body: [
                            'Some creators quietly become part of growing up. Eugene Sagaz has that rare warm-lamp energy — sincere, funny, and effortless to put on at the end of a long day.',
                        ],
                    },
                ],
            },
            ru: {
                kicker: 'YouTube',
                title: 'EUGENE SAGAZ',
                shortTitle: 'Eugene Sagaz',
                subtitle: 'Тёплый ламповый уют, живой юмор и редкое ощущение живой компании вечером.',
                blocks: [
                    {
                        body: [
                            'Некоторые авторы незаметно становятся частью личного тёплого фона. У Eugene Sagaz именно такое ощущение настольной лампы — искренний юмор без наигранности, который приятно включить в конце длинного дня.',
                        ],
                    },
                ],
            },
        },
    },
];
//# sourceMappingURL=aboutChapters.js.map