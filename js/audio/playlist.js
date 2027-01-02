const MENU_BGM_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/new-bg-menu.mp3";

function normalizeBeats(beats) {
    if (typeof window !== 'undefined' && window.BeatmapFormat && typeof window.BeatmapFormat.normalizeBeatsArray === 'function') {
        return window.BeatmapFormat.normalizeBeatsArray(beats, false);
    }
    if (!beats) return null;
    let arr = null;
    if (Array.isArray(beats)) {
        arr = beats;
    } else if (typeof beats === 'string') {
        const trimmed = beats.trim();
        if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
            try {
                arr = JSON.parse(trimmed);
            } catch (e) { }
        }
        if (!arr) {
            arr = trimmed.split(',').map(s => s.trim());
        }
    }
    if (Array.isArray(arr)) {
        return arr.map(item => {
            if (Array.isArray(item)) {
                if (item.length === 1) {
                    const single = Number(item[0]);
                    return (!isNaN(single) && single >= 0) ? [single] : null;
                }
                const start = Number(item[0]);
                const end = Number(item[item.length - 1]);
                if (!isNaN(start) && !isNaN(end) && end > start && start >= 0) {
                    return [start, end];
                }
                return (!isNaN(start) && start >= 0) ? start : null;
            }
            const n = Number(item);
            return (!isNaN(n) && n >= 0) ? n : null;
        }).filter(item => item !== null).sort((a, b) => {
            const timeA = Array.isArray(a) ? a[0] : a;
            const timeB = Array.isArray(b) ? b[0] : b;
            return timeA - timeB;
        });
    }
    return null;
}
window.normalizeBeats = normalizeBeats;

function isVortexBeat(b) {
    return Array.isArray(b) && b.length === 1 && typeof b[0] === 'number' && !isNaN(b[0]);
}
window.isVortexBeat = isVortexBeat;

function getBeatmapIdFromSong(song) {
    if (!song) return null;
    if (song.id !== undefined && song.id !== null && song.id !== '') return `id_${song.id}`;
    if (song.beatmap_id !== undefined && song.beatmap_id !== null && song.beatmap_id !== '') return `id_${song.beatmap_id}`;
    
    // Chỉ trích xuất số nếu đúng mẫu music_X.json của beatmap
    const beatmapUrl = song.beatmapUrl || song.lazyUrl;
    if (beatmapUrl && typeof beatmapUrl === 'string') {
        const match = beatmapUrl.match(/music_(\d+)\.json/i);
        if (match) return `music_${match[1]}`;
        return `bm_${beatmapUrl}`;
    }
    if (song.url && typeof song.url === 'string') {
        return `url_${song.url}`;
    }
    const name = song.name || song.title || '';
    const artist = song.artist || '';
    if (name) return `name_${name}_${artist}`;
    return null;
}
window.getBeatmapIdFromSong = getBeatmapIdFromSong;

function isSongMatchingBeatmapId(song, targetId) {
    if (!song || targetId === undefined || targetId === null || targetId === '') return false;

    const tStr = String(targetId).trim();
    if (!tStr) return false;
    const tClean = tStr.replace(/^(id_|bm_)/, '');

    // 1. So khớp trực tiếp song.id hoặc song.beatmap_id
    if (song.id !== undefined && song.id !== null && song.id !== '') {
        const sId = String(song.id).trim();
        if (sId === tStr || sId === tClean || `id_${sId}` === tStr) return true;
    }
    if (song.beatmap_id !== undefined && song.beatmap_id !== null && song.beatmap_id !== '') {
        const sBmId = String(song.beatmap_id).trim();
        if (sBmId === tStr || sBmId === tClean || `id_${sBmId}` === tStr) return true;
    }

    // 2. So khớp qua getBeatmapIdFromSong(song)
    if (typeof getBeatmapIdFromSong === 'function') {
        const bId = getBeatmapIdFromSong(song);
        if (bId) {
            const bIdStr = String(bId).trim();
            if (bIdStr === tStr) return true;
            const bIdClean = bIdStr.replace(/^(id_|bm_)/, '');
            if (bIdClean === tStr || bIdClean === tClean) return true;
            if (bIdStr === `music_${tClean}` || bIdStr === `music_${tStr}`) return true;
            if (tStr === `music_${bIdClean}` || tClean === `music_${bIdClean}`) return true;
        }
    }

    // 3. So khớp qua beatmapUrl / lazyUrl
    const bUrl = song.beatmapUrl || song.lazyUrl;
    if (bUrl && typeof bUrl === 'string') {
        if (bUrl === tStr || bUrl === tClean) return true;
        const matchMusic = bUrl.match(/music_(\d+)\.json/i);
        if (matchMusic && (matchMusic[1] === tClean || matchMusic[1] === tStr || `music_${matchMusic[1]}` === tStr)) {
            return true;
        }
        const matchBm = bUrl.match(/beatmap_(\d+)\.json/i);
        if (matchBm && (matchBm[1] === tClean || matchBm[1] === tStr || `id_${matchBm[1]}` === tStr)) {
            return true;
        }
    }

    return false;
}
window.isSongMatchingBeatmapId = isSongMatchingBeatmapId;

