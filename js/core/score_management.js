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
        const request = indexedDB.open("MagicHopDB"); // không ghi version để không xung đột với cacheManager.js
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

// Backend chỉ lưu MỘT điểm cho mỗi (beatmap, game mode), độ khó đã được tính vào hệ số
function getScoreCacheKey(songIndex) {
    const gameMode = window.rhythmScoreMode || 'hopper';
    return gameMode === 'hopper' ? `${songIndex}` : `${songIndex}_${gameMode}`;
}
window.getScoreCacheKey = getScoreCacheKey;

function getScoreRecordKey(songIndex, gameMode) {
    return gameMode === 'hopper' ? songIndex : `${songIndex}:${gameMode}`;
}

function decodeScore(val) {
    if (val === undefined || val === null) return 0;
    if (typeof val === 'number') return val;
    try {
        const decoded = parseInt(atob(val), 10);
        return isNaN(decoded) ? parseInt(val, 10) || 0 : decoded;
    } catch (e) {
        return parseInt(val, 10) || 0;
    }
}

function readScoreRecord(db, recordKey) {
    return new Promise((resolve) => {
        const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(recordKey);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => resolve(null);
    });
}

async function getLocalBestScore(songIndex) {
    const gameMode = window.rhythmScoreMode || 'hopper';
    const db = await initDB();
    const record = await readScoreRecord(db, getScoreRecordKey(songIndex, gameMode));
    return decodeScore(record?.score);
}

