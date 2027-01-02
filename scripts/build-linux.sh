#!/usr/bin/env bash
set -euo pipefail

# ============================================================
#  Cyber Beat Hopper — Build Native Linux App (Tauri v2)
#  Hỗ trợ: Ubuntu / Debian (.deb), Fedora (.rpm), AppImage
# ============================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$PROJECT_ROOT"

echo "============================================================"
echo "  Cyber Beat Hopper - Build Linux App (Tauri v2)"
echo "============================================================"
echo

if [[ "$(uname -s)" != "Linux" ]]; then
    echo "[CANH BAO] Script nay can chay tren he dieu hanh Linux (Ubuntu, Debian, Fedora, ...)."
    echo "Tren Windows, hay dung WSL2 (Ubuntu) hoac chay tren may Linux."
    exit 1
fi

if ! command -v cargo >/dev/null 2>&1; then
    echo "[LOI] Chua tim thay Rust compiler (cargo)."
    echo "Cai dat nhanh tren Linux:"
    echo "  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
    echo "  source \"\$HOME/.cargo/env\""
    exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npx >/dev/null 2>&1; then
    echo "[LOI] Chua tim thay Node.js / npx."
    exit 1
fi

if command -v pkg-config >/dev/null 2>&1; then
    if ! pkg-config --exists webkit2gtk-4.1 gtk+-3.0 2>/dev/null; then
        echo "[LOI] Thieu thu vien he thong WebKitGTK 4.1 / GTK3 de build Tauri v2 tren Linux."
        echo "Tren Ubuntu / Debian, hay chay lenh sau roi thu lai:"
        echo "  sudo apt-get update && sudo apt-get install -y \\"
        echo "    libwebkit2gtk-4.1-dev build-essential curl wget file \\"
        echo "    libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev"
        exit 1
    fi
fi

echo "[1/2] Dang dong bo tai nguyen & goi Tauri CLI..."
npx --yes @tauri-apps/cli build

echo
echo "============================================================"
echo "  BUILD LINUX THANH CONG!"
echo "  Cac goi cai dat da duoc tao trong:"
echo "    - src-tauri/target/release/bundle/deb/       (.deb)"
echo "    - src-tauri/target/release/bundle/rpm/       (.rpm)"
echo "    - src-tauri/target/release/bundle/appimage/  (.AppImage)"
echo "============================================================"
