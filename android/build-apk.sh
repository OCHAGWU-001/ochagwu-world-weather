#!/bin/bash
# Sideload/debug-signed APK build. Play Store notes (Dec 2026): new apps must
# target API 36 (Android 16) — set below; code compiles against the locally
# installed android-34 jar (no API 35/36-only APIs used), so install the
# android-36 platform + verify on an Android 16 device before submitting.
# Play submission additionally needs an AAB signed with Isaac's private
# release keystore (Play App Signing) — that keystore is NEVER stored in
# this repo or shared in chat; debug.keystore here is sideload-only.
set -euo pipefail
export JAVA_HOME="$HOME/workspace/tools/jdk17"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$HOME/workspace/tools/android-sdk/build-tools/34.0.0"
AJAR="$HOME/workspace/tools/android-sdk/platforms/android-34/android.jar"
APP="$HOME/workspace/github-apps/ochagwu-world-weather/android"
OUT="$APP/builds"; mkdir -p "$OUT" "$APP/obj" "$APP/gen"
cd "$APP"
# Keep WebView assets identical to the web app (single source of truth,
# same files the Windows build embeds — no platform drift).
cp ../index.html ../style.css ../app.js ../weather-core.js ../landmarks.js \
   ../world-data.js ../neutralino.js ../desktop.js assets/
"$BT/aapt2" compile --dir res -o obj/res.zip
"$BT/aapt2" link -o obj/unsigned.apk -I "$AJAR" --manifest AndroidManifest.xml -A assets --min-sdk-version 24 --target-sdk-version 36 --version-code 13 --version-name 1.12 --java gen obj/res.zip
"$JAVA_HOME/bin/javac" -encoding UTF-8 -source 17 -target 17 -cp "$AJAR" -d obj/classes $(find gen src -name "*.java")
"$BT/d8" --lib "$AJAR" --output obj obj/classes/com/isaac/ochagwuworldweather/*.class
cd obj && zip -q unsigned.apk classes.dex && cd ..
"$BT/zipalign" -f 4 obj/unsigned.apk obj/aligned.apk
if [ ! -f debug.keystore ]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore debug.keystore -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Isaac Ochagwu Ijachi,O=Isaac,C=NG" >/dev/null 2>&1
fi
"$BT/apksigner" sign --ks debug.keystore --ks-pass pass:android --key-pass pass:android --out "$OUT/ochagwu-world-weather-v1.12.apk" obj/aligned.apk
"$BT/apksigner" verify --verbose "$OUT/ochagwu-world-weather-v1.12.apk"
"$BT/aapt2" dump badging "$OUT/ochagwu-world-weather-v1.12.apk" | head -5 || true
ls -lh "$OUT/ochagwu-world-weather-v1.12.apk"
