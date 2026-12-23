# aDelete

Personal portfolio powered by a custom **C++ / OpenGL ES 2.0 / WebAssembly** procedural shader engine, interactive **Three.js** 3D scenes, and a zero-framework **TypeScript** frontend.

![aDelete demo](assets/demo.gif)

---

## Highlights

- **Procedural WebGL / WASM Background** — 3-pass OpenGL ES 2.0 shader pipeline (evolving organic blobs + smooth diagonal `shapeAuroraRibbon` light flow, aspect-aware downscaled `384px` FBO with 4-pass Kawase blur, audio-reactive domain warping, warm mineral-paper light theme, and fast film grain) with capped `DPR` (`1.0` desktop / `0.75` mobile), native visibility pause, and adaptive `syncBgLoopPolicy` FPS throttling.
- **3D Cassette Deck (`01 // Music`)** — tactile Three.js cassette player with analog motor spin-up/stop physics, tape scrub & reverse rewind, skip-wind impulse, adaptive `4×4` / `3×4` / `2×4` pooled grid (24 reusable 3D slots + LRU cover texture cache), tag shelves, shuffle, WebGL prewarm, crisp MSAA + mobile `pixelRatio` (up to `2.0`) with active-deck mipmaps, and fast `.m4a` + `.webp` streaming.
- **3D Photo Archive (`04 // Photos`)** — audio-reactive Three.js 3D photo ring with fullscreen viewer, MSAA + trilinear/anisotropic filtering, and zero-draw-call visibility gating off-screen.
- **3D Contact Pager (`05 // Contact`)** — lightweight Three.js translucent-acrylic retro pager in the `aDelete` hardware line (`22` draw calls active, `0` off-screen): 10 contacts with a `4+4+2` glass links pill, hold-to-light EL backlight (red button / `L`), unified `OPEN` (green button / `Enter`) and copy-to-clipboard (LCD click / `C`), incoming-call "buzz-buzz" vibration with physical micro-LED & procedural motor hum, onset-locked beat recoil, two fabric jet-tag keychains on a 90° interlocked ring chain with spring pendulum physics & soft collisions, and free `±180°` flip-to-back inspection with an industrial rear shell and scannable easter-egg QR sticker.
- **Liquid Glass UI, Navigation & Hosting** — horizontal CSS scroll-snap deck (`Home`, `Music`, `Me`, `Dev`, `Photos`, `Contact`) with circular `Contact → Hero` looping, audio-reactive edge scrubber, `EN` / `RU` / `TR` i18n, procedural light/dark pearl palettes, and one-command public preview via `scripts/host.sh` (Caddy + Cloudflare Quick Tunnel with automatic free-port detection).

---

## Tech Stack

| Layer             | Technologies                                              |
| ----------------- | --------------------------------------------------------- |
| **Shader Engine** | C++, OpenGL ES 2.0, GLSL, GLFW3, Emscripten (WebAssembly) |
| **3D Scenes**     | Three.js (object pooling, LRU textures, PBR acrylic hardware, MSAA) |
| **Audio**         | Web Audio API (`AnalyserNode`, tape motor, scrub & pager buzz SFX)  |
| **Frontend**      | TypeScript (strict), HTML5, CSS3                          |
| **Typography**    | Bricolage Grotesque, JetBrains Mono                       |

---

## Project Structure

```text
aDelete/
├── assets/
│   ├── demo.gif                    # Preview animation
│   ├── logo.svg                    # Theme-adaptive vector monogram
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
│   │   ├── audio.ts                # Global Web Audio controller, tape physics, pager SFX & FFT
│   │   ├── cassette3d.ts           # Three.js 3D cassette deck, 24-slot pool & adaptive grid
│   │   ├── pager3d.ts              # Three.js 3D contact pager, jet tags, ±180° flip & QR backplate
│   │   ├── photos3d.ts             # Three.js 3D photo ring & viewer
│   │   ├── playlist.ts             # Track manifest loader, lazy cover probing & Fisher–Yates shuffle
│   │   ├── id3.ts                  # Fallback ID3v2 parser for local .mp3 files
│   │   ├── i18n.ts                 # EN / RU / TR translations
│   │   ├── palette.ts              # Procedural light/dark palette generator & hue sync
│   │   ├── scramble.ts             # Text scramble animation
│   │   └── types.ts                # Global WASM bridge & app types
│   ├── css/style.css               # Editorial glass styles & responsive layout
│   ├── dist/                       # Compiled ES modules
│   ├── index.html                  # Entry point & WASM cwrap bindings
│   ├── package.json
│   └── tsconfig.json
├── scripts/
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

Local audio and photo assets are gitignored. To populate `01 // Music` and `04 // Photos` locally:

- Copy `assets/music/tracks.example.json` → `assets/music/tracks.json` and place `.m4a` tracks in `assets/music/` with matching `512×512` `.webp` covers in `assets/music/covers/`.
- Copy `assets/photos/photos.example.json` → `assets/photos/photos.json` and place `.webp` images in `assets/photos/`.

### 3. Build (optional — prebuilt `dist/` artifacts are included)

```bash
# Build C++ / WebAssembly background engine
cd background_gl && ./build.sh

# Build & typecheck TypeScript frontend
cd ../frontend && npm install && npm run build && npm run typecheck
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
