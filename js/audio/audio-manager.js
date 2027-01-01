// ============================================================
// audio-manager.js — Quản lý toàn bộ âm thanh và AudioContext
// ============================================================

// --- AUDIO VARIABLES ---
const ROUND_START_SFX_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/30-success-ring.mp3";
const SCORE_TICK_SFX_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/tick-deepfrozenapps-397275646-2.mp3";
const NEW_BEST_SFX_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/result_star.ogg";
const CLICK_SFX_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/minecraft-wood-break-place.mp3";
const TAB_SWITCH_SFX_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/whoosh-dark.mp3";
const PLAY_SFX_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/s468.ogg";
const PREGAME_BGM_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/start_song.ogg";
const GAME_OVER_ROUND_BGM_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/result_bgm.ogg";
const GAME_OVER_DEFAULT_BGM_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/gameCompleted.ogg";
const STAR_COLLECT_SFX_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/FreeGift_collect.ogg";
const BREAK_BLOCK_SFX_URL = "https://an4sdmu4yskbqrq6.public.blob.vercel-storage.com/fake-block-break.ogg";

let audio, audioCtx, source, filterNode, gainNode, masterGainNode;
let tapeStopDelayNode = null;
let failAudioTransitionMode = 'none';
const _tapeStopCurveCache = new Map();
let menuAudio, menuSource, menuFilterNode, menuGainNode;
let roundStartAudio, roundStartSource, roundGainNode;
let scoreTickAudio, scoreTickSource, newBestAudio, newBestSource;
let sfxGainNode, uiGainNode, playSfxGainNode, mfxGameOverGainNode;
let clickAudio, clickSource;
let playAudio, playSource;
let tabSwitchAudio, tabSwitchSource;
let pregameAudio, pregameSource, pregameGainNode;
let gameOverDefaultAudio, gameOverDefaultSource;
let gameOverRoundAudio, gameOverRoundSource;
let starCollectAudio, starCollectSource;
let breakBlockAudios = [], breakBlockGainNode, breakBlockIndex = 0;
let useAudioContextFallback = false;

let previewAudio, previewSource, previewGainNode;
let previewAudio2, previewSource2, previewGainNode2;
let activePreviewIdx = 1; // 1 = previewAudio, 2 = previewAudio2
let previewTimeout = null;
let currentPreviewIndex = -1;

