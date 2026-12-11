const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

test('pooled blits keep their internal ShaderData per SubShader and leave caller data alone', () => {
    const file = resolve(__dirname, '../src/layaAir/laya/d3/core/render/command/BlitScreenQuadCMD.ts');
    const code = ts.transpileModule(readFileSync(file, 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2021, module: ts.ModuleKind.CommonJS }
    }).outputText;
    const screen = { getSubShaderAt: () => screenLayout };
    const screenLayout = { bytes: 32 };
    const otherLayouts = [{ bytes: 16 }, { bytes: 48 }];
    const other = { getSubShaderAt: index => otherLayouts[index] };
    const allocated = [];
    function createShaderData() {
        const data = {
            clears: 0, destroys: 0,
            clearData() { this.clears++; },
            destroy() { this.destroys++; }
        };
        allocated.push(data);
        return data;
    }
    const deps = {
        Command: class { static _screenShader = screen; recover() {} },
        Pool: { createPool: () => ({ recover() {} }) },
        Vector4: class { cloneTo() {} },
        LayaGL: { renderDeviceFactory: { createShaderData } }
    };
    const exports = {};
    vm.runInNewContext(code, { exports, require: () => deps }, { filename: file });
    const cmd = Object.create(exports.BlitScreenQuadCMD.prototype);
    const element = cmd._renderElement = { _renderElementOBJ: {}, destroy() {} };
    cmd._blitQuadCMDData = {};
    function reuse(shader, index = 0, external = null) {
        cmd.setshader(shader, index, external);
        const data = element._renderElementOBJ.materialShaderData;
        cmd.recover();
        return data;
    }

    const first = reuse(null);
    const depth = reuse(other);
    assert.notEqual(depth, first);
    assert.equal(reuse(null), first);
    const alternate = reuse(other, 1);
    assert.notEqual(alternate, depth);
    assert.notEqual(alternate, first);
    const external = Object.freeze({});
    assert.equal(reuse(other, 0, external), external);
    assert.equal(reuse(other), depth);
    assert.equal(allocated.length, 3);
    assert.deepEqual(allocated.map(data => data.clears), [2, 2, 1]);
    reuse(screen, 0, external);
    cmd.destroy();
    assert.deepEqual(allocated.map(data => data.destroys), [1, 1, 1]);
});
