const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui', 'player-data.js'), 'utf8');
const user = { id: 'user-1', username: 'meo' };

function load({ records = [], songs = [] } = {}) {
    const store = new Map(records.map(record => [record.songIndex, record]));
    const local = new Map();
    const request = result => {
        const req = { result };
        queueMicrotask(() => req.onsuccess?.());
        return req;
    };
    const context = {
        window: {}, TextEncoder, TextDecoder, atob, btoa, playlist: songs,
        crypto: { getRandomValues: array => crypto.webcrypto.getRandomValues(array) },
        localStorage: { setItem: (key, value) => local.set(key, value) },
        accountSettingsFromLocal: () => ({ game_volume: 0.4 }),
        accountSettingsToLocal: ({ local: settings }) => Object.entries(settings).map(([key, value]) => [key, String(value)]),
        getDB: async () => ({
            transaction() {
                const transaction = {
                    objectStore: () => ({
                        getAll: () => request([...store.values()]),
                        get: key => request(store.get(key) && { ...store.get(key) }),
                        put: record => store.set(record.songIndex, record)
                    })
                };
                setImmediate(() => transaction.oncomplete?.());
                return transaction;
            }
        })
    };
    vm.runInNewContext(source, context);
    return { data: context.window.PlayerData, store, local };
}

test('built-in SHA-256 matches Node across block boundaries', () => {
    const { data } = load();
    for (const length of [0, 55, 56, 64, 1000]) {
        const input = Uint8Array.from({ length }, (_, i) => i % 251);
        assert.equal(Buffer.from(data.sha256(input)).toString('hex'), crypto.createHash('sha256').update(input).digest('hex'));
    }
});

test('bin files round-trip, hide the content and reject modified files', () => {
    const { data } = load();
    const payload = { account: { id: 'user-1', username: 'meo' }, note: 'Tiếng Việt' };
    const bytes = data.encode(payload);
    assert.ok(!Buffer.from(bytes).toString('latin1').includes('user-1'));
    assert.equal(JSON.stringify(data.decode(bytes)), JSON.stringify(payload));

    const changed = Uint8Array.from(bytes);
    changed[changed.length - 10] ^= 1;
    assert.throws(() => data.decode(changed), /tampered/);
    assert.throws(() => data.decode(new TextEncoder().encode('{"account":{}}')), /format/);
});

test('import requires both id and username, follows beatmap ids and keeps the higher score', async () => {
    const source = load({
        songs: [{ id: 'a' }, { id: 'b' }],
        records: [
            { songIndex: 0, score: btoa('900'), isNormalModePassed: true },
            { songIndex: 1, score: btoa('50') }
        ]
    });
    const payload = await source.data.collect(user);

    const target = load({ songs: [{ id: 'b' }, { id: 'a' }], records: [{ songIndex: 0, score: btoa('70') }] });
    for (const other of [{ id: 'user-2', username: 'meo' }, { id: 'user-1', username: 'other' }]) {
        await assert.rejects(target.data.apply(payload, other), /account/);
    }
    assert.equal(target.local.size, 0);

    const result = await target.data.apply(payload, user);
    assert.equal(result.imported, 2);
    assert.equal(atob(target.store.get(1).score), '900');
    assert.equal(target.store.get(1).isNormalModePassed, true);
    assert.equal(atob(target.store.get(0).score), '70');
    assert.equal(target.local.get('game_volume'), '0.4');
});

test('mode-specific score backups retain their mode and follow beatmap ids', async () => {
    const source = load({
        songs: [{ id: 'a' }, { id: 'b' }],
        records: [
            { songIndex: 0, score: btoa('10') },
            { songIndex: '0:piano', score: btoa('20'), isNormalModePassed: true },
            { songIndex: '1:shooter', score: btoa('30') }
        ]
    });
    const payload = await source.data.collect(user);
    const target = load({ songs: [{ id: 'b' }, { id: 'a' }] });
    await target.data.apply(payload, user);
    assert.equal(atob(target.store.get(1).score), '10');
    assert.equal(atob(target.store.get('1:piano').score), '20');
    assert.equal(atob(target.store.get('0:shooter').score), '30');
    assert.equal(target.store.get('1:piano').isNormalModePassed, true);
    payload.scores[1].gameMode = 'invalid';
    await assert.rejects(target.data.apply(payload, user), /format/);
});
