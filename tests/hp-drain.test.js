const test = require('node:test');
const assert = require('node:assert/strict');
const { HpDrain } = require('../js/game/modes/hp-drain.js');

const cases = [
    ['mania', 'easy', 1, 2, 1, 0, 2, 2, 20],
    ['mania', 'normal', 2, 4, 2, 0, 4, 3, 30],
    ['mania', 'hard', 3, 6, 3, 0, 6, 4, 40],
    ['mania', 'asian', 4, 8, 4, 0, 8, 5, 50],
    ['beat_shooter', 'easy', 2, 2, 1, -1, 4, 3, 30],
    ['beat_shooter', 'normal', 3, 4, 1, -2, 6, 4, 40],
    ['beat_shooter', 'hard', 5, 6, 2, -3, 10, 6, 55],
    ['beat_shooter', 'asian', 7, 8, 2, -4, 14, 8, 70]
];

for (const [mode, difficulty, drain, perfect, great, good, base, step, cap] of cases) {
    test(`${mode} ${difficulty}: drain, judgement and miss cap`, () => {
        const hp = new HpDrain(mode, difficulty, [0, 1, 2.5, 4.01]);
        assert.equal(hp.advance(4.01), 200 - 2.5 * drain);
        hp.hp = 100;
        assert.equal(hp.judge('perfect', 5), perfect);
        assert.equal(hp.judge('great', 6), great);
        assert.equal(hp.judge('good', 7), good);
        assert.equal(hp.judge('miss', 8), -base);
        assert.equal(hp.judge('miss', 9), -(base + step));

        hp.hp = 200;
        hp.missStreak = 100;
        assert.equal(hp.judge('miss', 10), -cap);
        assert.equal(hp.maxMissStreak, 101);
    });
}

test('healing is limited to 20 in a rolling second and does not waste capacity at full HP', () => {
    const hp = new HpDrain('mania', 'asian', []);
    assert.equal(hp.judge('perfect', 0), 0);
    hp.hp = 100;
    assert.equal(hp.judge('perfect', 0), 8);
    assert.equal(hp.judge('perfect', 0.1), 8);
    assert.equal(hp.judge('perfect', 0.2), 4);
    assert.equal(hp.judge('perfect', 0.99), 0);
    assert.equal(hp.judge('perfect', 1), 8);
});

test('mania and shooter reduce miss streak according to their respective rules', () => {
    const mania = new HpDrain('mania', 'normal', []);
    const shooter = new HpDrain('beat_shooter', 'normal', []);
    for (const hp of [mania, shooter]) {
        hp.judge('miss', 0);
        hp.judge('miss', 0);
        hp.judge('miss', 0);
        hp.judge('great', 0);
    }
    assert.equal(mania.missStreak, 2);
    assert.equal(shooter.missStreak, 3);
    mania.judge('perfect', 0);
    shooter.judge('perfect', 0);
    assert.equal(mania.missStreak, 0);
    assert.equal(shooter.missStreak, 2);
    assert.equal(mania.maxMissStreak, 3);
});

test('a shooter rim hit costs exactly one HP without changing the miss streak', () => {
    for (const difficulty of ['easy', 'normal', 'hard', 'asian']) {
        const hp = new HpDrain('beat_shooter', difficulty, []);
        hp.judge('miss', 0);
        const streak = hp.missStreak;
        assert.equal(hp.judge('rim', 0), -1);
        assert.equal(hp.missStreak, streak);
    }
    assert.throws(() => new HpDrain('mania', 'normal', []).judge('rim', 0), RangeError);
});

test('a long break stays paused through misses until a later note is hit', () => {
    const hp = new HpDrain('mania', 'normal', [0, 1, 3, 4, 5]);
    assert.equal(hp.advance(1), 198);
    assert.equal(hp.advance(3), 198);
    assert.equal(hp.judge('miss', 3.18, 3), -4);
    assert.equal(hp.advance(4), 194);
    hp.judge('good', 4, 4);
    assert.equal(hp.advance(5), 192);
});

test('an early hit after a break resumes drain at the beat, not at the tap', () => {
    const hp = new HpDrain('mania', 'normal', [0, 2, 3]);
    hp.judge('good', 1.9, 2);
    assert.equal(hp.advance(2), 200);
    assert.equal(hp.advance(2.5), 199);
    assert.equal(hp.advance(3), 198);
});

test('HP never leaves 0..200, tracks its minimum and cannot recover after death', () => {
    const hp = new HpDrain('beat_shooter', 'asian', []);
    for (let i = 0; i < 10; i++) hp.judge('miss', i);
    assert.equal(hp.hp, 0);
    assert.equal(hp.lowestHp, 0);
    assert.equal(hp.judge('perfect', 10), 0);
    assert.equal(hp.hp, 0);
});

test('records the exact death time when drain crosses zero between frames', () => {
    const hp = new HpDrain('beat_shooter', 'asian', [0, 1, 2, 3]);
    hp.hp = 10;
    hp.advance(3);
    assert.ok(Math.abs(hp.deathTime - 10 / 7) < 1e-10);
    assert.equal(hp.lowestHp, 0);
});

test('invalid inputs are rejected', () => {
    assert.throws(() => new HpDrain('hopper', 'normal', []), RangeError);
    assert.throws(() => new HpDrain('mania', 'normal', [2, 1]), TypeError);
    const hp = new HpDrain('mania', 'normal', []);
    assert.throws(() => hp.judge('bad', 0), RangeError);
    hp.advance(1);
    assert.throws(() => hp.advance(0), RangeError);
});
