const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const root = path.join(__dirname, '..');

function createApi() {
    const calls = [];
    const storage = new Map();
    const axiosClient = {
        get: async (url, config) => {
            calls.push({ method: 'get', url, config });
            if (axiosClient.getError) throw axiosClient.getError;
            return { status: 200, data: {} };
        },
        post: async (url, data, config) => {
            calls.push({ method: 'post', url, data, config });
            return { status: 200, data: {} };
        },
        put: async (url, data, config) => {
            calls.push({ method: 'put', url, data, config });
            return { status: 200, data: {} };
        },
        delete: async (url, config) => {
            calls.push({ method: 'delete', url, config });
            return { status: 200, data: {} };
        },
        interceptors: { request: { use() {} }, response: { use() {} } }
    };
    const context = {
        axios: { create: () => axiosClient },
        API_BASE_URL: '/api',
        window: {},
        navigator: { onLine: true },
        localStorage: {
            getItem: key => storage.get(key) ?? null,
            setItem: (key, value) => storage.set(key, String(value)),
            removeItem: key => storage.delete(key)
        },
        console,
        URLSearchParams,
        setTimeout,
        File: class File {}
    };
    vm.runInNewContext(fs.readFileSync(path.join(root, 'js', 'services', 'api.js'), 'utf8'), context);
    return { api: context.window.ApiService, calls, axiosClient, context };
}

test('beatmap import keeps required fields and supported mode data, skips empty legacy fields', async () => {
    const { api, calls } = createApi();
    await api.importBeatmapJson({
        title: 'Track', file_url: 'https://example.test/a.ogg', beats: [1, [2, 3]],
        artist: '', bpm: null, old_field: 'unused', no_fake_block: false,
        is_beatmap_can_use_with_piano: false, beats_for_piano: [1, 2],
        beats_for_shooter: []
    });
    const call = calls[0];
    assert.equal(call.url, '/admin/beatmaps/import-json');
    assert.deepEqual(JSON.parse(JSON.stringify(call.data)), {
        name: 'Track', url: 'https://example.test/a.ogg', beats: [1, [2, 3]],
        no_fake_block: false, is_beatmap_can_use_with_piano: false, beats_for_piano: [1, 2]
    });
    assert.throws(() => api.importBeatmapJson([]), /JSON/);
    await api.importBeatmapJson({ name: 'Old', song: 'https://example.test/old.mp3', beats: [1] });
    assert.equal(calls[1].data.url, 'https://example.test/old.mp3');
});

test('score deletion specifies the game mode and 403 errors do not fall back to cache', async () => {
    const { api, calls, axiosClient } = createApi();
    await api.deleteScore(7, 'piano');
    assert.equal(calls[0].url, '/scores/7');
    assert.equal(calls[0].config.params.game_mode, 'piano');
    const denied = new Error('Forbidden');
    denied.response = { status: 403 };
    axiosClient.getError = denied;
    await assert.rejects(api.getScores(), error => error === denied);
});

test('offline leaderboard requests do not return cached beatmap details', async () => {
    const { api, context } = createApi();
    context.navigator.onLine = false;
    context.window.getCachedBeatmap = async () => ({ id: 12, beats: [1, 2, 3] });
    await assert.rejects(api.getLeaderboard(12, { game_mode: 'hopper' }), /Offline/);
});

test('score factor and settings management always use a live response', async () => {
    const { api, context, calls, axiosClient } = createApi();
    context.navigator.onLine = false;
    await api.getScoreFactors();
    await api.getScoreFactorHistory(3, { page: 2 });
    await api.getMeForSettings();
    assert.deepEqual(calls.map(call => call.url), [
        '/admin/score-factors', '/admin/score-factors/3/history', '/me'
    ]);
    assert.equal(calls[1].config.params.page, 2);
    const error = new Error('network unavailable');
    axiosClient.getError = error;
    await assert.rejects(api.getScoreFactors(), received => received === error);
    await assert.rejects(api.getMeForSettings(), received => received === error);
});

