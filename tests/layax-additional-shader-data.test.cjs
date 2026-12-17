const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function load(module, deps, window = {}) {
    const file = resolve(__dirname, '../src/layaAir/laya', module + '.ts');
    const code = ts.transpileModule(readFileSync(file, 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2021, module: ts.ModuleKind.CommonJS }
    }).outputText;
    const exports = {};
    vm.runInNewContext(code, { exports, window, require: () => deps }, { filename: file });
    return exports;
}

function renderNode(native) {
    const { LayaXBaseRenderNode } = load('RenderDriver/LayaXDriver/RenderModuleData/LayaXBaseRenderNode', {
        Vector2: class {}, Vector4: class {}, Bounds: class { _imp = {}; }
    }, { conchLayaXBaseRenderNode: class { constructor() { return native; } } });
    native.setBaseGeometryBounds = () => {};
    return new LayaXBaseRenderNode();
}

test('a mutable map is submitted in order, including replacement, removal and clear', () => {
    const calls = [];
    const node = renderNode({
        setSingleAdditionalData(key, block) { calls.push([[key, block]]); },
        setAdditionalData(names, blocks) { calls.push(Array.from(names, (k, i) => [k, blocks[i]])); }
    });
    const map = node.additionShaderData;
    const probe = { _nativeObj: 1 };
    node.additionShaderData = map.set('Probe', probe);
    node.additionShaderData = map.set('GI', { _nativeObj: 2 });
    probe._nativeObj = 3;
    node.additionShaderData = map;
    map.delete('GI');
    node.additionShaderData = map;
    map.clear();
    node.additionShaderData = map;
    assert.deepEqual(calls, [
        [['Probe', 1]], [['Probe', 1], ['GI', 2]], [['Probe', 3], ['GI', 2]], [['Probe', 3]], []
    ]);
});

test('older runtimes keep the clear and add behavior', () => {
    const calls = [];
    const node = renderNode({
        clearAdditionalMap() { calls.push('clear'); },
        addOneAddiionalData(key, block) { calls.push([key, block]); }
    });
    node.additionShaderData = new Map([['Probe', { _nativeObj: 1 }], ['GI', { _nativeObj: 2 }]]);
    node.additionShaderData = new Map();
    assert.deepEqual(calls, ['clear', ['Probe', 1], ['GI', 2], 'clear']);
});

test('pooled instanced commands can restore a cleared native binding and switch probes', () => {
    let binding, pooled;
    const node = renderNode({
        setProbeReflection() {},
        setSingleAdditionalData(key, data) { assert.equal(key, 'Probe'); binding = data; },
        setAdditionalData() { assert.fail('expected one probe'); }
    });
    const context = { _contextOBJ: {}, scene: {} };
    const { DrawMeshInstancedCMD } = load('d3/core/render/command/DrawMeshInstancedCMD', {
        RenderContext3D: { _instance: context }, Camera: { _updateMark: 1 },
        ReflectionProbe: { BlockName: 'Probe' }, BaseRender: { changeVertexDefine() {} },
        Command: class { recover() { this._commandBuffer = null; } },
        Pool: { createPool: () => ({
            take() { const cmd = pooled; pooled = null; return cmd; },
            recover(cmd) { pooled = cmd; }
        }) },
        BufferState: class { destroy() {} }
    });
    pooled = Object.assign(Object.create(DrawMeshInstancedCMD.prototype), {
        _render: { _baseRenderNode: node }, _instanceGeometryArray: [{}],
        _instanceRenderElementArray: [{
            _renderElementOBJ: {}, setGeometry() {},
            _geometry: { _prepareRender: () => true, _updateRenderParams() {} }
        }],
        _drawElementCMDData: { setRenderelements() {} }, _setInstanceBuffer() {}
    });
    const mesh = { _subMeshes: [{}], _addReference() {}, _removeReference() {} };
    const material = { ...mesh, shader: { getSubShaderAt: () => ({}) } };
    const a = { shaderData: { _nativeObj: 1 }, _dataModule: { _nativeObj: {} } };
    const b = { shaderData: { _nativeObj: 2 }, _dataModule: { _nativeObj: {} } };
    for (const probe of [a, a, b, a]) {
        binding = null; // Native reset without replacing the JS map or the probe.
        context.scene.sceneReflectionProb = probe;
        const cmd = DrawMeshInstancedCMD.create(mesh, 0, null, material, 0, { _propertyMap: {} }, 1, {});
        cmd.run();
        assert.equal(binding, probe.shaderData._nativeObj);
        cmd.recover();
        assert.equal(pooled, cmd);
    }
});
