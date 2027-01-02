const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { HpDrain } = require('../js/game/modes/hp-drain.js');
const { RhythmSession, timingJudgement } = require('../js/game/modes/rhythm-session.js');

const context = {
    window: {},
    MAX_COMBO_BONUS: 20,
    COMBO_SCALE_RECOVERY_THRESHOLD: 5,
    MISS_SCALE_PENALTY_THRESHOLD: 3,
    TILE_SCALE_STEP: 0.1,
    TILE_SCALE_MIN: 0.5,
    TILE_SCALE_MAX: 1,
    STORE_NAME: 'scores',
    cachedBestScores: {},
    _scoreResult: {}
};
vm.runInNewContext(fs.readFileSync(require.resolve('../js/core/score_management.js'), 'utf8'), context);
const scoreManagement = context.window.ScoreManagement;

function session(mode, beats, difficulty = 'normal') {
    return new RhythmSession({
        mode, difficulty, beats, scoreManagement,
        hpFactory: (m, d, times) => new HpDrain(m, d, times),
        random: () => 0
    });
}

test('timing windows include the stated boundaries on both sides', () => {
    for (const sign of [-1, 1]) {
        assert.equal(timingJudgement(sign * 0.054), 'perfect');
        assert.equal(timingJudgement(sign * 0.0541), 'great');
        assert.equal(timingJudgement(sign * 0.117), 'great');
        assert.equal(timingJudgement(sign * 0.1171), 'good');
        assert.equal(timingJudgement(sign * 0.180), 'good');
        assert.equal(timingJudgement(sign * 0.181), 'miss');
    }
});

test('Piano uses Hopper scoring and judges hold start and end independently', () => {
    const game = session('mania', [1, [2, 3], 4]);
    assert.equal(game.press(0, 1), true);
    assert.equal(game.score, 2);
    assert.equal(game.press(0, 2.06), true);
    assert.equal(game.score, 3);
    assert.equal(game.combo, 0);
    assert.equal(game.release(0, 3), true);
    assert.equal(game.score, 5);
    assert.deepEqual(game.hits, [1, 1, 1]);
    game.advance(4.181);
    assert.equal(game.score, 3);
    assert.equal(game.hp.missStreak, 1);
});

test('early release is a separate miss, even when hold start was hit', () => {
    const game = session('mania', [[1, 3]]);
    game.press(0, 1);
    assert.equal(game.release(0, 2), true);
    assert.deepEqual(game.hits, [1, 0]);
    game.advance(3.2);
    assert.equal(game.hits.length, 2);
});

test('Shooter judges both dash endpoints and applies normal score with -1 HP on rim', () => {
    const game = session('beat_shooter', [[1, 2], 3], 'asian');
    game.advance(3, note => ({
        distance: note.kind === 'dash_start' ? 0 : note.kind === 'dash_end' ? 1 : 4,
        maxOffset: 3.1875
    }));
    assert.deepEqual(game.hits, [1, 1, 0]);
    assert.equal(game.score, 1);
    assert.equal(game.combo, 0);
    assert.equal(game.hp.missStreak, 1);
    assert.equal(game.lastJudgement, 'miss');
});

test('Shooter uses the Hopper center and outer hit boundaries', () => {
    const game = session('beat_shooter', [1, 2, 3]);
    const results = [];
    for (const [time, distance] of [[1, 0.6], [2, 3.1874], [3, 3.1875]]) {
        const before = game.hp.hp;
        game.advance(time, () => ({ distance, maxOffset: 3.1875 }));
        results.push(game.lastJudgement);
        if (time === 1) assert.equal(game.hp.hp, before - 1);
    }
    assert.deepEqual(results, ['rim', 'rim', 'miss']);
    assert.deepEqual(game.hits, [1, 1, 0]);
});

test('lane assignment does not overlap simultaneous notes or active holds', () => {
    const game = session('mania', [[1, 3], 2, 2]);
    assert.deepEqual(game.notes.filter(n => n.kind !== 'dash_end').map(n => n.lane), [0, 1, 2]);
    assert.throws(() => session('mania', [1, 1, 1, 1, 1]), /four simultaneous lanes/);
});

test('a late frame does not turn a missed note into a hit or count a hit twice', () => {
    const game = session('mania', [1, 2]);
    assert.equal(game.press(0, 1.181), false);
    assert.equal(game.press(0, 2), true);
    game.advance(3);
    assert.deepEqual(game.hits, [0, 1]);
});

test('Piano and Shooter best scores do not overwrite Hopper scores or pass flags', async () => {
    const records = new Map();
    const store = {
        get(key) {
            const request = {};
            queueMicrotask(() => { request.result = records.get(key); request.onsuccess(); });
            return request;
        },
        put(record) { records.set(record.songIndex, record); },
        delete(key) { records.delete(key); }
    };
    const song = {};
    const scoreContext = {
        ...context,
        window: {},
        cachedBestScores: {},
        activePlaylist: [song],
        localStorage: { getItem: () => null },
        getDB: async () => ({ transaction: () => ({ objectStore: () => store }) }),
        btoa: value => Buffer.from(value).toString('base64'),
        atob: value => Buffer.from(value, 'base64').toString()
    };
    vm.runInNewContext(fs.readFileSync(require.resolve('../js/core/score_management.js'), 'utf8'), scoreContext);
    await scoreContext.saveBestScore(0, 10);
    scoreContext.window.rhythmScoreMode = 'piano';
    await scoreContext.saveBestScore(0, 20, true);
    assert.equal(song.is_passed, undefined);
    scoreContext.window.rhythmScoreMode = 'shooter';
    await scoreContext.saveBestScore(0, 30, true);
    assert.equal(await scoreContext.getLocalBestScore(0), 30);
    scoreContext.window.rhythmScoreMode = 'piano';
    assert.equal(await scoreContext.getLocalBestScore(0), 20);
    scoreContext.window.rhythmScoreMode = null;
    assert.equal(await scoreContext.getLocalBestScore(0), 10);
});
