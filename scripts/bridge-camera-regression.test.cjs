// Exercise the current Bridge camera source against the engine's WebGL render nodes without a GPU.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

test('a standalone Bridge camera refreshes per-camera nodes once per render without shadows', () => {
    const engine = path.resolve(__dirname, '..');
    const sandbox = { console, document: {}, performance, setTimeout, clearTimeout };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    for (const name of ['core', 'd3', 'webgl_2D', 'webgl_3D']) {
        const filename = path.join(engine, 'build/libs', `laya.${name}.js`);
        vm.runInContext(fs.readFileSync(filename, 'utf8'), sandbox, { filename });
    }

    const L = sandbox.Laya;
    const filename = path.join(engine, 'src/layaAir/laya/bridge/Bridge3DCamera.ts');
    const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 }
    });
    const types = {};
    vm.runInNewContext(outputText, { exports: types, require: () => L }, { filename });

    const context = { cameraUpdateMask: 0, sceneUpdateMask: 0 };
    L.RenderContext3D._instance = { _contextOBJ: context };
    const node = Object.create(L.WebBaseRenderNode.prototype);
    node.perCameraUpdate = true;
    const updates = [];
    node.set_renderUpdatePreCall(null, ctx => updates.push(ctx.cameraUpdateMask));

    const camera = {
        _prepareCameraToRender() {},
        _applyViewProject() {},
        _contextApply() {},
        _bridge3DRenderProcess: { fowardRender() {} }
    };
    const scene = {};
    for (let i = 1; i <= 3; ++i) {
        context.sceneUpdateMask++;
        types.Bridge3DCamera.prototype.render.call(camera, scene);
        // The 2D pass can visit the same node more than once after camera submission.
        node._renderUpdatePre(context);
        node._renderUpdatePre(context);
    }
    assert.deepEqual(updates, [1, 2, 3]);
    assert.equal(context.sceneUpdateMask, 3);
});
