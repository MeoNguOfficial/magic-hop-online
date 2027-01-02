// ============================================================
//  player-data.js — Xuất / nhập dữ liệu người chơi (.bin) đã mã hóa
//  Phụ thuộc: account.js (accountSettingsFromLocal, accountSettingsToLocal)
//  Lưu ý: khóa nằm trong client nên chỉ chống xem/sửa file thông thường.
//  Không dùng crypto.subtle vì game có thể chạy qua HTTP.
// ============================================================

const PlayerData = (() => {
    const MAGIC = [0x4D, 0x48, 0x50, 0x44, 1]; // "MHPD" + version
    const NONCE_SIZE = 16;
    const TAG_SIZE = 32;
    const MAX_FILE_SIZE = 2 * 1024 * 1024;
    const SCORE_FIELDS = ['easyScore', 'score', 'rageScore', 'asianScore'];
    const PASS_FIELDS = ['isEasyModePassed', 'isNormalModePassed', 'isRageModePassed', 'isAsianModePassed'];
    const K = new Uint32Array([
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);

    const utf8 = text => new TextEncoder().encode(text);

    function concat(...parts) {
        const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
        let offset = 0;
        for (const part of parts) {
            result.set(part, offset);
            offset += part.length;
        }
        return result;
    }

    function sha256(data) {
        const blocks = new Uint8Array(Math.ceil((data.length + 9) / 64) * 64);
        blocks.set(data);
        blocks[data.length] = 0x80;
        const view = new DataView(blocks.buffer);
        view.setUint32(blocks.length - 4, (data.length * 8) >>> 0);
        view.setUint32(blocks.length - 8, Math.floor(data.length / 0x20000000));

        const hash = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
        const w = new Uint32Array(64);
        const rotr = (x, n) => (x >>> n) | (x << (32 - n));
        for (let offset = 0; offset < blocks.length; offset += 64) {
            for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
            for (let i = 16; i < 64; i++) {
                const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
                const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
                w[i] = w[i - 16] + s0 + w[i - 7] + s1;
            }
            let [a, b, c, d, e, f, g, h] = hash;
            for (let i = 0; i < 64; i++) {
                const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
                const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
                h = g; g = f; f = e; e = (d + t1) >>> 0;
                d = c; c = b; b = a; a = (t1 + t2) >>> 0;
            }
            [a, b, c, d, e, f, g, h].forEach((value, i) => { hash[i] += value; });
        }
        const digest = new Uint8Array(32);
        const out = new DataView(digest.buffer);
        hash.forEach((value, i) => out.setUint32(i * 4, value));
        return digest;
    }

    function hmac(key, data) {
        const pad = byte => {
            const block = new Uint8Array(64).fill(byte);
            key.forEach((value, i) => { block[i] ^= value; });
            return block;
        };
        return sha256(concat(pad(0x5c), sha256(concat(pad(0x36), data))));
    }

    const deriveKey = purpose => sha256(utf8(`MagicHop:PlayerData:v1:${purpose}`));

    // SHA-256 counter keystream; gọi lại lần nữa để giải mã
    function applyCipher(data, nonce) {
        const seed = concat(deriveKey('encrypt'), nonce, new Uint8Array(4));
        const counter = new DataView(seed.buffer, seed.length - 4);
        const result = new Uint8Array(data.length);
        for (let offset = 0; offset < data.length; offset += 32) {
            counter.setUint32(0, offset / 32);
            const stream = sha256(seed);
            for (let i = 0; i < 32 && offset + i < data.length; i++) result[offset + i] = data[offset + i] ^ stream[i];
        }
        return result;
    }

    function encode(payload) {
        const nonce = crypto.getRandomValues(new Uint8Array(NONCE_SIZE));
        const body = concat(new Uint8Array(MAGIC), nonce, applyCipher(utf8(JSON.stringify(payload)), nonce));
        return concat(body, hmac(deriveKey('mac'), body));
    }

    function decrypt(bytes) {
        const start = MAGIC.length + NONCE_SIZE;
        if (bytes.length <= start + TAG_SIZE || MAGIC.some((value, i) => bytes[i] !== value)) throw new Error('format');
        const body = bytes.subarray(0, bytes.length - TAG_SIZE);
        const tag = bytes.subarray(bytes.length - TAG_SIZE);
        if (hmac(deriveKey('mac'), body).some((value, i) => value !== tag[i])) throw new Error('tampered');
        const nonce = body.subarray(MAGIC.length, start);
        return JSON.parse(new TextDecoder().decode(applyCipher(body.subarray(start), nonce)));
    }

    function decode(bytes) {
        if (bytes.length > MAX_FILE_SIZE) throw new Error('format');
        return decrypt(bytes);
    }

    function readScore(value) {
        if (typeof value === 'number') return value;
        if (!value) return 0;
        try {
            return parseInt(atob(value), 10) || 0;
        } catch (error) {
            return parseInt(value, 10) || 0;
        }
    }

    function songs() {
        return typeof playlist !== 'undefined' && Array.isArray(playlist) ? playlist : [];
    }

    function beatmapIdOf(song) {
        if (!song) return null;
        const id = typeof getBeatmapIdFromSong === 'function' ? getBeatmapIdFromSong(song) : song.id;
        return id === undefined || id === null || id === '' ? null : String(id);
    }

    async function openScoreStore(mode) {
        const db = typeof getDB === 'function' ? await getDB() : await initDB();
        return db.transaction('highScores', mode);
    }

    async function collect(user) {
        const transaction = await openScoreStore('readonly');
        const records = await new Promise((resolve, reject) => {
            const request = transaction.objectStore('highScores').getAll();
            request.onsuccess = () => resolve(request.result || []);
            request.onerror = () => reject(request.error);
        });
        return {
            account: { id: String(user.id), username: String(user.username) },
            exportedAt: new Date().toISOString(),
            settings: accountSettingsFromLocal(),
            scores: records.map(record => {
                const match = typeof record.songIndex === 'string' && /^(\d+):(piano|shooter)$/.exec(record.songIndex);
                const songIndex = match ? Number(match[1]) : record.songIndex;
                const entry = { songIndex, beatmapId: beatmapIdOf(songs()[songIndex]) };
                if (match) entry.gameMode = match[2];
                for (const field of SCORE_FIELDS) entry[field] = readScore(record[field]);
                for (const field of PASS_FIELDS) entry[field] = record[field] === true;
                return entry;
            })
        };
    }

    function assertOwner(payload, user) {
        if (!payload?.account || !user?.id || !user.username
            || payload.account.id !== String(user.id) || payload.account.username !== String(user.username)) {
            throw new Error('account');
        }
    }

    function validate(payload, user) {
        assertOwner(payload, user);
        const validScore = value => Number.isSafeInteger(value) && value >= 0;
        if (!payload.settings || typeof payload.settings !== 'object' || !Array.isArray(payload.scores)
            || payload.scores.some(entry => !entry || !validScore(entry.songIndex)
                || (entry.gameMode !== undefined && !['piano', 'shooter'].includes(entry.gameMode))
                || SCORE_FIELDS.some(field => !validScore(entry[field])))) {
            throw new Error('format');
        }
        return payload;
    }

    // Không bao giờ hạ kỷ lục đang có trên thiết bị
    async function apply(payload, user) {
        validate(payload, user);
        const updates = Object.keys(payload.settings).length ? accountSettingsToLocal({ local: payload.settings }) : [];

        const list = songs();
        const entries = [];
        for (const entry of payload.scores) {
            let songIndex = entry.songIndex;
            if (entry.beatmapId) {
                songIndex = list.findIndex(song => beatmapIdOf(song) === entry.beatmapId);
                if (songIndex < 0) continue;
            }
            entries.push({ ...entry, songIndex });
        }

        const transaction = await openScoreStore('readwrite');
        const store = transaction.objectStore('highScores');
        await new Promise((resolve, reject) => {
            transaction.oncomplete = resolve;
            transaction.onerror = transaction.onabort = () => reject(transaction.error);
            for (const entry of entries) {
                const key = entry.gameMode ? `${entry.songIndex}:${entry.gameMode}` : entry.songIndex;
                const request = store.get(key);
                request.onsuccess = () => {
                    const record = request.result || { songIndex: key };
                    for (const field of SCORE_FIELDS) {
                        record[field] = btoa(String(Math.max(readScore(record[field]), entry[field])));
                    }
                    for (const field of PASS_FIELDS) record[field] = record[field] === true || entry[field] === true;
                    store.put(record);
                };
            }
        });
        for (const [key, value] of updates) localStorage.setItem(key, value);
        return { imported: entries.length, skipped: payload.scores.length - entries.length };
    }

    return { encode, decode, collect, validate, apply, sha256 };
})();
window.PlayerData = PlayerData;

function showPlayerDataError(error) {
    const vi = activeLang === 'vi';
    const messages = {
        account: vi ? 'File này thuộc tài khoản khác. Chỉ nhập được khi đúng ID và username.' : 'This file belongs to another account. Both ID and username must match.',
        tampered: vi ? 'File bị hỏng hoặc đã bị chỉnh sửa.' : 'The file is damaged or has been modified.',
        format: vi ? 'File không đúng định dạng dữ liệu người chơi.' : 'Not a valid player data file.'
    };
    console.error('[PlayerData]', error.message);
    showCyberModal({
        title: vi ? 'Dữ liệu người chơi' : 'Player data',
        message: messages[error.message] || (vi ? 'Không thể xử lý dữ liệu người chơi.' : 'Could not process player data.'),
        type: 'alert'
    });
}

async function exportPlayerData(user) {
    try {
        const content = PlayerData.encode(await PlayerData.collect(user));
        const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `magichop_${String(user.username).replace(/[^\w-]+/g, '_')}.bin`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
        showPlayerDataError(error);
    }
}

async function importPlayerData(user, file) {
    if (!file) return;
    const vi = activeLang === 'vi';
    try {
        const payload = PlayerData.validate(PlayerData.decode(new Uint8Array(await file.arrayBuffer())), user);
        showCyberModal({
            title: vi ? 'Nhập dữ liệu' : 'Import data',
            message: vi ? 'Cài đặt trên thiết bị sẽ bị ghi đè, kỷ lục giữ mức cao hơn, sau đó tải lại game. Tiếp tục?' : 'Settings will be overwritten, higher scores are kept, then the game reloads. Continue?',
            type: 'confirm',
            onConfirm: async () => {
                try {
                    await PlayerData.apply(payload, user);
                    window.location.reload();
                } catch (error) {
                    showPlayerDataError(error);
                }
            }
        });
    } catch (error) {
        showPlayerDataError(error);
    }
}
