#!/bin/bash
# Build single-file Windows EXE (Neutralinojs, resources embedded).
set -euo pipefail
cd "$(dirname "$0")"
ROOT=".."
mkdir -p resources/icons
cp "$ROOT/index.html" "$ROOT/style.css" "$ROOT/app.js" "$ROOT/weather-core.js" \
   "$ROOT/landmarks.js" "$ROOT/world-data.js" "$ROOT/desktop.js" resources/
# App/tray icons from the Android launcher icon
cp "$ROOT/android/res/mipmap-xxxhdpi/ic_launcher.png" resources/icons/appIcon.png
cp "$ROOT/android/res/mipmap-xxxhdpi/ic_launcher.png" resources/icons/trayIcon.png
if [ ! -d node_modules ]; then npm install --no-audit --no-fund; fi
./node_modules/.bin/neu update
./node_modules/.bin/neu build --release --embed-resources
ls -lh dist/OchagwuWorldWeather/
