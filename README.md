# aDelete

Personal portfolio powered by a custom **C++ / OpenGL ES 2.0 / WebAssembly** procedural shader engine, interactive **Three.js** 3D scenes, and a zero-framework **TypeScript** frontend.

![aDelete demo](assets/demo.gif)

---

## Highlights

- **Procedural WebGL / WASM Background** — 3-pass OpenGL ES 2.0 shader pipeline (evolving SDF composition, dual Kawase blur, audio-reactive domain warping & subtle film grain) with native visibility pause and adaptive FPS throttling.
- **3D Cassette Deck (`01 // Music`)** — tactile Three.js cassette player with analog motor spin-up/stop physics, tape scrub & reverse rewind, skip-wind impulse, adaptive `4×4` / `3×4` / `2×4` pooled grid (24 reusable 3D slots + LRU cover texture cache), tag shelves, shuffle, WebGL prewarm, and fast `.m4a` + `.webp` streaming.
- **3D Photo Archive (`04 // Photos`)** — audio-reactive Three.js 3D photo ring with fullscreen viewer and zero-draw-call visibility gating off-screen.
- **Liquid Glass UI & Navigation** — horizontal CSS scroll-snap deck (`Home`, `Music`, `Me`, `Dev`, `Photos`, `Contact`), audio-reactive edge scrubber, `EN` / `RU` / `TR` i18n, and procedural light/dark pearl palettes.

---

## Tech Stack

| Layer             | Technologies                                              |
| ----------------- | --------------------------------------------------------- |
| **Shader Engine** | C++, OpenGL ES 2.0, GLSL, GLFW3, Emscripten (WebAssembly) |
| **3D Scenes**     | Three.js (object pooling, LRU textures, PBR jewel cases)  |
| **Audio**         | Web Audio API (`AnalyserNode`, tape motor & scrub SFX)    |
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
│   └── photos/
│       └── photos.example.json     # Photo archive manifest template (local photos gitignored)
├── background_gl/
│   ├── src/
│   │   ├── main.cpp                # Emscripten/OpenGL ES 2.0 loop, physics, pause & JS bridge
│   │   └── shaders.h               # 3-pass audio-reactive GLSL shaders (SDF, Kawase blur, warp)
│   ├── dist/                       # Compiled bg_gl.js & bg_gl.wasm
│   └── build.sh                    # Emscripten build script
├── frontend/
│   ├── src/
│   │   ├── app.ts                  # Deck navigation, scrubber, gestures & main loop
│   │   ├── audio.ts                # Global Web Audio controller, tape physics & FFT analyzer
│   │   ├── cassette3d.ts           # Three.js 3D cassette deck, 24-slot pool & adaptive grid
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

---

## Author

**Adilet Shamzaev** — Software Engineering @ [Manas University](https://manas.edu.kg), Bishkek.  
[GitHub](https://github.com/ReBuss666)

## License

MIT — see [LICENSE](LICENSE).
