// ============================================================
//  score_management.js — Quản lý tính điểm, combo & kỷ lục điểm số
//  Phụ thuộc: variables.js (STORE_NAME, cachedBestScores, hằng số & _scoreResult)
//  Bao gồm:
//   - Công thức tính điểm đơn & Dash (Dual-Center) (Zero-Allocation)
//   - Quản lý ngưỡng combo, nonPerfectStreak & co giãn tileScale
//   - Lưu / đọc / đồng bộ kỷ lục điểm số (IndexedDB + Backend API)
//   - Hiển thị Best Score UI
// ============================================================

function initDB() {
    if (typeof getDB === 'function') {
        return getDB(); // Sử dụng chung connection từ cacheManager.js để tránh xung đột
    }
    return new Promise((resolve) => {
        const request = indexedDB.open("MagicHopDB", 2);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME, { keyPath: "songIndex" });
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
    });
}

function getScoreMode() {
    if (window.EasyModeManager && window.EasyModeManager.isEnabled) return 'easy';
    if (window.AsianModeManager && window.AsianModeManager.isEnabled) return 'asian';
    if (window.HardModeManager && window.HardModeManager.isEnabled) return 'hard';
    return 'normal';
}
window.getScoreMode = getScoreMode;

function getScoreCacheKey(songIndex) {
    return `${songIndex}_${getScoreMode()}`;
}
window.getScoreCacheKey = getScoreCacheKey;

async function getLocalBestScore(songIndex) {
    const db = await initDB();
    return new Promise((resolve) => {
        const transaction = db.transaction(STORE_NAME, "readonly");
        const store = transaction.objectStore(STORE_NAME);
        const request = store.get(songIndex);
        request.onsuccess = () => {
            if (request.result) {
                const mode = getScoreMode();
                let propName = 'score';
                if (mode === 'easy') propName = 'easyScore';
                else if (mode === 'asian') propName = 'asianScore';
                else if (mode === 'hard') propName = 'rageScore';

                const val = request.result[propName];
                if (val !== undefined && val !== null) {
                    if (typeof val === 'number') return resolve(val);
                    try {
                        const decoded = parseInt(atob(val));
                        return resolve(isNaN(decoded) ? parseInt(val) || 0 : decoded);
                    } catch (e) {
                        return resolve(parseInt(val) || 0);
                    }
                }
                resolve(0);
            } else {
                resolve(0);
            }
        };
        request.onerror = () => resolve(0);
    });
}

async function getBestScore(songIndex) {
    const mode = getScoreMode();
    let backendScore = null;

    try {
        const token = localStorage.getItem('auth_token');
        if (token && window.ApiService && typeof window.ApiService.getScores === 'function') {
            const songList = (typeof activePlaylist !== 'undefined' && activePlaylist) || (typeof playlist !== 'undefined' && playlist) || (typeof songs !== 'undefined' && songs) || [];
            const targetSong = songList[songIndex];

            if (targetSong && (targetSong.id || targetSong.beatmap_id)) {
                const beatmapId = targetSong.id || targetSong.beatmap_id;
                let currentUserId = null;
                try {
                    const rawAuthUser = localStorage.getItem('auth_user');
                    if (rawAuthUser) currentUserId = JSON.parse(rawAuthUser)?.id;
                } catch (e) { }
                const scoreQueryParams = { beatmap_id: beatmapId, limit: 100 };
                if (currentUserId) scoreQueryParams.user_id = currentUserId;
                const res = await window.ApiService.getScores(scoreQueryParams).catch(() => null);
                const scoresData = res?.data?.data || res?.data || [];

                if (Array.isArray(scoresData) && scoresData.length > 0) {
                    let maxBackendScore = 0;
                    let foundBackend = false;

                    scoresData.forEach(item => {
                        let targetVal = 0;
                        if (mode === 'easy') {
                            targetVal = (item.easy_mode_score !== undefined && item.easy_mode_score !== null) ? (parseInt(item.easy_mode_score, 10) || 0) : 0;
                        } else if (mode === 'hard') {
                            targetVal = (item.hard_mode_score !== undefined && item.hard_mode_score !== null) ? (parseInt(item.hard_mode_score, 10) || 0) : (parseInt(item.rage_score, 10) || 0);
                        } else if (mode === 'asian') {
                            targetVal = (item.asian_mode_score !== undefined && item.asian_mode_score !== null) ? (parseInt(item.asian_mode_score, 10) || 0) : 0;
                        } else {
                            targetVal = (item.score !== undefined && item.score !== null) ? (parseInt(item.score, 10) || 0) : 0;
                        }

                        if (targetVal > 0) {
                            maxBackendScore = Math.max(maxBackendScore, targetVal);
                            foundBackend = true;
                        }
                    });

                    if (foundBackend) {
                        backendScore = maxBackendScore;
                    }
                }
            }
        }
    } catch (err) {
        console.warn('[Score] Không thể kết nối Backend Server để lấy kỷ lục:', err);
    }

    const localScore = await getLocalBestScore(songIndex);
    const cacheKey = getScoreCacheKey(songIndex);

    if (backendScore !== null) {
        saveBestScore(songIndex, backendScore).catch(() => { });
        cachedBestScores[cacheKey] = backendScore;
        return backendScore;
    }

    cachedBestScores[cacheKey] = localScore;
    return localScore;
}