// --- AUDIO CORE INITIALIZATION ---
function initAudio() {
    if (audioCtx) return;

    audio = new Audio();
    audio.crossOrigin = "anonymous";
    audio.loop = false;

    menuAudio = new Audio();
    menuAudio.crossOrigin = "anonymous";
    menuAudio.loop = true;

    const setupMenuBGM = () => {
        let bgmUrlToLoad = MENU_BGM_URL;
        if (typeof activePlaylist !== 'undefined' && activePlaylist[selectedSongIndex] && activePlaylist[selectedSongIndex].url) {
            bgmUrlToLoad = activePlaylist[selectedSongIndex].url;
        }

        if (typeof getCachedAudioUrl === 'function') {
            getCachedAudioUrl(bgmUrlToLoad).then(url => {
                menuAudio.src = url;
                menuAudio.load();
                const isIntro = (typeof window.isIntroActive === 'function' && window.isIntroActive()) || !window.introCompleted;
                if (!isIntro && typeof startScreen !== 'undefined' && startScreen.style.display !== 'none' && currentPreviewIndex === -1) {
                    if (!audioCtx || useAudioContextFallback) {
                        menuAudio.volume = getMenuTargetVolume();
                    }
                    const playPromise = menuAudio.play();
                    if (playPromise !== undefined) {
                        playPromise.catch(e => { setTimeout(() => { menuAudio.play().catch(()=>{}); }, 50); });
                    }
                }
            });
        } else {
            menuAudio.src = bgmUrlToLoad;
            menuAudio.load();
        }
    };
    if (typeof MENU_BGM_URL !== 'undefined' && MENU_BGM_URL !== '') {
        setupMenuBGM();
    }

    previewAudio = new Audio();
    previewAudio.crossOrigin = "anonymous";
    previewAudio.loop = false;

    previewAudio2 = new Audio();
    previewAudio2.crossOrigin = "anonymous";
    previewAudio2.loop = false;

    roundStartAudio = new Audio();
    roundStartAudio.crossOrigin = "anonymous";
    roundStartAudio.loop = false;

    // Lấy từ DOM để đảm bảo thuộc tính crossorigin hoạt động
    scoreTickAudio = document.getElementById('sfx-score-tick');
    if (!scoreTickAudio) scoreTickAudio = new Audio();
    scoreTickAudio.crossOrigin = "anonymous";
    scoreTickAudio.volume = 0.5; // Âm lượng tương đối (bé hơn các SFX khác)

    newBestAudio = document.getElementById('sfx-new-best');
    if (!newBestAudio) newBestAudio = new Audio();
    newBestAudio.crossOrigin = "anonymous";
    newBestAudio.volume = 1.0;

    clickAudio = new Audio();
    clickAudio.crossOrigin = "anonymous";
    clickAudio.loop = false;

    playAudio = new Audio();
    playAudio.crossOrigin = "anonymous";
    playAudio.loop = false;

    tabSwitchAudio = new Audio();
    tabSwitchAudio.crossOrigin = "anonymous";
    tabSwitchAudio.loop = false;

    pregameAudio = new Audio();
    pregameAudio.crossOrigin = "anonymous";
    pregameAudio.loop = false;

    gameOverDefaultAudio = new Audio();
    gameOverDefaultAudio.crossOrigin = "anonymous";
    gameOverDefaultAudio.loop = false;

    gameOverRoundAudio = new Audio();
    gameOverRoundAudio.crossOrigin = "anonymous";
    gameOverRoundAudio.loop = false;

    starCollectAudio = new Audio();
    starCollectAudio.crossOrigin = "anonymous";
    starCollectAudio.loop = false;

    breakBlockAudios = [];
    for (let i = 0; i < 4; i++) {
        const audioObj = new Audio();
        audioObj.crossOrigin = "anonymous";
        audioObj.loop = false;
        breakBlockAudios.push(audioObj);
    }

    if (typeof getCachedAudioUrl === 'function') {
        getCachedAudioUrl(ROUND_START_SFX_URL).then(url => { roundStartAudio.src = url; roundStartAudio.load(); });
        getCachedAudioUrl(SCORE_TICK_SFX_URL).then(url => { scoreTickAudio.src = url; scoreTickAudio.load(); });
        getCachedAudioUrl(NEW_BEST_SFX_URL).then(url => { newBestAudio.src = url; newBestAudio.load(); });
        getCachedAudioUrl(CLICK_SFX_URL).then(url => { clickAudio.src = url; clickAudio.load(); });
        getCachedAudioUrl(PLAY_SFX_URL).then(url => { playAudio.src = url; playAudio.load(); });
        getCachedAudioUrl(TAB_SWITCH_SFX_URL).then(url => { tabSwitchAudio.src = url; tabSwitchAudio.load(); });
        getCachedAudioUrl(PREGAME_BGM_URL).then(url => { pregameAudio.src = url; pregameAudio.load(); });
        getCachedAudioUrl(GAME_OVER_DEFAULT_BGM_URL).then(url => { gameOverDefaultAudio.src = url; gameOverDefaultAudio.load(); });
        getCachedAudioUrl(GAME_OVER_ROUND_BGM_URL).then(url => { gameOverRoundAudio.src = url; gameOverRoundAudio.load(); });
        getCachedAudioUrl(STAR_COLLECT_SFX_URL).then(url => { starCollectAudio.src = url; starCollectAudio.load(); });
        getCachedAudioUrl(BREAK_BLOCK_SFX_URL).then(url => {
            breakBlockAudios.forEach(audioObj => {
                audioObj.src = url;
                audioObj.load();
            });
        });
    } else {
        roundStartAudio.src = ROUND_START_SFX_URL;
        scoreTickAudio.src = SCORE_TICK_SFX_URL;
        newBestAudio.src = NEW_BEST_SFX_URL;
        clickAudio.src = CLICK_SFX_URL;
        playAudio.src = PLAY_SFX_URL;
        tabSwitchAudio.src = TAB_SWITCH_SFX_URL;
        pregameAudio.src = PREGAME_BGM_URL;
        pregameAudio.load();
        gameOverDefaultAudio.src = GAME_OVER_DEFAULT_BGM_URL;
        gameOverDefaultAudio.load();
        gameOverRoundAudio.src = GAME_OVER_ROUND_BGM_URL;
        gameOverRoundAudio.load();
        starCollectAudio.src = STAR_COLLECT_SFX_URL;
        starCollectAudio.load();
        breakBlockAudios.forEach(audioObj => {
            audioObj.src = BREAK_BLOCK_SFX_URL;
            audioObj.load();
        });
    }

    try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        masterGainNode = audioCtx.createGain();
        masterGainNode.gain.value = typeof window.getMasterVolumeMultiplier === 'function'
            ? window.getMasterVolumeMultiplier()
            : 1;
        masterGainNode.connect(audioCtx.destination);

        source = audioCtx.createMediaElementSource(audio);
        tapeStopDelayNode = audioCtx.createDelay(2.5);
        tapeStopDelayNode.delayTime.value = 0;

        filterNode = audioCtx.createBiquadFilter();
        filterNode.type = 'lowpass';
        filterNode.frequency.value = 22050;
        gainNode = audioCtx.createGain();
        gainNode.gain.value = gameVolume;

        source.connect(tapeStopDelayNode);
        tapeStopDelayNode.connect(filterNode);
        filterNode.connect(gainNode);
        gainNode.connect(masterGainNode);

        menuSource = audioCtx.createMediaElementSource(menuAudio);
        menuFilterNode = audioCtx.createBiquadFilter();
        menuFilterNode.type = 'lowpass';
        menuFilterNode.frequency.value = 22050;
        menuGainNode = audioCtx.createGain();
        menuGainNode.gain.value = getMenuTargetVolume();
        menuSource.connect(menuGainNode);
        menuGainNode.connect(menuFilterNode);
        menuFilterNode.connect(masterGainNode);

        previewSource = audioCtx.createMediaElementSource(previewAudio);
        previewGainNode = audioCtx.createGain();
        previewGainNode.gain.value = 0;
        previewSource.connect(previewGainNode);
        previewGainNode.connect(menuFilterNode);

        previewSource2 = audioCtx.createMediaElementSource(previewAudio2);
        previewGainNode2 = audioCtx.createGain();
        previewGainNode2.gain.value = 0;
        previewSource2.connect(previewGainNode2);
        previewGainNode2.connect(menuFilterNode);

        roundStartSource = audioCtx.createMediaElementSource(roundStartAudio);
        scoreTickSource = audioCtx.createMediaElementSource(scoreTickAudio);
        newBestSource = audioCtx.createMediaElementSource(newBestAudio);

        roundGainNode = audioCtx.createGain();
        roundGainNode.gain.value = roundVolume;

        sfxGainNode = audioCtx.createGain();
        sfxGainNode.gain.value = sfxVolume;

        playSfxGainNode = audioCtx.createGain();
        playSfxGainNode.gain.value = typeof playSfxVolume !== 'undefined' ? playSfxVolume : 0.8;

        pregameSource = audioCtx.createMediaElementSource(pregameAudio);
        pregameGainNode = audioCtx.createGain();
        pregameGainNode.gain.value = typeof pregameVolume !== 'undefined' ? pregameVolume : 0.8;
        pregameSource.connect(pregameGainNode);
        pregameGainNode.connect(masterGainNode);

        // Luồng âm thanh SFX Click
        clickSource = audioCtx.createMediaElementSource(clickAudio);
        playSource = audioCtx.createMediaElementSource(playAudio);

        tabSwitchSource = audioCtx.createMediaElementSource(tabSwitchAudio);

        uiGainNode = audioCtx.createGain();
        uiGainNode.gain.value = uiVolume;

        // Luồng Game SFX
        roundStartSource.connect(roundGainNode);
        roundGainNode.connect(masterGainNode);

        clickSource.connect(sfxGainNode);
        playSource.connect(playSfxGainNode);
        playSfxGainNode.connect(masterGainNode);
        sfxGainNode.connect(masterGainNode);

        // Luồng Game Over UI
        scoreTickSource.connect(uiGainNode);
        newBestSource.connect(uiGainNode);
        tabSwitchSource.connect(uiGainNode);
        uiGainNode.connect(masterGainNode);

        mfxGameOverGainNode = audioCtx.createGain();
        mfxGameOverGainNode.gain.value = typeof mfxGameOverVolume !== 'undefined' ? mfxGameOverVolume : 0.8;

        gameOverDefaultSource = audioCtx.createMediaElementSource(gameOverDefaultAudio);
        gameOverRoundSource = audioCtx.createMediaElementSource(gameOverRoundAudio);
        starCollectSource = audioCtx.createMediaElementSource(starCollectAudio);
        
        gameOverDefaultSource.connect(mfxGameOverGainNode);
        gameOverRoundSource.connect(mfxGameOverGainNode);
        starCollectSource.connect(sfxGainNode);
        mfxGameOverGainNode.connect(masterGainNode);

        breakBlockGainNode = audioCtx.createGain();
        breakBlockGainNode.gain.value = typeof breakBlockVolume !== 'undefined' ? breakBlockVolume : 0.8;
        breakBlockAudios.forEach(audioObj => {
            const breakBlockSource = audioCtx.createMediaElementSource(audioObj);
            breakBlockSource.connect(breakBlockGainNode);
        });
        breakBlockGainNode.connect(masterGainNode);

        useAudioContextFallback = false;
    } catch (e) {
        useAudioContextFallback = true;
        if (masterGainNode) masterGainNode.gain.value = 1;
        if (audio) {
            const volume = typeof isGameMuted !== 'undefined' && isGameMuted ? 0 : (typeof gameVolume !== 'undefined' ? gameVolume : 0.8);
            const masterMultiplier = typeof window.getMasterVolumeMultiplier === 'function'
                ? window.getMasterVolumeMultiplier()
                : 1;
            audio.volume = volume * masterMultiplier;
        }
    }
}

