// ============================================================
//  pwa-installer.js — Quản lý Cài đặt Ứng dụng & Kiểm tra Cập nhật (PWA / PC / APK)
// ============================================================

window.APP_VERSION = (typeof window !== 'undefined' && window.SCRIPT_BUILD_VERSION) ? window.SCRIPT_BUILD_VERSION : '1.1.0';

function getCurrentAppVersion() {
    return (typeof window !== 'undefined' && (window.SCRIPT_BUILD_VERSION || window.APP_VERSION)) || '1.1.0';
}
window.getCurrentAppVersion = getCurrentAppVersion;

let swRegistration = null;
let isManualUpdateCheck = false;
let _allowSwReload = false;
let _hasPromptedUpdateThisLoad = false;

/**
 * Phát hiện xem ứng dụng có đang chạy dưới dạng App đóng gói (PC Standalone hoặc Android Native APK) hay không.
 */
function isPackagedNativeApp() {
    const info = getRuntimePlatformInfo();
    return info.isPackaged;
}

window.isPackagedNativeApp = isPackagedNativeApp;

/**
 * Tự động điều chỉnh giao diện Cài đặt dựa trên nền tảng:
 * - Nếu là App đóng gói (PC / APK): Ẩn hoàn toàn nút "Tải App" (PWA), mở rộng nút "Kiểm tra cập nhật".
 * - Nếu là Web / PWA: Hiện cả 2 nút "Kiểm tra cập nhật" và "Tải App".
 */
function applyPlatformUIAdjustments() {
    const info = getRuntimePlatformInfo();
    const isPackaged = info.isPackaged;
    const isInApp = !info.isWeb;

    const installAppBtn = document.getElementById('install-app-btn');
    const updateContainer = document.getElementById('app-update-actions-container');
    const notice = document.getElementById('mobile-optimize-notice');
    const platformBadge = document.getElementById('detected-platform-badge');

    if (platformBadge) {
        platformBadge.textContent = info.name;
    }

    // Ẩn hoàn toàn thông báo "Tải app ngay để đạt hiệu suất tốt nhất" khi đang ở trong App
    if (notice) {
        if (isInApp) {
            notice.style.setProperty('display', 'none', 'important');
        } else {
            notice.style.display = '';
        }
    }

    const root = document.documentElement;
    const body = document.body;
    [root, body].forEach((el) => {
        if (!el) return;
        el.classList.remove('in-app-mode', 'android-apk-mode', 'desktop-app-mode', 'pwa-app-mode');
        if (isInApp) el.classList.add('in-app-mode');
        if (info.isAndroid) el.classList.add('android-apk-mode');
        else if (info.isPC) el.classList.add('desktop-app-mode');
        else if (info.isPWA) el.classList.add('pwa-app-mode');
    });

    if (isPackaged) {
        if (installAppBtn) {
            installAppBtn.style.display = 'none';
        }
        if (updateContainer) {
            updateContainer.classList.remove('grid-cols-2');
            updateContainer.classList.add('grid-cols-1');
        }
    } else {
        if (installAppBtn) {
            installAppBtn.style.display = '';
        }
        if (updateContainer) {
            updateContainer.classList.remove('grid-cols-1');
            updateContainer.classList.add('grid-cols-2');
        }
    }
}
window.applyPlatformUIAdjustments = applyPlatformUIAdjustments;

/**
 * Kiểm tra xem ứng dụng có đang thực sự chạy trong cửa sổ PWA độc lập (standalone) hay không.
 * (Khác với isPWAInstalled — KHÔNG dựa vào getInstalledRelatedApps hay localStorage trên tab trình duyệt thường).
 */
function isPWAStandalone() {
    return getRuntimePlatformInfo().isPWA;
}
window.isPWAStandalone = isPWAStandalone;

/**
 * Kiểm tra xem PWA đã được cài đặt trên thiết bị hay chưa.
 */
function isPWAInstalled() {
    return !!(
        isPWAStandalone() ||
        (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('pwa_installed') === 'true') ||
        (typeof localStorage !== 'undefined' && localStorage.getItem('pwa_installed') === 'true')
    );
}

// Tự động kiểm tra PWA đã cài đặt qua API trình duyệt
if (typeof navigator !== 'undefined' && 'getInstalledRelatedApps' in navigator) {
    navigator.getInstalledRelatedApps().then(apps => {
        if (apps && apps.length > 0) {
            window._isPWAInstalledNative = true;
            try { localStorage.setItem('pwa_installed', 'true'); } catch(e){}
            if (typeof checkPWAInstallationStatus === 'function') checkPWAInstallationStatus();
        }
    }).catch(() => {});
}
window.isPWAInstalled = isPWAInstalled;

/**
 * Nhận diện hệ điều hành / thiết bị của người dùng để ưu tiên bản tải (Featured Hero Card)
 */
function detectUserDevicePlatform() {
    const ua = (navigator.userAgent || '').toLowerCase();
    const platform = (navigator.platform || '').toLowerCase();
    const uaData = navigator.userAgentData;
    const uaPlatform = (uaData && uaData.platform ? String(uaData.platform) : '').toLowerCase();
    const isUaMobile = !!(uaData && uaData.mobile === true);

    if (/android/i.test(ua) || uaPlatform === 'android') return 'android';
    if (/iphone|ipad|ipod/i.test(ua) || uaPlatform === 'ios' || ((platform.includes('mac') || uaPlatform === 'macos') && (navigator.maxTouchPoints || 0) > 1)) return 'ios';
    if (isUaMobile || /mobile|tablet|webos|blackberry|iemobile|opera mini|silk|kindle/i.test(ua)) {
        return /mac/i.test(platform) ? 'ios' : 'android';
    }
    const isCoarseTouch = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints || 0) > 0;
    if (isCoarseTouch && Math.min(window.innerWidth || 9999, (window.screen && window.screen.width) || 9999) <= 1024) {
        return /mac/i.test(platform) ? 'ios' : 'android';
    }
    if (uaPlatform === 'macos' || /mac/i.test(platform) || /macintosh/i.test(ua)) return 'macos';
    if (uaPlatform === 'windows' || /win/i.test(platform) || /windows/i.test(ua)) return 'windows';
    return 'web';
}