async function getBestScore(songIndex) {
    const cacheKey = getScoreCacheKey(songIndex);
    const localScore = await getLocalBestScore(songIndex);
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

// ============================================================
//  HỆ SỐ ĐIỂM (mô phỏng UserScoreController::store)
//  Giá trị mặc định theo trang "Hệ số điểm", có thể nạp đè bằng setScoreFactors()
// ============================================================
// Backend cộng thêm 500 làm biên đối chiếu, không phải điểm của người chơi
const SCORE_BASE_BONUS = 500;
function fromServerScore(serverScore) {
    return Math.max(0, (parseInt(serverScore, 10) || 0) - SCORE_BASE_BONUS);
}
window.fromServerScore = fromServerScore;
const scoreFactors = {
    'game_mode:hopper': [1, true],
    'game_mode:shooter': [1, true],
    'game_mode:piano': [1, true],
    'difficulty:easy': [0.75, true],
    'difficulty:normal': [1, true],
    'difficulty:hard': [1.5, true],
    'difficulty:asian': [2, true],
    'relax:relax_mode': [0, false],
    'modifier:bot_assist': [0, false],
    'modifier:invert_controls': [1.25, true],
    'modifier:last_chance': [0.8, true],
    'modifier:no_fail': [0.5, true]
};
const MODIFIER_FACTORS = {
    is_relax_mode: 'relax:relax_mode',
    is_bot_assist: 'modifier:bot_assist',
    is_invert_controls: 'modifier:invert_controls',
    is_last_chance: 'modifier:last_chance',
    is_no_fail: 'modifier:no_fail'
};

// rows: [{ category, key, multiplier, save_to_leaderboard }]
function setScoreFactors(rows) {
    (rows || []).forEach(r => {
        const multiplier = Number(r?.multiplier);
        const id = `${r?.category}:${r?.key}`;
        if (!Number.isFinite(multiplier)) return;
        const ranked = r.save_to_leaderboard === undefined
            ? (scoreFactors[id]?.[1] ?? true)
            : !!Number(r.save_to_leaderboard);
        scoreFactors[id] = [multiplier, ranked];
    });
}
window.setScoreFactors = setScoreFactors;

const SCORE_FACTORS_CACHE_KEY = 'scoreFactorsCache';
let scoreFactorsLoadedAt = 0;

// Dùng bản đã lưu lần trước cho khách / offline
try {
    setScoreFactors(JSON.parse(localStorage.getItem(SCORE_FACTORS_CACHE_KEY) || '[]'));
} catch (e) { }

async function syncScoreFactors(force = false) {
    if (!window.ApiService?.getScoreFactors || !localStorage.getItem('auth_token')) return false;
    if (!force && Date.now() - scoreFactorsLoadedAt < 60000) return false;
    scoreFactorsLoadedAt = Date.now();

    try {
        const response = await window.ApiService.getScoreFactors();
        const data = response?.data?.data ?? response?.data;
        const rows = Array.isArray(data) ? data : Object.values(data || {}).flat();
        if (!rows.length) return false;

        setScoreFactors(rows);
        localStorage.setItem(SCORE_FACTORS_CACHE_KEY, JSON.stringify(rows));
        window.renderScoreMultipliers?.();
        return true;
    } catch (error) {
        console.warn('[Score] Không tải được hệ số, dùng giá trị đang có:', error?.response?.status || error?.message);
        return false;
    }
}
window.syncScoreFactors = syncScoreFactors;

window.addEventListener('load', () => syncScoreFactors());
window.addEventListener('focus', () => syncScoreFactors());

// Phải khớp với cờ mà submitScoreToServer (global.js) gửi lên
function getScoreModifiers() {
    const on = (name) => localStorage.getItem(name) === 'true';
    return {
        is_relax_mode: on('relaxModeEnabled'),
        is_bot_assist: on('botAssistEnabled'),
        is_invert_controls: typeof invertControlsEnabled !== 'undefined' && !!invertControlsEnabled,
        // Tính theo công tắc (mặc định BẬT, như settings.js), không cần đã hồi sinh
        is_last_chance: localStorage.getItem('lastChanceEnabled') !== 'false'
    };
}

// [hệ số, có xếp hạng] theo key, vd 'modifier:last_chance'
window.getScoreFactor = (key) => scoreFactors[key];
window.getScoreModifiers = getScoreModifiers;

// Trả về null nếu lượt chơi không được xếp hạng
function getScoreBreakdown(rawScore, { customSpeed = 1, isEndless = false, modifiers = getScoreModifiers() } = {}) {
    const keys = [`game_mode:${window.rhythmScoreMode || 'hopper'}`, `difficulty:${getScoreMode()}`];
    Object.keys(MODIFIER_FACTORS).forEach(field => {
        if (modifiers[field]) keys.push(MODIFIER_FACTORS[field]);
    });

    let multiplier = 1;
    for (const key of keys) {
        const [value, ranked] = scoreFactors[key];
        if (!ranked) return null;
        multiplier *= value;
    }
    multiplier *= 1 + ((isEndless ? 1 : customSpeed) - 1) / 2;

    // +1e-6 để bù sai số số thực trước khi làm tròn half-up như backend
    const finalScore = Math.round(rawScore * multiplier + 1e-6);
    return { rawScore, multiplier, finalScore };
}

function calculateFinalScore(rawScore, options) {
    return getScoreBreakdown(rawScore, options)?.finalScore ?? null;
}
window.calculateFinalScore = calculateFinalScore;

// --- Màn kết quả: điểm gốc -> tổng hệ số -> điểm cuối ---
let scoreBreakdownTimers = [];

function hideScoreBreakdown() {
    scoreBreakdownTimers.forEach(clearTimeout);
    scoreBreakdownTimers = [];
    document.getElementById('score-breakdown')?.remove();
}
window.hideScoreBreakdown = hideScoreBreakdown;

function showScoreBreakdown(scoreEl, rawScore, options) {
    hideScoreBreakdown();
    const result = getScoreBreakdown(rawScore, options);
    if (!result || !scoreEl) return;

    const vi = typeof activeLang !== 'undefined' && activeLang === 'vi';
    const box = document.createElement('div');
    box.id = 'score-breakdown';
    box.className = 'w-full text-center text-xs font-orbitron text-gray-300 space-y-1';
    scoreEl.insertAdjacentElement('afterend', box);

    const addLine = (text) => {
        const line = document.createElement('div');
        line.textContent = text;
        box.appendChild(line);
    };
    addLine(`${vi ? 'Điểm gốc' : 'Base score'}: ${formatScoreDisplay(result.rawScore)}`);

    scoreBreakdownTimers = [
        setTimeout(() => addLine(`${vi ? 'Tổng hệ số' : 'Total multiplier'}: x${Number(result.multiplier.toFixed(4))}`), 500),
        setTimeout(() => {
            addLine(vi ? 'Điểm cuối cùng' : 'Final score');
            scoreEl.textContent = formatScoreDisplay(result.finalScore);
        }, 1100)
    ];
}
window.showScoreBreakdown = showScoreBreakdown;

async function saveBestScore(songIndex, score, isPassed = false, scoreOptions = {}) {
    const gameMode = window.rhythmScoreMode || 'hopper';
    const recordKey = getScoreRecordKey(songIndex, gameMode);
    const cacheKey = getScoreCacheKey(songIndex);
    const mode = getScoreMode();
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
        oldRecord = await readScoreRecord(db, recordKey);
    } catch (e) { }

    // Giữ nguyên các trường cũ trên thiết bị (easyScore, rageScore...), chỉ cập nhật `score`
    const updatedRecord = { ...oldRecord, songIndex: recordKey };

    const targetSong = gameMode === 'hopper' && ((typeof activePlaylist !== 'undefined' && activePlaylist[songIndex]) ||
        (typeof playlist !== 'undefined' && playlist[songIndex]));

    const previousFlags = {};
    if (targetSong) {
        ['is_easy_mode_passed', 'is_normal_mode_passed', 'is_hard_mode_passed', 'is_asian_mode_passed', 'is_passed']
            .forEach(key => { previousFlags[key] = targetSong[key]; });
    }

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

    const currentVal = decodeScore(oldRecord?.score);
    const finalScore = calculateFinalScore(score, scoreOptions) ?? 0;
    if (finalScore > currentVal) {
        updatedRecord.score = btoa(finalScore.toString());
    }

    try {
        const transaction = db.transaction(STORE_NAME, "readwrite");
        const store = transaction.objectStore(STORE_NAME);
        store.put(updatedRecord);

        cachedBestScores[cacheKey] = Math.max(currentVal, finalScore);
        // Trả về hàm hoàn tác, dùng khi điểm bị từ chối vì nghi gian lận
        return () => {
            const revertStore = db.transaction(STORE_NAME, "readwrite").objectStore(STORE_NAME);
            if (oldRecord) revertStore.put(oldRecord);
            else revertStore.delete(recordKey);
            cachedBestScores[cacheKey] = currentVal;
            if (targetSong) Object.assign(targetSong, previousFlags);
        };
    } catch (e) {
        return false;
    }
}
window.saveBestScore = saveBestScore;

/**
 * Ghi đè kỷ lục local bằng điểm backend trả về sau khi gửi điểm.
 * Backend đã nhân hệ số (độ khó, modifier, tốc độ) và cộng thưởng, client không tự tính lại.
 */
async function applyServerScore(songIndex, serverScore) {
    const value = parseInt(serverScore, 10);
    if (!(value > 0)) return false;

    const gameMode = window.rhythmScoreMode || 'hopper';
    const recordKey = getScoreRecordKey(songIndex, gameMode);
    const cacheKey = getScoreCacheKey(songIndex);
    const db = await initDB();
    const record = await readScoreRecord(db, recordKey);

    db.transaction(STORE_NAME, "readwrite").objectStore(STORE_NAME)
        .put({ ...record, songIndex: recordKey, score: btoa(value.toString()) });
    cachedBestScores[cacheKey] = value;
    return true;
}
window.applyServerScore = applyServerScore;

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
    applyServerScore,
    setScoreFactors,
    calculateFinalScore,
    showScoreBreakdown,
    hideScoreBreakdown,
    calculateComboPoints,
    calculateSingleHit,
    calculateDashProgressPoints,
    calculateDashHit
});