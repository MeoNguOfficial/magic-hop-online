// ============================================================
// mobile-app.js — Trình Quản Lý & Tối Ưu Hóa Game App Cho Mobile (Android & iOS)
// Tương thích với Capacitor, Tauri Mobile, PWA & Trình duyệt di động.
// Cung cấp: Haptic Feedback (rung khi nảy gạch), Screen WakeLock (chống tắt màn hình),
// Android Hardware Back Button, iOS Web Audio unlock & Quản lý App Lifecycle.
// ============================================================

(function () {
    const isMobileDevice = (typeof window.IS_MOBILE !== 'undefined')
        ? window.IS_MOBILE
        : /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    const runtimeType = (typeof window.getAppRuntimeType === 'function')
        ? window.getAppRuntimeType()
        : 'web';

    const isAndroidAPK = (runtimeType === 'apk') || !!(
        window.AndroidNativeApp === true ||
        (window.Capacitor && (
            (typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) ||
            (typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() === 'android')
        )) ||
        window.location.protocol === 'capacitor:' ||
        (window.location.origin === 'https://localhost' && !window.location.port && /Android/i.test(navigator.userAgent))
    );
    const isAndroidVirtualKeyboardTarget = runtimeType === 'apk' ||
        window.AndroidNativeApp === true ||
        !!(window.Capacitor && (
            (typeof window.Capacitor.getPlatform === 'function' && window.Capacitor.getPlatform() === 'android') ||
            (/Android/i.test(navigator.userAgent) &&
                typeof window.Capacitor.isNativePlatform === 'function' &&
                window.Capacitor.isNativePlatform())
        )) ||
        (/Android/i.test(navigator.userAgent) &&
            (window.location.protocol === 'capacitor:' ||
                (window.location.origin === 'https://localhost' && !window.location.port)));

    const isNativeMobileApp = isAndroidAPK || !!(
        (window.__TAURI__ && isMobileDevice)
    );

    if (isAndroidAPK) {
        document.documentElement.classList.add('android-apk-mode');
        window.isAndroidAPK = true;
    }

    window.isMobileDevice = isMobileDevice;
    window.isNativeMobileApp = isNativeMobileApp;

    // --- 1. HAPTIC FEEDBACK (RUNG XÚC GIÁC KHI NẢY GẠCH) ---
    // Cho cảm giác nảy gạch chân thực và đã tay trên cả Android và iOS
    let hapticEnabled = localStorage.getItem('hapticFeedbackEnabled') !== 'false';
    window.hapticFeedbackEnabled = hapticEnabled;

    function triggerMobileHaptic(type = 'light') {
        if (!hapticEnabled || !isMobileDevice) return;

        try {
            // A. Sử dụng Capacitor Haptics Plugin nếu đang chạy trong App Native
            if (window.Capacitor && window.Capacitor.isPluginAvailable && window.Capacitor.isPluginAvailable('Haptics')) {
                const Haptics = window.Capacitor.Plugins.Haptics;
                if (type === 'medium') {
                    Haptics.impact({ style: 'medium' });
                } else if (type === 'heavy') {
                    Haptics.impact({ style: 'heavy' });
                } else {
                    Haptics.impact({ style: 'light' });
                }
                return;
            }

            // B. Fallback qua HTML5 Vibration API (hỗ trợ tốt trên Android Chrome / WebView)
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                if (type === 'medium') {
                    navigator.vibrate(22);
                } else if (type === 'heavy') {
                    navigator.vibrate([28, 20, 28]);
                } else {
                    navigator.vibrate(12);
                }
            }
        } catch (e) {}
    }
    window.triggerMobileHaptic = triggerMobileHaptic;

    // --- 2. SCREEN WAKE LOCK (GIỮ MÀN HÌNH LUÔN SÁNG TRONG LÚC CHƠI BÀI HÁT) ---
    let wakeLockSentinel = null;

    async function requestScreenWakeLock() {
        if (!isMobileDevice) return;
        try {
            if ('wakeLock' in navigator && !wakeLockSentinel) {
                wakeLockSentinel = await navigator.wakeLock.request('screen');
                wakeLockSentinel.addEventListener('release', () => {
                    wakeLockSentinel = null;
                });
            }
        } catch (e) {}
    }

    async function releaseScreenWakeLock() {
        try {
            if (wakeLockSentinel) {
                await wakeLockSentinel.release();
                wakeLockSentinel = null;
            }
        } catch (e) {}
    }

    window.requestScreenWakeLock = requestScreenWakeLock;
    window.releaseScreenWakeLock = releaseScreenWakeLock;

    // --- 3. XỬ LÝ NÚT BACK CỦA ANDROID (HARDWARE BACK BUTTON) ---
    function setupAndroidBackButton() {
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
            window.Capacitor.Plugins.App.addListener('backButton', ({ canGoBack }) => {
                if (typeof window.onAndroidNativeBackPressed === 'function') {
                    window.onAndroidNativeBackPressed();
                } else if (typeof window.handleMenuBackPress === 'function') {
                    window.handleMenuBackPress();
                }
            });
        }
    }

    // --- 3.1. TRÌNH BẢO VỆ ĐIỀU HƯỚNG TOÀN CẦU (SWIPE BACK GESTURE, BROWSER BACK & POPSTATE) ---
    function setupUniversalNavigationGuard() {
        // Đảm bảo có state trong history để bắt popstate ngay từ menu
        try {
            if (!window.history.state || !window.history.state.gameSessionInitialized) {
                window.history.replaceState({ gameSessionInitialized: true, root: true }, document.title, window.location.href);
                window.history.pushState({ gameSessionInitialized: true, inApp: true }, document.title, window.location.href);
            }
        } catch (e) {}

        // A. Bắt sự kiện popstate (khi vuốt cạnh màn hình trên iOS Safari/Android Chrome hoặc ấn nút Back trình duyệt)
        window.addEventListener('popstate', function (e) {
            const isActivePlay = (typeof window.isGamePlayActive === 'function')
                ? window.isGamePlayActive()
                : ((typeof isPlaying !== 'undefined' && isPlaying) || (typeof gameStarted !== 'undefined' && gameStarted));

            if (isActivePlay) {
                // Khôi phục lại state trong history ngay lập tức để không bị điều hướng ra khỏi game
                try {
                    window.history.pushState({ gameSessionInitialized: true, inGamePlaySession: true }, document.title, window.location.href);
                } catch (err) {}

                // Chặn, pause game và hiển thị Cyber Toast cảnh báo
                if (typeof window.handleBlockedBackNavigation === 'function') {
                    window.handleBlockedBackNavigation();
                }
                return;
            }

            // Khi KHÔNG ở trong trận đấu: Đóng modal hoặc yêu cầu nhấn 2 lần để thoát
            if (typeof window.handleMenuBackPress === 'function') {
                const exited = window.handleMenuBackPress();
                if (!exited) {
                    try {
                        window.history.pushState({ gameSessionInitialized: true, inApp: true }, document.title, window.location.href);
                    } catch (err) {}
                }
            }
        });

        // B. Cảnh báo trước khi đóng tab hoặc tải lại trang khi đang trong ván chơi
        window.addEventListener('beforeunload', function (e) {
            const isActivePlay = (typeof window.isGamePlayActive === 'function')
                ? window.isGamePlayActive()
                : ((typeof isPlaying !== 'undefined' && isPlaying) || (typeof gameStarted !== 'undefined' && gameStarted));

            if (isActivePlay) {
                e.preventDefault();
                e.returnValue = '';
                return '';
            }
        });
    }

    // --- 4. QUẢN LÝ VÒNG ĐỜI ỨNG DỤNG (APP LIFECYCLE) CHO MOBILE ---
    // Tự động tạm dừng game và âm thanh khi có cuộc gọi đến, chuyển ứng dụng hoặc tắt màn hình
    function setupMobileAppLifecycle() {
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App) {
            window.Capacitor.Plugins.App.addListener('appStateChange', ({ isActive }) => {
                if (!isActive) {
                    if (typeof window.onAndroidNativeBlur === 'function') {
                        window.onAndroidNativeBlur();
                    } else {
                        if (typeof pauseGame === 'function' && typeof isPlaying !== 'undefined' && isPlaying) {
                            pauseGame();
                        }
                        releaseScreenWakeLock();
                        if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'running') {
                            audioCtx.suspend().catch(() => {});
                        }
                    }
                } else {
                    if (typeof window.onAndroidNativeFocus === 'function') {
                        window.onAndroidNativeFocus();
                    } else {
                        if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
                            audioCtx.resume().catch(() => {});
                        }
                    }
                }
            });
        }

        // Bổ sung lắng nghe visibilitychange chuẩn cho toàn bộ môi trường Mobile Web / PWA / WebView
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                if (typeof window.onAndroidNativeBlur === 'function') {
                    window.onAndroidNativeBlur();
                }
            } else {
                if (typeof window.isIntroActive === 'function' ? window.isIntroActive() : !window.introCompleted) {
                    return;
                }
                if (typeof window.onAndroidNativeFocus === 'function') {
                    window.onAndroidNativeFocus();
                }
            }
        });

        // Tự động bật chế độ Immersive / ẩn Status Bar trên Android và iOS nếu chạy native
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StatusBar) {
            window.Capacitor.Plugins.StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
            window.Capacitor.Plugins.StatusBar.hide().catch(() => {});
        }

        // Khóa hướng màn hình dọc (Portrait) cho game nảy gạch trên mobile
        if (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScreenOrientation) {
            window.Capacitor.Plugins.ScreenOrientation.lock({ orientation: 'portrait' }).catch(() => {});
        }
    }

    // --- 5. TỰ ĐỘNG MỞ KHÓA WEB AUDIO CHO iOS (SAFARI & WKWEBVIEW) ---
    // Trên iOS, AudioContext bị chặn phát âm thanh cho đến khi người dùng chạm vào màn hình
    function unlockWebAudioForIOS() {
        const unlock = () => {
            if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
                audioCtx.resume().catch(() => {});
            }
            document.removeEventListener('touchstart', unlock, true);
            document.removeEventListener('touchend', unlock, true);
            document.removeEventListener('click', unlock, true);
        };
        document.addEventListener('touchstart', unlock, { capture: true, once: true });
        document.addEventListener('touchend', unlock, { capture: true, once: true });
        document.addEventListener('click', unlock, { capture: true, once: true });
    }

    // --- 6. KHẮC PHỤC TRIỆT ĐỂ LỖI BÀN PHÍM ẢO / ANDROID WEBVIEW KHÔNG HIỆN CHỮ KHI GÕ ---
    // Trên một số máy Android (Samsung Keyboard, Gboard, Xiaomi, Oppo, Vivo...), Chromium WebView
    // tối ưu hóa layer quá mức và không invalidate vùng vẽ của ô input trong suốt phiên IME composition,
    // dẫn đến hiện tượng gõ chữ nhưng không hiển thị ngay, phải chờ debounce hoặc nhấn Enter mới hiện.
    function setupAndroidInputRepaintFix() {
        const textInputTypes = new Set(['text', 'search', 'password', 'email', 'number', 'tel', 'url', '']);

        function isTextInput(el) {
            if (!el || !el.tagName) return false;
            const tag = el.tagName.toUpperCase();
            if (tag === 'TEXTAREA') return true;
            if (tag === 'INPUT') {
                const type = (el.type || '').toLowerCase();
                return textInputTypes.has(type);
            }
            return false;
        }

        // Tự động gán các thuộc tính chống lag buffer từ điển bàn phím ảo
        function sanitizeInputAttributes(el) {
            if (!isTextInput(el)) return;
            if (!el.getAttribute('autocomplete')) el.setAttribute('autocomplete', 'off');
            if (!el.getAttribute('autocorrect')) el.setAttribute('autocorrect', 'off');
            if (!el.getAttribute('autocapitalize')) el.setAttribute('autocapitalize', 'none');
            if (!el.getAttribute('spellcheck')) el.setAttribute('spellcheck', 'false');
        }

        // Ép GPU Chromium repaint tức thì từng ký tự
        let isShifted = false;
        function forceInputRepaint(el) {
            if (!isTextInput(el)) return;

            // 1. Đồng bộ giá trị vào thuộc tính DOM value
            try {
                el.setAttribute('value', el.value);
            } catch (err) {}

            // 2. Kích hoạt GPU Compositor Invalidate bằng vi biến đổi Z
            // Tuyệt đối không làm mất focus hay nhảy con trỏ text
            isShifted = !isShifted;
            try {
                el.style.setProperty('transform', isShifted ? 'translateZ(0.001px)' : 'translateZ(0px)', 'important');
            } catch (err) {}
        }

        // Gán thuộc tính cho các input sẵn có trong DOM
        document.querySelectorAll('input, textarea').forEach(sanitizeInputAttributes);

        // Lắng nghe ở tầng capture cao nhất để bắt mọi sự kiện nhập liệu từ bàn phím ảo
        const eventTypes = ['input', 'compositionstart', 'compositionupdate', 'compositionend', 'keyup', 'change'];
        eventTypes.forEach(evtName => {
            document.addEventListener(evtName, (e) => {
                if (isTextInput(e.target)) {
                    sanitizeInputAttributes(e.target);
                    forceInputRepaint(e.target);
                }
            }, { capture: true, passive: true });
        });

        // Bổ sung lắng nghe khi focus để chuẩn bị sẵn sàng layer
        document.addEventListener('focusin', (e) => {
            if (isTextInput(e.target)) {
                sanitizeInputAttributes(e.target);
                forceInputRepaint(e.target);
            }
        }, { capture: true, passive: true });
    }

    function setupAndroidVirtualKeyboard() {
        if (document.getElementById('apk-virtual-keyboard')) return;

        const textInputTypes = new Set(['text', 'search', 'password', 'email', 'number', 'tel', 'url', '']);
        const originalReadOnly = new WeakMap();
        const originalType = new WeakMap();
        const originalInputMode = new WeakMap();
        const keyboard = document.createElement('section');
        keyboard.id = 'apk-virtual-keyboard';
        keyboard.className = 'apk-virtual-keyboard';
        keyboard.hidden = true;
        keyboard.setAttribute('role', 'dialog');
        keyboard.setAttribute('aria-modal', 'false');
        keyboard.setAttribute('aria-label', 'Virtual keyboard');
        keyboard.innerHTML = `
            <div class="apk-vkb-header">
                <span id="apk-vkb-title"></span>
                <button type="button" class="apk-vkb-key apk-vkb-close" data-vkb-action="close" aria-label="Close keyboard">⌄</button>
            </div>
            <div id="apk-vkb-variants" class="apk-vkb-variants" hidden></div>
            <div id="apk-vkb-rows" class="apk-vkb-rows"></div>
            <p id="apk-vkb-hint" class="apk-vkb-hint"></p>
        `;
        document.body.appendChild(keyboard);

        const title = keyboard.querySelector('#apk-vkb-title');
        const variantsTray = keyboard.querySelector('#apk-vkb-variants');
        const rowsContainer = keyboard.querySelector('#apk-vkb-rows');
        const hint = keyboard.querySelector('#apk-vkb-hint');
        const isVietnamese = () => (typeof activeLang !== 'undefined' ? activeLang : document.documentElement.lang) === 'vi';
        const accentVariants = {
            a: ['á', 'à', 'ả', 'ã', 'ạ', 'ă', 'ắ', 'ằ', 'ẳ', 'ẵ', 'ặ', 'â', 'ấ', 'ầ', 'ẩ', 'ẫ', 'ậ'],
            e: ['é', 'è', 'ẻ', 'ẽ', 'ẹ', 'ê', 'ế', 'ề', 'ể', 'ễ', 'ệ'],
            i: ['í', 'ì', 'ỉ', 'ĩ', 'ị'],
            o: ['ó', 'ò', 'ỏ', 'õ', 'ọ', 'ô', 'ố', 'ồ', 'ổ', 'ỗ', 'ộ', 'ơ', 'ớ', 'ờ', 'ở', 'ỡ', 'ợ'],
            u: ['ú', 'ù', 'ủ', 'ũ', 'ụ', 'ư', 'ứ', 'ừ', 'ử', 'ữ', 'ự'],
            y: ['ý', 'ỳ', 'ỷ', 'ỹ', 'ỵ'],
            d: ['đ']
        };
        let activeInput = null;
        let shiftActive = false;
        let capsLock = false;
        let symbolsMode = false;
        let longPressTimer = null;
        let backspaceTimer = null;
        let backspaceRepeat = null;

        function getInputType(input) {
            return input.tagName === 'TEXTAREA' ? 'textarea' : ((input.type || 'text').toLowerCase());
        }

        function isTextInput(input) {
            if (!input || input.disabled) return false;
            if (input.tagName === 'TEXTAREA') return true;
            if (input.tagName !== 'INPUT') return false;
            const type = getInputType(input);
            return textInputTypes.has(type);
        }

        function isEligibleInput(input) {
            if (!isTextInput(input)) return false;
            if (!originalReadOnly.has(input)) return !input.readOnly;
            return originalReadOnly.get(input) === false;
        }

        function prepareInput(input) {
            if (!isEligibleInput(input)) return false;

            if (!originalReadOnly.has(input)) {
                originalReadOnly.set(input, input.readOnly);
                originalType.set(input, input.type);
                originalInputMode.set(input, input.getAttribute('inputmode'));
            }

            input.readOnly = true;
            input.setAttribute('inputmode', 'none');
            const type = originalType.get(input);
            if (type === 'email' || type === 'number') {
                input.type = 'text';
            }
            return true;
        }

        function restoreInput(input) {
            if (!input || !originalReadOnly.has(input)) return;
            input.readOnly = originalReadOnly.get(input);

            const type = originalType.get(input);
            if (type && input.type !== type) input.type = type;

            const inputMode = originalInputMode.get(input);
            if (inputMode === null || inputMode === undefined) {
                input.removeAttribute('inputmode');
            } else {
                input.setAttribute('inputmode', inputMode);
            }

            originalReadOnly.delete(input);
            originalType.delete(input);
            originalInputMode.delete(input);
        }

        function createKey(label, action, value, className = '') {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = `apk-vkb-key ${className}`.trim();
            button.textContent = label;
            button.tabIndex = -1;
            if (action) button.dataset.vkbAction = action;
            if (value !== undefined) button.dataset.vkbKey = value;
            return button;
        }

        function createRow(keySpecs, rowIndex) {
            const row = document.createElement('div');
            row.className = 'apk-vkb-row';
            row.dataset.rowIndex = String(rowIndex);

            keySpecs.forEach((spec) => {
                const button = createKey(spec.label, spec.action, spec.value, spec.className);
                if (spec.action === 'key' && accentVariants[spec.value]) {
                    button.dataset.variantBase = spec.value;
                }
                row.appendChild(button);
            });
            rowsContainer.appendChild(row);
        }

        function letterSpec(letter, className = '') {
            const label = /^[a-z]$/.test(letter) && (shiftActive || capsLock) ? letter.toUpperCase() : letter;
            return { label, action: 'key', value: letter, className };
        }

        function renderKeyboard() {
            rowsContainer.replaceChildren();
            const inputType = activeInput
                ? (originalType.get(activeInput) || getInputType(activeInput))
                : 'text';

            if (inputType === 'number') {
                createRow(['1', '2', '3'].map((key) => letterSpec(key, 'apk-vkb-number')), 0);
                createRow(['4', '5', '6'].map((key) => letterSpec(key, 'apk-vkb-number')), 1);
                createRow(['7', '8', '9'].map((key) => letterSpec(key, 'apk-vkb-number')), 2);
                createRow([
                    letterSpec('-', 'apk-vkb-number'),
                    letterSpec('0', 'apk-vkb-number'),
                    letterSpec('.', 'apk-vkb-number'),
                    { label: '⌫', action: 'backspace', className: 'apk-vkb-special' }
                ], 3);
                createRow([
                    { label: isVietnamese() ? 'Xong' : 'Done', action: 'enter', className: 'apk-vkb-done' }
                ], 4);
                return;
            }

            if (symbolsMode) {
                createRow('1234567890'.split('').map((key) => letterSpec(key)), 0);
                createRow(['-', '/', ':', ';', '(', ')', '$', '&', '@', '"'].map((key) => letterSpec(key)), 1);
                createRow([
                    { label: 'ABC', action: 'toggle-symbols', className: 'apk-vkb-special' },
                    ...['#', '=', '.', ',', '?', '!', "'"].map((key) => letterSpec(key)),
                    { label: '⌫', action: 'backspace', className: 'apk-vkb-special' }
                ], 2);
            } else {
                createRow('qwertyuiop'.split('').map((key) => letterSpec(key)), 0);
                createRow('asdfghjkl'.split('').map((key) => letterSpec(key)), 1);
                createRow([
                    { label: capsLock ? '⇪' : '⇧', action: 'shift', className: 'apk-vkb-special' },
                    ...'zxcvbnm'.split('').map((key) => letterSpec(key)),
                    { label: '⌫', action: 'backspace', className: 'apk-vkb-special' }
                ], 2);
            }

            createRow([
                { label: symbolsMode ? 'ABC' : '?123', action: 'toggle-symbols', className: 'apk-vkb-special' },
                letterSpec(',', 'apk-vkb-punctuation'),
                { label: isVietnamese() ? 'Dấu cách' : 'Space', action: 'space', className: 'apk-vkb-space' },
                letterSpec('.', 'apk-vkb-punctuation'),
                letterSpec('@', 'apk-vkb-punctuation'),
                { label: isVietnamese() ? 'Xong' : 'Done', action: 'enter', className: 'apk-vkb-done' }
            ], 3);
        }

        function showAccentVariants(base) {
            const options = accentVariants[base];
            if (!options) return;
            variantsTray.replaceChildren();
            const letterCase = shiftActive || capsLock ? (value) => value.toLocaleUpperCase('vi') : (value) => value;
            options.forEach((value) => {
                const button = createKey(letterCase(value), 'variant', value, 'apk-vkb-variant');
                variantsTray.appendChild(button);
            });
            variantsTray.hidden = false;
        }

        function hideAccentVariants() {
            variantsTray.hidden = true;
            variantsTray.replaceChildren();
        }

        function canSetCaret(input) {
            return input.tagName === 'TEXTAREA' ||
                ['text', 'search', 'url', 'tel', 'password'].includes(getInputType(input));
        }

        function updateInputValue(input, nextValue, caret) {
            const maxLength = input.maxLength;
            input.value = maxLength >= 0 ? nextValue.slice(0, maxLength) : nextValue;
            if (canSetCaret(input)) {
                const nextCaret = Math.min(caret, input.value.length);
                input.setSelectionRange(nextCaret, nextCaret);
            }
            input.dispatchEvent(new Event('input', { bubbles: true }));
        }

        function insertText(text) {
            if (!activeInput) return;
            const input = activeInput;
            const value = input.value;
            const supportsCaret = canSetCaret(input);
            const start = supportsCaret && typeof input.selectionStart === 'number' ? input.selectionStart : value.length;
            const end = supportsCaret && typeof input.selectionEnd === 'number' ? input.selectionEnd : start;
            updateInputValue(input, value.slice(0, start) + text + value.slice(end), start + text.length);
            hideAccentVariants();
        }

        function deleteBackward() {
            if (!activeInput) return;
            const input = activeInput;
            const value = input.value;
            const supportsCaret = canSetCaret(input);
            let start = supportsCaret && typeof input.selectionStart === 'number' ? input.selectionStart : value.length;
            const end = supportsCaret && typeof input.selectionEnd === 'number' ? input.selectionEnd : start;

            if (start === end && start > 0) {
                start--;
                const previousCodeUnit = value.charCodeAt(start);
                if (previousCodeUnit >= 0xdc00 && previousCodeUnit <= 0xdfff && start > 0) {
                    const precedingCodeUnit = value.charCodeAt(start - 1);
                    if (precedingCodeUnit >= 0xd800 && precedingCodeUnit <= 0xdbff) start--;
                }
            }
            if (start === end) return;
            updateInputValue(input, value.slice(0, start) + value.slice(end), start);
        }

        function keepInputAboveKeyboard(input) {
            requestAnimationFrame(() => {
                if (activeInput !== input) return;
                const keyboardTop = keyboard.getBoundingClientRect().top;
                const inputRect = input.getBoundingClientRect();
                const overflow = inputRect.bottom - keyboardTop + 16;
                if (overflow <= 0) return;

                let ancestor = input.parentElement;
                while (ancestor && ancestor !== document.body) {
                    const style = window.getComputedStyle(ancestor);
                    if (/(auto|scroll)/.test(style.overflowY) && ancestor.scrollHeight > ancestor.clientHeight) {
                        ancestor.scrollTop += overflow;
                        return;
                    }
                    ancestor = ancestor.parentElement;
                }
            });
        }

        function closeKeyboard() {
            if (keyboard.hidden) return false;
            const input = activeInput;
            activeInput = null;
            keyboard.hidden = true;
            document.body.classList.remove('apk-virtual-keyboard-open');
            shiftActive = false;
            capsLock = false;
            symbolsMode = false;
            hideAccentVariants();
            if (input && input.isConnected) input.blur();
            restoreInput(input);
            return true;
        }
        window.closeApkVirtualKeyboard = closeKeyboard;

        function activateInput(input) {
            if (!prepareInput(input)) return;
            if (activeInput && activeInput !== input) restoreInput(activeInput);

            activeInput = input;
            symbolsMode = false;
            shiftActive = false;
            capsLock = false;
            keyboard.hidden = false;
            document.body.classList.add('apk-virtual-keyboard-open');
            keyboard.setAttribute('aria-label', isVietnamese() ? 'Bàn phím ảo' : 'Virtual keyboard');
            title.textContent = input.placeholder || input.getAttribute('aria-label') || (isVietnamese() ? 'Bàn phím ảo' : 'Virtual keyboard');
            hint.textContent = isVietnamese()
                ? 'Giữ phím nguyên âm để chọn chữ có dấu'
                : 'Hold a vowel key for accented letters';
            if (input.type === 'text' && originalType.get(input) === 'number') {
                symbolsMode = true;
            }
            renderKeyboard();
            keepInputAboveKeyboard(input);
        }

        function submitOrFinish() {
            if (!activeInput) return;
            const input = activeInput;
            const form = input.form;
            closeKeyboard();
            if (form) {
                form.requestSubmit();
            } else {
                input.blur();
            }
        }

        function toggleShift() {
            const now = Date.now();
            if (now - (toggleShift.lastTap || 0) < 350) {
                capsLock = !capsLock;
                shiftActive = capsLock;
            } else {
                shiftActive = !shiftActive;
                if (capsLock) {
                    capsLock = false;
                    shiftActive = false;
                }
            }
            toggleShift.lastTap = now;
            renderKeyboard();
        }

        keyboard.addEventListener('pointerdown', (event) => {
            const button = event.target.closest('button');
            if (!button) return;

            if (button.dataset.vkbAction === 'backspace') {
                clearTimeout(backspaceTimer);
                clearInterval(backspaceRepeat);
                button.dataset.vkbRepeated = 'false';
                backspaceTimer = setTimeout(() => {
                    backspaceRepeat = setInterval(() => {
                        deleteBackward();
                        button.dataset.vkbRepeated = 'true';
                    }, 65);
                }, 350);
            }

            const base = button.dataset.variantBase;
            if (base && accentVariants[base]) {
                button._vkbLongPressed = false;
                clearTimeout(longPressTimer);
                longPressTimer = setTimeout(() => {
                    button._vkbLongPressed = true;
                    showAccentVariants(base);
                }, 380);
            }
        });

        function stopPointerActions(event) {
            clearTimeout(backspaceTimer);
            clearInterval(backspaceRepeat);
            clearTimeout(longPressTimer);
            backspaceTimer = null;
            backspaceRepeat = null;
            longPressTimer = null;
            if (event && event.target && event.target.dataset && event.target.dataset.vkbAction === 'backspace') {
                event.target.dataset.vkbRepeated = event.target.dataset.vkbRepeated || 'false';
            }
        }
        keyboard.addEventListener('pointerup', stopPointerActions);
        keyboard.addEventListener('pointercancel', stopPointerActions);
        document.addEventListener('pointerup', stopPointerActions);
        keyboard.addEventListener('mousedown', (event) => {
            if (event.target.closest('button')) event.preventDefault();
        });
        keyboard.addEventListener('contextmenu', (event) => event.preventDefault());

        keyboard.addEventListener('click', (event) => {
            const button = event.target.closest('button');
            if (!button || !keyboard.contains(button)) return;

            if (button._vkbLongPressed) {
                button._vkbLongPressed = false;
                return;
            }
            if (button.dataset.vkbRepeated === 'true') {
                button.dataset.vkbRepeated = 'false';
                return;
            }

            if (button.dataset.vkbVariant !== undefined) {
                insertText(button.dataset.vkbVariant);
                if (shiftActive && !capsLock) {
                    shiftActive = false;
                    renderKeyboard();
                }
                return;
            }

            const action = button.dataset.vkbAction;
            if (action === 'close') {
                closeKeyboard();
            } else if (action === 'backspace') {
                deleteBackward();
            } else if (action === 'space') {
                insertText(' ');
            } else if (action === 'enter') {
                if (activeInput && activeInput.tagName === 'TEXTAREA') {
                    insertText('\n');
                } else {
                    submitOrFinish();
                }
            } else if (action === 'shift') {
                toggleShift();
            } else if (action === 'toggle-symbols') {
                symbolsMode = !symbolsMode;
                hideAccentVariants();
                renderKeyboard();
            } else if (action === 'key') {
                let value = button.dataset.vkbKey || '';
                if (value.length === 1 && /[a-z]/i.test(value) && (shiftActive || capsLock)) {
                    value = value.toLocaleUpperCase('vi');
                }
                insertText(value);
                if (shiftActive && !capsLock) {
                    shiftActive = false;
                    renderKeyboard();
                }
            }
        });

        document.addEventListener('pointerdown', (event) => {
            const input = event.target.closest && event.target.closest('input, textarea');
            if (input && isTextInput(input) && prepareInput(input)) return;
            if (!keyboard.hidden && !keyboard.contains(event.target)) {
                closeKeyboard();
            }
        }, true);

        document.addEventListener('focusin', (event) => {
            const input = event.target;
            if (isEligibleInput(input)) activateInput(input);
        }, true);

        document.addEventListener('keydown', (event) => {
            if (keyboard.hidden) return;
            if (event.key === 'Escape') {
                event.preventDefault();
                closeKeyboard();
            }
        }, true);
    }

    // Khởi tạo các thành phần khi tải trang
    function initMobileApp() {
        // Kích hoạt bộ bảo vệ điều hướng toàn cầu cho cả Mobile và Desktop Web
        setupUniversalNavigationGuard();
        // Kích hoạt bộ fix hiển thị chữ tức thì cho input text
        setupAndroidInputRepaintFix();
        if (isAndroidVirtualKeyboardTarget) setupAndroidVirtualKeyboard();

        if (isMobileDevice) {
            document.body.classList.add('mobile-device-mode');
            unlockWebAudioForIOS();
            setupAndroidBackButton();
            setupMobileAppLifecycle();
            console.log("%c[MobileApp] Trình hỗ trợ di động đã kích hoạt (Haptics, Safe-Area & WakeLock sẵn sàng)", "color: #10b981; font-weight: bold;");
        }
    }

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', initMobileApp);
    } else {
        initMobileApp();
    }
})();