// --- PREVIEW NHẠC ---
async function togglePreview(index) {
    if (typeof updatePreviewUI === 'function') {
        updatePreviewUI(index, 'loading');
    }

    if (typeof ensureSongLoaded === 'function') {
        await ensureSongLoaded(index);
    }

    // --- OFFLINE CHECK ---
    if (!navigator.onLine) {
        const isCached = typeof isAudioCached === 'function' ? await isAudioCached(activePlaylist[index].url) : false;
        if (!isCached) {
            if (typeof showCyberModal === 'function') {
                showCyberModal({
                    title: typeof t === 'function' ? t('offline_title') : "OFFLINE",
                    message: typeof t === 'function' ? t('offline_msg') : "Bạn đang ngoại tuyến! Chỉ có thể phát các bài hát đã được lưu trong bộ nhớ đệm (Cache).",
                    type: 'alert'
                });
            }
            if (typeof updatePreviewUI === 'function') {
                updatePreviewUI(index, 'stopped');
            }
            return; // Hủy nghe trước
        }
    }

    if (typeof window.MusicPlayer !== 'undefined' && window.MusicPlayer.isPlaying) window.MusicPlayer.stop();

    if (!audioCtx) {
        if (typeof initAudio === 'function') initAudio();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();

    if (currentPreviewIndex === index) {
        stopPreview(false);
        return;
    }

    const nextPreviewIdx = activePreviewIdx === 1 ? 2 : 1;
    const nextPreviewAudio = nextPreviewIdx === 1 ? previewAudio : previewAudio2;
    const nextPreviewGainNode = nextPreviewIdx === 1 ? previewGainNode : previewGainNode2;
    
    const prevPreviewAudio = activePreviewIdx === 1 ? previewAudio : previewAudio2;
    const prevPreviewGainNode = activePreviewIdx === 1 ? previewGainNode : previewGainNode2;

    // Wake up audio
    if (nextPreviewAudio) {
        if (!nextPreviewAudio.src || nextPreviewAudio.src === window.location.href || nextPreviewAudio.src.startsWith('data:audio/')) {
            nextPreviewAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA"; 
            nextPreviewAudio.play().catch(() => {});
        }
    }

    // Do NOT stop immediately here. Let it crossfade when ready.
    currentPreviewIndex = index;
    const targetIndex = index;

    if (typeof selectedSongIndex !== 'undefined') {
        selectedSongIndex = index;
        try {
            localStorage.setItem('selectedSongIndex', index);
            if (typeof activePlaylist !== 'undefined' && activePlaylist[index]) {
                const curSong = activePlaylist[index];
                if (curSong.id) localStorage.setItem('selectedSongId', curSong.id);
                if (curSong.url) localStorage.setItem('selectedSongUrl', curSong.url);
                try {
                    const rawBmUrl = curSong.beatmapUrl || curSong.lazyUrl;
                    const validBmUrl = (typeof rawBmUrl === 'string' && (rawBmUrl.includes('.json') || rawBmUrl.startsWith('beatmap/')) && !rawBmUrl.endsWith('.mp3')) ? rawBmUrl : null;
                    const cleanSong = {
                        id: curSong.id,
                        name: curSong.name || curSong.title,
                        title: curSong.title || curSong.name,
                        artist: curSong.artist,
                        genre: curSong.genre,
                        url: curSong.url || curSong.file_url || '',
                        beats: curSong.beats,
                        beatmapUrl: validBmUrl,
                        lazyUrl: validBmUrl,
                        speed: curSong.speed,
                        bpm: curSong.bpm,
                        copyright_status: curSong.copyright_status,
                        no_fake_block: curSong.no_fake_block === true
                    };
                    localStorage.setItem('selectedSongData', JSON.stringify(cleanSong));
                } catch (e) {}
            }
        } catch (e) { }
        const options = document.querySelectorAll('.song-option');
        options.forEach((opt) => {
            opt.classList.toggle('active', parseInt(opt.dataset.index) === index);
        });
        if (typeof renderBestScoreUI === 'function') {
            renderBestScoreUI(index);
        }
    }
    
    const song = activePlaylist[index];
    if (!nextPreviewAudio) return;

    if (!song || !song.url) {
        stopPreview(true);
        return;
    }

    const audioUrl = typeof getCachedAudioUrl === 'function' ? await getCachedAudioUrl(song.url) : song.url;
    if (currentPreviewIndex !== targetIndex) return; // Nếu người dùng đã ấn sang bài khác trong lúc chờ thì hủy

    nextPreviewAudio.src = audioUrl;
    nextPreviewAudio.load();

    const playPreviewWhenReady = () => {
        if (currentPreviewIndex !== index) return;
        
        // Random điểm bắt đầu nhưng chừa lại ít nhất 15s cuối
        let maxStart = 0;
        if (nextPreviewAudio.duration && !isNaN(nextPreviewAudio.duration) && isFinite(nextPreviewAudio.duration)) {
            maxStart = Math.max(0, nextPreviewAudio.duration - 15);
        }
        nextPreviewAudio.currentTime = Math.random() * maxStart;
        const previewStartTime = nextPreviewAudio.currentTime;

        if (typeof updatePreviewUI === 'function') {
            updatePreviewUI(index, 'playing');
        }
        
        // Fade OUT old preview, then Fade IN new preview
        let waitTime = 0;
        if (audioCtx) {
            const now = audioCtx.currentTime;
            
            if (menuGainNode) {
                menuGainNode.gain.cancelScheduledValues(now);
                menuGainNode.gain.setValueAtTime(menuGainNode.gain.value, now);
                menuGainNode.gain.linearRampToValueAtTime(0, now + 0.5);
            }
            
            if (prevPreviewGainNode && prevPreviewAudio && !prevPreviewAudio.paused) {
                prevPreviewGainNode.gain.cancelScheduledValues(now);
                prevPreviewGainNode.gain.setValueAtTime(prevPreviewGainNode.gain.value, now);
                prevPreviewGainNode.gain.linearRampToValueAtTime(0, now + 0.5);
                setTimeout(() => {
                    if (prevPreviewAudio && prevPreviewAudio !== nextPreviewAudio) {
                        prevPreviewAudio.pause();
                    }
                }, 550);
                waitTime = 500;
            }
        } else {
            if (menuAudio) menuAudio.volume = 0;
            if (prevPreviewAudio) {
                prevPreviewAudio.volume = 0;
                prevPreviewAudio.pause();
            }
        }

        setTimeout(() => {
            if (currentPreviewIndex !== index) return;
            
            activePreviewIdx = nextPreviewIdx; // Switch active index
            nextPreviewAudio.play().catch(e => {
                console.log("Preview play failed:", e);
                stopPreview(true);
            });

            if (audioCtx && nextPreviewGainNode) {
                const now2 = audioCtx.currentTime;
                nextPreviewGainNode.gain.cancelScheduledValues(now2);
                nextPreviewGainNode.gain.setValueAtTime(0, now2);
                const targetVol = typeof isPreviewMuted !== 'undefined' && isPreviewMuted ? 0 : (typeof previewVolume !== 'undefined' ? previewVolume : 0.6);
                nextPreviewGainNode.gain.linearRampToValueAtTime(targetVol, now2 + 0.5);
            } else if (!audioCtx) {
                nextPreviewAudio.volume = typeof isPreviewMuted !== 'undefined' && isPreviewMuted ? 0 : (typeof previewVolume !== 'undefined' ? previewVolume : 0.6);
            }

            nextPreviewAudio.ontimeupdate = null;
        }, waitTime);
        
        // Setup the other audio for looping after the initial fade finishes
        if (prevPreviewAudio) {
            setTimeout(() => {
                if (currentPreviewIndex === index && prevPreviewAudio.src !== nextPreviewAudio.src) {
                    prevPreviewAudio.src = nextPreviewAudio.src;
                }
            }, 1000 + waitTime);
        }

        const LOOP_DURATION = 15;
        const FADE_TIME = 0.5;
        const targetVol = typeof isPreviewMuted !== 'undefined' && isPreviewMuted ? 0 : (typeof previewVolume !== 'undefined' ? previewVolume : 0.6);

        const scheduleLoopFade = (currAudio, currGain, nextAudio, nextGain) => {
            if (currentPreviewIndex !== index) return;
            const timeUntilFade = (previewStartTime + LOOP_DURATION - FADE_TIME) - currAudio.currentTime;
            
            if (timeUntilFade > 0) {
                previewTimeout = setTimeout(() => {
                    if (currentPreviewIndex !== index) return;
                    
                    if (audioCtx) {
                        const now = audioCtx.currentTime;
                        currGain.gain.cancelScheduledValues(now);
                        currGain.gain.setValueAtTime(currGain.gain.value, now);
                        currGain.gain.linearRampToValueAtTime(0, now + FADE_TIME);
                    } else {
                        currAudio.volume = 0;
                    }
                    
                    setTimeout(() => {
                        if (currentPreviewIndex === index) {
                            currAudio.pause();
                        }
                        
                        if (currentPreviewIndex !== index) return;
                        
                        activePreviewIdx = activePreviewIdx === 1 ? 2 : 1;
                        nextAudio.currentTime = previewStartTime;
                        nextAudio.play().catch(()=>{});
                        
                        if (audioCtx) {
                            const now2 = audioCtx.currentTime;
                            nextGain.gain.cancelScheduledValues(now2);
                            nextGain.gain.setValueAtTime(0, now2);
                            nextGain.gain.linearRampToValueAtTime(targetVol, now2 + FADE_TIME);
                        } else {
                            nextAudio.volume = targetVol;
                        }
                        
                        scheduleLoopFade(nextAudio, nextGain, currAudio, currGain);
                    }, FADE_TIME * 1000 + 50);
                }, timeUntilFade * 1000);
            } else {
                // Polling if we missed it
                previewTimeout = setTimeout(() => {
                    scheduleLoopFade(currAudio, currGain, nextAudio, nextGain);
                }, 100);
            }
        };

        // Start scheduling the loop fade
        scheduleLoopFade(nextPreviewAudio, nextPreviewGainNode, prevPreviewAudio, prevPreviewGainNode);
    };

    nextPreviewAudio.onloadeddata = null;
    nextPreviewAudio.oncanplay = null;
    nextPreviewAudio.onloadedmetadata = null;
    if (nextPreviewAudio.readyState >= 1) { // HAVE_METADATA
        playPreviewWhenReady();
    } else {
        nextPreviewAudio.onloadedmetadata = playPreviewWhenReady;
    }
}

function stopPreview(immediate = false) {
    if (previewTimeout) {
        clearTimeout(previewTimeout);
        previewTimeout = null;
    }

    const prevIndex = currentPreviewIndex;
    currentPreviewIndex = -1;

    if (typeof updatePreviewUI === 'function' && prevIndex !== -1) {
        updatePreviewUI(prevIndex, 'stopped');
    }

    if (previewAudio) {
        previewAudio.onloadeddata = null;
        previewAudio.ontimeupdate = null;
    }
    if (previewAudio2) {
        previewAudio2.onloadeddata = null;
        previewAudio2.ontimeupdate = null;
    }

    const fadeOutAudio = (audioObj, gainNodeObj, timeOffset, isImmediate) => {
        if (!audioObj) return;
        if (isImmediate) {
            if (audioCtx && gainNodeObj) {
                const now = audioCtx.currentTime;
                gainNodeObj.gain.cancelScheduledValues(now);
                gainNodeObj.gain.setValueAtTime(0, now);
            }
            audioObj.pause();
        } else {
            if (audioCtx && gainNodeObj) {
                const now = audioCtx.currentTime;
                gainNodeObj.gain.cancelScheduledValues(now);
                gainNodeObj.gain.setValueAtTime(gainNodeObj.gain.value, now);
                gainNodeObj.gain.linearRampToValueAtTime(0, now + timeOffset);
                setTimeout(() => {
                    if (currentPreviewIndex === -1 && audioObj) audioObj.pause();
                }, timeOffset * 1000 + 50);
            } else {
                let vol = audioObj.volume;
                const fadeInterval = setInterval(() => {
                    vol -= 0.1;
                    if (vol <= 0) {
                        clearInterval(fadeInterval);
                        if (currentPreviewIndex === -1) audioObj.pause();
                    } else {
                        audioObj.volume = vol;
                    }
                }, 50);
            }
        }
    };

    fadeOutAudio(previewAudio, previewGainNode, 0.5, immediate);
    fadeOutAudio(previewAudio2, previewGainNode2, 0.5, immediate);

    // Resume menu background music if we are on the start screen
    if (!immediate) {
        if (typeof startScreen !== 'undefined' && startScreen.style.display !== 'none') {
            if (audioCtx && menuGainNode) {
                const now = audioCtx.currentTime;
                menuGainNode.gain.cancelScheduledValues(now);
                menuGainNode.gain.setValueAtTime(menuGainNode.gain.value, now);
                const targetMenuVol = getMenuTargetVolume();
                menuGainNode.gain.linearRampToValueAtTime(targetMenuVol, now + 1.0);
            } else if (!audioCtx && menuAudio) {
                menuAudio.volume = getMenuTargetVolume();
            }
            if (typeof menuAudio !== 'undefined' && menuAudio) {
                const playPromise = menuAudio.play();
                if (playPromise !== undefined) {
                    playPromise.catch(e => { setTimeout(() => { menuAudio.play().catch(()=>{}); }, 50); });
                }
            }
        }
    }
}

// --- SFX (CLICK & INTERACTIONS) ---
/**
 * Phát âm thanh Click (chỉ chạy khi không trong trận đấu)
 */
function playClickSound() {
    if (isPlaying || !clickAudio) return;
    if (useAudioContextFallback) {
        const volume = (typeof isSfxMuted !== 'undefined' && isSfxMuted) ? 0 : (typeof sfxVolume !== 'undefined' ? sfxVolume : 0.8);
        const targetVol = volume * (typeof window.getMasterVolumeMultiplier === 'function' ? window.getMasterVolumeMultiplier() : 1);
        clickAudio.volume = targetVol;
    }
    clickAudio.currentTime = 0;
    clickAudio.play().catch(() => { });
}

/**
 * Phát âm thanh chuyển Tab (chỉ chạy khi không trong trận đấu)
 */
function playTabSwitchSound() {
    if (isPlaying || !tabSwitchAudio) return;
    if (useAudioContextFallback) {
        const volume = (typeof isUiMuted !== 'undefined' && isUiMuted) ? 0 : (typeof uiVolume !== 'undefined' ? uiVolume : 0.8);
        const targetVol = volume * (typeof window.getMasterVolumeMultiplier === 'function' ? window.getMasterVolumeMultiplier() : 1);
        tabSwitchAudio.volume = targetVol;
    }
    tabSwitchAudio.currentTime = 0;
    tabSwitchAudio.play().catch(() => { });
}

/**
 * Phát âm thanh khi nhấn nút Play / Bắt đầu
 */
function playGameStartSound() {
    if (isPlaying || !playAudio) return;
    if (useAudioContextFallback) {
        const volume = (typeof isPlaySfxMuted !== 'undefined' && isPlaySfxMuted) ? 0 : (typeof playSfxVolume !== 'undefined' ? playSfxVolume : 0.8);
        const targetVol = volume * (typeof window.getMasterVolumeMultiplier === 'function' ? window.getMasterVolumeMultiplier() : 1);
        playAudio.volume = targetVol;
    }
    playAudio.currentTime = 0;
    playAudio.play().catch(() => { });
}

/**
 * Phát âm thanh khi vỡ khối giả (Break block)
 */
function playBreakBlockSound() {
    if (!breakBlockAudios || breakBlockAudios.length === 0) return;
    
    if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    
    const audioObj = breakBlockAudios[breakBlockIndex];
    breakBlockIndex = (breakBlockIndex + 1) % breakBlockAudios.length;

    const targetVol = (typeof isBreakBlockMuted !== 'undefined' && isBreakBlockMuted) ? 0 : (typeof breakBlockVolume !== 'undefined' ? breakBlockVolume : 0.8);

    if (useAudioContextFallback) {
        const masterMultiplier = typeof window.getMasterVolumeMultiplier === 'function'
            ? window.getMasterVolumeMultiplier()
            : 1;
        audioObj.volume = targetVol * masterMultiplier;
    } else if (typeof breakBlockGainNode !== 'undefined' && breakBlockGainNode && typeof audioCtx !== 'undefined' && audioCtx) {
        breakBlockGainNode.gain.setValueAtTime(targetVol, audioCtx.currentTime);
    }
    
    audioObj.currentTime = 0;
    audioObj.play().catch(() => {});
}

/**
 * Phát nhạc chờ màn hình Tap To Play
 */
function playPregameMusic() {
    if (!pregameAudio) return;
    if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    pregameAudio.currentTime = 0;
    pregameAudio.play().catch(() => {});
    if (typeof audioCtx !== 'undefined' && audioCtx && pregameGainNode && !useAudioContextFallback) {
        const now = audioCtx.currentTime;
        pregameGainNode.gain.cancelScheduledValues(now);
        pregameGainNode.gain.setValueAtTime(0, now);
        const targetVol = (typeof isPregameMuted !== 'undefined' && isPregameMuted) ? 0 : (typeof pregameVolume !== 'undefined' ? pregameVolume : 0.8);
        pregameGainNode.gain.linearRampToValueAtTime(targetVol, now + 0.5);
    } else {
        const volume = (typeof isPregameMuted !== 'undefined' && isPregameMuted) ? 0 : (typeof pregameVolume !== 'undefined' ? pregameVolume : 0.8);
        const masterMultiplier = typeof window.getMasterVolumeMultiplier === 'function'
            ? window.getMasterVolumeMultiplier()
            : 1;
        pregameAudio.volume = volume * masterMultiplier;
    }
}

/**
 * Tắt nhạc chờ màn hình Tap To Play (Fade out)
 */
function stopPregameMusic() {
    if (!pregameAudio || pregameAudio.paused) return;
    if (typeof audioCtx !== 'undefined' && audioCtx && pregameGainNode) {
        const now = audioCtx.currentTime;
        pregameGainNode.gain.cancelScheduledValues(now);
        pregameGainNode.gain.setValueAtTime(pregameGainNode.gain.value, now);
        pregameGainNode.gain.linearRampToValueAtTime(0, now + 1.0);
        setTimeout(() => { pregameAudio.pause(); }, 1050);
    } else {
        let vol = pregameAudio.volume;
        const fadeInterval = setInterval(() => {
            vol -= 0.05;
            if (vol <= 0) {
                vol = 0;
                clearInterval(fadeInterval);
                pregameAudio.pause();
            }
            pregameAudio.volume = Math.max(0, vol);
        }, 50);
    }
}

/**
 * Tắt nhạc Game Over (Fade out)
 */
function stopGameOverMusic() {
    const fadeOutAudio = (audioObj) => {
        if (!audioObj || audioObj.paused) return;
        
        if (audioObj.fadeTimeout) clearTimeout(audioObj.fadeTimeout);
        if (audioObj.fadeInterval) clearInterval(audioObj.fadeInterval);

        if (typeof audioCtx !== 'undefined' && audioCtx && typeof mfxGameOverGainNode !== 'undefined' && mfxGameOverGainNode) {
            const now = audioCtx.currentTime;
            mfxGameOverGainNode.gain.cancelScheduledValues(now);
            mfxGameOverGainNode.gain.setValueAtTime(mfxGameOverGainNode.gain.value, now);
            mfxGameOverGainNode.gain.linearRampToValueAtTime(0, now + 1.0);
            audioObj.fadeTimeout = setTimeout(() => { audioObj.pause(); audioObj.currentTime = 0; }, 1050);
        } else {
            let vol = audioObj.volume;
            audioObj.fadeInterval = setInterval(() => {
                vol -= 0.05;
                if (vol <= 0) {
                    vol = 0;
                    clearInterval(audioObj.fadeInterval);
                    audioObj.pause();
                    audioObj.currentTime = 0;
                }
                audioObj.volume = Math.max(0, vol);
            }, 50);
        }
    };
    
    if (typeof gameOverDefaultAudio !== 'undefined') fadeOutAudio(gameOverDefaultAudio);
    if (typeof gameOverRoundAudio !== 'undefined') fadeOutAudio(gameOverRoundAudio);
}

// --- TỰ ĐỘNG PHÁT NHẠC NỀN KHI NGƯỜI DÙNG TƯƠNG TÁC LẦN ĐẦU ---
let bgmHasStarted = false;
let isAudioUnlocked = false;
document.addEventListener('click', (e) => {
    if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    
    // Đánh thức toàn bộ thẻ Audio ngay khi chạm
    if (!isAudioUnlocked) {
        if (typeof previewAudio !== 'undefined' && previewAudio && (!previewAudio.src || previewAudio.src === window.location.href || previewAudio.src.startsWith('data:audio/'))) {
            previewAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
            previewAudio.play().catch(()=>{});
        }
        if (typeof clickAudio !== 'undefined' && clickAudio && (!clickAudio.src || clickAudio.src === window.location.href || clickAudio.src.startsWith('data:audio/'))) {
            clickAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
            clickAudio.play().catch(() => { });
        }
        if (typeof playAudio !== 'undefined' && playAudio && (!playAudio.src || playAudio.src === window.location.href || playAudio.src.startsWith('data:audio/'))) {
            playAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
            playAudio.play().catch(() => { });
        }
        if (typeof tabSwitchAudio !== 'undefined' && tabSwitchAudio && (!tabSwitchAudio.src || tabSwitchAudio.src === window.location.href || tabSwitchAudio.src.startsWith('data:audio/'))) {
            tabSwitchAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
            tabSwitchAudio.play().catch(() => { });
        }
        if (typeof pregameAudio !== 'undefined' && pregameAudio && (!pregameAudio.src || pregameAudio.src === window.location.href || pregameAudio.src.startsWith('data:audio/'))) {
            pregameAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
            pregameAudio.play().catch(() => { });
        }
        if (typeof gameOverDefaultAudio !== 'undefined' && gameOverDefaultAudio && (!gameOverDefaultAudio.src || gameOverDefaultAudio.src === window.location.href || gameOverDefaultAudio.src.startsWith('data:audio/'))) {
            gameOverDefaultAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
            gameOverDefaultAudio.play().catch(() => { });
        }
        if (typeof gameOverRoundAudio !== 'undefined' && gameOverRoundAudio && (!gameOverRoundAudio.src || gameOverRoundAudio.src === window.location.href || gameOverRoundAudio.src.startsWith('data:audio/'))) {
            gameOverRoundAudio.src = "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";
            gameOverRoundAudio.play().catch(() => { });
        }
        isAudioUnlocked = true;
    }

    // Phát âm thanh click cho các thành phần giao diện khi không chơi game
    if (!isPlaying) {
        const target = e.target.closest('button, .nav-btn, .tab-btn, select, input[type="range"], input[type="checkbox"], input[type="radio"], #tap-to-play-overlay');
        if (target) {
            // Let song-selector.js handle audio for song options
            if (target.closest('.song-option')) {
                // Do nothing
            } else if (target.classList.contains('nav-btn') || target.classList.contains('tab-btn')) {
                playTabSwitchSound();
            } else {
                playClickSound();
            }
        }
    }

    const isIntro = (typeof window.isIntroActive === 'function' && window.isIntroActive()) || !window.introCompleted;
    if (!isIntro && typeof startScreen !== 'undefined' && startScreen.style.display !== 'none' && typeof menuAudio !== 'undefined' && menuAudio) {
        if (currentPreviewIndex === -1) {
            if (menuAudio.src && menuAudio.src !== window.location.href) {
                menuAudio.play().then(() => {
                    bgmHasStarted = true;
                }).catch(() => { setTimeout(() => { menuAudio.play().catch(()=>{}); }, 50); });
            }
        }
    }
});

// --- XỬ LÝ BACKGROUND MUSIC & UNFOCUS MÀN HÌNH CHÍNH ---
let allowBackgroundMusic = localStorage.getItem('allowBackgroundMusic') === 'true';
window.allowBackgroundMusic = allowBackgroundMusic;
let wasMenuAudioPlaying = false;
let wasPreviewAudioPlaying = false;
let wasMpPlaying = false;
let wasGameOverDefaultPlaying = false;
let wasGameOverRoundPlaying = false;

let blurFadeTimeout = null;
let blurFadeInterval = null;

const initBgMusicToggle = () => {
    const bgMusicToggle = document.getElementById('mp-bg-music-toggle');
    if (bgMusicToggle) {
        bgMusicToggle.checked = allowBackgroundMusic;
        bgMusicToggle.addEventListener('change', (e) => {
            allowBackgroundMusic = e.target.checked;
            window.allowBackgroundMusic = allowBackgroundMusic;
            localStorage.setItem('allowBackgroundMusic', allowBackgroundMusic);
        });
    }
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initBgMusicToggle);
} else {
    initBgMusicToggle();
}

