# aDelete

Personal portfolio powered by a custom **C++ / OpenGL ES 2.0 / WebAssembly** procedural shader engine, interactive **Three.js** 3D scenes, and a zero-framework **TypeScript** frontend.

![aDelete demo](assets/demo.gif)

---

## Highlights

- **Procedural WebGL / WASM Background** — 3-pass OpenGL ES 2.0 shader pipeline (evolving organic blobs + smooth diagonal `shapeAuroraRibbon` light flow, aspect-aware downscaled `384px` FBO with 4-pass Kawase blur, audio-reactive domain warping, warm mineral-paper light theme, and fast film grain) with capped `DPR` (`1.0` desktop / `0.75` mobile), native visibility pause, and adaptive `syncBgLoopPolicy` FPS throttling.
- **First-Paint `Delete` Keycap Preloader & Explicit Audio** — zero-FOUC inline preloader (`#site-preloader`) displaying a theme-adaptive RGBA mechanical `Delete` keycap (warm white in Light, matte graphite with white legend in Dark) above a thin progress bar with a tactile press at `95–100%`. Music starts strictly on explicit player click (no silent autoplay), with a dedicated `playingIntent` flag and monotonic `transitionToken` that keep chapter/cassette audio intact across horizontal `#deck` swipes.
- **3D Cassette Deck (`Music`)** — tactile Three.js cassette player with analog motor spin-up/stop physics, tape scrub & reverse rewind, skip-wind impulse, adaptive `4×4` / `3×4` / `2×4` pooled grid (24 reusable 3D slots with `InstancedMesh` cassettes inside two-piece jewel cases + LRU cover texture cache), tag shelves, shuffle, WebGL prewarm, crisp MSAA + mobile `pixelRatio` (up to `2.0`), and fast `.m4a` + `.webp` streaming.
- **Editorial Story & Science Feed (`Me`)** — full-screen vertical chapters with soft `scroll-snap-type: y proximity` + calm `easeOutExpo` settling, WebGL paper-bend media cards (`meMedia3d.ts`), kinetic variable typography (`Roboto Flex`), and equal-power (`sin`/`cos`) audio crossfades:
  - **Side A (Intro & Science — main cassette stays playing):** personal intro with hover-replayable scramble wave; *Books & Art* featuring Salvador Dalí's *The Persistence of Memory* with a bridge into science; *Anglerfish* (`Melanocetus johnsonii`); *Carboniferous Giants* (*Meganeura* & *Arthropleura*); and a 3-screen **Space** chapter sequence — *Arecibo Message* (official `23 × 73` pixel grid with 7 row-exact interactive decoding bands), *Habitable Worlds* (NASA/ESA/ESO surface concepts for *TRAPPIST-1f*, *K2-18b*, and *Proxima Centauri b*), and *Fermi Paradox* (3 glass hypothesis cards including *The Dark Forest*).
  - **Side B (Games & Stories — dedicated chapter soundtracks):** *Detroit: Become Human* (muted web video loop + rotating android LED ring), *Portal 2* (falling portal-loop typography + elevator loop), *Terraria* (swaying logo + world screenshots), *Undertale* (interactive pixel-font dialogue box with synthesized speech blips + heart-shatter animation on scroll down), *Life is Strange* (hold-to-rewind spiral with custom audio effect + interactive Blue Morpho butterfly), and the 2-step *Eugene Sagaz* finale (typewriter text with a 10s downward-scroll guard & auto-advance `+2s` after typing into the blue-ray Outro with flying bobbing logo and click-to-play YouTube embeds).
- **3D Photo Archive (`Photos`)** — audio-reactive Three.js 3D photo ring with fullscreen viewer, MSAA + trilinear/anisotropic filtering, and zero-draw-call visibility gating off-screen.
- **3D Contact Pager (`Contact`)** — lightweight Three.js translucent-acrylic retro pager (`22` draw calls active, `0` off-screen): 10 contacts with a `4+4+2` glass links pill, hold-to-light EL backlight (red button / `L`), unified `OPEN` (green button / `Enter`) and copy-to-clipboard (LCD click / `C`), incoming-call vibration with physical micro-LED & motor hum, onset-locked beat recoil, two fabric jet-tag keychains on a 90° interlocked ring chain, and free `±180°` flip-to-back inspection with a scannable easter-egg QR sticker.
- **Single-Row Liquid Glass Header & Navigation** — always-single-row glass capsule (`360px–2560px`) with unified spring-magnetic pull & velocity-driven motion blur across all header controls (logo, nav tabs, `< ▶ >` audio controls, `EN/RU`, theme toggle). On narrow viewports (`<= 920px`), transitions seamlessly into a centered 3-item horizontal carousel (`prev · ACTIVE · next`) with soft gradient blur-fade masking and dynamic logo-text fade; horizontal CSS scroll-snap `#deck` with circular `Contact → Hero` looping, audio-reactive edge scrubber, `EN` / `RU` localization, and one-command public preview via `scripts/host.sh`.

---

## Tech Stack

| Layer             | Technologies                                                        |
| ----------------- | ------------------------------------------------------------------- |
| **Shader Engine** | C++, OpenGL ES 2.0, GLSL, GLFW3, Emscripten (WebAssembly)           |
| **3D Scenes**     | Three.js (object pooling, instancing, PBR acrylic hardware, MSAA)   |
| **Audio**         | Web Audio API (`AnalyserNode`, equal-power crossfades, SFX synth)   |
| **Frontend**      | TypeScript (strict), HTML5, CSS3                                    |
| **Typography**    | Bricolage Grotesque, Roboto Flex, JetBrains Mono, Determination OTF |