window.getBestScore = getBestScore;

function renderBestScoreUI(songIndex) {
    if (!bestScoreLabel) return;

    const getLabelText = () => (typeof t === 'function' ? t('best_score') : 'Best:');
    let isBackendLoaded = false;
    let currentShownScore = -1;

    const setScoreText = (scoreVal) => {
        currentShownScore = scoreVal;
        bestScoreLabel.innerText = formatScoreDisplay(scoreVal);
    };

    const setLoadingState = () => {
        bestScoreLabel.innerHTML = `<span class="inline-flex items-center justify-center gap-1.5 text-gray-400 font-bold"><svg class="w-3 h-3 text-cyan-400 magic-loader shrink-0" viewBox="25 25 50 50" fill="none"><circle class="loader-track" r="20" cy="50" cx="50" stroke="currentColor" stroke-width="4" stroke-opacity="0.25"></circle><circle class="loader-path" r="20" cy="50" cx="50" stroke="currentColor" stroke-width="4" stroke-linecap="round"></circle><circle class="loader-core" r="4" cy="50" cx="50" fill="currentColor"></circle></svg> <span class="animate-pulse text-cyan-300">...</span></span>`;
    };

    const cacheKey = getScoreCacheKey(songIndex);
    const cachedScore = cachedBestScores[cacheKey];
    if (cachedScore !== undefined && cachedScore !== null) {
        setScoreText(cachedScore);
    } else {
        setLoadingState();

        getLocalBestScore(songIndex).then(locBest => {
            if (!isBackendLoaded && currentShownScore < 0) {
                setScoreText(locBest);
            }
        }).catch(() => { });
    }

    getBestScore(songIndex).then(backendBest => {
        isBackendLoaded = true;
        if (backendBest !== null && backendBest !== undefined) {
            cachedBestScores[cacheKey] = backendBest;
            setScoreText(backendBest);
        }
    }).catch(() => {
        if (currentShownScore < 0) {
            getLocalBestScore(songIndex).then(locBest => {
                setScoreText(locBest);
            }).catch(() => {
                setScoreText(0);
            });
        }
    });
}
window.renderBestScoreUI = renderBestScoreUI;

