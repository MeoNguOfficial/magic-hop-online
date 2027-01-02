const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('devtool probes stop after admin login without hiding application logs', () => {
    const output = [];
    const timers = [];
    const values = new Map();
    let authReads = 0;
    const localStorage = {
        getItem: key => {
            if (key === 'auth_user') authReads++;
            return values.get(key) ?? null;
        },
        setItem: (key, value) => values.set(key, String(value)),
        removeItem: key => values.delete(key)
    };
    const console = {};
    for (const method of ['log', 'info', 'warn', 'error', 'debug', 'trace', 'dir', 'dirxml', 'table', 'group', 'groupCollapsed', 'groupEnd', 'count', 'countReset', 'assert', 'time', 'timeLog', 'timeEnd', 'clear']) {
        console[method] = (...args) => output.push({ method, args });
    }
    const document = {
        hidden: false,
        visibilityState: 'visible',
        querySelector: () => null,
        getElementById: () => null,
        createElement: () => ({}),
        addEventListener() {},
        removeEventListener() {}
    };
    const location = { search: '', protocol: 'https:', href: 'https://example.test/', replace() {} };
    const setInterval = callback => { timers.push(callback); return timers.length; };
    const window = {
        console, document, localStorage, location, setInterval,
        setTimeout: () => 1, clearTimeout() {}, clearInterval() {},
        addEventListener() {}, removeEventListener() {},
        outerWidth: 1000, innerWidth: 1000, outerHeight: 800, innerHeight: 800,
        devicePixelRatio: 1, screen: {}
    };
    window.top = window;
    window.parent = window;
    const context = {
        window, document, location, localStorage, console, setInterval,
        setTimeout: window.setTimeout, clearInterval: window.clearInterval,
        navigator: { userAgent: 'Mozilla/5.0 Chrome/120.0', platform: 'Win32', maxTouchPoints: 0 },
        performance: { now: () => 0 },
        URLSearchParams
    };
    context.globalThis = window;
    const root = path.join(__dirname, '..');
    vm.runInNewContext(fs.readFileSync(path.join(root, 'js', 'libs', 'disable-devtool.min.js'), 'utf8'), context);
    vm.runInNewContext(fs.readFileSync(path.join(root, 'js', 'core', 'app-main.js'), 'utf8'), context);

    assert.equal(window.DisableDevtool.isRunning, true);
    assert.equal(timers.length, 2);
    let readsBeforeTick = authReads;
    timers[0]();
    assert.ok(authReads - readsBeforeTick > 1, 'guest detectors run');
    assert.equal(output.length, 0);

    localStorage.setItem('auth_user', JSON.stringify({ id: 2, is_admin: true }));
    readsBeforeTick = authReads;
    timers[0]();
    timers[0]();
    assert.equal(authReads - readsBeforeTick, 2, 'admin skips both detector cycles');
    assert.equal(output.length, 0);

    console.log('application message');
    assert.equal(output.length, 1);
    assert.equal(output[0].args[0], 'application message');

    localStorage.removeItem('auth_user');
    assert.equal(window.isAllowedBypass(), false);
    readsBeforeTick = authReads;
    timers[0]();
    assert.ok(authReads - readsBeforeTick > 1, 'detectors resume after logout');
    assert.equal(output.length, 1);

    window.setDevMode(true, 7);
    readsBeforeTick = authReads;
    timers[0]();
    assert.equal(authReads, readsBeforeTick, 'dev mode suspends detectors');
    window.setDevMode(false, 0);
    readsBeforeTick = authReads;
    timers[0]();
    assert.ok(authReads - readsBeforeTick > 1, 'detectors resume after dev mode');
});
