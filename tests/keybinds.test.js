const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui', 'keybinds.js'), 'utf8');

function load(stored) {
    const storage = new Map(stored ? [['keybinds', stored]] : []);
    const window = { addEventListener() { } };
    vm.runInNewContext(source, {
        window,
        localStorage: {
            getItem: key => storage.get(key) ?? null,
            setItem: (key, value) => storage.set(key, value),
        },
        document: { readyState: 'complete', getElementById: () => null, querySelectorAll: () => [] },
    });
    return { api: window.KeybindSettings, storage };
}

test('keybinds default to D F J K when nothing valid is stored', () => {
    for (const stored of [null, 'oops', '["KeyA","KeyA","KeyJ","KeyK"]', '["Escape","KeyF","KeyJ","KeyK"]']) {
        assert.deepStrictEqual([...load(stored).api.get()], ['KeyD', 'KeyF', 'KeyJ', 'KeyK']);
    }
});

test('binding a used key swaps the two slots and reserved keys are refused', () => {
    const { api, storage } = load();
    assert.strictEqual(api.set(0, 'KeyK'), true);
    assert.strictEqual(api.set(1, 'Escape'), false);
    assert.deepStrictEqual(JSON.parse(storage.get('keybinds')), ['KeyK', 'KeyF', 'KeyJ', 'KeyD']);
});