let playlistSource =
    [
        {
            name: "Dash",
            artist: "MDK",
            beatmapUrl: "beatmap/music_1.json"
        },
        {
            name: "Grossy Chill",
            artist: "Unknown",
            beatmapUrl: "beatmap/music_2.json"
        },
        {
            name: "Kawaikute Gomen (feat. chutan (cv saori hayami)) Hachimi Version",
            artist: "Unknown",
            beatmapUrl: "beatmap/music_3.json"
        },
        {
            name: "Stereo Madness Everyend style",
            artist: "ForeverBound, Dimrain47",
            beatmapUrl: "beatmap/music_4.json"
        },
        {
            name: "Rock It",
            artist: "PetrenjMusic",
            beatmapUrl: "beatmap/music_5.json"
        },
        {
            name: "Last Time",
            artist: "Killrude",
            beatmapUrl: "beatmap/music_6.json"
        },
        {
            name: "Sugar Crush Instrument",
            artist: "Bemax",
            beatmapUrl: "beatmap/music_7.json"
        },
        {
            name: "Girl Power",
            artist: "Dedicated Beats",
            beatmapUrl: "beatmap/music_8.json"
        },
        {
            name: "Pump da Club",
            artist: "Lost Harmories",
            beatmapUrl: "beatmap/music_9.json"
        },
        {
            name: "Symphony Heartbeat",
            artist: "Tape Machines feat. NeiNei",
            beatmapUrl: "beatmap/music_10.json"
        },
        {
            name: "A song with Fire in The Hole",
            artist: "m.s.v",
            beatmapUrl: "beatmap/music_11.json"
        },
        {
            name: "Cycles (Beta Version)",
            artist: "DJVJ, Community Cover",
            beatmapUrl: "beatmap/music_12.json"
        },
        {
            name: "A song with only Air Detected",
            artist: "m.s.v",
            beatmapUrl: "beatmap/music_13.json"
        },
        {
            name: "Thần Tài đến - Hachimi version",
            artist: "Unknown",
            beatmapUrl: "beatmap/music_14.json"
        },
        {
            name: "We wish your a Merry Christmas Funk",
            artist: "VHM4d",
            beatmapUrl: "beatmap/music_15.json"
        },
        {
            name: "Happy New Year Remix",
            artist: "Unknown",
            beatmapUrl: "beatmap/music_16.json"
        },
        {
            name: "Baby Shark Mufin Remix",
            artist: "Trap Music",
            beatmapUrl: "beatmap/music_17.json"
        },
        {
            name: "Japandee Remix",
            artist: "Japandee",
            beatmapUrl: "beatmap/music_18.json"
        },
        {
            name: "Awakening Short",
            artist: "Defqwop",
            beatmapUrl: "beatmap/music_19.json"
        },
        {
            name: "My Heart Short",
            artist: "Different Heaven, EH!DE",
            beatmapUrl: "beatmap/music_20.json"
        },
        {
            name: "The Spectre Full",
            artist: "Alan Walker",
            beatmapUrl: "beatmap/music_21.json"
        },
        {
            name: "Alone",
            artist: "Marshmello",
            beatmapUrl: "beatmap/music_22.json"
        },
        {
            name: "APT Boom Boom (Mix Version)",
            artist: "ROSÉ & Bruno Mars, Vengaboys",
            beatmapUrl: "beatmap/music_23.json"
        },
        {
            name: "The Spectre",
            artist: "Alan Walker",
            beatmapUrl: "beatmap/music_24.json"
        },
        {
            name: "Emotional EDM",
            artist: "7KEYS",
            beatmapUrl: "beatmap/music_25.json"
        },
        {
            name: "Got Me Feelings (Emotional EDM Full)",
            artist: "7KEYS",
            beatmapUrl: "beatmap/music_26.json"
        },
        {
            name: "sd_bbb (The Best Day)",
            artist: "Patricia Taxxon",
            beatmapUrl: "beatmap/music_27.json"
        },
        {
            name: "Castle",
            artist: "Got Me Harddope, Clarx",
            beatmapUrl: "beatmap/music_28.json"
        },
        {
            name: "Reality",
            artist: "Lost Frequencies",
            beatmapUrl: "beatmap/music_29.json"
        },
        {
            name: "Boogie",
            artist: "Joyful, Фрози, Zachz Winner",
            beatmapUrl: "beatmap/music_30.json"
        },
        {
            name: "Can't Slow Down",
            artist: "Reaktor Productions",
            beatmapUrl: "beatmap/music_31.json"
        },
        {
            name: "Witch Doctor",
            artist: "Cartoons",
            beatmapUrl: "beatmap/music_32.json"
        },
        {
            name: "If I Was Your Girlfriend",
            artist: "Mondays, Lucy",
            beatmapUrl: "beatmap/music_33.json"
        },
        {
            name: "Inspired Dubstep",
            artist: "Unknown",
            beatmapUrl: "beatmap/music_34.json"
        },
        {
            name: "Angels",
            artist: "Reaktor Productions",
            beatmapUrl: "beatmap/music_35.json"
        },
        {
            name: "Power Upbeat Rock",
            artist: "Unknown",
            beatmapUrl: "beatmap/music_36.json"
        },
        {
            name: "A song with Chicken Jockey",
            artist: "m.s.v",
            beatmapUrl: "beatmap/music_37.json"
        },
        {
            name: "TRILLIUM HARDTEKK",
            artist: "S3RL",
            beatmapUrl: "beatmap/music_38.json"
        },
        {
            name: "Movitation Indie Rock",
            artist: "Eternety Music",
            beatmapUrl: "beatmap/music_39.json"
        },
        {
            name: "Electroman Adventures Everyend Style",
            artist: "Waterflame, Dimrain47",
            beatmapUrl: "beatmap/music_40.json"
        },
        {
            name: "Aleph-0",
            artist: "Leaf",
            warning_alert: "Level nhịp dồn dập, có thể gây lag cho máy yếu",
            beatmapUrl: "beatmap/music_41.json"
        },
        {
            name: "Trillium (feat. Sara)",
            artist: "S3RL, Sara",
            beatmapUrl: "beatmap/music_42.json"
        },
        {
            name: "Never Be Alone",
            artist: "TheFatRat",
            beatmapUrl: "beatmap/music_43.json"
        },
        {
            name: "Custom music 1",
            artist: "Unknown",
            beatmapUrl: "beatmap/music_44.json"
        },
        {
            name: "Ai đưa em về",
            artist: "TIA",
            beatmapUrl: "beatmap/music_45.json"
        },
        {
            name: "Drum Tết",
            artist: "MeoNguOfficial",
            beatmapUrl: "beatmap/music_46.json"
        },
        {
            name: "Camedansen Custom Remix",
            artist: "Unknown",
            beatmapUrl: "beatmap/music_47.json"
        },
        {
            name: "HACHIMI MAMBO FUNK",
            artist: "36 KINGDOM",
            beatmapUrl: "beatmap/music_48.json"
        },
        {
            name: "Dead of the Night",
            artist: "Hallmore",
            beatmapUrl: "beatmap/music_49.json"
        },
        {
            name: "NOTHING TO LOSE",
            artist: "TWISTED",
            beatmapUrl: "beatmap/music_50.json"
        },
        {
            name: "Felix Navidad Remix",
            artist: "Unknown",
            beatmapUrl: "beatmap/music_51.json"
        },
        {
            name: "Delícia Tchu Tcha Tcha",
            artist: "Mike Noonlight",
            beatmapUrl: "beatmap/music_52.json"
        },
        {
            name: "Fast Rap 1",
            artist: "Yuno Miles",
            beatmapUrl: "beatmap/music_53.json"
        },
        {
            name: "TÌNH BẠN DIỆU KỲ",
            artist: "AMEE, RICKY STAR, LĂNG LD",
            beatmapUrl: "beatmap/music_54.json"
        },
        {
            name: "Custom Music 2",
            artist: "Unknown Artist",
            beatmapUrl: "beatmap/music_55.json"
        },
        {
            name: "Booyah Olé",
            artist: "Garena Free Fire, Selva, Brian Cohen",
            beatmapUrl: "beatmap/music_56.json"
        },
        {
            name: "The FIFA World Cup 26™ Theme",
            artist: "FIFA Sound",
            beatmapUrl: "beatmap/music_57.json"
        },
        {
            name: "Stick Together",
            artist: "Elijah N",
            beatmapUrl: "beatmap/music_58.json"
        },
        {
            name: "Monody",
            artist: "TheFatRat",
            beatmapUrl: "beatmap/music_59.json"
        },
        {
            name: "Như có Bác Hồ trong niềm vui đại thắng",
            artist: "Arrix Remix",
            warning_alert: "Level chỉ mang tính giải trí, không có mục đích chính trị",
            beatmapUrl: "beatmap/music_60.json"
        },
        {
            name: "Epic Dubstep Sport (Short Version)",
            artist: "MS Record",
            beatmapUrl: "beatmap/music_61.json"
        },
        {
            name: "Bang Bang Bang lil yappaminus b remix",
            artist: "lil yappa, BBpanzu",
            beatmapUrl: "beatmap/music_62.json"
        },
        {
            name: "LUNA BALA",
            artist: "Yb Wasg'ood, Ariis",
            beatmapUrl: "beatmap/music_63.json"
        },
        {
            name: "Crazy Frog",
            artist: "Axel",
            beatmapUrl: "beatmap/music_64.json"
        },
        {
            name: "Hai Phút Hơn",
            artist: "Pháo Music",
            beatmapUrl: "beatmap/music_65.json"
        },
        {
            name: "Custom Music 3",
            artist: "Unknown Artist",
            beatmapUrl: "beatmap/music_66.json"
        },
        {
            name: "Ai đưa em về - Minecraft Remix Edition",
            artist: "Unknown Artist",
            beatmapUrl: "beatmap/music_67.json"
        },
        {
            name: "Feelings Remix",
            artist: "Diviners & Azertion",
            beatmapUrl: "beatmap/music_68.json"
        },
        {
            name: "DJ As It's Your Last",
            artist: "Blackpink",
            beatmapUrl: "beatmap/music_69.json"
        },
        {
            name: "Lighters",
            artist: "Galantis, David Guetta",
            beatmapUrl: "beatmap/music_70.json"
        },
    ];
