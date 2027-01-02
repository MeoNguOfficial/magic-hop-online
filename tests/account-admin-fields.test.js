const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function extract(file, startMarker, endMarker, context) {
    const source = fs.readFileSync(path.join(root, ...file), 'utf8');
    const start = source.indexOf(startMarker);
    const end = source.indexOf(endMarker, start);
    assert.ok(start >= 0 && end > start);
    vm.runInNewContext(source.slice(start, end), context);
}

function settingsContext() {
    const values = new Map([
        ['auth_token', 'token'], ['auth_user', '{"id":"user-1"}'],
        ['isRelativePC', 'true'], ['gameVolume', '0.4'], ['graphicsQuality', 'fhd']
    ]);
    const storage = {
        getItem: key => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, String(value))
    };
    const dialogs = [];
    let reloads = 0;
    const uploads = [];
    const window = {
        location: { reload() { reloads++; } },
        ApiService: {
            updateSettings: async (id, data) => uploads.push({ id, data }),
            getMeForSettings: async () => ({ data: { data: { user: {
                id: 'user-1', setting: {
                    audio: { game_volume: 0.7 },
                    graphics: { fps_display_mode: 'compact' },
                    gameplay: { is_relative_pc: false }
                }
            } } } })
        }
    };
    const context = {
        window, localStorage: storage, console, activeLang: 'vi',
        getAuthUser: () => JSON.parse(storage.getItem('auth_user')),
        showCyberModal: options => dialogs.push(options)
    };
    extract(['js', 'ui', 'account.js'], 'const accountSettingFields =', 'function renderUpdateInfoState(', context);
    return { context, values, dialogs, uploads, getReloads: () => reloads };
}

test('settings sync only uploads explicit supported local values', async () => {
    const { context, dialogs, uploads } = settingsContext();
    context.confirmSettingsSync({ id: 'user-1' }, 'upload');
    assert.equal(uploads.length, 0);
    await dialogs[0].onConfirm();
    assert.deepEqual(JSON.parse(JSON.stringify(uploads)), [{
        id: 'user-1', data: { is_relative_pc: true, game_volume: 0.4, graphics_quality: 'fhd' }
    }]);
});

test('login offers account settings only from a live response', async () => {
    const renders = [];
    let response = { data: { data: { user: { id: 'user-1', setting: { audio: {} } } } } };
    const context = {
        localStorage: {
            getItem: key => key === 'auth_token' ? 'token' : null,
            setItem() {},
            removeItem() {}
        },
        window: { ApiService: { getMe: async () => response } },
        renderLoggedInState: (user, prompt) => renders.push({ user, prompt }),
        saveAccountToSavedList() {}, syncServerDataToLocal() {}, goToLoggedOutOrSwitchState() {},
        showRankingBanWarning() {},
        console
    };
    extract(['js', 'ui', 'account.js'], 'async function checkLoginStatus(', 'function renderLoggedInState(', context);
    await context.checkLoginStatus(false, true);
    assert.equal(renders[0].prompt, true);
    response = { ...response, isCached: true };
    await context.checkLoginStatus(false, true);
    assert.equal(renders[1].prompt, false);
});

test('ranking ban applies only while the ban is still active', () => {
    const context = {};
    extract(['js', 'ui', 'account.js'], 'function getRankingBan(', 'function rankingBanHtml(', context);
    assert.ok(context.getRankingBan({ is_banned: true, banned_until: null }));
    assert.ok(context.getRankingBan({ is_banned: 1, banned_until: '2999-01-01T00:00:00Z' }));
    assert.equal(context.getRankingBan({ is_banned: true, banned_until: '2000-01-01T00:00:00Z' }), null);
    assert.equal(context.getRankingBan({ is_banned: false }), null);
});

test('settings download requires confirmation and rejects account switches', async () => {
    const { context, values, dialogs, getReloads } = settingsContext();
    context.confirmSettingsSync({ id: 'user-1' }, 'download');
    assert.equal(values.get('gameVolume'), '0.4');
    assert.equal(getReloads(), 0);
    await dialogs[0].onConfirm();
    assert.equal(values.get('gameVolume'), '0.7');
    assert.equal(values.get('isRelativePC'), 'false');
    assert.equal(values.get('showFpsEnabled'), 'true');
    assert.equal(getReloads(), 1);

    context.confirmSettingsSync({ id: 'user-1' }, 'download');
    values.set('auth_token', 'another-token');
    await dialogs[1].onConfirm();
    assert.equal(getReloads(), 1);
});

test('invalid server settings do not partially overwrite local settings', () => {
    const { context, values } = settingsContext();
    assert.throws(() => context.accountSettingsToLocal({
        audio: { game_volume: 0.2 }, gameplay: { is_relative_pc: 'false' }
    }), /Invalid setting/);
    assert.equal(values.get('gameVolume'), '0.4');
});

