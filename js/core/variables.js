// ============================================================
//  variables.js — Khai báo các biến, hằng số & buffer dùng chung
//  Đặt tại js/core/ để load trước score_management.js và game.js
// ============================================================

// --- PLATFORM / ENVIRONMENT ---
const IS_MOBILE = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
window.IS_MOBILE = IS_MOBILE;

// --- INDEXED DB & SCORE CACHE ---
const STORE_NAME = "highScores";
const cachedBestScores = {};
window.cachedBestScores = cachedBestScores;

// --- SCORE & COMBO CONFIG CONSTANTS ---
const MAX_COMBO_BONUS = 20;
const COMBO_SCALE_RECOVERY_THRESHOLD = 6;
const MISS_SCALE_PENALTY_THRESHOLD = 10;
const TILE_SCALE_STEP = 0.02;
const TILE_SCALE_MIN = 0.4;
const TILE_SCALE_MAX = 1.0;

// --- REUSABLE SCRATCH BUFFER (ZERO-ALLOCATION) ---
const _scoreResult = {
    score: 0,
    deltaScore: 0,
    comboCount: 0,
    nonPerfectStreak: 0,
    currentTileScale: 1.0,
    isPerfect: false
};

// --- COMBO UI CACHE & STATE ---
const MAX_COMBO_PRECACHE = 600;
const COMBO_TEXT_CACHE = new Array(MAX_COMBO_PRECACHE);
for (let i = 1; i < MAX_COMBO_PRECACHE; i++) {
    COMBO_TEXT_CACHE[i] = 'PERFECT x' + i;
}
let comboHideDeadline = 0;
let comboAnimToggle = false;
let lastComboVisible = false;
let lastComboTierClass = '';

// --- EFFECT POOLS & LIMITS ---
const shockwaveDataPool = [];
const boundaryPulseDataPool = [];
let lastBoundaryPulseSpawnTime = 0;
const MAX_TRAIL_INSTANCES = 60;
const MAX_BOUNDARY_DUST = 70; // 35 hạt bên trái, 35 hạt bên phải (Tối ưu tuyệt đối GPU & CPU)

// --- VICTORY / AUDIO TRANSITION CONSTANTS & STATE ---
const VICTORY_FLIGHT_DURATION = 1.85;
const VICTORY_COMPLETE_AUDIO_DURATION = 0.6;
let _victoryAudioEffectRaf = 0;
let _victoryAudioEffectActive = false;
let _lastFinalScoreClass = '';

// --- GAMEPLAY CORE LOOP STATE ---
let currentTileIndex = 0;
let gameStarted = false;
let isPaused = false;
window.isPaused = false;
let _worldAnimTime = 0;
let lastTrailSpawnTime = 0;
let totalTilesJumped = 0;
let lastVisTime = 0;

// --- DASH TILE STATE ---
let isDashing = false;
let dashStartTime = 0;
let dashEndTime = 0;
let dashTargetTile = null;
let dashStartCenterHit = false;
window.isDashing = false;
window.dashTargetTile = null;

// --- FPS COUNTER & RENDER RUNTIME CACHE ---
let fpsLastTime = performance.now();
let fpsFrameCount = 0;
let lastFrameTime = performance.now();
let fpsHudEl = null;
let _lastSetClearColorHex = -1;
let _lastRenderRafTime = 0;
let _smoothedFrameDelta = 0;
let _smoothedAudioDrift = 0;
let _lastIdleMenuRenderTime = 0;
let ledBoardMesh = null;
let ledBoardUniforms = null;
let _ledBoardElapsed = 0;
let _ledBoardPulse = 0;
let _diffBgSettled = true;
let _japanBgSettled = true;
let _lastJapanTileHex = -1;
let _lastRecycleCallCamZ = NaN;
