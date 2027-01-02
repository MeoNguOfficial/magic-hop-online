// ============================================================
//  last-chance.js — Extension "Last Chance" (Cơ Hội Cuối Cùng) — Phase 1 (Frontend Only)
//  - Tối đa 1 lần hồi sinh / 1 lượt chơi
//  - Chỉ hoạt động khi KHÔNG bật: Relax Mode, Bot Assist, Force Autoplay, Natural Autoplay
//    (Ngoại lệ: tài khoản / trạng thái admin được bỏ qua giới hạn trên)
//  - Đếm ngược 3s + nút "Xem Quảng Cáo để Hồi Sinh" qua AdTransition
//  - Tích hợp 3 âm thanh preload sẵn: revive_bgm.ogg, revive_countdown.ogg, revived.ogg
// ============================================================
(function () {
    'use strict';

    const DEBUG_MOCK_AD = true;
    const MAX_REVIVES_PER_RUN = 1;
    const COUNTDOWN_SECONDS = 3;
    const READY_COUNTDOWN_MS = 1500;
    const AD_DURATION_SEC = 60;
    const AD_CLOSE_APPEAR_SEC = 5;
    const AD_REWARD_SEC = 10;
    const AD_IMAGE_URLS = [
        'resources/last-chance-ad.png',
        'resources/last-chance-ad-2.webp',
        'resources/last-chance-ad-3.webp'
    ];
    const OVERLAY_ID = 'last-chance-overlay';

    function tr(key, fallback, vars) {
        let text = fallback;
        try {
            if (typeof window.t === 'function') {
                const translated = window.t(key);
                if (translated && translated !== key) text = translated;
            }
        } catch (e) { }
        if (vars && typeof text === 'string') {
            Object.keys(vars).forEach((k) => {
                text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(vars[k]));
            });
        }
        return text;
    }

    const AUDIO_URLS = {
        bgm: 'https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/revive_bgm.ogg',
        countdown: 'https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/revive_countdown.ogg',
        revived: 'https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/revived.ogg'
    };

    const audioBank = {
        bgm: null,
        countdown: null,
        revived: null
    };

    let usedRevives = 0;
    let isActive = false;
    let isWatchingAd = false;
    let countdownTimer = null;
    let readyTimer = null;
    let remainingSeconds = COUNTDOWN_SECONDS;
    let overlayEl = null;

    // --- 1. AUDIO PRELOAD & SAFE CONTROLS (TOÀN BỘ DÙNG SFX VOLUME) ---
    function getSfxVolume(fallback = 0.8) {
        try {
            if (typeof isSfxMuted !== 'undefined' && isSfxMuted) return 0;
            const master = (typeof window.getMasterVolumeMultiplier === 'function')
                ? window.getMasterVolumeMultiplier()
                : 1;
            const sfx = (typeof sfxVolume === 'number')
                ? sfxVolume
                : (parseFloat(localStorage.getItem('sfxVolume')) || fallback);
            return Math.max(0, Math.min(1, sfx * master));
        } catch (e) {
            return fallback;
        }
    }

    function preloadAudio() {
        if (typeof Audio === 'undefined') return;
        try {
            if (!audioBank.bgm) {
                const bgm = new Audio(AUDIO_URLS.bgm);
                bgm.preload = 'auto';
                bgm.loop = false; // Không loop; khi đếm về 0 để chạy hết tự nhiên
                bgm.crossOrigin = 'anonymous';
                bgm.load();
                audioBank.bgm = bgm;
            }
            if (!audioBank.countdown) {
                const cd = new Audio(AUDIO_URLS.countdown);
                cd.preload = 'auto';
                cd.loop = false;
                cd.crossOrigin = 'anonymous';
                cd.load();
                audioBank.countdown = cd;
            }
            if (!audioBank.revived) {
                const rv = new Audio(AUDIO_URLS.revived);
                rv.preload = 'auto';
                rv.loop = false;
                rv.crossOrigin = 'anonymous';
                rv.load();
                audioBank.revived = rv;
            }
        } catch (e) {
            console.warn('[LastChance] Không thể preload âm thanh:', e);
        }
    }

    function stopSound(aud) {
        if (!aud) return;
        try {
            aud.pause();
            aud.currentTime = 0;
        } catch (e) { }
    }

    function stopAllAudio() {
        stopSound(audioBank.bgm);
        stopSound(audioBank.countdown);
        stopSound(audioBank.revived);
    }

    function safePlay(aud, volume, restart = true) {
        if (!aud || volume <= 0) return;
        try {
            aud.volume = volume;
            if (restart) aud.currentTime = 0;
            const p = aud.play();
            if (p && typeof p.catch === 'function') {
                p.catch(() => { });
            }
        } catch (e) { }
    }

    function resumeAudioContextSafely() {
        try {
            if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
                audioCtx.resume().catch(() => { });
            }
        } catch (e) { }
    }

    function playReviveBgm() {
        preloadAudio();
        safePlay(audioBank.bgm, getSfxVolume(0.8), true);
    }

    function playCountdownTick() {
        preloadAudio();
        safePlay(audioBank.countdown, getSfxVolume(0.8), true);
    }

    function playRevivedSound() {
        preloadAudio();
        stopSound(audioBank.bgm);
        stopSound(audioBank.countdown);
        safePlay(audioBank.revived, getSfxVolume(0.8), true);
    }

    // --- 2. KIỂM TRA QUYỀN ADMIN & ĐIỀU KIỆN KÍCH HOẠT ---
    function isAdmin() {
        try {
            if (typeof window.isUserAdmin === 'function' && window.isUserAdmin() === true) {
                return true;
            }
            const rawUser = localStorage.getItem('auth_user');
            if (rawUser) {
                const user = JSON.parse(rawUser);
                if (user && (user.role === 'admin' || user.is_admin === true || user.isAdmin === true)) {
                    return true;
                }
            }
        } catch (e) { }
        return false;
    }

    function isAnyRestrictedModeActive() {
        const isRelax = (typeof relaxModeEnabled !== 'undefined' && relaxModeEnabled === true) ||
            localStorage.getItem('relaxModeEnabled') === 'true';
        const isBotAssist = (typeof botAssistEnabled !== 'undefined' && botAssistEnabled === true) ||
            localStorage.getItem('botAssistEnabled') === 'true';
        const isForceAutoplay = (typeof isAutoplay !== 'undefined' && isAutoplay === true) ||
            localStorage.getItem('isAutoplay') === 'true';
        const isNaturalBot = (typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay === true) ||
            localStorage.getItem('isNaturalAutoplay') === 'true';
        return isRelax || isBotAssist || isForceAutoplay || isNaturalBot;
    }

    function canActivate() {
        if (isActive || isWatchingAd) return false;
        if (usedRevives >= MAX_REVIVES_PER_RUN) return false;
        // Kiểm tra công tắc extension trong Settings -> Extensions
        const isExtensionEnabled = (typeof window.lastChanceEnabled !== 'undefined')
            ? !!window.lastChanceEnabled
            : localStorage.getItem('lastChanceEnabled') !== 'false';
        if (!isExtensionEnabled) return false;
        // Tài khoản/trạng thái admin bỏ qua toàn bộ giới hạn chế độ hỗ trợ
        if (isAdmin()) return true;
        return !isAnyRestrictedModeActive();
    }

    // --- 3. OVERLAY UI ---
    function ensureOverlay() {
        if (overlayEl && document.body.contains(overlayEl)) return overlayEl;
        const el = document.createElement('div');
        el.id = OVERLAY_ID;
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        document.body.appendChild(el);
        overlayEl = el;
        return el;
    }

    function hideOverlay() {
        if (countdownTimer) {
            clearInterval(countdownTimer);
            countdownTimer = null;
        }
        if (readyTimer) {
            clearInterval(readyTimer);
            readyTimer = null;
        }
        if (overlayEl) {
            overlayEl.classList.remove('lc-visible', 'lc-ready-mode');
            overlayEl.replaceChildren();
        }
    }

    function renderCountdownUI(onWatchAd, onSkip) {
        const root = ensureOverlay();
        root.classList.remove('lc-ready-mode');
        root.innerHTML = `
            <div class="lc-card">
                <div class="lc-badge">${tr('lc_badge', 'LAST CHANCE')}</div>
                <h2 class="lc-title">${tr('last_chance_title', 'Cơ Hội Cuối Cùng')}</h2>
                <div class="lc-countdown-ring">
                    <span class="lc-countdown-num" id="lc-countdown-num">${remainingSeconds}</span>
                </div>
                <p class="lc-subtitle">${tr('lc_subtitle', 'Xem quảng cáo ngắn để tua lại vị trí an toàn và tiếp tục lượt chơi.')}</p>
                <button type="button" class="lc-btn-ad" id="lc-btn-watch-ad">
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M8 5v14l11-7z"/>
                    </svg>
                    <span>${tr('lc_btn_watch_ad', 'Xem Quảng Cáo để Hồi Sinh')}</span>
                </button>
                <button type="button" class="lc-btn-skip lc-hidden" id="lc-btn-skip">${tr('lc_btn_no_thanks', 'Không cảm ơn')}</button>
            </div>
        `;
        const btn = root.querySelector('#lc-btn-watch-ad');
        if (btn) {
            btn.addEventListener('click', () => {
                if (typeof onWatchAd === 'function') onWatchAd(btn);
            }, { once: true });
        }
        const skipBtn = root.querySelector('#lc-btn-skip');
        if (skipBtn) {
            skipBtn.addEventListener('click', () => {
                if (typeof onSkip === 'function') onSkip();
            }, { once: true });
        }
        requestAnimationFrame(() => root.classList.add('lc-visible'));
    }

    function showTapToResume(onConfirm) {
        const root = ensureOverlay();
        root.classList.add('lc-ready-mode');
        root.innerHTML = `
            <div class="lc-card">
                <div class="lc-badge">REVIVED</div>
                <h2 class="lc-title">Đã Hồi Sinh!</h2>
                <p class="lc-subtitle">Bóng đã quay về vị trí an toàn. Nhấn để bắt đầu chơi tiếp (8 block đầu xếp thẳng).</p>
                <button type="button" class="lc-btn-ad" id="lc-btn-resume">
                    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M8 5v14l11-7z"/>
                    </svg>
                    <span>Nhấn để Tiếp Tục</span>
                </button>
            </div>
        `;
        requestAnimationFrame(() => root.classList.add('lc-visible'));

        let handled = false;
        const confirm = () => {
            if (handled) return;
            handled = true;
            window.removeEventListener('keydown', onKeyDown);
            hideOverlay();
            resumeAudioContextSafely();
            playCountdownTick();
            if (typeof onConfirm === 'function') onConfirm();
        };

        const onKeyDown = (e) => {
            if (e.code === 'Space' || e.code === 'Enter') {
                e.preventDefault();
                confirm();
            }
        };

        const btn = root.querySelector('#lc-btn-resume');
        if (btn) btn.addEventListener('click', confirm, { once: true });
        window.addEventListener('keydown', onKeyDown);
    }

    function playReadyCountdown(durationMs = READY_COUNTDOWN_MS, onComplete) {
        const root = ensureOverlay();
        root.classList.add('lc-ready-mode');

        const start = Date.now();
        root.innerHTML = `
            <div class="lc-card">
                <div class="lc-badge">REVIVED</div>
                <h2 class="lc-title">Sẵn Sàng!</h2>
                <div class="lc-countdown-ring">
                    <span class="lc-countdown-num" id="lc-ready-num">${(durationMs / 1000).toFixed(1)}</span>
                </div>
            </div>
        `;
        requestAnimationFrame(() => root.classList.add('lc-visible'));
        playCountdownTick();

        const numEl = root.querySelector('#lc-ready-num');
        if (readyTimer) clearInterval(readyTimer);

        readyTimer = setInterval(() => {
            const left = Math.max(0, durationMs - (Date.now() - start));
            if (numEl) {
                numEl.textContent = left > 0 ? (left / 1000).toFixed(1) : 'GO';
            }
            if (left <= 0) {
                clearInterval(readyTimer);
                readyTimer = null;
                hideOverlay();
                resumeAudioContextSafely();
                if (typeof onComplete === 'function') onComplete();
            }
        }, 60);
    }

    // --- 4. XỬ LÝ XEM QUẢNG CÁO (60s, nút X sau 5s, thưởng sau 10s, cảnh báo khi thoát sớm) ---
    function renderInteractiveAdStage(stage, onDone) {
        const wrap = document.createElement('div');
        wrap.className = 'lc-ad-wrap';

        const img = document.createElement('img');
        img.className = 'lc-ad-img';
        img.src = AD_IMAGE_URLS[Math.floor(Math.random() * AD_IMAGE_URLS.length)];
        img.alt = 'Last Chance Ad';

        const hud = document.createElement('div');
        hud.className = 'lc-ad-hud';

        const statusPill = document.createElement('div');
        statusPill.className = 'lc-ad-pill';

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'lc-ad-close lc-hidden';
        closeBtn.setAttribute('aria-label', 'Close Ad');
        closeBtn.textContent = '✕';

        hud.append(statusPill, closeBtn);

        const warnOverlay = document.createElement('div');
        warnOverlay.className = 'lc-ad-warn lc-hidden';
        warnOverlay.innerHTML = `
            <div class="lc-ad-warn-card">
                <h3 class="lc-ad-warn-title">${tr('lc_ad_warn_title', 'Chưa đủ thời gian nhận thưởng!')}</h3>
                <p class="lc-ad-warn-desc" id="lc-ad-warn-desc"></p>
                <div class="lc-ad-warn-actions">
                    <button type="button" class="lc-btn-ad" id="lc-ad-continue-btn">${tr('lc_ad_continue', 'Tiếp tục xem')}</button>
                    <button type="button" class="lc-btn-skip" id="lc-ad-quit-btn">${tr('lc_ad_quit', 'Thoát (Không nhận thưởng)')}</button>
                </div>
            </div>
        `;

        wrap.append(img, hud, warnOverlay);
        stage.appendChild(wrap);

        let elapsed = 0;
        let paused = false;
        let finished = false;
        let timerId = null;

        const updateHud = () => {
            const leftTotal = Math.max(0, AD_DURATION_SEC - elapsed);
            const leftReward = Math.max(0, AD_REWARD_SEC - elapsed);

            if (elapsed >= AD_CLOSE_APPEAR_SEC) {
                closeBtn.classList.remove('lc-hidden');
            }

            if (leftReward > 0) {
                statusPill.classList.remove('lc-reward-ready');
                statusPill.textContent = `${leftTotal}s • ${tr('lc_ad_reward_in', 'Nhận thưởng sau {s}s', { s: leftReward })}`;
            } else {
                statusPill.classList.add('lc-reward-ready');
                statusPill.textContent = `${leftTotal}s • ${tr('lc_ad_reward_ready', 'Đã đủ điều kiện nhận thưởng!')}`;
            }
        };

        const finish = (completed) => {
            if (finished) return;
            finished = true;
            if (timerId) {
                clearInterval(timerId);
                timerId = null;
            }
            onDone({ completed: !!completed });
        };

        closeBtn.addEventListener('click', () => {
            if (finished) return;
            if (elapsed >= AD_REWARD_SEC) {
                finish(true);
                return;
            }
            // Trong khoảng 5s -> trước 10s: tạm dừng và hiện cảnh báo
            paused = true;
            const leftReward = Math.max(1, AD_REWARD_SEC - elapsed);
            const warnDesc = warnOverlay.querySelector('#lc-ad-warn-desc');
            if (warnDesc) {
                warnDesc.textContent = tr(
                    'lc_ad_warn_desc',
                    'Bạn cần xem thêm {s} giây nữa (đủ 10 giây) để nhận thưởng hồi sinh. Thoát ngay sẽ mất cơ hội!',
                    { s: leftReward }
                );
            }
            warnOverlay.classList.remove('lc-hidden');
        });

        const continueBtn = warnOverlay.querySelector('#lc-ad-continue-btn');
        if (continueBtn) {
            continueBtn.addEventListener('click', () => {
                warnOverlay.classList.add('lc-hidden');
                paused = false;
            });
        }

        const quitBtn = warnOverlay.querySelector('#lc-ad-quit-btn');
        if (quitBtn) {
            quitBtn.addEventListener('click', () => {
                finish(false);
            });
        }

        updateHud();
        timerId = setInterval(() => {
            if (paused || finished) return;
            elapsed++;
            updateHud();
            if (elapsed >= AD_DURATION_SEC) {
                finish(true);
            }
        }, 1000);
    }

    function runRewardedAd() {
        return new Promise((resolve) => {
            const useMock = !!window.LastChanceExtension.DEBUG_MOCK_AD;

            if (window.AdTransition && typeof window.AdTransition.play === 'function') {
                let rewardEarned = false;
                const docLang = (typeof currentLanguage !== 'undefined' && currentLanguage)
                    ? currentLanguage
                    : (localStorage.getItem('selectedLanguage') || 'vi');
                window.AdTransition.play({
                    lang: docLang.startsWith('en') ? 'en' : 'vi',
                    rewardText: tr('lc_ad_reward_text', 'Hồi sinh lượt chơi!'),
                    loadAd: async () => {
                        if (useMock) {
                            await new Promise((r) => setTimeout(r, 300));
                            return { mock: true };
                        }
                        throw new Error('Ad SDK chưa được cấu hình');
                    },
                    showAd: (stage) => new Promise((resAd) => {
                        renderInteractiveAdStage(stage, resAd);
                    }),
                    onReward: () => {
                        rewardEarned = true;
                    },
                    onError: () => {
                        rewardEarned = false;
                    },
                    onEnd: () => {
                        resolve(rewardEarned);
                    }
                }).catch(() => resolve(false));
                return;
            }

            // Fallback nếu AdTransition chưa được nạp: dựng stage trực tiếp trên body
            if (useMock && typeof document !== 'undefined' && document.body) {
                const fallbackStage = document.createElement('div');
                fallbackStage.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#02060f';
                document.body.appendChild(fallbackStage);
                renderInteractiveAdStage(fallbackStage, (res) => {
                    fallbackStage.remove();
                    resolve(!!(res && res.completed));
                });
            } else {
                resolve(false);
            }
        });
    }

    // --- 5. API CHÍNH: KÍCH HOẠT LAST CHANCE ---
    function tryActivate(snapshot, callbacks = {}) {
        if (!canActivate()) return false;

        isActive = true;
        isWatchingAd = false;
        remainingSeconds = COUNTDOWN_SECONDS;

        const onRevive = typeof callbacks.onRevive === 'function' ? callbacks.onRevive : () => { };
        const onGameOver = typeof callbacks.onGameOver === 'function' ? callbacks.onGameOver : () => { };

        const finishAsGameOver = () => {
            hideOverlay();
            stopAllAudio();
            isActive = false;
            isWatchingAd = false;
            resumeAudioContextSafely();
            onGameOver();
        };

        const handleWatchAdClick = async (btn) => {
            if (!isActive || isWatchingAd) return;
            isWatchingAd = true;
            if (btn) btn.disabled = true;

            // Tạm dừng đếm ngược và dừng ngay revive_bgm.ogg
            if (countdownTimer) {
                clearInterval(countdownTimer);
                countdownTimer = null;
            }
            stopSound(audioBank.bgm);
            hideOverlay();

            let rewardEarned = false;
            try {
                rewardEarned = await runRewardedAd();
            } catch (e) {
                console.warn('[LastChance] Lỗi khi chạy quảng cáo:', e);
                rewardEarned = false;
            }

            isWatchingAd = false;

            if (rewardEarned === true) {
                usedRevives++;
                isActive = false;
                playRevivedSound();
                resumeAudioContextSafely();
                onRevive(snapshot || { lastSafeTileX: 0, lastSafeBeatIndex: 0, audioCurrentTime: 0 });
            } else {
                finishAsGameOver();
            }
        };

        renderCountdownUI(handleWatchAdClick, finishAsGameOver);
        try {
            if (document.pointerLockElement && typeof document.exitPointerLock === 'function') {
                document.exitPointerLock();
            }
        } catch (e) { }
        playReviveBgm();
        playCountdownTick();

        countdownTimer = setInterval(() => {
            if (!isActive || isWatchingAd) return;
            remainingSeconds--;
            const numEl = overlayEl ? overlayEl.querySelector('#lc-countdown-num') : null;
            if (numEl) numEl.textContent = String(Math.max(0, remainingSeconds));

            // Phát đủ 4 nhịp đếm ngược (3 -> 2 -> 1 -> 0)
            playCountdownTick();

            if (remainingSeconds <= 0) {
                // Hết đếm ngược: dừng timer nhưng KHÔNG bóp âm thanh nền đột ngột — để revive_bgm.ogg chạy hết tự nhiên
                clearInterval(countdownTimer);
                countdownTimer = null;
                if (overlayEl) {
                    const skipBtn = overlayEl.querySelector('#lc-btn-skip');
                    if (skipBtn) skipBtn.classList.remove('lc-hidden');
                }
            }
        }, 1000);

        return true;
    }

    function resetRun() {
        usedRevives = 0;
        isActive = false;
        isWatchingAd = false;
        hideOverlay();
        stopAllAudio();
    }

    // Preload sớm ngay khi khởi tạo extension
    preloadAudio();

    window.LastChanceExtension = {
        DEBUG_MOCK_AD,
        MAX_REVIVES_PER_RUN,
        COUNTDOWN_SECONDS,
        READY_COUNTDOWN_MS,
        AUDIO_URLS,
        canActivate,
        isAdmin,
        isActive: () => isActive,
        hasUsedRevive: () => usedRevives > 0,
        tryActivate,
        showTapToResume,
        playReadyCountdown,
        playRevivedSound,
        stopAllAudio,
        resetRun
    };
})();
