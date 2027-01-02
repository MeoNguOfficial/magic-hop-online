// ============================================================
//  game.js — Game Engine Logic
//  Chứa: Three.js init, vật lý bóng, gạch, hiệu ứng, audio,
//         vòng lặp animate, game over/reset, pause/resume.
//  Phụ thuộc: global.js (DOM refs, config vars, playlist),
//             score_management.js (tính điểm, combo & lưu kỷ lục)
// ============================================================

window.chosenPlayMode = 'normal';

// --- LÀM MỜ TILE SAU KHI BÓNG ĐÃ CHẠM ---
// LƯU Ý QUAN TRỌNG: Chỉ làm mờ phần nền trong (tile mesh chính), tuyệt đối KHÔNG làm mờ viền (borderLine) hay glow (glowMesh)
function dimLandedTile(tile) {
    if (!tile || !tile.userData) return;
    if (tile.userData.isDimmed) return;
    tile.userData.isDimmed = true;

    // Đảm bảo các material dimmed đã được khởi tạo
    if (!window.globalTileDimmedMatCyan && window.globalTileMatCyan) {
        window.globalTileDimmedMatCyan = window.globalTileMatCyan.clone();
        window.globalTileDimmedMatCyan.opacity = 0.08;
    }
    if (!window.globalTileDimmedMatMagenta && window.globalTileMatMagenta) {
        window.globalTileDimmedMatMagenta = window.globalTileMatMagenta.clone();
        window.globalTileDimmedMatMagenta.opacity = 0.08;
    }

    if (tile.userData.isDashTile) {
        if (!window.globalTileDimmedMatDash && window.DashBlocksManager) {
            window.DashBlocksManager.initMaterials(typeof currentGraphicsQuality !== 'undefined' ? currentGraphicsQuality : 'fhd');
        }
        if (window.globalTileDimmedMatDash) {
            tile.material = window.globalTileDimmedMatDash;
        }
    } else {
        const isMagenta = (tile.userData.themeColor === 0xff00ff);
        if (isMagenta) {
            if (window.globalTileDimmedMatMagenta) {
                tile.material = window.globalTileDimmedMatMagenta;
            }
        } else {
            if (window.globalTileDimmedMatCyan) {
                tile.material = window.globalTileDimmedMatCyan;
            }
        }
    }

    // Đảm bảo viền (borderLine) và glow (glowMesh) giữ nguyên 100% độ sáng rực rỡ
    if (tile.userData.borderLine && tile.userData.borderLine.material) {
        tile.userData.borderLine.visible = true;
        tile.userData.borderLine.material.opacity = 1.0;
    }
    const glowMesh = tile.userData.glowMesh || (typeof tile.getObjectByName === 'function' ? tile.getObjectByName("glowMesh") : null);
    if (glowMesh) {
        if (typeof isGlowEnabled === 'function') {
            glowMesh.visible = isGlowEnabled();
        }
        const glowMat = Array.isArray(glowMesh.material) ? glowMesh.material[1] : glowMesh.material;
        if (glowMat) {
            if (glowMat.uniforms && glowMat.uniforms.opacityMultiplier) {
                glowMat.uniforms.opacityMultiplier.value = (tile.userData && tile.userData.isFake === true) ? 0.3 : 1.0;
            } else {
                glowMat.opacity = (tile.userData && tile.userData.isFake === true) ? 0.08 : 0.85;
            }
        }
    }
}
window.dimLandedTile = dimLandedTile;

// --- HIỆU ỨNG SÓNG XUNG KÍCH ---

function createDiamondShockwaveGeometry() {
    const positions = [];
    const uvs = [];
    const indices = [];

    const addDiamond = (cx, cy, angle, length, width) => {
        const baseIndex = positions.length / 3;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const perpCos = -sin;
        const perpSin = cos;

        const halfL = length * 0.5;
        const halfW = width * 0.5;

        // 0: Điểm nhọn bên trong (hướng về tâm)
        const p0x = cx - cos * halfL;
        const p0y = cy - sin * halfL;
        // 1: Góc bên phải
        const p1x = cx + perpCos * halfW;
        const p1y = cy + perpSin * halfW;
        // 2: Điểm nhọn bên ngoài (hướng ra ngoài)
        const p2x = cx + cos * halfL;
        const p2y = cy + sin * halfL;
        // 3: Góc bên trái
        const p3x = cx - perpCos * halfW;
        const p3y = cy - perpSin * halfW;

        positions.push(
            p0x, p0y, 0,
            p1x, p1y, 0,
            p2x, p2y, 0,
            p3x, p3y, 0
        );

        uvs.push(
            0.5, 0.0,
            1.0, 0.5,
            0.5, 1.0,
            0.0, 0.5
        );

        indices.push(
            baseIndex, baseIndex + 1, baseIndex + 2,
            baseIndex, baseIndex + 2, baseIndex + 3
        );
    };

    const count = 24;
    for (let i = 0; i < count; i++) {
        const angle = (i / count) * Math.PI * 2;

        // Vành 1: Tia kim cương chính (Outer large diamonds)
        const r1 = 1.62;
        const isMajor = (i % 3 === 0);
        const l1 = isMajor ? 0.70 : 0.55;
        const w1 = isMajor ? 0.18 : 0.14;
        addDiamond(Math.cos(angle) * r1, Math.sin(angle) * r1, angle, l1, w1);

        // Vành 2: Tia kim cương so le giữa (Mid staggered diamonds)
        const angleMid = angle + (Math.PI / count);
        const r2 = 1.24;
        addDiamond(Math.cos(angleMid) * r2, Math.sin(angleMid) * r2, angleMid, 0.42, 0.12);

        // Vành 3: Hạt lấp lánh bên trong (Inner spark diamonds)
        const angleIn = angle + (Math.PI / (count * 2));
        const r3 = 0.92;
        addDiamond(Math.cos(angleIn) * r3, Math.sin(angleIn) * r3, angleIn, 0.25, 0.08);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function getShockwaveData(mesh, isDiamondBurst, targetTile, scale, startScale, opacity, speed, maxScale) {
    if (shockwaveDataPool.length > 0) {
        const sw = shockwaveDataPool.pop();
        sw.mesh = mesh;
        sw.isDiamondBurst = isDiamondBurst;
        sw.targetTile = targetTile;
        sw.scale = scale;
        sw.startScale = startScale;
        sw.opacity = opacity;
        sw.speed = speed;
        sw.maxScale = maxScale;
        return sw;
    }
    return { mesh, isDiamondBurst, targetTile, scale, startScale, opacity, speed, maxScale };
}

function getBoundaryPulseData(mesh, speed, startZ, maxDistance, opacity) {
    if (boundaryPulseDataPool.length > 0) {
        const p = boundaryPulseDataPool.pop();
        p.mesh = mesh;
        p.speed = speed;
        p.startZ = startZ;
        p.maxDistance = maxDistance;
        p.opacity = opacity;
        return p;
    }
    return { mesh, speed, startZ, maxDistance, opacity };
}

function triggerShockwave(tile, themeColor, customOffsetScale = 1.0, tileScale = 1.0, overrideCombo = null) {
    if (typeof GameEffectsManager !== 'undefined') {
        const effectiveCombo = (overrideCombo !== null && overrideCombo !== undefined)
            ? overrideCombo
            : ((tile && tile.userData && tile.userData.isDashTile) ? 0 : (typeof comboCount !== 'undefined' ? comboCount : 0));
        GameEffectsManager.triggerShockwave(tile, themeColor, customOffsetScale, tileScale, effectiveCombo);
        // Pulse effect chỉ chạy khi bóng chạm vào vortex block
        const isVortex = Boolean(tile && tile.userData && tile.userData.isVortexTile);
        if (isVortex) {
            // Điểm rơi thực tế của bóng/gạch để xung nhịp biên hiển thị ngay tầm mắt người chơi
            const impactZ = (tile && tile.position) ? tile.position.z : ((typeof ball !== 'undefined' && ball) ? ball.position.z : 0);
            let furthestZ = impactZ - 50.0;
            if (tiles && tiles.length > 0) {
                furthestZ = tiles[tiles.length - 1].position.z;
            }
            const activeColor = (typeof dynamicColorsEnabled !== 'undefined' && dynamicColorsEnabled && typeof currentFrameHex !== 'undefined')
                ? currentFrameHex
                : ((tile && tile.userData && tile.userData.themeColor) ? tile.userData.themeColor : 0x00ffff);
            lastBoundaryPulseSpawnTime = performance.now();
            GameEffectsManager.spawnBoundaryPulses(impactZ, furthestZ, activeColor, true);
            if (typeof GameEffectsManager.spawnBoundaryParticles === 'function') {
                GameEffectsManager.spawnBoundaryParticles(impactZ, furthestZ, activeColor, true);
            }
        }
    }
}

// --- HỆ THỐNG HIỂN THỊ SCORE & COMBO PERFECT SIÊU NHẸ (khai báo tại js/core/variables.js) ---

function triggerPerfectComboUI(comboCount) {
    if (!comboEl) return;

    const isLowPerf = (typeof performanceModeEnabled !== 'undefined' && performanceModeEnabled) ||
        (typeof currentGraphicsQuality !== 'undefined' && currentGraphicsQuality === 'simple');
    const animAllowed = !isLowPerf && (typeof uiAnimationsEnabled === 'undefined' || uiAnimationsEnabled);
    comboAnimToggle = !comboAnimToggle;

    // 1. Gán Text từ Cache O(1) - Zero Allocation
    const newText = COMBO_TEXT_CACHE[comboCount] || ('PERFECT x' + comboCount);
    if (comboEl.textContent !== newText) {
        comboEl.textContent = newText;
    }

    // 2. Chỉ cập nhật token class thực sự thay đổi (không ghi đè lại 9 class layout cố định)
    if (!lastComboVisible) {
        comboEl.classList.remove('opacity-0');
        comboEl.classList.add('combo-visible');
        lastComboVisible = true;
    }

    let tierClass = 'combo-tier-1';
    if (comboCount >= 15) tierClass = 'combo-tier-4';
    else if (comboCount >= 8) tierClass = 'combo-tier-3';
    else if (comboCount >= 5) tierClass = 'combo-tier-2';

    if (lastComboTierClass !== tierClass) {
        if (lastComboTierClass) comboEl.classList.remove(lastComboTierClass);
        comboEl.classList.add(tierClass);
        lastComboTierClass = tierClass;
    }

    if (animAllowed) {
        if (comboAnimToggle) {
            comboEl.classList.remove('combo-pop-b');
            comboEl.classList.add('combo-pop-a');
        } else {
            comboEl.classList.remove('combo-pop-a');
            comboEl.classList.add('combo-pop-b');
        }
    } else if (comboEl.classList.contains('combo-pop-a') || comboEl.classList.contains('combo-pop-b')) {
        comboEl.classList.remove('combo-pop-a', 'combo-pop-b');
    }

    // 3. Bật nhẹ Score khi chạm Perfect trên máy đủ khỏe (bỏ qua trên mobile / low-perf để tránh rasterize lại text-shadow lớn)
    const isMobileEnv = typeof window !== 'undefined' && window.IS_MOBILE;
    if (scoreEl && animAllowed && !isMobileEnv) {
        if (comboAnimToggle) {
            scoreEl.classList.remove('score-pop-b');
            scoreEl.classList.add('score-pop-a');
        } else {
            scoreEl.classList.remove('score-pop-a');
            scoreEl.classList.add('score-pop-b');
        }
    }

    // 4. Smooth Zoom Out tự động sau 1.5 giây bằng deadline frame-driven (Zero GC timer)
    comboHideDeadline = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + 1500;
}

function clearPerfectComboUI() {
    comboHideDeadline = 0;
    lastComboVisible = false;

    if (comboEl) {
        // Gỡ pop class trước khi bỏ combo-visible để CSS transition thu gọn mượt mà
        comboEl.classList.remove('combo-visible', 'combo-pop-a', 'combo-pop-b');
    }
    if (scoreEl) {
        scoreEl.classList.remove('score-pop-a', 'score-pop-b');
    }
}

let ballTrailInstancedMesh = null;
const trailDummyMatrix = new THREE.Matrix4();
const trailDummyEuler = new THREE.Euler();
const trailDummyQuaternion = new THREE.Quaternion();
const trailDummyScale = new THREE.Vector3();
const trailDummyPosition = new THREE.Vector3();
let sharedTrailMat = null;

function setupBallTrailInstancedMesh() {
    if (typeof GameEffectsManager !== 'undefined') {
        GameEffectsManager.initBallTrail();
    }
}

function prewarmBallTrailPool() {
    if (typeof GameEffectsManager !== 'undefined') {
        GameEffectsManager.prewarmBallTrailPool();
    }
}

function initBallTrail() {
    if (typeof GameEffectsManager !== 'undefined') {
        GameEffectsManager.initBallTrail();
    }
}

// --- HELPER: tránh lặp lại cụm if/else ở nhiều nhánh hạ cánh ---
function isFinalStarTile(tile) {
    return !!(tile && tile.userData && tile.userData.isFinalStarTile);
}

function isFinalStarLanding(tile) {
    return window.chosenPlayMode === 'normal' && isFinalStarTile(tile);
}

function clearDashState() {
    isDashing = false;
    window.isDashing = false;
    dashTargetTile = null;
    window.dashTargetTile = null;
    window.dashStartTime = 0;
    window.dashEndTime = 0;
    if (typeof GameEffectsManager !== 'undefined' && typeof GameEffectsManager.stopDashGlide === 'function') {
        GameEffectsManager.stopDashGlide();
    }
}

function beginDashScoring(tile, isPerfect) {
    const userData = tile.userData;
    userData.dashScorePointsAwarded = 0;
    userData.dashComboBase = comboCount;

    if (isPerfect) {
        comboCount = userData.dashComboBase + 1;
        triggerPerfectComboUI(comboCount);
    } else {
        comboCount = 0;
        clearPerfectComboUI();
    }

    if (perfectStreakHud && lastDisplayedPerfectHUD !== comboCount) {
        perfectStreakHud.textContent = comboCount;
        lastDisplayedPerfectHUD = comboCount;
    }
}

function startVictoryTransition() {
    if (isVictoryTransition) return;
    releaseGameplayPointerLock();
    isVictoryTransition = true;
    victoryTimeElapsed = 0;
    victoryCameraDecay = 1.0;
    ballVictoryVelocityY = 32;

    victoryStartBallX = (typeof ball !== 'undefined' && ball) ? ball.position.x : 0;
    victoryStartBallY = (typeof ball !== 'undefined' && ball) ? ball.position.y : (typeof minFloor !== 'undefined' ? minFloor : 0.95);
    victoryStartBallZ = (typeof ball !== 'undefined' && ball) ? ball.position.z : 0;
    victoryStartCamX = (typeof camera !== 'undefined' && camera) ? camera.position.x : 0;
    victoryStartCamZ = (typeof camera !== 'undefined' && camera) ? camera.position.z : (victoryStartBallZ + 13.2);

    if (typeof GameEffectsManager !== 'undefined' && typeof GameEffectsManager.startVictoryFlight === 'function') {
        GameEffectsManager.startVictoryFlight(ball, camera);
    }

    if (typeof starCollectAudio !== 'undefined' && starCollectAudio) {
        starCollectAudio.currentTime = 0;
        starCollectAudio.play().catch(() => { });
    } else if (typeof newBestAudio !== 'undefined' && newBestAudio) {
        newBestAudio.currentTime = 0;
        newBestAudio.play().catch(() => { });
    }

    // Khi hoàn thành Warm-up (Normal Mode), giữ nguyên nhạc bài hát tiếp tục phát hết 1 lần trong lúc bóng bay (không lặp lại)
    if (typeof audio !== 'undefined' && audio) {
        audio.loop = false;
        if (audio.paused && !audio.ended) {
            audio.play().catch(() => { });
        }
    }
}

function triggerTileBounce(tile) {
    if (!tile || !tile.userData || typeof tileBounceEnabled === 'undefined' || !tileBounceEnabled) return;
    const isDynamicBounce = typeof dynamicBounceSpeedEnabled !== 'undefined' && dynamicBounceSpeedEnabled;
    const activeSpeed = typeof gameSpeed !== 'undefined' ? Math.max(1.0, gameSpeed) : 1.0;
    const bounceIntensity = isDynamicBounce
        ? 1.0 + Math.log1p(activeSpeed - 1.0) * 0.10
        : 1.0;
    tile.userData.b = 1.0;
    tile.userData.bounceIntensity = bounceIntensity;
    tile.userData.bounceY = 0;
    tile.userData.springVelocityY = 0;
    tile.userData.springY = 0;
}

// --- BẮT ĐẦU ROUND MỚI KHI HẠ CÁNH LÊN TILE ROUND-START (dùng cho cả gạch thường và Dash) ---
function applyRoundStartLanding(tile) {
    if (!tile || !tile.userData || !tile.userData.isRoundStart) return;
    activeEndlessMode = true;
    activeRoundCount = tile.userData.roundValue;

    if (audio) {
        audio.currentTime = 0;
        accumulatedSongTime = 0;
        audio.play().catch(() => { });
        if (roundStartAudio) roundStartAudio.play().catch(() => { });
    }
}

// --- TÍNH TOÁN QUỸ ĐẠO PARABOL (TỰ ĐỘNG ĐỒNG BỘ CHUẨN BEAT KHI TILE PHÓNG TO / THU NHỎ / RESCUE) ---
function calculateNextParabola(currentTargetIndex) {
    jumpStartRawY = typeof minFloor !== 'undefined' ? minFloor : 0.95;
    const currentTile = tiles[currentTargetIndex];
    const nextTile = tiles[currentTargetIndex + 1];
    if (!currentTile || !nextTile) return;

    let currentTileEffectiveZ = (currentTile.userData.isDelayedAppearance || (currentTile.userData.isEntering && (spawnAnimationMode === 'slide' || spawnAnimationMode === 'mix'))) ? currentTile.userData.targetZ : currentTile.position.z;
    if (currentTile.userData && currentTile.userData.isDashTile) {
        currentTileEffectiveZ = (currentTile.userData.endZ !== undefined) ? currentTile.userData.endZ : (currentTile.position.z - (currentTile.userData.dashLength || 0) / 2);
    }
    let nextTileEffectiveZ = (nextTile.userData.isDelayedAppearance || (nextTile.userData.isEntering && (spawnAnimationMode === 'slide' || spawnAnimationMode === 'mix'))) ? nextTile.userData.targetZ : nextTile.position.z;
    if (nextTile.userData && nextTile.userData.isDashTile) {
        nextTileEffectiveZ = (nextTile.userData.startZ !== undefined) ? nextTile.userData.startZ : (nextTile.position.z + (nextTile.userData.dashLength || 0) / 2);
    }
    const distanceZ = Math.abs(currentTileEffectiveZ - nextTileEffectiveZ);

    let standardVelocityZ = baseBallVelocityZ * gameSpeed;
    let standardFlightTime = distanceZ / Math.abs(standardVelocityZ);
    let targetFlightTime = standardFlightTime;


    flightTime = targetFlightTime;
    ballVelocityZ = -distanceZ / flightTime;

    const baseHeight = 3.5;
    const adaptiveHeight = Math.min(5.5, baseHeight + (distanceZ - tileSpacingMin) * 0.1);

    currentGravity = -(8 * adaptiveHeight) / (flightTime * flightTime);
    currentBounceVelocityY = (4 * adaptiveHeight) / flightTime;
}

// --- TÍNH TOÁN QUỸ ĐẠO PARABOL CỨU BÓNG THÍCH ỨNG (KHÔNG GIẬT NHẠC, ĐỒNG BỘ CHUẨN BEAT, KHÔNG LÀM CHẬM GAME) ---
function calculateRescueParabola(currentTargetIndex) {
    const currentTile = tiles[currentTargetIndex];
    const nextTile = tiles[currentTargetIndex + 1];
    if (!currentTile || !nextTile) {
        calculateNextParabola(currentTargetIndex);
        return;
    }

    let nextTileEffectiveZ = (nextTile.userData.isDelayedAppearance || (nextTile.userData.isEntering && (spawnAnimationMode === 'slide' || spawnAnimationMode === 'mix'))) ? nextTile.userData.targetZ : nextTile.position.z;
    if (nextTile.userData && nextTile.userData.isDashTile) {
        nextTileEffectiveZ = (nextTile.userData.startZ !== undefined) ? nextTile.userData.startZ : (nextTile.position.z + (nextTile.userData.dashLength || 0) / 2);
    }

    // Smooth Interpolation: Dùng điểm contact hiện tại làm origin (không teleport cứng)
    const signedDistanceZ = jumpStartRawZ - nextTileEffectiveZ;
    const standardVelocityZ = baseBallVelocityZ * gameSpeed;

    // Nếu bóng đã rơi vượt qua mốc Z của gạch kế tiếp, bàn giao ngay cho vòng kiểm tra kế tiếp
    // thay vì lấy Math.abs khiến bóng bay tiếp và lệch nhịp
    if (signedDistanceZ <= 0.05) {
        flightTime = 0.0001;
        ballVelocityZ = -Math.abs(standardVelocityZ);
        currentGravity = 0;
        currentBounceVelocityY = 0;
        return;
    }

    const distanceZ = signedDistanceZ;
    const standardFlightTime = distanceZ / Math.abs(standardVelocityZ);

    // Lệch Nhịp Cứu Bóng (Beat Synchronization Fix):
    // Yêu cầu: Tốc độ cứu bóng không được nhanh hơn cũng không được chậm hơn -> Giữ nguyên standardFlightTime
    flightTime = standardFlightTime;
    ballVelocityZ = -distanceZ / flightTime;

    const baseHeight = 3.5;
    const rawAdaptiveHeight = Math.min(5.5, baseHeight + (distanceZ - tileSpacingMin) * 0.1);
    const heightScale = Math.min(1.0, distanceZ / 6.0);
    const adaptiveHeight = Math.max(0.4, rawAdaptiveHeight * heightScale);

    // Giữ nguyên trọng lực chuẩn
    currentGravity = -(8 * adaptiveHeight) / (flightTime * flightTime);

    // Zero-velocity stutter fix: Cập nhật Vector vận tốc Y mới bù trừ từ điểm va chạm hiện tại
    const targetFloorY = typeof minFloor !== 'undefined' ? minFloor : 0.95;
    currentBounceVelocityY = (targetFloorY - jumpStartRawY - 0.5 * currentGravity * flightTime * flightTime) / flightTime;
}

// --- FLOATING ORIGIN (DỊCH CHUYỂN GỐC TỌA ĐỘ) ---
function shiftCoordinateOrigin(offsetZ) {
    if (offsetZ === 0 || !ball || !camera) return;

    // 1. Dịch chuyển bóng & camera
    ball.position.z += offsetZ;
    camera.position.z += offsetZ;

    // 2. Dịch chuyển các mốc tọa độ Z trong tính toán physics
    lastTileZ += offsetZ;
    jumpStartRawZ += offsetZ;

    // 3. Dịch chuyển tất cả gạch hiện có
    let tileIdx = tiles.length;
    while (tileIdx--) {
        const tile = tiles[tileIdx];
        tile.position.z += offsetZ;
        if (tile.userData.targetZ !== undefined) tile.userData.targetZ += offsetZ;
        if (tile.userData.isDashTile) {
            if (tile.userData.startZ !== undefined) tile.userData.startZ += offsetZ;
            if (tile.userData.endZ !== undefined) tile.userData.endZ += offsetZ;
        }
    }

    // 4. Dịch chuyển gạch đang biến mất (exit tiles)
    let exTileIdx = exitingTiles.length;
    while (exTileIdx--) {
        const tile = exitingTiles[exTileIdx];
        tile.position.z += offsetZ;
        if (tile.userData.exitStartZ !== undefined) tile.userData.exitStartZ += offsetZ;
        if (tile.userData.isDashTile) {
            if (tile.userData.startZ !== undefined) tile.userData.startZ += offsetZ;
            if (tile.userData.endZ !== undefined) tile.userData.endZ += offsetZ;
        }
    }

    // 5. Dịch chuyển đuôi bóng (trail segments)
    let segmentIdx = ballTrailSegments.length;
    while (segmentIdx--) {
        const segment = ballTrailSegments[segmentIdx];
        if (segment.mesh) segment.mesh.position.z += offsetZ;
        if (segment.z !== undefined) segment.z += offsetZ;
    }

    // 6. Dịch chuyển các vòng sóng xung kích (shockwaves)
    let swIdx = shockwaves.length;
    while (swIdx--) {
        shockwaves[swIdx].mesh.position.z += offsetZ;
    }

    if (typeof window.GameEffectsManager !== 'undefined' && window.GameEffectsManager.shiftZ) {
        window.GameEffectsManager.shiftZ(offsetZ);
    }

    if (blueprintGrid) {
        blueprintGrid.position.z += offsetZ;
    }

    if (themedEnvironmentGroup) {
        themedEnvironmentGroup.position.z += offsetZ;
    }

    if (seasonalEnvironmentGroup) {
        seasonalEnvironmentGroup.position.z += offsetZ;
        for (let i = 0; i < seasonalTreeData.length; i++) {
            seasonalTreeData[i].z += offsetZ;
        }
        for (let i = 0; i < seasonalGrassData.length; i++) {
            seasonalGrassData[i].z += offsetZ;
        }
    }

    lastEnvironmentRecycleZ += offsetZ;
    if (Number.isFinite(_lastRecycleCallCamZ)) {
        _lastRecycleCallCamZ += offsetZ;
    }

    // 7. Dịch chuyển gạch giả và các mảnh vỡ (Fake blocks)
    if (window.FakeBlocksManager) {
        if (window.FakeBlocksManager.fakeTiles) {
            let ftIdx = window.FakeBlocksManager.fakeTiles.length;
            while (ftIdx--) {
                const ft = window.FakeBlocksManager.fakeTiles[ftIdx];
                ft.position.z += offsetZ;
                if (ft.userData.targetZ !== undefined) ft.userData.targetZ += offsetZ;
                if (ft.userData.exitStartZ !== undefined) ft.userData.exitStartZ += offsetZ;
            }
        }
        if (window.FakeBlocksManager.fragments) {
            let fragIdx = window.FakeBlocksManager.fragments.length;
            while (fragIdx--) {
                window.FakeBlocksManager.fragments[fragIdx].position.z += offsetZ;
            }
        }
        if (window.FakeBlocksManager.lastSpawnZ !== null && window.FakeBlocksManager.lastSpawnZ !== undefined) {
            window.FakeBlocksManager.lastSpawnZ += offsetZ;
        }
    }

    // 8. Dịch chuyển các xung phát sáng biên chạy theo nhịp nhạc (Boundary pulses)
    if (typeof boundaryPulses !== 'undefined' && boundaryPulses.length > 0) {
        let bpIdx = boundaryPulses.length;
        while (bpIdx--) {
            const pulse = boundaryPulses[bpIdx];
            if (pulse.mesh) pulse.mesh.position.z += offsetZ;
            if (pulse.startZ !== undefined) pulse.startZ += offsetZ;
        }
    }

    // 9. Dịch chuyển hệ thống hạt nền (starField GPU Shader)
    if (typeof starFieldUniforms !== 'undefined' && starFieldUniforms) {
        starFieldUniforms.uZOffset.value += offsetZ;
    } else if (starField && starField.geometry && starField.geometry.attributes.position) {
        const posArr = starField.geometry.attributes.position.array;
        for (let i = 0; i < posArr.length / 3; i++) {
            posArr[i * 3 + 2] += offsetZ;
        }
        starField.geometry.attributes.position.needsUpdate = true;
    }

    // 10. Cập nhật lại hướng nhìn camera theo tọa độ mới
    camera.lookAt(camera.position.x, 1.6, camera.position.z - 20);
}

function checkAndApplyFloatingOrigin() {
    if (!ball) return;
    const landedTileVal = tiles[currentTileIndex];
    // Reset tọa độ về 0 khi nhảy đến Round mới, hoặc khi bóng đi quá xa (quá -1000 đơn vị Z)
    if (landedTileVal && !landedTileVal.userData.originShifted && (landedTileVal.userData.isRoundStart || ball.position.z < -1000)) {
        landedTileVal.userData.originShifted = true;
        const offsetZ = -landedTileVal.position.z;
        if (Math.abs(offsetZ) > 0.001) {
            shiftCoordinateOrigin(offsetZ);
        }
    }
}

// --- ĐIỀU KHIỂN ĐẦU VÀO ---
function onInputMove(clientX) {
    if (!isPlaying || isFailTransition || (typeof isHoldExitTransition !== 'undefined' && isHoldExitTransition) || (window.AutoplayManager && window.AutoplayManager.shouldBypassInput())) return;

    if (typeof window.cachedControlWidth === 'undefined') window.cachedControlWidth = Math.min(window.innerWidth, window.innerHeight * 0.83);
    const halfControlWidth = window.cachedControlWidth / 2;

    if (typeof window.absoluteControlCenter !== 'number') {
        window.absoluteControlCenter = window.innerWidth / 2;
    }

    let relativeX = clientX - window.absoluteControlCenter;

    if (relativeX < -halfControlWidth) {
        window.absoluteControlCenter = clientX + halfControlWidth;
        relativeX = -halfControlWidth;
    } else if (relativeX > halfControlWidth) {
        window.absoluteControlCenter = clientX - halfControlWidth;
        relativeX = halfControlWidth;
    }

    let normalizedX = relativeX / halfControlWidth;

    if (typeof invertControlsEnabled !== 'undefined' && invertControlsEnabled) {
        normalizedX = -normalizedX;
    }
    ballTargetX = normalizedX * 6.75;
}

// --- POINTER LOCK CONTROL (PC) ---
function isPointerLockActive() {
    const currentLockEl = document.pointerLockElement || document.mozPointerLockElement || document.webkitPointerLockElement;
    return typeof renderer !== 'undefined' && !!renderer && !!renderer.domElement && currentLockEl === renderer.domElement;
}

function isAutoControlMode(useStorage) {
    if (window.AutoplayManager && typeof window.AutoplayManager.shouldBypassInput === 'function' && window.AutoplayManager.shouldBypassInput()) {
        return true;
    }
    if (typeof relaxModeEnabled !== 'undefined' && relaxModeEnabled) {
        return true;
    }
    if (useStorage && typeof localStorage !== 'undefined' && localStorage.getItem('relaxModeEnabled') === 'true') {
        return true;
    }
    return false;
}

function canUsePointerLockControl() {
    const pianoSelected = document.getElementById('toggle-beat-piano')?.checked;
    if (window.rhythmScoreMode === 'piano' || (!gameStarted && pianoSelected)) return false;
    if (typeof pointerLockControlEnabled === 'undefined' || !pointerLockControlEnabled) {
        if (window.DEBUG_POINTERLOCK) console.log('[PointerLock] Không khóa: setting-off');
        return false;
    }
    if (typeof isVictoryTransition !== 'undefined' && isVictoryTransition) {
        if (window.DEBUG_POINTERLOCK) console.log('[PointerLock] Không khóa: victory-transition');
        return false;
    }
    if (typeof isFailTransition !== 'undefined' && isFailTransition) {
        if (window.DEBUG_POINTERLOCK) console.log('[PointerLock] Không khóa: fail-transition');
        return false;
    }
    if (typeof isRelativePC !== 'undefined' && isRelativePC) {
        if (window.DEBUG_POINTERLOCK) console.log('[PointerLock] Không khóa: relative-drag-on');
        return false;
    }
    if (isAutoControlMode(true)) {
        if (window.DEBUG_POINTERLOCK) console.log('[PointerLock] Không khóa: autoplay-bot-relax');
        return false;
    }
    if (typeof window.matchMedia === 'function') {
        const hasFine = window.matchMedia('(pointer: fine)').matches || window.matchMedia('(any-pointer: fine)').matches;
        if (!hasFine) {
            if (window.DEBUG_POINTERLOCK) console.log('[PointerLock] Không khóa: touch-device');
            return false;
        }
    }
    if (typeof renderer === 'undefined' || !renderer || !renderer.domElement || typeof renderer.domElement.requestPointerLock !== 'function') {
        if (window.DEBUG_POINTERLOCK) console.log('[PointerLock] Không khóa: unsupported');
        return false;
    }
    return true;
}

let unadjustedMovementSupported = true;

function requestGameplayPointerLock() {
    if (!canUsePointerLockControl()) return;
    if (typeof renderer === 'undefined' || !renderer || !renderer.domElement) return;

    if (unadjustedMovementSupported) {
        try {
            const promise = renderer.domElement.requestPointerLock({ unadjustedMovement: true });
            if (promise && typeof promise.catch === 'function') {
                promise.catch((err) => {
                    unadjustedMovementSupported = false;
                    if (window.DEBUG_POINTERLOCK) console.warn('[PointerLock] unadjustedMovement rejected, fallback standard lock:', err);
                    try {
                        renderer.domElement.requestPointerLock();
                    } catch (fallbackErr) {
                        console.warn('[PointerLock] Fallback requestPointerLock failed:', fallbackErr);
                    }
                });
            }
            return;
        } catch (err) {
            unadjustedMovementSupported = false;
            if (window.DEBUG_POINTERLOCK) console.warn('[PointerLock] unadjustedMovement threw error, fallback standard lock:', err);
        }
    }

    try {
        renderer.domElement.requestPointerLock();
    } catch (fallbackErr) {
        console.warn('[PointerLock] requestPointerLock failed:', fallbackErr);
    }
}

function releaseGameplayPointerLock() {
    pointerLockExitExpected = true;
    const currentLockEl = (typeof document !== 'undefined') ? (document.pointerLockElement || document.mozPointerLockElement || document.webkitPointerLockElement) : null;
    if (currentLockEl || isPointerLockActive()) {
        try {
            if (document.exitPointerLock) {
                document.exitPointerLock();
            }
        } catch (e) {
            console.warn('[PointerLock] exitPointerLock error:', e);
        }
    }
}

function handlePointerLockMove(e) {
    if (!isPlaying || isFailTransition || (typeof isVictoryTransition !== 'undefined' && isVictoryTransition) || (typeof isHoldExitTransition !== 'undefined' && isHoldExitTransition) || isAutoControlMode(false)) {
        return;
    }
    let deltaX = (typeof e.movementX !== 'undefined') ? e.movementX : (e.mozMovementX || e.webkitMovementX || 0);
    if (deltaX === 0 || Math.abs(deltaX) > 400) {
        return;
    }
    if (typeof invertControlsEnabled !== 'undefined' && invertControlsEnabled) {
        deltaX = -deltaX;
    }
    if (typeof window.cachedControlWidth === 'undefined') {
        window.cachedControlWidth = Math.min(window.innerWidth, window.innerHeight * 0.83);
    }
    const currentSens = typeof sensitivity !== 'undefined' ? sensitivity : 1.0;
    const nextTargetX = ballTargetX + (deltaX / window.cachedControlWidth) * 13.5 * currentSens;
    ballTargetX = Math.max(-6.75, Math.min(6.75, nextTargetX));
}

function onWindowResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const aspect = width / height;

    window.cachedControlWidth = Math.min(width, height * 0.83);

    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 75 : 60;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);

    if (isThemedBackground(selectedBackground)) {
        resizeThemedBackground();
    } else if (SEASON_BACKGROUND_NAMES[selectedBackground]) {
        drawSeasonalBackground(selectedBackground);
    }

    if (typeof window.adjustTabsKerning === 'function') {
        window.adjustTabsKerning();
    }
}

// --- RENDERER & PARTICLES ---
function updatePixelRatio() {
    let targetRatio = 1;
    let maxPixelRatio = 2;
    const isMobile = (typeof window.IS_MOBILE !== 'undefined') ? window.IS_MOBILE : /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const gpuInfo = (typeof detectActiveGPU === 'function') ? detectActiveGPU() : (typeof cachedGpuInfo !== 'undefined' ? cachedGpuInfo : null);
    const isDedicatedGPU = gpuInfo ? gpuInfo.isDedicated : true;

    if (currentGraphicsQuality === 'simple') {
        maxPixelRatio = isMobile ? 0.5 : 0.65;
    } else if (currentGraphicsQuality === 'hd') {
        maxPixelRatio = isDedicatedGPU ? 1.5 : 1.0;
    } else if (currentGraphicsQuality === 'fhd') {
        maxPixelRatio = isDedicatedGPU ? (isMobile ? 1.5 : 2.0) : (isMobile ? 1.25 : 1.5);
    } else if (currentGraphicsQuality === 'qhd') {
        maxPixelRatio = 2.5;
    } else if (currentGraphicsQuality === 'uhd') {
        maxPixelRatio = 4;
    }
    targetRatio = Math.min(window.devicePixelRatio || 1, maxPixelRatio);
    if (isMobile && targetRatio > 1.5) {
        targetRatio = 1.5;
    }

    // Bảo vệ fillrate GPU khi MSAA bật (tránh nhân mẫu MSAA lên độ phân giải >1.25x-2x DPI)
    if (window.AntiAliasingManager && typeof window.AntiAliasingManager.getRecommendedPixelRatioCap === 'function') {
        const msaaCap = window.AntiAliasingManager.getRecommendedPixelRatioCap();
        if (msaaCap !== null && targetRatio > msaaCap) {
            targetRatio = msaaCap;
        }
    }

    // Bảo vệ GPU yếu / laptop có Windows scaling: Không render vượt quá độ phân giải thiết lập (Full HD = tối đa 1920px bề ngang)
    const winW = Math.max(1, window.innerWidth);
    if (currentGraphicsQuality === 'fhd' || currentGraphicsQuality === 'hd' || currentGraphicsQuality === 'simple') {
        const maxTargetW = (currentGraphicsQuality === 'simple') ? 1280 : (currentGraphicsQuality === 'hd' ? 1600 : 1920);
        if (winW * targetRatio > maxTargetW) {
            targetRatio = maxTargetW / winW;
        }
    }
    renderer.setPixelRatio(targetRatio);
    if (window.AntiAliasingManager && typeof window.AntiAliasingManager.applySettings === 'function') {
        window.AntiAliasingManager.applySettings(renderer, typeof antialiasingMode !== 'undefined' ? antialiasingMode : undefined);
    }
}

let starFieldUniforms = {
    uZOffset: { value: 0.0 },
    uCamZ: { value: 10.0 },
    uParticleSize: { value: 25.0 }
};

function initParticles() {
    if (starField) scene.remove(starField);
    if (particlesGeo) particlesGeo.dispose();
    if (particlesMat) particlesMat.dispose();

    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    let particleCount = 600;
    if (currentGraphicsQuality === 'simple') particleCount = 0;
    else if (currentGraphicsQuality === 'hd') particleCount = isMobile ? 250 : 350;
    else if (currentGraphicsQuality === 'fhd') particleCount = isMobile ? 400 : 550;
    else if (currentGraphicsQuality === 'qhd') particleCount = isMobile ? 600 : 800;
    else if (currentGraphicsQuality === 'uhd') particleCount = isMobile ? 800 : 1200;

    particlesGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const pColors = new Float32Array(particleCount * 3);

    const camZ = camera ? camera.position.z : 10;
    for (let i = 0; i < particleCount; i++) {
        // Mở rộng không gian X, Y, Z gấp đôi
        positions[i * 3] = (Math.random() - 0.5) * 160; // X: -80 to 80
        positions[i * 3 + 1] = Math.random() * 80 - 20; // Y: -20 to 60
        positions[i * 3 + 2] = camZ - Math.random() * 800; // Z: camZ to camZ - 800

        const isCyan = Math.random() > 0.5;
        pColors[i * 3] = isCyan ? 0.0 : 1.0;
        pColors[i * 3 + 1] = isCyan ? 1.0 : 0.0;
        pColors[i * 3 + 2] = 1.0;
    }
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particlesGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));

    starFieldUniforms.uParticleSize.value = (currentGraphicsQuality === 'simple' ? 45.0 : 35.0) * (isMobile ? 0.85 : 1.0);
    starFieldUniforms.uCamZ.value = camZ;
    starFieldUniforms.uZOffset.value = 0.0;

    particlesMat = new THREE.ShaderMaterial({
        uniforms: starFieldUniforms,
        vertexShader: `
            uniform float uZOffset;
            uniform float uCamZ;
            uniform float uParticleSize;
            attribute vec3 color;
            varying vec3 vColor;

            void main() {
                vColor = color;
                vec3 pos = position;
                float relZ = pos.z - uCamZ + uZOffset;
                float rangeZ = 810.0;
                relZ = mod(relZ + 800.0, rangeZ) - 800.0;
                vec3 worldPos = vec3(pos.x, pos.y, uCamZ + relZ);
                vec4 mvPosition = modelViewMatrix * vec4(worldPos, 1.0);
                gl_PointSize = uParticleSize * (10.0 / -mvPosition.z);
                gl_Position = projectionMatrix * mvPosition;
            }
        `,
        fragmentShader: `
            varying vec3 vColor;

            void main() {
                float dist = length(gl_PointCoord - vec2(0.5));
                if (dist > 0.5) discard;
                float alpha = (1.0 - dist * 2.0) * 0.6;
                gl_FragColor = vec4(vColor, alpha);
            }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });

    starField = new THREE.Points(particlesGeo, particlesMat);
    starField.frustumCulled = false;
    starField.matrixAutoUpdate = false;
    starField.updateMatrix();
    starField.visible = bgParticlesEnabled;
    scene.add(starField);

    setupBallTrailInstancedMesh();
}

let leftBoundaryLine, rightBoundaryLine;
let boundaryPulses = [];
const boundaryPulsePool = [];
let pulseGeometry = null;
let pulseMaterialTemplate = null;

// --- HỆ THỐNG BOUNDARY NÂNG CAO (HẠT BỤI PHÁT SÁNG BAY LÊN THEO ĐỘ KHÓ - SIÊU TỐI ƯU HIỆU SUẤT DIRECT TYPED ARRAY) ---
let boundaryDustMesh = null;
let boundaryDustData = [];
const dustColorAsian = new THREE.Color(0xff1838);   // Crimson Red
const dustColorHard = new THREE.Color(0xff5500);    // Flame Orange
const dustColorEasy = new THREE.Color(0x10b981);    // Emerald Green
const dustColorNormal = new THREE.Color(0x00f0ff);  // Neon Cyan
const dustCurrentColor = new THREE.Color();
let cachedBoundaryParticleTexture = null;

function createBoundaryParticleTexture() {
    if (cachedBoundaryParticleTexture) return cachedBoundaryParticleTexture;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');

    // Gradient hạt bụi phát sáng mềm mại 32x32 siêu nhẹ
    const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.25, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.3)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(16, 16, 15, 0, Math.PI * 2);
    ctx.fill();

    cachedBoundaryParticleTexture = new THREE.CanvasTexture(canvas);
    cachedBoundaryParticleTexture.generateMipmaps = false;
    cachedBoundaryParticleTexture.minFilter = THREE.LinearFilter;
    return cachedBoundaryParticleTexture;
}

function initBoundaryFlames() {
    if (boundaryDustMesh && scene) {
        scene.remove(boundaryDustMesh);
        if (boundaryDustMesh.geometry) boundaryDustMesh.geometry.dispose();
    }

    const dustGeo = new THREE.PlaneGeometry(0.35, 0.35);
    const dustTex = createBoundaryParticleTexture();
    const dustMat = new THREE.MeshBasicMaterial({
        map: dustTex,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
    });

    boundaryDustMesh = new THREE.InstancedMesh(dustGeo, dustMat, MAX_BOUNDARY_DUST);
    boundaryDustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    boundaryDustMesh.frustumCulled = false;
    boundaryDustMesh.matrixAutoUpdate = false;
    boundaryDustMesh.updateMatrix();

    boundaryDustData = [];
    const rangeZ = 140.0;
    const countPerSide = MAX_BOUNDARY_DUST / 2;

    for (let i = 0; i < MAX_BOUNDARY_DUST; i++) {
        const isRight = i >= countPerSide;
        const idxInSide = isRight ? (i - countPerSide) : i;
        const relZ = -((idxInSide / countPerSide) * rangeZ) + 6.0;

        boundaryDustData.push({
            side: isRight ? 1 : -1,
            relZ: relZ,
            offsetX: (Math.random() - 0.5) * 0.4,
            phase: Math.random(),
            speed: 0.32 + Math.random() * 0.4,
            maxHeight: 1.2 + Math.random() * 1.8,
            baseScale: 0.55 + Math.random() * 0.65,
            swaySpeed: 1.5 + Math.random() * 2.0,
            swayOffset: Math.random() * Math.PI * 2,
            swayAmp: 0.08 + Math.random() * 0.12,
            twinkleSpeed: 4.0 + Math.random() * 4.0
        });
    }

    const mArray = boundaryDustMesh.instanceMatrix.array;
    for (let i = 0; i < MAX_BOUNDARY_DUST * 16; i += 16) {
        mArray[i + 0] = 0;
        mArray[i + 5] = 0;
        mArray[i + 10] = 0;
        mArray[i + 15] = 1;
    }
    boundaryDustMesh.instanceMatrix.needsUpdate = true;

    scene.add(boundaryDustMesh);
}

function getDifficultyBoundaryColor(time) {
    const isAsian = window.AsianModeManager && window.AsianModeManager.isEnabled;
    const isHard = window.HardModeManager && window.HardModeManager.isEnabled;
    const isEasy = window.EasyModeManager && window.EasyModeManager.isEnabled;

    if (isAsian) {
        return dustColorAsian;
    } else if (isHard) {
        return dustColorHard;
    } else if (isEasy) {
        return dustColorEasy;
    } else {
        if (dynamicColorsEnabled && typeof tempColor !== 'undefined') {
            const hue = (time * 0.2) % 1;
            dustCurrentColor.setHSL(hue, 0.9, 0.55);
            return dustCurrentColor;
        }
        return dustColorNormal;
    }
}



function initBoundaries() {
    if (typeof initPulseStyleForBeatmap === 'function') {
        initPulseStyleForBeatmap();
    }
    if (typeof initBoundaryParticleStyleForBeatmap === 'function') {
        initBoundaryParticleStyleForBeatmap();
    }
    if (leftBoundaryLine) {
        scene.remove(leftBoundaryLine);
        if (leftBoundaryLine.geometry) leftBoundaryLine.geometry.dispose();
        if (leftBoundaryLine.material) leftBoundaryLine.material.dispose();
    }
    if (rightBoundaryLine) scene.remove(rightBoundaryLine);

    const boundaryMat = new THREE.MeshBasicMaterial({
        color: 0x00ffff,
        transparent: true,
        opacity: (typeof activePulseStyle !== 'undefined' && activePulseStyle === 'classic') ? 0.35 : 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });

    const boundaryGeo = new THREE.BoxGeometry(0.20, 0.04, 500);

    // Gộp 2 đường biên trái/phải thành 1 InstancedMesh (1 Draw Call thay vì 2)
    leftBoundaryLine = new THREE.InstancedMesh(boundaryGeo, boundaryMat, 2);
    leftBoundaryLine.position.set(0, (typeof surfaceY !== 'undefined' ? surfaceY : 0.2) - 0.02, 0);
    leftBoundaryLine.frustumCulled = false;
    const _bMat = new THREE.Matrix4();
    _bMat.makeTranslation(-6.75, 0, 0);
    leftBoundaryLine.setMatrixAt(0, _bMat);
    _bMat.makeTranslation(6.75, 0, 0);
    leftBoundaryLine.setMatrixAt(1, _bMat);
    leftBoundaryLine.instanceMatrix.needsUpdate = true;

    rightBoundaryLine = null;
    scene.add(leftBoundaryLine);

    initBoundaryFlames();
    updateBoundariesVisibility();
}

function updateBoundariesVisibility() {
    const pulseStyle = (typeof activePulseStyle !== 'undefined') ? activePulseStyle : 'wave';
    const boundariesOn = pulseStyle !== 'off';
    const advancedOn = boundariesOn && (pulseStyle !== 'classic');

    if (leftBoundaryLine) {
        leftBoundaryLine.visible = boundariesOn;
        if (boundariesOn && leftBoundaryLine.material) {
            leftBoundaryLine.material.opacity = (pulseStyle === 'classic') ? 0.35 : 0.22;
        }
    }
    if (rightBoundaryLine) {
        rightBoundaryLine.visible = boundariesOn;
        if (boundariesOn && rightBoundaryLine.material) {
            rightBoundaryLine.material.opacity = (pulseStyle === 'classic') ? 0.35 : 0.22;
        }
    }

    if (!boundariesOn) {
        if (typeof boundaryPulses !== 'undefined' && boundaryPulses.length > 0) {
            for (let i = 0; i < boundaryPulses.length; i++) {
                const pulse = boundaryPulses[i];
                if (pulse.mesh) {
                    pulse.mesh.visible = false;
                    boundaryPulsePool.push(pulse.mesh);
                }
                boundaryPulseDataPool.push(pulse);
            }
            boundaryPulses.length = 0;
        }
        if (typeof GameEffectsManager !== 'undefined' && GameEffectsManager.boundaryPulses && GameEffectsManager.boundaryPulses.length > 0) {
            for (let i = 0; i < GameEffectsManager.boundaryPulses.length; i++) {
                const pulse = GameEffectsManager.boundaryPulses[i];
                if (pulse.mesh) {
                    pulse.mesh.visible = false;
                    GameEffectsManager.boundaryPulsePool.push(pulse.mesh);
                }
                GameEffectsManager.boundaryPulseDataPool.push(pulse);
            }
            GameEffectsManager.boundaryPulses.length = 0;
        }
    }

    if (boundaryDustMesh) {
        const pStyle = (typeof activeBoundaryParticleStyle !== 'undefined') ? activeBoundaryParticleStyle : 'wave';
        boundaryDustMesh.visible = (pStyle === 'classic');
    }
    if (typeof GameEffectsManager !== 'undefined' && typeof GameEffectsManager.syncBoundaryParticleVisibility === 'function') {
        GameEffectsManager.syncBoundaryParticleVisibility();
    }
}

function createBall() {
    if (ball) {
        if (typeof ballGlowMesh !== 'undefined' && ballGlowMesh) {
            if (ballGlowMesh.geometry) ballGlowMesh.geometry.dispose();
            if (ballGlowMesh.material) ballGlowMesh.material.dispose();
        }
        if (typeof ballGlowLight !== 'undefined' && ballGlowLight && ballGlowLight.dispose) {
            ballGlowLight.dispose();
        }

        scene.remove(ball);
        if (ball.geometry) ball.geometry.dispose();
        if (ball.material) ball.material.dispose();
    }

    let segments = 32;
    if (currentGraphicsQuality === 'simple') segments = 8;
    else if (currentGraphicsQuality === 'hd') segments = 24;
    else if (currentGraphicsQuality === 'fhd') segments = 32;
    else if (currentGraphicsQuality === 'qhd') segments = 48;
    else if (currentGraphicsQuality === 'uhd') segments = 64;

    const ballGeo = new THREE.SphereGeometry(ballRadius, segments, segments);
    const ballMat = currentGraphicsQuality === 'simple' ?
        new THREE.MeshBasicMaterial({ color: 0x00ffff }) :
        new THREE.MeshPhongMaterial({
            color: 0x00ffff,
            emissive: 0x003355,
            specular: 0x000000,
            shininess: 0
        });

    ball = new THREE.Mesh(ballGeo, ballMat);
    ball.frustumCulled = false;
    ball.position.set(0, minFloor, 0);

    // --- HIỆU ỨNG PHÁT SÁNG BÓNG (BALL GLOW) ---
    // Tăng bán kính lên 1.2x để tạo aura hào quang viền ngoài, không bọc quá sát đè lên hoa văn bề mặt
    const glowGeo = new THREE.SphereGeometry(ballRadius * 1.2, segments, segments);
    const glowMat = new THREE.MeshBasicMaterial({
        color: 0xffaa00,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
    });
    ballGlowMesh = new THREE.Mesh(glowGeo, glowMat);
    ball.add(ballGlowMesh);

    ballGlowLight = new THREE.PointLight(0xffaa00, 0, 6);
    ball.add(ballGlowLight);

    initBallTrail();
    if (typeof window.updateBallCustomization === 'function') {
        window.updateBallCustomization();
    }
    if (typeof window.prewarmTilePool === 'function') {
        window.prewarmTilePool(100);
    }

    scene.add(ball);
}

// --- TIỀN BIÊN DỊCH SHADERS TRÊN GPU (GPU SHADER PRE-WARMING) ---
// Đưa mọi loại vật liệu, hình học (Shockwave, Diamond Burst, Tile Dimmed, Dash, Center, v.v.)
// vào GPU từ lúc khởi động để triệt tiêu 100% hiện tượng drop FPS / giật lag khi vào nhịp đầu tiên
function prewarmAllGpuShaders(renderer, scene, camera) {
    if (!renderer || !scene || !camera) return;

    try {
        const warmupGroup = new THREE.Group();
        warmupGroup.name = "__gpu_warmup_group__";
        warmupGroup.position.set(0, -9999, 0); // Đặt thật xa ngoài tầm nhìn

        // Đảm bảo các material cơ bản và dimmed tồn tại
        if (typeof window.cachedTileGeo !== 'undefined' && window.cachedTileGeo) {
            if (window.globalTileMatCyan) warmupGroup.add(new THREE.Mesh(window.cachedTileGeo, window.globalTileMatCyan));
            if (window.globalTileMatMagenta) warmupGroup.add(new THREE.Mesh(window.cachedTileGeo, window.globalTileMatMagenta));
            if (window.globalTileDimmedMatCyan) warmupGroup.add(new THREE.Mesh(window.cachedTileGeo, window.globalTileDimmedMatCyan));
            if (window.globalTileDimmedMatMagenta) warmupGroup.add(new THREE.Mesh(window.cachedTileGeo, window.globalTileDimmedMatMagenta));
        }

        if (typeof window.cachedBorderGeo !== 'undefined' && window.cachedBorderGeo) {
            if (window.globalBorderMatCyan) warmupGroup.add(new THREE.Mesh(window.cachedBorderGeo, window.globalBorderMatCyan));
            if (window.globalBorderMatMagenta) warmupGroup.add(new THREE.Mesh(window.cachedBorderGeo, window.globalBorderMatMagenta));
            if (!window.globalBorderMatVortex) {
                window.globalBorderMatVortex = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
            }
            warmupGroup.add(new THREE.Mesh(window.cachedBorderGeo, window.globalBorderMatVortex));
        }

        if (typeof window.cachedCenterGeo !== 'undefined' && window.cachedCenterGeo) {
            if (window.globalCenterMat) {
                warmupGroup.add(new THREE.Mesh(window.cachedCenterGeo, window.globalCenterMat));
            }
            if (typeof window.getVortexCenterMaterial === 'function') {
                const vMat = window.getVortexCenterMaterial();
                if (vMat) warmupGroup.add(new THREE.Mesh(window.cachedCenterGeo, vMat));
            }
        }

        // Vật liệu Dash Tiles
        if (window.DashBlocksManager) {
            if (typeof window.DashBlocksManager.initMaterials === 'function') {
                window.DashBlocksManager.initMaterials(typeof currentGraphicsQuality !== 'undefined' ? currentGraphicsQuality : 'fhd');
            }
            const dummyBox = new THREE.BoxGeometry(1, 1, 1);
            if (window.DashBlocksManager.matDash) warmupGroup.add(new THREE.Mesh(dummyBox, window.DashBlocksManager.matDash));
            if (window.DashBlocksManager.dimmedMatDash) warmupGroup.add(new THREE.Mesh(dummyBox, window.DashBlocksManager.dimmedMatDash));
            if (window.DashBlocksManager.borderMatDash) warmupGroup.add(new THREE.Mesh(dummyBox, window.DashBlocksManager.borderMatDash));
        }

        // Sóng xung kích thường và Kim cương (Shockwaves & Diamond Bursts)
        if (window.GameEffectsManager) {
            if (window.GameEffectsManager.cachedShockwaveGeo) {
                const swMat = new THREE.MeshBasicMaterial({
                    color: 0x00ffff,
                    transparent: true,
                    opacity: 1.0,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide
                });
                warmupGroup.add(new THREE.Mesh(window.GameEffectsManager.cachedShockwaveGeo, swMat));
            }
            if (window.GameEffectsManager.cachedDiamondShockwaveGeo) {
                const diaMat = new THREE.MeshBasicMaterial({
                    color: 0xff00ff,
                    transparent: true,
                    opacity: 1.0,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide
                });
                warmupGroup.add(new THREE.Mesh(window.GameEffectsManager.cachedDiamondShockwaveGeo, diaMat));
            }
            if (window.GameEffectsManager.cachedVortexRingGeo) {
                const ringWarmMat = new THREE.MeshBasicMaterial({
                    color: 0xffd700,
                    transparent: true,
                    opacity: 1.0,
                    blending: THREE.AdditiveBlending,
                    depthWrite: false,
                    side: THREE.DoubleSide
                });
                warmupGroup.add(new THREE.Mesh(window.GameEffectsManager.cachedVortexRingGeo, ringWarmMat));
            }
            if (window.GameEffectsManager.pulseGeometry && window.GameEffectsManager.pulseMaterialTemplate) {
                warmupGroup.add(new THREE.Mesh(window.GameEffectsManager.pulseGeometry, window.GameEffectsManager.pulseMaterialTemplate));
            }
            if (window.GameEffectsManager.boundaryDustMesh) {
                window.GameEffectsManager.boundaryDustMesh.visible = true;
            }
            if (window.GameEffectsManager.boundaryBurstMesh) {
                window.GameEffectsManager.boundaryBurstMesh.visible = true;
            }
            if (window.GameEffectsManager.dashGlideWakeMesh) {
                window.GameEffectsManager.dashGlideWakeMesh.visible = true;
            }
            if (window.GameEffectsManager.dashSprayMesh) {
                window.GameEffectsManager.dashSprayMesh.visible = true;
            }
            if (window.GameEffectsManager.victoryTrailMesh) {
                window.GameEffectsManager.victoryTrailMesh.visible = true;
            }
        }

        // Đảm bảo ballGlowLight và ballGlowMesh luôn active để Three.js tạo sẵn pipeline NUM_POINT_LIGHTS = 1
        if (typeof ballGlowLight !== 'undefined' && ballGlowLight) {
            ballGlowLight.visible = true;
            ballGlowLight.intensity = 0;
        }
        if (typeof ballGlowMesh !== 'undefined' && ballGlowMesh) {
            ballGlowMesh.visible = true;
            if (ballGlowMesh.material) ballGlowMesh.material.opacity = 0;
        }

        if (typeof ensureLedBoardMesh === 'function') {
            const ledMesh = ensureLedBoardMesh();
            if (ledMesh) ledMesh.visible = true;
        }

        scene.add(warmupGroup);

        // Biên dịch trước toàn bộ shaders trên GPU
        if (typeof renderer.compile === 'function') {
            renderer.compile(scene, camera);
        }
        if (window.AntiAliasingManager && typeof window.AntiAliasingManager.prewarm === 'function') {
            window.AntiAliasingManager.prewarm(renderer);
        }
        // Render 1 frame nhẹ ngoài màn hình để GPU driver tải xong pipeline state và VBO
        if (window.AntiAliasingManager && typeof window.AntiAliasingManager.render === 'function') {
            window.AntiAliasingManager.render(renderer, scene, camera);
        } else {
            renderer.render(scene, camera);
        }

        scene.remove(warmupGroup);
        if (ledBoardMesh) {
            ledBoardMesh.visible = (typeof selectedBackground !== 'undefined' && selectedBackground === 'led_board');
        }
        if (window.GameEffectsManager) {
            if (window.GameEffectsManager.boundaryDustMesh) window.GameEffectsManager.boundaryDustMesh.visible = false;
            if (window.GameEffectsManager.boundaryBurstMesh) window.GameEffectsManager.boundaryBurstMesh.visible = false;
            if (typeof window.GameEffectsManager.syncBoundaryParticleVisibility === 'function') {
                window.GameEffectsManager.syncBoundaryParticleVisibility();
            }
            if (window.GameEffectsManager.dashGlideWakeMesh) window.GameEffectsManager.dashGlideWakeMesh.visible = false;
            if (window.GameEffectsManager.dashSprayMesh) window.GameEffectsManager.dashSprayMesh.visible = false;
            if (window.GameEffectsManager.victoryTrailMesh) window.GameEffectsManager.victoryTrailMesh.visible = false;
        }
        console.log('[GPU Prewarm] Toàn bộ Shaders và Vật liệu đã được biên dịch sẵn trên GPU.');
    } catch (err) {
        console.warn('[GPU Prewarm] Lỗi trong quá trình tiền biên dịch GPU shaders:', err);
    }
}
window.prewarmAllGpuShaders = prewarmAllGpuShaders;

// --- KHỞI TẠO THREE.JS ---
async function initThree() {
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020108, 0.012);

    const aspect = window.innerWidth / window.innerHeight;
    camera = new THREE.PerspectiveCamera(aspect < 1 ? 75 : 60, aspect, 0.1, 1000);
    camera.position.set(0, 6.8, 13.2);

    const activePowerPref = (typeof preferDiscreteGpu !== 'undefined' ? preferDiscreteGpu : (localStorage.getItem('preferDiscreteGpu') !== 'false')) ? "high-performance" : "default";

    const isAntialias = window.AntiAliasingManager && typeof window.AntiAliasingManager.shouldUseNativeContextAntialias === 'function'
        ? window.AntiAliasingManager.shouldUseNativeContextAntialias(typeof antialiasingMode !== 'undefined' ? antialiasingMode : undefined)
        : (typeof antialiasingEnabled !== 'undefined' ? antialiasingEnabled : false);
    const canvas = document.createElement('canvas');
    const glOptions = {
        antialias: isAntialias,
        powerPreference: activePowerPref,
        alpha: false,
        stencil: false
    };
    const context = canvas.getContext('webgl2', glOptions);

    renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        context: context,
        antialias: isAntialias,
        powerPreference: activePowerPref,
        alpha: false,
        stencil: false
    });
    renderer.shadowMap.enabled = false;

    if (window.AntiAliasingManager && typeof window.AntiAliasingManager.applySettings === 'function') {
        window.AntiAliasingManager.applySettings(renderer, typeof antialiasingMode !== 'undefined' ? antialiasingMode : undefined);
    }
    if (typeof window.updateAntiAliasingStatusUI === 'function') {
        window.updateAntiAliasingStatusUI();
    }

    console.log("%c[Renderer] Using WebGL 2 context (" + activePowerPref + ")", "color: #00ffff; font-weight: bold;");

    if (typeof window.updateGpuDetectionUI === 'function') {
        window.updateGpuDetectionUI();
    }

    const ambientIntensity = 0.85;
    const dirIntensity = 1.15;
    const hemiIntensity = 0.85;
    const fillIntensity = 0.5;

    renderer.setSize(container.clientWidth, container.clientHeight);
    updatePixelRatio();
    renderer.setClearColor(scene.fog.color);
    container.appendChild(renderer.domElement);

    // Ánh sáng môi trường dịu nhẹ, cân bằng phổ RGB tránh làm mất màu/đen ngòm nửa dưới quả bóng
    const ambientLight = new THREE.AmbientLight(0x3a4866, ambientIntensity);
    scene.add(ambientLight);

    // Ánh sáng bán cầu (HemisphereLight): Trời dịu chiếu xuống, mặt sàn neon hắt lên đáy bóng khử sạch bóng đen
    const hemiLight = new THREE.HemisphereLight(0x7799cc, 0x334466, hemiIntensity);
    hemiLight.position.set(0, 20, 0);
    scene.add(hemiLight);

    // Ánh sáng định hướng chính: Chiếu xiên tự nhiên từ trước-trên xuống, ánh sáng trắng ngả xanh dịu, không chói gắt
    const dirLight = new THREE.DirectionalLight(0xe8f6ff, dirIntensity);
    dirLight.position.set(5, 16, 12);
    scene.add(dirLight);

    // Ánh sáng phụ (Fill Light): Bù sáng nhẹ từ phía dưới-trước để nửa dưới quả bóng luôn rõ ràng, chuyển sắc mượt mà
    const fillLight = new THREE.DirectionalLight(0x335577, fillIntensity);
    fillLight.position.set(-5, -8, 8);
    scene.add(fillLight);

    // --- KHỞI TẠO CÁC MANAGER HIỆU ỨNG & CAMERA ---
    if (typeof GameEffectsManager !== 'undefined') GameEffectsManager.init(scene);
    if (typeof GameCameraManager !== 'undefined') GameCameraManager.init(camera);

    // --- HẠT NỀN NEON DUST ---
    initParticles();
    initBoundaries();

    // Bóng Neon
    createBall(); // Khởi tạo bóng cùng với hiệu ứng phát sáng

    if (typeof window.updateEnvironment === 'function') {
        window.updateEnvironment();
    }

    spawnTile(true);
    const initialSpawnLimit = Math.min(typeof blocksAheadLimit !== 'undefined' ? blocksAheadLimit : 8, 10);
    while (tiles.length < initialSpawnLimit) {
        const spawned = spawnTile(false);
        if (spawned === false) break;
    }

    if (tiles[0] && tiles[0].userData.centerMesh) {
        tiles[0].userData.centerMesh.visible = true;
        if (tiles[0].userData.centerMesh.material) tiles[0].userData.centerMesh.material.opacity = 1.0;
        tiles[0].userData.centerMeshFade = true;
        if (tiles[0].userData.isVortexTile) {
            const startColor = (typeof dynamicColorsEnabled !== 'undefined' && dynamicColorsEnabled && typeof currentFrameHex !== 'undefined') ? currentFrameHex : (tiles[0].userData.themeColor || 0xffaa00);
            if (typeof triggerShockwave === 'function') {
                triggerShockwave(tiles[0], startColor, 1.0, currentTileScale, 0);
            } else if (window.GameEffectsManager && typeof window.GameEffectsManager.triggerShockwave === 'function') {
                window.GameEffectsManager.triggerShockwave(tiles[0], startColor, 1.0, currentTileScale, 0);
            }
        }
    }

    jumpStartRawZ = tiles[0].position.z;
    calculateNextParabola(0);
    if (typeof window.updateBackgroundStyle === 'function') {
        window.updateBackgroundStyle();
    }

    // Tiền biên dịch toàn bộ Shader trên GPU tránh drop FPS khi vào nhịp (tách sang frame kế tiếp để không nghẽn Intro)
    await waitIntroFrames(1);
    if (typeof prewarmAllGpuShaders === 'function') {
        prewarmAllGpuShaders(renderer, scene, camera);
    }

    // --- SỰ KIỆN ĐIỀU KHIỂN (MOUSE & TOUCH) ---
    let isTouchActive = false;

    window.addEventListener('mousedown', (e) => {
        if (isTouchActive) return;
        if (e.button !== 0) return; // Chỉ cho phép chuột trái điều khiển
        if (isPlaying && !(typeof isVictoryTransition !== 'undefined' && isVictoryTransition) && canUsePointerLockControl() && !isPointerLockActive()) {
            requestGameplayPointerLock();
        }
        if (isPointerLockActive()) {
            if (window.EasyModeManager) window.EasyModeManager.triggerPressEffect();
            return;
        }
        isMouseDown = true;
        lastInputX = e.clientX;
        window.absoluteControlCenter = e.clientX;
        if (!isRelativePC) onInputMove(e.clientX);
        if (window.EasyModeManager) window.EasyModeManager.triggerPressEffect();
    });

    window.addEventListener('mouseup', (e) => {
        if (isTouchActive) return;
        if (e.button !== 0) return; // Chỉ xử lý nhả chuột trái
        isMouseDown = false;
    });

    window.addEventListener('mousemove', (e) => {
        if (isTouchActive) return;
        if (isPointerLockActive()) {
            if (!(typeof isRelativePC !== 'undefined' && isRelativePC)) {
                handlePointerLockMove(e);
                return;
            }
            releaseGameplayPointerLock();
        }
        if (isRelativePC) {
            // Kiểm tra xem chuột trái có đang được nhấn giữ thực tế không
            const isLeftDown = (e.buttons !== undefined) ? (e.buttons & 1) === 1 : isMouseDown;
            if (isLeftDown) {
                // Nếu chuột đang giữ nhưng flag isMouseDown là false (ví dụ: bị lỡ sự kiện mousedown)
                // thiết lập lại để tránh di chuyển nhảy vị trí đột ngột
                if (!isMouseDown) {
                    isMouseDown = true;
                    lastInputX = e.clientX;
                    return;
                }
                if (isPlaying && !isFailTransition && !(typeof isHoldExitTransition !== 'undefined' && isHoldExitTransition) && !(window.AutoplayManager && window.AutoplayManager.shouldBypassInput())) {
                    let deltaX = e.clientX - lastInputX;
                    if (typeof invertControlsEnabled !== 'undefined' && invertControlsEnabled) {
                        deltaX = -deltaX;
                    }
                    if (typeof window.cachedControlWidth === 'undefined') window.cachedControlWidth = Math.min(window.innerWidth, window.innerHeight * 0.83);
                    ballTargetX = Math.max(-6.75, Math.min(6.75, ballTargetX + (deltaX / window.cachedControlWidth) * 13.5 * sensitivity));
                }
                lastInputX = e.clientX;
            } else {
                isMouseDown = false;
            }
        } else {
            onInputMove(e.clientX);
            lastInputX = e.clientX;
        }
    });

    window.addEventListener('blur', () => {
        isMouseDown = false;
    });

    window.addEventListener('touchstart', (e) => {
        isTouchActive = true;
        lastInputX = e.touches[0].clientX;
        window.absoluteControlCenter = e.touches[0].clientX;
        if (window.EasyModeManager) window.EasyModeManager.triggerPressEffect();
    }, { passive: true });

    window.addEventListener('touchend', (e) => {
        if (e.touches.length > 0) {
            lastInputX = e.touches[0].clientX;
        } else {
            setTimeout(() => isTouchActive = false, 500);
        }
    });

    window.addEventListener('touchmove', (e) => {
        if (!isPlaying || isFailTransition || (typeof isHoldExitTransition !== 'undefined' && isHoldExitTransition) || (window.AutoplayManager && window.AutoplayManager.shouldBypassInput())) {
            if (e.touches.length > 0) lastInputX = e.touches[0].clientX;
            return;
        }
        e.preventDefault();
        const currentX = e.touches[0].clientX;
        let deltaX = currentX - lastInputX;
        if (typeof invertControlsEnabled !== 'undefined' && invertControlsEnabled) {
            deltaX = -deltaX;
        }
        lastInputX = currentX;
        if (typeof window.cachedControlWidth === 'undefined') window.cachedControlWidth = Math.min(window.innerWidth, window.innerHeight * 0.83);
        ballTargetX = Math.max(-6.75, Math.min(6.75, ballTargetX + (deltaX / window.cachedControlWidth) * 13.5 * sensitivity));
    }, { passive: false });

    window.addEventListener('resize', onWindowResize);

    const onPointerLockChange = () => {
        const isLocked = isPointerLockActive();
        if (isLocked) {
            isMouseDown = false;
            if (window.DEBUG_POINTERLOCK) {
                console.log('[PointerLock] ĐÃ khóa');
            }
            if (!isPlaying || (typeof isVictoryTransition !== 'undefined' && isVictoryTransition)) {
                releaseGameplayPointerLock();
            }
        } else {
            const wasExpected = pointerLockExitExpected;
            pointerLockExitExpected = false;
            if (window.DEBUG_POINTERLOCK) {
                console.log(`[PointerLock] MẤT khóa (game chủ động: ${wasExpected}, isPlaying: ${isPlaying})`);
            }
            if (wasExpected) {
                return;
            }
            if (isPlaying && !(typeof isVictoryTransition !== 'undefined' && isVictoryTransition) && (typeof pointerLockControlEnabled !== 'undefined' && pointerLockControlEnabled)) {
                pauseGame();
            }
        }
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('mozpointerlockchange', onPointerLockChange);
    document.addEventListener('webkitpointerlockchange', onPointerLockChange);

    const onPointerLockError = (e) => {
        console.warn('[PointerLock] pointerlockerror encountered, falling back to standard mouse control:', e);
    };
    document.addEventListener('pointerlockerror', onPointerLockError);
    document.addEventListener('mozpointerlockerror', onPointerLockError);
    document.addEventListener('webkitpointerlockerror', onPointerLockError);

    // Phím ESC và Nút thoát nhanh
    window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && typeof autoFullscreenEnabled !== 'undefined' && autoFullscreenEnabled && window.enteredByAutoFullscreen) {
            e.preventDefault();
        }
        keys[e.key] = true;
    });
    window.addEventListener('keyup', (e) => keys[e.key] = false);

    // Đăng ký sự kiện hold cho nút thoát nhanh (Autoplay Back)
    autoplayBackBtn.addEventListener('mousedown', () => isHoldingBtn = true);
    autoplayBackBtn.addEventListener('mouseup', () => isHoldingBtn = false);
    autoplayBackBtn.addEventListener('mouseleave', () => isHoldingBtn = false);
    autoplayBackBtn.addEventListener('touchstart', (e) => { e.preventDefault(); isHoldingBtn = true; }, { passive: false });
    autoplayBackBtn.addEventListener('touchend', () => isHoldingBtn = false);

    // --- LOGIC CHUYỂN TAB CHÍNH (HOME / SETTINGS) ---
    const mainNavContainer = document.querySelector('.main-nav-tabs-container');
    const mainNavBtns = Array.from(document.querySelectorAll('.nav-btn'));
    const panelHome = document.getElementById('panel-home');
    const panelSettings = document.getElementById('panel-settings');
    const panelMusic = document.getElementById('panel-music');
    const panelPersonalize = document.getElementById('panel-personalize');
    const panelAccount = document.getElementById('panel-account');

    const navPanelMap = {
        'nav-home': panelHome,
        'nav-personalize': panelPersonalize,
        'nav-music': panelMusic,
        'nav-account': panelAccount,
        'nav-settings': panelSettings
    };
    const allMainPanes = Object.values(navPanelMap).filter(Boolean);

    if (window.UIAnimator && typeof window.UIAnimator.syncAllTabIndicators === 'function') {
        setTimeout(() => window.UIAnimator.syncAllTabIndicators(true), 0);
    }

    mainNavBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const targetPane = navPanelMap[btn.id] || null;

            if (typeof window.updateMainMenuTheme === 'function') {
                window.updateMainMenuTheme();
            }

            if (window.UIAnimator && typeof window.UIAnimator.switchDirectionalTab === 'function' && targetPane) {
                window.UIAnimator.switchDirectionalTab({
                    tabsContainer: mainNavContainer,
                    buttons: mainNavBtns,
                    targetBtn: btn,
                    panes: allMainPanes,
                    targetPane,
                    variant: 'main',
                    slideOffset: 24,
                    exitOffset: 20,
                    exitDuration: 95,
                    duration: 210,
                    staggerStep: 18,
                    maxAnimated: 14,
                    onBeforeShow: () => {
                        if (btn.id === 'nav-settings' && typeof window.applyPlatformUIAdjustments === 'function') {
                            window.applyPlatformUIAdjustments();
                        }
                    },
                    getStaggerSelector: (el) => {
                        if (el.id === 'panel-settings') return '.tab-pane:not(.hidden) > *';
                        if (el.id === 'panel-personalize') return '#personalize-tab-contents .tab-pane:not(.hidden) label';
                        if (el.id === 'panel-account') return '#subtab-content-account:not(.hidden) > *, #subtab-content-manage:not(.hidden) > *';
                        return null;
                    },
                    onAfterShow: () => {
                        if ((btn.id === 'nav-personalize' || btn.id === 'nav-settings' || btn.id === 'nav-account') && typeof window.UIAnimator.syncAllTabIndicators === 'function') {
                            window.UIAnimator.syncAllTabIndicators(true);
                        }
                        if (typeof window.adjustTabsKerning === 'function') {
                            window.adjustTabsKerning();
                        }
                    }
                });
            } else {
                mainNavBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                allMainPanes.forEach(pane => {
                    if (pane === targetPane) {
                        if (btn.id === 'nav-settings' && typeof window.applyPlatformUIAdjustments === 'function') {
                            window.applyPlatformUIAdjustments();
                        }
                        pane.classList.remove('hidden');
                        pane.style.opacity = 1;
                        pane.style.transform = 'none';
                    } else {
                        pane.classList.add('hidden');
                    }
                });
            }

            if (typeof window.adjustTabsKerning === 'function') {
                setTimeout(window.adjustTabsKerning, 50);
            }

            if (typeof window.updateActiveTabIndicator === 'function') {
                window.updateActiveTabIndicator(btn.id);
            }

            // Lô-gic điều khiển nhạc khi chuyển Tab (Fade In/Out)
            if (btn.id === 'nav-music') {
                if (typeof window.MusicPlayer !== 'undefined') {
                    if (!window.MusicPlayer.isPlaying) {
                        window.MusicPlayer.togglePlay(true); // true = Bật Fade-in
                    }
                }
            } else {
                if (typeof window.MusicPlayer !== 'undefined' && window.MusicPlayer.isPlaying) {
                    // Bật Cross-fade: Trả lại tiếng nhạc nền song song với việc tắt dần nhạc phát trong Player
                    if (typeof audioCtx !== 'undefined' && audioCtx && typeof menuGainNode !== 'undefined' && menuGainNode && (typeof currentPreviewIndex === 'undefined' || currentPreviewIndex === -1)) {
                        const now = audioCtx.currentTime;
                        menuGainNode.gain.cancelScheduledValues(now);
                        menuGainNode.gain.setValueAtTime(menuGainNode.gain.value, now);
                        menuGainNode.gain.linearRampToValueAtTime(getMenuTargetVolume(), now + 0.5);
                        const isIntroVisible = typeof window.isIntroActive === 'function' ? window.isIntroActive() : !window.introCompleted;
                        if (!isIntroVisible && typeof menuAudio !== 'undefined' && menuAudio) {
                            const playPromise = menuAudio.play();
                            if (playPromise !== undefined) {
                                playPromise.catch(e => { setTimeout(() => { menuAudio.play().catch(() => { }); }, 50); });
                            }
                        }
                    } else if (typeof menuAudio !== 'undefined' && menuAudio && (typeof currentPreviewIndex === 'undefined' || currentPreviewIndex === -1)) {
                        menuAudio.volume = getMenuTargetVolume();
                        const isIntroVisible = typeof window.isIntroActive === 'function' ? window.isIntroActive() : !window.introCompleted;
                        if (!isIntroVisible) {
                            const playPromise = menuAudio.play();
                            if (playPromise !== undefined) {
                                playPromise.catch(e => { setTimeout(() => { menuAudio.play().catch(() => { }); }, 50); });
                            }
                        }
                    }
                    window.MusicPlayer.fadeOutAndStop();
                } else {
                    if (typeof audioCtx !== 'undefined' && audioCtx && typeof menuGainNode !== 'undefined' && menuGainNode && (typeof currentPreviewIndex === 'undefined' || currentPreviewIndex === -1)) {
                        const now = audioCtx.currentTime;
                        menuGainNode.gain.cancelScheduledValues(now);
                        menuGainNode.gain.setValueAtTime(menuGainNode.gain.value, now);
                        menuGainNode.gain.linearRampToValueAtTime(getMenuTargetVolume(), now + 0.5);
                        const isIntroVisible = typeof window.isIntroActive === 'function' ? window.isIntroActive() : !window.introCompleted;
                        if (!isIntroVisible && typeof menuAudio !== 'undefined' && menuAudio) {
                            const playPromise = menuAudio.play();
                            if (playPromise !== undefined) {
                                playPromise.catch(e => { setTimeout(() => { menuAudio.play().catch(() => { }); }, 50); });
                            }
                        }
                    }
                }
            }
        });
    });

    // --- LOGIC CHO MENU RÚT GỌN TRÊN DI ĐỘNG (MOBILE HAMBURGER DROPDOWN) ---
    const menuToggle = document.getElementById('nav-menu-toggle');
    const dropdownMenu = document.getElementById('nav-dropdown-menu');
    if (menuToggle && dropdownMenu) {
        menuToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            const willShow = dropdownMenu.classList.contains('hidden');
            if (willShow) {
                if (window.UIAnimator && typeof window.UIAnimator.openDropdown === 'function') {
                    window.UIAnimator.openDropdown(dropdownMenu, { y: -10, duration: 190 });
                } else {
                    dropdownMenu.classList.remove('hidden');
                    if (typeof anime !== 'undefined' && (typeof uiAnimationsEnabled === 'undefined' || uiAnimationsEnabled)) {
                        anime.remove(dropdownMenu);
                        anime({
                            targets: dropdownMenu,
                            opacity: [0, 1],
                            translateY: [-10, 0],
                            duration: 200,
                            easing: 'easeOutQuad'
                        });
                    } else {
                        dropdownMenu.style.opacity = 1;
                        dropdownMenu.style.transform = 'none';
                    }
                }
            } else {
                if (window.UIAnimator && typeof window.UIAnimator.closeDropdown === 'function') {
                    window.UIAnimator.closeDropdown(dropdownMenu);
                } else {
                    dropdownMenu.classList.add('hidden');
                }
            }
        });

        // Đóng dropdown khi click ra ngoài
        document.addEventListener('click', () => {
            if (window.UIAnimator && typeof window.UIAnimator.closeDropdown === 'function') {
                window.UIAnimator.closeDropdown(dropdownMenu);
            } else {
                dropdownMenu.classList.add('hidden');
            }
        });

        // Bắt sự kiện click các nút trong dropdown menu
        const dropdownBtns = dropdownMenu.querySelectorAll('.dropdown-nav-btn');
        dropdownBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const targetId = btn.dataset.target;
                const targetBtn = document.getElementById(targetId);
                if (targetBtn) {
                    targetBtn.click(); // Giả lập click nút tab chính tương ứng
                }
                if (window.UIAnimator && typeof window.UIAnimator.closeDropdown === 'function') {
                    window.UIAnimator.closeDropdown(dropdownMenu);
                } else {
                    dropdownMenu.classList.add('hidden');
                }
            });
        });
    }

    // Hàm cập nhật trạng thái hiển thị của tab hiện tại trên header di động
    window.updateActiveTabIndicator = function (activeBtnId) {
        const activeBtn = document.getElementById(activeBtnId);
        const activeText = document.getElementById('active-tab-text');
        const activeIcon = document.getElementById('active-tab-icon');
        if (!activeBtn || !activeText || !activeIcon) return;

        const textSpan = activeBtn.querySelector('span');
        if (textSpan) {
            activeText.textContent = textSpan.textContent;
            activeText.setAttribute('data-i18n', textSpan.getAttribute('data-i18n') || '');
        }

        const svg = activeBtn.querySelector('svg');
        if (svg) {
            activeIcon.innerHTML = svg.outerHTML;
            const nestedSvg = activeIcon.querySelector('svg');
            if (nestedSvg) {
                // Đảm bảo icon trên header di động nhỏ và đồng bộ màu
                nestedSvg.setAttribute('class', 'w-4 h-4 text-cyan-400');
                nestedSvg.style.width = '16px';
                nestedSvg.style.height = '16px';
            }
        }
        if (window.UIAnimator && typeof window.UIAnimator.popElement === 'function') {
            window.UIAnimator.popElement(activeIcon, { peakScale: 1.15, duration: 240 });
        }
    };

    // Khởi tạo trạng thái ban đầu cho indicator di động
    if (window.updateActiveTabIndicator) {
        window.updateActiveTabIndicator('nav-home');
    }

    // --- LOGIC CHUYỂN TAB CÀI ĐẶT ---
    const settingsTabsContainer = document.querySelector('.settings-tabs-container');
    const settingTabBtns = Array.from(document.querySelectorAll('#panel-settings .tab-btn'));
    const settingTabPanes = Array.from(document.querySelectorAll('#panel-settings .tab-pane'));
    settingTabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (settingsTabsContainer && settingsTabsContainer._wasDragged) return;
            const targetId = btn.dataset.tab;
            const targetPane = document.getElementById(targetId);
            if (!targetPane) return;

            if (window.UIAnimator && typeof window.UIAnimator.switchDirectionalTab === 'function') {
                window.UIAnimator.switchDirectionalTab({
                    tabsContainer: settingsTabsContainer,
                    buttons: settingTabBtns,
                    targetBtn: btn,
                    panes: settingTabPanes,
                    targetPane,
                    scrollContainer: targetPane.parentElement,
                    variant: 'subtab',
                    slideOffset: 20,
                    exitOffset: 16,
                    exitDuration: 85,
                    duration: 190,
                    staggerSelector: ':scope > *',
                    staggerStep: 16,
                    maxAnimated: 12,
                    onBeforeShow: () => {
                        if (targetId === 'tab-storage' && typeof window.renderStorageList === 'function') {
                            window.renderStorageList();
                        }
                    },
                    onAfterShow: () => {
                        if (typeof window.adjustTabsKerning === 'function') {
                            window.adjustTabsKerning();
                        }
                    }
                });
            } else {
                settingTabBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');

                settingTabPanes.forEach(pane => {
                    pane.classList.add('hidden');
                    pane.classList.remove('active');
                });
                if (targetId === 'tab-storage' && typeof window.renderStorageList === 'function') {
                    window.renderStorageList();
                }
                targetPane.classList.remove('hidden');
                targetPane.classList.add('active');
                targetPane.style.opacity = 1;
                targetPane.style.transform = 'none';
            }

            if (typeof window.adjustTabsKerning === 'function') {
                setTimeout(window.adjustTabsKerning, 50);
            }
        });
    });

    // --- ĐỒNG BỘ GIÁ TRỊ TỪ LOCALSTORAGE VÀO DOM ---
    if (togglePerfMode) togglePerfMode.checked = performanceModeEnabled;
    const qualityRadio = document.querySelector(`input[name="graphics-quality"][value="${currentGraphicsQuality}"]`);
    if (qualityRadio) qualityRadio.checked = true;





    if (toggleShockwaves) toggleShockwaves.checked = shockwavesEnabled;
    if (toggleRelativePC) toggleRelativePC.checked = isRelativePC;
    if (togglePointerLock) togglePointerLock.checked = pointerLockControlEnabled;
    if (typeof toggleRawInput !== 'undefined' && toggleRawInput) toggleRawInput.checked = rawInputEnabled;
    if (typeof antialiasingModeSelect !== 'undefined' && antialiasingModeSelect && typeof antialiasingMode !== 'undefined') {
        antialiasingModeSelect.value = antialiasingMode;
    }
    if (toggleAntialiasing) toggleAntialiasing.checked = antialiasingEnabled;
    if (typeof window.updateAntiAliasingStatusUI === 'function') window.updateAntiAliasingStatusUI();
    if (toggleDynamicColors) toggleDynamicColors.checked = dynamicColorsEnabled;
    if (toggleBgParticles) toggleBgParticles.checked = bgParticlesEnabled;
    if (toggleTileBounce) toggleTileBounce.checked = tileBounceEnabled;
    if (typeof toggleDynamicBounceSpeed !== 'undefined' && toggleDynamicBounceSpeed) toggleDynamicBounceSpeed.checked = (typeof dynamicBounceSpeedEnabled !== 'undefined' ? dynamicBounceSpeedEnabled : false);
    if (typeof toggleBlockShatter !== 'undefined' && toggleBlockShatter) toggleBlockShatter.checked = (typeof blockShatterEnabled !== 'undefined' ? blockShatterEnabled : true);
    if (typeof toggleUiAnimations !== 'undefined' && toggleUiAnimations) toggleUiAnimations.checked = (typeof uiAnimationsEnabled !== 'undefined' ? uiAnimationsEnabled : true);
    if (spawnAnimationSelect) spawnAnimationSelect.value = spawnAnimationMode;
    if (typeof limitBeatmapAudioSelect !== 'undefined' && limitBeatmapAudioSelect) limitBeatmapAudioSelect.value = limitBeatmapAudioCount;

    if (sensitivitySlider) sensitivitySlider.value = sensitivity;
    if (typeof tileDetailSlider !== 'undefined' && tileDetailSlider) tileDetailSlider.value = typeof tileDetailScale !== 'undefined' ? tileDetailScale : 1.0;
    if (blocksAheadSlider) blocksAheadSlider.value = blocksAheadLimit;
    if (blocksBehindSlider) blocksBehindSlider.value = blocksBehindLimit;
    if (typeof window.updateFpsSyncUI === 'function') {
        window.updateFpsSyncUI();
    }
    if (menuVolumeSlider) menuVolumeSlider.value = menuVolume;
    if (typeof playSfxVolumeSlider !== 'undefined' && playSfxVolumeSlider) playSfxVolumeSlider.value = typeof playSfxVolume !== 'undefined' ? playSfxVolume : 0.8;
    if (typeof previewVolumeSlider !== 'undefined' && previewVolumeSlider) previewVolumeSlider.value = typeof previewVolume !== 'undefined' ? previewVolume : 0.6
    if (typeof pregameVolumeSlider !== 'undefined' && pregameVolumeSlider) pregameVolumeSlider.value = typeof pregameVolume !== 'undefined' ? pregameVolume : 0.8;
    if (gameVolumeSlider) gameVolumeSlider.value = gameVolume;
    if (roundVolumeSlider) roundVolumeSlider.value = roundVolume;
    if (uiVolumeSlider) uiVolumeSlider.value = uiVolume;
    if (typeof breakBlockVolumeSlider !== 'undefined' && breakBlockVolumeSlider) breakBlockVolumeSlider.value = typeof breakBlockVolume !== 'undefined' ? breakBlockVolume : 0.8;
    if (toggleRelativePC) toggleRelativePC.checked = isRelativePC;
    if (togglePointerLock) togglePointerLock.checked = pointerLockControlEnabled;

    // ĐỒNG BỘ UI SETTINGS TRƯỚC KHI APPLY
    if (toggleTileBounce) toggleTileBounce.checked = tileBounceEnabled;
    if (typeof toggleDynamicBounceSpeed !== 'undefined' && toggleDynamicBounceSpeed) toggleDynamicBounceSpeed.checked = (typeof dynamicBounceSpeedEnabled !== 'undefined' ? dynamicBounceSpeedEnabled : false);
    if (typeof toggleUiAnimations !== 'undefined' && toggleUiAnimations) toggleUiAnimations.checked = (typeof uiAnimationsEnabled !== 'undefined' ? uiAnimationsEnabled : true);
    if (spawnAnimationSelect) spawnAnimationSelect.value = spawnAnimationMode;
    if (typeof limitBeatmapAudioSelect !== 'undefined' && limitBeatmapAudioSelect) limitBeatmapAudioSelect.value = limitBeatmapAudioCount;
    if (toggleBallGlow) toggleBallGlow.checked = ballGlowEnabled;
    if (toggleBallTrail) toggleBallTrail.checked = ballTrailEnabled;
    if (toggleShowBoundaries) toggleShowBoundaries.checked = showBoundariesEnabled;
    if (typeof toggleAdvancedBoundaries !== 'undefined' && toggleAdvancedBoundaries) toggleAdvancedBoundaries.checked = advancedBoundariesEnabled;
    if (togglePreservePitch) togglePreservePitch.checked = preservePitchEnabled;
    if (sensitivitySlider) sensitivitySlider.value = sensitivity;
    if (typeof tileDetailSlider !== 'undefined' && tileDetailSlider) tileDetailSlider.value = typeof tileDetailScale !== 'undefined' ? tileDetailScale : 1.0;

    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const pcRelativeContainer = document.getElementById('pc-relative-container');
    const pcPointerLockContainer = document.getElementById('pc-pointer-lock-container');
    const rawInputContainer = document.getElementById('raw-input-container');
    if (isMobile) {
        if (pcRelativeContainer) pcRelativeContainer.style.display = 'none';
        if (pcPointerLockContainer) pcPointerLockContainer.style.display = 'none';
        if (rawInputContainer) rawInputContainer.style.display = 'none';
    }

    if (sfxVolumeSlider) sfxVolumeSlider.value = sfxVolume;

    if (togglePointerLock && !togglePointerLock._hasPointerLockListener) {
        togglePointerLock._hasPointerLockListener = true;
        togglePointerLock.checked = pointerLockControlEnabled;
        togglePointerLock.addEventListener('change', () => {
            pointerLockControlEnabled = togglePointerLock.checked;
            localStorage.setItem('pointerLockControlEnabled', pointerLockControlEnabled ? 'true' : 'false');
            if (!pointerLockControlEnabled) {
                releaseGameplayPointerLock();
            }
        });
    }

    applySettings();
    updateBackgroundStyle();
}



// --- BACKGROUND STYLES IMPLEMENTATION ---
function getDifficultyBackgroundHex() {
    const isAsian = (window.AsianModeManager && window.AsianModeManager.isEnabled) ||
        (typeof window.getActiveDifficultyMode === 'function' && window.getActiveDifficultyMode() === 'asian');
    const isHard = (window.HardModeManager && window.HardModeManager.isEnabled) ||
        (typeof window.getActiveDifficultyMode === 'function' && window.getActiveDifficultyMode() === 'hard');
    const isEasy = (window.EasyModeManager && window.EasyModeManager.isEnabled) ||
        (typeof window.getActiveDifficultyMode === 'function' && window.getActiveDifficultyMode() === 'easy');

    if (isAsian) return 0xff1838; // Crimson Red
    if (isHard) return 0xff5500;  // Flame Orange
    if (isEasy) return 0x10b981;  // Emerald Green
    return 0x00e5ff;              // Neon Cyan (Normal)
}

function computeTintedBgColor(hex, scale, baseGray, outColor) {
    outColor.setHex(hex).multiplyScalar(scale);
    outColor.r += baseGray;
    outColor.g += baseGray;
    outColor.b += baseGray;
}

function applyFogAndClearColor(colorObj) {
    if (scene && scene.fog) {
        scene.fog.color.copy(colorObj);
        scene.fog.density = 0.012;
        const fogHex = scene.fog.color.getHex();
        if (renderer && _lastSetClearColorHex !== fogHex) {
            _lastSetClearColorHex = fogHex;
            renderer.setClearColor(scene.fog.color);
        }
    } else if (renderer) {
        const hex = colorObj.getHex();
        if (_lastSetClearColorHex !== hex) {
            _lastSetClearColorHex = hex;
            renderer.setClearColor(colorObj);
        }
    }
}

function syncLedBoardGridResolution() {
    if (!ledBoardUniforms) return;
    const isLow = (typeof performanceModeEnabled !== 'undefined' && performanceModeEnabled) ||
        (typeof currentGraphicsQuality !== 'undefined' && currentGraphicsQuality === 'simple');
    const cols = isLow ? 22.0 : 34.0;
    const rows = isLow ? 10.0 : 16.0;
    if (ledBoardUniforms.uGridSize.value.x !== cols || ledBoardUniforms.uGridSize.value.y !== rows) {
        ledBoardUniforms.uGridSize.value.set(cols, rows);
    }
}

function ensureLedBoardMesh() {
    if (!scene) return null;
    if (ledBoardMesh) {
        if (ledBoardMesh.parent !== scene) scene.add(ledBoardMesh);
        syncLedBoardGridResolution();
        return ledBoardMesh;
    }

    ledBoardUniforms = {
        uTime: { value: 0.0 },
        uPulse: { value: 0.0 },
        uGridSize: { value: new THREE.Vector2(34.0, 16.0) },
        uBgColor: { value: new THREE.Color(0x020714) }
    };
    syncLedBoardGridResolution();

    // Single lightweight GPU quad rendered behind all 3D geometry (Zero-GC, 1 draw call)
    const boardGeo = new THREE.PlaneGeometry(250, 120);
    const boardMat = new THREE.ShaderMaterial({
        uniforms: ledBoardUniforms,
        vertexShader: `
            varying vec2 vUv;
            void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform float uPulse;
            uniform vec2 uGridSize;
            uniform vec3 uBgColor;
            varying vec2 vUv;

            float hash21(vec2 p) {
                p = fract(p * vec2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return fract(p.x * p.y);
            }

            void main() {
                vec2 gv = vUv * uGridSize;
                vec2 cellId = floor(gv);
                vec2 f = fract(gv) - 0.5;

                // Fine sub-grid lines (subtle blueprint/HUD coordinate lattice)
                vec2 subGrid = abs(fract(gv * 2.0) - 0.5);
                float microGrid = smoothstep(0.47, 0.5, max(subGrid.x, subGrid.y)) * 0.08;

                // Seamless 45-degree PCB circuit trace Truchet routing per cell
                float h = hash21(cellId);
                vec2 pf = f;
                if (h > 0.5) pf.x = -pf.x;

                float dTrace1 = abs((pf.x + pf.y) - 0.5);
                float dTrace2 = abs((pf.x + pf.y) + 0.5);
                float dTrace = min(dTrace1, dTrace2);
                float traceCore = smoothstep(0.055, 0.015, dTrace);
                float traceGlow = smoothstep(0.16, 0.02, dTrace) * 0.22;

                // IC microchips & glowing solder vias at select nodes
                float isChip = step(0.76, h);
                float chipDist = max(abs(f.x), abs(f.y));
                float chipBody = smoothstep(0.24, 0.21, chipDist) * isChip;
                float chipBorder = smoothstep(0.26, 0.23, chipDist) * (1.0 - smoothstep(0.21, 0.18, chipDist)) * isChip;
                float viaDist = min(length(f - vec2(0.0, 0.5)), length(f - vec2(0.5, 0.0)));
                float viaNode = smoothstep(0.10, 0.04, viaDist);

                // Racing data signal packets flowing along circuit buses
                float phase = h * 6.2831;
                float flowCoord = (pf.x - pf.y) * 0.5 + uTime * (0.45 + 0.35 * step(0.6, h)) + h * 4.0;
                float packet = pow(max(0.0, sin(flowCoord * 3.14159 + phase)), 8.0) * traceCore;

                // Horizontal high-speed data bus rails & sweeping tech scanline
                float busMask = smoothstep(0.022, 0.004, abs(fract(vUv.y * 6.0) - 0.5));
                float busPacket = smoothstep(0.92, 0.995, sin(vUv.x * 18.0 - uTime * 3.8 + floor(vUv.y * 6.0) * 2.1)) * busMask;
                float scanWave = exp(-abs(fract(uTime * 0.14) - vUv.x) * 14.0) * 0.12;

                // Subtle central HUD holographic tech reticle
                vec2 centered = (vUv - vec2(0.5, 0.44)) * vec2(1.9, 1.0);
                float r = length(centered);
                float hudRing = smoothstep(0.008, 0.001, abs(r - 0.34)) * 0.28
                              + smoothstep(0.005, 0.001, abs(r - 0.48)) * 0.16;

                vec3 cyanTech = vec3(0.0, 0.88, 1.0);
                vec3 blueTech = vec3(0.12, 0.42, 0.98);
                vec3 accentTech = vec3(0.25, 0.98, 0.85);

                vec3 col = uBgColor;
                col += blueTech * microGrid;
                col = mix(col, vec3(0.012, 0.045, 0.11), chipBody * 0.85);
                col += blueTech * (traceCore * 0.28 + traceGlow * 0.45 + chipBorder * 0.45);
                col += cyanTech * (viaNode * (0.40 + 0.25 * uPulse) + hudRing * (0.65 + 0.35 * uPulse));
                col += accentTech * (packet * (0.65 + 0.55 * uPulse) + busPacket * 0.75);
                col += cyanTech * (scanWave * (0.4 + traceCore));

                float edgeFade = smoothstep(0.0, 0.10, vUv.x) * smoothstep(1.0, 0.90, vUv.x)
                               * smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);

                gl_FragColor = vec4(mix(uBgColor, col, edgeFade), 1.0);
            }
        `,
        fog: false,
        depthTest: false,
        depthWrite: false,
        transparent: false
    });

    ledBoardMesh = new THREE.Mesh(boardGeo, boardMat);
    ledBoardMesh.renderOrder = -100;
    ledBoardMesh.frustumCulled = false;
    ledBoardMesh.position.set(0, 28, (camera ? camera.position.z : 10) - 175);
    ledBoardMesh.updateMatrix();
    ledBoardMesh.matrixAutoUpdate = false;
    ledBoardMesh.visible = false;
    scene.add(ledBoardMesh);
    return ledBoardMesh;
}

const SEASON_BACKGROUND_COLORS = {
    season_spring: 0x0b1b13,
    season_summer: 0x0a2012,
    season_autumn: 0x211006,
    season_winter: 0x0a1728
};

const SEASON_BACKGROUND_NAMES = {
    season_spring: 'spring',
    season_summer: 'summer',
    season_autumn: 'autumn',
    season_winter: 'winter'
};

let seasonalBackgroundCanvas = null;
let seasonalBackgroundContext = null;
let seasonalBackgroundTexture = null;
const seasonalBackgroundImages = Object.create(null);
const seasonalBackgroundImageLoads = new Set();
const seasonalBackgroundImageErrors = new Set();
const seasonalBackgroundRedrawsScheduled = new Set();

function scheduleSeasonalBackgroundRedraw(season) {
    const backgroundKey = `season_${season}`;
    if (selectedBackground !== backgroundKey || seasonalBackgroundRedrawsScheduled.has(season)) return;

    seasonalBackgroundRedrawsScheduled.add(season);
    requestAnimationFrame(() => {
        seasonalBackgroundRedrawsScheduled.delete(season);
        if (selectedBackground === backgroundKey) {
            drawSeasonalBackground(backgroundKey);
        }
    });
}

function getSeasonalBackgroundImage(season, layer) {
    const imageKey = `${season}/${layer}`;
    if (seasonalBackgroundImages[imageKey] || seasonalBackgroundImageErrors.has(imageKey)) {
        return seasonalBackgroundImages[imageKey] || null;
    }
    if (seasonalBackgroundImageLoads.has(imageKey)) return null;

    seasonalBackgroundImageLoads.add(imageKey);
    const image = new Image();
    image.onload = () => {
        seasonalBackgroundImageLoads.delete(imageKey);
        seasonalBackgroundImages[imageKey] = image;
        scheduleSeasonalBackgroundRedraw(season);
    };
    image.onerror = (error) => {
        seasonalBackgroundImageLoads.delete(imageKey);
        seasonalBackgroundImageErrors.add(imageKey);
        console.error(`[Seasonal BG] Failed to load ${image.src}`, error);
        scheduleSeasonalBackgroundRedraw(season);
    };
    image.src = `resources/seasons/assets/${season}/${layer}.webp`;
    return null;
}

function drawSeasonalBackground(backgroundKey) {
    const season = SEASON_BACKGROUND_NAMES[backgroundKey];
    const theme = season && window.SEASON_THEMES && window.SEASON_THEMES[season];
    if (!theme) {
        console.error(`[Seasonal BG] Missing theme data for "${backgroundKey}".`);
        return;
    }

    Object.keys(theme.layers).forEach((layer) => getSeasonalBackgroundImage(season, layer));
    const pendingPrefix = `${season}/`;
    let hasPendingImages = false;
    for (const imageKey of seasonalBackgroundImageLoads) {
        if (imageKey.startsWith(pendingPrefix)) {
            hasPendingImages = true;
            break;
        }
    }

    if (!seasonalBackgroundCanvas) {
        seasonalBackgroundCanvas = document.createElement('canvas');
        seasonalBackgroundContext = seasonalBackgroundCanvas.getContext('2d');
        if (!seasonalBackgroundContext) {
            throw new Error('Unable to create the seasonal background canvas context.');
        }
        seasonalBackgroundTexture = new THREE.CanvasTexture(seasonalBackgroundCanvas);
        seasonalBackgroundTexture.generateMipmaps = false;
        seasonalBackgroundTexture.minFilter = THREE.LinearFilter;
        if (THREE.SRGBColorSpace) {
            seasonalBackgroundTexture.colorSpace = THREE.SRGBColorSpace;
        } else if (THREE.sRGBEncoding) {
            seasonalBackgroundTexture.encoding = THREE.sRGBEncoding;
        }
    }

    const viewWidth = renderer && renderer.domElement.clientWidth
        ? renderer.domElement.clientWidth
        : window.innerWidth;
    const viewHeight = renderer && renderer.domElement.clientHeight
        ? renderer.domElement.clientHeight
        : window.innerHeight;
    // Keep interim uploads small while the seasonal layers are still loading.
    const maxTextureWidth = hasPendingImages ? 640 : 1920;
    const maxTextureHeight = hasPendingImages ? 360 : 1080;
    const outputScale = Math.min(1, maxTextureWidth / viewWidth, maxTextureHeight / viewHeight);
    const width = Math.max(1, Math.round(viewWidth * outputScale));
    const height = Math.max(1, Math.round(viewHeight * outputScale));
    if (seasonalBackgroundCanvas.width !== width) seasonalBackgroundCanvas.width = width;
    if (seasonalBackgroundCanvas.height !== height) seasonalBackgroundCanvas.height = height;

    const ctx = seasonalBackgroundContext;
    const scale = Math.max(width / 1920, Math.min(height / 1080, 1) * 0.5);
    const scaleX = height > width ? Math.min(scale, width / 1400) : scale;
    const mid = (width - 1920 * scaleX) / 2;
    const offsetY = height > width ? Math.max(0, height * 0.338 - theme.arc.top * scale) : 0;
    const centerX = (x) => mid + x * scaleX;
    const leftX = (x) => x * scaleX;
    const rightX = (x) => width - (1920 - x) * scaleX;
    const drawLayer = (key, positionX, layerScale = scale, layerOffsetY = offsetY, layerScaleX = layerScale) => {
        const bounds = theme.layers[key];
        if (!bounds) return;
        const image = getSeasonalBackgroundImage(season, key);
        if (!image) return;
        const [x, y, layerWidth, layerHeight] = bounds;
        ctx.drawImage(
            image,
            positionX(x),
            layerOffsetY + y * layerScale,
            layerWidth * layerScaleX,
            layerHeight * layerScale
        );
    };

    const sky = ctx.createLinearGradient(0, 0, 0, 300 * scale + offsetY);
    theme.sky.forEach(([stop, color]) => sky.addColorStop(stop, color));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    drawLayer('clouds', centerX, scale, offsetY, scaleX);
    drawLayer('accents', centerX, scale, offsetY, scaleX);
    if (theme.layers.sun) {
        drawLayer('sun', height > width ? rightX : centerX, scale, 0, height > width ? scale : scaleX);
    }
    drawLayer('land', centerX, scale, offsetY, scaleX);

    const { cx, top, rx, ry } = theme.arc;
    const groundX = mid + cx * scaleX;
    const groundY = top * scale + offsetY;
    const radiusX = rx * scaleX;
    const radiusY = ry * scale;
    const bottom = Math.max(height, groundY + radiusY) + 5;
    const ground = ctx.createLinearGradient(0, groundY, 0, height);
    ground.addColorStop(0, theme.ground[0]);
    ground.addColorStop(1, theme.ground[1]);
    ctx.beginPath();
    ctx.moveTo(groundX - radiusX, groundY + radiusY);
    ctx.ellipse(groundX, groundY + radiusY, radiusX, radiusY, 0, Math.PI, 0);
    ctx.lineTo(groundX + radiusX, bottom);
    ctx.lineTo(groundX - radiusX, bottom);
    ctx.closePath();
    ctx.fillStyle = ground;
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(groundX - radiusX, groundY + radiusY);
    ctx.ellipse(groundX, groundY + radiusY, radiusX, radiusY, 0, Math.PI, 0);
    ctx.strokeStyle = theme.outline;
    ctx.lineWidth = Math.max(1.5, theme.outlineWidth * scale);
    ctx.stroke();

    drawLayer('tree-left', leftX, Math.min(scale, width * 0.7 / 1000), 0);
    const decorScale = height > width ? scale * 0.8 : scale;
    const decorBounds = theme.layers['decor-right'];
    let decorOffsetY = 0;
    if (height > width && decorBounds[1] > 10) {
        const dx = Math.min(1, Math.abs(width - decorBounds[2] * decorScale / 2 - groundX) / radiusX);
        decorOffsetY = groundY + radiusY * (1 - Math.sqrt(1 - dx * dx)) + 8 * decorScale
            - (decorBounds[1] + decorBounds[3]) * decorScale;
    }
    drawLayer('decor-right', rightX, decorScale, decorOffsetY);
    seasonalBackgroundTexture.needsUpdate = true;
}

const SEASON_ENVIRONMENT_PRESETS = {
    season_spring: { assetDirectory: 'xuan' },
    season_summer: { assetDirectory: 'he' },
    season_autumn: { assetDirectory: 'thu' },
    season_winter: { assetDirectory: 'dong', treeBoundaryGap: 6.0 }
};

let seasonalEnvironmentGroup = null;
let themedEnvironmentGroup = null;
let themedEnvironmentStyle = null;
let themedEnvironmentDummy = null;
const themedEnvironmentTextureCache = new Map();
let seasonalTreeBigMesh = null;
let seasonalTreeSmallMesh = null;
let seasonalGrassBigMesh = null;
let seasonalGrassSmallMesh = null;
let seasonalTreeDummy = null;
let seasonalTreeData = [];
let seasonalGrassData = [];
let seasonalSpriteGeometry = null;
let seasonalSpriteInstanceGeometries = [];
let seasonalTreeAssetSeason = null;
const SEASONAL_TREE_VIEW_DISTANCE = 160;
const SEASONAL_TREE_NEAR_LOD_DISTANCE = 72;
const SEASONAL_TREE_FADE_END_DISTANCE = 108;
const SEASONAL_TREE_BOUNDARY_X = 6.75;
const SEASONAL_TREE_BOUNDARY_GAP = 4.0;
let seasonalTreeBoundaryGap = SEASONAL_TREE_BOUNDARY_GAP;
const SEASONAL_GRASS_BOUNDARY_GAP = 1.0;
const SEASONAL_GRASS_ROW_COUNT = 96;

let themedBackgroundHost = null;
let themedBackgroundObserver = null;
let themedBackgroundInstance = null;
let themedBackgroundKind = null;
let themedBackgroundStyle = null;
let themedBackgroundCanvas = null;
let themedBackgroundTexture = null;
let themedBackgroundRenderVersion = 0;

const THEMED_BACKGROUND_STYLES = {
    city_day: { kind: 'city', style: 'day', fog: 0x7ca9cc },
    city_night: { kind: 'city', style: 'night', fog: 0x11152f },
    rice_green: { kind: 'rice', style: 'lua-xanh', fog: 0x3596c8 },
    rice_ripe: { kind: 'rice', style: 'lua-chin', fog: 0x8fb6c5 },
    event_tet: { kind: 'event', style: 'tet', fog: 0x8f0f16 },
    event_valentine: { kind: 'event', style: 'valentine', fog: 0x9f4b69 },
    event_halloween: { kind: 'event', style: 'halloween', fog: 0x25133a },
    scene_japan: { kind: 'scene', style: 'japan', fog: 0x9db3dc },
    scene_mountain: { kind: 'scene', style: 'mountain', fog: 0x7d9fce }
};

function isThemedBackground(style) {
    return Object.prototype.hasOwnProperty.call(THEMED_BACKGROUND_STYLES, style);
}

function ensureThemedBackgroundRenderer() {
    if (themedBackgroundHost) return;

    themedBackgroundHost = document.createElement('div');
    themedBackgroundHost.style.cssText = 'position:fixed;left:-10000px;top:0;display:block;overflow:hidden;pointer-events:none;';
    document.body.appendChild(themedBackgroundHost);
    themedBackgroundCanvas = document.createElement('canvas');
    themedBackgroundCanvas.width = 1;
    themedBackgroundCanvas.height = 1;
    themedBackgroundTexture = new THREE.CanvasTexture(themedBackgroundCanvas);
    themedBackgroundTexture.minFilter = THREE.LinearFilter;
    themedBackgroundTexture.magFilter = THREE.LinearFilter;
    if (THREE.SRGBColorSpace) themedBackgroundTexture.colorSpace = THREE.SRGBColorSpace;

    themedBackgroundObserver = new MutationObserver(renderThemedBackgroundTexture);
    themedBackgroundObserver.observe(themedBackgroundHost, { childList: true, subtree: true });
}

function renderThemedBackgroundTexture() {
    if (!themedBackgroundHost || !themedBackgroundCanvas) return;
    const sourceSvg = themedBackgroundHost.querySelector('svg');
    if (!sourceSvg) return;

    const width = Math.max(1, themedBackgroundHost.clientWidth);
    const height = Math.max(1, themedBackgroundHost.clientHeight);
    const scale = Math.min(1, 1920 / width, 1080 / height);
    const canvasWidth = Math.max(1, Math.round(width * scale));
    const canvasHeight = Math.max(1, Math.round(height * scale));
    if (themedBackgroundCanvas.width !== canvasWidth || themedBackgroundCanvas.height !== canvasHeight) {
        themedBackgroundCanvas.width = canvasWidth;
        themedBackgroundCanvas.height = canvasHeight;
    }

    const svg = sourceSvg.cloneNode(true);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    const imageUrls = Array.from(svg.querySelectorAll('image'))
        .map((image) => image.getAttribute('href') || image.getAttributeNS('http://www.w3.org/1999/xlink', 'href'))
        .filter(Boolean);
    const renderVersion = ++themedBackgroundRenderVersion;

    Promise.all(Array.from(new Set(imageUrls), (url) => new Promise((resolve) => {
        const image = new Image();
        image.onload = () => {
            const imageCanvas = document.createElement('canvas');
            imageCanvas.width = image.naturalWidth;
            imageCanvas.height = image.naturalHeight;
            const context = imageCanvas.getContext('2d');
            if (!context) {
                console.error(`[Background] Could not embed image ${url}: 2D context unavailable.`);
                resolve([url, null]);
                return;
            }
            context.drawImage(image, 0, 0);
            try {
                resolve([url, imageCanvas.toDataURL('image/png')]);
            } catch (error) {
                console.error(`[Background] Could not embed image ${url}.`, error);
                resolve([url, null]);
            }
        };
        image.onerror = () => {
            console.error(`[Background] Failed to load image ${url}`);
            resolve([url, null]);
        };
        image.src = url;
    }))).then((loadedImages) => {
        if (renderVersion !== themedBackgroundRenderVersion) return;
        const embeddedImages = new Map(loadedImages);

        svg.querySelectorAll('image').forEach((imageElement) => {
            const url = imageElement.getAttribute('href')
                || imageElement.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
            const dataUrl = embeddedImages.get(url);
            if (dataUrl) {
                imageElement.setAttribute('href', dataUrl);
                imageElement.removeAttributeNS('http://www.w3.org/1999/xlink', 'href');
            } else {
                imageElement.remove();
            }
        });
        const objectUrl = URL.createObjectURL(new Blob(
            [new XMLSerializer().serializeToString(svg)],
            { type: 'image/svg+xml;charset=utf-8' }
        ));
        const image = new Image();
        image.onload = () => {
            URL.revokeObjectURL(objectUrl);
            if (renderVersion !== themedBackgroundRenderVersion) return;
            const context = themedBackgroundCanvas.getContext('2d');
            if (!context) {
                console.error('[Background] Could not create a 2D context for the themed background.');
                return;
            }
            context.clearRect(0, 0, canvasWidth, canvasHeight);
            context.drawImage(image, 0, 0, canvasWidth, canvasHeight);
            themedBackgroundTexture.needsUpdate = true;
        };
        image.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            console.error('[Background] Could not render the themed background SVG.');
        };
        image.src = objectUrl;
    }).catch((error) => {
        console.error('[Background] Failed to render themed background.', error);
    });
}

function resizeThemedBackground() {
    if (!themedBackgroundHost || !themedBackgroundInstance) return;
    themedBackgroundRenderVersion++;
    themedBackgroundHost.style.width = `${Math.max(1, window.innerWidth)}px`;
    themedBackgroundHost.style.height = `${Math.max(1, window.innerHeight)}px`;
    themedBackgroundInstance.set(themedBackgroundStyle);
}

function updateThemedBackground(style) {
    const config = THEMED_BACKGROUND_STYLES[style];
    if (!config) return false;

    themedBackgroundRenderVersion++;
    ensureThemedBackgroundRenderer();
    themedBackgroundHost.style.width = `${Math.max(1, window.innerWidth)}px`;
    themedBackgroundHost.style.height = `${Math.max(1, window.innerHeight)}px`;

    if (themedBackgroundKind !== config.kind) {
        if (themedBackgroundInstance) themedBackgroundInstance.destroy();
        if (config.kind === 'city') {
            themedBackgroundInstance = window.CityBG(themedBackgroundHost, config.style);
        } else if (config.kind === 'rice') {
            themedBackgroundInstance = window.RiceBG(themedBackgroundHost, config.style, {
                base: new URL('resources/rice/rice-responsive/assets/', document.baseURI).href,
                clumpColumnStep: 1.0,
                clumpRowStep: 0.44
            });
        } else if (config.kind === 'scene') {
            themedBackgroundInstance = window.SceneBG(themedBackgroundHost, config.style);
        } else {
            themedBackgroundInstance = window.EventBG(themedBackgroundHost, config.style);
        }
        themedBackgroundKind = config.kind;
    } else {
        themedBackgroundInstance.set(config.style);
    }

    themedBackgroundStyle = config.style;
    scene.background = themedBackgroundTexture;
    targetBgColor.setHex(config.fog);
    currentBgColor.copy(targetBgColor);
    applyFogAndClearColor(currentBgColor);
    return true;
}

function updateBackgroundStyle() {
    if (!camera) return;

    if (ledBoardMesh) {
        ledBoardMesh.visible = (selectedBackground === 'led_board');
    }

    if (isThemedBackground(selectedBackground)) {
        updateThemedBackground(selectedBackground);
        return;
    }

    if (themedBackgroundInstance) {
        themedBackgroundRenderVersion++;
        themedBackgroundInstance.destroy();
        themedBackgroundInstance = null;
        themedBackgroundKind = null;
    }
    if (themedBackgroundTexture && scene.background === themedBackgroundTexture) {
        scene.background = null;
    }

    const seasonBgColor = SEASON_BACKGROUND_COLORS[selectedBackground];
    if (seasonBgColor !== undefined) {
        scene.background = null;
        drawSeasonalBackground(selectedBackground);
        scene.background = seasonalBackgroundTexture;
        targetBgColor.setHex(seasonBgColor);
        currentBgColor.copy(targetBgColor);
        applyFogAndClearColor(currentBgColor);
        return;
    }

    if (seasonalBackgroundTexture && scene.background === seasonalBackgroundTexture) {
        scene.background = null;
    }

    if (selectedBackground === 'default') {
        targetBgColor.setHex(0x020108);
        currentBgColor.copy(targetBgColor);
        applyFogAndClearColor(currentBgColor);
        return;
    }

    if (selectedBackground === 'japan') {
        let activeTile = tiles[currentTileIndex];
        let tileColorHex = 0x00ffff;
        if (activeTile && activeTile.userData && activeTile.userData.themeColor) {
            tileColorHex = activeTile.userData.themeColor;
        }
        computeTintedBgColor(tileColorHex, 0.035, 0.015, targetBgColor);
        currentBgColor.copy(targetBgColor);
        _lastJapanTileHex = tileColorHex;
        _japanBgSettled = true;
        applyFogAndClearColor(currentBgColor);
        return;
    }

    if (selectedBackground === 'difficulty') {
        const diffHex = getDifficultyBackgroundHex();
        computeTintedBgColor(diffHex, 0.09, 0.012, targetBgColor);
        currentBgColor.copy(targetBgColor);
        _diffBgSettled = true;
        applyFogAndClearColor(currentBgColor);
        return;
    }

    if (selectedBackground === 'led_board') {
        targetBgColor.setHex(0x020714);
        currentBgColor.copy(targetBgColor);
        applyFogAndClearColor(currentBgColor);
        const board = ensureLedBoardMesh();
        if (board) {
            board.visible = true;
            board.matrix.elements[14] = camera.position.z - 175;
        }
    }
}
window.updateBackgroundStyle = updateBackgroundStyle;

function updateSeasonalTreeInstance(index, cameraZ) {
    const tree = seasonalTreeData[index];
    const distance = cameraZ - tree.z;
    tree.visible = distance >= 0 && distance <= SEASONAL_TREE_VIEW_DISTANCE;
    tree.sizeLod = distance > SEASONAL_TREE_NEAR_LOD_DISTANCE ? 'far' : 'near';
    const height = tree.height * seasonalEnvironmentDistanceScale(distance);
    const opacity = seasonalEnvironmentFadeOpacity(distance);
    tree.renderedHeight = height;
    const mesh = tree.isSmallTree ? seasonalTreeSmallMesh : seasonalTreeBigMesh;
    mesh.geometry.getAttribute('instanceOpacity').setX(index, opacity);
    mesh.geometry.getAttribute('instanceOpacity').needsUpdate = true;
    tree.opacity = opacity;

    seasonalTreeDummy.position.set(
        tree.x,
        tree.groundY + height / 2,
        tree.z - seasonalEnvironmentGroup.position.z
    );
    seasonalTreeDummy.rotation.set(0, 0, 0);
    seasonalTreeDummy.scale.set(
        tree.visible && !tree.isSmallTree ? height : 0,
        tree.visible && !tree.isSmallTree ? height : 0,
        1
    );
    seasonalTreeDummy.updateMatrix();
    seasonalTreeBigMesh.setMatrixAt(index, seasonalTreeDummy.matrix);

    seasonalTreeDummy.scale.set(
        tree.visible && tree.isSmallTree ? height : 0,
        tree.visible && tree.isSmallTree ? height : 0,
        1
    );
    seasonalTreeDummy.updateMatrix();
    seasonalTreeSmallMesh.setMatrixAt(index, seasonalTreeDummy.matrix);
}

function updateSeasonalGrassInstance(index, cameraZ) {
    const grass = seasonalGrassData[index];
    const distance = cameraZ - grass.z;
    grass.visible = distance >= 0 && distance <= SEASONAL_TREE_VIEW_DISTANCE;
    grass.sizeLod = distance > SEASONAL_TREE_NEAR_LOD_DISTANCE ? 'far' : 'near';
    const height = grass.height * seasonalEnvironmentDistanceScale(distance);
    const opacity = seasonalEnvironmentFadeOpacity(distance);
    grass.renderedHeight = height;
    const mesh = grass.isSmallGrass ? seasonalGrassSmallMesh : seasonalGrassBigMesh;
    mesh.geometry.getAttribute('instanceOpacity').setX(index, opacity);
    mesh.geometry.getAttribute('instanceOpacity').needsUpdate = true;
    grass.opacity = opacity;

    seasonalTreeDummy.position.set(
        grass.x,
        grass.groundY + height / 2,
        grass.z - seasonalEnvironmentGroup.position.z
    );
    seasonalTreeDummy.rotation.set(0, 0, 0);
    seasonalTreeDummy.scale.set(
        grass.visible && !grass.isSmallGrass ? height : 0,
        grass.visible && !grass.isSmallGrass ? height : 0,
        1
    );
    seasonalTreeDummy.updateMatrix();
    seasonalGrassBigMesh.setMatrixAt(index, seasonalTreeDummy.matrix);

    seasonalTreeDummy.scale.set(
        grass.visible && grass.isSmallGrass ? height : 0,
        grass.visible && grass.isSmallGrass ? height : 0,
        1
    );
    seasonalTreeDummy.updateMatrix();
    seasonalGrassSmallMesh.setMatrixAt(index, seasonalTreeDummy.matrix);
}

function seasonalEnvironmentDistanceScale(distance) {
    const range = SEASONAL_TREE_VIEW_DISTANCE - SEASONAL_TREE_NEAR_LOD_DISTANCE;
    const progress = Math.max(0, Math.min(1, (distance - SEASONAL_TREE_NEAR_LOD_DISTANCE) / range));
    return 1 - progress * 0.25;
}

function seasonalEnvironmentFadeOpacity(distance) {
    if (distance < 0 || distance >= SEASONAL_TREE_VIEW_DISTANCE) return 0;
    return Math.max(0, Math.min(
        1,
        (SEASONAL_TREE_VIEW_DISTANCE - distance)
            / (SEASONAL_TREE_VIEW_DISTANCE - SEASONAL_TREE_FADE_END_DISTANCE)
    ));
}

function updateSeasonalEnvironmentFade(cameraZ) {
    if (!SEASON_ENVIRONMENT_PRESETS[selectedEnvironment]
        || !seasonalEnvironmentGroup
        || !seasonalEnvironmentGroup.visible
        || !seasonalTreeBigMesh
        || !seasonalGrassBigMesh) return;

    let treeBigChanged = false;
    let treeSmallChanged = false;
    let grassBigChanged = false;
    let grassSmallChanged = false;
    let treeMatricesChanged = false;
    let grassMatricesChanged = false;

    for (let i = 0; i < seasonalTreeData.length; i++) {
        const tree = seasonalTreeData[i];
        const distance = cameraZ - tree.z;
        const opacity = seasonalEnvironmentFadeOpacity(distance);
        const height = tree.height * seasonalEnvironmentDistanceScale(distance);
        const visible = distance >= 0 && distance <= SEASONAL_TREE_VIEW_DISTANCE;
        const sizeLod = distance > SEASONAL_TREE_NEAR_LOD_DISTANCE ? 'far' : 'near';
        const updateMatrix = Math.abs(height - tree.renderedHeight) > tree.height * 0.001
            || visible !== tree.visible
            || sizeLod !== tree.sizeLod;

        if (updateMatrix) {
            updateSeasonalTreeInstance(i, cameraZ);
            treeMatricesChanged = true;
            if (tree.isSmallTree) treeSmallChanged = true;
            else treeBigChanged = true;
        } else if (Math.abs(opacity - tree.opacity) >= 0.01) {
            tree.opacity = opacity;
            const mesh = tree.isSmallTree ? seasonalTreeSmallMesh : seasonalTreeBigMesh;
            mesh.geometry.getAttribute('instanceOpacity').setX(i, opacity);
            if (tree.isSmallTree) treeSmallChanged = true;
            else treeBigChanged = true;
        }
    }

    for (let i = 0; i < seasonalGrassData.length; i++) {
        const grass = seasonalGrassData[i];
        const distance = cameraZ - grass.z;
        const opacity = seasonalEnvironmentFadeOpacity(distance);
        const height = grass.height * seasonalEnvironmentDistanceScale(distance);
        const visible = distance >= 0 && distance <= SEASONAL_TREE_VIEW_DISTANCE;
        const sizeLod = distance > SEASONAL_TREE_NEAR_LOD_DISTANCE ? 'far' : 'near';
        const updateMatrix = Math.abs(height - grass.renderedHeight) > grass.height * 0.001
            || visible !== grass.visible
            || sizeLod !== grass.sizeLod;

        if (updateMatrix) {
            updateSeasonalGrassInstance(i, cameraZ);
            grassMatricesChanged = true;
            if (grass.isSmallGrass) grassSmallChanged = true;
            else grassBigChanged = true;
        } else if (Math.abs(opacity - grass.opacity) >= 0.01) {
            grass.opacity = opacity;
            const mesh = grass.isSmallGrass ? seasonalGrassSmallMesh : seasonalGrassBigMesh;
            mesh.geometry.getAttribute('instanceOpacity').setX(i, opacity);
            if (grass.isSmallGrass) grassSmallChanged = true;
            else grassBigChanged = true;
        }
    }

    if (treeMatricesChanged) {
        seasonalTreeBigMesh.instanceMatrix.needsUpdate = true;
        seasonalTreeSmallMesh.instanceMatrix.needsUpdate = true;
    }
    if (grassMatricesChanged) {
        seasonalGrassBigMesh.instanceMatrix.needsUpdate = true;
        seasonalGrassSmallMesh.instanceMatrix.needsUpdate = true;
    }
    if (treeBigChanged) seasonalTreeBigMesh.geometry.getAttribute('instanceOpacity').needsUpdate = true;
    if (treeSmallChanged) seasonalTreeSmallMesh.geometry.getAttribute('instanceOpacity').needsUpdate = true;
    if (grassBigChanged) seasonalGrassBigMesh.geometry.getAttribute('instanceOpacity').needsUpdate = true;
    if (grassSmallChanged) seasonalGrassSmallMesh.geometry.getAttribute('instanceOpacity').needsUpdate = true;
}

function addInstanceOpacityShader(material, cacheKey) {
    material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                '#include <common>\nattribute float instanceOpacity;\nvarying float vInstanceOpacity;'
            )
            .replace(
                '#include <begin_vertex>',
                '#include <begin_vertex>\nvInstanceOpacity = instanceOpacity;'
            );
        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                '#include <common>\nvarying float vInstanceOpacity;'
            )
            .replace(
                '#include <color_fragment>',
                '#include <color_fragment>\ndiffuseColor.a *= vInstanceOpacity;'
            );
    };
    material.customProgramCacheKey = () => cacheKey;
    return material;
}

function createSeasonalEnvironment(groundY, treeBoundaryGap) {
    const treeCount = 96;
    const grassCount = SEASONAL_GRASS_ROW_COUNT * 2;
    const recycleZ = (z, cameraZ) => z > cameraZ + 50
        ? z - Math.ceil((z - (cameraZ + 50)) / 1100) * 1100
        : z;
    seasonalSpriteGeometry = new THREE.PlaneGeometry(1, 1);
    seasonalSpriteInstanceGeometries = [];
    const createInstanceGeometry = (count) => {
        const geometry = seasonalSpriteGeometry.clone();
        geometry.setAttribute(
            'instanceOpacity',
            new THREE.InstancedBufferAttribute(new Float32Array(count), 1)
        );
        seasonalSpriteInstanceGeometries.push(geometry);
        return geometry;
    };
    const treeMaterial = () => {
        const material = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            alphaTest: 0.01,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        return addInstanceOpacityShader(material, 'seasonal-instance-opacity-v1');
    };

    seasonalEnvironmentGroup = new THREE.Group();
    seasonalTreeBigMesh = new THREE.InstancedMesh(createInstanceGeometry(treeCount), treeMaterial(), treeCount);
    seasonalTreeSmallMesh = new THREE.InstancedMesh(createInstanceGeometry(treeCount), treeMaterial(), treeCount);
    seasonalGrassBigMesh = new THREE.InstancedMesh(createInstanceGeometry(grassCount), treeMaterial(), grassCount);
    seasonalGrassSmallMesh = new THREE.InstancedMesh(createInstanceGeometry(grassCount), treeMaterial(), grassCount);
    seasonalTreeBigMesh.frustumCulled = false;
    seasonalTreeSmallMesh.frustumCulled = false;
    seasonalGrassBigMesh.frustumCulled = false;
    seasonalGrassSmallMesh.frustumCulled = false;
    seasonalGrassBigMesh.renderOrder = 0;
    seasonalGrassSmallMesh.renderOrder = 0;
    seasonalTreeBigMesh.renderOrder = 1;
    seasonalTreeSmallMesh.renderOrder = 1;

    seasonalTreeDummy = new THREE.Object3D();
    seasonalTreeData = [];
    seasonalGrassData = [];
    const cameraZ = camera ? camera.position.z : 15;

    const addTree = (side, row, isSmallTree, index) => {
        const rowSpacing = 46;
        const rowStartZ = isSmallTree ? 67 : 90;
        const z = recycleZ(rowStartZ - row * rowSpacing + Math.random() * 12, cameraZ);
        const scale = isSmallTree ? 0.62 + Math.random() * 0.2 : 0.68 + Math.random() * 0.32;
        const height = (isSmallTree ? 5 : 8.5) * scale;
        const x = side * (SEASONAL_TREE_BOUNDARY_X + height * 0.5 + treeBoundaryGap + Math.random() * 0.75);
        seasonalTreeData.push({
            x,
            z,
            height,
            groundY,
            isSmallTree,
            visible: false,
            sizeLod: 'near',
            renderedHeight: 0,
            opacity: 0
        });
        updateSeasonalTreeInstance(index, cameraZ);
    };

    for (let i = 0; i < 48; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        addTree(side, Math.floor(i / 2), false, i);
    }
    for (let i = 0; i < 48; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        addTree(side, Math.floor(i / 2), true, 48 + i);
    }

    for (let i = 0; i < grassCount; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const row = Math.floor(i / 2);
        const z = recycleZ(60 - row * (1100 / SEASONAL_GRASS_ROW_COUNT) + Math.random() * 3, cameraZ);
        const isSmallGrass = row % 4 === 1;
        const height = isSmallGrass ? 2.4 + Math.random() * 0.4 : 3.6 + Math.random() * 0.8;
        const x = side * (SEASONAL_TREE_BOUNDARY_X + height * 0.88 + SEASONAL_GRASS_BOUNDARY_GAP + Math.random() * 0.5);
        seasonalGrassData.push({
            x,
            z,
            height,
            groundY,
            isSmallGrass,
            visible: false,
            sizeLod: 'near',
            renderedHeight: 0,
            opacity: 0
        });
        updateSeasonalGrassInstance(i, cameraZ);
    }

    seasonalTreeBigMesh.instanceMatrix.needsUpdate = true;
    seasonalTreeSmallMesh.instanceMatrix.needsUpdate = true;
    seasonalGrassBigMesh.instanceMatrix.needsUpdate = true;
    seasonalGrassSmallMesh.instanceMatrix.needsUpdate = true;
    seasonalEnvironmentGroup.add(
        seasonalTreeBigMesh,
        seasonalTreeSmallMesh,
        seasonalGrassBigMesh,
        seasonalGrassSmallMesh
    );
    seasonalEnvironmentGroup.visible = false;
    scene.add(seasonalEnvironmentGroup);
    seasonalTreeBoundaryGap = treeBoundaryGap;
}

function updateSeasonalEnvironmentAssets(assetDirectory) {
    if (seasonalTreeAssetSeason === assetDirectory) return;
    seasonalTreeAssetSeason = assetDirectory;

    const loader = new THREE.TextureLoader();
    [
        ['tree-big', seasonalTreeBigMesh],
        ['tree-small', seasonalTreeSmallMesh],
        ['grass-big', seasonalGrassBigMesh],
        ['grass-small', seasonalGrassSmallMesh]
    ].forEach(([assetName, mesh]) => {
        const path = `resources/tree-assets/${assetDirectory}/${assetName}.png`;
        loader.load(path, (texture) => {
            if (seasonalTreeAssetSeason !== assetDirectory
                || ![
                    seasonalTreeBigMesh,
                    seasonalTreeSmallMesh,
                    seasonalGrassBigMesh,
                    seasonalGrassSmallMesh
                ].includes(mesh)) {
                texture.dispose();
                return;
            }
            texture.generateMipmaps = false;
            texture.minFilter = THREE.LinearFilter;
            texture.magFilter = THREE.LinearFilter;
            if (THREE.SRGBColorSpace) {
                texture.colorSpace = THREE.SRGBColorSpace;
            } else if (THREE.sRGBEncoding) {
                texture.encoding = THREE.sRGBEncoding;
            }

            if (mesh.material.map) mesh.material.map.dispose();
            mesh.material.map = texture;
            mesh.material.needsUpdate = true;
            mesh.scale.x = texture.image.width / texture.image.height;
            mesh.updateMatrix();
        }, undefined, (error) => {
            console.error(`[Seasonal Environment] Failed to load ${path}`, error);
        });
    });
}

function updateSeasonalEnvironment(preset, groundY) {
    const targetTreeBoundaryGap = preset.treeBoundaryGap ?? SEASONAL_TREE_BOUNDARY_GAP;
    if (!seasonalEnvironmentGroup) {
        createSeasonalEnvironment(groundY, targetTreeBoundaryGap);
    } else if (seasonalTreeBoundaryGap !== targetTreeBoundaryGap) {
        const gapDelta = targetTreeBoundaryGap - seasonalTreeBoundaryGap;
        const cameraZ = camera ? camera.position.z : 15;
        seasonalTreeData.forEach((tree, index) => {
            tree.x += Math.sign(tree.x) * gapDelta;
            updateSeasonalTreeInstance(index, cameraZ);
        });
        seasonalTreeBigMesh.instanceMatrix.needsUpdate = true;
        seasonalTreeSmallMesh.instanceMatrix.needsUpdate = true;
        seasonalTreeBoundaryGap = targetTreeBoundaryGap;
    }
    updateSeasonalEnvironmentAssets(preset.assetDirectory);
    seasonalEnvironmentGroup.visible = true;
}

function createBlueprintGridMesh(groundY) {
    const size = 2000;
    const halfSize = size / 2; // 1000
    const cellSize = 10;

    const vertices = [];

    // 1. Các đường kẻ ngang (song song trục X, nối liền từ -halfSize đến +halfSize)
    for (let z = -halfSize; z <= halfSize; z += cellSize) {
        vertices.push(-halfSize, 0, z, halfSize, 0, z);
    }

    // 2. Các đường kẻ dọc (song song trục Z, từ -halfSize đến +halfSize)
    for (let x = -halfSize; x <= halfSize; x += cellSize) {
        vertices.push(x, 0, -halfSize, x, 0, halfSize);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));

    // Đồng bộ đồng nhất màu sắc toàn bộ lưới (0x0066aa), không còn tình trạng đường giữa bị lệch màu
    const material = new THREE.LineBasicMaterial({
        color: 0x0066aa,
        toneMapped: false
    });

    const mesh = new THREE.LineSegments(geometry, material);
    mesh.position.set(0, groundY, 0);
    mesh.receiveShadow = false;
    return mesh;
}

const THEMED_ENVIRONMENT_ASSETS = {
    city_day: { kind: 'city', folder: 'resources/city/assets/ngay' },
    city_night: { kind: 'city', folder: 'resources/city/assets/dem' },
    rice_green: { kind: 'rice', crop: 'he-lua-xanh' },
    rice_ripe: { kind: 'rice', crop: 'thu-lua-chin' },
    event_tet: { kind: 'event', theme: 'tet' },
    event_valentine: { kind: 'event', theme: 'valentine' },
    event_halloween: { kind: 'event', theme: 'halloween' },
    scene_japan: { kind: 'japan', folder: 'resources/japan-and-mountain-scenes/assets/nhat-ban' },
    scene_mountain: { kind: 'mountain', folder: 'resources/japan-and-mountain-scenes/assets/doi-nui' }
};
const THEMED_ENVIRONMENT_BOUNDARY_GAP = 1.2;
const THEMED_ENVIRONMENT_OUTWARD_OFFSET = 0.6;

const SCENE_ENVIRONMENT_PROPS = {
    japan: [
        { file: 'cay-anh-dao.png', height: 9, distance: 12, aspect: 220 / 262 },
        { file: 'co-ca-chep.png', height: 7.5, distance: 12, aspect: 130 / 244 },
        { file: 'cong-torii.png', height: 7.5, distance: 11, aspect: 200 / 180 },
        { file: 'den-da.png', height: 5.5, distance: 9, aspect: 90 / 140 },
        { file: 'thap-chua.png', height: 8, distance: 12, aspect: 140 / 262 }
    ],
    mountain: [
        { file: 'cay-thong.png', height: 9, distance: 12, aspect: 120 / 262 },
        { file: 'co-hoa.png', height: 3, distance: 8.5, aspect: 140 / 70 },
        { file: 'leu-trai.png', height: 5.5, distance: 11, aspect: 140 / 100 },
        { file: 'nha-go.png', height: 6.5, distance: 12, aspect: 460 / 390 },
        { file: 'tang-da.png', height: 4.5, distance: 9, aspect: 360 / 140 }
    ]
};

const EVENT_ENVIRONMENT_PROPS = {
    tet: [
        { file: 'luy-tre.png', height: 10, aspect: 150 / 262, distance: 12 },
        { file: 'cay-mai.png', height: 11.5, aspect: 220 / 262, distance: 13 },
        { file: 'cay-dao.png', height: 11.5, aspect: 220 / 262, distance: 13 },
        { file: 'cay-neu.png', height: 10, aspect: 130 / 330, distance: 10 },
        { file: 'banh-chung.png', height: 1.8, aspect: 110 / 90, distance: 8.5 },
        { file: 'bao-li-xi.png', height: 2.5, aspect: 70 / 100, distance: 9 },
        { file: 'banh-tet.png', height: 1.8, aspect: 130 / 70, distance: 8.5 },
        { file: 'dua-hau.png', height: 2, aspect: 100 / 90, distance: 9 },
        { file: 'den-long.png', height: 4.5, aspect: 90 / 150, distance: 10, yOffset: 3.5 },
        { file: 'phao.png', height: 5.5, aspect: 80 / 200, distance: 10, yOffset: 3.5 }
    ],
    valentine: [
        { file: 'cay-tim.png', height: 11, aspect: 200 / 250, distance: 12 },
        { file: 'hop-qua.png', height: 2.5, aspect: 1, distance: 8.5 },
        { file: 'bui-hoa-hong.png', height: 4, aspect: 150 / 96, distance: 10 },
        { file: 'bong-bay-tim.png', height: 4.5, aspect: 120 / 200, distance: 9.5, yOffset: 4 }
    ],
    halloween: [
        { file: 'cay-kho.png', height: 11, aspect: 220 / 262, distance: 12 },
        { file: 'bia-mo.png', height: 3, aspect: 90 / 110, distance: 9 },
        { file: 'bi-ngo.png', height: 2.5, aspect: 120 / 100, distance: 8.5 },
        { file: 'con-ma.png', height: 3, aspect: 90 / 110, distance: 10, yOffset: 2 },
        { file: 'con-doi.png', height: 2.5, aspect: 120 / 60, distance: 10, yOffset: 4.5 }
    ]
};

const CITY_ENVIRONMENT_PROPS = [
    { file: 'nha-cao.png', height: 12.5, distance: 13.5, aspect: 426 / 1020 },
    { file: 'nha-vua.png', height: 9, distance: 13, aspect: 486 / 690 },
    { file: 'nha-thap.png', height: 6, distance: 12.5, aspect: 396 / 450 },
    { file: 'cua-hang.png', height: 6.5, distance: 12.5, aspect: 546 / 450 },
    { file: 'den-duong.png', height: 6, distance: 9.5, aspect: 252 / 540 },
    { file: 'cay.png', height: 5, distance: 9, aspect: 336 / 390 },
    { file: 'bui-cay.png', height: 2, distance: 8.2, aspect: 336 / 138 },
    { file: 'o-to.png', height: 2.5, distance: 11, aspect: 546 / 192 }
];

function getThemedEnvironmentTexture(path) {
    if (themedEnvironmentTextureCache.has(path)) return themedEnvironmentTextureCache.get(path);

    const texture = new THREE.TextureLoader().load(path, undefined, undefined, (error) => {
        console.error(`[Environment] Failed to load ${path}`, error);
    });
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding) texture.encoding = THREE.sRGBEncoding;
    themedEnvironmentTextureCache.set(path, texture);
    return texture;
}

function disposeThemedEnvironmentGroup() {
    if (!themedEnvironmentGroup) return;
    scene.remove(themedEnvironmentGroup);
    (themedEnvironmentGroup.userData.themedMaterials || []).forEach((material) => material.dispose());
    (themedEnvironmentGroup.userData.themedGeometries || []).forEach((geometry) => geometry.dispose());
    themedEnvironmentGroup = null;
    themedEnvironmentStyle = null;
}

function createThemedEnvironmentInstances(group, materialCache, textureEntries, groundY, cameraZ, extraOutwardOffset = 0) {
    textureEntries.forEach((instances, path) => {
        instances.sort((first, second) => first.z - second.z);
        const material = new THREE.MeshBasicMaterial({
            map: getThemedEnvironmentTexture(path),
            transparent: true,
            alphaTest: 0.02,
            depthWrite: false,
            side: THREE.DoubleSide,
            fog: false,
            toneMapped: false
        });
        addInstanceOpacityShader(material, 'themed-instance-opacity-v1');
        materialCache.set(path, material);

        const geometry = new THREE.PlaneGeometry(1, 1);
        const opacityAttribute = new THREE.InstancedBufferAttribute(new Float32Array(instances.length), 1);
        geometry.setAttribute('instanceOpacity', opacityAttribute);
        const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
        mesh.renderOrder = 2;
        const instanceData = [];
        if (!themedEnvironmentDummy) themedEnvironmentDummy = new THREE.Object3D();

        instances.forEach((instance, index) => {
            const side = Math.sign(instance.x) || 1;
            const x = side * (Math.max(
                Math.abs(instance.x),
                SEASONAL_TREE_BOUNDARY_X + (instance.width / 2) + THEMED_ENVIRONMENT_BOUNDARY_GAP
            ) + THEMED_ENVIRONMENT_OUTWARD_OFFSET + extraOutwardOffset);
            const y = groundY + instance.height / 2 + (instance.yOffset || 0);
            themedEnvironmentDummy.position.set(x, y, instance.z);
            themedEnvironmentDummy.rotation.set(0, 0, 0);
            themedEnvironmentDummy.scale.set(instance.width * (instance.flipX ? -1 : 1), instance.height, 1);
            themedEnvironmentDummy.updateMatrix();
            mesh.setMatrixAt(index, themedEnvironmentDummy.matrix);
            const opacity = seasonalEnvironmentFadeOpacity(cameraZ - instance.z);
            opacityAttribute.setX(index, opacity);
            instanceData.push({ x, y, z: instance.z, width: instance.width, height: instance.height, opacity, flipX: instance.flipX });
        });

        mesh.instanceMatrix.needsUpdate = true;
        opacityAttribute.needsUpdate = true;
        mesh.userData.instances = instanceData;
        group.userData.themedGeometries.push(geometry);
        group.add(mesh);
    });
}

function updateThemedEnvironmentFade(cameraZ) {
    if (!themedEnvironmentGroup || !themedEnvironmentGroup.visible) return;

    const environmentCameraZ = cameraZ - themedEnvironmentGroup.position.z;
    themedEnvironmentGroup.children.forEach((object) => {
        const instances = object.userData.instances;
        if (!instances) return;

        const opacityAttribute = object.geometry.getAttribute('instanceOpacity');
        let changed = false;
        instances.forEach((instance, index) => {
            const opacity = seasonalEnvironmentFadeOpacity(environmentCameraZ - instance.z);
            if (Math.abs(opacity - instance.opacity) < 0.01) return;
            instance.opacity = opacity;
            opacityAttribute.setX(index, opacity);
            changed = true;
        });
        if (changed) opacityAttribute.needsUpdate = true;
    });
}

function updateThemedEnvironment(style, groundY) {
    const config = THEMED_ENVIRONMENT_ASSETS[style];
    if (!config) {
        if (themedEnvironmentGroup) themedEnvironmentGroup.visible = false;
        return;
    }

    if (themedEnvironmentStyle !== style || !themedEnvironmentGroup) {
        disposeThemedEnvironmentGroup();
        themedEnvironmentGroup = new THREE.Group();
        themedEnvironmentGroup.name = `environment-${style}`;
        themedEnvironmentGroup.userData.themedGeometries = [];
        const materialCache = new Map();
        const cameraZ = camera ? camera.position.z - themedEnvironmentGroup.position.z : 13.2;
        const recycleZ = (z) => z > cameraZ + 50
            ? z - Math.ceil((z - (cameraZ + 50)) / 1100) * 1100
            : z;
        const environmentTextures = new Map();

        const addEnvironmentInstance = (path, height, aspect, x, z, yOffset = 0, flipX = false) => {
            if (!environmentTextures.has(path)) environmentTextures.set(path, []);
            environmentTextures.get(path).push({
                x,
                z,
                height,
                width: height * aspect,
                yOffset,
                flipX
            });
        };

        for (let row = 0; row < 32; row++) {
            for (let sideIndex = 0; sideIndex < 2; sideIndex++) {
                const side = sideIndex === 0 ? -1 : 1;
                const z = recycleZ(90 - row * 36);
                if (config.kind === 'city') {
                    const prop = CITY_ENVIRONMENT_PROPS[(row + sideIndex * 3) % CITY_ENVIRONMENT_PROPS.length];
                    const path = `${config.folder}/${prop.file}`;
                    const x = side * (prop.distance + (row % 3) * 0.35);
                    addEnvironmentInstance(
                        path,
                        prop.height,
                        prop.aspect,
                        x,
                        z,
                        0,
                        prop.file === 'den-duong.png' && side > 0
                    );
                } else if (config.kind === 'rice') {
                    const cropFile = row % 3 === 0 ? `${config.crop}-bui-to.png` : `${config.crop}-bui-nho.png`;
                    const cropHeight = row % 3 === 0 ? 4.2 : 2.5;
                    const cropPath = `resources/rice/rice-assets/${cropFile}`;
                    addEnvironmentInstance(
                        cropPath,
                        cropHeight,
                        row % 3 === 0 ? 660 / 600 : 1,
                        side * (8.4 + (row % 3) * 0.25),
                        z
                    );

                    if (row % 16 === 5) {
                        const propFile = config.crop === 'thu-lua-chin' && row > 16
                            ? 'dong-rom.png'
                            : 'bu-nhin.png';
                        const propHeight = propFile === 'bu-nhin.png' ? 6.5 : 4.5;
                        addEnvironmentInstance(
                            `resources/rice/rice-assets/${propFile}`,
                            propHeight,
                            propFile === 'bu-nhin.png' ? 480 / 660 : 600 / 570,
                            side * 11.5,
                            z
                        );
                    }
                } else if (config.kind === 'event') {
                    const props = EVENT_ENVIRONMENT_PROPS[config.theme];
                    const prop = props[(row + sideIndex * 3) % props.length];
                    addEnvironmentInstance(
                        `resources/events/assets/${config.theme}/${prop.file}`,
                        prop.height,
                        prop.aspect,
                        side * (prop.distance + (row % 3) * 0.35),
                        z,
                        prop.yOffset || 0
                    );
                } else {
                    const props = SCENE_ENVIRONMENT_PROPS[config.kind];
                    const prop = props[(row + sideIndex * 3) % props.length];
                    addEnvironmentInstance(
                        `${config.folder}/${prop.file}`,
                        prop.height,
                        prop.aspect,
                        side * (prop.distance + (row % 3) * 0.35),
                        z
                    );
                }
            }
        }

        createThemedEnvironmentInstances(
            themedEnvironmentGroup,
            materialCache,
            environmentTextures,
            groundY,
            cameraZ,
            config.kind === 'city' ? 1.0 : (config.kind === 'japan' || config.kind === 'mountain' ? 2.0 : 0)
        );
        themedEnvironmentGroup.userData.themedMaterials = Array.from(materialCache.values());
        scene.add(themedEnvironmentGroup);
        themedEnvironmentStyle = style;
    }

    themedEnvironmentGroup.visible = true;
}

// --- CẬP NHẬT MÔI TRƯỜNG (ENVIRONMENT) ---
function updateEnvironment() {
    if (!scene) return;
    const mFloor = typeof minFloor !== 'undefined' ? minFloor : 0.95;
    const groundY = mFloor - 2.5;
    const seasonPreset = SEASON_ENVIRONMENT_PRESETS[selectedEnvironment];

    if (seasonPreset) {
        updateSeasonalEnvironment(seasonPreset, groundY);
    } else if (seasonalEnvironmentGroup) {
        seasonalEnvironmentGroup.visible = false;
    }
    updateThemedEnvironment(selectedEnvironment, groundY);

    if (selectedEnvironment === 'blueprint') {
        const blueprintGroundY = mFloor - 5.0;
        if (!blueprintGrid) {
            blueprintGrid = createBlueprintGridMesh(blueprintGroundY);
            scene.add(blueprintGrid);
        }
        blueprintGrid.position.y = blueprintGroundY;
        if (typeof camera !== 'undefined' && camera) {
            const cellSize = 10;
            blueprintGrid.position.z = Math.floor(camera.position.z / cellSize) * cellSize;
        }
        blueprintGrid.visible = true;
    } else if (blueprintGrid) {
        blueprintGrid.visible = false;
    }
}
window.updateEnvironment = updateEnvironment;

function resetEnvironmentPositions() {
    if (typeof blueprintGrid !== 'undefined' && blueprintGrid) {
        scene.remove(blueprintGrid);
        if (blueprintGrid.geometry) blueprintGrid.geometry.dispose();
        if (blueprintGrid.material) blueprintGrid.material.dispose();
        blueprintGrid = null;
    }
    disposeThemedEnvironmentGroup();
    if (seasonalEnvironmentGroup) {
        scene.remove(seasonalEnvironmentGroup);
        seasonalEnvironmentGroup = null;
        [
            seasonalTreeBigMesh,
            seasonalTreeSmallMesh,
            seasonalGrassBigMesh,
            seasonalGrassSmallMesh
        ].forEach((mesh) => {
            if (!mesh) return;
            if (mesh.material.map) mesh.material.map.dispose();
            mesh.material.dispose();
        });
        seasonalTreeBigMesh = null;
        seasonalTreeSmallMesh = null;
        seasonalGrassBigMesh = null;
        seasonalGrassSmallMesh = null;
        seasonalTreeDummy = null;
        seasonalTreeData = [];
        seasonalGrassData = [];
        seasonalTreeAssetSeason = null;
        seasonalTreeBoundaryGap = SEASONAL_TREE_BOUNDARY_GAP;
        seasonalSpriteInstanceGeometries.forEach((geometry) => geometry.dispose());
        seasonalSpriteInstanceGeometries = [];
        if (seasonalSpriteGeometry) {
            seasonalSpriteGeometry.dispose();
            seasonalSpriteGeometry = null;
        }
    }
    // Recreate the remaining environment objects at the origin (Z=0 area)
    updateEnvironment();
}

let lastEnvironmentRecycleZ = 0;

function recycleEnvironmentObjects(cameraZ) {
    updateSeasonalEnvironmentFade(cameraZ);
    updateThemedEnvironmentFade(cameraZ);

    if (selectedEnvironment === 'blueprint' && blueprintGrid) {
        const cellSize = 10;
        const targetGridZ = Math.floor(cameraZ / cellSize) * cellSize;
        if (blueprintGrid.position.z !== targetGridZ) {
            blueprintGrid.position.z = targetGridZ;
        }
    }

    if (Math.abs(cameraZ - lastEnvironmentRecycleZ) < 30) {
        return;
    }
    lastEnvironmentRecycleZ = cameraZ;

    if (themedEnvironmentGroup && themedEnvironmentGroup.visible) {
        const environmentCameraZ = cameraZ - themedEnvironmentGroup.position.z;
        themedEnvironmentGroup.children.forEach((object) => {
            if (object.userData.instances) {
                let updated = false;
                object.userData.instances.forEach((instance, index) => {
                    if (instance.z > environmentCameraZ + 50) {
                        instance.z -= Math.ceil((instance.z - (environmentCameraZ + 50)) / 1100) * 1100;
                        updated = true;
                    }
                });
                if (updated) {
                    object.userData.instances.sort((first, second) => first.z - second.z);
                    const opacityAttribute = object.geometry.getAttribute('instanceOpacity');
                    object.userData.instances.forEach((instance, index) => {
                        themedEnvironmentDummy.position.set(instance.x, instance.y, instance.z);
                        themedEnvironmentDummy.scale.set(instance.width * (instance.flipX ? -1 : 1), instance.height, 1);
                        themedEnvironmentDummy.updateMatrix();
                        object.setMatrixAt(index, themedEnvironmentDummy.matrix);
                        opacityAttribute.setX(index, instance.opacity);
                    });
                    object.instanceMatrix.needsUpdate = true;
                    opacityAttribute.needsUpdate = true;
                }
            } else if (object.position.z > environmentCameraZ + 50) {
                object.position.z -= Math.ceil((object.position.z - (environmentCameraZ + 50)) / 1100) * 1100;
            }
        });
    }

    if (SEASON_ENVIRONMENT_PRESETS[selectedEnvironment] && seasonalTreeBigMesh && seasonalTreeSmallMesh) {
        let updated = false;
        for (let i = 0; i < seasonalTreeBigMesh.count; i++) {
            const tree = seasonalTreeData[i];
            if (tree.z > cameraZ + 50) {
                tree.z -= Math.ceil((tree.z - (cameraZ + 50)) / 1100) * 1100;
                updated = true;
            }
            const visible = cameraZ >= tree.z && cameraZ - tree.z <= SEASONAL_TREE_VIEW_DISTANCE;
            const sizeLod = cameraZ - tree.z > SEASONAL_TREE_NEAR_LOD_DISTANCE ? 'far' : 'near';
            if (tree.visible !== visible || tree.sizeLod !== sizeLod) updated = true;
        }
        if (updated) {
            for (let i = 0; i < seasonalTreeBigMesh.count; i++) {
                updateSeasonalTreeInstance(i, cameraZ);
            }
            seasonalTreeBigMesh.instanceMatrix.needsUpdate = true;
            seasonalTreeSmallMesh.instanceMatrix.needsUpdate = true;
        }
    }

    if (SEASON_ENVIRONMENT_PRESETS[selectedEnvironment] && seasonalGrassBigMesh && seasonalGrassSmallMesh) {
        let updated = false;
        for (let i = 0; i < seasonalGrassBigMesh.count; i++) {
            const grass = seasonalGrassData[i];
            if (grass.z > cameraZ + 50) {
                grass.z -= Math.ceil((grass.z - (cameraZ + 50)) / 1100) * 1100;
                updated = true;
            }
            const visible = cameraZ >= grass.z && cameraZ - grass.z <= SEASONAL_TREE_VIEW_DISTANCE;
            const sizeLod = cameraZ - grass.z > SEASONAL_TREE_NEAR_LOD_DISTANCE ? 'far' : 'near';
            if (grass.visible !== visible || grass.sizeLod !== sizeLod) updated = true;
        }
        if (updated) {
            for (let i = 0; i < seasonalGrassBigMesh.count; i++) {
                updateSeasonalGrassInstance(i, cameraZ);
            }
            seasonalGrassBigMesh.instanceMatrix.needsUpdate = true;
            seasonalGrassSmallMesh.instanceMatrix.needsUpdate = true;
        }
    }
}
window.recycleEnvironmentObjects = recycleEnvironmentObjects;

// --- HOA VĂN BÓNG (PROCEDURAL TEXTURES) ---
const patternTextures = {};
function getPatternTexture(type) {
    if (patternTextures[type]) return patternTextures[type];

    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // Nền trắng để nhân (multiply) với màu gốc của material không bị mất màu
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    // Họa tiết màu tối hoặc xám để hiện rõ trên nền màu sáng
    ctx.fillStyle = '#666666';
    ctx.strokeStyle = '#666666';

    if (type === 'checkerboard') {
        const squares = 8;
        const sqSize = size / squares;
        for (let i = 0; i < squares; i++) {
            for (let j = 0; j < squares; j++) {
                if ((i + j) % 2 === 0) ctx.fillRect(i * sqSize, j * sqSize, sqSize, sqSize);
            }
        }
    } else if (type === 'stripes') {
        const stripes = 8;
        const stripeWidth = size / (stripes * 2);
        for (let i = 0; i < stripes * 2; i += 2) {
            ctx.fillRect(i * stripeWidth, 0, stripeWidth, size);
        }
    } else if (type === 'dots') {
        const cols = 6;
        const spacing = size / cols;
        const radius = spacing * 0.25;
        for (let i = 0; i <= cols; i++) {
            for (let j = 0; j <= cols; j++) {
                ctx.beginPath();
                ctx.arc(i * spacing, j * spacing, radius, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    } else if (type === 'grid') {
        ctx.lineWidth = 15;
        const lines = 8;
        const spacing = size / lines;
        for (let i = 0; i <= lines; i++) {
            ctx.beginPath(); ctx.moveTo(i * spacing, 0); ctx.lineTo(i * spacing, size); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * spacing); ctx.lineTo(size, i * spacing); ctx.stroke();
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    if (typeof renderer !== 'undefined' && renderer && renderer.capabilities && typeof renderer.capabilities.getMaxAnisotropy === 'function') {
        const aaStatus = window.AntiAliasingManager ? window.AntiAliasingManager.getStatusInfo() : null;
        const maxAniso = renderer.capabilities.getMaxAnisotropy() || 1;
        if (aaStatus && aaStatus.effectiveMode === 'msaa_fxaa') {
            texture.anisotropy = Math.min(8, maxAniso);
        } else if (!aaStatus || aaStatus.effectiveMode !== 'off') {
            texture.anisotropy = Math.min(4, maxAniso);
        }
    }
    patternTextures[type] = texture;
    return texture;
}

// --- CẬP NHẬT TÙY CHỈNH BÓNG ---
function updateBallCustomization() {
    if (!ball || !ball.material) return;

    // Cập nhật Pattern
    if (selectedBallPattern === 'wireframe') {
        ball.material.wireframe = true;
        ball.material.map = null;
    } else if (selectedBallPattern === 'solid') {
        ball.material.wireframe = false;
        ball.material.map = null;
    } else {
        ball.material.wireframe = false;
        ball.material.map = getPatternTexture(selectedBallPattern);
    }
    ball.material.needsUpdate = true;

    // Nếu không phải là Dynamic Color, gán màu ngay lập tức
    if (selectedBallColor !== 'dynamic') {
        let hexColor = 0x00ffff;
        let emissiveColor = 0x003355;

        if (selectedBallColor === 'cyan') { hexColor = 0x00ffff; emissiveColor = 0x003355; }
        else if (selectedBallColor === 'pink') { hexColor = 0xff00ff; emissiveColor = 0x550055; }
        else if (selectedBallColor === 'yellow') { hexColor = 0xffff00; emissiveColor = 0x555500; }
        else if (selectedBallColor === 'white') { hexColor = 0xffffff; emissiveColor = 0x333333; }

        ball.material.color.setHex(hexColor);
        if (ball.material.emissive) {
            ball.material.emissive.setHex(emissiveColor);
        }
        if (ball.material.specular) {
            ball.material.specular.setHex(0x000000);
        }
        if (typeof ball.material.shininess !== 'undefined') {
            ball.material.shininess = 0;
        }
    }
}
window.updateBallCustomization = updateBallCustomization;


// --- VÒNG LẶP CHÍNH (biến trạng thái khai báo tại js/core/variables.js) ---

function syncSharedMaterial(mat, currentFrameHex, tempColor) {
    if (!mat) return;
    if (mat.color && mat.color.getHex() !== currentFrameHex) {
        mat.color.setHex(currentFrameHex);
        if (mat.emissive && tempColor) mat.emissive.copy(tempColor).multiplyScalar(0.2);
    }
}

function syncSharedGlow(glowMat, currentFrameHex) {
    if (!glowMat) return;
    if (glowMat.uniforms && glowMat.uniforms.color) {
        if (glowMat.uniforms.color.value.getHex() !== currentFrameHex) {
            glowMat.uniforms.color.value.setHex(currentFrameHex);
        }
    } else if (glowMat.color && glowMat.color.getHex() !== currentFrameHex) {
        glowMat.color.setHex(currentFrameHex);
    }
}

const MAX_GAME_FPS = 360;
const FIXED_DT = 1 / MAX_GAME_FPS;
const MAX_FRAME_DELTA = 0.05;
const MAX_SIMULATION_STEPS = Math.floor(MAX_FRAME_DELTA / FIXED_DT);
let _physicsAccumulator = 0;
let _smoothFixFrameTime = 1 / 60;
let _smoothFixScale = 1;

function animate(rafTime) {
    requestAnimationFrame(animate);

    const now = performance.now();
    const frameTimestamp = (typeof rafTime === 'number' && rafTime > 0) ? rafTime : now;
    const configuredLimit = (typeof window.getEffectiveMaxFps === 'function')
        ? window.getEffectiveMaxFps()
        : (typeof window.maxFps !== 'undefined' ? window.maxFps : 0);
    const limitValue = Number.isFinite(configuredLimit) && configuredLimit > 0
        ? Math.min(configuredLimit, MAX_GAME_FPS)
        : MAX_GAME_FPS;

    const frameDuration = 1000 / limitValue;
    const elapsed = frameTimestamp - lastFrameTime;
    if (elapsed + 0.01 < frameDuration) {
        return;
    }
    if (elapsed > frameDuration * 2) {
        lastFrameTime = frameTimestamp;
    } else {
        lastFrameTime += frameDuration;
    }

    const clockDelta = clock.getDelta();
    let rawDelta = (_lastRenderRafTime > 0 && frameTimestamp > _lastRenderRafTime)
        ? (frameTimestamp - _lastRenderRafTime) * 0.001
        : clockDelta;
    _lastRenderRafTime = frameTimestamp;

    if (!Number.isFinite(rawDelta) || rawDelta <= 0) {
        rawDelta = clockDelta;
    }
    const frameDelta = Math.min(MAX_FRAME_DELTA, Math.max(0, Number.isFinite(rawDelta) ? rawDelta : 0));
    _smoothedFrameDelta = frameDelta;

    const smoothFixActive = window.smoothFixEnabled === true && isPlaying && !isPaused;
    if (smoothFixActive && frameDelta > 0) {
        const frameTimeAlpha = 1 - Math.exp(-frameDelta / 0.8);
        _smoothFixFrameTime += (frameDelta - _smoothFixFrameTime) * frameTimeAlpha;
        const estimatedFps = 1 / Math.max(_smoothFixFrameTime, 1 / MAX_GAME_FPS);
        const targetScale = Math.max(0.35, Math.min(1, estimatedFps / 45));
        _smoothFixScale += (targetScale - _smoothFixScale) * Math.min(1, frameDelta * 2);
    } else {
        _smoothFixFrameTime = 1 / 60;
        _smoothFixScale = 1;
    }
    const simulationFrameDelta = smoothFixActive ? frameDelta * _smoothFixScale : frameDelta;

    if (window.AdaptivePerformanceManager) {
        window.AdaptivePerformanceManager.tick(now, isPlaying, typeof gameSpeed !== 'undefined' ? gameSpeed : 1.0);
    }

    // Zero-GC combo UI auto-hide check
    if (comboHideDeadline > 0 && now >= comboHideDeadline) {
        clearPerfectComboUI();
    }

    if (typeof recycleEnvironmentObjects === 'function' && camera && camera.position.z !== _lastRecycleCallCamZ) {
        _lastRecycleCallCamZ = camera.position.z;
        recycleEnvironmentObjects(camera.position.z);
    }

    if (typeof showFpsEnabled !== 'undefined' && showFpsEnabled) {
        fpsFrameCount++;
        const elapsedFps = now - fpsLastTime;
        if (elapsedFps >= 250) {
            if (elapsedFps > 400) {
                // Nếu khoảng thời gian đo bị gián đoạn do pause, chuyển tab hoặc hitch OS,
                // reset bộ đếm để không tính ra mẫu FPS rác (1-10 FPS) làm biến dạng đồ thị.
                fpsFrameCount = 0;
                fpsLastTime = now;
            } else {
                let fpsValue = Math.round((fpsFrameCount * 1000) / elapsedFps);
                // Làm mịn tần số quét màn hình chuẩn (chống jitter quantization giữa chu kỳ đồng hồ 180ms và tần số 144Hz)
                if (fpsValue >= 136 && fpsValue <= 148) fpsValue = 144;
                else if (fpsValue >= 114 && fpsValue <= 124) fpsValue = 120;
                else if (fpsValue >= 158 && fpsValue <= 168) fpsValue = 165;
                else if (fpsValue >= 56 && fpsValue <= 64) fpsValue = 60;
                else if (fpsValue >= 228 && fpsValue <= 248) fpsValue = 240;

                fpsFrameCount = 0;
                fpsLastTime = now;

                if (window.FPSGraphManager) {
                    window.FPSGraphManager.record(now, fpsValue, rawDelta);
                } else {
                    const fpsTextEl = document.getElementById('fps-value-text');
                    if (fpsTextEl) {
                        if (window.lastDisplayedFps !== fpsValue) {
                            fpsTextEl.textContent = `FPS: ${fpsValue}`;
                            window.lastDisplayedFps = fpsValue;
                        }
                    } else {
                        if (!fpsHudEl) fpsHudEl = document.getElementById('fps-hud');
                        if (fpsHudEl) {
                            if (typeof window.lastDisplayedFps === 'undefined') window.lastDisplayedFps = -1;
                            if (window.lastDisplayedFps !== fpsValue) {
                                fpsHudEl.textContent = `FPS: ${fpsValue}`;
                                window.lastDisplayedFps = fpsValue;
                            }
                        }
                    }
                }
            }
        }
    }

    const isIntroOpaqueCovering = !isPlaying &&
        window.introCompleted !== true &&
        typeof introOverlay !== 'undefined' && introOverlay &&
        introOverlay.style.display !== 'none' &&
        !introOverlay.classList.contains('hidden');

    // Khi Intro còn đang che kín toàn màn hình, tạm dừng render & cập nhật cảnh 3D ẩn phía sau
    // để nhường 100% CPU/GPU/compositor cho SVG Intro & màn hình tải.
    if (isIntroOpaqueCovering && !window._forceIdleSceneRender) {
        _physicsAccumulator = 0;
        return;
    }

    if (rhythmModeUI) {
        _physicsAccumulator = 0;
        try {
            rhythmModeUI.update();
        } catch (error) {
            console.error('[Rhythm mode] Playback failed:', error);
            if (rhythmModeUI) {
                rhythmModeUI.destroy();
                rhythmModeUI = null;
            }
            returnToMenu();
            showCyberModal({ title: 'Beat Piano / Beat Shooter', message: error.message, type: 'alert' });
        }
        return;
    }

    const isStartMenuOpaqueIdle = !isPlaying &&
        typeof startScreen !== 'undefined' && startScreen &&
        startScreen.style.display !== 'none' &&
        !startScreen.classList.contains('hidden') &&
        (startScreen.style.opacity === '' || parseFloat(startScreen.style.opacity) >= 0.99) &&
        (typeof gameoverScreen === 'undefined' || !gameoverScreen || gameoverScreen.style.display === 'none' || gameoverScreen.classList.contains('hidden'));

    if (isPaused || (isStartMenuOpaqueIdle && !isPlaying)) {
        _physicsAccumulator = 0;
    } else {
        _physicsAccumulator = Math.min(MAX_FRAME_DELTA, _physicsAccumulator + simulationFrameDelta);
    }

    const simulationSteps = Math.min(
        MAX_SIMULATION_STEPS,
        Math.floor((_physicsAccumulator + 1e-10) / FIXED_DT)
    );
    _physicsAccumulator = Math.max(0, _physicsAccumulator - simulationSteps * FIXED_DT);

    for (let simulationStep = 0; simulationStep < simulationSteps; simulationStep++) {
        let delta = FIXED_DT;
        let audioDelta = FIXED_DT;
        let currentAudioTime = (audio && !audio.paused) ? (audio.currentTime || 0) : 0;

        // --- THUẬT TOÁN ĐỒNG BỘ NHẠC (AUDIO SYNC CORRECTION) ---
        // Liên tục kiểm tra tiến độ bài hát và bù trừ khung hình delta để ép game khớp chuẩn xác từng nhịp beat
        // Tiếp tục đồng bộ thời gian nhạc ngay cả khi đang rơi (trước lúc fail transition)
        // để tránh drift dồn nén khiến delta tăng vọt làm block tăng tốc nhanh khi bóng chạm Glow Mesh
        let isHoldExit = typeof isHoldExitTransition !== 'undefined' && isHoldExitTransition;
        let isInEndingTransition = isFailTransition || isHoldExit;
        if (isPlaying && !isInEndingTransition && audio && !audio.paused) {
            let rawDrift = currentAudioTime - accumulatedSongTime;

            // Tốc độ thực tế của nhạc chỉ đạt tối đa 3.0x, ta đồng bộ thời gian theo tốc độ này
            let currentAudioSpeed = Math.min(3.0, gameSpeed);

            if (Math.abs(rawDrift) >= 0.5) {
                accumulatedSongTime = currentAudioTime;
                _smoothedAudioDrift = 0;
            } else {
                // Lọc nhiễu bậc thang từ audio.currentTime (vốn cập nhật theo từng cụm 20-40ms)
                _smoothedAudioDrift += (rawDrift - _smoothedAudioDrift) * 0.1;

                const deadzone = 0.025;
                if (Math.abs(_smoothedAudioDrift) > deadzone) {
                    const excessDrift = _smoothedAudioDrift - Math.sign(_smoothedAudioDrift) * deadzone;
                    const rawCorrection = (excessDrift * 0.08) / currentAudioSpeed;
                    // Giới hạn vi chỉnh tối đa ±4% mỗi fixed step để triệt tiêu hiện tượng khựng / giật nhịp ở FPS cao
                    const maxStepAdj = FIXED_DT * 0.04;
                    const clampedCorrection = Math.max(-maxStepAdj, Math.min(maxStepAdj, rawCorrection));
                    audioDelta += clampedCorrection;
                }
            }
            accumulatedSongTime += audioDelta * currentAudioSpeed;
        } else {
            _smoothedAudioDrift = 0;
        }

        const shouldRunSceneAnimations = !isPaused && !isStartMenuOpaqueIdle;
        if (shouldRunSceneAnimations) {
            _worldAnimTime += delta;
        }

        if (isPlaying) {
            // --- AUTOPLAY UPDATE ---
            if (window.AutoplayManager) {
                const autoResult = window.AutoplayManager.update(
                    delta,
                    tiles,
                    currentTileIndex,
                    isFalling,
                    isInEndingTransition,
                    jumpElapsedTime,
                    flightTime,
                    ball
                );
                if (autoResult.holdExited && !isInEndingTransition) {
                    isFalling = true;
                    fallVelocityY = 0; // Bóng rơi xuống luôn
                    fallVelocityZ = ballVelocityZ;
                    fallVelocityX = 0;

                    if (typeof isHoldExitTransition !== 'undefined') isHoldExitTransition = true;
                    isHoldExit = true;
                    isInEndingTransition = true;
                    failTimeElapsed = 0;
                    startFailAudioEffect();
                } else if (autoResult.targetX !== null && !isInEndingTransition) {
                    ballTargetX = autoResult.targetX;
                }
            }

            // --- ĐỒNG BỘ ROUND & TỐC ĐỘ (ĐỒ THỊ TUYẾN TÍNH y = ax + b) ---
            if (!isInEndingTransition) {
                if (audio && audio.duration) {
                    if (activeRoundCount >= 1 || activeEndlessMode || isEndlessMode) {
                        const currentTile = (typeof tiles !== 'undefined' && typeof currentTileIndex !== 'undefined') ? tiles[currentTileIndex] : null;
                        const totalBeatsCount = (beatmapBeats && beatmapBeats.length > 1) ? (beatmapBeats.length - 1) : 1;

                        // x: Biến tiến trình tuyến tính từ 0.0 (block đầu) -> 1.0 (vừa chạm block cuối)
                        let x = 0;
                        if (currentTile && currentTile.userData && typeof currentTile.userData.beatIndex === 'number') {
                            const k = currentTile.userData.beatIndex; // 1-based beat index
                            const alpha = (typeof flightTime !== 'undefined' && flightTime > 0) ? Math.min(1.0, Math.max(0.0, jumpElapsedTime / flightTime)) : 0;
                            x = Math.min(1.0, Math.max(0.0, ((k - 1) + alpha) / totalBeatsCount));
                        } else if (beatmapBeats && beatmapBeats.length > 1) {
                            const firstBeat = beatmapBeats[0] || 0;
                            const lastBeat = beatmapBeats[beatmapBeats.length - 1];
                            const curTime = currentAudioTime || accumulatedSongTime || 0;
                            x = Math.min(1.0, Math.max(0.0, (curTime - firstBeat) / Math.max(0.001, lastBeat - firstBeat)));
                        }

                        const completedRounds = Math.max(0, (activeRoundCount || 1) - 1);
                        const speedGain = (typeof SPEED_GAIN_PER_ROUND !== 'undefined' ? SPEED_GAIN_PER_ROUND : 0.21);

                        // Đồ thị y = ax + b:
                        // b = 1.0 + (Round - 1) * speedGain (Tốc độ khởi đầu round)
                        // a = speedGain (Độ dốc tăng tốc)
                        // x = [0.0 -> 1.0]
                        // Khi x = 1.0 (vừa chạm block cuối): y = 1.0 + Round * speedGain
                        const b = 1.0 + (completedRounds * speedGain);
                        const a = speedGain;
                        gameSpeed = Math.min(200.0, b + a * x);
                    } else {
                        gameSpeed = 1.0;
                    }
                    // Tốc độ game speed có thể lên rất cao, nhưng tốc độ phát nhạc audio.playbackRate vẫn giữ trần 3.0x
                    const targetPlaybackRate = Math.min(3.0, gameSpeed);
                    // Làm mượt tốc độ phát nhạc siêu vi mô (Continuous Audio Glissando / Smooth Linear Interpolation)
                    // Cập nhật mỗi ~35ms với bước vi chỉnh cực nhỏ (<= 0.003) và độ chính xác 1/1000
                    // Triệt tiêu hoàn toàn hiện tượng nhảy nấc / giật bậc thang bất ngờ, đảm bảo âm nhạc tăng tốc êm dịu, mượt mà tự nhiên
                    if (typeof window._lastAudioPlaybackRateSetTime === 'undefined') {
                        window._lastAudioPlaybackRateSetTime = 0;
                    }
                    const timeSinceLastRateSet = now - window._lastAudioPlaybackRateSetTime;
                    if (timeSinceLastRateSet >= 35) {
                        const currentRate = audio.playbackRate;
                        const diff = targetPlaybackRate - currentRate;
                        if (Math.abs(diff) >= 0.001) {
                            const maxStep = 0.003;
                            const step = Math.sign(diff) * Math.min(Math.abs(diff), maxStep);
                            audio.playbackRate = Math.round((currentRate + step) * 1000) / 1000;
                            window._lastAudioPlaybackRateSetTime = now;
                        }
                    }
                }

                const isWarmup = !activeEndlessMode || (roundCount === 0 && totalTilesJumped < 16);
                const roundedSpeed = Math.round(gameSpeed * 100) / 100;
                const progress = (isWarmup && beatmapBeats && beatmapBeats.length > 0) ? Math.min(100, Math.floor((totalTilesJumped / beatmapBeats.length) * 100)) : 0;

                // Tối ưu hóa: Giới hạn tần suất cập nhật DOM text cho speedEl (~12 FPS / 80ms) trừ khi chuyển Round/Mode
                // Triệt tiêu hoàn toàn hiện tượng Forced Synchronous Layout / Layout Thrashing trong khung hình WebGL
                if (typeof lastDisplayedSpeedTime === 'undefined') {
                    window.lastDisplayedSpeedTime = 0;
                    window.lastDisplayedIsWarmup = null;
                }
                const speedTimeElapsed = now - window.lastDisplayedSpeedTime;
                const roundChanged = lastDisplayedRound !== activeRoundCount;
                const modeChanged = window.lastDisplayedIsWarmup !== isWarmup;
                if (roundChanged || modeChanged || (speedTimeElapsed >= 80 && (lastDisplayedSpeedValue !== roundedSpeed || lastDisplayedProgress !== progress))) {
                    window.lastDisplayedSpeedTime = now;
                    lastDisplayedSpeedValue = roundedSpeed;
                    lastDisplayedProgress = progress;
                    lastDisplayedRound = activeRoundCount;
                    window.lastDisplayedIsWarmup = isWarmup;
                    const warmupStr = (typeof t === 'function') ? t('warmup') : 'Khởi động';
                    const roundStr = (typeof t === 'function') ? t('round') : 'Màn';
                    const modeText = isWarmup ? `${warmupStr} ${progress}%` : `${roundStr} ${activeRoundCount}`;
                    if (speedEl) speedEl.textContent = `${roundedSpeed.toFixed(2)}x (${modeText})`;
                }
            }
        }

        if (shouldRunSceneAnimations) {
            // --- CẬP NHẬT MÀU BÓNG (THEO COMBO HOẶC TÙY CHỈNH) ---
            if (ball && ball.material) {
                if (selectedBallColor === 'dynamic') {
                    if (!window._ballTempColor) { window._ballTempColor = new THREE.Color(); window._ballTempEmissive = new THREE.Color(); }
                    let targetBallColor = 0x00ffff; // Cyan mặc định
                    let targetEmissiveColor = 0x003355;

                    if (comboCount >= 15) { targetBallColor = 0xff00ff; targetEmissiveColor = 0x550055; } // Tím
                    else if (comboCount >= 8) { targetBallColor = 0xffaa00; targetEmissiveColor = 0x553300; } // Cam
                    else if (comboCount >= 6) { targetBallColor = 0xffff00; targetEmissiveColor = 0x555500; } // Vàng

                    if (ball.material.color.getHex() !== targetBallColor) {
                        window._ballTempColor.setHex(targetBallColor);
                        ball.material.color.lerp(window._ballTempColor, 15 * delta); // Hiệu ứng chuyển màu mượt mà (Fade)
                        if (ball.material.emissive) {
                            window._ballTempEmissive.setHex(targetEmissiveColor);
                            ball.material.emissive.lerp(window._ballTempEmissive, 15 * delta);
                        }
                    }
                }
                // Nếu không phải dynamic, màu đã được set trong updateBallCustomization(), không cần update mỗi frame.
            }

            // --- CẬP NHẬT GẠCH & MÀU SẮC ---
            const time = _worldAnimTime;

            let currentFrameHex = undefined;
            if (dynamicColorsEnabled && typeof tempColor !== 'undefined') {
                const hue = (time * 0.2) % 1;
                tempColor.setHSL(hue, 0.8, 0.5);
                currentFrameHex = tempColor.getHex();
            }

            // --- CẬP NHẬT BIÊN (BOUNDARIES) ---
            if (leftBoundaryLine && camera) {
                const targetBoundaryZ = camera.position.z - 150;
                const targetBoundaryY = (typeof surfaceY !== 'undefined' ? surfaceY : 0.2) - 0.02;
                if (leftBoundaryLine.position.z !== targetBoundaryZ) {
                    leftBoundaryLine.position.z = targetBoundaryZ;
                    if (rightBoundaryLine) rightBoundaryLine.position.z = targetBoundaryZ;
                }
                if (leftBoundaryLine.position.y !== targetBoundaryY) {
                    leftBoundaryLine.position.y = targetBoundaryY;
                    if (rightBoundaryLine) rightBoundaryLine.position.y = targetBoundaryY;
                }

                if (dynamicColorsEnabled && typeof tempColor !== 'undefined') {
                    leftBoundaryLine.material.color.copy(tempColor);
                    if (rightBoundaryLine && rightBoundaryLine.material !== leftBoundaryLine.material) {
                        rightBoundaryLine.material.color.copy(tempColor);
                    }
                } else if (leftBoundaryLine.material.color.getHex() !== 0x00ffff) {
                    leftBoundaryLine.material.color.setHex(0x00ffff);
                    if (rightBoundaryLine && rightBoundaryLine.material !== leftBoundaryLine.material) {
                        rightBoundaryLine.material.color.setHex(0x00ffff);
                    }
                }
            }

            if (dynamicColorsEnabled && currentFrameHex !== undefined) {
                syncSharedMaterial(window.globalTileMatCyan, currentFrameHex, tempColor);
                syncSharedMaterial(window.globalTileMatMagenta, currentFrameHex, tempColor);
                syncSharedMaterial(window.globalTileDimmedMatCyan, currentFrameHex, tempColor);
                syncSharedMaterial(window.globalTileDimmedMatMagenta, currentFrameHex, tempColor);

                if (window.globalBorderMatCyan && window.globalBorderMatCyan.color.getHex() !== currentFrameHex) {
                    window.globalBorderMatCyan.color.setHex(currentFrameHex);
                }
                if (window.globalBorderMatMagenta && window.globalBorderMatMagenta.color.getHex() !== currentFrameHex) {
                    window.globalBorderMatMagenta.color.setHex(currentFrameHex);
                }
                if (window.globalBorderMatVortex && window.globalBorderMatVortex.color.getHex() !== currentFrameHex) {
                    window.globalBorderMatVortex.color.setHex(currentFrameHex);
                }

                syncSharedGlow(window.globalTileGlowMatCyan, currentFrameHex);
                syncSharedGlow(window.globalTileGlowMatMagenta, currentFrameHex);

                if (window.DashBlocksManager) {
                    window.DashBlocksManager.syncDynamicColor(currentFrameHex, tempColor, true);
                }
            } else {
                if (window.globalTileMatCyan && window.globalTileMatCyan.color.getHex() !== 0x00ffff) {
                    window.globalTileMatCyan.color.setHex(0x00ffff);
                    if (window.globalTileMatCyan.emissive) window.globalTileMatCyan.emissive.setHex(0x002233);
                }
                if (window.globalTileMatMagenta && window.globalTileMatMagenta.color.getHex() !== 0xff00ff) {
                    window.globalTileMatMagenta.color.setHex(0xff00ff);
                    if (window.globalTileMatMagenta.emissive) window.globalTileMatMagenta.emissive.setHex(0x220022);
                }
                if (window.globalBorderMatCyan && window.globalBorderMatCyan.color.getHex() !== 0x00ffff) {
                    window.globalBorderMatCyan.color.setHex(0x00ffff);
                }
                if (window.globalBorderMatMagenta && window.globalBorderMatMagenta.color.getHex() !== 0xff00ff) {
                    window.globalBorderMatMagenta.color.setHex(0xff00ff);
                }
                if (window.globalBorderMatVortex && window.globalBorderMatVortex.color.getHex() !== 0xffaa00) {
                    window.globalBorderMatVortex.color.setHex(0xffaa00);
                }
                if (window.DashBlocksManager) {
                    window.DashBlocksManager.syncDynamicColor(0, null, false);
                }
            }

            const tilesCount = tiles.length;
            const camZForCulling = typeof camera !== 'undefined' && camera ? camera.position.z : (typeof ball !== 'undefined' && ball ? ball.position.z + 10 : 0);

            // Cơ chế Block Bouncy dựa trên Tiles Hop – Remake (Half-sine impulse: -Math.sin(b * Math.PI) * amplitude)
            // Cố định ở tốc độ 1x (baseDecay = 9.0), khi gameSpeed > 1x tăng tỉ lệ dịu không giới hạn trần 3x
            const baseDecay = 9.0;
            const isDynamicBounce = typeof dynamicBounceSpeedEnabled !== 'undefined' && dynamicBounceSpeedEnabled;
            const activeBounceSpeed = typeof gameSpeed !== 'undefined' ? Math.max(1.0, gameSpeed) : 1.0;
            const bounceSpeedRatio = isDynamicBounce
                ? Math.sqrt(activeBounceSpeed)
                : (1.0 + Math.sqrt(activeBounceSpeed - 1.0) * 0.35);
            const bounceDecaySpeed = baseDecay * bounceSpeedRatio;
            const baseBounceAmplitude = 0.52;
            const scaleLerpSpeed = Math.min(1.0, 10 * delta);

            // Hoist các biến invariant ra khỏi vòng lặp tiles để triệt tiêu điểm nghẽn
            const targetTileScaleCached = typeof currentTileScale !== 'undefined' ? currentTileScale : 1.0;
            const isHitboxVisibleCached = typeof showHitboxEnabled !== 'undefined' && showHitboxEnabled;
            const currentRoundCached = typeof roundCount !== 'undefined' ? roundCount : 0;
            const bVelocityZCached = typeof baseBallVelocityZ !== 'undefined' ? baseBallVelocityZ : -40;
            const speedZCached = Math.abs(bVelocityZCached);
            const spawnAnimModeCached = typeof spawnAnimationMode !== 'undefined' ? spawnAnimationMode : 'none';
            const animationMultiplierCached = Math.max(1.0, gameSpeed * 0.8);
            const enterSpeedSlideCached = 1 - Math.exp(-12 * animationMultiplierCached * delta);

            for (let ti = 0; ti < tilesCount; ti++) {
                const tile = tiles[ti];
                if (!tile) continue;

                const tileTargetZ = tile.userData.targetZ !== undefined ? tile.userData.targetZ : tile.position.z;
                if (tileTargetZ <= camZForCulling - 250) {
                    // Do mảng tiles được xếp đơn điệu giảm dần theo Z, toàn bộ các tile tiếp theo
                    // chắc chắn đã vượt khỏi khoảng nhìn culling -> ẩn hết và thoát sớm vòng lặp để tiết kiệm Three.js traversal
                    for (let aheadIdx = ti; aheadIdx < tilesCount; aheadIdx++) {
                        const aheadTile = tiles[aheadIdx];
                        if (aheadTile && aheadTile.visible && !aheadTile.userData.isEntering) {
                            aheadTile.visible = false;
                        } else if (aheadTile && !aheadTile.visible && !aheadTile.userData.isEntering) {
                            // Tile này và các tile tiếp theo đã được ẩn từ các frame trước, thoát ngay
                            break;
                        }
                    }
                    break;
                }

                const isVisible = tile.position.z < camZForCulling + 30 && tile.position.z > camZForCulling - 250;

                // Tối ưu hiệu năng: Tắt visibility cho Three.js và bỏ qua tính toán vật lý, đổi màu cho các tile không nằm trong khung nhìn
                if (!isVisible) {
                    if (tile.visible && !tile.userData.isEntering) {
                        tile.visible = false;
                    }
                    continue;
                } else {
                    if (!tile.visible) {
                        tile.visible = true;
                    }
                }

                const uData = tile.userData;

                if (dynamicColorsEnabled && currentFrameHex !== undefined) {
                    if (uData.themeColor !== currentFrameHex) {
                        uData.themeColor = currentFrameHex;
                    }
                    if (uData.isVortexTile && uData.centerMesh && uData.centerMesh.material) {
                        if (uData.centerMesh.material.color.getHex() !== currentFrameHex) {
                            uData.centerMesh.material.color.setHex(currentFrameHex);
                        }
                    }
                } else if (uData.isVortexTile) {
                    if (uData.themeColor !== 0xffaa00) {
                        uData.themeColor = 0xffaa00;
                    }
                    if (uData.centerMesh && uData.centerMesh.material && uData.centerMesh.material.color.getHex() !== 0xffaa00) {
                        uData.centerMesh.material.color.setHex(0xffaa00);
                    }
                }

                // Hoạt ảnh tự xoay quanh tâm cho Gạch Nhấn Nhịp (Vortex Block [x])
                // Do centerMesh.matrixAutoUpdate = false, gọi updateMatrix() tại đây giúp cập nhật ma trận đúng 1 lần duy nhất
                if (uData.isVortexTile && uData.centerMesh) {
                    uData.centerMesh.rotation.z += delta * 2.2;
                    uData.centerMesh.updateMatrix();
                }

                // Fast-path: Chỉ xử lý fade nếu cờ centerMeshFade được bật (tránh chuỗi lookup sâu trên hàng trăm tile mỗi frame)
                if (uData.centerMeshFade) {
                    const cm = uData.centerMesh;
                    if (cm && cm.material) {
                        if (uData.isVortexTile) {
                            if (cm.material.opacity > 0.85) {
                                cm.material.opacity -= delta * 1.5;
                                if (cm.material.opacity <= 0.85) {
                                    cm.material.opacity = 0.85;
                                    uData.centerMeshFade = false;
                                }
                            }
                        } else {
                            cm.material.opacity -= delta * 2.5; // Mờ dần trong ~0.4s
                            if (cm.material.opacity <= 0) {
                                cm.material.opacity = 0.0;
                                uData.centerMeshFade = false;
                                cm.visible = false;
                            }
                        }
                    }
                }


                // Cập nhật block bouncy dựa trên Tiles Hop – Remake (Fast-path: bỏ qua tính toán cho các khối tĩnh đang nghỉ)
                const isDashActive = uData.isDashTile && isDashing && dashTargetTile === tile;
                const hasBounce = (uData.b !== undefined && uData.b > 0) ||
                    (uData.bounceY !== undefined && uData.bounceY !== 0) ||
                    (uData.springVelocityY !== undefined && uData.springVelocityY !== 0) ||
                    isDashActive;
                const needsScale = uData.scale !== targetTileScaleCached;
                const needsHitbox = uData.hitboxMesh && (!uData._hitboxInit || uData.hitboxMesh.visible !== isHitboxVisibleCached);

                if (hasBounce || needsScale || needsHitbox) {
                    let didBounceChange = false;

                    if (hasBounce) {
                        if (isDashActive) {
                            // Khi còn trong thanh gạch Dash: lún sâu xuống và giữ nguyên vị trí lún
                            const sinkTarget = (tileBounceEnabled) ? -baseBounceAmplitude * (uData.bounceIntensity || 1.0) : 0;
                            const sinkLerp = 1 - Math.exp(-25 * delta);
                            uData.bounceY = (uData.bounceY || 0) + (sinkTarget - (uData.bounceY || 0)) * sinkLerp;
                            uData.springVelocityY = 0;
                            uData.b = 0;
                            didBounceChange = true;
                        } else if (uData.isDashTile && (uData.bounceY !== 0 || (uData.springVelocityY !== undefined && uData.springVelocityY !== 0))) {
                            // Khi bóng rời thanh gạch Dash: bật lò xo nảy trả lại vị trí ban đầu (Rebound Spring)
                            const k = 280; // Độ cứng lò xo
                            const c = 22;  // Giảm xóc
                            const forceY = -k * uData.bounceY - c * (uData.springVelocityY || 0);
                            uData.springVelocityY = (uData.springVelocityY || 0) + forceY * delta;
                            uData.bounceY += uData.springVelocityY * delta;

                            if (Math.abs(uData.bounceY) < 0.005 && Math.abs(uData.springVelocityY) < 0.05) {
                                uData.bounceY = 0;
                                uData.springVelocityY = 0;
                            }
                            didBounceChange = true;
                        } else if (uData.b > 0) {
                            uData.b = Math.max(0, uData.b - delta * bounceDecaySpeed);
                            const amp = baseBounceAmplitude * (uData.bounceIntensity || 1.0);
                            uData.bounceY = -Math.sin(uData.b * Math.PI) * amp;
                            didBounceChange = true;
                        } else if (uData.bounceY !== 0) {
                            uData.bounceY = 0;
                            didBounceChange = true;
                        }
                        uData.springY = uData.bounceY; // Đồng bộ an toàn cho các tham chiếu cũ nếu có
                    }

                    if (uData.baseY === undefined) {
                        uData.baseY = 0;
                    }

                    const targetTileY = uData.baseY + (uData.bounceY || 0);
                    if (didBounceChange || tile.position.y !== targetTileY) {
                        tile.position.y = targetTileY;
                    }

                    // Cập nhật tỷ lệ scale mượt mà khi gạch thu nhỏ hoặc phóng to
                    let currentScale = uData.scale !== undefined ? uData.scale : 1.0;
                    let scaleChanged = false;
                    if (Math.abs(currentScale - targetTileScaleCached) > 0.001) {
                        currentScale += (targetTileScaleCached - currentScale) * scaleLerpSpeed;
                        uData.scale = currentScale;
                        scaleChanged = true;
                    } else if (uData.scale !== targetTileScaleCached) {
                        currentScale = targetTileScaleCached;
                        uData.scale = targetTileScaleCached;
                        scaleChanged = true;
                    }

                    if (scaleChanged || tile.scale.x !== currentScale) {
                        tile.scale.set(currentScale, currentScale, 1.0);
                    }

                    // Cập nhật hitbox cho gạch nếu cơ chế Show Hitbox bật
                    if (uData.hitboxMesh) {
                        const hitboxMesh = uData.hitboxMesh;
                        if (hitboxMesh.visible !== isHitboxVisibleCached) hitboxMesh.visible = isHitboxVisibleCached;
                        if (isHitboxVisibleCached && (scaleChanged || !uData._hitboxInit)) {
                            uData._hitboxInit = true;
                            const scaleX = tileWidth + (ballRadius * 2.5 / currentScale);
                            const scaleY = tileLength + (ballRadius * 1.64 / currentScale);
                            hitboxMesh.scale.set(scaleX, scaleY, 0.4);
                        }
                    }
                }

                // Chờ đến reaction-distance mới bắt đầu đưa block về đúng vị trí beat.
                if (isPlaying && tile.userData.isDelayedAppearance) {
                    const tileRound = (tile.userData && typeof tile.userData.roundValue !== 'undefined') ? tile.userData.roundValue : currentRoundCached;
                    let reactionTime = 1.0;
                    if (tileRound > 1) {
                        reactionTime = Math.max(0.25, 1.0 - (tileRound - 1) * (0.75 / 9));
                    }

                    const triggerDistance = speedZCached * reactionTime;
                    if (ball.position.z <= tile.userData.targetZ + triggerDistance) {
                        tile.visible = true;
                        tile.userData.isDelayedAppearance = false;

                        if (spawnAnimModeCached === 'slide' || spawnAnimModeCached === 'mix') {
                            tile.userData.isEntering = true;
                        } else {
                            tile.position.z = tile.userData.targetZ;
                            tile.userData.isEntering = false;
                        }
                    }
                }

                // Animation spawn
                if (tile.userData.isEntering) {
                    if (spawnAnimModeCached === 'slide' || spawnAnimModeCached === 'mix') {
                        const targetZ = tile.userData.targetZ;
                        tile.position.z += (targetZ - tile.position.z) * enterSpeedSlideCached;

                        // Tạm tắt distToTargetZ < 15 (auto instant) để slide mượt ngay cả khi nhịp dồn dập
                        const snapCheckZ = (tile.userData && tile.userData.isDashTile && tile.userData.startZ !== undefined)
                            ? tile.userData.startZ
                            : targetZ;
                        if (ball.position.z < snapCheckZ || Math.abs(tile.position.z - targetZ) < 0.1) {
                            tile.position.z = targetZ;
                            tile.userData.isEntering = false;
                        }
                    } else {
                        if (tile.userData.targetZ !== undefined) {
                            tile.position.z = tile.userData.targetZ;
                        }
                        tile.userData.isEntering = false;
                    }
                }
            }

            // --- CẬP NHẬT KHỐI DI CHUYỂN (TỪ MANAGER) ---
            if (typeof window.MovingBlocksManager !== 'undefined') {
                window.MovingBlocksManager.update(delta, gameSpeed, ball.position.z, currentFrameHex);
            }

            // --- CẬP NHẬT FAKE BLOCKS ---
            if (typeof window.FakeBlocksManager !== 'undefined') {
                window.FakeBlocksManager.update(delta, gameSpeed, ball, currentTileIndex, currentFrameHex);
            }

            // --- POOLING & LAZY SPAWN ---
            if (isPlaying && currentTileIndex > blocksBehindLimit) {
                const recycled = tiles.shift();
                if (spawnAnimationMode !== 'none') {
                    recycled.userData.isExiting = true;
                    exitingTiles.push(recycled);
                } else {
                    pushTileToPool(recycled);
                }
                currentTileIndex--;
            }

            // Tối ưu hóa: Giới hạn tối đa 3 exitingTiles cùng lúc để tránh tích tụ draw call/overdraw ở tốc độ cao
            while (exitingTiles.length > 3) {
                const oldest = exitingTiles.shift();
                oldest.userData.exitVelZ = undefined;
                oldest.userData.exitStartZ = undefined;
                oldest.userData.exitOpacity = undefined;
                pushTileToPool(oldest);
            }

            const fadeSpeedMult = Math.max(1.0, Math.min(3.0, gameSpeed * 0.95));
            const fadeDelta = 2.2 * delta * fadeSpeedMult;

            for (let i = exitingTiles.length - 1; i >= 0; i--) {
                const et = exitingTiles[i];

                // Khởi tạo exit state khi mới bắt đầu thoát
                if (et.userData.exitVelZ === undefined) {
                    et.userData.exitVelZ = 0;
                    et.userData.exitStartZ = et.position.z;
                    // Khởi tạo exitOpacity từ borderLine (luôn visible dù body đã bị dim)
                    const bl = et.userData.borderLine;
                    et.userData.exitOpacity = (bl && bl.material) ? (bl.material.opacity || 1.0) : 1.0;
                    // Đưa scale về bình thường 1 lần khi bắt đầu exit
                    if (et.scale.x !== 1 || et.scale.y !== 1 || et.scale.z !== 1) {
                        et.scale.set(1, 1, 1);
                    }
                }

                // Tăng tốc dần về phía sau (hướng camera) — ease-in
                et.userData.exitVelZ += 60 * delta;
                et.position.z += et.userData.exitVelZ * delta;

                // Cập nhật biến tính toán thời điểm thu hồi (mô phỏng opacity để giữ logic thu hồi cũ)
                et.userData.exitOpacity = Math.max(0, et.userData.exitOpacity - fadeDelta);
                const op = et.userData.exitOpacity;

                // Center dot (vật liệu này đã được clone riêng nên có thể fade độc lập)
                if (et.userData.centerMesh && et.userData.centerMesh.material) {
                    et.userData.centerMesh.material.opacity = Math.max(0, et.userData.centerMesh.material.opacity - fadeDelta);
                }

                // Thu hồi khi viền đã fade hết hoặc đã trượt ra quá xa
                const camZ = typeof camera !== 'undefined' ? camera.position.z : et.userData.exitStartZ + 20;
                if (op <= 0 || et.position.z > camZ + 5) {
                    et.userData.exitVelZ = undefined;
                    et.userData.exitStartZ = undefined;
                    et.userData.exitOpacity = undefined;
                    pushTileToPool(et);
                    const last = exitingTiles.pop();
                    if (i < exitingTiles.length) {
                        exitingTiles[i] = last;
                    }
                }
            }

            // --- CƠ CHẾ SPAWN MỚI: CHỈ LOAD KHỐI KHI VÀO VÙNG NHÌN THẤY ĐƯỢC ---
            // Thay vì load cố định số lượng khối, tính toán khoảng cách hiển thị tối đa (View Distance)
            if (isPlaying) {
                const viewDistance = Math.max(50, blocksAheadLimit * 10);

                while (lastTileZ > ball.position.z - viewDistance) {
                    // Tuân thủ nghiêm ngặt giới hạn render tối đa từ Settings để đảm bảo hiệu năng (tránh giật lag)
                    if (tiles.length - currentTileIndex >= blocksAheadLimit) break;
                    const spawned = spawnTile(false);
                    if (spawned === false) break;
                }

                // Dự phòng bắt buộc: Đảm bảo luôn có tối thiểu vài khối phía trước để tránh lỡ nhịp nhảy
                while (tiles.length - currentTileIndex < Math.min(3, blocksAheadLimit)) {
                    const spawned = spawnTile(false);
                    if (spawned === false) break;
                }
            }

            // --- CẬP NHẬT HIỆU ỨNG (SHOCKWAVES, BOUNDARY PULSES, FLAMES, TRAIL, DASH GLIDE) ---
            if (typeof GameEffectsManager !== 'undefined') {
                const camZ = typeof camera !== 'undefined' ? camera.position.z : (ball ? ball.position.z + 10 : 0);
                const time = _worldAnimTime;
                const nowTime = time;
                GameEffectsManager.updateShockwaves(delta, camZ);
                GameEffectsManager.updateBoundaryPulses(delta, gameSpeed);
                GameEffectsManager.updateBoundaryFlames(delta, time, camera);
                if (typeof GameEffectsManager.updateBoundaryParticles === 'function') {
                    GameEffectsManager.updateBoundaryParticles(delta, gameSpeed, camera);
                }
                GameEffectsManager.updateBallTrail(delta, nowTime, isPlaying && !isVictoryTransition, isFalling, ball);
                if (isVictoryTransition && typeof GameEffectsManager.updateVictoryFlight === 'function') {
                    GameEffectsManager.updateVictoryFlight(delta, victoryTimeElapsed, VICTORY_FLIGHT_DURATION, ball, camera);
                }
                GameEffectsManager.updateDashGlide(delta, isPlaying && !isFalling && !isVictoryTransition && isDashing, ball, dashTargetTile);
            }

            // --- CẬP NHẬT BỤI KHÔNG GIAN (SPACE DUST) ---
            if (typeof starField !== 'undefined' && starField && starField.visible) {
                const baseDustSpeed = 25.0; // Tốc độ cơ bản của bụi
                let dustSpeedMult = typeof gameSpeed !== 'undefined' ? gameSpeed : 1.0;

                // Giảm tốc độ bụi (tắt gió) khi thua game hoặc đang ở trạng thái chuyển cảnh
                if (typeof isFailTransition !== 'undefined' && isInEndingTransition) {
                    dustSpeedMult *= (typeof audio !== 'undefined' && audio) ? Math.max(0, audio.playbackRate) : 0.05;
                } else if (typeof isVictoryTransition !== 'undefined' && isVictoryTransition) {
                    const elapsed = typeof victoryTimeElapsed !== 'undefined' ? victoryTimeElapsed : 0;
                    dustSpeedMult *= Math.max(0, 1.0 - (elapsed / VICTORY_FLIGHT_DURATION)); // Giảm dần về 0
                }

                const moveZ = baseDustSpeed * dustSpeedMult * delta;

                if (typeof starFieldUniforms !== 'undefined' && starFieldUniforms && starFieldUniforms.uZOffset !== undefined) {
                    // Shader (WebGL): Shader tự động wrap-around theo hàm mod()
                    starFieldUniforms.uZOffset.value += moveZ;
                    if (starFieldUniforms.uCamZ) {
                        starFieldUniforms.uCamZ.value = typeof camera !== 'undefined' ? camera.position.z : 10;
                    }
                } else if (starField.geometry && starField.geometry.attributes.position && moveZ !== 0) {
                    // Tối ưu hoá fallback (CPU): tự xử lý reposition/wrap-around
                    const posArr = starField.geometry.attributes.position.array;
                    const camZ = typeof camera !== 'undefined' ? camera.position.z : 10;
                    const rangeZ = 810.0;

                    for (let i = 2, len = posArr.length; i < len; i += 3) {
                        posArr[i] += moveZ;
                        if (posArr[i] - camZ > 10.0) {
                            posArr[i] -= rangeZ;
                        }
                    }
                    starField.geometry.attributes.position.needsUpdate = true;
                }
            }
        }

        if (isPlaying) {
            // --- VẬT LÝ BÓNG ---
            if (isVictoryTransition) {
                victoryTimeElapsed += delta;

                const progress = Math.min(1.0, victoryTimeElapsed / VICTORY_FLIGHT_DURATION);
                const xEase = 1.0 - Math.pow(1.0 - Math.min(1.0, progress * 1.45), 3);
                const zEase = 1.0 - Math.pow(1.0 - progress, 1.4);
                const yEase = 1.0 - Math.pow(1.0 - progress, 3);

                // Quỹ đạo bóng bay cong vút về tâm chân trời (giống video hoàn thành level)
                const flyDistance = 95.0;
                const prevZ = ball.position.z;
                ball.position.x = victoryStartBallX * (1.0 - xEase);
                ball.position.z = victoryStartBallZ - flyDistance * zEase;
                ball.position.y = victoryStartBallY + (2.2 - victoryStartBallY) * yEase + Math.sin(progress * Math.PI) * 6.0;

                // Cuối chặng bay thu nhỏ nhẹ để hòa mượt vào màn hình hoàn thành
                const endScale = progress > 0.86 ? Math.max(0.45, 1.0 - ((progress - 0.86) / 0.14) * 0.55) : 1.0;
                ball.scale.set(endScale, endScale, endScale);
                if (ballRadius) {
                    ball.rotation.x -= Math.abs(ball.position.z - prevZ) / ballRadius;
                }

                victoryCameraDecay = Math.max(0.0, 1.0 - progress);

                if (victoryTimeElapsed >= VICTORY_FLIGHT_DURATION) {
                    isVictoryTransition = false;
                    gameVictory();
                }
            } else if (!isFalling) {
                if (isDashing && dashTargetTile) {
                    // Ball glides on surface of Dash Tile (tracks sunken bounceY)
                    const currentBounceY = (dashTargetTile.userData && dashTargetTile.userData.bounceY !== undefined)
                        ? dashTargetTile.userData.bounceY
                        : 0;
                    ball.position.y = minFloor + currentBounceY;
                    ball.position.z += baseBallVelocityZ * gameSpeed * delta;

                    const uData = dashTargetTile.userData;
                    const startZ = (uData && uData.startZ !== undefined) ? uData.startZ : dashTargetTile.position.z;
                    const exitZ = (uData && uData.endZ !== undefined) ? uData.endZ : (dashTargetTile.position.z - (uData.dashLength || 0) / 2);
                    const startX = (uData && uData.startX !== undefined) ? uData.startX : dashTargetTile.position.x;
                    const exitX = (uData && uData.exitX !== undefined) ? uData.exitX : dashTargetTile.position.x;
                    const actualExitX = (uData && uData.isMoving) ? dashTargetTile.position.x : exitX;

                    const invZ = (uData && uData.invTotalZDist) ? uData.invTotalZDist : (1.0 / Math.max(0.001, startZ - exitZ));
                    const tRatio = Math.max(0, Math.min(1, (startZ - ball.position.z) * invZ));
                    const currentRunwayCenterX = (uData && uData.isMoving)
                        ? dashTargetTile.position.x
                        : (startX + tRatio * (actualExitX - startX));

                    const isAuto = typeof isAutoplay !== 'undefined' && isAutoplay;
                    const isNat = typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay;
                    const isAssist = typeof botAssistEnabled !== 'undefined' && botAssistEnabled;

                    if (isAuto) {
                        ball.position.x = currentRunwayCenterX;
                        ballTargetX = currentRunwayCenterX;
                    } else if (isAssist) {
                        ball.position.x += (currentRunwayCenterX - ball.position.x) * Math.min(1.0, 15 * delta);
                    }

                    // Check falling off the side edges of the dash tile
                    const activeScale = dashTargetTile.userData.scale || 1.0;
                    const maxAllowedOffset = (tileWidth * activeScale / 2) + ballRadius;
                    const diffX = Math.abs(ball.position.x - currentRunwayCenterX);

                    if (diffX > maxAllowedOffset && !isAuto && !isNat) {
                        // Trượt khỏi mép gạch lướt rơi xuống vực!
                        if (tileBounceEnabled && dashTargetTile && dashTargetTile.userData) {
                            dashTargetTile.userData.springVelocityY = 12.0; // Bật trả lại vị trí khi bóng trượt rơi
                        }
                        isFalling = true;
                        clearDashState();
                        fallVelocityY = -5;
                        fallVelocityZ = baseBallVelocityZ * gameSpeed;
                        fallVelocityX = (ballTargetX - ball.position.x) * 15;
                    } else {
                        const dashLength = Math.abs(startZ - exitZ);
                        const totalDashScorePoints = Math.max(1, Math.floor(dashLength / 3));
                        const passedDashScorePoints = Math.min(
                            totalDashScorePoints,
                            Math.floor(Math.max(0, startZ - ball.position.z) / 3)
                        );
                        const scoredDashPoints = Math.min(
                            totalDashScorePoints,
                            Math.max(0, uData.dashScorePointsAwarded || 0)
                        );

                        if (passedDashScorePoints > scoredDashPoints) {
                            const pointsToAward = window.ScoreManagement.calculateDashProgressPoints(
                                dashStartCenterHit,
                                passedDashScorePoints - scoredDashPoints,
                                scoredDashPoints,
                                uData.dashComboBase
                            );
                            score += pointsToAward;
                            // Mảng beat phải bao phủ cả điểm chiều dài dash, nếu không điểm hợp lệ bị coi là vượt mức
                            for (let i = scoredDashPoints; i < passedDashScorePoints; i++) currentBeatHits.push(1);
                            uData.dashScorePointsAwarded = passedDashScorePoints;
                            if (lastDisplayedScore !== score) {
                                scoreEl.textContent = formatScoreDisplay(score);
                                lastDisplayedScore = score;
                            }
                        }

                        const reachedEnd = (ball.position.z <= exitZ) || ((audio && !audio.paused && dashEndTime > 0) ? (audio.currentTime >= dashEndTime) : false);

                        if (reachedEnd && !isFalling && !isVictoryTransition) {
                            ball.position.z = exitZ;
                            if (uData) uData.exitX = actualExitX;

                            if (window.AutoplayManager) {
                                window.AutoplayManager.applyPerfectAim(
                                    Math.abs(ball.position.x - actualExitX),
                                    ball,
                                    dashTargetTile,
                                    actualExitX
                                );
                            }
                            if (typeof window.BotAssistManager !== 'undefined' && typeof botAssistEnabled !== 'undefined' && botAssistEnabled) {
                                window.BotAssistManager.applyAssist(
                                    Math.abs(ball.position.x - actualExitX),
                                    ball,
                                    dashTargetTile,
                                    currentTileScale,
                                    actualExitX
                                );
                            }

                            if (isAuto) {
                                ball.position.x = actualExitX;
                                ballTargetX = actualExitX;
                            }

                            const dashLengthPoints = Math.max(1, Math.floor(dashLength / 3));
                            for (let i = uData.dashScorePointsAwarded || 0; i < dashLengthPoints; i++) currentBeatHits.push(1);

                            const dashScoreRes = window.ScoreManagement.calculateDashHit(
                                dashStartCenterHit,
                                dashLength,
                                score,
                                uData.dashComboBase,
                                nonPerfectStreak,
                                currentTileScale,
                                uData.dashScorePointsAwarded
                            );
                            score = dashScoreRes.score;
                            comboCount = dashScoreRes.comboCount;
                            nonPerfectStreak = dashScoreRes.nonPerfectStreak;
                            currentTileScale = dashScoreRes.currentTileScale;

                            if (lastDisplayedScore !== score) {
                                scoreEl.textContent = formatScoreDisplay(score);
                                lastDisplayedScore = score;
                            }
                            if (perfectStreakHud && lastDisplayedPerfectHUD !== comboCount) {
                                perfectStreakHud.textContent = comboCount;
                                lastDisplayedPerfectHUD = comboCount;
                            }

                            if (tileBounceEnabled && dashTargetTile && dashTargetTile.userData) {
                                dashTargetTile.userData.springVelocityY = 14.0; // Bật lò xo nảy trả lại vị trí khi bóng rời gạch
                            }

                            // Dash tile đã được làm mờ ngay khi chạm điểm đầu (entrance)
                            const finishedDashTile = dashTargetTile;
                            clearDashState();

                            // Kiểm tra nếu đây là block cuối cùng trong normal mode (Final Star Tile)
                            const isFinalDash = window.chosenPlayMode === 'normal' && (
                                isFinalStarTile(finishedDashTile) ||
                                isFinalStarTile(tiles[currentTileIndex]) ||
                                currentTileIndex >= tiles.length - 1
                            );

                            if (isFinalDash) {
                                startVictoryTransition();
                            } else {
                                // Super Hop landing audio
                                if (typeof landingAudio !== 'undefined' && landingAudio) {
                                    landingAudio.currentTime = 0;
                                    landingAudio.play().catch(() => { });
                                }

                                // Launch Super Hop towards next tile
                                jumpStartRawZ = exitZ;
                                jumpStartRawY = minFloor;
                                jumpElapsedTime = 0;
                                calculateNextParabola(currentTileIndex);
                            }
                        }
                    }
                } else {
                    jumpElapsedTime += delta;

                    // Fix 1: Dùng vòng lặp while để xử lý bù trừ khi tốc độ game quá nhanh
                    // (Thời gian bay 1 nhịp bé hơn 1 khung hình render delta)
                    while (jumpElapsedTime >= flightTime && !isFalling && !isVictoryTransition) {
                        let targetTile = tiles[currentTileIndex + 1];
                        if (targetTile) {
                            const targetEntranceX = (targetTile.userData && targetTile.userData.isDashTile)
                                ? (targetTile.userData.isMoving ? targetTile.position.x : (targetTile.userData.startX !== undefined ? targetTile.userData.startX : targetTile.position.x))
                                : targetTile.position.x;
                            let diffX = Math.abs(ball.position.x - targetEntranceX);

                            if (window.AutoplayManager) {
                                diffX = window.AutoplayManager.applyPerfectAim(diffX, ball, targetTile, targetEntranceX);
                            }

                            if (typeof window.BotAssistManager !== 'undefined' && typeof botAssistEnabled !== 'undefined' && botAssistEnabled) {
                                diffX = window.BotAssistManager.applyAssist(diffX, ball, targetTile, currentTileScale, targetEntranceX);
                            }

                            const activeScale = targetTile.userData.scale || 1.0; // Đã bao gồm cả base scale và dynamic scale
                            // Chạm vào bất kỳ phần nào của Glow Mesh (trái/phải) sẽ tính ngay 1 cú nhảy hợp lệ thật sự, không làm khựng tốc độ
                            const maxAllowedOffset = (tileWidth * activeScale / 2) + (ballRadius * 1.25);

                            if (diffX < maxAllowedOffset) {
                                const isPerfect = diffX < 0.6;

                                if (targetTile.userData && targetTile.userData.isDashTile) {
                                    // Tiếp đất trên Gạch Lướt Siêu Tốc (Dash Tile)
                                    if (!targetTile.userData.isFake) {
                                        if (typeof currentBeatHits !== 'undefined' && Array.isArray(currentBeatHits)) {
                                            currentBeatHits.push(1);
                                        }
                                    }

                                    dashStartCenterHit = isPerfect;
                                    beginDashScoring(targetTile, isPerfect);
                                    if (isPerfect) {
                                        if (targetTile.userData.centerMesh) {
                                            targetTile.userData.centerMesh.visible = true;
                                            if (targetTile.userData.centerMesh.material) targetTile.userData.centerMesh.material.opacity = 1.0;
                                            targetTile.userData.centerMeshFade = true;
                                        }
                                    }

                                    // Bouncy Dash Tile: Lún xuống khi bóng tiếp đất
                                    if (tileBounceEnabled) {
                                        targetTile.userData.b = 0;
                                        targetTile.userData.bounceIntensity = 1.0;
                                        targetTile.userData.springVelocityY = 0;
                                    }

                                    // Shockwave full viền gạch Dash (chỉ hiện 1 lần khi tiếp đất, phần lan ra hẹp hơn thường)
                                    if (typeof triggerShockwave === 'function') {
                                        const driftRatio = diffX / (tileWidth * activeScale / 2);
                                        const shockwaveScale = driftRatio > 0.85 ? 1.15 : 1.0;
                                        const tileColor = (dynamicColorsEnabled && typeof currentFrameHex !== 'undefined')
                                            ? currentFrameHex
                                            : (targetTile.userData.themeColor || 0xffaa00);
                                        triggerShockwave(targetTile, tileColor, shockwaveScale, activeScale, 0);
                                    }

                                    dimLandedTile(targetTile); // Làm mờ Dash Tile ngay khi bóng chạm điểm đầu (entrance)

                                    if (typeof landingAudio !== 'undefined' && landingAudio) {
                                        landingAudio.currentTime = 0;
                                        landingAudio.play().catch(() => { });
                                    }

                                    isDashing = true;
                                    window.isDashing = true;
                                    dashTargetTile = targetTile;
                                    window.dashTargetTile = dashTargetTile;
                                    dashStartTime = targetTile.userData.dashStartTime || 0;
                                    dashEndTime = targetTile.userData.dashEndTime || 0;
                                    window.dashStartTime = dashStartTime;
                                    window.dashEndTime = dashEndTime;

                                    const sZ = (targetTile.userData && targetTile.userData.startZ !== undefined) ? targetTile.userData.startZ : targetTile.position.z;
                                    const sX = (targetTile.userData && targetTile.userData.isMoving)
                                        ? targetTile.position.x
                                        : (targetTile.userData && targetTile.userData.startX !== undefined ? targetTile.userData.startX : targetTile.position.x);
                                    ball.position.z = sZ;
                                    ball.position.y = minFloor;
                                    if (typeof isAutoplay !== 'undefined' && isAutoplay) {
                                        ball.position.x = sX;
                                        if (typeof ballTargetX !== 'undefined') ballTargetX = sX;
                                    }

                                    currentTileIndex++;
                                    totalTilesJumped++;
                                    // FIX: Dash tile cũng có thể là tile mở đầu Round (beat 0 là dash).
                                    // Nhánh này `break` trước đoạn xử lý isRoundStart của gạch thường nên trước đây
                                    // không bật activeEndlessMode / không reset nhạc -> round không chuyển, tile lộn xộn.
                                    applyRoundStartLanding(tiles[currentTileIndex]);
                                    jumpElapsedTime = 0;
                                    break;
                                }

                                if (!targetTile || !targetTile.userData || !targetTile.userData.isFake) {
                                    if (typeof currentBeatHits !== 'undefined' && Array.isArray(currentBeatHits)) {
                                        currentBeatHits.push(1);
                                    }
                                }

                                const singleScoreRes = window.ScoreManagement.calculateSingleHit(
                                    isPerfect,
                                    score,
                                    comboCount,
                                    nonPerfectStreak,
                                    currentTileScale
                                );
                                score = singleScoreRes.score;
                                comboCount = singleScoreRes.comboCount;
                                nonPerfectStreak = singleScoreRes.nonPerfectStreak;
                                currentTileScale = singleScoreRes.currentTileScale;
                                if (singleScoreRes.isPerfect) {
                                    triggerPerfectComboUI(comboCount);

                                    if (targetTile.userData && targetTile.userData.centerMesh) {
                                        targetTile.userData.centerMesh.visible = true;
                                        if (targetTile.userData.centerMesh.material) targetTile.userData.centerMesh.material.opacity = 1.0;
                                        targetTile.userData.centerMeshFade = true;
                                    }
                                } else {
                                    clearPerfectComboUI();
                                }

                                if (lastDisplayedScore !== score) {
                                    scoreEl.textContent = formatScoreDisplay(score);
                                    lastDisplayedScore = score;
                                }
                                if (perfectStreakHud && lastDisplayedPerfectHUD !== comboCount) {
                                    perfectStreakHud.textContent = comboCount;
                                    lastDisplayedPerfectHUD = comboCount;
                                }

                                const landedTile = tiles[currentTileIndex + 1];
                                triggerTileBounce(landedTile);
                                jumpStartRawZ = (landedTile.userData.isDelayedAppearance || (landedTile.userData.isEntering && (spawnAnimationMode === 'slide' || spawnAnimationMode === 'mix'))) ? landedTile.userData.targetZ : landedTile.position.z;
                                const driftRatio = diffX / (tileWidth * activeScale / 2);
                                let shockwaveScale = 1.0;

                                if (driftRatio > 0.85) {
                                    shockwaveScale = 1.35;
                                }

                                const tileColor = (dynamicColorsEnabled && typeof currentFrameHex !== 'undefined') ? currentFrameHex : (targetTile.userData.themeColor || 0x00ffff);
                                triggerShockwave(targetTile, tileColor, shockwaveScale, activeScale);
                                dimLandedTile(targetTile);

                                currentTileIndex++;
                                totalTilesJumped++;
                                recordLastSafeSnapshot(tiles[currentTileIndex]);

                                const landedTileVal = tiles[currentTileIndex];
                                if (isFinalStarLanding(landedTileVal)) {
                                    startVictoryTransition();
                                } else {
                                    const currentTile = tiles[currentTileIndex];
                                    if (currentTile && currentTile.userData.isRoundStart) {
                                        activeEndlessMode = true;
                                        activeRoundCount = currentTile.userData.roundValue;

                                        if (audio) {
                                            audio.currentTime = 0;
                                            accumulatedSongTime = 0;
                                            audio.play().catch(() => { });
                                            if (roundStartAudio) roundStartAudio.play().catch(() => { });
                                        }
                                    }

                                    jumpElapsedTime -= flightTime;
                                    calculateNextParabola(currentTileIndex);
                                }

                                // Bỏ hiệu ứng flash emissive trên material dùng chung để tránh lỗi chớp sáng toàn màn hình.
                                // (Hiệu ứng flash đã được centerMesh đảm nhiệm an toàn qua cơ chế clone per-tile).
                            } else {
                                isFalling = true;
                                // Cắt giảm vận tốc rơi tự do ban đầu để người chơi có thêm thời gian phản xạ cứu bóng
                                fallVelocityY = Math.max(-22, currentBounceVelocityY + currentGravity * flightTime);
                                fallVelocityZ = ballVelocityZ;
                                fallVelocityX = (ballTargetX - ball.position.x) * 15;
                                // Bảo toàn phần thời gian vượt quá flightTime trong khung hình hiện tại để không bị trễ nhịp
                                const fallOvershoot = Math.max(0, jumpElapsedTime - flightTime);
                                ball.position.z = jumpStartRawZ + ballVelocityZ * jumpElapsedTime;
                                ball.position.y = minFloor + fallVelocityY * fallOvershoot + 0.5 * (-65) * fallOvershoot * fallOvershoot;
                                fallVelocityY += -65 * fallOvershoot;
                            }
                        } else {
                            if (window.chosenPlayMode === 'normal' && currentTileIndex === tiles.length - 1) {
                                startVictoryTransition();
                            } else {
                                triggerGameOverWithLastChance();
                            }
                            return;
                        }
                    }
                }

                if (!isFalling && !isDashing && !isVictoryTransition) {
                    ball.position.z = jumpStartRawZ + ballVelocityZ * jumpElapsedTime;
                    ball.position.y = jumpStartRawY + currentBounceVelocityY * jumpElapsedTime + 0.5 * currentGravity * jumpElapsedTime * jumpElapsedTime;
                }
            } else {
                let slowMoFactor = 1.0;
                if (isInEndingTransition) {
                    let speedRatio = Math.max(0.0, 1.0 - Math.min(1.0, failTimeElapsed / failDuration));
                    slowMoFactor = speedRatio;
                } else if (audio && isFailTransition) {
                    slowMoFactor = audio.playbackRate / gameSpeed;
                }
                let effectiveDelta = delta * slowMoFactor;

                ball.position.y += fallVelocityY * effectiveDelta;
                ball.position.z += fallVelocityZ * effectiveDelta;
                // Cập nhật fallVelocityX liên tục theo vị trí điều khiển thực tế của người chơi để vẫn có thể lái bóng khi đang rơi tự do
                fallVelocityX = (ballTargetX - ball.position.x) * 15;
                ball.position.x += fallVelocityX * effectiveDelta;
                fallVelocityY += -65 * effectiveDelta;

                // Kiểm tra cứu nguy bóng rơi (Hitbox kéo dài xuống Neon Glow)
                let targetTile = tiles[currentTileIndex + 1];
                // Hitbox vùng sáng cố định là 1.2 theo yêu cầu
                const glowHeightHitbox = 1.2;
                const bottomY = -currentTileThickness / 2 - glowHeightHitbox + ballRadius;

                if (targetTile && !isHoldExit) {
                    const activeScale = targetTile.userData.scale || 1.0;
                    // Tăng độ rộng hitbox cứu bóng (X, Z) để khớp trực quan với phần viền sáng Neon Glow mở rộng
                    const maxAllowedOffset = (tileWidth * activeScale / 2) + (ballRadius * 1.25);
                    const diffX = Math.abs(ball.position.x - targetTile.position.x);

                    // Check X bounds
                    const isXCol = diffX < maxAllowedOffset;

                    // Check Z bounds
                    const diffZ = Math.abs(ball.position.z - targetTile.position.z);
                    const isZCol = diffZ < (tileLength * activeScale / 2) + (ballRadius * 1.25);

                    // Check Y bounds (from top of tile down to bottom of glow)
                    const topY = minFloor;
                    const isYCol = ball.position.y >= bottomY && ball.position.y <= topY + 0.1;

                    if (isXCol && isZCol && isYCol && !isFailTransition) {
                        // Cứu bóng thành công (Hitbox Glow Mesh) — Nhảy TRỰC TIẾP tiếp sang gạch tiếp theo chuẩn tốc độ
                        isFalling = false;
                        isFailTransition = false;
                        failTimeElapsed = 0;
                        resetFailAudioEffect({ keepGain: true, restorePitchFlag: true, restoreVolume: true });

                        if (audio) {
                            const targetRescueAudioSpeed = Math.min(3.0, gameSpeed);
                            if (audio.playbackRate !== targetRescueAudioSpeed) {
                                audio.playbackRate = targetRescueAudioSpeed;
                            }
                        }
                        if (gainNode) {
                            const targetVolume = typeof isGameMuted !== 'undefined' && isGameMuted ? 0 : gameVolume;
                            if (gainNode.gain.value !== targetVolume) {
                                gainNode.gain.value = targetVolume;
                            }
                        }

                        // Đánh giá điểm / combo cho cú nẩy cứu bóng
                        const isPerfect = diffX < 0.6;

                        if (!targetTile || !targetTile.userData || !targetTile.userData.isFake) {
                            if (typeof currentBeatHits !== 'undefined' && Array.isArray(currentBeatHits)) {
                                currentBeatHits.push(1);
                            }
                        }

                        const singleScoreRes = window.ScoreManagement.calculateSingleHit(
                            isPerfect,
                            score,
                            comboCount,
                            nonPerfectStreak,
                            currentTileScale
                        );
                        score = singleScoreRes.score;
                        comboCount = singleScoreRes.comboCount;
                        nonPerfectStreak = singleScoreRes.nonPerfectStreak;
                        currentTileScale = singleScoreRes.currentTileScale;
                        if (singleScoreRes.isPerfect) {
                            triggerPerfectComboUI(comboCount);

                            if (targetTile.userData && targetTile.userData.centerMesh) {
                                targetTile.userData.centerMesh.visible = true;
                                if (targetTile.userData.centerMesh.material) targetTile.userData.centerMesh.material.opacity = 1.0;
                                targetTile.userData.centerMeshFade = true;
                            }
                        } else {
                            clearPerfectComboUI();
                        }

                        if (lastDisplayedScore !== score) {
                            scoreEl.textContent = formatScoreDisplay(score);
                            lastDisplayedScore = score;
                        }
                        if (perfectStreakHud && lastDisplayedPerfectHUD !== comboCount) {
                            perfectStreakHud.textContent = comboCount;
                            lastDisplayedPerfectHUD = comboCount;
                        }

                        triggerTileBounce(targetTile);

                        // Zero-velocity stutter fix: Dùng vị trí bóng lúc chạm (P_impact) thay vì tâm gạch
                        jumpStartRawZ = ball.position.z;
                        jumpStartRawY = ball.position.y;

                        const driftRatio = diffX / (tileWidth * activeScale / 2);
                        let shockwaveScale = 1.0;

                        if (driftRatio > 0.85) {
                            shockwaveScale = 1.35;

                            // Anti-Stuck / Multi-trigger: Dịch nhẹ bóng vào trong (epsilon)
                            const epsilon = 0.15;
                            const directionToCenter = ball.position.x > targetTile.position.x ? -1 : 1;
                            ball.position.x += directionToCenter * epsilon;
                            ballTargetX = ball.position.x; // Khóa target để không bị lerp giật ngược
                        }

                        const tileColor = (dynamicColorsEnabled && typeof currentFrameHex !== 'undefined') ? currentFrameHex : (targetTile.userData.themeColor || 0x00ffff);
                        triggerShockwave(targetTile, tileColor, shockwaveScale, activeScale);
                        dimLandedTile(targetTile);

                        currentTileIndex++;
                        totalTilesJumped++;

                        const landedTileVal = tiles[currentTileIndex];
                        if (isFinalStarLanding(landedTileVal)) {
                            startVictoryTransition();
                        } else {
                            const currentTile = tiles[currentTileIndex];
                            if (currentTile && currentTile.userData.isRoundStart) {
                                activeEndlessMode = true;
                                activeRoundCount = currentTile.userData.roundValue;

                                if (audio) {
                                    audio.currentTime = 0;
                                    accumulatedSongTime = 0;
                                    audio.play().catch(() => { });
                                    if (roundStartAudio) roundStartAudio.play().catch(() => { });
                                }
                            }

                            jumpElapsedTime = 0;
                            // Luôn dùng quỹ đạo cứu bóng từ chính vị trí va chạm (P_impact) cho mọi cú chạm Glow Mesh
                            // để giữ nguyên tốc độ Z chuẩn và đúng thời gian còn lại tới nhịp tiếp theo
                            calculateRescueParabola(currentTileIndex);
                        }

                        // Bỏ hiệu ứng flash emissive trên material dùng chung để tránh lỗi chớp sáng toàn màn hình.
                        // (Hiệu ứng flash đã được centerMesh đảm nhiệm an toàn qua cơ chế clone per-tile).
                    } else if (ball.position.y < -10 && !isFailTransition) {
                        // Nếu đã rơi qua đáy glow, bắt đầu fail transition (1.5s chờ game over)
                        isFailTransition = true;
                        failTimeElapsed = 0;
                        startFailAudioEffect();
                    }
                } else if (!isInEndingTransition) {
                    // Trường hợp không còn gạch tiếp theo
                    isFailTransition = true;
                    isInEndingTransition = true;
                    failTimeElapsed = 0;
                    startFailAudioEffect();
                }

                if (isInEndingTransition) {
                    failTimeElapsed += delta;
                    let speedRatio = Math.max(0.0, 1.0 - Math.min(1.0, failTimeElapsed / failDuration));

                    updateFailAudioEffect(speedRatio);

                    const totalFailTime = failDuration + (typeof failWaitDuration !== 'undefined' ? failWaitDuration : 0.22);
                    if (failTimeElapsed >= totalFailTime) {
                        if (isHoldExit) {
                            isHoldExitTransition = false;
                            isHoldExit = false;
                            returnToMenu();
                        } else {
                            isFailTransition = false;
                            triggerGameOverWithLastChance();
                        }
                        return;
                    }
                }
            }

            if (!isFalling && !isVictoryTransition) {
                const isAutoBypass = window.AutoplayManager ? window.AutoplayManager.shouldBypassInput() : false;
                if (isAutoBypass || (typeof rawInputEnabled !== 'undefined' && rawInputEnabled)) {
                    ball.position.x = ballTargetX; // Chuyển động thẳng đều 1:1 theo thời gian (Linear), chuẩn xác và không bị trễ/ảo bởi lerp
                } else {
                    const lerpSpeed = 15 * sensitivity * Math.max(1.0, gameSpeed * 0.8);
                    const lerpFactor = 1 - Math.exp(-lerpSpeed * delta);
                    ball.position.x += (ballTargetX - ball.position.x) * lerpFactor;
                }
            }

            // --- CẬP NHẬT GÓC XOAY BÓNG (LĂN TRÒN) ---
            if (ball && ballRadius) {
                const currentSpeedZ = isFalling ? Math.abs(fallVelocityZ) : Math.abs(ballVelocityZ);
                ball.rotation.x -= (currentSpeedZ * delta) / ballRadius;
            }
        }

        if (shouldRunSceneAnimations) {
            // --- CẬP NHẬT PHÁT SÁNG BÓNG (BALL GLOW) ---
            if (typeof ballGlowMesh !== 'undefined' && ballGlowMesh && typeof ballGlowLight !== 'undefined' && ballGlowLight) {
                let targetGlowOpacity = 0;
                let targetGlowIntensity = 0;

                if (typeof isVictoryTransition !== 'undefined' && isVictoryTransition) {
                    const vp = Math.min(1.0, (typeof victoryTimeElapsed !== 'undefined' ? victoryTimeElapsed : 0) / VICTORY_FLIGHT_DURATION);
                    const glowColor = 0xffe57a;
                    if (ballGlowMesh.material && ballGlowMesh.material.color && ballGlowMesh.material.color.getHex() !== glowColor) {
                        ballGlowMesh.material.color.setHex(glowColor);
                    }
                    if (ballGlowLight.color.getHex() !== glowColor) {
                        ballGlowLight.color.setHex(glowColor);
                    }
                    const fadeTail = vp > 0.78 ? Math.max(0, 1.0 - (vp - 0.78) / 0.22) : 1.0;
                    targetGlowOpacity = 0.42 * fadeTail;
                    targetGlowIntensity = 1.0 * fadeTail;
                    ballGlowMesh.scale.set(1.08, 1.08, 1.08);
                } else if (typeof ballGlowEnabled !== 'undefined' && ballGlowEnabled && comboCount >= 6 && !isInEndingTransition) {
                    const time = _worldAnimTime;
                    let glowColor = comboCount >= 15 ? 0xff00ff : (comboCount >= 8 ? 0xffaa00 : 0xffff00);
                    if (ballGlowMesh.material && ballGlowMesh.material.color && ballGlowMesh.material.color.getHex() !== glowColor) {
                        ballGlowMesh.material.color.setHex(glowColor);
                    }
                    if (ballGlowLight.color.getHex() !== glowColor) {
                        ballGlowLight.color.setHex(glowColor);
                    }

                    // Giảm opacity và intensity xuống mức êm dịu để hào quang tỏa quanh bóng mà không lấn át hoa văn bề mặt
                    targetGlowOpacity = 0.18 + Math.sin(time * 15) * 0.05; // Dao động 0.13 - 0.23: mỏng nhẹ, giữ trọn độ tương phản hoa văn
                    targetGlowIntensity = 0.6 + Math.sin(time * 15) * 0.2;  // Dao động 0.4 - 0.8: ánh sáng dịu, không gây lóa mắt

                    const scalePulse = 1.0 + Math.sin(time * 15) * 0.02; // Mạch đập nhẹ nhàng, mềm mại
                    ballGlowMesh.scale.set(scalePulse, scalePulse, scalePulse);
                }

                // Luôn giữ ballGlowMesh.visible = true và ballGlowLight.visible = true
                // Điều khiển thông qua opacity và intensity để Three.js không bao giờ phải recompile lại Shader khi chạm mốc Combo 6
                if (ballGlowMesh.material && (targetGlowOpacity !== 0 || ballGlowMesh.material.opacity !== 0)) {
                    ballGlowMesh.material.opacity += (targetGlowOpacity - ballGlowMesh.material.opacity) * 10 * delta;
                    if (targetGlowOpacity === 0 && ballGlowMesh.material.opacity <= 0.001) {
                        ballGlowMesh.material.opacity = 0;
                    }
                }
                if (!ballGlowMesh.visible) ballGlowMesh.visible = true;

                if (targetGlowIntensity !== 0 || ballGlowLight.intensity !== 0) {
                    ballGlowLight.intensity += (targetGlowIntensity - ballGlowLight.intensity) * 10 * delta;
                    if (targetGlowIntensity === 0 && ballGlowLight.intensity <= 0.001) {
                        ballGlowLight.intensity = 0;
                    }
                }
                if (!ballGlowLight.visible) ballGlowLight.visible = true;
            }
        }

        if (isPlaying) {
            // --- CAMERA ---
            if (typeof GameCameraManager !== 'undefined') {
                GameCameraManager.update(delta, ball, gameStarted, typeof isVictoryTransition !== 'undefined' && isVictoryTransition, typeof victoryCameraDecay !== 'undefined' ? victoryCameraDecay : 1.0);
            }

            // --- FLOATING ORIGIN DETECT & RESET ---
            if (gameStarted && !(typeof isVictoryTransition !== 'undefined' && isVictoryTransition)) {
                checkAndApplyFloatingOrigin();
            }
        }
        // --- CẬP NHẬT MÀU SẮC HÌNH NỀN (chỉ đóng băng khi tạm dừng) ---
        if (shouldRunSceneAnimations) {
            if (selectedBackground === 'japan') {
                let activeTile = tiles[currentTileIndex];
                let tileColorHex = 0x00ffff;
                if (activeTile && activeTile.userData && activeTile.userData.themeColor) {
                    tileColorHex = activeTile.userData.themeColor;
                }

                if (_lastJapanTileHex !== tileColorHex) {
                    _lastJapanTileHex = tileColorHex;
                    _japanBgSettled = false;
                }

                if (!_japanBgSettled) {
                    computeTintedBgColor(tileColorHex, 0.035, 0.015, targetBgColor);
                    const dr = targetBgColor.r - currentBgColor.r;
                    const dg = targetBgColor.g - currentBgColor.g;
                    const db = targetBgColor.b - currentBgColor.b;
                    if ((dr * dr + dg * dg + db * db) > 1e-6) {
                        const lerpSpeed = 3.0;
                        const lerpFactor = 1 - Math.exp(-lerpSpeed * delta);
                        currentBgColor.lerp(targetBgColor, lerpFactor);
                        applyFogAndClearColor(currentBgColor);
                    } else {
                        currentBgColor.copy(targetBgColor);
                        applyFogAndClearColor(currentBgColor);
                        _japanBgSettled = true;
                    }
                }
            } else if (selectedBackground === 'difficulty') {
                const diffHex = getDifficultyBackgroundHex();
                computeTintedBgColor(diffHex, 0.09, 0.012, targetBgColor);
                const dr = targetBgColor.r - currentBgColor.r;
                const dg = targetBgColor.g - currentBgColor.g;
                const db = targetBgColor.b - currentBgColor.b;
                if ((dr * dr + dg * dg + db * db) > 1e-6) {
                    const lerpFactor = 1 - Math.exp(-5.0 * delta);
                    currentBgColor.lerp(targetBgColor, lerpFactor);
                    applyFogAndClearColor(currentBgColor);
                } else if (!_diffBgSettled) {
                    currentBgColor.copy(targetBgColor);
                    applyFogAndClearColor(currentBgColor);
                    _diffBgSettled = true;
                }
            } else if (selectedBackground === 'led_board') {
                if (ledBoardMesh && ledBoardMesh.visible && ledBoardUniforms) {
                    _ledBoardElapsed += delta;
                    if (_ledBoardElapsed > 3600.0) _ledBoardElapsed -= 3600.0;
                    ledBoardUniforms.uTime.value = _ledBoardElapsed;

                    const targetPulse = 0.15 + 0.12 * Math.sin(_ledBoardElapsed * 2.5);
                    _ledBoardPulse += (targetPulse - _ledBoardPulse) * (1 - Math.exp(-12.0 * delta));
                    ledBoardUniforms.uPulse.value = _ledBoardPulse;
                    ledBoardMesh.matrix.elements[14] = camera.position.z - 175;
                }
            }
        }
    }

    // Khi đang ở Menu chính che kín toàn màn hình, giảm nhịp render cảnh 3D ẩn phía sau xuống ~10 FPS
    // để nhường tối đa GPU/compositor cho cuộn UI & animation mượt ở cả 60Hz lẫn 120–360Hz.
    if (isStartMenuOpaqueIdle && !window._forceIdleSceneRender) {
        if (now - _lastIdleMenuRenderTime < 100) {
            return;
        }
        _lastIdleMenuRenderTime = now;
    } else {
        _lastIdleMenuRenderTime = 0;
        window._forceIdleSceneRender = false;
    }

    if (window.AntiAliasingManager && typeof window.AntiAliasingManager.render === 'function') {
        window.AntiAliasingManager.render(renderer, scene, camera);
    } else {
        renderer.render(scene, camera);
    }
}

// --- DỌN DẸP ĐỐI TƯỢNG CŨ ---
function cleanUpOldObjects() {
    if (window.AdaptivePerformanceManager) {
        window.AdaptivePerformanceManager.reset();
    }
    if (typeof GameEffectsManager !== 'undefined') {
        GameEffectsManager.reset();
    }

    for (let i = 0; i < perfectRings.length; i++) {
        const ring = perfectRings[i];
        scene.remove(ring.mesh);
        perfectRingPool.push(ring.mesh);
    }
    perfectRings.length = 0;

    for (let i = 0; i < exitingTiles.length; i++) {
        pushTileToPool(exitingTiles[i]);
    }
    exitingTiles.length = 0;

    if (typeof window.prewarmTilePool === 'function') {
        window.prewarmTilePool(100);
    }

    if (typeof window.FakeBlocksManager !== 'undefined') {
        window.FakeBlocksManager.reset();
    }
    if (typeof window.MovingBlocksManager !== 'undefined') {
        window.MovingBlocksManager.reset();
    }

    const ingamePauseBtn = document.getElementById('ingame-pause-btn');
    if (ingamePauseBtn) ingamePauseBtn.style.display = 'none';
}

function fadeOutGameAudio(durationSeconds = 1.0) {
    try {
        if (typeof audioCtx !== 'undefined' && audioCtx && typeof gainNode !== 'undefined' && gainNode && audioCtx.state !== 'suspended') {
            const now = audioCtx.currentTime;
            gainNode.gain.cancelScheduledValues(now);
            gainNode.gain.setValueAtTime(gainNode.gain.value, now);
            gainNode.gain.linearRampToValueAtTime(0, now + durationSeconds);
        }
        if (audio) {
            let startVol = audio.volume;
            let startTime = performance.now();
            let interval = setInterval(() => {
                let elapsed = (performance.now() - startTime) / 1000;
                if (elapsed >= durationSeconds) {
                    audio.volume = 0;
                    audio.pause();
                    clearInterval(interval);
                } else {
                    audio.volume = startVol * (1 - elapsed / durationSeconds);
                }
            }, 50);
        }
    } catch (e) {
        if (audio) audio.pause();
    }
}

// Tự động điều chỉnh kích thước font và màu sắc cho điểm số cuối cùng để luôn căn giữa đẹp mắt và không bị tràn/lệch
function updateFinalScoreStyle(currentValue, targetValue = currentValue) {
    if (!finalScoreEl) return;
    const currentFormatted = formatScoreDisplay(currentValue);
    const targetFormatted = formatScoreDisplay(targetValue);
    const len = Math.max(currentFormatted.length, targetFormatted.length);

    let sizeClasses = "text-5xl sm:text-7xl md:text-8xl lg:text-[9.5rem]";
    if (len >= 13) {
        sizeClasses = "text-lg sm:text-xl md:text-2xl lg:text-3xl";
    } else if (len >= 11) {
        sizeClasses = "text-xl sm:text-2xl md:text-3xl lg:text-4xl";
    } else if (len >= 9) {
        sizeClasses = "text-2xl sm:text-4xl md:text-5xl lg:text-6xl";
    } else if (len >= 7) {
        sizeClasses = "text-3xl sm:text-5xl md:text-6xl lg:text-7xl";
    } else if (len >= 5) {
        sizeClasses = "text-4xl sm:text-6xl md:text-7xl lg:text-8xl";
    }

    let colorClasses = "text-cyan-400 text-shadow-[0_0_30px_rgba(34,211,238,0.9)]";
    if (window.AsianModeManager && window.AsianModeManager.isEnabled) {
        colorClasses = "text-red-500 neon-glow-red animate-pulse text-shadow-[0_0_30px_rgba(239,68,68,0.9)]";
    } else if (window.HardModeManager && window.HardModeManager.isEnabled) {
        colorClasses = "text-orange-500 neon-glow-orange animate-pulse text-shadow-[0_0_30px_rgba(249,115,22,0.9)]";
    } else if (window.EasyModeManager && window.EasyModeManager.isEnabled) {
        colorClasses = "text-green-400 neon-glow-green animate-pulse text-shadow-[0_0_30px_rgba(34,197,94,0.9)]";
    }

    const newClassName = `${sizeClasses} font-black font-orbitron tracking-tight leading-normal py-2 overflow-visible w-full max-w-full ${colorClasses} my-1 text-center block mx-auto break-all sm:break-normal`;
    if (_lastFinalScoreClass !== newClassName) {
        _lastFinalScoreClass = newClassName;
        finalScoreEl.className = newClassName;
    }
}

function startFailAudioEffect() {
    if (audio) {
        initialFailSpeed = audio.playbackRate || 1.0;
    }
    const duration = typeof failDuration !== 'undefined' ? failDuration : 1.5;
    if (typeof beginFailAudioTransition === 'function') {
        beginFailAudioTransition(duration, initialFailSpeed);
    } else if (audio) {
        const keepPitch = typeof preservePitchEnabled !== 'undefined' && !!preservePitchEnabled;
        if (!keepPitch) {
            audio.preservesPitch = false;
            audio.mozPreservesPitch = false;
            audio.webkitPreservesPitch = false;
        }
    }
}

function updateFailAudioEffect(speedRatio) {
    if (typeof updateFailAudioTransition === 'function') {
        updateFailAudioTransition(speedRatio, initialFailSpeed);
        return;
    }
    const ratio = Math.max(0.0, Math.min(1.0, speedRatio));
    if (audio) {
        const keepPitch = typeof preservePitchEnabled !== 'undefined' && !!preservePitchEnabled;
        if (!keepPitch) {
            audio.playbackRate = Math.max(0.20, initialFailSpeed * ratio);
        }
        if (ratio <= 0.02 && !audio.paused) {
            audio.pause();
        }
    }
    if (gainNode) {
        const currentVol = typeof isGameMuted !== 'undefined' && isGameMuted ? 0 : gameVolume;
        gainNode.gain.value = Math.max(0.0, currentVol * Math.pow(ratio, 1.5));
    }
}

function resetFailAudioEffect(options = {}) {
    if (typeof resetFailAudioTransition === 'function') {
        resetFailAudioTransition(options);
        return;
    }
    if (typeof audioCtx !== 'undefined' && audioCtx && typeof gainNode !== 'undefined' && gainNode && !options.keepGain) {
        const now = audioCtx.currentTime;
        gainNode.gain.cancelScheduledValues(now);
        const targetVol = options.zeroGain
            ? 0
            : ((typeof isGameMuted !== 'undefined' && isGameMuted) ? 0 : (typeof gameVolume !== 'undefined' ? gameVolume : 1));
        gainNode.gain.setValueAtTime(targetVol, now);
    }
    if (audio && options.restorePitchFlag) {
        const pitchFlag = typeof preservePitchEnabled !== 'undefined' ? !!preservePitchEnabled : false;
        audio.preservesPitch = pitchFlag;
        audio.mozPreservesPitch = pitchFlag;
        audio.webkitPreservesPitch = pitchFlag;
    }
}

function stopVictoryCompleteAudioEffect() {
    _victoryAudioEffectActive = false;
    if (_victoryAudioEffectRaf && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(_victoryAudioEffectRaf);
    }
    _victoryAudioEffectRaf = 0;
}

function playVictoryResultBgm(gameOverAudioToPlay = gameOverRoundAudio) {
    if (!gameOverAudioToPlay) return;

    if (gameOverAudioToPlay.fadeTimeout) clearTimeout(gameOverAudioToPlay.fadeTimeout);
    if (gameOverAudioToPlay.fadeInterval) clearInterval(gameOverAudioToPlay.fadeInterval);

    if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    if (typeof useAudioContextFallback !== 'undefined' && useAudioContextFallback) {
        gameOverAudioToPlay.volume = (typeof isMfxGameOverMuted !== 'undefined' && isMfxGameOverMuted) ? 0 : (typeof mfxGameOverVolume !== 'undefined' ? mfxGameOverVolume : 0.8);
    } else if (typeof mfxGameOverGainNode !== 'undefined' && mfxGameOverGainNode && typeof audioCtx !== 'undefined' && audioCtx) {
        const now = audioCtx.currentTime;
        mfxGameOverGainNode.gain.cancelScheduledValues(now);
        const targetVol = (typeof isMfxGameOverMuted !== 'undefined' && isMfxGameOverMuted) ? 0 : (typeof mfxGameOverVolume !== 'undefined' ? mfxGameOverVolume : 0.8);
        mfxGameOverGainNode.gain.setValueAtTime(targetVol, now);
    }
    gameOverAudioToPlay.currentTime = 0;
    gameOverAudioToPlay.play().catch(() => { });
}

function startVictoryCompleteAudioEffect(durationSeconds = VICTORY_COMPLETE_AUDIO_DURATION, onComplete = null) {
    stopVictoryCompleteAudioEffect();

    const hasPlayingSong = !!(typeof audio !== 'undefined' && audio && audio.src && !audio.paused);
    if (!hasPlayingSong) {
        if (typeof onComplete === 'function') onComplete();
        return;
    }

    const duration = Math.max(0.1, Number(durationSeconds) || VICTORY_COMPLETE_AUDIO_DURATION);
    initialFailSpeed = audio.playbackRate || 1.0;

    if (typeof beginFailAudioTransition === 'function') {
        beginFailAudioTransition(duration, initialFailSpeed);
    } else {
        const keepPitch = typeof preservePitchEnabled !== 'undefined' && !!preservePitchEnabled;
        if (!keepPitch) {
            audio.preservesPitch = false;
            audio.mozPreservesPitch = false;
            audio.webkitPreservesPitch = false;
        }
    }

    _victoryAudioEffectActive = true;
    const startTime = performance.now();

    const step = (now) => {
        if (!_victoryAudioEffectActive) return;
        const elapsed = (now - startTime) / 1000;
        const ratio = Math.max(0.0, 1.0 - Math.min(1.0, elapsed / duration));
        updateFailAudioEffect(ratio);

        if (elapsed >= duration) {
            _victoryAudioEffectActive = false;
            _victoryAudioEffectRaf = 0;
            resetFailAudioEffect({ zeroGain: true, restorePitchFlag: true, restoreVolume: true });
            if (typeof audio !== 'undefined' && audio) {
                if (!audio.paused) audio.pause();
                audio.loop = false;
                audio.currentTime = 0;
                audio.playbackRate = 1.0;
            }
            if (typeof onComplete === 'function') onComplete();
            return;
        }

        _victoryAudioEffectRaf = requestAnimationFrame(step);
    };

    _victoryAudioEffectRaf = requestAnimationFrame(step);
}

// --- GAME VICTORY ---
async function gameVictory() {
    releaseGameplayPointerLock();
    isPlaying = false;
    window.isPlaying = false;
    isPaused = false;
    window.isPaused = false;
    const maxSpeedReached = gameSpeed;
    isVictoryTransition = false;
    victoryTimeElapsed = 0;
    ballVictoryVelocityY = 0;
    victoryCameraDecay = 1.0;
    camVelX = 0; camVelY = 0; camVelZ = 0;

    const cacheKey = getScoreCacheKey(selectedSongIndex);
    let oldBest = 0;
    const cached = cachedBestScores[cacheKey];
    if (cached !== undefined && cached !== null) {
        oldBest = typeof cached === 'number' ? cached : (parseInt(cached, 10) || 0);
    }
    const oldBestPromise = (oldBest > 0) ? Promise.resolve(oldBest) : getLocalBestScore(selectedSongIndex).catch(() => 0);

    gameSpeed = 1.0;
    comboCount = 0;
    if (!window.rhythmScoreMode) currentBeatHits = [];
    window.currentBeatHits = currentBeatHits;
    nonPerfectStreak = 0;
    currentTileScale = 1.0;
    currentBeatIndex = 0;
    isEndlessMode = false;
    endlessBufferCount = 0;
    roundCount = 0;
    activeRoundCount = 0;
    activeEndlessMode = false;
    blocksSinceLastRound = 0;
    targetSpeed = 1.0;
    totalTilesJumped = 0;
    clearPerfectComboUI();

    const hadMainSongPlaying = !!(typeof audio !== 'undefined' && audio && audio.src && !audio.paused);
    if (hadMainSongPlaying) {
        // Chỉ chạy hiệu ứng Game Over cho nhạc khi màn hình Mode Completed xuất hiện (nhanh hơn: 0.6s)
        startVictoryCompleteAudioEffect(VICTORY_COMPLETE_AUDIO_DURATION, playVictoryResultBgm);
    } else {
        resetFailAudioEffect({ zeroGain: true, restorePitchFlag: true, restoreVolume: true });
        if (audio) {
            audio.pause();
            audio.loop = false;
            audio.currentTime = 0;
            audio.playbackRate = 1.0;
        }
    }
    if (typeof ball !== 'undefined' && ball) {
        ball.scale.set(1, 1, 1);
    }

    let tileIdx = tiles.length;
    while (tileIdx--) {
        pushTileToPool(tiles[tileIdx]);
    }
    tiles = [];

    cleanUpOldObjects();

    // Ẩn HUD trong trận đấu để không bị trùng lặp hoặc lộ số điểm cũ
    const centerHud = document.getElementById('center-hud');
    if (centerHud) centerHud.style.display = 'none';
    const topLeftHud = document.getElementById('top-left-hud');
    if (topLeftHud) topLeftHud.style.display = 'none';

    const menuBtnElement = document.getElementById('menu-btn');
    const restartBtnElement = document.getElementById('restart-btn');
    if (menuBtnElement) {
        menuBtnElement.style.opacity = '0';
        menuBtnElement.style.pointerEvents = 'none';
        menuBtnElement.style.transform = 'translateY(16px)';
        menuBtnElement.classList.add('opacity-0', 'pointer-events-none');
    }
    if (restartBtnElement) {
        restartBtnElement.innerText = window.rhythmScoreMode ? (t('btn_restart') || "RESTART") : (t('btn_endless') || "ENDLESS (KHÔNG HỒI KẾT)");
        restartBtnElement.setAttribute('data-action', window.rhythmScoreMode ? 'restart' : 'endless');
        restartBtnElement.style.opacity = '0';
        restartBtnElement.style.pointerEvents = 'none';
        restartBtnElement.style.transform = 'translateY(16px)';
        if (window.AsianModeManager && window.AsianModeManager.isEnabled) {
            restartBtnElement.className = "flex-1 py-3 text-xs font-black text-white bg-gradient-to-r from-red-600 via-rose-600 to-purple-800 hover:from-red-500 hover:via-rose-500 hover:to-purple-700 rounded-xl font-orbitron uppercase transition-all duration-200 transform hover:scale-105 opacity-0 pointer-events-none shadow-[0_0_25px_rgba(225,29,72,0.8)] border border-red-500/50 cursor-pointer";
        } else if (window.HardModeManager && window.HardModeManager.isEnabled) {
            restartBtnElement.className = "flex-1 py-3 text-xs font-black text-white bg-gradient-to-r from-yellow-500 via-orange-500 to-red-600 hover:from-yellow-400 hover:via-orange-400 hover:to-red-500 rounded-xl font-orbitron uppercase transition-all duration-200 transform hover:scale-105 opacity-0 pointer-events-none shadow-[0_0_20px_rgba(239,68,68,0.6)] border border-orange-400/30 cursor-pointer";
        } else if (window.EasyModeManager && window.EasyModeManager.isEnabled) {
            restartBtnElement.className = "flex-1 py-3 text-xs font-black text-black bg-gradient-to-r from-emerald-400 via-teal-400 to-green-500 hover:from-emerald-300 hover:via-teal-300 hover:to-green-400 rounded-xl font-orbitron uppercase transition-all duration-200 transform hover:scale-105 opacity-0 pointer-events-none shadow-[0_0_20px_rgba(16,185,129,0.6)] border border-emerald-400/30 cursor-pointer";
        } else {
            restartBtnElement.className = "flex-1 py-3 text-xs font-black text-black bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 rounded-xl font-orbitron uppercase transition-all duration-200 transform hover:scale-105 opacity-0 pointer-events-none cursor-pointer";
        }
    }

    // Hiển thị UI ban đầu
    hideScoreBreakdown();
    finalScoreEl.textContent = "0";
    updateFinalScoreStyle(0, score);
    highScoreDisplay.classList.add('hidden');
    highScoreDisplay.style.opacity = '0';
    if (finalSpeedEl) finalSpeedEl.innerText = "";
    speedEl.innerText = `${t('speed')} 1.00x`;
    lastDisplayedSpeedText = `${t('speed')} 1.00x`;
    if (perfectStreakHud) perfectStreakHud.innerText = "0";

    // Đổi giao diện Game Over sang Hoàn thành (Victory)
    const gameoverTitle = gameoverScreen.querySelector('h2');
    if (gameoverTitle) {
        gameoverTitle.innerText = t('normal_mode_completed') || "Hoàn thành";
        gameoverTitle.setAttribute('data-i18n', 'normal_mode_completed');
    }

    const isRage = window.HardModeManager && window.HardModeManager.isEnabled;
    const isEasy = window.EasyModeManager && window.EasyModeManager.isEnabled;
    const isAsian = window.AsianModeManager && window.AsianModeManager.isEnabled;

    if (isAsian && window.AsianGameOverFireManager) {
        if (window.RageGameOverFireManager) window.RageGameOverFireManager.stop();
        if (window.EasyGameOverCloverManager) window.EasyGameOverCloverManager.stop();
        if (window.DefaultGameOverParticleManager) window.DefaultGameOverParticleManager.stop();
        window.AsianGameOverFireManager.start();
    } else if (isRage && window.RageGameOverFireManager) {
        if (window.AsianGameOverFireManager) window.AsianGameOverFireManager.stop();
        if (window.EasyGameOverCloverManager) window.EasyGameOverCloverManager.stop();
        if (window.DefaultGameOverParticleManager) window.DefaultGameOverParticleManager.stop();
        window.RageGameOverFireManager.start();
    } else if (isEasy && window.EasyGameOverCloverManager) {
        if (window.AsianGameOverFireManager) window.AsianGameOverFireManager.stop();
        if (window.RageGameOverFireManager) window.RageGameOverFireManager.stop();
        if (window.DefaultGameOverParticleManager) window.DefaultGameOverParticleManager.stop();
        window.EasyGameOverCloverManager.start();
    } else if (window.DefaultGameOverParticleManager) {
        if (window.AsianGameOverFireManager) window.AsianGameOverFireManager.stop();
        if (window.RageGameOverFireManager) window.RageGameOverFireManager.stop();
        if (window.EasyGameOverCloverManager) window.EasyGameOverCloverManager.stop();
        window.DefaultGameOverParticleManager.start(true);
    } else {
        if (window.AsianGameOverFireManager) window.AsianGameOverFireManager.stop();
        if (window.RageGameOverFireManager) window.RageGameOverFireManager.stop();
        if (window.EasyGameOverCloverManager) window.EasyGameOverCloverManager.stop();
        if (window.DefaultGameOverParticleManager) window.DefaultGameOverParticleManager.stop();
        if (gameoverTitle) {
            gameoverTitle.className = "text-3xl sm:text-5xl md:text-6xl font-black text-cyan-400 neon-glow-cyan font-orbitron uppercase tracking-widest text-center animate-pulse drop-shadow-[0_0_20px_rgba(34,211,238,0.8)]";
        }
        if (gameoverScreenWindow) {
            gameoverScreenWindow.classList.remove('border-pink-500/40', 'border-red-500/70', 'border-orange-500/70', 'border-green-500/70');
            gameoverScreenWindow.classList.add('border-cyan-500/40');
            gameoverScreenWindow.style.transform = '';
        }
    }

    gameoverScreen.style.display = 'flex';

    const gameOverMiniCard = renderGameOverMiniMusicCard({
        isVictory: true,
        isAsian,
        isRage,
        isEasy
    });

    const hasAnime = typeof anime !== 'undefined' && (typeof uiAnimationsEnabled === 'undefined' || uiAnimationsEnabled);
    const statsRow = document.getElementById('gameover-stats-row');

    if (hasAnime) {
        // Tận dụng Anime.js để mở màn hình Game Over/Victory mượt mà và đẳng cấp
        gameoverScreen.style.opacity = 0;
        anime({
            targets: gameoverScreen,
            opacity: [0, 1],
            duration: 350,
            easing: 'easeOutQuad'
        });

        if (gameOverMiniCard) {
            gameOverMiniCard.style.opacity = 0;
            anime({
                targets: gameOverMiniCard,
                translateY: [-22, 0],
                opacity: [0, 1],
                duration: 450,
                delay: 60,
                easing: 'easeOutBack'
            });
        }

        if (gameoverTitle) {
            gameoverTitle.style.opacity = 0;
            anime({
                targets: gameoverTitle,
                scale: [0.75, 1],
                opacity: [0, 1],
                duration: 400,
                delay: 120,
                easing: 'easeOutBack'
            });
        }

        finalScoreEl.style.opacity = 0;
        anime({
            targets: finalScoreEl,
            scale: [0.85, 1],
            opacity: [0, 1],
            duration: 380,
            delay: 180,
            easing: 'easeOutCubic'
        });

        if (statsRow) {
            const statCards = statsRow.children;
            for (let i = 0; i < statCards.length; i++) statCards[i].style.opacity = 0;
            anime({
                targets: statCards,
                translateY: [16, 0],
                opacity: [0, 1],
                delay: anime.stagger(80, { start: 260 }),
                duration: 400,
                easing: 'easeOutQuad'
            });
        }
    } else {
        gameoverScreen.style.opacity = 1;
        if (gameOverMiniCard) gameOverMiniCard.style.opacity = 1;
        if (gameoverTitle) gameoverTitle.style.opacity = 1;
        finalScoreEl.style.opacity = 1;
        if (statsRow) {
            for (let i = 0; i < statsRow.children.length; i++) statsRow.children[i].style.opacity = 1;
        }
    }

    // Hiển thị điểm cao UI với hiệu ứng loading dự phòng nếu backend chậm
    renderBestScoreUI(selectedSongIndex);

    // Nếu bài hát chính không còn đang phát, phát ngay nhạc nền kết quả (ngược lại sẽ phát sau khi hiệu ứng 0.6s kết thúc)
    if (!hadMainSongPlaying) {
        playVictoryResultBgm();
    }

    // Callback khi chạy điểm xong -> lưu kết quả & kích hoạt Anime hiện nút bấm
    const onScoreFinished = async () => {
        finalScoreEl.textContent = formatScoreDisplay(score);
        updateFinalScoreStyle(score, score);

        const canSave = typeof isAnyHelperModeActive === 'function' ? !isAnyHelperModeActive() : (
            !((typeof relaxModeEnabled !== 'undefined' && relaxModeEnabled) || localStorage.getItem('relaxModeEnabled') === 'true') &&
            !((typeof botAssistEnabled !== 'undefined' && botAssistEnabled) || localStorage.getItem('botAssistEnabled') === 'true') &&
            !((typeof isAutoplay !== 'undefined' && isAutoplay) || (typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay))
        );

        const showButtons = () => {
            const menuBtnEl = menuBtnElement || document.getElementById('menu-btn');
            const restartBtnEl = restartBtnElement || document.getElementById('restart-btn');
            if (!menuBtnEl || !restartBtnEl) return;

            menuBtnEl.classList.remove('opacity-0', 'pointer-events-none');
            restartBtnEl.classList.remove('opacity-0', 'pointer-events-none');
            menuBtnEl.style.pointerEvents = 'auto';
            restartBtnEl.style.pointerEvents = 'auto';

            menuBtnEl.style.transition = 'none';
            restartBtnEl.style.transition = 'none';

            if (hasAnime) {
                anime({
                    targets: [menuBtnEl, restartBtnEl],
                    translateY: [16, 0],
                    opacity: [0, 1],
                    duration: 380,
                    easing: 'easeOutCubic',
                    complete: () => {
                        menuBtnEl.style.transition = '';
                        restartBtnEl.style.transition = '';
                    }
                });
            } else {
                menuBtnEl.style.opacity = '1';
                menuBtnEl.style.transform = 'translateY(0)';
                restartBtnEl.style.opacity = '1';
                restartBtnEl.style.transform = 'translateY(0)';
                menuBtnEl.style.transition = '';
                restartBtnEl.style.transition = '';
            }
        };

        try {
            const localSave = saveBestScore(selectedSongIndex, score, true);
            if (typeof window.submitScoreToServer === 'function') {
                window.submitScoreToServer(score, true, currentBeatHits, { localSave });
            }

            oldBest = await oldBestPromise;
            // Kỷ lục đã nhân hệ số nên phải so bằng điểm cuối, không phải điểm thô
            const finalScore = calculateFinalScore(score) ?? 0;
            if (canSave) showScoreBreakdown(finalScoreEl, score);
            if (canSave && finalScore > oldBest) {
                if (bestScoreLabel) bestScoreLabel.innerText = formatScoreDisplay(finalScore);
                highScoreDisplay.classList.remove('hidden');
                if (hasAnime) {
                    anime({
                        targets: highScoreDisplay,
                        scale: [0, 1.25, 1],
                        opacity: [0, 1],
                        duration: 550,
                        easing: 'easeOutElastic(1, .6)',
                        complete: () => {
                            setTimeout(showButtons, 500);
                        }
                    });
                } else {
                    highScoreDisplay.style.opacity = 1;
                    setTimeout(showButtons, 800);
                }
            } else {
                setTimeout(showButtons, 350);
            }
        } catch (err) {
            console.error("Lỗi xử lý kết quả chiến thắng:", err);
            setTimeout(showButtons, 350);
        }
    };

    // Logic chạy số điểm bằng Anime.js (Mượt mà với easeOutExpo, tự tính frame tối ưu không giật lag)
    if (hasAnime && score > 0) {
        const scoreCounterObj = { val: 0 };
        let lastSoundTick = -1;
        const maxTicks = 25;
        const scoreDuration = Math.min(1400, Math.max(500, score * 25));

        anime({
            targets: scoreCounterObj,
            val: score,
            round: 1,
            duration: scoreDuration,
            delay: 220,
            easing: 'easeOutExpo',
            update: function (anim) {
                const currentVal = Math.round(scoreCounterObj.val);
                finalScoreEl.textContent = formatScoreDisplay(currentVal);
                updateFinalScoreStyle(currentVal, score);

                const progress = anim.progress / 100;
                const tickCount = Math.min(score, maxTicks);
                if (tickCount > 0) {
                    const currentTickIndex = Math.floor(progress * (tickCount - 1));
                    if (currentTickIndex > lastSoundTick) {
                        if (scoreTickAudio) {
                            scoreTickAudio.currentTime = 0;
                            scoreTickAudio.play().catch(() => { });
                        }
                        lastSoundTick = currentTickIndex;
                    }
                }
            },
            complete: onScoreFinished
        });
    } else {
        finalScoreEl.textContent = formatScoreDisplay(score);
        updateFinalScoreStyle(score, score);
        onScoreFinished();
    }

    autoplayBackBtn.style.display = 'none';
}

// ============================================================
// DefaultGameOverParticleManager — Hiệu ứng hạt bụi Cyberpunk phát sáng cho Chế độ Thường (Game Over)
// ============================================================
window.DefaultGameOverParticleManager = {
    canvas: null,
    ctx: null,
    animationFrameId: null,
    particles: [],
    isActive: false,
    width: 0,
    height: 0,
    cyanTexture: null,
    pinkTexture: null,

    init: function () {
        if (this.canvas) return;

        this.canvas = document.getElementById('gameover-fire-canvas');
        if (!this.canvas) return;

        this.canvas.style.position = 'absolute';
        this.canvas.style.top = '0';
        this.canvas.style.left = '0';
        this.canvas.style.width = '100%';
        this.canvas.style.height = '100%';

        this.ctx = this.canvas.getContext('2d');

        window.addEventListener('resize', () => {
            if (this.isActive) {
                this.resizeCanvas();
            }
        });
    },

    resizeCanvas: function () {
        if (!this.canvas) return;
        const w = window.innerWidth;
        const h = window.innerHeight;
        this.width = w;
        this.height = h;
        // Canvas này dùng chung: kích thước có thể đã được manager khác đặt sẵn
        if (this.canvas.width !== w || this.canvas.height !== h) {
            this.canvas.width = w;
            this.canvas.height = h;
        }
    },

    createGlowTexture: function (colorHex, glowHex) {
        const size = 32;
        const offscreenCanvas = document.createElement('canvas');
        offscreenCanvas.width = size;
        offscreenCanvas.height = size;
        const ctx = offscreenCanvas.getContext('2d');

        const center = size / 2;
        const grad = ctx.createRadialGradient(center, center, 0, center, center, center);
        grad.addColorStop(0, colorHex);
        grad.addColorStop(0.35, glowHex);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(center, center, center, 0, Math.PI * 2);
        ctx.fill();

        return offscreenCanvas;
    },

    createTextures: function () {
        if (this.cyanTexture && this.pinkTexture) return;
        this.cyanTexture = this.createGlowTexture('rgba(255, 255, 255, 1)', 'rgba(34, 211, 238, 0.85)');
        this.pinkTexture = this.createGlowTexture('rgba(255, 255, 255, 1)', 'rgba(236, 72, 153, 0.85)');
    },

    start: function (isVictory = false) {
        this.init();
        if (!this.canvas) return;

        this.isActive = true;
        this.resizeCanvas();
        this.createTextures();

        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        const count = isMobile ? 25 : Math.min(50, Math.max(30, Math.floor(this.width / 25)));

        this.particles = [];
        for (let i = 0; i < count; i++) {
            this.particles.push({
                x: Math.random() * this.width,
                y: Math.random() * this.height,
                vx: (Math.random() - 0.5) * 0.6,
                vy: -Math.random() * 1.5 - 0.5,
                size: Math.random() * 16 + 10,
                type: isVictory ? (Math.random() > 0.3 ? 'cyan' : 'pink') : (Math.random() > 0.5 ? 'cyan' : 'pink'),
                opacity: Math.random() * 0.6 + 0.4,
                pulseSpeed: Math.random() * 0.04 + 0.015,
                pulseOffset: Math.random() * Math.PI * 2
            });
        }

        const gameoverTitle = document.querySelector('#gameover-screen-window h2');
        if (gameoverTitle) {
            if (isVictory) {
                gameoverTitle.className = "text-3xl sm:text-5xl md:text-6xl font-black text-cyan-400 neon-glow-cyan font-orbitron uppercase tracking-widest text-center animate-pulse drop-shadow-[0_0_20px_rgba(34,211,238,0.8)]";
                gameoverTitle.style.textShadow = '0 0 14px #22d3ee, 0 0 28px #06b6d4, 0 0 50px #0891b2';
                gameoverTitle.style.color = '#22d3ee';
            } else {
                gameoverTitle.className = "text-3xl sm:text-5xl md:text-6xl font-black text-pink-500 neon-glow-pink font-orbitron uppercase tracking-widest text-center animate-pulse drop-shadow-[0_0_20px_rgba(236,72,153,0.8)]";
                gameoverTitle.style.textShadow = '';
                gameoverTitle.style.color = '';
            }
        }

        const gameoverWindow = document.getElementById('gameover-screen-window');
        if (gameoverWindow) {
            gameoverWindow.style.boxShadow = '';
            gameoverWindow.style.borderColor = '';
            gameoverWindow.classList.remove('border-red-500/70', 'border-green-500/70', 'border-orange-500/70', 'border-pink-500/40', 'border-cyan-500/70', 'border-cyan-500/40');
            if (isVictory) {
                gameoverWindow.classList.add('border-cyan-500/70');
                gameoverWindow.style.borderColor = '#06b6d4';
                gameoverWindow.style.boxShadow = '0 0 35px rgba(6, 182, 212, 0.6), inset 0 0 20px rgba(34, 211, 238, 0.3)';
            } else {
                gameoverWindow.classList.add('border-pink-500/40');
            }
        }

        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
        }
        this.tick();
    },

    stop: function () {
        this.isActive = false;
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        if (this.ctx && this.canvas) {
            this.ctx.clearRect(0, 0, this.width, this.height);
        }

        this.particles = [];
    },

    tick: function () {
        if (!this.isActive) return;

        this.updateAndDraw();
        this.animationFrameId = requestAnimationFrame(() => this.tick());
    },

    updateAndDraw: function () {
        const w = this.width;
        const h = this.height;
        const ctx = this.ctx;

        ctx.clearRect(0, 0, w, h);
        if (!this.cyanTexture || !this.pinkTexture) this.createTextures();

        const time = Date.now() * 0.002;
        ctx.globalCompositeOperation = 'screen';

        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            p.y += p.vy;
            p.x += p.vx + Math.sin(time + p.pulseOffset) * 0.3;

            if (p.y < -30) {
                p.y = h + 20;
                p.x = Math.random() * w;
            }

            const currentOpacity = p.opacity * (0.7 + Math.sin(time * 2 + p.pulseOffset) * 0.3);
            const tex = p.type === 'cyan' ? this.cyanTexture : this.pinkTexture;

            ctx.globalAlpha = Math.max(0, Math.min(1, currentOpacity));
            ctx.drawImage(tex, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
        }

        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1.0;
    }
};

// Shared Mini Song Card Renderer for Victory & Game Over screens (in-flow inside #gameover-song-card-slot)
function renderGameOverMiniMusicCard({ isVictory = false, isAsian = false, isRage = false, isEasy = false } = {}) {
    const slot = document.getElementById('gameover-song-card-slot');
    const mountParent = slot || gameoverScreen;
    if (!mountParent) return null;

    let gameOverMiniCard = document.getElementById('gameover-mini-music-card');
    if (!gameOverMiniCard) {
        gameOverMiniCard = document.createElement('div');
        gameOverMiniCard.id = 'gameover-mini-music-card';
    }
    if (gameOverMiniCard.parentElement !== mountParent) {
        mountParent.appendChild(gameOverMiniCard);
    }

    let cardBorder = isVictory
        ? "border-cyan-500/40 bg-cyan-950/80 shadow-[0_0_20px_rgba(34,211,238,0.2)]"
        : "border-pink-500/40 bg-[#030916]/95 shadow-[0_0_20px_rgba(236,72,153,0.2)]";
    let iconColor = isVictory ? "text-cyan-400" : "text-pink-400";
    let iconBg = isVictory ? "bg-cyan-900/50 border-cyan-500/50" : "bg-pink-900/50 border-pink-500/50";
    let textColor = isVictory ? "text-cyan-300" : "text-pink-300";
    let textShadow = isVictory ? "0 0 8px rgba(34,211,238,0.6)" : "0 0 8px rgba(236,72,153,0.6)";

    if (isAsian) {
        cardBorder = "border-red-500/40 bg-red-950/80 shadow-[0_0_20px_rgba(239,68,68,0.2)]";
        iconColor = "text-red-400";
        iconBg = "bg-red-900/50 border-red-500/50";
        textColor = "text-red-300";
        textShadow = "0 0 8px rgba(239,68,68,0.6)";
    } else if (isRage) {
        cardBorder = "border-orange-500/40 bg-orange-950/80 shadow-[0_0_20px_rgba(249,115,22,0.2)]";
        iconColor = "text-orange-400";
        iconBg = "bg-orange-900/50 border-orange-500/50";
        textColor = "text-orange-300";
        textShadow = "0 0 8px rgba(249,115,22,0.6)";
    } else if (isEasy) {
        cardBorder = "border-emerald-500/40 bg-emerald-950/80 shadow-[0_0_20px_rgba(16,185,129,0.2)]";
        iconColor = "text-emerald-400";
        iconBg = "bg-emerald-900/50 border-emerald-500/50";
        textColor = "text-emerald-300";
        textShadow = "0 0 8px rgba(16,185,129,0.6)";
    }

    const victoryExtras = isVictory ? " bg-[#030916]/95 shadow-[inset_0_1px_0_rgba(251,191,36,0.16)]" : "";
    gameOverMiniCard.className = `relative z-20 flex flex-col items-center justify-center px-3.5 sm:px-5 py-1.5 sm:py-2 rounded-2xl border ${cardBorder}${victoryExtras} w-full max-w-[92vw] sm:max-w-md pointer-events-none`;

    const songList = typeof activePlaylist !== 'undefined' ? activePlaylist : playlist;
    const song = (songList && songList[selectedSongIndex]) ? songList[selectedSongIndex] : {};
    const songName = song.name || song.title || (typeof t === 'function' ? t('unknown_track') : "Unknown Track");
    const songArtist = song.artist || (typeof t === 'function' ? t('unknown_artist') : "Unknown Artist");
    const modeTag = isAsian ? 'a' : (isRage ? 'r' : (isEasy ? 'e' : 'n'));
    const cardKey = `${selectedSongIndex}_${isVictory ? 'vic' : 'go'}_${modeTag}`;

    if (gameOverMiniCard.dataset.cardKey !== cardKey) {
        gameOverMiniCard.dataset.cardKey = cardKey;
        gameOverMiniCard.innerHTML = `
            <div class="flex items-center gap-2.5 sm:gap-3 w-full">
                <div class="w-8 h-8 sm:w-10 sm:h-10 rounded-full ${iconBg} flex items-center justify-center shrink-0">
                    <svg class="w-4 h-4 sm:w-5 sm:h-5 ${iconColor} animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"></path></svg>
                </div>
                <div class="flex flex-col items-start overflow-hidden min-w-0 flex-1">
                    <div class="${textColor} font-orbitron font-bold text-xs sm:text-sm overflow-hidden whitespace-nowrap w-full relative flex justify-start marquee-container" style="text-shadow: ${textShadow}">
                        <span class="marquee-text inline-block">${songName}</span>
                    </div>
                    <span class="text-gray-400 text-[10px] tracking-widest uppercase mt-0.5 truncate w-full">${songArtist}</span>
                </div>
            </div>
        `;

        const gameOverMarquee = gameOverMiniCard.querySelector('.marquee-text');
        if (gameOverMarquee && typeof window.applyMarquee === 'function') {
            window.applyMarquee(gameOverMarquee);
        }
    }

    return gameOverMiniCard;
}

// --- LAST CHANCE SNAPSHOT & REVIVE (PHASE 1) ---
const _lastSafeSnapshot = {
    lastSafeTileX: 0,
    lastSafeBeatIndex: 0,
    audioCurrentTime: 0,
    tileIndex: 0,
    tileZ: 0
};

function recordLastSafeSnapshot(tile) {
    if (!tile) return;
    _lastSafeSnapshot.lastSafeTileX = (tile.position && typeof tile.position.x === 'number') ? tile.position.x : 0;
    _lastSafeSnapshot.tileZ = (tile.position && typeof tile.position.z === 'number') ? tile.position.z : 0;
    _lastSafeSnapshot.tileIndex = currentTileIndex;
    _lastSafeSnapshot.lastSafeBeatIndex = (tile.userData && typeof tile.userData.beatIndex === 'number')
        ? tile.userData.beatIndex
        : currentBeatIndex;
    _lastSafeSnapshot.audioCurrentTime = (typeof audio !== 'undefined' && audio && !isNaN(audio.currentTime))
        ? audio.currentTime
        : 0;
}

function performLastChanceRevive(snapshot) {
    const snap = snapshot || _lastSafeSnapshot;
    // Lùi về 1 beat trước vị trí an toàn gần nhất
    const rawIdx = (typeof snap.tileIndex === 'number') ? snap.tileIndex : currentTileIndex;
    const safeIdx = Math.max(0, Math.min(tiles.length - 1, rawIdx - 1));
    const safeTile = tiles[safeIdx];
    const safeX = (safeTile && safeTile.position && typeof safeTile.position.x === 'number')
        ? safeTile.position.x
        : ((typeof snap.lastSafeTileX === 'number') ? snap.lastSafeTileX : 0);
    const safeZ = (safeTile && safeTile.position && typeof safeTile.position.z === 'number')
        ? safeTile.position.z
        : ((typeof snap.tileZ === 'number') ? snap.tileZ : 0);
    const floorY = (typeof minFloor !== 'undefined') ? minFloor : 0.95;

    // Ép đủ 8 block đầu sau vị trí hồi sinh xếp thẳng hàng tại safeX:
    // - Căn thẳng ngay các block đã spawn sẵn trong tiles[safeIdx + 1 .. safeIdx + 8]
    // - Phần còn thiếu (nếu chưa đủ 8 block phía trước) giao cho normal-blocks.js qua window.reviveStraightCount
    const STRAIGHT_COUNT = 8;
    let alignedExisting = 0;
    for (let i = 1; i <= STRAIGHT_COUNT; i++) {
        const nextTile = tiles[safeIdx + i];
        if (!nextTile) break;
        nextTile.position.x = safeX;
        if (nextTile.userData) {
            nextTile.userData.isMoving = false;
            nextTile.userData.baseX = safeX;
            nextTile.userData.originX = safeX;
            if (nextTile.userData.isDashTile) {
                nextTile.userData.startX = safeX;
                nextTile.userData.exitX = safeX;
                nextTile.userData.deltaX = 0;
                nextTile.userData.angleZ = 0;
                nextTile.rotation.z = 0;
            }
            if (nextTile.userData.isDelayedAppearance) {
                nextTile.userData.isDelayedAppearance = false;
                nextTile.visible = true;
                if (nextTile.userData.targetZ !== undefined) {
                    nextTile.position.z = nextTile.userData.targetZ;
                }
                nextTile.userData.isEntering = false;
            }
        }
        if (nextTile.matrixAutoUpdate === false && typeof nextTile.updateMatrix === 'function') {
            nextTile.updateMatrix();
        }
        alignedExisting++;
    }
    window.reviveStraightX = safeX;
    window.reviveStraightCount = Math.max(0, STRAIGHT_COUNT - alignedExisting);

    // Tính đúng mốc thời gian của bài nhạc tại safeTile:
    // Vì tile[0] của round luôn ở Z = 0 tại t_audio = 0 (kể cả khi beatmapBeats[0] > 0),
    // nên thời gian nhạc thực tế tại safeTile = safeTileTime - firstBeatTime
    const firstBeatItem = (typeof beatmapBeats !== 'undefined' && Array.isArray(beatmapBeats) && beatmapBeats.length > 0)
        ? beatmapBeats[0]
        : 0;
    const firstBeatTime = Array.isArray(firstBeatItem) ? (firstBeatItem[0] || 0) : (typeof firstBeatItem === 'number' ? firstBeatItem : 0);

    let rawTileBeatTime = 0;
    if (safeTile && safeTile.userData) {
        if (safeTile.userData.isDashTile && typeof safeTile.userData.dashEndTime === 'number') {
            rawTileBeatTime = safeTile.userData.dashEndTime;
        } else if (typeof safeTile.userData.time === 'number') {
            rawTileBeatTime = safeTile.userData.time;
        }
    } else if (typeof snap.audioCurrentTime === 'number' && !isNaN(snap.audioCurrentTime)) {
        rawTileBeatTime = firstBeatTime + snap.audioCurrentTime;
    }

    let targetBeatTime = Math.max(0, rawTileBeatTime - firstBeatTime);
    if (typeof audio !== 'undefined' && audio && typeof audio.duration === 'number' && audio.duration > 0 && isFinite(audio.duration)) {
        targetBeatTime = Math.max(0, Math.min(audio.duration - 0.05, targetBeatTime));
    }

    // Gán start offset tạm thời cho lần hồi sinh (sẽ trả về 0 ngay khi nhấn Tap to Play tiếp tục)
    window._reviveStartOffset = targetBeatTime;

    // Reset trạng thái rơi/thua (KHÔNG reset score và KHÔNG đụng currentBeatIndex của bộ spawn cuối hàng),
    // giữ isPaused = false để cảnh 3D không bị đóng băng khi chờ Tap To Resume (chỉ đóng băng khi pause game)
    isFalling = false;
    isFailTransition = false;
    isInEndingTransition = false;
    failTimeElapsed = 0;
    isPlaying = false;
    window.isPlaying = false;
    isPaused = false;
    window.isPaused = false;
    _smoothedAudioDrift = 0;

    resetFailAudioEffect({ restorePitchFlag: true, restoreVolume: true });

    currentTileIndex = safeIdx;

    if (typeof ball !== 'undefined' && ball) {
        ball.position.set(safeX, floorY, safeZ);
        ball.scale.set(1, 1, 1);
    }
    ballTargetX = safeX;
    jumpStartRawX = safeX;
    jumpStartRawY = floorY;
    jumpStartRawZ = safeZ;
    jumpElapsedTime = 0;
    fallVelocityX = 0;
    fallVelocityY = 0;
    fallVelocityZ = 0;
    accumulatedSongTime = targetBeatTime;

    if (typeof calculateNextParabola === 'function') {
        calculateNextParabola(currentTileIndex);
    }

    if (typeof camera !== 'undefined' && camera) {
        const camOffsetZ = (typeof cameraOffsetZ === 'number') ? cameraOffsetZ : 10;
        camera.position.z = safeZ + camOffsetZ;
        camera.position.x = safeX * 0.25;
    }

    if (typeof audio !== 'undefined' && audio) {
        try {
            audio.pause();
            audio.currentTime = targetBeatTime;
            audio.playbackRate = gameSpeed || 1.0;
        } catch (e) { }
    }

    // Hiện màn hình Tap To Play/Resume chuẩn của game (chỉ chạy tiếp khi người chơi nhấn)
    if (typeof showTapToOverlay === 'function') {
        showTapToOverlay('revive');
    } else {
        resumeGame();
    }
}

function triggerGameOverWithLastChance() {
    if (window.LastChanceExtension && typeof window.LastChanceExtension.tryActivate === 'function') {
        const snapshotCopy = {
            lastSafeTileX: _lastSafeSnapshot.lastSafeTileX,
            lastSafeBeatIndex: _lastSafeSnapshot.lastSafeBeatIndex,
            audioCurrentTime: _lastSafeSnapshot.audioCurrentTime,
            tileIndex: _lastSafeSnapshot.tileIndex,
            tileZ: _lastSafeSnapshot.tileZ
        };
        const intercepted = window.LastChanceExtension.tryActivate(snapshotCopy, {
            onRevive: (snap) => performLastChanceRevive(snap),
            onGameOver: () => gameOver()
        });
        if (intercepted) {
            // Mở khóa con trỏ chuột để người chơi thấy và bấm được nút Last Chance
            if (typeof releaseGameplayPointerLock === 'function') {
                releaseGameplayPointerLock();
            }
            isPlaying = false;
            window.isPlaying = false;
            isPaused = true;
            window.isPaused = true;
            if (typeof audio !== 'undefined' && audio) {
                try { audio.pause(); } catch (e) { }
            }
            return;
        }
    }
    gameOver();
}

// --- GAME OVER ---
async function gameOver() {
    releaseGameplayPointerLock();
    isPlaying = false;
    window.isPlaying = false;
    isPaused = false;
    window.isPaused = false;
    const maxSpeedReached = gameSpeed;
    isVictoryTransition = false;
    victoryTimeElapsed = 0;
    ballVictoryVelocityY = 0;
    victoryCameraDecay = 1.0;
    camVelX = 0; camVelY = 0; camVelZ = 0;

    const cacheKey = getScoreCacheKey(selectedSongIndex);
    let oldBest = 0;
    const cached = cachedBestScores[cacheKey];
    if (cached !== undefined && cached !== null) {
        oldBest = typeof cached === 'number' ? cached : (parseInt(cached, 10) || 0);
    }
    // Không await IndexedDB ở đây để tránh làm khựng frame khi bật modal Game Over
    const oldBestPromise = (oldBest > 0) ? Promise.resolve(oldBest) : getLocalBestScore(selectedSongIndex).catch(() => 0);

    // Đảm bảo khôi phục tiêu đề và kiểu dáng Game Over chuẩn (đề phòng lần trước thắng)
    const gameoverTitle = gameoverScreen.querySelector('h2');
    if (gameoverTitle) {
        gameoverTitle.innerText = t('game_over') || "GAME OVER";
        gameoverTitle.className = "text-3xl sm:text-5xl md:text-6xl font-black text-pink-500 neon-glow-pink font-orbitron uppercase tracking-widest text-center animate-pulse drop-shadow-[0_0_20px_rgba(236,72,153,0.8)]";
        gameoverTitle.setAttribute('data-i18n', 'game_over');
    }
    if (gameoverScreenWindow) {
        gameoverScreenWindow.classList.remove('border-cyan-500/40');
        gameoverScreenWindow.classList.add('border-pink-500/40');
        gameoverScreenWindow.style.transform = '';
    }

    // Lưu lại trạng thái vòng chơi trước khi reset các biến
    const endedRound = Math.max(activeRoundCount || 0, roundCount || 0);
    const wasEndless = isEndlessMode || activeEndlessMode || activeRoundCount >= 1 || roundCount >= 1;

    gameSpeed = 1.0;
    comboCount = 0;
    nonPerfectStreak = 0;
    currentTileScale = 1.0;
    currentBeatIndex = 0;
    isEndlessMode = false;
    endlessBufferCount = 0;
    roundCount = 0;
    activeRoundCount = 0;
    activeEndlessMode = false;
    blocksSinceLastRound = 0;
    targetSpeed = 1.0;
    totalTilesJumped = 0;
    clearPerfectComboUI();

    const hadMainSongPlaying = !!(typeof audio !== 'undefined' && audio && audio.src && !audio.paused);
    const gameOverAudioToPlay = wasEndless && endedRound >= 2
        ? gameOverRoundAudio
        : gameOverDefaultAudio;
    if (hadMainSongPlaying) {
        startVictoryCompleteAudioEffect(
            VICTORY_COMPLETE_AUDIO_DURATION,
            () => playVictoryResultBgm(gameOverAudioToPlay)
        );
    } else {
        resetFailAudioEffect({ zeroGain: true, restorePitchFlag: true, restoreVolume: true });
        if (audio) {
            audio.pause();
            audio.loop = false;
            audio.currentTime = 0;
            audio.playbackRate = 1.0;
        }
    }
    if (typeof ball !== 'undefined' && ball) {
        ball.scale.set(1, 1, 1);
    }

    if (roundGainNode) {
        roundGainNode.gain.value = typeof isRoundMuted !== 'undefined' && isRoundMuted ? 0 : roundVolume;
    }

    if (sfxGainNode) {
        sfxGainNode.gain.value = typeof isSfxMuted !== 'undefined' && isSfxMuted ? 0 : sfxVolume;
    }

    if (uiGainNode) {
        uiGainNode.gain.value = typeof isUiMuted !== 'undefined' && isUiMuted ? 0 : uiVolume;
    }

    let tileIdx = tiles.length;
    while (tileIdx--) {
        pushTileToPool(tiles[tileIdx]);
    }
    tiles = [];

    cleanUpOldObjects();

    // Ẩn HUD trong trận đấu để không bị đè số điểm hoặc che khuất Game Over
    const centerHud = document.getElementById('center-hud');
    if (centerHud) centerHud.style.display = 'none';
    const topLeftHud = document.getElementById('top-left-hud');
    if (topLeftHud) topLeftHud.style.display = 'none';

    const menuBtnElement = document.getElementById('menu-btn');
    const restartBtnElement = document.getElementById('restart-btn');
    if (menuBtnElement) {
        menuBtnElement.style.opacity = '0';
        menuBtnElement.style.pointerEvents = 'none';
        menuBtnElement.style.transform = 'translateY(16px)';
        menuBtnElement.classList.add('opacity-0', 'pointer-events-none');
    }
    if (restartBtnElement) {
        restartBtnElement.innerText = t('btn_restart') || "RESTART";
        restartBtnElement.setAttribute('data-action', 'restart');
        restartBtnElement.style.opacity = '0';
        restartBtnElement.style.pointerEvents = 'none';
        restartBtnElement.style.transform = 'translateY(16px)';
        if (window.AsianModeManager && window.AsianModeManager.isEnabled) {
            restartBtnElement.className = "flex-1 py-3 text-xs font-black text-white bg-gradient-to-r from-red-600 via-rose-600 to-purple-800 hover:from-red-500 hover:via-rose-500 hover:to-purple-700 rounded-xl font-orbitron uppercase transition-all duration-200 transform hover:scale-105 opacity-0 pointer-events-none shadow-[0_0_25px_rgba(225,29,72,0.8)] border border-red-500/50 cursor-pointer";
        } else if (window.HardModeManager && window.HardModeManager.isEnabled) {
            restartBtnElement.className = "flex-1 py-3 text-xs font-black text-white bg-gradient-to-r from-yellow-500 via-orange-500 to-red-600 hover:from-yellow-400 hover:via-orange-400 hover:to-red-500 rounded-xl font-orbitron uppercase transition-all duration-200 transform hover:scale-105 opacity-0 pointer-events-none shadow-[0_0_20px_rgba(239,68,68,0.6)] border border-orange-400/30 cursor-pointer";
        } else if (window.EasyModeManager && window.EasyModeManager.isEnabled) {
            restartBtnElement.className = "flex-1 py-3 text-xs font-black text-black bg-gradient-to-r from-emerald-400 via-teal-400 to-green-500 hover:from-emerald-300 hover:via-teal-300 hover:to-green-400 rounded-xl font-orbitron uppercase transition-all duration-200 transform hover:scale-105 opacity-0 pointer-events-none shadow-[0_0_20px_rgba(16,185,129,0.6)] border border-emerald-400/30 cursor-pointer";
        } else {
            restartBtnElement.className = "flex-1 py-3 text-xs font-black text-black bg-gradient-to-r from-pink-500 to-purple-500 hover:from-pink-400 hover:to-purple-400 rounded-xl font-orbitron uppercase transition-all duration-200 transform hover:scale-105 opacity-0 pointer-events-none cursor-pointer";
        }
    }

    // Hiển thị UI ban đầu
    hideScoreBreakdown();
    finalScoreEl.textContent = "0";
    updateFinalScoreStyle(0, score);
    highScoreDisplay.classList.add('hidden');
    highScoreDisplay.style.opacity = '0';
    if (finalSpeedEl) finalSpeedEl.innerText = `${maxSpeedReached.toFixed(2)}x`;
    speedEl.innerText = `${t('speed')} 1.00x`;
    lastDisplayedSpeedText = `${t('speed')} 1.00x`;
    if (perfectStreakHud) perfectStreakHud.innerText = "0";

    gameoverScreen.style.display = 'flex';

    // Kích hoạt hiệu ứng Game Over: Lửa (Rage Mode / Asian Mode), Cỏ 4 lá (Easy Mode), Hạt Cyber (Thường)
    const isRage = window.HardModeManager && window.HardModeManager.isEnabled;
    const isEasy = window.EasyModeManager && window.EasyModeManager.isEnabled;
    const isAsian = window.AsianModeManager && window.AsianModeManager.isEnabled;

    if (isAsian && window.AsianGameOverFireManager) {
        if (window.RageGameOverFireManager) window.RageGameOverFireManager.stop();
        if (window.EasyGameOverCloverManager) window.EasyGameOverCloverManager.stop();
        if (window.DefaultGameOverParticleManager) window.DefaultGameOverParticleManager.stop();
        window.AsianGameOverFireManager.start();
    } else if (isRage && window.RageGameOverFireManager) {
        if (window.AsianGameOverFireManager) window.AsianGameOverFireManager.stop();
        if (window.EasyGameOverCloverManager) window.EasyGameOverCloverManager.stop();
        if (window.DefaultGameOverParticleManager) window.DefaultGameOverParticleManager.stop();
        window.RageGameOverFireManager.start();
    } else if (isEasy && window.EasyGameOverCloverManager) {
        if (window.AsianGameOverFireManager) window.AsianGameOverFireManager.stop();
        if (window.RageGameOverFireManager) window.RageGameOverFireManager.stop();
        if (window.DefaultGameOverParticleManager) window.DefaultGameOverParticleManager.stop();
        window.EasyGameOverCloverManager.start();
    } else if (window.DefaultGameOverParticleManager) {
        if (window.AsianGameOverFireManager) window.AsianGameOverFireManager.stop();
        if (window.RageGameOverFireManager) window.RageGameOverFireManager.stop();
        if (window.EasyGameOverCloverManager) window.EasyGameOverCloverManager.stop();
        window.DefaultGameOverParticleManager.start();
    } else {
        if (window.AsianGameOverFireManager) window.AsianGameOverFireManager.stop();
        if (window.RageGameOverFireManager) window.RageGameOverFireManager.stop();
        if (window.EasyGameOverCloverManager) window.EasyGameOverCloverManager.stop();
        if (window.DefaultGameOverParticleManager) window.DefaultGameOverParticleManager.stop();
    }

    const gameOverMiniCard = renderGameOverMiniMusicCard({
        isVictory: false,
        isAsian,
        isRage,
        isEasy
    });

    const hasAnime = typeof anime !== 'undefined' && (typeof uiAnimationsEnabled === 'undefined' || uiAnimationsEnabled);
    const statsRow = document.getElementById('gameover-stats-row');

    if (hasAnime) {
        // Tận dụng Anime.js để mở màn hình Game Over mượt mà, sống động
        gameoverScreen.style.opacity = 0;
        anime({
            targets: gameoverScreen,
            opacity: [0, 1],
            duration: 320,
            easing: 'easeOutQuad'
        });

        if (gameOverMiniCard) {
            gameOverMiniCard.style.opacity = 0;
            anime({
                targets: gameOverMiniCard,
                translateY: [-24, 0],
                opacity: [0, 1],
                duration: 480,
                delay: 60,
                easing: 'easeOutBack'
            });
        }

        if (gameoverTitle) {
            gameoverTitle.style.opacity = 0;
            anime({
                targets: gameoverTitle,
                scale: [0.65, 1],
                opacity: [0, 1],
                duration: 450,
                delay: 120,
                easing: 'easeOutBack'
            });
        }

        finalScoreEl.style.opacity = 0;
        anime({
            targets: finalScoreEl,
            scale: [0.8, 1],
            opacity: [0, 1],
            duration: 400,
            delay: 180,
            easing: 'easeOutCubic'
        });

        if (statsRow) {
            const statCards = statsRow.children;
            for (let i = 0; i < statCards.length; i++) statCards[i].style.opacity = 0;
            anime({
                targets: statCards,
                translateY: [16, 0],
                opacity: [0, 1],
                delay: anime.stagger(80, { start: 250 }),
                duration: 400,
                easing: 'easeOutQuad'
            });
        }
    } else {
        gameoverScreen.style.opacity = 1;
        if (gameOverMiniCard) gameOverMiniCard.style.opacity = 1;
        if (gameoverTitle) gameoverTitle.style.opacity = 1;
        finalScoreEl.style.opacity = 1;
        if (statsRow) {
            for (let i = 0; i < statsRow.children.length; i++) statsRow.children[i].style.opacity = 1;
        }
    }

    // Hiển thị điểm cao UI với hiệu ứng loading dự phòng nếu backend chậm
    renderBestScoreUI(selectedSongIndex);

    // Phát ngay nếu không cần chờ hiệu ứng làm chậm nhạc game.
    if (!hadMainSongPlaying) {
        playVictoryResultBgm(gameOverAudioToPlay);
    }

    // Callback hoàn tất chạy điểm: Lưu kết quả & kích hoạt Anime hiện nút bấm
    const onScoreFinished = async () => {
        finalScoreEl.textContent = formatScoreDisplay(score);
        updateFinalScoreStyle(score, score);

        // Hiệu ứng đập nhẹ (impact pulse) khi con số dừng lại
        if (hasAnime && score > 0) {
            anime({
                targets: finalScoreEl,
                scale: [1, 1.1, 1],
                duration: 280,
                easing: 'easeOutQuad'
            });
        }

        const canSave = typeof isAnyHelperModeActive === 'function' ? !isAnyHelperModeActive() : (
            !((typeof relaxModeEnabled !== 'undefined' && relaxModeEnabled) || localStorage.getItem('relaxModeEnabled') === 'true') &&
            !((typeof botAssistEnabled !== 'undefined' && botAssistEnabled) || localStorage.getItem('botAssistEnabled') === 'true') &&
            !((typeof isAutoplay !== 'undefined' && isAutoplay) || (typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay))
        );

        const showButtons = () => {
            const menuBtnEl = menuBtnElement || document.getElementById('menu-btn');
            const restartBtnEl = restartBtnElement || document.getElementById('restart-btn');
            if (!menuBtnEl || !restartBtnEl) return;

            menuBtnEl.classList.remove('opacity-0', 'pointer-events-none');
            restartBtnEl.classList.remove('opacity-0', 'pointer-events-none');
            menuBtnEl.style.pointerEvents = 'auto';
            restartBtnEl.style.pointerEvents = 'auto';

            menuBtnEl.style.transition = 'none';
            restartBtnEl.style.transition = 'none';

            if (hasAnime) {
                anime({
                    targets: [menuBtnEl, restartBtnEl],
                    translateY: [16, 0],
                    opacity: [0, 1],
                    duration: 380,
                    easing: 'easeOutCubic',
                    complete: () => {
                        menuBtnEl.style.transition = '';
                        restartBtnEl.style.transition = '';
                    }
                });
            } else {
                menuBtnEl.style.opacity = '1';
                menuBtnEl.style.transform = 'translateY(0)';
                restartBtnEl.style.opacity = '1';
                restartBtnEl.style.transform = 'translateY(0)';
                menuBtnEl.style.transition = '';
                restartBtnEl.style.transition = '';
            }
        };

        try {
            if (canSave) {
                oldBest = await oldBestPromise;
                const localSave = saveBestScore(selectedSongIndex, score, false, { isEndless: wasEndless });
                if (typeof window.submitScoreToServer === 'function') {
                    window.submitScoreToServer(score, false, currentBeatHits, { isEndless: wasEndless, localSave });
                }

                const finalScore = calculateFinalScore(score, { isEndless: wasEndless }) ?? 0;
                showScoreBreakdown(finalScoreEl, score, { isEndless: wasEndless });
                if (finalScore > oldBest) {
                    if (bestScoreLabel) bestScoreLabel.innerText = formatScoreDisplay(finalScore);
                    highScoreDisplay.classList.remove('hidden');
                    if (hasAnime) {
                        anime({
                            targets: highScoreDisplay,
                            scale: [0, 1.25, 1],
                            opacity: [0, 1],
                            duration: 550,
                            easing: 'easeOutElastic(1, .6)',
                            complete: () => {
                                setTimeout(showButtons, 500);
                            }
                        });
                    } else {
                        highScoreDisplay.style.opacity = 1;
                        setTimeout(showButtons, 800);
                    }
                    if (newBestAudio) newBestAudio.play().catch(() => { });
                } else {
                    setTimeout(showButtons, 350);
                }
            } else {
                setTimeout(showButtons, 350);
            }
        } catch (err) {
            console.error("Lỗi xử lý kết quả Game Over:", err);
            setTimeout(showButtons, 350);
        }
    };

    // Chạy điểm số mượt mà với Anime.js (easeOutExpo, tự căn frame tối ưu không lag)
    if (hasAnime && score > 0) {
        const scoreCounterObj = { val: 0 };
        let lastSoundTick = -1;
        const maxTicks = 25;
        const scoreDuration = Math.min(1400, Math.max(500, score * 25));

        anime({
            targets: scoreCounterObj,
            val: score,
            round: 1,
            duration: scoreDuration,
            delay: 220,
            easing: 'easeOutExpo',
            update: function (anim) {
                const currentVal = Math.round(scoreCounterObj.val);
                finalScoreEl.textContent = formatScoreDisplay(currentVal);
                updateFinalScoreStyle(currentVal, score);

                const progress = anim.progress / 100;
                const tickCount = Math.min(score, maxTicks);
                if (tickCount > 0) {
                    const currentTickIndex = Math.floor(progress * (tickCount - 1));
                    if (currentTickIndex > lastSoundTick) {
                        if (scoreTickAudio) {
                            scoreTickAudio.currentTime = 0;
                            scoreTickAudio.play().catch(() => { });
                        }
                        lastSoundTick = currentTickIndex;
                    }
                }
            },
            complete: onScoreFinished
        });
    } else {
        finalScoreEl.textContent = formatScoreDisplay(score);
        updateFinalScoreStyle(score, score);
        onScoreFinished();
    }

    autoplayBackBtn.style.display = 'none';
    tapToPlayOverlay.style.display = 'none';
}

// --- RESET SCENE ---
function resetGameScene() {
    if (rhythmModeUI) {
        rhythmModeUI.destroy();
        rhythmModeUI = null;
    }
    window.rhythmScoreMode = null;
    const rhythmDetails = document.getElementById('rhythm-result-details');
    if (rhythmDetails) rhythmDetails.classList.add('hidden');
    releaseGameplayPointerLock();
    gameStarted = false;
    isPlaying = false;
    isPaused = false;
    window.isPlaying = false;
    window.isPaused = false;
    window.gameStarted = false;
    _lastRecycleCallCamZ = NaN;
    _japanBgSettled = false;
    _lastJapanTileHex = -1;

    if (countdownInterval) {
        clearInterval(countdownInterval);
        countdownInterval = null;
    }

    score = 0;
    currentBeatHits = [];
    window.currentBeatHits = currentBeatHits;
    lastDisplayedScore = -1;      // BUG FIX: reset để score display không mang giá trị cũ sang lần chơi mới
    lastDisplayedPerfectHUD = -1; // BUG FIX: tương tự cho perfect streak HUD
    comboCount = 0;
    gameSpeed = 1.0;
    nonPerfectStreak = 0;
    currentTileScale = 1.0;
    currentTileIndex = 0;
    totalTilesJumped = 0;
    _lastSafeSnapshot.lastSafeTileX = 0;
    _lastSafeSnapshot.lastSafeBeatIndex = 0;
    _lastSafeSnapshot.audioCurrentTime = 0;
    _lastSafeSnapshot.tileIndex = 0;
    _lastSafeSnapshot.tileZ = 0;
    window.reviveStraightCount = 0;
    window._reviveStartOffset = 0;
    if (window.LastChanceExtension && typeof window.LastChanceExtension.resetRun === 'function') {
        window.LastChanceExtension.resetRun();
    }
    lastTileZ = 0;
    accumulatedSongTime = 0;
    ballTargetX = 0;
    currentBeatIndex = 0;
    isEndlessMode = false;
    endlessBufferCount = 0;
    roundCount = 0;
    activeRoundCount = 0;
    activeEndlessMode = false;
    blocksSinceLastRound = 0;
    scoreEl.textContent = "0";
    if (window.AsianModeManager && window.AsianModeManager.isEnabled) {
        scoreEl.classList.remove('text-cyan-400', 'neon-glow-cyan', 'text-orange-500', 'neon-glow-orange', 'text-green-400', 'neon-glow-green', 'text-yellow-400', 'neon-glow-yellow');
        scoreEl.classList.add('text-red-500', 'neon-glow-red');
    } else if (window.HardModeManager && window.HardModeManager.isEnabled) {
        scoreEl.classList.remove('text-cyan-400', 'neon-glow-cyan', 'text-green-400', 'neon-glow-green', 'text-yellow-400', 'neon-glow-yellow', 'text-red-500', 'neon-glow-red');
        scoreEl.classList.add('text-orange-500', 'neon-glow-orange');
    } else if (window.EasyModeManager && window.EasyModeManager.isEnabled) {
        scoreEl.classList.remove('text-cyan-400', 'neon-glow-cyan', 'text-orange-500', 'neon-glow-orange', 'text-yellow-400', 'neon-glow-yellow', 'text-red-500', 'neon-glow-red');
        scoreEl.classList.add('text-green-400', 'neon-glow-green');
    } else {
        scoreEl.classList.remove('text-orange-500', 'neon-glow-orange', 'text-green-400', 'neon-glow-green', 'text-yellow-400', 'neon-glow-yellow', 'text-red-500', 'neon-glow-red');
        scoreEl.classList.add('text-cyan-400', 'neon-glow-cyan');
    }
    clearPerfectComboUI();
    if (perfectStreakHud) perfectStreakHud.innerText = "0";
    speedEl.innerText = `${t('speed')} 1.00x`;
    lastDisplayedSpeedText = `${t('speed')} 1.00x`;
    autoplayBackBtn.style.display = 'none';
    tapToPlayOverlay.style.display = 'none';

    const centerHud = document.getElementById('center-hud');
    if (centerHud) centerHud.style.display = (isPlaying || gameStarted) ? 'flex' : 'none';
    const topLeftHud = document.getElementById('top-left-hud');
    if (topLeftHud) topLeftHud.style.display = (isPlaying || gameStarted) ? 'flex' : 'none';

    if (typeof stopGameOverMusic === 'function') {
        stopGameOverMusic();
    }
    if (window.AsianGameOverFireManager) window.AsianGameOverFireManager.stop();
    if (window.RageGameOverFireManager) window.RageGameOverFireManager.stop();
    if (window.EasyGameOverCloverManager) window.EasyGameOverCloverManager.stop();
    if (window.DefaultGameOverParticleManager) window.DefaultGameOverParticleManager.stop();

    let tileIdx = tiles.length;
    while (tileIdx--) {
        pushTileToPool(tiles[tileIdx]);
    }
    tiles = [];

    let exTileIdx = exitingTiles.length;
    while (exTileIdx--) {
        pushTileToPool(exitingTiles[exTileIdx]);
    }
    exitingTiles = [];

    if (typeof window.FakeBlocksManager !== 'undefined') {
        window.FakeBlocksManager.reset();
    }

    if (typeof window.MovingBlocksManager !== 'undefined') {
        window.MovingBlocksManager.reset();
    }

    cleanUpOldObjects();

    if (camera) {
        camera.position.set(0, 6.8, 13.2);
        camera.lookAt(0, 1.6, -6.8);
    }

    if (typeof resetEnvironmentPositions === 'function') {
        resetEnvironmentPositions();
    }

    // Dọn dẹp các đường sáng chạy trên biên (đưa vào pool)
    let bpIdx = boundaryPulses.length;
    while (bpIdx--) {
        scene.remove(boundaryPulses[bpIdx].mesh);
        boundaryPulsePool.push(boundaryPulses[bpIdx].mesh);
    }
    boundaryPulses = [];

    ball.position.set(0, minFloor, 0);
    ball.scale.set(1, 1, 1);

    spawnTile(true);
    const initialSpawnLimit = Math.min(typeof blocksAheadLimit !== 'undefined' ? blocksAheadLimit : 8, 10);
    while (tiles.length < initialSpawnLimit) {
        const spawned = spawnTile(false);
        if (spawned === false) break;
    }

    if (tiles[0] && tiles[0].userData.centerMesh) {
        tiles[0].userData.centerMesh.visible = true;
        if (tiles[0].userData.centerMesh.material) tiles[0].userData.centerMesh.material.opacity = 1.0;
        tiles[0].userData.centerMeshFade = true;
        if (tiles[0].userData.isVortexTile) {
            const startColor = (typeof dynamicColorsEnabled !== 'undefined' && dynamicColorsEnabled && typeof currentFrameHex !== 'undefined') ? currentFrameHex : (tiles[0].userData.themeColor || 0xffaa00);
            if (typeof triggerShockwave === 'function') {
                triggerShockwave(tiles[0], startColor, 1.0, currentTileScale, 0);
            } else if (window.GameEffectsManager && typeof window.GameEffectsManager.triggerShockwave === 'function') {
                window.GameEffectsManager.triggerShockwave(tiles[0], startColor, 1.0, currentTileScale, 0);
            }
        }
    }

    jumpElapsedTime = 0;
    isFalling = false;
    isRescuing = false;
    rescueTargetTile = null;
    isFailTransition = false;
    if (typeof isHoldExitTransition !== 'undefined') isHoldExitTransition = false;
    if (camera) {
        const aspect = window.innerWidth / window.innerHeight;
        camera.fov = aspect < 1 ? 75 : 60;
        camera.updateProjectionMatrix();
    }
    isDashing = false;
    window.isDashing = false;
    dashTargetTile = null;
    window.dashTargetTile = null;
    dashStartCenterHit = false;
    dashStartTime = 0;
    dashEndTime = 0;
    window.dashStartTime = 0;
    window.dashEndTime = 0;

    if (tiles[0] && tiles[0].userData && tiles[0].userData.isDashTile) {
        isDashing = true;
        window.isDashing = true;
        dashTargetTile = tiles[0];
        window.dashTargetTile = tiles[0];
        beginDashScoring(tiles[0], true);
        dashStartTime = tiles[0].userData.dashStartTime || 0;
        dashEndTime = tiles[0].userData.dashEndTime || 0;
        window.dashStartTime = dashStartTime;
        window.dashEndTime = dashEndTime;
        dashStartCenterHit = true;
        ball.position.set(0, minFloor, 0);
        jumpStartRawZ = 0;
    } else {
        jumpStartRawZ = tiles[0] ? tiles[0].position.z : 0;
        calculateNextParabola(0);
    }
    updateBackgroundStyle();

    stopVictoryCompleteAudioEffect();
    resetFailAudioEffect({ zeroGain: true, restorePitchFlag: true, restoreVolume: true });
    if (audio) {
        audio.pause();
        audio.loop = false;
        audio.currentTime = 0;
        audio.playbackRate = 1.0;
        audio.preservesPitch = typeof preservePitchEnabled !== 'undefined' ? preservePitchEnabled : false;
        audio.mozPreservesPitch = typeof preservePitchEnabled !== 'undefined' ? preservePitchEnabled : false;
        audio.webkitPreservesPitch = typeof preservePitchEnabled !== 'undefined' ? preservePitchEnabled : false;
    }

    if (gainNode) {
        gainNode.gain.value = (typeof isGameMuted !== 'undefined' && isGameMuted) ? 0 : gameVolume;
    }

    gameStarted = false;

    if (renderer && scene && camera) {
        if (window.AntiAliasingManager && typeof window.AntiAliasingManager.render === 'function') {
            window.AntiAliasingManager.render(renderer, scene, camera);
        } else {
            renderer.render(scene, camera);
        }
    }

    clock.getDelta();
}

function waitIntroFrames(count = 1) {
    return new Promise(resolve => {
        let remaining = Math.max(1, count | 0);
        const step = () => {
            if (--remaining <= 0) resolve();
            else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    });
}

// --- INTRO & GAME FLOW ---
// Đảm bảo browser commit trạng thái opacity: 0 sau khi bỏ .hidden trước khi chuyển sang opacity: 1 (tránh bị snap thẳng)
function fadeInIntroElement(el) {
    if (!el) return;
    const isAnimOn = (typeof window.UIAnimator !== 'undefined' && typeof window.UIAnimator.isEnabled === 'function')
        ? window.UIAnimator.isEnabled()
        : (typeof uiAnimationsEnabled === 'undefined' || !!uiAnimationsEnabled);

    el.classList.remove('opacity-100');
    el.classList.add('opacity-0');
    el.classList.remove('hidden');

    if (!isAnimOn) {
        el.classList.remove('opacity-0');
        el.classList.add('opacity-100');
        return;
    }

    // Ép reflow để trình duyệt ghi nhận opacity: 0 ở frame hiện tại rồi mới fade-in ở frame kế tiếp
    void el.offsetWidth;
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            el.classList.remove('opacity-0');
            el.classList.add('opacity-100');
        });
    });
}

// Helper to show a fading splash slide (auto-fades out after duration)
function showIntroSlide(slideId, duration = 2000) {
    return new Promise(resolve => {
        const slide = document.getElementById(slideId);
        if (!slide) {
            resolve();
            return;
        }

        // Chỉ clone lại SVG nếu slide được phát lại lần 2+ (lần đầu dùng ngay bản đã preload để không rớt frame đầu)
        const img = slide.querySelector('img');
        if (img) {
            if (img.dataset.introPlayed === '1') {
                const rawSrc = img.getAttribute('src');
                if (rawSrc) {
                    const clonedImg = img.cloneNode(true);
                    img.parentNode.replaceChild(clonedImg, img);
                }
            } else {
                img.dataset.introPlayed = '1';
            }
        }

        fadeInIntroElement(slide);

        setTimeout(() => {
            slide.classList.remove('opacity-100');
            slide.classList.add('opacity-0');
            setTimeout(() => {
                slide.classList.add('hidden');
                resolve();
            }, 700);
        }, duration);
    });
}

// Helper to show the disclaimer slide (waits 3s, then click anywhere to continue)
function showIntroDisclaimer(slideId) {
    return new Promise(resolve => {
        if (typeof applyTranslations === 'function') {
            applyTranslations();
        }
        const slide = document.getElementById(slideId);
        if (!slide) {
            resolve();
            return;
        }
        fadeInIntroElement(slide);

        // Hide tap text initially
        const tapText = document.getElementById('disclaimer-tap-text');
        if (tapText) {
            tapText.classList.remove('opacity-100');
            tapText.classList.add('opacity-0');
        }

        setTimeout(() => {
            // After 3 seconds, show tap text and make slide clickable
            if (tapText) {
                tapText.classList.remove('opacity-0');
                tapText.classList.add('opacity-100');
                tapText.classList.add('animate-pulse');
            }
            slide.style.cursor = 'pointer';

            const handleProceed = () => {
                slide.removeEventListener('click', handleProceed);
                slide.classList.remove('opacity-100');
                slide.classList.add('opacity-0');
                setTimeout(() => {
                    slide.classList.add('hidden');
                    slide.style.cursor = 'default';
                    resolve();
                }, 700);
            };

            slide.addEventListener('click', handleProceed);
        }, 3000);
    });
}

// --- INTRO & GAME FLOW ---
async function handleIntro() {
    // 1. Show animated brand logo (Slide 1: đợi hoàn thành trọn vẹn animation in -> hold -> animation out xoá ngược)
    await showIntroSlide('intro-slide-logos', 11150);

    // 3. Show disclaimer (Slide 3)
    await showIntroDisclaimer('intro-slide-disclaimer');

    // 4. Show loading screen (Slide 4)
    const loadingSlide = document.getElementById('intro-slide-loading');
    if (loadingSlide) {
        fadeInIntroElement(loadingSlide);
    }

    // 5. Wait for background resource init (if not yet completed)
    if (window.bgInitPromise) {
        await window.bgInitPromise;
    }

    // 6. Now load the default beatmap
    if (typeof ensureSongLoaded === 'function') {
        await ensureSongLoaded(selectedSongIndex);
    }

    let bootBeats = activePlaylist[selectedSongIndex].beats;
    if (!Array.isArray(bootBeats) || bootBeats.length === 0) {
        console.warn('[bootGame] Beats không hợp lệ cho bài', selectedSongIndex, '- dùng fallback an toàn.');
        bootBeats = [0, 1, 2, 3];
        activePlaylist[selectedSongIndex].beats = bootBeats;
    }
    if (window.BeatmapFormat && typeof window.BeatmapFormat.expandBeatmapForRuntime === 'function') {
        const expandedBoot = window.BeatmapFormat.expandBeatmapForRuntime(bootBeats);
        beatmapBeats = expandedBoot.beats.length > 0 ? expandedBoot.beats : [0, 1, 2, 3];
        beatmapGroupIds = expandedBoot.groupIds;
    } else {
        beatmapBeats = bootBeats;
        beatmapGroupIds = [];
    }
    const lastBeatVal = beatmapBeats[beatmapBeats.length - 1];
    BEATMAP_TOTAL_TIME = (window.BeatmapFormat && typeof window.BeatmapFormat.getBeatEndTime === 'function')
        ? (window.BeatmapFormat.getBeatEndTime(lastBeatVal) || 10)
        : ((Array.isArray(lastBeatVal) ? (lastBeatVal.length >= 2 ? lastBeatVal[1] : lastBeatVal[0]) : lastBeatVal) || 10);

    if (typeof playlistRenderStartIndex !== 'undefined') {
        playlistRenderStartIndex = 0;
    }
    if (typeof renderSongList === 'function') {
        renderSongList(null);
    }

    if (window.MusicPlayer && playlist.length > 0) {
        window.MusicPlayer.currentIndex = selectedSongIndex;
        const song = playlist[selectedSongIndex];
        if (window.MusicPlayer.uiTitle) {
            window.MusicPlayer.uiTitle.innerText = song.name || song.title || "Unknown Track";
            if (typeof window.applyMarquee === 'function') {
                window.applyMarquee(window.MusicPlayer.uiTitle);
            }
        }
        if (window.MusicPlayer.uiGenre) window.MusicPlayer.uiGenre.innerText = song.artist || "Unknown Artist";
    }

    if (!menuAudio) initAudio();

    // Set initial camera far position for the intro animation
    if (typeof camera !== 'undefined' && camera) {
        camera.position.set(0, 21, 34.5);
        camera.lookAt(0, 0, 0);
    }

    await changeSong(selectedSongIndex, false);
    animate();
    let progress = 0;
    const simulateLoad = setInterval(() => {
        // Luôn cho phép thanh tải tiếp tục lên 100% để tránh lỗi kẹt trên PC 
        progress += Math.random() * 8 + 2;

        if (progress >= 100) {
            progress = 100;
            clearInterval(simulateLoad);
            doStartGameTransition(); // Tự động vào luôn do đã click ở disclaimer
        }

        introProgressBar.style.width = progress + '%';
        loadPercentText.innerText = Math.floor(progress) + '%';
    }, 100);

    function doStartGameTransition() {
        // Đánh dấu intro đã hoàn thành, gỡ cờ tối ưu Intro và cho phép các cơ chế âm thanh & 3D hoạt động bình thường
        window.introCompleted = true;
        if (document.body) {
            document.body.classList.remove('ui2-intro-active');
        }

        // KIỂM TRA OFFLINE MÀ CHƯA CÓ NHẠC
        if (!navigator.onLine && (!audio || !audio.src || audio.src === window.location.href)) {
            if (typeof showCyberModal === 'function') {
                showCyberModal({
                    title: typeof t === 'function' ? t('offline_title') : "OFFLINE",
                    message: typeof t === 'function' ? t('offline_msg') : "Bạn đang ngoại tuyến! Hãy kiểm tra kết nối mạng.",
                    type: 'alert'
                });
            }
            return;
        }

        if (audioCtx) audioCtx.resume();

        if (menuAudio) {
            menuAudio.play().catch(e => console.log("Cần click để phát nhạc"));
        }

        // 1. Ẩn nút START ngay lập tức
        startGameBtn.style.display = 'none';

        // Ẩn Menu chính đi để chuẩn bị lộ cảnh 3D trống không
        if (typeof startScreen !== 'undefined' && startScreen) {
            startScreen.style.display = 'none';
            startScreen.style.opacity = 0;
            if (typeof startScreenWindow !== 'undefined' && startScreenWindow) {
                startScreenWindow.style.transform = '';
            }
        }

        if (typeof uiAnimationsEnabled !== 'undefined' && uiAnimationsEnabled && typeof anime !== 'undefined') {
            // --- HOẠT CẢNH START GAME MỚI ---

            // 2. Mờ dần và ẩn màn hình Intro (Logo)
            anime({
                targets: introOverlay,
                opacity: 0,
                duration: 800,
                easing: 'easeInOutQuad',
                complete: () => {
                    introOverlay.style.display = 'none';

                    // 3. Xong logo thì camera mới bay về lại gần
                    if (typeof camera !== 'undefined' && camera) {
                        anime({
                            targets: camera.position,
                            y: 6.8,
                            z: 13.2,
                            duration: 1500,
                            easing: 'easeInOutCubic',
                            complete: () => {
                                // 4. Camera về xong mới hiện Menu chính lên
                                if (typeof startScreen !== 'undefined' && startScreen) {
                                    startScreen.style.display = 'flex';
                                    if (typeof startScreenWindow !== 'undefined' && startScreenWindow) {
                                        startScreenWindow.style.transform = '';
                                    }
                                    anime({
                                        targets: startScreen,
                                        opacity: 1,
                                        duration: 500,
                                        easing: 'easeOutQuint',
                                        complete: () => {
                                            if (typeof startScreenWindow !== 'undefined' && startScreenWindow) {
                                                startScreenWindow.style.transform = '';
                                            }
                                        }
                                    });
                                }
                            }
                        });
                    }
                }
            });

            // Gỡ bỏ hiệu ứng Lowpass cho nhạc nền mượt hơn
            if (typeof audioCtx !== 'undefined' && audioCtx && typeof menuFilterNode !== 'undefined' && menuFilterNode) {
                const now = audioCtx.currentTime;
                menuFilterNode.frequency.cancelScheduledValues(now);
                menuFilterNode.frequency.setValueAtTime(menuFilterNode.frequency.value, now);
                menuFilterNode.frequency.exponentialRampToValueAtTime(22050, now + 2.5); // Kéo dài ra cho khớp thời gian animation mới
            }

        } else {
            // Fallback nếu animation bị tắt
            if (typeof camera !== 'undefined' && camera) {
                camera.position.set(0, 6.8, 13.2);
            }
            introOverlay.style.opacity = 0;
            introOverlay.style.display = 'none';
            if (typeof startScreen !== 'undefined' && startScreen) {
                startScreen.style.display = 'flex';
                startScreen.style.opacity = 1;
                if (typeof startScreenWindow !== 'undefined' && startScreenWindow) {
                    startScreenWindow.style.transform = '';
                }
            }
        }
    }

    startGameBtn.addEventListener('click', doStartGameTransition);
}

let rhythmModeUI = null;

function createRhythmModeSession(selectedMode) {
    const mode = selectedMode === 'piano' ? 'mania' : 'beat_shooter';
    return new window.RhythmSession.RhythmSession({
        mode,
        difficulty: getScoreMode(),
        beats: beatmapBeats,
        hpFactory: (gameMode, difficulty, times) => new window.HpDrain.HpDrain(gameMode, difficulty, times),
        scoreManagement: window.ScoreManagement
    });
}

function startRhythmMode(selectedMode, session) {
    window.rhythmScoreMode = selectedMode;
    score = 0;
    comboCount = 0;
    nonPerfectStreak = 0;
    currentTileScale = 1;
    currentBeatHits = session.hits;
    window.currentBeatHits = currentBeatHits;
    clearDashState();
    clearPerfectComboUI();
    let baseTileIndex = 0;
    const suffixMin = new Array(session.notes.length + 1);
    suffixMin[session.notes.length] = beatmapBeats.length;
    for (let i = session.notes.length - 1; i >= 0; i--) {
        suffixMin[i] = Math.min(session.notes[i].beatIndex, suffixMin[i + 1]);
    }

    function getTarget(note) {
        while (note.beatIndex >= baseTileIndex + tiles.length) {
            if (spawnTile(false) === false) throw new Error('Unable to spawn shooter beat');
        }
        const tile = tiles[note.beatIndex - baseTileIndex];
        if (!tile) throw new Error('Shooter beat is no longer available');
        const data = tile.userData;
        const x = note.kind === 'dash_end' ? data.exitX : data.startX;
        return { x, maxOffset: tileWidth * (data.scale || 1) / 2 + ballRadius * 1.25 };
    }

    let lastEvent = 0;
    const details = document.getElementById('rhythm-result-details');
    rhythmModeUI = window.RhythmModeUI.create({
        session,
        audio,
        isPlaying: () => isPlaying,
        getPlayerX: () => Math.max(-6.75, Math.min(6.75, ballTargetX)),
        getTarget,
        onChange: state => {
            score = state.score;
            comboCount = state.combo;
            nonPerfectStreak = state.nonPerfectStreak;
            currentTileScale = state.tileScale;
            scoreEl.textContent = formatScoreDisplay(score);
            if (state.eventCount !== lastEvent) {
                lastEvent = state.eventCount;
                if (comboCount > 0) triggerPerfectComboUI(comboCount);
                else clearPerfectComboUI();
            }
            if (selectedMode === 'shooter') {
                const keepFrom = suffixMin[state.nextPendingIndex];
                while (baseTileIndex < keepFrom && tiles.length > 1) {
                    pushTileToPool(tiles.shift());
                    baseTileIndex++;
                }
            }
        },
        onFinish: (completed, state) => {
            const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : BEATMAP_TOTAL_TIME;
            const endTime = state.hp.deathTime === null ? audio.currentTime : state.hp.deathTime;
            const progress = completed ? 100 : Math.min(100, Math.max(0, Math.floor(endTime / duration * 100)));
            if (details) {
                const title = selectedMode === 'piano' ? 'Beat Piano' : 'Beat Shooter';
                const reason = completed ? t('normal_mode_completed') : t('rhythm_hp_depleted');
                details.textContent = `${reason} · ${title} · ${getScoreMode().toUpperCase()} · ${progress}% · HP ${Math.ceil(state.hp.hp)} · ${t('rhythm_min_hp')} ${Math.ceil(state.hp.lowestHp)} · ${t('rhythm_max_miss_streak')} ${state.hp.maxMissStreak}`;
                details.classList.remove('hidden');
            }
            rhythmModeUI.destroy();
            rhythmModeUI = null;
            if (completed) gameVictory();
            else gameOver();
        }
    });
}

function startGame() {
    const selectedMode = document.querySelector('input[name="game_mode"]:checked')?.value || 'hopper';
    let rhythmSession = null;
    if (selectedMode !== 'hopper') {
        if (window.chosenPlayMode !== 'normal' || (typeof isAnyHelperModeActive === 'function' && isAnyHelperModeActive())) {
            returnToMenu();
            showCyberModal({ title: 'Beat Piano / Beat Shooter', message: t('rhythm_normal_only'), type: 'alert' });
            return;
        }
        try {
            rhythmSession = createRhythmModeSession(selectedMode);
        } catch (error) {
            console.error('[Rhythm mode] Invalid beatmap:', error);
            showCyberModal({ title: 'Beatmap', message: error.message, type: 'alert' });
            showTapToOverlay('start');
            return;
        }
    }
    stopVictoryCompleteAudioEffect();
    if (typeof selectedSongIndex !== 'undefined' && selectedSongIndex !== null) {
        getBestScore(selectedSongIndex).catch(() => { });
    }

    if (!audio) {
        initAudio();
    }

    if (menuAudio) menuAudio.pause();
    if (typeof window.MusicPlayer !== 'undefined' && window.MusicPlayer.isPlaying) window.MusicPlayer.stop();

    audio.currentTime = 0;
    audio.loop = false;
    audio.playbackRate = Math.min(3.0, gameSpeed);
    audio.preservesPitch = typeof preservePitchEnabled !== 'undefined' ? preservePitchEnabled : false;
    audio.mozPreservesPitch = typeof preservePitchEnabled !== 'undefined' ? preservePitchEnabled : false;
    audio.webkitPreservesPitch = typeof preservePitchEnabled !== 'undefined' ? preservePitchEnabled : false;

    resetFailAudioEffect({ restorePitchFlag: true, restoreVolume: true });
    if (gainNode && !audioCtx) {
        gainNode.gain.value = typeof isGameMuted !== 'undefined' && isGameMuted ? 0 : gameVolume;
    }

    clock.getDelta();
    setupGameStates();
    if (rhythmSession) {
        try {
            startRhythmMode(selectedMode, rhythmSession);
        } catch (error) {
            console.error('[Rhythm mode] Unable to start:', error);
            returnToMenu();
            showCyberModal({ title: 'Beat Piano / Beat Shooter', message: error.message, type: 'alert' });
            return;
        }
    }

    if (audioCtx && !useAudioContextFallback && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => { });
    }
    if (audio) {
        let playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch((e) => console.warn('[Audio] Start play error:', e));
        }
    }
}

function initInGamePauseBtn() {
    const btn = document.getElementById('ingame-pause-btn');
    if (!btn || btn._hasPauseListener) return;
    btn._hasPauseListener = true;

    const stopEvt = (e) => {
        e.stopPropagation();
    };
    ['touchstart', 'touchend', 'mousedown', 'pointerdown'].forEach(evt => btn.addEventListener(evt, stopEvt));

    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (typeof pauseGame === 'function') {
            pauseGame();
        } else if (typeof window.pauseGame === 'function') {
            window.pauseGame();
        }
    });
}

function setupGameStates() {
    const centerHud = document.getElementById('center-hud');
    if (centerHud) centerHud.style.display = 'flex';
    const topLeftHud = document.getElementById('top-left-hud');
    if (topLeftHud) topLeftHud.style.display = 'flex';

    initInGamePauseBtn();
    const ingamePauseBtn = document.getElementById('ingame-pause-btn');
    const isAuto = (typeof isAutoplay !== 'undefined' && isAutoplay) || (typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay);
    if (ingamePauseBtn) {
        ingamePauseBtn.style.display = isAuto ? 'none' : 'flex';
    }

    if (window.AdaptivePerformanceManager) {
        window.AdaptivePerformanceManager.reset();
    }
    if (window.FPSGraphManager && typeof window.FPSGraphManager.reset === 'function') {
        window.FPSGraphManager.reset();
    }
    if (typeof initPulseStyleForBeatmap === 'function') {
        initPulseStyleForBeatmap();
    }
    if (typeof initBoundaryParticleStyleForBeatmap === 'function') {
        initBoundaryParticleStyleForBeatmap();
    }
    jumpElapsedTime = 0;
    isFalling = false;
    isRescuing = false;
    rescueTargetTile = null;
    isFailTransition = false;
    isVictoryTransition = false;
    victoryTimeElapsed = 0;
    ballVictoryVelocityY = 0;
    victoryCameraDecay = 1.0;
    camVelX = 0; camVelY = 0; camVelZ = 0;
    currentTileIndex = 0;
    totalTilesJumped = 0;
    _lastSafeSnapshot.lastSafeTileX = 0;
    _lastSafeSnapshot.lastSafeBeatIndex = 0;
    _lastSafeSnapshot.audioCurrentTime = 0;
    _lastSafeSnapshot.tileIndex = 0;
    _lastSafeSnapshot.tileZ = 0;
    window.reviveStraightCount = 0;
    window._reviveStartOffset = 0;
    if (window.LastChanceExtension && typeof window.LastChanceExtension.resetRun === 'function') {
        window.LastChanceExtension.resetRun();
    }
    comboCount = 0;

    if (audio) {
        audio.volume = 1.0;
    }

    if (window.chosenPlayMode === 'endless') {
        isEndlessMode = true;
        activeEndlessMode = true;
        roundCount = 1;
        activeRoundCount = 1;
    } else {
        isEndlessMode = false;
        activeEndlessMode = false;
        roundCount = 0;
        activeRoundCount = 0;
    }

    if (camera) {
        const aspect = window.innerWidth / window.innerHeight;
        camera.fov = aspect < 1 ? 75 : 60;
        camera.updateProjectionMatrix();
    }

    if (window.DashBlocksManager && typeof window.DashBlocksManager.prewarmSongDashGeometries === 'function' && Array.isArray(beatmapBeats)) {
        window.DashBlocksManager.prewarmSongDashGeometries(
            beatmapBeats,
            typeof tileWidth !== 'undefined' ? tileWidth : 4.3,
            typeof tileLength !== 'undefined' ? tileLength : 4.3,
            typeof currentGraphicsQuality !== 'undefined' ? currentGraphicsQuality : 'fhd',
            typeof tileDetailScale !== 'undefined' ? tileDetailScale : 1.0,
            typeof baseBallVelocityZ !== 'undefined' ? baseBallVelocityZ : 40.0
        );
    }

    isDashing = false;
    window.isDashing = false;
    dashTargetTile = null;
    window.dashTargetTile = null;
    dashStartCenterHit = false;
    dashStartTime = 0;
    dashEndTime = 0;
    window.dashStartTime = 0;
    window.dashEndTime = 0;

    if (tiles[0] && tiles[0].userData && tiles[0].userData.isDashTile) {
        // Intro Dash: Start dashing immediately at Z = 0
        isDashing = true;
        window.isDashing = true;
        dashTargetTile = tiles[0];
        window.dashTargetTile = tiles[0];
        beginDashScoring(tiles[0], true);
        dashStartTime = tiles[0].userData.dashStartTime || 0;
        dashEndTime = tiles[0].userData.dashEndTime || 0;
        window.dashStartTime = dashStartTime;
        window.dashEndTime = dashEndTime;
        dashStartCenterHit = true;
        ball.position.set(0, minFloor, 0);
        jumpStartRawZ = 0;
        if (typeof triggerShockwave === 'function') {
            const introDashColor = (typeof dynamicColorsEnabled !== 'undefined' && dynamicColorsEnabled && typeof currentFrameHex !== 'undefined')
                ? currentFrameHex
                : (tiles[0].userData.themeColor || 0xffaa00);
            triggerShockwave(tiles[0], introDashColor, 1.0, currentTileScale, 0);
        }
    } else {
        jumpStartRawZ = tiles[0] ? tiles[0].position.z : 0;
        calculateNextParabola(0);
    }
    if (tiles[0]) {
        dimLandedTile(tiles[0]);
    }

    accumulatedSongTime = 0;
    gameStarted = true;
    isPlaying = true;
    isPaused = false;
    window.isPlaying = true;
    window.isPaused = false;
    window.gameStarted = true;
    try {
        window.history.pushState({ inGamePlaySession: true }, document.title, window.location.href);
    } catch (e) {}
    clock.getDelta();
    clock.getDelta();

    const now = performance.now();
    lastFrameTime = now;
    fpsLastTime = now;
    fpsFrameCount = 0;
    _lastRenderRafTime = 0;
    _smoothedFrameDelta = 0;
    _smoothedAudioDrift = 0;
    _lastIdleMenuRenderTime = 0;
}

function returnToMenu() {
    releaseGameplayPointerLock();
    const centerHud = document.getElementById('center-hud');
    if (centerHud) centerHud.style.display = 'none';
    const topLeftHud = document.getElementById('top-left-hud');
    if (topLeftHud) topLeftHud.style.display = 'none';
    const ingamePauseBtn = document.getElementById('ingame-pause-btn');
    if (ingamePauseBtn) ingamePauseBtn.style.display = 'none';

    if (window.RageGameOverFireManager) {
        window.RageGameOverFireManager.stop();
    }
    isPlaying = false;
    isPaused = false;
    window.isPlaying = false;
    window.isPaused = false;
    window.gameStarted = false;
    _lastRecycleCallCamZ = NaN;
    _japanBgSettled = false;
    _lastJapanTileHex = -1;
    if (typeof autoFullscreenEnabled !== 'undefined' && autoFullscreenEnabled && window.enteredByAutoFullscreen) {
        triggerExitFullscreen();
        window.enteredByAutoFullscreen = false;
    }
    if (typeof anime !== 'undefined' && (typeof uiAnimationsEnabled === 'undefined' || uiAnimationsEnabled)) {
        if (typeof anime.remove === 'function') {
            anime.remove([gameoverScreen, gameoverScreenWindow, startScreen, startScreenWindow]);
        }
        anime({
            targets: gameoverScreen,
            opacity: 0,
            duration: 250,
            easing: 'easeInOutQuad',
            complete: () => {
                gameoverScreen.style.display = 'none';
                if (gameoverScreenWindow) gameoverScreenWindow.style.transform = '';
            }
        });
        if (gameoverScreenWindow) {
            gameoverScreenWindow.style.transform = '';
        }
        startScreen.style.opacity = 0;
        startScreen.style.display = 'flex';
        if (startScreenWindow) startScreenWindow.style.transform = '';
        anime({
            targets: startScreen,
            opacity: 1,
            duration: 300,
            easing: 'easeOutQuad',
            complete: () => {
                if (startScreenWindow) startScreenWindow.style.transform = '';
            }
        });
    } else {
        gameoverScreen.style.opacity = 0;
        gameoverScreen.style.display = 'none';
        if (gameoverScreenWindow) gameoverScreenWindow.style.transform = '';
        startScreen.style.display = 'flex';
        startScreen.style.opacity = 1;
        if (startScreenWindow) startScreenWindow.style.transform = '';
    }

    stopVictoryCompleteAudioEffect();
    resetFailAudioEffect({ zeroGain: true, restorePitchFlag: true, restoreVolume: true });
    if (audio) {
        audio.loop = false;
        if (typeof audio.pause === 'function') audio.pause();
    }

    const finalizeReturn = () => {
        changeSong(selectedSongIndex, false);
        resetGameScene();
    };

    if (typeof menuAudio !== 'undefined' && typeof activePlaylist !== 'undefined' && activePlaylist[selectedSongIndex]) {
        const lastUrl = activePlaylist[selectedSongIndex].url;
        if (typeof getCachedAudioUrl === 'function') {
            getCachedAudioUrl(lastUrl).then(url => {
                if (menuAudio.src !== url) {
                    menuAudio.src = url;
                    menuAudio.load();
                }
                finalizeReturn();
            });
        } else {
            if (menuAudio.src !== lastUrl) {
                menuAudio.src = lastUrl;
                menuAudio.load();
            }
            finalizeReturn();
        }
    } else {
        finalizeReturn();
    }
}

menuBtn.addEventListener('click', returnToMenu);

let globalHandleTap = null;
let globalOverlayTapTime = 0;

function showTapToOverlay(type = 'start') {
    if (globalHandleTap) {
        tapToPlayOverlay.removeEventListener('click', globalHandleTap);
        tapToPlayOverlay.removeEventListener('touchstart', globalHandleTap);
        globalHandleTap = null;
    }

    // Reset ngay bộ đếm frame và clock để transition mở overlay không bị gán nhầm là drop FPS
    const nowPerf = performance.now();
    lastFrameTime = nowPerf;
    fpsLastTime = nowPerf;
    fpsFrameCount = 0;

    tapToPlayOverlay.style.display = 'flex';
    countdownNumber.innerText = type === 'start' ? t('tap_play') : t('tap_resume');
    if (window.UIAnimator && typeof window.UIAnimator.staggerChildren === 'function') {
        window.UIAnimator.staggerChildren(tapToPlayOverlay, '#countdown-number, #tap-back-btn', {
            y: 12,
            step: 45,
            duration: 280,
            scaleFrom: 0.94
        });
    }

    // Detect if game volume is too low or muted
    const lowVolWarn = document.getElementById('low-volume-warning');
    if (lowVolWarn) {
        const isMuted = typeof isGameMuted !== 'undefined' && isGameMuted;
        const volLevel = typeof gameVolume !== 'undefined' ? gameVolume : 0.8;
        if (isMuted || volLevel < 0.2) {
            lowVolWarn.classList.remove('hidden');
            lowVolWarn.onclick = (e) => {
                e.stopPropagation(); // Prevent launching tap to play handleTap
                if (typeof window.restoreGameVolume === 'function') {
                    window.restoreGameVolume();
                }
            };
        } else {
            lowVolWarn.classList.add('hidden');
        }
    }

    const handleTap = (e) => {
        if (e && e.type === 'touchstart') {
            if (e.cancelable) e.preventDefault();
            if (e.touches && e.touches.length > 1) return;
        }

        if (Date.now() - globalOverlayTapTime < 350) return;
        globalOverlayTapTime = Date.now();

        const qsPanel = document.getElementById('tap-quick-settings-panel');
        if (qsPanel && qsPanel.closePanel && !qsPanel.classList.contains('translate-y-full')) {
            qsPanel.closePanel();
            return;
        }

        // KIỂM TRA OFFLINE MÀ CHƯA CÓ NHẠC
        if (!navigator.onLine && (!audio || !audio.src || audio.src === window.location.href)) {
            if (typeof showCyberModal === 'function') {
                showCyberModal({
                    title: typeof t === 'function' ? t('offline_title') : "OFFLINE",
                    message: typeof t === 'function' ? t('offline_msg') : "Bạn đang ngoại tuyến! Chỉ có thể phát các bài hát đã được lưu trong bộ nhớ đệm (Cache).",
                    type: 'alert'
                });
            }
            return;
        }

        if (!e || e.type === 'click' || e.type === 'mousedown' || e.type === 'pointerdown') {
            requestGameplayPointerLock();
        }

        tapToPlayOverlay.style.display = 'none';
        if (globalHandleTap) {
            tapToPlayOverlay.removeEventListener('click', globalHandleTap);
            tapToPlayOverlay.removeEventListener('touchstart', globalHandleTap);
            globalHandleTap = null;
        }
        if (typeof stopPregameMusic === 'function') stopPregameMusic();

        // Reset thời gian đo FPS tại thời điểm nhấp để bỏ qua hoàn toàn độ trễ sự kiện click
        const tapNow = performance.now();
        lastFrameTime = tapNow;
        fpsLastTime = tapNow;
        fpsFrameCount = 0;

        if (type === 'start') {
            startGame();
        } else {
            resumeGame();
        }
    };

    let tapBackBtn = document.getElementById('tap-back-btn');
    if (tapBackBtn) {
        if (!tapBackBtn._hasTapListener) {
            tapBackBtn._hasTapListener = true;
            const stopProp = (e) => e.stopPropagation();
            ['mousedown', 'touchstart', 'dblclick'].forEach(evt => tapBackBtn.addEventListener(evt, stopProp));

            tapBackBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                tapToPlayOverlay.style.display = 'none';
                if (globalHandleTap) {
                    tapToPlayOverlay.removeEventListener('click', globalHandleTap);
                    tapToPlayOverlay.removeEventListener('touchstart', globalHandleTap);
                    globalHandleTap = null;
                }
                if (typeof stopPregameMusic === 'function') stopPregameMusic();
                returnToMenu();
            });
        }
        tapBackBtn.style.display = type === 'start' ? 'flex' : 'none';
    }

    const relaxWarning = document.getElementById('relax-mode-warning');
    if (relaxWarning) {
        if (typeof relaxModeEnabled !== 'undefined' && relaxModeEnabled) {
            relaxWarning.classList.remove('hidden');
        } else {
            relaxWarning.classList.add('hidden');
        }
    }

    let miniCard = document.getElementById('tap-mini-music-card');
    if (!miniCard) {
        miniCard = document.createElement('div');
        miniCard.id = 'tap-mini-music-card';
        miniCard.className = "absolute top-12 left-1/2 -translate-x-1/2 flex flex-col items-center justify-center px-6 py-3 rounded-2xl border border-cyan-500/40 bg-[#030916]/95 shadow-[0_0_20px_rgba(34,211,238,0.22),inset_0_1px_0_rgba(251,191,36,0.16)] w-full max-w-[90vw] md:max-w-md pointer-events-none";
        tapToPlayOverlay.appendChild(miniCard);
    }

    const song = (activePlaylist && activePlaylist[selectedSongIndex]) ? activePlaylist[selectedSongIndex] : {};
    const songName = song.name || song.title || "Unknown Track";
    const songArtist = song.artist || "Unknown Artist";
    const songKey = `${song.id || ''}_${songName}_${songArtist}_${song.copyright_status || ''}_${song.warning_alert || ''}`;

    if (miniCard._lastSongKey !== songKey) {
        miniCard._lastSongKey = songKey;

        let copyrightColorClass = 'text-yellow-500';
        let copyrightBgClass = 'bg-yellow-900/30';
        let copyrightBorderClass = 'border-yellow-500/40';
        let copyrightHoverBgClass = 'hover:bg-yellow-800/50';
        let copyrightHoverTextClass = 'hover:text-yellow-400';
        let copyrightShadowClass = 'shadow-[0_0_10px_rgba(234,179,8,0.2)]';

        const hasVerified = song.verified === true || song.verified === 1 || song.verified === 'true';
        if (song.copyright_status || hasVerified) {
            const statusLower = (song.copyright_status || '').toLowerCase();
            if (hasVerified || statusLower === 'verified' || statusLower.includes('no copyright') || statusLower.includes('free') || statusLower.includes('safe') || statusLower.includes('không')) {
                copyrightColorClass = 'text-green-500';
                copyrightBgClass = 'bg-green-900/30';
                copyrightBorderClass = 'border-green-500/40';
                copyrightHoverBgClass = 'hover:bg-green-800/50';
                copyrightHoverTextClass = 'hover:text-green-400';
                copyrightShadowClass = 'shadow-[0_0_10px_rgba(34,197,94,0.2)]';
            } else if (statusLower.includes('copyright') || statusLower.includes('claimed')) {
                copyrightColorClass = 'text-red-500';
                copyrightBgClass = 'bg-red-900/30';
                copyrightBorderClass = 'border-red-500/40';
                copyrightHoverBgClass = 'hover:bg-red-800/50';
                copyrightHoverTextClass = 'hover:text-red-400';
                copyrightShadowClass = 'shadow-[0_0_10px_rgba(239,68,68,0.2)]';
            }
        }

        miniCard.innerHTML = `
            <div class="flex items-center gap-3 w-full">
                <div class="w-10 h-10 rounded-full bg-cyan-900/50 flex items-center justify-center border border-cyan-500/50 shrink-0">
                    <svg class="w-5 h-5 text-pink-400 animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"></path></svg>
                </div>
                <div class="flex flex-col items-start overflow-hidden flex-1 min-w-0">
                    <div class="text-cyan-300 font-orbitron font-bold text-sm overflow-hidden whitespace-nowrap w-full relative flex justify-start marquee-container" style="text-shadow: 0 0 8px rgba(34,211,238,0.6)">
                        <span class="marquee-text inline-block">${songName}</span>
                    </div>
                    <span class="text-gray-400 text-[10px] tracking-widest uppercase mt-0.5 truncate w-full">${songArtist}</span>
                </div>
            </div>
            ${song.copyright_status ? `
            <div id="copyright-check-btn" class="mt-3 w-full py-1.5 px-3 rounded-lg ${copyrightBgClass} border ${copyrightBorderClass} text-[10px] font-orbitron font-bold ${copyrightColorClass} ${copyrightHoverBgClass} ${copyrightHoverTextClass} transition-all flex justify-between items-center cursor-pointer pointer-events-auto ${copyrightShadowClass}">
                <div class="flex-1 min-w-0 pr-2 whitespace-normal break-words">
                    <span>COPYRIGHT: <span class="text-gray-300">${song.copyright_status}</span></span>
                </div>
                <svg class="w-3 h-3 ${copyrightColorClass} shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
            </div>
            ` : ''}
            ${song.warning_alert ? `
            <div class="mt-3 w-full py-1.5 px-3 rounded-lg bg-red-950/40 border border-red-500/50 text-[10px] font-bold text-red-400 shadow-[0_0_10px_rgba(239,68,68,0.3)] flex items-center justify-center text-center">
                <span class="animate-pulse whitespace-normal leading-relaxed font-orbitron uppercase drop-shadow-md">⚠️ ${song.warning_alert}</span>
            </div>
            ` : ''}
        `;

        const tapMarquee = miniCard.querySelector('.marquee-text');
        if (tapMarquee && typeof window.applyMarquee === 'function') {
            window.applyMarquee(tapMarquee);
        }

        if (typeof setupCopyrightCheck === 'function') {
            setupCopyrightCheck(songName, songArtist, song.copyright_status);
        }

    }

    // --- QUICK SETTINGS PANEL ---
    let quickSettingsBtn = document.getElementById('tap-quick-settings-btn');
    let quickSettingsPanel = document.getElementById('tap-quick-settings-panel');

    if (!quickSettingsBtn) {
        quickSettingsBtn = document.createElement('button');
        quickSettingsBtn.id = 'tap-quick-settings-btn';
        quickSettingsBtn.className = "ui2-qs-btn absolute bottom-0 left-1/2 -translate-x-1/2 w-24 h-8 bg-[#040c1c]/95 border-t border-l border-r border-cyan-500/50 rounded-t-xl flex items-center justify-center text-cyan-400 hover:bg-cyan-950/60 transition-all z-[60] cursor-pointer shadow-[0_0_12px_rgba(34,211,238,0.24)]";
        quickSettingsBtn.innerHTML = `<svg class="w-5 h-5 animate-bounce" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 15l7-7 7 7"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 21l7-7 7 7"></path></svg>`;
        tapToPlayOverlay.appendChild(quickSettingsBtn);

        quickSettingsPanel = document.createElement('div');
        quickSettingsPanel.id = 'tap-quick-settings-panel';
        quickSettingsPanel.className = "ui2-qs-panel absolute bottom-0 left-0 w-full rounded-t-2xl border-t border-cyan-500/45 bg-[#030916]/98 shadow-[0_-10px_32px_rgba(34,211,238,0.28)] p-5 flex flex-col gap-3 z-[60] font-rajdhani transform translate-y-full transition-transform duration-300 ease-out";

        quickSettingsPanel.innerHTML = `
            <div class="flex justify-between items-center border-b border-cyan-500/30 pb-3 mb-1">
                <h3 class="text-cyan-400 font-orbitron font-bold text-base tracking-wider" data-i18n="quick_settings_title">QUICK SETTINGS</h3>
                <button id="close-qs-btn" class="text-gray-400 hover:text-red-400 transition-colors">
                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                </button>
            </div>
            
            <div class="max-h-[50vh] overflow-y-auto space-y-5 pr-2 text-sm scrollbar-thin scrollbar-thumb-cyan-500/40 pb-6">
                <!-- AUDIO CATEGORY -->
                <div class="space-y-3">
                    <h4 class="text-yellow-400 font-orbitron font-bold text-[11px] uppercase flex items-center gap-2">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"></path></svg>
                        Audio
                    </h4>
                    <div class="bg-black/30 p-3 rounded-lg border border-cyan-900/40 space-y-3">
                        <div class="flex flex-col gap-1">
                            <div class="flex justify-between items-center">
                                <span class="text-gray-300 font-bold" data-i18n="game_vol">Âm lượng Nhạc</span>
                                <span id="qs-game-vol-val" class="text-cyan-400 font-bold">80%</span>
                            </div>
                            <input type="range" id="qs-game-vol" min="0" max="1" step="0.05" value="0.8" class="w-full accent-cyan-400 h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer">
                        </div>
                        <div class="flex flex-col gap-1">
                            <div class="flex justify-between items-center">
                                <span class="text-gray-300 font-bold" data-i18n="sfx_vol">Âm lượng Hiệu ứng SFX</span>
                                <span id="qs-sfx-vol-val" class="text-cyan-400 font-bold">80%</span>
                            </div>
                            <input type="range" id="qs-sfx-vol" min="0" max="1" step="0.05" value="0.8" class="w-full accent-cyan-400 h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer">
                        </div>
                    </div>
                </div>

                <!-- GAMEPLAY CATEGORY -->
                <div class="space-y-3">
                    <h4 class="text-green-400 font-orbitron font-bold text-[11px] uppercase flex items-center gap-2">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                        Gameplay
                    </h4>
                    <div class="bg-black/30 p-3 rounded-lg border border-cyan-900/40 space-y-3">
                        <div class="flex flex-col gap-1">
                            <div class="flex justify-between items-center">
                                <span class="text-gray-300 font-bold" data-i18n="sens_title">Độ nhạy bóng</span>
                                <span id="qs-sens-val" class="text-cyan-400 font-bold">1.0x</span>
                            </div>
                            <input type="range" id="qs-sens" min="0.1" max="5.0" step="0.1" value="1.0" class="w-full accent-cyan-400 h-1.5 bg-gray-800 rounded-lg appearance-none cursor-pointer">
                        </div>
                    </div>
                </div>

                <!-- GRAPHICS & EFFECTS CATEGORY -->
                <div class="space-y-3">
                    <h4 class="text-pink-400 font-orbitron font-bold text-[11px] uppercase flex items-center gap-2">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
                        Graphics & Effects
                    </h4>
                    <div class="bg-black/30 p-3 rounded-lg border border-cyan-900/40 space-y-3">
                        <div class="flex flex-col gap-1">
                            <span class="text-gray-300 font-bold mb-0.5" data-i18n="quality_title">Chất lượng Đồ họa</span>
                            <select id="qs-quality" class="w-full bg-[#030916] border border-cyan-500/40 rounded-lg px-2 py-1 text-cyan-300 outline-none font-bold cursor-pointer">
                                <option value="simple">Simple (Thấp)</option>
                                <option value="hd">HD (Trung bình)</option>
                                <option value="fhd">FHD (Cao)</option>
                                <option value="qhd">QHD (Quad HD)</option>
                                <option value="uhd">UHD (Ultra HD)</option>
                            </select>
                        </div>
                        <div class="flex flex-col gap-1">
                            <span class="text-gray-300 font-bold mb-0.5" data-i18n="spawn_title">Xuất hiện Block</span>
                            <select id="qs-spawn-mode" class="w-full bg-[#030916] border border-cyan-500/40 rounded-lg px-2 py-1 text-cyan-300 outline-none font-bold cursor-pointer">
                                <option value="slide" data-i18n="spawn_slide">Hiệu ứng Trượt (Slide)</option>
                                <option value="mix" data-i18n="spawn_mix">Hỗn hợp (Mix)</option>
                                <option value="none" data-i18n="spawn_inst">Ngay lập tức (Instant)</option>
                            </select>
                        </div>

                        <!-- Toggle Options Grid -->
                        <div class="grid grid-cols-2 gap-1 border-t border-cyan-500/20 pt-2 mt-2">
                            <label class="flex items-center justify-between text-gray-300 cursor-pointer p-1.5 rounded hover:bg-cyan-900/30">
                                <span data-i18n="anim_title" class="text-xs">Nẩy Gạch</span>
                                <input type="checkbox" id="qs-tile-bounce" class="accent-cyan-400 cursor-pointer w-3.5 h-3.5">
                            </label>
                            <label class="flex items-center justify-between text-gray-300 cursor-pointer p-1.5 rounded hover:bg-cyan-900/30">
                                <span data-i18n="dynamic_bounce_title" class="text-xs">Nhún theo Speed</span>
                                <input type="checkbox" id="qs-dynamic-bounce" class="accent-cyan-400 cursor-pointer w-3.5 h-3.5">
                            </label>
                            <label class="flex items-center justify-between text-gray-300 cursor-pointer p-1.5 rounded hover:bg-cyan-900/30">
                                <span data-i18n="block_shatter_title" class="text-xs">Vỡ Mảnh</span>
                                <input type="checkbox" id="qs-block-shatter" class="accent-cyan-400 cursor-pointer w-3.5 h-3.5">
                            </label>
                            <label class="flex items-center justify-between text-gray-300 cursor-pointer p-1.5 rounded hover:bg-cyan-900/30">
                                <span data-i18n="ball_glow_title" class="text-xs">Bóng Phát Sáng</span>
                                <input type="checkbox" id="qs-ball-glow" class="accent-cyan-400 cursor-pointer w-3.5 h-3.5">
                            </label>
                            <label class="flex items-center justify-between text-gray-300 cursor-pointer p-1.5 rounded hover:bg-cyan-900/30">
                                <span data-i18n="ball_trail_title" class="text-xs">Vệt Đuôi Bóng</span>
                                <input type="checkbox" id="qs-ball-trail" class="accent-cyan-400 cursor-pointer w-3.5 h-3.5">
                            </label>
                            <label class="flex items-center justify-between text-gray-300 cursor-pointer p-1.5 rounded hover:bg-cyan-900/30">
                                <span data-i18n="sw_title" class="text-xs">Sóng Xung Kích</span>
                                <input type="checkbox" id="qs-shockwaves" class="accent-cyan-400 cursor-pointer w-3.5 h-3.5">
                            </label>
                        </div>
                    </div>
                </div>
            </div>
        `;
        tapToPlayOverlay.appendChild(quickSettingsPanel);

        const stopProp = (e) => e.stopPropagation();

        let isQsOpen = false;
        const toggleQsPanel = (forceOpen = null) => {
            if (forceOpen !== null) isQsOpen = forceOpen;
            else isQsOpen = !isQsOpen;

            const useAnim = (typeof uiAnimationsEnabled !== 'undefined' ? uiAnimationsEnabled : true);

            if (!useAnim) {
                quickSettingsPanel.style.transition = 'none';
                quickSettingsBtn.style.transition = 'none';
            } else {
                quickSettingsPanel.style.transition = '';
                quickSettingsBtn.style.transition = '';
            }

            if (isQsOpen) {
                quickSettingsBtn.style.opacity = '0';
                quickSettingsBtn.style.pointerEvents = 'none';
                quickSettingsPanel.classList.remove('translate-y-full');
                if (typeof applyTranslations === 'function') applyTranslations();
            } else {
                quickSettingsBtn.style.opacity = '1';
                quickSettingsBtn.style.pointerEvents = 'auto';
                quickSettingsPanel.classList.add('translate-y-full');
            }
        };

        quickSettingsPanel.closePanel = () => {
            toggleQsPanel(false);
        };

        quickSettingsBtn.addEventListener('click', (e) => {
            stopProp(e);
            toggleQsPanel(true);
        });

        const closeQsBtn = quickSettingsPanel.querySelector('#close-qs-btn');
        if (closeQsBtn) {
            closeQsBtn.addEventListener('click', (e) => {
                stopProp(e);
                toggleQsPanel(false);
            });
        }

        ['mousedown', 'touchstart', 'dblclick'].forEach(evt => quickSettingsBtn.addEventListener(evt, stopProp));
        ['click', 'mousedown', 'touchstart', 'dblclick'].forEach(evt => quickSettingsPanel.addEventListener(evt, stopProp));

        const qsGameVol = document.getElementById('qs-game-vol');
        const qsGameVolVal = document.getElementById('qs-game-vol-val');
        qsGameVol.addEventListener('input', (e) => {
            const vol = parseFloat(e.target.value);
            qsGameVolVal.innerText = Math.round(vol * 100) + '%';
            if (typeof gameVolumeSlider !== 'undefined' && gameVolumeSlider) {
                gameVolumeSlider.value = vol;
                gameVolumeSlider.dispatchEvent(new Event('input'));
            }
        });

        const qsSfxVol = document.getElementById('qs-sfx-vol');
        const qsSfxVolVal = document.getElementById('qs-sfx-vol-val');
        if (qsSfxVol) {
            qsSfxVol.addEventListener('input', (e) => {
                const vol = parseFloat(e.target.value);
                if (qsSfxVolVal) qsSfxVolVal.innerText = Math.round(vol * 100) + '%';
                if (typeof playSfxVolumeSlider !== 'undefined' && playSfxVolumeSlider) {
                    playSfxVolumeSlider.value = vol;
                    playSfxVolumeSlider.dispatchEvent(new Event('input'));
                } else if (typeof sfxVolumeSlider !== 'undefined' && sfxVolumeSlider) {
                    sfxVolumeSlider.value = vol;
                    sfxVolumeSlider.dispatchEvent(new Event('input'));
                }
            });
        }

        const qsSens = document.getElementById('qs-sens');
        const qsSensVal = document.getElementById('qs-sens-val');
        qsSens.addEventListener('input', (e) => {
            const sens = parseFloat(e.target.value);
            qsSensVal.innerText = sens.toFixed(1) + 'x';
            if (typeof sensitivitySlider !== 'undefined' && sensitivitySlider) {
                sensitivitySlider.value = sens;
                sensitivitySlider.dispatchEvent(new Event('input'));
            }
        });

        const qsSpawnMode = document.getElementById('qs-spawn-mode');
        if (qsSpawnMode) {
            qsSpawnMode.addEventListener('change', (e) => {
                if (typeof spawnAnimationSelect !== 'undefined' && spawnAnimationSelect) {
                    spawnAnimationSelect.value = e.target.value;
                    spawnAnimationSelect.dispatchEvent(new Event('change'));
                } else {
                    spawnAnimationMode = e.target.value;
                    localStorage.setItem('spawnAnimationMode', spawnAnimationMode);
                }
            });
        }

        const qsQuality = document.getElementById('qs-quality');
        qsQuality.addEventListener('change', (e) => {
            const mainRadio = document.querySelector(`input[name="graphics-quality"][value="${e.target.value}"]`);
            if (mainRadio) {
                mainRadio.checked = true;
                if (typeof applySettings === 'function') applySettings();
            }
        });

        const bindCb = (qsId, mainToggle, varName, localKey, callback) => {
            const el = document.getElementById(qsId);
            if (!el) return;
            el.addEventListener('change', (e) => {
                const checked = e.target.checked;
                if (typeof mainToggle !== 'undefined' && mainToggle) {
                    mainToggle.checked = checked;
                    mainToggle.dispatchEvent(new Event('change'));
                } else {
                    if (typeof window[varName] !== 'undefined') window[varName] = checked;
                    localStorage.setItem(localKey, checked);
                }
                if (typeof callback === 'function') callback();
                if (typeof applySettings === 'function') applySettings();
            });
        };

        bindCb('qs-tile-bounce', typeof toggleTileBounce !== 'undefined' ? toggleTileBounce : null, 'tileBounceEnabled', 'tileBounceEnabled');
        bindCb('qs-dynamic-bounce', typeof toggleDynamicBounceSpeed !== 'undefined' ? toggleDynamicBounceSpeed : null, 'dynamicBounceSpeedEnabled', 'dynamicBounceSpeedEnabled');
        bindCb('qs-block-shatter', typeof toggleBlockShatter !== 'undefined' ? toggleBlockShatter : null, 'blockShatterEnabled', 'blockShatterEnabled');
        bindCb('qs-ball-glow', typeof toggleBallGlow !== 'undefined' ? toggleBallGlow : null, 'ballGlowEnabled', 'ballGlowEnabled');
        bindCb('qs-ball-trail', typeof toggleBallTrail !== 'undefined' ? toggleBallTrail : null, 'ballTrailEnabled', 'ballTrailEnabled');
        bindCb('qs-shockwaves', typeof toggleShockwaves !== 'undefined' ? toggleShockwaves : null, 'shockwavesEnabled', 'shockwavesEnabled');
    }

    if (quickSettingsPanel) {
        const gameVol = typeof gameVolume !== 'undefined' ? gameVolume : 0.8;
        const sfxVol = typeof playSfxVolume !== 'undefined' ? playSfxVolume : (typeof sfxVolume !== 'undefined' ? sfxVolume : 0.8);
        const sens = typeof sensitivity !== 'undefined' ? sensitivity : 1.0;
        const quality = typeof currentGraphicsQuality !== 'undefined' ? currentGraphicsQuality : 'fhd';
        const spawnMode = typeof spawnAnimationMode !== 'undefined' ? spawnAnimationMode : 'slide';

        document.getElementById('qs-game-vol').value = gameVol;
        document.getElementById('qs-game-vol-val').innerText = Math.round(gameVol * 100) + '%';

        const sfxEl = document.getElementById('qs-sfx-vol');
        if (sfxEl) {
            sfxEl.value = sfxVol;
            const sfxValEl = document.getElementById('qs-sfx-vol-val');
            if (sfxValEl) sfxValEl.innerText = Math.round(sfxVol * 100) + '%';
        }

        document.getElementById('qs-sens').value = sens;
        document.getElementById('qs-sens-val').innerText = sens.toFixed(1) + 'x';

        const spawnEl = document.getElementById('qs-spawn-mode');
        if (spawnEl) spawnEl.value = spawnMode;

        document.getElementById('qs-quality').value = quality;

        const setCb = (id, val) => {
            const cb = document.getElementById(id);
            if (cb) cb.checked = !!val;
        };

        setCb('qs-tile-bounce', typeof tileBounceEnabled !== 'undefined' ? tileBounceEnabled : true);
        setCb('qs-dynamic-bounce', typeof dynamicBounceSpeedEnabled !== 'undefined' ? dynamicBounceSpeedEnabled : false);
        setCb('qs-block-shatter', typeof blockShatterEnabled !== 'undefined' ? blockShatterEnabled : true);
        setCb('qs-ball-glow', typeof ballGlowEnabled !== 'undefined' ? ballGlowEnabled : true);
        setCb('qs-ball-trail', typeof ballTrailEnabled !== 'undefined' ? ballTrailEnabled : true);
        setCb('qs-shockwaves', typeof shockwavesEnabled !== 'undefined' ? shockwavesEnabled : true);

        quickSettingsPanel.classList.add('translate-y-full');
        if (type === 'revive') {
            if (quickSettingsBtn) {
                quickSettingsBtn.style.display = 'none';
                quickSettingsBtn.style.opacity = '0';
                quickSettingsBtn.style.pointerEvents = 'none';
            }
            if (quickSettingsPanel) {
                quickSettingsPanel.style.display = 'none';
            }
        } else {
            if (quickSettingsBtn) {
                quickSettingsBtn.style.display = '';
                quickSettingsBtn.style.opacity = '1';
                quickSettingsBtn.style.pointerEvents = 'auto';
            }
            if (quickSettingsPanel) {
                quickSettingsPanel.style.display = '';
            }
        }
    }

    if (type === 'start') {
        if (typeof playPregameMusic === 'function') playPregameMusic();
    }

    globalHandleTap = handleTap;
    tapToPlayOverlay.addEventListener('click', globalHandleTap);
    tapToPlayOverlay.addEventListener('touchstart', globalHandleTap, { passive: false });
}

function startCountdown() {
    showTapToOverlay('start');
}

function pauseGame() {
    releaseGameplayPointerLock();
    if (!isPlaying || isFailTransition || (typeof isHoldExitTransition !== 'undefined' && isHoldExitTransition)) return;
    isPlaying = false;
    isPaused = true;
    window.isPlaying = false;
    window.isPaused = true;

    const ingamePauseBtn = document.getElementById('ingame-pause-btn');
    if (ingamePauseBtn) ingamePauseBtn.style.display = 'none';

    if (audio) audio.pause();

    const now = performance.now();
    lastFrameTime = now;
    fpsLastTime = now;
    fpsFrameCount = 0;
    _lastRenderRafTime = 0;
    _smoothedFrameDelta = 0;
    _smoothedAudioDrift = 0;
    _lastIdleMenuRenderTime = 0;

    showTapToOverlay('resume');
}

function resumeGame() {
    // Nếu đang resume từ Last Chance: áp start offset đúng mốc beat trước khi rơi, rồi trả offset về 0 ngay
    if (typeof window._reviveStartOffset === 'number' && window._reviveStartOffset >= 0 && window._reviveStartOffset !== 0) {
        const offset = window._reviveStartOffset;
        window._reviveStartOffset = 0;
        accumulatedSongTime = offset;
        _smoothedAudioDrift = 0;
        if (audio) {
            try {
                audio.currentTime = offset;
                audio.playbackRate = Math.min(3.0, gameSpeed || 1.0);
            } catch (e) { }
        }
    }

    isPlaying = true;
    isPaused = false;
    window.isPlaying = true;
    window.isPaused = false;
    clock.getDelta();

    const ingamePauseBtn = document.getElementById('ingame-pause-btn');
    const isAuto = (typeof isAutoplay !== 'undefined' && isAutoplay) || (typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay);
    if (ingamePauseBtn) {
        ingamePauseBtn.style.display = isAuto ? 'none' : 'flex';
    }

    const now = performance.now();
    lastFrameTime = now;
    fpsLastTime = now;
    fpsFrameCount = 0;
    _lastRenderRafTime = 0;
    _smoothedFrameDelta = 0;
    _smoothedAudioDrift = 0;
    _lastIdleMenuRenderTime = 0;

    if (window.AdaptivePerformanceManager) {
        window.AdaptivePerformanceManager.reset();
    }

    if (audio) {
        let playPromise = audio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch((e) => console.warn('[Audio] Resume play error:', e));
        }
    }
}
window.pauseGame = pauseGame;
window.resumeGame = resumeGame;

// Tạm dừng khi mất focus hoặc chuyển tab
window.addEventListener('blur', pauseGame);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseGame();
});

// --- KIỂM TRA WEBGL 2 SUPPORT ---
function isWebGLSupported() {
    try {
        const canvas = document.createElement('canvas');
        return !!(window.WebGL2RenderingContext && canvas.getContext('webgl2'));
    } catch (e) {
        return false;
    }
}

// --- KHỞI CHẠY HỆ THỐNG ---
async function bootGame() {
    if (!isWebGLSupported()) {
        if (document.body) document.body.classList.remove('ui2-intro-active');
        const webglOverlay = document.getElementById('webgl-error-overlay');
        if (webglOverlay) {
            webglOverlay.classList.remove('hidden');
        }
        const introOverlay = document.getElementById('intro-overlay');
        if (introOverlay) {
            introOverlay.classList.add('hidden');
        }
        return;
    }

    if (document.body) {
        document.body.classList.add('ui2-intro-active');
    }

    // Bắt đầu khởi tạo tài nguyên ngầm ngay lập tức (nhường 2 frame đầu cho SVG Intro lên hình mượt trước khi dựng DOM & biên dịch WebGL)
    window.bgInitPromise = (async () => {
        await waitIntroFrames(2);
        if (typeof loadPlaylistData === 'function') {
            await loadPlaylistData();
            await waitIntroFrames(1);
            if (typeof renderSongList === 'function') {
                renderSongList('', currentPlaylistIndices);
            }
        }

        if (typeof playlist !== 'undefined' && playlist.length > 0) {
            activePlaylist = playlist;
        } else {
            activePlaylist = [{ name: 'Default Song', url: '', beats: [0, 1, 2, 3, 4] }];
        }

        // --- KHÔI PHỤC BÀI HÁT CHƠI LẦN CUỐI THEO ID/URL/METADATA ---
        const savedId = localStorage.getItem('selectedSongId');
        const savedUrl = localStorage.getItem('selectedSongUrl');
        const savedIndex = parseInt(localStorage.getItem('selectedSongIndex'));
        const savedSongDataStr = localStorage.getItem('selectedSongData');

        let foundIndex = -1;
        if (savedId) {
            foundIndex = activePlaylist.findIndex(s => s && (s.name || s.title) && String(s.id) === String(savedId));
        }
        if (foundIndex === -1 && savedUrl) {
            foundIndex = activePlaylist.findIndex(s => s && (s.name || s.title) && (s.url === savedUrl || s.file_url === savedUrl));
        }

        // Nếu bài hát đã lưu chưa có trong page 1 API tải về (lazy load), khôi phục từ savedSongData / DB Offline / playlistSource
        if (foundIndex === -1 && (savedId || savedUrl || savedSongDataStr)) {
            let matchedSong = null;
            if (savedSongDataStr) {
                try {
                    const parsed = JSON.parse(savedSongDataStr);
                    if (parsed && typeof parsed === 'object' && (parsed.name || parsed.title)) {
                        matchedSong = parsed;
                    }
                } catch (e) { }
            }
            if (!matchedSong && typeof getCachedPlaylistFromDB === 'function') {
                try {
                    const cachedMaps = await getCachedPlaylistFromDB();
                    if (cachedMaps && Array.isArray(cachedMaps)) {
                        matchedSong = cachedMaps.find(s => s && (s.name || s.title) && ((savedId && String(s.id) === String(savedId)) || (savedUrl && (s.url === savedUrl || s.file_url === savedUrl))));
                    }
                } catch (e) { }
            }
            if (!matchedSong && typeof playlistSource !== 'undefined' && Array.isArray(playlistSource)) {
                matchedSong = playlistSource.find(s => s && (s.name || s.title) && ((savedId && String(s.id) === String(savedId)) || (savedUrl && (s.url === savedUrl || s.file_url === savedUrl))));
            }

            if (matchedSong && (matchedSong.name || matchedSong.title) && typeof window.mergeIntoPlaylist === 'function') {
                const newIndices = window.mergeIntoPlaylist([matchedSong]);
                if (newIndices && newIndices.length > 0) {
                    foundIndex = newIndices[0];
                    if (typeof currentPlaylistIndices !== 'undefined' && Array.isArray(currentPlaylistIndices)) {
                        if (!currentPlaylistIndices.includes(foundIndex)) {
                            currentPlaylistIndices.unshift(foundIndex);
                        }
                    }
                }
            }
        }

        if (foundIndex === -1 && !isNaN(savedIndex) && savedIndex >= 0 && savedIndex < activePlaylist.length) {
            foundIndex = savedIndex;
        }

        selectedSongIndex = foundIndex !== -1 ? foundIndex : 0;
        if (typeof window.updateFeaturedDisc === 'function') window.updateFeaturedDisc(selectedSongIndex);

        await waitIntroFrames(1);
        await initThree();

        if (typeof initAudio === 'function') {
            initAudio();
        }
    })();

    // Bắt đầu chuỗi Intro Splash Screen
    handleIntro();
}

bootGame();