let playlist = [];
let nextCursor = null;
let hasMore = true;
let isLoadingMore = false;
let currentSearchTerm = '';
async function refreshPlaylist(search = '', forceRefresh = true, options = {}) {
    nextCursor = null;
    hasMore = true;
    isLoadingMore = false;
    currentSearchTerm = search || '';
    if (typeof playlistRenderStartIndex !== 'undefined') {
        playlistRenderStartIndex = 0;
    }

    // Khi người dùng yêu cầu làm mới và đang có mạng, luôn xóa cache API /beatmaps để kéo bản mới nhất từ Server
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    if (forceRefresh && isOnline && typeof window.deleteApiCache === 'function') {
        await window.deleteApiCache('/beatmaps');
    }

    await loadPlaylistData(search, forceRefresh, options);

    if (!options.skipRender && typeof renderSongList === 'function') {
        renderSongList(search, currentPlaylistIndices);
    }
}
window.refreshPlaylist = refreshPlaylist;



window.mergeIntoPlaylist = function (newMaps) {
    if (!Array.isArray(newMaps) || newMaps.length === 0) return [];

    // LỌC BỎ NGAY LẬP TỨC CÁC PHẦN TỬ RÁC (KHÔNG CÓ TÊN BÀI HÁT)
    const validRawMaps = newMaps.filter(item => Boolean(item && typeof item === 'object' && (item.name || item.title)));
    if (validRawMaps.length === 0) return [];

    const processedMaps = validRawMaps.map(item => {
        const songName = String(item.title || item.name || '').trim();
        if (!songName) return null;

        const normalized = normalizeBeats(item.beats);
        const songId = item.id !== undefined && item.id !== null ? item.id : (typeof getBeatmapIdFromSong === 'function' ? getBeatmapIdFromSong(item) : null);
        
        // Kiểm tra đúng link JSON của beatmap, tuyệt đối không dùng link mp3 của audio (file_url) làm beatmapUrl
        const beatmapCandidate = item.beatmap_url || item.beatmapUrl;
        const isDeadLocalhost = typeof beatmapCandidate === 'string' && (beatmapCandidate.includes('127.0.0.1') || beatmapCandidate.includes('localhost') || beatmapCandidate.includes(':9091'));
        const isExternalJsonBeatmap = !isDeadLocalhost && typeof beatmapCandidate === 'string' && (beatmapCandidate.startsWith('http://') || beatmapCandidate.startsWith('https://')) && beatmapCandidate.includes('.json');
        // Định danh key lưu trữ trong OPFS / IndexedDB (chuẩn hóa dạng beatmap_ID.json, loại bỏ hoàn toàn link localhost giả lập)
        const finalBeatmapUrl = isExternalJsonBeatmap ? beatmapCandidate : (songId ? `beatmap_${songId}.json` : (isDeadLocalhost ? null : (beatmapCandidate || null)));

        const dayShow = item.day_show ?? item.date_show ?? null;
        const dayHide = item.day_hide ?? item.time_hide ?? null;

        const isVerified = item.verified === true || item.verified === 1 || item.verified === 'true' || item.verified === 'verified';
        let copyrightStatus = item.copyright_status || null;
        if (isVerified && (!copyrightStatus || copyrightStatus.toLowerCase() === 'verified')) {
            copyrightStatus = 'No copyright';
        }

        return {
            ...item,
            id: songId,
            name: songName,
            title: songName,
            artist: item.artist ? String(item.artist).trim() : "Unknown",
            url: item.url || item.file_url || item.audioUrl || item.song || '',
            beats: normalized,
            beatmapUrl: finalBeatmapUrl,
            day_show: dayShow,
            day_hide: dayHide,
            date_show: dayShow,
            time_hide: dayHide,
            is_available: item.is_available ?? true,
            warning_alert: item.warning_alert || null,
            copyright_status: copyrightStatus,
            verified: isVerified,
            updated_at: item.updated_at || null
        };
    }).filter(Boolean);

    const resultIndices = [];

    processedMaps.forEach(newMap => {
        const targetIdStr = getBeatmapIdFromSong(newMap);
        let existingIndex = playlist.findIndex(m => getBeatmapIdFromSong(m) === targetIdStr);
        const hasBeats = newMap.beats && Array.isArray(newMap.beats) && newMap.beats.length > 0;
        const validLazyUrl = newMap.beatmapUrl;

        // Lưu beatmap vào OPFS 'json' và IndexedDB 'json_cache' nếu đã có dữ liệu beats hợp lệ
        if (hasBeats && validLazyUrl && typeof cacheJson === 'function') {
            cacheJson(validLazyUrl, {
                beats: newMap.beats,
                bpm: newMap.bpm,
                speed: newMap.speed,
                no_fake_block: newMap.no_fake_block === true
            });
        }

        if (existingIndex === -1) {
            const newSong = {
                ...newMap,
                lazyUrl: validLazyUrl,
                loaded: hasBeats, // Nếu có beats từ DB thì coi như đã load
                isLoading: false,
                beats: hasBeats ? newMap.beats : [0, 1, 2, 3],
                no_fake_block: newMap.no_fake_block === true
            };
            playlist.push(newSong);
            existingIndex = playlist.length - 1;
        } else {
            // TỐI ƯU: Chỉ cập nhật các trường thay đổi từ DB, giữ nguyên beats/loaded/audio/scores đã cache
            const existing = playlist[existingIndex];
            const updatedFields = {};
            let hasChanged = false;

            const dbFields = [
                'name', 'title', 'artist', 'url', 'genre', 'bpm', 'speed',
                'copyright_status', 'verified', 'warning_alert', 'is_available', 'no_fake_block',
                'day_show', 'day_hide', 'date_show', 'time_hide', 'updated_at'
            ];

            dbFields.forEach(field => {
                if (newMap[field] !== undefined && newMap[field] !== existing[field]) {
                    updatedFields[field] = newMap[field];
                    hasChanged = true;
                }
            });

            if (validLazyUrl && validLazyUrl !== existing.lazyUrl) {
                updatedFields.lazyUrl = validLazyUrl;
                hasChanged = true;
            }

            // Nếu DB có trường updated_at và nó khác với cache hiện tại,
            // nghĩa là backend đã thay đổi beat hoặc file, ta cần xóa cache cũ để tải lại.
            // QUAN TRỌNG: Chỉ xóa cache khi ONLINE. Tuyệt đối không xóa khi OFFLINE!
            const isOnlineMode = typeof navigator === 'undefined' || navigator.onLine;
            if (isOnlineMode && newMap.updated_at && existing.updated_at && newMap.updated_at !== existing.updated_at) {
                if (typeof deleteSongCache === 'function') {
                    console.log(`[Playlist] Bài hát ${existing.name} đã được cập nhật trên server, tiến hành xóa cache cũ...`);
                    deleteSongCache(existing.url, existing.lazyUrl);
                }
                updatedFields.loaded = false; // Bắt buộc load lại khi chơi
                hasChanged = true;
            }

            if (hasBeats && JSON.stringify(newMap.beats) !== JSON.stringify(existing.beats)) {
                updatedFields.beats = newMap.beats;
                updatedFields.loaded = true;
                hasChanged = true;
            }

            // Cờ passed chỉ được chuyển từ false sang true, dữ liệu API không được ghi đè mất kết quả vừa chơi
            ['is_normal_mode_passed', 'is_passed'].forEach(field => {
                if (newMap[field] && !existing[field]) {
                    updatedFields[field] = true;
                    hasChanged = true;
                }
            });

            if (hasChanged) {
                Object.assign(existing, updatedFields);
            }
        }
        resultIndices.push(existingIndex);
    });

    return resultIndices;
};