window.addEventListener('blur', () => {
    // Nếu đang trong game (gameStarted = true), ta đảm bảo các trạng thái nhạc menu/preview của phiên trước đó bị xóa sạch
    if (typeof gameStarted !== 'undefined' && gameStarted) {
        wasMenuAudioPlaying = false;
        wasPreviewAudioPlaying = false;
    }

    // Chỉ xử lý unfocus khi ở màn hình chính (không phải đang chơi game)
    if (typeof isPlaying !== 'undefined' && !isPlaying) {
        // Nếu intro vẫn đang hiển thị, tuyệt đối không xử lý để tránh lưu cờ nhạc
        if (typeof window.isIntroActive === 'function' ? window.isIntroActive() : !window.introCompleted) {
            wasMenuAudioPlaying = false;
            wasPreviewAudioPlaying = false;
            return;
        }

        // Nếu BẬT phát nhạc trong nền (allowBackgroundMusic = true) thì bỏ qua toàn bộ logic này
        if (!allowBackgroundMusic) {
            // Xóa các luồng fade-in nếu có
            clearTimeout(blurFadeTimeout);
            clearInterval(blurFadeInterval);

            // Lưu trạng thái và tạm dừng Menu Audio
            if (typeof menuAudio !== 'undefined' && menuAudio) {
                wasMenuAudioPlaying = !menuAudio.paused;
            }
            
            // Lưu trạng thái và tạm dừng Preview Audio
            if (typeof previewAudio !== 'undefined' && typeof previewAudio2 !== 'undefined') {
                wasPreviewAudioPlaying = (!previewAudio.paused) || (!previewAudio2.paused);
            }
            let wasPregameAudioPlaying = typeof pregameAudio !== 'undefined' && pregameAudio ? !pregameAudio.paused : false;
            wasGameOverDefaultPlaying = typeof gameOverDefaultAudio !== 'undefined' && gameOverDefaultAudio ? !gameOverDefaultAudio.paused : false;
            wasGameOverRoundPlaying = typeof gameOverRoundAudio !== 'undefined' && gameOverRoundAudio ? !gameOverRoundAudio.paused : false;

            // Lưu trạng thái Music Player (nếu nó đang phát, ta giữ nguyên không dừng)
            const isMpPlayingCurrently = typeof window.MusicPlayer !== 'undefined' && window.MusicPlayer.isPlaying;
            wasMpPlaying = false; // Luôn coi như không tạm dừng Music Player để nó tiếp tục phát trong nền

            const fadeDuration = 0.5; // Thời gian fade out 0.5s

            if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'running') {
                const now = audioCtx.currentTime;
                
                if (wasMenuAudioPlaying && typeof menuGainNode !== 'undefined') {
                    menuGainNode.gain.cancelScheduledValues(now);
                    menuGainNode.gain.setValueAtTime(menuGainNode.gain.value, now);
                    menuGainNode.gain.linearRampToValueAtTime(0, now + fadeDuration);
                }
                if (wasPreviewAudioPlaying) {
                    if (typeof previewGainNode !== 'undefined') {
                        previewGainNode.gain.cancelScheduledValues(now);
                        previewGainNode.gain.setValueAtTime(previewGainNode.gain.value, now);
                        previewGainNode.gain.linearRampToValueAtTime(0, now + fadeDuration);
                    }
                    if (typeof previewGainNode2 !== 'undefined') {
                        previewGainNode2.gain.cancelScheduledValues(now);
                        previewGainNode2.gain.setValueAtTime(previewGainNode2.gain.value, now);
                        previewGainNode2.gain.linearRampToValueAtTime(0, now + fadeDuration);
                    }
                }
                if (wasPregameAudioPlaying && typeof pregameGainNode !== 'undefined') {
                    pregameGainNode.gain.cancelScheduledValues(now);
                    pregameGainNode.gain.setValueAtTime(pregameGainNode.gain.value, now);
                    pregameGainNode.gain.linearRampToValueAtTime(0, now + fadeDuration);
                }
                if (wasMpPlaying && typeof gainNode !== 'undefined') {
                    gainNode.gain.cancelScheduledValues(now);
                    gainNode.gain.setValueAtTime(gainNode.gain.value, now);
                    gainNode.gain.linearRampToValueAtTime(0, now + fadeDuration);
                }
                if (wasGameOverDefaultPlaying || wasGameOverRoundPlaying) {
                    if (typeof mfxGameOverGainNode !== 'undefined') {
                        mfxGameOverGainNode.gain.cancelScheduledValues(now);
                        mfxGameOverGainNode.gain.setValueAtTime(mfxGameOverGainNode.gain.value, now);
                        mfxGameOverGainNode.gain.linearRampToValueAtTime(0, now + fadeDuration);
                    }
                }

                // Tạm dừng hẳn và suspend AudioContext sau khi fade xong
                blurFadeTimeout = setTimeout(() => {
                    if (wasMenuAudioPlaying && menuAudio) menuAudio.pause();
                    if (wasPreviewAudioPlaying) {
                        if (previewAudio) previewAudio.pause();
                        if (previewAudio2) previewAudio2.pause();
                    }
                    if (wasPregameAudioPlaying && pregameAudio) pregameAudio.pause();
                    if (wasGameOverDefaultPlaying && gameOverDefaultAudio) gameOverDefaultAudio.pause();
                    if (wasGameOverRoundPlaying && gameOverRoundAudio) gameOverRoundAudio.pause();
                    if (wasMpPlaying && typeof window.MusicPlayer.pause === 'function') window.MusicPlayer.pause();
                    
                    // Chỉ suspend AudioContext nếu Music Player không đang phát
                    if (!isMpPlayingCurrently && audioCtx) {
                        audioCtx.suspend();
                    }
                }, fadeDuration * 1000 + 50);

            } else {
                // Fallback Fade Out (Nếu trình duyệt cấu hình không dùng được Web Audio API)
                let currentStep = 0;
                const steps = 20;
                const initialMenuVol = wasMenuAudioPlaying && menuAudio ? menuAudio.volume : 0;
                const initialPreviewVol = wasPreviewAudioPlaying && previewAudio ? previewAudio.volume : 0;
                const initialPreviewVol2 = wasPreviewAudioPlaying && previewAudio2 ? previewAudio2.volume : 0;
                const initialPregameVol = wasPregameAudioPlaying && pregameAudio ? pregameAudio.volume : 0;
                const initialGameOverDefaultVol = wasGameOverDefaultPlaying && gameOverDefaultAudio ? gameOverDefaultAudio.volume : 0;
                const initialGameOverRoundVol = wasGameOverRoundPlaying && gameOverRoundAudio ? gameOverRoundAudio.volume : 0;
                
                // Hỗ trợ fade out cho Music Player theo Object Audio gốc hoặc Audio của Game
                let mpAudio = (typeof window.MusicPlayer !== 'undefined' && window.MusicPlayer.audio) ? window.MusicPlayer.audio : (typeof audio !== 'undefined' ? audio : null);
                const initialMpVol = wasMpPlaying && mpAudio ? mpAudio.volume : 0;

                blurFadeInterval = setInterval(() => {
                    currentStep++;
                    const ratio = 1 - (currentStep / steps);
                    
                    if (wasMenuAudioPlaying && menuAudio) menuAudio.volume = Math.max(0, initialMenuVol * ratio);
                    if (wasPreviewAudioPlaying) {
                        if (previewAudio) previewAudio.volume = Math.max(0, initialPreviewVol * ratio);
                        if (previewAudio2) previewAudio2.volume = Math.max(0, initialPreviewVol2 * ratio);
                    }
                    if (wasPregameAudioPlaying && pregameAudio) pregameAudio.volume = Math.max(0, initialPregameVol * ratio);
                    if (wasMpPlaying && mpAudio) mpAudio.volume = Math.max(0, initialMpVol * ratio);
                    if (wasGameOverDefaultPlaying && gameOverDefaultAudio) gameOverDefaultAudio.volume = Math.max(0, initialGameOverDefaultVol * ratio);
                    if (wasGameOverRoundPlaying && gameOverRoundAudio) gameOverRoundAudio.volume = Math.max(0, initialGameOverRoundVol * ratio);

                    if (currentStep >= steps) {
                        clearInterval(blurFadeInterval);
                        if (wasMenuAudioPlaying && menuAudio) menuAudio.pause();
                        if (wasPreviewAudioPlaying) {
                            if (previewAudio) previewAudio.pause();
                            if (previewAudio2) previewAudio2.pause();
                        }
                        if (wasPregameAudioPlaying && pregameAudio) pregameAudio.pause();
                        if (wasGameOverDefaultPlaying && gameOverDefaultAudio) gameOverDefaultAudio.pause();
                        if (wasGameOverRoundPlaying && gameOverRoundAudio) gameOverRoundAudio.pause();
                        if (wasMpPlaying && typeof window.MusicPlayer.pause === 'function') window.MusicPlayer.pause();
                    }
                }, (fadeDuration * 1000) / steps);
            }
        }
    }
});