async function saveBestScore(songIndex, score, isPassed = false) {
    const isHelper = typeof isAnyHelperModeActive === 'function' ? isAnyHelperModeActive() : (
        ((typeof relaxModeEnabled !== 'undefined' && relaxModeEnabled) || localStorage.getItem('relaxModeEnabled') === 'true') ||
        ((typeof botAssistEnabled !== 'undefined' && botAssistEnabled) || localStorage.getItem('botAssistEnabled') === 'true') ||
        ((typeof isAutoplay !== 'undefined' && isAutoplay) || (typeof isNaturalAutoplay !== 'undefined' && isNaturalAutoplay))
    );

    if (isHelper) {
        return false;
    }

    const db = await initDB();

    let oldRecord = null;
    try {
        const transaction = db.transaction(STORE_NAME, "readonly");
        const store = transaction.objectStore(STORE_NAME);
        const req = store.get(songIndex);
        oldRecord = await new Promise((resolve) => {
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        });
    } catch (e) { }

    const mode = getScoreMode();

    let updatedRecord = {
        songIndex,
        easyScore: oldRecord && oldRecord.easyScore !== undefined ? oldRecord.easyScore : btoa("0"),
        score: oldRecord && oldRecord.score !== undefined ? oldRecord.score : btoa("0"),
        rageScore: oldRecord && oldRecord.rageScore !== undefined ? oldRecord.rageScore : btoa("0"),
        asianScore: oldRecord && oldRecord.asianScore !== undefined ? oldRecord.asianScore : btoa("0"),
        isEasyModePassed: oldRecord && oldRecord.isEasyModePassed ? true : false,
        isNormalModePassed: oldRecord && oldRecord.isNormalModePassed ? true : false,
        isRageModePassed: oldRecord && oldRecord.isRageModePassed ? true : false,
        isAsianModePassed: oldRecord && oldRecord.isAsianModePassed ? true : false,
    };

    const targetSong = (typeof activePlaylist !== 'undefined' && activePlaylist[songIndex]) ||
        (typeof playlist !== 'undefined' && playlist[songIndex]);

    if (isPassed) {
        if (mode === 'easy') {
            updatedRecord.isEasyModePassed = true;
            if (targetSong) targetSong.is_easy_mode_passed = true;
        } else if (mode === 'asian') {
            updatedRecord.isAsianModePassed = true;
            if (targetSong) targetSong.is_asian_mode_passed = true;
        } else if (mode === 'hard') {
            updatedRecord.isRageModePassed = true;
            if (targetSong) targetSong.is_hard_mode_passed = true;
        } else {
            updatedRecord.isNormalModePassed = true;
            if (targetSong) targetSong.is_normal_mode_passed = true;
        }
        if (targetSong) targetSong.is_passed = true;
    }

    let propName = 'score';
    if (mode === 'easy') propName = 'easyScore';
    else if (mode === 'asian') propName = 'asianScore';
    else if (mode === 'hard') propName = 'rageScore';

    let currentVal = 0;
    if (oldRecord && oldRecord[propName]) {
        try { currentVal = parseInt(atob(oldRecord[propName])) || 0; } catch (e) { }
    }
    if (score > currentVal) {
        updatedRecord[propName] = btoa(score.toString());
    }

    try {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);
        store.put(updatedRecord);

        const cacheKey = getScoreCacheKey(songIndex);
        cachedBestScores[cacheKey] = Math.max(currentVal, score);
        return true;
    } catch (e) {
        return false;
    }
}
window.saveBestScore = saveBestScore;

// ============================================================
//  SCORE CALCULATION ENGINE (ZERO-ALLOCATION)
//  Dùng hằng số & buffer _scoreResult khai báo tại js/core/variables.js
// ============================================================

function calculateComboPoints(combo) {
    return 1 + (combo > MAX_COMBO_BONUS ? MAX_COMBO_BONUS : combo);
}

/**
 * Tính điểm cho 1 lần đáp block thường.
 * Ghi kết quả vào _scoreResult (Zero-Allocation).
 */