function isCurrentUserAdmin() {
    try {
        if (typeof getAuthUser === 'function') {
            const u = getAuthUser();
            return !!(u && (u.role === 'admin' || u.is_admin === 1 || u.is_admin === true || u.is_admin === '1' || u.id === 1));
        }
    } catch (e) {}
    return false;
}
window.isCurrentUserAdmin = isCurrentUserAdmin;

async function loadPlaylistData(search = '', forceRefresh = false, options = {}) {
    let indices = [];
    let syncError = null;
    currentSearchTerm = search;
    nextCursor = null;
    hasMore = false;
    isLoadingMore = false;
    const isAdmin = isCurrentUserAdmin();
    const isBrowserOffline = (typeof navigator !== 'undefined' && !navigator.onLine);

    // 1. SERVER TRƯỚC (Network-First): Nếu thiết bị có mạng và có ApiService, LUÔN gọi trực tiếp Server API
    if (!isBrowserOffline && window.ApiService && typeof window.ApiService.getPublicBeatmaps === 'function') {
        try {
            const params = {};
            if (isAdmin) {
                params.mode = 'admin';
            }
            if (search) params.search = search;
            if (window.selectedArtistFilter) params.artist = window.selectedArtistFilter;
            if (window.selectedGenreFilter) params.genre = window.selectedGenreFilter;
            if (window.selectedCopyrightFilter) params.copyright_status = window.selectedCopyrightFilter;

            const reqOptions = forceRefresh ? { forceRefresh: true, headers: { 'X-Force-Refresh': 'true' } } : {};
            const apiResponse = await ApiService.getPublicBeatmaps(params, reqOptions);
            
            if (apiResponse.data?.meta) {
                nextCursor = apiResponse.data.meta.next_cursor ?? null;
                hasMore = Boolean(apiResponse.data.meta.has_more && nextCursor !== null);
            }

            // Lưu filter_options từ API vào biến toàn cục để dropdown dùng
            if (
                apiResponse.data?.filter_options &&
                !search &&
                !window.selectedArtistFilter &&
                !window.selectedGenreFilter &&
                !window.selectedCopyrightFilter
            ) {
                window.apiFilterOptions = apiResponse.data.filter_options;
            }

            const rawList = apiResponse.data?.data || apiResponse.data || [];
            const newMaps = (Array.isArray(rawList) ? rawList : []).filter(m => Boolean(m && typeof m === 'object' && (m.name || m.title)));

            if (newMaps.length > 0) {
                indices = window.mergeIntoPlaylist(newMaps);
                const sourceText = apiResponse.isCached ? "Cache/IndexedDB" : "Server API";
                console.log(`[Playlist] [Server First] Đã nạp ${indices.length} bài hát từ ${sourceText}.` + (isAdmin ? " (Mode Admin)" : ""));
                if (typeof window.updateConnectionStatusIndicator === 'function') {
                    window.updateConnectionStatusIndicator(apiResponse.isCached ? 'cache' : 'server');
                }

                // Lưu/cập nhật vào IndexedDB & OPFS để dùng khi offline
                if (typeof cachePlaylistToDB === 'function' && !search) {
                    cachePlaylistToDB(newMaps);
                }

                // Tự động đồng bộ beatmaps có beats vào OPFS json và IndexedDB json_cache
                if (typeof cacheJson === 'function') {
                    newMaps.forEach(m => {
                        if (m.beats && (m.id || m.beatmap_url || m.beatmapUrl)) {
                            const normalized = normalizeBeats(m.beats);
                            if (normalized && normalized.length > 4) {
                                const isExt = typeof m.beatmap_url === 'string' && (m.beatmap_url.startsWith('http://') || m.beatmap_url.startsWith('https://')) && m.beatmap_url.includes('.json');
                                const bmKey = isExt ? m.beatmap_url : (m.id ? `beatmap_${m.id}.json` : (m.beatmap_url || null));
                                if (bmKey) {
                                    cacheJson(bmKey, {
                                        beats: normalized,
                                        bpm: m.bpm,
                                        speed: m.speed,
                                        no_fake_block: m.no_fake_block === true
                                    });
                                }
                            }
                        }
                    });
                }

                // Đồng bộ cờ passed từ server cho các bài nhạc vừa tải
                if (typeof window.preloadBackendAndPassedStatusOnStartup === 'function') {
                    window.preloadBackendAndPassedStatusOnStartup();
                }
            }
        } catch (e) {
            syncError = e;
            console.warn("[Playlist] Gọi Server API thất bại, chuyển sang nạp Cache sau:", e);
        }
    }

    // 2. CACHE SAU (Fallback): Nếu browser offline HOẶC gọi Server API thất bại HOẶC không lấy được bài nào từ server
    if (indices.length === 0) {
        if (typeof window.updateConnectionStatusIndicator === 'function') {
            window.updateConnectionStatusIndicator('cache');
        }
        if (typeof getCachedPlaylistFromDB === 'function') {
            try {
                const cachedMaps = await getCachedPlaylistFromDB();
                if (cachedMaps && Array.isArray(cachedMaps) && cachedMaps.length > 0) {
                    const validCached = cachedMaps.filter(m => Boolean(m && typeof m === 'object' && (m.name || m.title)));
                    if (validCached.length > 0) {
                        indices = window.mergeIntoPlaylist(validCached);
                        console.log(`[Playlist] [Cache Fallback] Đã nạp ${validCached.length} bài từ Offline Cache (${isBrowserOffline ? 'Browser Offline' : 'Server Error'}).`);
                        hasMore = false;
                        nextCursor = null;
                    }
                }
            } catch (e) {
                console.warn("[Playlist] Đọc cache offline thất bại:", e);
            }
        }
    }

    // 3. DEFAULT BACKUP: Nếu cả server lẫn cache đều chưa có, nạp playlistSource mặc định
    if (indices.length === 0 && !search && typeof playlistSource !== 'undefined' && Array.isArray(playlistSource)) {
        const sourceIndices = window.mergeIntoPlaylist(playlistSource);
        if (sourceIndices && sourceIndices.length > 0) {
            indices = sourceIndices;
            console.log(`[Playlist] [Built-in Fallback] Đã nạp ${indices.length} bài mặc định từ playlistSource.`);
        }
    }

    currentPlaylistIndices = indices.length > 0 ? indices : currentPlaylistIndices;

    // Tự động cập nhật render danh sách ra giao diện
    if (!options?.skipRender && typeof renderSongList === 'function') {
        renderSongList(search, currentPlaylistIndices);
    }

    // Chỉ ném lỗi nếu forceRefresh và không lấy được bài nào từ cả Server lẫn Cache Offline
    if (forceRefresh && syncError && indices.length === 0) {
        throw syncError;
    }

    return currentPlaylistIndices;
}


