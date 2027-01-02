// ============================================================
//  sw.js — Service Worker (PWA)
//  Chức năng: Pre-load thư viện cốt lõi. Tải động Extensions.
//  Chiến lược: Network-First (Ưu tiên mạng, dự phòng Cache)
// ============================================================

const STATIC_CACHE = 'magic-hop-static-v1.1.2';
const DYNAMIC_CACHE = 'magic-hop-dynamic-v1.1.2';

// Pre-load toàn bộ các file hệ thống cốt lõi & JS
const CORE_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './favicon.ico',
    './apple-touch-icon.png',
    './icons/icon-192x192.png',
    './icons/icon-512x512.png',
    './icons/icon-maskable-192x192.png',
    './icons/icon-maskable-512x512.png',
    './icons/apple-touch-icon.png',
    './icons/favicon-32x32.png',
    './icons/favicon-16x16.png',
    './css/tailwind.min.css',
    './css/style.css',
    './css/last-chance.css',
    './js/libs/anime.min.js',
    './js/libs/three.module.js',
    './js/libs/disable-devtool.min.js',
    './warning.html',
    './js/ui/warning-alert.js',
    './js/core/config.js',
    './js/core/beatmap-format.js',
    './js/core/ui-animations.js',
    './js/core/app-main.js',
    './js/audio/playlist.js',
    './js/services/cacheManager.js',
    './js/services/api.js',
    './js/core/i18n.js',
    './language/vi.json',
    './language/en.json',
    './language/fr.json',
    './language/zh-CN.json',
    './language/zh-TW.json',
    './language/ko.json',
    './language/ja.json',
    './language/es.json',
    './language/pt.json',
    './language/ru.json',
    './language/de.json',
    './language/id.json',
    './language/th.json',
    './language/hi.json',
    './language/ar.json',
    './language/it.json',
    './language/tr.json',
    './language/pl.json',
    './language/nl.json',
    './language/ms.json',
    './js/core/global.js',
    './js/core/global_function.js',
    './js/core/variables.js',
    './js/core/score_management.js',
    './js/ui/settings.js',
    './js/ui/keybinds.js',
    './js/services/storage-manager.js',
    './js/audio/audio-manager.js',
    './js/services/copyright_check.js',
    './js/game/blocks/dash-blocks.js',
    './js/game/blocks/normal-blocks.js',
    './js/game/blocks/moving-blocks.js',
    './js/ui/personalize.js',
    './resources/city/city-bg.js',
    './resources/rice/rice-responsive/rice-data.js',
    './resources/rice/rice-responsive/rice-bg.js',
    './resources/events/event-bg.js',
    './resources/japan-and-mountain-scenes/scene-bg.js',
    './resources/events/assets/tet/banh-chung.png',
    './resources/events/assets/tet/banh-tet.png',
    './resources/events/assets/tet/bao-li-xi.png',
    './resources/events/assets/tet/cay-dao.png',
    './resources/events/assets/tet/cay-mai.png',
    './resources/events/assets/tet/cay-neu.png',
    './resources/events/assets/tet/den-long.png',
    './resources/events/assets/tet/dua-hau.png',
    './resources/events/assets/tet/luy-tre.png',
    './resources/events/assets/tet/phao.png',
    './resources/events/assets/valentine/bong-bay-tim.png',
    './resources/events/assets/valentine/bui-hoa-hong.png',
    './resources/events/assets/valentine/cay-tim.png',
    './resources/events/assets/valentine/hop-qua.png',
    './resources/events/assets/halloween/bi-ngo.png',
    './resources/events/assets/halloween/bia-mo.png',
    './resources/events/assets/halloween/cay-kho.png',
    './resources/events/assets/halloween/con-doi.png',
    './resources/events/assets/halloween/con-ma.png',
    './resources/city/assets/ngay/nha-cao.png',
    './resources/city/assets/ngay/nha-vua.png',
    './resources/city/assets/ngay/nha-thap.png',
    './resources/city/assets/ngay/cua-hang.png',
    './resources/city/assets/ngay/den-duong.png',
    './resources/city/assets/ngay/cay.png',
    './resources/city/assets/ngay/bui-cay.png',
    './resources/city/assets/ngay/o-to.png',
    './resources/city/assets/dem/nha-cao.png',
    './resources/city/assets/dem/nha-vua.png',
    './resources/city/assets/dem/nha-thap.png',
    './resources/city/assets/dem/cua-hang.png',
    './resources/city/assets/dem/den-duong.png',
    './resources/city/assets/dem/cay.png',
    './resources/city/assets/dem/bui-cay.png',
    './resources/city/assets/dem/o-to.png',
    './resources/rice/rice-responsive/assets/lua-xanh-clouds.webp',
    './resources/rice/rice-responsive/assets/lua-xanh-land.webp',
    './resources/rice/rice-responsive/assets/lua-xanh-sun.webp',
    './resources/rice/rice-responsive/assets/lua-chin-clouds.webp',
    './resources/rice/rice-responsive/assets/lua-chin-land.webp',
    './resources/rice/rice-assets/he-lua-xanh-bui-to.png',
    './resources/rice/rice-assets/he-lua-xanh-bui-nho.png',
    './resources/rice/rice-assets/thu-lua-chin-bui-to.png',
    './resources/rice/rice-assets/thu-lua-chin-bui-nho.png',
    './resources/rice/rice-assets/bu-nhin.png',
    './resources/rice/rice-assets/dong-rom.png',
    './resources/japan-and-mountain-scenes/assets/nhat-ban/cay-anh-dao.png',
    './resources/japan-and-mountain-scenes/assets/nhat-ban/co-ca-chep.png',
    './resources/japan-and-mountain-scenes/assets/nhat-ban/cong-torii.png',
    './resources/japan-and-mountain-scenes/assets/nhat-ban/den-da.png',
    './resources/japan-and-mountain-scenes/assets/nhat-ban/thap-chua.png',
    './resources/japan-and-mountain-scenes/assets/doi-nui/cay-thong.png',
    './resources/japan-and-mountain-scenes/assets/doi-nui/co-hoa.png',
    './resources/japan-and-mountain-scenes/assets/doi-nui/leu-trai.png',
    './resources/japan-and-mountain-scenes/assets/doi-nui/nha-go.png',
    './resources/japan-and-mountain-scenes/assets/doi-nui/tang-da.png',
    './js/engine/game-effects.js',
    './js/engine/game-camera.js',
    './js/engine/antialiasing.js',
    './js/engine/adaptive-performance.js',
    './js/engine/fps-graph.js',
    './js/engine/game.js',
    './js/game/assists/autoplay.js',
    './js/game/assists/bot-assist.js',
    './js/game/assist/last-chance.js',
    './js/services/ad-transition.js',
    './resources/last-chance-ad.png',
    './resources/last-chance-ad-2.webp',
    './resources/last-chance-ad-3.webp',
    './js/audio/music-player.js',
    './js/ui/song-selector.js',
    './js/game/blocks/fake-blocks.js',
    './js/game/modes/easy-mode.js',
    './js/game/modes/hard-mode.js',
    './js/game/modes/asian-mode.js',
    './js/game/modes/hp-drain.js',
    './js/game/modes/rhythm-session.js',
    './js/game/modes/rhythm-ui.js',
    './js/game/modes/beat-shooter.js',
    './js/game/modes/beat-piano.js',
    './js/ui/account.js',
    './js/ui/player-data.js',
    './js/ui/chat.js',
    './js/core/pwa-installer.js',
    './terms.html',
    './license.html',
    './js/core/mobile-app.js',
    './js/core/desktop-app.js',
    './version.json',
    './js/ui/tos-warning.js',
    './js/ui/alert.js',
    'https://flagcdn.io/flags/4x3/vn.svg',
    'https://flagcdn.io/flags/4x3/us.svg',
    'https://flagcdn.io/flags/4x3/fr.svg',
    'https://flagcdn.io/flags/4x3/cn.svg',
    'https://flagcdn.io/flags/4x3/tw.svg',
    'https://flagcdn.io/flags/4x3/kr.svg',
    'https://flagcdn.io/flags/4x3/jp.svg',
    'https://flagcdn.io/flags/4x3/es.svg',
    'https://flagcdn.io/flags/4x3/pt.svg',
    'https://flagcdn.io/flags/4x3/ru.svg'
];