window.addEventListener('focus', () => {
    // Nếu intro vẫn đang hiển thị, tuyệt đối không khôi phục hay phát nhạc
    if (typeof window.isIntroActive === 'function' ? window.isIntroActive() : !window.introCompleted) {
        return;
    }

    if (typeof isPlaying !== 'undefined' && !isPlaying) {
        if (!allowBackgroundMusic) {
            // Hủy bỏ việc đang fade out dở dang nếu người dùng quay lại nhanh
            clearTimeout(blurFadeTimeout);
            clearInterval(blurFadeInterval);

            const fadeDuration = 0.5;

            // Khôi phục AudioContext
            if (typeof audioCtx !== 'undefined' && audioCtx && audioCtx.state === 'suspended') {
                audioCtx.resume();
            }

            if (typeof audioCtx !== 'undefined' && audioCtx) {
                const now = audioCtx.currentTime;

                if (wasGameOverDefaultPlaying || wasGameOverRoundPlaying) {
                    if (typeof mfxGameOverGainNode !== 'undefined') {
                        mfxGameOverGainNode.gain.cancelScheduledValues(now);
                        mfxGameOverGainNode.gain.setValueAtTime(mfxGameOverGainNode.gain.value, now);
                        const targetVol = typeof isMfxGameOverMuted !== 'undefined' && isMfxGameOverMuted ? 0 : (typeof mfxGameOverVolume !== 'undefined' ? mfxGameOverVolume : 0.8);
                        mfxGameOverGainNode.gain.linearRampToValueAtTime(targetVol, now + fadeDuration);
                    }
                }

                // Khôi phục theo thứ tự ưu tiên đang phát trước đó: Music Player > Preview > Menu
                if (wasMpPlaying && typeof window.MusicPlayer !== 'undefined' && typeof window.MusicPlayer.play === 'function') {
                    window.MusicPlayer.play();
                    if (typeof gainNode !== 'undefined') {
                        gainNode.gain.cancelScheduledValues(now);
                        gainNode.gain.setValueAtTime(gainNode.gain.value, now);
                        const targetVol = typeof gameVolume !== 'undefined' ? gameVolume : 1;
                        gainNode.gain.linearRampToValueAtTime(targetVol, now + fadeDuration);
                    }
                } else if (wasPreviewAudioPlaying) {
                    const activeAudio = (typeof activePreviewIdx !== 'undefined' && activePreviewIdx === 2) ? previewAudio2 : previewAudio;
                    if (activeAudio) activeAudio.play().catch(()=>{});
                    
                    const activeGain = (typeof activePreviewIdx !== 'undefined' && activePreviewIdx === 2) ? previewGainNode2 : previewGainNode;
                    if (typeof activeGain !== 'undefined') {
                        activeGain.gain.cancelScheduledValues(now);
                        activeGain.gain.setValueAtTime(activeGain.gain.value, now);
                        const targetVol = typeof isPreviewMuted !== 'undefined' && isPreviewMuted ? 0 : (typeof previewVolume !== 'undefined' ? previewVolume : 0.6);
                        activeGain.gain.linearRampToValueAtTime(targetVol, now + fadeDuration);
                    }
                } else if ((wasMenuAudioPlaying || (window.introCompleted && typeof startScreen !== 'undefined' && startScreen.style.display !== 'none' && (typeof currentPreviewIndex === 'undefined' || currentPreviewIndex === -1))) && typeof menuAudio !== 'undefined' && menuAudio) {
                    const playPromise = menuAudio.play();
                    if (playPromise !== undefined) {
                        playPromise.catch(e => { setTimeout(() => { menuAudio.play().catch(()=>{}); }, 50); });
                    }
                    if (typeof menuGainNode !== 'undefined') {
                        menuGainNode.gain.cancelScheduledValues(now);
                        const currentVal = (typeof menuGainNode.gain.value === 'number' && !isNaN(menuGainNode.gain.value)) ? Math.max(0, menuGainNode.gain.value) : 0;
                        menuGainNode.gain.setValueAtTime(currentVal, now);
                        const targetVol = getMenuTargetVolume();
                        menuGainNode.gain.linearRampToValueAtTime(targetVol, now + fadeDuration);
                    }
                } else if (wasGameOverDefaultPlaying && typeof gameOverDefaultAudio !== 'undefined' && gameOverDefaultAudio) {
                    gameOverDefaultAudio.play().catch(()=>{});
                } else if (wasGameOverRoundPlaying && typeof gameOverRoundAudio !== 'undefined' && gameOverRoundAudio) {
                    gameOverRoundAudio.play().catch(()=>{});
                }
            } else {
                // Fallback Fade In
                let currentStep = 0;
                const steps = 20;

                if (wasMpPlaying && typeof window.MusicPlayer !== 'undefined' && typeof window.MusicPlayer.play === 'function') {
                    window.MusicPlayer.play();
                    let mpAudio = (typeof window.MusicPlayer !== 'undefined' && window.MusicPlayer.audio) ? window.MusicPlayer.audio : (typeof audio !== 'undefined' ? audio : null);
                    const startVol = mpAudio ? mpAudio.volume : 0;
                    const targetVol = typeof gameVolume !== 'undefined' ? gameVolume : 1;
                    
                    blurFadeInterval = setInterval(() => {
                        currentStep++;
                        const ratio = currentStep / steps;
                        if (mpAudio) mpAudio.volume = Math.min(targetVol, startVol + (targetVol - startVol) * ratio);
                        if (currentStep >= steps) clearInterval(blurFadeInterval);
                    }, (fadeDuration * 1000) / steps);

                } else if (wasPreviewAudioPlaying) {
                    const activeAudio = (typeof activePreviewIdx !== 'undefined' && activePreviewIdx === 2) ? previewAudio2 : previewAudio;
                    if (activeAudio) activeAudio.play().catch(()=>{});
                    const startVol = activeAudio ? activeAudio.volume : 0;
                    const targetVol = typeof isPreviewMuted !== 'undefined' && isPreviewMuted ? 0 : (typeof previewVolume !== 'undefined' ? previewVolume : 0.6);
                    
                    blurFadeInterval = setInterval(() => {
                        currentStep++;
                        const ratio = currentStep / steps;
                        if (activeAudio) activeAudio.volume = Math.min(targetVol, startVol + (targetVol - startVol) * ratio);
                        if (currentStep >= steps) clearInterval(blurFadeInterval);
                    }, (fadeDuration * 1000) / steps);
                } else if ((wasMenuAudioPlaying || (window.introCompleted && typeof startScreen !== 'undefined' && startScreen.style.display !== 'none' && (typeof currentPreviewIndex === 'undefined' || currentPreviewIndex === -1))) && typeof menuAudio !== 'undefined' && menuAudio) {
                    const playPromise = menuAudio.play();
                    if (playPromise !== undefined) {
                        playPromise.catch(e => { setTimeout(() => { menuAudio.play().catch(()=>{}); }, 50); });
                    }
                    const startVol = menuAudio.volume;
                    const targetVol = (typeof isMenuMuted !== 'undefined' && isMenuMuted) ? 0 : (typeof menuVolume !== 'undefined' ? menuVolume : 0.5);
                    
                    blurFadeInterval = setInterval(() => {
                        currentStep++;
                        const ratio = currentStep / steps;
                        if (menuAudio) menuAudio.volume = Math.min(targetVol, startVol + (targetVol - startVol) * ratio);
                        if (currentStep >= steps) clearInterval(blurFadeInterval);
                    }, (fadeDuration * 1000) / steps);
                } else if (wasGameOverDefaultPlaying && typeof gameOverDefaultAudio !== 'undefined' && gameOverDefaultAudio) {
                    gameOverDefaultAudio.play().catch(()=>{});
                    const startVol = gameOverDefaultAudio.volume;
                    const targetVol = (typeof isMfxGameOverMuted !== 'undefined' && isMfxGameOverMuted) ? 0 : (typeof mfxGameOverVolume !== 'undefined' ? mfxGameOverVolume : 0.8);
                    
                    blurFadeInterval = setInterval(() => {
                        currentStep++;
                        const ratio = currentStep / steps;
                        if (gameOverDefaultAudio) gameOverDefaultAudio.volume = Math.min(targetVol, startVol + (targetVol - startVol) * ratio);
                        if (currentStep >= steps) clearInterval(blurFadeInterval);
                    }, (fadeDuration * 1000) / steps);
                } else if (wasGameOverRoundPlaying && typeof gameOverRoundAudio !== 'undefined' && gameOverRoundAudio) {
                    gameOverRoundAudio.play().catch(()=>{});
                    const startVol = gameOverRoundAudio.volume;
                    const targetVol = (typeof isMfxGameOverMuted !== 'undefined' && isMfxGameOverMuted) ? 0 : (typeof mfxGameOverVolume !== 'undefined' ? mfxGameOverVolume : 0.8);
                    
                    blurFadeInterval = setInterval(() => {
                        currentStep++;
                        const ratio = currentStep / steps;
                        if (gameOverRoundAudio) gameOverRoundAudio.volume = Math.min(targetVol, startVol + (targetVol - startVol) * ratio);
                        if (currentStep >= steps) clearInterval(blurFadeInterval);
                    }, (fadeDuration * 1000) / steps);
                }
            }
        }
    }
});

