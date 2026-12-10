# aDelete

Personal portfolio powered by a custom **C++ / OpenGL ES 2.0 / WebAssembly** procedural shader engine and a zero-framework **TypeScript** frontend.

![aDelete demo](assets/demo.gif)

---

## Tech Stack

| Layer             | Technologies                                              |
| ----------------- | --------------------------------------------------------- |
| **Shader Engine** | C++, OpenGL ES 2.0, GLSL, GLFW3, Emscripten (WebAssembly) |
| **Frontend**      | TypeScript (strict), HTML5, CSS3                          |
| **Typography**    | Bricolage Grotesque, Instrument Serif, JetBrains Mono     |

---

## Project Structure

```text
aDelete/
├── assets/
│   └── demo.gif              # Preview animation
├── background_gl/
│   ├── src/
│   │   ├── main.cpp          # Emscripten/OpenGL ES 2.0 render loop & JS bridge
│   │   └── shaders.h         # 3-pass GLSL shaders (shapes, Kawase blur, warp + grain)
│   ├── dist/                 # Compiled bg_gl.js & bg_gl.wasm
│   └── build.sh              # Emscripten build script
├── frontend/
│   ├── src/
│   │   ├── app.ts            # Input handling, theme sync & animation loop
│   │   ├── palette.ts        # Procedural light/dark palette generator & hue sync
│   │   ├── scramble.ts       # Text scramble animation
│   │   └── types.ts          # Global WASM bridge & app types
│   ├── css/style.css         # Minimal responsive styles
│   ├── dist/                 # Compiled ES modules
│   ├── index.html            # Entry point & WASM cwrap bindings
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

### 2. Build (optional — prebuilt `dist/` artifacts are included)

```bash
# Build C++ / WebAssembly background engine
cd background_gl && ./build.sh

# Build TypeScript frontend
cd ../frontend && npm install && npm run build
```

### 3. Run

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