function handlePWAAction(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    const isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    if (isStandalone) {
        return;
    }
    closeDownloadAppModal();
    if (isPWAInstalled()) {
        try {
            window.open(window.location.origin + window.location.pathname, '_blank');
        } catch (err) {}
        showPWAInstalledPromptGuide();
    } else {
        showPWAInstallGuide();
    }
}

/**
 * Tự động đồng bộ Featured Hero Card và danh sách nền tảng khác theo thiết bị
 */
function updateHeroPlatformCard() {
    const dev = detectUserDevicePlatform();
    const heroTitle = document.getElementById('hero-platform-title');
    const heroDesc = document.getElementById('hero-platform-desc');
    const heroBtn = document.getElementById('hero-action-btn');
    const rowPC = document.getElementById('row-opt-pc');
    const rowAPK = document.getElementById('row-opt-apk');
    const rowPWA = document.getElementById('row-opt-pwa');

    const trOr = (key, fallback) => (typeof t === 'function' ? t(key) : null) || fallback;
    const defaultReleaseUrl = 'https://github.com/MeoNguOfficial/magic-hop-online/releases/latest';
    const heroCtaClass = 'w-full block py-2.5 sm:py-3 bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] text-slate-950 font-orbitron font-black text-xs sm:text-sm uppercase tracking-widest rounded-xl text-center shadow-[0_0_18px_rgba(6,182,212,0.35)] transition-all cursor-pointer whitespace-nowrap';

    const platformConfigs = {
        android: {
            mode: 'android',
            titleKey: 'download_opt_apk_title',
            titleFallback: 'Android (APK)',
            descKey: 'download_opt_apk_desc',
            descFallback: 'Bản độc lập, cảm ứng siêu nhạy. · v1.1.0 · < 16 MB',
            href: window._cachedApkDownloadUrl || defaultReleaseUrl,
            hideRow: rowAPK
        },
        windows: {
            mode: 'windows',
            titleKey: 'download_opt_pc_title',
            titleFallback: 'PC Windows (.exe)',
            descKey: 'download_opt_pc_desc',
            descFallback: 'Bản độc lập, tối ưu đồ họa, hỗ trợ 144Hz+. · v1.1.0 · < 4 MB',
            href: window._cachedPcDownloadUrl || defaultReleaseUrl,
            hideRow: rowPC
        },
        pwa: {
            mode: 'pwa',
            titleKey: 'download_opt_pwa_title',
            titleFallback: 'Trình duyệt (PWA)',
            descKey: 'download_opt_pwa_desc',
            descFallback: 'Cài trực tiếp, mở tức thì, chơi được khi offline.',
            href: '#',
            isPwa: true,
            hideRow: rowPWA
        }
    };

    const cfg = platformConfigs[dev] || platformConfigs.pwa;

    if (heroTitle) {
        heroTitle.textContent = trOr(cfg.titleKey, cfg.titleFallback);
        heroTitle.setAttribute('data-i18n', cfg.titleKey);
    }
    if (heroDesc) {
        heroDesc.textContent = trOr(cfg.descKey, cfg.descFallback);
        heroDesc.setAttribute('data-i18n', cfg.descKey);
    }
    if (heroBtn) {
        heroBtn.dataset.heroMode = cfg.mode;
        heroBtn.className = heroCtaClass;
        heroBtn.href = cfg.href;
        if (cfg.isPwa) {
            heroBtn.removeAttribute('target');
            heroBtn.onclick = handlePWAAction;
        } else {
            heroBtn.textContent = trOr('download_btn_download', 'TẢI VỀ');
            heroBtn.setAttribute('data-i18n', 'download_btn_download');
            heroBtn.setAttribute('target', '_blank');
            heroBtn.onclick = null;
        }
    }

    [rowAPK, rowPC, rowPWA].forEach((row) => {
        if (!row) return;
        row.classList.toggle('hidden', row === cfg.hideRow);
    });
}
window.updateHeroPlatformCard = updateHeroPlatformCard;

