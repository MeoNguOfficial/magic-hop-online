// ============================================================
// app-main.js — Security Gateway & Anti-Cheat bởi MeoTN Gaming
// ============================================================

(function() {
    // --- BƯỚC 1: XÁC MINH TÀI KHOẢN ADMIN (CRASH-PROOF & ĐA NGUỒN) ---
    function checkUserIsAdmin(u) {
        if (!u || typeof u !== 'object') return false;
        return !!(
            u.role === 'admin' ||
            u.is_admin === 1 ||
            u.is_admin === true ||
            u.is_admin === '1' ||
            u.id === 1 ||
            u.id === '1' ||
            u.username === 'admin' ||
            (typeof u.email === 'string' && u.email.toLowerCase() === 'admin@gmail.com')
        );
    }

    function isUserAdmin() {
        try {
            if (typeof window.isCurrentUserAdmin === 'function') {
                if (window.isCurrentUserAdmin()) return true;
            }
            if (typeof window.getAuthUser === 'function') {
                const u = window.getAuthUser();
                if (checkUserIsAdmin(u)) return true;
            }
            const rawUser = localStorage.getItem('auth_user');
            if (rawUser) {
                // 1. Thử parse trực tiếp JSON
                let user = null;
                try {
                    user = JSON.parse(rawUser);
                } catch (e) {}

                // 2. Thử giải mã Base64 + URL decode
                if (!user) {
                    try {
                        let decoded = atob(rawUser);
                        if (decoded.includes('%')) decoded = decodeURIComponent(decoded);
                        user = JSON.parse(decoded);
                    } catch (e) {}
                }

                // 3. Thử giải mã XOR cipher MEO_ của game
                if (!user && rawUser.startsWith('MEO_')) {
                    try {
                        let cleanRaw = rawUser.substring(4);
                        let decodedBase64 = atob(cleanRaw);
                        const xorKey = "MeoTNCyberHop2024";
                        let unxored = '';
                        for (let i = 0; i < decodedBase64.length; i++) {
                            unxored += String.fromCharCode(decodedBase64.charCodeAt(i) ^ xorKey.charCodeAt(i % xorKey.length));
                        }
                        if (unxored.includes('%')) unxored = decodeURIComponent(unxored);
                        user = JSON.parse(unxored);
                    } catch (e) {}
                }

                if (checkUserIsAdmin(user)) return true;
            }
        } catch (e) {}
        return false;
    }
    window.isUserAdmin = isUserAdmin;

    function isConsoleAllowed() {
        // QUY TẮC BẮT BUỘC: Tất cả console log CHỈ CÓ THỂ nhìn thấy khi đăng nhập bằng account Admin
        return isUserAdmin() === true;
    }
    window.isConsoleAllowed = isConsoleAllowed;

    // --- BƯỚC 2: KHÓA TOÀN BỘ CÁC PHƯƠNG THỨC CONSOLE (CHỈ ADMIN MỚI THẤY) ---
    const consoleMethods = [
        'log', 'info', 'warn', 'error', 'debug', 'trace',
        'dir', 'dirxml', 'table', 'group', 'groupCollapsed', 'groupEnd',
        'count', 'countReset', 'assert', 'time', 'timeLog', 'timeEnd'
    ];

    const originalConsole = {};
    window.__originalConsole = originalConsole;

    consoleMethods.forEach(method => {
        if (typeof console[method] === 'function') {
            originalConsole[method] = console[method].bind(console);
            console[method] = function(...args) {
                if (isConsoleAllowed()) {
                    // Lọc bỏ cảnh báo giả lập từ thư viện disable-devtool nếu người dùng là Admin
                    if (args.length > 0 && typeof args[0] === 'string' && args[0].includes("You don't have permission to use DEVTOOL!")) {
                        return;
                    }
                    originalConsole[method](...args);
                }
            };
        }
    });

    // --- BƯỚC 3: KIỂM TRA DEV MODE & BYPASS ---
    const urlParams = new URLSearchParams(window.location.search);
    const isBypass = urlParams.get('devmode') === 'true'; 

    const now = new Date().getTime();
    let isPersistedBypass = false;

    const savedExp = window.localStorage.getItem('MeoTNDevModeExp');
    if (savedExp) {
        try {
            let decoded = savedExp;
            try { decoded = decodeURIComponent(atob(savedExp)); } catch(e) {}
            const expTime = parseInt(decoded, 10);
            if (!isNaN(expTime) && now < expTime) {
                isPersistedBypass = true;
            } else {
                window.localStorage.removeItem('MeoTNDevModeExp');
            }
        } catch(e) {}
    }

    let devModeAllowed = isBypass || isPersistedBypass;

    function isAllowedBypass() {
        return isUserAdmin() === true || devModeAllowed === true;
    }
    try {
        Object.defineProperty(window, 'isAllowedBypass', {
            value: isAllowedBypass,
            writable: false,
            configurable: false
        });
    } catch (e) {
        window.isAllowedBypass = isAllowedBypass;
    }

    // --- BƯỚC 3.5: CƠ CHẾ ANTI-XSS & SANITIZE TOÀN CỤC (MEOTN SECURITY) ---
    const HTML_ESCAPE_MAP = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
        '`': '&#96;'
    };
    const REG_ESCAPE_HTML = /[&<>"'`]/g;
    const REG_DANGEROUS_URI = /^\s*(javascript|vbscript|data\s*:\s*text\/html|data\s*:\s*application\/xhtml)/i;
    const REG_XSS_PAYLOAD = /(<\s*script|javascript\s*:|vbscript\s*:|on\w+\s*=|document\.cookie|auth_token|atob\s*\()/i;
    const UNSAFE_TAGS = new Set(['SCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'APPLET', 'BASE', 'META', 'LINK', 'FORM']);

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str).replace(REG_ESCAPE_HTML, (ch) => HTML_ESCAPE_MAP[ch]);
    }

    function sanitizeUrl(url, fallback = '#') {
        if (url === null || url === undefined) return fallback;
        const raw = String(url).trim();
        if (!raw) return fallback;
        if (REG_DANGEROUS_URI.test(raw)) return fallback;
        return raw;
    }

    function isSafeUrl(url) {
        if (url === null || url === undefined) return false;
        const raw = String(url).trim();
        if (!raw) return false;
        return !REG_DANGEROUS_URI.test(raw);
    }

    function sanitizeHtml(dirtyHtml) {
        if (dirtyHtml === null || dirtyHtml === undefined) return '';
        const input = String(dirtyHtml);
        if (typeof DOMParser === 'undefined') {
            return escapeHtml(input);
        }
        try {
            const parser = new DOMParser();
            const doc = parser.parseFromString(input, 'text/html');
            const body = doc.body;
            if (!body) return '';

            const nodes = body.querySelectorAll('*');
            for (let i = 0; i < nodes.length; i++) {
                const el = nodes[i];
                if (UNSAFE_TAGS.has(el.tagName)) {
                    el.remove();
                    continue;
                }
                const attrs = Array.from(el.attributes);
                for (let j = 0; j < attrs.length; j++) {
                    const attrName = attrs[j].name.toLowerCase();
                    const attrVal = attrs[j].value || '';
                    // Loại bỏ mọi inline event handler (onerror, onload, onclick...)
                    if (attrName.startsWith('on')) {
                        el.removeAttribute(attrs[j].name);
                        continue;
                    }
                    // Chặn URI nguy hiểm trong href / src / action / xlink:href
                    if (attrName === 'href' || attrName === 'src' || attrName === 'action' || attrName === 'xlink:href' || attrName === 'formaction') {
                        if (REG_DANGEROUS_URI.test(attrVal)) {
                            el.removeAttribute(attrs[j].name);
                        }
                    }
                    // Chặn CSS expression / url(javascript:...)
                    if (attrName === 'style' && /expression\s*\(|javascript\s*:|vbscript\s*:/i.test(attrVal)) {
                        el.removeAttribute(attrs[j].name);
                    }
                }
            }
            return body.innerHTML;
        } catch (e) {
            return escapeHtml(input);
        }
    }

    // Kiểm tra và làm sạch sớm URL query/hash nếu phát hiện dấu hiệu XSS injection
    try {
        const checkUrlPart = (window.location.search || '') + (window.location.hash || '');
        let decodedPart = checkUrlPart;
        try { decodedPart = decodeURIComponent(checkUrlPart); } catch (e) {}
        if (decodedPart && REG_XSS_PAYLOAD.test(decodedPart) && !isAllowedBypass()) {
            if (window.history && typeof window.history.replaceState === 'function') {
                window.history.replaceState(null, document.title, window.location.pathname);
            }
        }
    } catch (e) {}

    // Đóng băng namespace bảo mật & khóa các hàm sanitize để chống ghi đè bằng JS độc hại
    const MeoTNSecurity = Object.freeze({
        escapeHtml,
        sanitizeUrl,
        sanitizeHtml,
        isSafeUrl,
        isXssSuspicious: (value) => REG_XSS_PAYLOAD.test(String(value || '')),
        version: '1.0'
    });
    try {
        Object.defineProperty(window, 'MeoTNSecurity', { value: MeoTNSecurity, writable: false, configurable: false });
        Object.defineProperty(window, 'escapeHtml', { value: escapeHtml, writable: false, configurable: false });
        Object.defineProperty(window, 'sanitizeUrl', { value: sanitizeUrl, writable: false, configurable: false });
        Object.defineProperty(window, 'sanitizeHtml', { value: sanitizeHtml, writable: false, configurable: false });
    } catch (e) {
        window.MeoTNSecurity = MeoTNSecurity;
        window.escapeHtml = escapeHtml;
        window.sanitizeUrl = sanitizeUrl;
        window.sanitizeHtml = sanitizeHtml;
    }

    // --- BƯỚC 3.6: SNAPSHOT NATIVE API & CHỐNG CAN THIỆP MÃ JS (ANTI-TAMPER) ---
    const nativeRefs = {
        disableDevtool: (typeof window.DisableDevtool === 'function') ? window.DisableDevtool : null,
        setTimeoutRef: window.setTimeout,
        fetchRef: (typeof window.fetch === 'function') ? window.fetch : null
    };

    // --- BƯỚC 4: HÀM ĐIỀU HƯỚNG CẢNH BÁO (REPLACE AN TOÀN) ---
    let isRedirecting = false;
    function triggerWarningRedirect() {
        if (isAllowedBypass() || isRedirecting) return;
        isRedirecting = true;
        try {
            window.location.replace('warning.html');
        } catch (e) {
            window.location.href = 'warning.html';
        }
    }

    // --- BƯỚC 5: TÍCH HỢP DISABLE-DEVTOOL (LOCAL & FULL DETECTORS) ---
    function setupDisableDevtool() {
        if (typeof window.DisableDevtool === 'function') {
            try {
                // Nếu đã là Admin hoặc bật DevMode, lập tức đình chỉ và KHÔNG khởi chạy detector
                if (isAllowedBypass()) {
                    window.DisableDevtool.isSuspend = true;
                    return true;
                }

                if (!window.DisableDevtool.isRunning) {
                    window.DisableDevtool({
                        url: 'warning.html',
                        timeOutUrl: 'warning.html',
                        tkName: 'devmode',
                        clearLog: false,
                        disableMenu: false,
                        disableSelect: false,
                        disableCopy: false,
                        disableCut: false,
                        disablePaste: false,
                        seo: true,
                        ignore: isAllowedBypass,
                        detectors: [0, 1, 2, 3, 4, 5, 6, 7],
                        ondevtoolopen: (type, next) => {
                            if (isAllowedBypass()) return;
                            triggerWarningRedirect();
                        }
                    });
                }
                window.DisableDevtool.isSuspend = isAllowedBypass();
                return true;
            } catch (e) {}
        }
        return false;
    }

    if (!setupDisableDevtool()) {
        window.addEventListener('DOMContentLoaded', setupDisableDevtool);
        window.addEventListener('load', setupDisableDevtool);
    }

    // --- BƯỚC 6: NATIVE MULTI-LAYER ANTI-DEV ENGINE (ĐA TẦNG PHÁT HIỆN) ---
    let nativeInterval = null;
    let trapElement = null;

    // Phát hiện môi trường Desktop App độc lập (chỉ PC EXE/Tauri/WebView2 — KHÔNG gộp PWA/APK)
    const runtimeType = (typeof window.getAppRuntimeType === 'function')
        ? window.getAppRuntimeType()
        : ((
            window.__TAURI__ ||
            window.__TAURI_INTERNALS__ ||
            (window.chrome && window.chrome.webview) ||
            window.__DESKTOP_APP__ ||
            window.location.protocol === 'tauri:' ||
            window.location.protocol === 'asset:' ||
            window.location.search.indexOf('app=standalone') !== -1
        ) ? 'pc' : 'web');
    const isDesktopApp = (runtimeType === 'pc');
    const isStandaloneAppWindow = isDesktopApp || (runtimeType === 'pwa') || !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
    window.isDesktopApp = isDesktopApp;

    // Tầng 1: Window Size Difference (Phát hiện DevTools dạng Docked trên mọi trình duyệt)
    function checkSizeMismatch() {
        if (isAllowedBypass() || isStandaloneAppWindow) return false;
        const thresholdWidth = 160;
        const thresholdHeight = 200;
        const wDiff = window.outerWidth - window.innerWidth;
        const hDiff = window.outerHeight - window.innerHeight;
        return (wDiff > thresholdWidth || hDiff > thresholdHeight);
    }

    // Tầng 2: Debugger Timing Loop (Pre-compiled 1 lần duy nhất, triệt tiêu 100% rác bộ nhớ GC)
    const fnDebugger = (function() {}.constructor("debugger"));
    function checkDebuggerTiming() {
        if (isAllowedBypass()) return false;
        const t0 = performance.now();
        fnDebugger();
        return (performance.now() - t0 > 100);
    }

    // Tầng 3: Element Trap (Phát hiện khi mở tab Elements hoặc Console)
    function initTrapElement() {
        if (!trapElement) {
            trapElement = document.createElement('div');
            Object.defineProperty(trapElement, 'id', {
                get: function() {
                    if (!isAllowedBypass()) {
                        triggerWarningRedirect();
                    }
                    return 'anti-dev';
                }
            });
        }
    }

    // Tầng 4: Chặn phím tắt F12, Ctrl+Shift+I/J/C, Ctrl+U, Cmd+Option+I/J/C (Event-driven 0% CPU)
    function preventKeys(e) {
        if (isAllowedBypass()) return;
        const isF12 = (e.keyCode === 123);
        const isCtrlShift = e.ctrlKey && e.shiftKey && (e.keyCode === 73 || e.keyCode === 74 || e.keyCode === 67);
        const isCtrlU = e.ctrlKey && (e.keyCode === 85);
        const isMacCmdOpt = e.metaKey && e.altKey && (e.keyCode === 73 || e.keyCode === 74 || e.keyCode === 67 || e.keyCode === 85);

        if (isF12 || isCtrlShift || isCtrlU || isMacCmdOpt) {
            e.preventDefault();
            e.stopPropagation();
            triggerWarningRedirect();
            return false;
        }
    }

    function onWindowResize() {
        if (isAllowedBypass()) return;
        if (checkSizeMismatch()) {
            triggerWarningRedirect();
        }
    }

    // Tầng 5: MutationObserver Guard Siêu Tối Ưu (Target Scoping: Chỉ theo dõi head/body cấp 1, không soi subtree)
    let domObserverHead = null;
    let domObserverBody = null;
    const REG_DEBUG_TOOLS = /eruda|vconsole|chii|target\.js|weinre|devtools-remote|vorlon|firebug/i;

    function checkInjectedNode(node) {
        if (!node || node.nodeType !== 1) return; // Bỏ qua text/comment node ngay lập tức

        const tagName = node.tagName;

        // 1. Thẻ script được chèn vào DOM (từ bookmarklet, extension hoặc XSS)
        if (tagName === 'SCRIPT') {
            const src = node.getAttribute('src') || node.src || '';
            const text = node.textContent || '';
            const isDebugTool = REG_DEBUG_TOOLS.test(src) || (text.length < 500 && REG_DEBUG_TOOLS.test(text));
            const isUnsafeScriptSrc = REG_DANGEROUS_URI.test(src);
            if (isDebugTool || isUnsafeScriptSrc) {
                try {
                    node.type = 'javascript/blocked';
                    node.removeAttribute('src');
                    if (node.parentNode) node.parentNode.removeChild(node);
                    node.remove();
                } catch(e) {}
                triggerWarningRedirect();
                return;
            }
        }

        // 1b. Chặn các thẻ nhúng nguy hiểm (XSS injection) chèn trực tiếp vào head/body
        if (tagName === 'OBJECT' || tagName === 'EMBED' || tagName === 'APPLET' || tagName === 'BASE') {
            try {
                if (node.parentNode) node.parentNode.removeChild(node);
                node.remove();
            } catch(e) {}
            triggerWarningRedirect();
            return;
        }

        // 1c. Quét thuộc tính on* chứa payload nguy hiểm trên node root mới chèn
        if (node.attributes && node.attributes.length > 0) {
            for (let i = node.attributes.length - 1; i >= 0; i--) {
                const attr = node.attributes[i];
                const name = (attr.name || '').toLowerCase();
                const val = attr.value || '';
                if (name.startsWith('on') && REG_XSS_PAYLOAD.test(val)) {
                    try { node.removeAttribute(attr.name); } catch(e) {}
                    triggerWarningRedirect();
                    return;
                }
            }
        }

        // 2. Container giao diện debug (Eruda / vConsole chèn trực tiếp vào body)
        const id = node.id || '';
        const className = (typeof node.className === 'string') ? node.className : '';
        if (REG_DEBUG_TOOLS.test(id) || REG_DEBUG_TOOLS.test(className)) {
            try {
                if (node.parentNode) node.parentNode.removeChild(node);
                node.remove();
            } catch(e) {}
            triggerWarningRedirect();
        }
    }

    function initDomGuard() {
        if (typeof MutationObserver === 'undefined') return;

        const observerHandler = (mutations) => {
            if (isAllowedBypass()) return;
            for (let i = 0; i < mutations.length; i++) {
                const added = mutations[i].addedNodes;
                for (let j = 0; j < added.length; j++) {
                    checkInjectedNode(added[j]);
                }
            }
        };

        try {
            // Chỉ quan sát con trực tiếp của HEAD (thẻ script được chèn vào)
            if (document.head && !domObserverHead) {
                domObserverHead = new MutationObserver(observerHandler);
                domObserverHead.observe(document.head, { childList: true, subtree: false });
            }

            // Chỉ quan sát con trực tiếp của BODY (root container của tool debug)
            // TUYỆT ĐỐI KHÔNG dùng subtree: true để không ảnh hưởng đến DOM/Canvas bên trong Game
            const attachBodyObserver = () => {
                if (document.body && !domObserverBody) {
                    domObserverBody = new MutationObserver(observerHandler);
                    domObserverBody.observe(document.body, { childList: true, subtree: false });
                }
            };

            if (document.body) {
                attachBodyObserver();
            } else {
                document.addEventListener('DOMContentLoaded', attachBodyObserver, { once: true });
            }
        } catch(e) {}
    }

    // Tuần tra ngầm an toàn (sử dụng Idle Callback khi có thể, chu kỳ giãn 1800ms)
    function executePatrolCycle() {
        if (isAllowedBypass()) return;

        // 1. Kiểm tra kích thước cửa sổ
        if (checkSizeMismatch()) {
            triggerWarningRedirect();
            return;
        }

        // 2. Kiểm tra timing của debugger
        if (checkDebuggerTiming()) {
            triggerWarningRedirect();
            return;
        }

        // 3. Kích hoạt trap element console
        if (originalConsole && typeof originalConsole.log === 'function' && trapElement) {
            originalConsole.log(trapElement);
        }

        // 4. Kiểm tra biến toàn cục debug
        if (document.getElementById('__vconsole') || document.getElementById('eruda') || window.vConsole || window.eruda) {
            triggerWarningRedirect();
            return;
        }

        // 5. Anti-Tamper: Phát hiện nếu DisableDevtool bị tắt/ghi đè trái phép hoặc Guard bị ngắt
        if (nativeRefs.disableDevtool && window.DisableDevtool !== nativeRefs.disableDevtool) {
            triggerWarningRedirect();
            return;
        }
        if (window.DisableDevtool && window.DisableDevtool.isSuspend === true && !isAllowedBypass()) {
            try { window.DisableDevtool.isSuspend = false; } catch(e) {}
            triggerWarningRedirect();
            return;
        }
        if (typeof MutationObserver !== 'undefined' && document.head && !domObserverHead) {
            initDomGuard();
        }
    }

    function startNativeAntiDev() {
        if (isAllowedBypass()) return;

        window.addEventListener('keydown', preventKeys, true);
        window.addEventListener('resize', onWindowResize, { passive: true });
        initTrapElement();
        initDomGuard();

        // Kiểm tra ngay lập tức nếu DevTools đã mở sẵn từ trước
        if (checkSizeMismatch()) {
            triggerWarningRedirect();
            return;
        }

        if (nativeInterval) clearInterval(nativeInterval);
        nativeInterval = setInterval(() => {
            if (isAllowedBypass()) {
                stopNativeAntiDev();
                return;
            }

            // Nếu trình duyệt hỗ trợ requestIdleCallback, tuần tra trong thời gian rảnh của frame
            if (typeof window.requestIdleCallback === 'function') {
                window.requestIdleCallback(executePatrolCycle, { timeout: 1000 });
            } else {
                executePatrolCycle();
            }
        }, 1800); // Giãn chu kỳ lên 1800ms vì mọi sự kiện nóng đã có Event-driven xử lý
    }

    function stopNativeAntiDev() {
        window.removeEventListener('keydown', preventKeys, true);
        window.removeEventListener('resize', onWindowResize);
        if (nativeInterval) {
            clearInterval(nativeInterval);
            nativeInterval = null;
        }
        if (domObserverHead) {
            try { domObserverHead.disconnect(); } catch(e) {}
            domObserverHead = null;
        }
        if (domObserverBody) {
            try { domObserverBody.disconnect(); } catch(e) {}
            domObserverBody = null;
        }
    }

    startNativeAntiDev();

    // Thông báo trạng thái bypass cho Admin trong console gốc
    if (isAllowedBypass() && originalConsole && originalConsole.info) {
        originalConsole.info("%c[MeoTN Security Gateway] DevTools Bypass Active (Admin or DevMode enabled).", "color: #00ffff; font-weight: bold; background: #000; padding: 4px; border-radius: 4px;");
    }

    // --- BƯỚC 7: QUẢN LÝ ĐỒNG BỘ TRẠNG THÁI ADMIN (DEV MODE) ---
    window.setDevMode = function(state, persistDays = 0) {
        devModeAllowed = state;
        
        if (state && persistDays > 0) {
            const expTime = new Date().getTime() + persistDays * 24 * 60 * 60 * 1000;
            localStorage.setItem('MeoTNDevModeExp', expTime.toString());
        } else if (!state) {
            localStorage.removeItem('MeoTNDevModeExp');
        }

        if (typeof window.DisableDevtool !== 'undefined') {
            window.DisableDevtool.isSuspend = state || isUserAdmin(); 
        }
        
        if (state || isUserAdmin()) {
            stopNativeAntiDev();
            if (typeof hideWarning === 'function') hideWarning();
        } else {
            startNativeAntiDev();
        }
    };

    window.getDevMode = function() {
        return devModeAllowed;
    };
})();