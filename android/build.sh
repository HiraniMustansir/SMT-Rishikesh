#!/usr/bin/env bash
set -eu
umask 077
cd "$(dirname "$0")/.."
export JAVA_HOME="${JAVA_HOME:-$HOME/.local/builder-jdk}"
SDK="${ANDROID_HOME:-$HOME/.local/android-sdk}"
export PATH="$JAVA_HOME/bin:$SDK/build-tools/35.0.0:$PATH"
JAR="$SDK/platforms/android-35/android.jar"
KEY="${DETOUR_KEY:-$HOME/.android/detour.jks}"
: "${DETOUR_PASSWORD:?Set DETOUR_PASSWORD to the signing password}"
if [ ! -f "$KEY" ]; then
 mkdir -p "$(dirname "$KEY")"
 keytool -genkeypair -keystore "$KEY" -storepass:env DETOUR_PASSWORD -keypass:env DETOUR_PASSWORD -alias detour -keyalg RSA -keysize 3072 -validity 10000 -dname 'CN=Detour'
fi
npm run build
cd android
rm -rf build
mkdir -p build/classes
aapt2 compile --dir res -o build/res.zip
aapt2 link -I "$JAR" --manifest AndroidManifest.xml -A ../dist -o build/base.apk build/res.zip
javac --release 11 -cp "$JAR" -d build/classes MainActivity.java
d8 --min-api 26 --lib "$JAR" --output build build/classes/app/detour/journal/*.class
jar uf build/base.apk -C build classes.dex
zipalign -f 4 build/base.apk build/aligned.apk
apksigner sign --ks "$KEY" --ks-pass env:DETOUR_PASSWORD --ks-key-alias detour --out ../Detour.apk build/aligned.apk
apksigner verify --verbose ../Detour.apk
