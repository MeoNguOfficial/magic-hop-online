// ============================================================
// autoplay.js — Logic điều khiển tự động (Force Autoplay & Relax / Bot Natural)
// Tối ưu Zero-Allocation trong game loop, mô phỏng hành vi người chơi thật cho Natural/Relax
// ============================================================

window.AutoplayManager = {
    _btn: null,
    _progressEl: null,
    _lastDisplay: null,
    _lastDashOffset: null,
    _result: { targetX: null, holdExited: false },

    // Trạng thái "ngón tay" — cấp phát 1 lần, tái sử dụng
    _humanX: null,
    _lastTrackedTileIdx: -1,
    _plan: { tile: null, from: 0, off: 0, over: 0, delay: 0, dur: 0.1, fixDur: 0, feint: 0, lagX: 0 },
    _dash: { tile: null, time: 0, entry: 0, exit: 0, bend: 0 },
    _drift: 0, // thói quen lệch trái/phải, thay đổi từ từ qua nhiều block

    // Chỉnh "tay nghề" bot
    humanConfig: {
        panicSpeed: 3.8,   // gameSpeed bắt đầu loạn (4x đã thấy rõ dần)
        maxPanicSpeed: 5.5, // từ tốc độ này là loạn tối đa
        failRate: 1.0,     // 0 = không bao giờ cố ý fail, 2 = gà gấp đôi
        missEdge: 1.0,     // tăng lên (1.2, 1.4...) nếu cú lỗi vẫn không rớt
        scareRate: 1.0,    // tần suất pha "thoát tim" (0 = tắt)
        warmupJumps: 12    // mấy block đầu không fail
    },
    _stress: 0, // độ căng: dồn lên khi nhịp nhanh + vuốt xa, nghỉ thì hạ
    _jumps: 0,

    _initDOM: function () {
        if (!this._btn) this._btn = document.getElementById('autoplay-back-btn');
        if (!this._progressEl) this._progressEl = document.getElementById('hold-progress');
    },

    // Random thật từ entropy của hệ điều hành, lấy theo lô để không cấp phát trong game loop
    _pool: new Uint32Array(256),
    _poolIdx: 256,
    _rand: function () {
        if (typeof crypto === 'undefined' || !crypto.getRandomValues) return Math.random();
        if (this._poolIdx >= this._pool.length) {
            crypto.getRandomValues(this._pool);
            this._poolIdx = 0;
        }
        return this._pool[this._poolIdx++] / 4294967296;
    },

    // Phân phối dạng chuông (Irwin-Hall 3 bậc), [-1, 1] tập trung quanh 0
    _bellRandom: function () {
        return (this._rand() + this._rand() + this._rand() - 1.5) / 1.5;
    },

    _clamp: function (v, lo, hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    },

    // Minimum-jerk: đường vận tốc hình chuông giống chuyển động tay thật
    _minJerk: function (t) {
        t = this._clamp(t, 0, 1);
        return t * t * t * (10 - 15 * t + 6 * t * t);
    },

    _safeOffset: function (tile) {
        const w = (typeof tileWidth !== 'undefined' && tileWidth > 0) ? tileWidth : 4.0;
        const scale = (tile && tile.userData && typeof tile.userData.scale === 'number') ? tile.userData.scale : 1.0;
        return Math.max(0.28, w * scale * 0.34);
    },

    _resetHuman: function (x) {
        this._humanX = x;
        this._drift = 0;
        this._stress = 0;
        this._jumps = 0;
        this._plan.tile = null;
        this._dash.tile = null;
        this._lastTrackedTileIdx = -1;
    },

    // Lên kế hoạch 1 lần cho mỗi cú nhảy: có cần vuốt không, vuốt tới đâu, lúc nào
    _planJump: function (tile, centerX, isMoving, flight) {
        const p = this._plan;
        const safe = this._safeOffset(tile);
        const dist = centerX - this._humanX;
        const absDist = Math.abs(dist);
        const dir = dist >= 0 ? 1 : -1;

        p.tile = tile;
        p.from = this._humanX;
        p.lagX = centerX;
        p.over = 0;
        p.fixDur = 0;
        p.feint = 0;
        this._drift = this._drift * 0.82 + this._bellRandom() * safe * 0.16;

        const w = (typeof tileWidth !== 'undefined' && tileWidth > 0) ? tileWidth : 4.0;
        const halfW = safe > 0.28 ? safe / 0.68 : w * 0.5;
        const speed = (typeof gameSpeed !== 'undefined') ? gameSpeed : 1.0;

        // Dưới panicSpeed tay vẫn bình tĩnh; vượt qua thì căng dần, vuốt càng xa càng căng
        const cfg = this.humanConfig;
        const panic = this._clamp((speed - cfg.panicSpeed) / Math.max(0.1, cfg.maxPanicSpeed - cfg.panicSpeed), 0, 1);
        const reach = this._clamp(absDist / w, 0, 1);
        const load = panic * (0.6 + 0.4 * reach);
        // Căng lên nhanh, bình tĩnh lại chậm
        this._stress += (load - this._stress) * (load > this._stress ? 0.25 : 0.1);
        const stress = this._stress;
        this._jumps++;

        if (this._jumps > cfg.warmupJumps && absDist > safe * 0.75) {
            const pFail = cfg.failRate * (0.0002 + 0.025 * stress * stress * (0.3 + 0.7 * reach));
            if (this._rand() < pFail) {
                const miss = halfW * cfg.missEdge * (1.2 + this._rand() * 0.35);
                // Lố tay, hoặc phản ứng không kịp (chỉ khả thi khi phải vuốt đủ xa)
                const late = absDist > miss && this._rand() < 0.6;
                p.off = late ? -dir * miss : dir * miss;
                p.delay = flight * (late ? 0.35 : 0.15);
                p.dur = Math.max(0.04, flight * 0.5);
                return;
            }
        }

        // Pha "thoát tim": đơ tay hoặc vuốt nhầm hướng, rồi giật lại kịp ở sát mép
        if (this._jumps > cfg.warmupJumps && absDist > safe * 0.9) {
            const pScare = cfg.scareRate * (0.004 + 0.12 * stress * stress);
            if (this._rand() < pScare) {
                const edge = halfW * cfg.missEdge * (0.72 + this._rand() * 0.12);
                p.off = -dir * Math.min(edge, absDist * 0.8);
                const finish = flight - Math.max(0.025, flight * 0.12); // chừa bù lerp
                if (this._rand() < 0.5) {
                    p.delay = finish * 0.5;  // đơ người rồi vuốt giật
                } else {
                    p.delay = finish * 0.35; // lỡ vuốt ngược rồi sửa
                    p.feint = 0.5 + this._rand() * 0.6;
                }
                p.dur = finish - p.delay;
                return;
            }
        }

        // Bóng đã nằm thoải mái trên block kế => người thật giữ yên tay
        if (!isMoving && absDist < safe * 0.75) {
            p.off = -dist + this._bellRandom() * 0.04;
            p.delay = 0;
            p.dur = Math.max(0.05, flight * 0.6);
            return;
        }

        // Hay dừng hơi non (lệch về phía xuất phát), thỉnh thoảng mới trúng tâm
        const short = this._rand() < 0.25 ? 0 : -dir * safe * (0.1 + this._rand() * 0.35);
        p.off = this._clamp(short + this._drift + this._bellRandom() * safe * 0.25, -safe, safe);

        // Phải tới đích trước khi chạm, chừa bù độ trễ lerp của game
        const deadline = Math.max(flight * 0.6, flight - 0.07);
        // Định luật Fitts: càng xa càng lâu, nhưng không tăng tuyến tính
        const moveTime = (0.09 + 0.05 * Math.log2(1 + absDist / 0.8)) * (0.85 + this._rand() * 0.35);
        // Mắt đọc trước nên trễ ngắn, thỉnh thoảng chần chừ
        const react = 0.015 + this._rand() * 0.05 + (this._rand() < 0.08 ? 0.05 : 0);
        p.delay = Math.min(react, deadline * 0.25);
        p.dur = Math.max(0.04, Math.min(moveTime, deadline - p.delay));

        // Đang loạn: phản xạ chậm, cú vuốt gấp và run hơn (vẫn còn kịp cứu)
        p.off = this._clamp(p.off + this._bellRandom() * safe * 0.5 * stress, -safe, safe);
        p.delay = Math.min(p.delay + this._rand() * 0.06 * stress, deadline * 0.35);
        p.dur = Math.max(0.04, Math.min(p.dur * (1 - 0.25 * stress), deadline - p.delay));

        // Vuốt xa hoặc đang căng thì hay lố tay rồi giật lại
        if (absDist > 2.0 && this._rand() < 0.3 + 0.35 * stress) {
            p.over = dir * (0.15 + this._rand() * 0.25) * (1 + stress);
            p.fixDur = Math.min(0.09, p.dur * 0.35);
            p.dur -= p.fixDur;
        }
    },

    _naturalJumpX: function (tile, centerX, isMoving, elapsed, flight, dt) {
        const p = this._plan;
        if (p.tile !== tile) this._planJump(tile, centerX, isMoving, flight);

        // Block di động: mắt/tay bám trễ một chút, càng gần chạm càng khớp
        let seenX = centerX;
        if (isMoving) {
            p.lagX += (centerX - p.lagX) * (1 - Math.exp(-dt / 0.07));
            const k = flight > 0 ? this._clamp(elapsed / (flight * 0.85), 0, 1) : 1;
            seenX = p.lagX + (centerX - p.lagX) * k * k;
        }

        const t = elapsed - p.delay;
        const goal = seenX + p.off;
        let x = p.from + (goal + p.over - p.from) * this._minJerk(t / p.dur);
        if (p.fixDur > 0) x -= p.over * this._minJerk((t - p.dur) / p.fixDur);

        // Cú giật nhầm hướng (chỉ có trong pha thoát tim)
        if (p.feint > 0) {
            const dir = goal >= p.from ? 1 : -1;
            x -= dir * p.feint * Math.sin(Math.PI * this._clamp(elapsed / (p.delay + p.dur * 0.5), 0, 1));
        }

        this._humanX = x;
        return x;
    },

    // Dash: giữ ngón tay và lướt, lệch nhẹ + uốn mềm theo thân gạch
    _naturalDashX: function (tile, pathX, tRatio, dt) {
        const d = this._dash;
        if (d.tile !== tile) {
            d.tile = tile;
            d.time = 0;
            d.entry = this._humanX - pathX;
            d.exit = this._clamp(this._drift + this._bellRandom() * 0.35, -0.45, 0.45);
            d.bend = this._bellRandom() * 0.25;
        }
        d.time += dt;
        const settle = this._minJerk(d.time / 0.14);
        const s = this._minJerk(tRatio);
        const target = d.exit * s + d.bend * Math.sin(Math.PI * tRatio);
        this._humanX = pathX + d.entry * (1 - settle) + target * settle;
        return this._humanX;
    },

    update: function (delta, tiles, currentTileIndex, isFalling, isFailTransition, jumpElapsedTime, flightTime, ball) {
        this._initDOM();
        this._result.targetX = null;
        this._result.holdExited = false;

        const isAuto = typeof isAutoplay !== 'undefined' && isAutoplay;
        const isNat = typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay;
        const active = isAuto || isNat;
        const showExit = active || (typeof autoFullscreenEnabled !== 'undefined' && autoFullscreenEnabled);

        // Cấu hình thời gian giữ: autoplay/relax mode giữ 1s, chơi thường toàn màn hình giữ 3s
        const exitHoldDuration = active ? 1.0 : 3.0;

        // 1. Quản lý UI Giữ để thoát (Tối ưu Dirty Check - Tránh Layout Thrashing)
        if (showExit && !isFailTransition) {
            if (this._lastDisplay !== 'flex') {
                if (this._btn) this._btn.style.display = 'flex';
                this._lastDisplay = 'flex';
                const pauseBtn = document.getElementById('ingame-pause-btn');
                if (pauseBtn) pauseBtn.style.display = 'none';
            }

            if (typeof isHoldingBtn !== 'undefined' && (isHoldingBtn || (typeof keys !== 'undefined' && keys['Escape']))) {
                if (typeof holdTime !== 'undefined') {
                    holdTime += delta;
                    const progress = Math.min(holdTime / exitHoldDuration, 1.0);
                    const newOffset = Math.round(176 - (progress * 176));
                    if (this._lastDashOffset !== newOffset) {
                        if (this._progressEl) this._progressEl.style.strokeDashoffset = newOffset;
                        this._lastDashOffset = newOffset;
                    }

                    if (holdTime >= exitHoldDuration) {
                        holdTime = 0;
                        this._result.holdExited = true;
                    }
                }
            } else {
                if (typeof holdTime !== 'undefined') holdTime = 0;
                if (this._lastDashOffset !== 176) {
                    if (this._progressEl) this._progressEl.style.strokeDashoffset = 176;
                    this._lastDashOffset = 176;
                }
            }
        } else {
            if (this._lastDisplay !== 'none') {
                if (this._btn) this._btn.style.display = 'none';
                this._lastDisplay = 'none';
                if (typeof isPlaying !== 'undefined' && isPlaying && !isFailTransition) {
                    const pauseBtn = document.getElementById('ingame-pause-btn');
                    if (pauseBtn) pauseBtn.style.display = 'flex';
                }
            }
            if (typeof holdTime !== 'undefined') holdTime = 0;
            if (this._lastDashOffset !== 176) {
                if (this._progressEl) this._progressEl.style.strokeDashoffset = 176;
                this._lastDashOffset = 176;
            }
        }

        if (!active || isFalling || isFailTransition) {
            this._resetHuman(ball ? ball.position.x : null);
            return this._result;
        }

        const dt = Math.min(0.05, Math.max(0.001, delta || 0.016));

        // 2. Tính toán vị trí bóng tự động
        if (tiles) {
            const currentTile = tiles[currentTileIndex];
            const nextTile = tiles[currentTileIndex + 1];

            // Chơi lại / đổi bài (index lùi hoặc nhảy cóc) => bắt đầu lại từ vị trí bóng
            const step = currentTileIndex - this._lastTrackedTileIdx;
            if (this._lastTrackedTileIdx !== -1 && (step < 0 || step > 2)) this._resetHuman(null);
            this._lastTrackedTileIdx = currentTileIndex;
            if (this._humanX === null || !isFinite(this._humanX)) {
                this._humanX = ball ? ball.position.x : (currentTile ? currentTile.position.x : 0);
            }

            // Nếu đang trong trạng thái Dash (lướt trên gạch dài)
            if (typeof window !== 'undefined' && window.isDashing) {
                const dashTile = (typeof window.dashTargetTile !== 'undefined' && window.dashTargetTile) ? window.dashTargetTile : currentTile;
                if (dashTile) {
                    let targetTileX = dashTile.position.x;
                    let tRatio = 0;
                    const isMovingDash = !!(dashTile.userData && dashTile.userData.isMoving);

                    if (dashTile.userData && dashTile.userData.isDashTile) {
                        const startZ = dashTile.userData.startZ !== undefined ? dashTile.userData.startZ : dashTile.position.z;
                        const exitZ = dashTile.userData.endZ !== undefined ? dashTile.userData.endZ : (dashTile.position.z - (dashTile.userData.dashLength || 0) / 2);
                        const startX = dashTile.userData.startX !== undefined ? dashTile.userData.startX : dashTile.position.x;
                        const exitX = isMovingDash
                            ? dashTile.position.x
                            : (dashTile.userData.exitX !== undefined ? dashTile.userData.exitX : dashTile.position.x);

                        if (ball) {
                            const totalZDist = Math.max(0.001, startZ - exitZ);
                            tRatio = Math.max(0, Math.min(1, (startZ - ball.position.z) / totalZDist));
                        }

                        if (!isMovingDash && ball) {
                            targetTileX = startX + tRatio * (exitX - startX);
                        } else if (isMovingDash) {
                            targetTileX = dashTile.position.x;
                        }
                    }

                    // Natural / Relax mode: lướt như ngón tay đang giữ trên màn hình
                    this._result.targetX = (isNat && !isAuto)
                        ? this._naturalDashX(dashTile, targetTileX, tRatio, dt)
                        : targetTileX;
                    return this._result;
                }
            }

            if (nextTile) {
                const ud = nextTile.userData;
                const isNextDash = !!(ud && ud.isDashTile);
                const isNextMoving = !!(ud && ud.isMoving);
                const centerX = (isNextDash && !isNextMoving && ud.startX !== undefined)
                    ? ud.startX
                    : nextTile.position.x;

                const hasTiming = typeof flightTime !== 'undefined' && flightTime > 0 && typeof jumpElapsedTime !== 'undefined';

                if (isNat && !isAuto) {
                    const flight = hasTiming ? flightTime : 0.4;
                    const elapsed = hasTiming ? this._clamp(jumpElapsedTime, 0, flight) : flight;
                    this._result.targetX = this._naturalJumpX(nextTile, centerX, isNextMoving, elapsed, flight, dt);
                } else {
                    // Force Autoplay (Admin): đi thẳng 1:1 vào tâm
                    let startX = centerX;
                    if (currentTile) {
                        const cud = currentTile.userData;
                        startX = (cud && cud.isDashTile && !cud.isMoving && cud.exitX !== undefined)
                            ? cud.exitX
                            : currentTile.position.x;
                    } else if (ball) {
                        startX = ball.position.x;
                    }
                    const progress = hasTiming ? this._clamp(jumpElapsedTime / flightTime, 0, 1) : 1.0;
                    this._result.targetX = startX + (centerX - startX) * progress;
                }
            } else if (currentTile) {
                // Hết block: người thật chỉ giữ yên tay
                const cud = currentTile.userData;
                const restX = (cud && cud.isDashTile && !cud.isMoving && cud.exitX !== undefined)
                    ? cud.exitX
                    : currentTile.position.x;
                this._result.targetX = (isNat && !isAuto) ? this._humanX : restX;
            }
        }

        return this._result;
    },

    applyPerfectAim: function (diffX, ball, targetTile, customTargetX) {
        if (typeof isAutoplay !== 'undefined' && isAutoplay) {
            const tgtX = (customTargetX !== undefined)
                ? customTargetX
                : ((targetTile && targetTile.userData && targetTile.userData.isDashTile && targetTile.userData.startX !== undefined)
                    ? targetTile.userData.startX
                    : (targetTile ? targetTile.position.x : 0));
            if (ball) ball.position.x = tgtX;
            if (typeof ballTargetX !== 'undefined') {
                ballTargetX = tgtX;
            }
            return 0;
        }
        return diffX;
    },

    getLerpSpeed: function (gameSpeed, sensitivity) {
        const isAuto = typeof isAutoplay !== 'undefined' && isAutoplay;
        const isNat = typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay;
        if (isAuto) return 25 * Math.max(1.0, gameSpeed * 0.8);
        if (isNat) return 20 * Math.max(1.0, gameSpeed * 0.8);
        return 15 * sensitivity * Math.max(1.0, gameSpeed * 0.8);
    },

    canSaveRecord: function () {
        const isAuto = typeof isAutoplay !== 'undefined' && isAutoplay;
        const isNat = typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay;
        return !isAuto && !isNat;
    },

    shouldBypassInput: function () {
        const isAuto = typeof isAutoplay !== 'undefined' && isAutoplay;
        const isNat = typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay;
        return isAuto || isNat;
    }
};