function applyPWAButtonState(btn, state, fullWidth) {
    if (!btn) return;
    const labelMap = {
        running: { key: 'download_btn_running', fallback: 'ĐANG CHẠY' },
        open: { key: 'download_btn_open', fallback: 'MỞ APP' },
        install: { key: 'download_btn_install', fallback: 'CÀI ĐẶT' }
    };
    const styleMap = fullWidth ? {
        running: 'w-full block py-2.5 sm:py-3 border border-emerald-500/50 bg-emerald-950/40 text-emerald-400 font-orbitron font-black text-xs sm:text-sm uppercase tracking-widest rounded-xl text-center cursor-default whitespace-nowrap',
        open: 'w-full block py-2.5 sm:py-3 bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] text-slate-950 font-orbitron font-black text-xs sm:text-sm uppercase tracking-widest rounded-xl text-center shadow-[0_0_18px_rgba(6,182,212,0.35)] transition-all cursor-pointer whitespace-nowrap',
        install: 'w-full block py-2.5 sm:py-3 bg-cyan-400 hover:bg-cyan-300 active:scale-[0.98] text-slate-950 font-orbitron font-black text-xs sm:text-sm uppercase tracking-widest rounded-xl text-center shadow-[0_0_18px_rgba(6,182,212,0.35)] transition-all cursor-pointer whitespace-nowrap'
    } : {
        running: 'shrink-0 px-4 py-2 border border-emerald-500/50 bg-emerald-950/40 text-emerald-400 font-orbitron font-bold text-xs uppercase rounded-lg cursor-default whitespace-nowrap',
        open: 'shrink-0 px-4 py-2 border border-cyan-400/80 bg-cyan-500/20 text-cyan-300 font-orbitron font-bold text-xs uppercase rounded-lg transition-all active:scale-95 cursor-pointer whitespace-nowrap shadow-[0_0_10px_rgba(6,182,212,0.25)]',
        install: 'shrink-0 px-4 py-2 border border-cyan-500/60 hover:bg-cyan-500/15 text-cyan-400 font-orbitron font-bold text-xs uppercase rounded-lg transition-all active:scale-95 cursor-pointer whitespace-nowrap'
    };

    const meta = labelMap[state] || labelMap.install;
    btn.textContent = (typeof t === 'function' ? t(meta.key) : null) || meta.fallback;
    btn.setAttribute('data-i18n', meta.key);
    btn.className = styleMap[state] || styleMap.install;
}

/**
 * Cập nhật trạng thái hiển thị của tùy chọn PWA trong modal tải ứng dụng
 */
function checkPWAInstallationStatus() {
    const pwaBtn = document.getElementById('download-opt-pwa');
    const heroBtn = document.getElementById('hero-action-btn');
    const desc = document.getElementById('pwa-desc-text');
    const isHeroPwa = !!(heroBtn && heroBtn.dataset.heroMode === 'pwa');
    if (!pwaBtn && !isHeroPwa) return;

    const isInstalled = isPWAInstalled();
    const isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
    const state = isStandalone ? 'running' : (isInstalled ? 'open' : 'install');

    if (isStandalone && desc) {
        desc.textContent = (typeof t === 'function' ? t('download_opt_pwa_desc') : 'Cài trực tiếp, mở tức thì, chơi được khi offline.');
    }

    if (pwaBtn) applyPWAButtonState(pwaBtn, state, false);
    if (isHeroPwa) applyPWAButtonState(heroBtn, state, true);
}
window.checkPWAInstallationStatus = checkPWAInstallationStatus;

/**
 * Hiển thị thông báo hướng dẫn khi người dùng mở PWA đã cài đặt
 */
function showPWAInstalledPromptGuide() {
    const lang = typeof activeLang !== 'undefined' ? activeLang : 'vi';
    const title = typeof t === 'function' ? t('install_app_title') : 'TẢI APP';
    const msg = lang === 'vi'
        ? "Ứng dụng Cyber Beat Hopper đã được cài đặt trên máy của bạn!\n\n💡 Cách mở ứng dụng:\n1. Bấm vào biểu tượng [⊞↗] trên góc phải thanh địa chỉ (URL) Chrome để chọn 'Mở ứng dụng'.\n2. Hoặc tìm mở trực tiếp từ màn hình chính (Desktop) / Start Menu."
        : "Cyber Beat Hopper is already installed on your device!\n\n💡 How to open:\n1. Click the [⊞↗] icon on the right side of the Chrome address bar to select 'Open app'.\n2. Or open directly from your Desktop / Start Menu.";

    if (typeof showCyberModal === 'function') {
        showCyberModal({
            title: title,
            message: msg,
            type: 'alert'
        });
    } else if (typeof showCustomNotification === 'function') {
        showCustomNotification(msg, 'info');
    } else {
        alert(msg);
    }
}
window.showPWAInstalledPromptGuide = showPWAInstalledPromptGuide;

/**
 * So sánh 2 chuỗi phiên bản Semantic Versioning (vd: "1.0.7" vs "1.0.6")
 * @returns {number} 1 nếu v1 > v2, -1 nếu v1 < v2, 0 nếu bằng nhau
 */
function compareSemVer(v1, v2) {
    const p1 = (v1 || '').replace(/[^0-9.]/g, '').split('.').map(n => parseInt(n, 10) || 0);
    const p2 = (v2 || '').replace(/[^0-9.]/g, '').split('.').map(n => parseInt(n, 10) || 0);
    const len = Math.max(p1.length, p2.length);
    for (let i = 0; i < len; i++) {
        const num1 = p1[i] || 0;
        const num2 = p2[i] || 0;
        if (num1 > num2) return 1;
        if (num1 < num2) return -1;
    }
    return 0;
}

/**
 * Mở Modal Tải Ứng Dụng Đa Nền Tảng (Thiết kế Cyberpunk hiện đại, Featured Platform & Nền tảng khác)
 */
function showDownloadAppModal() {
    const modal = document.getElementById('download-app-modal');
    if (!modal) {
        if (typeof showPWAInstallGuide === 'function') showPWAInstallGuide();
        return;
    }

    if (typeof applyTranslations === 'function') applyTranslations();
    if (typeof updateHeroPlatformCard === 'function') updateHeroPlatformCard();
    if (typeof checkPWAInstallationStatus === 'function') checkPWAInstallationStatus();
    if (typeof fetchLatestDownloadLinks === 'function') fetchLatestDownloadLinks();

    if (window.UIAnimator && typeof window.UIAnimator.showModal === 'function') {
        modal.classList.add('flex');
        window.UIAnimator.showModal(modal, modal.firstElementChild, {
            staggerSelector: '#download-hero-card, [id^="row-opt-"]:not(.hidden)',
            staggerStep: 32,
            staggerStart: 70
        });
    } else {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        modal.style.display = 'flex';
    }
}
window.showDownloadAppModal = showDownloadAppModal;
window.openDownloadAppModal = showDownloadAppModal;