async function loadMoreSongs() {
    if (isLoadingMore || !hasMore || !nextCursor) {
        if (typeof window.updateSongInfiniteSentinel === 'function') {
            window.updateSongInfiniteSentinel();
        }
        return;
    }

    isLoadingMore = true;
    if (typeof window.updateSongInfiniteSentinel === 'function') {
        window.updateSongInfiniteSentinel('loading');
    }

    const isAdmin = isCurrentUserAdmin();
    const activeSearch = currentSearchTerm || (typeof currentFilterTerm !== 'undefined' ? currentFilterTerm : '') || '';
    try {
        const params = { cursor: nextCursor };
        if (isAdmin) {
            params.mode = 'admin';
        }
        if (activeSearch) params.search = activeSearch;
        if (window.selectedArtistFilter) params.artist = window.selectedArtistFilter;
        if (window.selectedGenreFilter) params.genre = window.selectedGenreFilter;
        if (window.selectedCopyrightFilter) params.copyright_status = window.selectedCopyrightFilter;

        const apiResponse = await ApiService.getPublicBeatmaps(params);
        const rawList = apiResponse.data?.data || [];
        const newMaps = (Array.isArray(rawList) ? rawList : []).filter(m => Boolean(m && typeof m === 'object' && (m.name || m.title)));

        if (apiResponse.data?.meta) {
            nextCursor = apiResponse.data.meta.next_cursor ?? null;
            hasMore = Boolean(apiResponse.data.meta.has_more && nextCursor !== null);
        } else {
            nextCursor = null;
            hasMore = false;
        }

        const mergedIndices = window.mergeIntoPlaylist(newMaps);
        const existingSet = new Set(currentPlaylistIndices);
        const uniqueNewIndices = mergedIndices.filter(idx => !existingSet.has(idx));
        if (uniqueNewIndices.length > 0) {
            currentPlaylistIndices.push(...uniqueNewIndices);
        }

        if (typeof window.preloadBackendAndPassedStatusOnStartup === 'function') {
            window.preloadBackendAndPassedStatusOnStartup();
        }

        // Cập nhật thêm vào cache offline để tránh mất dữ liệu mới kéo (lưu cho cả admin và khách)
        if (typeof cachePlaylistToDB === 'function' && !activeSearch && typeof getCachedPlaylistFromDB === 'function') {
            const existingMaps = await getCachedPlaylistFromDB() || [];
            const existingIds = new Set(existingMaps.map(m => m.id));
            const mapsToCache = [...existingMaps, ...newMaps.filter(m => !existingIds.has(m.id))];
            cachePlaylistToDB(mapsToCache);
        }

        // Tự động đồng bộ beatmaps có beats vào OPFS json và IndexedDB json_cache
        if (typeof cacheJson === 'function') {
            newMaps.forEach(m => {
                if (m.beats && (m.id || m.beatmap_url || m.beatmapUrl)) {
                    const normalized = normalizeBeats(m.beats);
                    if (normalized && normalized.length > 4) {
                        const isExt = typeof m.beatmap_url === 'string' && (m.beatmap_url.startsWith('http://') || m.beatmap_url.startsWith('https://')) && m.beatmap_url.includes('.json');
                        const bmKey = isExt ? m.beatmap_url : (m.id ? `beatmap_${m.id}.json` : (m.beatmap_url || null));
                        if (bmKey) {
                            cacheJson(bmKey, {
                                beats: normalized,
                                bpm: m.bpm,
                                speed: m.speed,
                                no_fake_block: m.no_fake_block === true
                            });
                        }
                    }
                }
            });
        }

        isLoadingMore = false;

        // Nối mượt các bài mới trực tiếp vào cuối danh sách mà không xóa/nhảy vị trí cuộn
        if (typeof window.appendSongCards === 'function') {
            window.appendSongCards(uniqueNewIndices);
        } else if (typeof renderSongList === 'function') {
            renderSongList(activeSearch, currentPlaylistIndices);
        }

    } catch (e) {
        console.error("Failed to load more songs:", e);
        isLoadingMore = false;
        if (typeof window.updateSongInfiniteSentinel === 'function') {
            window.updateSongInfiniteSentinel('error');
        }
    } finally {
        isLoadingMore = false;
    }
}

