#!/usr/bin/env bash
set -euo pipefail

# ============================================================
#  Cyber Beat Hopper — Experimental macOS Build (Tauri v2)
#  Chạy trên macOS (Apple Silicon / Intel) để xuất .app & .dmg
# ============================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

echo "============================================================"
echo "  Cyber Beat Hopper - Experimental macOS Build (Tauri v2)"
echo "============================================================"
echo

if [[ "$(uname -s)" != "Darwin" ]]; then
    echo "[LOI] Ban build macOS chi co the bien dich tren may macOS (hoac GitHub Actions macos-latest)."
    exit 1
fi

if ! xcode-select -p >/dev/null 2>&1; then
    echo "[LOI] Chua cai Xcode Command Line Tools. Hay chay: xcode-select --install"
    exit 1
fi

if ! command -v cargo >/dev/null 2>&1; then
    echo "[LOI] Chua tim thay Rust (cargo). Cai dat bang:"
    echo "  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
    exit 1
fi

echo "[1/2] Dong bo tai nguyen web..."
node scripts/prepare-www.js

echo "[2/2] Dang build macOS bundle (.app / .dmg) voi Tauri v2..."
npx --yes @tauri-apps/cli build --bundles app,dmg

echo
echo "============================================================"
echo "  BUILD MACOS THU NGHIEM THANH CONG!"
echo "  Dau ra nam trong:"
echo "    - src-tauri/target/release/bundle/macos/  (.app)"
echo "    - src-tauri/target/release/bundle/dmg/    (.dmg)"
echo "============================================================"
