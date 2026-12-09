// Run after npm run build. Each backend loads its actual JS bundle with native calls recorded.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const libs = process.env.LAYA_TEST_LIBS || path.resolve(__dirname, '../../build/libs');

for (const backend of ['opengl_2D', 'modernAPIs_2D']) {
    const defaults = [];
    const submissions = [];
    class NativePassManager {
        static setDefaultPixelSnap(enabled) { defaults.push(enabled); }
        apply(context, time) { submissions.push([context, time]); }
    }
    function loadRuntime() {
        const context = vm.createContext({
            console, performance, setTimeout, clearTimeout, document: {}, navigator: {},
            conchRTRender2DPassManager: NativePassManager,
        });
        context.window = context;
        for (const lib of ['core', backend]) {
            const filename = path.join(libs, `laya.${lib}.js`);
            vm.runInContext(fs.readFileSync(filename, 'utf8'), context, {filename});
        }
        return context.Laya;
    }
    const {Config, PixelSnapMode, Sprite, RTRenderStruct2D, RTRender2DPass, RTRender2DPassManager} = loadRuntime();

    function renderStruct(modes) {
        const struct = Object.create(RTRenderStruct2D.prototype);
        struct._nativeObj = {setPixelSnapMode: mode => modes.push(mode)};
        return struct;
    }

    function sprite(modes) {
        const node = Object.create(Sprite.prototype);
        node._pixelSnap = node._pixelSnapInherited = PixelSnapMode.Inherit;
        node._$children = [];
        node._struct = renderStruct(modes);
        return node;
    }

    const parentModes = [], inheritedModes = [], overrideModes = [], cacheModes = [];
    const parent = sprite(parentModes), inherited = sprite(inheritedModes), override = sprite(overrideModes);
    parent._subStruct = renderStruct(cacheModes);
    parent._$children = [inherited, override];
    inherited._parent = override._parent = parent;
    override.pixelSnap = PixelSnapMode.Off;
    parent.pixelSnap = PixelSnapMode.On;
    parent.pixelSnap = PixelSnapMode.Inherit;
    assert.deepEqual(parentModes, [PixelSnapMode.On, PixelSnapMode.Inherit]);
    assert.deepEqual(inheritedModes, parentModes);
    assert.deepEqual(cacheModes, parentModes);
    assert.deepEqual(overrideModes, [PixelSnapMode.Off]);

    const manager = new RTRender2DPassManager();
    const pass = Object.create(RTRender2DPass.prototype);
    pass._nativeObj = {fowardRender: (context, time) => submissions.push([context, time])};
    const renderContext = {_nativeObj: 'context'};
    Config.pixelSnap = false;
    manager.apply(renderContext, 1);
    Config.pixelSnap = true;
    pass.fowardRender(renderContext, 2);
    manager.apply(renderContext, 3);
    // Keep the same fake native class across JSVMs to model process-static state.
    const reloaded = loadRuntime();
    const reloadedManager = new reloaded.RTRender2DPassManager();
    reloadedManager.apply(renderContext, 4);
    assert.deepEqual(defaults, [false, true, false]);
    assert.deepEqual(submissions, [['context', 1], ['context', 2], ['context', 3], ['context', 4]]);
    assert.doesNotThrow(() => RTRenderStruct2D.prototype.setPixelSnapMode.call({_nativeObj: {}}, PixelSnapMode.On));

    console.log(`${backend}: native mode propagation and project default bridge passed`);
}