function closeDownloadAppModal() {
    const modal = document.getElementById('download-app-modal');
    if (!modal) return;
    if (window.UIAnimator && typeof window.UIAnimator.hideModal === 'function') {
        window.UIAnimator.hideModal(modal, modal.firstElementChild, {
            onComplete: () => {
                modal.classList.remove('flex');
            }
        });
    } else {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
        modal.style.display = 'none';
    }
}
window.closeDownloadAppModal = closeDownloadAppModal;

/**
 * Nạp dữ liệu phiên bản từ máy chủ từ xa với cơ chế dự phòng đa tầng (Multi-tier Fallback):
 * 1. GitHub Raw (CORS luôn bật, không bị lỗi 503 serverless)
 * 2. Vercel Web App chính thức
 * 3. File local ./version.json (khi test trên localhost/127.0.0.1)
 */
async function fetchRemoteVersionData() {
    const isPackaged = isPackagedNativeApp();
    const isLocalOrigin = typeof window !== 'undefined' && window.location && (window.location.origin.includes('127.0.0.1') || window.location.origin.includes('localhost'));
    const candidateUrls = [
        // Chỉ đọc ./version.json cục bộ khi đang chạy web/dev server (không dùng cho App đóng gói PC/APK vì sẽ đọc nhầm bản đóng gói bên trong)
        (!isPackaged && isLocalOrigin) ? './version.json?t=' + Date.now() : null,
        'https://raw.githubusercontent.com/MeoNguOfficial/magic-hop-online/main/version.json?t=' + Date.now(),
        ((typeof WEB_APP_URL !== 'undefined' && WEB_APP_URL) ? WEB_APP_URL : 'https://magic-hop.vercel.app').replace(/\/+$/, '') + '/version.json?t=' + Date.now()
    ].filter(Boolean);

    for (const url of candidateUrls) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 4000);
            const res = await fetch(url, {
                cache: 'no-store',
                mode: 'cors',
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            if (res.ok) {
                const data = await res.json();
                if (data && data.version) {
                    return data;
                }
            }
        } catch {
            // Thử nguồn kế tiếp
        }
    }
    throw new Error('Không thể nạp thông tin phiên bản từ máy chủ.');
}

/**
 * Nạp link tải mới nhất từ version.json
 */
async function fetchLatestDownloadLinks() {
    try {
        const data = await fetchRemoteVersionData();
        if (data && data.downloads) {
            if (data.downloads.pc) window._cachedPcDownloadUrl = data.downloads.pc;
            if (data.downloads.apk) window._cachedApkDownloadUrl = data.downloads.apk;
            const pcBtn = document.getElementById('download-opt-pc');
            const apkBtn = document.getElementById('download-opt-apk');
            const heroBtn = document.getElementById('hero-action-btn');
            if (pcBtn && data.downloads.pc) pcBtn.href = data.downloads.pc;
            if (apkBtn && data.downloads.apk) apkBtn.href = data.downloads.apk;
            if (heroBtn) {
                if (heroBtn.dataset.heroMode === 'android' && data.downloads.apk) {
                    heroBtn.href = data.downloads.apk;
                } else if (heroBtn.dataset.heroMode === 'windows' && data.downloads.pc) {
                    heroBtn.href = data.downloads.pc;
                }
            }
        }
    } catch { }
}

/**
 * Hiển thị hướng dẫn hoặc kích hoạt Prompt cài đặt PWA
 */
function showPWAInstallGuide() {
    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

    if (isStandalone) {
        if (typeof showCyberModal === 'function') {
            showCyberModal({
                title: typeof t === 'function' ? t('install_app_title') : 'TẢI APP',
                message: typeof activeLang !== 'undefined' && activeLang === 'vi' ? "Bạn đã cài đặt và đang sử dụng phiên bản App!" : "You are already using the App version!",
                type: 'alert'
            });
        }
        return;
    }

    if (isIOS) {
        showCyberModal({
            title: typeof t === 'function' ? t('install_app_title') : 'TẢI APP',
            message: typeof t === 'function' ? t('install_ios_guide') : 'Để cài đặt trên iOS: Nhấn biểu tượng Chia sẻ (Share) trên Safari và chọn "Thêm vào Màn hình chính" (Add to Home Screen).',
            type: 'alert'
        });
    } else if (window.globalDeferredPrompt) {
        window.globalDeferredPrompt.prompt();
        window.globalDeferredPrompt.userChoice.then((choiceResult) => {
            if (choiceResult.outcome === 'accepted') {
                console.log('[PWA] User accepted install');
            }
            window.globalDeferredPrompt = null;
        });
    } else {
        showCyberModal({
            title: typeof t === 'function' ? t('install_app_title') : 'TẢI APP',
            message: typeof activeLang !== 'undefined' && activeLang === 'vi'
                ? "Để tải App: Nhấn vào biểu tượng Menu (3 chấm) trên trình duyệt và chọn 'Cài đặt ứng dụng' (Install App) hoặc 'Thêm vào màn hình chính'."
                : "To download App: Open browser menu and select 'Install App' or 'Add to Home Screen'.",
            type: 'alert'
        });
    }
}
window.showPWAInstallGuide = showPWAInstallGuide;

/**
 * Đăng ký Service Worker và kiểm tra cập nhật (DÀNH CHO WEB / PWA)
 */