/**
 * Cập nhật văn bản trạng thái loading (Hỗ trợ cả Intro và Music loader)
 */
function updateLoadingStatus(key) {
    const text = typeof t === 'function' ? t(key) : key;
    const introStatus = document.getElementById('loading-status');
    const musicStatus = document.getElementById('loading-music-status');
    if (introStatus) introStatus.innerText = text;
    if (musicStatus) musicStatus.innerText = text;
}

function getSongBeatmapKey(song) {
    if (!song) return null;
    const isLocalOrDead = (url) => {
        if (!url || typeof url !== 'string') return true;
        return url.includes('127.0.0.1') || url.includes('localhost') || url.includes(':9091') || url.includes(':8000');
    };
    if (song.lazyUrl && (song.lazyUrl.startsWith('http://') || song.lazyUrl.startsWith('https://')) && !isLocalOrDead(song.lazyUrl)) {
        return song.lazyUrl;
    }
    if (song.id !== undefined && song.id !== null && song.id !== '') {
        return `beatmap_${song.id}.json`;
    }
    if (song.lazyUrl && !isLocalOrDead(song.lazyUrl)) return song.lazyUrl;
    if (song.beatmapUrl && !isLocalOrDead(song.beatmapUrl)) return song.beatmapUrl;
    return null;
}
window.getSongBeatmapKey = getSongBeatmapKey;

