// ============================================================
// adaptive-performance.js — Bộ Điều Phối Hiệu Năng Thích Ứng Tự Động
// Giám sát FPS thời gian thực trong lúc chơi game, tự động điều tiết
// tải GPU/CPU (Pixel Ratio, Particle Fields, Shockwave limits, View distance)
// khi máy yếu có dấu hiệu tụt khung hình, đảm bảo game duy trì ổn định 60 FPS.
// ============================================================

(function () {
    const AdaptivePerformanceManager = {
        enabled: true,
        currentLevel: 0, // 0: Normal, 1: Minor throttle, 2: Moderate throttle, 3: Ultra-eco
        
        // Đo đạc FPS
        lastTime: 0,
        frameCount: 0,
        rollingFps: 60,
        maxDetectedFps: 60,
        fpsHistory: [],
        maxHistory: 5,
        _fpsIdx: 0,
        
        // Bộ đếm thời gian sụt/tăng FPS
        lowFpsDuration: 0,
        highFpsDuration: 0,
        
        // Lưu trữ giá trị cấu hình gốc để khôi phục
        savedSettings: {
            pixelRatio: null,
            maxShockwaves: 40,
            blocksAheadLimit: null,
            starFieldVisible: true,
            isApplied: false
        },

        _cappedForSpeed: false,

        init: function () {
            this.reset();
        },

        reset: function () {
            this.currentLevel = 0;
            this.lowFpsDuration = 0;
            this.highFpsDuration = 0;
            this.fpsHistory = [];
            this._fpsIdx = 0;
            this.frameCount = 0;
            this.maxDetectedFps = 60;
            this._cappedForSpeed = false;
            this.lastTime = performance.now();
            this.restore();
        },

        /**
         * Được gọi mỗi frame từ hàm animate() trong game.js
         * @param {number} now - performance.now()
         * @param {boolean} isPlaying - game đang trong trạng thái chơi
         * @param {number} [gameSpeed=1.0] - tốc độ hiện tại của game
         */
        tick: function (now, isPlaying, gameSpeed = 1.0) {
            if (!this.enabled || !isPlaying) {
                this.frameCount = 0;
                this.lastTime = now;
                return;
            }

            // Bảo vệ băng thông Fillrate khi tốc độ game cao (gameSpeed >= 1.35):
            // Chỉ cap pixelRatio khi thiết bị thực sự có DPI rất cao (> 1.75) hoặc FPS bắt đầu sụt (< 90% target),
            // tránh gây reallocate RenderTarget đột ngột giữa bài trên máy đang chạy mượt ở target Hz.
            if (gameSpeed >= 1.35 && typeof renderer !== 'undefined' && renderer) {
                const curRatio = renderer.getPixelRatio();
                if (curRatio > 1.0) {
                    const targetFps = (typeof window.getEffectiveTargetFps === 'function')
                        ? window.getEffectiveTargetFps()
                        : (typeof window.screenRefreshRate === 'number' ? window.screenRefreshRate : 60);
                    const isFpsDropping = this.fpsHistory.length > 0 && this.rollingFps < targetFps * 0.90;
                    if (curRatio > 1.75 || isFpsDropping) {
                        this.saveOriginalState();
                        renderer.setPixelRatio(1.0);
                        this._cappedForSpeed = true;
                    }
                }
            } else if (this._cappedForSpeed && gameSpeed < 1.15 && this.currentLevel === 0) {
                this._cappedForSpeed = false;
                if (typeof updatePixelRatio === 'function') {
                    updatePixelRatio();
                }
            }

            this.frameCount++;
            const elapsed = now - this.lastTime;

            // Đo FPS mỗi 500ms để phản ứng nhanh và chính xác
            if (elapsed >= 500) {
                const currentFps = (this.frameCount * 1000) / elapsed;
                this.frameCount = 0;
                this.lastTime = now;

                if (currentFps > this.maxDetectedFps) {
                    this.maxDetectedFps = currentFps;
                }

                if (this.fpsHistory.length < this.maxHistory) {
                    this.fpsHistory.push(currentFps);
                } else {
                    this.fpsHistory[this._fpsIdx] = currentFps;
                    this._fpsIdx = (this._fpsIdx + 1) % this.maxHistory;
                }

                // Tính FPS trung bình trượt
                let sum = 0;
                for (let i = 0; i < this.fpsHistory.length; i++) {
                    sum += this.fpsHistory[i];
                }
                this.rollingFps = sum / this.fpsHistory.length;

                this.evaluatePerformance(this.rollingFps, elapsed / 1000);
            }
        },

        evaluatePerformance: function (avgFps, intervalSec) {
            // Tự động nhận diện tần số quét màn hình (60Hz, 120Hz, 144Hz, 240Hz)
            let targetFps = (typeof window.getEffectiveTargetFps === 'function')
                ? window.getEffectiveTargetFps()
                : (typeof window.screenRefreshRate === 'number' ? window.screenRefreshRate : 60);

            const criticalThreshold = targetFps * 0.75; // Sụt giảm sâu > 25% (VD: < 108 FPS trên 144Hz)
            const lowThreshold = targetFps * 0.85;      // Drop hơn 15% dưới target (VD: < 122 FPS trên 144Hz)
            const highThreshold = targetFps * 0.94;     // Đạt >= 94% target (VD: >= 135 FPS trên 144Hz)

            // Nếu FPS tụt dưới ngưỡng cho phép
            if (avgFps < lowThreshold) {
                // Nếu sụt sâu, tích lũy thời gian nhanh gấp đôi để can thiệp kịp thời sau 0.5s thay vì chờ 1.0s
                this.lowFpsDuration += (avgFps < criticalThreshold) ? (intervalSec * 2.0) : intervalSec;
                this.highFpsDuration = 0;

                // Nếu FPS thấp liên tục trong 1.0 giây (hoặc 0.5s khi drop sâu)
                if (this.lowFpsDuration >= 1.0) {
                    this.lowFpsDuration = 0;
                    this.escalateThrottling();
                }
            } 
            // Nếu FPS ổn định trên ngưỡng an toàn
            else if (avgFps >= highThreshold) {
                this.highFpsDuration += intervalSec;
                this.lowFpsDuration = 0;

                // Nếu FPS cao ổn định trong 3.5 giây liên tiếp và đang bị throttle
                if (this.highFpsDuration >= 3.5 && this.currentLevel > 0) {
                    this.highFpsDuration = 0;
                    this.deescalateThrottling();
                }
            } else {
                // FPS ở ngưỡng an toàn, giảm dần bộ đếm
                this.lowFpsDuration = Math.max(0, this.lowFpsDuration - intervalSec * 0.5);
                this.highFpsDuration = Math.max(0, this.highFpsDuration - intervalSec * 0.5);
            }
        },

        escalateThrottling: function () {
            if (this.currentLevel >= 3) return; // Đã ở mức tối đa

            this.currentLevel++;
            this.applyLevel(this.currentLevel);
        },

        deescalateThrottling: function () {
            if (this.currentLevel <= 0) return;

            this.currentLevel--;
            if (this.currentLevel === 0) {
                this.restore();
            } else {
                this.applyLevel(this.currentLevel);
            }
        },

        saveOriginalState: function () {
            if (this.savedSettings.isApplied) return;

            if (typeof renderer !== 'undefined' && renderer) {
                this.savedSettings.pixelRatio = renderer.getPixelRatio();
            }
            if (typeof GameEffectsManager !== 'undefined') {
                this.savedSettings.maxShockwaves = GameEffectsManager.maxShockwaves || 40;
            }
            if (typeof blocksAheadLimit !== 'undefined') {
                this.savedSettings.blocksAheadLimit = blocksAheadLimit;
            }
            if (typeof starField !== 'undefined' && starField) {
                this.savedSettings.starFieldVisible = starField.visible;
            }
            this.savedSettings.isApplied = true;
        },

        applyLevel: function (level) {
            this.saveOriginalState();

            switch (level) {
                case 1:
                    // Cấp độ 1: Giảm tải nhẹ
                    // Giới hạn pixelRatio về tối đa 1.0 (loại bỏ gánh nặng Retina / Windows Display Scaling 125%-175%)
                    if (typeof renderer !== 'undefined' && renderer) {
                        renderer.setPixelRatio(Math.min(this.savedSettings.pixelRatio || 1, 1.0));
                    }
                    // Hạ từ cấp 2/3 về: khôi phục bụi sao, tầm nhìn và class CSS
                    if (typeof starField !== 'undefined' && starField) {
                        starField.visible = this.savedSettings.starFieldVisible;
                    }
                    if (typeof blocksAheadLimit !== 'undefined' && this.savedSettings.blocksAheadLimit !== null) {
                        blocksAheadLimit = this.savedSettings.blocksAheadLimit;
                    }
                    document.body.classList.remove('adaptive-perf-boost');
                    if (window.AntiAliasingManager && typeof window.AntiAliasingManager.setPerformanceTier === 'function') {
                        window.AntiAliasingManager.setPerformanceTier(1, typeof renderer !== 'undefined' ? renderer : null);
                    }
                    if (typeof GameEffectsManager !== 'undefined') {
                        GameEffectsManager.maxShockwaves = 20;
                    }
                    console.log("%c[AdaptivePerf] Kích hoạt Cấp 1: Capped PixelRatio 1.0, giảm tải Shockwaves & MSAA", "color: #eab308;");
                    break;

                case 2:
                    // Cấp độ 2: Giảm tải trung bình
                    // Giảm pixelRatio xuống 0.85 (tăng mạnh tốc độ render trên GPU tích hợp Intel HD/UHD)
                    if (typeof renderer !== 'undefined' && renderer) {
                        renderer.setPixelRatio(Math.min(this.savedSettings.pixelRatio || 1, 0.85)); // không được cao hơn mức đang đặt
                    }
                    if (window.AntiAliasingManager && typeof window.AntiAliasingManager.setPerformanceTier === 'function') {
                        window.AntiAliasingManager.setPerformanceTier(2, typeof renderer !== 'undefined' ? renderer : null);
                    }
                    // Tạm ẩn StarField nếu đang bật để giải phóng băng thông GPU
                    if (typeof starField !== 'undefined' && starField) {
                        starField.visible = false;
                    }
                    if (typeof GameEffectsManager !== 'undefined') {
                        GameEffectsManager.maxShockwaves = 10;
                    }
                    // Rút ngắn tầm nhìn phía trước để giảm số lượng khối render
                    if (typeof blocksAheadLimit !== 'undefined') {
                        blocksAheadLimit = Math.max(4, Math.min(this.savedSettings.blocksAheadLimit || blocksAheadLimit, 5));
                    }
                    document.body.classList.add('adaptive-perf-boost');
                    console.log("%c[AdaptivePerf] Kích hoạt Cấp 2: PixelRatio 0.85, tạm tắt hậu kỳ AA, ẩn bụi sao, rút ngắn tầm nhìn", "color: #f97316; font-weight: bold;");
                    break;

                case 3:
                    // Cấp độ 3: Tối đa hóa hiệu năng (Ultra-Eco Mode)
                    if (typeof renderer !== 'undefined' && renderer) {
                        renderer.setPixelRatio(Math.min(this.savedSettings.pixelRatio || 1, 0.75));
                    }
                    if (window.AntiAliasingManager && typeof window.AntiAliasingManager.setPerformanceTier === 'function') {
                        window.AntiAliasingManager.setPerformanceTier(3, typeof renderer !== 'undefined' ? renderer : null);
                    }
                    if (typeof starField !== 'undefined' && starField) {
                        starField.visible = false;
                    }
                    if (typeof GameEffectsManager !== 'undefined') {
                        GameEffectsManager.maxShockwaves = 6;
                    }
                    if (typeof blocksAheadLimit !== 'undefined') {
                        blocksAheadLimit = 4;
                    }
                    document.body.classList.add('adaptive-perf-boost');
                    console.log("%c[AdaptivePerf] Kích hoạt Cấp 3: PixelRatio 0.75, tối giản đồ họa toàn diện", "color: #ef4444; font-weight: bold;");
                    break;
            }
        },

        restore: function () {
            if (window.AntiAliasingManager && typeof window.AntiAliasingManager.setPerformanceTier === 'function') {
                window.AntiAliasingManager.setPerformanceTier(0, typeof renderer !== 'undefined' ? renderer : null);
            }
            if (!this.savedSettings.isApplied) return;

            if (typeof renderer !== 'undefined' && renderer && typeof updatePixelRatio === 'function') {
                updatePixelRatio(); // Khôi phục lại pixelRatio chuẩn theo Graphics Settings
            }

            if (typeof GameEffectsManager !== 'undefined') {
                GameEffectsManager.maxShockwaves = this.savedSettings.maxShockwaves || 40;
            }

            if (typeof blocksAheadLimit !== 'undefined' && this.savedSettings.blocksAheadLimit !== null) {
                blocksAheadLimit = this.savedSettings.blocksAheadLimit;
            }

            if (typeof starField !== 'undefined' && starField) {
                const bgEnabled = typeof bgParticlesEnabled !== 'undefined' ? bgParticlesEnabled : true;
                const isPerfMode = typeof performanceModeEnabled !== 'undefined' ? performanceModeEnabled : false;
                starField.visible = bgEnabled && !isPerfMode && (typeof currentGraphicsQuality !== 'undefined' && currentGraphicsQuality !== 'simple');
            }

            document.body.classList.remove('adaptive-perf-boost');
            this.savedSettings.isApplied = false;
            this.currentLevel = 0;
            console.log("%c[AdaptivePerf] Khôi phục toàn bộ thiết lập đồ họa ban đầu", "color: #10b981; font-weight: bold;");
        }
    };

    window.AdaptivePerformanceManager = AdaptivePerformanceManager;
})();