/**
 * Trả về thông tin nền tảng hiện tại: pc | apk | pwa | web
 * Thứ tự ưu tiên chuẩn xác: Android APK -> PC Standalone -> PWA Standalone -> Web Browser
 */
function getRuntimePlatformInfo() {
    let runtime = '';
    if (typeof window !== 'undefined' && typeof window.getAppRuntimeType === 'function') {
        runtime = window.getAppRuntimeType();
    } else {
        const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
        const loc = (typeof window !== 'undefined' && window.location) ? window.location : {};
        const protocol = loc.protocol || '';
        const origin = loc.origin || '';
        const hostname = loc.hostname || '';
        const port = loc.port || '';
        const search = loc.search || '';
        const portNum = parseInt(port, 10);

        const hasCapNative = !!(
            typeof window !== 'undefined' && window.Capacitor && (
                (typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) ||
                (typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() === 'android')
            )
        );
        const isApk = !!(
            (typeof window !== 'undefined' && window.AndroidNativeApp === true) ||
            hasCapNative ||
            protocol === 'capacitor:' ||
            (origin === 'https://localhost' && !port && /Android/i.test(ua))
        );

        const isPcLoopback = (hostname === '127.0.0.1' && (
            (search && search.includes('app=standalone')) ||
            (!isNaN(portNum) && portNum >= 38281 && portNum <= 38290) ||
            (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('pc_standalone_app') === 'true')
        ));
        const isPc = !isApk && !!(
            (typeof window !== 'undefined' && (
                window.__TAURI__ ||
                window.__TAURI_INTERNALS__ ||
                window.__DESKTOP_APP__ ||
                (window.chrome && window.chrome.webview)
            )) ||
            protocol === 'tauri:' ||
            protocol === 'asset:' ||
            (search && search.includes('app=standalone')) ||
            isPcLoopback
        );

        const isPwaStandaloneWin = !isApk && !isPc && !!(
            (typeof window !== 'undefined' && window.matchMedia && (
                window.matchMedia('(display-mode: standalone)').matches ||
                window.matchMedia('(display-mode: window-controls-overlay)').matches
            )) ||
            (typeof window !== 'undefined' && window.navigator && window.navigator.standalone === true) ||
            (typeof document !== 'undefined' && document.referrer && document.referrer.includes('android-app://'))
        );

        runtime = isApk ? 'apk' : (isPc ? 'pc' : (isPwaStandaloneWin ? 'pwa' : 'web'));
    }

    if (runtime === 'apk') {
        return { key: 'apk', name: 'Android APK', isPC: false, isAndroid: true, isPackaged: true, isPWA: false, isWeb: false };
    }
    if (runtime === 'pc') {
        return { key: 'pc', name: 'PC Windows', isPC: true, isAndroid: false, isPackaged: true, isPWA: false, isWeb: false };
    }
    if (runtime === 'pwa') {
        return { key: 'pwa', name: 'PWA', isPC: false, isAndroid: false, isPackaged: false, isPWA: true, isWeb: false };
    }
    return { key: 'web', name: 'Web', isPC: false, isAndroid: false, isPackaged: false, isPWA: false, isWeb: true };
}
window.getRuntimePlatformInfo = getRuntimePlatformInfo;

function trPwa(key, fallback) {
    if (typeof t === 'function') {
        const val = t(key);
        if (val && val !== key) return val;
    }
    return fallback;
}

/**
 * Thực thi cập nhật trực tiếp trên Web / PWA:
 * Xóa cache tĩnh & động (giữ lại cache âm thanh), kích hoạt Service Worker chờ (nếu có) và tải lại trang.
 */
async function performWebUpdate(worker = null) {
    if (isPackagedNativeApp()) return;
    _allowSwReload = true;

    try {
        if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(
                keys
                    .filter(k => !k.startsWith('magic-hop-audio'))
                    .map(k => caches.delete(k))
            );
        }

        let targetWorker = worker || (swRegistration && swRegistration.waiting);
        if (!targetWorker && 'serviceWorker' in navigator) {
            const reg = swRegistration || await navigator.serviceWorker.getRegistration().catch(() => null);
            if (reg) {
                await reg.update().catch(() => {});
                targetWorker = reg.waiting;
                if (!targetWorker && reg.installing) {
                    await new Promise(resolve => {
                        const inst = reg.installing;
                        const timer = setTimeout(resolve, 2500);
                        inst.addEventListener('statechange', () => {
                            if (inst.state === 'installed' || inst.state === 'redundant') {
                                clearTimeout(timer);
                                resolve();
                            }
                        });
                    });
                    targetWorker = reg.waiting;
                }
                if (!targetWorker) {
                    await reg.unregister().catch(() => {});
                }
            }
        }

        if (targetWorker) {
            const reloadFallback = setTimeout(() => {
                window.location.reload();
            }, 1500);
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.addEventListener('controllerchange', () => {
                    clearTimeout(reloadFallback);
                }, { once: true });
            }
            targetWorker.postMessage('skipWaiting');
            return;
        }
    } catch (err) {
        console.warn('[WebUpdate] Lỗi dọn cache khi cập nhật Web:', err);
    }

    window.location.reload();
}
window.performWebUpdate = performWebUpdate;

function runWebUpdateWithScene(worker = null) {
    if (typeof playEndSceneAndReload === 'function') {
        playEndSceneAndReload(() => {
            performWebUpdate(worker);
        });
    } else {
        performWebUpdate(worker);
    }
}