// --- REMASTERED GAME OVER / FAIL TAPE-STOP AUDIO TRANSITION ---
/**
 * Build or retrieve a cached quadratic delay curve for Web Audio tape-stop.
 * Delay d(t) = 0.5 * T * (t / T)^2 yields linear speed+pitch scale (1 - t / T).
 */
function _getTapeStopDelayCurve(duration) {
    const safeDuration = Math.max(0.1, Number(duration) || 1.5);
    const cacheKey = Math.round(safeDuration * 1000);
    let curve = _tapeStopCurveCache.get(cacheKey);
    if (curve) return curve;

    const samples = 129;
    const maxDelay = Math.min(2.4, 0.5 * safeDuration);
    curve = new Float32Array(samples);
    for (let i = 0; i < samples; i++) {
        const u = i / (samples - 1);
        curve[i] = maxDelay * u * u;
    }
    _tapeStopCurveCache.set(cacheKey, curve);
    return curve;
}

/**
 * Start Game Over / Hold-Exit slowdown effect.
 * When preservePitchEnabled is ON, keeps audio.preservesPitch=true intact (no pitch jump)
 * and renders a smooth C++ audio-thread Doppler tape-stop via DelayNode + analog lowpass sweep.
 */
function beginFailAudioTransition(duration, initialSpeed) {
    const safeDuration = Math.max(0.1, Number(duration) || 1.5);
    const currentRate = (typeof audio !== 'undefined' && audio) ? (audio.playbackRate || 1.0) : 1.0;
    const safeInitialSpeed = Math.max(0.20, Number(initialSpeed) || currentRate || 1.0);
    const preservePitch = typeof preservePitchEnabled !== 'undefined' && !!preservePitchEnabled;

    resetFailAudioTransition({ keepGain: true, keepPlaybackRate: true });

    if (preservePitch) {
        if (typeof audio !== 'undefined' && audio) {
            // Keep preservesPitch untouched & steady playbackRate above browser WSOLA glitch zone
            audio.preservesPitch = true;
            audio.mozPreservesPitch = true;
            audio.webkitPreservesPitch = true;
            audio.playbackRate = Math.max(0.25, safeInitialSpeed);
        }

        if (typeof audioCtx !== 'undefined' && audioCtx && !(typeof useAudioContextFallback !== 'undefined' && useAudioContextFallback) && tapeStopDelayNode && filterNode) {
            failAudioTransitionMode = 'web-audio-tape-stop';
            try {
                if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
                    audioCtx.resume().catch(() => { });
                }
                const now = audioCtx.currentTime;
                const startTime = now + 0.004;
                const curve = _getTapeStopDelayCurve(safeDuration);

                tapeStopDelayNode.delayTime.cancelScheduledValues(now);
                tapeStopDelayNode.delayTime.setValueAtTime(0, now);
                tapeStopDelayNode.delayTime.setValueCurveAtTime(curve, startTime, safeDuration);

                filterNode.frequency.cancelScheduledValues(now);
                filterNode.frequency.setValueAtTime(22050, now);
                filterNode.frequency.setValueAtTime(22050, startTime);
                filterNode.frequency.exponentialRampToValueAtTime(550, startTime + safeDuration);
            } catch (e) {
                failAudioTransitionMode = 'fallback';
            }
        } else {
            failAudioTransitionMode = 'fallback';
        }
    } else {
        if (typeof audio !== 'undefined' && audio) {
            audio.preservesPitch = false;
            audio.mozPreservesPitch = false;
            audio.webkitPreservesPitch = false;
        }
        failAudioTransitionMode = 'native';
    }

    return failAudioTransitionMode;
}

