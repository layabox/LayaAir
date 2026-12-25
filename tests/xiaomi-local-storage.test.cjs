const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const bundles = ['core', 'adapter-xiaomi'].map(name => {
    const filename = path.join(__dirname, `../build/libs/laya.${name}.js`);
    return new vm.Script(fs.readFileSync(filename, 'utf8'), { filename });
});

function startSession(persistentStorage, withFullStorageAPI = true) {
    const sessionStorage = new Map();
    const qg = {
        getSystemInfoSync: () => ({ platform: 'android', pixelRatio: 3 }),
        getFileSystemManager: () => ({}),
        getStorageSync: key => persistentStorage.get(key) ?? '',
        setStorageSync: (key, value) => persistentStorage.set(key, value),
        removeStorageSync: key => persistentStorage.delete(key),
        clearStorageSync: () => persistentStorage.clear(),
        getStorageInfoSync: () => ({ keys: [...persistentStorage.keys()] })
    };
    if (!withFullStorageAPI)
        delete qg.removeStorageSync;

    const localStorage = {
        get length() { return sessionStorage.size; },
        getItem: key => sessionStorage.get(key) ?? null,
        setItem: (key, value) => sessionStorage.set(key, value),
        removeItem: key => sessionStorage.delete(key),
        clear: () => sessionStorage.clear()
    };
    const runtime = vm.createContext({ console, performance, setTimeout, clearTimeout, document: {}, localStorage, qg });
    runtime.window = runtime;
    for (const bundle of bundles)
        bundle.runInContext(runtime);

    runtime.Laya.PAL.__init__();
    return runtime.Laya.LocalStorage;
}

test('Xiaomi LocalStorage persists strings and JSON across fresh game sessions', () => {
    const persistentStorage = new Map();
    const firstSession = startSession(persistentStorage);
    firstSession.setItem('name', 'player');
    firstSession.setItem('empty', '');
    firstSession.setJSON('progress', { level: 3 });

    const nextSession = startSession(persistentStorage);
    assert.equal(nextSession.getItem('name'), 'player');
    assert.equal(nextSession.getItem('empty'), '');
    assert.equal(nextSession.getItem('missing'), null);
    assert.equal(nextSession.getJSON('progress').level, 3);
    assert.equal(nextSession.count, 3);

    nextSession.removeItem('name');
    const afterRemoval = startSession(persistentStorage);
    assert.equal(afterRemoval.getItem('name'), null);
    assert.equal(afterRemoval.count, 2);

    afterRemoval.clear();
    assert.equal(startSession(persistentStorage).count, 0);
});

test('Xiaomi LocalStorage falls back to window.localStorage when a sync API is unavailable', () => {
    const persistentStorage = new Map();
    const storage = startSession(persistentStorage, false);
    storage.setItem('name', 'player');
    assert.equal(storage.getItem('name'), 'player');
    assert.equal(storage.count, 1);
    storage.removeItem('name');
    assert.equal(storage.getItem('name'), null);
    assert.equal(persistentStorage.size, 0);
});