function calculateSingleHit(isPerfect, currentScore, currentCombo, currentNonPerfectStreak, currentTileScale) {
    let nextScore = currentScore;
    let nextCombo = currentCombo;
    let nextNonPerfect = currentNonPerfectStreak;
    let nextScale = currentTileScale;
    let deltaScore = 0;

    if (isPerfect) {
        nextNonPerfect = 0;
        nextCombo++;
        if (nextCombo >= COMBO_SCALE_RECOVERY_THRESHOLD) {
            nextScale = Math.min(TILE_SCALE_MAX, nextScale + TILE_SCALE_STEP);
        }
        deltaScore = calculateComboPoints(nextCombo);
        nextScore += deltaScore;
    } else {
        nextNonPerfect++;
        if (nextNonPerfect > MISS_SCALE_PENALTY_THRESHOLD) {
            nextScale = Math.max(TILE_SCALE_MIN, nextScale - TILE_SCALE_STEP);
        }
        nextCombo = 0;
        deltaScore = 1;
        nextScore += 1;
    }

    _scoreResult.score = nextScore;
    _scoreResult.deltaScore = deltaScore;
    _scoreResult.comboCount = nextCombo;
    _scoreResult.nonPerfectStreak = nextNonPerfect;
    _scoreResult.currentTileScale = nextScale;
    _scoreResult.isPerfect = !!isPerfect;
    return _scoreResult;
}

/**
 * Tính điểm cho dải Dash Tile dựa trên số đoạn dài 3 đơn vị.
 * Tâm ở đầu dash quyết định combo; điểm theo chiều dài vẫn được cộng khi lệch tâm.
 * Ghi kết quả vào _scoreResult (Zero-Allocation).
 */
function calculateDashHit(dashStartCenterHit, dashLength, currentScore, currentCombo, currentNonPerfectStreak, currentTileScale, alreadyScoredPoints = 0) {
    const isPerfect = !!dashStartCenterHit;
    const lengthPoints = Math.max(1, Math.floor(Math.max(0, dashLength) / 3));
    const scoredLengthPoints = Math.min(lengthPoints, Math.max(0, alreadyScoredPoints));
    let nextScore = currentScore;
    let nextCombo = currentCombo;
    let nextNonPerfect = currentNonPerfectStreak;
    let nextScale = currentTileScale;
    let deltaScore = 0;

    if (isPerfect) {
        nextNonPerfect = 0;
        deltaScore = lengthPoints - scoredLengthPoints;
        if (scoredLengthPoints === 0) {
            deltaScore += calculateComboPoints(nextCombo) - 1;
        }
        nextCombo++;
        if (nextCombo >= COMBO_SCALE_RECOVERY_THRESHOLD) {
            nextScale = Math.min(TILE_SCALE_MAX, nextScale + TILE_SCALE_STEP);
        }
        nextScore += deltaScore;
    } else {
        nextNonPerfect++;
        if (nextNonPerfect > MISS_SCALE_PENALTY_THRESHOLD) {
            nextScale = Math.max(TILE_SCALE_MIN, nextScale - TILE_SCALE_STEP);
        }
        nextCombo = 0;
        deltaScore = lengthPoints - scoredLengthPoints;
        nextScore += deltaScore;
    }

    _scoreResult.score = nextScore;
    _scoreResult.deltaScore = deltaScore;
    _scoreResult.comboCount = nextCombo;
    _scoreResult.nonPerfectStreak = nextNonPerfect;
    _scoreResult.currentTileScale = nextScale;
    _scoreResult.isPerfect = isPerfect;
    return _scoreResult;
}

function calculateDashProgressPoints(isPerfect, newLengthPoints, scoredLengthPoints, currentCombo) {
    let deltaScore = Math.max(0, newLengthPoints);
    if (isPerfect && scoredLengthPoints === 0 && deltaScore > 0) {
        deltaScore += calculateComboPoints(currentCombo) - 1;
    }
    return deltaScore;
}

window.ScoreManagement = Object.freeze({
    STORE_NAME,
    MAX_COMBO_BONUS,
    COMBO_SCALE_RECOVERY_THRESHOLD,
    MISS_SCALE_PENALTY_THRESHOLD,
    TILE_SCALE_STEP,
    TILE_SCALE_MIN,
    TILE_SCALE_MAX,
    initDB,
    getScoreMode,
    getScoreCacheKey,
    getLocalBestScore,
    getBestScore,
    cachedBestScores,
    renderBestScoreUI,
    saveBestScore,
    calculateComboPoints,
    calculateSingleHit,
    calculateDashProgressPoints,
    calculateDashHit
});