/**
 * Per-frame update during fail/hold-exit transition.
 */
function updateFailAudioTransition(speedRatio, initialSpeed) {
    const ratio = Math.max(0.0, Math.min(1.0, Number(speedRatio) || 0));
    const safeInitialSpeed = Math.max(0.20, Number(initialSpeed) || 1.0);
    const currentVol = (typeof isGameMuted !== 'undefined' && isGameMuted) ? 0 : (typeof gameVolume !== 'undefined' ? gameVolume : 1);
    const fadedVol = Math.max(0.0, currentVol * Math.pow(ratio, 1.5));

    if (typeof audio !== 'undefined' && audio) {
        if (failAudioTransitionMode === 'native' || failAudioTransitionMode === 'fallback') {
            audio.playbackRate = Math.max(0.20, safeInitialSpeed * ratio);
        }
        if (ratio <= 0.02 && !audio.paused) {
            audio.pause();
        }
        if (typeof useAudioContextFallback !== 'undefined' && useAudioContextFallback) {
            audio.volume = fadedVol;
        }
    }

    if (typeof gainNode !== 'undefined' && gainNode) {
        gainNode.gain.value = fadedVol;
    }
}

/**
 * Cancel scheduled tape-stop delay/filter curves and restore clean normal playback graph.
 */