/**
 * Hiển thị hộp thoại thông báo có bản cập nhật mới.
 * - PC / APK (Packaged): chỉ hiện LATER + DOWNLOAD UPDATE
 * - Web / PWA: hiện LATER + WEB UPDATE + DOWNLOAD UPDATE
 */
function showAppUpdateModal({ remoteVersion = '', changelogText = '', downloadUrl = '', worker = null, isManual = false }) {
    if (!isManual && _hasPromptedUpdateThisLoad) return;
    _hasPromptedUpdateThisLoad = true;

    const platform = getRuntimePlatformInfo();
    const currentVersion = getCurrentAppVersion();
    const lang = typeof activeLang !== 'undefined' ? activeLang : 'vi';

    const title = trPwa(
        'title_new_update',
        lang === 'vi' ? '🎉 CÓ BẢN CẬP NHẬT MỚI!' : '🎉 NEW UPDATE AVAILABLE!'
    );

    let message;
    if (remoteVersion) {
        const defaultChangelog = lang === 'vi'
            ? 'Tối ưu hóa hiệu năng, cải tiến giao diện và sửa lỗi.'
            : 'Performance optimizations, UI improvements, and bug fixes.';
        const notes = changelogText || defaultChangelog;
        message = lang === 'vi'
            ? `Đã có phiên bản ${remoteVersion} dành cho ${platform.name} (Bản hiện tại: ${currentVersion}).\n\nNội dung mới:\n• ${notes}\n\nBạn có muốn tải bản cập nhật ngay bây giờ?`
            : `Version ${remoteVersion} is available for ${platform.name} (Current: ${currentVersion}).\n\nWhat's new:\n• ${notes}\n\nWould you like to download the update now?`;
    } else {
        message = trPwa(
            'msg_new_update',
            lang === 'vi'
                ? 'Đã có bản cập nhật mới! Bạn có muốn tải lại trang để áp dụng ngay không?'
                : 'A new version is available! Would you like to reload to apply it now?'
        );
    }

    const fallbackUrl = 'https://github.com/MeoNguOfficial/magic-hop-online/releases/latest';
    const targetUrl = downloadUrl || fallbackUrl;

    const extraButtons = [];
    // Nút WEB UPDATE chỉ hiển thị trên bản Web / PWA (không hiển thị trên PC / APK đóng gói)
    if (!platform.isPackaged) {
        extraButtons.push({
            text: trPwa('btn_web_update', lang === 'vi' ? 'CẬP NHẬT WEB' : 'WEB UPDATE'),
            className: 'flex-1 min-w-[110px] py-2 px-3 text-xs font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/70 hover:bg-cyan-500/30 rounded uppercase font-orbitron transition-all',
            onClick: () => runWebUpdateWithScene(worker || (swRegistration && swRegistration.waiting) || null)
        });
    }

    if (typeof showCyberModal === 'function') {
        showCyberModal({
            title,
            message,
            type: 'confirm',
            confirmText: trPwa('btn_download_update', lang === 'vi' ? 'TẢI CẬP NHẬT' : 'DOWNLOAD UPDATE'),
            cancelText: trPwa('btn_later', lang === 'vi' ? 'ĐỂ SAU' : 'LATER'),
            extraButtons,
            onConfirm: () => {
                if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser) {
                    window.Capacitor.Plugins.Browser.open({ url: targetUrl });
                } else {
                    window.open(targetUrl, '_blank');
                }
            }
        });
    }
}

/**
 * Đăng ký Service Worker và kiểm tra cập nhật thông minh theo nền tảng:
 * - PC / APK đóng gói: Bỏ qua SW (gỡ SW cũ nếu còn sót), chỉ kiểm tra bản phát hành từ xa.
 * - Web trình duyệt: Luôn chạy bản mới nhất trên web, KHÔNG tự bật popup làm phiền.
 * - PWA Standalone: Tự kiểm tra cập nhật mới (qua SW + version.json từ xa).
 */
function initPWAUpdateDetection() {
    applyPlatformUIAdjustments();
    const platform = getRuntimePlatformInfo();

    // 1. App đóng gói (PC Standalone hoặc Android APK): Không dùng Service Worker
    if (platform.isPackaged) {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.getRegistrations()
                .then(regs => regs.forEach(r => r.unregister()))
                .catch(() => {});
        }
        console.log('[App] PWA Service Worker skipped for packaged app. Using native update checker.');
        initNativeAppAutoUpdate();
        return;
    }

    if (!('serviceWorker' in navigator)) {
        if (platform.isPWA) initNativeAppAutoUpdate();
        return;
    }

    navigator.serviceWorker.register('./sw.js').then(reg => {
        swRegistration = reg;

        // Bản trình duyệt web luôn là bản mới nhất: chỉ dùng SW để cache tài nguyên mượt mà,
        // không tự động popup cập nhật hay tự reload giữa chừng trừ khi người dùng bấm WEB UPDATE.
        if (!platform.isPWA) {
            return;
        }

        const autoUpdate = JSON.parse(localStorage.getItem('swAutoUpdateEnabled')) !== false;
        if (!autoUpdate) return;

        if (reg.waiting) {
            promptUserToUpdate(reg.waiting, false);
        }

        reg.addEventListener('updatefound', () => {
            const newWorker = reg.installing;
            if (!newWorker) return;
            newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                    promptUserToUpdate(newWorker, isManualUpdateCheck);
                }
            });
        });
    }).catch(err => {
        console.warn('[PWA] Service Worker registration failed:', err);
    });

    // Kiểm tra thêm version.json cho PWA Standalone (phòng trường hợp SW chưa cập nhật kịp)
    if (platform.isPWA) {
        initNativeAppAutoUpdate();
    }

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (refreshing || !_allowSwReload) return;
        refreshing = true;
        window.location.reload();
    });
}

