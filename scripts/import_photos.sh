#!/usr/bin/env bash
set -euo pipefail

SRC_DIR="${1:?Использование: ./scripts/import_photos.sh /путь/к/папке_с_фотками}"
OUT_DIR="assets/photos"
mkdir -p "$OUT_DIR"

python3 - "$SRC_DIR" "$OUT_DIR" <<'PY'
import json, pathlib, subprocess, sys

src_dir = pathlib.Path(sys.argv[1]).expanduser()
out_dir = pathlib.Path(sys.argv[2])
exts = {'.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.tif', '.tiff'}

files = sorted(p for p in src_dir.iterdir() if p.is_file() and p.suffix.lower() in exts)
if not files:
    sys.exit("В указанной папке не найдено изображений.")

items = []
for i, path in enumerate(files, 1):
    out_name = f"photo-{i:02d}.webp"
    out_path = out_dir / out_name

    camera, date = "Camera", ""
    try:
        res = subprocess.run(
            ["exiftool", "-j", "-Model", "-DateTimeOriginal", str(path)],
            capture_output=True, text=True, check=True
        )
        meta = json.loads(res.stdout)[0]
        if meta.get("Model"):
            camera = str(meta["Model"]).strip()
        if meta.get("DateTimeOriginal"):
            parts = str(meta["DateTimeOriginal"]).split(" ")[0].split(":")
            if len(parts) >= 2:
                date = f"{parts[0]}.{parts[1]}"
    except Exception:
        pass

    subprocess.run([
        "magick", str(path),
        "-auto-orient",
        "-resize", "1800x1800>",
        "-strip",
        "-quality", "82",
        str(out_path)
    ], check=True)

    items.append({
        "id": f"photo-{i:02d}",
        "title": f"Photo №{i:02d}",
        "src": out_name,
        "camera": camera,
        "date": date or "2026",
        "location": "Bishkek",
        "note": ""
    })
    size_kb = out_path.stat().st_size // 1024
    print(f"✓ {path.name} -> {out_name} ({size_kb} KB · {camera} · {date or 'no date'})")

manifest = out_dir / "photos.json"
manifest.write_text(json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"\nГотово: {len(items)} фото записано в {manifest}")
PY