function resetFailAudioTransition(options = {}) {
    failAudioTransitionMode = 'none';

    if (typeof audioCtx !== 'undefined' && audioCtx) {
        const now = audioCtx.currentTime;
        if (tapeStopDelayNode) {
            tapeStopDelayNode.delayTime.cancelScheduledValues(now);
            tapeStopDelayNode.delayTime.setValueAtTime(0, now);
        }
        if (filterNode) {
            filterNode.frequency.cancelScheduledValues(now);
            filterNode.frequency.setValueAtTime(22050, now);
        }
        if (!options.keepGain && typeof gainNode !== 'undefined' && gainNode) {
            const targetVol = options.zeroGain
                ? 0
                : ((typeof isGameMuted !== 'undefined' && isGameMuted) ? 0 : (typeof gameVolume !== 'undefined' ? gameVolume : 1));
            gainNode.gain.cancelScheduledValues(now);
            gainNode.gain.setValueAtTime(targetVol, now);
        }
    } else if (!options.keepGain && typeof gainNode !== 'undefined' && gainNode) {
        const targetVol = options.zeroGain
            ? 0
            : ((typeof isGameMuted !== 'undefined' && isGameMuted) ? 0 : (typeof gameVolume !== 'undefined' ? gameVolume : 1));
        gainNode.gain.value = targetVol;
    }

    if (typeof audio !== 'undefined' && audio) {
        if (options.restoreVolume && typeof useAudioContextFallback !== 'undefined' && useAudioContextFallback) {
            audio.volume = (typeof isGameMuted !== 'undefined' && isGameMuted) ? 0 : (typeof gameVolume !== 'undefined' ? gameVolume : 1);
        }
        if (options.restorePitchFlag) {
            const pitchFlag = typeof preservePitchEnabled !== 'undefined' ? !!preservePitchEnabled : false;
            audio.preservesPitch = pitchFlag;
            audio.mozPreservesPitch = pitchFlag;
            audio.webkitPreservesPitch = pitchFlag;
        }
    }
}

window._getTapeStopDelayCurve = _getTapeStopDelayCurve;
window.beginFailAudioTransition = beginFailAudioTransition;
window.updateFailAudioTransition = updateFailAudioTransition;
window.resetFailAudioTransition = resetFailAudioTransition;