test('beatmap mode fields preserve reuse flags and optional arrays', () => {
    const elements = {
        'edit-bm-piano-reuse': { checked: true },
        'edit-bm-piano-beats': { value: '[1,2]' },
        'edit-bm-shooter-reuse': { checked: false },
        'edit-bm-shooter-beats': { value: '' }
    };
    const context = { document: { getElementById: id => elements[id] } };
    extract(['js', 'ui', 'admin-panel.js'], 'function beatmapModeFields(', "document.getElementById('admin-beatmap-add-form')", context);
    assert.deepEqual(JSON.parse(JSON.stringify(context.beatmapModeFields('edit'))), {
        is_beatmap_can_use_with_piano: true, beats_for_piano: [1, 2],
        is_beatmap_can_use_with_shooter: false
    });
    elements['edit-bm-shooter-beats'].value = 'null';
    assert.equal(context.beatmapModeFields('edit').beats_for_shooter, null);
    elements['edit-bm-shooter-beats'].value = '{}';
    assert.throws(() => context.beatmapModeFields('edit'), /mảng/);
});

test('beatmap export retains mode charts and a reimportable URL', () => {
    const context = {};
    extract(['js', 'ui', 'admin-panel.js'], 'function beatmapExportData(', 'function exportBeatmapAsJson(', context);
    const result = context.beatmapExportData({
        name: 'Track', url: 'https://example.test/track.ogg', beats: [1],
        is_beatmap_can_use_with_piano: false, beats_for_piano: [2],
        is_beatmap_can_use_with_shooter: true, beats_for_shooter: null
    });
    assert.deepEqual(JSON.parse(JSON.stringify(result)), {
        name: 'Track', url: 'https://example.test/track.ogg', song: 'https://example.test/track.ogg',
        beats: [1], is_beatmap_can_use_with_piano: false, beats_for_piano: [2],
        is_beatmap_can_use_with_shooter: true
    });
});

test('user admin fields preserve blank values and support clearing dates', () => {
    const elements = {
        'edit-user-locked': { checked: true },
        'edit-user-attempts': { value: '3' },
        'edit-user-locked-until': { value: '', dataset: { original: '2027-01-02T00:00:00Z' } },
        'edit-user-banned-until': { value: '', dataset: { original: '' } },
        'edit-user-banned-reason': { value: '' }
    };
    const context = { document: { getElementById: id => elements[id] } };
    extract(['js', 'ui', 'admin-panel.js'], 'function userAdminFields(', "document.getElementById('btn-add-user')", context);
    assert.deepEqual(JSON.parse(JSON.stringify(context.userAdminFields('edit'))), {
        is_locked: true, login_attempts: 3, locked_until: null
    });
    elements['edit-user-locked-until'].value = '2027-01-02T12:30';
    elements['edit-user-locked-until'].dataset.originalInput = '2027-01-02T12:30';
    assert.equal('locked_until' in context.userAdminFields('edit'), false);
});

function infoContext() {
    const listeners = {};
    const elements = {
        'account-tab-content': { innerHTML: '' },
        'btn-cancel-update': { addEventListener() {} },
        'form-update-info': { addEventListener: (_, fn) => { listeners.submit = fn; } },
        'update-realname': { value: 'Name' },
        'update-email': { value: 'user@example.test' },
        'update-phone': { value: '123' },
        'update-identity-type': { value: '' },
        'update-identity-number': { value: '' },
        'update-password': { value: 'private-password' },
        'update-info-status': { textContent: '' }
    };
    const calls = [];
    const button = { disabled: false };
    const values = new Map([['auth_token', 'token']]);
    const dialogs = [];
    const context = {
        document: { getElementById: id => elements[id] },
        activeLang: 'vi', API_BASE_URL: 'https://example.test/api',
        localStorage: { getItem: key => values.get(key) },
        getAuthUser: () => ({ id: 'user-1' }),
        window: {
            location: { href: 'http://example.test/' },
            ApiService: {
                updateIdentity: async data => calls.push({ kind: 'identity', data }),
                updateUser: async (id, data) => calls.push({ kind: 'profile', id, data })
            }
        },
        URL, t: key => key, renderLoggedInState() {}, checkLoginStatus() {},
        showCyberModal: options => dialogs.push(options)
    };
    extract(['js', 'ui', 'account.js'], 'function renderUpdateInfoState(', 'function renderChangePasswordState(', context);
    context.renderUpdateInfoState({ id: 'user-1' });
    const event = { preventDefault() {}, currentTarget: { querySelector: () => button } };
    return { context, elements, calls, values, dialogs, submit: () => listeners.submit(event) };
}

test('profile update omits identity when both identity fields are blank', async () => {
    const { elements, calls, submit } = infoContext();
    assert.match(elements['account-tab-content'].innerHTML, /id="update-age" disabled/);
    await submit();
    assert.deepEqual(calls.map(call => call.kind), ['profile']);
    assert.equal(elements['update-password'].value, '');
});