---

## Project Structure

```text
aDelete/
├── assets/
│   ├── demo.gif                    # Preview animation
│   ├── logo.svg                    # Theme-adaptive vector monogram
│   ├── preloader-key-light.webp    # Cutout RGBA Delete keycap (Light theme)
│   ├── preloader-key-dark.webp     # Matte graphite RGBA Delete keycap (Dark theme)
│   ├── me/                         # Me section visuals, fonts & chapter audio (.m4a)
│   ├── music/
│   │   └── tracks.example.json     # Track manifest template (.m4a + covers/*.webp gitignored)
│   ├── pager/                      # Front & back embroidered fabric jet-tag textures (.webp)
│   └── photos/
│       └── photos.example.json     # Photo archive manifest template (local photos gitignored)
├── background_gl/
│   ├── src/
│   │   ├── main.cpp                # Emscripten/OpenGL ES 2.0 loop, 384px FBO, physics & JS bridge
│   │   └── shaders.h               # 3-pass GLSL shaders (blobs + aurora ribbon, Kawase blur, warp)
│   ├── dist/                       # Compiled bg_gl.js & bg_gl.wasm
│   └── build.sh                    # Emscripten build script
├── frontend/
│   ├── src/
│   │   ├── app.ts                  # Deck navigation, Contact→Hero loop, scrubber & main loop
│   │   ├── headerNav.ts            # Single-row glass header, 3-item carousel & magnetic physics
│   │   ├── audio.ts                # Global Web Audio engine, equal-power Me crossfades & SFX
│   │   ├── aboutChapters.json      # Source data for Me chapters (synced to aboutChaptersData.ts)
│   │   ├── aboutChapters.ts        # Typed chapter schema & validation
│   │   ├── aboutMe.ts              # Me editorial feed, Arecibo grid, Undertale, Eugene Outro & snap
│   │   ├── meKinetic.ts            # Kinetic header physics (Portal 2, Undertale, LiS, Eugene)
│   │   ├── meMedia3d.ts            # WebGL paper-bend layer for Me media cards
│   │   ├── cassette3d.ts           # Three.js 3D cassette deck, 24-slot pool & adaptive grid
│   │   ├── pager3d.ts              # Three.js 3D contact pager, jet tags, ±180° flip & QR backplate
│   │   ├── photos3d.ts             # Three.js 3D photo ring & viewer
│   │   ├── playlist.ts             # Track manifest loader, lazy cover probing & Fisher–Yates shuffle
│   │   ├── id3.ts                  # Fallback ID3v2 parser for local .mp3 files
│   │   ├── i18n.ts                 # EN / RU translations
│   │   ├── palette.ts              # Procedural light/dark palette generator & hue sync
│   │   ├── scramble.ts             # Text scramble wave animation
│   │   └── types.ts                # Global WASM bridge & preloader types
│   ├── css/style.css               # Editorial glass styles & responsive layout
│   ├── dist/                       # Compiled ES modules
│   ├── index.html                  # Entry point, inline Delete keycap preloader & WASM bindings
│   ├── package.json
│   └── tsconfig.json
├── scripts/
│   ├── sync-me-chapters.mjs        # Syncs frontend/src/aboutChapters.json → aboutChaptersData.ts
│   └── host.sh                     # Local Caddy + Cloudflare Quick Tunnel (auto free-port pickup)
├── Caddyfile                       # Static server routing for public preview
├── LICENSE
└── README.md
```

---

## Local Development

### Prerequisites

- [Emscripten SDK](https://emscripten.org/) (`em++`) — only needed if you modify `background_gl/`
- [Node.js](https://nodejs.org/) (v18+) — only needed if you modify `frontend/src/`
- Python 3 (or any static HTTP server)

### 1. Clone

```bash
git clone https://github.com/ReBuss666/aDelete.git
cd aDelete
```

### 2. Local Media (optional)

Local music and photo archive assets are gitignored. To populate `Music` and `Photos` locally:

- Copy `assets/music/tracks.example.json` → `assets/music/tracks.json` and place `.m4a` tracks in `assets/music/` with matching `512×512` `.webp` covers in `assets/music/covers/`.
- Copy `assets/photos/photos.example.json` → `assets/photos/photos.json` and place `.webp` images in `assets/photos/`.

### 3. Typecheck & Build (optional — prebuilt `dist/` artifacts are included)

```bash
# Build C++ / WebAssembly background engine (only if editing background_gl/)
cd background_gl && ./build.sh

# Sync Me chapters, typecheck & build TypeScript frontend
npm --prefix frontend install
npm --prefix frontend run typecheck
npm --prefix frontend run build
```

### 4. Run

Start a local static server from the repository root:

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080/frontend/` in your browser.

To share a temporary public preview (requires `caddy` and `cloudflared`; automatically picks a free local port if `8080` is busy):

```bash
./scripts/host.sh
```

---

## Author

**Adilet Shamzaev** — Software Engineering @ [Manas University](https://manas.edu.kg), Bishkek.  
[GitHub](https://github.com/ReBuss666)

## License

MIT — see [LICENSE](LICENSE).
