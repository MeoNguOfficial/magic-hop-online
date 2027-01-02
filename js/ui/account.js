// ============================================================
//  account.js — Xử lý Logic Giao diện & Tích hợp API Tài khoản
// ============================================================

// Tự động khai báo dự phòng phương thức showCyberModal nếu chưa được nạp từ game chính
if (typeof window.showCyberModal !== 'function') {
    window.showCyberModal = function (options) {
        let modalId = 'dynamic-cyber-modal';
        let existing = document.getElementById(modalId);
        if (existing) existing.remove();

        const modalBackdrop = document.createElement('div');
        modalBackdrop.id = modalId;
        modalBackdrop.className = "fixed inset-0 z-[9999] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in";
        modalBackdrop.style.fontFamily = "'Orbitron', 'Rajdhani', sans-serif";

        const isConfirm = options.type === 'confirm';
        const cancelBtnHtml = isConfirm ? `
            <button id="dynamic-modal-cancel" class="flex-1 py-2 border border-cyan-500/30 hover:bg-cyan-950/20 text-gray-400 hover:text-cyan-300 rounded font-orbitron font-bold uppercase transition-all text-[10px] tracking-wider">
                ${options.cancelText || 'Cancel'}
            </button>
        ` : '';

        modalBackdrop.innerHTML = `
            <div class="bg-black/90 border border-cyan-500/50 p-6 rounded-xl shadow-[0_0_30px_rgba(6,182,212,0.25)] w-full max-w-sm text-center">
                <h2 class="text-sm font-orbitron font-bold text-cyan-400 mb-2 uppercase tracking-widest">${options.title || 'SYSTEM NOTICE'}</h2>
                <div class="text-[11px] text-gray-300 mb-5 leading-relaxed font-orbitron">${options.message || ''}</div>
                <div class="flex gap-2">
                    ${cancelBtnHtml}
                    <button id="dynamic-modal-ok" class="flex-1 py-2 bg-cyan-950/50 border border-cyan-500/50 text-cyan-400 font-bold font-orbitron uppercase rounded transition-all hover:bg-cyan-900/40 text-[10px] tracking-wider shadow-[0_0_8px_rgba(34,211,238,0.2)]">
                        ${options.confirmText || 'OK'}
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(modalBackdrop);

        const btnOk = modalBackdrop.querySelector('#dynamic-modal-ok');
        const btnCancel = modalBackdrop.querySelector('#dynamic-modal-cancel');

        const cleanup = () => {
            modalBackdrop.remove();
        };

        btnOk.addEventListener('click', () => {
            cleanup();
            if (typeof options.onConfirm === 'function') options.onConfirm();
        });

        if (btnCancel) {
            btnCancel.addEventListener('click', () => {
                cleanup();
                if (typeof options.onCancel === 'function') options.onCancel();
            });
        }
    };
}

// Trạng thái chat đã được di chuyển sang js/chat.js

// --- CẤM XẾP HẠNG (BAN): vẫn đăng nhập và chơi bình thường, khác với khóa tài khoản (lock) ---
function getRankingBan(user) {
    if (!user || !(user.is_banned === true || user.is_banned == 1)) return null;
    const until = user.banned_until ? new Date(user.banned_until) : null;
    if (until && until <= new Date()) return null;
    return { until, reason: user.banned_reason || '' };
}

function rankingBanHtml(ban) {
    const vi = activeLang === 'vi';
    const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
    const duration = ban.until
        ? `${vi ? 'Đến' : 'Until'} ${ban.until.toLocaleString(vi ? 'vi-VN' : 'en-US')}`
        : (vi ? 'Vĩnh viễn' : 'Permanent');
    return `<p class="text-yellow-300 font-bold uppercase">${vi ? 'Bạn đang bị cấm xếp hạng' : 'You are banned from ranking'}</p>
        <p class="mt-1">${vi ? 'Bạn vẫn chơi được, nhưng điểm không được lưu lên bảng xếp hạng.' : 'You can still play, but scores are not saved to the leaderboard.'}</p>
        ${ban.reason ? `<p class="mt-1">${vi ? 'Lý do' : 'Reason'}: ${escape(ban.reason)}</p>` : ''}
        <p class="mt-1 text-cyan-300">${vi ? 'Thời hạn' : 'Duration'}: ${duration}</p>`;
}

let shownRankingBanKey = null;

// Mỗi án phạt chỉ tự bật một lần; force dùng khi điểm vừa bị server từ chối
function showRankingBanWarning(user, force = false) {
    const ban = getRankingBan(user);
    if (!ban) return;
    const key = `${user.id}|${user.banned_until || ''}`;
    if (!force && key === shownRankingBanKey) return;
    shownRankingBanKey = key;
    showCyberModal({
        title: activeLang === 'vi' ? 'CẢNH BÁO XẾP HẠNG' : 'RANKING WARNING',
        message: rankingBanHtml(ban),
        type: 'alert'
    });
}

function handleScoreBanned(data) {
    const user = { ...getAuthUser(), is_banned: true, banned_until: data.banned_until, banned_reason: data.reason };
    localStorage.setItem('auth_user', JSON.stringify(user));
    showRankingBanWarning(user, true);
}
window.handleScoreBanned = handleScoreBanned;

// --- HÀM GIẢI MÃ THÔNG TIN USER ĐA TẦNG AN TOÀN (CRASH-PROOF) ---
function getAuthUser() {
    const raw = localStorage.getItem('auth_user');
    if (!raw) return {};

    // 1. Thử parse trực tiếp dưới dạng JSON thông thường
    try {
        return JSON.parse(raw);
    } catch (e) { }

    // 2. Thử giải mã Base64 + URL-encoded
    try {
        let decoded = atob(raw);
        if (decoded.includes('%')) {
            decoded = decodeURIComponent(decoded);
        }
        return JSON.parse(decoded);
    } catch (e) { }

    // 3. Thử giải mã XOR dự phòng (MEO_ Cipher bảo mật của game)
    try {
        let cleanRaw = raw;
        if (raw.startsWith("MEO_")) {
            cleanRaw = raw.substring(4);
        }
        let decodedBase64 = atob(cleanRaw);
        const xorKey = "MeoTNCyberHop2024";
        let unxored = '';
        for (let i = 0; i < decodedBase64.length; i++) {
            unxored += String.fromCharCode(decodedBase64.charCodeAt(i) ^ xorKey.charCodeAt(i % xorKey.length));
        }
        if (unxored.includes('%')) {
            unxored = decodeURIComponent(unxored);
        }
        return JSON.parse(unxored);
    } catch (e) { }

    return {};
}

document.addEventListener('DOMContentLoaded', () => {
    // Đợi 1 chút cho các DOM tĩnh khởi tạo rồi mới vẽ nội dung tài khoản
    setTimeout(() => {
        const urlParams = new URLSearchParams(window.search || window.location.search);
        const resetToken = urlParams.get('token');
        const resetEmail = urlParams.get('email');

        if (resetToken) {
            const navAccountBtn = document.getElementById('nav-account');
            if (navAccountBtn) {
                navAccountBtn.click();
            } else {
                const navSettingsBtn = document.getElementById('nav-settings');
                if (navSettingsBtn) navSettingsBtn.click();
            }

            renderResetPasswordState(resetEmail || "", resetToken);

            // Cập nhật URL tránh người dùng F5 lại dính token
            window.history.replaceState({}, document.title, window.location.pathname);
            return;
        }

        checkLoginStatus();
    }, 200);
});

// --- QUẢN LÝ TÀI KHOẢN ĐÃ LƯU TRÊN THIẾT BỊ (ACCOUNT SWITCHER) ---
function getSavedAccounts() {
    try {
        const raw = localStorage.getItem('saved_accounts');
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        return [];
    }
}

function saveAccountToSavedList(user, token, tokenExp) {
    if (!user || (!user.id && !user.email && !user.username) || !token) return;
    let list = getSavedAccounts();
    const accountId = user.id || user.email || user.username;
    const userEmail = user.email ? user.email.toLowerCase() : null;
    const userName = user.username || user.name;

    const existingIndex = list.findIndex(a => 
        (a.id && user.id && String(a.id) === String(user.id)) ||
        (userEmail && a.email && a.email.toLowerCase() === userEmail) ||
        (userName && a.username && a.username === userName)
    );

    const accountData = {
        id: accountId,
        username: user.username || user.name || user.realname || 'PLAYER',
        realname: user.realname || '',
        email: user.email || '',
        token: token,
        tokenExp: tokenExp || (Date.now() + 30 * 24 * 60 * 60 * 1000).toString(),
        user: user,
        savedAt: Date.now()
    };

    if (existingIndex !== -1) {
        list[existingIndex] = accountData;
    } else {
        list.push(accountData);
    }
    localStorage.setItem('saved_accounts', JSON.stringify(list));
}

function removeSavedAccount(accountId) {
    let list = getSavedAccounts();
    list = list.filter(a => String(a.id) !== String(accountId) && String(a.email) !== String(accountId) && String(a.username) !== String(accountId));
    localStorage.setItem('saved_accounts', JSON.stringify(list));
}

// --- HÀM TỰ ĐỘNG KÉO VÀ GHI ĐÈ DỮ LIỆU TỪ SERVER VỀ THIẾT BỊ KHI CHUYỂN TÀI KHOẢN ---
async function syncServerDataToLocal(userId) {
    if (!userId) return;
    try {
        const scoreRes = await window.ApiService.getScores({ user_id: userId, limit: 1000 });
        const serverScores = scoreRes.data?.data || scoreRes.data || [];
        
        const db = typeof getDB === 'function' ? await getDB() : (typeof initDB === 'function' ? await initDB() : null);
        if (!db) return;

        const tx = db.transaction("highScores", "readwrite");
        const store = tx.objectStore("highScores");

        const mergedScores = {};
        serverScores.forEach(s => {
            if (s.game_mode && s.game_mode !== 'hopper') return;
            if (typeof playlist !== 'undefined') {
                const rawBeatmapId = s.beatmap_id ?? s.beatmapId ?? s.song_id ?? s.songId ?? s.map_id ?? s.beatmap?.id ?? s.song?.id ?? s.beatmap?.beatmap_id;
                const targetBeatmapId = (rawBeatmapId !== undefined && rawBeatmapId !== null) ? String(rawBeatmapId) : null;
                if (!targetBeatmapId) return;

                const songIndex = playlist.findIndex(p => {
                    if (typeof isSongMatchingBeatmapId === 'function') {
                        return isSongMatchingBeatmapId(p, targetBeatmapId);
                    }
                    const bId = typeof getBeatmapIdFromSong === 'function' ? getBeatmapIdFromSong(p) : String(p.id);
                    return bId && (bId === targetBeatmapId || bId === `id_${targetBeatmapId}` || String(p.id) === targetBeatmapId);
                });
                if (songIndex !== -1) {
                    if (!mergedScores[songIndex]) {
                        mergedScores[songIndex] = {
                            easyScore: 0, easyPassed: false,
                            normalScore: 0, normalPassed: false,
                            rageScore: 0, ragePassed: false,
                            asianScore: 0, asianPassed: false
                        };
                    }

                    const easyVal = parseInt(s.easy_mode_score, 10) || 0;
                    const normVal = s.game_mode ? 0 : (parseInt(s.score, 10) || 0);
                    const hardVal = parseInt(s.hard_mode_score ?? s.rage_score, 10) || 0;
                    const asianVal = parseInt(s.asian_mode_score, 10) || 0;

                    if (easyVal > mergedScores[songIndex].easyScore) mergedScores[songIndex].easyScore = easyVal;
                    if (normVal > mergedScores[songIndex].normalScore) mergedScores[songIndex].normalScore = normVal;
                    if (hardVal > mergedScores[songIndex].rageScore) mergedScores[songIndex].rageScore = hardVal;
                    if (asianVal > mergedScores[songIndex].asianScore) mergedScores[songIndex].asianScore = asianVal;

                    if (s.is_easy_mode_passed) mergedScores[songIndex].easyPassed = true;
                    if (s.is_normal_mode_passed ?? s.is_normal_passed ?? s.is_passed) mergedScores[songIndex].normalPassed = true;
                    if (s.is_hard_mode_passed ?? s.is_rage_mode_passed) mergedScores[songIndex].ragePassed = true;
                    if (s.is_asian_mode_passed) mergedScores[songIndex].asianPassed = true;
                }
            }
        });

        Object.keys(mergedScores).forEach(songIdxStr => {
            const songIdx = parseInt(songIdxStr, 10);
            const ms = mergedScores[songIdx];
            const req = store.get(songIdx);
            req.onsuccess = () => {
                const record = req.result || { songIndex: songIdx };
                if (ms.easyScore > 0) record.easyScore = btoa(ms.easyScore.toString());
                if (ms.normalScore > 0) record.score = btoa(ms.normalScore.toString());
                if (ms.rageScore > 0) record.rageScore = btoa(ms.rageScore.toString());
                if (ms.asianScore > 0) record.asianScore = btoa(ms.asianScore.toString());
                if (ms.easyPassed) record.isEasyModePassed = true;
                if (ms.normalPassed) record.isNormalModePassed = true;
                if (ms.ragePassed) record.isRageModePassed = true;
                if (ms.asianPassed) record.isAsianModePassed = true;
                store.put(record);
            };

            if (typeof playlist !== 'undefined' && playlist[songIdx]) {
                const targetSong = playlist[songIdx];
                if (ms.easyPassed) targetSong.is_easy_mode_passed = true;
                if (ms.normalPassed) targetSong.is_normal_mode_passed = true;
                if (ms.ragePassed) targetSong.is_hard_mode_passed = true;
                if (ms.asianPassed) targetSong.is_asian_mode_passed = true;
                if (ms.easyPassed || ms.normalPassed || ms.ragePassed || ms.asianPassed) targetSong.is_passed = true;
            }
        });
    } catch (e) {
        console.error('[Account] Lỗi đồng bộ dữ liệu từ server khi chuyển tài khoản:', e);
    }
}
window.syncServerDataToLocal = syncServerDataToLocal;

async function checkLoginStatus(forceRefresh = false, promptSettings = false) {
    const token = localStorage.getItem('auth_token');
    const tokenExp = localStorage.getItem('auth_token_exp');

    if (token) {
        // Kiểm tra Token đã quá hạn 30 ngày chưa
        if (tokenExp && Date.now() > parseInt(tokenExp, 10)) {
            localStorage.removeItem('auth_token');
            localStorage.removeItem('auth_token_exp');
            localStorage.removeItem('auth_user');
            goToLoggedOutOrSwitchState();
            return;
        }
        try {
            const options = forceRefresh ? { forceRefresh: true } : {};
            const response = await window.ApiService.getMe(options);

            // Lấy dữ liệu user (xử lý trường hợp backend bọc trong object "data" hoặc "user")
            const userData = response.data?.data?.user || response.data?.data || response.data;
            if (userData) {
                localStorage.setItem('auth_user', JSON.stringify(userData));
                saveAccountToSavedList(userData, token, tokenExp);
                renderLoggedInState(userData, promptSettings && !response.isCached && !!userData.setting);
                showRankingBanWarning(userData);
                syncServerDataToLocal(userData.id);
                if (typeof window.preloadBackendAndPassedStatusOnStartup === 'function') {
                    window.preloadBackendAndPassedStatusOnStartup();
                }
                return !response.isCached;
            } else {
                throw new Error("Không có dữ liệu user");
            }
        } catch (error) {
            const cachedUser = getAuthUser();
            if (cachedUser && cachedUser.id) {
                renderLoggedInState(cachedUser);
                syncServerDataToLocal(cachedUser.id);
                if (typeof window.preloadBackendAndPassedStatusOnStartup === 'function') {
                    window.preloadBackendAndPassedStatusOnStartup();
                }
                return false;
            } else {
                goToLoggedOutOrSwitchState();
            }
        }
    } else {
        goToLoggedOutOrSwitchState();
    }
}

function renderLoggedInState(user, promptSettings = false) {
    const container = document.getElementById('account-tab-content');
    if (!container) return;

    const isAdmin = user && (user.role === 'admin' || user.is_admin === 1 || user.is_admin === true || user.id === 1);

    container.innerHTML = `
        <div class="space-y-4 p-2">
            <!-- TABS -->
            <div id="account-subtabs" class="flex overflow-x-auto gap-2 border-b border-cyan-500/30 mb-2 pb-2 justify-start select-none cursor-grab active:cursor-grabbing">
                <button id="subtab-account" class="tab-btn active shrink-0 whitespace-nowrap py-1.5 px-3 text-[11px] font-bold text-cyan-400 border border-cyan-400 uppercase font-orbitron transition-all" data-i18n="account_info">${t('account_info')}</button>
                <button id="subtab-chat" class="tab-btn shrink-0 whitespace-nowrap py-1.5 px-3 text-[11px] font-bold text-gray-500 hover:text-cyan-300 border border-transparent uppercase font-orbitron transition-all" data-i18n="subtab_chat">${t('subtab_chat')}</button>
                ${isAdmin ? `<button id="subtab-manage" class="tab-btn shrink-0 whitespace-nowrap py-1.5 px-3 text-[11px] font-bold text-gray-500 hover:text-cyan-300 border border-transparent uppercase font-orbitron transition-all" data-i18n="subtab_manage">${t('subtab_manage')}</button>` : ''}
            </div>
            
            <!-- ACCOUNT SUBTAB CONTENT -->
            <div id="subtab-content-account" class="space-y-3 animate-fade-in">
                ${promptSettings ? `
                <div id="settings-sync-prompt" class="bg-cyan-950/30 border border-cyan-500/30 rounded-lg p-3 text-xs text-gray-300">
                    <p>${activeLang === 'vi' ? 'Áp dụng cài đặt đã lưu trên tài khoản cho thiết bị này?' : 'Apply saved account settings to this device?'}</p>
                    <div class="flex gap-3 mt-2">
                        <button id="settings-prompt-apply" class="text-cyan-400">${activeLang === 'vi' ? 'Áp dụng' : 'Apply'}</button>
                        <button id="settings-prompt-dismiss" class="text-gray-400">${activeLang === 'vi' ? 'Để sau' : 'Not now'}</button>
                    </div>
                </div>` : ''}
                <div class="relative bg-black/40 border border-cyan-500/30 rounded-xl p-5 text-center shadow-lg shadow-cyan-500/10 mt-1 mb-1">
                    <button id="btn-account-refresh" type="button" class="absolute top-2 right-2 py-1 px-2 text-[10px] font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded-lg uppercase font-orbitron transition-all">↻ ${activeLang === 'vi' ? 'Làm mới' : 'Refresh'}</button>
                    <div class="w-14 h-14 mx-auto bg-cyan-900/50 border-2 border-cyan-400/50 rounded-full flex items-center justify-center mb-3 shadow-[0_0_15px_rgba(34,211,238,0.3)]">
                        <svg class="w-7 h-7 text-cyan-400" fill="currentColor" viewBox="0 0 20 20">
                            <path fill-rule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clip-rule="evenodd"></path>
                        </svg>
                    </div>
                    <p class="text-xs text-gray-400 font-orbitron mb-0.5"><span data-i18n="account_welcome">${t('account_welcome')}</span></p>
                    <h4 class="text-base font-bold text-cyan-400 font-orbitron uppercase tracking-widest truncate px-2">${user.realname || user.name || user.username || 'PLAYER'}</h4>
                    <p class="text-[11px] text-gray-500 mt-0.5 font-orbitron truncate px-2">${user.email || ''}</p>
                    
                    <div class="mt-3 pt-3 border-t border-cyan-500/20">
                         <div class="text-[10px] text-gray-500 uppercase tracking-widest font-orbitron mb-0.5" data-i18n="account_status">${t('account_status')}</div>
                         <div class="text-xs text-green-400 font-bold font-orbitron uppercase tracking-wider animate-pulse" data-i18n="account_online">${t('account_online')}</div>
                    </div>
                </div>

                ${getRankingBan(user) ? `<div class="bg-yellow-950/20 border border-yellow-500/40 rounded-lg p-3 text-[11px] text-gray-300 text-center font-orbitron">${rankingBanHtml(getRankingBan(user))}</div>` : ''}

                <!-- ACTIONS BUTTON GROUP (Khoảng cách gọn gàng, vừa vặn) -->
                <div class="space-y-2">
                    <button id="btn-edit-info" class="w-full py-2.5 px-4 text-xs font-bold text-yellow-400 border border-yellow-500/30 hover:bg-yellow-950/20 rounded-lg uppercase font-orbitron transition-all" data-i18n="account_btn_edit">${t('account_btn_edit')}</button>
                    <button id="btn-settings-download" class="w-full py-2.5 px-4 text-xs font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded-lg uppercase font-orbitron transition-all">${activeLang === 'vi' ? 'Tải cài đặt từ tài khoản' : 'Load account settings'}</button>
                    <button id="btn-settings-upload" class="w-full py-2.5 px-4 text-xs font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded-lg uppercase font-orbitron transition-all">${activeLang === 'vi' ? 'Lưu cài đặt lên tài khoản' : 'Save settings to account'}</button>
                    <button id="btn-data-export" class="w-full py-2.5 px-4 text-xs font-bold text-green-400 border border-green-500/30 hover:bg-green-950/20 rounded-lg uppercase font-orbitron transition-all">${activeLang === 'vi' ? 'Xuất dữ liệu (.bin)' : 'Export data (.bin)'}</button>
                    <button id="btn-data-import" class="w-full py-2.5 px-4 text-xs font-bold text-green-400 border border-green-500/30 hover:bg-green-950/20 rounded-lg uppercase font-orbitron transition-all">${activeLang === 'vi' ? 'Nhập dữ liệu (.bin)' : 'Import data (.bin)'}</button>
                    <input type="file" id="input-data-import" accept=".bin" class="hidden" />
                    <button id="btn-change-password" class="w-full py-2.5 px-4 text-xs font-bold text-purple-400 border border-purple-500/30 hover:bg-purple-950/20 rounded-lg uppercase font-orbitron transition-all" data-i18n="account_btn_change_password">${t('account_btn_change_password')}</button>
                    <button id="btn-switch-account" class="w-full py-2.5 px-4 text-xs font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded-lg uppercase font-orbitron transition-all" data-i18n="account_btn_switch">${t('account_btn_switch') || 'CHUYỂN ĐỔI TÀI KHOẢN'}</button>
                    <button id="btn-logout" class="w-full py-2.5 px-4 text-xs font-bold text-red-400 border border-red-500/30 hover:bg-red-950/20 rounded-lg uppercase font-orbitron transition-all" data-i18n="account_logout">${t('account_logout')}</button>
                    <button id="btn-delete-account" class="w-full py-2.5 px-4 text-xs font-bold text-red-600 border border-red-600/30 hover:bg-red-950/30 rounded-lg uppercase font-orbitron transition-all" data-i18n="account_btn_delete_account">${t('account_btn_delete_account')}</button>
                </div>
            </div>

            <!-- CHAT SUBTAB CONTENT -->
            <div id="subtab-content-chat" class="hidden space-y-4 animate-fade-in mt-2">
                <div class="bg-black/40 border border-cyan-500/30 rounded-xl p-4 min-h-[320px] flex flex-col justify-between shadow-lg shadow-cyan-500/10 mt-2">
                    <!-- Tiêu đề Chat hoặc Quay lại dành cho Admin -->
                    <div id="chat-header-area" class="border-b border-cyan-500/20 pb-2 mb-2 text-center">
                        <span class="text-xs font-bold text-cyan-400 uppercase font-orbitron tracking-wider" data-i18n="chat_system_title">${t('chat_system_title')}</span>
                    </div>

                    <!-- Danh sách phòng chat hoặc các tin nhắn đối thoại -->
                    <div id="chat-body-area" class="flex-1 overflow-y-auto space-y-2 pr-1 text-xs max-h-[220px] min-h-[180px] scrollbar-thin scrollbar-thumb-cyan-500">
                        <p class="text-gray-500 text-center py-4 font-orbitron animate-pulse" data-i18n="chat_connecting">${t('chat_connecting')}</p>
                    </div>

                    <!-- Form nhập nội dung tin nhắn gửi đi kèm đính kèm hình ảnh -->
                    <form id="chat-input-form" class="hidden mt-2 pt-2 border-t border-cyan-500/20 flex flex-col gap-1.5">
                        <div id="chat-image-preview-zone" class="hidden flex items-center gap-2 p-1 bg-cyan-950/20 border border-cyan-500/20 rounded-lg animate-fade-in">
                            <div class="relative w-12 h-12 border border-cyan-400 rounded overflow-hidden flex-shrink-0">
                                <img id="img-chat-preview" class="w-full h-full object-cover" src="" />
                                <button type="button" id="btn-remove-preview-img" class="absolute top-0 right-0 bg-red-600 text-white font-bold text-[9px] w-3.5 h-3.5 flex items-center justify-center rounded-bl hover:bg-red-500 transition-all">×</button>
                            </div>
                            <span class="text-[10px] text-gray-400 truncate flex-1 font-orbitron" id="lbl-preview-filename">image.png</span>
                        </div>

                        <div class="flex gap-2 items-center">
                            <label for="chat-file-uploader" class="cursor-pointer px-2.5 py-2 text-sm text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/30 rounded-lg transition-all flex items-center justify-center shrink-0" title="Gửi ảnh đính kèm">
                                📷
                            </label>
                            <input type="file" id="chat-file-uploader" accept="image/*" class="hidden" />

                            <input type="text" id="chat-message-input" placeholder="${t('chat_input_placeholder')}" data-i18n-placeholder="chat_input_placeholder" class="flex-1 bg-black/60 border border-cyan-500/30 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400 font-orbitron" autocomplete="off" />
                            <button type="submit" class="w-10 h-8 flex items-center justify-center shrink-0 text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/30 rounded-lg transition-all" title="${t('chat_btn_send') || 'Send'}">
                                <svg class="w-4 h-4 text-cyan-400" fill="currentColor" viewBox="0 0 20 20">
                                    <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z"/>
                                </svg>
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            <!-- MANAGE SUBTAB CONTENT -->
            ${isAdmin ? `
            <div id="subtab-content-manage" class="hidden space-y-4 animate-fade-in">
                <div class="bg-black/40 border border-pink-500/30 rounded-xl p-4 text-center shadow-lg shadow-pink-500/10 mt-2">
                    <div class="w-12 h-12 mx-auto bg-pink-900/50 border-2 border-pink-400/50 rounded-full flex items-center justify-center mb-3 shadow-[0_0_15px_rgba(236,72,153,0.3)]">
                        <svg class="w-6 h-6 text-pink-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path></svg>
                    </div>
                    <p class="text-xs text-gray-400 mb-4 font-orbitron" data-i18n="admin_dashboard_tools">${t('admin_dashboard_tools')}</p>
                    <div class="space-y-2">
                        <button type="button" onclick="window.openExternalWebApp('admin/index.html');" class="w-full block py-3 text-xs font-bold text-white bg-pink-600/80 hover:bg-pink-500 rounded uppercase font-orbitron transition-all shadow-[0_0_10px_rgba(236,72,153,0.3)] cursor-pointer">Admin Dashboard</button>
                        <button type="button" onclick="window.openExternalWebApp('beat-editor/index.html');" class="w-full block py-3 text-xs font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded uppercase font-orbitron transition-all shadow-[0_0_10px_rgba(6,182,212,0.2)] text-center cursor-pointer">Beat Editor Pro</button>
                        <button id="btn-open-admin-modal-inside" class="w-full py-3 text-xs font-bold text-pink-400 border border-pink-500/30 hover:bg-pink-950/20 rounded uppercase font-orbitron transition-all" data-i18n="admin_open_ingame">${t('admin_open_ingame')}</button>
                    </div>
                </div>
            </div>
            ` : ''}
        </div>
    `;

    const subtabAccount = document.getElementById('subtab-account');
    const subtabChat = document.getElementById('subtab-chat');
    const subtabManage = document.getElementById('subtab-manage');

    const subtabContentAccount = document.getElementById('subtab-content-account');
    const subtabContentChat = document.getElementById('subtab-content-chat');
    const subtabContentManage = document.getElementById('subtab-content-manage');

    const accountSubtabBtns = [subtabAccount, subtabChat, subtabManage].filter(Boolean);
    const accountSubtabPanes = [subtabContentAccount, subtabContentChat, subtabContentManage].filter(Boolean);

    if (window.UIAnimator && typeof window.UIAnimator.bindHorizontalScrollOnly === 'function') {
        window.UIAnimator.bindHorizontalScrollOnly('#account-subtabs');
        const subtabsEl = document.getElementById('account-subtabs');
        if (subtabsEl && subtabAccount && typeof window.UIAnimator.animateTabIndicator === 'function') {
            window.UIAnimator.animateTabIndicator(subtabsEl, subtabAccount, { variant: 'subtab', instant: true, autoScroll: false });
        }
    }

    // Hàm thu hồi dọn dẹp các tab đang active
    const deactivateTabs = () => {
        if (typeof deactivateChat === 'function') {
            deactivateChat();
        }

        [subtabAccount, subtabChat, subtabManage].forEach(tab => {
            if (tab) {
                tab.classList.replace('text-cyan-400', 'text-gray-500');
                tab.classList.replace('border-cyan-400', 'border-transparent');
            }
        });
        [subtabContentAccount, subtabContentChat, subtabContentManage].forEach(content => {
            if (content) content.classList.add('hidden');
        });
    };

    const switchAccountSubtab = (btn, pane, staggerSel, afterHook) => {
        if (!btn || !pane) return;
        if (btn !== subtabChat && typeof deactivateChat === 'function') {
            deactivateChat();
        }
        if (window.UIAnimator && typeof window.UIAnimator.switchDirectionalTab === 'function') {
            window.UIAnimator.switchDirectionalTab({
                tabsContainer: '#account-subtabs',
                buttons: accountSubtabBtns,
                targetBtn: btn,
                panes: accountSubtabPanes,
                targetPane: pane,
                activeClasses: ['active', 'text-cyan-400', 'border-cyan-400'],
                inactiveClasses: ['text-gray-500', 'border-transparent'],
                variant: 'subtab',
                slideOffset: 18,
                exitOffset: 14,
                exitDuration: 80,
                duration: 185,
                staggerSelector: staggerSel || null,
                maxAnimated: 10,
                onAfterShow: afterHook
            });
        } else {
            deactivateTabs();
            btn.classList.replace('text-gray-500', 'text-cyan-400');
            btn.classList.replace('border-transparent', 'border-cyan-400');
            pane.classList.remove('hidden');
            if (typeof afterHook === 'function') afterHook();
        }
    };

    if (subtabAccount) {
        subtabAccount.addEventListener('click', () => {
            switchAccountSubtab(subtabAccount, subtabContentAccount, ':scope > *');
        });
    }

    if (subtabChat) {
        subtabChat.addEventListener('click', () => {
            switchAccountSubtab(subtabChat, subtabContentChat, null, () => {
                // Khởi chạy luồng nạp tin nhắn chatroom
                initChatModule(isAdmin, user);
            });
        });
    }

    if (subtabManage) {
        subtabManage.addEventListener('click', () => {
            switchAccountSubtab(subtabManage, subtabContentManage, ':scope > *');
        });
    }

    if (isAdmin) {
        const btnOpenAdmin = document.getElementById('btn-open-admin-modal-inside');
        if (btnOpenAdmin) {
            btnOpenAdmin.addEventListener('click', () => {
                const adminPanelModal = document.getElementById('admin-panel-modal');
                if (adminPanelModal) {
                    if (window.UIAnimator && typeof window.UIAnimator.showModal === 'function') {
                        window.UIAnimator.showModal(adminPanelModal, adminPanelModal.firstElementChild, {
                            staggerSelector: '.space-y-4 > *',
                            staggerStep: 28
                        });
                    } else {
                        adminPanelModal.style.display = 'flex';
                    }
                    const adminAutoplayToggle = document.getElementById('admin-autoplay-toggle');
                    if (adminAutoplayToggle) {
                        adminAutoplayToggle.checked = typeof isAutoplay !== 'undefined' ? isAutoplay : false;
                    }
                    const adminNaturalAutoplayToggle = document.getElementById('admin-natural-autoplay-toggle');
                    if (adminNaturalAutoplayToggle) {
                        adminNaturalAutoplayToggle.checked = typeof isNaturalAutoplay !== 'undefined' ? isNaturalAutoplay : false;
                    }
                    const adminDevModeToggle = document.getElementById('admin-devmode-toggle');
                    if (adminDevModeToggle && typeof window.getDevMode === 'function') {
                        adminDevModeToggle.checked = window.getDevMode();
                    }
                }
            });
        }
    }

    document.getElementById('btn-account-refresh').addEventListener('click', async (event) => {
        const button = event.currentTarget;
        button.disabled = true;
        button.textContent = activeLang === 'vi' ? 'Đang tải…' : 'Loading…';
        if (await checkLoginStatus(true) === false) {
            showCyberModal({
                title: activeLang === 'vi' ? 'LÀM MỚI' : 'REFRESH',
                message: activeLang === 'vi' ? 'Không kết nối được server, đang hiển thị dữ liệu đã lưu.' : 'Could not reach the server, showing saved data.',
                type: 'alert'
            });
        }
    });

    document.getElementById('btn-edit-info').addEventListener('click', () => {
        deactivateTabs();
        renderUpdateInfoState(user);
    });

    document.getElementById('btn-settings-download').addEventListener('click', () => confirmSettingsSync(user, 'download'));
    document.getElementById('btn-settings-upload').addEventListener('click', () => confirmSettingsSync(user, 'upload'));

    const dataInput = document.getElementById('input-data-import');
    document.getElementById('btn-data-export').addEventListener('click', () => exportPlayerData(user));
    document.getElementById('btn-data-import').addEventListener('click', () => dataInput.click());
    dataInput.addEventListener('change', () => {
        importPlayerData(user, dataInput.files[0]);
        dataInput.value = '';
    });
    document.getElementById('settings-prompt-apply')?.addEventListener('click', () => confirmSettingsSync(user, 'download'));
    document.getElementById('settings-prompt-dismiss')?.addEventListener('click', () => document.getElementById('settings-sync-prompt')?.remove());

    document.getElementById('btn-change-password').addEventListener('click', () => {
        deactivateTabs();
        renderChangePasswordState(user);
    });

    document.getElementById('btn-switch-account')?.addEventListener('click', () => {
        deactivateTabs();
        renderSwitchAccountState(user);
    });

    document.getElementById('btn-logout').addEventListener('click', async () => {
        deactivateTabs();
        try {
            await window.ApiService.logout();
        } catch (error) {
        } finally {
            if (user && user.id) {
                const savedList = getSavedAccounts();
                const accIndex = savedList.findIndex(a => String(a.id) === String(user.id));
                if (accIndex !== -1) {
                    savedList[accIndex].token = null;
                    savedList[accIndex].tokenExp = null;
                    localStorage.setItem('saved_accounts', JSON.stringify(savedList));
                }
            }

            localStorage.removeItem('auth_token');
            localStorage.removeItem('auth_token_exp');
            localStorage.removeItem('auth_user');
            goToLoggedOutOrSwitchState();
        }
    });

    document.getElementById('btn-delete-account')?.addEventListener('click', () => {
        window.showCyberModal({
            title: t('account_delete_confirm_title'),
            message: t('account_delete_confirm_message'),
            type: 'confirm',
            confirmText: activeLang === 'vi' ? 'XÓA' : 'DELETE',
            cancelText: activeLang === 'vi' ? 'HỦY' : 'CANCEL',
            onConfirm: async () => {
                try {
                    await window.ApiService.deleteUser(user.id);
                    window.showCyberModal({
                        title: activeLang === 'vi' ? 'THÀNH CÔNG' : 'SUCCESS',
                        message: t('account_delete_success'),
                        type: 'alert',
                        onConfirm: () => {
                            if (user && user.id) {
                                const savedList = getSavedAccounts();
                                const accIndex = savedList.findIndex(a => String(a.id) === String(user.id));
                                if (accIndex !== -1) {
                                    savedList[accIndex].token = null;
                                    savedList[accIndex].tokenExp = null;
                                    localStorage.setItem('saved_accounts', JSON.stringify(savedList));
                                }
                            }
                            localStorage.removeItem('auth_token');
                            localStorage.removeItem('auth_token_exp');
                            localStorage.removeItem('auth_user');
                            goToLoggedOutOrSwitchState();
                        }
                    });
                } catch (error) {
                    console.error('[Account] Lỗi xóa tài khoản:', error);
                    window.showCyberModal({
                        title: activeLang === 'vi' ? 'LỖI HỆ THỐNG' : 'SYSTEM ERROR',
                        message: error.response?.data?.message || t('account_delete_error'),
                        type: 'alert'
                    });
                }
            }
        });
    });

    if (typeof applyTranslations === 'function') applyTranslations();
}

const accountSettingFields = {
    boolean: [
        'allow_background_music', 'is_game_muted', 'is_menu_muted', 'is_mfx_game_over_muted',
        'is_play_sfx_muted', 'is_pregame_muted', 'is_preview_muted', 'is_round_muted',
        'is_sfx_muted', 'is_ui_muted', 'is_master_muted', 'is_break_block_muted',
        'preserve_pitch_enabled', 'antialiasing_enabled', 'ball_trail_enabled',
        'bg_particles_enabled', 'dynamic_colors_enabled', 'shockwaves_enabled',
        'show_boundaries_enabled', 'ui_animations_enabled', 'performance_mode_enabled',
        'smooth_fix_enabled', 'prefer_discrete_gpu', 'tile_bounce_enabled',
        'dynamic_bounce_speed_enabled', 'block_shatter_enabled', 'ball_glow_enabled',
        'advanced_boundaries_enabled', 'show_hitbox_enabled', 'bot_assist_enabled',
        'invert_controls_enabled', 'is_relative_pc', 'raw_input_enabled', 'relax_mode_enabled',
        'pointer_lock_control_enabled', 'easy_mode_enabled', 'hard_mode_enabled',
        'asian_mode_enabled', 'last_chance_enabled', 'fake_blocks_enabled',
        'haptic_feedback_enabled', 'auto_fullscreen_enabled', 'sw_auto_update_enabled'
    ],
    number: [
        'game_volume', 'menu_volume', 'mfx_game_over_volume', 'play_sfx_volume',
        'pregame_volume', 'preview_volume', 'round_volume', 'sfx_volume', 'ui_volume',
        'master_volume', 'break_block_volume', 'sensitivity'
    ],
    integer: ['blocks_ahead_limit', 'blocks_behind_limit', 'max_fps'],
    string: [
        'graphics_quality', 'spawn_animation_mode', 'antialiasing_mode', 'fps_display_mode',
        'fps_sync_mode', 'selected_language', 'settings_font_size', 'scrollbar_mode',
        'selected_background', 'selected_ball_color', 'selected_ball_pattern',
        'selected_environment', 'selected_pulse_style', 'selected_boundary_particle_style'
    ]
};

function accountSettingKey(field) {
    if (field === 'is_relative_pc') return 'isRelativePC';
    return field.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

function validAccountSetting(field, type, value) {
    if (type === 'boolean') return typeof value === 'boolean';
    if (type === 'string') return typeof value === 'string' && value !== '';
    if (typeof value !== 'number' || !Number.isFinite(value)) return false;
    if (type === 'integer' && !Number.isInteger(value)) return false;
    if (field.endsWith('_volume')) return value >= 0 && value <= 1;
    if (field === 'sensitivity') return value >= 0.1 && value <= 5;
    if (field === 'blocks_ahead_limit') return value >= 4 && value <= 10;
    if (field === 'blocks_behind_limit') return value >= 0 && value <= 3;
    if (field === 'max_fps') return value >= 1 && value <= 360;
    return true;
}

function accountSettingsFromLocal() {
    const result = {};
    for (const [type, fields] of Object.entries(accountSettingFields)) {
        for (const field of fields) {
            const raw = localStorage.getItem(accountSettingKey(field));
            if (raw === null || raw === '' || (field === 'selected_language' && raw.startsWith('MEO_'))) continue;
            if (type === 'boolean') {
                if (raw !== 'true' && raw !== 'false') throw new Error(`Invalid setting: ${field}`);
                result[field] = raw === 'true';
            } else if (type === 'number' || type === 'integer') {
                const value = Number(raw);
                if (!validAccountSetting(field, type, value)) throw new Error(`Invalid setting: ${field}`);
                result[field] = value;
            } else {
                result[field] = raw;
            }
        }
    }
    return result;
}

function accountSettingsToLocal(settings) {
    if (!settings || typeof settings !== 'object') throw new Error('Missing account settings');
    const updates = [];
    for (const [type, fields] of Object.entries(accountSettingFields)) {
        for (const field of fields) {
            const group = Object.values(settings).find(value => value && typeof value === 'object' && Object.hasOwn(value, field));
            if (!group || group[field] === null || group[field] === '') continue;
            const value = group[field];
            if (!validAccountSetting(field, type, value)) throw new Error(`Invalid setting: ${field}`);
            updates.push([accountSettingKey(field), String(value)]);
        }
    }
    if (!updates.length) throw new Error('No supported account settings');
    const fps = updates.find(([key]) => key === 'fpsDisplayMode');
    if (fps) updates.push(['showFpsEnabled', String(fps[1] !== 'hidden')]);
    return updates;
}

function confirmSettingsSync(user, direction) {
    const vi = activeLang === 'vi';
    const token = localStorage.getItem('auth_token');
    const title = vi ? 'Đồng bộ cài đặt' : 'Sync settings';
    showCyberModal({
        title,
        message: direction === 'download'
            ? (vi ? 'Áp dụng cài đặt từ tài khoản sẽ ghi đè các mục tương ứng trên thiết bị và tải lại game. Tiếp tục?' : 'Apply account settings to this device and reload the game?')
            : (vi ? 'Ghi đè các mục cài đặt đã lưu trên tài khoản bằng cài đặt từ thiết bị?' : 'Overwrite saved account settings with this device’s settings?'),
        type: 'confirm',
        onConfirm: async () => {
            try {
                if (!token || localStorage.getItem('auth_token') !== token || String(getAuthUser().id) !== String(user.id)) throw new Error('Session changed');
                if (direction === 'upload') {
                    const data = accountSettingsFromLocal();
                    if (!Object.keys(data).length) throw new Error('No local settings');
                    await window.ApiService.updateSettings(user.id, data);
                } else {
                    const response = await window.ApiService.getMeForSettings();
                    const current = response.data?.data?.user || response.data?.data || response.data;
                    if (String(current?.id) !== String(user.id) || localStorage.getItem('auth_token') !== token) throw new Error('Session changed');
                    const updates = accountSettingsToLocal(current.setting);
                    for (const [key, value] of updates) localStorage.setItem(key, value);
                    window.location.reload();
                    return;
                }
                showCyberModal({ title, message: vi ? 'Đã lưu cài đặt lên tài khoản.' : 'Account settings saved.', type: 'alert' });
            } catch (error) {
                console.error('[Account] Settings sync failed:', error.message);
                showCyberModal({ title, message: vi ? 'Không thể đồng bộ cài đặt. Kiểm tra kết nối hoặc dữ liệu cài đặt.' : 'Could not sync settings. Check the connection or settings data.', type: 'alert' });
            }
        }
    });
}

function renderUpdateInfoState(user) {
    const container = document.getElementById('account-tab-content');
    if (!container) return;
    const vi = activeLang === 'vi';
    const formToken = localStorage.getItem('auth_token');

    container.innerHTML = `
        <div class="space-y-4 p-2">
            <h3 class="text-sm font-black text-cyan-400 font-orbitron uppercase tracking-wider text-center" data-i18n="account_update_info">${t('account_update_info')}</h3>
            <form id="form-update-info" class="space-y-3">
                <div>
                    <label class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1" data-i18n="account_username">${t('account_username')}</label>
                    <input type="text" id="update-username" value="${user.username || user.name || ''}" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all font-orbitron" readonly />
                </div>
                <div>
                    <label class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1" data-i18n="account_realname">${t('account_realname')}</label>
                    <input type="text" id="update-realname" value="${user.realname || ''}" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all font-orbitron" />
                </div>
                <div>
                    <label class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1" data-i18n="account_email">${t('account_email')}</label>
                    <input type="email" id="update-email" value="${user.email || ''}" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all font-orbitron" required />
                </div>
                <div>
                    <label class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1" data-i18n="account_phone">${t('account_phone')}</label>
                    <input type="text" id="update-phone" value="${user.phone || ''}" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all font-orbitron" />
                </div>
                <div>
                    <label for="update-identity-type" class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1">${vi ? 'Loại giấy tờ' : 'Identity type'}</label>
                    <select id="update-identity-type" class="w-full bg-black border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white font-orbitron">
                        <option value="">${vi ? 'Không thay đổi' : 'Do not change'}</option>
                        <option value="cccd">CCCD</option>
                        <option value="cmnd">CMND</option>
                        <option value="passport">${vi ? 'Hộ chiếu' : 'Passport'}</option>
                    </select>
                </div>
                <div>
                    <label for="update-identity-number" class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1">${vi ? 'Số CCCD / CMND / Hộ chiếu' : 'Identity number'}</label>
                    <input type="text" id="update-identity-number" maxlength="100" autocomplete="off" placeholder="${vi ? 'Để trống nếu không thay đổi' : 'Leave blank to keep unchanged'}" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all font-orbitron" />
                </div>
                <div>
                    <label for="update-age" class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1">${vi ? 'Tuổi' : 'Age'}</label>
                    <input type="text" id="update-age" disabled placeholder="${vi ? 'Đang phát triển, xin chờ' : 'Not supported by the backend'}" class="w-full bg-black/40 border border-gray-500/30 rounded-lg py-2.5 px-4 text-xs text-gray-400 font-orbitron" />
                </div>
                <div class="pt-2 border-t border-cyan-500/20">
                    <label class="text-[10px] text-red-400 uppercase tracking-widest font-orbitron ml-1" data-i18n="account_current_password">${t('account_current_password')}</label>
                    <input type="password" id="update-password" class="w-full bg-black/40 border border-red-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-red-400 transition-all font-orbitron" required />
                </div>
                <p id="update-info-status" role="status" class="text-xs text-red-400"></p>
                <div class="flex gap-2 pt-2">
                    <button type="button" id="btn-cancel-update" class="flex-1 py-2.5 text-xs font-bold text-gray-400 border border-gray-500/30 hover:bg-gray-800/20 rounded uppercase font-orbitron transition-all" data-i18n="btn_cancel">${t('btn_cancel')}</button>
                    <button type="submit" class="flex-1 py-2.5 text-xs font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded uppercase font-orbitron transition-all" data-i18n="account_update_info">${t('account_update_info')}</button>
                </div>
            </form>
        </div>
    `;

    document.getElementById('btn-cancel-update').addEventListener('click', () => {
        renderLoggedInState(user);
    });

    document.getElementById('form-update-info').addEventListener('submit', async (e) => {
        e.preventDefault();
        const status = document.getElementById('update-info-status');
        const password = document.getElementById('update-password');
        const typeInput = document.getElementById('update-identity-type');
        const type = typeInput.value;
        const number = document.getElementById('update-identity-number');
        const identityNumber = number.value.trim();
        const button = e.currentTarget.querySelector('button[type="submit"]');
        const token = localStorage.getItem('auth_token');
        status.textContent = '';
        if (!token || token !== formToken || String(getAuthUser()?.id) !== String(user.id)) {
            status.textContent = vi ? 'Phiên đăng nhập đã thay đổi. Vui lòng mở lại biểu mẫu.' : 'The session changed. Please reopen the form.';
            password.value = '';
            return;
        }
        if (!!type !== !!identityNumber) {
            status.textContent = vi ? 'Vui lòng chọn loại và nhập số giấy tờ, hoặc để trống cả hai.' : 'Choose an identity type and enter its number, or leave both blank.';
            return;
        }
        if (identityNumber) {
            const endpoint = new URL(API_BASE_URL, window.location.href);
            const localHttp = endpoint.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname);
            if (endpoint.protocol !== 'https:' && !localHttp) {
                status.textContent = vi ? 'Cần kết nối HTTPS để gửi thông tin định danh.' : 'HTTPS is required to send identity information.';
                password.value = '';
                return;
            }
        }
        const data = {
            realname: document.getElementById('update-realname').value,
            email: document.getElementById('update-email').value,
            phone: document.getElementById('update-phone').value,
            current_password: password.value
        };
        let identitySaved = false;
        button.disabled = true;
        try {
            if (identityNumber) {
                await window.ApiService.updateIdentity({
                    identity_type: type,
                    identity_number: identityNumber,
                    current_password: password.value
                });
                identitySaved = true;
                number.value = '';
                typeInput.value = '';
                if (localStorage.getItem('auth_token') !== token || String(getAuthUser()?.id) !== String(user.id)) {
                    status.textContent = vi
                        ? 'Đã lưu định danh, nhưng phiên đã thay đổi nên chưa cập nhật thông tin cá nhân.'
                        : 'Identity saved, but the session changed before the profile could be updated.';
                    return;
                }
            }
            await window.ApiService.updateUser(user.id, data);
            showCyberModal({ title: t('account_update_info') || "UPDATE INFO", message: t('account_update_success'), type: 'alert' });
            checkLoginStatus();
        } catch (error) {
            const detail = error.response?.data?.errors?.identity_number?.[0] ||
                error.response?.data?.errors?.current_password?.[0] ||
                error.response?.data?.message || t('account_update_error');
            status.textContent = identitySaved
                ? (vi ? `Đã lưu định danh, nhưng chưa cập nhật được thông tin cá nhân: ${detail}` : `Identity saved, but profile update failed: ${detail}`)
                : detail;
        } finally {
            password.value = '';
            if (identityNumber) number.value = '';
            button.disabled = false;
        }
    });

    if (typeof applyTranslations === 'function') applyTranslations();
}

function renderChangePasswordState(user) {
    const container = document.getElementById('account-tab-content');
    if (!container) return;

    container.innerHTML = `
        <div class="space-y-4 p-2">
            <h3 class="text-sm font-black text-cyan-400 font-orbitron uppercase tracking-wider text-center" data-i18n="account_change_password_title">${t('account_change_password_title')}</h3>
            <form id="form-change-password" class="space-y-3">
                <div>
                    <label class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1" data-i18n="account_current_password_label">${t('account_current_password_label')}</label>
                    <input type="password" id="change-current-password" class="w-full bg-black/40 border border-red-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-red-400 transition-all font-orbitron" required />
                </div>
                <div>
                    <label class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1" data-i18n="account_new_password">${t('account_new_password')}</label>
                    <input type="password" id="change-new-password" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all font-orbitron" required minlength="6" />
                </div>
                <div>
                    <label class="text-[10px] text-gray-400 uppercase tracking-widest font-orbitron ml-1" data-i18n="account_new_password_confirm">${t('account_new_password_confirm')}</label>
                    <input type="password" id="change-new-password-confirm" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all font-orbitron" required minlength="6" />
                </div>
                <div class="flex gap-2 pt-2">
                    <button type="button" id="btn-cancel-change-password" class="flex-1 py-2.5 text-xs font-bold text-gray-400 border border-gray-500/30 hover:bg-gray-800/20 rounded uppercase font-orbitron transition-all" data-i18n="btn_cancel">${t('btn_cancel')}</button>
                    <button type="submit" class="flex-1 py-2.5 text-xs font-bold text-purple-400 border border-purple-500/30 hover:bg-purple-950/20 rounded uppercase font-orbitron transition-all" data-i18n="account_btn_change_password">${t('account_btn_change_password')}</button>
                </div>
            </form>
        </div>
    `;

    document.getElementById('btn-cancel-change-password').addEventListener('click', () => {
        renderLoggedInState(user);
    });

    document.getElementById('form-change-password').addEventListener('submit', async (e) => {
        e.preventDefault();

        const current_password = document.getElementById('change-current-password').value;
        const password = document.getElementById('change-new-password').value;
        const password_confirmation = document.getElementById('change-new-password-confirm').value;
        const btnSubmit = e.target.querySelector('button[type="submit"]');

        if (password !== password_confirmation) {
            const msg = t('account_password_mismatch');
            showCyberModal({ title: t('account_change_password_title'), message: msg, type: 'alert' });
            return;
        }

        if (current_password === password) {
            const msg = t('account_password_same_as_current');
            showCyberModal({ title: t('account_change_password_title'), message: msg, type: 'alert' });
            return;
        }

        try {
            btnSubmit.innerText = t('msg_loading');
            btnSubmit.disabled = true;

            await window.ApiService.changePassword({
                current_password,
                password,
                password_confirmation
            });

            showCyberModal({ title: t('account_change_password_title'), message: t('account_change_password_success'), type: 'alert' });
            renderLoggedInState(user);
        } catch (error) {
            const status = error.response?.status;
            const responseData = error.response?.data;
            const looksLikeRawTranslationKey = (str) => typeof str === 'string' && /^[a-z0-9_]+(\.[a-z0-9_]+)+$/i.test(str.trim());

            let msg = t('account_change_password_error');

            if (status === 400) {
                msg = t('account_current_password_incorrect');
            } else if (responseData?.errors) {
                const firstField = Object.keys(responseData.errors)[0];
                const firstMsg = firstField ? responseData.errors[firstField]?.[0] : null;
                if (firstMsg && !looksLikeRawTranslationKey(firstMsg)) msg = firstMsg;
            } else if (responseData?.message && !looksLikeRawTranslationKey(responseData.message)) {
                msg = responseData.message;
            }

            showCyberModal({ title: t('account_change_password_title'), message: msg, type: 'alert' });
        } finally {
            btnSubmit.innerText = t('account_btn_change_password');
            btnSubmit.disabled = false;
        }
    });

    if (typeof applyTranslations === 'function') applyTranslations();
}

function renderSwitchAccountState(currentUser) {
    const container = document.getElementById('account-tab-content');
    if (!container) return;

    // Nếu chưa có danh sách hoặc tài khoản hiện tại chưa nằm trong danh sách, lưu vào
    const currentToken = localStorage.getItem('auth_token');
    const currentTokenExp = localStorage.getItem('auth_token_exp');
    if (currentUser && (currentUser.id || currentUser.email) && currentToken) {
        saveAccountToSavedList(currentUser, currentToken, currentTokenExp);
    }

    const updatedList = getSavedAccounts();

    let listHtml = '';
    if (updatedList.length === 0) {
        listHtml = `<p class="text-xs text-gray-500 text-center py-6 font-orbitron font-bold uppercase" data-i18n="account_switcher_empty">${t('account_switcher_empty') || 'Chưa có tài khoản nào được lưu trên thiết bị này.'}</p>`;
    } else {
        updatedList.forEach(acc => {
            const isActive = currentUser && (
                (currentUser.id && acc.id && String(currentUser.id) === String(acc.id)) ||
                (currentUser.email && acc.email && currentUser.email.toLowerCase() === acc.email.toLowerCase()) ||
                (currentUser.username && acc.username && currentUser.username === acc.username)
            );
            const needsLogin = !acc.token || (acc.tokenExp && Date.now() > parseInt(acc.tokenExp, 10));

            let activeBadgeHtml = '';
            if (isActive) {
                activeBadgeHtml = `
                    <span class="px-2.5 py-1 text-[9px] font-bold text-green-400 bg-green-950/60 border border-green-500/40 rounded uppercase font-orbitron tracking-wider" data-i18n="account_switcher_active">${t('account_switcher_active') || 'ĐANG SỬ DỤNG'}</span>
                `;
            } else if (needsLogin) {
                activeBadgeHtml = `
                    <button data-id="${acc.id}" class="btn-login-needed px-3 py-1.5 text-[10px] font-bold text-yellow-400 border border-yellow-500/40 hover:bg-yellow-900/40 rounded font-orbitron uppercase transition-all shadow-[0_0_8px_rgba(234,179,8,0.2)]" data-i18n="account_switcher_login_needed">
                        ${t('account_switcher_login_needed') || 'LOGIN NEEDED'}
                    </button>
                `;
            } else {
                activeBadgeHtml = `
                    <button data-id="${acc.id}" class="btn-select-account px-3 py-1.5 text-[10px] font-bold text-cyan-400 border border-cyan-500/40 hover:bg-cyan-900/40 rounded font-orbitron uppercase transition-all shadow-[0_0_8px_rgba(6,182,212,0.2)]" data-i18n="account_switcher_logged_in">
                        ${t('account_switcher_logged_in') || 'LOGGED IN'}
                    </button>
                `;
            }

            listHtml += `
                <div class="flex items-center justify-between bg-black/40 border ${isActive ? 'border-cyan-400/60 shadow-[0_0_12px_rgba(34,211,238,0.2)]' : 'border-cyan-500/20'} p-3 rounded-xl transition-all hover:border-cyan-500/40 mb-2">
                    <div class="flex items-center gap-3 min-w-0 pr-2">
                        <div class="w-10 h-10 rounded-full bg-cyan-950/80 border border-cyan-400/40 flex items-center justify-center shrink-0">
                            <svg class="w-5 h-5 text-cyan-400" fill="currentColor" viewBox="0 0 20 20">
                                <path fill-rule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clip-rule="evenodd"></path>
                            </svg>
                        </div>
                        <div class="min-w-0">
                            <h4 class="text-xs font-bold text-white font-orbitron truncate uppercase">${acc.username || acc.realname || 'PLAYER'}</h4>
                            <p class="text-[10px] text-gray-400 font-orbitron truncate">${acc.email || ''}</p>
                        </div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        ${activeBadgeHtml}
                        ${!isActive ? `
                            <button data-id="${acc.id}" class="btn-remove-saved-account p-1 text-gray-500 hover:text-red-400 transition-colors" title="${t('account_switcher_remove_title') || 'Xóa tài khoản khỏi máy'}">
                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                            </button>
                        ` : ''}
                    </div>
                </div>
            `;
        });
    }

    container.innerHTML = `
        <div class="space-y-4 p-2 animate-fade-in">
            <div class="flex items-center justify-between border-b border-cyan-500/20 pb-3">
                <h3 class="text-xs font-bold text-cyan-400 font-orbitron uppercase tracking-wider flex items-center gap-2">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                    <span data-i18n="account_switcher_title">${t('account_switcher_title') || 'CHUYỂN ĐỔI TÀI KHOẢN'}</span>
                </h3>
                <button id="btn-back-to-account" class="text-[10px] text-gray-400 hover:text-cyan-300 font-orbitron uppercase transition-colors">← <span data-i18n="btn_back_menu">${t('btn_back_menu') || 'QUAY LẠI'}</span></button>
            </div>

            <div class="space-y-2 max-h-[280px] overflow-y-auto pr-1 custom-scrollbar">
                ${listHtml}
            </div>

            <div class="pt-2 border-t border-cyan-500/20 flex flex-col gap-2">
                <button id="btn-add-account" class="w-full py-2.5 text-xs font-bold text-cyan-400 border border-cyan-500/40 hover:bg-cyan-950/30 rounded-lg uppercase font-orbitron transition-all flex items-center justify-center gap-2 shadow-[0_0_10px_rgba(6,182,212,0.15)]">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"></path></svg>
                    <span data-i18n="account_switcher_login_other">${t('account_switcher_login_other') || 'ĐĂNG NHẬP TÀI KHOẢN KHÁC'}</span>
                </button>
            </div>
        </div>
    `;

    document.getElementById('btn-back-to-account')?.addEventListener('click', () => {
        const cachedUser = getAuthUser();
        if (cachedUser && (cachedUser.id || cachedUser.email)) {
            renderLoggedInState(cachedUser);
        } else {
            renderLoggedOutState();
        }
    });

    document.getElementById('btn-add-account')?.addEventListener('click', () => {
        const currentToken = localStorage.getItem('auth_token');
        const currentExp = localStorage.getItem('auth_token_exp');
        const currentUser = getAuthUser();
        const prevSession = currentToken ? { token: currentToken, tokenExp: currentExp, user: currentUser } : null;

        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_token_exp');
        localStorage.removeItem('auth_user');
        renderLoggedOutState(true, prevSession);
    });

    // Sự kiện chọn chuyển đổi sang tài khoản khác
    container.querySelectorAll('.btn-select-account').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const rawId = e.currentTarget.dataset.id;
            const savedList = getSavedAccounts();
            const targetAcc = savedList.find(a => String(a.id) === String(rawId));
            if (targetAcc && targetAcc.token) {
                localStorage.setItem('auth_token', targetAcc.token);
                localStorage.setItem('auth_token_exp', targetAcc.tokenExp);
                localStorage.setItem('auth_user', JSON.stringify(targetAcc.user));
                
                // Tự động kéo dữ liệu từ Server của tài khoản vừa chọn về thiết bị (Tránh xung đột/bug với data tài khoản cũ)
                if (targetAcc.user && targetAcc.user.id) {
                    await syncServerDataToLocal(targetAcc.user.id);
                }

                checkLoginStatus(false, true);

                if (typeof showCyberModal === 'function') {
                    showCyberModal({
                        title: t('account_switcher_switched_title') || "ĐÃ CHUYỂN TÀI KHOẢN",
                        message: `${t('account_switcher_switched_msg') || 'Đã đăng nhập thành công vào tài khoản'} <strong class="text-cyan-400">${targetAcc.username}</strong>!`,
                        type: 'alert'
                    });
                }
            }
        });
    });

    // Sự kiện xóa tài khoản đã lưu khỏi danh sách thiết bị
    container.querySelectorAll('.btn-remove-saved-account').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const rawId = e.currentTarget.dataset.id;
            removeSavedAccount(rawId);
            renderSwitchAccountState(currentUser);
        });
    });

    // Sự kiện yêu cầu đăng nhập lại cho tài khoản đã hết hạn token
    container.querySelectorAll('.btn-login-needed').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const rawId = e.currentTarget.dataset.id;
            const savedList = getSavedAccounts();
            const targetAcc = savedList.find(a => String(a.id) === String(rawId));
            if (targetAcc) {
                renderLoggedOutState(true, null, targetAcc.username || targetAcc.email || '');
            }
        });
    });

    if (typeof applyTranslations === 'function') applyTranslations();
}

function goToLoggedOutOrSwitchState() {
    const savedList = getSavedAccounts();
    if (savedList.length > 0) {
        renderSwitchAccountState(null);
    } else {
        renderLoggedOutState();
    }
}

function renderLoggedOutState(canGoBack = false, previousSession = null, prefillUsername = '') {
    const container = document.getElementById('account-tab-content');
    if (!container) return;

    const savedAccounts = getSavedAccounts();
    const showBack = canGoBack;

    container.innerHTML = `
        <div class="space-y-4 p-2 animate-fade-in">
            <div class="flex items-center justify-between border-b border-cyan-500/20 pb-3">
                <h3 class="text-xs font-bold text-cyan-400 font-orbitron uppercase tracking-wider flex items-center gap-2">
                    <span data-i18n="account_login">${t('account_login')}</span>
                </h3>
                ${showBack ? `
                    <button id="btn-back-from-login" class="text-[10px] text-gray-400 hover:text-cyan-300 font-orbitron uppercase transition-colors">← <span data-i18n="btn_back_menu">${t('btn_back_menu') || 'QUAY LẠI'}</span></button>
                ` : ''}
            </div>

            <form id="form-login" class="space-y-3">
                <div>
                    <input type="text" id="login-username" value="${prefillUsername}" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="account_username_email" placeholder="${t('account_username_email')}" required />
                </div>
                <div>
                    <input type="password" id="login-password" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="account_password" placeholder="${t('account_password')}" required />
                </div>
                <div class="flex justify-end mt-1">
                    <button type="button" id="btn-forgot-password" class="text-[10px] text-cyan-400 hover:text-cyan-300 font-orbitron underline" data-i18n="forgot_password_link">${t('forgot_password_link')}</button>
                </div>
                <button type="submit" class="w-full py-2.5 text-xs font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded uppercase font-orbitron transition-all mt-2" data-i18n="account_login">${t('account_login')}</button>
            </form>
            <div class="border-t border-cyan-500/20 pt-4 mt-4 text-center">
                <p class="text-[10px] text-gray-500 mb-2 font-orbitron" data-i18n="account_no_account_yet">${t('account_no_account_yet')}</p>
                <button id="btn-go-register" class="w-full py-2 text-[10px] font-bold text-gray-400 border border-gray-600/30 hover:bg-gray-800/20 rounded uppercase font-orbitron transition-all" data-i18n="account_register">${t('account_register')}</button>
            </div>
        </div>
    `;

    if (showBack) {
        document.getElementById('btn-back-from-login')?.addEventListener('click', () => {
            if (previousSession && previousSession.token) {
                localStorage.setItem('auth_token', previousSession.token);
                localStorage.setItem('auth_token_exp', previousSession.tokenExp);
                localStorage.setItem('auth_user', JSON.stringify(previousSession.user));
                renderSwitchAccountState(previousSession.user);
            } else if (savedAccounts.length > 0) {
                const activeAcc = savedAccounts.find(a => a.token === localStorage.getItem('auth_token')) || savedAccounts[0];
                if (activeAcc && activeAcc.token) {
                    localStorage.setItem('auth_token', activeAcc.token);
                    localStorage.setItem('auth_token_exp', activeAcc.tokenExp);
                    localStorage.setItem('auth_user', JSON.stringify(activeAcc.user));
                    renderSwitchAccountState(activeAcc.user);
                } else {
                    renderSwitchAccountState(null);
                }
            } else {
                checkLoginStatus();
            }
        });
    }

    document.getElementById('form-login').addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;
        try {
            const btnSubmit = e.target.querySelector('button[type="submit"]');
            btnSubmit.innerText = t('msg_loading');
            btnSubmit.disabled = true;

            await window.ApiService.login({ username, password });

            // Lưu thời hạn 30 ngày cho phiên đăng nhập
            const expTime = Date.now() + 30 * 24 * 60 * 60 * 1000;
            localStorage.setItem('auth_token_exp', expTime.toString());

            // Lấy thông tin user
            const response = await window.ApiService.getMe();
            const userData = response.data?.data?.user || response.data?.data || response.data;
            if (userData) {
                localStorage.setItem('auth_user', JSON.stringify(userData));
                const token = localStorage.getItem('auth_token');
                saveAccountToSavedList(userData, token, expTime.toString());
            }

            // Fetch dữ liệu từ server
            let serverScores = [];
            try {
                const scoreRes = await window.ApiService.getScores({ user_id: userData.id, limit: 1000 });
                serverScores = scoreRes.data?.data || scoreRes.data || [];
            } catch (err) { }

            // Đọc dữ liệu local
            let localScores = [];
            try {
                const db = typeof getDB === 'function' ? await getDB() : (typeof initDB === 'function' ? await initDB() : null);
                if (db) {
                    const tx = db.transaction("highScores", "readonly");
                    const store = tx.objectStore("highScores");
                    localScores = await new Promise((resolve) => {
                        const req = store.getAll();
                        req.onsuccess = () => resolve(req.result || []);
                        req.onerror = () => resolve([]);
                    });
                }
            } catch (err) { }

            // Legacy per-difficulty records cannot be mapped back to a raw server score.
            const syncLocalToRemote = async () => {
                if (localScores.length) console.warn('[Score] Kỷ lục cũ được giữ trên thiết bị, không tự động gửi lên backend mới.');
            };

            if (serverScores.length > 0) {
                const modalHtml = `
                    <div class="text-left space-y-3 mb-2 mt-2">
                        <p class="text-xs text-gray-300 leading-relaxed">${t('choose_data_source_desc')}</p>
                        <p class="text-xs text-yellow-300">${typeof activeLang !== 'undefined' && activeLang === 'vi' ? 'Điểm cũ theo độ khó được giữ trên thiết bị và không tự động gửi lên máy chủ mới.' : 'Legacy difficulty scores stay on this device and are not automatically uploaded to the new server.'}</p>
                        <div class="flex gap-2">
                            <div class="flex-1 bg-cyan-950/30 border border-cyan-500/30 p-3 rounded-lg text-center shadow-[0_0_10px_rgba(6,182,212,0.1)]">
                                <h4 class="text-cyan-400 font-bold text-[11px] uppercase tracking-wider" data-i18n="choose_data_from_device">${t('choose_data_from_device')}</h4>
                                <p class="text-[10px] text-gray-400 mt-1.5 uppercase font-orbitron"><span data-i18n="lbl_records">${t('lbl_records')}</span> <span class="text-white font-bold text-xs">${localScores.length}</span></p>
                            </div>
                            <div class="flex-1 bg-pink-950/30 border border-pink-500/30 p-3 rounded-lg text-center shadow-[0_0_10px_rgba(236,72,153,0.1)]">
                                <h4 class="text-pink-400 font-bold text-[11px] uppercase tracking-wider" data-i18n="choose_data_from_server">${t('choose_data_from_server')}</h4>
                                <p class="text-[10px] text-gray-400 mt-1.5 uppercase font-orbitron"><span data-i18n="lbl_records">${t('lbl_records')}</span> <span class="text-white font-bold text-xs">${serverScores.length}</span></p>
                            </div>
                        </div>
                    </div>
                `;

                if (typeof showCyberModal === 'function') {
                    showCyberModal({
                        title: t('choose_data_source_title'),
                        message: modalHtml,
                        type: 'confirm',
                        confirmText: t('btn_use_server'),
                        cancelText: t('btn_use_device'),
                        onConfirm: async () => {
                            try {
                                const db = typeof getDB === 'function' ? await getDB() : await initDB();
                                const tx = db.transaction("highScores", "readwrite");
                                const store = tx.objectStore("highScores");

                                const mergedScores = {};
                                serverScores.forEach(s => {
                                    if (s.game_mode && s.game_mode !== 'hopper') return;
                                    if (typeof playlist !== 'undefined') {
                                        const rawBeatmapId = s.beatmap_id ?? s.beatmapId ?? s.song_id ?? s.songId ?? s.map_id ?? s.beatmap?.id ?? s.song?.id ?? s.beatmap?.beatmap_id;
                                        const targetBeatmapId = (rawBeatmapId !== undefined && rawBeatmapId !== null) ? String(rawBeatmapId) : null;
                                        if (!targetBeatmapId) return;

                                        const songIndex = playlist.findIndex(p => {
                                            if (typeof isSongMatchingBeatmapId === 'function') {
                                                return isSongMatchingBeatmapId(p, targetBeatmapId);
                                            }
                                            return String(p.id) === targetBeatmapId || String(p.id) === `id_${targetBeatmapId}`;
                                        });
                                        if (songIndex !== -1) {
                                            if (!mergedScores[songIndex]) {
                                                mergedScores[songIndex] = {
                                                    easyScore: 0, easyPassed: false,
                                                    normalScore: 0, normalPassed: false,
                                                    rageScore: 0, ragePassed: false,
                                                    asianScore: 0, asianPassed: false
                                                };
                                            }

                                            const easyVal = parseInt(s.easy_mode_score, 10) || 0;
                                            const normVal = s.game_mode ? 0 : (parseInt(s.score, 10) || 0);
                                            const hardVal = parseInt(s.hard_mode_score ?? s.rage_score, 10) || 0;
                                            const asianVal = parseInt(s.asian_mode_score, 10) || 0;

                                            if (easyVal > mergedScores[songIndex].easyScore) mergedScores[songIndex].easyScore = easyVal;
                                            if (normVal > mergedScores[songIndex].normalScore) mergedScores[songIndex].normalScore = normVal;
                                            if (hardVal > mergedScores[songIndex].rageScore) mergedScores[songIndex].rageScore = hardVal;
                                            if (asianVal > mergedScores[songIndex].asianScore) mergedScores[songIndex].asianScore = asianVal;

                                            if (s.is_easy_mode_passed) mergedScores[songIndex].easyPassed = true;
                                            if (s.is_normal_mode_passed ?? s.is_normal_passed ?? s.is_passed) mergedScores[songIndex].normalPassed = true;
                                            if (s.is_hard_mode_passed ?? s.is_rage_mode_passed) mergedScores[songIndex].ragePassed = true;
                                            if (s.is_asian_mode_passed) mergedScores[songIndex].asianPassed = true;
                                        }
                                    }
                                });

                                Object.keys(mergedScores).forEach(songIdxStr => {
                                    const songIdx = parseInt(songIdxStr, 10);
                                    const ms = mergedScores[songIdx];
                                    
                                    const req = store.get(songIdx);
                                    req.onsuccess = () => {
                                        const existing = req.result || { songIndex: songIdx };
                                        
                                        if (ms.easyPassed) existing.isEasyModePassed = true;
                                        if (ms.normalPassed) existing.isNormalModePassed = true;
                                        if (ms.ragePassed) existing.isRageModePassed = true;
                                        if (ms.asianPassed) existing.isAsianModePassed = true;

                                        if (ms.easyScore > 0) existing.easyScore = btoa(ms.easyScore.toString());
                                        if (ms.normalScore > 0) existing.score = btoa(ms.normalScore.toString());
                                        if (ms.rageScore > 0) existing.rageScore = btoa(ms.rageScore.toString());
                                        if (ms.asianScore > 0) existing.asianScore = btoa(ms.asianScore.toString());

                                        store.put(existing);

                                        if (typeof playlist !== 'undefined' && playlist[songIdx]) {
                                            const targetSong = playlist[songIdx];
                                            if (ms.easyPassed) targetSong.is_easy_mode_passed = true;
                                            if (ms.normalPassed) targetSong.is_normal_mode_passed = true;
                                            if (ms.ragePassed) targetSong.is_hard_mode_passed = true;
                                            if (ms.asianPassed) targetSong.is_asian_mode_passed = true;
                                            if (ms.easyPassed || ms.normalPassed || ms.ragePassed || ms.asianPassed) targetSong.is_passed = true;
                                        }
                                    };
                                });
                            } catch (e) { }
                            checkLoginStatus(false, true);
                        },
                        onCancel: async () => {
                            syncLocalToRemote();
                            checkLoginStatus(false, true);
                        }
                    });
                } else checkLoginStatus(false, true);
            } else {
                syncLocalToRemote();
                showCyberModal({ title: t('account_login') || "LOGIN", message: t('account_login_success'), type: 'alert' });
                checkLoginStatus(false, true);
            }
        } catch (error) {
            const msg = error.response?.data?.message || t('account_login_error');
            showCyberModal({ title: t('account_login') || "LOGIN", message: msg, type: 'alert' });
        } finally {
            const btnSubmit = e.target.querySelector('button[type="submit"]');
            if (btnSubmit) {
                btnSubmit.innerText = t('account_login');
                btnSubmit.disabled = false;
            }
        }
    });

    document.getElementById('btn-forgot-password').addEventListener('click', () => {
        renderForgotPasswordState();
    });

    document.getElementById('btn-go-register').addEventListener('click', () => {
        renderRegisterState();
    });

    if (typeof applyTranslations === 'function') applyTranslations();
}

function renderRegisterState() {
    const container = document.getElementById('account-tab-content');
    if (!container) return;

    container.innerHTML = `
        <div class="space-y-4 p-2 animate-fade-in">
            <div class="flex items-center justify-between border-b border-cyan-500/20 pb-3">
                <h3 class="text-xs font-bold text-cyan-400 font-orbitron uppercase tracking-wider flex items-center gap-2">
                    <span data-i18n="account_register">${t('account_register')}</span>
                </h3>
                <button id="btn-back-from-register" class="text-[10px] text-gray-400 hover:text-cyan-300 font-orbitron uppercase transition-colors">← <span data-i18n="btn_back_menu">${t('btn_back_menu') || 'QUAY LẠI'}</span></button>
            </div>
            <form id="form-register" class="space-y-3">
                <div>
                    <input type="text" id="register-username" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="account_username" placeholder="${t('account_username')}" required />
                </div>
                <div>
                    <input type="email" id="register-email" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="account_email" placeholder="${t('account_email')}" required />
                </div>
                <div>
                    <input type="password" id="register-password" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="account_password" placeholder="${t('account_password')}" required />
                </div>
                <button type="submit" class="w-full py-2.5 text-xs font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded uppercase font-orbitron transition-all mt-2" data-i18n="account_register">${t('account_register')}</button>
            </form>
            <div class="border-t border-cyan-500/20 pt-4 mt-4 text-center">
                <p class="text-[10px] text-gray-500 mb-2 font-orbitron" data-i18n="account_no_account_yet">${t('account_no_account_yet')}</p>
                <button id="btn-go-login" class="w-full py-2 text-[10px] font-bold text-gray-400 border border-gray-600/30 hover:bg-gray-800/20 rounded uppercase font-orbitron transition-all" data-i18n="account_login">${t('account_login')}</button>
            </div>
        </div>
    `;

    document.getElementById('form-register').addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('register-username').value;
        const email = document.getElementById('register-email').value;
        const password = document.getElementById('register-password').value;
        const btnSubmit = e.target.querySelector('button[type="submit"]');

        try {
            btnSubmit.innerText = t('msg_loading');
            btnSubmit.disabled = true;

            // 1. Đăng ký tài khoản mới
            await window.ApiService.register({ username, email, password });

            // 2. Tự động đăng nhập ngay sau khi đăng ký thành công
            await window.ApiService.login({ username: email, password: password });

            // 3. Xử lý logic sau đăng nhập
            const expTime = Date.now() + 30 * 24 * 60 * 60 * 1000;
            localStorage.setItem('auth_token_exp', expTime.toString());

            const response = await window.ApiService.getMe();
            const userData = response.data?.data?.user || response.data?.data || response.data;
            if (userData) localStorage.setItem('auth_user', JSON.stringify(userData));

            showCyberModal({ title: t('account_register') || "REGISTER", message: t('account_register_success'), type: 'alert' });
            checkLoginStatus(false, true);

        } catch (error) {
            const msg = error.response?.data?.message || t('account_register_error');
            showCyberModal({ title: t('account_register') || "REGISTER", message: msg, type: 'alert' });
        } finally {
            if (btnSubmit) {
                btnSubmit.innerText = t('account_register');
                btnSubmit.disabled = false;
            }
        }
    });

    document.getElementById('btn-go-login').addEventListener('click', () => {
        renderLoggedOutState();
    });

    document.getElementById('btn-back-from-register')?.addEventListener('click', () => {
        renderLoggedOutState();
    });

    if (typeof applyTranslations === 'function') applyTranslations();
}

function renderForgotPasswordState() {
    const container = document.getElementById('account-tab-content');
    if (!container) return;

    container.innerHTML = `
        <div class="space-y-4 p-2">
            <h3 class="text-sm font-black text-cyan-400 font-orbitron uppercase tracking-wider text-center" data-i18n="forgot_pass_title">${t('forgot_pass_title')}</h3>
            <form id="form-forgot-password" class="space-y-3">
                <p class="text-[11px] text-gray-400 text-center font-orbitron mb-2" data-i18n="forgot_pass_desc">${t('forgot_pass_desc')}</p>
                <div>
                    <input type="email" id="forgot-email" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="forgot_email_placeholder" placeholder="${t('forgot_email_placeholder')}" required />
                </div>
                <button type="submit" class="w-full py-2.5 text-xs font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded uppercase font-orbitron transition-all mt-2" data-i18n="forgot_btn_send">${t('forgot_btn_send')}</button>
            </form>
            <div class="border-t border-cyan-500/20 pt-4 mt-4 text-center">
                <button id="btn-back-login" class="w-full py-2 text-[10px] font-bold text-gray-400 border border-gray-600/30 hover:bg-gray-800/20 rounded uppercase font-orbitron transition-all" data-i18n="account_login">${t('account_login')}</button>
            </div>
            <div class="text-center mt-2">
                <button id="btn-have-token" type="button" class="text-[10px] text-cyan-400 hover:text-cyan-300 font-orbitron underline" data-i18n="forgot_btn_have_token">${t('forgot_btn_have_token')}</button>
            </div>
        </div>
    `;

    document.getElementById('form-forgot-password').addEventListener('submit', async (e) => {
        e.preventDefault();
        const emailInput = document.getElementById('forgot-email');
        const email = emailInput ? emailInput.value.trim() : '';
        const btnSubmit = e.target.querySelector('button[type="submit"]');

        if (!email) return;

        try {
            btnSubmit.innerText = t('forgot_btn_sending');
            btnSubmit.disabled = true;

            // Gọi API yêu cầu cấp mã OTP qua email
            await window.ApiService.forgotPassword({ email });

            showCyberModal({ title: t('forgot_pass_title'), message: t('forgot_send_success'), type: 'alert' });
            
            // Chuyển tiếp sang màn hình Reset mật khẩu đồng thời truyền sẵn email vừa nhập qua
            renderResetPasswordState(email, "");
        } catch (error) {
            const msg = error.response?.data?.message || t('forgot_send_error');
            showCyberModal({ title: t('error_title'), message: msg, type: 'alert' });
        } finally {
            btnSubmit.innerText = t('forgot_btn_send');
            btnSubmit.disabled = false;
        }
    });

    document.getElementById('btn-back-login').addEventListener('click', () => {
        renderLoggedOutState();
    });

    document.getElementById('btn-have-token').addEventListener('click', () => {
        renderResetPasswordState("", "");
    });

    if (typeof applyTranslations === 'function') applyTranslations();
}

function renderResetPasswordState(prefillEmail = "", prefillToken = "") {
    const container = document.getElementById('account-tab-content');
    if (!container) return;

    container.innerHTML = `
        <div class="space-y-4 p-2">
            <h3 class="text-sm font-black text-cyan-400 font-orbitron uppercase tracking-wider text-center" data-i18n="reset_pass_title">${t('reset_pass_title')}</h3>
            <form id="form-reset-password" class="space-y-3">
                <p class="text-[11px] text-gray-400 text-center font-orbitron mb-2" data-i18n="reset_pass_desc">${t('reset_pass_desc')}</p>
                <div>
                    <input type="email" id="reset-email" value="${prefillEmail}" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="reset_email_placeholder" placeholder="${t('reset_email_placeholder')}" required />
                </div>
                <div>
                    <input type="text" id="reset-token" value="${prefillToken}" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="reset_token_placeholder" placeholder="${t('reset_token_placeholder')}" required />
                </div>
                <div>
                    <input type="password" id="reset-password" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="reset_password_placeholder" placeholder="${t('reset_password_placeholder')}" required />
                </div>
                <div>
                    <input type="password" id="reset-password-confirm" class="w-full bg-black/40 border border-cyan-500/30 rounded-lg py-2.5 px-4 text-xs text-white focus:outline-none focus:border-cyan-400 transition-all placeholder:text-gray-600 font-orbitron" data-i18n-placeholder="reset_password_confirm_placeholder" placeholder="${t('reset_password_confirm_placeholder')}" required />
                </div>
                <button type="submit" class="w-full py-2.5 text-xs font-bold text-cyan-400 border border-cyan-500/30 hover:bg-cyan-950/20 rounded uppercase font-orbitron transition-all mt-2" data-i18n="reset_pass_title">${t('reset_pass_title')}</button>
            </form>
            <div class="border-t border-cyan-500/20 pt-4 mt-4 text-center">
                <button id="btn-back-login" class="w-full py-2 text-[10px] font-bold text-gray-400 border border-gray-600/30 hover:bg-gray-800/20 rounded uppercase font-orbitron transition-all" data-i18n="account_login">${t('account_login')}</button>
            </div>
        </div>
    `;

    document.getElementById('form-reset-password').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('reset-email').value.trim();
        const token = document.getElementById('reset-token').value.trim();
        const password = document.getElementById('reset-password').value;
        const password_confirmation = document.getElementById('reset-password-confirm').value;
        const btnSubmit = e.target.querySelector('button[type="submit"]');

        try {
            btnSubmit.innerText = t('reset_btn_submitting');
            btnSubmit.disabled = true;

            // Đồng bộ tên trường: Gán 'token' ở giao diện vào khóa 'otp' để gửi về Laravel
            await window.ApiService.resetPassword({
                email,
                otp: token, 
                password,
                password_confirmation
            });

            showCyberModal({ title: t('success_title'), message: t('reset_success'), type: 'alert' });
            
            // Đổi mật khẩu thành công, quay về giao diện Đăng nhập
            renderLoggedOutState();
        } catch (error) {
            const msg = error.response?.data?.message || t('reset_error');
            showCyberModal({ title: t('error_title'), message: msg, type: 'alert' });
        } finally {
            btnSubmit.innerText = t('reset_pass_title');
            btnSubmit.disabled = false;
        }
    });

    document.getElementById('btn-back-login').addEventListener('click', () => {
        renderLoggedOutState();
    });

    if (typeof applyTranslations === 'function') applyTranslations();
}

