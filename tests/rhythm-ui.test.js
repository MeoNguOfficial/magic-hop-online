const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { HpDrain } = require('../js/game/modes/hp-drain.js');
const { RhythmSession } = require('../js/game/modes/rhythm-session.js');

class EventTargetMock {
    constructor() { this.listeners = new Map(); }
    addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, new Set());
        this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
    emit(type, data = {}) {
        for (const fn of this.listeners.get(type) || []) {
            fn({ preventDefault() {}, stopPropagation() {}, ...data });
        }
    }
}

function createFixture(mode, beats, getPlayerX = () => 0, getTarget = () => ({ x: 0, maxOffset: 3 })) {
    const root = new EventTargetMock();
    root.devicePixelRatio = 1;
    const context2d = {};
    for (const name of ['setTransform', 'fillRect', 'fillText', 'strokeRect', 'beginPath', 'arc', 'stroke', 'fill']) {
        context2d[name] = () => {};
    }
    class Element extends EventTargetMock {
        constructor() {
            super();
            this.style = {};
            this.classList = { add() {}, remove() {}, toggle() {} };
            this.clientWidth = 1000;
            this.clientHeight = 600;
            this.width = 0;
            this.height = 0;
            this.children = [];
        }
        append(...nodes) { this.children.push(...nodes); }
        appendChild(node) { this.children.push(node); }
        remove() { this.removed = true; }
        setAttribute() {}
        setPointerCapture() {}
        getContext() { return context2d; }
        getBoundingClientRect() { return { left: 0, top: 0, width: 1000, height: 600 }; }
        querySelector(selector) {
            if (!this[selector]) this[selector] = new Element();
            return this[selector];
        }
    }
    const document = { body: new Element(), createElement: () => new Element() };
    vm.runInNewContext(fs.readFileSync(require.resolve('../js/game/modes/rhythm-ui.js'), 'utf8'), { window: root, document });
    const session = new RhythmSession({
        mode, difficulty: 'normal', beats, random: () => 0,
        hpFactory: (m, d, times) => new HpDrain(m, d, times),
        scoreManagement: {
            calculateSingleHit(perfect, score, combo, streak, scale) {
                return { score: score + 1, comboCount: perfect ? combo + 1 : 0, nonPerfectStreak: streak, currentTileScale: scale };
            }
        }
    });
    const audio = { currentTime: 0, paused: false, ended: false };
    let playing = true;
    let completed = null;
    const ui = root.RhythmModeUI.create({
        session, audio, getPlayerX, getTarget, isPlaying: () => playing,
        onChange() {}, onFinish: value => { completed = value; }
    });
    return { root, session, audio, ui, setPlaying: value => { playing = value; }, result: () => completed };
}

test('Piano releases a hold made during pause when play resumes', () => {
    const f = createFixture('mania', [[1, 3]]);
    f.audio.currentTime = 1;
    f.root.emit('keydown', { code: 'KeyD' });
    f.audio.currentTime = 2;
    f.setPlaying(false);
    f.audio.paused = true;
    f.root.emit('keyup', { code: 'KeyD' });
    assert.deepEqual(f.session.hits, [1]);
    f.setPlaying(true);
    f.audio.paused = false;
    f.ui.update();
    assert.deepEqual(f.session.hits, [1, 0]);
    f.ui.destroy();
    assert.equal(f.root.listeners.get('keydown').size, 0);
});

test('Shooter judges each beat using the position at its own timestamp', () => {
    let x = 0;
    const f = createFixture('beat_shooter', [1, 1.2], () => x,
        note => ({ x: note.time === 1 ? 0 : 4, maxOffset: 3 }));
    f.audio.currentTime = 0.9;
    f.root.emit('mousemove');
    x = 4;
    f.audio.currentTime = 1.1;
    f.root.emit('mousemove');
    f.audio.currentTime = 1.3;
    f.ui.update();
    assert.deepEqual(f.session.hits, [1, 1]);
    assert.equal(f.session.lastJudgement, 'perfect');
    f.audio.ended = true;
    f.ui.update();
    assert.equal(f.result(), true);
    f.ui.destroy();
});