test('identity update requires both fields and HTTPS', async () => {
    const { context, elements, calls, submit } = infoContext();
    elements['update-identity-type'].value = 'passport';
    await submit();
    assert.match(elements['update-info-status'].textContent, /loại và nhập số/);
    elements['update-identity-type'].value = '';
    elements['update-identity-number'].value = 'private-number';
    await submit();
    assert.match(elements['update-info-status'].textContent, /loại và nhập số/);
    elements['update-identity-type'].value = 'passport';
    context.API_BASE_URL = 'http://example.test/api';
    await submit();
    assert.equal(calls.length, 0);
    assert.match(elements['update-info-status'].textContent, /HTTPS/);
    assert.equal(elements['update-password'].value, '');
});

test('identity is saved before profile and sensitive inputs are cleared', async () => {
    const { context, elements, calls, submit } = infoContext();
    context.API_BASE_URL = 'http://localhost/api';
    elements['update-identity-type'].value = 'passport';
    elements['update-identity-number'].value = 'private-number';
    await submit();
    assert.deepEqual(calls.map(call => call.kind), ['identity', 'profile']);
    assert.deepEqual(JSON.parse(JSON.stringify(calls[0].data)), {
        identity_type: 'passport', identity_number: 'private-number', current_password: 'private-password'
    });
    assert.equal(elements['update-identity-number'].value, '');
    assert.equal(elements['update-password'].value, '');
});

test('identity failure stops profile update and clears sensitive inputs', async () => {
    const { context, elements, calls, submit } = infoContext();
    elements['update-identity-type'].value = 'cccd';
    elements['update-identity-number'].value = 'private-number';
    context.window.ApiService.updateIdentity = async () => { throw { response: { data: { message: 'Identity failed' } } }; };
    await submit();
    assert.equal(calls.length, 0);
    assert.equal(elements['update-info-status'].textContent, 'Identity failed');
    assert.equal(elements['update-password'].value, '');
    assert.equal(elements['update-identity-number'].value, '');
});

test('profile failure after identity reports partial success without resending identity', async () => {
    const { context, elements, calls, submit } = infoContext();
    elements['update-identity-type'].value = 'cmnd';
    elements['update-identity-number'].value = 'private-number';
    context.window.ApiService.updateUser = async () => { throw { response: { data: { message: 'Profile failed' } } }; };
    await submit();
    assert.equal(calls.length, 1);
    assert.match(elements['update-info-status'].textContent, /Đã lưu định danh.*Profile failed/);
    assert.equal(elements['update-identity-type'].value, '');
    assert.equal(elements['update-realname'].value, 'Name');
    context.window.ApiService.updateUser = async () => calls.push({ kind: 'profile' });
    elements['update-password'].value = 'private-password';
    await submit();
    assert.deepEqual(calls.map(call => call.kind), ['identity', 'profile']);
});

test('session changes prevent updates before and after saving identity', async () => {
    const { context, elements, calls, values, submit } = infoContext();
    values.set('auth_token', 'new-token');
    await submit();
    assert.equal(calls.length, 0);
    assert.match(elements['update-info-status'].textContent, /Phiên đăng nhập đã thay đổi/);

    values.set('auth_token', 'token');
    elements['update-password'].value = 'private-password';
    elements['update-identity-type'].value = 'cccd';
    elements['update-identity-number'].value = 'private-number';
    context.window.ApiService.updateIdentity = async () => { values.set('auth_token', 'new-token'); };
    await submit();
    assert.equal(calls.length, 0);
    assert.match(elements['update-info-status'].textContent, /Đã lưu định danh.*phiên đã thay đổi/);
});

test('score factor management loads, updates and reports history errors', async () => {
    const listeners = {};
    const list = { innerHTML: '', addEventListener: (name, fn) => { listeners[name] = fn; } };
    const status = { textContent: '' };
    const history = { textContent: '', innerHTML: '', querySelectorAll: () => [] };
    const elements = {
        'score-factors-list': list,
        'score-factors-status': status,
        'score-factor-history': history,
        'score-factors-refresh': { addEventListener() {} }
    };
    const updates = [];
    const context = {
        document: { getElementById: id => elements[id] },
        ctxEsc: value => String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[char]),
        ApiService: {
            getScoreFactors: async () => ({ data: { data: [{
                id: 1, category: 'modifier', key: 'test', display_name: '<test>',
                multiplier: '1.00', save_to_leaderboard: true
            }] } }),
            updateScoreFactor: async (id, value) => updates.push({ id, value }),
            getScoreFactorHistory: async () => { throw new Error('History unavailable'); }
        }
    };
    extract(['js', 'ui', 'admin-panel.js'], 'async function loadScoreFactors()', 'const cardStatScores', context);
    await context.loadScoreFactors();
    assert.match(list.innerHTML, /&lt;test&gt;/);
    const button = { disabled: false };
    const form = {
        dataset: { id: '1' },
        querySelector: selector => selector === 'input' ? { value: '1.25' } : button
    };
    await listeners.submit({ preventDefault() {}, target: { closest: () => form } });
    assert.deepEqual(updates, [{ id: '1', value: '1.25' }]);
    assert.equal(status.textContent, 'Đã lưu hệ số điểm.');
    await context.loadScoreFactorHistory('1');
    assert.equal(history.textContent, 'History unavailable');
});