function createScoreSubmission(mode, usedRevive = false) {
    const source = fs.readFileSync(path.join(root, 'js', 'core', 'global.js'), 'utf8');
    const start = source.indexOf('async function submitScoreToServer(');
    const end = source.indexOf('window.submitScoreToServer = submitScoreToServer;', start);
    assert.ok(start >= 0 && end > start);
    const calls = [];
    const window = {
        EasyModeManager: { isEnabled: mode === 'easy' },
        HardModeManager: { isEnabled: mode === 'hard' },
        AsianModeManager: { isEnabled: mode === 'asian' },
        LastChanceExtension: { hasUsedRevive: () => usedRevive },
        ApiService: { postScore: async payload => calls.push(payload) }
    };
    const context = {
        window, console, selectedSongIndex: 0, activePlaylist: [{ id: 12 }],
        invertControlsEnabled: true,
        localStorage: { getItem: key => key === 'auth_token' ? 'token' : null },
        isAnyHelperModeActive: () => false
    };
    vm.runInNewContext(source.slice(start, end), context);
    return { submit: context.submitScoreToServer, calls, context };
}

test('score submission uses the new unified contract for each difficulty', async () => {
    for (const mode of ['easy', 'normal', 'hard', 'asian']) {
        const { submit, calls } = createScoreSubmission(mode, true);
        await submit(10, true, [1, 1, 1, 1], { isEndless: true });
        assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), {
            beatmap_id: 12, game_mode: 'hopper', score: 10, mode,
            is_normal_mode_passed: mode === 'normal', is_invert_controls: true,
            is_last_chance: true, is_endless: true, beat: [1, 1, 1, 1]
        });
    }
    const { submit, calls } = createScoreSubmission('normal');
    await submit(2, false, [1]);
    assert.equal(calls[0].is_last_chance, false);
    assert.equal(calls[0].is_endless, false);
    assert.equal(calls[0].is_normal_mode_passed, false);
});

test('rhythm scores are submitted under their own mode without passing Hopper', async () => {
    for (const gameMode of ['piano', 'shooter']) {
        const { submit, calls, context } = createScoreSubmission('normal');
        context.window.rhythmScoreMode = gameMode;
        await submit(2, true, [1]);
        assert.equal(calls[0].game_mode, gameMode);
        assert.equal(calls[0].is_normal_mode_passed, false);
    }
});

test('only a rejected score reverts the local save and warns about cheating', async () => {
    const run = async (finalScore, serverError) => {
        const { submit, context } = createScoreSubmission('normal');
        let reverted = 0;
        const modals = [];
        context.showCyberModal = options => modals.push(options);
        if (serverError) context.window.ApiService.postScore = async () => { throw { response: serverError }; };
        context.console = { warn() {}, error() {}, log() {} };
        await submit(finalScore, false, [1, 1], { localSave: Promise.resolve(() => reverted++) });
        return { reverted, modals: modals.length };
    };
    assert.deepEqual(await run(5), { reverted: 0, modals: 0 });
    assert.deepEqual(await run(6), { reverted: 1, modals: 1 });
    assert.deepEqual(await run(5, { status: 422, data: { errors: { score: ['too high'] } } }), { reverted: 1, modals: 1 });
    assert.deepEqual(await run(5, { status: 422, data: { errors: { mode: ['invalid'] } } }), { reverted: 0, modals: 1 });
});

test('switching accounts preserves legacy local scores when server returns a unified score', async () => {
    const source = fs.readFileSync(path.join(root, 'js', 'ui', 'account.js'), 'utf8');
    const start = source.indexOf('async function syncServerDataToLocal(');
    const end = source.indexOf('window.syncServerDataToLocal = syncServerDataToLocal;', start);
    assert.ok(start >= 0 && end > start);
    let saved;
    const original = { songIndex: 0, score: 'MTIz', rageScore: 'NDU2' };
    const store = {
        get() {
            const request = { result: { ...original } };
            queueMicrotask(() => request.onsuccess());
            return request;
        },
        put(record) { saved = record; }
    };
    const context = {
        window: { ApiService: { getScores: async () => ({ data: { data: [{
            game_mode: 'hopper', score: 900, is_normal_mode_passed: true, beatmap: { id: 12 }
        }, {
            game_mode: 'shooter', easy_mode_score: 999, is_easy_mode_passed: true, beatmap: { id: 12 }
        }] } }) } },
        playlist: [{ id: 12 }],
        getDB: async () => ({ transaction: () => ({ objectStore: () => store }) }),
        btoa: value => Buffer.from(value).toString('base64'),
        console
    };
    vm.runInNewContext(source.slice(start, end), context);
    await context.syncServerDataToLocal('user-1');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(saved.score, original.score);
    assert.equal(saved.rageScore, original.rageScore);
    assert.equal(saved.easyScore, undefined);
    assert.equal(saved.isEasyModePassed, undefined);
    assert.equal(saved.isNormalModePassed, true);
});
