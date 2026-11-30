const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const libs = process.env.SPINE_TEST_LIBS || path.resolve(__dirname, '../build/libs');

function createEditor() {
    const ctx = { console, performance, document: {} };
    ctx.window = ctx;
    vm.createContext(ctx);
    for (const name of ['laya.core', 'laya.webgl_2D', 'laya.spine', 'spine-core-4.2']) {
        const filename = path.join(libs, name + '.js');
        vm.runInContext(fs.readFileSync(filename, 'utf8'), ctx, { filename });
    }

    // Use the bundled lifecycle and WebGL shader data without creating a GPU context.
    const L = ctx.Laya;
    const driver = new L.ComponentDriver();
    const errors = [];
    driver.onError = error => errors.push(error);
    L.ILaya.stage = { _componentDriver: driver, _graphicUpdateList: new Set() };
    L.LayaEnv.isPlaying = false;
    L.LayaGL.render2DRenderPassFactory = new L.WebGLRender2DProcess();
    L.LayaGL.renderDeviceFactory = new L.WebGLRenderDeviceFactory();
    L.LayaGL.transform2DMemoryFactory = new L.WebTransform2DMemoryFactory();
    L.SpineConst.factory = new L.JSSpineFactory();
    L.SpineConst.ENABLE_WEB_BATCH = true;
    L.BaseRenderNode2D.BASERENDER2DCOLOR = 100;
    L.ShaderDefines2D.UNIFORM_NMATRIX_0 = 101;
    L.ShaderDefines2D.UNIFORM_NMATRIX_1 = 102;
    L.SpineShaderInit.SIMPLE_SIMPLEANIMATORTEXTURE = 103;
    L.SpineShaderInit.SIMPLE_SIMPLEANIMATORTEXTURESIZE = 104;
    let index = 0;
    for (const [owner, names] of [
        [L.BaseRenderNode2D, ['SHADERDEFINE_BASERENDER2D', 'SHADERDEFINE_LIGHT2D_ENABLE']],
        [L.SpineShaderInit, ['SPINE_UV', 'SPINE_COLOR', 'SPINE_FAST', 'SPINE_COLOR2', 'SPINE_NORMAL_2D', 'SPINE_SIMPLE', 'SPINE_GPU_INSTANCE', 'SPINE_RB']],
    ]) {
        for (const name of names)
            owner[name] = new L.ShaderDefine(0, 1 << index++);
    }
    return { L, spine: ctx.spine, driver, errors, ctx };
}

function loadSource(ctx, relative, override) {
    const filename = override || path.resolve(__dirname, '../src/layaAir', relative);
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
    }).outputText;
    const exports = {};
    vm.runInContext('(function(exports, require) {' + code + '\n})', ctx, { filename })(
        exports, () => ctx.Laya);
    Object.assign(ctx.Laya, exports);
}

function createSpineNode(L, spine, fast = true) {
    const owner = new L.Sprite();
    const node = owner.addComponent(L.Spine2DRenderNode);
    node.runInEditor = true;
    node.useFastRender = fast;

    const data = new spine.SkeletonData();
    data.bones.push(new spine.BoneData(0, 'root', null));
    data.animations.push(new spine.Animation('idle', [], 1));
    const templet = new L.SpineTemplet();
    templet.optimize = {
        data, maxBoneNumber: 1,
        skinAttachArray: [{ index: 0, type: L.ESpineRenderType.boneGPU, vertexBones: 1 }],
        animators: [{ name: 'idle', skinDataArray: [{}] }],
        getSkinIndexByName: () => -1,
    };
    node.init(templet);
    return { owner, node, templet, renderer: node._spineRender };
}

for (const fast of [true, false]) {
    test(`destroying an inactive Spine 2D node releases its ${fast ? 'fast' : 'normal'} renderer`, () => {
        const { L, spine, driver, errors } = createEditor();
        const { owner, node, templet, renderer } = createSpineNode(L, spine, fast);
        renderer.play('idle');

        const shaderData = owner._shaderData;
        const define = fast ? L.SpineShaderInit.SPINE_FAST : L.SpineShaderInit.SPINE_NORMAL_2D;
        assert.equal(owner.activeInHierarchy, false);
        assert.equal(shaderData.hasDefine(define), true);
        assert.equal(templet.referenceCount, 1);

        owner.destroy();
        assert.equal(shaderData.destroyed, true);
        driver.callDestroy();

        assert.deepEqual(errors, []);
        assert.equal(renderer._destroyed, true);
        assert.equal(node._spineRender, null);
        assert.equal(node.templet, null);
        assert.equal(templet.referenceCount, 0);
    });
}