/**
 * Tự động kiểm tra bản cập nhật mới trong nền khi khởi động app (PC / APK / PWA)
 */
function initNativeAppAutoUpdate() {
    const autoUpdate = JSON.parse(localStorage.getItem('swAutoUpdateEnabled')) !== false;
    if (!autoUpdate) return;

    // Chờ 3.5 giây sau khi game đã khởi động để không ảnh hưởng đến FPS lúc tải
    setTimeout(() => {
        checkNativeAppUpdate(false);
    }, 3500);
}

/**
 * Kiểm tra cập nhật qua version.json từ xa (dùng cho PC Standalone, Android APK, PWA và check thủ công)
 */
async function checkNativeAppUpdate(isManual = true) {
    const platform = getRuntimePlatformInfo();
    const currentVersion = getCurrentAppVersion();
    const lang = typeof activeLang !== 'undefined' ? activeLang : 'vi';

    if (isManual && typeof showCyberModal === 'function') {
        showCyberModal({
            title: trPwa('install_app_title', lang === 'vi' ? 'CẬP NHẬT ỨNG DỤNG' : 'APP UPDATE'),
            message: trPwa(
                'msg_checking_update',
                lang === 'vi' ? 'Đang kết nối máy chủ kiểm tra bản cập nhật...' : 'Connecting to server to check for updates...'
            ),
            type: 'alert'
        });
    }

    try {
        const data = await fetchRemoteVersionData();
        const remoteVersion = data.version || currentVersion;
        const isNewer = compareSemVer(remoteVersion, currentVersion) > 0;
        const waitingWorker = (!platform.isPackaged && swRegistration && swRegistration.waiting) ? swRegistration.waiting : null;

        if (isNewer) {
            const changelogText = (data.changelog && (data.changelog[lang] || data.changelog.vi || data.changelog.en)) || '';
            const downloadUrl = platform.isPC
                ? (data.downloads?.pc || 'https://github.com/MeoNguOfficial/magic-hop-online/releases/latest')
                : (platform.isAndroid
                    ? (data.downloads?.apk || 'https://github.com/MeoNguOfficial/magic-hop-online/releases/latest')
                    : (data.downloads?.pc || data.downloads?.apk || 'https://github.com/MeoNguOfficial/magic-hop-online/releases/latest'));

            showAppUpdateModal({
                remoteVersion,
                changelogText,
                downloadUrl,
                worker: waitingWorker,
                isManual
            });
            return;
        }

        // Nếu đang ở bản mới nhất trên Web/PWA nhưng còn SW waiting tồn đọng -> kích hoạt âm thầm (không reload ngang) để lần sau không báo nữa
        if (waitingWorker && !_allowSwReload) {
            try { waitingWorker.postMessage('skipWaiting'); } catch (e) {}
        }

        if (isManual && typeof showCyberModal === 'function') {
            if (platform.isWeb) {
                const webMsg = trPwa(
                    'msg_web_always_latest',
                    lang === 'vi'
                        ? `Phiên bản Web trên trình duyệt luôn là bản mới nhất (v${currentVersion}).`
                        : `Browser Web always runs the latest live version (v${currentVersion}).`
                ).replace('{version}', currentVersion);

                showCyberModal({
                    title: trPwa('install_app_title', lang === 'vi' ? 'CẬP NHẬT ỨNG DỤNG' : 'APP UPDATE'),
                    message: webMsg,
                    type: 'alert',
                    extraButtons: [{
                        text: trPwa('btn_web_update', lang === 'vi' ? 'CẬP NHẬT WEB' : 'WEB UPDATE'),
                        className: 'flex-1 min-w-[110px] py-2 px-3 text-xs font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/70 hover:bg-cyan-500/30 rounded uppercase font-orbitron transition-all',
                        onClick: () => runWebUpdateWithScene(waitingWorker)
                    }]
                });
            } else {
                const upToDateMsg = trPwa(
                    'msg_app_up_to_date',
                    lang === 'vi'
                        ? `Ứng dụng ${platform.name} của bạn đang ở phiên bản mới nhất (v${currentVersion}).`
                        : `Your ${platform.name} app is already up to date (v${currentVersion}).`
                ).replace('{platform}', platform.name).replace('{version}', currentVersion);

                showCyberModal({
                    title: trPwa('install_app_title', lang === 'vi' ? 'CẬP NHẬT ỨNG DỤNG' : 'APP UPDATE'),
                    message: upToDateMsg,
                    type: 'alert'
                });
            }
        }
    } catch (err) {
        if (isManual && typeof showCyberModal === 'function') {
            if (platform.isWeb) {
                const webMsg = trPwa(
                    'msg_web_always_latest',
                    lang === 'vi'
                        ? `Phiên bản Web trên trình duyệt luôn là bản mới nhất (v${currentVersion}).`
                        : `Browser Web always runs the latest live version (v${currentVersion}).`
                ).replace('{version}', currentVersion);

                showCyberModal({
                    title: trPwa('install_app_title', lang === 'vi' ? 'CẬP NHẬT ỨNG DỤNG' : 'APP UPDATE'),
                    message: webMsg,
                    type: 'alert',
                    extraButtons: [{
                        text: trPwa('btn_web_update', lang === 'vi' ? 'CẬP NHẬT WEB' : 'WEB UPDATE'),
                        className: 'flex-1 min-w-[110px] py-2 px-3 text-xs font-bold text-cyan-300 bg-cyan-500/15 border border-cyan-400/70 hover:bg-cyan-500/30 rounded uppercase font-orbitron transition-all',
                        onClick: () => runWebUpdateWithScene(null)
                    }]
                });
            } else {
                showCyberModal({
                    title: trPwa('install_app_title', lang === 'vi' ? 'CẬP NHẬT ỨNG DỤNG' : 'APP UPDATE'),
                    message: trPwa(
                        'msg_update_connect_error',
                        lang === 'vi'
                            ? 'Không thể kết nối máy chủ cập nhật. Vui lòng kiểm tra lại kết nối mạng.'
                            : 'Failed to connect to update server. Please check your internet connection.'
                    ),
                    type: 'alert'
                });
            }
        }
    }
}
window.checkNativeAppUpdate = checkNativeAppUpdate;