async function ensureSongLoaded(index, forceCheck = false, options = {}) {
    const song = playlist[index];
    if (!song) return song;

    const beatmapKey = getSongBeatmapKey(song);

    // 1. Nếu bài hát đã có sẵn dữ liệu beats hợp lệ (> 4 beats) trong RAM
    if (song.beats && Array.isArray(song.beats) && song.beats.length > 4) {
        if (!song.loaded) song.loaded = true;
        // Đảm bảo dữ liệu đã được lưu vào OPFS / IndexedDB
        if (beatmapKey && typeof cacheJson === 'function' && typeof isJsonCached === 'function') {
            isJsonCached(beatmapKey).then(cached => {
                if (!cached) {
                    cacheJson(beatmapKey, {
                        beats: song.beats,
                        bpm: song.bpm,
                        speed: song.speed,
                        no_fake_block: song.no_fake_block === true
                    });
                }
            }).catch(() => {});
        }
        return song;
    }

    if (song.isLoading) {
        while (song.isLoading) await new Promise(r => setTimeout(r, 50));
        return playlist[index];
    }

    // 2. Kiểm tra Cache địa phương (OPFS 'json', IndexedDB 'json_cache', API Cache, STORE_PLAYLIST) TRƯỚC TIÊN!
    let cachedData = null;
    if (typeof getCachedBeatmap === 'function') {
        cachedData = await getCachedBeatmap(song);
    } else if (beatmapKey && typeof getCachedJson === 'function') {
        cachedData = await getCachedJson(beatmapKey);
    }

    if (cachedData) {
        console.log(`[Playlist] [Lazy Load Cache] Đã nạp beatmap cho "${song.name}" từ Cache.`);
        if (Array.isArray(cachedData)) {
            song.beats = normalizeBeats(cachedData) || [0, 1, 2, 3];
        } else if (cachedData && typeof cachedData === 'object') {
            if (cachedData.beats) {
                song.beats = normalizeBeats(cachedData.beats) || [0, 1, 2, 3];
            }
            if (cachedData.bpm && !song.bpm) song.bpm = cachedData.bpm;
            if (cachedData.speed && !song.speed) song.speed = cachedData.speed;
            if (cachedData.no_fake_block !== undefined) song.no_fake_block = cachedData.no_fake_block;
            if (cachedData.url && !song.url) song.url = cachedData.url;
        }
        song.loaded = true;
        if (song.beats && song.beats.length > 4) {
            if (song.id && typeof updateCachedSongInPlaylistDB === 'function') {
                updateCachedSongInPlaylistDB(song.id, {
                    beats: song.beats,
                    bpm: song.bpm,
                    speed: song.speed,
                    no_fake_block: song.no_fake_block,
                    loaded: true
                });
            }
            return song;
        }
    }

    // Nếu người dùng đã yêu cầu bỏ qua kiểm tra online thì không gọi backend
    if (window.skipOnlineCheckRequested) return song;

    // 3. Nếu chưa có trong cache và có song.id từ backend: Gọi API backend Laravel để lấy chi tiết!
    if (song.id && window.ApiService && typeof window.ApiService.getBeatmapDetails === 'function') {
        try {
            song.isLoading = true;
            updateLoadingStatus('msg_checking_map');
            const res = await window.ApiService.getBeatmapDetails(song.id, options);
            const data = res.data?.data || res.data;
            if (data) {
                if (data.beats) {
                    const normalized = normalizeBeats(data.beats);
                    if (normalized && normalized.length > 0) {
                        song.beats = normalized;
                    }
                }
                if (data.bpm) song.bpm = data.bpm;
                if (data.speed) song.speed = data.speed;
                if (data.url || data.file_url) song.url = data.url || data.file_url;
                if (data.no_fake_block !== undefined) song.no_fake_block = data.no_fake_block;
                song.loaded = true;

                // LƯU NGAY VÀO OPFS 'json' VÀ INDEXEDDB 'json_cache'!
                if (beatmapKey && typeof cacheJson === 'function' && song.beats && song.beats.length > 4) {
                    await cacheJson(beatmapKey, {
                        beats: song.beats,
                        bpm: song.bpm,
                        speed: song.speed,
                        no_fake_block: song.no_fake_block === true
                    });
                    console.log(`[Playlist] Đã lưu beatmap "${song.name}" vào OPFS/IndexedDB (${beatmapKey}).`);
                }

                // Cập nhật đồng bộ vào STORE_PLAYLIST
                if (song.id && typeof updateCachedSongInPlaylistDB === 'function') {
                    updateCachedSongInPlaylistDB(song.id, {
                        beats: song.beats,
                        bpm: song.bpm,
                        speed: song.speed,
                        no_fake_block: song.no_fake_block,
                        loaded: true
                    });
                }

                if (song.beats && song.beats.length > 4) {
                    return song;
                }
            }
        } catch (err) {
            console.warn(`[ensureSongLoaded] Không thể tải chi tiết beatmap #${song.id} từ API:`, err);
        } finally {
            song.isLoading = false;
        }
    }

    // 4. Nếu là link HTTP(S) JSON thực sự ở bên ngoài (loại bỏ localhost/127.0.0.1)
    const isHttpJson = typeof song.lazyUrl === 'string' &&
        (song.lazyUrl.startsWith('http://') || song.lazyUrl.startsWith('https://')) &&
        song.lazyUrl.includes('.json') &&
        !song.lazyUrl.includes('127.0.0.1') &&
        !song.lazyUrl.includes('localhost') &&
        !song.lazyUrl.includes(':9091');

    if (isHttpJson) {
        updateLoadingStatus('msg_map_downloading');
        return await downloadBeatmap(index, null, options);
    }

    // Mặc định an toàn, không gọi fetch đường dẫn ảo
    song.loaded = true;
    if (!song.beats || song.beats.length === 0) song.beats = [0, 1, 2, 3];
    return song;
}

async function downloadBeatmap(index, forceEtag = null, options = {}) {
    const song = playlist[index];
    if (!song) return song;

    if (window.skipOnlineCheckRequested) return song;

    const beatmapKey = getSongBeatmapKey(song);
    const isHttpJson = typeof song.lazyUrl === 'string' &&
        (song.lazyUrl.startsWith('http://') || song.lazyUrl.startsWith('https://')) &&
        song.lazyUrl.includes('.json') &&
        !song.lazyUrl.includes('127.0.0.1') &&
        !song.lazyUrl.includes('localhost') &&
        !song.lazyUrl.includes(':9091');

    // Nếu có song.id và không phải URL HTTP JSON ngoại vi, tải từ Backend API
    if (song.id && !isHttpJson && window.ApiService && typeof window.ApiService.getBeatmapDetails === 'function') {
        try {
            song.isLoading = true;
            updateLoadingStatus('msg_checking_map');
            const res = await window.ApiService.getBeatmapDetails(song.id, options);
            const data = res.data?.data || res.data;
            if (data && data.beats) {
                const normalized = normalizeBeats(data.beats);
                if (normalized && normalized.length > 0) song.beats = normalized;
                if (data.bpm && !song.bpm) song.bpm = data.bpm;
                if (data.speed && !song.speed) song.speed = data.speed;
                if (data.no_fake_block !== undefined) song.no_fake_block = data.no_fake_block;
                song.loaded = true;
                if (beatmapKey && typeof cacheJson === 'function' && song.beats && song.beats.length > 4) {
                    await cacheJson(beatmapKey, {
                        beats: song.beats,
                        bpm: song.bpm,
                        speed: song.speed,
                        no_fake_block: song.no_fake_block === true
                    });
                }
                if (song.id && typeof updateCachedSongInPlaylistDB === 'function') {
                    updateCachedSongInPlaylistDB(song.id, {
                        beats: song.beats,
                        bpm: song.bpm,
                        speed: song.speed,
                        no_fake_block: song.no_fake_block,
                        loaded: true
                    });
                }
            }
        } catch (e) {
            console.warn(`[downloadBeatmap] Lỗi tải chi tiết beatmap #${song.id}:`, e);
        } finally {
            song.isLoading = false;
        }
        return song;
    }

    // Nếu không phải là link HTTP ngoại vi (ví dụ: đường dẫn tương đối giả lập cũ), không fetch để tránh 404
    if (!isHttpJson) {
        song.loaded = true;
        if (!song.beats || song.beats.length === 0) song.beats = [0, 1, 2, 3];
        return song;
    }

    song.isLoading = true;
    updateLoadingStatus('msg_map_downloading');

    if (typeof renderSongList === 'function') renderSongList();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout

    try {
        const response = await fetch(song.lazyUrl, { signal: controller.signal, mode: 'cors' });
        clearTimeout(timeoutId);

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        const data = await response.json();

        const etag = forceEtag || response.headers.get('ETag');
        if (etag && beatmapKey) localStorage.setItem(`map_etag_${beatmapKey}`, etag);

        if (Array.isArray(data)) {
            song.beats = normalizeBeats(data) || [0, 1, 2, 3];
        } else if (data && typeof data === 'object') {
            if (data.beats) {
                song.beats = normalizeBeats(data.beats) || [0, 1, 2, 3];
            } else if (!song.beats || song.beats.length <= 4) {
                song.beats = [0, 1, 2, 3];
            }
            if (data.bpm && !song.bpm) song.bpm = data.bpm;
            if (data.speed && !song.speed) song.speed = data.speed;
            if (data.no_fake_block !== undefined) song.no_fake_block = data.no_fake_block;
        }

        song.loaded = true;
        if (beatmapKey && typeof cacheJson === 'function') {
            await cacheJson(beatmapKey, data);
        }

        console.log(`[PWA] Map Downloaded/Updated: ${song.name}`);
    } catch (error) {
        clearTimeout(timeoutId);
        console.error("[Playlist] Lỗi tải beatmap:", error);
        if (!song.beats || song.beats.length <= 4) {
            song.beats = [0, 1, 2, 3];
        }
        song.loaded = true;
    } finally {
        song.isLoading = false;
        if (typeof renderSongList === 'function') renderSongList();
    }
    return song;
}