test('removing a baked Spine component releases its texture while its Sprite survives', () => {
    const { L, spine, driver, errors } = createEditor();
    const { owner, node, renderer } = createSpineNode(L, spine);
    const first = Object.assign(new L.Resource(), { width: 32 });
    const second = Object.assign(new L.Resource(), { width: 32 });
    const bake = texture2d => renderer.initBake({ texture2d, bonesNums: 1, aniOffsetMap: { idle: 0 } });
    bake(first);
    renderer.play('idle');
    assert.equal(first.referenceCount, 2);

    bake(second);
    assert.equal(first.referenceCount, 0);
    assert.equal(second.referenceCount, 2);

    node.destroy();
    driver.callDestroy();
    assert.deepEqual(errors, []);
    assert.equal(owner.destroyed, false);
    assert.equal(owner._shaderData.getTexture(L.SpineShaderInit.SIMPLE_SIMPLEANIMATORTEXTURE), null);
    assert.equal(second.referenceCount, 0);

    owner.destroy();
    assert.equal(second.referenceCount, 0);
});

test('failed Spine 4.0.64 parsing does not stop animation frames when unused resources are collected', () => {
    const { L, ctx } = createEditor();
    // Exercise the current source, even when build/libs predates the fix.
    for (const relative of [
        'laya/resource/Resource.ts',
        'laya/renders/Render.ts',
        'laya/utils/Timer.ts',
        'laya/spine/SpineConst.ts',
        'laya/spine/SpineTemplet.ts',
        'laya/spine/web/WebSpineTempletParser.ts',
    ]) {
        loadSource(ctx, relative, relative.endsWith('/SpineTemplet.ts') ? process.env.SPINE_TEMPLET_SOURCE : undefined);
    }

    L.LayaEnv.isPlaying = true;
    L.SpineConst.VERSION = '4.2';
    L.SpineConst.VersionFirst = 4;
    L.SpineConst.VersionSecond = 2;
    const fixture = path.resolve(__dirname, '../bin/sample-resource/res/spine/spineboy-pro');
    const bytes = fs.readFileSync(fixture + '.skel');
    assert.equal(bytes.subarray(9, 15).toString(), '4.0.64');
    // Allocate in the parser's realm so the production ArrayBuffer check is used.
    const binary = vm.runInContext('Uint8Array', ctx).from(bytes).buffer;
    const parser = new L.WebSpineTempletParser();
    parser.collectTextures(fs.readFileSync(fixture + '.atlas', 'utf8'), { url: fixture + '.skel' });
    assert.throws(() => parser.create(binary, []), /boneData cannot be null/);

    const resources = Object.values(L.Resource._idResourcesMap);
    assert.equal(resources.length, 1);
    const failed = resources[0];
    assert.ok(failed instanceof L.SpineTemplet);
    assert.equal(failed.optimize, undefined);
    assert.equal(failed._parser, undefined);
    // A later resource must also be collected, proving the sweep finishes.
    const nextResource = new L.Resource();
    const timer = L.ILaya.timer = new L.Timer(false);
    L.ILaya.loader = { loading: true };
    L.Resource.destroyUnusedResources();

    const pendingFrames = [];
    ctx.requestAnimationFrame = callback => pendingFrames.push(callback);
    L.PAL.g = null;
    L.Config.fixedFrames = false;
    let started = 0;
    let completed = 0;
    L.LayaGL.statAgent = {
        startFrameLogic() { started++; },
        endFrameLogic() { completed++; },
    };
    // Keep the real Render rAF loop and Timer dispatch; omit GPU stage rendering.
    L.ILaya.stage = { render(timestamp) { timer._update(timestamp); } };
    const heartbeats = [];
    timer.frameLoop(1, null, () => heartbeats.push(failed.destroyed));
    L.Render.startLoop();
    const start = performance.now();
    for (let frame = 1; frame <= 6; frame++) {
        assert.equal(pendingFrames.length, 1, 'the previous frame must schedule its successor');
        if (frame === 2)
            L.ILaya.loader.loading = false;
        const callback = pendingFrames.shift();
        assert.doesNotThrow(() => callback(start + frame * L.Render.frameInterval));
        assert.equal(pendingFrames.length, 1, 'cleanup must not prevent scheduling the next frame');
    }

    assert.deepEqual(heartbeats, [false, true, true, true, true, true]);
    assert.equal(started, 6);
    assert.equal(completed, 6);
    assert.equal(timer.currFrame, 6);
    assert.equal(failed.destroyed, true);
    assert.equal(failed._parser, null);
    assert.equal(nextResource.destroyed, true);
    assert.equal(Object.keys(L.Resource._idResourcesMap).length, 0);
});