/**
 * Kiểm tra cập nhật App thủ công (Phân luồng thông minh giữa Native App, PWA Standalone và Web Trình duyệt)
 */
async function manualCheckForUpdate() {
    const platform = getRuntimePlatformInfo();
    isManualUpdateCheck = true;

    // 1. App đóng gói (PC / APK): kiểm tra trực tiếp version.json từ xa
    if (platform.isPackaged) {
        return await checkNativeAppUpdate(true);
    }

    // 2. Web trình duyệt thông thường: luôn bản mới nhất (kiểm tra đồng bộ tab hiện tại với bản live)
    if (platform.isWeb) {
        if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
            if (reg) {
                swRegistration = reg;
                await reg.update().catch(() => {});
            }
        }
        return await checkNativeAppUpdate(true);
    }

    // 3. PWA Standalone: vừa update Service Worker vừa kiểm tra version.json từ xa
    if ('serviceWorker' in navigator) {
        const currentReg = await navigator.serviceWorker.getRegistration().catch(() => null);
        if (currentReg) {
            swRegistration = currentReg;
            if (currentReg.waiting) {
                await promptUserToUpdate(currentReg.waiting, true);
                return;
            }
            await currentReg.update().catch(() => {});
            if (currentReg.waiting) {
                await promptUserToUpdate(currentReg.waiting, true);
                return;
            }
        }
    }

    return await checkNativeAppUpdate(true);
}
window.manualCheckForUpdate = manualCheckForUpdate;

/**
 * Xử lý thông báo cập nhật từ Service Worker trên PWA (có đối chiếu version.json để không báo lặp bản cũ)
 */
async function promptUserToUpdate(worker, isManual = false) {
    const platform = getRuntimePlatformInfo();
    if (platform.isPackaged) return;

    // Trình duyệt web luôn là bản mới nhất, không tự popup thông báo SW nền
    if (platform.isWeb && !isManual) return;

    const autoUpdate = JSON.parse(localStorage.getItem('swAutoUpdateEnabled')) !== false;
    if (!isManual && !autoUpdate) return;

    const currentVersion = getCurrentAppVersion();
    const lang = typeof activeLang !== 'undefined' ? activeLang : 'vi';

    try {
        const data = await fetchRemoteVersionData();
        const remoteVersion = data.version || currentVersion;
        if (compareSemVer(remoteVersion, currentVersion) > 0) {
            const changelogText = (data.changelog && (data.changelog[lang] || data.changelog.vi || data.changelog.en)) || '';
            const downloadUrl = data.downloads?.pc || data.downloads?.apk || 'https://github.com/MeoNguOfficial/magic-hop-online/releases/latest';
            showAppUpdateModal({
                remoteVersion,
                changelogText,
                downloadUrl,
                worker,
                isManual
            });
            return;
        }

        // Nếu đã ở đúng phiên bản mới nhất trên remote mà vẫn có worker cũ đang waiting: âm thầm đẩy lên active (không reload)
        if (!isManual) {
            try { worker.postMessage('skipWaiting'); } catch (e) {}
            return;
        }
    } catch (err) {
        // Khi ngoại tuyến mà PWA có worker đang chờ -> vẫn cho phép người dùng chọn Web Update
    }

    showAppUpdateModal({
        worker,
        isManual
    });
}

// Khởi tạo các sự kiện modal tải ứng dụng
function initPwaInstallerUI() {
    applyPlatformUIAdjustments();

    const closeBtn = document.getElementById('close-download-app-modal');
    if (closeBtn) {
        closeBtn.onclick = closeDownloadAppModal;
    }

    const pwaBtn = document.getElementById('download-opt-pwa');
    if (pwaBtn) {
        pwaBtn.onclick = handlePWAAction;
    }

    const modal = document.getElementById('download-app-modal');
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeDownloadAppModal();
            }
        });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPwaInstallerUI);
} else {
    initPwaInstallerUI();
}

window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const modal = document.getElementById('download-app-modal');
        if (modal && modal.style.display !== 'none' && !modal.classList.contains('hidden')) {
            closeDownloadAppModal();
        }
    }
});

// Lắng nghe sự kiện cài đặt PWA thành công từ trình duyệt
window.addEventListener('appinstalled', () => {
    try {
        localStorage.setItem('pwa_installed', 'true');
    } catch (e) {}
    if (typeof checkPWAInstallationStatus === 'function') {
        checkPWAInstallationStatus();
    }
});

// Khởi chạy khi tải trang
window.addEventListener('load', initPWAUpdateDetection);

// Lắng nghe sự kiện click nút Tải App trên toàn hệ thống
document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest && e.target.closest('#install-app-btn');
    if (btn) {
        e.preventDefault();
        e.stopPropagation();
        if (typeof showDownloadAppModal === 'function') {
            showDownloadAppModal();
        } else if (typeof showPWAInstallGuide === 'function') {
            showPWAInstallGuide();
        }
    }
}, true);
