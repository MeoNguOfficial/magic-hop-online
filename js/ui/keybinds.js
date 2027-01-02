// Keybind 4 phím (chỉ bản PC: app hoặc web). Lưu theo e.code để không phụ thuộc bộ gõ / layout.
(function () {
    const STORAGE_KEY = 'keybinds';
    const DEFAULTS = ['KeyD', 'KeyF', 'KeyJ', 'KeyK'];
    const RESERVED = /^(Escape|Tab|Enter|F\d+|(Control|Alt|Meta|OS)(Left|Right)?|ContextMenu)$/;

    function load() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
            if (Array.isArray(saved) && saved.length === DEFAULTS.length &&
                saved.every(code => typeof code === 'string' && code && !RESERVED.test(code)) &&
                new Set(saved).size === saved.length) {
                return saved;
            }
        } catch (e) { }
        return DEFAULTS.slice();
    }

    let binds = load();
    let listeningIndex = -1;

    function label(code) {
        return code.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ').replace(/^Arrow(\w+)/, '$1 ↔');
    }

    const buttons = () => Array.from(document.querySelectorAll('[data-keybind]'));

    function render() {
        buttons().forEach(btn => {
            const index = Number(btn.dataset.keybind);
            const listening = index === listeningIndex;
            btn.textContent = listening
                ? ((typeof t === 'function' && t('keybind_press')) || 'Nhấn phím...')
                : label(binds[index]);
            btn.classList.toggle('animate-pulse', listening);
            btn.classList.toggle('border-cyan-400', listening);
        });
    }

    function set(index, code) {
        if (!code || RESERVED.test(code)) return false;
        const other = binds.indexOf(code);
        // Phím đã gán cho ô khác thì hoán đổi, tránh 2 ô trùng phím
        if (other !== -1) binds[other] = binds[index];
        binds[index] = code;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(binds));
        return true;
    }

    function stopListening() {
        if (listeningIndex === -1) return;
        listeningIndex = -1;
        render();
    }

    window.addEventListener('keydown', (e) => {
        if (listeningIndex === -1) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.code === 'Escape') return stopListening();
        if (set(listeningIndex, e.code)) stopListening();
    }, true);

    function init() {
        const container = document.getElementById('keybind-container');
        if (!container) return;

        const platform = typeof detectUserDevicePlatform === 'function' ? detectUserDevicePlatform() : 'web';
        const isPC = !!window.isDesktopApp || (!window.isMobileDevice && platform !== 'android' && platform !== 'ios');
        if (!isPC) return;
        container.classList.remove('hidden');

        document.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-keybind]');
            if (!btn) return stopListening();
            btn.blur();
            listeningIndex = Number(btn.dataset.keybind);
            render();
        });

        document.getElementById('keybind-reset').addEventListener('click', () => {
            binds = DEFAULTS.slice();
            localStorage.removeItem(STORAGE_KEY);
            render();
        });

        render();
    }

    window.KeybindSettings = { get: () => binds.slice(), set };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