// Thay đoạn cache.addAll(...) hoặc cache.add(...) trong sự kiện install:
self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(STATIC_CACHE).then(async cache => {
            console.log('[ServiceWorker] Pre-load assets...');
            
            return Promise.allSettled(
                CORE_ASSETS.map(async url => {
                    try {
                        // Nếu là link CDN bên ngoài, dùng mode no-cors; file nội bộ ép bỏ qua HTTP cache để không đóng băng bản cũ
                        const isExternal = url.startsWith('http') && !url.includes(location.hostname);
                        const request = isExternal ? new Request(url, { mode: 'no-cors' }) : new Request(url, { cache: 'reload' });
                        
                        const response = await fetch(request);
                        await cache.put(url, response);
                    } catch (err) {
                        console.warn('[ServiceWorker] Lỗi cache:', url, err);
                    }
                })
            );
        })
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(keys => {
            return Promise.all(
                keys.map(key => {
                    if (key !== STATIC_CACHE && key !== DYNAMIC_CACHE && !key.startsWith('magic-hop-audio')) {
                        return caches.delete(key);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);

    // Bỏ qua các request không thuộc HTTP/HTTPS
    if (event.request.method !== 'GET' || !url.protocol.startsWith('http')) return;

    // Bỏ qua file âm thanh
    if (url.pathname.match(/\.(mp3|m4a|wav|ogg)$/i)) return;

    // Tách riêng luồng Admin Panel & Beat Editor: không precache hay giữ trong DYNAMIC_CACHE của game
    if (url.pathname.startsWith('/admin') || url.pathname.startsWith('/beat-editor')) return;

    // Không bao giờ cache version.json để tránh thông báo sai phiên bản sau khi đã cập nhật
    if (url.pathname.endsWith('/version.json')) {
        event.respondWith(fetch(event.request, { cache: 'no-store' }));
        return;
    }

    event.respondWith(
        fetch(event.request)
            .then(networkResponse => {
                // Kiểm tra response hợp lệ trước khi cache
                if (networkResponse && (networkResponse.status === 200 || networkResponse.type === 'opaque')) {
                    const responseToCache = networkResponse.clone();
                    
                    // Thêm .catch() ở đây để triệt tiêu lỗi Uncaught (in promise) khi cache.put thất bại
                    caches.open(DYNAMIC_CACHE)
                        .then(cache => cache.put(event.request, responseToCache))
                        .catch(err => console.warn('[ServiceWorker] Lỗi lưu DYNAMIC_CACHE:', err));
                }
                return networkResponse;
            })
            .catch(async () => {
                // Khi mất mạng/Fetch thất bại -> Lấy từ Cache (khớp cả URL có ?v= cache-buster)
                const cachedResponse = (await caches.match(event.request)) || (await caches.match(event.request, { ignoreSearch: true }));
                if (cachedResponse) return cachedResponse;

                // Nếu trong Cache cũng không có -> Trả về lỗi 503 thay vì ném (throw) lỗi ra Console
                return new Response('Ngoại tuyến: Tài nguyên chưa có trong Cache', {
                    status: 503,
                    statusText: 'Service Unavailable',
                    headers: new Headers({ 'Content-Type': 'text/plain; charset=utf-8' })
                });
            })
    );
});

self.addEventListener('message', (event) => {
    if (event.data === 'skipWaiting') {
        self.skipWaiting();
    }
});