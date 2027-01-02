#!/usr/bin/env bash
set -euo pipefail

# ============================================================
#  Cyber Beat Hopper — Experimental iOS Build (Capacitor + Xcode)
#  Chạy trên macOS (có Xcode) để tạo bản thử nghiệm iOS (Simulator .app / Unsigned Archive)
# ============================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

echo "============================================================"
echo "  Cyber Beat Hopper - Experimental iOS Build (Capacitor)"
echo "============================================================"
echo

if [[ "$(uname -s)" != "Darwin" ]]; then
    echo "[LOI] Ban build iOS chi co the bien dich tren may macOS co Xcode (hoac GitHub Actions macos-latest)."
    exit 1
fi

if ! command -v xcodebuild >/dev/null 2>&1; then
    echo "[LOI] Chua cai Xcode. Hay cai Xcode tu App Store roi chay lai."
    exit 1
fi

echo "[1/4] Dong bo web assets vao www/..."
node scripts/prepare-www.js

if [[ ! -d "node_modules/@capacitor/ios" ]]; then
    echo "[2/4] Dang cai dat @capacitor/ios (tam thoi cho ban build iOS)..."
    npm install --no-save @capacitor/ios@^8.6.0
fi

if [[ ! -d "ios" ]]; then
    echo "[2/4] Chua co thu muc ios/, dang khoi tao Capacitor iOS project..."
    npx --yes @capacitor/cli add ios
else
    echo "[2/4] Da co thu muc ios/."
fi

echo "[3/4] Dong bo Capacitor sang iOS..."
npx --yes @capacitor/cli sync ios

echo "[4/4] Dang build ban thu nghiem iOS (Unsigned Simulator / Generic iOS)..."
mkdir -p dist-ios
WORKSPACE_PATH="ios/App/App.xcworkspace"
PROJECT_PATH="ios/App/App.xcodeproj"

if [[ -d "$WORKSPACE_PATH" ]]; then
    xcodebuild \
        -workspace "$WORKSPACE_PATH" \
        -scheme App \
        -configuration Debug \
        -sdk iphonesimulator \
        -derivedDataPath dist-ios/DerivedData \
        CODE_SIGNING_ALLOWED=NO \
        build
else
    xcodebuild \
        -project "$PROJECT_PATH" \
        -scheme App \
        -configuration Debug \
        -sdk iphonesimulator \
        -derivedDataPath dist-ios/DerivedData \
        CODE_SIGNING_ALLOWED=NO \
        build
fi

echo
echo "============================================================"
echo "  BUILD IOS THU NGHIEM THANH CONG!"
echo "  App Simulator nam trong: dist-ios/DerivedData/Build/Products/Debug-iphonesimulator/"
echo "  (De xuat .ipa cai may that can Apple Developer Certificate / Provisioning Profile)"
echo "============================================================"