async function checkMapVersionInBackground(index, isBlocking = false) {
    const song = playlist[index];
    if (!song || !song.lazyUrl) return;
    const isHttpJson = typeof song.lazyUrl === 'string' && (song.lazyUrl.startsWith('http://') || song.lazyUrl.startsWith('https://')) && song.lazyUrl.includes('.json');
    if (!isHttpJson) return; // Bỏ qua nếu không phải URL HTTP(S) ngoại vi
    try {
        const response = await fetch(song.lazyUrl, { method: 'HEAD', mode: 'cors' });
        const newEtag = response.headers.get('ETag');
        const beatmapKey = getSongBeatmapKey(song);
        const oldEtag = beatmapKey ? localStorage.getItem(`map_etag_${beatmapKey}`) : null;

        if (newEtag && oldEtag && newEtag !== oldEtag) {
            console.log(`[PWA] New version detected for ${song.name}, updating...`);
            await downloadBeatmap(index, newEtag);
        }
    } catch (e) { }
}

// Thêm hàm kiểm tra cập nhật bài hát với backend (cho dự phòng)
async function checkSongUpdateWithBackend(index, options = {}) {
    const song = playlist[index];
    if (!song || !song.id) return false;
    
    // Nếu đang offline hoặc người dùng đã chọn Bỏ qua kiểm tra online (dùng cache) thì bỏ qua
    if (!navigator.onLine || window.skipOnlineCheckRequested) return false;

    try {
        if (window.ApiService && typeof ApiService.getBeatmapDetails === 'function') {
            const reqOptions = { headers: { 'X-Force-Refresh': 'true' }, ...options };
            const response = await ApiService.getBeatmapDetails(song.id, reqOptions);
            if (window.skipOnlineCheckRequested) return false;
            const freshData = response.data?.data || response.data;
            if (freshData) {
                let isOutdated = false;
                
                // Kiểm tra bằng updated_at (nếu cache cũ đã có lưu)
                if (song.updated_at && freshData.updated_at && freshData.updated_at !== song.updated_at) {
                    isOutdated = true;
                }
                
                // Nếu cache cũ chưa từng lưu updated_at, ta kiểm tra trực tiếp nội dung mảng beats
                if (!isOutdated && !song.updated_at && freshData.beats) {
                    const freshNormalized = typeof normalizeBeats === 'function' ? normalizeBeats(freshData.beats) : null;
                    // Bỏ qua nếu mảng rỗng và mảng hiện tại đang mặc định [0,1,2,3]
                    const isBothEmptyOrMocks = (!freshNormalized || freshNormalized.length === 0) && (!song.beats || song.beats.length <= 4);
                    
                    if (!isBothEmptyOrMocks && freshNormalized && JSON.stringify(freshNormalized) !== JSON.stringify(song.beats)) {
                        isOutdated = true;
                    }
                }

                if (isOutdated) {
                    console.log(`[checkSongUpdateWithBackend] Phát hiện phiên bản mới cho bài ${song.name}, đang xóa cache...`);
                    const bmKey = getSongBeatmapKey(song);
                    if (typeof deleteSongCache === 'function') {
                        await deleteSongCache(song.url, bmKey || song.lazyUrl);
                    }
                    if (freshData.updated_at) song.updated_at = freshData.updated_at;
                    let updatedFromApi = false;
                    if (freshData.beats) {
                        const normalized = typeof normalizeBeats === 'function' ? normalizeBeats(freshData.beats) : null;
                        if (normalized && normalized.length > 0) {
                            song.beats = normalized;
                            song.loaded = true;
                            updatedFromApi = true;
                            if (typeof cacheJson === 'function' && bmKey) {
                                await cacheJson(bmKey, {
                                    beats: song.beats,
                                    bpm: song.bpm,
                                    speed: song.speed,
                                    no_fake_block: song.no_fake_block === true
                                });
                            }
                        }
                    } 
                    
                    if (!updatedFromApi) {
                        song.loaded = false;
                        song.beats = [0, 1, 2, 3];
                        // Vượt qua HTTP Cache của trình duyệt CHỈ KHI LÀ HTTP URL THỰC SỰ
                        if (song.lazyUrl && (song.lazyUrl.startsWith('http://') || song.lazyUrl.startsWith('https://')) && !song.lazyUrl.includes('t=')) {
                            song.lazyUrl = song.lazyUrl + (song.lazyUrl.includes('?') ? '&' : '?') + 't=' + Date.now();
                        }
                    }
                    return true; // Báo hiệu là đã có thay đổi
                } else {
                    // Cập nhật updated_at vào cache để lần sau có thể so sánh nhanh
                    if (freshData.updated_at && !song.updated_at) {
                        song.updated_at = freshData.updated_at;
                    }
                }
            }
        }
    } catch (e) {
        if (window.skipOnlineCheckRequested || (e && (e.name === 'AbortError' || e.name === 'CanceledError' || e.code === 'ERR_CANCELED'))) {
            console.log('[checkSongUpdateWithBackend] Đã bỏ qua kiểm tra online theo yêu cầu người dùng (Skip online check).');
            return false;
        }
        console.warn('[checkSongUpdateWithBackend] Lỗi khi kiểm tra cập nhật:', e);
    }
    return false;
}
window.checkSongUpdateWithBackend = checkSongUpdateWithBackend;